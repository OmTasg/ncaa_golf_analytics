import numpy as np
import pandas as pd
from pathlib import Path
from scipy.sparse import hstack
from sklearn.linear_model import Ridge
from sklearn.preprocessing import OneHotEncoder

DATA_DIR = Path(__file__).parent / "data_csv"

# Model hyperparameters
RIDGE_LAMBDA = 4.0   # Regularization strength for skill (alpha_i) & round difficulty (beta_tr)
VOL_PRIOR_K = 12.0    # Shrinkage weight (in rounds) for player volatility (sigma_i)


def build_player_ratings():
    rounds_df = pd.read_csv(DATA_DIR / "round_scores.csv")
    players_df = pd.read_csv(DATA_DIR / "players.csv")

    # 1. Keep only completed rounds with valid numeric to_par scores
    df = rounds_df[rounds_df["status"] == "COMPLETED"].copy()
    df["to_par"] = pd.to_numeric(df["to_par"], errors="coerce")
    df = df.dropna(subset=["to_par", "player_id", "tournament_id", "round_num"])

    # Unique key for every (tournament, round) pair
    df["round_key"] = df["tournament_id"].astype(str) + "_R" + df["round_num"].astype(int).astype(str)

    print(f"Fitting model on {len(df):,} completed rounds across "
          f"{df['player_id'].nunique():,} players and {df['round_key'].nunique():,} tournament-rounds...")

    # 2. Build sparse design matrix X = [Player indicators | Round indicators]
    player_enc = OneHotEncoder(sparse_output=True)
    round_enc = OneHotEncoder(sparse_output=True)

    X_players = player_enc.fit_transform(df[["player_id"]])
    X_rounds = round_enc.fit_transform(df[["round_key"]])
    X = hstack([X_players, X_rounds]).tocsr()
    y = df["to_par"].values

    # 3. Fit Ridge Regression: to_par = mu + alpha_i + beta_tr + eps
    model = Ridge(alpha=RIDGE_LAMBDA, fit_intercept=True, solver="lsqr")
    model.fit(X, y)

    mu = model.intercept_
    n_players = X_players.shape[1]
    player_alphas = model.coef_[:n_players]

    # Map alpha_i back to player_id
    alpha_map = pd.DataFrame({
        "player_id": player_enc.categories_[0],
        "skill_alpha": player_alphas,
    })

    # 4. Compute residuals and shrunk volatility (sigma_i)
    df["predicted"] = model.predict(X)
    df["resid"] = df["to_par"] - df["predicted"]
    df["resid_sq"] = df["resid"] ** 2

    global_var = df["resid"].var(ddof=1)
    global_sigma = np.sqrt(global_var)

    player_stats = (
        df.groupby("player_id", as_index=False)
        .agg(
            rounds_played=("to_par", "count"),
            raw_avg_to_par=("to_par", "mean"),
            sum_sq_resid=("resid_sq", "sum"),
        )
    )

    # Empirical Bayes shrinkage: pulls low-round players toward global_sigma
    player_stats["volatility_sigma"] = np.sqrt(
        (player_stats["sum_sq_resid"] + VOL_PRIOR_K * global_var)
        / (player_stats["rounds_played"] + VOL_PRIOR_K)
    )

    # 5. Merge with players.csv metadata and rank
    ratings = (
        players_df.merge(player_stats, on="player_id", how="inner")
        .merge(alpha_map, on="player_id", how="inner")
    )

    ratings = ratings.sort_values("skill_alpha", ascending=True).reset_index(drop=True)
    ratings["model_rank"] = ratings.index + 1

    # Round numeric columns for clean output
    for col in ["raw_avg_to_par", "skill_alpha", "volatility_sigma"]:
        ratings[col] = ratings[col].round(3)

    output_cols = [
        "model_rank",
        "player_id",
        "player_name",
        "school_name",
        "clippd_rank",
        "rounds_played",
        "raw_avg_to_par",
        "skill_alpha",
        "volatility_sigma",
    ]
    ratings = ratings[[c for c in output_cols if c in ratings.columns]]

    out_path = DATA_DIR / "player_ratings.csv"
    ratings.to_csv(out_path, index=False)

    # 6. Print quick validation summary
    print(f"\nGlobal Baseline (mu):     {mu:+.3f} to par")
    print(f"Global Volatility (sigma): {global_sigma:.3f} strokes/round")
    print(f"Saved {len(ratings):,} player ratings to {out_path}\n")

    print("=== TOP 15 D-I MEN'S PLAYERS (BY COURSE-ADJUSTED SKILL) ===")
    print(ratings.head(15).to_string(index=False))

    gt = ratings[ratings["school_name"].str.contains("Georgia Tech", case=False, na=False)]
    if not gt.empty:
        print("\n=== GEORGIA TECH ROSTER ===")
        print(gt.to_string(index=False))


if __name__ == "__main__":
    build_player_ratings()