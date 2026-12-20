import { useState, useMemo } from 'react'
import { MapPin, Search, Clock, Repeat } from 'lucide-react'
import { CityDuelGame } from './TabMiniGames.jsx'

// Equirectangular projection onto a 800x400 SVG world grid
function project(lat, lng) {
  const x = ((lng + 180) / 360) * 800
  const y = ((90 - lat) / 180) * 400
  return { x, y }
}

function circuitDotColor(meanLap) {
  if (meanLap < 14) return '#fb923c'
  if (meanLap <= 19) return '#00d2be'
  return '#c084fc'
}

function predictabilityMeta(stdLap) {
  if (stdLap < 6) return { label: 'HIGH (TIGHT)', cls: 'text-emerald-400' }
  if (stdLap < 9.5) return { label: 'MEDIUM', cls: 'text-amber-300' }
  return { label: 'CHAOTIC (HIGH STD)', cls: 'text-red-400' }
}

export default function CircuitExplorer({ circuits }) {
  const [selectedId, setSelectedId] = useState(circuits[0]?.circuitId)
  const [query, setQuery] = useState('')
  const [sortBy, setSortBy] = useState('mean_lap')

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return circuits
      .filter((c) => !q || c.name.toLowerCase().includes(q) || c.country.toLowerCase().includes(q) || c.location.toLowerCase().includes(q))
      .sort((a, b) => a[sortBy] - b[sortBy])
  }, [circuits, query, sortBy])

  const selected = circuits.find((c) => c.circuitId === selectedId) || filtered[0] || circuits[0]

  return (
    <div className="space-y-6">
      <CityDuelGame circuits={circuits} onHighlightCircuit={setSelectedId} />
      {/* Interactive World Map */}
      <div className="f1-card rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-mono uppercase text-[#00d2be]">
              <MapPin className="w-3.5 h-3.5" /> Real GPS Coordinates (circuits.csv · ≥40 first stops)
            </div>
            <h2 className="text-2xl font-black text-white mt-0.5">Global Circuit Pit Window Map</h2>
          </div>
          <div className="flex items-center gap-3 text-xs font-mono text-zinc-400">
            <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-orange-400" /> Early stop (&lt;14L)</span>
            <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#00d2be]" /> Mid (14–19L)</span>
            <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-purple-400" /> Late (&gt;19L)</span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-8 bg-[#070a10] border border-zinc-800/90 rounded-xl p-3 overflow-hidden">
            <svg viewBox="0 0 800 400" className="w-full h-auto">
              {/* Subtle lat/lon graticule */}
              {[100, 200, 300].map((y) => (
                <line key={y} x1="0" y1={y} x2="800" y2={y} stroke="#161b26" strokeWidth="1" />
              ))}
              {[160, 320, 480, 640].map((x) => (
                <line key={x} x1={x} y1="0" x2={x} y2="400" stroke="#161b26" strokeWidth="1" />
              ))}
              {/* Equator */}
              <line x1="0" y1="200" x2="800" y2="200" stroke="#232a3b" strokeDasharray="4 4" strokeWidth="1" />
              {/* Simplified continent silhouettes */}
              <g fill="#141a26" stroke="#222b3d" strokeWidth="0.8">
                <path d="M90,70 L240,65 L265,120 L225,180 L170,190 L135,145 L85,115 Z" />
                <path d="M210,205 L280,210 L300,290 L255,355 L220,330 L205,260 Z" />
                <path d="M365,65 L475,55 L505,115 L445,140 L370,130 Z" />
                <path d="M375,148 L475,155 L495,245 L445,310 L395,280 L365,205 Z" />
                <path d="M490,65 L690,70 L710,165 L635,205 L540,185 L495,135 Z" />
                <path d="M635,255 L725,260 L735,325 L665,335 L630,295 Z" />
              </g>
              {/* Circuit markers */}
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
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedId(c.circuitId) } }}
                  >
                    {isSel && (
                      <circle cx={x} cy={y} r={14} fill="none" stroke="#e10600" strokeWidth="2">
                        <animate attributeName="r" values="8;18;8" dur="1.8s" repeatCount="indefinite" />
                        <animate attributeName="opacity" values="1;0.15;1" dur="1.8s" repeatCount="indefinite" />
                      </circle>
                    )}
                    <circle
                      cx={x}
                      cy={y}
                      r={isSel ? 6.5 : 4.2}
                      fill={isSel ? '#e10600' : fill}
                      stroke="#080a0f"
                      strokeWidth="1.2"
                    >
                      <title>{`${c.name} (${c.country}) — Mean 1st stop: Lap ${c.mean_lap}`}</title>
                    </circle>
                  </g>
                )
              })}
            </svg>
          </div>

          {/* Selected circuit telemetry card */}
          {selected && (
            <div className="lg:col-span-4 bg-zinc-900/80 border border-zinc-800 rounded-2xl p-5 space-y-4">
              <div>
                <span className="font-mono text-[11px] uppercase px-2.5 py-0.5 rounded-full bg-[#e10600]/20 text-[#e10600] border border-[#e10600]/40">
                  {selected.country} · {selected.location}
                </span>
                <h3 className="text-xl font-black text-white mt-2">{selected.name}</h3>
                <p className="text-xs font-mono text-zinc-500 mt-0.5">
                  {selected.lat.toFixed(2)}°, {selected.lng.toFixed(2)}° · {selected.count} recorded first stops
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="bg-zinc-950/70 border border-zinc-800 rounded-xl p-3">
                  <div className="text-[10px] font-mono text-zinc-500">MEAN 1ST STOP</div>
                  <div className="font-mono text-2xl font-black text-white">L{selected.mean_lap}</div>
                  <div className="text-[11px] font-mono text-zinc-400">±{selected.std_lap} std</div>
                </div>
                <div className="bg-zinc-950/70 border border-zinc-800 rounded-xl p-3">
                  <div className="text-[10px] font-mono text-zinc-500">RACE FRACTION</div>
                  <div className="font-mono text-2xl font-black text-[#00d2be]">{selected.mean_frac}%</div>
                  <div className="text-[11px] font-mono text-zinc-400">~{selected.mean_race_laps} laps</div>
                </div>
                <div className="bg-zinc-950/70 border border-zinc-800 rounded-xl p-3">
                  <div className="text-[10px] font-mono text-zinc-500 inline-flex items-center gap-1"><Clock className="w-3 h-3" /> PIT LANE TIME</div>
                  <div className="font-mono text-xl font-black text-amber-300">{selected.median_pit_s}s</div>
                  <div className="text-[11px] font-mono text-zinc-400">median duration</div>
                </div>
                <div className="bg-zinc-950/70 border border-zinc-800 rounded-xl p-3">
                  <div className="text-[10px] font-mono text-zinc-500 inline-flex items-center gap-1"><Repeat className="w-3 h-3" /> PREDICTABILITY</div>
                  <div className={`font-mono text-sm font-black mt-1 ${predictabilityMeta(selected.std_lap).cls}`}>
                    {predictabilityMeta(selected.std_lap).label}
                  </div>
                  <div className="text-[11px] font-mono text-zinc-400">median L{selected.median_lap}</div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Searchable table */}
      <div className="f1-card rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              aria-label="Search circuit or country"
              placeholder="Search circuit or country..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#e10600]"
            />
          </div>
          <div className="flex items-center gap-2 text-xs font-mono">
            <span className="text-zinc-500">SORT:</span>
            {[
              ['mean_lap', '1st Stop Lap'],
              ['median_pit_s', 'Pit Time'],
              ['std_lap', 'Chaos (Std)'],
            ].map(([k, lbl]) => (
              <button
                key={k}
                onClick={() => setSortBy(k)}
                className={`px-3 py-1.5 rounded-lg border cursor-pointer ${
                  sortBy === k ? 'bg-[#e10600] border-[#e10600] text-white' : 'bg-zinc-900 border-zinc-800 text-zinc-300'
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
              <tr className="border-b border-zinc-800 text-[11px] font-mono uppercase text-zinc-500">
                <th className="py-2.5 pr-4">Circuit</th>
                <th className="py-2.5 pr-4">Country</th>
                <th className="py-2.5 pr-4 text-right">Mean 1st Stop</th>
                <th className="py-2.5 pr-4 text-right">Std Dev</th>
                <th className="py-2.5 pr-4 text-right">Race %</th>
                <th className="py-2.5 text-right">Pit Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/60">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-xs font-mono text-zinc-500">
                    No circuits match “{query}”.
                  </td>
                </tr>
              ) : filtered.map((c) => {
                const active = selected?.circuitId === c.circuitId
                return (
                  <tr
                    key={c.circuitId}
                    onClick={() => setSelectedId(c.circuitId)}
                    className={`cursor-pointer transition ${active ? 'bg-[#e10600]/15 text-white' : 'hover:bg-zinc-900/70 text-zinc-300'}`}
                  >
                    <td className="py-2.5 pr-4 font-medium">{c.name}</td>
                    <td className="py-2.5 pr-4 text-zinc-400">{c.country}</td>
                    <td className="py-2.5 pr-4 text-right font-mono font-bold text-white">L{c.mean_lap}</td>
                    <td className="py-2.5 pr-4 text-right font-mono text-zinc-400">±{c.std_lap}</td>
                    <td className="py-2.5 pr-4 text-right font-mono text-[#00d2be]">{c.mean_frac}%</td>
                    <td className="py-2.5 text-right font-mono text-amber-300">{c.median_pit_s}s</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
