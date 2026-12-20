import { useEffect, useState } from 'react'
import { GitCommitHorizontal, Users, ExternalLink, Radio } from 'lucide-react'
import { HrRecruiterGame } from './TabMiniGames.jsx'

const DRIVERS = [
  { name: 'Matias', handle: 'FLAITE2420', number: '24', accent: 'border-[#e10600]', badge: 'text-[#e10600]', focus: '01 §3B Tyre Degradation · 02 §1 Data Selection & Era · Live Pit Wall' },
  { name: 'Jaime', handle: 'JaimeMarcosVives', number: '01', accent: 'border-[#00d2be]', badge: 'text-[#00d2be]', focus: '01 §1/2/5 Setup & Baseline · 02 §3 Safety Car & Lap Noise' },
  { name: 'César', handle: 'CesarPedVic', number: '14', accent: 'border-amber-400', badge: 'text-amber-400', focus: '01 §3A Pit Stop Patterns · 02 §4 DNFs, MNAR & Stints Table' },
  { name: 'María', handle: 'Team Member', number: '55', accent: 'border-purple-400', badge: 'text-purple-400', focus: '01 §4 Noise Analysis · 02 §2 Pit Stop Outliers (Specialisation)' },
]

export default function TeamPaddock({ sourceRepo, initialCommits }) {
  const [commits, setCommits] = useState(initialCommits || [])
  const [liveStatus, setLiveStatus] = useState('snapshot')

  useEffect(() => {
    let active = true
    fetch(`https://api.github.com/repos/${sourceRepo}/commits?per_page=15`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data) => {
        if (!active || !Array.isArray(data)) return
        setCommits(
          data.map((c) => ({
            hash: c.sha.slice(0, 7),
            author: c.commit?.author?.name || c.author?.login || 'Team',
            date: c.commit?.author?.date || '',
            message: (c.commit?.message || '').split('\n')[0],
            url: c.html_url,
          })),
        )
        setLiveStatus('live')
      })
      .catch(() => {
        if (active) setLiveStatus('snapshot')
      })
    return () => { active = false }
  }, [sourceRepo])

  return (
    <div className="space-y-6">
      <HrRecruiterGame />
      {/* Driver cards */}
      <div className="f1-card rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-mono uppercase text-[#00d2be]">
              <Users className="w-3.5 h-3.5" /> SA04 Machine Learning · Zuyd University
            </div>
            <h2 className="text-2xl font-black text-white mt-0.5">FORMULAI1! Team Paddock</h2>
          </div>
          <a
            href={`https://github.com/${sourceRepo}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-mono text-white"
          >
            github.com/{sourceRepo} <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {DRIVERS.map((d) => (
            <div key={d.name} className={`bg-zinc-900/70 rounded-xl p-4 border-l-4 border border-zinc-800 ${d.accent} flex flex-col justify-between gap-3`}>
              <div className="flex items-start justify-between">
                <div>
                  <div className="text-lg font-black text-white">{d.name}</div>
                  <div className="text-xs font-mono text-zinc-500">@{d.handle}</div>
                </div>
                <span className={`font-mono text-2xl font-black opacity-80 ${d.badge}`}>{d.number}</span>
              </div>
              <p className="text-xs text-zinc-300 leading-relaxed">{d.focus}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Live GitHub Commits Feed */}
      <div className="f1-card rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xl font-bold text-white inline-flex items-center gap-2">
              <GitCommitHorizontal className="w-5 h-5 text-[#e10600]" /> Live Team Commit Telemetry
            </h3>
            <p className="text-xs text-zinc-400">
              Pulls directly from GitHub API on load — every push by Jaime, César, María or Matias shows up immediately.
            </p>
          </div>
          <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono border ${
            liveStatus === 'live'
              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
              : 'bg-zinc-900 text-zinc-400 border-zinc-700'
          }`}>
            <Radio className={`w-3.5 h-3.5 ${liveStatus === 'live' ? 'animate-pulse' : ''}`} />
            {liveStatus === 'live' ? 'LIVE GITHUB API' : 'CACHED SNAPSHOT'}
          </span>
        </div>

        <div className="divide-y divide-zinc-800/70">
          {commits.map((c) => (
            <div key={c.hash + c.date} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-start gap-3">
                <span className="font-mono text-xs px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-[#00d2be] shrink-0">
                  {c.hash}
                </span>
                <div>
                  <div className="text-sm font-medium text-zinc-100">{c.message}</div>
                  <div className="text-xs text-zinc-500 font-mono mt-0.5">
                    {c.author} · {(() => { const d = c.date ? new Date(c.date) : null; return d && !Number.isNaN(d.getTime()) ? d.toLocaleString() : '' })()}
                  </div>
                </div>
              </div>
              <a
                href={c.url || `https://github.com/${sourceRepo}/commit/${c.hash}`}
                target="_blank"
                rel="noreferrer"
                className="text-xs font-mono text-zinc-400 hover:text-white shrink-0 inline-flex items-center gap-1"
              >
                diff <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
