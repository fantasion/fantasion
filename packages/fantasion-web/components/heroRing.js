import { useEffect, useRef } from 'react'

import styles from './home.module.scss'

const WIDTH = 814
const HEIGHT = 929
const HOLE = {
  x: 119,
  y: 296,
  w: 522,
  h: 465,
  cx: 379.5,
  cy: 528,
  rx: 261,
  ry: 232.5,
}
const SWEEP_START = (176 * Math.PI) / 180
const SWEEP_END = (2 * Math.PI) / 180
const BAND_SCALE = 1.28
const LIGHT_MS = 5200
const HOLD_MS = 700
const FADE_MS = 1100
const DARK_MS = 320
const CYCLE_MS = LIGHT_MS + HOLD_MS + FADE_MS + DARK_MS
const PREHEAT = 0.045
const KINDLE = 0.11
const FRONT_END = 1 + KINDLE
const FALLBACK_PHOTOS = [
  '/ring-fallback-1.jpg',
  '/ring-fallback-2.jpg',
  '/ring-fallback-3.jpg',
]
const SWEEP = buildSweep()

const loadImage = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image()
    if (/^https?:\/\//.test(src)) {
      img.crossOrigin = 'anonymous'
    }
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error(src))
    img.src = src
  })

const clamp = (value, min, max) => Math.min(max, Math.max(min, value))

const smoothstep = (value) => {
  const t = clamp(value, 0, 1)
  return t * t * (3 - 2 * t)
}

const easeTravel = (value) => {
  const t = clamp(value, 0, 1)
  return t * t * (3 - 2 * t)
}

function buildSweep() {
  const steps = 240
  const arcs = [0]
  let prevX = 0
  let prevY = 0
  for (let i = 0; i <= steps; i += 1) {
    const angle = SWEEP_START + (SWEEP_END - SWEEP_START) * (i / steps)
    const x = HOLE.cx + Math.cos(angle) * HOLE.rx * BAND_SCALE
    const y = HOLE.cy + Math.sin(angle) * HOLE.ry * BAND_SCALE
    if (i > 0) {
      arcs.push(arcs[arcs.length - 1] + Math.hypot(x - prevX, y - prevY))
    }
    prevX = x
    prevY = y
  }
  return { arcs, total: arcs[arcs.length - 1] }
}

const arcFraction = (t) => {
  const scaled = clamp(t, 0, 1) * (SWEEP.arcs.length - 1)
  const index = Math.min(SWEEP.arcs.length - 2, Math.floor(scaled))
  const local = scaled - index
  const arc =
    SWEEP.arcs[index] + (SWEEP.arcs[index + 1] - SWEEP.arcs[index]) * local
  return arc / SWEEP.total
}

const sweepPosition = (x, y) => {
  let angle = Math.atan2((y - HOLE.cy) / HOLE.ry, (x - HOLE.cx) / HOLE.rx)
  if (angle < 0) {
    angle += Math.PI * 2
  }
  return arcFraction((SWEEP_START - angle) / (SWEEP_START - SWEEP_END))
}

const heatAt = (position, head) => {
  const ahead = head - position
  if (ahead <= -PREHEAT) {
    return 0
  }
  if (ahead < 0) {
    return 0.2 * smoothstep((ahead + PREHEAT) / PREHEAT)
  }
  if (ahead < KINDLE) {
    return 0.2 + 0.8 * smoothstep(ahead / KINDLE)
  }
  return 1
}

const drawCoverHole = (target, img) => {
  const scale = Math.max(HOLE.w / img.naturalWidth, HOLE.h / img.naturalHeight)
  const dw = img.naturalWidth * scale
  const dh = img.naturalHeight * scale
  target.drawImage(img, HOLE.cx - dw / 2, HOLE.cy - dh / 2, dw, dh)
}

const applyMemoryVision = (target) => {
  target.save()
  target.globalCompositeOperation = 'saturation'
  target.fillStyle = 'rgba(128, 128, 128, 0.42)'
  target.fillRect(0, 0, WIDTH, HEIGHT)

  target.globalCompositeOperation = 'overlay'
  target.fillStyle = 'rgba(214, 146, 58, 0.34)'
  target.fillRect(0, 0, WIDTH, HEIGHT)

  target.globalCompositeOperation = 'soft-light'
  target.fillStyle = 'rgba(255, 214, 140, 0.28)'
  target.fillRect(0, 0, WIDTH, HEIGHT)

  const glow = target.createRadialGradient(
    HOLE.cx,
    HOLE.cy,
    HOLE.h * 0.12,
    HOLE.cx,
    HOLE.cy,
    HOLE.w * 0.58
  )
  glow.addColorStop(0, 'rgba(255, 226, 164, 0.16)')
  glow.addColorStop(0.55, 'rgba(120, 62, 18, 0.08)')
  glow.addColorStop(1, 'rgba(28, 12, 4, 0.62)')
  target.globalCompositeOperation = 'source-over'
  target.fillStyle = glow
  target.fillRect(0, 0, WIDTH, HEIGHT)
  target.restore()
}

export const HeroRing = ({ photos = [] }) => {
  const photoCanvasRef = useRef(null)
  const glowCanvasRef = useRef(null)

  useEffect(() => {
    const canvas = photoCanvasRef.current
    const glowCanvas = glowCanvasRef.current
    if (!canvas || !glowCanvas) {
      return undefined
    }

    const ctx = canvas.getContext('2d')
    const glowCtx = glowCanvas.getContext('2d')
    const buffer = document.createElement('canvas')
    buffer.width = WIDTH
    buffer.height = HEIGHT
    const bufferCtx = buffer.getContext('2d')
    const heatFrame = glowCtx.createImageData(WIDTH, HEIGHT)

    let stopped = false
    let frame = 0
    let index = 0
    let fadingFrom = null
    let fadeStart = 0
    let cycleStart = 0
    let photoSwitched = false
    let sources = []
    let mask = null
    let glowImg = null
    let glowBase = null
    let glowPixels = null

    const renderPhoto = (img) => {
      bufferCtx.clearRect(0, 0, WIDTH, HEIGHT)
      bufferCtx.filter = 'contrast(1.06) brightness(1.03)'
      drawCoverHole(bufferCtx, img)
      bufferCtx.filter = 'none'
      applyMemoryVision(bufferCtx)
      bufferCtx.globalCompositeOperation = 'destination-in'
      bufferCtx.drawImage(mask, 0, 0, WIDTH, HEIGHT)
      bufferCtx.globalCompositeOperation = 'source-over'
    }

    const paintPhotos = (now) => {
      ctx.clearRect(0, 0, WIDTH, HEIGHT)
      if (!sources.length) {
        return
      }
      if (fadingFrom !== null) {
        const t = Math.min(1, (now - fadeStart) / FADE_MS)
        renderPhoto(sources[fadingFrom])
        ctx.globalAlpha = 1 - t
        ctx.drawImage(buffer, 0, 0)
        renderPhoto(sources[index])
        ctx.globalAlpha = t
        ctx.drawImage(buffer, 0, 0)
        ctx.globalAlpha = 1
        if (t >= 1) {
          fadingFrom = null
        }
      } else {
        renderPhoto(sources[index])
        ctx.drawImage(buffer, 0, 0)
      }
    }

    const prepareGlow = (img) => {
      const off = document.createElement('canvas')
      off.width = WIDTH
      off.height = HEIGHT
      const offCtx = off.getContext('2d')
      offCtx.drawImage(img, 0, 0, WIDTH, HEIGHT)
      glowBase = offCtx.getImageData(0, 0, WIDTH, HEIGHT)
      const pixels = []
      const data = glowBase.data
      for (let y = 0; y < HEIGHT; y += 1) {
        for (let x = 0; x < WIDTH; x += 1) {
          const i = (y * WIDTH + x) * 4
          if (data[i + 3] < 8) {
            continue
          }
          pixels.push(i, sweepPosition(x + 0.5, y + 0.5))
        }
      }
      glowPixels = pixels
    }

    const paintHeat = (head, cool, bloom) => {
      const src = glowBase.data
      const dst = heatFrame.data
      dst.fill(0)
      for (let p = 0; p < glowPixels.length; p += 2) {
        const i = glowPixels[p]
        const heat = cool < 1 ? cool : heatAt(glowPixels[p + 1], head)
        if (heat <= 0) {
          continue
        }
        const ember = 0.28 + 0.72 * heat
        dst[i] = src[i] * (0.38 + 0.62 * ember)
        dst[i + 1] = src[i + 1] * (0.16 + 0.84 * ember)
        dst[i + 2] = src[i + 2] * (0.08 + 0.92 * ember)
        dst[i + 3] = src[i + 3] * heat
        if (bloom && head < FRONT_END) {
          const delta = head - glowPixels[p + 1]
          if (delta > -0.012 && delta < 0.05) {
            const spark = 1 - Math.abs(delta - 0.012) / 0.038
            if (spark > 0) {
              dst[i] = Math.min(255, dst[i] + 42 * spark * heat)
              dst[i + 1] = Math.min(255, dst[i + 1] + 18 * spark * heat)
            }
          }
        }
      }
      glowCtx.putImageData(heatFrame, 0, 0)
    }

    const drawGlow = (head, alpha, cooling) => {
      glowCtx.clearRect(0, 0, WIDTH, HEIGHT)
      if (!glowImg || !glowBase || alpha <= 0) {
        return
      }
      if (!cooling && head >= FRONT_END && alpha >= 1) {
        glowCtx.drawImage(glowImg, 0, 0, WIDTH, HEIGHT)
        return
      }
      paintHeat(head, cooling ? alpha : 1, !cooling)
    }

    const paint = (now) => {
      if (stopped) {
        return
      }
      if (!cycleStart) {
        cycleStart = now
      }
      let elapsed = now - cycleStart
      if (elapsed >= CYCLE_MS) {
        cycleStart = now
        elapsed = 0
        photoSwitched = false
      }

      let head = 0
      let glowAlpha = 0
      let cooling = false
      if (elapsed < LIGHT_MS) {
        head = easeTravel(elapsed / LIGHT_MS) * FRONT_END
        glowAlpha = 1
      } else if (elapsed < LIGHT_MS + HOLD_MS) {
        head = FRONT_END
        glowAlpha = 1
      } else if (elapsed < LIGHT_MS + HOLD_MS + FADE_MS) {
        const t = (elapsed - LIGHT_MS - HOLD_MS) / FADE_MS
        head = FRONT_END
        glowAlpha = 1 - smoothstep(t)
        cooling = true
        if (!photoSwitched && sources.length > 1) {
          fadingFrom = index
          index = (index + 1) % sources.length
          fadeStart = now
          photoSwitched = true
        }
      }

      paintPhotos(now)
      drawGlow(head, glowAlpha, cooling)
      frame = requestAnimationFrame(paint)
    }

    Promise.all([
      loadImage('/ring-hole-mask-alpha.png'),
      loadImage('/ring-glow.png'),
      ...photos.map((src) => loadImage(src).catch(() => null)),
    ])
      .then(([loadedMask, loadedGlow, ...loadedPhotos]) => {
        if (stopped) {
          return
        }
        mask = loadedMask
        glowImg = loadedGlow
        prepareGlow(loadedGlow)
        sources = loadedPhotos.filter(Boolean)
        if (sources.length) {
          frame = requestAnimationFrame(paint)
          return
        }
        Promise.all(
          FALLBACK_PHOTOS.map((src) => loadImage(src).catch(() => null))
        )
          .then((loadedFallbacks) => {
            if (stopped) {
              return
            }
            sources = loadedFallbacks.filter(Boolean)
            frame = requestAnimationFrame(paint)
          })
          .catch(() => {
            frame = requestAnimationFrame(paint)
          })
      })
      .catch(() => {})

    return () => {
      stopped = true
      cancelAnimationFrame(frame)
    }
  }, [photos])

  return (
    <div className={styles.heroRing} aria-hidden="true">
      <canvas
        className={styles.heroRingPhotos}
        height={HEIGHT}
        ref={photoCanvasRef}
        width={WIDTH}
      />
      <img alt="" className={styles.heroRingFrame} src="/ring-dim.png" />
      <canvas
        className={styles.heroRingGlow}
        height={HEIGHT}
        ref={glowCanvasRef}
        width={WIDTH}
      />
    </div>
  )
}
