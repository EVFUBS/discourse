export interface Hotkey {
  /** uiohook key code. */
  code: number
  label: string
}

export interface Replacement {
  from: string
  to: string
}

export interface Settings {
  hotkey: Hotkey
  /** Empty means the Windows default microphone. */
  microphoneId: string
  replacements: Replacement[]
  hideFromCapture: boolean
  openAtLogin: boolean
}

export type ModelStatus =
  | { kind: 'missing'; error?: string }
  | { kind: 'downloading'; received: number; total: number }
  | { kind: 'loading' }
  | { kind: 'ready' }
  | { kind: 'failed'; error: string }

export interface AppState {
  settings: Settings
  model: ModelStatus
  modelBytes: number
  capturingHotkey: boolean
  lastTranscript?: string
  lastError?: string
}

export type GlowCommand =
  | { type: 'record'; id: number; microphoneId: string }
  | { type: 'finish'; id: number }
  | { type: 'cancel' }
  | { type: 'done' }
  | { type: 'error' }

export interface DiscourseApi {
  getState(): Promise<AppState>
  onState(cb: (state: AppState) => void): () => void
  updateSettings(patch: Partial<Omit<Settings, 'hotkey'>>): Promise<void>
  captureHotkey(active: boolean): Promise<void>
  downloadModel(): Promise<void>
  cancelDownload(): Promise<void>
  retryModel(): Promise<void>
  previewGlow(): Promise<void>
  copyTranscript(): Promise<void>

  onGlow(cb: (command: GlowCommand) => void): () => void
  sendAudio(id: number, samples: Float32Array): void
  sendMicError(id: number, message: string): void
}
