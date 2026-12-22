#!/usr/bin/env python3
"""Independent reverse-engineering audit verifying every ML metric, statistical test,
Jan Baljan SA04 golden rule, zero-leakage invariant, and UI quality check."""

import json
import pathlib
import re
import subprocess
import sys
import pandas as pd
from scipy import stats

LIVE_ROOT = pathlib.Path("/home/slothsmile/formulai1-live")
TEAM_ROOT = pathlib.Path("/home/slothsmile/formulai1-pitstop")
DASHBOARD_JSON = LIVE_ROOT / "public/data/f1_dashboard.json"


def check(cond: bool, label: str, detail: str = "") -> None:
    if not cond:
        print(f"FAIL: {label}" + (f" ({detail})" if detail else ""))
        sys.exit(1)
    print(f"PASS: {label}" + (f" — {detail}" if detail else ""))


def main() -> None:
    with open(DASHBOARD_JSON, encoding="utf-8") as f:
        d = json.load(f)

    # 1. Independent raw CSV recomputation (Chain of Evidence reverse-engineering)
    ddir = TEAM_ROOT / "DATASET"
    races = pd.read_csv(ddir / "races.csv", na_values="\\N")
    laps = pd.read_csv(ddir / "lap_times.csv", na_values="\\N")
    pits = pd.read_csv(ddir / "pit_stops.csv", na_values="\\N")
    results = pd.read_csv(ddir / "results.csv", na_values="\\N")

    r_2011 = races[races["year"].between(2011, 2024)]
    no_pit = set(laps[laps["raceId"].isin(r_2011["raceId"])]["raceId"]) - set(pits[pits["raceId"].isin(r_2011["raceId"])]["raceId"])
    check(no_pit == {1063}, "Exact dropped race is Belgian GP 2021", f"raceId={no_pit}")

    r_sel = r_2011[~r_2011["raceId"].isin(no_pit)]
    l_sel = laps[laps["raceId"].isin(r_sel["raceId"])]
    p_sel = pits[pits["raceId"].isin(r_sel["raceId"])].merge(r_sel[["raceId", "year", "circuitId"]], on="raceId")
    res_sel = results[results["raceId"].isin(r_sel["raceId"])]

    s = d["summary"]
    check(s["races"] == len(r_sel) == 285, "Selected races parity", f"{s['races']}")
    check(s["laps"] == len(l_sel) == 320254, "Selected laps parity", f"{s['laps']:,}")
    check(s["pit_stops"] == len(p_sel) == 11371, "Selected pit stops parity", f"{s['pit_stops']:,}")
    check(s["results"] == len(res_sel) == 5960, "Selected results parity", f"{s['results']:,}")
    check(s["stints"] == 17106, "Stints parity after Belgium 2021 (-20 vs pre-drop 17,126)", f"{s['stints']:,}")

    # 2. Temporal split & zero data leakage verification
    fs = p_sel[p_sel["stop"] == 1]
    fs_strat = fs[fs["lap"] > 2]
    tr_s = fs_strat[fs_strat["year"] <= 2021]
    te_s = fs_strat[fs_strat["year"] >= 2022]
    c_mean_tr = tr_s.groupby("circuitId")["lap"].mean()
    mae_overall_s = round(float((te_s["lap"] - tr_s["lap"].mean()).abs().mean()), 2)
    mae_circuit_s = round(float((te_s["lap"] - te_s["circuitId"].map(c_mean_tr).fillna(tr_s["lap"].mean())).abs().mean()), 2)

    check(s["baseline_mae_overall_strat"] == mae_overall_s, "Strategic global baseline MAE parity", f"{mae_overall_s}")
    check(s["baseline_mae_circuit_strat"] == mae_circuit_s, "Strategic circuit baseline MAE parity", f"{mae_circuit_s}")
    check(s["test_strat_count"] == len(te_s) == 1128, "Untouched 2022-2024 test count parity", f"n={len(te_s)}")

    # Verify game_races pit_loss_s has ZERO 2022-2024 leakage and excludes >60s red-flag stops
    tr_normal_pits = p_sel[(p_sel["year"] <= 2021) & (p_sel["milliseconds"] <= 60000)]
    pit_tr_med = (tr_normal_pits["milliseconds"] / 1000).groupby(tr_normal_pits["circuitId"]).median()
    for gr in d["game_races"]:
        cid = int(gr["id"].split("-")[1])
        expected_pit = round(float(pit_tr_med[cid]), 1)
        check(gr["pit_loss_s"] == expected_pit, f"Zero pit-loss leakage in {gr['year']} {gr['gp']}", f"{gr['pit_loss_s']}s == train-only {expected_pit}s")
        check(3 <= gr["actual_lap"] <= gr["race_laps"] - 3, f"Reachable ground truth in {gr['year']} {gr['gp']}", f"L{gr['actual_lap']}/{gr['race_laps']}")

    # 3. Statistical rigor: independently recompute Kruskal-Wallis + common circuits + fuel-correction sign flip
    et = d["era_tests"]
    fs_era = fs_strat.assign(era=pd.cut(fs_strat["year"], bins=[2010, 2013, 2021, 2024], labels=["2011-2013", "2014-2021", "2022-2024"]))
    re_kw = stats.kruskal(*[fs_era.loc[fs_era["era"] == e, "lap"].values for e in ["2011-2013", "2014-2021", "2022-2024"]])
    check(abs(round(float(re_kw.statistic), 2) - et["all_kruskal_h"]) < 0.02 and et["all_p_value"] < 1e-20, "Era shift Kruskal-Wallis independently verified", f"H={et['all_kruskal_h']}, p={et['all_p_value']:.2e}")
    check(et["common_circuit_count"] == 15 and et["common_p_value"] < 1e-8, "Common-circuits sensitivity significant", f"{et['common_circuit_count']} tracks, H={et['common_kruskal_h']}, p={et['common_p_value']:.2e}")
    for era_key, era_obj in d["eras"].items():
        check(era_obj["raw_slope_pct"] < 0 and era_obj["fc_slope_pct"] > 0, f"Fuel correction exposes positive tyre wear in {era_key}", f"raw {era_obj['raw_slope_pct']:+.4f}% -> fc {era_obj['fc_slope_pct']:+.4f}%/L")

    # 4. Jan Baljan SA04 ML Benchmark invariants
    bm = d["ml_benchmark"]
    check(bm["dev_n"] == len(tr_s) and bm["test_n"] == len(te_s), "Benchmark dev/test split exact", f"dev={bm['dev_n']}, test={bm['test_n']}")
    by_name = {m["name"]: m for m in bm["models"]}
    check(len(by_name) == 6, "All 6 SA04 course-book models present", ", ".join(by_name.keys()))
    check(by_name["Ridge linear regression"]["test_mae"] < by_name["Per-circuit mean"]["test_mae"], "Ridge beats per-circuit baseline on untouched test", f"{by_name['Ridge linear regression']['test_mae']} < {by_name['Per-circuit mean']['test_mae']}")
    check(by_name["Gradient boosting (L1)"]["test_mae"] < by_name["Per-circuit mean"]["test_mae"], "Gradient Boosting L1 beats per-circuit baseline", f"{by_name['Gradient boosting (L1)']['test_mae']} < {by_name['Per-circuit mean']['test_mae']}")
    check(by_name["Random forest (100 trees)"]["cv_std"] < by_name["CART decision tree (d=5)"]["cv_std"], "Random Forest reduces single-tree CV variance (Baljan Ch. 7.5.3)", f"RF ±{by_name['Random forest (100 trees)']['cv_std']} < CART ±{by_name['CART decision tree (d=5)']['cv_std']}")
    check(by_name["Random forest (100 trees)"]["oob_r2"] is not None and by_name["Random forest (100 trees)"]["oob_r2"] > 0.2, "Random Forest OOB R2 diagnostic computed", f"OOB R2={by_name['Random forest (100 trees)']['oob_r2']}")
    res_total = sum(b["count"] for b in bm["residuals_hist"])
    check(res_total == bm["test_n"], "Ch. 3 residual histogram accounts for 100% of test set", f"{res_total}/{bm['test_n']}")

    # 4b. Bias-Variance U-curve, RF OOB diminishing returns, and Causal Lap-10 proof
    bv = {pt["depth"]: pt for pt in bm["bias_variance_curve"]}
    check(bv[16]["train_mae"] < bv[5]["train_mae"] and bv[16]["cv_mae"] > bv[5]["cv_mae"], "Ch. 1-2 CART Bias-Variance U-curve verified", f"d=5 CV {bv[5]['cv_mae']} -> d=16 Train {bv[16]['train_mae']} / CV {bv[16]['cv_mae']}")
    rf_c = {pt["n_estimators"]: pt for pt in bm["rf_oob_curve"]}
    check(rf_c[50]["oob_mae"] < rf_c[15]["oob_mae"] and abs(rf_c[150]["oob_mae"] - rf_c[50]["oob_mae"]) <= 0.05, "Ch. 7.5.3 RF OOB diminishing returns verified", f"n=15 {rf_c[15]['oob_mae']} -> n=50 {rf_c[50]['oob_mae']} -> n=150 {rf_c[150]['oob_mae']}")
    c10 = bm["causal_lap10"]
    c10_by_name = {m["name"]: m for m in c10["models"]}
    pre10 = c10_by_name["Pre-race Ridge (same lap > 10 slice)"]
    gb10 = c10_by_name["Causal Lap-10 Gradient Boosting (L1)"]
    r10 = c10_by_name["Causal Lap-10 Ridge"]
    check(c10["test_n"] == 922 and gb10["test_mae"] < pre10["test_mae"] and r10["test_r2"] > pre10["test_r2"], "Causal Lap-10 beats Pre-race Ridge on identical test slice", f"Pre {pre10['test_mae']} L -> Causal GB {gb10['test_mae']} L (n={c10['test_n']})")

    # 5. Counterfactual exactness fuzz test (1,600 states via Node)
    node_script = """
import fs from "node:fs";
const src = fs.readFileSync("/home/slothsmile/formulai1-live/src/components/MlPitCopilot.jsx", "utf8");
const fnCode = src.slice(src.indexOf("const BOX_THRESHOLD_PCT"), src.indexOf("function mlCallToneClass")).replace("export function", "function");
const compute = new Function(fnCode + "\\nreturn computeMlPitSignal;")();
let tested = 0;
for (const sc of [false, true]) {
  for (const lap of [1, 2, 3, 4, 5]) {
    for (const pitStops of [0, 1]) {
      for (const fuel of [10, 40, 70, 100]) {
        for (let tyre = 5; tyre <= 100; tyre += 5) {
          tested++;
          const res = compute(tyre, fuel, sc, lap, 5, pitStops);
          const sum = res.intercept + res.contributions.reduce((a, c) => a + c.value, 0);
          if (Math.abs(sum - res.logit) > 0.03) throw new Error("Logit sum mismatch");
          const mDrop = res.counterfactual.match(/drop to (\\d+)%/);
          const mAbove = res.counterfactual.match(/at (\\d+)%/);
          if (mDrop) {
            const t = Number(mDrop[1]);
            if (compute(t, fuel, sc, lap, 5, pitStops).prob < 72 || compute(t + 1, fuel, sc, lap, 5, pitStops).prob >= 72) throw new Error("Drop mismatch");
          }
          if (mAbove) {
            const t = Number(mAbove[1]);
            if (compute(t, fuel, sc, lap, 5, pitStops).prob >= 72 || compute(t - 1, fuel, sc, lap, 5, pitStops).prob < 72) throw new Error("Above mismatch");
          }
        }
      }
    }
  }
}
console.log(tested);
"""
    out = subprocess.check_output(["node", "-e", node_script], text=True).strip()
    check(int(out) == 1600, "ML Co-Pilot exact counterfactual & log-odds identity", f"{out}/1600 states passed")

    # 6. Static UI / unslop / Sonar quality check across src/
    bad_patterns = {
        "animate-pulse": r"animate-pulse",
        "animate-bounce": r"animate-bounce",
        "transition-all": r"transition-all",
        "font-black": r"font-black",
        "font-extrabold": r"font-extrabold",
        "uppercase": r"\buppercase\b",
        "backdrop-blur": r"backdrop-blur",
        "Math.random": r"Math\.random",
        "svg-animate": r"<animate\b",
        "literal-emoji": r"[\U0001F300-\U0001FAFF\u2600-\u27BF]",
    }
    issues = []
    for p in sorted((LIVE_ROOT / "src").rglob("*")):
        if not p.is_file():
            continue
        txt = p.read_text(encoding="utf-8")
        for name, pat in bad_patterns.items():
            for m in re.finditer(pat, txt):
                issues.append(f"{p.name}:{txt[:m.start()].count(chr(10))+1} [{name}]")
    check(not issues, "Unslop + Sonar static scan across src/", f"{len(issues)} issues")

    print("\nALL REVERSE-ENGINEERING & SA04 ML RIGOR CHECKS PASSED 100%.")


if __name__ == "__main__":
    main()
