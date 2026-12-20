import { Component, useEffect, useState } from 'react'
import { Flag, Activity, Globe2, BookOpen, Users, Radio, Gamepad2, Volume2, VolumeX, Sparkles } from 'lucide-react'
import NeuralBackdrop from './components/NeuralBackdrop.jsx'
import PitWallGame from './components/PitWallGame.jsx'
import F1Arcade from './components/F1Arcade.jsx'
import TelemetryLab from './components/TelemetryLab.jsx'
import CircuitExplorer from './components/CircuitExplorer.jsx'
import NotebookViewer from './components/NotebookViewer.jsx'
import TeamPaddock from './components/TeamPaddock.jsx'
import { setSoundMuted } from './utils/fx.js'

const TABS = [
  { id: 'arcade', label: '3D F1 Arcade', icon: Gamepad2 },
  { id: 'game', label: 'Pit Wall & Game', icon: Flag },
  { id: 'telemetry', label: 'Telemetry Lab', icon: Activity },
  { id: 'circuits', label: 'World Circuits', icon: Globe2 },
  { id: 'notebooks', label: 'Live Jupyter', icon: BookOpen },
  { id: 'paddock', label: 'Team Paddock', icon: Users },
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
        <div className="f1-card rounded-2xl p-6 text-center space-y-3">
          <div className="font-mono text-sm text-amber-300">Something glitched in this panel.</div>
          <button
            onClick={() => this.setState({ hasError: false })}
            className="neon-btn px-4 py-2 rounded-xl text-xs font-mono font-bold text-white cursor-pointer"
          >
            Reload Panel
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
  const [hyperMode, setHyperMode] = useState(true)
  const [soundOn, setSoundOn] = useState(true)

  const [reloadTick, setReloadTick] = useState(0)

  useEffect(() => {
    setSoundMuted(!soundOn)
  }, [soundOn])

  useEffect(() => {
    let active = true
    setErr(null)
    fetch('/data/f1_dashboard.json')
      .then((r) => (r.ok ? r.json() : Promise.reject(`HTTP ${r.status} loading telemetry JSON`)))
      .then((d) => { if (active) setData(d) })
      .catch((e) => { if (active) setErr(String(e)) })
    return () => { active = false }
  }, [reloadTick])

  if (err) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 p-6 text-center">
        <div className="text-red-400 font-mono text-sm">Error: {err}</div>
        <button
          onClick={() => setReloadTick((n) => n + 1)}
          className="neon-btn px-5 py-2.5 rounded-xl text-xs font-mono font-bold text-white cursor-pointer"
        >
          Retry Telemetry Connection
        </button>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="font-mono text-sm prism-text animate-pulse">
          Booting FORMULAI1! 3D Hyper-Neon Neural Pit Wall...
        </div>
      </div>
    )
  }

  const { summary } = data

  return (
    <div className="min-h-screen flex flex-col relative">
      {/* Live Psychedelic Neural-Network Background */}
      <NeuralBackdrop hyperMode={hyperMode} />

      {/* Top Navbar */}
      <header className="sticky top-0 z-30 backdrop-blur-xl bg-[#05060c]/80 border-b border-white/10">
        <div className="h-0.5 w-full f1-stripe" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl neon-btn flex items-center justify-center font-black text-white text-sm tracking-tighter">
              F1!
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-black tracking-tight prism-text">FORMULAI1!</h1>
                <span className="holo-pill inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono bg-[#00f5d4]/15 text-[#00f5d4] border border-[#00f5d4]/50">
                  <Radio className="w-2.5 h-2.5 animate-pulse" /> LIVE SYNC
                </span>
              </div>
              <p className="text-[11px] font-mono text-zinc-400">
                SA04 Machine Learning · Interactive 3D Pit Wall · Zuyd University
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <nav aria-label="Main sections" className="flex flex-wrap gap-1.5">
              {TABS.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  onClick={() => setTab(id)}
                  aria-current={tab === id ? 'page' : undefined}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                    tab === id
                      ? 'neon-btn text-white'
                      : 'bg-zinc-900/75 text-zinc-300 hover:bg-zinc-800 hover:text-white border border-white/10'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              ))}
            </nav>

            <button
              onClick={() => setSoundOn((v) => !v)}
              title="Toggle F1 Sound Effects"
              aria-label={soundOn ? 'Mute F1 sound effects' : 'Enable F1 sound effects'}
              aria-pressed={soundOn}
              className={`p-2 rounded-xl border text-xs cursor-pointer transition ${
                soundOn
                  ? 'bg-[#00f5d4]/15 border-[#00f5d4]/50 text-[#00f5d4]'
                  : 'bg-zinc-900/80 border-zinc-800 text-zinc-500'
              }`}
            >
              {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
            <button
              onClick={() => setHyperMode((v) => !v)}
              title="Toggle Psychedelic Hyper-Lights"
              aria-label={hyperMode ? 'Reduce background lights' : 'Enable psychedelic hyper-lights'}
              aria-pressed={hyperMode}
              className={`p-2 rounded-xl border text-xs cursor-pointer transition ${
                hyperMode
                  ? 'bg-[#ff007f]/20 border-[#ff007f]/60 text-[#ff47b6]'
                  : 'bg-zinc-900/80 border-zinc-800 text-zinc-500'
              }`}
            >
              <Sparkles className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Mission & Vision Strip — Making Machine Learning Fascinating for Everyone */}
        <section className="f1-card rounded-2xl px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-3 overflow-hidden">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-widest text-[#ff47b6]">
              <Sparkles className="w-3.5 h-3.5" /> Mission & Vision · Machine Learning Made Playable for Everyone
            </div>
            <p className="text-sm text-zinc-200 max-w-3xl">
              <strong className="text-white">Never coded or watched F1? Perfect.</strong> Every tab below starts with a 20-second game that lets you <em>feel</em> how AI turns <strong className="text-[#00f5d4]">{summary.raw_laps.toLocaleString()}</strong> chaotic race laps into split-second pit stop decisions — backed live by our real Jupyter notebooks.
            </p>
          </div>
          <div className="flex gap-2 shrink-0">
            <span className="float-badge font-mono text-[11px] px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#ff007f]/20 to-[#00f5d4]/20 border border-white/15 text-white">
              6/6 Interactive Tabs
            </span>
          </div>
        </section>

        {/* Live Telemetry KPI Strip */}
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            ['RACES (2011–24)', summary.races, 'Belgium 2021 dropped', 'text-[#00f5d4]'],
            ['LAPS IN SCOPE', summary.laps.toLocaleString(), `${summary.clean_lap_pct}% clean laps`, 'text-white'],
            ['PIT STOPS', summary.pit_stops.toLocaleString(), `${summary.long_pit_stops} red-flag (>60s)`, 'text-[#ff47b6]'],
            ['STINTS BUILT', summary.stints.toLocaleString(), `${summary.dnf_stints} DNF censored`, 'text-amber-300'],
            ['BASELINE MAE', `${summary.baseline_mae_circuit_strat} L`, 'per-circuit (excl. L1–2)', 'text-purple-300'],
            ['GOAL MAE', `≤ ${summary.target_mae} L`, 'action plan target', 'text-[#c8ff00]'],
          ].map(([label, val, sub, color]) => (
            <div key={label} className="f1-card rounded-xl px-4 py-3">
              <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">{label}</div>
              <div className={`font-mono text-xl font-black mt-0.5 ${color}`}>{val}</div>
              <div className="text-[11px] text-zinc-400 truncate">{sub}</div>
            </div>
          ))}
        </section>

        {/* Active View */}
        <TabErrorBoundary resetKey={tab}>
          {tab === 'arcade' && <F1Arcade />}
          {tab === 'game' && <PitWallGame races={data.game_races} summary={summary} />}
          {tab === 'telemetry' && (
            <TelemetryLab eras={data.eras} safetyCarDemo={data.safety_car_demo} funnel={data.funnel} />
          )}
          {tab === 'circuits' && <CircuitExplorer circuits={data.circuits} />}
          {tab === 'notebooks' && <NotebookViewer notebooks={data.notebooks} sourceRepo={data.source_repo} />}
          {tab === 'paddock' && <TeamPaddock sourceRepo={data.source_repo} initialCommits={data.team_commits} />}
        </TabErrorBoundary>
      </main>

      {/* Footer */}
      <footer className="relative z-10 border-t border-white/10 mt-10 py-5 px-4 text-center text-xs font-mono text-zinc-400">
        FORMULAI1! 3D Hyper-Neon Pit Wall · Built by Matias Rathgeb · Auto-synced from{' '}
        <a
          href={`https://github.com/${data.source_repo}`}
          target="_blank"
          rel="noreferrer"
          className="text-[#00f5d4] hover:text-white underline"
        >
          {data.source_repo}
        </a>{' '}
        ({data.source_commit?.hash || 'main'})
      </footer>
    </div>
  )
}
