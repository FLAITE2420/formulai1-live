import { useState, useMemo } from 'react'
import { BookOpen, Code2, FileText, ExternalLink } from 'lucide-react'
import { CodeTranslatorGame } from './TabMiniGames.jsx'

const STATUS_META = {
  '\u2705': { label: 'Reviewed', dot: 'bg-emerald-400', text: 'text-emerald-300' },
  '\uD83D\uDFE9': { label: 'Ready', dot: 'bg-sky-400', text: 'text-sky-300' },
  '\uD83D\uDFE8': { label: 'In progress', dot: 'bg-amber-400', text: 'text-amber-300' },
  '\u2B1C': { label: 'Not started', dot: 'bg-zinc-600', text: 'text-zinc-400' },
}

function getStatusMeta(rawStatus) {
  return STATUS_META[rawStatus] || { label: rawStatus || 'Pending', dot: 'bg-zinc-600', text: 'text-zinc-400' }
}

export default function NotebookViewer({ notebooks, sourceRepo }) {
  const [nbIdx, setNbIdx] = useState(Math.max(0, notebooks.length - 1))
  const [sectionFilter, setSectionFilter] = useState('ALL')

  const nb = notebooks[nbIdx] || notebooks[0]

  const sections = useMemo(() => {
    if (!nb) return []
    const seen = []
    for (const c of nb.cells) {
      if (!seen.includes(c.section)) seen.push(c.section)
    }
    return seen
  }, [nb])

  const visibleCells = useMemo(() => {
    if (!nb) return []
    return sectionFilter === 'ALL' ? nb.cells : nb.cells.filter((c) => c.section === sectionFilter)
  }, [nb, sectionFilter])

  if (!nb) return null

  return (
    <div className="space-y-6">
      <CodeTranslatorGame />

      <div className="f1-card rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-mono text-zinc-400">
              <BookOpen className="w-4 h-4 text-zinc-400" strokeWidth={1.5} />
              <span>Synced from GitHub (.ipynb)</span>
            </div>
            <h2 className="text-xl font-semibold text-zinc-100 mt-1">Jupyter notebook explorer</h2>
            <p className="text-xs text-zinc-400 mt-1">
              Every research question, Python cell, self-check, and decision table, synced directly with the repository for PI6 transparency.
            </p>
          </div>
          <a
            href={`https://github.com/${sourceRepo}/blob/main/CODE/${nb.filename}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#1b1e24] hover:bg-[#232730] border border-white/[0.08] text-xs font-mono text-zinc-200 transition-colors"
          >
            Open {nb.filename} on GitHub <ExternalLink className="w-4 h-4 text-zinc-400" strokeWidth={1.5} />
          </a>
        </div>

        <div className="flex flex-wrap gap-2">
          {notebooks.map((item, i) => (
            <button
              key={item.filename}
              onClick={() => {
                setNbIdx(i)
                setSectionFilter('ALL')
              }}
              className={`px-3.5 py-2 rounded-lg text-xs font-mono font-medium border transition-colors cursor-pointer ${
                i === nbIdx
                  ? 'bg-[#f3f4f6] border-[#f3f4f6] text-[#0d0e11]'
                  : 'bg-[#1b1e24] border-white/[0.08] text-zinc-300 hover:border-white/[0.18]'
              }`}
            >
              {item.filename} <span className="opacity-70 font-normal">({item.cell_count} cells)</span>
            </button>
          ))}
        </div>

        {nb.status_table.length > 0 && (
          <div className="overflow-x-auto bg-[#0d0e11] border border-white/[0.08] rounded-lg p-4">
            <div className="text-xs font-mono text-zinc-400 mb-2">
              Section progress ({nb.title})
            </div>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/[0.08] font-mono text-zinc-500">
                  <th className="py-1.5 pr-4 font-normal">Section</th>
                  <th className="py-1.5 pr-4 font-normal">Owner</th>
                  <th className="py-1.5 pr-4 font-normal">Reviewer</th>
                  <th className="py-1.5 font-normal">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {nb.status_table.map((row) => {
                  const st = getStatusMeta(row.status)
                  return (
                    <tr key={row.section} className="text-zinc-200">
                      <td className="py-2 pr-4 font-medium">{row.section}</td>
                      <td className="py-2 pr-4 font-mono text-zinc-300">{row.owner}</td>
                      <td className="py-2 pr-4 font-mono text-zinc-400">{row.reviewer}</td>
                      <td className="py-2">
                        <span className={`inline-flex items-center gap-1.5 font-mono text-xs ${st.text}`}>
                          <span className={`w-2 h-2 rounded-full ${st.dot}`} />
                          {st.label}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-wrap gap-1.5">
          <button
            onClick={() => setSectionFilter('ALL')}
            className={`px-3 py-1 rounded-md text-xs font-mono border transition-colors cursor-pointer ${
              sectionFilter === 'ALL'
                ? 'bg-[#f3f4f6] text-[#0d0e11] border-[#f3f4f6] font-medium'
                : 'bg-[#1b1e24] border-white/[0.08] text-zinc-400 hover:text-zinc-200'
            }`}
          >
            All sections ({nb.cells.length})
          </button>
          {sections.map((sec) => (
            <button
              key={sec}
              onClick={() => setSectionFilter(sec)}
              className={`px-3 py-1 rounded-md text-xs font-mono border transition-colors cursor-pointer max-w-[260px] truncate ${
                sectionFilter === sec
                  ? 'bg-[#1b1e24] text-zinc-100 border-[#e11d1d]/70 font-medium'
                  : 'bg-[#0d0e11] border-white/[0.08] text-zinc-400 hover:text-zinc-200'
              }`}
              title={sec}
            >
              {sec}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        {visibleCells.map((cell) => (
          <div
            key={cell.index}
            className={`rounded-xl border overflow-hidden ${
              cell.type === 'code'
                ? 'bg-[#0d0e11] border-white/[0.08]'
                : 'bg-[#14161a] border-white/[0.08]'
            }`}
          >
            <div className="flex items-center justify-between px-4 py-1.5 bg-[#1b1e24]/60 border-b border-white/[0.06] text-xs font-mono text-zinc-500">
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                {cell.type === 'code' ? (
                  <Code2 className="w-3.5 h-3.5 text-zinc-400" strokeWidth={1.5} />
                ) : (
                  <FileText className="w-3.5 h-3.5 text-zinc-400" strokeWidth={1.5} />
                )}
                In [{cell.index}] · {cell.type === 'code' ? 'Code' : 'Markdown'}
              </span>
              <span className="truncate max-w-[55%] text-zinc-500">{cell.section}</span>
            </div>
            {cell.type === 'code' ? (
              <pre className="p-4 text-xs leading-relaxed overflow-x-auto text-zinc-200 font-mono">
                <code>{cell.source}</code>
              </pre>
            ) : (
              <div className="p-4 text-sm leading-relaxed text-zinc-300 whitespace-pre-wrap break-words">
                {cell.source}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
