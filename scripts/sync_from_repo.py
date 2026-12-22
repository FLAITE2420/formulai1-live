#!/usr/bin/env python3
"""Export real F1 dataset metrics, statistical tests, Jan Baljan SA04 ML benchmarks, and Jupyter notebooks."""

import argparse
import glob
import json
import os
import re
import subprocess
import numpy as np
import pandas as pd
from scipy import stats
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import GradientBoostingRegressor, RandomForestRegressor
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, r2_score, root_mean_squared_error
from sklearn.model_selection import GroupKFold, cross_val_score
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.tree import DecisionTreeRegressor

RACE_ID = "raceId"
DRIVER_ID = "driverId"
CIRCUIT_ID = "circuitId"
MILLISECONDS = "milliseconds"
ERA_BINS = [2010, 2013, 2021, 2024]
ERA_LABELS = ["2011-2013", "2014-2021", "2022-2024"]


def git_commits(repo_dir: str, limit: int = 15) -> list[dict]:
    try:
        out = subprocess.check_output(
            ["git", "-C", repo_dir, "log", f"-n{limit}", "--format=%h|||%an|||%aI|||%s"],
            text=True,
        )
    except (subprocess.SubprocessError, OSError):
        return []
    commits = []
    for line in out.strip().splitlines():
        parts = line.split("|||")
        if len(parts) == 4:
            commits.append({"hash": parts[0], "author": parts[1], "date": parts[2], "message": parts[3]})
    return commits


def parse_status_table(md: str) -> list[dict]:
    rows = []
    for line in md.splitlines():
        m = re.match(r"^\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*([✅🟩🟨⬜–-]+)\s*\|$", line.strip())
        if not m:
            continue
        sec = m.group(1).strip()
        if sec.lower() == "section" or set(sec) <= {"-", ":"}:
            continue
        rows.append({
            "section": sec,
            "owner": m.group(2).strip(),
            "reviewer": m.group(3).strip(),
            "status": m.group(4).strip(),
        })
    return rows


def parse_notebooks(code_dir: str) -> list[dict]:
    notebooks = []
    for path in sorted(glob.glob(os.path.join(code_dir, "0*.ipynb"))):
        fname = os.path.basename(path)
        with open(path, "r", encoding="utf-8") as f:
            nb = json.load(f)
        cells = nb.get("cells", [])
        first_md = "".join(cells[0]["source"]) if cells else ""
        title_m = re.search(r"^#\s+(.+)$", first_md, re.M)
        title = title_m.group(1).strip() if title_m else fname
        status_rows = parse_status_table(first_md)

        parsed_cells = []
        current_section = "Overview"
        for idx, c in enumerate(cells):
            src = "".join(c.get("source", [])).strip()
            if not src:
                continue
            if c.get("cell_type") == "markdown":
                sec_m = re.search(r"^##\s+(.+)$", src, re.M)
                if sec_m:
                    current_section = sec_m.group(1).strip()
            parsed_cells.append({
                "index": idx,
                "type": c.get("cell_type"),
                "section": current_section,
                "source": src,
            })

        notebooks.append({
            "filename": fname,
            "title": title,
            "cell_count": len(cells),
            "status_table": status_rows,
            "cells": parsed_cells,
        })
    return notebooks


def load_csv(data_dir: str, name: str) -> pd.DataFrame:
    return pd.read_csv(os.path.join(data_dir, f"{name}.csv"), na_values="\\N")


def build_stints(laps_sel: pd.DataFrame, pits_sel: pd.DataFrame, results_sel: pd.DataFrame, status: pd.DataFrame) -> pd.DataFrame:
    res_status = results_sel.merge(status, on="statusId", how="left")
    s = res_status["status"]
    res_status["finish_type"] = np.select(
        [s == "Finished", s.str.startswith("+"), s.isin(["Disqualified", "Excluded"]), res_status["laps"] == 0],
        ["finished", "lapped", "disqualified", "no_laps"],
        default="dnf",
    )
    rk = [RACE_ID, DRIVER_ID]
    last_lap = laps_sel.groupby(rk)["lap"].max().rename("end_lap").reset_index()
    finish_type = res_status.set_index(rk)["finish_type"]
    pit_ends = pits_sel[rk + ["lap"]].rename(columns={"lap": "end_lap"}).assign(ended_by="pit")
    final_ends = last_lap.join(finish_type, on=rk)
    final_ends["ended_by"] = np.where(final_ends["finish_type"] == "dnf", "dnf", "finish")
    final_ends = final_ends.drop(columns="finish_type")
    ends = pd.concat([pit_ends, final_ends], ignore_index=True)
    ends["priority"] = ends["ended_by"].map({"dnf": 0, "pit": 1, "finish": 2})
    ends = ends.sort_values(rk + ["end_lap", "priority"])
    ends = ends[~ends.duplicated(rk + ["end_lap"], keep="first")].drop(columns="priority")
    ends["stint"] = ends.groupby(rk).cumcount() + 1
    ends["start_lap"] = ends.groupby(rk)["end_lap"].shift(1).fillna(0).astype(int) + 1
    ends["length"] = ends["end_lap"] - ends["start_lap"] + 1
    return ends


def _lap_stats(series: pd.Series) -> dict:
    return {
        "count": int(len(series)),
        "mean": round(float(series.mean()), 2),
        "median": round(float(series.median()), 1),
        "std": round(float(series.std()), 2),
        "q25": round(float(series.quantile(0.25)), 1),
        "q75": round(float(series.quantile(0.75)), 1),
    }


def build_eras(laps_sel: pd.DataFrame, first_stops: pd.DataFrame, fs_strat: pd.DataFrame, race_laps: pd.Series) -> tuple[dict, dict]:
    laps_stint = laps_sel.sort_values([RACE_ID, DRIVER_ID, "lap"]).copy()
    laps_stint["stint"] = laps_stint.groupby([RACE_ID, DRIVER_ID])["is_out_lap"].cumsum() + 1
    laps_stint["tyre_age"] = laps_stint.groupby([RACE_ID, DRIVER_ID, "stint"]).cumcount() + 1
    laps_stint["race_laps"] = laps_stint[RACE_ID].map(race_laps)
    # Fuel physics correction: ~100 kg start load burned linearly over race_laps at ~0.032 s/kg (~3.2 s full tank)
    laps_stint["fuel_rem_frac"] = (laps_stint["race_laps"] - laps_stint["lap"]).clip(lower=0) / laps_stint["race_laps"]
    laps_stint["ms_fuel_corr"] = laps_stint[MILLISECONDS] - (laps_stint["fuel_rem_frac"] * 3200.0)

    laps_stint["rel_time"] = (
        laps_stint[MILLISECONDS]
        / laps_stint.groupby([RACE_ID, DRIVER_ID])[MILLISECONDS].transform("median")
    )
    laps_stint["rel_fc"] = (
        laps_stint["ms_fuel_corr"]
        / laps_stint.groupby([RACE_ID, DRIVER_ID])["ms_fuel_corr"].transform("median")
    )
    clean_deg = laps_stint[laps_stint["rel_time"] < 1.07]

    # Common circuits present across all 3 eras (controls for calendar confounding)
    c_eras = fs_strat.groupby(CIRCUIT_ID)["era"].nunique()
    common_cids = set(c_eras[c_eras == 3].index)
    fs_common = fs_strat[fs_strat[CIRCUIT_ID].isin(common_cids)]

    kw_all = stats.kruskal(*[fs_strat.loc[fs_strat["era"] == e, "lap"].values for e in ERA_LABELS])
    kw_common = stats.kruskal(*[fs_common.loc[fs_common["era"] == e, "lap"].values for e in ERA_LABELS])
    eps2_all = (float(kw_all.statistic) - len(ERA_LABELS) + 1) / (len(fs_strat) - len(ERA_LABELS))
    eps2_common = (float(kw_common.statistic) - len(ERA_LABELS) + 1) / (len(fs_common) - len(ERA_LABELS))

    era_tests = {
        "all_kruskal_h": round(float(kw_all.statistic), 2),
        "all_p_value": float(f"{kw_all.pvalue:.2e}"),
        "all_epsilon_sq": round(eps2_all, 4),
        "common_circuit_count": int(len(common_cids)),
        "common_stops_count": int(len(fs_common)),
        "common_kruskal_h": round(float(kw_common.statistic), 2),
        "common_p_value": float(f"{kw_common.pvalue:.2e}"),
        "common_epsilon_sq": round(eps2_common, 4),
    }

    eras_out = {}
    bins_hist = list(range(1, 43, 2))
    for era in ERA_LABELS:
        sub_all = first_stops[first_stops["era"] == era]["lap"]
        sub_strat = fs_strat[fs_strat["era"] == era]["lap"]
        sub_common = fs_common[fs_common["era"] == era]["lap"]
        counts_all, _ = np.histogram(sub_all.clip(upper=41), bins=bins_hist)
        counts_strat, _ = np.histogram(sub_strat.clip(upper=41), bins=bins_hist)
        counts_common, _ = np.histogram(sub_common.clip(upper=41), bins=bins_hist)
        hist = [
            {
                "bin": f"L{bins_hist[i]}-{bins_hist[i+1]-1}",
                "all": int(counts_all[i]),
                "strategic": int(counts_strat[i]),
                "common": int(counts_common[i]),
            }
            for i in range(len(counts_all))
        ]
        deg_grp = clean_deg[clean_deg["era"] == era].groupby("tyre_age")
        deg_med = deg_grp["rel_time"].median()
        deg_fc = deg_grp["rel_fc"].median()
        deg_q25 = deg_grp["rel_time"].quantile(0.25)
        deg_q75 = deg_grp["rel_time"].quantile(0.75)

        ages = [int(a) for a in deg_med.loc[2:35].index]
        deg_curve = [
            {
                "tyre_age": a,
                "rel_time": round(float(deg_med.loc[a]), 4),
                "fuel_corr": round(float(deg_fc.loc[a]), 4),
                "q25": round(float(deg_q25.loc[a]), 4),
                "q75": round(float(deg_q75.loc[a]), 4),
            }
            for a in ages
        ]
        fit_ages = [a for a in ages if a <= 30]
        raw_slope = float(np.polyfit(fit_ages, [float(deg_med.loc[a]) for a in fit_ages], 1)[0] * 100)
        fc_slope = float(np.polyfit(fit_ages, [float(deg_fc.loc[a]) for a in fit_ages], 1)[0] * 100)

        eras_out[era] = {
            "all": _lap_stats(sub_all),
            "strategic": _lap_stats(sub_strat),
            "common_strategic": _lap_stats(sub_common),
            "histogram": hist,
            "degradation": deg_curve,
            "raw_slope_pct": round(raw_slope, 4),
            "fc_slope_pct": round(fc_slope, 4),
        }
    return eras_out, era_tests


def build_circuits(first_stops: pd.DataFrame, race_laps: pd.Series, pits_sel: pd.DataFrame, circuits: pd.DataFrame) -> tuple[list[dict], pd.Series, pd.Series]:
    fs_rel = first_stops.assign(race_laps=first_stops[RACE_ID].map(race_laps))
    fs_rel["frac"] = fs_rel["lap"] / fs_rel["race_laps"]
    normal_pits = pits_sel[pits_sel[MILLISECONDS] <= 60000]
    pit_med_by_c = (normal_pits[MILLISECONDS] / 1000).groupby(normal_pits[CIRCUIT_ID]).median()
    # Train-only pit-lane median (2011-2021, excl. >60s red-flag outliers) to prevent temporal leakage in test games
    train_normal_pits = normal_pits[normal_pits["year"] <= 2021]
    pit_med_train_by_c = (train_normal_pits[MILLISECONDS] / 1000).groupby(train_normal_pits[CIRCUIT_ID]).median()
    by_c = (
        fs_rel.groupby(CIRCUIT_ID)
        .agg(
            count=("lap", "count"),
            mean_lap=("lap", "mean"),
            median_lap=("lap", "median"),
            std_lap=("lap", "std"),
            mean_race_laps=("race_laps", "mean"),
            mean_frac=("frac", "mean"),
        )
        .query("count >= 40")
        .join(circuits.set_index(CIRCUIT_ID)[["name", "location", "country", "lat", "lng"]])
        .assign(median_pit_s=lambda d: d.index.map(pit_med_by_c))
        .sort_values("mean_lap")
    )
    circuits_out = [
        {
            CIRCUIT_ID: int(cid),
            "name": str(row["name"]),
            "location": str(row["location"]),
            "country": str(row["country"]),
            "lat": round(float(row["lat"]), 4),
            "lng": round(float(row["lng"]), 4),
            "count": int(row["count"]),
            "mean_lap": round(float(row["mean_lap"]), 1),
            "median_lap": round(float(row["median_lap"]), 1),
            "std_lap": round(float(row["std_lap"]), 1),
            "mean_race_laps": round(float(row["mean_race_laps"]), 1),
            "mean_frac": round(float(row["mean_frac"] * 100), 1),
            "median_pit_s": round(float(row["median_pit_s"]), 1),
        }
        for cid, row in by_c.iterrows()
    ]
    return circuits_out, pit_med_by_c, pit_med_train_by_c


def build_safety_car_demo(races_sel: pd.DataFrame, laps_sel: pd.DataFrame, drivers: pd.DataFrame) -> dict:
    abu_id = int(races_sel.loc[(races_sel["year"] == 2021) & (races_sel["name"] == "Abu Dhabi Grand Prix"), RACE_ID].iloc[0])
    abu_laps = laps_sel[laps_sel[RACE_ID] == abu_id].copy()
    d_code = drivers.set_index(DRIVER_ID)["code"]
    code_to_id = {d_code[d]: int(d) for d in abu_laps[DRIVER_ID].unique() if d in d_code.index and d_code[d] in {"VER", "HAM", "PER"}}
    sc_ratio_by_lap = abu_laps.groupby("lap")["sc_ratio"].first()
    abu_series = []
    for lap_num in sorted(abu_laps["lap"].unique()):
        pt = {"lap": int(lap_num), "sc_ratio": round(float(sc_ratio_by_lap[lap_num]), 4)}
        for code, did in code_to_id.items():
            row = abu_laps[(abu_laps[DRIVER_ID] == did) & (abu_laps["lap"] == lap_num)]
            if len(row):
                pt[code] = round(float(row[MILLISECONDS].iloc[0] / 1000), 2)
        abu_series.append(pt)
    return {"race": "Abu Dhabi Grand Prix 2021", "default_threshold": 1.10, "laps": abu_series}


def build_causal_lap10(
    df: pd.DataFrame,
    laps_sel: pd.DataFrame,
    pits_sel: pd.DataFrame,
) -> dict:
    """Strictly causal Lap-10 snapshot (zero future laps) vs Pre-race Ridge on the exact same lap>10 slice."""
    l10 = laps_sel[laps_sel["lap"].between(2, 10)].copy()
    field_med_10 = l10.groupby(RACE_ID)[MILLISECONDS].median().rename("field_med_10")
    l10 = l10.merge(field_med_10, on=RACE_ID)
    l10["rel_10"] = l10[MILLISECONDS] / l10["field_med_10"]
    l10_clean = l10[l10["rel_10"] < 1.07]

    early_p = l10_clean[l10_clean["lap"] <= 5].groupby([RACE_ID, DRIVER_ID])["rel_10"].median().rename("pace_2_5")
    late_p = l10_clean[l10_clean["lap"] >= 6].groupby([RACE_ID, DRIVER_ID])["rel_10"].median().rename("pace_6_10")
    pos10 = laps_sel[laps_sel["lap"] == 10].set_index([RACE_ID, DRIVER_ID])["position"].rename("pos_l10")

    n_drivers = laps_sel[laps_sel["lap"] == 1].groupby(RACE_ID)[DRIVER_ID].nunique()
    pitted_by_10 = pits_sel[(pits_sel["stop"] == 1) & (pits_sel["lap"].between(3, 10))].groupby(RACE_ID)[DRIVER_ID].nunique()
    frac_pitted_10 = (pitted_by_10 / n_drivers).fillna(0)

    lap_med_10 = l10.groupby([RACE_ID, "lap"])[MILLISECONDS].median().reset_index().merge(field_med_10, on=RACE_ID)
    sc_laps_10 = (lap_med_10[MILLISECONDS] / lap_med_10["field_med_10"] > 1.10).groupby(lap_med_10[RACE_ID]).sum()

    df10 = df[df["lap"] > 10].copy()
    df10 = df10.join(early_p, on=[RACE_ID, DRIVER_ID]).join(late_p, on=[RACE_ID, DRIVER_ID]).join(pos10, on=[RACE_ID, DRIVER_ID])
    df10["pace_delta_l10"] = (df10["pace_6_10"] - df10["pace_2_5"]).fillna(0)
    df10["rel_pace_l10"] = df10["pace_6_10"].fillna(1.0)
    df10["pos_l10"] = df10["pos_l10"].fillna(df10["grid"])
    df10["pos_gain_l10"] = df10["grid"] - df10["pos_l10"]
    df10["frac_pitted_l10"] = df10[RACE_ID].map(frac_pitted_10).fillna(0)
    df10["sc_laps_by_10"] = df10[RACE_ID].map(sc_laps_10).fillna(0)

    dev10 = df10[df10["year"] <= 2021]
    test10 = df10[df10["year"] >= 2022]
    pre_cols = ["grid", "race_laps", "pit_loss_tr", "modern_era"]
    causal_cols = pre_cols + ["pos_l10", "pos_gain_l10", "pace_delta_l10", "rel_pace_l10", "frac_pitted_l10", "sc_laps_by_10"]

    results_list = []
    for label, cols, est in [
        ("Pre-race Ridge (same lap > 10 slice)", pre_cols, Ridge(alpha=15.0)),
        ("Causal Lap-10 Ridge", causal_cols, Ridge(alpha=15.0)),
        ("Causal Lap-10 Gradient Boosting (L1)", causal_cols, GradientBoostingRegressor(loss="absolute_error", n_estimators=100, max_depth=3, learning_rate=0.06, min_samples_leaf=15, random_state=42)),
    ]:
        ct = ColumnTransformer([("num", StandardScaler(), cols), ("cat", OneHotEncoder(handle_unknown="ignore"), [CIRCUIT_ID])])
        pipe = Pipeline([("pre", ct), ("model", est)])
        pipe.fit(dev10[cols + [CIRCUIT_ID]], dev10["lap"].values)
        pr = pipe.predict(test10[cols + [CIRCUIT_ID]])
        results_list.append({
            "name": label,
            "test_mae": round(float(mean_absolute_error(test10["lap"].values, pr)), 2),
            "test_r2": round(float(r2_score(test10["lap"].values, pr)), 3),
        })

    return {
        "dev_n": int(len(dev10)),
        "test_n": int(len(test10)),
        "causal_features": ["pos_l10", "pos_gain_l10", "pace_delta_l10", "rel_pace_l10", "frac_pitted_l10", "sc_laps_by_10"],
        "models": results_list,
    }


def build_ml_benchmark(
    fs_strat: pd.DataFrame,
    laps_sel: pd.DataFrame,
    pits_sel: pd.DataFrame,
    results_sel: pd.DataFrame,
    race_laps: pd.Series,
    pit_med_train_by_c: pd.Series,
) -> dict:
    """Strict Jan Baljan SA04 benchmark: Dev 2011-2021 (5-fold GroupKFold by year) -> Untouched Test 2022-2024."""
    res_sub = results_sel[[RACE_ID, DRIVER_ID, "grid"]].copy()
    res_sub["grid"] = res_sub["grid"].replace(0, 20).fillna(20)
    df = fs_strat.merge(res_sub, on=[RACE_ID, DRIVER_ID], how="left")
    df["race_laps"] = df[RACE_ID].map(race_laps)
    df["modern_era"] = (df["year"] >= 2014).astype(int)
    pit_fallback = float(pit_med_train_by_c.median())
    df["pit_loss_tr"] = df[CIRCUIT_ID].map(pit_med_train_by_c).fillna(pit_fallback)

    dev = df[df["year"] <= 2021].copy()
    test = df[df["year"] >= 2022].copy()
    num_cols = ["grid", "race_laps", "pit_loss_tr", "modern_era"]
    cat_cols = [CIRCUIT_ID]

    X_dev, y_dev, g_dev = dev[num_cols + cat_cols], dev["lap"].values, dev["year"].values
    X_test, y_test = test[num_cols + cat_cols], test["lap"].values
    gkf = GroupKFold(n_splits=5)

    # 1. Dummy global training mean (Baljan Ch. 1 baseline)
    dummy_cv = []
    for tr_i, va_i in gkf.split(X_dev, y_dev, g_dev):
        dummy_cv.append(mean_absolute_error(y_dev[va_i], np.full(len(va_i), y_dev[tr_i].mean())))
    dummy_pred = np.full(len(y_test), y_dev.mean())

    # 2. Per-circuit training mean (domain baseline)
    circ_cv = []
    for tr_i, va_i in gkf.split(X_dev, y_dev, g_dev):
        tr_df, va_df = dev.iloc[tr_i], dev.iloc[va_i]
        cm = tr_df.groupby(CIRCUIT_ID)["lap"].mean()
        va_pred = va_df[CIRCUIT_ID].map(cm).fillna(tr_df["lap"].mean()).values
        circ_cv.append(mean_absolute_error(va_df["lap"].values, va_pred))
    c_mean_full = dev.groupby(CIRCUIT_ID)["lap"].mean()
    circ_pred = test[CIRCUIT_ID].map(c_mean_full).fillna(dev["lap"].mean()).values

    rows = [
        {
            "name": "Dummy global mean",
            "chapter": "Ch. 1 Baseline",
            "cv_mae": round(float(np.mean(dummy_cv)), 2),
            "cv_std": round(float(np.std(dummy_cv)), 2),
            "test_mae": round(float(mean_absolute_error(y_test, dummy_pred)), 2),
            "test_rmse": round(float(root_mean_squared_error(y_test, dummy_pred)), 2),
            "test_r2": round(float(r2_score(y_test, dummy_pred)), 3),
            "oob_r2": None,
        },
        {
            "name": "Per-circuit mean",
            "chapter": "Ch. 1 Domain",
            "cv_mae": round(float(np.mean(circ_cv)), 2),
            "cv_std": round(float(np.std(circ_cv)), 2),
            "test_mae": round(float(mean_absolute_error(y_test, circ_pred)), 2),
            "test_rmse": round(float(root_mean_squared_error(y_test, circ_pred)), 2),
            "test_r2": round(float(r2_score(y_test, circ_pred)), 3),
            "oob_r2": None,
        },
    ]

    pre = ColumnTransformer([
        ("num", StandardScaler(), num_cols),
        ("cat", OneHotEncoder(handle_unknown="ignore"), cat_cols),
    ])

    specs = [
        ("Ridge linear regression", "Ch. 3 Linear", Ridge(alpha=15.0)),
        ("CART decision tree (d=5)", "Ch. 2 Trees", DecisionTreeRegressor(max_depth=5, min_samples_leaf=20, criterion="absolute_error", random_state=42)),
        ("Random forest (100 trees)", "Ch. 7.5.3 Bagging", RandomForestRegressor(n_estimators=100, max_depth=8, min_samples_leaf=10, oob_score=True, random_state=42, n_jobs=-1)),
        ("Gradient boosting (L1)", "Ch. 7.5.3 Boosting", GradientBoostingRegressor(loss="absolute_error", n_estimators=100, max_depth=3, learning_rate=0.06, min_samples_leaf=15, random_state=42)),
    ]

    best_pred = None
    best_mae = 999.0
    best_name = ""
    for name, chapter, est in specs:
        pipe = Pipeline([("pre", pre), ("model", est)])
        cv_scores = -cross_val_score(pipe, X_dev, y_dev, cv=gkf, groups=g_dev, scoring="neg_mean_absolute_error")
        pipe.fit(X_dev, y_dev)
        pred = pipe.predict(X_test)
        mae = float(mean_absolute_error(y_test, pred))
        rmse = float(root_mean_squared_error(y_test, pred))
        r2 = float(r2_score(y_test, pred))
        oob = round(float(pipe.named_steps["model"].oob_score_), 3) if hasattr(pipe.named_steps["model"], "oob_score_") else None
        rows.append({
            "name": name,
            "chapter": chapter,
            "cv_mae": round(float(cv_scores.mean()), 2),
            "cv_std": round(float(cv_scores.std()), 2),
            "test_mae": round(mae, 2),
            "test_rmse": round(rmse, 2),
            "test_r2": round(r2, 3),
            "oob_r2": oob,
        })
        if mae < best_mae:
            best_mae = mae
            best_pred = pred
            best_name = name

    # Error decomposition on test set (explaining the irreducible pre-race floor)
    early_sc_races = set(laps_sel[(laps_sel["lap"] <= 25) & (laps_sel["is_sc_lap"])][RACE_ID].unique())
    test["has_early_sc"] = test[RACE_ID].isin(early_sc_races)
    test["err_circ"] = np.abs(y_test - circ_pred)
    race_med = test.groupby(RACE_ID)["lap"].transform("median")

    decomp = {
        "no_early_sc_mae": round(float(test.loc[~test["has_early_sc"], "err_circ"].mean()), 2),
        "no_early_sc_n": int((~test["has_early_sc"]).sum()),
        "early_sc_mae": round(float(test.loc[test["has_early_sc"], "err_circ"].mean()), 2),
        "early_sc_n": int(test["has_early_sc"].sum()),
        "between_race_mae": round(float(np.abs(race_med - circ_pred).mean()), 2),
        "within_race_mae": round(float(np.abs(test["lap"] - race_med).mean()), 2),
        "median_ae": round(float(test["err_circ"].median()), 2),
        "p90_ae": round(float(test["err_circ"].quantile(0.90)), 2),
        "tail_over_15_pct": round(float((test["err_circ"] > 15).mean() * 100), 1),
    }

    # Ch. 3 Residual diagnostics histogram for best pre-race model (y_true - y_pred)
    residuals = y_test - best_pred
    res_edges = [-25, -15, -10, -5, 0, 5, 10, 15, 25, 45]
    res_counts, _ = np.histogram(np.clip(residuals, -25, 44.9), bins=res_edges)
    res_hist = [
        {"bin": f"{res_edges[i]:+d} to {res_edges[i+1]:+d}", "count": int(res_counts[i])}
        for i in range(len(res_counts))
    ]

    # Ch. 1-2 Bias-Variance U-curve: CART max_depth (Train MAE vs 5-fold GroupKFold CV MAE)
    bv_curve = []
    for depth in [1, 2, 3, 4, 5, 6, 8, 10, 12, 16]:
        tr_maes, va_maes = [], []
        for ti, vi in gkf.split(X_dev, y_dev, g_dev):
            p_tree = Pipeline([("pre", pre), ("m", DecisionTreeRegressor(max_depth=depth, min_samples_leaf=5, criterion="absolute_error", random_state=42))])
            p_tree.fit(X_dev.iloc[ti], y_dev[ti])
            tr_maes.append(mean_absolute_error(y_dev[ti], p_tree.predict(X_dev.iloc[ti])))
            va_maes.append(mean_absolute_error(y_dev[vi], p_tree.predict(X_dev.iloc[vi])))
        bv_curve.append({
            "depth": depth,
            "train_mae": round(float(np.mean(tr_maes)), 2),
            "cv_mae": round(float(np.mean(va_maes)), 2),
        })

    # Ch. 7.5.3 Random Forest diminishing returns (n_estimators + OOB MAE / R2)
    X_dev_enc = pre.fit_transform(X_dev)
    rf_oob_curve = []
    for n_est in [15, 25, 50, 75, 100, 150]:
        rf = RandomForestRegressor(n_estimators=n_est, max_depth=8, min_samples_leaf=10, oob_score=True, random_state=42, n_jobs=-1)
        rf.fit(X_dev_enc, y_dev)
        rf_oob_curve.append({
            "n_estimators": n_est,
            "oob_mae": round(float(mean_absolute_error(y_dev, rf.oob_prediction_)), 2),
            "oob_r2": round(float(rf.oob_score_), 3),
        })

    causal_lap10 = build_causal_lap10(df, laps_sel, pits_sel)

    return {
        "dev_n": int(len(dev)),
        "test_n": int(len(test)),
        "cv_scheme": "5-fold GroupKFold by season (2011–2021)",
        "test_window": "Held-out chronological test (2022–2024)",
        "features": ["circuitId", "grid", "race_laps", "pit_loss_tr (train-only)", "modern_era (year >= 2014)"],
        "best_model": best_name,
        "models": rows,
        "decomposition": decomp,
        "residuals_hist": res_hist,
        "bias_variance_curve": bv_curve,
        "rf_oob_curve": rf_oob_curve,
        "causal_lap10": causal_lap10,
    }


def build_game_races(
    races_sel: pd.DataFrame,
    results_sel: pd.DataFrame,
    first_stops: pd.DataFrame,
    circuits: pd.DataFrame,
    drivers: pd.DataFrame,
    race_laps: pd.Series,
    c_mean_s: pd.Series,
    tr_s_mean: float,
    pit_med_by_c: pd.Series,
) -> list[dict]:
    targets = [
        (2022, "Bahrain Grand Prix", "High thermal degradation under floodlights; undercut is strong here."),
        (2023, "Monaco Grand Prix", "Slowest track on the calendar; overtaking is almost impossible, track position and rain calls dominate."),
        (2024, "British Grand Prix", "High-speed Maggotts-Becketts corners load the front-left tyre heavily."),
        (2023, "Belgian Grand Prix", "Only 44 laps around 7 km of Spa; Eau Rouge stresses tyres early."),
        (2024, "Italian Grand Prix", "Low-downforce Monza layout with low tyre energy and a long pit-lane loss."),
        (2023, "Singapore Grand Prix", "High-humidity street circuit with heavy traction zones and high safety-car probability."),
        (2024, "Mexico City Grand Prix", "2,200 m altitude produces thin air, lower aerodynamic load, and gentler tyre wear."),
        (2024, "Abu Dhabi Grand Prix", "Falling twilight track temperatures at Yas Marina extend first-stint tyre life."),
    ]
    d_name = drivers.set_index(DRIVER_ID).apply(lambda r: f"{r['forename']} {r['surname']}", axis=1)
    game_races = []
    for yr, gp_name, clue in targets:
        rm = races_sel[(races_sel["year"] == yr) & (races_sel["name"] == gp_name)]
        if rm.empty:
            continue
        rid = int(rm[RACE_ID].iloc[0])
        cid = int(rm[CIRCUIT_ID].iloc[0])
        cname = str(circuits.loc[circuits[CIRCUIT_ID] == cid, "name"].iloc[0])
        rlaps = int(race_laps.get(rid, 57))
        race_res = results_sel[(results_sel[RACE_ID] == rid) & (results_sel["positionOrder"] == 1)]
        winner_id = int(race_res[DRIVER_ID].iloc[0]) if not race_res.empty else None
        race_fs = first_stops[(first_stops[RACE_ID] == rid) & (first_stops["lap"] > 2)]
        w_stop = race_fs[race_fs[DRIVER_ID] == winner_id] if winner_id else pd.DataFrame()
        if not w_stop.empty:
            actual_lap, driver_label = int(w_stop["lap"].iloc[0]), str(d_name.get(winner_id, "Race Winner"))
        elif not race_fs.empty:
            actual_lap, driver_label = int(round(race_fs["lap"].median())), "Field Median"
        else:
            continue
        game_races.append({
            "id": f"{yr}-{cid}",
            "year": yr,
            "gp": gp_name,
            "circuit": cname,
            "driver": driver_label,
            "race_laps": rlaps,
            "actual_lap": actual_lap,
            "baseline_circuit": round(float(c_mean_s.get(cid, tr_s_mean)), 1),
            "baseline_overall": round(tr_s_mean, 1),
            "pit_loss_s": round(float(pit_med_by_c.get(cid, 23.6)), 1),
            "clue": clue,
        })
    return game_races


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--source", default="/home/slothsmile/formulai1-pitstop")
    parser.add_argument("--out", default="/home/slothsmile/formulai1-live/public/data/f1_dashboard.json")
    args = parser.parse_args()

    data_dir = os.path.join(args.source, "DATASET")
    code_dir = os.path.join(args.source, "CODE")

    races = load_csv(data_dir, "races")
    circuits = load_csv(data_dir, "circuits")
    lap_times = load_csv(data_dir, "lap_times")
    pit_stops = load_csv(data_dir, "pit_stops")
    results = load_csv(data_dir, "results")
    status = load_csv(data_dir, "status")
    drivers = load_csv(data_dir, "drivers")

    race_info = races[[RACE_ID, "year", "round", CIRCUIT_ID, "name"]]
    laps = lap_times.merge(race_info, on=RACE_ID, how="left")
    pits = pit_stops.merge(race_info, on=RACE_ID, how="left")

    races_sel = races[races["year"].between(2011, 2024)].copy()
    laps_sel = laps[laps[RACE_ID].isin(races_sel[RACE_ID])].copy()
    pits_sel = pits[pits[RACE_ID].isin(races_sel[RACE_ID])].copy()
    results_sel = results[results[RACE_ID].isin(races_sel[RACE_ID])].copy()

    no_pit_races = set(laps_sel[RACE_ID]) - set(pits_sel[RACE_ID])
    races_sel = races_sel[~races_sel[RACE_ID].isin(no_pit_races)].copy()
    laps_sel = laps_sel[~laps_sel[RACE_ID].isin(no_pit_races)].copy()
    results_sel = results_sel[~results_sel[RACE_ID].isin(no_pit_races)].copy()

    for df in (races_sel, laps_sel, pits_sel):
        df["era"] = pd.cut(df["year"], bins=ERA_BINS, labels=ERA_LABELS)

    keys = [RACE_ID, DRIVER_ID, "lap"]
    lap_keys = pd.MultiIndex.from_frame(laps_sel[keys])
    laps_sel["is_lap1"] = laps_sel["lap"] == 1
    laps_sel["is_in_lap"] = lap_keys.isin(pd.MultiIndex.from_frame(pits_sel[keys]))
    laps_sel["is_out_lap"] = lap_keys.isin(pd.MultiIndex.from_arrays([pits_sel[RACE_ID], pits_sel[DRIVER_ID], pits_sel["lap"] + 1]))
    laps_sel["sc_ratio"] = laps_sel.groupby([RACE_ID, "lap"])[MILLISECONDS].transform("median") / laps_sel.groupby(RACE_ID)[MILLISECONDS].transform("median")
    laps_sel["is_sc_lap"] = laps_sel["sc_ratio"] > 1.10
    laps_sel["clean_lap"] = ~laps_sel[["is_lap1", "is_in_lap", "is_out_lap", "is_sc_lap"]].any(axis=1)

    ends = build_stints(laps_sel, pits_sel, results_sel, status)

    first_stops = pits_sel[pits_sel["stop"] == 1].copy()
    tr, te = first_stops[first_stops["year"] <= 2021], first_stops[first_stops["year"] >= 2022]
    mae_overall = float((te["lap"] - tr["lap"].mean()).abs().mean())
    fs_strat = first_stops[first_stops["lap"] > 2]
    tr_s, te_s = fs_strat[fs_strat["year"] <= 2021], fs_strat[fs_strat["year"] >= 2022]
    mae_overall_strat = float((te_s["lap"] - tr_s["lap"].mean()).abs().mean())
    c_mean_s = tr_s.groupby(CIRCUIT_ID)["lap"].mean()
    mae_circuit_strat = float((te_s["lap"] - te_s[CIRCUIT_ID].map(c_mean_s).fillna(tr_s["lap"].mean())).abs().mean())

    race_laps = laps_sel.groupby(RACE_ID)["lap"].max()
    eras_out, era_tests = build_eras(laps_sel, first_stops, fs_strat, race_laps)
    circuits_out, _pit_med_by_c, pit_med_train_by_c = build_circuits(first_stops, race_laps, pits_sel, circuits)
    sc_demo = build_safety_car_demo(races_sel, laps_sel, drivers)
    game_races = build_game_races(races_sel, results_sel, first_stops, circuits, drivers, race_laps, c_mean_s, float(tr_s["lap"].mean()), pit_med_train_by_c)
    ml_benchmark = build_ml_benchmark(fs_strat, laps_sel, pits_sel, results_sel, race_laps, pit_med_train_by_c)

    clean_pct = round(float(laps_sel["clean_lap"].mean() * 100), 1)
    funnel = [
        {"stage": "Raw Ergast Laps (1996–2024)", "rows": int(len(lap_times)), "detail": "All historical lap_times.csv records"},
        {"stage": "Pirelli Era Filter (2011–2024)", "rows": int(len(laps[laps["year"].between(2011, 2024)])), "detail": "Matias T1.1 — pit stop labels exist & no refuelling"},
        {"stage": "Drop Belgian GP 2021", "rows": int(len(laps_sel)), "detail": "Matias T1.2 — 1 lap behind SC, 0 pit stops (−20 rows)"},
        {"stage": "Clean Laps (Flagged Only)", "rows": int(laps_sel["clean_lap"].sum()), "detail": f"Jaime §3 — excl. lap 1, in/out & SC laps ({clean_pct:.1f}% clean)"},
        {"stage": "Driver Stints Built", "rows": int(len(ends)), "detail": f"César §4 — {int((ends['ended_by']=='pit').sum()):,} pit · {int((ends['ended_by']=='dnf').sum()):,} DNF censored"},
    ]

    commits = git_commits(args.source, limit=15)
    notebooks = parse_notebooks(code_dir)

    payload = {
        "generated_at": commits[0]["date"] if commits else "",
        "source_repo": "JaimeMarcosVives/formulai1-pitstop",
        "source_commit": commits[0] if commits else None,
        "summary": {
            "raw_races": int(len(races)),
            "raw_laps": int(len(lap_times)),
            "races": int(len(races_sel)),
            "laps": int(len(laps_sel)),
            "pit_stops": int(len(pits_sel)),
            "results": int(len(results_sel)),
            "stints": int(len(ends)),
            "dnf_stints": int((ends["ended_by"] == "dnf").sum()),
            "clean_lap_pct": clean_pct,
            "sc_lap_pct": round(float(laps_sel["is_sc_lap"].mean() * 100), 1),
            "long_pit_stops": int((pits_sel[MILLISECONDS] > 60000).sum()),
            "baseline_mae_overall": round(mae_overall, 2),
            "baseline_mae_overall_strat": round(mae_overall_strat, 2),
            "baseline_mae_circuit_strat": round(mae_circuit_strat, 2),
            "test_strat_count": int(len(te_s)),
            "target_mae": 3.0,
        },
        "funnel": funnel,
        "eras": eras_out,
        "era_tests": era_tests,
        "ml_benchmark": ml_benchmark,
        "circuits": circuits_out,
        "safety_car_demo": sc_demo,
        "game_races": game_races,
        "notebooks": notebooks,
        "team_commits": commits,
    }

    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    with open(args.out, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))

    size_kb = os.path.getsize(args.out) / 1024
    print(f"Exported {args.out} ({size_kb:.1f} KB) | {len(circuits_out)} circuits | {len(game_races)} game races | {len(ml_benchmark['models'])} ML models | {len(notebooks)} notebooks")


if __name__ == "__main__":
    main()
