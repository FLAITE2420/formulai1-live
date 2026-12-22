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
import { Sliders, Layers, Activity, Filter, BookMarked } from 'lucide-react'
import { DataDetectiveGame } from './TabMiniGames.jsx'
import BaljanModelLab from './BaljanModelLab.jsx'

const ERA_META = {
  '2011-2013': { label: '2011–2013 · V8 High-Wear Pirelli', color: '#f97316' },
  '2014-2021': { label: '2014–2021 · V6 Turbo-Hybrid', color: '#38bdf8' },
  '2022-2024': { label: '2022–2024 · Ground Effect 18"', color: '#e11d1d' },
}

const CHART_TOOLTIP = {
  backgroundColor: '#14161a',
  borderColor: 'rgba(255, 255, 255, 0.12)',
  borderRadius: 8,
  fontSize: 12,
  color: '#f3f4f6',
}

const RESEARCH_REFS = [
  {
    cite: 'Baljan · SA04 ML Course Book (Zuyd)',
    title: 'Bias–Variance, CART, Ridge Residuals & Ch. 7.5.3 Ensembles',
    applied: 'Strict 5-fold GroupKFold CV on 2011–2021, zero-leakage pipelines, untouched 2022–2024 test set, and residual diagnostics.',
  },
  {
    cite: 'Heilmeier, Graf & Lienkamp · IEEE ITSC (2018)',
    title: 'A Race Simulation for Strategy Decisions in Circuit Motorsports',
    applied: 'Fuel-mass lap-time improvement (~0.032 s/kg) vs tyre degradation coupling in Notebook 01 §3B and the 3D simulator.',
  },
  {
    cite: 'Heilmeier et al. · Applied Sciences (2020)',
    title: 'Virtual Strategy Engineer: Neural Networks for Race Strategy Decisions',
    applied: 'Framing pit-window timing and Safety Car reactivity as an online lap-by-lap ML decision problem.',
  },
  {
    cite: 'Wexler et al. · IEEE TVCG (2019)',
    title: 'The What-If Tool: Interactive Probing of Machine Learning Models',
    applied: 'What-If feature sliders and exact discrete counterfactual readouts inside the ML Pit Co-Pilot.',
  },
  {
    cite: 'Hohman et al. · ACM CHI (2019) & Bove et al. · ACM IUI (2022)',
    title: 'Gamut & Contextual Local Feature Importance for Non-Experts',
    applied: 'Signed diverging log-odds attribution bars paired with plain-language verdicts.',
  },
  {
    cite: 'Victor (2011), FIA Timing & Sokolovsky (unslop)',
    title: 'Explorable Explanations, Pit-Wall Ergonomics & Interface Craft',
    applied: 'Interactive sliders, tabular-nums vertical timing tower, Pirelli semantic color coding, and graphite surface hierarchy.',
  },
]

const ERA_HIST_KEY = {
  common: 'common',
  strategic: 'strategic',
  all: 'all',
}

function getEraStats(eraData, subset) {
  if (subset === 'common') return eraData.common_strategic || eraData.strategic
  if (subset === 'strategic') return eraData.strategic
  return eraData.all
}

function formatPValue(p) {
  if (p === undefined || p === null) return '—'
  if (p < 0.0001) return p.toExponential(1)
  return p.toFixed(4)
}

export default function TelemetryLab({ eras, eraTests, mlBenchmark, safetyCarDemo, funnel }) {
  const [selectedEra, setSelectedEra] = useState('2022-2024')
  const [eraSubset, setEraSubset] = useState('strategic')
  const [fuelCorrected, setFuelCorrected] = useState(false)
  const [scThreshold, setScThreshold] = useState(safetyCarDemo.default_threshold || 1.1)

  const eraData = eras[selectedEra]
  const eraStats = getEraStats(eraData, eraSubset)

  const degCombined = useMemo(() => {
    const map = {}
    const metricKey = fuelCorrected ? 'fuel_corr' : 'rel_time'
    for (const [eraKey, obj] of Object.entries(eras)) {
      for (const pt of obj.degradation) {
        if (!map[pt.tyre_age]) map[pt.tyre_age] = { tyre_age: pt.tyre_age }
        map[pt.tyre_age][eraKey] = pt[metricKey] ?? pt.rel_time
      }
    }
    return Object.values(map).sort((a, b) => a.tyre_age - b.tyre_age)
  }, [eras, fuelCorrected])

  const flaggedLaps = useMemo(
    () => safetyCarDemo.laps.filter((l) => l.sc_ratio > scThreshold).map((l) => l.lap),
    [safetyCarDemo, scThreshold],
  )

  const histDataKey = ERA_HIST_KEY[eraSubset] || 'strategic'
  const yDomain = fuelCorrected ? [0.985, 1.022] : [0.985, 1.008]

  return (
    <div className="space-y-6">
      <DataDetectiveGame />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 f1-card rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-mono text-zinc-400">
                <Layers className="w-4 h-4 text-zinc-400" strokeWidth={1.5} />
                <span>Notebook 02 §1 · Matias (Data selection &amp; era significance)</span>
              </div>
              <h3 className="text-lg font-semibold text-zinc-100 mt-1">First pit stop distribution by era</h3>
            </div>
            <div className="inline-flex rounded-lg bg-[#1b1e24] border border-white/[0.08] p-0.5 text-xs font-mono">
              {[
                ['strategic', 'Strategic (>L2)'],
                ['common', `Common (${eraTests?.common_circuit_count || 15} tracks)`],
                ['all', 'All stops'],
              ].map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setEraSubset(key)}
                  className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                    eraSubset === key ? 'bg-[#f3f4f6] text-[#0d0e11] font-medium' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {Object.entries(ERA_META).map(([k, meta]) => (
              <button
                key={k}
                onClick={() => setSelectedEra(k)}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono font-medium border transition-colors cursor-pointer ${
                  selectedEra === k
                    ? 'bg-[#f3f4f6] text-[#0d0e11] border-[#f3f4f6]'
                    : 'bg-[#1b1e24] text-zinc-300 border-white/[0.08] hover:border-white/[0.18]'
                }`}
              >
                {meta.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              ['First stops', eraStats.count.toLocaleString()],
              ['Mean lap', eraStats.mean],
              ['Median lap', eraStats.median],
              ['Std dev', `±${eraStats.std}`],
            ].map(([label, val]) => (
              <div key={label} className="bg-[#1b1e24] border border-white/[0.08] rounded-lg p-3">
                <div className="text-xs font-mono text-zinc-400">{label}</div>
                <div className="font-mono text-lg font-semibold text-zinc-100 tabular-nums mt-0.5">{val}</div>
              </div>
            ))}
          </div>

          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={eraData.histogram}>
                <CartesianGrid strokeDasharray="3 3" stroke="#22252e" />
                <XAxis dataKey="bin" tick={{ fill: '#9ca3af', fontSize: 11 }} interval={1} />
                <YAxis tick={{ fill: '#9ca3af', fontSize: 11 }} />
                <Tooltip contentStyle={CHART_TOOLTIP} />
                <Bar
                  dataKey={histDataKey}
                  name="First pit stops"
                  fill={ERA_META[selectedEra].color}
                  radius={[3, 3, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {eraTests && (
            <div className="bg-[#1b1e24] border border-white/[0.08] rounded-lg p-3 text-xs text-zinc-300 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-zinc-400 tabular-nums">
                <span>
                  Kruskal–Wallis ({eraSubset === 'common' ? `${eraTests.common_circuit_count} common circuits` : 'all strategic'}):{' '}
                  <span className="text-zinc-100">
                    H = {eraSubset === 'common' ? eraTests.common_kruskal_h : eraTests.all_kruskal_h}
                  </span>
                </span>
                <span className="text-emerald-400">
                  p = {formatPValue(eraSubset === 'common' ? eraTests.common_p_value : eraTests.all_p_value)}
                </span>
              </div>
              <p className="text-zinc-400 leading-relaxed">
                The{' '}
                <span className="text-zinc-200 font-medium tabular-nums">
                  ~{(eras['2022-2024'].strategic.mean - eras['2011-2013'].strategic.mean).toFixed(1)}-lap shift
                </span>{' '}
                from 2011–2013 ({eras['2011-2013'].strategic.mean.toFixed(1)}) to 2014–2024 ({eras['2014-2021'].strategic.mean.toFixed(1)}–{eras['2022-2024'].strategic.mean.toFixed(1)}) stays significant even when restricted strictly to the {eraTests.common_circuit_count} circuits raced in all three eras (controlling for calendar confounding).
              </p>
            </div>
          )}
        </div>

        <div className="xl:col-span-5 f1-card rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-mono text-zinc-400">
                <Activity className="w-4 h-4 text-zinc-400" strokeWidth={1.5} />
                <span>Notebook 01 §3B · Matias (Tyre degradation)</span>
              </div>
              <h3 className="text-lg font-semibold text-zinc-100 mt-1">Fuel burn vs tyre age</h3>
            </div>
            <div className="inline-flex rounded-lg bg-[#1b1e24] border border-white/[0.08] p-0.5 text-xs font-mono">
              <button
                onClick={() => setFuelCorrected(false)}
                className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                  !fuelCorrected ? 'bg-[#f3f4f6] text-[#0d0e11] font-medium' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Raw pace
              </button>
              <button
                onClick={() => setFuelCorrected(true)}
                className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                  fuelCorrected ? 'bg-[#f3f4f6] text-[#0d0e11] font-medium' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Fuel-corrected
              </button>
            </div>
          </div>

          <p className="text-xs text-zinc-400 leading-relaxed">
            {fuelCorrected
              ? 'Removing linear fuel-weight gain (~0.032 s/kg, ~3.2 s full tank) flips every era from negative to positive slope, exposing true tyre wear.'
              : 'Median relative lap time on clean laps (<1.07x). Raw laps get faster as fuel burns off (~0.032 s/kg), masking tyre wear until fuel-corrected.'}
          </p>

          <div className="grid grid-cols-3 gap-2">
            {Object.entries(ERA_META).map(([k, meta]) => {
              const slope = fuelCorrected ? eras[k].fc_slope_pct : eras[k].raw_slope_pct
              const slopeText = slope !== undefined ? `${slope >= 0 ? '+' : ''}${slope.toFixed(3)}%/L` : '—'
              return (
                <div key={k} className="bg-[#1b1e24] border border-white/[0.08] rounded-lg px-2.5 py-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-mono text-zinc-400">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: meta.color }} />
                    <span>{k}</span>
                  </div>
                  <div className={`font-mono text-xs font-semibold tabular-nums mt-0.5 ${fuelCorrected ? 'text-emerald-400' : 'text-zinc-200'}`}>
                    {slopeText}
                  </div>
                </div>
              )
            })}
          </div>

          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={degCombined}>
                <CartesianGrid strokeDasharray="3 3" stroke="#22252e" />
                <XAxis
                  dataKey="tyre_age"
                  type="number"
                  domain={[2, 35]}
                  allowDecimals={false}
                  tick={{ fill: '#9ca3af', fontSize: 11 }}
                  label={{ value: 'Tyre age (laps)', position: 'insideBottom', offset: -2, fill: '#6b7280', fontSize: 11 }}
                />
                <YAxis domain={yDomain} tick={{ fill: '#9ca3af', fontSize: 11 }} />
                <Tooltip contentStyle={CHART_TOOLTIP} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <ReferenceLine y={1} stroke="#52525b" strokeDasharray="4 4" />
                <Line type="monotone" dataKey="2011-2013" stroke="#f97316" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="2014-2021" stroke="#38bdf8" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="2022-2024" stroke="#e11d1d" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="bg-[#1b1e24] border border-white/[0.08] rounded-lg p-3 text-xs text-zinc-300 leading-relaxed space-y-1">
            <div className="text-[11px] text-zinc-400">
              Methodological note: this EDA chart normalizes by full-race driver median (non-causal; live models must use causal rolling pace to avoid lookahead leakage), and ages &gt;25 laps reflect survivorship bias on durable stints.
            </div>
          </div>
        </div>
      </div>

      {/* Real Jan Baljan SA04 ML Benchmark + Error Decomposition + Ch. 3 Residuals */}
      <BaljanModelLab benchmark={mlBenchmark} />

      <div className="f1-card rounded-xl p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-mono text-zinc-400">
              <Sliders className="w-4 h-4 text-zinc-400" strokeWidth={1.5} />
              <span>Notebook 02 §3 · Jaime (Safety Car detector)</span>
            </div>
            <h3 className="text-lg font-semibold text-zinc-100 mt-1">{safetyCarDemo.race} — VER vs HAM vs PER</h3>
            <p className="text-xs text-zinc-400 mt-1">
              Offline data-cleaning heuristic: adjust the <code className="text-zinc-200">sc_ratio</code> threshold (lap median / full-race median) to inspect how Notebook 02 §3 flags the Lap 36 VSC and Lap 53–56 Safety Car. Because <code className="text-zinc-200">race_median</code> uses the full race, this flag is strictly for offline label cleaning, never as a live online feature.
            </p>
          </div>
          <div className="bg-[#1b1e24] border border-white/[0.08] rounded-lg px-4 py-3 min-w-[260px]">
            <div className="flex items-center justify-between text-xs font-mono mb-1.5">
              <span className="text-zinc-400">SC threshold</span>
              <span className="text-amber-400 font-semibold text-sm tabular-nums">{scThreshold.toFixed(2)}x</span>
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
            <div className="text-xs font-mono text-zinc-400 mt-1 tabular-nums">
              Flagged laps ({flaggedLaps.length}):{' '}
              <span className="text-amber-300">{flaggedLaps.length ? flaggedLaps.join(', ') : 'none'}</span>
            </div>
          </div>
        </div>

        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={safetyCarDemo.laps}>
              <CartesianGrid strokeDasharray="3 3" stroke="#22252e" />
              <XAxis
                dataKey="lap"
                type="number"
                domain={[1, safetyCarDemo.laps.length || 58]}
                allowDecimals={false}
                tick={{ fill: '#9ca3af', fontSize: 11 }}
              />
              <YAxis domain={[80, 140]} allowDataOverflow tick={{ fill: '#9ca3af', fontSize: 11 }} unit="s" />
              <Tooltip contentStyle={CHART_TOOLTIP} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              {flaggedLaps.map((lap) => (
                <ReferenceArea key={lap} x1={lap - 0.5} x2={lap + 0.5} fill="#f59e0b" fillOpacity={0.22} />
              ))}
              <Line type="monotone" dataKey="VER" name="VER (Red Bull)" stroke="#38bdf8" strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="HAM" name="HAM (Mercedes)" stroke="#34d399" strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="PER" name="PER (Red Bull)" stroke="#f97316" strokeWidth={1.6} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="f1-card rounded-xl p-6 space-y-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-mono text-zinc-400">
            <Filter className="w-4 h-4 text-zinc-400" strokeWidth={1.5} />
            <span>Chain of evidence · cleaning_log pipeline</span>
          </div>
          <h3 className="text-lg font-semibold text-zinc-100 mt-1">From raw Ergast CSVs to clean stints</h3>
        </div>
        <div className="space-y-3.5">
          {funnel.map((step, i) => {
            const pct = Math.max(8, Math.round((step.rows / (funnel[0]?.rows || 1)) * 100))
            return (
              <div key={step.stage} className="space-y-1.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                  <span className="font-medium text-zinc-100">
                    <span className="font-mono text-xs text-zinc-500 mr-2 tabular-nums">0{i + 1}</span>
                    {step.stage}
                  </span>
                  <span className="font-mono font-semibold text-zinc-100 tabular-nums">{step.rows.toLocaleString()}</span>
                </div>
                <div className="h-2 bg-[#0d0e11] rounded-full overflow-hidden border border-white/[0.06]">
                  <div
                    className="h-full rounded-full bg-zinc-300 transition-[width] duration-200"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="text-xs text-zinc-400">{step.detail}</div>
              </div>
            )
          })}
        </div>
      </div>

      <div className="f1-card rounded-xl p-6 space-y-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-mono text-zinc-400">
            <BookMarked className="w-4 h-4 text-zinc-400" strokeWidth={1.5} />
            <span>Literature and interface methodology</span>
          </div>
          <h3 className="text-lg font-semibold text-zinc-100 mt-1">Research &amp; design provenance</h3>
          <p className="text-xs text-zinc-400 mt-1">
            Peer-reviewed motorsport strategy, SA04 course-book methodology, explainable AI (XAI), and pit-wall ergonomics references directly informing this dashboard.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {RESEARCH_REFS.map((ref) => (
            <div key={ref.cite} className="bg-[#1b1e24] border border-white/[0.08] rounded-lg p-3.5 space-y-1.5">
              <div className="font-mono text-[11px] text-zinc-400">{ref.cite}</div>
              <div className="text-xs font-medium text-zinc-100 leading-snug">{ref.title}</div>
              <p className="text-xs text-zinc-400 leading-relaxed">{ref.applied}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
