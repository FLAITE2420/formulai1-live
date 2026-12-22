import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts'
import { FlaskConical, BarChart3 } from 'lucide-react'

const CHART_TOOLTIP = {
  backgroundColor: '#14161a',
  borderColor: 'rgba(255, 255, 255, 0.12)',
  borderRadius: 8,
  fontSize: 12,
  color: '#f3f4f6',
}

export default function BaljanModelLab({ benchmark }) {
  if (!benchmark) return null
  const { models, decomposition: d, residuals_hist: resHist } = benchmark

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
            <span className="text-zinc-100 font-medium">Bias–variance &amp; scope finding:</span> Regularised Ridge ({models[2]?.test_mae.toFixed(2)} L) beats a single CART tree ({models[3]?.test_mae.toFixed(2)} L, highest CV spread &plusmn;{models[3]?.cv_std.toFixed(2)}), while Random Forest cuts single-tree variance (&plusmn;{models[4]?.cv_std.toFixed(2)}). Because within-race spread alone is {d.within_race_mae} L and {d.tail_over_15_pct}% of stops exceed 15 L error (median {d.median_ae} L, P90 {d.p90_ae} L), hitting &le; 3.0 L in Notebooks 03–04 requires causal lap-by-lap in-race features rather than static pre-race inputs.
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
            Residuals peak symmetrically near zero for normal dry stops, with a pronounced positive tail (+15 to +45 laps) driven by wet-to-dry transitions (e.g. Monaco 2023) and Hard-tyre overcuts.
          </p>
        </div>
      </div>
    </div>
  )
}
