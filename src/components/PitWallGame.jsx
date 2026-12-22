import { useState } from 'react'
import { Flag, AlertTriangle, Trophy, RotateCcw, Gauge, ArrowRight } from 'lucide-react'
import { playCorrect, playLaunch, playWrong } from '../utils/fx.js'

function getStrategistRank(error) {
  if (error <= 1) {
    return {
      title: 'Chief strategist',
      tone: 'text-emerald-400',
      box: 'bg-emerald-500/10 border-emerald-500/25',
      msg: 'Pinpoint call. You matched the undercut window within a single lap.',
    }
  }
  if (error <= 3) {
    return {
      title: 'Race-winning strategist',
      tone: 'text-emerald-300',
      box: 'bg-emerald-500/10 border-emerald-500/25',
      msg: 'Inside our project target (MAE <= 3 laps) and on championship pace.',
    }
  }
  if (error <= 6) {
    return {
      title: 'Midfield strategist',
      tone: 'text-amber-300',
      box: 'bg-amber-500/10 border-amber-500/25',
      msg: 'Competitive against the baseline, though a few laps off the optimal window.',
    }
  }
  return {
    title: 'Missed strategy window',
    tone: 'text-red-400',
    box: 'bg-red-500/10 border-red-500/25',
    msg: 'Wide of the actual stop window. Check the circuit note and try another lap.',
  }
}

export default function PitWallGame({ races, summary }) {
  const [raceIdx, setRaceIdx] = useState(0)
  const [guessLap, setGuessLap] = useState(16)
  const [safetyCarSim, setSafetyCarSim] = useState(false)
  const [revealed, setRevealed] = useState(false)
  const [history, setHistory] = useState([])

  const race = races[raceIdx] || races[0]
  if (!race) return null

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
      <div className="f1-card rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-mono text-zinc-400">
              <Flag className="w-4 h-4 text-zinc-400" strokeWidth={1.5} />
              <span>Pit strategy challenge · Held-out test set (2022–2024)</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-100">
              Call the first pit stop against our ML baseline
            </h2>
            <p className="text-sm text-zinc-400 max-w-2xl leading-relaxed">
              Select a Grand Prix from our held-out 2022–2024 test set and call the winning strategist’s
              <span className="text-zinc-200 font-medium"> first pit stop lap</span>. All baseline means and pit-lane times are fit strictly on 2011–2021 training data (no temporal leakage). Full test-set per-circuit baseline MAE is {summary.baseline_mae_circuit_strat} laps (vs {summary.baseline_mae_overall_strat || 7.65} global mean on n={summary.test_strat_count ? summary.test_strat_count.toLocaleString() : '1,128'} strategic stops); project goal is MAE &le; {summary.target_mae} laps.
            </p>
          </div>
          {avgUserMae !== null && (
            <div className="flex items-center gap-3 bg-[#1b1e24] border border-white/[0.08] rounded-lg px-4 py-3 shrink-0">
              <Trophy className="w-4 h-4 text-amber-400 shrink-0" strokeWidth={1.5} />
              <div>
                <div className="text-xs font-mono text-zinc-400">
                  Session MAE ({history.length}/{races.length})
                </div>
                <div className="font-mono text-base font-semibold text-zinc-100 tabular-nums">
                  {avgUserMae}{' '}
                  <span className="text-xs font-normal text-zinc-400">laps vs baseline {avgBaseMae}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 f1-card rounded-xl p-4 space-y-2">
          <div className="text-xs font-mono text-zinc-400 px-2 pb-1">
            Held-out test races
          </div>
          {races.map((r, i) => {
            const played = history.find((h) => h.id === r.id)
            const active = i === raceIdx
            return (
              <button
                key={r.id}
                onClick={() => handleSelectRace(i)}
                className={`w-full text-left px-3.5 py-2.5 rounded-lg border transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                  active
                    ? 'bg-[#1b1e24] border-[#e11d1d]/70 text-zinc-100'
                    : 'bg-[#0d0e11]/60 border-white/[0.06] text-zinc-300 hover:border-white/[0.14] hover:bg-[#1b1e24]/60'
                }`}
              >
                <div className="min-w-0">
                  <div className="font-medium text-sm truncate">{r.year} {r.gp}</div>
                  <div className="text-xs text-zinc-500 truncate">{r.circuit} · {r.race_laps} laps</div>
                </div>
                {played ? (
                  <span
                    className={`font-mono text-xs px-2 py-0.5 rounded-md tabular-nums shrink-0 ${
                      played.userErr <= 3
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-[#1b1e24] text-zinc-400 border border-white/[0.08]'
                    }`}
                  >
                    &plusmn;{played.userErr}L
                  </span>
                ) : (
                  <span className="font-mono text-xs text-zinc-500 shrink-0">Select</span>
                )}
              </button>
            )
          })}
        </div>

        <div className="lg:col-span-8 f1-card rounded-xl p-6 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="font-mono text-xs text-zinc-400 tabular-nums">
                  {race.year} · {race.race_laps} laps · Pit loss ~{race.pit_loss_s}s
                </div>
                <h3 className="text-xl font-semibold text-zinc-100 mt-1">{race.gp}</h3>
                <p className="text-sm text-zinc-400">{race.circuit}</p>
              </div>
              <button
                onClick={() => { setSafetyCarSim((v) => !v); setRevealed(false) }}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-mono font-medium border transition-colors cursor-pointer ${
                  safetyCarSim
                    ? 'bg-amber-500/15 border-amber-500/50 text-amber-300'
                    : 'bg-[#1b1e24] border-white/[0.08] text-zinc-300 hover:border-white/[0.18]'
                }`}
              >
                <AlertTriangle className="w-4 h-4" strokeWidth={1.5} />
                {safetyCarSim ? 'Early safety car active (-4 laps)' : 'Simulate early safety car'}
              </button>
            </div>

            <div className="bg-[#1b1e24] border border-white/[0.08] rounded-lg p-4 text-sm text-zinc-300 flex items-start gap-3">
              <Gauge className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5" strokeWidth={1.5} />
              <div>
                <div className="font-mono text-xs text-zinc-400 mb-0.5">Track engineering note</div>
                <p className="leading-relaxed text-zinc-200">{race.clue}</p>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-end justify-between">
                <label htmlFor="pit-lap-slider" className="text-xs font-mono text-zinc-400">
                  First pit stop lap
                </label>
                <div className="font-mono text-2xl font-semibold text-zinc-100 tabular-nums">
                  Lap <span className="text-[#e11d1d]">{effectiveGuess}</span>
                  <span className="text-sm font-normal text-zinc-500"> / {race.race_laps}</span>
                </div>
              </div>

              <input
                id="pit-lap-slider"
                type="range"
                aria-label="Call your first pit stop lap"
                min={3}
                max={Math.max(4, race.race_laps - 3)}
                value={guessLap}
                onChange={(e) => { setGuessLap(Number(e.target.value)); setRevealed(false) }}
                className="w-full accent-[#e11d1d] h-1.5 bg-[#1b1e24] rounded-lg cursor-pointer"
              />

              <div className="relative h-10 bg-[#0d0e11] border border-white/[0.08] rounded-lg overflow-hidden px-3 flex items-center">
                <div
                  className="absolute inset-y-0 left-0 bg-[#e11d1d]/25 transition-[width] duration-200"
                  style={{ width: `${progressPct}%` }}
                />
                <div
                  className="absolute inset-y-1.5 w-1 rounded-full bg-[#e11d1d] -translate-x-1/2 transition-[left] duration-200 z-10"
                  style={{ left: `${progressPct}%` }}
                  title={`Your call: Lap ${effectiveGuess}`}
                />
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
                      title={`Actual winner stop: Lap ${race.actual_lap}`}
                    />
                  </>
                )}
                <div className="relative z-0 w-full flex justify-between text-[11px] font-mono text-zinc-500 pointer-events-none tabular-nums">
                  <span>Start (L1)</span>
                  <span>50% (L{Math.round(race.race_laps / 2)})</span>
                  <span>Finish (L{race.race_laps})</span>
                </div>
              </div>

              {revealed && (
                <div className="flex flex-wrap items-center gap-4 text-xs font-mono text-zinc-400">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#e11d1d]" /> Your call
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-sky-400" /> Circuit baseline
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-emerald-400" /> Actual winner stop
                  </span>
                </div>
              )}
            </div>
          </div>

          {!revealed ? (
            <button
              onClick={handleLock}
              className="btn-accent w-full py-3 rounded-lg font-medium text-sm cursor-pointer inline-flex items-center justify-center gap-2"
            >
              Lock pit call on Lap {effectiveGuess}
            </button>
          ) : (
            <div className="space-y-4">
              <div className={`rounded-lg border p-4 ${rank.box}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className={`font-semibold text-base ${rank.tone}`}>{rank.title}</div>
                  <span className="font-mono text-xs px-2.5 py-0.5 rounded-md bg-[#0d0e11]/70 border border-white/[0.08] text-zinc-200 tabular-nums">
                    Error: {userErr} {userErr === 1 ? 'lap' : 'laps'}
                  </span>
                </div>
                <p className="text-sm text-zinc-300 mt-1">{rank.msg}</p>
              </div>

              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="bg-[#1b1e24] border border-white/[0.08] rounded-lg p-3">
                  <div className="text-xs font-mono text-zinc-400">Your call</div>
                  <div className="font-mono text-xl font-semibold text-zinc-100 tabular-nums mt-0.5">L{effectiveGuess}</div>
                  <div className="text-xs font-mono text-zinc-500 tabular-nums">&plusmn;{userErr} laps</div>
                </div>
                <div className="bg-[#1b1e24] border border-white/[0.08] rounded-lg p-3">
                  <div className="text-xs font-mono text-sky-400">Circuit baseline</div>
                  <div className="font-mono text-xl font-semibold text-sky-300 tabular-nums mt-0.5">L{race.baseline_circuit}</div>
                  <div className="text-xs font-mono text-zinc-500 tabular-nums">&plusmn;{baseErr.toFixed(1)} laps</div>
                </div>
                <div className="bg-[#1b1e24] border border-emerald-500/30 rounded-lg p-3">
                  <div className="text-xs font-mono text-emerald-400">Actual ({race.driver.split(' ').pop()})</div>
                  <div className="font-mono text-xl font-semibold text-emerald-300 tabular-nums mt-0.5">L{race.actual_lap}</div>
                  <div className="text-xs font-mono text-zinc-500">Ground truth</div>
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  onClick={() => setRevealed(false)}
                  className="px-3.5 py-2 rounded-lg bg-[#1b1e24] hover:bg-[#232730] border border-white/[0.08] text-xs font-mono text-zinc-200 transition-colors cursor-pointer inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="w-4 h-4 text-zinc-400" strokeWidth={1.5} /> Try again
                </button>
                <button
                  onClick={() => handleSelectRace((raceIdx + 1) % races.length)}
                  className="btn-primary px-4 py-2 rounded-lg text-xs font-mono font-medium cursor-pointer inline-flex items-center gap-1.5"
                >
                  Next Grand Prix <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
