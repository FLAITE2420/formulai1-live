import { useState, useMemo } from 'react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceArea,
  ReferenceLine,
  Legend,
} from 'recharts'
import { Sliders, Layers, Activity, Filter } from 'lucide-react'
import { DataDetectiveGame } from './TabMiniGames.jsx'

const ERA_META = {
  '2011-2013': { label: '2011–2013 · V8 High-Wear Pirelli', color: '#f97316' },
  '2014-2021': { label: '2014–2021 · V6 Turbo-Hybrid', color: '#00d2be' },
  '2022-2024': { label: '2022–2024 · Ground Effect 18"', color: '#a855f7' },
}

export default function TelemetryLab({ eras, safetyCarDemo, funnel }) {
  const [selectedEra, setSelectedEra] = useState('2022-2024')
  const [excludeEarly, setExcludeEarly] = useState(true)
  const [scThreshold, setScThreshold] = useState(safetyCarDemo.default_threshold || 1.1)

  const eraData = eras[selectedEra]
  const eraStats = excludeEarly ? eraData.strategic : eraData.all

  // Build combined degradation series across all 3 eras (tyre_age 2..35)
  const degCombined = useMemo(() => {
    const map = {}
    for (const [eraKey, obj] of Object.entries(eras)) {
      for (const pt of obj.degradation) {
        if (!map[pt.tyre_age]) map[pt.tyre_age] = { tyre_age: pt.tyre_age }
        map[pt.tyre_age][eraKey] = pt.rel_time
      }
    }
    return Object.values(map).sort((a, b) => a.tyre_age - b.tyre_age)
  }, [eras])

  // Compute flagged Safety Car laps dynamically from slider threshold
  const flaggedLaps = useMemo(
    () => safetyCarDemo.laps.filter((l) => l.sc_ratio > scThreshold).map((l) => l.lap),
    [safetyCarDemo, scThreshold],
  )

  return (
    <div className="space-y-6">
      <DataDetectiveGame />
      {/* Row 1: Matias Era Switcher + Degradation */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 f1-card rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-mono uppercase text-[#00d2be]">
                <Layers className="w-3.5 h-3.5" /> Notebook 02 §1 · Matias (Data Selection & Era)
              </div>
              <h3 className="text-xl font-bold text-white mt-0.5">First Pit Stop Distribution by Era</h3>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-mono text-zinc-300 bg-zinc-900 border border-zinc-800 px-3 py-1.5 rounded-lg cursor-pointer">
              <input
                type="checkbox"
                checked={excludeEarly}
                onChange={(e) => setExcludeEarly(e.target.checked)}
                className="accent-[#e10600]"
              />
              Exclude lap 1–2 non-strategic stops
            </label>
          </div>

          <div className="flex flex-wrap gap-2">
            {Object.entries(ERA_META).map(([k, meta]) => (
              <button
                key={k}
                onClick={() => setSelectedEra(k)}
                className={`px-3.5 py-2 rounded-xl text-xs font-mono font-semibold border transition cursor-pointer ${
                  selectedEra === k
                    ? 'bg-white text-black border-white'
                    : 'bg-zinc-900/70 text-zinc-300 border-zinc-800 hover:border-zinc-600'
                }`}
              >
                {meta.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              ['FIRST STOPS', eraStats.count.toLocaleString()],
              ['MEAN LAP', eraStats.mean],
              ['MEDIAN LAP', eraStats.median],
              ['STD DEV', `±${eraStats.std}`],
            ].map(([label, val]) => (
              <div key={label} className="bg-zinc-900/80 border border-zinc-800 rounded-xl p-3">
                <div className="text-[10px] font-mono text-zinc-500">{label}</div>
                <div className="font-mono text-xl font-black text-white mt-0.5">{val}</div>
              </div>
            ))}
          </div>

          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={eraData.histogram}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1f2433" />
                <XAxis dataKey="bin" tick={{ fill: '#9ca3af', fontSize: 10 }} interval={1} />
                <YAxis tick={{ fill: '#9ca3af', fontSize: 11 }} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0e111a', borderColor: '#272c3d', borderRadius: 10, fontSize: 12 }}
                />
                <Bar
                  dataKey={excludeEarly ? 'strategic' : 'all'}
                  name="First pit stops"
                  fill={ERA_META[selectedEra].color}
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="text-xs text-zinc-400">
            Notice the <strong className="text-zinc-200">~3.7-lap shift</strong> from 2011–2013 (strategic mean 15.3) to 2014–2024 (19.0–19.1). That is why we keep all Pirelli seasons and add <code className="text-teal-300">era</code> as a feature instead of dropping 26% of our races.
          </p>
        </div>

        {/* Matias 3B: Tyre degradation vs Fuel burn */}
        <div className="xl:col-span-5 f1-card rounded-2xl p-6 space-y-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-mono uppercase text-purple-400">
              <Activity className="w-3.5 h-3.5" /> Notebook 01 §3B · Matias (Tyre Degradation)
            </div>
            <h3 className="text-xl font-bold text-white mt-0.5">Fuel Burn vs Tyre Age</h3>
            <p className="text-xs text-zinc-400 mt-1">
              Median relative lap time (lap / driver race median) across tyre age on clean laps (&lt;1.07×). Laps actually get <em>faster</em> as fuel burns off (~0.03 s/kg), hiding tyre wear!
            </p>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={degCombined}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1f2433" />
                <XAxis dataKey="tyre_age" type="number" domain={[2, 35]} allowDecimals={false} tick={{ fill: '#9ca3af', fontSize: 11 }} label={{ value: 'Tyre age (laps)', position: 'insideBottom', offset: -2, fill: '#6b7280', fontSize: 11 }} />
                <YAxis domain={[0.985, 1.008]} tick={{ fill: '#9ca3af', fontSize: 11 }} />
                <Tooltip contentStyle={{ backgroundColor: '#0e111a', borderColor: '#272c3d', borderRadius: 10, fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <ReferenceLine y={1} stroke="#52525b" strokeDasharray="4 4" />
                <Line type="monotone" dataKey="2011-2013" stroke="#f97316" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="2014-2021" stroke="#00d2be" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="2022-2024" stroke="#a855f7" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="bg-zinc-900/70 border border-zinc-800 rounded-xl p-3 text-xs text-zinc-300">
            <strong className="text-purple-300">Model takeaway:</strong> Raw lap times require <strong>fuel-correction</strong> before computing tyre-degradation slope features in Notebook 03/04.
          </div>
        </div>
      </div>

      {/* Row 2: Jaime's Interactive Safety Car Slider */}
      <div className="f1-card rounded-2xl p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-mono uppercase text-amber-400">
              <Sliders className="w-3.5 h-3.5" /> Notebook 02 §3 · Jaime (Live Safety Car Detector)
            </div>
            <h3 className="text-xl font-bold text-white mt-0.5">{safetyCarDemo.race} — VER vs HAM vs PER</h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Drag the <code className="text-amber-300">sc_ratio</code> threshold slider (lap median ÷ race median) to see how our detector catches the Lap 36 VSC and Lap 53–56 Safety Car.
            </p>
          </div>
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3 min-w-[260px]">
            <div className="flex items-center justify-between text-xs font-mono mb-1.5">
              <span className="text-zinc-400">SC THRESHOLD</span>
              <span className="text-amber-400 font-bold text-sm">{scThreshold.toFixed(2)}×</span>
            </div>
            <input
              type="range"
              aria-label="Safety Car detection threshold ratio"
              min={1.02}
              max={1.35}
              step={0.01}
              value={scThreshold}
              onChange={(e) => setScThreshold(Number(e.target.value))}
              className="w-full accent-amber-400 cursor-pointer"
            />
            <div className="text-[11px] font-mono text-zinc-400 mt-1">
              Flagged laps ({flaggedLaps.length}): <span className="text-amber-300">{flaggedLaps.length ? flaggedLaps.join(', ') : 'none'}</span>
            </div>
          </div>
        </div>

        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={safetyCarDemo.laps}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1f2433" />
              <XAxis dataKey="lap" type="number" domain={[1, safetyCarDemo.laps.length || 58]} allowDecimals={false} tick={{ fill: '#9ca3af', fontSize: 11 }} />
              <YAxis domain={[80, 140]} allowDataOverflow tick={{ fill: '#9ca3af', fontSize: 11 }} unit="s" />
              <Tooltip contentStyle={{ backgroundColor: '#0e111a', borderColor: '#272c3d', borderRadius: 10, fontSize: 12 }} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              {flaggedLaps.map((lap) => (
                <ReferenceArea key={lap} x1={lap - 0.5} x2={lap + 0.5} fill="#f59e0b" fillOpacity={0.22} />
              ))}
              <Line type="monotone" dataKey="VER" name="VER (Red Bull)" stroke="#3b82f6" strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="HAM" name="HAM (Mercedes)" stroke="#00d2be" strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="PER" name="PER (Red Bull)" stroke="#f97316" strokeWidth={1.6} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Row 3: Chain of Evidence Funnel */}
      <div className="f1-card rounded-2xl p-6 space-y-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-mono uppercase text-[#e10600]">
            <Filter className="w-3.5 h-3.5" /> Chain of Evidence · cleaning_log Pipeline
          </div>
          <h3 className="text-xl font-bold text-white mt-0.5">From Raw Ergast CSVs to Clean Stints</h3>
        </div>
        <div className="space-y-3">
          {funnel.map((step, i) => {
            const pct = Math.max(8, Math.round((step.rows / (funnel[0]?.rows || 1)) * 100))
            return (
              <div key={step.stage} className="space-y-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                  <span className="font-semibold text-zinc-100">
                    <span className="font-mono text-xs text-[#e10600] mr-2">0{i + 1}</span>
                    {step.stage}
                  </span>
                  <span className="font-mono font-bold text-white">{step.rows.toLocaleString()}</span>
                </div>
                <div className="h-2.5 bg-zinc-900 rounded-full overflow-hidden border border-zinc-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#e10600] via-amber-500 to-[#00d2be]"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="text-xs text-zinc-400">{step.detail}</div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
