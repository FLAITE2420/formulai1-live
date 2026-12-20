import { useState, useMemo } from 'react'
import { MapPin, Search, Clock, Repeat } from 'lucide-react'
import { CityDuelGame } from './TabMiniGames.jsx'

// Equirectangular projection onto an 800x400 SVG world grid
function project(lat, lng) {
  const x = ((lng + 180) / 360) * 800
  const y = ((90 - lat) / 180) * 400
  return { x, y }
}

function circuitDotColor(meanLap) {
  if (meanLap < 14) return '#f97316'
  if (meanLap <= 19) return '#38bdf8'
  return '#a78bfa'
}

function predictabilityMeta(stdLap) {
  if (stdLap < 6) return { label: 'High (tight)', cls: 'text-emerald-400' }
  if (stdLap < 9.5) return { label: 'Medium', cls: 'text-amber-300' }
  return { label: 'High variance', cls: 'text-red-400' }
}

export default function CircuitExplorer({ circuits }) {
  const [selectedId, setSelectedId] = useState(circuits[0]?.circuitId)
  const [query, setQuery] = useState('')
  const [sortBy, setSortBy] = useState('mean_lap')

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return circuits
      .filter(
        (c) =>
          !q ||
          c.name.toLowerCase().includes(q) ||
          c.country.toLowerCase().includes(q) ||
          c.location.toLowerCase().includes(q),
      )
      .sort((a, b) => a[sortBy] - b[sortBy])
  }, [circuits, query, sortBy])

  const selected = circuits.find((c) => c.circuitId === selectedId) || filtered[0] || circuits[0]

  return (
    <div className="space-y-6">
      <CityDuelGame circuits={circuits} onHighlightCircuit={setSelectedId} />

      <div className="f1-card rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-mono text-zinc-400">
              <MapPin className="w-4 h-4 text-zinc-400" strokeWidth={1.5} />
              <span>GPS coordinates from circuits.csv (&ge;40 first stops)</span>
            </div>
            <h2 className="text-xl font-semibold text-zinc-100 mt-1">Global circuit pit window map</h2>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs font-mono text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-orange-400" /> Early (&lt;14L)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-sky-400" /> Mid (14–19L)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-violet-400" /> Late (&gt;19L)
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-8 bg-[#0d0e11] border border-white/[0.08] rounded-lg p-3 overflow-hidden">
            <svg viewBox="0 0 800 400" className="w-full h-auto">
              {[100, 200, 300].map((y) => (
                <line key={y} x1="0" y1={y} x2="800" y2={y} stroke="#1a1d24" strokeWidth="1" />
              ))}
              {[160, 320, 480, 640].map((x) => (
                <line key={x} x1={x} y1="0" x2={x} y2="400" stroke="#1a1d24" strokeWidth="1" />
              ))}
              <line x1="0" y1="200" x2="800" y2="200" stroke="#262a34" strokeDasharray="4 4" strokeWidth="1" />
              <g fill="#181b22" stroke="#262b36" strokeWidth="0.8">
                <path d="M90,70 L240,65 L265,120 L225,180 L170,190 L135,145 L85,115 Z" />
                <path d="M210,205 L280,210 L300,290 L255,355 L220,330 L205,260 Z" />
                <path d="M365,65 L475,55 L505,115 L445,140 L370,130 Z" />
                <path d="M375,148 L475,155 L495,245 L445,310 L395,280 L365,205 Z" />
                <path d="M490,65 L690,70 L710,165 L635,205 L540,185 L495,135 Z" />
                <path d="M635,255 L725,260 L735,325 L665,335 L630,295 Z" />
              </g>
              {circuits.map((c) => {
                const { x, y } = project(c.lat, c.lng)
                const isSel = selected && c.circuitId === selected.circuitId
                const fill = circuitDotColor(c.mean_lap)
                return (
                  <g
                    key={c.circuitId}
                    role="button"
                    tabIndex={0}
                    aria-label={`${c.name}, ${c.country}, mean first stop lap ${c.mean_lap}`}
                    className="cursor-pointer focus:outline-none"
                    onClick={() => setSelectedId(c.circuitId)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        setSelectedId(c.circuitId)
                      }
                    }}
                  >
                    {isSel && (
                      <circle
                        cx={x}
                        cy={y}
                        r={11}
                        fill="rgba(225, 29, 29, 0.14)"
                        stroke="#e11d1d"
                        strokeWidth="1.5"
                      />
                    )}
                    <circle
                      cx={x}
                      cy={y}
                      r={isSel ? 5.5 : 4}
                      fill={isSel ? '#e11d1d' : fill}
                      stroke="#0d0e11"
                      strokeWidth="1.2"
                    >
                      <title>{`${c.name} (${c.country}) — Mean 1st stop: Lap ${c.mean_lap}`}</title>
                    </circle>
                  </g>
                )
              })}
            </svg>
          </div>

          {selected && (
            <div className="lg:col-span-4 bg-[#1b1e24] border border-white/[0.08] rounded-lg p-5 space-y-4">
              <div>
                <div className="font-mono text-xs text-zinc-400">
                  {selected.country} · {selected.location}
                </div>
                <h3 className="text-lg font-semibold text-zinc-100 mt-1">{selected.name}</h3>
                <p className="text-xs font-mono text-zinc-500 mt-0.5 tabular-nums">
                  {selected.lat.toFixed(2)}&deg;, {selected.lng.toFixed(2)}&deg; · {selected.count} recorded first stops
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="bg-[#14161a] border border-white/[0.08] rounded-lg p-3">
                  <div className="text-xs font-mono text-zinc-400">Mean 1st stop</div>
                  <div className="font-mono text-xl font-semibold text-zinc-100 tabular-nums mt-0.5">L{selected.mean_lap}</div>
                  <div className="text-xs font-mono text-zinc-500 tabular-nums">&plusmn;{selected.std_lap} std</div>
                </div>
                <div className="bg-[#14161a] border border-white/[0.08] rounded-lg p-3">
                  <div className="text-xs font-mono text-zinc-400">Race fraction</div>
                  <div className="font-mono text-xl font-semibold text-sky-300 tabular-nums mt-0.5">{selected.mean_frac}%</div>
                  <div className="text-xs font-mono text-zinc-500 tabular-nums">~{selected.mean_race_laps} laps</div>
                </div>
                <div className="bg-[#14161a] border border-white/[0.08] rounded-lg p-3">
                  <div className="text-xs font-mono text-zinc-400 inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-zinc-500" strokeWidth={1.5} /> Pit lane
                  </div>
                  <div className="font-mono text-xl font-semibold text-amber-300 tabular-nums mt-0.5">{selected.median_pit_s}s</div>
                  <div className="text-xs font-mono text-zinc-500">Median duration</div>
                </div>
                <div className="bg-[#14161a] border border-white/[0.08] rounded-lg p-3">
                  <div className="text-xs font-mono text-zinc-400 inline-flex items-center gap-1">
                    <Repeat className="w-3.5 h-3.5 text-zinc-500" strokeWidth={1.5} /> Spread
                  </div>
                  <div className={`font-mono text-sm font-semibold mt-1.5 ${predictabilityMeta(selected.std_lap).cls}`}>
                    {predictabilityMeta(selected.std_lap).label}
                  </div>
                  <div className="text-xs font-mono text-zinc-500 tabular-nums">Median L{selected.median_lap}</div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="f1-card rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" strokeWidth={1.5} />
            <input
              type="text"
              aria-label="Search circuit or country"
              placeholder="Search circuit or country..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#0d0e11] border border-white/[0.08] text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-white/[0.24]"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            <span className="text-zinc-500">Sort by</span>
            {[
              ['mean_lap', '1st stop lap'],
              ['median_pit_s', 'Pit time'],
              ['std_lap', 'Variance (std)'],
            ].map(([k, lbl]) => (
              <button
                key={k}
                onClick={() => setSortBy(k)}
                className={`px-3 py-1.5 rounded-lg border transition-colors cursor-pointer ${
                  sortBy === k
                    ? 'bg-[#f3f4f6] border-[#f3f4f6] text-[#0d0e11] font-medium'
                    : 'bg-[#1b1e24] border-white/[0.08] text-zinc-300 hover:border-white/[0.18]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-white/[0.08] text-xs font-mono text-zinc-500">
                <th className="py-2.5 pr-4 font-normal">Circuit</th>
                <th className="py-2.5 pr-4 font-normal">Country</th>
                <th className="py-2.5 pr-4 text-right font-normal">Mean 1st stop</th>
                <th className="py-2.5 pr-4 text-right font-normal">Std dev</th>
                <th className="py-2.5 pr-4 text-right font-normal">Race %</th>
                <th className="py-2.5 text-right font-normal">Pit time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-xs font-mono text-zinc-500">
                    No circuits match “{query}”.
                  </td>
                </tr>
              ) : (
                filtered.map((c) => {
                  const active = selected?.circuitId === c.circuitId
                  return (
                    <tr
                      key={c.circuitId}
                      onClick={() => setSelectedId(c.circuitId)}
                      className={`cursor-pointer transition-colors ${
                        active ? 'bg-[#1b1e24] text-zinc-100' : 'hover:bg-[#1b1e24]/50 text-zinc-300'
                      }`}
                    >
                      <td className="py-2.5 pr-4 font-medium">{c.name}</td>
                      <td className="py-2.5 pr-4 text-zinc-400">{c.country}</td>
                      <td className="py-2.5 pr-4 text-right font-mono font-medium text-zinc-100 tabular-nums">L{c.mean_lap}</td>
                      <td className="py-2.5 pr-4 text-right font-mono text-zinc-400 tabular-nums">&plusmn;{c.std_lap}</td>
                      <td className="py-2.5 pr-4 text-right font-mono text-sky-300 tabular-nums">{c.mean_frac}%</td>
                      <td className="py-2.5 text-right font-mono text-amber-300 tabular-nums">{c.median_pit_s}s</td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
