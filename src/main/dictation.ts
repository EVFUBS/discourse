import { pasteText } from './paste'
import { applyReplacements } from './replacements'
import { loadSettings } from './settings'
import { placeGlow, sendGlow } from './windows'

/** One decode covers the whole recording, so memory grows with its length. */
const MAX_RECORDING_MS = 2 * 60 * 1000
const PREVIEW_RECORD_MS = 4000
const PREVIEW_TRANSCRIBE_MS = 1500
const MIN_SAMPLES = 16000 * 0.25
/** Below this peak there is nothing but room noise, which models can turn into made-up words. */
const SILENCE_PEAK = 0.005

interface Options {
  transcribe(samples: Float32Array): Promise<string>
  onTranscript(text: string): void
  onError(message: string): void
}

type Phase = 'idle' | 'recording' | 'transcribing'

const isSilent = (samples: Float32Array): boolean => samples.every((s) => Math.abs(s) < SILENCE_PEAK)

/** Runs one dictation at a time: record, transcribe, paste. */
export class Dictation {
  private phase: Phase = 'idle'
  /** Marks the current run, so late replies from a cancelled one are ignored. */
  private run = 0
  private preview = false
  private timer?: NodeJS.Timeout

  constructor(private readonly options: Options) {}

  start(preview = false): void {
    if (this.phase !== 'idle') return
    this.phase = 'recording'
    this.preview = preview
    this.run++
    placeGlow()
    sendGlow({ type: 'record', id: this.run, microphoneId: loadSettings().microphoneId })
    this.timer = setTimeout(() => this.finish(), preview ? PREVIEW_RECORD_MS : MAX_RECORDING_MS)
  }

  /** The key came up. A running preview carries on by itself. */
  release(): void {
    if (!this.preview) this.finish()
  }

  cancel(): void {
    if (this.phase === 'recording' && !this.preview) this.end('cancel')
  }

  async receiveAudio(id: number, samples: Float32Array): Promise<void> {
    if (id !== this.run || this.phase !== 'transcribing') return
    if (this.preview) {
      this.timer = setTimeout(() => this.end('done'), PREVIEW_TRANSCRIBE_MS)
      return
    }
    if (samples.length < MIN_SAMPLES || isSilent(samples)) {
      this.end('cancel')
      return
    }
    try {
      const text = applyReplacements(await this.options.transcribe(samples), loadSettings().replacements)
      if (text) {
        this.options.onTranscript(text)
        await pasteText(text)
      }
      this.end('done')
    } catch (error) {
      this.fail(error instanceof Error ? error.message : String(error))
    }
  }

  micFailed(id: number, message: string): void {
    if (id === this.run && this.phase !== 'idle') this.fail(message)
  }

  /** Flash the glow amber and report why. */
  fail(message: string): void {
    placeGlow()
    this.end('error')
    this.options.onError(message)
  }

  private finish(): void {
    if (this.phase !== 'recording') return
    clearTimeout(this.timer)
    this.phase = 'transcribing'
    sendGlow({ type: 'finish', id: this.run })
  }

  private end(outcome: 'done' | 'cancel' | 'error'): void {
    clearTimeout(this.timer)
    this.phase = 'idle'
    this.preview = false
    sendGlow({ type: outcome })
  }
}
