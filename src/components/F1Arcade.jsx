import { useEffect, useRef, useState } from 'react'
import { Gamepad2, Wrench, RotateCcw, Trophy, AlertTriangle, Zap, Flame, Brain } from 'lucide-react'
import { playAirGun, playCorrect, playLaunch, playPitPortal, playWrong, secureRandom } from '../utils/fx.js'

const W = 820
const H = 430
const HORIZON = 172
const LAP_DIST = 1100
const ROAD_SEG_LEN = 8
const SLICES = 60

// Live transparent ML Pit-Decision model: sigmoid(w^T x + w0)
function computeMlPitSignal(tyre, fuel, safetyCar, lap, totalLaps, pitStops) {
  const wearStress = (100 - tyre) / 100 // 0..0.95
  const fuelGain = (100 - fuel) / 100 // lighter car = faster
  const scBoost = safetyCar ? 1 : 0
  const finalLapPenalty = lap >= totalLaps ? -2.2 : 0
  const paceDeltaSec = Number((wearStress * 3.8 - fuelGain * 0.85).toFixed(2))

  // Feature contributions (visible to user in real time!)
  const wWear = wearStress * 4.6
  const wSc = scBoost * (wearStress > 0.28 ? 2.1 : 0.45)
  const wFuel = -fuelGain * 0.55
  const wStint = pitStops === 0 && lap >= 2 ? 0.65 : -0.35
  const logit = -2.35 + wWear + wSc + wFuel + wStint + finalLapPenalty
  const prob = Math.round((1 / (1 + Math.exp(-logit))) * 100)

  let call = 'STAY OUT — OPTIMAL PACE'
  let tone = 'stay'
  if (lap >= totalLaps) {
    call = 'FINAL LAP — PUSH TO THE FLAG'
    tone = 'stay'
  } else if (prob >= 72) {
    call = 'BOX THIS LAP! (ML OPTIMAL WINDOW)'
    tone = 'box'
  } else if (prob >= 45) {
    call = 'PIT WINDOW OPENING SOON'
    tone = 'warn'
  }

  return {
    prob,
    call,
    tone,
    paceDeltaSec,
    factors: [
      { name: 'Tyre Wear (x₁)', pct: Math.min(100, Math.round(wearStress * 100)), color: 'from-amber-400 to-red-500' },
      { name: 'Safety Car (x₂)', pct: scBoost ? 100 : 0, color: 'from-amber-300 to-yellow-500' },
      { name: 'Fuel Lightness (x₃)', pct: Math.min(100, Math.round(fuelGain * 100)), color: 'from-purple-400 to-pink-500' },
      { name: 'Lap Window (x₄)', pct: Math.min(100, Math.round((lap / totalLaps) * 100)), color: 'from-[#00f5d4] to-sky-400' },
    ],
  }
}

function drawRoundRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r)
    return
  }
  const rr = Math.min(r, w / 2, h / 2)
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}

function trackCurve(z) {
  return Math.sin(z * 0.0055) * 1.15 + Math.cos(z * 0.011) * 0.55
}

function tyreHexColor(tyre) {
  if (tyre > 55) return '#22c55e'
  if (tyre > 25) return '#f59e0b'
  return '#ff1e00'
}

function tyreTextClass(tyre) {
  if (tyre > 55) return 'text-emerald-400'
  if (tyre > 25) return 'text-amber-400'
  return 'text-red-400'
}

function tyreBarClass(tyre) {
  if (tyre > 55) return 'bg-emerald-400 shadow-[0_0_10px_#34d399]'
  if (tyre > 25) return 'bg-amber-400'
  return 'bg-red-500 shadow-[0_0_10px_#ef4444]'
}

function radioBannerClass(hud) {
  if (hud.safetyCar) return 'bg-amber-500/20 border-amber-400 text-amber-200'
  if (hud.ml.tone === 'box') return 'bg-[#00f5d4]/20 border-[#00f5d4] text-[#00f5d4]'
  if (hud.finished) return 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
  return 'bg-zinc-950/80 border-zinc-800 text-zinc-200'
}

function mlCallToneClass(tone) {
  if (tone === 'box') return 'bg-[#00f5d4]/20 border-[#00f5d4] text-[#00f5d4] animate-pulse'
  if (tone === 'warn') return 'bg-amber-500/20 border-amber-400 text-amber-200'
  return 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
}

function drawSkyAndHorizon(ctx, s, nowMs) {
  const sky = ctx.createLinearGradient(0, 0, 0, HORIZON)
  if (s.safetyCar) {
    sky.addColorStop(0, '#1c1104')
    sky.addColorStop(0.55, '#78350f')
    sky.addColorStop(1, '#f59e0b')
  } else {
    sky.addColorStop(0, '#04030e')
    sky.addColorStop(0.48, '#1a0938')
    sky.addColorStop(0.84, '#6b0f5e')
    sky.addColorStop(1, '#ff007f')
  }
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, W, HORIZON + 2)

  ctx.fillStyle = '#ffffff'
  for (let i = 0; i < 48; i++) {
    const sx = (((i * 197 + Math.floor(s.playerX * -30)) % W) + W) % W
    const sy = (i * 53) % (HORIZON - 36)
    ctx.globalAlpha = (0.35 + 0.65 * Math.sin(nowMs * 0.004 + i)) * 0.9
    ctx.fillRect(sx, sy, (i % 2) + 1.2, (i % 2) + 1.2)
  }
  ctx.globalAlpha = 1

  const sunX = W * 0.5 - trackCurve(s.dist) * 52
  const sunY = HORIZON - 26
  const sunGrad = ctx.createLinearGradient(sunX, sunY - 60, sunX, sunY + 40)
  sunGrad.addColorStop(0, s.safetyCar ? '#fef08a' : '#fde047')
  sunGrad.addColorStop(0.52, s.safetyCar ? '#f59e0b' : '#ff007f')
  sunGrad.addColorStop(1, s.safetyCar ? '#b45309' : '#7c3aed')
  ctx.save()
  ctx.beginPath()
  ctx.arc(sunX, sunY, 58, 0, Math.PI * 2)
  ctx.fillStyle = sunGrad
  ctx.shadowColor = s.safetyCar ? '#f59e0b' : '#ff007f'
  ctx.shadowBlur = 34
  ctx.fill()
  ctx.restore()

  ctx.fillStyle = s.safetyCar ? '#78350f' : '#260b45'
  for (let sy = sunY + 4; sy < sunY + 54; sy += 8) {
    ctx.fillRect(sunX - 62, sy, 124, 2.6)
  }

  ctx.beginPath()
  ctx.moveTo(0, HORIZON)
  for (let mx = 0; mx <= W; mx += 32) {
    const mh = 18 + Math.abs(Math.sin((mx + s.playerX * 52) * 0.017)) * 36
    ctx.lineTo(mx, HORIZON - mh)
  }
  ctx.lineTo(W, HORIZON)
  ctx.closePath()
  ctx.fillStyle = '#0a071d'
  ctx.fill()
  ctx.strokeStyle = s.safetyCar ? 'rgba(251,191,36,0.7)' : 'rgba(0,245,212,0.68)'
  ctx.lineWidth = 1.6
  ctx.stroke()

  const gnd = ctx.createLinearGradient(0, HORIZON, 0, H)
  gnd.addColorStop(0, '#140826')
  gnd.addColorStop(1, '#05060d')
  ctx.fillStyle = gnd
  ctx.fillRect(0, HORIZON, W, H - HORIZON)
}

function drawQuad(ctx, x1, y1, w1, x2, y2, w2, fillStyle) {
  ctx.beginPath()
  ctx.moveTo(x2 - w2, y2)
  ctx.lineTo(x2 + w2, y2)
  ctx.lineTo(x1 + w1, y1)
  ctx.lineTo(x1 - w1, y1)
  ctx.closePath()
  ctx.fillStyle = fillStyle
  ctx.fill()
}

function drawRoadSliceExtras(ctx, s, p1, p2, alt, i, hueBase) {
  const segLapPos = (p1.segIdx * ROAD_SEG_LEN) % LAP_DIST
  if (segLapPos > LAP_DIST * 0.72 && segLapPos < LAP_DIST * 0.96) {
    ctx.beginPath()
    ctx.moveTo(p2.centerX + p2.roadW * 1.14, p2.y)
    ctx.lineTo(p2.centerX + p2.roadW * 1.76, p2.y)
    ctx.lineTo(p1.centerX + p1.roadW * 1.76, p1.y)
    ctx.lineTo(p1.centerX + p1.roadW * 1.14, p1.y)
    ctx.closePath()
    ctx.fillStyle = alt ? 'rgba(0, 245, 212, 0.52)' : 'rgba(0, 245, 212, 0.24)'
    ctx.fill()
  }

  if (segLapPos < ROAD_SEG_LEN * 2) {
    drawQuad(ctx, p1.centerX, p1.y, p1.roadW, p2.centerX, p2.y, p2.roadW, '#ffffff')
  }

  // Roadside neon light poles every 6 segments for crisp sense of speed
  if (p1.segIdx % 6 === 0 && i < 42) {
    const poleH = p1.roadW * 0.42
    ctx.strokeStyle = alt ? 'rgba(255, 0, 127, 0.55)' : 'rgba(0, 245, 212, 0.55)'
    ctx.lineWidth = Math.max(1, p1.roadW * 0.015)
    for (const side of [-1.32, 1.32]) {
      const px = p1.centerX + p1.roadW * side
      ctx.beginPath()
      ctx.moveTo(px, p1.y)
      ctx.lineTo(px, p1.y - poleH)
      ctx.stroke()
    }
  }

  // 3D Neon Speed Arches every 14 segments
  if (p1.segIdx % 14 === 0 && i < 40) {
    const archH = p1.roadW * 0.96
    ctx.save()
    ctx.strokeStyle = s.safetyCar ? '#f59e0b' : `hsl(${(hueBase + p1.segIdx * 8) % 360}, 98%, 62%)`
    ctx.lineWidth = Math.max(1.5, p1.roadW * 0.032)
    ctx.shadowColor = ctx.strokeStyle
    ctx.shadowBlur = 16
    ctx.beginPath()
    ctx.moveTo(p1.centerX - p1.roadW * 1.16, p1.y)
    ctx.lineTo(p1.centerX - p1.roadW * 1.16, p1.y - archH)
    ctx.lineTo(p1.centerX + p1.roadW * 1.16, p1.y - archH)
    ctx.lineTo(p1.centerX + p1.roadW * 1.16, p1.y)
    ctx.stroke()
    ctx.restore()
  }

  const sliceZ = i * ROAD_SEG_LEN
  for (const r of s.rivals) {
    const relZ = (((r.z - s.dist) % LAP_DIST) + LAP_DIST) % LAP_DIST
    if (relZ >= sliceZ && relZ < sliceZ + ROAD_SEG_LEN && i < 44) {
      const rx = p1.centerX + r.x * p1.roadW * 0.85
      const rw = Math.max(10, p1.roadW * 0.29)
      const rh = rw * 0.46
      ctx.save()
      ctx.fillStyle = '#090b10'
      ctx.fillRect(rx - rw * 0.56, p1.y - rh * 0.55, rw * 0.22, rh * 0.55)
      ctx.fillRect(rx + rw * 0.34, p1.y - rh * 0.55, rw * 0.22, rh * 0.55)
      ctx.fillStyle = r.color
      ctx.shadowColor = r.color
      ctx.shadowBlur = 12
      ctx.fillRect(rx - rw * 0.44, p1.y - rh * 0.9, rw * 0.88, rh * 0.62)
      ctx.fillStyle = '#090b10'
      ctx.fillRect(rx - rw * 0.46, p1.y - rh * 1.16, rw * 0.92, rh * 0.24)
      ctx.fillStyle = '#ff1e00'
      ctx.fillRect(rx - rw * 0.06, p1.y - rh * 0.52, rw * 0.12, rh * 0.24)
      ctx.restore()
    }
  }
}

function drawRoad3D(ctx, s, nowMs) {
  const hueBase = (nowMs * 0.025) % 360
  const baseSeg = Math.floor(s.dist / ROAD_SEG_LEN)
  const segFrac = (s.dist % ROAD_SEG_LEN) / ROAD_SEG_LEN

  let curveAccum = 0
  let dxAccum = 0
  const proj = []
  for (let i = 0; i < SLICES; i++) {
    const z = i + (1 - segFrac)
    const invZ = 1 / (z * 0.16 + 1)
    const y = HORIZON + (H - HORIZON) * invZ
    const segIdx = baseSeg + i
    curveAccum += trackCurve(segIdx * ROAD_SEG_LEN) * 0.42
    dxAccum += curveAccum
    proj.push({
      y,
      centerX: W * 0.5 + (dxAccum - s.playerX * 270) * invZ,
      roadW: 335 * invZ,
      segIdx,
    })
  }

  for (let i = SLICES - 2; i >= 0; i--) {
    const p1 = proj[i]
    const p2 = proj[i + 1]
    if (p1.y <= HORIZON) continue
    const alt = Math.floor(p1.segIdx / 2) % 2 === 0

    ctx.fillStyle = alt ? '#110824' : '#0a0516'
    ctx.fillRect(0, p2.y, W, p1.y - p2.y + 1)
    drawQuad(ctx, p1.centerX, p1.y, p1.roadW * 1.14, p2.centerX, p2.y, p2.roadW * 1.14, alt ? '#ff1e00' : '#00f5d4')
    drawQuad(ctx, p1.centerX, p1.y, p1.roadW, p2.centerX, p2.y, p2.roadW, alt ? '#1a1d2e' : '#131624')
    if (alt) {
      drawQuad(ctx, p1.centerX, p1.y, p1.roadW * 0.028, p2.centerX, p2.y, p2.roadW * 0.028, s.safetyCar ? '#f59e0b' : 'rgba(255, 0, 127, 0.65)')
    }
    drawRoadSliceExtras(ctx, s, p1, p2, alt, i, hueBase)
  }
}

function drawCockpitTopHud(ctx, s, ml) {
  // Crisp F1 steering-wheel Rev LEDs + Gear + ML Pit Signal right inside the 3D screen
  const barW = 248
  const bx = (W - barW) * 0.5
  ctx.save()
  ctx.fillStyle = 'rgba(5, 6, 14, 0.78)'
  ctx.strokeStyle = ml.tone === 'box' ? '#00f5d4' : 'rgba(255, 255, 255, 0.16)'
  ctx.lineWidth = 1.5
  drawRoundRect(ctx, bx, 10, barW, 44, 12)
  ctx.fill()
  ctx.stroke()

  const rpmRatio = Math.min(1, s.speed / 335)
  const lit = Math.round(rpmRatio * 12)
  for (let i = 0; i < 12; i++) {
    let led = '#1f2937'
    if (i < lit) {
      if (i < 5) led = '#22c55e'
      else if (i < 9) led = '#ef4444'
      else led = '#c084fc'
    }
    ctx.fillStyle = led
    ctx.beginPath()
    ctx.arc(bx + 22 + i * 18.5, 22, 4, 0, Math.PI * 2)
    ctx.fill()
  }

  const gear = Math.max(1, Math.min(8, Math.ceil(s.speed / 42)))
  ctx.fillStyle = '#ffffff'
  ctx.font = '800 12px JetBrains Mono, monospace'
  ctx.textAlign = 'left'
  ctx.fillText(`G${gear} · ${Math.round(s.speed)} KM/H`, bx + 14, 44)
  ctx.fillStyle = ml.tone === 'box' ? '#00f5d4' : '#facc15'
  ctx.textAlign = 'right'
  ctx.fillText(`ML PIT ${ml.prob}%`, bx + barW - 14, 44)
  ctx.restore()
}

function drawPlayerCarAndOverlays(ctx, s, keys, nowMs, ml) {
  const lapPos = s.dist % LAP_DIST
  const pitZone = lapPos > LAP_DIST * 0.72 && lapPos < LAP_DIST * 0.96

  // Speed streaks at >235 km/h for visceral clarity
  if (s.speed > 235 && s.running) {
    ctx.save()
    ctx.strokeStyle = keys.boost ? 'rgba(0, 245, 212, 0.45)' : 'rgba(255, 255, 255, 0.22)'
    ctx.lineWidth = 1.5
    for (let i = 0; i < 8; i++) {
      const side = i % 2 === 0 ? 1 : -1
      const y0 = HORIZON + 20 + ((i * 37 + nowMs * 0.25) % (H - HORIZON - 25))
      const x0 = W * 0.5 + side * (230 + (i % 4) * 35)
      ctx.beginPath()
      ctx.moveTo(x0, y0)
      ctx.lineTo(x0 + side * 46, y0 + 20)
      ctx.stroke()
    }
    ctx.restore()
  }

  drawCockpitTopHud(ctx, s, ml)

  if (pitZone && s.running && !s.pitUsedThisLap) {
    ctx.save()
    ctx.fillStyle = 'rgba(0, 245, 212, 0.22)'
    ctx.strokeStyle = '#00f5d4'
    ctx.lineWidth = 2
    drawRoundRect(ctx, W - 224, 14, 210, 34, 10)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#00f5d4'
    ctx.font = '800 12px JetBrains Mono, monospace'
    ctx.textAlign = 'center'
    ctx.fillText('PIT PORTAL OPEN → STEER D!', W - 119, 35)
    ctx.restore()
  }

  if (s.safetyCar && s.running) {
    ctx.save()
    ctx.fillStyle = 'rgba(245, 158, 11, 0.3)'
    ctx.strokeStyle = '#fbbf24'
    ctx.lineWidth = 2
    drawRoundRect(ctx, 14, 14, 224, 34, 10)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#fde68a'
    ctx.font = '800 12px JetBrains Mono, monospace'
    ctx.textAlign = 'center'
    ctx.fillText('🚨 SAFETY CAR — CHEAP PIT!', 126, 35)
    ctx.restore()
  }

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

  // Ultra-crisp 3D Rear-View F1 Car
  const steerDir = Number(keys.right) - Number(keys.left)
  const wobble = s.tyre < 30 && s.speed > 90 ? Math.sin(nowMs * 0.04) * 3.5 : 0
  const carX = W * 0.5 + wobble
  const carY = H - 58 + (s.speed > 20 ? Math.sin(nowMs * 0.055) * 1.2 : 0)
  const tyreGlow = tyreHexColor(s.tyre)

  ctx.save()
  ctx.translate(carX, carY)
  ctx.rotate(steerDir * 0.075)

  const ug = ctx.createRadialGradient(0, 26, 6, 0, 26, 84)
  ug.addColorStop(0, s.pitFreeze > 0 ? 'rgba(0, 245, 212, 0.72)' : 'rgba(255, 0, 127, 0.52)')
  ug.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = ug
  ctx.fillRect(-88, 4, 176, 46)

  // Rear wide tyres with animated slick highlight
  ctx.save()
  ctx.fillStyle = '#0c0d12'
  ctx.strokeStyle = tyreGlow
  ctx.lineWidth = 3.2
  ctx.shadowColor = tyreGlow
  ctx.shadowBlur = 14
  drawRoundRect(ctx, -70, -14, 28, 46, 6); ctx.fill(); ctx.stroke()
  drawRoundRect(ctx, 42, -14, 28, 46, 6); ctx.fill(); ctx.stroke()
  ctx.restore()

  // Diffuser & sidepod carbon base
  ctx.fillStyle = '#0f121c'
  drawRoundRect(ctx, -46, 12, 92, 14, 4)
  ctx.fill()

  // Main painted F1 chassis
  const bodyGrad = ctx.createLinearGradient(-44, -22, 44, 24)
  bodyGrad.addColorStop(0, '#ff1e00')
  bodyGrad.addColorStop(0.5, '#ff007f')
  bodyGrad.addColorStop(1, '#b91c1c')
  ctx.fillStyle = bodyGrad
  ctx.beginPath()
  ctx.moveTo(-44, 18)
  ctx.lineTo(-34, -22)
  ctx.lineTo(34, -22)
  ctx.lineTo(44, 18)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,0.28)'
  ctx.lineWidth = 1.2
  ctx.stroke()

  // Engine cover fin + Halo + Driver Helmet
  ctx.fillStyle = '#0b0e18'
  ctx.beginPath()
  ctx.arc(0, -25, 13.5, Math.PI, 0)
  ctx.fill()
  ctx.fillStyle = '#00f5d4'
  ctx.beginPath()
  ctx.arc(0, -25, 7, 0, Math.PI * 2)
  ctx.fill()

  // DRS Rear Wing (visibly opens up when holding SPACE!)
  const drsLift = keys.boost ? -5 : 0
  ctx.save()
  ctx.fillStyle = '#090b10'
  ctx.strokeStyle = keys.boost ? '#00f5d4' : '#ffffff'
  ctx.lineWidth = 2
  ctx.shadowColor = keys.boost ? '#00f5d4' : '#ff007f'
  ctx.shadowBlur = keys.boost ? 22 : 10
  drawRoundRect(ctx, -56, -34 + drsLift, 112, 13, 4)
  ctx.fill()
  ctx.stroke()
  // Endplates
  ctx.fillStyle = '#ff1e00'
  ctx.fillRect(-58, -36, 4, 22)
  ctx.fillRect(54, -36, 4, 22)
  ctx.restore()

  // FIA Rain Light + Active Brake Glow (S)
  const brakeOn = keys.down && s.speed > 20
  ctx.save()
  ctx.fillStyle = brakeOn || Math.floor(nowMs / 160) % 2 === 0 ? '#ff1e00' : '#7f1d1d'
  if (brakeOn) {
    ctx.shadowColor = '#ff1e00'
    ctx.shadowBlur = 22
  }
  ctx.fillRect(-4.5, 5, 9, 13)
  ctx.restore()

  if ((keys.up || keys.boost) && s.running && s.pitFreeze <= 0) {
    const fl = (keys.boost ? 28 : 15) + secureRandom() * 10
    ctx.fillStyle = keys.boost ? '#00f5d4' : '#fb923c'
    ctx.beginPath()
    ctx.moveTo(-10, 23)
    ctx.lineTo(0, 23 + fl)
    ctx.lineTo(10, 23)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()

  if (s.pitFreeze > 0) {
    ctx.fillStyle = 'rgba(0, 245, 212, 0.22)'
    ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = '#ffffff'
    ctx.font = '900 26px JetBrains Mono, monospace'
    ctx.textAlign = 'center'
    ctx.shadowColor = '#00f5d4'
    ctx.shadowBlur = 24
    ctx.fillText('⚡ HYPER PIT STOP — FRESH TYRES! ⚡', W * 0.5, H * 0.44)
    ctx.shadowBlur = 0
  } else if (s.flashAlpha > 0 && s.flashColor) {
    ctx.fillStyle = s.flashColor
    ctx.globalAlpha = s.flashAlpha
    ctx.fillRect(0, 0, W, H)
    ctx.globalAlpha = 1
  }
}

function stepRivalsAndLaps(s, dt, prevLapIdx) {
  for (const r of s.rivals) {
    r.z += (s.safetyCar ? 105 : 155) * dt
    const rel = (((r.z - s.dist) % LAP_DIST) + LAP_DIST) % LAP_DIST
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

  const newLapIdx = Math.floor(s.dist / LAP_DIST)
  if (newLapIdx <= prevLapIdx) return
  s.lap += 1
  s.pitUsedThisLap = false
  if (s.lap > s.totalLaps) {
    s.finished = true
    s.running = false
    playCorrect()
    const syncNote = s.followedMl ? 'You matched the ML Co-Pilot pit window!' : 'Next time try pitting when ML reaches ≥72%!'
    s.statusMsg = `🏆 CHEQUERED FLAG! ${s.timeSec.toFixed(1)}s · ${s.overtakes} overtakes · ${syncNote}`
  } else if (s.tyre < 42) {
    s.statusMsg = '⚠️ ML ALERT: Tyre wear climbing — prepare for the CYAN PIT PORTAL!'
  }
}

function stepRacePhysics(s, k, dt, mlProb) {
  s.timeSec += dt
  s.flashAlpha = Math.max(0, s.flashAlpha - dt * 2.2)

  s.scTimer -= dt
  if (s.scTimer <= 0) {
    s.safetyCar = !s.safetyCar
    s.scTimer = s.safetyCar ? 6.5 : 10 + secureRandom() * 6
    s.statusMsg = s.safetyCar
      ? '🚨 SAFETY CAR! Watch the ML Pit Probability spike — steer right for a 1.0s stop!'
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
      s.statusMsg = '🔥 FRESH SOFT TYRES (100% GRIP) — ML PROBABILITY RESET!'
    }
    return
  }

  if (pitZone && s.playerX > 1.02 && !s.pitUsedThisLap && s.tyre < 95) {
    s.pitFreeze = s.safetyCar ? 1.0 : 1.85
    if (mlProb >= 50) s.followedMl = true
    playPitPortal()
    s.statusMsg = s.safetyCar ? '⚡ SAFETY CAR PIT TUNNEL (1.0s)!' : '🔧 PIT PORTAL ENGAGED — SWAPPING ALL 4 WHEELS!'
    return
  }

  const offTrack = s.playerX < -1.08 || (s.playerX > 1.08 && !pitZone)
  const grip = 0.48 + 0.52 * (s.tyre / 100)
  const fuelBonus = 1 + (100 - s.fuel) * 0.0009
  const drs = k.boost && !s.safetyCar && !offTrack ? 1.14 : 1.0
  const maxSpd = (offTrack ? 130 : 315) * grip * fuelBonus * drs * (s.safetyCar ? 0.65 : 1.0)

  if (k.up || k.boost) {
    s.speed = s.speed > maxSpd ? Math.max(maxSpd, s.speed - 220 * dt) : Math.min(maxSpd, s.speed + (offTrack ? 90 : 210) * grip * dt)
  } else if (k.down) {
    s.speed = Math.max(0, s.speed - 290 * dt)
  } else {
    s.speed = Math.max(0, s.speed - 75 * dt)
  }

  const curvePush = trackCurve(s.dist) * (s.speed / 315) * 0.52
  const steerPower = (1.55 + (s.tyre < 30 ? -0.45 : 0)) * (s.speed / 240 + 0.25)
  if (k.left) s.playerX -= steerPower * dt
  if (k.right) s.playerX += steerPower * dt
  s.playerX = Math.max(-1.45, Math.min(pitZone ? 1.5 : 1.45, s.playerX - curvePush * dt))

  const prevLapIdx = Math.floor(s.dist / LAP_DIST)
  s.dist += s.speed * 0.72 * dt

  const spdFrac = s.speed / 315
  const wear = (offTrack ? 12 : 4.6) * spdFrac * (k.boost ? 1.35 : 1) * (s.safetyCar ? 0.35 : 1)
  s.tyre = Math.max(5, s.tyre - wear * dt)
  s.fuel = Math.max(5, s.fuel - 1.7 * spdFrac * dt)

  if (s.speed > 130 && (k.left !== k.right || s.tyre < 35 || k.boost)) {
    let color = '#facc15'
    if (s.tyre < 35) color = '#ff1e00'
    else if (k.boost) color = '#00f5d4'
    s.particles.push({
      x: W * 0.5 + (secureRandom() - 0.5) * 90,
      y: H - 36,
      vx: (secureRandom() - 0.5) * 180,
      vy: -30 - secureRandom() * 80,
      life: 0.7,
      size: 2 + secureRandom() * 2.5,
      color,
    })
  }

  stepRivalsAndLaps(s, dt, prevLapIdx)
}

function HyperNeon3DRace() {
  const canvasRef = useRef(null)
  const keysRef = useRef({ up: false, down: false, left: false, right: false, boost: false })
  const stateRef = useRef(null)

  const initialMl = computeMlPitSignal(100, 100, false, 1, 5, 0)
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
    ml: initialMl,
    statusMsg: 'Press START RACE or W / ↑! Watch the Live ML Co-Pilot on the right calculate your pit window in real time!',
  })

  const initRace = (startNow = false) => {
    stateRef.current = {
      running: startNow,
      finished: false,
      dist: 0,
      playerX: 0,
      speed: 0,
      tyre: 100,
      fuel: 100,
      lap: 1,
      totalLaps: 5,
      timeSec: 0,
      pitStops: 0,
      pitFreeze: 0,
      pitUsedThisLap: false,
      followedMl: false,
      overtakes: 0,
      safetyCar: false,
      scTimer: 9 + secureRandom() * 6,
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
        ? 'LIGHTS OUT! Hold W / ↑ (+ SPACE DRS). Follow the Live ML Co-Pilot to time your pit stop!'
        : 'Press START RACE or W / ↑ to enter the 4K Retina 3D Circuit!',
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
      ml: computeMlPitSignal(100, 100, false, 1, 5, 0),
      statusMsg: stateRef.current.statusMsg,
    }))
    if (startNow) playLaunch()
  }

  useEffect(() => {
    initRace(false)

    // Configure HiDPI Retina backing buffer for razor-sharp 3D lines & text
    const canvas = canvasRef.current
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    if (canvas) {
      canvas.width = W * dpr
      canvas.height = H * dpr
    }

    const onKey = (down) => (e) => {
      const k = e.key.toLowerCase()
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k) && stateRef.current?.running) {
        e.preventDefault()
      }
      if (k === 'w' || k === 'arrowup') {
        keysRef.current.up = down
        if (down && stateRef.current && !stateRef.current.running && !stateRef.current.finished) initRace(true)
      }
      if (k === 's' || k === 'arrowdown') keysRef.current.down = down
      if (k === 'a' || k === 'arrowleft') keysRef.current.left = down
      if (k === 'd' || k === 'arrowright') keysRef.current.right = down
      if (k === ' ') keysRef.current.boost = down
    }
    const kd = onKey(true)
    const ku = onKey(false)
    const clearKeys = () => { keysRef.current = { up: false, down: false, left: false, right: false, boost: false } }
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

    const loop = (ts) => {
      const dt = Math.min(0.05, (ts - lastTs) / 1000)
      lastTs = ts
      const s = stateRef.current
      const ml = s
        ? computeMlPitSignal(s.tyre, s.fuel, s.safetyCar, Math.min(s.lap, s.totalLaps), s.totalLaps, s.pitStops)
        : initialMl

      if (s?.running && !s.finished) {
        stepRacePhysics(s, keysRef.current, dt, ml.prob)
      }
      if (s) {
        for (const pt of s.particles) {
          pt.x += pt.vx * dt
          pt.y += pt.vy * dt
          pt.life -= dt * 1.8
        }
        s.particles = s.particles.filter((p) => p.life > 0).slice(-45)
        const ctx = canvasRef.current?.getContext('2d')
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
          drawSkyAndHorizon(ctx, s, ts)
          drawRoad3D(ctx, s, ts)
          drawPlayerCarAndOverlays(ctx, s, keysRef.current, ts, ml)
        }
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
          bestTime: s.finished && (prev.bestTime === null || s.timeSec < prev.bestTime) ? s.timeSec : prev.bestTime,
          ml,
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
            <Gamepad2 className="w-3.5 h-3.5" /> 4K Retina 3D Engine + Live Machine Learning Co-Pilot
          </div>
          <h3 className="text-2xl font-black prism-text">3D Neon Grand Prix × Live ML Brain</h3>
          <p className="text-xs text-zinc-300 mt-0.5">
            Drive with <kbd className="px-1.5 py-0.5 rounded bg-zinc-800 text-white font-mono">W A S D</kbd> / Arrows + <kbd className="px-1.5 py-0.5 rounded bg-zinc-800 text-[#00f5d4] font-mono">SPACE</kbd> DRS. Watch the <strong className="text-[#00f5d4]">Live ML Co-Pilot</strong> on the right react to your tyres, fuel & Safety Car in real time!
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

      {/* Telemetry HUD Strip */}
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
            <span className={tyreTextClass(hud.tyre)}>{hud.tyre}%</span>
          </div>
          <div className="h-2 bg-zinc-800 rounded-full mt-2 overflow-hidden">
            <div className={`h-full transition-all ${tyreBarClass(hud.tyre)}`} style={{ width: `${hud.tyre}%` }} />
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
      <div className={`px-3.5 py-2 rounded-xl text-xs font-mono border flex items-center gap-2 ${radioBannerClass(hud)}`}>
        {hud.safetyCar && <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />}
        <span>{hud.statusMsg}</span>
      </div>

      {/* Split Viewport: 4K Retina 3D Game (Left) + LIVE ML CO-PILOT BRAIN (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        <div className="xl:col-span-8 rounded-2xl overflow-hidden border border-[#00f5d4]/40 shadow-[0_0_45px_rgba(255,0,127,0.22)] bg-[#04030e] flex items-center justify-center">
          <canvas
            ref={canvasRef}
            style={{ aspectRatio: `${W} / ${H}` }}
            className="w-full h-auto touch-none block"
          />
        </div>

        {/* LIVE MACHINE LEARNING CO-PILOT PANEL */}
        <aside className="xl:col-span-4 bg-zinc-950/90 border border-white/12 rounded-2xl p-4 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="inline-flex items-center gap-1.5 text-xs font-mono uppercase text-[#00f5d4]">
                <Brain className="w-4 h-4" /> Live ML Co-Pilot
              </div>
              <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-zinc-400">
                σ(wᵀx + w₀)
              </span>
            </div>

            {/* Live Pit Probability Gauge */}
            <div className="bg-zinc-900/90 border border-zinc-800 rounded-xl p-3 space-y-2">
              <div className="flex items-baseline justify-between">
                <span className="text-[11px] font-mono text-zinc-400">PIT NOW PROBABILITY</span>
                <span className="font-mono text-2xl font-black text-white">{hud.ml.prob}%</span>
              </div>
              <div className="h-3 bg-zinc-950 rounded-full overflow-hidden border border-zinc-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-amber-400 to-[#00f5d4] transition-all duration-150"
                  style={{ width: `${hud.ml.prob}%` }}
                />
              </div>
              <div className={`text-center font-mono text-[11px] font-black px-2.5 py-1.5 rounded-lg border ${mlCallToneClass(hud.ml.tone)}`}>
                {hud.ml.call}
              </div>
            </div>

            {/* Live Feature Vector Inputs */}
            <div className="space-y-2">
              <div className="text-[10px] font-mono uppercase text-zinc-500">
                What the AI Reads Every Frame (Features x)
              </div>
              {hud.ml.factors.map((f) => (
                <div key={f.name} className="space-y-1">
                  <div className="flex justify-between text-[11px] font-mono">
                    <span className="text-zinc-300">{f.name}</span>
                    <span className="text-white font-bold">{f.pct}%</span>
                  </div>
                  <div className="h-1.5 bg-zinc-900 rounded-full overflow-hidden">
                    <div className={`h-full bg-gradient-to-r ${f.color} transition-all duration-150`} style={{ width: `${f.pct}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Fuel-Corrected Pace Explanation */}
          <div className="bg-zinc-900/70 border border-zinc-800 rounded-xl p-3 text-[11px] text-zinc-300 space-y-1">
            <div className="flex justify-between font-mono">
              <span className="text-zinc-400">Net Pace Delta (wear − fuel):</span>
              <span className={hud.ml.paceDeltaSec > 1.2 ? 'text-red-400 font-bold' : 'text-[#00f5d4] font-bold'}>
                {hud.ml.paceDeltaSec >= 0 ? `+${hud.ml.paceDeltaSec}s` : `${hud.ml.paceDeltaSec}s`}/lap
              </span>
            </div>
            <p className="text-zinc-400 leading-relaxed">
              Just like our real notebooks (<code className="text-zinc-200">01 §3B</code> &amp; <code className="text-zinc-200">02</code>), the AI weighs <strong>tyre degradation</strong> against <strong>fuel burn</strong> and <strong>Safety Car</strong> timing to recommend the exact lap to pit!
            </p>
          </div>
        </aside>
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
// MINIGAME 2: 3D HOLOGRAPHIC PIT CREW 2.0s CHALLENGE
// ============================================================================
const WHEELS = [
  { id: 'FL', label: 'Front Left', keyHint: 'Q', pos: 'top-3 left-2.5 sm:top-4 sm:left-4' },
  { id: 'FR', label: 'Front Right', keyHint: 'E', pos: 'top-3 right-2.5 sm:top-4 sm:right-4' },
  { id: 'RL', label: 'Rear Left', keyHint: 'A', pos: 'bottom-3 left-2.5 sm:bottom-4 sm:left-4' },
  { id: 'RR', label: 'Rear Right', keyHint: 'D', pos: 'bottom-3 right-2.5 sm:bottom-4 sm:right-4' },
]

function pitVerdict(ms) {
  if (ms < 2100) return { label: '⚡ WORLD RECORD CREW! (Red Bull / McLaren 1.80s level!)', color: 'text-[#00f5d4]' }
  if (ms < 3200) return { label: '🏆 PODIUM PIT STOP! Electric release.', color: 'text-emerald-300' }
  if (ms < 5500) return { label: '🔧 STUCK WHEEL NUT! Slow, but still a real race stop.', color: 'text-amber-300' }
  return { label: '🚨 OUTLIER STOP! María’s Section 2 just flagged you!', color: 'text-[#ff47b6]' }
}

function pitDeckTone(phase, fumble) {
  if (phase === 'release') return 'bg-emerald-950/60 border-emerald-400 shadow-[0_0_50px_rgba(16,185,129,0.5)]'
  if (fumble) return 'bg-red-950/60 border-red-500'
  return 'bg-[#070716] border-[#00f5d4]/35'
}

function wheelButtonTone(isBurst, isTarget, isDone) {
  if (isBurst) return 'bg-[#00f5d4] text-black border-white scale-115 shadow-[0_0_40px_#00f5d4]'
  if (isTarget) return 'bg-gradient-to-r from-amber-300 via-yellow-300 to-lime-300 text-black border-white scale-105 shadow-[0_0_30px_rgba(250,204,21,0.85)] animate-pulse'
  if (isDone) return 'bg-[#00f5d4]/20 text-[#00f5d4] border-[#00f5d4] shadow-[0_0_16px_rgba(0,245,212,0.4)]'
  return 'bg-zinc-950/85 text-zinc-400 border-zinc-800'
}

function wheelSubLabel(isTarget, isDone, fallback) {
  if (isTarget) return '⚡ BZZZT NOW!'
  if (isDone) return 'LOCKED ✅'
  return fallback
}

function PitCrewChallenge() {
  const [phase, setPhase] = useState('idle')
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
    timeoutsRef.current.push(setTimeout(fn, ms))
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
      const j = Math.floor(secureRandom() * (i + 1))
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
      if (next === order.length) setPhase('release')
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
    const keyToWheel = { q: 'FL', e: 'FR', a: 'RL', d: 'RR' }
    const onKey = (e) => {
      if (e.repeat) return
      const k = e.key.toLowerCase()
      if (phase === 'changing' && keyToWheel[k]) {
        hitWheel(keyToWheel[k])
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
  const verdict = pitVerdict(elapsedMs)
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

      <div className="pit-3d-stage py-2">
        <div className={`pit-3d-deck relative h-72 rounded-2xl border flex items-center justify-center overflow-hidden transition ${pitDeckTone(phase, fumble)}`}>
          <div
            className="absolute inset-0 opacity-35 pointer-events-none"
            style={{
              backgroundImage:
                'linear-gradient(rgba(0,245,212,0.28) 1px, transparent 1px), linear-gradient(90deg, rgba(255,0,127,0.25) 1px, transparent 1px)',
              backgroundSize: '28px 28px',
            }}
          />
          <div className="absolute inset-x-10 inset-y-6 border-2 border-dashed border-[#00f5d4]/40 rounded-xl pointer-events-none" />

          <div
            className={`relative w-20 sm:w-28 h-44 sm:h-48 rounded-t-full rounded-b-2xl border border-white/25 flex flex-col items-center justify-center transition-transform duration-300 ${
              phase === 'done' ? '-translate-y-48 opacity-30' : ''
            }`}
            style={{
              background: 'linear-gradient(180deg, #ff1e00 0%, #ff007f 55%, #7c3aed 100%)',
              boxShadow: '0 0 36px rgba(255, 0, 127, 0.55)',
            }}
          >
            <div className="w-8 sm:w-10 h-12 sm:h-14 rounded-full bg-zinc-950 border-2 border-[#00f5d4]" />
            <span className="font-mono text-[11px] font-black text-white mt-2 tracking-widest">F1!</span>
            <div className="w-18 sm:w-24 h-3 bg-zinc-950 border border-white/40 rounded mt-4" />
          </div>

          {WHEELS.map((w) => {
            const isTarget = activeWheel === w.id
            const isDone = phase === 'release' || phase === 'done' || (phase === 'changing' && order.indexOf(w.id) < step)
            const isBurst = burstWheel === w.id
            return (
              <button
                key={w.id}
                onClick={() => hitWheel(w.id)}
                disabled={phase !== 'changing'}
                className={`absolute ${w.pos} w-24 sm:w-36 py-2.5 sm:py-3 px-2 sm:px-3 rounded-xl border-2 font-mono transition cursor-pointer ${wheelButtonTone(isBurst, isTarget, isDone)}`}
              >
                <div className="text-xs font-black">{w.id} [{w.keyHint}]</div>
                <div className="text-[10px] font-bold opacity-90">{wheelSubLabel(isTarget, isDone, w.label)}</div>
              </button>
            )
          })}
        </div>
      </div>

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
