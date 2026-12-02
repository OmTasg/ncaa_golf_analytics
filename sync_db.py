import pandas as pd
from pathlib import Path

DATA_DIR = Path(__file__).parent / "data_csv"


def build_clean_tables():
    """Splits raw scraped staging CSVs into 4 normalized, deduplicated relational CSVs."""
    rounds_file = DATA_DIR / "clippd_scraped_rounds.csv"
    teams_file = DATA_DIR / "clippd_scraped_team_results.csv"

    if not rounds_file.exists():
        print("No staging file found to normalize.")
        return

    df_all = pd.read_csv(rounds_file)

    # 1. Tournaments Table
    df_tourneys = (
        df_all[["tournament_id", "tournament_name", "date_info"]]
        .drop_duplicates(subset=["tournament_id"], keep="first")
    )

    # 2. Players Table
    df_players = (
        df_all[["player_name", "school_name", "clippd_rank"]]
        .sort_values("clippd_rank")
        .drop_duplicates(subset=["player_name", "school_name"], keep="first")
        .copy()
    )
    df_players["player_id"] = [f"P_CL_{i:04d}" for i in range(1, len(df_players) + 1)]
    df_players = df_players[["player_id", "player_name", "school_name", "clippd_rank"]]

    # 3. Round Scores Table
    df_scores = df_all.merge(
        df_players[["player_id", "player_name", "school_name"]],
        on=["player_name", "school_name"],
        how="left",
        validate="many_to_one",
    )[
        [
            "tournament_id",
            "player_id",
            "round_num",
            "to_par",
            "is_individual",
            "status",
            "tourney_finish",
            "thru",
            "pts",
        ]
    ].drop_duplicates(subset=["tournament_id", "player_id", "round_num"], keep="last")

    # Save clean relational CSVs
    df_tourneys.to_csv(DATA_DIR / "tournaments.csv", index=False)
    df_players.to_csv(DATA_DIR / "players.csv", index=False)
    df_scores.to_csv(DATA_DIR / "round_scores.csv", index=False)

    # 4. Team Results Table
    df_teams = pd.DataFrame()
    if teams_file.exists():
        df_teams = pd.read_csv(teams_file).drop_duplicates(
            subset=["tournament_id", "school_name", "round_num"], keep="last"
        )
        df_teams.to_csv(DATA_DIR / "team_results.csv", index=False)

    print(
        f"Built clean CSVs in {DATA_DIR.name}/: {len(df_tourneys)} tournaments, "
        f"{len(df_players)} players, {len(df_scores)} player-rounds, "
        f"{len(df_teams)} team-rounds."
    )


if __name__ == "__main__":
    build_clean_tables()