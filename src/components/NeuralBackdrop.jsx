import { useEffect, useRef } from 'react'
import { secureRandom } from '../utils/fx.js'

const PALETTE = ['#ff007f', '#00f5d4', '#a855f7', '#ff2a00', '#c8ff00']

function createNodes(w, h) {
  const count = Math.min(54, Math.max(26, Math.floor(w / 28)))
  return Array.from({ length: count }, (_, i) => ({
    x: secureRandom() * w,
    y: secureRandom() * h,
    vx: (secureRandom() - 0.5) * 0.45,
    vy: (secureRandom() - 0.5) * 0.45,
    r: 1.8 + secureRandom() * 2.2,
    color: PALETTE[i % PALETTE.length],
  }))
}

function advanceNode(n, w, h, stepMult, pointer, reducedMotion) {
  n.x += n.vx * stepMult
  n.y += n.vy * stepMult
  if (n.x <= 0 || n.x >= w) {
    n.x = Math.max(0, Math.min(w, n.x))
    n.vx *= -1
  }
  if (n.y <= 0 || n.y >= h) {
    n.y = Math.max(0, Math.min(h, n.y))
    n.vy *= -1
  }
  if (reducedMotion) return
  const dxp = pointer.x - n.x
  const dyp = pointer.y - n.y
  const dp = Math.hypot(dxp, dyp)
  if (dp < 190 && dp > 1) {
    n.x += (dxp / dp) * 0.35
    n.y += (dyp / dp) * 0.35
  }
}

function drawNeuralFrame(ctx, w, h, nodes, pointer, hyperMode, reducedMotion, t) {
  ctx.clearRect(0, 0, w, h)
  const alphaScale = hyperMode ? 1 : 0.35

  const grad = ctx.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, hyperMode ? 320 : 180)
  grad.addColorStop(0, `rgba(255, 0, 127, ${0.12 * alphaScale})`)
  grad.addColorStop(0.45, `rgba(0, 245, 212, ${0.07 * alphaScale})`)
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, w, h)

  let stepMult = 0.6
  if (reducedMotion) stepMult = 0
  else if (hyperMode) stepMult = 1.35

  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i]
    advanceNode(n, w, h, stepMult, pointer, reducedMotion)

    for (let j = i + 1; j < nodes.length; j++) {
      const m = nodes[j]
      const d = Math.hypot(n.x - m.x, n.y - m.y)
      if (d < 155) {
        const a = (1 - d / 155) * 0.24 * alphaScale
        ctx.strokeStyle = `hsla(${(t * 0.03 + i * 18) % 360}, 95%, 65%, ${a})`
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(n.x, n.y)
        ctx.lineTo(m.x, m.y)
        ctx.stroke()
      }
    }

    ctx.beginPath()
    ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2)
    ctx.fillStyle = n.color
    ctx.globalAlpha = 0.72 * alphaScale
    ctx.fill()
    ctx.globalAlpha = 1
  }
}

// Interactive psychedelic ML Neural Network constellation reacting gently to pointer motion
export default function NeuralBackdrop({ hyperMode = true }) {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const reducedMotion = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches)
    let w = (canvas.width = window.innerWidth)
    let h = (canvas.height = window.innerHeight)
    const nodes = createNodes(w, h)
    const pointer = { x: w * 0.5, y: h * 0.35 }

    const onResize = () => {
      w = canvas.width = window.innerWidth
      h = canvas.height = window.innerHeight
      for (const n of nodes) {
        n.x = Math.max(0, Math.min(w, n.x))
        n.y = Math.max(0, Math.min(h, n.y))
      }
    }
    const onMove = (e) => {
      pointer.x = e.clientX
      pointer.y = e.clientY
    }
    window.addEventListener('resize', onResize)
    window.addEventListener('pointermove', onMove, { passive: true })

    let raf = 0
    const tick = (t) => {
      if (!document.hidden) {
        drawNeuralFrame(ctx, w, h, nodes, pointer, hyperMode, reducedMotion, t)
      }
      if (!reducedMotion) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('pointermove', onMove)
    }
  }, [hyperMode])

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 pointer-events-none z-0"
      aria-hidden="true"
    />
  )
}
