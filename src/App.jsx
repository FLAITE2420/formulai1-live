import { useEffect, useState } from 'react'
import { Flag, Activity, Globe2, BookOpen, Users, Radio, Gamepad2 } from 'lucide-react'
import PitWallGame from './components/PitWallGame.jsx'
import F1Arcade from './components/F1Arcade.jsx'
import TelemetryLab from './components/TelemetryLab.jsx'
import CircuitExplorer from './components/CircuitExplorer.jsx'
import NotebookViewer from './components/NotebookViewer.jsx'
import TeamPaddock from './components/TeamPaddock.jsx'

const TABS = [
  { id: 'arcade', label: 'F1 Arcade', icon: Gamepad2 },
  { id: 'game', label: 'Pit Wall & Game', icon: Flag },
  { id: 'telemetry', label: 'Telemetry Lab', icon: Activity },
  { id: 'circuits', label: 'World Circuits', icon: Globe2 },
  { id: 'notebooks', label: 'Live Jupyter', icon: BookOpen },
  { id: 'paddock', label: 'Team Paddock', icon: Users },
]

export default function App() {
  const [data, setData] = useState(null)
  const [tab, setTab] = useState('arcade')
  const [err, setErr] = useState(null)

  useEffect(() => {
    fetch('/data/f1_dashboard.json')
      .then((r) => (r.ok ? r.json() : Promise.reject('Could not load F1 telemetry JSON')))
      .then(setData)
      .catch((e) => setErr(String(e)))
  }, [])

  if (err) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 text-red-400 font-mono">
        Error: {err}
      </div>
    )
  }

  if (!data) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="font-mono text-sm text-zinc-400 animate-pulse">
          Loading FORMULAI1! Pit Wall telemetry...
        </div>
      </div>
    )
  }

  const { summary } = data

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 backdrop-blur-md bg-[#080a0f]/85 border-b border-zinc-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#e10600] flex items-center justify-center font-black text-white text-sm tracking-tighter shadow-lg shadow-red-900/40">
              F1!
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-black tracking-tight text-white">FORMULAI1!</h1>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono bg-emerald-500/15 text-emerald-300 border border-emerald-500/40">
                  <Radio className="w-2.5 h-2.5 animate-pulse" /> LIVE SYNC
                </span>
              </div>
              <p className="text-[11px] font-mono text-zinc-400">
                SA04 Machine Learning · Optimal Pit Stop Predictor · Zuyd University
              </p>
            </div>
          </div>

          <nav className="flex flex-wrap gap-1.5">
            {TABS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  tab === id
                    ? 'bg-[#e10600] text-white shadow-md shadow-red-900/30'
                    : 'bg-zinc-900/80 text-zinc-300 hover:bg-zinc-800 hover:text-white border border-zinc-800/80'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Live Telemetry KPI Strip */}
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            ['RACES (2011–24)', summary.races, 'Belgium 2021 dropped'],
            ['LAPS IN SCOPE', summary.laps.toLocaleString(), `${summary.clean_lap_pct}% clean laps`],
            ['PIT STOPS', summary.pit_stops.toLocaleString(), `${summary.long_pit_stops} red-flag (>60s)`],
            ['STINTS BUILT', summary.stints.toLocaleString(), `${summary.dnf_stints} DNF censored`],
            ['BASELINE MAE', `${summary.baseline_mae_circuit_strat} L`, 'per-circuit (excl. L1–2)'],
            ['GOAL MAE', `≤ ${summary.target_mae} L`, 'action plan target'],
          ].map(([label, val, sub]) => (
            <div key={label} className="f1-card rounded-xl px-4 py-3">
              <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">{label}</div>
              <div className="font-mono text-xl font-black text-white mt-0.5">{val}</div>
              <div className="text-[11px] text-zinc-400 truncate">{sub}</div>
            </div>
          ))}
        </section>

        {/* Active View */}
        {tab === 'arcade' && <F1Arcade />}
        {tab === 'game' && <PitWallGame races={data.game_races} summary={summary} />}
        {tab === 'telemetry' && (
          <TelemetryLab eras={data.eras} safetyCarDemo={data.safety_car_demo} funnel={data.funnel} />
        )}
        {tab === 'circuits' && <CircuitExplorer circuits={data.circuits} />}
        {tab === 'notebooks' && <NotebookViewer notebooks={data.notebooks} sourceRepo={data.source_repo} />}
        {tab === 'paddock' && <TeamPaddock sourceRepo={data.source_repo} initialCommits={data.team_commits} />}
      </main>

      {/* Footer */}
      <footer className="border-t border-zinc-900 mt-10 py-5 px-4 text-center text-xs font-mono text-zinc-500">
        FORMULAI1! Pit Wall Live · Built by Matias Rathgeb · Auto-synced from{' '}
        <a
          href={`https://github.com/${data.source_repo}`}
          target="_blank"
          rel="noreferrer"
          className="text-zinc-300 hover:text-white underline"
        >
          {data.source_repo}
        </a>{' '}
        ({data.source_commit?.hash || 'main'})
      </footer>
    </div>
  )
}
