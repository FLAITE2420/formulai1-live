import { useState } from 'react'
import { Flag, AlertTriangle, Trophy, RotateCcw, Sparkles, Gauge } from 'lucide-react'
import { playCorrect, playLaunch, playWrong } from '../utils/fx.js'

function getStrategistRank(error) {
  if (error <= 1) return { title: 'Hannah Schmitz / Red Bull Pit Wall', color: 'text-emerald-400', bg: 'bg-emerald-500/15 border-emerald-500/40', msg: 'Pinpoint call! You nailed the exact undercut window.' }
  if (error <= 3) return { title: 'Race-Winning Chief Strategist', color: 'text-teal-300', bg: 'bg-teal-500/15 border-teal-500/40', msg: 'Inside our project target (MAE ≤ 3 laps)! Championship pace.' }
  if (error <= 6) return { title: 'Solid Midfield Strategist', color: 'text-amber-300', bg: 'bg-amber-500/15 border-amber-500/40', msg: 'Beat the baseline, though you left a few tenths on track.' }
  return { title: 'Ferrari 2022 Strategy Department', color: 'text-red-400', bg: 'bg-red-500/15 border-red-500/40', msg: '"We are checking..." — missed the window by a wide margin!' }
}

export default function PitWallGame({ races, summary }) {
  const [raceIdx, setRaceIdx] = useState(0)
  const [guessLap, setGuessLap] = useState(16)
  const [safetyCarSim, setSafetyCarSim] = useState(false)
  const [revealed, setRevealed] = useState(false)
  const [history, setHistory] = useState([])

  const race = races[raceIdx] || races[0]
  if (!race) return null

  // If Safety Car chaos mode is toggled, simulate an early SC window shift
  const effectiveGuess = safetyCarSim ? Math.max(3, guessLap - 4) : guessLap
  const userErr = Math.abs(effectiveGuess - race.actual_lap)
  const baseErr = Math.abs(race.baseline_circuit - race.actual_lap)
  const rank = getStrategistRank(userErr)

  const handleSelectRace = (idx) => {
    setRaceIdx(idx)
    setGuessLap(Math.round(races[idx].race_laps * 0.28))
    setSafetyCarSim(false)
    setRevealed(false)
  }

  const handleLock = () => {
    setRevealed(true)
    if (userErr <= 3) playCorrect()
    else if (userErr <= 6) playLaunch()
    else playWrong()
    setHistory((prev) => {
      const entry = { id: race.id, gp: `${race.year} ${race.gp}`, userErr, baseErr }
      const exists = prev.some((h) => h.id === race.id)
      return exists ? prev.map((h) => (h.id === race.id ? entry : h)) : [...prev, entry]
    })
  }

  const avgUserMae = history.length
    ? (history.reduce((s, h) => s + h.userErr, 0) / history.length).toFixed(1)
    : null
  const avgBaseMae = history.length
    ? (history.reduce((s, h) => s + h.baseErr, 0) / history.length).toFixed(1)
    : null

  const progressPct = Math.min(100, Math.round((effectiveGuess / race.race_laps) * 100))
  const actualPct = Math.min(100, Math.round((race.actual_lap / race.race_laps) * 100))
  const basePct = Math.min(100, Math.round((race.baseline_circuit / race.race_laps) * 100))

  return (
    <div className="space-y-6">
      {/* Header banner */}
      <div className="f1-card rounded-2xl p-6 relative overflow-hidden">
        <div className="h-1.5 w-full f1-stripe absolute top-0 left-0" />
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pt-1">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-[#e10600] mb-1">
              <Flag className="w-3.5 h-3.5" /> Interactive Pit Strategy Challenge · Test Set (2022–2024)
            </div>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
              BOX, BOX! Beat the ML Baseline
            </h2>
            <p className="text-zinc-400 text-sm mt-1 max-w-2xl">
              Pick a real Grand Prix from our held-out test set, read the circuit clue, and call the optimal
              <strong className="text-zinc-200"> first pit stop lap</strong>. Can you beat our per-circuit baseline (MAE {summary.baseline_mae_circuit_strat} laps) and hit our project goal (MAE ≤ {summary.target_mae} laps)?
            </p>
          </div>
          {avgUserMae !== null && (
            <div className="flex items-center gap-3 bg-zinc-900/90 border border-zinc-800 rounded-xl px-4 py-3 shrink-0">
              <Trophy className="w-5 h-5 text-amber-400" />
              <div>
                <div className="text-[11px] font-mono uppercase text-zinc-400">Your Session MAE ({history.length}/{races.length})</div>
                <div className="font-mono text-lg font-bold text-white">
                  {avgUserMae} <span className="text-xs font-normal text-zinc-400">laps vs baseline {avgBaseMae}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Race selector */}
        <div className="lg:col-span-4 f1-card rounded-2xl p-4 space-y-2">
          <div className="text-xs font-mono uppercase tracking-wider text-zinc-400 px-2 pb-1">
            Select a Real Test Race
          </div>
          {races.map((r, i) => {
            const played = history.find((h) => h.id === r.id)
            const active = i === raceIdx
            return (
              <button
                key={r.id}
                onClick={() => handleSelectRace(i)}
                className={`w-full text-left px-3.5 py-2.5 rounded-xl border transition cursor-pointer flex items-center justify-between ${
                  active
                    ? 'bg-[#e10600]/15 border-[#e10600] text-white'
                    : 'bg-zinc-900/50 border-zinc-800/80 text-zinc-300 hover:border-zinc-700 hover:bg-zinc-900'
                }`}
              >
                <div>
                  <div className="font-semibold text-sm">{r.year} {r.gp}</div>
                  <div className="text-xs text-zinc-400">{r.circuit} · {r.race_laps} laps</div>
                </div>
                {played ? (
                  <span className={`font-mono text-xs px-2 py-0.5 rounded-full ${played.userErr <= 3 ? 'bg-emerald-500/20 text-emerald-300' : 'bg-zinc-800 text-zinc-300'}`}>
                    ±{played.userErr}L
                  </span>
                ) : (
                  <span className="font-mono text-[11px] text-zinc-500">PLAY</span>
                )}
              </button>
            )
          })}
        </div>

        {/* Interactive Pit Wall console */}
        <div className="lg:col-span-8 f1-card rounded-2xl p-6 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <span className="font-mono text-xs px-2.5 py-1 rounded-full bg-zinc-800 text-teal-300 border border-zinc-700">
                  {race.year} · {race.race_laps} LAPS · PIT LOSS ~{race.pit_loss_s}s
                </span>
                <h3 className="text-2xl font-extrabold text-white mt-2">{race.gp}</h3>
                <p className="text-sm text-zinc-400">{race.circuit}</p>
              </div>
              <button
                onClick={() => { setSafetyCarSim((v) => !v); setRevealed(false) }}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-mono font-bold border transition cursor-pointer ${
                  safetyCarSim
                    ? 'bg-amber-500/20 border-amber-400 text-amber-300 animate-pulse'
                    : 'bg-zinc-900 border-zinc-700 text-zinc-300 hover:border-amber-500/60'
                }`}
              >
                <AlertTriangle className="w-4 h-4" />
                {safetyCarSim ? 'SAFETY CAR DEPLOYED (−4L)' : 'Simulate Early Safety Car'}
              </button>
            </div>

            <div className="bg-zinc-900/70 border border-zinc-800 rounded-xl p-4 text-sm text-zinc-300 flex items-start gap-3">
              <Gauge className="w-5 h-5 text-[#00d2be] shrink-0 mt-0.5" />
              <div>
                <span className="font-mono text-xs uppercase text-[#00d2be] block mb-0.5">Track Engineering Note</span>
                {race.clue}
              </div>
            </div>

            {/* Lap slider & animated track progress */}
            <div className="space-y-3">
              <div className="flex items-end justify-between">
                <label className="text-xs font-mono uppercase tracking-wider text-zinc-400">
                  Call Your First Pit Stop Lap
                </label>
                <div className="font-mono text-3xl font-black text-white">
                  LAP <span className="text-[#e10600]">{effectiveGuess}</span>
                  <span className="text-sm font-normal text-zinc-500"> / {race.race_laps}</span>
                </div>
              </div>

              <input
                type="range"
                aria-label="Call your first pit stop lap"
                min={3}
                max={Math.min(50, race.race_laps - 3)}
                value={guessLap}
                onChange={(e) => { setGuessLap(Number(e.target.value)); setRevealed(false) }}
                className="w-full accent-[#e10600] h-2 bg-zinc-800 rounded-lg cursor-pointer"
              />

              {/* Visual Race Timeline Bar */}
              <div className="relative h-10 bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden px-3 flex items-center">
                <div
                  className="absolute inset-y-0 left-0 bg-gradient-to-r from-[#e10600]/30 to-[#e10600]/70 transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
                {/* User marker */}
                <div
                  className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 transition-all duration-300 z-10 flex flex-col items-center"
                  style={{ left: `${progressPct}%` }}
                >
                  <span className="text-base leading-none inline-block -scale-x-100">🏎️</span>
                </div>
                {/* Baseline + Actual markers when revealed */}
                {revealed && (
                  <>
                    <div
                      className="absolute inset-y-0 w-0.5 bg-sky-400 z-10"
                      style={{ left: `${basePct}%` }}
                      title={`Baseline: Lap ${race.baseline_circuit}`}
                    />
                    <div
                      className="absolute inset-y-0 w-1 bg-emerald-400 z-20"
                      style={{ left: `${actualPct}%` }}
                      title={`Actual Winner Stop: Lap ${race.actual_lap}`}
                    />
                  </>
                )}
                <div className="relative z-0 w-full flex justify-between text-[10px] font-mono text-zinc-500 pointer-events-none">
                  <span>START (L1)</span>
                  <span>50% (L{Math.round(race.race_laps / 2)})</span>
                  <span>FLAG (L{race.race_laps})</span>
                </div>
              </div>
            </div>
          </div>

          {/* Action or Reveal */}
          {!revealed ? (
            <button
              onClick={handleLock}
              className="w-full py-3.5 rounded-xl bg-[#e10600] hover:bg-red-600 text-white font-black tracking-wide uppercase text-sm transition shadow-lg shadow-red-900/30 cursor-pointer flex items-center justify-center gap-2"
            >
              <Sparkles className="w-4 h-4" /> Radio: "BOX, BOX ON LAP {effectiveGuess}!"
            </button>
          ) : (
            <div className="space-y-4">
              <div className={`rounded-xl border p-4 ${rank.bg}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className={`font-black text-lg ${rank.color}`}>{rank.title}</div>
                  <span className="font-mono text-xs px-2.5 py-1 rounded-full bg-black/40 text-white">
                    Error: {userErr} {userErr === 1 ? 'lap' : 'laps'}
                  </span>
                </div>
                <p className="text-sm text-zinc-200 mt-1">{rank.msg}</p>
              </div>

              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="bg-zinc-900/90 border border-zinc-800 rounded-xl p-3">
                  <div className="text-[11px] font-mono text-zinc-400">YOUR CALL</div>
                  <div className="font-mono text-2xl font-black text-[#e10600]">L{effectiveGuess}</div>
                  <div className="text-[11px] text-zinc-500">±{userErr} laps</div>
                </div>
                <div className="bg-zinc-900/90 border border-zinc-800 rounded-xl p-3">
                  <div className="text-[11px] font-mono text-sky-400">CIRCUIT BASELINE</div>
                  <div className="font-mono text-2xl font-black text-sky-300">L{race.baseline_circuit}</div>
                  <div className="text-[11px] text-zinc-500">±{baseErr.toFixed(1)} laps</div>
                </div>
                <div className="bg-zinc-900/90 border border-emerald-500/40 rounded-xl p-3">
                  <div className="text-[11px] font-mono text-emerald-400">REAL ({race.driver.split(' ').pop()})</div>
                  <div className="font-mono text-2xl font-black text-emerald-300">L{race.actual_lap}</div>
                  <div className="text-[11px] text-zinc-500">ground truth</div>
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  onClick={() => setRevealed(false)}
                  className="px-4 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-mono text-zinc-200 cursor-pointer inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Try Again
                </button>
                <button
                  onClick={() => handleSelectRace((raceIdx + 1) % races.length)}
                  className="px-4 py-2 rounded-lg bg-[#e10600] hover:bg-red-600 text-xs font-mono font-bold text-white cursor-pointer"
                >
                  Next Grand Prix →
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
