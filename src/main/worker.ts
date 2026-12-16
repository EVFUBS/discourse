// Runs in its own process, so decoding never stalls the glow or the keyboard hook.
import sherpa, { type OfflineRecognizer } from 'sherpa-onnx-node'
import type { WorkerRequest, WorkerResponse } from '../shared/worker'

const SAMPLE_RATE = 16000

let recognizer: OfflineRecognizer | undefined

const reply = (message: WorkerResponse): void => process.parentPort.postMessage(message)
const describe = (error: unknown): string => (error instanceof Error ? error.message : String(error))

async function load({ paths, threads }: Extract<WorkerRequest, { type: 'load' }>): Promise<void> {
  try {
    recognizer = await sherpa.OfflineRecognizer.createAsync({
      featConfig: { sampleRate: SAMPLE_RATE, featureDim: 80 },
      modelConfig: {
        transducer: { encoder: paths.encoder, decoder: paths.decoder, joiner: paths.joiner },
        tokens: paths.tokens,
        modelType: 'nemo_transducer',
        numThreads: threads,
        provider: 'cpu',
        debug: 0
      }
    })
    reply({ type: 'ready' })
  } catch (error) {
    reply({ type: 'load-error', error: describe(error) })
  }
}

async function transcribe({ id, samples }: Extract<WorkerRequest, { type: 'transcribe' }>): Promise<void> {
  try {
    if (!recognizer) throw new Error('The speech model is not loaded')
    const stream = recognizer.createStream()
    stream.acceptWaveform({ samples, sampleRate: SAMPLE_RATE })
    const { text } = await recognizer.decodeAsync(stream)
    reply({ type: 'result', id, text: text.trim() })
  } catch (error) {
    reply({ type: 'transcribe-error', id, error: describe(error) })
  }
}

process.parentPort.on('message', ({ data }: { data: WorkerRequest }) => {
  void (data.type === 'load' ? load(data) : transcribe(data))
})
