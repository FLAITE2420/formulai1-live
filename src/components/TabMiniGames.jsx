import { useState } from 'react'
import {
  CheckCircle2,
  XCircle,
  RotateCcw,
  Compass,
  Code2,
  Briefcase,
  CloudRain,
  Flag,
  AlertTriangle,
  Wrench,
  SlidersHorizontal,
  ArrowRight,
} from 'lucide-react'
import { playCorrect, playWrong } from '../utils/fx.js'

function quizButtonTone(
  isRight,
  isWrong,
  idleCls,
  rightCls = 'bg-emerald-500/15 border-emerald-500/50 text-zinc-100',
  wrongCls = 'bg-red-500/15 border-red-500/50 text-zinc-100',
) {
  if (isRight) return rightCls
  if (isWrong) return wrongCls
  return idleCls
}

// ============================================================================
// 1. TELEMETRY LAB MINI-GAME: Data Detective (plain-language data cleaning)
// ============================================================================
const DETECTIVE_CASES = [
  {
    Icon: CloudRain,
    tag: 'Belgium 2021',
    title: 'The 1-lap monsoon race',
    story: 'Extreme rain cancelled the race after 1 slow lap behind a safety car. Zero cars ever pitted.',
    answer: 'DROP',
    explain: 'Delete it. Keeping a race where nobody raced or pitted distorts the model, like keeping a blank survey in a report.',
  },
  {
    Icon: Flag,
    tag: 'Red flag stop',
    title: 'The 51-minute pit stop',
    story: 'A crash paused the race for 51 minutes. Cars waited in the garage and fitted fresh tyres.',
    answer: 'FLAG',
    explain: 'Flag it rather than deleting it. It was not a normal strategy call, but the car did receive fresh tyres, and deleting it would hide the stint boundary.',
  },
  {
    Icon: AlertTriangle,
    tag: 'Neutralised pace',
    title: '4 slow laps behind the safety car',
    story: 'All 20 cars slowed down together while a stopped car was cleared from the circuit.',
    answer: 'FLAG',
    explain: 'Flag it. Cars were slow because of the safety car, not worn tyres. Flagging lets the model exclude those laps when measuring tyre degradation.',
  },
  {
    Icon: Wrench,
    tag: 'Right-censored DNF',
    title: 'Engine failure on Lap 10',
    story: 'A driver retired early with a mechanical failure before making their planned pit stop.',
    answer: 'FLAG',
    explain: 'Flag as incomplete. We never observed when they would have pitted, similar to an employee who leaves mid-onboarding before a normal tenure.',
  },
]

export function DataDetectiveGame() {
  const [idx, setIdx] = useState(0)
  const [picked, setPicked] = useState(null)
  const [score, setScore] = useState(0)
  const [done, setDone] = useState(false)

  const item = DETECTIVE_CASES[idx]
  const CaseIcon = item.Icon

  const choose = (choice) => {
    if (picked) return
    setPicked(choice)
    if (choice === item.answer) {
      setScore((s) => s + 1)
      playCorrect()
    } else {
      playWrong()
    }
  }

  const next = () => {
    if (idx + 1 >= DETECTIVE_CASES.length) setDone(true)
    else {
      setIdx((i) => i + 1)
      setPicked(null)
    }
  }

  const restart = () => {
    setIdx(0)
    setPicked(null)
    setScore(0)
    setDone(false)
  }

  return (
    <div className="f1-card rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-mono text-zinc-400">
            <SlidersHorizontal className="w-4 h-4 text-zinc-400" strokeWidth={1.5} />
            <span>Interactive check · Plain-language data cleaning</span>
          </div>
          <h3 className="text-base font-semibold text-zinc-100">Data detective: decide how to handle edge cases</h3>
          <p className="text-xs text-zinc-400">
            A model is only as reliable as its training data. Choose the right rule for 4 real anomalies from our F1 files.
          </p>
        </div>
        <span className="font-mono text-xs px-2.5 py-1 rounded-md bg-[#1b1e24] border border-white/[0.08] text-zinc-200 tabular-nums">
          Score {score}/{DETECTIVE_CASES.length}
        </span>
      </div>

      {done ? (
        <div className="bg-emerald-500/10 border border-emerald-500/25 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="font-semibold text-sm text-emerald-300 tabular-nums">
              {score === 4 ? '4/4 — Clean pipeline instinct' : `${score}/4 — Solid data cleaning judgment`}
            </div>
            <p className="text-xs text-zinc-300 mt-0.5">
              These four rules match the exact cleaning steps implemented in our charts and notebooks below.
            </p>
          </div>
          <button
            onClick={restart}
            className="px-3 py-1.5 rounded-lg bg-[#1b1e24] hover:bg-[#232730] border border-white/[0.08] text-xs font-mono text-zinc-200 transition-colors cursor-pointer inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-4 h-4 text-zinc-400" strokeWidth={1.5} /> Play again
          </button>
        </div>
      ) : (
        <div className="bg-[#1b1e24] border border-white/[0.08] rounded-lg p-4 space-y-3">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-md bg-[#14161a] border border-white/[0.08] flex items-center justify-center shrink-0">
              <CaseIcon className="w-4 h-4 text-zinc-300" strokeWidth={1.5} />
            </div>
            <div>
              <div className="text-xs font-mono text-zinc-500 tabular-nums">
                Case {idx + 1} of {DETECTIVE_CASES.length} · {item.tag}
              </div>
              <div className="font-medium text-zinc-100 text-sm mt-0.5">{item.title}</div>
              <p className="text-xs text-zinc-400 mt-0.5 leading-relaxed">{item.story}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {[
              ['KEEP', 'Keep as normal', 'Treat it like any regular lap'],
              ['FLAG', 'Keep and flag', 'Preserve the row, mark it as special'],
              ['DROP', 'Remove from dataset', 'Drop the race from the table'],
            ].map(([val, lbl, sub]) => {
              const isRight = picked && val === item.answer
              const isWrong = picked === val && val !== item.answer
              return (
                <button
                  key={val}
                  onClick={() => choose(val)}
                  disabled={!!picked}
                  className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${quizButtonTone(
                    isRight,
                    isWrong,
                    'bg-[#14161a] border-white/[0.08] hover:border-white/[0.18] text-zinc-200',
                  )}`}
                >
                  <div className="font-medium text-xs">{lbl}</div>
                  <div className="text-xs text-zinc-400 mt-0.5">{sub}</div>
                </button>
              )
            })}
          </div>

          {picked && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <div
                className={`text-xs flex items-start gap-2 ${
                  picked === item.answer ? 'text-emerald-300' : 'text-amber-300'
                }`}
              >
                {picked === item.answer ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
                ) : (
                  <XCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
                )}
                <span className="leading-relaxed">{item.explain}</span>
              </div>
              <button
                onClick={next}
                className="btn-primary px-3.5 py-1.5 rounded-lg text-xs font-mono font-medium shrink-0 cursor-pointer inline-flex items-center gap-1.5"
              >
                {idx + 1 >= DETECTIVE_CASES.length ? 'See result' : 'Next case'}
                <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ============================================================================
// 2. WORLD CIRCUITS MINI-GAME: Circuit Strategy Comparison
// ============================================================================
const DUELS = [
  {
    q: 'Which circuit forces drivers to change tyres earlier?',
    a: { match: 'Spa', code: 'BEL', city: 'Spa-Francorchamps, Belgium', hint: 'High-speed mountain corners with heavy lateral tyre load.' },
    b: { match: 'Monaco', code: 'MON', city: 'Monte Carlo, Monaco', hint: 'Tight street circuit where track position outweighs early stops.' },
    winner: 'a',
    fact: 'Cars pit around Lap 11 at Spa versus Lap 24 at Monaco. Circuit profile shifts the first window by more than double.',
  },
  {
    q: 'Which circuit lets tyres last longer before the first stop?',
    a: { match: 'Suzuka', code: 'JPN', city: 'Suzuka, Japan', hint: 'Fast sweeping S-curves with high sustained lateral grip.' },
    b: { match: 'Hermanos', code: 'MEX', city: 'Mexico City, Mexico', hint: '2,200 m altitude produces thinner air and lower aerodynamic load.' },
    winner: 'b',
    fact: 'High altitude in Mexico City lowers downforce, extending the mean first stop to ~23 laps compared with ~12 laps at Suzuka.',
  },
  {
    q: 'Which track has the widest pit-window variance?',
    a: { match: 'Monaco', code: 'MON', city: 'Monaco', hint: 'Close barriers lead to frequent incidents and safety cars.' },
    b: { match: 'Catalunya', code: 'ESP', city: 'Barcelona, Spain', hint: 'Consistent test circuit where teams hold deep baseline data.' },
    winner: 'a',
    fact: 'Monaco carries the largest spread on the calendar (±14.3 laps) because a single barrier incident reshapes strategy for the entire field.',
  },
]

export function CityDuelGame({ circuits, onHighlightCircuit }) {
  const [idx, setIdx] = useState(0)
  const [picked, setPicked] = useState(null)
  const [score, setScore] = useState(0)
  const [done, setDone] = useState(false)

  const duel = DUELS[idx]

  const pick = (side) => {
    if (picked) return
    setPicked(side)
    if (side === duel.winner) {
      setScore((s) => s + 1)
      playCorrect()
    } else {
      playWrong()
    }
    const winKey = duel[duel.winner].match.toLowerCase()
    const found = circuits.find((c) => c.name.toLowerCase().includes(winKey))
    if (found && onHighlightCircuit) onHighlightCircuit(found.circuitId)
  }

  const next = () => {
    if (idx + 1 >= DUELS.length) setDone(true)
    else {
      setIdx((i) => i + 1)
      setPicked(null)
    }
  }

  const restart = () => {
    setIdx(0)
    setPicked(null)
    setScore(0)
    setDone(false)
  }

  return (
    <div className="f1-card rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-mono text-zinc-400">
            <Compass className="w-4 h-4 text-zinc-400" strokeWidth={1.5} />
            <span>Interactive check · Circuit geography and strategy</span>
          </div>
          <h3 className="text-base font-semibold text-zinc-100">Circuit comparison: estimate the pit window</h3>
          <p className="text-xs text-zinc-400">
            Compare two venues using track characteristics. The winning circuit highlights on the map below.
          </p>
        </div>
        <span className="font-mono text-xs px-2.5 py-1 rounded-md bg-[#1b1e24] border border-white/[0.08] text-zinc-200 tabular-nums">
          Score {score}/{DUELS.length}
        </span>
      </div>

      {done ? (
        <div className="bg-[#1b1e24] border border-white/[0.08] rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="font-semibold text-sm text-zinc-100 tabular-nums">
              {score}/{DUELS.length} — Circuit profile check complete
            </div>
            <p className="text-xs text-zinc-400 mt-0.5">
              Circuit identity is one of the strongest predictors in our model. Select any marker on the map below to inspect its distribution.
            </p>
          </div>
          <button
            onClick={restart}
            className="px-3 py-1.5 rounded-lg bg-[#14161a] hover:bg-[#232730] border border-white/[0.08] text-xs font-mono text-zinc-200 transition-colors cursor-pointer inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-4 h-4 text-zinc-400" strokeWidth={1.5} /> Play again
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="font-medium text-sm text-zinc-100 tabular-nums">
            {idx + 1}. {duel.q}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {['a', 'b'].map((side) => {
              const opt = duel[side]
              const isRight = picked && side === duel.winner
              const isWrong = picked === side && side !== duel.winner
              return (
                <button
                  key={side}
                  onClick={() => pick(side)}
                  disabled={!!picked}
                  className={`text-left p-4 rounded-lg border transition-colors cursor-pointer ${quizButtonTone(
                    isRight,
                    isWrong,
                    'bg-[#1b1e24] border-white/[0.08] hover:border-white/[0.18] text-zinc-100',
                  )}`}
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs px-1.5 py-0.5 rounded bg-[#14161a] border border-white/[0.08] text-zinc-400">
                      {opt.code}
                    </span>
                    <span className="font-medium text-sm">{opt.city}</span>
                  </div>
                  <div className="text-xs text-zinc-400 mt-1.5 leading-relaxed">{opt.hint}</div>
                </button>
              )
            })}
          </div>
          {picked && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#1b1e24] rounded-lg p-3 border border-white/[0.08]">
              <span className="text-xs text-zinc-300 leading-relaxed">{duel.fact}</span>
              <button
                onClick={next}
                className="btn-primary px-3.5 py-1.5 rounded-lg text-xs font-mono font-medium shrink-0 cursor-pointer inline-flex items-center gap-1.5"
              >
                {idx + 1 >= DUELS.length ? 'Finish' : 'Next pair'}
                <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ============================================================================
// 3. LIVE JUPYTER MINI-GAME: Code-to-Plain-English Translator
// ============================================================================
const CODE_QUIZ = [
  {
    code: 'laps_clean["is_lap1"] = laps_clean["lap"] == 1',
    options: [
      'Tag every Lap 1 because cars start from a standstill in heavy traffic',
      'Delete the winner of the race from the table',
      'Give every driver a 1-minute offset on the timing tower',
    ],
    correct: 0,
    note: 'This line adds a True/False flag to Lap 1 so the model separates standing-start traffic from representative race pace.',
  },
  {
    code: 'no_pit_races = set(laps_sel["raceId"]) - set(pits_sel["raceId"])',
    options: [
      'Count how many tyre sets are allocated per weekend',
      'Find races with lap records but zero pit stops (catches Belgium 2021)',
      'Sort the drivers alphabetically by surname',
    ],
    correct: 1,
    note: 'Set subtraction immediately isolated the 1-lap 2021 Belgian Grand Prix rain race where no car pitted.',
  },
  {
    code: 'laps_clean["is_sc_lap"] = laps_clean["sc_ratio"] > 1.10',
    options: [
      'Flag any lap where the field drove more than 10% slower than race median (Safety Car)',
      'Increase every lap time by 10% for wet sessions',
      'Keep only cars running outside the top 10',
    ],
    correct: 0,
    note: 'Because the Ergast CSVs have no Safety Car column, this 1.10x field-median threshold reconstructs neutralised laps.',
  },
]

export function CodeTranslatorGame() {
  const [idx, setIdx] = useState(0)
  const [picked, setPicked] = useState(null)
  const [score, setScore] = useState(0)
  const [done, setDone] = useState(false)

  const q = CODE_QUIZ[idx]

  const choose = (i) => {
    if (picked !== null) return
    setPicked(i)
    if (i === q.correct) {
      setScore((s) => s + 1)
      playCorrect()
    } else {
      playWrong()
    }
  }

  const next = () => {
    if (idx + 1 >= CODE_QUIZ.length) setDone(true)
    else {
      setIdx((v) => v + 1)
      setPicked(null)
    }
  }

  const restart = () => {
    setIdx(0)
    setPicked(null)
    setScore(0)
    setDone(false)
  }

  return (
    <div className="f1-card rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-mono text-zinc-400">
            <Code2 className="w-4 h-4 text-zinc-400" strokeWidth={1.5} />
            <span>Interactive check · Plain-English code reading</span>
          </div>
          <h3 className="text-base font-semibold text-zinc-100">Code-to-English translator</h3>
          <p className="text-xs text-zinc-400">
            Before inspecting the full Jupyter notebooks below, match 3 real lines from our pipeline to what they do.
          </p>
        </div>
        <span className="font-mono text-xs px-2.5 py-1 rounded-md bg-[#1b1e24] border border-white/[0.08] text-zinc-200 tabular-nums">
          Score {score}/{CODE_QUIZ.length}
        </span>
      </div>

      {done ? (
        <div className="bg-[#1b1e24] border border-white/[0.08] rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="font-semibold text-sm text-zinc-100 tabular-nums">
              {score}/{CODE_QUIZ.length} — Pipeline code check complete
            </div>
            <p className="text-xs text-zinc-400 mt-0.5">
              Every cleaning rule is written as explicit, reproducible Python so every claim in our report can be verified below.
            </p>
          </div>
          <button
            onClick={restart}
            className="px-3 py-1.5 rounded-lg bg-[#14161a] hover:bg-[#232730] border border-white/[0.08] text-xs font-mono text-zinc-200 transition-colors cursor-pointer inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-4 h-4 text-zinc-400" strokeWidth={1.5} /> Play again
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <pre className="bg-[#0d0e11] border border-white/[0.08] rounded-lg p-3.5 text-xs sm:text-sm font-mono text-zinc-200 overflow-x-auto">
            <code>{q.code}</code>
          </pre>
          <div className="space-y-2">
            {q.options.map((opt, i) => {
              const isRight = picked !== null && i === q.correct
              const isWrong = picked === i && i !== q.correct
              return (
                <button
                  key={opt}
                  onClick={() => choose(i)}
                  disabled={picked !== null}
                  className={`w-full text-left px-4 py-2.5 rounded-lg border text-xs sm:text-sm transition-colors cursor-pointer ${quizButtonTone(
                    isRight,
                    isWrong,
                    'bg-[#1b1e24] border-white/[0.08] hover:border-white/[0.18] text-zinc-200',
                    'bg-emerald-500/15 border-emerald-500/50 text-zinc-100 font-medium',
                  )}`}
                >
                  {opt}
                </button>
              )
            })}
          </div>
          {picked !== null && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <span className="text-xs text-emerald-300 leading-relaxed">{q.note}</span>
              <button
                onClick={next}
                className="btn-primary px-3.5 py-1.5 rounded-lg text-xs font-mono font-medium shrink-0 cursor-pointer inline-flex items-center gap-1.5"
              >
                {idx + 1 >= CODE_QUIZ.length ? 'Finish' : 'Next line'}
                <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ============================================================================
// 4. TEAM PADDOCK MINI-GAME: Match the Specialist
// ============================================================================
const HR_MISSIONS = [
  { task: 'Isolated the 1-lap Belgian GP rain race, engineered the Era feature, and built this live Pit Wall app.', owner: 'Matias' },
  { task: 'Built the Abu Dhabi Safety Car detector (1.10x rule) and the project baseline benchmark.', owner: 'Jaime' },
  { task: 'Transformed 320,254 raw laps into 17,106 clean driver stints and documented DNF censored data.', owner: 'César' },
  { task: 'Led outlier analysis for 51-minute red-flag stops and circuit-specific pit-lane durations.', owner: 'María' },
]

export function HrRecruiterGame() {
  const [idx, setIdx] = useState(0)
  const [picked, setPicked] = useState(null)
  const [score, setScore] = useState(0)
  const [done, setDone] = useState(false)

  const m = HR_MISSIONS[idx]
  const names = ['Matias', 'Jaime', 'César', 'María']

  const choose = (name) => {
    if (picked) return
    setPicked(name)
    if (name === m.owner) {
      setScore((s) => s + 1)
      playCorrect()
    } else {
      playWrong()
    }
  }

  const next = () => {
    if (idx + 1 >= HR_MISSIONS.length) setDone(true)
    else {
      setIdx((v) => v + 1)
      setPicked(null)
    }
  }

  const restart = () => {
    setIdx(0)
    setPicked(null)
    setScore(0)
    setDone(false)
  }

  return (
    <div className="f1-card rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-mono text-zinc-400">
            <Briefcase className="w-4 h-4 text-zinc-400" strokeWidth={1.5} />
            <span>Interactive check · Team ownership</span>
          </div>
          <h3 className="text-base font-semibold text-zinc-100">Match each deliverable to its owner</h3>
          <p className="text-xs text-zinc-400">
            Clear ownership and peer review keep the pipeline auditable. Use the paddock roster below if you need a clue.
          </p>
        </div>
        <span className="font-mono text-xs px-2.5 py-1 rounded-md bg-[#1b1e24] border border-white/[0.08] text-zinc-200 tabular-nums">
          Score {score}/{HR_MISSIONS.length}
        </span>
      </div>

      {done ? (
        <div className="bg-emerald-500/10 border border-emerald-500/25 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="font-semibold text-sm text-emerald-300 tabular-nums">
              {score}/4 — Ownership match complete
            </div>
            <p className="text-xs text-zinc-300 mt-0.5">
              Every member owns distinct sections and peer-reviews another member, verifiable in the live GitHub commit feed below.
            </p>
          </div>
          <button
            onClick={restart}
            className="px-3 py-1.5 rounded-lg bg-[#1b1e24] hover:bg-[#232730] border border-white/[0.08] text-xs font-mono text-zinc-200 transition-colors cursor-pointer inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-4 h-4 text-zinc-400" strokeWidth={1.5} /> Play again
          </button>
        </div>
      ) : (
        <div className="bg-[#1b1e24] border border-white/[0.08] rounded-lg p-4 space-y-3">
          <div className="text-sm font-medium text-zinc-100 leading-relaxed">“{m.task}”</div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {names.map((n) => {
              const isRight = picked && n === m.owner
              const isWrong = picked === n && n !== m.owner
              return (
                <button
                  key={n}
                  onClick={() => choose(n)}
                  disabled={!!picked}
                  className={`py-2.5 rounded-lg border font-medium text-sm transition-colors cursor-pointer ${quizButtonTone(
                    isRight,
                    isWrong,
                    'bg-[#14161a] border-white/[0.08] hover:border-white/[0.18] text-zinc-200',
                    'bg-emerald-500/15 border-emerald-500/50 text-emerald-200',
                    'bg-red-500/15 border-red-500/50 text-red-200',
                  )}`}
                >
                  {n}
                </button>
              )
            })}
          </div>
          {picked && (
            <div className="flex items-center justify-between gap-2 pt-1">
              <span
                className={`text-xs font-mono inline-flex items-center gap-1.5 ${
                  picked === m.owner ? 'text-emerald-300' : 'text-amber-300'
                }`}
              >
                {picked === m.owner ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                    <span>Correct. {m.owner} led this section.</span>
                  </>
                ) : (
                  <>
                    <XCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                    <span>Owned by {m.owner}.</span>
                  </>
                )}
              </span>
              <button
                onClick={next}
                className="btn-primary px-3.5 py-1.5 rounded-lg text-xs font-mono font-medium cursor-pointer inline-flex items-center gap-1.5"
              >
                {idx + 1 >= HR_MISSIONS.length ? 'Finish' : 'Next'}
                <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
