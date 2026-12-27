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
const LIGHT_MS = 4800
const HOLD_MS = 500
const FADE_MS = 900
const DARK_MS = 280
const CYCLE_MS = LIGHT_MS + HOLD_MS + FADE_MS + DARK_MS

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

const clipNormalSide = (target, angle, side) => {
  const px = HOLE.cx + Math.cos(angle) * HOLE.rx * BAND_SCALE
  const py = HOLE.cy + Math.sin(angle) * HOLE.ry * BAND_SCALE
  let tx = -HOLE.rx * Math.sin(angle) * side
  let ty = HOLE.ry * Math.cos(angle) * side
  const tangent = Math.hypot(tx, ty) || 1
  tx /= tangent
  ty /= tangent
  let nx = HOLE.ry * Math.cos(angle)
  let ny = HOLE.rx * Math.sin(angle)
  const normal = Math.hypot(nx, ny) || 1
  nx /= normal
  ny /= normal
  const reach = 1400
  target.beginPath()
  target.moveTo(px + nx * reach, py + ny * reach)
  target.lineTo(px - nx * reach, py - ny * reach)
  target.lineTo(px - nx * reach + tx * reach, py - ny * reach + ty * reach)
  target.lineTo(px + nx * reach + tx * reach, py + ny * reach + ty * reach)
  target.closePath()
  target.clip()
}

const clipSweep = (target, from, to) => {
  clipNormalSide(target, from, -1)
  clipNormalSide(target, to, 1)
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

    const drawGlow = (progress, alpha) => {
      glowCtx.clearRect(0, 0, WIDTH, HEIGHT)
      if (!glowImg || alpha <= 0 || progress <= 0) {
        return
      }
      const head =
        SWEEP_START + (SWEEP_END - SWEEP_START) * Math.min(1, progress)
      glowCtx.save()
      glowCtx.globalAlpha = alpha
      if (progress < 1) {
        clipSweep(glowCtx, SWEEP_START, head)
      }
      glowCtx.drawImage(glowImg, 0, 0, WIDTH, HEIGHT)
      glowCtx.restore()
      if (progress < 1) {
        const trail = head - (SWEEP_END - SWEEP_START) * 0.05
        glowCtx.save()
        glowCtx.globalCompositeOperation = 'lighter'
        glowCtx.globalAlpha = 0.42 * alpha
        clipSweep(glowCtx, trail, head)
        glowCtx.drawImage(glowImg, 0, 0, WIDTH, HEIGHT)
        glowCtx.restore()
      }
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

      let progress = 0
      let glowAlpha = 0
      if (elapsed < LIGHT_MS) {
        progress = elapsed / LIGHT_MS
        glowAlpha = 1
      } else if (elapsed < LIGHT_MS + HOLD_MS) {
        progress = 1
        glowAlpha = 1
      } else if (elapsed < LIGHT_MS + HOLD_MS + FADE_MS) {
        const t = (elapsed - LIGHT_MS - HOLD_MS) / FADE_MS
        progress = 1
        glowAlpha = 1 - t
        if (!photoSwitched && sources.length > 1) {
          fadingFrom = index
          index = (index + 1) % sources.length
          fadeStart = now
          photoSwitched = true
        }
      }

      paintPhotos(now)
      drawGlow(progress, glowAlpha)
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
        sources = loadedPhotos.filter(Boolean)
        frame = requestAnimationFrame(paint)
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
