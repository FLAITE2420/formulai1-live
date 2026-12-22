import { useEffect, useMemo, useState } from 'react'
import { GitCommitHorizontal, Users, ExternalLink, FileCheck2, Copy, Check } from 'lucide-react'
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

function buildStatementMarkdown(sourceRepo, notebooks, summary, commitCounts) {
  const secLines = (notebooks || []).flatMap((nb) =>
    (nb.status_table || []).map((r) => `- **${nb.filename} — ${r.section}:** Owner: ${r.owner} | Reviewer: ${r.reviewer}`),
  )
  const commitLines = Object.entries(commitCounts)
    .sort((a, b) => b[1] - a[1])
    .map(([author, cnt]) => `- ${author}: ${cnt} recent commits`)

  return [
    '# Technology & Contribution Statement — FORMULAI1! (SA04, Zuyd University)',
    '',
    '## 1. Team Contributions (Chain of Evidence)',
    `Repository: https://github.com/${sourceRepo}`,
    ...secLines,
    '',
    '### Recent Git Commit Attribution (latest 15 commits)',
    ...commitLines,
    '',
    '## 2. Verified Dataset & Pipeline Scope',
    `- Raw Ergast CSVs: ${summary?.raw_laps?.toLocaleString() || '589,081'} laps across ${summary?.raw_races?.toLocaleString() || '1,125'} races (read-only).`,
    `- Selected Pirelli era (2011–2024, excl. Belgium 2021): ${summary?.laps?.toLocaleString() || '320,254'} laps, ${summary?.races || 285} races, ${summary?.pit_stops?.toLocaleString() || '11,371'} pit stops, ${summary?.stints?.toLocaleString() || '17,106'} stints.`,
    `- Held-out test baselines (2022–2024, n=${summary?.test_strat_count?.toLocaleString() || '1,128'} strategic stops): Global mean MAE ${summary?.baseline_mae_overall_strat || 7.65} L, Per-circuit mean MAE ${summary?.baseline_mae_circuit_strat || 7.53} L.`,
    '',
    '## 3. Technology Stack & AI Assistance Disclosure',
    '- Data & ML: Python 3.11+, pandas, NumPy, SciPy, scikit-learn (strict Pipeline + 5-fold GroupKFold by season), Jupyter Notebooks.',
    '- Interactive Visual Showcase: React 18, Vite, Tailwind CSS v4, Recharts, deployed on Vercel with GitHub Actions sync.',
    '- AI Coding Assistants (Claude / Antigravity): Used for notebook scaffolding, debugging, code review, and visual showcase engineering; all analytical decisions, domain justifications, and verifications were reviewed and owned by the listed team members.',
  ].join('\n')
}

export default function TeamPaddock({ sourceRepo, initialCommits, notebooks, summary }) {
  const [commits, setCommits] = useState(initialCommits || [])
  const [liveStatus, setLiveStatus] = useState('snapshot')
  const [copied, setCopied] = useState(false)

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

  const commitCounts = useMemo(() => {
    const counts = {}
    for (const c of commits) {
      const key = c.author || 'Team'
      counts[key] = (counts[key] || 0) + 1
    }
    return counts
  }, [commits])

  const statementMd = useMemo(
    () => buildStatementMarkdown(sourceRepo, notebooks, summary, commitCounts),
    [sourceRepo, notebooks, summary, commitCounts],
  )

  const handleCopyStatement = () => {
    if (!navigator.clipboard) return
    navigator.clipboard.writeText(statementMd).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }).catch(() => {})
  }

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

      {/* Live PI6 Mandatory Technology & Contribution Statement Draft */}
      <div className="f1-card rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-mono text-zinc-400">
              <FileCheck2 className="w-4 h-4 text-zinc-400" strokeWidth={1.5} />
              <span>PI6 rubric requirement · Mandatory portfolio appendix</span>
            </div>
            <h3 className="text-lg font-semibold text-zinc-100 mt-1">Technology &amp; contribution statement draft</h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Auto-assembled from notebook ownership tables, live git history, and verified pipeline metrics so the team can paste it straight into the final PI6 portfolio.
            </p>
          </div>
          <button
            onClick={handleCopyStatement}
            className="btn-primary px-3.5 py-2 rounded-lg text-xs font-mono font-medium cursor-pointer inline-flex items-center gap-1.5 shrink-0"
          >
            {copied ? <Check className="w-4 h-4" strokeWidth={1.5} /> : <Copy className="w-4 h-4" strokeWidth={1.5} />}
            <span>{copied ? 'Copied Markdown' : 'Copy Markdown'}</span>
          </button>
        </div>

        <pre className="bg-[#0d0e11] border border-white/[0.08] rounded-lg p-4 text-xs font-mono text-zinc-300 overflow-x-auto max-h-64 leading-relaxed">
          <code>{statementMd}</code>
        </pre>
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
