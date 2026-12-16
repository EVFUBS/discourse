import type { GlowCommand } from '../shared/types'
import { Recording } from './recorder'

/** The glow is soft, so half resolution looks the same and keeps 4K screens cheap. */
const RENDER_SCALE = 0.5
const ERROR_HOLD_MS = 450
/** Brightness between the key press and the microphone opening. */
const OPENING_PRESENCE = 0.4

const VERTEX = `#version 300 es
void main() {
  vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uSize;
uniform float uScale;
uniform float uTime;
uniform float uPresence;
uniform float uLevel;
uniform float uShimmer;
uniform float uError;
out vec4 color;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float distanceToEdge(vec2 p, vec2 halfSize, float radius) {
  vec2 q = abs(p) - halfSize + radius;
  return -(length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius);
}

// Blends the edges where they meet. Using only the nearest one leaves a diagonal crease in each corner.
float falloff(vec2 inset, float width) {
  vec2 edge = exp(-inset / width);
  return edge.x + edge.y - edge.x * edge.y;
}

void main() {
  vec2 p = gl_FragCoord.xy / uScale - uSize * 0.5;
  vec2 inset = max(uSize * 0.5 - abs(p), 0.0);
  float rimDistance = max(distanceToEdge(p, uSize * 0.5, 22.0), 0.0);

  // Two drifting layers of noise make the inner edge billow instead of sitting in a straight line.
  float flow = noise(p * 0.0045 + vec2(uTime * 0.32, -uTime * 0.21));
  flow = flow * 0.65 + noise(p * 0.011 - vec2(uTime * 0.27, uTime * 0.38)) * 0.35;

  // While transcribing, two bright bands chase each other around the screen.
  float angle = atan(p.y / uSize.y, p.x / uSize.x);
  float band = pow(0.5 + 0.5 * cos(2.0 * angle - uTime * 4.2), 3.0);
  float energy = mix(0.62 + uLevel * 0.38, 0.3 + band * 0.7, uShimmer);

  float width = (10.0 + 20.0 * uLevel * (1.0 - uShimmer) + 12.0 * band * uShimmer) * (0.65 + 0.7 * flow);
  float halo = falloff(inset, width) * energy;
  float rim = exp(-rimDistance / 2.5) * (0.5 + 0.5 * energy);
  float light = clamp(halo + rim, 0.0, 1.0) * uPresence;

  // A wider, darker fringe underneath keeps white visible over white pages.
  float shade = falloff(inset, width * 1.6 + 6.0) * 0.3 * uPresence;

  vec3 tint = mix(vec3(1.0), vec3(1.0, 0.66, 0.22), uError);
  float alpha = light + shade * (1.0 - light);
  // Fine grain hides banding in the long fade.
  float grain = (hash(gl_FragCoord.xy + fract(uTime)) - 0.5) / 160.0;
  alpha = clamp(alpha + grain * step(0.004, alpha), 0.0, 1.0);
  color = vec4(min(tint * light, vec3(alpha)), alpha);
}`

const UNIFORMS = ['uSize', 'uScale', 'uTime', 'uPresence', 'uLevel', 'uShimmer', 'uError'] as const
type Uniform = (typeof UNIFORMS)[number]

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type)!
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? 'Shader error')
  return shader
}

/** Draws the glow and eases between its states. Nothing is drawn while it is invisible. */
class Glow {
  private readonly gl: WebGL2RenderingContext
  private readonly at: Record<Uniform, WebGLUniformLocation | null>
  private readonly still = matchMedia('(prefers-reduced-motion: reduce)')
  private recording?: Recording
  private visible = false
  private opening = false
  private transcribing = false
  private failed = false
  private presence = 0
  private level = 0
  private shimmer = 0
  private error = 0
  private lastFrame = 0
  private running = false

  constructor(private readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: false })
    if (!gl) throw new Error('WebGL 2 is not available')
    this.gl = gl
    const program = gl.createProgram()
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX))
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT))
    gl.linkProgram(program)
    gl.useProgram(program)
    this.at = Object.fromEntries(UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)])) as typeof this.at
  }

  /** Answer the key press at once, but faintly: the microphone isn't live yet. */
  open(): void {
    this.recording = undefined
    this.opening = true
    this.transcribing = false
    this.failed = false
    this.show()
  }

  listen(recording: Recording): void {
    this.recording = recording
    this.opening = false
  }

  transcribe(): void {
    this.transcribing = true
  }

  fail(): void {
    this.opening = false
    this.transcribing = false
    this.failed = true
    this.show()
  }

  fadeOut(): void {
    this.visible = false
  }

  private show(): void {
    this.visible = true
    this.run()
  }

  private run(): void {
    if (this.running) return
    this.running = true
    this.lastFrame = performance.now()
    requestAnimationFrame(this.frame)
  }

  private readonly frame = (now: number): void => {
    const elapsed = Math.min(50, now - this.lastFrame)
    this.lastFrame = now
    const ease = (from: number, to: number, ms: number): number => from + (to - from) * (1 - Math.exp(-elapsed / ms))

    // Speech sits at the quiet end of the range, so the curve lifts it.
    const loudness = Math.min(1, Math.sqrt((this.recording?.level ?? 0) * 6))
    const brightness = this.opening ? OPENING_PRESENCE : 1
    this.presence = ease(this.presence, this.visible ? brightness : 0, this.visible ? 45 : 130)
    this.level = ease(this.level, loudness, loudness > this.level ? 45 : 220)
    this.shimmer = ease(this.shimmer, this.transcribing ? 1 : 0, 140)
    this.error = ease(this.error, this.failed ? 1 : 0, 60)

    const faded = !this.visible && this.presence < 0.005
    if (faded) this.presence = 0
    this.draw(now)
    if (faded) {
      this.running = false
      this.transcribing = false
      this.shimmer = 0
      this.error = 0
    } else requestAnimationFrame(this.frame)
  }

  private draw(now: number): void {
    const { gl, at, canvas } = this
    const scale = devicePixelRatio * RENDER_SCALE
    const width = Math.round(innerWidth * scale)
    const height = Math.round(innerHeight * scale)
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
      gl.viewport(0, 0, width, height)
    }
    gl.uniform2f(at.uSize, innerWidth, innerHeight)
    gl.uniform1f(at.uScale, scale)
    gl.uniform1f(at.uTime, this.still.matches ? 0 : (now / 1000) % 3600)
    gl.uniform1f(at.uPresence, this.presence)
    gl.uniform1f(at.uLevel, this.level)
    gl.uniform1f(at.uShimmer, this.shimmer)
    gl.uniform1f(at.uError, this.error)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
}

function describeMicError(error: unknown): string {
  if (!(error instanceof DOMException)) return error instanceof Error ? error.message : String(error)
  if (error.name === 'NotAllowedError') return 'Windows is blocking the microphone. Allow desktop apps under Privacy > Microphone.'
  if (error.name === 'NotFoundError') return 'No microphone was found.'
  return `The microphone couldn’t be opened: ${error.message}`
}

/** The glow window: records while the key is held and shows what is happening. */
export function startGlow(root: HTMLElement): void {
  const canvas = document.createElement('canvas')
  canvas.className = 'glow'
  root.append(canvas)
  const glow = new Glow(canvas)
  let recording: Recording | undefined
  let opening: Promise<void> | undefined
  let errorTimer: ReturnType<typeof setTimeout> | undefined

  const discard = (): void => {
    recording?.close()
    recording = undefined
  }

  function record(id: number, microphoneId: string): void {
    const current = new Recording()
    recording = current
    glow.open()
    opening = current
      .start(microphoneId)
      // Full brightness means the microphone is live, so it doubles as the cue to start talking.
      .then(() => {
        if (recording === current) glow.listen(current)
      })
      .catch((error: unknown) => {
        if (recording !== current) return
        discard()
        window.discourse.sendMicError(id, describeMicError(error))
      })
  }

  async function finish(id: number): Promise<void> {
    const current = recording
    await opening
    // Cancelled or failed while the microphone was opening.
    if (!current || recording !== current) return
    glow.transcribe()
    const samples = await current.stop()
    recording = undefined
    window.discourse.sendAudio(id, samples)
  }

  window.discourse.onGlow((command: GlowCommand) => {
    clearTimeout(errorTimer)
    switch (command.type) {
      case 'record':
        record(command.id, command.microphoneId)
        break
      case 'finish':
        void finish(command.id)
        break
      case 'error':
        discard()
        glow.fail()
        errorTimer = setTimeout(() => glow.fadeOut(), ERROR_HOLD_MS)
        break
      default:
        discard()
        glow.fadeOut()
    }
  })
}
