import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { DiscourseApi } from '../shared/types'

function on<T>(channel: string, cb: (payload: T) => void): () => void {
  const listener = (_e: IpcRendererEvent, payload: T): void => cb(payload)
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

const api: DiscourseApi = {
  getState: () => ipcRenderer.invoke('state'),
  onState: (cb) => on('state', cb),
  updateSettings: (patch) => ipcRenderer.invoke('settings', patch),
  captureHotkey: (active) => ipcRenderer.invoke('capture-hotkey', active),
  downloadModel: () => ipcRenderer.invoke('download-model'),
  cancelDownload: () => ipcRenderer.invoke('cancel-download'),
  retryModel: () => ipcRenderer.invoke('retry-model'),
  previewGlow: () => ipcRenderer.invoke('preview-glow'),
  copyTranscript: () => ipcRenderer.invoke('copy-transcript'),
  onGlow: (cb) => on('glow', cb),
  sendAudio: (id, samples) => ipcRenderer.send('audio', id, samples),
  sendMicError: (id, message) => ipcRenderer.send('mic-error', id, message)
}

contextBridge.exposeInMainWorld('discourse', api)
