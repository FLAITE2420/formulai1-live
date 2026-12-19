import { useState } from 'react'
import { Sparkles, CheckCircle2, XCircle, RotateCcw, Compass, Code2, Briefcase } from 'lucide-react'
import { playCorrect, playWrong } from '../utils/fx.js'

// ============================================================================
// 1. TELEMETRY LAB MINI-GAME: "Data Detective" (HR/Marketing friendly cleaning)
// ============================================================================
const DETECTIVE_CASES = [
  {
    icon: '🌧️',
    title: 'The 1-Lap Monsoon Race (Belgium 2021)',
    story: 'Extreme rain cancelled the race after 1 slow lap behind a safety car. Zero cars ever pitted.',
    answer: 'DROP',
    explain: 'DELETE IT! Keeping a race where nobody raced or pitted just confuses the AI — like keeping a blank survey in a marketing report.',
  },
  {
    icon: '🚩',
    title: 'The 51-Minute Pit Stop (Red Flag)',
    story: 'A crash paused the race for 51 minutes. Cars waited in the garage and swapped to brand-new tyres.',
    answer: 'FLAG',
    explain: 'FLAG IT (don’t delete)! It wasn’t a normal strategy call, BUT the car really got fresh tyres — deleting it would hide the tyre change.',
  },
  {
    icon: '🚨',
    title: '4 Slow Laps Behind the Safety Car',
    story: 'All 20 cars slowed down together because a broken car was being cleared from the track.',
    answer: 'FLAG',
    explain: 'FLAG IT! The cars were slow because of traffic, not worn tyres. Flagging lets the AI ignore those laps when measuring tyre wear.',
  },
  {
    icon: '💥',
    title: 'Engine Blows Up on Lap 10 (DNF)',
    story: 'A driver retired early with engine trouble before making their planned pit stop.',
    answer: 'FLAG',
    explain: 'FLAG AS INCOMPLETE! We never got to see when they WOULD have pitted — just like an employee who left mid-onboarding isn’t a normal tenure.',
  },
]

export function DataDetectiveGame() {
  const [idx, setIdx] = useState(0)
  const [picked, setPicked] = useState(null)
  const [score, setScore] = useState(0)
  const [done, setDone] = useState(false)

  const item = DETECTIVE_CASES[idx]

  const choose = (choice) => {
    if (picked) return
    setPicked(choice)
    if (choice === item.answer) { setScore((s) => s + 1); playCorrect() } else playWrong()
  }

  const next = () => {
    if (idx + 1 >= DETECTIVE_CASES.length) setDone(true)
    else { setIdx((i) => i + 1); setPicked(null) }
  }

  const restart = () => { setIdx(0); setPicked(null); setScore(0); setDone(false) }

  return (
    <div className="f1-card rounded-2xl p-5 border-[#00d2be]/30 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-mono uppercase text-[#00d2be]">
            <Sparkles className="w-3.5 h-3.5" /> Mini-Game · Zero Tech Jargon
          </div>
          <h3 className="text-lg font-black text-white">🕵️ Data Detective: Clean the Dataset Like a Pro!</h3>
          <p className="text-xs text-zinc-400">
            AI is only as smart as its data. Decide what to do with 4 real weird moments from our F1 files:
          </p>
        </div>
        <span className="font-mono text-xs px-3 py-1 rounded-full bg-zinc-900 border border-zinc-700 text-white">
          Score: {score}/{DETECTIVE_CASES.length}
        </span>
      </div>

      {done ? (
        <div className="bg-emerald-500/10 border border-emerald-500/40 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="font-black text-emerald-300">
              {score === 4 ? '🏆 4/4 — Chief Data Officer!' : `👏 ${score}/4 — Great Data Instinct!`}
            </div>
            <p className="text-xs text-zinc-300 mt-0.5">
              You just did the exact same data-cleaning decisions our team spent a whole week coding below!
            </p>
          </div>
          <button onClick={restart} className="px-3.5 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-mono text-white cursor-pointer inline-flex items-center gap-1.5">
            <RotateCcw className="w-3.5 h-3.5" /> Play Again
          </button>
        </div>
      ) : (
        <div className="bg-zinc-900/80 border border-zinc-800 rounded-xl p-4 space-y-3">
          <div className="flex items-start gap-3">
            <span className="text-2xl leading-none">{item.icon}</span>
            <div>
              <div className="text-xs font-mono text-zinc-500">CASE {idx + 1} OF {DETECTIVE_CASES.length}</div>
              <div className="font-bold text-white text-sm">{item.title}</div>
              <p className="text-xs text-zinc-300 mt-0.5">{item.story}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {[
              ['KEEP', '✅ Keep as Normal', 'Treat it like any regular lap'],
              ['FLAG', '🚩 Keep + Put a Warning Tag', 'Save it, but tell the AI it’s special'],
              ['DROP', '🗑️ Delete Completely', 'Remove it from the spreadsheet'],
            ].map(([val, lbl, sub]) => {
              const isRight = picked && val === item.answer
              const isWrong = picked === val && val !== item.answer
              return (
                <button
                  key={val}
                  onClick={() => choose(val)}
                  disabled={!!picked}
                  className={`text-left p-3 rounded-xl border transition cursor-pointer ${
                    isRight
                      ? 'bg-emerald-500/20 border-emerald-400 text-white'
                      : isWrong
                        ? 'bg-red-500/20 border-red-400 text-white'
                        : 'bg-zinc-950/70 border-zinc-800 hover:border-zinc-600 text-zinc-200'
                  }`}
                >
                  <div className="font-bold text-xs">{lbl}</div>
                  <div className="text-[11px] text-zinc-400 mt-0.5">{sub}</div>
                </button>
              )
            })}
          </div>

          {picked && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <div className={`text-xs flex items-start gap-2 ${picked === item.answer ? 'text-emerald-300' : 'text-amber-300'}`}>
                {picked === item.answer ? <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" /> : <XCircle className="w-4 h-4 shrink-0 mt-0.5" />}
                <span>{item.explain}</span>
              </div>
              <button onClick={next} className="px-4 py-1.5 rounded-lg bg-[#e10600] hover:bg-red-600 text-xs font-mono font-bold text-white shrink-0 cursor-pointer">
                {idx + 1 >= DETECTIVE_CASES.length ? 'See Result →' : 'Next Case →'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ============================================================================
// 2. WORLD CIRCUITS MINI-GAME: "City vs City Strategy Duel"
// ============================================================================
const DUELS = [
  {
    q: 'Which city forces drivers to change tyres EARLIER?',
    a: { match: 'Spa', city: '🇧🇪 Spa (Belgium)', hint: 'Fast mountain corners that chew through tyres quickly.' },
    b: { match: 'Monaco', city: '🇲🇨 Monte Carlo (Monaco)', hint: 'Tight city streets where nobody can overtake.' },
    winner: 'a',
    fact: 'Spot on! Cars pit around Lap 11 at Spa vs Lap 24 at Monaco — location changes strategy by more than double!',
  },
  {
    q: 'Which city lets tyres survive LONGER before the first stop?',
    a: { match: 'Suzuka', city: '🇯🇵 Suzuka (Japan)', hint: 'High-speed S-curves with heavy sideways grip.' },
    b: { match: 'Hermanos', city: '🇲🇽 Mexico City (Mexico)', hint: '2,200 m high altitude = thin air, gentler on tyres.' },
    winner: 'b',
    fact: 'Mexico City’s thin mountain air reduces downforce, so tyres last ~23 laps vs ~12 laps in Suzuka!',
  },
  {
    q: 'Which track is MORE UNPREDICTABLE (biggest pit-stop chaos)?',
    a: { match: 'Monaco', city: '🇲🇨 Monaco', hint: 'Walls inches away = frequent crashes & safety cars.' },
    b: { match: 'Catalunya', city: '🇪🇸 Barcelona (Spain)', hint: 'Classic smooth test track where teams know every bump.' },
    winner: 'a',
    fact: 'Monaco has the highest spread on the calendar (±14.4 laps!) because one crash changes everyone’s plan.',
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
    if (side === duel.winner) { setScore((s) => s + 1); playCorrect() } else playWrong()
    const winKey = duel[duel.winner].match.toLowerCase()
    const found = circuits.find((c) => c.name.toLowerCase().includes(winKey))
    if (found && onHighlightCircuit) onHighlightCircuit(found.circuitId)
  }

  const next = () => {
    if (idx + 1 >= DUELS.length) setDone(true)
    else { setIdx((i) => i + 1); setPicked(null) }
  }

  const restart = () => { setIdx(0); setPicked(null); setScore(0); setDone(false) }

  return (
    <div className="f1-card rounded-2xl p-5 border-purple-500/30 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-mono uppercase text-purple-400">
            <Compass className="w-3.5 h-3.5" /> Mini-Game · Geography & Strategy
          </div>
          <h3 className="text-lg font-black text-white">✈️ City vs City: Guess the Pit Window!</h3>
          <p className="text-xs text-zinc-400">Use common sense (no F1 knowledge required) — the winning track lights up on the world map below!</p>
        </div>
        <span className="font-mono text-xs px-3 py-1 rounded-full bg-zinc-900 border border-zinc-700 text-white">
          Score: {score}/{DUELS.length}
        </span>
      </div>

      {done ? (
        <div className="bg-purple-500/15 border border-purple-400/40 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="font-black text-purple-200">🌍 {score}/{DUELS.length} — Global Strategy Explorer!</div>
            <p className="text-xs text-zinc-300 mt-0.5">That’s why circuit location is one of our AI model’s most important inputs. Click any dot on the map below to inspect it!</p>
          </div>
          <button onClick={restart} className="px-3.5 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-mono text-white cursor-pointer inline-flex items-center gap-1.5">
            <RotateCcw className="w-3.5 h-3.5" /> Play Again
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="font-bold text-sm text-white">{idx + 1}. {duel.q}</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(['a', 'b']).map((side) => {
              const opt = duel[side]
              const isRight = picked && side === duel.winner
              const isWrong = picked === side && side !== duel.winner
              return (
                <button
                  key={side}
                  onClick={() => pick(side)}
                  disabled={!!picked}
                  className={`text-left p-4 rounded-xl border transition cursor-pointer ${
                    isRight
                      ? 'bg-emerald-500/20 border-emerald-400 text-white'
                      : isWrong
                        ? 'bg-red-500/20 border-red-400 text-white'
                        : 'bg-zinc-900/80 border-zinc-800 hover:border-purple-400 text-zinc-100'
                  }`}
                >
                  <div className="font-black text-base">{opt.city}</div>
                  <div className="text-xs text-zinc-400 mt-1">{opt.hint}</div>
                </button>
              )
            })}
          </div>
          {picked && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-zinc-900/70 rounded-xl p-3 border border-zinc-800">
              <span className="text-xs text-zinc-200">{duel.fact}</span>
              <button onClick={next} className="px-4 py-1.5 rounded-lg bg-[#e10600] hover:bg-red-600 text-xs font-mono font-bold text-white shrink-0 cursor-pointer">
                {idx + 1 >= DUELS.length ? 'Finish →' : 'Next Duel →'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ============================================================================
// 3. LIVE JUPYTER MINI-GAME: "Code-to-Plain-English Translator"
// ============================================================================
const CODE_QUIZ = [
  {
    code: 'laps_clean["is_lap1"] = laps_clean["lap"] == 1',
    options: [
      'Tag every Lap 1 because cars start from a standstill in heavy traffic',
      'Delete the winner of the race from the table',
      'Give every driver a 1-minute coffee break',
    ],
    correct: 0,
    note: 'You can read Python! This 1 line simply puts a True/False label on Lap 1 so our AI knows it is slower than normal racing.',
  },
  {
    code: 'no_pit_races = set(laps_sel["raceId"]) - set(pits_sel["raceId"])',
    options: [
      'Calculate how many tyres fit inside a Formula 1 truck',
      'Find any race that has lap records, minus races with pit stops (= Belgium 2021!)',
      'Sort the drivers alphabetically by first name',
    ],
    correct: 1,
    note: 'Nailed it! Subtracting the two sets instantly caught the 1-lap 2021 Belgian GP rain race.',
  },
  {
    code: 'laps_clean["is_sc_lap"] = laps_clean["sc_ratio"] > 1.10',
    options: [
      'Flag any lap where the whole pack drove >10% slower than normal (= Safety Car!)',
      'Increase ticket prices by 10% for VIP guests',
      'Only keep cars with numbers higher than 10',
    ],
    correct: 0,
    note: 'Spot on! Since the dataset didn’t include a Safety Car column, our team invented this simple 10%-slower detector.',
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
    if (i === q.correct) { setScore((s) => s + 1); playCorrect() } else playWrong()
  }

  const next = () => {
    if (idx + 1 >= CODE_QUIZ.length) setDone(true)
    else { setIdx((v) => v + 1); setPicked(null) }
  }

  const restart = () => { setIdx(0); setPicked(null); setScore(0); setDone(false) }

  return (
    <div className="f1-card rounded-2xl p-5 border-amber-500/30 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-mono uppercase text-amber-400">
            <Code2 className="w-3.5 h-3.5" /> Mini-Game · Don’t Code? No Problem!
          </div>
          <h3 className="text-lg font-black text-white">🧩 Code-to-Human Translator</h3>
          <p className="text-xs text-zinc-400">Before scrolling our Jupyter notebooks below, guess what these 3 real lines of Python do in plain English:</p>
        </div>
        <span className="font-mono text-xs px-3 py-1 rounded-full bg-zinc-900 border border-zinc-700 text-white">
          Score: {score}/{CODE_QUIZ.length}
        </span>
      </div>

      {done ? (
        <div className="bg-amber-500/10 border border-amber-400/40 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="font-black text-amber-300">🎓 {score}/{CODE_QUIZ.length} — Certified AI Translator!</div>
            <p className="text-xs text-zinc-300 mt-0.5">See? Data science code isn’t magic — it’s just clear business logic written down so every claim in our report is 100% verifiable below.</p>
          </div>
          <button onClick={restart} className="px-3.5 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-mono text-white cursor-pointer inline-flex items-center gap-1.5">
            <RotateCcw className="w-3.5 h-3.5" /> Play Again
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <pre className="bg-[#070a10] border border-zinc-800 rounded-xl p-3.5 text-xs sm:text-sm font-mono text-[#00d2be] overflow-x-auto">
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
                  className={`w-full text-left px-4 py-2.5 rounded-xl border text-xs sm:text-sm transition cursor-pointer ${
                    isRight
                      ? 'bg-emerald-500/20 border-emerald-400 text-white font-semibold'
                      : isWrong
                        ? 'bg-red-500/20 border-red-400 text-white'
                        : 'bg-zinc-900/70 border-zinc-800 hover:border-amber-400/60 text-zinc-200'
                  }`}
                >
                  {opt}
                </button>
              )
            })}
          </div>
          {picked !== null && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <span className="text-xs text-emerald-300">{q.note}</span>
              <button onClick={next} className="px-4 py-1.5 rounded-lg bg-[#e10600] hover:bg-red-600 text-xs font-mono font-bold text-white shrink-0 cursor-pointer">
                {idx + 1 >= CODE_QUIZ.length ? 'Finish →' : 'Next Line →'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ============================================================================
// 4. TEAM PADDOCK MINI-GAME: "HR Recruiter: Match the Specialist!"
// ============================================================================
const HR_MISSIONS = [
  { task: 'Caught the 1-lap Belgian GP rain race, built the Era feature, and built this live Pit Wall web app!', owner: 'Matias' },
  { task: 'Built the Abu Dhabi Safety Car detector (1.10× rule) and the project’s baseline benchmark.', owner: 'Jaime' },
  { task: 'Turned 320,254 raw laps into 17,106 clean driver stints and solved DNF censored data.', owner: 'César' },
  { task: 'Specialised in outlier detection: hunted down 51-minute red-flag stops and circuit pit-lane times.', owner: 'María' },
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
    if (name === m.owner) { setScore((s) => s + 1); playCorrect() } else playWrong()
  }

  const next = () => {
    if (idx + 1 >= HR_MISSIONS.length) setDone(true)
    else { setIdx((v) => v + 1); setPicked(null) }
  }

  const restart = () => { setIdx(0); setPicked(null); setScore(0); setDone(false) }

  return (
    <div className="f1-card rounded-2xl p-5 border-[#e10600]/35 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-mono uppercase text-[#e10600]">
            <Briefcase className="w-3.5 h-3.5" /> HR & Leadership Mini-Game
          </div>
          <h3 className="text-lg font-black text-white">🤝 Match the Teammate to the Achievement!</h3>
          <p className="text-xs text-zinc-400">
            In real data projects, teamwork & clear ownership matter as much as algorithms. Who solved each challenge? (Peek at the cards below for clues!)
          </p>
        </div>
        <span className="font-mono text-xs px-3 py-1 rounded-full bg-zinc-900 border border-zinc-700 text-white">
          Score: {score}/{HR_MISSIONS.length}
        </span>
      </div>

      {done ? (
        <div className="bg-emerald-500/15 border border-emerald-400/40 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="font-black text-emerald-300">🌟 {score}/4 — Dream-Team Recruiter!</div>
            <p className="text-xs text-zinc-300 mt-0.5">Every member owns real deliverables and reviews another member’s work — verify every contribution live in our GitHub commit feed below.</p>
          </div>
          <button onClick={restart} className="px-3.5 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-mono text-white cursor-pointer inline-flex items-center gap-1.5">
            <RotateCcw className="w-3.5 h-3.5" /> Play Again
          </button>
        </div>
      ) : (
        <div className="bg-zinc-900/80 border border-zinc-800 rounded-xl p-4 space-y-3">
          <div className="text-sm font-semibold text-white">“{m.task}”</div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {names.map((n) => {
              const isRight = picked && n === m.owner
              const isWrong = picked === n && n !== m.owner
              return (
                <button
                  key={n}
                  onClick={() => choose(n)}
                  disabled={!!picked}
                  className={`py-2.5 rounded-xl border font-bold text-sm transition cursor-pointer ${
                    isRight
                      ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                      : isWrong
                        ? 'bg-red-500/25 border-red-400 text-red-200'
                        : 'bg-zinc-950 border-zinc-800 hover:border-[#e10600] text-zinc-200'
                  }`}
                >
                  {n}
                </button>
              )
            })}
          </div>
          {picked && (
            <div className="flex items-center justify-between gap-2 pt-1">
              <span className={`text-xs font-mono ${picked === m.owner ? 'text-emerald-300' : 'text-amber-300'}`}>
                {picked === m.owner ? `✅ Correct! ${m.owner} led this part.` : `That one was ${m.owner}!`}
              </span>
              <button onClick={next} className="px-4 py-1.5 rounded-lg bg-[#e10600] hover:bg-red-600 text-xs font-mono font-bold text-white cursor-pointer">
                {idx + 1 >= HR_MISSIONS.length ? 'Finish →' : 'Next →'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
