import { app } from 'electron'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { UiohookKey } from 'uiohook-napi'
import type { Settings } from '../shared/types'

const DEFAULTS: Settings = {
  hotkey: { code: UiohookKey.CtrlRight, label: 'Right Ctrl' },
  microphoneId: '',
  replacements: [],
  hideFromCapture: true,
  openAtLogin: false
}

const settingsPath = (): string => join(app.getPath('userData'), 'dictation.json')

let current: Settings | undefined

export function loadSettings(): Settings {
  if (current) return current
  try {
    current = { ...DEFAULTS, ...(JSON.parse(readFileSync(settingsPath(), 'utf8')) as Partial<Settings>) }
  } catch {
    current = { ...DEFAULTS }
  }
  return current
}

export function saveSettings(patch: Partial<Settings>): void {
  current = { ...loadSettings(), ...patch }
  mkdirSync(dirname(settingsPath()), { recursive: true })
  writeFileSync(settingsPath(), JSON.stringify(current, null, 2))
}
