import { uIOhook, UiohookKey } from 'uiohook-napi'
import type { Hotkey } from '../shared/types'

// The hook can watch keys but not swallow them, so only keys that type nothing are allowed.
const ALLOWED = new Map<number, string>([
  [UiohookKey.CtrlRight, 'Right Ctrl'],
  [UiohookKey.AltRight, 'Right Alt'],
  [UiohookKey.ShiftRight, 'Right Shift'],
  [UiohookKey.ScrollLock, 'Scroll Lock'],
  ...Array.from({ length: 24 }, (_, i): [number, string] => {
    const label = `F${i + 1}` as `F${number}` & keyof typeof UiohookKey
    return [UiohookKey[label], label]
  })
])

interface Handlers {
  onPress(): void
  onRelease(): void
  /** Another key went down while the hotkey was held, so it is a shortcut, not dictation. */
  onInterrupt(): void
}

let held = false
let capture: ((hotkey: Hotkey | undefined) => void) | undefined

export function startHotkeys(getCode: () => number, handlers: Handlers): void {
  uIOhook.on('keydown', ({ keycode }) => {
    if (capture) {
      finishCapture(keycode)
      return
    }
    if (keycode === getCode()) {
      // Windows repeats keydown for as long as a key is held.
      if (held) return
      held = true
      handlers.onPress()
    } else if (held) handlers.onInterrupt()
  })
  uIOhook.on('keyup', ({ keycode }) => {
    if (keycode !== getCode() || !held) return
    held = false
    handlers.onRelease()
  })
  uIOhook.start()
}

function finishCapture(keycode: number): void {
  const label = ALLOWED.get(keycode)
  if (label) {
    // Still physically down: wait for it to come up before it can start a dictation.
    held = true
    capture?.({ code: keycode, label })
    capture = undefined
  } else if (keycode === UiohookKey.Escape) cancelCapture()
}

/** Resolves with the next allowed key pressed, or undefined if cancelled. */
export function captureHotkey(): Promise<Hotkey | undefined> {
  cancelCapture()
  return new Promise((resolve) => (capture = resolve))
}

export function cancelCapture(): void {
  capture?.(undefined)
  capture = undefined
}

export const stopHotkeys = (): void => uIOhook.stop()
