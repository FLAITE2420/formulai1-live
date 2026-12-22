import { Component, useEffect, useState } from 'react'
import { Flag, Activity, Globe2, BookOpen, Users, Gamepad2, Volume2, VolumeX } from 'lucide-react'
import PitWallGame from './components/PitWallGame.jsx'
import F1Arcade from './components/F1Arcade.jsx'
import TelemetryLab from './components/TelemetryLab.jsx'
import CircuitExplorer from './components/CircuitExplorer.jsx'
import NotebookViewer from './components/NotebookViewer.jsx'
import TeamPaddock from './components/TeamPaddock.jsx'
import { setSoundMuted } from './utils/fx.js'

const TABS = [
  { id: 'arcade', label: '3D Simulator', icon: Gamepad2 },
  { id: 'game', label: 'Strategy game', icon: Flag },
  { id: 'telemetry', label: 'Telemetry', icon: Activity },
  { id: 'circuits', label: 'Circuits', icon: Globe2 },
  { id: 'notebooks', label: 'Notebooks', icon: BookOpen },
  { id: 'paddock', label: 'Team', icon: Users },
]

class TabErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false }
  }
  static getDerivedStateFromError() {
    return { hasError: true }
  }
  componentDidUpdate(prevProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false })
    }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="f1-card rounded-xl p-6 text-center space-y-3">
          <div className="font-mono text-sm text-zinc-300">Unable to render this view</div>
          <button
            onClick={() => this.setState({ hasError: false })}
            className="btn-primary px-4 py-2 rounded-lg text-xs font-medium cursor-pointer"
          >
            Reload view
          </button>
        </div>
      )
    }
    return this.props.children
  }
}

export default function App() {
  const [data, setData] = useState(null)
  const [tab, setTab] = useState('arcade')
  const [err, setErr] = useState(null)
  const [soundOn, setSoundOn] = useState(true)
  const [reloadTick, setReloadTick] = useState(0)

  useEffect(() => {
    setSoundMuted(!soundOn)
  }, [soundOn])

  useEffect(() => {
    let active = true
    setErr(null)
    fetch('/data/f1_dashboard.json')
      .then((r) => (r.ok ? r.json() : Promise.reject(`HTTP ${r.status}`)))
      .then((d) => { if (active) setData(d) })
      .catch((e) => { if (active) setErr(String(e)) })
    return () => { active = false }
  }, [reloadTick])

  if (err) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 p-6 text-center">
        <div className="text-zinc-300 font-mono text-sm">Telemetry unavailable ({err})</div>
        <button
          onClick={() => setReloadTick((n) => n + 1)}
          className="btn-primary px-4 py-2 rounded-lg text-xs font-medium cursor-pointer"
        >
          Retry
        </button>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="font-mono text-xs text-zinc-400">Loading timing data</div>
      </div>
    )
  }

  const { summary } = data

  return (
    <div className="min-h-screen flex flex-col bg-[#0d0e11]">
      {/* Quiet top bar */}
      <header className="sticky top-0 z-30 bg-[#0d0e11] border-b border-white/[0.08]">
        <div className="max-w-[1400px] mx-auto px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-7 h-7 rounded-md bg-[#e11d1d] flex items-center justify-center font-mono font-semibold text-white text-xs shrink-0">
              F1
            </div>
            <div className="flex items-baseline gap-2.5 truncate">
              <h1 className="text-sm font-semibold text-zinc-100 tracking-tight">FORMULAI1!</h1>
              <span className="hidden md:inline text-xs text-zinc-500">SA04 Machine Learning · Zuyd</span>
            </div>
          </div>

          <div className="flex items-center gap-1 overflow-x-auto">
            <nav aria-label="Main sections" className="flex items-center gap-1">
              {TABS.map(({ id, label, icon: Icon }) => {
                const active = tab === id
                return (
                  <button
                    key={id}
                    onClick={() => setTab(id)}
                    aria-current={active ? 'page' : undefined}
                    className={`inline-flex items-center gap-2 px-3 h-8 rounded-lg text-xs font-medium transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 ${
                      active
                        ? 'bg-[#1b1e24] text-zinc-100 border border-white/12'
                        : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/4 border border-transparent'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                    <span>{label}</span>
                  </button>
                )
              })}
            </nav>

            <div className="w-px h-4 bg-white/10 mx-1.5 shrink-0" />

            <button
              onClick={() => setSoundOn((v) => !v)}
              title={soundOn ? 'Mute sound effects' : 'Enable sound effects'}
              aria-label={soundOn ? 'Mute sound effects' : 'Enable sound effects'}
              aria-pressed={soundOn}
              className={`w-8 h-8 rounded-lg inline-flex items-center justify-center border transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 ${
                soundOn
                  ? 'bg-[#1b1e24] border-white/12 text-zinc-200'
                  : 'bg-transparent border-transparent text-zinc-500 hover:text-zinc-300'
              }`}
            >
              {soundOn ? <Volume2 className="w-4 h-4" strokeWidth={1.5} /> : <VolumeX className="w-4 h-4" strokeWidth={1.5} />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1400px] w-full mx-auto px-6 py-6 space-y-6">
        {/* Quiet context bar + real telemetry stats */}
        <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-2 border-b border-white/8">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs text-zinc-400">
              <span className="w-2 h-2 rounded-full bg-emerald-500" aria-hidden="true" />
              <span>Synced with {data.source_repo}</span>
              <span className="text-zinc-600">·</span>
              <span className="font-mono text-zinc-500">{data.source_commit?.hash || 'main'}</span>
            </div>
            <p className="text-sm text-zinc-300 max-w-2xl">
              Predicting Formula 1 pit stop windows from {summary.laps.toLocaleString()} Pirelli-era laps (2011–2024, filtered from {summary.raw_laps.toLocaleString()} raw Ergast records). Every section opens with an interactive exercise backed by our live Jupyter notebooks.
            </p>
          </div>

          <dl className="grid grid-cols-3 sm:grid-cols-6 gap-x-6 gap-y-2 shrink-0">
            {[
              ['Races', summary.races],
              ['Laps', summary.laps.toLocaleString()],
              ['Pit stops', summary.pit_stops.toLocaleString()],
              ['Stints', summary.stints.toLocaleString()],
              ['Baseline MAE', `${summary.baseline_mae_circuit_strat} L`],
              ['Target MAE', `≤ ${summary.target_mae} L`],
            ].map(([label, val]) => (
              <div key={label}>
                <dt className="text-xs text-zinc-500">{label}</dt>
                <dd className="font-mono text-sm font-medium text-zinc-100 tabular-nums mt-0.5">{val}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* Active View */}
        <TabErrorBoundary resetKey={tab}>
          {tab === 'arcade' && <F1Arcade />}
          {tab === 'game' && <PitWallGame races={data.game_races} summary={summary} />}
          {tab === 'telemetry' && (
            <TelemetryLab
              eras={data.eras}
              eraTests={data.era_tests}
              mlBenchmark={data.ml_benchmark}
              safetyCarDemo={data.safety_car_demo}
              funnel={data.funnel}
            />
          )}
          {tab === 'circuits' && <CircuitExplorer circuits={data.circuits} />}
          {tab === 'notebooks' && <NotebookViewer notebooks={data.notebooks} sourceRepo={data.source_repo} />}
          {tab === 'paddock' && (
            <TeamPaddock
              sourceRepo={data.source_repo}
              initialCommits={data.team_commits}
              notebooks={data.notebooks}
              summary={summary}
            />
          )}
        </TabErrorBoundary>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-white/8 mt-8 py-5 px-6">
        <div className="max-w-[1400px] mx-auto flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
          <span>FORMULAI1! Pit Wall · Matias Rathgeb, Jaime Marcos Vives, César, María</span>
          <a
            href={`https://github.com/${data.source_repo}`}
            target="_blank"
            rel="noreferrer"
            className="font-mono text-zinc-400 hover:text-zinc-200 transition-colors"
          >
            github.com/{data.source_repo}
          </a>
        </div>
      </footer>
    </div>
  )
}
