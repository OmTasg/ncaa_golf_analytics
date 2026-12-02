# NCAA D-I Men's Golf Analytics Platform

An end-to-end analytics and decision-support platform built for Georgia Tech Men's Golf (Sports Innovation Program). The pipeline scrapes NCAA tournament data, models course-adjusted player skill and volatility, surfaces undervalued transfer portal targets, and optimizes match-play lineups using game theory.

## Key Results & Validation
* **Dataset:** 226 tournaments, 4,126 D-I players, and 53,755 completed rounds.
* **Out-of-Sample Accuracy:** Tuned Ridge regression ($\lambda = 4.0$) outperforms raw scoring averages by **+0.149 strokes/round** in RMSE on held-out Fall 2026 rounds.
* **Win-Probability Calibration:** Evaluated across 204,681 held-out head-to-head matchups (**0.2282 Brier Score**, **0.6477 Log Loss**, **-0.77%** average calibration gap).

## Methodology
Player performance is modeled via regularized linear regression to separate true skill from course and weather difficulty:

$$\text{Score}_{i,t,r} = \mu + \alpha_i + \beta_{t,r} + \varepsilon_{i,t,r}$$

* **$\alpha_i$ (Skill):** Course-adjusted strokes gained/lost relative to D-I average.
* **$\sigma_i$ (Volatility):** Empirical Bayes shrunk round-to-round standard deviation.
* **$\beta_{t,r}$ (Round Difficulty):** Fixed effect for each tournament round.

## Project Structure
* `build_clippd_dataset.py` / `sync_db.py` — Data ingestion pipeline and CSV synchronization.
* `model_ratings.py` — Fits the Ridge regression model and exports `data_csv/player_ratings.csv`.
* `portal_screener.py` — Filters non-Power-4 players, benchmarks against GT's #4/#5 starters, and classifies volatility profiles (`Steady Anchor`, `Balanced`, `High-Upside`).
* `match_play_sim.py` — Interactive NCAA S-curve match-play simulator using an exact minimax solver to recommend Pick First vs. Defer and live counter-picks.
* `validate_model.py` — Temporal train/test backtesting, H2H calibration, and $\lambda$ hyperparameter tuning.

## Quick Start
```bash
pip install -r requirements.txt
python3 model_ratings.py
python3 portal_screener.py
python3 match_play_sim.py

Built for GT athletics