import { app, clipboard, ipcMain, session } from 'electron'
import { Dictation } from './dictation'
import { cancelCapture, captureHotkey, startHotkeys, stopHotkeys } from './hotkey'
import { downloadModel, isModelInstalled, MODEL_BYTES, modelPaths } from './model'
import { loadSettings, saveSettings } from './settings'
import { Transcriber } from './transcriber'
import { createTray } from './tray'
import { createGlowWindow, sendSettings, setGlowHiddenFromCapture, showSettings } from './windows'
import type { AppState, ModelStatus, Settings } from '../shared/types'

// Dev builds get their own profile, so they run alongside an installed copy.
if (!app.isPackaged) app.setPath('userData', `${app.getPath('userData')}-dev`)

let model: ModelStatus = { kind: 'missing' }
let capturingHotkey = false
let lastTranscript: string | undefined
let lastError: string | undefined
let download: AbortController | undefined

const transcriber = new Transcriber()
const dictation = new Dictation({
  transcribe: (samples) => transcriber.transcribe(modelPaths(), samples),
  onTranscript: (text) => {
    lastTranscript = text
    lastError = undefined
    pushState()
  },
  onError: (message) => {
    lastError = message
    pushState()
  }
})

const state = (): AppState => ({
  settings: loadSettings(),
  model,
  modelBytes: MODEL_BYTES,
  capturingHotkey,
  lastTranscript,
  lastError
})

const pushState = (): void => sendSettings('state', state())

function setModel(status: ModelStatus): void {
  model = status
  pushState()
}

const describe = (error: unknown): string => (error instanceof Error ? error.message : String(error))

async function loadModel(): Promise<void> {
  if (!isModelInstalled()) {
    setModel({ kind: 'missing' })
    return
  }
  setModel({ kind: 'loading' })
  try {
    await transcriber.load(modelPaths())
    lastError = undefined
    setModel({ kind: 'ready' })
  } catch (error) {
    setModel({ kind: 'failed', error: describe(error) })
  }
}

async function runDownload(): Promise<void> {
  if (download) return
  const controller = new AbortController()
  download = controller
  let lastPush = 0
  setModel({ kind: 'downloading', received: 0, total: MODEL_BYTES })
  try {
    await downloadModel(controller.signal, (received) => {
      model = { kind: 'downloading', received, total: MODEL_BYTES }
      if (Date.now() - lastPush < 100) return
      lastPush = Date.now()
      pushState()
    })
    await loadModel()
  } catch (error) {
    setModel({ kind: 'missing', error: controller.signal.aborted ? undefined : describe(error) })
  } finally {
    download = undefined
  }
}

function onHotkeyPress(): void {
  // Still loading is fine: the recording waits for the model.
  if (model.kind === 'ready' || model.kind === 'loading') {
    dictation.start()
    return
  }
  dictation.fail(model.kind === 'failed' ? model.error : 'The speech model isn’t installed yet.')
  showSettings()
}

async function changeHotkey(active: boolean): Promise<void> {
  if (!active) {
    cancelCapture()
    return
  }
  capturingHotkey = true
  pushState()
  const hotkey = await captureHotkey()
  if (hotkey) saveSettings({ hotkey })
  capturingHotkey = false
  pushState()
}

function changeSettings(patch: Partial<Settings>): void {
  saveSettings(patch)
  if (patch.hideFromCapture !== undefined) setGlowHiddenFromCapture(patch.hideFromCapture)
  if (patch.openAtLogin !== undefined && app.isPackaged) app.setLoginItemSettings({ openAtLogin: patch.openAtLogin })
  pushState()
}

function wireIpc(): void {
  ipcMain.handle('state', state)
  ipcMain.handle('settings', (_e, patch: Partial<Settings>) => changeSettings(patch))
  ipcMain.handle('capture-hotkey', (_e, active: boolean) => void changeHotkey(active))
  ipcMain.handle('download-model', () => void runDownload())
  ipcMain.handle('cancel-download', () => download?.abort())
  ipcMain.handle('retry-model', () => void loadModel())
  ipcMain.handle('preview-glow', () => dictation.start(true))
  ipcMain.handle('copy-transcript', () => (lastTranscript ? clipboard.writeText(lastTranscript) : undefined))
  ipcMain.on('audio', (_e, id: number, samples: Float32Array) => void dictation.receiveAudio(id, samples))
  ipcMain.on('mic-error', (_e, id: number, message: string) => dictation.micFailed(id, message))
}

function start(): void {
  app.setAppUserModelId('com.discourse.app')
  session.defaultSession.setPermissionRequestHandler((_wc, permission, allow) => allow(permission === 'media'))
  wireIpc()
  createGlowWindow(loadSettings().hideFromCapture)
  createTray({ open: showSettings, preview: () => dictation.start(true), quit: () => app.quit() })
  startHotkeys(() => loadSettings().hotkey.code, {
    onPress: onHotkeyPress,
    onRelease: () => dictation.release(),
    onInterrupt: () => dictation.cancel()
  })
  if (isModelInstalled()) void loadModel()
  else showSettings()
}

if (app.requestSingleInstanceLock()) {
  app.on('second-instance', showSettings)
  // Closing settings leaves dictation running in the tray.
  app.on('window-all-closed', () => {})
  app.on('will-quit', () => {
    stopHotkeys()
    transcriber.stop()
  })
  void app.whenReady().then(start)
} else app.quit()
