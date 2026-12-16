export interface ModelPaths {
  encoder: string
  decoder: string
  joiner: string
  tokens: string
}

export type WorkerRequest =
  | { type: 'load'; paths: ModelPaths; threads: number }
  | { type: 'transcribe'; id: number; samples: Float32Array }

export type WorkerResponse =
  | { type: 'ready' }
  | { type: 'load-error'; error: string }
  | { type: 'result'; id: number; text: string }
  | { type: 'transcribe-error'; id: number; error: string }
