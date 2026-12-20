import { useState, useMemo } from 'react'
import { BookOpen, Code2, FileText, ExternalLink } from 'lucide-react'
import { CodeTranslatorGame } from './TabMiniGames.jsx'

const STATUS_STYLE = {
  '✅': 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  '🟩': 'bg-teal-500/20 text-teal-300 border-teal-500/40',
  '🟨': 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  '⬜': 'bg-zinc-800 text-zinc-400 border-zinc-700',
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
      {/* Notebook switcher + Status Tracker */}
      <div className="f1-card rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-mono uppercase text-[#e10600]">
              <BookOpen className="w-3.5 h-3.5" /> Synced Directly from GitHub (.ipynb)
            </div>
            <h2 className="text-2xl font-black text-white mt-0.5">Live Jupyter Notebook Explorer</h2>
            <p className="text-xs text-zinc-400 mt-1">
              Every research question, Python cell, self-check and justification table — always live with our repo for full PI6 transparency.
            </p>
          </div>
          <a
            href={`https://github.com/${sourceRepo}/blob/main/CODE/${nb.filename}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-mono text-white transition"
          >
            Open {nb.filename} on GitHub <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        {/* Notebook tabs */}
        <div className="flex flex-wrap gap-2">
          {notebooks.map((item, i) => (
            <button
              key={item.filename}
              onClick={() => { setNbIdx(i); setSectionFilter('ALL') }}
              className={`px-4 py-2.5 rounded-xl text-sm font-mono font-bold border transition cursor-pointer ${
                i === nbIdx
                  ? 'bg-[#e10600] border-[#e10600] text-white'
                  : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-600'
              }`}
            >
              {item.filename} <span className="opacity-75 font-normal">({item.cell_count} cells)</span>
            </button>
          ))}
        </div>

        {/* Live Status Table parsed from cell 0 */}
        {nb.status_table.length > 0 && (
          <div className="overflow-x-auto bg-zinc-950/60 border border-zinc-800/80 rounded-xl p-4">
            <div className="text-[11px] font-mono uppercase text-zinc-400 mb-2">
              Live Section Progress ({nb.title})
            </div>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-800 font-mono text-zinc-500">
                  <th className="py-1.5 pr-4">Section</th>
                  <th className="py-1.5 pr-4">Owner</th>
                  <th className="py-1.5 pr-4">Reviewer</th>
                  <th className="py-1.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/50">
                {nb.status_table.map((row) => (
                  <tr key={row.section} className="text-zinc-200">
                    <td className="py-2 pr-4 font-medium">{row.section}</td>
                    <td className="py-2 pr-4 font-mono text-zinc-300">{row.owner}</td>
                    <td className="py-2 pr-4 font-mono text-zinc-400">{row.reviewer}</td>
                    <td className="py-2">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-md border font-mono text-xs ${STATUS_STYLE[row.status] || STATUS_STYLE['⬜']}`}>
                        {row.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Section filter pills */}
        <div className="flex flex-wrap gap-1.5">
          <button
            onClick={() => setSectionFilter('ALL')}
            className={`px-3 py-1 rounded-lg text-xs font-mono border cursor-pointer ${
              sectionFilter === 'ALL' ? 'bg-white text-black border-white font-bold' : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white'
            }`}
          >
            All Sections ({nb.cells.length})
          </button>
          {sections.map((sec) => (
            <button
              key={sec}
              onClick={() => setSectionFilter(sec)}
              className={`px-3 py-1 rounded-lg text-xs font-mono border cursor-pointer max-w-[260px] truncate ${
                sectionFilter === sec ? 'bg-[#00d2be] text-black border-[#00d2be] font-bold' : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white'
              }`}
              title={sec}
            >
              {sec}
            </button>
          ))}
        </div>
      </div>

      {/* Rendered Jupyter Cells */}
      <div className="space-y-3">
        {visibleCells.map((cell) => (
          <div
            key={cell.index}
            className={`rounded-xl border overflow-hidden ${
              cell.type === 'code'
                ? 'bg-[#0b0e16] border-zinc-800'
                : 'bg-zinc-900/50 border-zinc-800/70'
            }`}
          >
            <div className="flex items-center justify-between px-4 py-1.5 bg-zinc-950/70 border-b border-zinc-800/80 text-[11px] font-mono text-zinc-500">
              <span className="inline-flex items-center gap-1.5">
                {cell.type === 'code' ? <Code2 className="w-3.5 h-3.5 text-[#00d2be]" /> : <FileText className="w-3.5 h-3.5 text-amber-400" />}
                In [{cell.index}] · {cell.type.toUpperCase()}
              </span>
              <span className="truncate max-w-[55%] text-zinc-600">{cell.section}</span>
            </div>
            {cell.type === 'code' ? (
              <pre className="p-4 text-xs leading-relaxed overflow-x-auto text-teal-100/95 font-mono">
                <code>{cell.source}</code>
              </pre>
            ) : (
              <div className="p-4 text-sm leading-relaxed text-zinc-200 whitespace-pre-wrap break-words">
                {cell.source}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
