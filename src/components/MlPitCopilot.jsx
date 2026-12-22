import { useState } from 'react'
import { Brain, SlidersHorizontal, Radio, RotateCcw } from 'lucide-react'

const BOX_THRESHOLD_PCT = 72
const INTERCEPT_W0 = -2.35
const WEAR_WEIGHT = 4.6

function sigmoid(z) {
  return 1 / (1 + Math.exp(-z))
}

function evalLogitAndProb(tyre, fuel, safetyCar, lap, totalLaps, pitStops) {
  const wearStress = (100 - tyre) / 100
  const fuelGain = (100 - fuel) / 100
  const scBoost = safetyCar ? 1 : 0
  const finalLapPenalty = lap >= totalLaps ? -2.2 : 0
  const wWear = wearStress * WEAR_WEIGHT
  const wSc = scBoost * (wearStress > 0.28 ? 2.1 : 0.45)
  const wFuel = -fuelGain * 0.55
  const wStint = pitStops === 0 && lap >= 2 ? 0.65 : -0.35
  const logit = INTERCEPT_W0 + wWear + wSc + wFuel + wStint + finalLapPenalty
  const prob = Math.round(sigmoid(logit) * 100)
  return { wearStress, fuelGain, wWear, wSc, wFuel, wStint, finalLapPenalty, logit, prob }
}

// Exact discrete counterfactual search over tyre in [5..100] so the piecewise
// Safety Car interaction (wearStress > 0.28) never causes linear-approximation error.
function buildCounterfactual(tyre, fuel, safetyCar, lap, totalLaps, pitStops, prob) {
  if (lap >= totalLaps) {
    return 'Final lap: pit loss exceeds any tyre gain, so the policy locks Stay out.'
  }

  const altProb = evalLogitAndProb(tyre, fuel, !safetyCar, lap, totalLaps, pitStops).prob

  if (prob < BOX_THRESHOLD_PCT) {
    let flipTyre = null
    for (let t = Math.floor(tyre) - 1; t >= 5; t--) {
      if (evalLogitAndProb(t, fuel, safetyCar, lap, totalLaps, pitStops).prob >= BOX_THRESHOLD_PCT) {
        flipTyre = t
        break
      }
    }
    if (flipTyre !== null) {
      const delta = Math.round(tyre) - flipTyre
      const scSuffix = !safetyCar && altProb >= BOX_THRESHOLD_PCT ? ' (or a Safety Car flips it immediately).' : '.'
      return `Counterfactual: tyre grip must drop to ${flipTyre}% (-${delta} pts) to flip to Box${scSuffix}`
    }
    if (!safetyCar && altProb >= BOX_THRESHOLD_PCT) {
      return `Counterfactual: deploying a Safety Car flips P(box) from ${prob}% to ${altProb}% (Box).`
    }
    return 'Counterfactual: no tyre wear state in [5%, 100%] reaches 72% under current stint settings.'
  }

  let stayTyre = null
  for (let t = Math.ceil(tyre) + 1; t <= 100; t++) {
    if (evalLogitAndProb(t, fuel, safetyCar, lap, totalLaps, pitStops).prob < BOX_THRESHOLD_PCT) {
      stayTyre = t
      break
    }
  }
  if (stayTyre !== null) {
    const delta = stayTyre - Math.round(tyre)
    const scSuffix = safetyCar && altProb < BOX_THRESHOLD_PCT ? ` (or green flag drops P(box) to ${altProb}%).` : '.'
    return `Counterfactual: +${delta} pts more grip (at ${stayTyre}%) flips the call back to Stay out${scSuffix}`
  }
  if (safetyCar && altProb < BOX_THRESHOLD_PCT) {
    return `Counterfactual: without the Safety Car discount, P(box) drops to ${altProb}% (Stay out).`
  }
  return 'Counterfactual: multiple risk factors remain above the 72% threshold across [5%, 100%].'
}

// Didactic transparent logistic policy for the 5-lap simulator physics: sigmoid(w^T x + w0).
// Weights are hand-calibrated for educational explainability (not MLE-fitted to Ergast CSVs,
// which lack live tyre-grip % and fuel % telemetry channels).
export function computeMlPitSignal(tyre, fuel, safetyCar, lap, totalLaps, pitStops) {
  const { wearStress, fuelGain, wWear, wSc, wFuel, wStint, finalLapPenalty, logit, prob } = evalLogitAndProb(
    tyre,
    fuel,
    safetyCar,
    lap,
    totalLaps,
    pitStops,
  )
  const paceDeltaSec = Number((wearStress * 3.8 - fuelGain * 0.85).toFixed(2))

  let call = 'Stay out — optimal pace'
  let tone = 'stay'
  if (lap >= totalLaps) {
    call = 'Final lap — stay out to flag'
    tone = 'stay'
  } else if (prob >= BOX_THRESHOLD_PCT) {
    call = 'Box this lap — pit window'
    tone = 'box'
  } else if (prob >= 45) {
    call = 'Pit window opening soon'
    tone = 'warn'
  }

  const contributions = [
    { name: 'Tyre wear', code: 'x1', value: Number(wWear.toFixed(2)), raw: `${Math.round(wearStress * 100)}%` },
    { name: 'Safety car', code: 'x2', value: Number(wSc.toFixed(2)), raw: safetyCar ? 'SC on' : 'Green' },
    { name: 'Fuel burned', code: 'x3', value: Number(wFuel.toFixed(2)), raw: `${Math.round(fuelGain * 100)}%` },
    { name: 'Stint / lap', code: 'x4', value: Number((wStint + finalLapPenalty).toFixed(2)), raw: `L${lap}/${totalLaps}` },
  ]

  return {
    prob,
    intercept: INTERCEPT_W0,
    logit: Number(logit.toFixed(2)),
    call,
    tone,
    paceDeltaSec,
    contributions,
    counterfactual: buildCounterfactual(tyre, fuel, safetyCar, lap, totalLaps, pitStops, prob),
  }
}

function mlCallToneClass(tone) {
  if (tone === 'box') return 'bg-[#e11d1d] border-[#e11d1d] text-white'
  if (tone === 'warn') return 'bg-amber-500/15 border-amber-500/40 text-amber-200'
  return 'bg-[#1b1e24] border-white/10 text-zinc-200'
}

const CURVE_W = 240
const CURVE_H = 68
const Z_MIN = -5
const Z_MAX = 5

function zToX(z) {
  const clamped = Math.max(Z_MIN, Math.min(Z_MAX, z))
  return 10 + ((clamped - Z_MIN) / (Z_MAX - Z_MIN)) * (CURVE_W - 20)
}

function pToY(p) {
  return CURVE_H - 12 - p * (CURVE_H - 22)
}

const SIGMOID_PATH = (() => {
  const pts = []
  for (let i = 0; i <= 40; i++) {
    const z = Z_MIN + (i / 40) * (Z_MAX - Z_MIN)
    const x = zToX(z).toFixed(1)
    const y = pToY(sigmoid(z)).toFixed(1)
    pts.push(`${i === 0 ? 'M' : 'L'}${x},${y}`)
  }
  return pts.join(' ')
})()

function SigmoidMiniPlot({ logit, prob, intercept }) {
  const dotX = zToX(logit)
  const dotY = pToY(prob / 100)
  const threshY = pToY(BOX_THRESHOLD_PCT / 100)
  const zeroX = zToX(0)

  return (
    <div className="bg-[#0d0e11] border border-white/[0.06] rounded-md px-2.5 pt-2 pb-1">
      <div className="flex items-center justify-between text-[11px] font-mono text-zinc-500 mb-1">
        <span>σ(z) · w0={intercept}</span>
        <span className="tabular-nums text-zinc-400">z = {logit >= 0 ? `+${logit.toFixed(2)}` : logit.toFixed(2)}</span>
      </div>
      <svg viewBox={`0 0 ${CURVE_W} ${CURVE_H}`} className="w-full h-16 block">
        <line x1={zeroX} y1={8} x2={zeroX} y2={CURVE_H - 10} stroke="rgba(255,255,255,0.12)" strokeDasharray="2 2" />
        <line x1={10} y1={threshY} x2={CURVE_W - 10} y2={threshY} stroke="rgba(225,29,29,0.55)" strokeDasharray="3 3" />
        <path d={SIGMOID_PATH} fill="none" stroke="#9ca3af" strokeWidth="1.5" />
        <circle
          cx={dotX}
          cy={dotY}
          r={4.2}
          fill={prob >= BOX_THRESHOLD_PCT ? '#e11d1d' : '#f3f4f6'}
          stroke="#0d0e11"
          strokeWidth="1.5"
        />
        <text x={12} y={threshY - 3} fill="#f87171" fontSize="8" fontFamily="IBM Plex Mono, monospace">
          72% box
        </text>
        <text x={zeroX + 3} y={CURVE_H - 3} fill="#6b7280" fontSize="8" fontFamily="IBM Plex Mono, monospace">
          z=0
        </text>
      </svg>
    </div>
  )
}

function AttributionBars({ contributions }) {
  const maxAbs = 4.6
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs text-zinc-400">
        <span>Log-odds terms (Δz)</span>
        <span className="font-mono text-[11px] text-zinc-500">Stay ← 0 → Box</span>
      </div>
      {contributions.map((c) => {
        const halfPct = Math.min(50, Math.round((Math.abs(c.value) / maxAbs) * 50))
        const isPos = c.value >= 0
        const barColor = isPos ? 'bg-[#e11d1d]' : 'bg-sky-400'
        return (
          <div key={c.code} className="space-y-1">
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="text-zinc-300">
                {c.name} <span className="text-zinc-500">({c.raw})</span>
              </span>
              <span className={`tabular-nums ${isPos ? 'text-zinc-200' : 'text-sky-300'}`}>
                {c.value > 0 ? `+${c.value.toFixed(2)}` : c.value.toFixed(2)}
              </span>
            </div>
            <div className="relative h-1.5 bg-[#0d0e11] rounded-full overflow-hidden">
              <div className="absolute inset-y-0 left-1/2 w-px bg-white/20" />
              <div
                className={`absolute inset-y-0 rounded-full transition-[width,left] duration-150 ${barColor}`}
                style={{
                  left: isPos ? '50%' : `${50 - halfPct}%`,
                  width: `${halfPct}%`,
                }}
              />
            </div>
          </div>
        )
      })}
    </div>
  )
}

export default function MlPitCopilot({ liveMl, liveInputs }) {
  const [mode, setMode] = useState('live')
  const [probe, setProbe] = useState({
    tyre: 46,
    fuel: 58,
    safetyCar: false,
    lap: 3,
    pitStops: 0,
  })

  const syncProbeFromLive = () => {
    setProbe({
      tyre: liveInputs.tyre,
      fuel: liveInputs.fuel,
      safetyCar: liveInputs.safetyCar,
      lap: liveInputs.lap,
      pitStops: liveInputs.pitStops,
    })
  }

  const ml =
    mode === 'probe'
      ? computeMlPitSignal(probe.tyre, probe.fuel, probe.safetyCar, probe.lap, liveInputs.totalLaps, probe.pitStops)
      : liveMl

  return (
    <aside className="xl:col-span-4 bg-[#1b1e24] border border-white/[0.08] rounded-lg p-4 flex flex-col justify-between gap-3.5">
      <div className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-zinc-200">
            <Brain className="w-4 h-4 text-zinc-400" strokeWidth={1.5} />
            <span>ML pit co-pilot</span>
          </div>
          <div className="inline-flex items-center rounded-md bg-[#14161a] border border-white/[0.08] p-0.5 text-[11px] font-mono">
            <button
              onClick={() => setMode('live')}
              className={`px-2 py-0.5 rounded transition-colors cursor-pointer inline-flex items-center gap-1 ${
                mode === 'live' ? 'bg-[#f3f4f6] text-[#0d0e11] font-medium' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Radio className="w-3 h-3" strokeWidth={1.5} /> Live
            </button>
            <button
              onClick={() => {
                if (mode === 'live') syncProbeFromLive()
                setMode('probe')
              }}
              className={`px-2 py-0.5 rounded transition-colors cursor-pointer inline-flex items-center gap-1 ${
                mode === 'probe' ? 'bg-[#f3f4f6] text-[#0d0e11] font-medium' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <SlidersHorizontal className="w-3 h-3" strokeWidth={1.5} /> What-If
            </button>
          </div>
        </div>

        <div className="bg-[#14161a] border border-white/[0.08] rounded-lg p-3 space-y-2.5">
          <div className="flex items-baseline justify-between">
            <span className="text-xs text-zinc-400">
              {mode === 'probe' ? 'Counterfactual P(box)' : 'Live pit probability'}
            </span>
            <span className="font-mono text-xl font-semibold text-zinc-100 tabular-nums">{ml.prob}%</span>
          </div>
          <div className={`text-center font-mono text-xs font-medium px-2.5 py-1.5 rounded-md border ${mlCallToneClass(ml.tone)}`}>
            {ml.call}
          </div>
          <SigmoidMiniPlot logit={ml.logit} prob={ml.prob} intercept={ml.intercept} />
        </div>

        {mode === 'probe' && (
          <div className="bg-[#14161a] border border-white/[0.08] rounded-lg p-3 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-zinc-200">What-If feature sliders</span>
              <button
                onClick={syncProbeFromLive}
                className="font-mono text-[11px] text-zinc-400 hover:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" strokeWidth={1.5} /> Sync car
              </button>
            </div>
            <label className="block space-y-1">
              <div className="flex justify-between text-xs font-mono text-zinc-400">
                <span>Tyre grip</span>
                <span className="text-zinc-200 tabular-nums">{probe.tyre}%</span>
              </div>
              <input
                type="range"
                min={5}
                max={100}
                value={probe.tyre}
                onChange={(e) => setProbe((p) => ({ ...p, tyre: Number(e.target.value) }))}
                className="w-full accent-[#e11d1d] h-1.5 cursor-pointer"
              />
            </label>
            <label className="block space-y-1">
              <div className="flex justify-between text-xs font-mono text-zinc-400">
                <span>Fuel remaining</span>
                <span className="text-zinc-200 tabular-nums">{probe.fuel}%</span>
              </div>
              <input
                type="range"
                min={5}
                max={100}
                value={probe.fuel}
                onChange={(e) => setProbe((p) => ({ ...p, fuel: Number(e.target.value) }))}
                className="w-full accent-sky-400 h-1.5 cursor-pointer"
              />
            </label>
            <div className="grid grid-cols-2 gap-2 pt-0.5">
              <button
                onClick={() => setProbe((p) => ({ ...p, safetyCar: !p.safetyCar }))}
                className={`px-2.5 py-1.5 rounded-md text-xs font-mono border transition-colors cursor-pointer ${
                  probe.safetyCar
                    ? 'bg-amber-500/15 border-amber-500/50 text-amber-300'
                    : 'bg-[#1b1e24] border-white/[0.08] text-zinc-300'
                }`}
              >
                SC: {probe.safetyCar ? 'Deployed' : 'Green'}
              </button>
              <button
                onClick={() => setProbe((p) => ({ ...p, lap: p.lap >= liveInputs.totalLaps ? 1 : p.lap + 1 }))}
                className="px-2.5 py-1.5 rounded-md text-xs font-mono bg-[#1b1e24] border border-white/[0.08] text-zinc-200 hover:border-white/[0.18] transition-colors cursor-pointer tabular-nums"
              >
                Lap {probe.lap}/{liveInputs.totalLaps}
              </button>
            </div>
          </div>
        )}

        <AttributionBars contributions={ml.contributions} />
      </div>

      <div className="bg-[#14161a] border border-white/[0.08] rounded-lg p-3 text-xs text-zinc-400 space-y-1.5">
        <div className="flex justify-between font-mono">
          <span>Net pace delta</span>
          <span className={`tabular-nums ${ml.paceDeltaSec > 1.2 ? 'text-[#e11d1d]' : 'text-zinc-200'}`}>
            {ml.paceDeltaSec >= 0 ? `+${ml.paceDeltaSec}s` : `${ml.paceDeltaSec}s`} / lap
          </span>
        </div>
        <p className="leading-relaxed text-zinc-300">{ml.counterfactual}</p>
        <p className="text-[11px] text-zinc-500 leading-relaxed pt-1 border-t border-white/[0.06]">
          Didactic policy calibrated for 5-lap simulator physics (Ergast CSVs do not include live tyre-grip % or fuel % sensors; real Notebooks 03–04 models are upcoming).
        </p>
      </div>
    </aside>
  )
}
