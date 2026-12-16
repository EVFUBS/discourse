// Draws resources/icon.ico: a dark tile with the app's white edge glow and three voice bars.
// Run with `npm run icon` after changing the design. Pass a .png path to also save the 256px version.
import { mkdirSync, writeFileSync } from 'node:fs'
import { crc32, deflateSync } from 'node:zlib'

const SIZES = [16, 20, 24, 32, 40, 48, 64, 128, 256]
const SAMPLES = 6
const TILE = [20, 22, 27]

/** Left edge, width and height of each bar, in pixels of a 16px icon. */
const BARS = [
  { x: 4, width: 2, height: 4 },
  { x: 7, width: 2, height: 8 },
  { x: 10, width: 2, height: 6 }
]

const clamp = (value) => Math.min(1, Math.max(0, value))

function roundedBox(x, y, centreX, centreY, width, height, radius) {
  const dx = Math.abs(x - centreX) - width / 2 + radius
  const dy = Math.abs(y - centreY) - height / 2 + radius
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - radius
}

/** Bars snapped to whole pixels, so they stay sharp in the tray. */
function barsFor(size) {
  const unit = size / 16
  const width = Math.max(2, Math.round(2 * unit))
  const gap = Math.max(1, Math.round(unit))
  const left = Math.round((size - (width * 3 + gap * 2)) / 2)
  return BARS.map((bar, i) => {
    // Matching the tile's parity keeps each bar exactly centred.
    const height = Math.round((bar.height * unit) / 2) * 2 + (size % 2)
    return { centreX: left + i * (width + gap) + width / 2, width, height }
  })
}

/** How white the tile is at a point: the rim, the glow falling away from it, and the bars. */
function whiteness(x, y, size, bars, inset) {
  const small = size <= 24
  const rim = Math.max(1, size * 0.022)
  const spread = small ? size * 0.035 : size * 0.07
  const glow = inset < rim ? 1 : Math.exp(-(inset - rim) / spread) * (small ? 0.35 : 0.6)
  const onBar = bars.some((b) => roundedBox(x, y, b.centreX, size / 2, b.width, b.height, small ? 0.5 : b.width / 2) < 0)
  return onBar ? 1 : clamp(glow)
}

/** RGBA pixels, averaged over several samples each for smooth edges. */
function draw(size) {
  const pixels = Buffer.alloc(size * size * 4)
  const bars = barsFor(size)
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let covered = 0
      let white = 0
      for (let s = 0; s < SAMPLES * SAMPLES; s++) {
        const x = px + ((s % SAMPLES) + 0.5) / SAMPLES
        const y = py + (Math.floor(s / SAMPLES) + 0.5) / SAMPLES
        const inset = -roundedBox(x, y, size / 2, size / 2, size, size, size * 0.23)
        if (inset < 0) continue
        covered++
        white += whiteness(x, y, size, bars, inset)
      }
      const mix = covered ? white / covered : 0
      const offset = (py * size + px) * 4
      TILE.forEach((channel, i) => (pixels[offset + i] = Math.round(channel + (255 - channel) * mix)))
      pixels[offset + 3] = Math.round((255 * covered) / SAMPLES ** 2)
    }
  }
  return pixels
}

function pngChunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data])
  const chunk = Buffer.alloc(body.length + 8)
  chunk.writeUInt32BE(data.length, 0)
  body.copy(chunk, 4)
  chunk.writeUInt32BE(crc32(body), body.length + 4)
  return chunk
}

function toPng(pixels, size) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(size, 0)
  header.writeUInt32BE(size, 4)
  header.set([8, 6, 0, 0, 0], 8)
  const rows = Array.from({ length: size }, (_, y) =>
    Buffer.concat([Buffer.from([0]), pixels.subarray(y * size * 4, (y + 1) * size * 4)])
  )
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(Buffer.concat(rows), { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0))
  ])
}

/** The uncompressed form icons use below 256px: bottom-up BGRA, then an unused 1-bit mask. */
function toBitmap(pixels, size) {
  const header = Buffer.alloc(40)
  header.writeUInt32LE(40, 0)
  header.writeInt32LE(size, 4)
  header.writeInt32LE(size * 2, 8)
  header.writeUInt16LE(1, 12)
  header.writeUInt16LE(32, 14)
  const body = Buffer.alloc(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const from = ((size - 1 - y) * size + x) * 4
      body.set([pixels[from + 2], pixels[from + 1], pixels[from], pixels[from + 3]], (y * size + x) * 4)
    }
  }
  return Buffer.concat([header, body, Buffer.alloc(Math.ceil(size / 32) * 4 * size)])
}

function toIco(images) {
  const directory = Buffer.alloc(6 + images.length * 16)
  directory.writeUInt16LE(1, 2)
  directory.writeUInt16LE(images.length, 4)
  let offset = directory.length
  images.forEach(({ size, data }, i) => {
    const at = 6 + i * 16
    // 256 doesn't fit in a byte, so the format writes it as 0.
    directory.set([size % 256, size % 256], at)
    directory.writeUInt16LE(1, at + 4)
    directory.writeUInt16LE(32, at + 6)
    directory.writeUInt32LE(data.length, at + 8)
    directory.writeUInt32LE(offset, at + 12)
    offset += data.length
  })
  return Buffer.concat([directory, ...images.map((image) => image.data)])
}

const images = SIZES.map((size) => {
  const pixels = draw(size)
  return { size, data: size === 256 ? toPng(pixels, size) : toBitmap(pixels, size) }
})
mkdirSync('resources', { recursive: true })
writeFileSync('resources/icon.ico', toIco(images))

const preview = process.argv[2]
if (preview) writeFileSync(preview, toPng(draw(256), 256))
