import { useEffect, useRef, useState } from 'react'
import { Gamepad2, Wrench, RotateCcw, Trophy, AlertTriangle, Zap } from 'lucide-react'

// ============================================================================
// MINIGAME 1: WASD GRAND PRIX (Canvas 60fps — Tyre Wear, Pit Lane & Safety Car)
// ============================================================================
function WasdGrandPrix() {
  const canvasRef = useRef(null)
  const keysRef = useRef({ up: false, down: false, left: false, right: false })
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
    inPit: false,
    safetyCar: false,
    bestTime: null,
    statusMsg: 'Press START or W / ↑ to race! Enter the cyan PIT LANE when tyres drop.',
  })

  const resetCar = (startImmediately = false) => {
    stateRef.current = {
      x: 340,
      y: 325,
      angle: 0, // facing right
      speed: 0,
      tyre: 100,
      fuel: 100,
      lap: 1,
      totalLaps: 5,
      checkpointTop: false,
      timeSec: 0,
      pitStops: 0,
      pitCooldown: 0,
      pitFreeze: 0,
      safetyCar: false,
      scTimer: 8 + Math.random() * 7,
      running: startImmediately,
      finished: false,
      statusMsg: startImmediately
        ? 'GO! Drive with W A S D or Arrows. Pit in the inner cyan lane when grip drops!'
        : 'Press START to race!',
    }
    setHud((h) => ({
      ...h,
      running: startImmediately,
      finished: false,
      lap: 1,
      speedKmh: 0,
      tyre: 100,
      fuel: 100,
      timeSec: 0,
      pitStops: 0,
      inPit: false,
      safetyCar: false,
      statusMsg: stateRef.current.statusMsg,
    }))
  }

  useEffect(() => {
    resetCar(false)

    const onKey = (down) => (e) => {
      const k = e.key.toLowerCase()
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        if (stateRef.current?.running) e.preventDefault()
      }
      if (k === 'w' || k === 'arrowup') keysRef.current.up = down
      if (k === 's' || k === 'arrowdown') keysRef.current.down = down
      if (k === 'a' || k === 'arrowleft') keysRef.current.left = down
      if (k === 'd' || k === 'arrowright') keysRef.current.right = down
    }
    const kd = onKey(true)
    const ku = onKey(false)
    window.addEventListener('keydown', kd)
    window.addEventListener('keyup', ku)

    let rafId = 0
    let lastTs = performance.now()
    let hudTick = 0

    // Track geometry (680 x 400 canvas, stadium oval)
    const CX = 340
    const CY = 200
    const RX_OUT = 285
    const RY_OUT = 158
    const RX_IN = 185
    const RY_IN = 82

    const isOnTrack = (x, y) => {
      const dx = x - CX
      const dy = y - CY
      const outVal = (dx * dx) / (RX_OUT * RX_OUT) + (dy * dy) / (RY_OUT * RY_OUT)
      const inVal = (dx * dx) / (RX_IN * RX_IN) + (dy * dy) / (RY_IN * RY_IN)
      return outVal <= 1.0 && inVal >= 1.0
    }

    // Inner bottom pit lane box
    const isInPitLane = (x, y) => x >= 245 && x <= 435 && y >= 256 && y <= 292

    const draw = (ctx, s) => {
      ctx.clearRect(0, 0, 680, 400)

      // Dark carbon infield / runoff
      ctx.fillStyle = '#0b1018'
      ctx.fillRect(0, 0, 680, 400)

      // Outer grass/runoff glow
      ctx.save()
      ctx.beginPath()
      ctx.ellipse(CX, CY, RX_OUT + 10, RY_OUT + 10, 0, 0, Math.PI * 2)
      ctx.fillStyle = '#181e2c'
      ctx.fill()

      // Main asphalt ellipse
      ctx.beginPath()
      ctx.ellipse(CX, CY, RX_OUT, RY_OUT, 0, 0, Math.PI * 2)
      ctx.fillStyle = '#242936'
      ctx.fill()
      ctx.lineWidth = 5
      ctx.strokeStyle = '#e10600'
      ctx.setLineDash([14, 14])
      ctx.stroke()
      ctx.setLineDash([])

      // Inner infield cutout
      ctx.beginPath()
      ctx.ellipse(CX, CY, RX_IN, RY_IN, 0, 0, Math.PI * 2)
      ctx.fillStyle = '#0d131d'
      ctx.fill()
      ctx.lineWidth = 4
      ctx.strokeStyle = '#f4f4f5'
      ctx.setLineDash([12, 12])
      ctx.stroke()
      ctx.setLineDash([])

      // Pit Lane shortcut strip (bottom inside)
      ctx.fillStyle = s.pitFreeze > 0 ? 'rgba(0, 210, 190, 0.35)' : 'rgba(0, 210, 190, 0.16)'
      ctx.strokeStyle = '#00d2be'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.roundRect(245, 256, 190, 36, 10)
      ctx.fill()
      ctx.stroke()

      ctx.fillStyle = '#00d2be'
      ctx.font = '700 11px JetBrains Mono, monospace'
      ctx.textAlign = 'center'
      ctx.fillText(s.pitFreeze > 0 ? 'CHANGING TYRES...' : 'PIT LANE (FRESH TYRES)', CX, 278)

      // Start / Finish checkered line at bottom middle (x = 340, y = 290..358)
      for (let row = 0; row < 8; row++) {
        for (let col = 0; col < 2; col++) {
          ctx.fillStyle = (row + col) % 2 === 0 ? '#ffffff' : '#111827'
          ctx.fillRect(334 + col * 6, 294 + row * 8, 6, 8)
        }
      }

      // Direction arrow hint on top straight
      ctx.fillStyle = 'rgba(255,255,255,0.18)'
      ctx.font = '700 12px JetBrains Mono, monospace'
      ctx.fillText('← COUNTER-CLOCKWISE · DRIVE WITH WASD / ARROWS ←', CX, 78)

      // Center branding + Safety Car banner
      ctx.fillStyle = s.safetyCar ? '#f59e0b' : 'rgba(255,255,255,0.22)'
      ctx.font = '900 18px Inter, sans-serif'
      ctx.fillText(s.safetyCar ? '🚨 SAFETY CAR DEPLOYED!' : 'FORMULAI1! CIRCUIT', CX, CY - 4)
      ctx.fillStyle = s.safetyCar ? '#fde68a' : 'rgba(255,255,255,0.25)'
      ctx.font = '600 11px JetBrains Mono, monospace'
      ctx.fillText(
        s.safetyCar ? 'CHEAP PIT STOP WINDOW OPEN!' : `LAP ${Math.min(s.lap, s.totalLaps)} / ${s.totalLaps}`,
        CX,
        CY + 16,
      )

      // Draw F1 Car
      ctx.translate(s.x, s.y)
      ctx.rotate(s.angle)
      // Rear wing
      ctx.fillStyle = '#111827'
      ctx.fillRect(-15, -8, 4, 16)
      // Body
      ctx.fillStyle = s.tyre < 25 ? '#f97316' : '#e10600'
      ctx.beginPath()
      ctx.roundRect(-12, -5.5, 25, 11, 4)
      ctx.fill()
      // Cockpit / Halo
      ctx.fillStyle = '#090b10'
      ctx.fillRect(-3, -3, 7, 6)
      // Front wing
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(11, -8, 4, 16)
      // Wheels (color reflects tyre wear!)
      const wheelColor = s.tyre > 55 ? '#22c55e' : s.tyre > 25 ? '#f59e0b' : '#ef4444'
      ctx.fillStyle = wheelColor
      ctx.fillRect(-10, -9, 6, 3)
      ctx.fillRect(-10, 6, 6, 3)
      ctx.fillRect(5, -9, 6, 3)
      ctx.fillRect(5, 6, 6, 3)
      ctx.restore()
    }

    const loop = (ts) => {
      const dt = Math.min(0.05, (ts - lastTs) / 1000)
      lastTs = ts
      const s = stateRef.current
      const k = keysRef.current

      if (s && s.running && !s.finished) {
        s.timeSec += dt
        s.pitCooldown = Math.max(0, s.pitCooldown - dt)

        // Random Safety Car toggle
        s.scTimer -= dt
        if (s.scTimer <= 0) {
          s.safetyCar = !s.safetyCar
          s.scTimer = s.safetyCar ? 6.5 : 10 + Math.random() * 8
          s.statusMsg = s.safetyCar
            ? '🚨 SAFETY CAR! Dive into the cyan PIT LANE for a quick stop!'
            : '🟢 GREEN FLAG! Push flat out!'
        }

        const inPit = isInPitLane(s.x, s.y)

        // Pit stop freeze (fresh tyres!)
        if (s.pitFreeze > 0) {
          s.pitFreeze -= dt
          s.speed = 0
          if (s.pitFreeze <= 0) {
            s.tyre = 100
            s.pitStops += 1
            s.pitCooldown = 4.0
            s.statusMsg = s.safetyCar
              ? '⚡ GENIUS SAFETY CAR STOP! Fresh tyres in 1.2s!'
              : '🔧 BOX COMPLETE! Fresh soft tyres fitted (100% grip)!'
          }
        } else {
          // Trigger pit stop when entering pit lane with worn tyres
          if (inPit && s.pitCooldown <= 0 && s.tyre < 92) {
            s.pitFreeze = s.safetyCar ? 1.1 : 2.1
            s.statusMsg = s.safetyCar ? '🔧 QUICK SAFETY CAR PIT STOP...' : '🔧 IN THE BOX! Changing all 4 tyres...'
          }

          const onTrack = isOnTrack(s.x, s.y) || inPit
          const gripFactor = 0.52 + 0.48 * (s.tyre / 100)
          const fuelBonus = 1 + (100 - s.fuel) * 0.0008
          const scCap = s.safetyCar ? 0.65 : 1.0
          const maxSpd = (onTrack ? 235 : 95) * gripFactor * fuelBonus * scCap
          const accel = (onTrack ? 220 : 120) * gripFactor

          if (k.up) s.speed = Math.min(maxSpd, s.speed + accel * dt)
          else if (k.down) s.speed = Math.max(-70, s.speed - 240 * dt)
          else s.speed *= Math.pow(0.35, dt)

          // Steering (worn tyres slide wider!)
          const turnRate = (2.6 + (s.tyre < 30 ? -0.65 : 0)) * (s.speed >= 0 ? 1 : -1)
          if (Math.abs(s.speed) > 10) {
            if (k.left) s.angle -= turnRate * dt
            if (k.right) s.angle += turnRate * dt
          }

          const prevX = s.x
          s.x = Math.max(24, Math.min(656, s.x + Math.cos(s.angle) * s.speed * dt))
          s.y = Math.max(24, Math.min(376, s.y + Math.sin(s.angle) * s.speed * dt))

          // Burn tyres & fuel while moving
          const moveFrac = Math.abs(s.speed) / 235
          const wearRate = (onTrack ? 4.4 : 9.5) * moveFrac * (s.safetyCar ? 0.4 : 1)
          s.tyre = Math.max(5, s.tyre - wearRate * dt)
          s.fuel = Math.max(5, s.fuel - 1.6 * moveFrac * dt)

          // Top checkpoint (y < 140)
          if (s.y < 140) s.checkpointTop = true

          // Crossing start/finish line going right on bottom straight
          if (s.checkpointTop && s.y > 250 && prevX < 340 && s.x >= 340) {
            s.checkpointTop = false
            s.lap += 1
            if (s.lap > s.totalLaps) {
              s.finished = true
              s.running = false
              s.statusMsg = `🏁 CHEQUERED FLAG! Finished 5 laps in ${s.timeSec.toFixed(1)}s (${s.pitStops} pit ${s.pitStops === 1 ? 'stop' : 'stops'})!`
            } else if (s.tyre < 35) {
              s.statusMsg = '⚠️ TYRES CRITICAL! Dive into the cyan PIT LANE next lap!'
            }
          }
        }
      }

      const canvas = canvasRef.current
      if (canvas && s) {
        const ctx = canvas.getContext('2d')
        draw(ctx, s)
      }

      hudTick++
      if (hudTick % 4 === 0 && s) {
        setHud((prev) => ({
          ...prev,
          running: s.running,
          finished: s.finished,
          lap: Math.min(s.lap, s.totalLaps),
          speedKmh: Math.round(Math.abs(s.speed) * 1.4),
          tyre: Math.round(s.tyre),
          fuel: Math.round(s.fuel),
          timeSec: s.timeSec,
          pitStops: s.pitStops,
          inPit: s.pitFreeze > 0,
          safetyCar: s.safetyCar,
          bestTime:
            s.finished && (prev.bestTime === null || s.timeSec < prev.bestTime)
              ? s.timeSec
              : prev.bestTime,
          statusMsg: s.statusMsg,
        }))
      }

      rafId = requestAnimationFrame(loop)
    }

    rafId = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(rafId)
      window.removeEventListener('keydown', kd)
      window.removeEventListener('keyup', ku)
    }
  }, [])

  const bindTouch = (key) => ({
    onPointerDown: (e) => { e.preventDefault(); keysRef.current[key] = true },
    onPointerUp: () => { keysRef.current[key] = false },
    onPointerLeave: () => { keysRef.current[key] = false },
  })

  return (
    <div className="f1-card rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-mono uppercase text-[#e10600]">
            <Gamepad2 className="w-3.5 h-3.5" /> Arcade Mode · No F1 Knowledge Needed
          </div>
          <h3 className="text-xl font-black text-white">WASD Grand Prix — Manage Tyre Wear & Pit!</h3>
          <p className="text-xs text-zinc-400">
            Race 5 laps counter-clockwise with <kbd className="px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-200 font-mono">W A S D</kbd> or Arrow keys. When tyres turn red you lose speed — dive into the <span className="text-[#00d2be] font-semibold">cyan Pit Lane</span> for fresh rubber!
          </p>
        </div>
        <div className="flex items-center gap-2">
          {hud.bestTime !== null && (
            <span className="font-mono text-xs px-3 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-300 inline-flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5" /> Best: {hud.bestTime.toFixed(1)}s
            </span>
          )}
          <button
            onClick={() => resetCar(true)}
            className="px-4 py-2 rounded-xl bg-[#e10600] hover:bg-red-600 text-white text-xs font-mono font-bold cursor-pointer inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" /> {hud.running ? 'Restart Race' : 'Start 5-Lap Race'}
          </button>
        </div>
      </div>

      {/* Live HUD */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        <div className="bg-zinc-900/90 border border-zinc-800 rounded-xl p-2.5">
          <div className="text-[10px] font-mono text-zinc-500">LAP / TIME</div>
          <div className="font-mono text-lg font-black text-white">
            L{hud.lap}/{hud.totalLaps} <span className="text-xs text-zinc-400">{hud.timeSec.toFixed(1)}s</span>
          </div>
        </div>
        <div className="bg-zinc-900/90 border border-zinc-800 rounded-xl p-2.5">
          <div className="text-[10px] font-mono text-zinc-500">SPEED</div>
          <div className="font-mono text-lg font-black text-sky-300">{hud.speedKmh} <span className="text-xs font-normal text-zinc-500">km/h</span></div>
        </div>
        <div className="bg-zinc-900/90 border border-zinc-800 rounded-xl p-2.5">
          <div className="flex justify-between text-[10px] font-mono text-zinc-500">
            <span>TYRE GRIP</span>
            <span className={hud.tyre > 55 ? 'text-emerald-400' : hud.tyre > 25 ? 'text-amber-400' : 'text-red-400'}>{hud.tyre}%</span>
          </div>
          <div className="h-2 bg-zinc-800 rounded-full mt-2 overflow-hidden">
            <div
              className={`h-full transition-all ${hud.tyre > 55 ? 'bg-emerald-400' : hud.tyre > 25 ? 'bg-amber-400' : 'bg-red-500'}`}
              style={{ width: `${hud.tyre}%` }}
            />
          </div>
        </div>
        <div className="bg-zinc-900/90 border border-zinc-800 rounded-xl p-2.5">
          <div className="flex justify-between text-[10px] font-mono text-zinc-500">
            <span>FUEL LOAD</span>
            <span className="text-purple-300">{hud.fuel}%</span>
          </div>
          <div className="h-2 bg-zinc-800 rounded-full mt-2 overflow-hidden">
            <div className="h-full bg-purple-400 transition-all" style={{ width: `${hud.fuel}%` }} />
          </div>
        </div>
        <div className="bg-zinc-900/90 border border-zinc-800 rounded-xl p-2.5 col-span-2 sm:col-span-1">
          <div className="text-[10px] font-mono text-zinc-500">PIT STOPS</div>
          <div className="font-mono text-lg font-black text-[#00d2be]">{hud.pitStops}</div>
        </div>
      </div>

      {/* Status bar */}
      <div className={`px-3.5 py-2 rounded-xl text-xs font-mono border flex items-center gap-2 ${
        hud.safetyCar
          ? 'bg-amber-500/15 border-amber-400/50 text-amber-200'
          : hud.finished
            ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200'
            : 'bg-zinc-900/80 border-zinc-800 text-zinc-300'
      }`}>
        {hud.safetyCar && <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />}
        <span>{hud.statusMsg}</span>
      </div>

      {/* Canvas */}
      <div className="bg-[#070a10] border border-zinc-800 rounded-2xl overflow-hidden flex justify-center">
        <canvas ref={canvasRef} width={680} height={400} className="w-full max-w-[680px] h-auto touch-none" />
      </div>

      {/* Mobile / Touch Controls */}
      <div className="flex items-center justify-between gap-4 pt-1 select-none">
        <div className="flex gap-2">
          <button {...bindTouch('left')} className="px-5 py-3 rounded-xl bg-zinc-900 active:bg-[#e10600] border border-zinc-700 font-mono text-sm font-bold text-white cursor-pointer">
            ◀ A
          </button>
          <button {...bindTouch('right')} className="px-5 py-3 rounded-xl bg-zinc-900 active:bg-[#e10600] border border-zinc-700 font-mono text-sm font-bold text-white cursor-pointer">
            D ▶
          </button>
        </div>
        <div className="text-[11px] font-mono text-zinc-500 hidden sm:block">
          TIP: Light fuel makes you faster — worn tyres slow you down (just like our ML dataset!)
        </div>
        <div className="flex gap-2">
          <button {...bindTouch('down')} className="px-4 py-3 rounded-xl bg-zinc-900 active:bg-amber-600 border border-zinc-700 font-mono text-sm font-bold text-white cursor-pointer">
            BRAKE S
          </button>
          <button {...bindTouch('up')} className="px-5 py-3 rounded-xl bg-[#e10600] active:bg-red-500 border border-red-500 font-mono text-sm font-bold text-white cursor-pointer">
            GAS W ▲
          </button>
        </div>
      </div>
    </div>
  )
}

// ============================================================================
// MINIGAME 2: 2.0s PIT CREW REFLEX CHALLENGE (Q/E/A/D + SPACE or Tap Wheels)
// ============================================================================
const WHEELS = [
  { id: 'FL', label: 'Front Left', keyHint: 'Q', pos: 'top-3 left-3' },
  { id: 'FR', label: 'Front Right', keyHint: 'E', pos: 'top-3 right-3' },
  { id: 'RL', label: 'Rear Left', keyHint: 'A', pos: 'bottom-3 left-3' },
  { id: 'RR', label: 'Rear Right', keyHint: 'D', pos: 'bottom-3 right-3' },
]

function PitCrewChallenge() {
  const [phase, setPhase] = useState('idle') // idle | changing | release | done | penalty
  const [order, setOrder] = useState([])
  const [step, setStep] = useState(0)
  const [elapsedMs, setElapsedMs] = useState(0)
  const [bestMs, setBestMs] = useState(null)
  const startRef = useRef(0)
  const timerRef = useRef(null)

  const stopClock = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
  }

  const startStop = () => {
    stopClock()
    const shuffled = [...WHEELS.map((w) => w.id)].sort(() => Math.random() - 0.5)
    setOrder(shuffled)
    setStep(0)
    setElapsedMs(0)
    setPhase('changing')
    startRef.current = performance.now()
    timerRef.current = setInterval(() => {
      setElapsedMs(performance.now() - startRef.current)
    }, 25)
  }

  const hitWheel = (wheelId) => {
    if (phase !== 'changing') return
    if (wheelId === order[step]) {
      const next = step + 1
      setStep(next)
      if (next === order.length) {
        setPhase('release')
      }
    } else {
      // Wrong wheel = +0.5s wheel-nut fumble!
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
  }

  useEffect(() => {
    const onKey = (e) => {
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
  })

  useEffect(() => () => stopClock(), [])

  const sec = (elapsedMs / 1000).toFixed(2)
  const verdict =
    elapsedMs < 2100
      ? { label: '⚡ WORLD RECORD CREW! (McLaren / Red Bull 1.80s level)', color: 'text-emerald-400' }
      : elapsedMs < 3200
        ? { label: '🏆 PODIUM PIT STOP! Fast & clean release.', color: 'text-[#00d2be]' }
        : elapsedMs < 5500
          ? { label: '🔧 STUCK WHEEL NUT! Slow, but still a valid stop.', color: 'text-amber-300' }
          : { label: '🚨 OUTLIER STOP! María’s Section 2 just flagged you!', color: 'text-red-400' }

  const activeWheel = phase === 'changing' ? order[step] : null

  return (
    <div className="f1-card rounded-2xl p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-mono uppercase text-amber-400">
            <Wrench className="w-3.5 h-3.5" /> Reflex Challenge · Keyboard (Q E A D + Space) or Tap
          </div>
          <h3 className="text-xl font-black text-white">2.0s Pit Crew Reflex Challenge</h3>
          <p className="text-xs text-zinc-400">
            Change each glowing tyre in order (wrong wheel = +0.5s fumble!), then slam <strong className="text-emerald-400">GREEN RELEASE</strong>!
          </p>
        </div>
        <div className="flex items-center gap-3">
          {bestMs !== null && (
            <span className="font-mono text-xs px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300">
              Best: {(bestMs / 1000).toFixed(2)}s
            </span>
          )}
          <div className="font-mono text-3xl font-black text-white min-w-[95px] text-right">
            {sec}<span className="text-sm text-zinc-500">s</span>
          </div>
        </div>
      </div>

      {/* Overhead Pit Box Arena */}
      <div className="relative h-64 bg-[#070a10] border border-zinc-800 rounded-2xl flex items-center justify-center overflow-hidden">
        {/* Pit box painted lines */}
        <div className="absolute inset-x-10 inset-y-6 border-2 border-dashed border-zinc-800 rounded-xl pointer-events-none" />

        {/* Overhead F1 car silhouette */}
        <div className="relative w-24 h-44 bg-gradient-to-b from-[#e10600] to-red-800 rounded-t-full rounded-b-xl border border-red-400/40 flex flex-col items-center justify-center shadow-lg shadow-red-950/50">
          <div className="w-8 h-12 rounded-full bg-zinc-950 border border-zinc-700" />
          <span className="font-mono text-[10px] font-bold text-white/80 mt-2">F1!</span>
        </div>

        {/* 4 Interactive Wheel Buttons */}
        {WHEELS.map((w) => {
          const isTarget = activeWheel === w.id
          const isDone = phase === 'release' || phase === 'done' || (phase === 'changing' && order.indexOf(w.id) < step)
          return (
            <button
              key={w.id}
              onClick={() => hitWheel(w.id)}
              disabled={phase !== 'changing'}
              className={`absolute ${w.pos} w-28 sm:w-36 py-3 px-3 rounded-xl border-2 font-mono transition cursor-pointer ${
                isTarget
                  ? 'bg-amber-400 text-black border-white scale-105 shadow-lg shadow-amber-500/40 animate-pulse'
                  : isDone
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/60'
                    : 'bg-zinc-900/90 text-zinc-400 border-zinc-800'
              }`}
            >
              <div className="text-xs font-black">{w.id} [{w.keyHint}]</div>
              <div className="text-[10px] opacity-80">{isTarget ? 'CHANGE NOW!' : isDone ? 'FITTED ✅' : w.label}</div>
            </button>
          )
        })}
      </div>

      {/* Controls / Release / Result */}
      {phase === 'idle' && (
        <button
          onClick={startStop}
          className="w-full py-3.5 rounded-xl bg-[#e10600] hover:bg-red-600 text-white font-black uppercase tracking-wide text-sm cursor-pointer inline-flex items-center justify-center gap-2"
        >
          <Zap className="w-4 h-4" /> Call Car Into Pit Box!
        </button>
      )}

      {phase === 'changing' && (
        <div className="text-center font-mono text-sm text-amber-300">
          Tap or press the glowing tyre ({step}/4 fitted)...
        </div>
      )}

      {phase === 'release' && (
        <button
          onClick={releaseCar}
          className="w-full py-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-black uppercase tracking-wider text-base cursor-pointer animate-bounce shadow-lg shadow-emerald-900/40"
        >
          🟢 GREEN LIGHT — RELEASE CAR! (PRESS SPACE OR TAP)
        </button>
      )}

      {phase === 'done' && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-zinc-900/90 border border-zinc-800 rounded-xl p-4">
          <div>
            <div className={`font-black text-base ${verdict.color}`}>{verdict.label}</div>
            <div className="text-xs text-zinc-400 mt-0.5">
              Stationary time: <strong className="text-white">{sec}s</strong> (plus ~21s driving through the pit lane = ~{(Number(sec) + 21).toFixed(1)}s total in our dataset!)
            </div>
          </div>
          <button
            onClick={startStop}
            className="px-4 py-2.5 rounded-xl bg-[#e10600] hover:bg-red-600 text-white text-xs font-mono font-bold cursor-pointer shrink-0"
          >
            Run Another Pit Stop →
          </button>
        </div>
      )}
    </div>
  )
}

export default function F1Arcade() {
  return (
    <div className="space-y-6">
      <WasdGrandPrix />
      <PitCrewChallenge />
    </div>
  )
}
