import { BrowserWindow, screen } from 'electron'
import { join } from 'node:path'
import type { GlowCommand } from '../shared/types'
import { iconPath } from './icon'

const webPreferences = {
  preload: join(import.meta.dirname, '../preload/index.mjs'),
  contextIsolation: true,
  nodeIntegration: false,
  sandbox: false,
  // The glow window also records, so it has to keep running at full speed while hidden.
  backgroundThrottling: false
}

let glow: BrowserWindow | undefined
let settings: BrowserWindow | undefined

function load(win: BrowserWindow, hash: string): void {
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (event) => event.preventDefault())
  const devUrl = process.env.ELECTRON_RENDERER_URL
  if (devUrl) void win.loadURL(`${devUrl}#${hash}`)
  else void win.loadFile(join(import.meta.dirname, '../renderer/index.html'), { hash })
}

/**
 * Opened once and never hidden. Windows scales a window up from slightly smaller each time it opens, which made the glow
 * slide out to the screen edge. While idle the page draws nothing, so the window can't be seen.
 */
export function createGlowWindow(hideFromCapture: boolean): void {
  glow = new BrowserWindow({
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    focusable: false,
    hasShadow: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    fullscreenable: false,
    title: 'Discourse glow',
    webPreferences
  })
  glow.setAlwaysOnTop(true, 'screen-saver')
  glow.setIgnoreMouseEvents(true)
  glow.setContentProtection(hideFromCapture)
  load(glow, 'glow')
  placeGlow()
  glow.showInactive()
}

export const setGlowHiddenFromCapture = (hidden: boolean): void => glow?.setContentProtection(hidden)

/** Cover the screen the mouse is on. */
export function placeGlow(): void {
  if (!glow) return
  const { bounds } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
  glow.setBounds(bounds)
  // Crossing to a screen with different scaling resizes the window on arrival, so set it again.
  glow.setBounds(bounds)
}

export const sendGlow = (command: GlowCommand): void => glow?.webContents.send('glow', command)

export function showSettings(): void {
  if (settings) {
    if (settings.isMinimized()) settings.restore()
    settings.show()
    settings.focus()
    return
  }
  settings = new BrowserWindow({
    width: 480,
    height: 800,
    minWidth: 400,
    minHeight: 480,
    show: false,
    backgroundColor: '#121316',
    title: 'Discourse',
    icon: iconPath,
    webPreferences
  })
  settings.removeMenu()
  settings.once('ready-to-show', () => settings?.show())
  settings.on('closed', () => (settings = undefined))
  load(settings, 'settings')
}

export const sendSettings = (channel: string, payload: unknown): void => settings?.webContents.send(channel, payload)
