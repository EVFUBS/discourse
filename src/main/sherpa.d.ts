declare module 'sherpa-onnx-node' {
  export interface OfflineStream {
    acceptWaveform(wave: { samples: Float32Array; sampleRate: number }): void
  }
  export class OfflineRecognizer {
    static createAsync(config: unknown): Promise<OfflineRecognizer>
    createStream(): OfflineStream
    decodeAsync(stream: OfflineStream): Promise<{ text: string }>
  }
  // A CommonJS package, so ES modules can only rely on its default export.
  const sherpa: { OfflineRecognizer: typeof OfflineRecognizer }
  export default sherpa
}
