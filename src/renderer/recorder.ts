/** What the speech model expects; the audio context resamples the microphone to it. */
const SAMPLE_RATE = 16000
/** People let go of the key slightly before they finish the last word. */
const TAIL_MS = 150

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

function join(chunks: Float32Array[]): Float32Array {
  const joined = new Float32Array(chunks.reduce((sum, c) => sum + c.length, 0))
  let offset = 0
  for (const chunk of chunks) {
    joined.set(chunk, offset)
    offset += chunk.length
  }
  return joined
}

function rms(samples: Float32Array): number {
  return Math.sqrt(samples.reduce((sum, s) => sum + s * s, 0) / samples.length)
}

async function openMicrophone(deviceId: string): Promise<MediaStream> {
  const audio = { channelCount: 1, echoCancellation: false, noiseSuppression: true, autoGainControl: true }
  if (deviceId) {
    try {
      return await navigator.mediaDevices.getUserMedia({ audio: { ...audio, deviceId: { exact: deviceId } } })
    } catch (error) {
      // The chosen microphone is unplugged, so use the Windows default.
      if (!(error instanceof DOMException) || !['OverconstrainedError', 'NotFoundError'].includes(error.name)) throw error
    }
  }
  return navigator.mediaDevices.getUserMedia({ audio })
}

/** One recording. The microphone is only open between start() and stop(). */
export class Recording {
  private chunks: Float32Array[] = []
  private stream?: MediaStream
  private context?: AudioContext
  private closed = false
  /** Loudness of the latest few milliseconds, for the glow. */
  level = 0

  async start(deviceId: string): Promise<void> {
    const stream = await openMicrophone(deviceId)
    this.stream = stream
    if (this.closed) {
      this.close()
      return
    }
    const context = new AudioContext({ sampleRate: SAMPLE_RATE })
    this.context = context
    await context.audioWorklet.addModule('./capture.worklet.js')
    // Cancelled while the worklet was loading.
    if (this.closed) return
    const capture = new AudioWorkletNode(context, 'capture', { numberOfOutputs: 0 })
    capture.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
      this.chunks.push(data)
      this.level = rms(data)
    }
    context.createMediaStreamSource(stream).connect(capture)
  }

  async stop(): Promise<Float32Array> {
    await wait(TAIL_MS)
    this.close()
    return join(this.chunks)
  }

  close(): void {
    this.closed = true
    this.level = 0
    this.stream?.getTracks().forEach((track) => track.stop())
    if (this.context && this.context.state !== 'closed') void this.context.close()
  }
}
