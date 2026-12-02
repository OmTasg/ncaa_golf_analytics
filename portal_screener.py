import pandas as pd
from pathlib import Path

DATA_DIR = Path(__file__).parent / "data_csv"

# Filter settings
MIN_ROUNDS = 15       # Minimum completed rounds to avoid small-sample flukes
TOP_N_DISPLAY = 25    # Number of top targets to print in terminal

# Power-4 schools (2026-27 alignment, including common Clippd naming variants)
POWER_4_SCHOOLS = {
    # ACC
    "Boston College", "California", "Cal", "Clemson", "Duke", "Florida State",
    "Georgia Tech", "Louisville", "Miami", "North Carolina", "NC State",
    "North Carolina State", "Notre Dame", "Pittsburgh", "SMU",
    "Southern Methodist", "Stanford", "Syracuse", "Virginia", "Virginia Tech",
    "Wake Forest",
    # SEC
    "Alabama", "Arkansas", "Auburn", "Florida", "Georgia", "Kentucky", "LSU",
    "Louisiana State", "Mississippi", "Ole Miss", "Mississippi State",
    "Missouri", "Oklahoma", "South Carolina", "Tennessee", "Texas",
    "Texas A&M", "Vanderbilt",
    # Big Ten
    "Illinois", "Indiana", "Iowa", "Maryland", "Michigan", "Michigan State",
    "Minnesota", "Nebraska", "Northwestern", "Ohio State", "Oregon",
    "Penn State", "Purdue", "Rutgers", "UCLA", "USC", "Southern California",
    "Washington", "Wisconsin",
    # Big 12
    "Arizona", "Arizona State", "Baylor", "BYU", "Brigham Young", "Cincinnati",
    "Colorado", "Houston", "Iowa State", "Kansas", "Kansas State",
    "Oklahoma State", "TCU", "Texas Christian", "Texas Tech", "UCF",
    "Central Florida", "Utah", "West Virginia",
}


def classify_profile(sigma):
    """Tags each player's round-to-round variance profile for roster construction."""
    if sigma < 2.85:
        return "Steady Anchor"
    if sigma <= 3.25:
        return "Balanced"
    return "High-Upside"


def run_portal_screener():
    ratings = pd.read_csv(DATA_DIR / "player_ratings.csv")

    # 1. Benchmark against Georgia Tech's current Top 5 (min 12 rounds)
    gt = ratings[
        ratings["school_name"].str.contains("Georgia Tech", case=False, na=False)
        & (ratings["rounds_played"] >= 12)
    ].sort_values("skill_alpha")

    gt_4th = gt.iloc[3]["skill_alpha"] if len(gt) >= 4 else -2.0
    gt_5th = gt.iloc[4]["skill_alpha"] if len(gt) >= 5 else -0.8

    print("=== GEORGIA TECH BENCHMARK ===")
    print(f"GT #4 Starter Alpha: {gt_4th:+.3f} | GT #5 Starter Alpha: {gt_5th:+.3f}\n")

    # 2. Filter to non-Power-4 players with sufficient sample size
    p4_lower = {s.lower() for s in POWER_4_SCHOOLS}
    is_p4 = ratings["school_name"].fillna("").str.strip().str.lower().isin(p4_lower)

    targets = ratings[~is_p4 & (ratings["rounds_played"] >= MIN_ROUNDS)].copy()

    # 3. Add recruiting metrics
    targets["strokes_vs_gt5"] = (gt_5th - targets["skill_alpha"]).round(3)  # Positive = better than GT #5
    targets["strokes_vs_gt4"] = (gt_4th - targets["skill_alpha"]).round(3)  # Positive = better than GT #4
    targets["profile"] = targets["volatility_sigma"].apply(classify_profile)

    # Undervalued flag: model_rank beats clippd_rank by 25+ spots (or unranked on Clippd)
    targets["rank_edge"] = targets["clippd_rank"] - targets["model_rank"]

    targets = targets.sort_values("skill_alpha", ascending=True).reset_index(drop=True)
    targets["portal_rank"] = targets.index + 1

    output_cols = [
        "portal_rank",
        "model_rank",
        "player_name",
        "school_name",
        "rounds_played",
        "skill_alpha",
        "volatility_sigma",
        "profile",
        "strokes_vs_gt5",
        "strokes_vs_gt4",
        "clippd_rank",
    ]
    targets = targets[output_cols]

    out_path = DATA_DIR / "portal_targets.csv"
    targets.to_csv(out_path, index=False)

    print(f"Saved {len(targets):,} non-Power-4 targets (min {MIN_ROUNDS} rounds) to {out_path}\n")

    print(f"=== TOP {TOP_N_DISPLAY} MID-MAJOR / NON-P4 TRANSFER TARGETS ===")
    print(targets.head(TOP_N_DISPLAY).to_string(index=False))

    # 4. Separate view: Steady Anchors who immediately upgrade GT's #4/#5 spot
    anchors = targets[
        (targets["profile"] == "Steady Anchor") & (targets["strokes_vs_gt5"] > 0)
    ].head(10)
    if not anchors.empty:
        print("\n=== TOP 10 'STEADY ANCHOR' TARGETS (LOW VARIANCE, UPGRADE OVER GT #5) ===")
        print(anchors.to_string(index=False))


if __name__ == "__main__":
    run_portal_screener()