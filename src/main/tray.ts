import { Menu, Tray } from 'electron'
import { iconPath } from './icon'

// Held here because a tray icon disappears once it is garbage collected.
let tray: Tray | undefined

export function createTray(actions: { open: () => void; preview: () => void; quit: () => void }): void {
  tray = new Tray(iconPath)
  tray.setToolTip('Discourse dictation')
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Settings', click: actions.open },
      { label: 'Preview glow', click: actions.preview },
      { type: 'separator' },
      { label: 'Quit', click: actions.quit }
    ])
  )
  tray.on('click', actions.open)
}
