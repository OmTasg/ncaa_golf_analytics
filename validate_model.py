import re
import math
import numpy as np
import pandas as pd
from pathlib import Path
from scipy.sparse import hstack
from sklearn.linear_model import Ridge
from sklearn.preprocessing import OneHotEncoder
from sklearn.metrics import brier_score_loss, log_loss

from match_play_sim import (
    h2h_win_prob,
    exact_team_win_prob,
    get_top5_lineup,
    solve_scurve,
)

DATA_DIR = Path(__file__).parent / "data_csv"
RIDGE_LAMBDA = 4.0
VOL_PRIOR_K = 12.0


def parse_start_date(date_str):
    """Parses strings like 'Sep 14 - 16, 2026' into a pandas Timestamp."""
    if pd.isna(date_str) or not str(date_str).strip():
        return pd.NaT
    s = str(date_str).strip()
    year_m = re.search(r"(202\d)", s)
    md_m = re.search(r"([A-Za-z]{3,9})\.?\s+(\d{1,2})", s)
    if year_m and md_m:
        return pd.to_datetime(f"{md_m.group(1)} {md_m.group(2)}, {year_m.group(1)}", errors="coerce")
    return pd.NaT


def fit_ratings_on_split(train_df):
    """Fits Ridge skill (alpha_i), shrunk volatility (sigma_i), and raw avg on training rounds."""
    train_df = train_df.copy()
    train_df["round_key"] = (
        train_df["tournament_id"].astype(str) + "_R" + train_df["round_num"].astype(int).astype(str)
    )

    p_enc = OneHotEncoder(sparse_output=True)
    r_enc = OneHotEncoder(sparse_output=True)
    X_p = p_enc.fit_transform(train_df[["player_id"]])
    X_r = r_enc.fit_transform(train_df[["round_key"]])
    X = hstack([X_p, X_r]).tocsr()
    y = train_df["to_par"].values

    model = Ridge(alpha=RIDGE_LAMBDA, fit_intercept=True, solver="lsqr")
    model.fit(X, y)

    train_df["pred"] = model.predict(X)
    train_df["resid_sq"] = (train_df["to_par"] - train_df["pred"]) ** 2
    global_var = (train_df["to_par"] - train_df["pred"]).var(ddof=1)

    stats = train_df.groupby("player_id", as_index=False).agg(
        rounds_played=("to_par", "count"),
        raw_avg=("to_par", "mean"),
        sum_sq_resid=("resid_sq", "sum"),
    )
    stats["sigma"] = np.sqrt(
        (stats["sum_sq_resid"] + VOL_PRIOR_K * global_var) / (stats["rounds_played"] + VOL_PRIOR_K)
    )

    alpha_df = pd.DataFrame({
        "player_id": p_enc.categories_[0],
        "alpha": model.coef_[: X_p.shape[1]],
    })
    return stats.merge(alpha_df, on="player_id", how="inner")


def run_test_1_and_2():
    rounds_df = pd.read_csv(DATA_DIR / "round_scores.csv")
    tourneys_df = pd.read_csv(DATA_DIR / "tournaments.csv")

    df = rounds_df[rounds_df["status"] == "COMPLETED"].copy()
    df["to_par"] = pd.to_numeric(df["to_par"], errors="coerce")
    df = df.dropna(subset=["to_par", "player_id", "tournament_id", "round_num"])

    tourneys_df["start_date"] = tourneys_df["date_info"].apply(parse_start_date)
    df = df.merge(tourneys_df[["tournament_id", "start_date"]], on="tournament_id", how="left")

    # Split: 2025-26 season (train) vs. Fall 2026 (test)
    cutoff = pd.Timestamp("2026-08-01")
    train_df = df[df["start_date"] < cutoff].copy()
    test_df = df[df["start_date"] >= cutoff].copy()

    # Fallback if date parsing leaves either split too small
    if len(train_df) < 1000 or len(test_df) < 1000:
        tids = sorted(df["tournament_id"].unique())
        split_idx = int(len(tids) * 0.8)
        train_df = df[df["tournament_id"].isin(tids[:split_idx])].copy()
        test_df = df[df["tournament_id"].isin(tids[split_idx:])].copy()

    print("=" * 65)
    print("TEST 1: OUT-OF-SAMPLE TEMPORAL SPLIT (RIDGE vs. RAW AVERAGE)")
    print("=" * 65)
    print(f"Train rounds: {len(train_df):,} | Held-out test rounds: {len(test_df):,}")

    train_ratings = fit_ratings_on_split(train_df)
    eval_df = test_df.merge(train_ratings[["player_id", "alpha", "sigma", "raw_avg"]], on="player_id", how="inner")
    eval_df["round_key"] = (
        eval_df["tournament_id"].astype(str) + "_R" + eval_df["round_num"].astype(int).astype(str)
    )

    # Compare within-round relative scores (removes unknown test-round difficulty)
    grp = eval_df.groupby("round_key")
    eval_df["actual_rel"] = eval_df["to_par"] - grp["to_par"].transform("mean")
    eval_df["ridge_rel"] = eval_df["alpha"] - grp["alpha"].transform("mean")
    eval_df["raw_rel"] = eval_df["raw_avg"] - grp["raw_avg"].transform("mean")

    ridge_rmse = np.sqrt(np.mean((eval_df["actual_rel"] - eval_df["ridge_rel"]) ** 2))
    raw_rmse = np.sqrt(np.mean((eval_df["actual_rel"] - eval_df["raw_rel"]) ** 2))
    ridge_mae = np.mean(np.abs(eval_df["actual_rel"] - eval_df["ridge_rel"]))
    raw_mae = np.mean(np.abs(eval_df["actual_rel"] - eval_df["raw_rel"]))

    print(f"Returning-player test rounds evaluated: {len(eval_df):,}")
    print(f"  Ridge Skill (alpha): RMSE = {ridge_rmse:.4f} | MAE = {ridge_mae:.4f}")
    print(f"  Raw Scoring Average: RMSE = {raw_rmse:.4f} | MAE = {raw_mae:.4f}")
    print(f"  -> Ridge RMSE Improvement: {raw_rmse - ridge_rmse:+.4f} strokes/round\n")

    # TEST 2: Head-to-Head Calibration on all non-tied pairs in the same test round
    print("=" * 65)
    print("TEST 2: HEAD-TO-HEAD WIN PROBABILITY CALIBRATION (HELD-OUT)")
    print("=" * 65)

    all_probs = []
    all_outcomes = []

    for _, r_df in eval_df.groupby("round_key"):
        if len(r_df) < 2:
            continue
        scores = r_df["to_par"].values
        alphas = r_df["alpha"].values
        sigmas = r_df["sigma"].values

        i_idx, j_idx = np.triu_indices(len(r_df), k=1)
        non_tie = scores[i_idx] != scores[j_idx]
        i_idx, j_idx = i_idx[non_tie], j_idx[non_tie]

        if len(i_idx) == 0:
            continue

        z = (alphas[j_idx] - alphas[i_idx]) / np.sqrt(sigmas[i_idx] ** 2 + sigmas[j_idx] ** 2)
        probs = 0.5 * (1.0 + np.vectorize(math.erf)(z / math.sqrt(2.0)))
        outcomes = (scores[i_idx] < scores[j_idx]).astype(int)

        all_probs.append(probs)
        all_outcomes.append(outcomes)

    p_vec = np.concatenate(all_probs)
    y_vec = np.concatenate(all_outcomes)

    brier = brier_score_loss(y_vec, p_vec)
    ll = log_loss(y_vec, np.clip(p_vec, 1e-6, 1 - 1e-6))

    # Flip every pair to the favored side (p >= 0.5) for clean calibration buckets
    fav_p = np.where(p_vec >= 0.5, p_vec, 1.0 - p_vec)
    fav_y = np.where(p_vec >= 0.5, y_vec, 1 - y_vec)

    print(f"Total held-out H2H matchups evaluated: {len(p_vec):,}")
    print(f"  Brier Score: {brier:.4f}  (coin-flip baseline = 0.2500, lower is better)")
    print(f"  Log Loss:    {ll:.4f}  (coin-flip baseline = 0.6931, lower is better)")
    print(f"  Favorite Win Rate: {fav_y.mean() * 100:.2f}%\n")

    bins = [0.50, 0.55, 0.60, 0.65, 0.70, 0.75, 1.01]
    labels = ["50-55%", "55-60%", "60-65%", "65-70%", "70-75%", "75%+  "]
    cal_df = pd.DataFrame({"fav_p": fav_p, "fav_y": fav_y})
    cal_df["bucket"] = pd.cut(cal_df["fav_p"], bins=bins, labels=labels, right=False)

    print("Calibration Table (Predicted vs. Actual Win Rate):")
    print(f"  {'Bucket':<8} {'Matchups':>10} {'Pred Avg':>10} {'Actual':>10} {'Gap':>9}")
    for label in labels:
        sub = cal_df[cal_df["bucket"] == label]
        if sub.empty:
            continue
        pred_m = sub["fav_p"].mean() * 100
        act_m = sub["fav_y"].mean() * 100
        print(f"  {label:<8} {len(sub):>10,} {pred_m:>9.2f}% {act_m:>9.2f}% {act_m - pred_m:>+8.2f}%")
    print()


def run_test_3():
    print("=" * 65)
    print("TEST 3: S-CURVE STRATEGY EDGE vs. NAIVE (#1v#1 ... #5v#5)")
    print("=" * 65)

    ratings = pd.read_csv(DATA_DIR / "player_ratings.csv")
    _, gt_lineup = get_top5_lineup(ratings, "Georgia Tech")

    # Find top 15 D-I teams by top-5 average skill_alpha (min 12 rounds)
    qual = ratings[ratings["rounds_played"] >= 12].sort_values("skill_alpha")
    top5_per_school = qual.groupby("school_name").head(5)
    team_strength = (
        top5_per_school.groupby("school_name")
        .filter(lambda g: len(g) == 5)
        .groupby("school_name")["skill_alpha"]
        .mean()
        .sort_values()
    )

    opponents = [s for s in team_strength.index if "georgia tech" not in s.lower()][:15]
    all_idx = frozenset(range(5))
    rows = []

    for opp in opponents:
        _, opp_lineup = get_top5_lineup(ratings, opp)
        prob_matrix = [
            [
                h2h_win_prob(
                    gt_lineup.iloc[i]["skill_alpha"],
                    gt_lineup.iloc[i]["volatility_sigma"],
                    opp_lineup.iloc[j]["skill_alpha"],
                    opp_lineup.iloc[j]["volatility_sigma"],
                )
                for j in range(5)
            ]
            for i in range(5)
        ]

        naive_p = exact_team_win_prob([prob_matrix[i][i] for i in range(5)])
        first_p = solve_scurve(all_idx, all_idx, "GT", prob_matrix, ())
        defer_p = solve_scurve(all_idx, all_idx, "OPP", prob_matrix, ())
        best_scurve = max(first_p, defer_p)

        rows.append({
            "Opponent": opp,
            "Naive %": round(naive_p * 100, 2),
            "S-Curve 1st %": round(first_p * 100, 2),
            "S-Curve Defer %": round(defer_p * 100, 2),
            "Best Edge": round((best_scurve - naive_p) * 100, 2),
            "Rec": "1ST" if first_p >= defer_p else "DEFER",
        })

    res_df = pd.DataFrame(rows)
    print(res_df.to_string(index=False))
    print(f"\nAverage S-Curve Edge vs. Naive across Top 15: {res_df['Best Edge'].mean():+.2f}%")

def sweep_ridge_lambda(lambdas=(1.0, 2.0, 4.0, 6.0, 8.0, 10.0)):
    global RIDGE_LAMBDA
    rounds_df = pd.read_csv(DATA_DIR / "round_scores.csv")
    tourneys_df = pd.read_csv(DATA_DIR / "tournaments.csv")

    df = rounds_df[rounds_df["status"] == "COMPLETED"].copy()
    df["to_par"] = pd.to_numeric(df["to_par"], errors="coerce")
    df = df.dropna(subset=["to_par", "player_id", "tournament_id", "round_num"])
    tourneys_df["start_date"] = tourneys_df["date_info"].apply(parse_start_date)
    df = df.merge(tourneys_df[["tournament_id", "start_date"]], on="tournament_id", how="left")

    cutoff = pd.Timestamp("2026-08-01")
    train_df = df[df["start_date"] < cutoff].copy()
    test_df = df[df["start_date"] >= cutoff].copy()

    print(f"\n{'Lambda':>6} | {'RMSE':>7} | {'Brier':>7} | {'LogLoss':>7} | {'Avg Cal Gap':>11}")
    print("-" * 52)

    for lam in lambdas:
        RIDGE_LAMBDA = lam
        tr = fit_ratings_on_split(train_df)
        ev = test_df.merge(tr[["player_id", "alpha", "sigma"]], on="player_id", how="inner")
        ev["round_key"] = ev["tournament_id"].astype(str) + "_R" + ev["round_num"].astype(int).astype(str)

        grp = ev.groupby("round_key")
        ev["actual_rel"] = ev["to_par"] - grp["to_par"].transform("mean")
        ev["ridge_rel"] = ev["alpha"] - grp["alpha"].transform("mean")
        rmse = np.sqrt(np.mean((ev["actual_rel"] - ev["ridge_rel"]) ** 2))

        all_p, all_y = [], []
        for _, r_df in ev.groupby("round_key"):
            if len(r_df) < 2:
                continue
            s, a, sig = r_df["to_par"].values, r_df["alpha"].values, r_df["sigma"].values
            i_idx, j_idx = np.triu_indices(len(r_df), k=1)
            mask = s[i_idx] != s[j_idx]
            i_idx, j_idx = i_idx[mask], j_idx[mask]
            if len(i_idx) == 0:
                continue
            z = (a[j_idx] - a[i_idx]) / np.sqrt(sig[i_idx] ** 2 + sig[j_idx] ** 2)
            all_p.append(0.5 * (1.0 + np.vectorize(math.erf)(z / math.sqrt(2.0))))
            all_y.append((s[i_idx] < s[j_idx]).astype(int))

        p_vec, y_vec = np.concatenate(all_p), np.concatenate(all_y)
        brier = brier_score_loss(y_vec, p_vec)
        ll = log_loss(y_vec, np.clip(p_vec, 1e-6, 1 - 1e-6))

        fav_p = np.where(p_vec >= 0.5, p_vec, 1.0 - p_vec)
        fav_y = np.where(p_vec >= 0.5, y_vec, 1 - y_vec)
        cal_gap = (fav_y.mean() - fav_p.mean()) * 100

        print(f"{lam:>6.1f} | {rmse:>7.4f} | {brier:>7.4f} | {ll:>7.4f} | {cal_gap:>+10.2f}%")

if __name__ == "__main__":
    run_test_1_and_2()
    run_test_3()
    sweep_ridge_lambda()
