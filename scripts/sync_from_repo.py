#!/usr/bin/env python3
"""Export real F1 dataset metrics, telemetry demos, and Jupyter notebooks from formulai1-pitstop."""

import argparse
import glob
import json
import os
import re
import subprocess
import numpy as np
import pandas as pd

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


def build_eras(laps_sel: pd.DataFrame, first_stops: pd.DataFrame, fs_strat: pd.DataFrame) -> dict:
    laps_stint = laps_sel.sort_values([RACE_ID, DRIVER_ID, "lap"]).copy()
    laps_stint["stint"] = laps_stint.groupby([RACE_ID, DRIVER_ID])["is_out_lap"].cumsum() + 1
    laps_stint["tyre_age"] = laps_stint.groupby([RACE_ID, DRIVER_ID, "stint"]).cumcount() + 1
    laps_stint["rel_time"] = (
        laps_stint[MILLISECONDS]
        / laps_stint.groupby([RACE_ID, DRIVER_ID])[MILLISECONDS].transform("median")
    )
    clean_deg = laps_stint[laps_stint["rel_time"] < 1.07]

    eras_out = {}
    bins_hist = list(range(1, 43, 2))
    for era in ERA_LABELS:
        sub_all = first_stops[first_stops["era"] == era]["lap"]
        sub_strat = fs_strat[fs_strat["era"] == era]["lap"]
        counts_all, _ = np.histogram(sub_all.clip(upper=41), bins=bins_hist)
        counts_strat, _ = np.histogram(sub_strat.clip(upper=41), bins=bins_hist)
        hist = [
            {"bin": f"L{bins_hist[i]}-{bins_hist[i+1]-1}", "all": int(counts_all[i]), "strategic": int(counts_strat[i])}
            for i in range(len(counts_all))
        ]
        deg_sub = clean_deg[clean_deg["era"] == era].groupby("tyre_age")["rel_time"].median()
        deg_curve = [{"tyre_age": int(age), "rel_time": round(float(val), 4)} for age, val in deg_sub.loc[2:35].items()]
        eras_out[era] = {
            "all": _lap_stats(sub_all),
            "strategic": _lap_stats(sub_strat),
            "histogram": hist,
            "degradation": deg_curve,
        }
    return eras_out


def _lap_stats(series: pd.Series) -> dict:
    return {
        "count": int(len(series)),
        "mean": round(float(series.mean()), 2),
        "median": round(float(series.median()), 1),
        "std": round(float(series.std()), 2),
        "q25": round(float(series.quantile(0.25)), 1),
        "q75": round(float(series.quantile(0.75)), 1),
    }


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
    eras_out = build_eras(laps_sel, first_stops, fs_strat)
    circuits_out, _pit_med_by_c, pit_med_train_by_c = build_circuits(first_stops, race_laps, pits_sel, circuits)
    sc_demo = build_safety_car_demo(races_sel, laps_sel, drivers)
    game_races = build_game_races(races_sel, results_sel, first_stops, circuits, drivers, race_laps, c_mean_s, float(tr_s["lap"].mean()), pit_med_train_by_c)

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
            "clean_lap_pct": round(float(laps_sel["clean_lap"].mean() * 100), 1),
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
    print(f"Exported {args.out} ({size_kb:.1f} KB) | {len(circuits_out)} circuits | {len(game_races)} game races | {len(notebooks)} notebooks")


if __name__ == "__main__":
    main()
