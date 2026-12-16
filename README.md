<img src="docs/icon.png" alt="" width="96">

# Discourse

Hold a key, talk, let go, and the text appears in whatever Windows app you're using. Speech recognition runs on your own PC
with NVIDIA's Parakeet TDT 0.6B v2 (English), and a white glow around the screen shows what it's doing.

> Not related to the [Discourse](https://www.discourse.org) forum software.

## Install

1. Download `Discourse-Setup-<version>.exe` from [the latest release](../../releases/latest) and run it. You need 64-bit
   Windows 10 or 11.
2. Windows may say it protected your PC, because the installer isn't code-signed. Choose **More info > Run anyway**. To check
   the file first, compare `Get-FileHash` with `SHA256SUMS.txt` on the release page.
3. Click **Download model** (661 MB, once).

## Use

Hold **Right Ctrl**, wait for the glow to brighten, talk, and let go.

| Glow | Meaning |
|---|---|
| Faint white | The key was pressed and the microphone is opening |
| Bright white, moving with your voice | The microphone is live |
| Two bands circling the screen | Transcribing |
| Amber flash | Something failed. Settings says what. |

- Pressing another key while holding Right Ctrl cancels, so Ctrl shortcuts still work.
- A recording stops and transcribes itself after two minutes.
- The app lives in the tray. Click its icon for settings, where you can change the key and microphone, and add corrections
  for words it mishears. Right-click it to quit.
- The glow appears on the screen the mouse is on.

## Good to know

- **Privacy:** the microphone is only open while you hold the key. Audio is never saved or sent anywhere. The only network
  request is the model download.
- **Clipboard:** text goes in with Ctrl+V, then the clipboard is put back. Text and images survive that, but copied files
  don't. Dictated text also shows up in Windows clipboard history (Win+V) if you have that on.
- **Apps running as administrator** ignore the key and the paste unless Discourse runs as administrator too.
- **Memory:** the model runs on the CPU and stays loaded, using about 750 MB.
- **Uninstalling** leaves your settings and the model in `%APPDATA%\discourse`. Delete that folder to remove them.

## Build it yourself

You need [Node.js](https://nodejs.org) 26.

```bash
npm install
npm run dev        # hot-reload dev build
npm run typecheck
npm run icon       # redraw resources/icon.ico
npm run build      # installer in dist/
```

Dev builds keep their own settings (`%APPDATA%\discourse-dev`) but share the downloaded model.

### How it's built

| File | Does |
|---|---|
| `src/main/dictation.ts` | The record, transcribe, paste sequence |
| `src/main/hotkey.ts` | Watches for the held key |
| `src/main/transcriber.ts`, `worker.ts` | Runs Parakeet in its own process through sherpa-onnx |
| `src/main/model.ts` | Downloads the model and checks its checksums |
| `src/main/paste.ts` | Pastes and restores the clipboard |
| `src/renderer/glow.ts` | The glow shader and its animation |
| `src/renderer/recorder.ts` | Microphone capture |

Want to help? See [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

The source is open to read, use, change and share for any **noncommercial** purpose, under the
[PolyForm Noncommercial License 1.0.0](LICENSE.md). Commercial use isn't allowed.

The speech model and libraries have their own licences, listed in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
