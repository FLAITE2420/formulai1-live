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
  Legend,
} from 'recharts'
import { FlaskConical, BarChart3, TrendingUp, Cpu } from 'lucide-react'

const CHART_TOOLTIP = {
  backgroundColor: '#14161a',
  borderColor: 'rgba(255, 255, 255, 0.12)',
  borderRadius: 8,
  fontSize: 12,
  color: '#f3f4f6',
}

export default function BaljanModelLab({ benchmark }) {
  if (!benchmark) return null
  const {
    models,
    decomposition: d,
    residuals_hist: resHist,
    bias_variance_curve: bvCurve,
    rf_oob_curve: rfCurve,
    causal_lap10: causal10,
  } = benchmark

  return (
    <div className="f1-card rounded-xl p-6 space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-mono text-zinc-400">
            <FlaskConical className="w-4 h-4 text-zinc-400" strokeWidth={1.5} />
            <span>SA04 course-book protocol · Ch. 1–3 &amp; Ch. 7.5.3</span>
          </div>
          <h3 className="text-lg font-semibold text-zinc-100">
            Leakage-free ML benchmark &amp; pre-race error floor
          </h3>
          <p className="text-xs text-zinc-400 max-w-3xl leading-relaxed">
            Every pipeline fits preprocessing strictly inside folds on development data ({benchmark.dev_n.toLocaleString()} stops, {benchmark.cv_scheme}) and evaluates once on the untouched chronological test set ({benchmark.test_n.toLocaleString()} stops, {benchmark.test_window}).
          </p>
        </div>
        <div className="bg-[#1b1e24] border border-white/[0.08] rounded-lg px-3.5 py-2.5 text-xs font-mono text-zinc-400 shrink-0 space-y-0.5">
          <div className="text-zinc-200 font-medium">Pre-race features X (zero leakage)</div>
          <div>{benchmark.features.join(' · ')}</div>
        </div>
      </div>

      {/* Benchmark comparison table */}
      <div className="overflow-x-auto bg-[#0d0e11] border border-white/[0.08] rounded-lg p-4">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-white/[0.08] font-mono text-zinc-500">
              <th className="py-2 pr-4 font-normal">Model</th>
              <th className="py-2 pr-4 font-normal">Book ref</th>
              <th className="py-2 pr-4 text-right font-normal">5-fold CV MAE</th>
              <th className="py-2 pr-4 text-right font-normal">Test MAE</th>
              <th className="py-2 pr-4 text-right font-normal">Test RMSE</th>
              <th className="py-2 text-right font-normal">Test R²</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06]">
            {models.map((m) => {
              const isBest = m.name === benchmark.best_model
              return (
                <tr key={m.name} className={isBest ? 'bg-[#1b1e24]/80 text-zinc-100' : 'text-zinc-300'}>
                  <td className="py-2.5 pr-4 font-medium">
                    <span>{m.name}</span>
                    {m.oob_r2 !== null && (
                      <span className="ml-2 font-mono text-[11px] text-zinc-500 tabular-nums">
                        (OOB R² {m.oob_r2})
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 pr-4 font-mono text-zinc-400">{m.chapter}</td>
                  <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-zinc-300">
                    {m.cv_mae.toFixed(2)} &plusmn; {m.cv_std.toFixed(2)}
                  </td>
                  <td className={`py-2.5 pr-4 text-right font-mono font-semibold tabular-nums ${isBest ? 'text-emerald-400' : 'text-zinc-100'}`}>
                    {m.test_mae.toFixed(2)} L
                  </td>
                  <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-zinc-400">
                    {m.test_rmse.toFixed(2)} L
                  </td>
                  <td className={`py-2.5 text-right font-mono tabular-nums ${m.test_r2 > 0 ? 'text-emerald-300' : 'text-zinc-500'}`}>
                    {m.test_r2 >= 0 ? `+${m.test_r2.toFixed(3)}` : m.test_r2.toFixed(3)}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Ch. 1-2 Bias-Variance Curve + Ch. 7.5.3 Random Forest OOB Diminishing Returns */}
      {bvCurve && rfCurve && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <div className="xl:col-span-6 space-y-2.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-mono text-zinc-400">
              <TrendingUp className="w-4 h-4 text-zinc-400" strokeWidth={1.5} />
              <span>Ch. 1–2 bias–variance curve · CART max_depth (2011–2021 dev)</span>
            </div>
            <div className="h-56 bg-[#0d0e11] border border-white/[0.08] rounded-lg p-3">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={bvCurve}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#22252e" />
                  <XAxis dataKey="depth" tick={{ fill: '#9ca3af', fontSize: 11 }} label={{ value: 'Tree max_depth', position: 'insideBottom', offset: -2, fill: '#6b7280', fontSize: 10 }} />
                  <YAxis domain={[4.8, 7.6]} tick={{ fill: '#9ca3af', fontSize: 11 }} />
                  <Tooltip contentStyle={CHART_TOOLTIP} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line type="monotone" dataKey="train_mae" name="Train MAE" stroke="#38bdf8" strokeWidth={2} dot={{ r: 2.5 }} />
                  <Line type="monotone" dataKey="cv_mae" name="5-fold CV MAE" stroke="#e11d1d" strokeWidth={2} dot={{ r: 2.5 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed">
              CV error reaches its minimum at depth 5 (6.87 L), then rises back to 7.26 L at depth 16 while train error drops to 5.08 L — directly illustrating variance-driven overfitting.
            </p>
          </div>

          <div className="xl:col-span-6 space-y-2.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-mono text-zinc-400">
              <Cpu className="w-4 h-4 text-zinc-400" strokeWidth={1.5} />
              <span>Ch. 7.5.3 Random Forest diminishing returns · OOB MAE vs trees</span>
            </div>
            <div className="h-56 bg-[#0d0e11] border border-white/[0.08] rounded-lg p-3">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={rfCurve}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#22252e" />
                  <XAxis dataKey="n_estimators" tick={{ fill: '#9ca3af', fontSize: 11 }} label={{ value: 'n_estimators (trees)', position: 'insideBottom', offset: -2, fill: '#6b7280', fontSize: 10 }} />
                  <YAxis domain={[6.1, 6.45]} tick={{ fill: '#9ca3af', fontSize: 11 }} />
                  <Tooltip contentStyle={CHART_TOOLTIP} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line type="monotone" dataKey="oob_mae" name="OOB MAE (laps)" stroke="#34d399" strokeWidth={2} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Out-of-bag error drops sharply from 15 to 50 trees (6.16 L, OOB R² 0.239) and plateaus by 75–150 trees, confirming diminishing returns in bagging variance reduction.
            </p>
          </div>
        </div>
      )}

      {/* Causal In-Race Lap-10 Experiment (Zero Lookahead) */}
      {causal10 && (
        <div className="bg-[#1b1e24] border border-white/[0.08] rounded-lg p-4 space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <div className="text-xs font-mono text-zinc-400">
                Causal in-race proof · Lap-10 snapshot (zero future laps, evaluated on n={causal10.test_n} test stints with lap &gt; 10)
              </div>
              <p className="text-xs text-zinc-400 mt-0.5">
                Adds strictly causal signals observable by Lap 10 ({causal10.causal_features.join(', ')}) against Pre-race Ridge on the exact same test slice.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {causal10.models.map((cm, idx) => (
              <div
                key={cm.name}
                className={`bg-[#14161a] rounded-lg p-3 border ${idx === 2 ? 'border-emerald-500/40' : 'border-white/[0.08]'}`}
              >
                <div className="text-xs text-zinc-400">{cm.name}</div>
                <div className="flex items-baseline justify-between mt-1">
                  <span className={`font-mono text-lg font-semibold tabular-nums ${idx === 2 ? 'text-emerald-400' : 'text-zinc-100'}`}>
                    {cm.test_mae.toFixed(2)} L
                  </span>
                  <span className="font-mono text-xs text-zinc-400 tabular-nums">
                    R² {cm.test_r2 >= 0 ? `+${cm.test_r2.toFixed(3)}` : cm.test_r2.toFixed(3)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Error decomposition + Ch. 3 Residual diagnostics */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-6 space-y-3">
          <div className="text-xs font-mono text-zinc-400">
            Why static pre-race models plateau near ~7.4 laps (Bayes error decomposition)
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-[#1b1e24] border border-white/[0.08] rounded-lg p-3">
              <div className="text-xs font-mono text-zinc-400">Races without early SC</div>
              <div className="font-mono text-lg font-semibold text-emerald-400 tabular-nums mt-0.5">
                {d.no_early_sc_mae} L
              </div>
              <div className="text-[11px] font-mono text-zinc-500 tabular-nums">n={d.no_early_sc_n} test stops</div>
            </div>
            <div className="bg-[#1b1e24] border border-white/[0.08] rounded-lg p-3">
              <div className="text-xs font-mono text-zinc-400">Races with early SC</div>
              <div className="font-mono text-lg font-semibold text-amber-300 tabular-nums mt-0.5">
                {d.early_sc_mae} L
              </div>
              <div className="text-[11px] font-mono text-zinc-500 tabular-nums">n={d.early_sc_n} test stops</div>
            </div>
            <div className="bg-[#1b1e24] border border-white/[0.08] rounded-lg p-3">
              <div className="text-xs font-mono text-zinc-400">Between-race shift</div>
              <div className="font-mono text-lg font-semibold text-zinc-100 tabular-nums mt-0.5">
                {d.between_race_mae} L
              </div>
              <div className="text-[11px] font-mono text-zinc-500">Weather, SC, track temp</div>
            </div>
            <div className="bg-[#1b1e24] border border-white/[0.08] rounded-lg p-3">
              <div className="text-xs font-mono text-zinc-400">Within-race driver spread</div>
              <div className="font-mono text-lg font-semibold text-zinc-100 tabular-nums mt-0.5">
                {d.within_race_mae} L
              </div>
              <div className="text-[11px] font-mono text-zinc-500">Unobserved tyre compound</div>
            </div>
          </div>
          <div className="bg-[#1b1e24] border border-white/[0.08] rounded-lg p-3 text-xs text-zinc-300 leading-relaxed">
            <span className="text-zinc-100 font-medium">Scope takeaway:</span> Adding causal Lap-10 telemetry already drops error by -0.37 L on the same test slice; reaching &le; 3.0 L in Notebooks 03–04 motivates rolling lap-by-lap inference plus compound features (FastF1).
          </div>
        </div>

        <div className="xl:col-span-6 space-y-2.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-mono text-zinc-400">
            <BarChart3 className="w-4 h-4 text-zinc-400" strokeWidth={1.5} />
            <span>Ch. 3 residual diagnostics (y_true &minus; y_pred · {benchmark.best_model})</span>
          </div>
          <div className="h-56 bg-[#0d0e11] border border-white/[0.08] rounded-lg p-3">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={resHist}>
                <CartesianGrid strokeDasharray="3 3" stroke="#22252e" />
                <XAxis dataKey="bin" tick={{ fill: '#9ca3af', fontSize: 10 }} interval={1} />
                <YAxis tick={{ fill: '#9ca3af', fontSize: 11 }} />
                <Tooltip contentStyle={CHART_TOOLTIP} />
                <Bar dataKey="count" name="Test stints" fill="#38bdf8" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Residuals peak symmetrically near zero for normal dry stops ({d.median_ae} L median, {d.p90_ae} L P90), with a right tail ({d.tail_over_15_pct}% &gt;15 L) from wet-to-dry races and Hard-tyre overcuts.
          </p>
        </div>
      </div>
    </div>
  )
}
