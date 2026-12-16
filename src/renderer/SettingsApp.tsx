import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import type { AppState, ModelStatus, Replacement } from '../shared/types'

const api = window.discourse
const megabytes = (bytes: number): string => `${Math.round(bytes / 1e6)} MB`

function Button({ primary, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { primary?: boolean }): ReactNode {
  const look = primary ? 'bg-fg text-bg hover:bg-white' : 'bg-raised hover:bg-hover'
  return <button {...props} className={`h-8 shrink-0 rounded-md px-3 font-medium disabled:opacity-50 ${look}`} />
}

function Row({ title, hint, children }: { title: string; hint?: string; children: ReactNode }): ReactNode {
  return (
    <div className="flex items-center justify-between gap-6 border-b border-line py-3.5">
      <div>
        <div className="font-medium">{title}</div>
        {hint && <div className="text-muted">{hint}</div>}
      </div>
      {children}
    </div>
  )
}

function Toggle({ title, hint, on, onChange }: {
  title: string
  hint?: string
  on: boolean
  onChange: (on: boolean) => void
}): ReactNode {
  return (
    <Row title={title} hint={hint}>
      <button
        role="switch"
        aria-checked={on}
        aria-label={title}
        onClick={() => onChange(!on)}
        className={`h-5 w-9 shrink-0 rounded-full p-0.5 transition-colors ${on ? 'bg-fg' : 'bg-hover'}`}
      >
        <span className={`block size-4 rounded-full transition-transform ${on ? 'translate-x-4 bg-bg' : 'bg-muted'}`} />
      </button>
    </Row>
  )
}

function ModelSection({ model, bytes }: { model: ModelStatus; bytes: number }): ReactNode {
  if (model.kind === 'ready') return null
  if (model.kind === 'loading') return <p className="text-muted">Loading the speech model…</p>
  if (model.kind === 'failed') {
    return (
      <div className="flex items-center justify-between gap-6">
        <p className="select-text text-warn">The speech model didn’t load: {model.error}</p>
        <Button onClick={() => void api.retryModel()}>Try again</Button>
      </div>
    )
  }
  if (model.kind === 'downloading') {
    const percent = (model.received / model.total) * 100
    return (
      <div>
        <div className="mb-2 flex items-center justify-between gap-6">
          <span className="tabular-nums">
            Downloading {megabytes(model.received)} of {megabytes(model.total)}
          </span>
          <Button onClick={() => void api.cancelDownload()}>Cancel</Button>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-raised">
          <div className="h-full bg-fg" style={{ width: `${percent}%` }} />
        </div>
      </div>
    )
  }
  return (
    <div>
      <p className="mb-3 text-muted">
        Dictation needs NVIDIA’s Parakeet v2 English model. It downloads once from Hugging Face, then everything runs on
        this PC.
      </p>
      {model.error && <p className="mb-3 select-text text-warn">{model.error}</p>}
      <Button primary onClick={() => void api.downloadModel()}>
        Download model ({megabytes(bytes)})
      </Button>
    </div>
  )
}

function MicrophoneSelect({ value }: { value: string }): ReactNode {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  useEffect(() => {
    const refresh = async (): Promise<void> => {
      const all = await navigator.mediaDevices.enumerateDevices()
      // Chromium also lists aliases for the Windows defaults.
      setDevices(all.filter((d) => d.kind === 'audioinput' && !['default', 'communications'].includes(d.deviceId)))
    }
    void refresh()
    navigator.mediaDevices.addEventListener('devicechange', refresh)
    return () => navigator.mediaDevices.removeEventListener('devicechange', refresh)
  }, [])
  return (
    <select
      aria-label="Microphone"
      value={value}
      onChange={(e) => void api.updateSettings({ microphoneId: e.target.value })}
      className="h-8 w-52 rounded-md bg-raised px-2 hover:bg-hover"
    >
      <option value="">Windows default</option>
      {devices.map((d) => (
        <option key={d.deviceId} value={d.deviceId}>
          {d.label || 'Microphone'}
        </option>
      ))}
    </select>
  )
}

const toText = (items: Replacement[]): string => items.map((r) => `${r.from} = ${r.to}`).join('\n')

function toReplacements(text: string): Replacement[] {
  return text.split('\n').flatMap((line) => {
    const split = line.indexOf('=')
    const from = line.slice(0, split).trim()
    return split > 0 && from ? [{ from, to: line.slice(split + 1).trim() }] : []
  })
}

function Replacements({ items }: { items: Replacement[] }): ReactNode {
  const [text, setText] = useState(() => toText(items))
  return (
    <div className="border-b border-line py-3.5">
      <label htmlFor="replacements" className="font-medium">
        Corrections
      </label>
      <div className="mb-2 text-muted">One per line, for names it mishears.</div>
      <textarea
        id="replacements"
        rows={3}
        spellCheck={false}
        value={text}
        placeholder="jason = JSON"
        onChange={(e) => {
          setText(e.target.value)
          void api.updateSettings({ replacements: toReplacements(e.target.value) })
        }}
        className="block w-full resize-y rounded-md bg-raised px-3 py-2 placeholder:text-muted"
      />
    </div>
  )
}

export function SettingsApp(): ReactNode {
  const [state, setState] = useState<AppState>()
  useEffect(() => {
    void api.getState().then(setState)
    return api.onState(setState)
  }, [])
  if (!state) return null

  const { settings, model, capturingHotkey, lastTranscript, lastError } = state
  return (
    <main className="mx-auto max-w-xl px-6 py-6">
      <h1 className="mb-4 text-lg font-semibold">
        {capturingHotkey ? 'Press the key you want to hold' : `Hold ${settings.hotkey.label} and talk`}
      </h1>
      <ModelSection model={model} bytes={state.modelBytes} />
      {lastError && <p className="mt-3 select-text text-warn">{lastError}</p>}

      <div className="mt-4 border-t border-line">
        <Row title="Dictation key" hint="Right Ctrl, Alt or Shift, Scroll Lock, or F1 to F24">
          <Button onClick={() => void api.captureHotkey(!capturingHotkey)}>
            {capturingHotkey ? 'Cancel' : settings.hotkey.label}
          </Button>
        </Row>
        <Row title="Microphone">
          <MicrophoneSelect value={settings.microphoneId} />
        </Row>
        <Row title="Glow" hint="Shows for a few seconds and follows your voice">
          <Button onClick={() => void api.previewGlow()}>Preview</Button>
        </Row>
        <Toggle
          title="Hide the glow from screen sharing"
          hint="Also hides it from screenshots"
          on={settings.hideFromCapture}
          onChange={(hideFromCapture) => void api.updateSettings({ hideFromCapture })}
        />
        <Toggle
          title="Start with Windows"
          hint="Only applies to the installed app"
          on={settings.openAtLogin}
          onChange={(openAtLogin) => void api.updateSettings({ openAtLogin })}
        />
        <Replacements items={settings.replacements} />
        {lastTranscript && (
          <Row title="Last dictation" hint={lastTranscript}>
            <Button onClick={() => void api.copyTranscript()}>Copy</Button>
          </Row>
        )}
      </div>
    </main>
  )
}
