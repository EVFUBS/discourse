import { utilityProcess, type UtilityProcess } from 'electron'
import { availableParallelism } from 'node:os'
import { join } from 'node:path'
import type { ModelPaths, WorkerRequest, WorkerResponse } from '../shared/worker'

interface Pending {
  resolve: (text: string) => void
  reject: (error: Error) => void
}

/** Owns the speech process: loads the model once, then turns audio into text. */
export class Transcriber {
  private child?: UtilityProcess
  private loading?: Promise<void>
  private readonly pending = new Map<number, Pending>()
  private nextId = 1

  load(paths: ModelPaths): Promise<void> {
    this.loading ??= this.start(paths)
    return this.loading
  }

  async transcribe(paths: ModelPaths, samples: Float32Array): Promise<string> {
    await this.load(paths)
    const id = this.nextId++
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.post({ type: 'transcribe', id, samples })
    })
  }

  stop(): void {
    this.child?.kill()
  }

  private post(message: WorkerRequest): void {
    this.child?.postMessage(message)
  }

  private start(paths: ModelPaths): Promise<void> {
    return new Promise((resolve, reject) => {
      const child = utilityProcess.fork(join(import.meta.dirname, 'worker.js'), [], { serviceName: 'Discourse speech' })
      this.child = child

      child.on('message', (message: WorkerResponse) => {
        if (message.type === 'ready') resolve()
        else if (message.type === 'load-error') {
          reject(new Error(message.error))
          child.kill()
        } else this.settle(message)
      })
      child.on('exit', () => {
        const error = new Error('The speech process stopped unexpectedly')
        reject(error)
        this.pending.forEach((p) => p.reject(error))
        this.pending.clear()
        // The next dictation starts a fresh process.
        this.child = undefined
        this.loading = undefined
      })

      // Past about six threads this model gains little and starts to slow everything else down.
      const threads = Math.max(1, Math.min(6, Math.floor(availableParallelism() / 2)))
      this.post({ type: 'load', paths, threads })
    })
  }

  private settle(message: Extract<WorkerResponse, { id: number }>): void {
    const entry = this.pending.get(message.id)
    this.pending.delete(message.id)
    if (message.type === 'result') entry?.resolve(message.text)
    else entry?.reject(new Error(message.error))
  }
}
