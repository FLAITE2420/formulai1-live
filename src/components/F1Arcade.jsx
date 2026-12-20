import { useEffect, useRef, useState } from 'react'
import { Gamepad2, Wrench, RotateCcw, Trophy, AlertTriangle, Zap, Flame } from 'lucide-react'
import { playAirGun, playCorrect, playLaunch, playPitPortal, playWrong } from '../utils/fx.js'

// Safari <16 safe rounded-rect helper
function drawRoundRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r)
  } else {
    const rr = Math.min(r, w / 2, h / 2)
    ctx.moveTo(x + rr, y)
    ctx.arcTo(x + w, y, x + w, y + h, rr)
    ctx.arcTo(x + w, y + h, x, y + h, rr)
    ctx.arcTo(x, y + h, x, y, rr)
    ctx.arcTo(x, y, x + w, y, rr)
    ctx.closePath()
  }
}

// ============================================================================
// MINIGAME 1: 3D HYPER-NEON F1 GRAND PRIX (Pseudo-3D OutRun/F-Zero 60fps Engine)
// ============================================================================
function HyperNeon3DRace() {
  const canvasRef = useRef(null)
  const keysRef = useRef({ up: false, down: false, left: false, right: false, boost: false })
  const stateRef = useRef(null)

  const [hud, setHud] = useState({
    running: false,
    finished: false,
    lap: 1,
    totalLaps: 5,
    speedKmh: 0,
    tyre: 100,
    fuel: 100,
    timeSec: 0,
    pitStops: 0,
    overtakes: 0,
    safetyCar: false,
    pitOpen: false,
    bestTime: null,
    statusMsg: 'Press START RACE! Drive with W A S D / Arrows (+ SPACE for DRS). Dive right into the CYAN PIT PORTAL when tyres glow red!',
  })

  const LAP_DIST = 1100 // world units per lap

  const initRace = (startNow = false) => {
    stateRef.current = {
      running: startNow,
      finished: false,
      dist: 0, // total road distance traveled
      playerX: 0, // -1 (left kerb) .. +1 (right kerb) .. +1.45 (pit lane!)
      speed: 0, // 0..340 km/h
      tyre: 100,
      fuel: 100,
      lap: 1,
      totalLaps: 5,
      timeSec: 0,
      pitStops: 0,
      pitFreeze: 0,
      pitUsedThisLap: false,
      overtakes: 0,
      safetyCar: false,
      scTimer: 9 + Math.random() * 6,
      flashColor: null,
      flashAlpha: 0,
      particles: [],
      rivals: [
        { z: 180, x: -0.45, color: '#00f5d4', passed: false },
        { z: 420, x: 0.4, color: '#c8ff00', passed: false },
        { z: 720, x: -0.1, color: '#ff007f', passed: false },
        { z: 960, x: 0.35, color: '#a855f7', passed: false },
      ],
      statusMsg: startNow
        ? 'LIGHTS OUT! Hold W / ↑ to fly! Steer RIGHT into the cyan Pit Portal when tyres wear out!'
        : 'Press START RACE to enter the 3D Hyper-Neon Circuit!',
    }
    setHud((prev) => ({
      ...prev,
      running: startNow,
      finished: false,
      lap: 1,
      speedKmh: 0,
      tyre: 100,
      fuel: 100,
      timeSec: 0,
      pitStops: 0,
      overtakes: 0,
      safetyCar: false,
      pitOpen: false,
      statusMsg: stateRef.current.statusMsg,
    }))
    if (startNow) playLaunch()
  }

  useEffect(() => {
    initRace(false)

    const onKey = (down) => (e) => {
      const k = e.key.toLowerCase()
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
        if (stateRef.current?.running) e.preventDefault()
      }
      if (k === 'w' || k === 'arrowup') {
        keysRef.current.up = down
        if (down && stateRef.current && !stateRef.current.running && !stateRef.current.finished) {
          initRace(true)
        }
      }
      if (k === 's' || k === 'arrowdown') keysRef.current.down = down
      if (k === 'a' || k === 'arrowleft') keysRef.current.left = down
      if (k === 'd' || k === 'arrowright') keysRef.current.right = down
      if (k === ' ') keysRef.current.boost = down
    }
    const kd = onKey(true)
    const ku = onKey(false)
    const clearKeys = () => {
      keysRef.current = { up: false, down: false, left: false, right: false, boost: false }
    }
    const pauseRace = () => {
      clearKeys()
      if (stateRef.current) stateRef.current.running = false
    }
    window.addEventListener('keydown', kd)
    window.addEventListener('keyup', ku)
    window.addEventListener('blur', clearKeys)
    document.addEventListener('visibilitychange', clearKeys)
    window.addEventListener('f1-pitcrew-start', pauseRace)

    let raf = 0
    let lastTs = performance.now()
    let tickCount = 0

    // Smooth procedural track curvature
    const trackCurve = (z) =>
      Math.sin(z * 0.0055) * 1.15 + Math.cos(z * 0.011) * 0.55

    const W = 760
    const H = 410
    const HORIZON = 168

    const drawScene = (ctx, s, nowMs) => {
      const lapPos = s.dist % LAP_DIST
      const pitZone = lapPos > LAP_DIST * 0.72 && lapPos < LAP_DIST * 0.96
      const hueBase = (nowMs * 0.025) % 360

      // 1. Psychedelic Sky Gradient
      const sky = ctx.createLinearGradient(0, 0, 0, HORIZON)
      if (s.safetyCar) {
        sky.addColorStop(0, '#1c1104')
        sky.addColorStop(0.55, '#78350f')
        sky.addColorStop(1, '#f59e0b')
      } else {
        sky.addColorStop(0, '#050412')
        sky.addColorStop(0.5, '#1d0b3a')
        sky.addColorStop(0.85, '#6b0f5e')
        sky.addColorStop(1, '#ff007f')
      }
      ctx.fillStyle = sky
      ctx.fillRect(0, 0, W, HORIZON + 2)

      // Twinkling stars
      ctx.fillStyle = '#ffffff'
      for (let i = 0; i < 42; i++) {
        const sx = ((i * 197 + Math.floor(s.playerX * -30)) % W + W) % W
        const sy = (i * 53) % (HORIZON - 35)
        const tw = 0.4 + 0.6 * Math.sin(nowMs * 0.004 + i)
        ctx.globalAlpha = tw * 0.85
        ctx.fillRect(sx, sy, (i % 3) + 1, (i % 3) + 1)
      }
      ctx.globalAlpha = 1

      // 2. Massive Synthwave Neon Sun with laser scanlines
      const sunX = W * 0.5 - trackCurve(s.dist) * 48
      const sunY = HORIZON - 24
      const sunGrad = ctx.createLinearGradient(sunX, sunY - 58, sunX, sunY + 38)
      sunGrad.addColorStop(0, s.safetyCar ? '#fef08a' : '#fde047')
      sunGrad.addColorStop(0.5, s.safetyCar ? '#f59e0b' : '#ff007f')
      sunGrad.addColorStop(1, s.safetyCar ? '#b45309' : '#7c3aed')
      ctx.save()
      ctx.beginPath()
      ctx.arc(sunX, sunY, 56, 0, Math.PI * 2)
      ctx.fillStyle = sunGrad
      ctx.shadowColor = s.safetyCar ? '#f59e0b' : '#ff007f'
      ctx.shadowBlur = 32
      ctx.fill()
      ctx.restore()

      // Horizontal sun stripes
      ctx.fillStyle = s.safetyCar ? '#78350f' : '#290d4a'
      for (let sy = sunY + 2; sy < sunY + 52; sy += 9) {
        ctx.fillRect(sunX - 60, sy, 120, 3)
      }

      // Wireframe Neon Mountains
      ctx.beginPath()
      ctx.moveTo(0, HORIZON)
      for (let mx = 0; mx <= W; mx += 38) {
        const mh = 18 + Math.abs(Math.sin((mx + s.playerX * 50) * 0.017)) * 34
        ctx.lineTo(mx, HORIZON - mh)
      }
      ctx.lineTo(W, HORIZON)
      ctx.closePath()
      ctx.fillStyle = '#0c0820'
      ctx.fill()
      ctx.strokeStyle = s.safetyCar ? 'rgba(251,191,36,0.6)' : 'rgba(0,245,212,0.55)'
      ctx.lineWidth = 1.5
      ctx.stroke()

      // 3. Psychedelic Synthwave Ground below Horizon
      const gnd = ctx.createLinearGradient(0, HORIZON, 0, H)
      gnd.addColorStop(0, '#140826')
      gnd.addColorStop(1, '#06070f')
      ctx.fillStyle = gnd
      ctx.fillRect(0, HORIZON, W, H - HORIZON)

      // 4. TRUE 3D PERSPECTIVE ROAD SLICES (back to front)
      const SLICES = 56
      const roadSegLen = 8
      const baseSeg = Math.floor(s.dist / roadSegLen)
      const segFrac = (s.dist % roadSegLen) / roadSegLen

      let curveAccum = 0
      let dxAccum = 0
      const proj = []

      for (let i = 0; i < SLICES; i++) {
        const z = i + (1 - segFrac)
        const invZ = 1 / (z * 0.16 + 1)
        const y = HORIZON + (H - HORIZON) * invZ
        const segIdx = baseSeg + i
        const c = trackCurve(segIdx * roadSegLen)
        curveAccum += c * 0.42
        dxAccum += curveAccum
        const centerX = W * 0.5 + (dxAccum - s.playerX * 260) * invZ
        const roadW = 310 * invZ
        proj.push({ i, z, y, centerX, roadW, segIdx, scale: invZ })
      }

      // Render road strips back-to-front
      for (let i = SLICES - 2; i >= 0; i--) {
        const p1 = proj[i]
        const p2 = proj[i + 1]
        if (p1.y <= HORIZON) continue

        const alt = Math.floor(p1.segIdx / 2) % 2 === 0

        // Cyber grass / grid stripes
        ctx.fillStyle = alt ? '#110824' : '#0b0618'
        ctx.fillRect(0, p2.y, W, p1.y - p2.y + 1)

        // Neon kerbs
        const kerbW1 = p1.roadW * 1.14
        const kerbW2 = p2.roadW * 1.14
        ctx.beginPath()
        ctx.moveTo(p2.centerX - kerbW2, p2.y)
        ctx.lineTo(p2.centerX + kerbW2, p2.y)
        ctx.lineTo(p1.centerX + kerbW1, p1.y)
        ctx.lineTo(p1.centerX - kerbW1, p1.y)
        ctx.closePath()
        ctx.fillStyle = alt ? '#ff1e00' : '#00f5d4'
        ctx.fill()

        // Asphalt surface
        ctx.beginPath()
        ctx.moveTo(p2.centerX - p2.roadW, p2.y)
        ctx.lineTo(p2.centerX + p2.roadW, p2.y)
        ctx.lineTo(p1.centerX + p1.roadW, p1.y)
        ctx.lineTo(p1.centerX - p1.roadW, p1.y)
        ctx.closePath()
        ctx.fillStyle = alt ? '#191b2b' : '#141624'
        ctx.fill()

        // Center dashed neon lane guide
        if (alt) {
          ctx.beginPath()
          ctx.moveTo(p2.centerX - p2.roadW * 0.03, p2.y)
          ctx.lineTo(p2.centerX + p2.roadW * 0.03, p2.y)
          ctx.lineTo(p1.centerX + p1.roadW * 0.03, p1.y)
          ctx.lineTo(p1.centerX - p1.roadW * 0.03, p1.y)
          ctx.closePath()
          ctx.fillStyle = s.safetyCar ? '#f59e0b' : 'rgba(255, 0, 127, 0.55)'
          ctx.fill()
        }

        // Glowing CYAN 3D PIT LANE on right side during pit window!
        const segLapPos = (p1.segIdx * roadSegLen) % LAP_DIST
        if (segLapPos > LAP_DIST * 0.72 && segLapPos < LAP_DIST * 0.96) {
          ctx.beginPath()
          ctx.moveTo(p2.centerX + p2.roadW * 1.14, p2.y)
          ctx.lineTo(p2.centerX + p2.roadW * 1.72, p2.y)
          ctx.lineTo(p1.centerX + p1.roadW * 1.72, p1.y)
          ctx.lineTo(p1.centerX + p1.roadW * 1.14, p1.y)
          ctx.closePath()
          ctx.fillStyle = alt ? 'rgba(0, 245, 212, 0.45)' : 'rgba(0, 245, 212, 0.22)'
          ctx.fill()
        }

        // Start/Finish Checkered gantry strip
        if (segLapPos < roadSegLen * 2) {
          ctx.beginPath()
          ctx.moveTo(p2.centerX - p2.roadW, p2.y)
          ctx.lineTo(p2.centerX + p2.roadW, p2.y)
          ctx.lineTo(p1.centerX + p1.roadW, p1.y)
          ctx.lineTo(p1.centerX - p1.roadW, p1.y)
          ctx.closePath()
          ctx.fillStyle = '#ffffff'
          ctx.fill()
        }

        // 3D Neon Speed Arches rushing overhead every 14 segments!
        if (p1.segIdx % 14 === 0 && i < 38) {
          const archH = p1.roadW * 0.95
          ctx.save()
          ctx.strokeStyle = s.safetyCar
            ? '#f59e0b'
            : `hsl(${(hueBase + p1.segIdx * 8) % 360}, 95%, 60%)`
          ctx.lineWidth = Math.max(1.5, p1.roadW * 0.03)
          ctx.shadowColor = ctx.strokeStyle
          ctx.shadowBlur = 16
          ctx.beginPath()
          ctx.moveTo(p1.centerX - p1.roadW * 1.15, p1.y)
          ctx.lineTo(p1.centerX - p1.roadW * 1.15, p1.y - archH)
          ctx.lineTo(p1.centerX + p1.roadW * 1.15, p1.y - archH)
          ctx.lineTo(p1.centerX + p1.roadW * 1.15, p1.y)
          ctx.stroke()
          ctx.restore()
        }

        // Draw rival 3D holographic F1 cars on this depth slice
        for (const r of s.rivals) {
          const relZ = ((r.z - s.dist) % LAP_DIST + LAP_DIST) % LAP_DIST
          const sliceZ = i * roadSegLen
          if (relZ >= sliceZ && relZ < sliceZ + roadSegLen && i < 42) {
            const rx = p1.centerX + r.x * p1.roadW * 0.85
            const rw = Math.max(10, p1.roadW * 0.28)
            const rh = rw * 0.45
            ctx.save()
            ctx.fillStyle = r.color
            ctx.shadowColor = r.color
            ctx.shadowBlur = 12
            ctx.fillRect(rx - rw * 0.5, p1.y - rh, rw, rh * 0.65)
            // Rival rear wing
            ctx.fillStyle = '#090b10'
            ctx.fillRect(rx - rw * 0.42, p1.y - rh * 1.15, rw * 0.84, rh * 0.25)
            // Blinking rain light
            ctx.fillStyle = '#ff1e00'
            ctx.fillRect(rx - rw * 0.07, p1.y - rh * 0.55, rw * 0.14, rh * 0.22)
            ctx.restore()
          }
        }
      }

      // 5. Overhead HUD Pit-Open Hologram Banner inside Canvas
      if (pitZone && s.running && !s.pitUsedThisLap) {
        ctx.save()
        ctx.fillStyle = 'rgba(0, 245, 212, 0.2)'
        ctx.strokeStyle = '#00f5d4'
        ctx.lineWidth = 2
        drawRoundRect(ctx, W - 228, 16, 212, 34, 10)
        ctx.fill()
        ctx.stroke()
        ctx.fillStyle = '#00f5d4'
        ctx.font = '800 12px JetBrains Mono, monospace'
        ctx.textAlign = 'center'
        ctx.fillText('PIT PORTAL OPEN → STEER D!', W - 122, 37)
        ctx.restore()
      }

      if (s.safetyCar && s.running) {
        ctx.save()
        ctx.fillStyle = 'rgba(245, 158, 11, 0.28)'
        ctx.strokeStyle = '#fbbf24'
        ctx.lineWidth = 2
        drawRoundRect(ctx, 16, 16, 230, 34, 10)
        ctx.fill()
        ctx.stroke()
        ctx.fillStyle = '#fde68a'
        ctx.font = '800 12px JetBrains Mono, monospace'
        ctx.textAlign = 'center'
        ctx.fillText('🚨 SAFETY CAR — CHEAP PIT!', 131, 37)
        ctx.restore()
      }

      // 6. Spark & Exhaust Particles
      for (const pt of s.particles) {
        ctx.save()
        ctx.globalAlpha = Math.max(0, pt.life)
        ctx.fillStyle = pt.color
        ctx.shadowColor = pt.color
        ctx.shadowBlur = 10
        ctx.beginPath()
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      }

      // 7. PLAYER 3D REAR-VIEW FORMULA 1 CAR (centered bottom with dynamic 3D roll!)
      const steerDir = (keysRef.current.right ? 1 : 0) - (keysRef.current.left ? 1 : 0)
      const wobble = s.tyre < 30 && s.speed > 90 ? Math.sin(nowMs * 0.04) * 3.5 : 0
      const carX = W * 0.5 + wobble
      const carY = H - 56 + (s.speed > 20 ? Math.sin(nowMs * 0.05) * 1.4 : 0)
      const tyreGlow = s.tyre > 55 ? '#22c55e' : s.tyre > 25 ? '#f59e0b' : '#ff1e00'

      ctx.save()
      ctx.translate(carX, carY)
      ctx.rotate(steerDir * 0.08)

      // Neon underglow shadow
      const ug = ctx.createRadialGradient(0, 26, 6, 0, 26, 78)
      ug.addColorStop(0, s.pitFreeze > 0 ? 'rgba(0, 245, 212, 0.7)' : 'rgba(255, 0, 127, 0.55)')
      ug.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = ug
      ctx.fillRect(-80, 4, 160, 44)

      // Rear massive F1 tyres (glowing edge shows live tyre health!)
      ctx.save()
      ctx.fillStyle = '#0c0d12'
      ctx.strokeStyle = tyreGlow
      ctx.lineWidth = 3
      ctx.shadowColor = tyreGlow
      ctx.shadowBlur = 14
      drawRoundRect(ctx, -66, -12, 26, 44, 6); ctx.fill(); ctx.stroke()
      drawRoundRect(ctx, 40, -12, 26, 44, 6); ctx.fill(); ctx.stroke()
      ctx.restore()

      // Main chassis & sidepods
      const bodyGrad = ctx.createLinearGradient(-44, -20, 44, 24)
      bodyGrad.addColorStop(0, '#ff1e00')
      bodyGrad.addColorStop(0.5, '#ff007f')
      bodyGrad.addColorStop(1, '#b91c1c')
      ctx.fillStyle = bodyGrad
      ctx.beginPath()
      ctx.moveTo(-42, 18)
      ctx.lineTo(-32, -20)
      ctx.lineTo(32, -20)
      ctx.lineTo(42, 18)
      ctx.closePath()
      ctx.fill()

      // Airbox + Helmet
      ctx.fillStyle = '#111827'
      ctx.beginPath()
      ctx.arc(0, -24, 13, Math.PI, 0)
      ctx.fill()
      ctx.fillStyle = '#00f5d4'
      ctx.beginPath()
      ctx.arc(0, -24, 7, 0, Math.PI * 2)
      ctx.fill()

      // Wide DRS Rear Wing
      ctx.save()
      ctx.fillStyle = '#090b10'
      ctx.strokeStyle = keysRef.current.boost ? '#00f5d4' : '#ffffff'
      ctx.lineWidth = 2
      ctx.shadowColor = keysRef.current.boost ? '#00f5d4' : '#ff007f'
      ctx.shadowBlur = keysRef.current.boost ? 20 : 10
      drawRoundRect(ctx, -52, -32, 104, 14, 4)
      ctx.fill()
      ctx.stroke()
      ctx.restore()

      // Blinking F1 FIA Rain Light + Exhaust Flame
      ctx.fillStyle = Math.floor(nowMs / 160) % 2 === 0 ? '#ff1e00' : '#7f1d1d'
      ctx.fillRect(-4, 6, 8, 12)

      if ((keysRef.current.up || keysRef.current.boost) && s.running && s.pitFreeze <= 0) {
        const fl = (keysRef.current.boost ? 26 : 14) + Math.random() * 10
        ctx.fillStyle = keysRef.current.boost ? '#00f5d4' : '#fb923c'
        ctx.beginPath()
        ctx.moveTo(-10, 22)
        ctx.lineTo(0, 22 + fl)
        ctx.lineTo(10, 22)
        ctx.closePath()
        ctx.fill()
      }
      ctx.restore()

      // 8. Pit Portal Light Tunnel Flash Overlay
      if (s.pitFreeze > 0) {
        ctx.fillStyle = 'rgba(0, 245, 212, 0.22)'
        ctx.fillRect(0, 0, W, H)
        ctx.fillStyle = '#ffffff'
        ctx.font = '900 28px JetBrains Mono, monospace'
        ctx.textAlign = 'center'
        ctx.shadowColor = '#00f5d4'
        ctx.shadowBlur = 24
        ctx.fillText('⚡ HYPER PIT STOP — FRESH TYRES! ⚡', W * 0.5, H * 0.42)
        ctx.shadowBlur = 0
      } else if (s.flashAlpha > 0 && s.flashColor) {
        ctx.fillStyle = s.flashColor
        ctx.globalAlpha = s.flashAlpha
        ctx.fillRect(0, 0, W, H)
        ctx.globalAlpha = 1
      }
    }

    const loop = (ts) => {
      const dt = Math.min(0.05, (ts - lastTs) / 1000)
      lastTs = ts
      const s = stateRef.current
      const k = keysRef.current

      if (s && s.running && !s.finished) {
        s.timeSec += dt
        s.flashAlpha = Math.max(0, s.flashAlpha - dt * 2.2)

        // Random Safety Car
        s.scTimer -= dt
        if (s.scTimer <= 0) {
          s.safetyCar = !s.safetyCar
          s.scTimer = s.safetyCar ? 6.5 : 10 + Math.random() * 6
          s.statusMsg = s.safetyCar
            ? '🚨 SAFETY CAR! Steer right into the cyan Pit Portal for an ultra-fast stop!'
            : '🟢 GREEN FLAG! Full throttle + SPACE for DRS!'
        }

        const lapPos = s.dist % LAP_DIST
        const pitZone = lapPos > LAP_DIST * 0.72 && lapPos < LAP_DIST * 0.96

        if (s.pitFreeze > 0) {
          s.pitFreeze -= dt
          s.speed = 65
          s.dist += 45 * dt
          if (s.pitFreeze <= 0) {
            s.tyre = 100
            s.pitStops += 1
            s.pitUsedThisLap = true
            s.playerX = 0.2
            s.flashColor = '#00f5d4'
            s.flashAlpha = 0.45
            playLaunch()
            s.statusMsg = '🔥 FRESH SOFT TYRES FITTED (100% GRIP) — PUSH NOW!'
          }
        } else {
          // Enter Pit Portal if on right side during pit zone
          if (pitZone && s.playerX > 1.02 && !s.pitUsedThisLap && s.tyre < 95) {
            s.pitFreeze = s.safetyCar ? 1.0 : 1.85
            playPitPortal()
            s.statusMsg = s.safetyCar ? '⚡ SAFETY CAR PIT TUNNEL (1.0s)!' : '🔧 PIT PORTAL ENGAGED — SWAPPING ALL 4 WHEELS!'
          }

          const offTrack = s.playerX < -1.08 || (s.playerX > 1.08 && !pitZone)
          const grip = 0.48 + 0.52 * (s.tyre / 100)
          const fuelBonus = 1 + (100 - s.fuel) * 0.0009
          const drs = k.boost && !s.safetyCar && !offTrack ? 1.14 : 1.0
          const scMult = s.safetyCar ? 0.65 : 1.0
          const maxSpd = (offTrack ? 130 : 315) * grip * fuelBonus * drs * scMult

          if (k.up || k.boost) {
            if (s.speed > maxSpd) s.speed = Math.max(maxSpd, s.speed - 220 * dt)
            else s.speed = Math.min(maxSpd, s.speed + (offTrack ? 90 : 210) * grip * dt)
          } else if (k.down) {
            s.speed = Math.max(0, s.speed - 290 * dt)
          } else {
            s.speed = Math.max(0, s.speed - 75 * dt)
          }

          // Steering + centrifugal push on curves
          const curvePush = trackCurve(s.dist) * (s.speed / 315) * 0.52
          const steerPower = (1.55 + (s.tyre < 30 ? -0.45 : 0)) * (s.speed / 240 + 0.25)
          if (k.left) s.playerX -= steerPower * dt
          if (k.right) s.playerX += steerPower * dt
          s.playerX -= curvePush * dt
          s.playerX = Math.max(-1.45, Math.min(pitZone ? 1.5 : 1.45, s.playerX))

          // Move forward
          const prevLapIdx = Math.floor(s.dist / LAP_DIST)
          s.dist += s.speed * 0.72 * dt
          const newLapIdx = Math.floor(s.dist / LAP_DIST)

          // Tyre wear & fuel burn
          const spdFrac = s.speed / 315
          const wear = (offTrack ? 12 : 4.6) * spdFrac * (k.boost ? 1.35 : 1) * (s.safetyCar ? 0.35 : 1)
          s.tyre = Math.max(5, s.tyre - wear * dt)
          s.fuel = Math.max(5, s.fuel - 1.7 * spdFrac * dt)

          // Spawn neon sparks when cornering or tyres worn
          if (s.speed > 130 && (k.left !== k.right || s.tyre < 35 || k.boost)) {
            s.particles.push({
              x: W * 0.5 + (Math.random() - 0.5) * 90,
              y: H - 36,
              vx: (Math.random() - 0.5) * 180,
              vy: -30 - Math.random() * 80,
              life: 0.7,
              size: 2 + Math.random() * 2.5,
              color: s.tyre < 35 ? '#ff1e00' : k.boost ? '#00f5d4' : '#facc15',
            })
          }

          // Rival movement & overtake detection
          for (const r of s.rivals) {
            r.z += (s.safetyCar ? 105 : 155) * dt
            const rel = ((r.z - s.dist) % LAP_DIST + LAP_DIST) % LAP_DIST
            if (rel > LAP_DIST - 25 && !r.passed && s.speed > 100) {
              r.passed = true
              s.overtakes += 1
              s.flashColor = '#a855f7'
              s.flashAlpha = 0.22
              playCorrect()
              s.statusMsg = `⚡ OVERTAKE #${s.overtakes}! Clean pass at ${Math.round(s.speed)} km/h!`
            }
            if (rel > 80 && rel < 400) r.passed = false
          }

          // Lap completed!
          if (newLapIdx > prevLapIdx) {
            s.lap += 1
            s.pitUsedThisLap = false
            if (s.lap > s.totalLaps) {
              s.finished = true
              s.running = false
              playCorrect()
              s.statusMsg = `🏆 CHEQUERED FLAG! 5 laps in ${s.timeSec.toFixed(1)}s · ${s.overtakes} overtakes · ${s.pitStops} pit stop(s)!`
            } else if (s.tyre < 42) {
              s.statusMsg = '⚠️ TYRES FADING! Watch for the CYAN PIT PORTAL on the right!'
            }
          }
        }
      }

      // Update sparks
      if (s) {
        for (const pt of s.particles) {
          pt.x += pt.vx * dt
          pt.y += pt.vy * dt
          pt.life -= dt * 1.8
        }
        s.particles = s.particles.filter((p) => p.life > 0).slice(-45)
      }

      const canvas = canvasRef.current
      if (canvas && s) {
        drawScene(canvas.getContext('2d'), s, ts)
      }

      tickCount++
      if (tickCount % 4 === 0 && s) {
        const lp = s.dist % LAP_DIST
        setHud((prev) => ({
          ...prev,
          running: s.running,
          finished: s.finished,
          lap: Math.min(s.lap, s.totalLaps),
          speedKmh: Math.round(s.speed),
          tyre: Math.round(s.tyre),
          fuel: Math.round(s.fuel),
          timeSec: s.timeSec,
          pitStops: s.pitStops,
          overtakes: s.overtakes,
          safetyCar: s.safetyCar,
          pitOpen: lp > LAP_DIST * 0.72 && lp < LAP_DIST * 0.96,
          bestTime:
            s.finished && (prev.bestTime === null || s.timeSec < prev.bestTime)
              ? s.timeSec
              : prev.bestTime,
          statusMsg: s.statusMsg,
        }))
      }

      raf = requestAnimationFrame(loop)
    }

    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('keydown', kd)
      window.removeEventListener('keyup', ku)
      window.removeEventListener('blur', clearKeys)
      document.removeEventListener('visibilitychange', clearKeys)
      window.removeEventListener('f1-pitcrew-start', pauseRace)
    }
  }, [])

  const bindTouch = (key) => ({
    onPointerDown: (e) => { e.preventDefault(); keysRef.current[key] = true },
    onPointerUp: () => { keysRef.current[key] = false },
    onPointerLeave: () => { keysRef.current[key] = false },
    onPointerCancel: () => { keysRef.current[key] = false },
  })

  return (
    <div className="f1-card rounded-2xl p-5 space-y-4 overflow-hidden">
      <div className="h-1 w-full f1-stripe absolute top-0 left-0" />
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-mono uppercase text-[#00f5d4]">
            <Gamepad2 className="w-3.5 h-3.5" /> 3D Hyper-Neon Arcade · 60 FPS · Zero F1 Knowledge Needed
          </div>
          <h3 className="text-2xl font-black prism-text">3D Neon Grand Prix — Tyre Wear, DRS & Pit Portal</h3>
          <p className="text-xs text-zinc-300 mt-0.5">
            Drive with <kbd className="px-1.5 py-0.5 rounded bg-zinc-800 text-white font-mono">W A S D</kbd> / Arrows + <kbd className="px-1.5 py-0.5 rounded bg-zinc-800 text-[#00f5d4] font-mono">SPACE</kbd> DRS boost. Feel how worn tyres slow you down — then dive right into the glowing <span className="text-[#00f5d4] font-bold">Cyan Pit Portal</span>!
          </p>
        </div>
        <div className="flex items-center gap-2">
          {hud.bestTime !== null && (
            <span className="font-mono text-xs px-3 py-1.5 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-200 inline-flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5" /> Best: {hud.bestTime.toFixed(1)}s
            </span>
          )}
          <button
            onClick={() => initRace(true)}
            className="neon-btn px-5 py-2.5 rounded-xl text-white text-xs font-mono font-black cursor-pointer inline-flex items-center gap-1.5 uppercase tracking-wide"
          >
            <RotateCcw className="w-3.5 h-3.5" /> {hud.running ? 'Restart 3D Race' : 'Start 3D Race'}
          </button>
        </div>
      </div>

      {/* Ultra-lit Telemetry HUD */}
      <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
        <div className="bg-zinc-950/80 border border-zinc-800 rounded-xl p-2.5">
          <div className="text-[10px] font-mono text-zinc-500">LAP / TIME</div>
          <div className="font-mono text-lg font-black text-white">
            L{hud.lap}/{hud.totalLaps} <span className="text-xs text-[#00f5d4]">{hud.timeSec.toFixed(1)}s</span>
          </div>
        </div>
        <div className="bg-zinc-950/80 border border-zinc-800 rounded-xl p-2.5">
          <div className="text-[10px] font-mono text-zinc-500">SPEED</div>
          <div className="font-mono text-lg font-black text-[#ff47b6]">{hud.speedKmh} <span className="text-[11px] font-normal text-zinc-500">km/h</span></div>
        </div>
        <div className="bg-zinc-950/80 border border-zinc-800 rounded-xl p-2.5">
          <div className="flex justify-between text-[10px] font-mono text-zinc-500">
            <span>TYRE GRIP</span>
            <span className={hud.tyre > 55 ? 'text-emerald-400' : hud.tyre > 25 ? 'text-amber-400' : 'text-red-400'}>{hud.tyre}%</span>
          </div>
          <div className="h-2 bg-zinc-800 rounded-full mt-2 overflow-hidden">
            <div
              className={`h-full transition-all ${hud.tyre > 55 ? 'bg-emerald-400 shadow-[0_0_10px_#34d399]' : hud.tyre > 25 ? 'bg-amber-400' : 'bg-red-500 shadow-[0_0_10px_#ef4444]'}`}
              style={{ width: `${hud.tyre}%` }}
            />
          </div>
        </div>
        <div className="bg-zinc-950/80 border border-zinc-800 rounded-xl p-2.5">
          <div className="flex justify-between text-[10px] font-mono text-zinc-500">
            <span>FUEL</span>
            <span className="text-purple-300">{hud.fuel}%</span>
          </div>
          <div className="h-2 bg-zinc-800 rounded-full mt-2 overflow-hidden">
            <div className="h-full bg-gradient-to-r from-purple-500 to-pink-500 transition-all" style={{ width: `${hud.fuel}%` }} />
          </div>
        </div>
        <div className="bg-zinc-950/80 border border-zinc-800 rounded-xl p-2.5">
          <div className="text-[10px] font-mono text-zinc-500">OVERTAKES</div>
          <div className="font-mono text-lg font-black text-amber-300">{hud.overtakes}</div>
        </div>
        <div className="bg-zinc-950/80 border border-zinc-800 rounded-xl p-2.5">
          <div className="text-[10px] font-mono text-zinc-500">PIT STOPS</div>
          <div className="font-mono text-lg font-black text-[#00f5d4]">{hud.pitStops}</div>
        </div>
      </div>

      {/* Live Radio Banner */}
      <div className={`px-3.5 py-2 rounded-xl text-xs font-mono border flex items-center gap-2 ${
        hud.safetyCar
          ? 'bg-amber-500/20 border-amber-400 text-amber-200'
          : hud.pitOpen
            ? 'bg-[#00f5d4]/15 border-[#00f5d4]/60 text-[#00f5d4]'
            : hud.finished
              ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
              : 'bg-zinc-950/80 border-zinc-800 text-zinc-200'
      }`}>
        {hud.safetyCar && <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />}
        <span>{hud.statusMsg}</span>
      </div>

      {/* 3D Canvas Viewport */}
      <div className="rounded-2xl overflow-hidden border border-[#00f5d4]/30 shadow-[0_0_40px_rgba(255,0,127,0.2)] bg-[#050412] flex justify-center">
        <canvas ref={canvasRef} width={760} height={410} className="w-full max-w-[760px] h-auto touch-none" />
      </div>

      {/* Desktop + Mobile Touch Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1 select-none">
        <div className="flex gap-2">
          <button {...bindTouch('left')} className="px-5 py-3 rounded-xl bg-zinc-900 active:bg-[#ff007f] border border-zinc-700 font-mono text-sm font-black text-white cursor-pointer">
            ◀ A
          </button>
          <button {...bindTouch('right')} className="px-5 py-3 rounded-xl bg-zinc-900 active:bg-[#ff007f] border border-zinc-700 font-mono text-sm font-black text-white cursor-pointer">
            D ▶
          </button>
        </div>
        <button {...bindTouch('boost')} className="px-4 py-3 rounded-xl bg-[#00f5d4]/15 active:bg-[#00f5d4] active:text-black border border-[#00f5d4]/60 font-mono text-xs font-black text-[#00f5d4] cursor-pointer inline-flex items-center gap-1.5">
          <Flame className="w-4 h-4" /> DRS BOOST (SPACE)
        </button>
        <div className="flex gap-2">
          <button {...bindTouch('down')} className="px-4 py-3 rounded-xl bg-zinc-900 active:bg-amber-500 border border-zinc-700 font-mono text-sm font-bold text-white cursor-pointer">
            BRAKE S
          </button>
          <button {...bindTouch('up')} className="neon-btn px-5 py-3 rounded-xl font-mono text-sm font-black text-white cursor-pointer">
            GAS W ▲
          </button>
        </div>
      </div>
    </div>
  )
}

// ============================================================================
// MINIGAME 2: 3D HOLOGRAPHIC PIT CREW 2.0s CHALLENGE (Air-Gun SFX + Sparks!)
// ============================================================================
const WHEELS = [
  { id: 'FL', label: 'Front Left', keyHint: 'Q', pos: 'top-3 left-2.5 sm:top-4 sm:left-4' },
  { id: 'FR', label: 'Front Right', keyHint: 'E', pos: 'top-3 right-2.5 sm:top-4 sm:right-4' },
  { id: 'RL', label: 'Rear Left', keyHint: 'A', pos: 'bottom-3 left-2.5 sm:bottom-4 sm:left-4' },
  { id: 'RR', label: 'Rear Right', keyHint: 'D', pos: 'bottom-3 right-2.5 sm:bottom-4 sm:right-4' },
]

function PitCrewChallenge() {
  const [phase, setPhase] = useState('idle') // idle | changing | release | done
  const [order, setOrder] = useState([])
  const [step, setStep] = useState(0)
  const [elapsedMs, setElapsedMs] = useState(0)
  const [bestMs, setBestMs] = useState(null)
  const [burstWheel, setBurstWheel] = useState(null)
  const [fumble, setFumble] = useState(false)
  const startRef = useRef(0)
  const timerRef = useRef(null)
  const timeoutsRef = useRef([])

  const scheduleTimeout = (fn, ms) => {
    const id = setTimeout(fn, ms)
    timeoutsRef.current.push(id)
  }

  const stopClock = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
    timeoutsRef.current.forEach(clearTimeout)
    timeoutsRef.current = []
  }

  const startStop = () => {
    stopClock()
    window.dispatchEvent(new Event('f1-pitcrew-start'))
    const shuffled = WHEELS.map((w) => w.id)
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
    }
    setOrder(shuffled)
    setStep(0)
    setElapsedMs(0)
    setBurstWheel(null)
    setFumble(false)
    setPhase('changing')
    startRef.current = performance.now()
    timerRef.current = setInterval(() => {
      setElapsedMs(performance.now() - startRef.current)
    }, 25)
  }

  const hitWheel = (wheelId) => {
    if (phase !== 'changing') return
    if (wheelId === order[step]) {
      playAirGun()
      setBurstWheel(wheelId)
      scheduleTimeout(() => setBurstWheel(null), 260)
      const next = step + 1
      setStep(next)
      if (next === order.length) {
        setPhase('release')
      }
    } else {
      playWrong()
      setFumble(true)
      scheduleTimeout(() => setFumble(false), 350)
      startRef.current -= 500
    }
  }

  const releaseCar = () => {
    if (phase !== 'release') return
    stopClock()
    const total = performance.now() - startRef.current
    setElapsedMs(total)
    setPhase('done')
    setBestMs((b) => (b === null || total < b ? total : b))
    playLaunch()
    if (total < 3200) scheduleTimeout(() => playCorrect(), 180)
  }

  useEffect(() => {
    if (phase !== 'changing' && phase !== 'release') return
    const onKey = (e) => {
      if (e.repeat) return
      const k = e.key.toLowerCase()
      if (phase === 'changing') {
        if (k === 'q') hitWheel('FL')
        if (k === 'e') hitWheel('FR')
        if (k === 'a') hitWheel('RL')
        if (k === 'd') hitWheel('RR')
      } else if (phase === 'release' && k === ' ') {
        e.preventDefault()
        releaseCar()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phase, step, order])

  useEffect(() => () => stopClock(), [])

  const sec = (elapsedMs / 1000).toFixed(2)
  const verdict =
    elapsedMs < 2100
      ? { label: '⚡ WORLD RECORD CREW! (Red Bull / McLaren 1.80s level!)', color: 'text-[#00f5d4]' }
      : elapsedMs < 3200
        ? { label: '🏆 PODIUM PIT STOP! Electric release.', color: 'text-emerald-300' }
        : elapsedMs < 5500
          ? { label: '🔧 STUCK WHEEL NUT! Slow, but still a real race stop.', color: 'text-amber-300' }
          : { label: '🚨 OUTLIER STOP! María’s Section 2 just flagged you!', color: 'text-[#ff47b6]' }

  const activeWheel = phase === 'changing' ? order[step] : null

  return (
    <div className="f1-card rounded-2xl p-6 space-y-5 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-mono uppercase text-[#ff47b6]">
            <Wrench className="w-3.5 h-3.5" /> 3D Holographic Pit Box · Air-Gun SFX · Q E A D + Space or Tap
          </div>
          <h3 className="text-2xl font-black prism-text">2.0s Holographic Pit Crew Challenge</h3>
          <p className="text-xs text-zinc-300">
            Hit each glowing wheel in order (wrong wheel = +0.5s fumble!), then slam <strong className="text-[#00f5d4]">GREEN RELEASE</strong>!
          </p>
        </div>
        <div className="flex items-center gap-3">
          {bestMs !== null && (
            <span className="font-mono text-xs px-3 py-1.5 rounded-xl bg-[#00f5d4]/15 border border-[#00f5d4]/50 text-[#00f5d4]">
              Best: {(bestMs / 1000).toFixed(2)}s
            </span>
          )}
          <div className={`font-mono text-3xl font-black min-w-[95px] text-right transition ${fumble ? 'text-red-400 scale-110' : 'text-white'}`}>
            {sec}<span className="text-sm text-zinc-500">s</span>
          </div>
        </div>
      </div>

      {/* 3D Tilted Holographic Pit Box */}
      <div className="pit-3d-stage py-2">
        <div className={`pit-3d-deck relative h-72 rounded-2xl border flex items-center justify-center overflow-hidden transition ${
          phase === 'release'
            ? 'bg-emerald-950/60 border-emerald-400 shadow-[0_0_50px_rgba(16,185,129,0.5)]'
            : fumble
              ? 'bg-red-950/60 border-red-500'
              : 'bg-[#070716] border-[#00f5d4]/35'
        }`}>
          {/* Holographic laser floor grid */}
          <div
            className="absolute inset-0 opacity-35 pointer-events-none"
            style={{
              backgroundImage:
                'linear-gradient(rgba(0,245,212,0.28) 1px, transparent 1px), linear-gradient(90deg, rgba(255,0,127,0.25) 1px, transparent 1px)',
              backgroundSize: '28px 28px',
            }}
          />

          {/* Glowing Pit Box Frame */}
          <div className="absolute inset-x-10 inset-y-6 border-2 border-dashed border-[#00f5d4]/40 rounded-xl pointer-events-none" />

          {/* Glowing 3D Overhead F1 Car */}
          <div className={`relative w-20 sm:w-28 h-44 sm:h-48 rounded-t-full rounded-b-2xl border border-white/25 flex flex-col items-center justify-center transition-transform duration-300 ${
            phase === 'done' ? '-translate-y-48 opacity-30' : ''
          }`}
            style={{
              background: 'linear-gradient(180deg, #ff1e00 0%, #ff007f 55%, #7c3aed 100%)',
              boxShadow: '0 0 36px rgba(255, 0, 127, 0.55)',
            }}
          >
            <div className="w-10 h-14 rounded-full bg-zinc-950 border-2 border-[#00f5d4]" />
            <span className="font-mono text-[11px] font-black text-white mt-2 tracking-widest">F1!</span>
            <div className="w-24 h-3 bg-zinc-950 border border-white/40 rounded mt-4" />
          </div>

          {/* 4 Holographic Wheel Targets */}
          {WHEELS.map((w) => {
            const isTarget = activeWheel === w.id
            const isDone = phase === 'release' || phase === 'done' || (phase === 'changing' && order.indexOf(w.id) < step)
            const isBurst = burstWheel === w.id
            return (
              <button
                key={w.id}
                onClick={() => hitWheel(w.id)}
                disabled={phase !== 'changing'}
                className={`absolute ${w.pos} w-24 sm:w-36 py-2.5 sm:py-3 px-2 sm:px-3 rounded-xl border-2 font-mono transition cursor-pointer ${
                  isBurst
                    ? 'bg-[#00f5d4] text-black border-white scale-115 shadow-[0_0_40px_#00f5d4]'
                    : isTarget
                      ? 'bg-gradient-to-r from-amber-300 via-yellow-300 to-lime-300 text-black border-white scale-105 shadow-[0_0_30px_rgba(250,204,21,0.85)] animate-pulse'
                      : isDone
                        ? 'bg-[#00f5d4]/20 text-[#00f5d4] border-[#00f5d4] shadow-[0_0_16px_rgba(0,245,212,0.4)]'
                        : 'bg-zinc-950/85 text-zinc-400 border-zinc-800'
                }`}
              >
                <div className="text-xs font-black">{w.id} [{w.keyHint}]</div>
                <div className="text-[10px] font-bold opacity-90">{isTarget ? '⚡ BZZZT NOW!' : isDone ? 'LOCKED ✅' : w.label}</div>
              </button>
            )
          })}
        </div>
      </div>

      {/* Controls */}
      {phase === 'idle' && (
        <button
          onClick={startStop}
          className="neon-btn w-full py-3.5 rounded-xl text-white font-black uppercase tracking-wide text-sm cursor-pointer inline-flex items-center justify-center gap-2"
        >
          <Zap className="w-4 h-4" /> Call Car Into Holographic Pit Box!
        </button>
      )}

      {phase === 'changing' && (
        <div className="text-center font-mono text-sm text-amber-300">
          {fumble ? '❌ WRONG WHEEL (+0.5s FUMBLE!)' : `Hit the glowing tyre (${step}/4 locked)...`}
        </div>
      )}

      {phase === 'release' && (
        <button
          onClick={releaseCar}
          className="w-full py-4 rounded-xl bg-gradient-to-r from-[#00f5d4] via-emerald-400 to-[#c8ff00] text-black font-black uppercase tracking-wider text-base cursor-pointer animate-bounce shadow-[0_0_40px_rgba(0,245,212,0.75)]"
        >
          🟢 ULTRA GREEN LIGHT — RELEASE CAR! (SPACE OR TAP)
        </button>
      )}

      {phase === 'done' && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-zinc-950/90 border border-[#00f5d4]/40 rounded-xl p-4">
          <div>
            <div className={`font-black text-base ${verdict.color}`}>{verdict.label}</div>
            <div className="text-xs text-zinc-300 mt-0.5">
              Stationary time: <strong className="text-white">{sec}s</strong> (+ ~21s pit-lane transit = ~{(Number(sec) + 21).toFixed(1)}s in our Ergast dataset!).
            </div>
          </div>
          <button
            onClick={startStop}
            className="neon-btn px-4 py-2.5 rounded-xl text-white text-xs font-mono font-black cursor-pointer shrink-0"
          >
            Another Pit Stop →
          </button>
        </div>
      )}
    </div>
  )
}

export default function F1Arcade() {
  return (
    <div className="space-y-6">
      <HyperNeon3DRace />
      <PitCrewChallenge />
    </div>
  )
}
