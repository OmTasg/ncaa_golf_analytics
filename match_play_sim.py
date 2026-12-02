import math
import pandas as pd
from pathlib import Path

DATA_DIR = Path(__file__).parent / "data_csv"


def normal_cdf(z):
    """Standard normal CDF without external dependencies."""
    return 0.5 * (1.0 + math.erf(z / math.sqrt(2.0)))


def h2h_win_prob(alpha_gt, sigma_gt, alpha_opp, sigma_opp):
    """Probability that GT player beats Opponent player in 18-hole match play."""
    z = (alpha_opp - alpha_gt) / math.sqrt(sigma_gt**2 + sigma_opp**2)
    return normal_cdf(z)


def exact_team_win_prob(match_probs):
    """Exact probability of winning at least 3 of 5 independent matches."""
    # dp[k] = probability of winning exactly k matches so far
    dp = [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]
    for p in match_probs:
        next_dp = [0.0] * 6
        for k in range(5):
            next_dp[k] += dp[k] * (1.0 - p)
            next_dp[k + 1] += dp[k] * p
        dp = next_dp
    return dp[3] + dp[4] + dp[5]


def get_top5_lineup(ratings, school_query, min_rounds=12):
    """Pulls the top 5 players for a school (prefers min_rounds, falls back if fewer than 5)."""
    school_df = ratings[
        ratings["school_name"].str.contains(school_query, case=False, na=False)
    ].copy()

    if school_df.empty:
        return None, None

    # Pick the most common matching school name if multiple match
    exact_school = school_df["school_name"].value_counts().index[0]
    school_df = school_df[school_df["school_name"] == exact_school]

    qualified = school_df[school_df["rounds_played"] >= min_rounds].sort_values("skill_alpha")
    if len(qualified) >= 5:
        lineup = qualified.head(5).reset_index(drop=True)
    else:
        lineup = school_df.sort_values("skill_alpha").head(5).reset_index(drop=True)

    return exact_school, lineup


def solve_scurve(gt_avail, opp_avail, leader, prob_matrix, locked_probs):
    """
    Exact minimax solver for the NCAA S-curve match-play draft.
    - leader: 'GT' or 'OPP' (who puts up the first player for the current match)
    - Returns the exact GT team win probability under optimal play by both coaches.
    """
    # Base case: 1 player left on each side -> Match 5 is automatic
    if len(gt_avail) == 1:
        g = next(iter(gt_avail))
        o = next(iter(opp_avail))
        return exact_team_win_prob(locked_probs + (prob_matrix[g][o],))

    next_leader = "OPP" if leader == "GT" else "GT"

    if leader == "GT":
        # GT leads: GT maximizes, then OPP minimizes in response
        best_gt_val = -1.0
        for g in gt_avail:
            worst_opp_val = 2.0
            for o in opp_avail:
                val = solve_scurve(
                    gt_avail - {g},
                    opp_avail - {o},
                    next_leader,
                    prob_matrix,
                    locked_probs + (prob_matrix[g][o],),
                )
                if val < worst_opp_val:
                    worst_opp_val = val
            if worst_opp_val > best_gt_val:
                best_gt_val = worst_opp_val
        return best_gt_val
    else:
        # OPP leads: OPP minimizes, then GT maximizes in response
        worst_opp_val = 2.0
        for o in opp_avail:
            best_gt_val = -1.0
            for g in gt_avail:
                val = solve_scurve(
                    gt_avail - {g},
                    opp_avail - {o},
                    next_leader,
                    prob_matrix,
                    locked_probs + (prob_matrix[g][o],),
                )
                if val > best_gt_val:
                    best_gt_val = val
            if best_gt_val < worst_opp_val:
                worst_opp_val = best_gt_val
        return worst_opp_val


def rank_gt_lead_options(gt_avail, opp_avail, prob_matrix, locked_probs):
    """Ranks every remaining GT player when GT must put a player up first."""
    results = []
    for g in sorted(gt_avail):
        worst_opp_val = 2.0
        best_opp_counter = None
        for o in opp_avail:
            val = solve_scurve(
                gt_avail - {g},
                opp_avail - {o},
                "OPP",
                prob_matrix,
                locked_probs + (prob_matrix[g][o],),
            )
            if val < worst_opp_val:
                worst_opp_val = val
                best_opp_counter = o
        results.append((g, worst_opp_val, best_opp_counter))
    results.sort(key=lambda x: x[1], reverse=True)
    return results


def rank_gt_counter_options(opp_pick, gt_avail, opp_avail, prob_matrix, locked_probs):
    """Ranks every remaining GT player when countering an opponent's pick."""
    results = []
    for g in sorted(gt_avail):
        match_p = prob_matrix[g][opp_pick]
        team_p = solve_scurve(
            gt_avail - {g},
            opp_avail - {opp_pick},
            "GT",
            prob_matrix,
            locked_probs + (match_p,),
        )
        results.append((g, match_p, team_p))
    results.sort(key=lambda x: x[2], reverse=True)
    return results


def prompt_player_choice(label, avail_indices, lineup_df):
    """Prompts user to pick a valid player index from the remaining pool."""
    while True:
        print(f"\nAvailable {label} players:")
        for idx in sorted(avail_indices):
            row = lineup_df.iloc[idx]
            print(f"  [{idx + 1}] {row['player_name']} (alpha={row['skill_alpha']:+.2f}, sigma={row['volatility_sigma']:.2f})")
        choice = input(f"Select {label} player number: ").strip()
        if choice.isdigit() and (int(choice) - 1) in avail_indices:
            return int(choice) - 1
        print("Invalid selection. Enter one of the bracketed numbers.")


def run_simulator():
    ratings = pd.read_csv(DATA_DIR / "player_ratings.csv")

    gt_name, gt_lineup = get_top5_lineup(ratings, "Georgia Tech")
    opp_query = input("Enter opponent school name (e.g., Auburn, Virginia, Texas): ").strip()
    opp_name, opp_lineup = get_top5_lineup(ratings, opp_query)

    if opp_lineup is None or len(opp_lineup) < 5:
        print(f"Could not find a 5-man lineup for '{opp_query}'.")
        return

    # Build 5x5 Head-to-Head Win Probability Matrix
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

    # Display 5x5 Matrix
    print(f"\n=== 5x5 HEAD-TO-HEAD WIN PROBABILITY MATRIX ({gt_name} vs. {opp_name}) ===")
    matrix_df = pd.DataFrame(
        [[f"{p * 100:.1f}%" for p in row] for row in prob_matrix],
        index=[f"{i+1}. {r['player_name']}" for i, r in gt_lineup.iterrows()],
        columns=[f"{j+1}. {r['player_name'].split()[-1]}" for j, r in opp_lineup.iterrows()],
    )
    print(matrix_df.to_string())

    # Pre-Draft Minimax: Pick First vs. Defer
    all_idx = frozenset(range(5))
    p_gt_first = solve_scurve(all_idx, all_idx, "GT", prob_matrix, ())
    p_gt_defer = solve_scurve(all_idx, all_idx, "OPP", prob_matrix, ())

    print("\n=== PRE-DRAFT S-CURVE STRATEGY ===")
    print(f"If {gt_name} picks FIRST: {p_gt_first * 100:.2f}% team win probability")
    print(f"If {gt_name} DEFERS:      {p_gt_defer * 100:.2f}% team win probability")
    rec = "PICK FIRST" if p_gt_first >= p_gt_defer else "DEFER"
    print(f"-> Recommendation (if higher seed): {rec}")

    # Interactive Live S-Curve Draft
    first_input = input(f"\nWho puts up Match 1 first? (GT / OPP): ").strip().upper()
    leader = "GT" if first_input == "GT" else "OPP"

    gt_avail = set(range(5))
    opp_avail = set(range(5))
    locked_matches = []
    locked_probs = ()

    for match_num in range(1, 5):
        print(f"\n{'=' * 55}\nMATCH {match_num} — {'GEORGIA TECH' if leader == 'GT' else opp_name.upper()} LEADS\n{'=' * 55}")

        if leader == "GT":
            options = rank_gt_lead_options(frozenset(gt_avail), frozenset(opp_avail), prob_matrix, locked_probs)
            best_p = options[0][1]
            print("\nOptimal GT Lead Options (assuming opponent counters optimally):")
            for rank, (g, team_p, exp_opp) in enumerate(options, 1):
                g_name = gt_lineup.iloc[g]["player_name"]
                o_name = opp_lineup.iloc[exp_opp]["player_name"]
                delta = (team_p - best_p) * 100
                print(
                    f"  {rank}. [{g + 1}] {g_name:<20} | Team Win%: {team_p * 100:5.2f}% "
                    f"({delta:+.2f}%) | Expected Counter: {o_name}"
                )

            g_pick = prompt_player_choice("GT", gt_avail, gt_lineup)
            o_pick = prompt_player_choice(opp_name, opp_avail, opp_lineup)
        else:
            o_pick = prompt_player_choice(opp_name, opp_avail, opp_lineup)
            o_name = opp_lineup.iloc[o_pick]["player_name"]

            options = rank_gt_counter_options(o_pick, frozenset(gt_avail), frozenset(opp_avail), prob_matrix, locked_probs)
            best_p = options[0][2]
            print(f"\nOptimal GT Counter Options vs. {o_name}:")
            for rank, (g, match_p, team_p) in enumerate(options, 1):
                g_name = gt_lineup.iloc[g]["player_name"]
                delta = (team_p - best_p) * 100
                print(
                    f"  {rank}. [{g + 1}] {g_name:<20} | Match Win%: {match_p * 100:5.1f}% | "
                    f"Team Win%: {team_p * 100:5.2f}% ({delta:+.2f}%)"
                )

            g_pick = prompt_player_choice("GT", gt_avail, gt_lineup)

        m_prob = prob_matrix[g_pick][o_pick]
        locked_matches.append((g_pick, o_pick, m_prob))
        locked_probs = locked_probs + (m_prob,)
        gt_avail.remove(g_pick)
        opp_avail.remove(o_pick)
        leader = "OPP" if leader == "GT" else "GT"

    # Match 5 is automatic
    g_last = next(iter(gt_avail))
    o_last = next(iter(opp_avail))
    m_last_prob = prob_matrix[g_last][o_last]
    locked_matches.append((g_last, o_last, m_last_prob))
    locked_probs = locked_probs + (m_last_prob,)

    final_team_p = exact_team_win_prob(locked_probs)

    print(f"\n{'=' * 55}\nFINAL 5-MATCH CARD ({gt_name} vs. {opp_name})\n{'=' * 55}")
    for i, (g, o, p) in enumerate(locked_matches, 1):
        print(
            f"Match {i}: {gt_lineup.iloc[g]['player_name']:<20} vs. "
            f"{opp_lineup.iloc[o]['player_name']:<20} | GT Win%: {p * 100:5.1f}%"
        )
    print(f"\nEXACT {gt_name.upper()} TEAM WIN PROBABILITY: {final_team_p * 100:.2f}%")


if __name__ == "__main__":
    run_simulator()