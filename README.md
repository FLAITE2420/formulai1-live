# FORMULAI1! — Live ML Pit Wall

Interactive Formula 1 pit-stop strategy web app built by **Matias Rathgeb** as an extra showcase for our SA04 Machine Learning group project (**Jaime, César, María, Matias** — Zuyd University of Applied Sciences).

## What's inside
- **Pit Wall & Game ("BOX, BOX!"):** Play strategist on real 2022–2024 Grands Prix from our test split and try to beat our per-circuit baseline.
- **Telemetry Lab:** Interactive regulation-era switcher (`2011–2013`, `2014–2021`, `2022–2024`), fuel-burn vs tyre-degradation curves, Abu Dhabi 2021 Safety Car threshold slider, and visual `cleaning_log` funnel.
- **World Circuit Map:** All 32 circuits with ≥40 recorded first stops mapped by GPS coordinates (`circuits.csv`).
- **Live Jupyter Explorer:** Real-time parsed status tables (✅ / 🟩 / 🟨 / ⬜) and every cell from `01-DataUnderstanding.ipynb` and `02-DataCleaning.ipynb`.
- **Team Paddock:** Live GitHub commits feed directly from `JaimeMarcosVives/formulai1-pitstop`.

## Auto-Sync with GitHub + Vercel
Every 6 hours (or manually from the **Actions** tab), `.github/workflows/sync-f1-data.yml` pulls the latest notebooks and datasets from `JaimeMarcosVives/formulai1-pitstop`, regenerates `public/data/f1_dashboard.json`, and commits updates — triggering an automatic Vercel deploy.
