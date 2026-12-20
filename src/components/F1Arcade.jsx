import { useEffect, useRef, useState } from 'react'
import { RotateCcw, AlertTriangle, Flame } from 'lucide-react'
import { playAirGun, playCorrect, playLaunch, playPitPortal, playWrong, secureRandom } from '../utils/fx.js'
import MlPitCopilot, { computeMlPitSignal } from './MlPitCopilot.jsx'

const W = 820
const H = 430
const HORIZON = 172
const LAP_DIST = 1100
const ROAD_SEG_LEN = 8
const SLICES = 60

// Official Pirelli dry-compound color & physics profile (Heilmeier et al., IEEE ITSC 2018)
const COMPOUNDS = {
  S: { code: 'S', name: 'Soft', hex: '#DA291C', gripMult: 1.04, wearMult: 1.24, next: 'M' },
  M: { code: 'M', name: 'Medium', hex: '#FFD100', gripMult: 1.0, wearMult: 1.0, next: 'H' },
  H: { code: 'H', name: 'Hard', hex: '#F0F0F0', gripMult: 0.95, wearMult: 0.76, next: 'S' },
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

function tyreTextClass(tyre) {
  if (tyre > 55) return 'text-emerald-400'
  if (tyre > 25) return 'text-amber-400'
  return 'text-[#e11d1d]'
}

function tyreBarClass(tyre) {
  if (tyre > 55) return 'bg-emerald-500'
  if (tyre > 25) return 'bg-amber-400'
  return 'bg-[#e11d1d]'
}

function radioBannerClass(hud) {
  if (hud.safetyCar) return 'bg-amber-500/10 border-amber-500/35 text-amber-200'
  if (hud.ml.tone === 'box') return 'bg-[#e11d1d]/12 border-[#e11d1d]/40 text-zinc-100'
  if (hud.finished) return 'bg-emerald-500/10 border-emerald-500/35 text-emerald-200'
  return 'bg-[#1b1e24] border-white/[0.08] text-zinc-300'
}

function lapDeltaClass(tag) {
  if (tag === 'purple') return 'text-purple-400'
  if (tag === 'green') return 'text-emerald-400'
  return 'text-zinc-400'
}

function drawSkyAndHorizon(ctx, s) {
  const sky = ctx.createLinearGradient(0, 0, 0, HORIZON)
  if (s.safetyCar) {
    sky.addColorStop(0, '#14110b')
    sky.addColorStop(0.65, '#2b2010')
    sky.addColorStop(1, '#4c3514')
  } else {
    sky.addColorStop(0, '#0a0c12')
    sky.addColorStop(0.62, '#141925')
    sky.addColorStop(1, '#222836')
  }
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, W, HORIZON + 2)

  const glowX = W * 0.5 - trackCurve(s.dist) * 44
  const lightWash = ctx.createRadialGradient(glowX, HORIZON, 10, glowX, HORIZON, 240)
  lightWash.addColorStop(0, s.safetyCar ? 'rgba(245,158,11,0.22)' : 'rgba(229,231,235,0.10)')
  lightWash.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = lightWash
  ctx.fillRect(0, 0, W, HORIZON)

  ctx.beginPath()
  ctx.moveTo(0, HORIZON)
  for (let mx = 0; mx <= W; mx += 40) {
    const mh = 12 + Math.abs(Math.sin((mx + s.playerX * 48) * 0.014)) * 22
    ctx.lineTo(mx, HORIZON - mh)
  }
  ctx.lineTo(W, HORIZON)
  ctx.closePath()
  ctx.fillStyle = '#0e1016'
  ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,0.08)'
  ctx.lineWidth = 1
  ctx.stroke()

  const gnd = ctx.createLinearGradient(0, HORIZON, 0, H)
  gnd.addColorStop(0, '#111318')
  gnd.addColorStop(1, '#0b0c10')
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

function drawRoadSliceExtras(ctx, s, p1, p2, alt, i) {
  const segLapPos = (p1.segIdx * ROAD_SEG_LEN) % LAP_DIST
  if (segLapPos > LAP_DIST * 0.72 && segLapPos < LAP_DIST * 0.96) {
    ctx.beginPath()
    ctx.moveTo(p2.centerX + p2.roadW * 1.14, p2.y)
    ctx.lineTo(p2.centerX + p2.roadW * 1.74, p2.y)
    ctx.lineTo(p1.centerX + p1.roadW * 1.74, p1.y)
    ctx.lineTo(p1.centerX + p1.roadW * 1.14, p1.y)
    ctx.closePath()
    ctx.fillStyle = alt ? '#1f2937' : '#161e29'
    ctx.fill()
    ctx.strokeStyle = '#38bdf8'
    ctx.lineWidth = Math.max(1, p1.roadW * 0.016)
    ctx.beginPath()
    ctx.moveTo(p2.centerX + p2.roadW * 1.14, p2.y)
    ctx.lineTo(p1.centerX + p1.roadW * 1.14, p1.y)
    ctx.stroke()
  }

  if (segLapPos < ROAD_SEG_LEN * 2) {
    drawQuad(ctx, p1.centerX, p1.y, p1.roadW, p2.centerX, p2.y, p2.roadW, '#e5e7eb')
  }

  if (p1.segIdx % 7 === 0 && i < 42) {
    const poleH = p1.roadW * 0.45
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)'
    ctx.lineWidth = Math.max(1, p1.roadW * 0.012)
    for (const side of [-1.32, 1.32]) {
      const px = p1.centerX + p1.roadW * side
      ctx.beginPath()
      ctx.moveTo(px, p1.y)
      ctx.lineTo(px, p1.y - poleH)
      ctx.stroke()
      ctx.fillStyle = s.safetyCar ? '#f59e0b' : 'rgba(243, 244, 246, 0.7)'
      ctx.fillRect(px - 2, p1.y - poleH, 4, 2)
    }
  }

  if (p1.segIdx % 18 === 0 && i < 38) {
    const archH = p1.roadW * 0.88
    ctx.strokeStyle = s.safetyCar ? '#d97706' : 'rgba(255, 255, 255, 0.28)'
    ctx.lineWidth = Math.max(1.5, p1.roadW * 0.025)
    ctx.beginPath()
    ctx.moveTo(p1.centerX - p1.roadW * 1.18, p1.y)
    ctx.lineTo(p1.centerX - p1.roadW * 1.18, p1.y - archH)
    ctx.lineTo(p1.centerX + p1.roadW * 1.18, p1.y - archH)
    ctx.lineTo(p1.centerX + p1.roadW * 1.18, p1.y)
    ctx.stroke()
  }

  const sliceZ = i * ROAD_SEG_LEN
  for (const r of s.rivals) {
    const relZ = (((r.z - s.dist) % LAP_DIST) + LAP_DIST) % LAP_DIST
    if (relZ >= sliceZ && relZ < sliceZ + ROAD_SEG_LEN && i < 44) {
      const rx = p1.centerX + r.x * p1.roadW * 0.85
      const rw = Math.max(10, p1.roadW * 0.29)
      const rh = rw * 0.46
      ctx.fillStyle = '#090b10'
      ctx.fillRect(rx - rw * 0.56, p1.y - rh * 0.55, rw * 0.22, rh * 0.55)
      ctx.fillRect(rx + rw * 0.34, p1.y - rh * 0.55, rw * 0.22, rh * 0.55)
      ctx.fillStyle = r.color
      ctx.fillRect(rx - rw * 0.44, p1.y - rh * 0.9, rw * 0.88, rh * 0.62)
      ctx.fillStyle = '#111318'
      ctx.fillRect(rx - rw * 0.46, p1.y - rh * 1.16, rw * 0.92, rh * 0.24)
      ctx.fillStyle = '#e11d1d'
      ctx.fillRect(rx - rw * 0.06, p1.y - rh * 0.52, rw * 0.12, rh * 0.24)
    }
  }
}

function drawRoad3D(ctx, s) {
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

    ctx.fillStyle = alt ? '#12151b' : '#0e1015'
    ctx.fillRect(0, p2.y, W, p1.y - p2.y + 1)
    drawQuad(ctx, p1.centerX, p1.y, p1.roadW * 1.13, p2.centerX, p2.y, p2.roadW * 1.13, alt ? '#dc2626' : '#d4d4d8')
    drawQuad(ctx, p1.centerX, p1.y, p1.roadW, p2.centerX, p2.y, p2.roadW, alt ? '#23262f' : '#1e2129')
    if (alt) {
      drawQuad(ctx, p1.centerX, p1.y, p1.roadW * 0.022, p2.centerX, p2.y, p2.roadW * 0.022, s.safetyCar ? '#f59e0b' : 'rgba(255, 255, 255, 0.24)')
    }
    drawRoadSliceExtras(ctx, s, p1, p2, alt, i)
  }
}

function buildTowerOrder(s) {
  const entries = [
    { code: 'MAT', color: '#e11d1d', compound: s.compound, dist: s.dist, isPlayer: true },
    ...s.rivals.map((r) => ({ code: r.code, color: r.color, compound: r.compound, dist: r.z, isPlayer: false })),
  ]
  entries.sort((a, b) => b.dist - a.dist)
  const leaderDist = entries[0].dist
  return entries.map((e, idx) => ({
    ...e,
    pos: idx + 1,
    gapSec: idx === 0 ? 0 : Math.min(99.9, (leaderDist - e.dist) / 180),
  }))
}

// Authentic FIA/FOM vertical scanline timing tower (top-left of viewport)
function drawFiaTimingTower(ctx, s) {
  const order = buildTowerOrder(s)
  const x = 14
  const y = 12
  const tw = 166
  const rowH = 20
  const headerH = 20
  const th = headerH + order.length * rowH + 4

  ctx.save()
  ctx.fillStyle = 'rgba(13, 14, 17, 0.88)'
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)'
  ctx.lineWidth = 1
  drawRoundRect(ctx, x, y, tw, th, 7)
  ctx.fill()
  ctx.stroke()

  ctx.fillStyle = '#9ca3af'
  ctx.font = '500 10px IBM Plex Mono, monospace'
  ctx.textAlign = 'left'
  ctx.fillText(`FIA TIMING  L${Math.min(s.lap, s.totalLaps)}/${s.totalLaps}`, x + 8, y + 14)

  order.forEach((row, i) => {
    const ry = y + headerH + i * rowH
    if (row.isPlayer) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.09)'
      ctx.fillRect(x + 2, ry, tw - 4, rowH - 1)
    }
    ctx.fillStyle = '#9ca3af'
    ctx.font = '500 10px IBM Plex Mono, monospace'
    ctx.textAlign = 'right'
    ctx.fillText(String(row.pos), x + 16, ry + 13)

    // Team color bar
    ctx.fillStyle = row.color
    ctx.fillRect(x + 22, ry + 4, 3, 12)

    // Uppercase 3-letter FIA driver code
    ctx.fillStyle = row.isPlayer ? '#ffffff' : '#d4d4d8'
    ctx.font = row.isPlayer ? '600 11px IBM Plex Mono, monospace' : '500 11px IBM Plex Mono, monospace'
    ctx.textAlign = 'left'
    ctx.fillText(row.code, x + 30, ry + 13)

    // Pirelli compound ring
    const compHex = COMPOUNDS[row.compound]?.hex || '#FFD100'
    ctx.strokeStyle = compHex
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.arc(x + 76, ry + 9.5, 5.5, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = compHex
    ctx.font = '600 8px IBM Plex Mono, monospace'
    ctx.textAlign = 'center'
    ctx.fillText(row.compound, x + 76, ry + 12.2)

    // Interval / gap in tabular-nums
    ctx.textAlign = 'right'
    ctx.font = '500 10px IBM Plex Mono, monospace'
    if (row.pos === 1) {
      ctx.fillStyle = s.safetyCar ? '#f59e0b' : '#e5e7eb'
      ctx.fillText('LEADER', x + tw - 8, ry + 13)
    } else {
      ctx.fillStyle = '#9ca3af'
      ctx.fillText(`+${row.gapSec.toFixed(1)}s`, x + tw - 8, ry + 13)
    }
  })
  ctx.restore()
}

function drawCockpitTopHud(ctx, s, ml) {
  const barW = 248
  const bx = (W - barW) * 0.5
  ctx.save()
  ctx.fillStyle = 'rgba(13, 14, 17, 0.88)'
  ctx.strokeStyle = ml.tone === 'box' ? '#e11d1d' : 'rgba(255, 255, 255, 0.14)'
  ctx.lineWidth = 1
  drawRoundRect(ctx, bx, 12, barW, 44, 8)
  ctx.fill()
  ctx.stroke()

  const rpmRatio = Math.min(1, s.speed / 335)
  const lit = Math.round(rpmRatio * 12)
  for (let i = 0; i < 12; i++) {
    let led = '#262a33'
    if (i < lit) {
      if (i < 5) led = '#22c55e'
      else if (i < 9) led = '#e11d1d'
      else led = '#38bdf8'
    }
    ctx.fillStyle = led
    ctx.beginPath()
    ctx.arc(bx + 22 + i * 18.5, 24, 3.5, 0, Math.PI * 2)
    ctx.fill()
  }

  const gear = Math.max(1, Math.min(8, Math.ceil(s.speed / 42)))
  ctx.fillStyle = '#f3f4f6'
  ctx.font = '600 12px IBM Plex Mono, monospace'
  ctx.textAlign = 'left'
  ctx.fillText(`G${gear}  ${Math.round(s.speed)} km/h`, bx + 14, 46)
  ctx.fillStyle = ml.tone === 'box' ? '#f87171' : '#9ca3af'
  ctx.textAlign = 'right'
  ctx.fillText(`ML pit ${ml.prob}%`, bx + barW - 14, 46)
  ctx.restore()
}

function drawPlayerCarAndOverlays(ctx, s, keys, nowMs, ml) {
  const lapPos = s.dist % LAP_DIST
  const pitZone = lapPos > LAP_DIST * 0.72 && lapPos < LAP_DIST * 0.96

  if (s.speed > 240 && s.running) {
    ctx.save()
    ctx.strokeStyle = keys.boost ? 'rgba(56, 189, 248, 0.32)' : 'rgba(255, 255, 255, 0.14)'
    ctx.lineWidth = 1
    for (let i = 0; i < 6; i++) {
      const side = i % 2 === 0 ? 1 : -1
      const y0 = HORIZON + 20 + ((i * 41 + nowMs * 0.25) % (H - HORIZON - 25))
      const x0 = W * 0.5 + side * (240 + (i % 3) * 40)
      ctx.beginPath()
      ctx.moveTo(x0, y0)
      ctx.lineTo(x0 + side * 42, y0 + 18)
      ctx.stroke()
    }
    ctx.restore()
  }

  drawFiaTimingTower(ctx, s)
  drawCockpitTopHud(ctx, s, ml)

  if (pitZone && s.running && !s.pitUsedThisLap) {
    ctx.save()
    ctx.fillStyle = 'rgba(13, 14, 17, 0.9)'
    ctx.strokeStyle = '#38bdf8'
    ctx.lineWidth = 1.5
    drawRoundRect(ctx, W - 208, 12, 194, 32, 8)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#e0f2fe'
    ctx.font = '500 11px IBM Plex Mono, monospace'
    ctx.textAlign = 'center'
    ctx.fillText('Pit entry open — steer D', W - 111, 32)
    ctx.restore()
  }

  if (s.safetyCar && s.running) {
    ctx.save()
    ctx.fillStyle = 'rgba(13, 14, 17, 0.92)'
    ctx.strokeStyle = '#f59e0b'
    ctx.lineWidth = 1.5
    drawRoundRect(ctx, W * 0.5 - 104, 62, 208, 28, 7)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#fde68a'
    ctx.font = '600 11px IBM Plex Mono, monospace'
    ctx.textAlign = 'center'
    ctx.fillText('SC DEPLOYED — PIT LOSS 1.0s', W * 0.5, 80)
    ctx.restore()
  }

  for (const pt of s.particles) {
    ctx.save()
    ctx.globalAlpha = Math.max(0, pt.life)
    ctx.fillStyle = pt.color
    ctx.beginPath()
    ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  const steerDir = Number(keys.right) - Number(keys.left)
  const wobble = s.tyre < 30 && s.speed > 90 ? Math.sin(nowMs * 0.04) * 3 : 0
  const carX = W * 0.5 + wobble
  const carY = H - 58 + (s.speed > 20 ? Math.sin(nowMs * 0.055) * 1.1 : 0)
  const tyreRing = COMPOUNDS[s.compound]?.hex || '#FFD100'

  ctx.save()
  ctx.translate(carX, carY)
  ctx.rotate(steerDir * 0.07)

  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)'
  ctx.beginPath()
  ctx.ellipse(0, 26, 74, 14, 0, 0, Math.PI * 2)
  ctx.fill()

  ctx.fillStyle = '#111318'
  ctx.strokeStyle = tyreRing
  ctx.lineWidth = 2.5
  drawRoundRect(ctx, -70, -14, 28, 46, 5); ctx.fill(); ctx.stroke()
  drawRoundRect(ctx, 42, -14, 28, 46, 5); ctx.fill(); ctx.stroke()

  ctx.fillStyle = '#181b22'
  drawRoundRect(ctx, -46, 12, 92, 14, 3)
  ctx.fill()

  const bodyGrad = ctx.createLinearGradient(0, -24, 0, 22)
  bodyGrad.addColorStop(0, '#ef4444')
  bodyGrad.addColorStop(1, '#b91c1c')
  ctx.fillStyle = bodyGrad
  ctx.beginPath()
  ctx.moveTo(-44, 18)
  ctx.lineTo(-34, -22)
  ctx.lineTo(34, -22)
  ctx.lineTo(44, 18)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'
  ctx.lineWidth = 1
  ctx.stroke()

  ctx.fillStyle = '#14161a'
  ctx.beginPath()
  ctx.arc(0, -25, 13, Math.PI, 0)
  ctx.fill()
  ctx.fillStyle = '#e5e7eb'
  ctx.beginPath()
  ctx.arc(0, -25, 6.5, 0, Math.PI * 2)
  ctx.fill()

  const drsLift = keys.boost ? -5 : 0
  ctx.fillStyle = '#111318'
  ctx.strokeStyle = keys.boost ? '#38bdf8' : '#d4d4d8'
  ctx.lineWidth = 1.5
  drawRoundRect(ctx, -56, -34 + drsLift, 112, 13, 3)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#e11d1d'
  ctx.fillRect(-58, -36, 4, 22)
  ctx.fillRect(54, -36, 4, 22)

  const brakeOn = keys.down && s.speed > 20
  ctx.fillStyle = brakeOn || Math.floor(nowMs / 180) % 2 === 0 ? '#ef4444' : '#7f1d1d'
  ctx.fillRect(-4, 5, 8, 12)

  if ((keys.up || keys.boost) && s.running && s.pitFreeze <= 0) {
    const fl = (keys.boost ? 20 : 11) + secureRandom() * 6
    ctx.fillStyle = keys.boost ? '#38bdf8' : '#f97316'
    ctx.beginPath()
    ctx.moveTo(-7, 23)
    ctx.lineTo(0, 23 + fl)
    ctx.lineTo(7, 23)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()

  if (s.pitFreeze > 0) {
    const nextComp = COMPOUNDS[s.compound]?.next || 'M'
    ctx.fillStyle = 'rgba(13, 14, 17, 0.72)'
    ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = '#f3f4f6'
    ctx.font = '600 19px IBM Plex Mono, monospace'
    ctx.textAlign = 'center'
    ctx.fillText(`Pit stop in progress — fitting Pirelli ${COMPOUNDS[nextComp].name} (${nextComp})`, W * 0.5, H * 0.46)
  }
}

function stepRivalsAndLaps(s, dt, prevLapIdx) {
  for (const r of s.rivals) {
    r.z += (s.safetyCar ? 105 : r.pace) * dt
    const rel = (((r.z - s.dist) % LAP_DIST) + LAP_DIST) % LAP_DIST
    if (rel > LAP_DIST - 25 && !r.passed && s.speed > 100) {
      r.passed = true
      s.overtakes += 1
      playCorrect()
      s.statusMsg = `Overtake on ${r.code} completed at ${Math.round(s.speed)} km/h`
    }
    if (rel > 80 && rel < 400) r.passed = false
  }

  const newLapIdx = Math.floor(s.dist / LAP_DIST)
  if (newLapIdx <= prevLapIdx) return

  const split = Number((s.timeSec - s.lapStartTime).toFixed(2))
  s.lapStartTime = s.timeSec
  s.lastLapSec = split
  if (split < s.sessionBestSec) {
    s.sessionBestSec = split
    s.bestLapSec = split
    s.lapDeltaTag = 'purple'
  } else if (s.bestLapSec === null || split < s.bestLapSec) {
    s.bestLapSec = split
    s.lapDeltaTag = 'green'
  } else {
    s.lapDeltaTag = 'std'
  }

  s.lap += 1
  s.pitUsedThisLap = false
  if (s.lap > s.totalLaps) {
    s.finished = true
    s.running = false
    playCorrect()
    const syncNote = s.followedMl ? 'matched ML pit window' : 'try boxing when ML reaches 72%+'
    s.statusMsg = `Chequered flag in ${s.timeSec.toFixed(1)}s · ${s.overtakes} overtakes · ${syncNote}`
  } else if (s.tyre < 42) {
    s.statusMsg = `Lap ${s.lap}: tyre grip low (${Math.round(s.tyre)}%) — watch for pit entry on right`
  }
}

function stepRacePhysics(s, k, dt, mlProb) {
  s.timeSec += dt
  const comp = COMPOUNDS[s.compound] || COMPOUNDS.M

  s.scTimer -= dt
  if (s.scTimer <= 0) {
    s.safetyCar = !s.safetyCar
    s.scTimer = s.safetyCar ? 6.5 : 10 + secureRandom() * 6
    s.statusMsg = s.safetyCar
      ? 'Safety car deployed — pit-lane loss cut to 1.0s'
      : 'Green track — normal race pace resumed'
  }

  const lapPos = s.dist % LAP_DIST
  const pitZone = lapPos > LAP_DIST * 0.72 && lapPos < LAP_DIST * 0.96

  if (s.pitFreeze > 0) {
    s.pitFreeze -= dt
    s.speed = 65
    s.dist += 45 * dt
    if (s.pitFreeze <= 0) {
      s.compound = comp.next
      s.tyre = 100
      s.pitStops += 1
      s.pitUsedThisLap = true
      s.playerX = 0.2
      playLaunch()
      s.statusMsg = `Fresh Pirelli ${COMPOUNDS[s.compound].name} (${s.compound}) fitted — ML P(box) reset`
    }
    return
  }

  if (pitZone && s.playerX > 1.02 && !s.pitUsedThisLap && s.tyre < 95) {
    s.pitFreeze = s.safetyCar ? 1.0 : 1.85
    if (mlProb >= 50) s.followedMl = true
    playPitPortal()
    s.statusMsg = s.safetyCar ? 'Safety car pit stop (1.0s)' : 'In pit box — changing four tyres'
    return
  }

  const offTrack = s.playerX < -1.08 || (s.playerX > 1.08 && !pitZone)
  const grip = (0.48 + 0.52 * (s.tyre / 100)) * comp.gripMult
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
  const wear = (offTrack ? 12 : 4.6) * comp.wearMult * spdFrac * (k.boost ? 1.35 : 1) * (s.safetyCar ? 0.35 : 1)
  s.tyre = Math.max(5, s.tyre - wear * dt)
  s.fuel = Math.max(5, s.fuel - 1.7 * spdFrac * dt)

  if (s.speed > 150 && (k.left !== k.right || s.tyre < 35)) {
    s.particles.push({
      x: W * 0.5 + (secureRandom() - 0.5) * 86,
      y: H - 36,
      vx: (secureRandom() - 0.5) * 140,
      vy: -24 - secureRandom() * 60,
      life: 0.55,
      size: 1.6 + secureRandom() * 1.8,
      color: s.tyre < 35 ? '#ef4444' : '#f59e0b',
    })
  }

  stepRivalsAndLaps(s, dt, prevLapIdx)
}

function HyperNeon3DRace() {
  const canvasRef = useRef(null)
  const keysRef = useRef({ up: false, down: false, left: false, right: false, boost: false })
  const stateRef = useRef(null)
  const [startCompound, setStartCompound] = useState('S')

  const initialMl = computeMlPitSignal(100, 100, false, 1, 5, 0)
  const [hud, setHud] = useState({
    running: false,
    finished: false,
    lap: 1,
    totalLaps: 5,
    speedKmh: 0,
    tyre: 100,
    compound: 'S',
    fuel: 100,
    timeSec: 0,
    lastLapSec: null,
    lapDeltaTag: 'std',
    position: 5,
    pitStops: 0,
    overtakes: 0,
    safetyCar: false,
    pitOpen: false,
    bestTime: null,
    ml: initialMl,
    statusMsg: 'Press Start race or W to drive, or switch the ML Co-Pilot to What-If mode to probe the model.',
  })

  const initRace = (startNow = false, compoundOverride = null) => {
    const compCode = compoundOverride || startCompound
    stateRef.current = {
      running: startNow,
      finished: false,
      dist: 0,
      playerX: 0,
      speed: 0,
      tyre: 100,
      compound: compCode,
      fuel: 100,
      lap: 1,
      totalLaps: 5,
      timeSec: 0,
      lapStartTime: 0,
      lastLapSec: null,
      bestLapSec: null,
      sessionBestSec: 6.4,
      lapDeltaTag: 'std',
      pitStops: 0,
      pitFreeze: 0,
      pitUsedThisLap: false,
      followedMl: false,
      overtakes: 0,
      safetyCar: false,
      scTimer: 9 + secureRandom() * 6,
      particles: [],
      rivals: [
        { code: 'VER', compound: 'M', z: 220, x: -0.45, color: '#3b82f6', pace: 158, passed: false },
        { code: 'HAM', compound: 'H', z: 460, x: 0.4, color: '#00d2be', pace: 154, passed: false },
        { code: 'LEC', compound: 'S', z: 740, x: -0.1, color: '#f59e0b', pace: 151, passed: false },
        { code: 'NOR', compound: 'M', z: 960, x: 0.35, color: '#22c55e', pace: 148, passed: false },
      ],
      statusMsg: startNow
        ? `Lights out on Pirelli ${COMPOUNDS[compCode].name} (${compCode}) — steer right into pit entry when ML reaches 72%+`
        : 'Press Start race or W to drive, or use What-If mode to probe the ML model',
    }
    setHud((prev) => ({
      ...prev,
      running: startNow,
      finished: false,
      lap: 1,
      speedKmh: 0,
      tyre: 100,
      compound: compCode,
      fuel: 100,
      timeSec: 0,
      lastLapSec: null,
      lapDeltaTag: 'std',
      position: 5,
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
    initRace(false, 'S')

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
        if (down && stateRef.current && !stateRef.current.running && !stateRef.current.finished) {
          initRace(true, stateRef.current.compound)
        }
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
        s.particles = s.particles.filter((p) => p.life > 0).slice(-40)
        const ctx = canvasRef.current?.getContext('2d')
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
          drawSkyAndHorizon(ctx, s)
          drawRoad3D(ctx, s)
          drawPlayerCarAndOverlays(ctx, s, keysRef.current, ts, ml)
        }
      }

      tickCount++
      if (tickCount % 4 === 0 && s) {
        const lp = s.dist % LAP_DIST
        const tower = buildTowerOrder(s)
        const playerRow = tower.find((r) => r.isPlayer)
        setHud((prev) => ({
          ...prev,
          running: s.running,
          finished: s.finished,
          lap: Math.min(s.lap, s.totalLaps),
          speedKmh: Math.round(s.speed),
          tyre: Math.round(s.tyre),
          compound: s.compound,
          fuel: Math.round(s.fuel),
          timeSec: s.timeSec,
          lastLapSec: s.lastLapSec,
          lapDeltaTag: s.lapDeltaTag,
          position: playerRow ? playerRow.pos : 5,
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

  const selectCompound = (code) => {
    setStartCompound(code)
    if (stateRef.current && !stateRef.current.running) {
      stateRef.current.compound = code
      setHud((prev) => ({ ...prev, compound: code }))
    }
  }

  const activeComp = COMPOUNDS[hud.compound] || COMPOUNDS.M

  return (
    <div className="f1-card rounded-xl p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-zinc-100">3D circuit simulator with explainable ML co-pilot</h2>
          <p className="text-xs text-zinc-400">
            Drive 5 laps with <span className="keycap">W</span> <span className="keycap">A</span> <span className="keycap">S</span> <span className="keycap">D</span> or arrows, hold <span className="keycap">Space</span> for DRS, or use <span className="text-zinc-200 font-medium">What-If</span> mode to probe the model without steering.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {/* Pirelli starting compound selector */}
          <div className="inline-flex items-center gap-1 rounded-lg bg-[#1b1e24] border border-white/[0.08] p-1">
            {Object.values(COMPOUNDS).map((c) => {
              const active = startCompound === c.code
              return (
                <button
                  key={c.code}
                  onClick={() => selectCompound(c.code)}
                  title={`${c.name}: grip ${c.gripMult}x, wear ${c.wearMult}x`}
                  className={`px-2 py-1 rounded-md text-xs font-mono transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                    active ? 'bg-[#0d0e11] text-zinc-100 border border-white/[0.14]' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: c.hex }} />
                  {c.code}
                </button>
              )
            })}
          </div>
          {hud.bestTime !== null && (
            <span className="font-mono text-xs text-purple-400 tabular-nums">
              Best {hud.bestTime.toFixed(1)}s
            </span>
          )}
          <button
            onClick={() => initRace(true, startCompound)}
            className="btn-accent px-4 h-9 rounded-lg text-xs font-medium cursor-pointer inline-flex items-center gap-2"
          >
            <RotateCcw className="w-4 h-4" strokeWidth={1.5} />
            <span>{hud.running ? 'Restart race' : 'Start 5-lap race'}</span>
          </button>
        </div>
      </div>

      {/* Telemetry Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
        <div className="bg-[#1b1e24] border border-white/[0.08] rounded-lg p-3">
          <div className="text-xs text-zinc-400">Pos / lap</div>
          <div className="font-mono text-base font-medium text-zinc-100 tabular-nums mt-1">
            P{hud.position} <span className="text-xs text-zinc-400">L{hud.lap}/{hud.totalLaps}</span>
          </div>
        </div>
        <div className="bg-[#1b1e24] border border-white/[0.08] rounded-lg p-3">
          <div className="text-xs text-zinc-400">Speed</div>
          <div className="font-mono text-base font-medium text-zinc-100 tabular-nums mt-1">
            {hud.speedKmh} <span className="text-xs text-zinc-500">km/h</span>
          </div>
        </div>
        <div className="bg-[#1b1e24] border border-white/[0.08] rounded-lg p-3">
          <div className="flex justify-between items-center text-xs text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: activeComp.hex }} />
              {activeComp.name}
            </span>
            <span className={`font-mono tabular-nums ${tyreTextClass(hud.tyre)}`}>{hud.tyre}%</span>
          </div>
          <div className="h-1.5 bg-[#0d0e11] rounded-full mt-2.5 overflow-hidden">
            <div className={`h-full transition-[width] duration-150 ${tyreBarClass(hud.tyre)}`} style={{ width: `${hud.tyre}%` }} />
          </div>
        </div>
        <div className="bg-[#1b1e24] border border-white/[0.08] rounded-lg p-3">
          <div className="flex justify-between text-xs text-zinc-400">
            <span>Fuel load</span>
            <span className="font-mono text-zinc-200 tabular-nums">{hud.fuel}%</span>
          </div>
          <div className="h-1.5 bg-[#0d0e11] rounded-full mt-2.5 overflow-hidden">
            <div className="h-full bg-zinc-400 transition-[width] duration-150" style={{ width: `${hud.fuel}%` }} />
          </div>
        </div>
        <div className="bg-[#1b1e24] border border-white/[0.08] rounded-lg p-3">
          <div className="text-xs text-zinc-400">Last lap</div>
          <div className={`font-mono text-base font-medium tabular-nums mt-1 ${lapDeltaClass(hud.lapDeltaTag)}`}>
            {hud.lastLapSec !== null ? `${hud.lastLapSec.toFixed(2)}s` : `${hud.timeSec.toFixed(1)}s`}
          </div>
        </div>
        <div className="bg-[#1b1e24] border border-white/[0.08] rounded-lg p-3">
          <div className="text-xs text-zinc-400">Pit / passes</div>
          <div className="font-mono text-base font-medium text-zinc-100 tabular-nums mt-1">
            {hud.pitStops} <span className="text-xs text-zinc-500">/ {hud.overtakes}</span>
          </div>
        </div>
      </div>

      {/* FIA Race Control Message Bar */}
      <div className={`px-3.5 py-2.5 rounded-lg text-xs font-mono border flex items-center gap-2.5 ${radioBannerClass(hud)}`}>
        <span className="px-1.5 py-0.5 rounded bg-[#0d0e11]/70 border border-white/[0.08] text-[10px] text-zinc-400 shrink-0">
          RCM
        </span>
        {hud.safetyCar && <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" strokeWidth={1.5} />}
        <span className="truncate">{hud.statusMsg}</span>
      </div>

      {/* Split Viewport: 3D Canvas + Explainable ML Co-Pilot */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        <div className="xl:col-span-8 rounded-lg overflow-hidden border border-white/10 bg-[#0a0c12] flex items-center justify-center">
          <canvas
            ref={canvasRef}
            style={{ aspectRatio: `${W} / ${H}` }}
            className="w-full h-auto touch-none block"
          />
        </div>

        <MlPitCopilot
          liveMl={hud.ml}
          liveInputs={{
            tyre: hud.tyre,
            fuel: hud.fuel,
            safetyCar: hud.safetyCar,
            lap: hud.lap,
            totalLaps: hud.totalLaps,
            pitStops: hud.pitStops,
          }}
        />
      </div>

      {/* Controls (touch + mouse) */}
      <div className="flex flex-wrap items-center justify-between gap-3 select-none">
        <div className="flex gap-2">
          <button {...bindTouch('left')} className="px-4 h-10 rounded-lg bg-[#1b1e24] active:bg-zinc-700 border border-white/10 font-mono text-xs font-medium text-zinc-200 cursor-pointer">
            Left (A)
          </button>
          <button {...bindTouch('right')} className="px-4 h-10 rounded-lg bg-[#1b1e24] active:bg-zinc-700 border border-white/10 font-mono text-xs font-medium text-zinc-200 cursor-pointer">
            Right (D)
          </button>
        </div>
        <button {...bindTouch('boost')} className="px-4 h-10 rounded-lg bg-[#1b1e24] active:bg-zinc-700 border border-white/10 font-mono text-xs font-medium text-zinc-200 cursor-pointer inline-flex items-center gap-2">
          <Flame className="w-4 h-4 text-zinc-400" strokeWidth={1.5} />
          <span>DRS (Space)</span>
        </button>
        <div className="flex gap-2">
          <button {...bindTouch('down')} className="px-4 h-10 rounded-lg bg-[#1b1e24] active:bg-zinc-700 border border-white/10 font-mono text-xs font-medium text-zinc-200 cursor-pointer">
            Brake (S)
          </button>
          <button {...bindTouch('up')} className="btn-primary px-5 h-10 rounded-lg font-mono text-xs font-medium cursor-pointer">
            Throttle (W)
          </button>
        </div>
      </div>
    </div>
  )
}

// ============================================================================
// MINIGAME 2: 2.0s PIT CREW REFLEX CHALLENGE
// ============================================================================
const WHEELS = [
  { id: 'FL', label: 'Front left', keyHint: 'Q', pos: 'top-3 left-3 sm:top-4 sm:left-4' },
  { id: 'FR', label: 'Front right', keyHint: 'E', pos: 'top-3 right-3 sm:top-4 sm:right-4' },
  { id: 'RL', label: 'Rear left', keyHint: 'A', pos: 'bottom-3 left-3 sm:bottom-4 sm:left-4' },
  { id: 'RR', label: 'Rear right', keyHint: 'D', pos: 'bottom-3 right-3 sm:bottom-4 sm:right-4' },
]

function pitVerdict(ms) {
  if (ms < 2100) return { label: 'World-record crew pace (under 2.10s)', color: 'text-purple-400' }
  if (ms < 3200) return { label: 'Clean podium stop (2.10–3.20s)', color: 'text-emerald-400' }
  if (ms < 5500) return { label: 'Slow wheel change — still a valid strategic stop', color: 'text-amber-300' }
  return { label: 'Outlier stop duration — flagged by Section 2 rules', color: 'text-[#e11d1d]' }
}

function pitDeckTone(phase, fumble) {
  if (phase === 'release') return 'bg-emerald-950/35 border-emerald-500/50'
  if (fumble) return 'bg-red-950/35 border-[#e11d1d]/60'
  return 'bg-[#0f1116] border-white/10'
}

function wheelButtonTone(isBurst, isTarget, isDone) {
  if (isBurst) return 'bg-emerald-500 text-[#0d0e11] border-emerald-400'
  if (isTarget) return 'bg-[#f3f4f6] text-[#0d0e11] border-white'
  if (isDone) return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
  return 'bg-[#1b1e24] text-zinc-400 border-white/[0.08]'
}

function wheelSubLabel(isTarget, isDone, fallback) {
  if (isTarget) return 'Change now'
  if (isDone) return 'Fitted'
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
      scheduleTimeout(() => setBurstWheel(null), 220)
      const next = step + 1
      setStep(next)
      if (next === order.length) setPhase('release')
    } else {
      playWrong()
      setFumble(true)
      scheduleTimeout(() => setFumble(false), 320)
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
    <div className="f1-card rounded-xl p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-zinc-100">Pit crew timing drill</h2>
          <p className="text-xs text-zinc-400">
            Change each highlighted tyre in order with <span className="keycap">Q</span> <span className="keycap">E</span> <span className="keycap">A</span> <span className="keycap">D</span> or tap, then press <span className="keycap">Space</span> to release. Wrong wheel adds 0.50s.
          </p>
        </div>
        <div className="flex items-baseline gap-4">
          {bestMs !== null && (
            <span className="font-mono text-xs text-purple-400 tabular-nums">
              Best {(bestMs / 1000).toFixed(2)}s
            </span>
          )}
          <div className={`font-mono text-2xl font-semibold tabular-nums min-w-[84px] text-right ${fumble ? 'text-[#e11d1d]' : 'text-zinc-100'}`}>
            {sec}s
          </div>
        </div>
      </div>

      <div className="pit-3d-stage py-1">
        <div className={`pit-3d-deck relative h-64 rounded-lg border flex items-center justify-center overflow-hidden transition-colors ${pitDeckTone(phase, fumble)}`}>
          <div className="absolute inset-x-10 inset-y-6 border border-dashed border-white/15 rounded-lg pointer-events-none" />

          <div
            className={`relative w-20 sm:w-24 h-44 rounded-t-full rounded-b-xl bg-[#b91c1c] border border-white/15 flex flex-col items-center justify-center transition-transform duration-300 ${
              phase === 'done' ? '-translate-y-44 opacity-25' : ''
            }`}
          >
            <div className="w-8 h-12 rounded-full bg-[#0d0e11] border border-white/20" />
            <span className="font-mono text-[10px] text-white/80 mt-2">F1</span>
            <div className="w-16 sm:w-20 h-2.5 bg-[#0d0e11] border border-white/25 rounded mt-3" />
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
                className={`absolute ${w.pos} w-24 sm:w-36 py-2.5 px-3 rounded-lg border font-mono text-left transition-colors cursor-pointer ${wheelButtonTone(isBurst, isTarget, isDone)}`}
              >
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span>{w.id}</span>
                  <span className="opacity-70">{w.keyHint}</span>
                </div>
                <div className="text-[11px] opacity-80 mt-0.5">{wheelSubLabel(isTarget, isDone, w.label)}</div>
              </button>
            )
          })}
        </div>
      </div>

      {phase === 'idle' && (
        <button
          onClick={startStop}
          className="btn-primary w-full h-10 rounded-lg text-xs font-medium cursor-pointer"
        >
          Call car into pit box
        </button>
      )}

      {phase === 'changing' && (
        <div className="text-center font-mono text-xs text-zinc-400">
          {fumble ? 'Wrong wheel (+0.50s penalty)' : `${step} of 4 tyres fitted`}
        </div>
      )}

      {phase === 'release' && (
        <button
          onClick={releaseCar}
          className="w-full h-11 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#0d0e11] font-medium text-sm cursor-pointer transition-colors"
        >
          Green light — release car (Space)
        </button>
      )}

      {phase === 'done' && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#1b1e24] border border-white/[0.08] rounded-lg p-4">
          <div className="space-y-0.5">
            <div className={`text-sm font-medium ${verdict.color}`}>{verdict.label}</div>
            <div className="text-xs text-zinc-400 font-mono tabular-nums">
              Stationary {sec}s · approx. {(Number(sec) + 21).toFixed(1)}s total pit-lane transit
            </div>
          </div>
          <button
            onClick={startStop}
            className="btn-primary px-4 h-9 rounded-lg text-xs font-medium cursor-pointer shrink-0"
          >
            Run another stop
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
