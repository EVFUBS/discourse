import { app, net } from 'electron'
import { createHash, type Hash } from 'node:crypto'
import { existsSync, mkdirSync, statSync } from 'node:fs'
import { open, rename, rm } from 'node:fs/promises'
import { join } from 'node:path'
import type { ModelPaths } from '../shared/worker'

// Pinned to one revision, so the checksums below always describe what is served.
const REVISION = '84b478d541cdbf0c296a7ab5f1e20a6f8f998114'
const BASE_URL = `https://huggingface.co/csukuangfj/sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8/resolve/${REVISION}`

interface ModelFile {
  name: string
  size: number
  digest: string
  /** Large files publish a SHA-256. Small ones only have git's blob hash. */
  kind: 'sha256' | 'git'
}

const FILES: Record<keyof ModelPaths, ModelFile> = {
  encoder: {
    name: 'encoder.int8.onnx',
    size: 652282309,
    digest: '92a10bd9c23936ea0566c29f963bc57c2a5df4261b6a8921c39abea66557ca8b',
    kind: 'sha256'
  },
  decoder: {
    name: 'decoder.int8.onnx',
    size: 7257753,
    digest: '4d097bae3bac5c96018d5293ba39f1b657296102b142affda40378f38b020f41',
    kind: 'sha256'
  },
  joiner: {
    name: 'joiner.int8.onnx',
    size: 1739080,
    digest: '77a29f3e5ac7d37074e0af465391b80f314015d5b97f0f90c6c7767f1d56f428',
    kind: 'sha256'
  },
  tokens: { name: 'tokens.txt', size: 9384, digest: 'f0742785f6073e80b911964c455b05f3609bf23b', kind: 'git' }
}

export const MODEL_BYTES = Object.values(FILES).reduce((sum, f) => sum + f.size, 0)

// Outside the per-build profile, so dev and installed copies share one download.
const modelDir = (): string => join(app.getPath('appData'), 'discourse', 'models', 'parakeet-tdt-0.6b-v2-int8')
const pathOf = (file: ModelFile): string => join(modelDir(), file.name)

const isPresent = (file: ModelFile): boolean => existsSync(pathOf(file)) && statSync(pathOf(file)).size === file.size

export const isModelInstalled = (): boolean => Object.values(FILES).every(isPresent)

export function modelPaths(): ModelPaths {
  return {
    encoder: pathOf(FILES.encoder),
    decoder: pathOf(FILES.decoder),
    joiner: pathOf(FILES.joiner),
    tokens: pathOf(FILES.tokens)
  }
}

function hasherFor(file: ModelFile): Hash {
  return file.kind === 'sha256' ? createHash('sha256') : createHash('sha1').update(`blob ${file.size}\0`)
}

async function downloadFile(file: ModelFile, signal: AbortSignal, onBytes: (count: number) => void): Promise<void> {
  const response = await net.fetch(`${BASE_URL}/${file.name}`, { signal })
  if (!response.ok || !response.body) throw new Error(`Couldn't download ${file.name} (HTTP ${response.status})`)

  const partial = `${pathOf(file)}.part`
  const hash = hasherFor(file)
  try {
    const out = await open(partial, 'w')
    try {
      const reader = response.body.getReader()
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        hash.update(value)
        await out.writeFile(value)
        onBytes(value.length)
      }
    } finally {
      await out.close()
    }
    if (hash.digest('hex') !== file.digest) throw new Error(`${file.name} didn't match its checksum, so it was deleted`)
    await rename(partial, pathOf(file))
  } catch (error) {
    await rm(partial, { force: true })
    throw error
  }
}

/** Fetch whatever is missing. Each file only takes its real name once its checksum matches. */
export async function downloadModel(signal: AbortSignal, onProgress: (received: number) => void): Promise<void> {
  mkdirSync(modelDir(), { recursive: true })
  let received = 0
  for (const file of Object.values(FILES)) {
    if (isPresent(file)) {
      received += file.size
      onProgress(received)
      continue
    }
    await downloadFile(file, signal, (count) => {
      received += count
      onProgress(received)
    })
  }
}
