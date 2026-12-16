import { clipboard, ClipboardItem } from 'electron'
import { setTimeout as delay } from 'node:timers/promises'
import { uIOhook, UiohookKey } from 'uiohook-napi'

/** Apps read the clipboard some time after Ctrl+V arrives, so restoring sooner can paste the old content. */
const RESTORE_DELAY_MS = 400

async function snapshot(): Promise<ClipboardItem[]> {
  try {
    // An empty clipboard reads as one item with no types, which can't be written back.
    const items = (await clipboard.read()).filter((item) => item.types.length)
    return await Promise.all(
      items.map(async (item) => {
        const entries = await Promise.all(item.types.map(async (type) => [type, await item.getType(type)] as const))
        return new ClipboardItem(Object.fromEntries(entries))
      })
    )
  } catch {
    return []
  }
}

/** Paste text into whichever app has focus, then put the clipboard back as it was. */
export async function pasteText(text: string): Promise<void> {
  const previous = await snapshot()
  await clipboard.writeText(text)
  uIOhook.keyTap(UiohookKey.V, [UiohookKey.Ctrl])
  await delay(RESTORE_DELAY_MS)

  // Something else was copied in the meantime; leave it alone.
  if ((await clipboard.readText()) !== text) return
  if (previous.length) await clipboard.write(previous)
  else clipboard.clear()
}
