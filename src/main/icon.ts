import { join } from 'node:path'

/** One file holding every size, so Windows can pick the sharpest for the tray, title bar and taskbar. */
export const iconPath = join(import.meta.dirname, '../../resources/icon.ico')
