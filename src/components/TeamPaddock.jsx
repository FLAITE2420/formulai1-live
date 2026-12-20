import { useEffect, useState } from 'react'
import { GitCommitHorizontal, Users, ExternalLink } from 'lucide-react'
import { HrRecruiterGame } from './TabMiniGames.jsx'

const DRIVERS = [
  {
    name: 'Matias',
    handle: 'FLAITE2420',
    number: '24',
    focus: '01 §3B Tyre degradation · 02 §1 Data selection and era · Live Pit Wall',
  },
  {
    name: 'Jaime',
    handle: 'JaimeMarcosVives',
    number: '01',
    focus: '01 §1/2/5 Setup and baseline · 02 §3 Safety Car and lap noise',
  },
  {
    name: 'César',
    handle: 'CesarPedVic',
    number: '14',
    focus: '01 §3A Pit stop patterns · 02 §4 DNFs, MNAR, and stints table',
  },
  {
    name: 'María',
    handle: 'Team Member',
    number: '55',
    focus: '01 §4 Noise analysis · 02 §2 Pit stop outliers (specialisation)',
  },
]

function formatCommitDate(rawDate) {
  if (!rawDate) return ''
  const d = new Date(rawDate)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString()
}

export default function TeamPaddock({ sourceRepo, initialCommits }) {
  const [commits, setCommits] = useState(initialCommits || [])
  const [liveStatus, setLiveStatus] = useState('snapshot')

  useEffect(() => {
    let active = true
    fetch(`https://api.github.com/repos/${sourceRepo}/commits?per_page=15`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('GitHub API unavailable'))))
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
    return () => {
      active = false
    }
  }, [sourceRepo])

  return (
    <div className="space-y-6">
      <HrRecruiterGame />

      <div className="f1-card rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-mono text-zinc-400">
              <Users className="w-4 h-4 text-zinc-400" strokeWidth={1.5} />
              <span>SA04 Machine Learning · Zuyd University</span>
            </div>
            <h2 className="text-xl font-semibold text-zinc-100 mt-1">FORMULAI1! team paddock</h2>
          </div>
          <a
            href={`https://github.com/${sourceRepo}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#1b1e24] hover:bg-[#232730] border border-white/[0.08] text-xs font-mono text-zinc-200 transition-colors"
          >
            github.com/{sourceRepo} <ExternalLink className="w-4 h-4 text-zinc-400" strokeWidth={1.5} />
          </a>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {DRIVERS.map((d) => (
            <div
              key={d.name}
              className="bg-[#1b1e24] rounded-lg p-4 border border-white/[0.08] flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between">
                <div>
                  <div className="text-base font-semibold text-zinc-100">{d.name}</div>
                  <div className="text-xs font-mono text-zinc-500">@{d.handle}</div>
                </div>
                <span className="font-mono text-lg font-medium text-zinc-500 tabular-nums">{d.number}</span>
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed">{d.focus}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="f1-card rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-lg font-semibold text-zinc-100 inline-flex items-center gap-2">
              <GitCommitHorizontal className="w-4 h-4 text-zinc-400" strokeWidth={1.5} />
              <span>Team commit telemetry</span>
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Fetched directly from the GitHub API on load so every push by Jaime, César, María, or Matias appears immediately.
            </p>
          </div>
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-md text-xs font-mono bg-[#1b1e24] border border-white/[0.08] text-zinc-300">
            <span
              className={`w-2 h-2 rounded-full ${liveStatus === 'live' ? 'bg-emerald-400' : 'bg-zinc-500'}`}
            />
            {liveStatus === 'live' ? 'Live GitHub API' : 'Cached snapshot'}
          </span>
        </div>

        <div className="divide-y divide-white/[0.06]">
          {commits.map((c) => (
            <div
              key={c.hash + c.date}
              className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div className="flex items-start gap-3 min-w-0">
                <span className="font-mono text-xs px-2 py-0.5 rounded bg-[#1b1e24] border border-white/[0.08] text-zinc-300 shrink-0 tabular-nums">
                  {c.hash}
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-medium text-zinc-100">{c.message}</div>
                  <div className="text-xs text-zinc-500 font-mono mt-0.5 tabular-nums">
                    {c.author} · {formatCommitDate(c.date)}
                  </div>
                </div>
              </div>
              <a
                href={c.url || `https://github.com/${sourceRepo}/commit/${c.hash}`}
                target="_blank"
                rel="noreferrer"
                className="text-xs font-mono text-zinc-400 hover:text-zinc-100 transition-colors shrink-0 inline-flex items-center gap-1"
              >
                diff <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.5} />
              </a>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
