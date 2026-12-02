import csv
import json
import math
import re
from collections import defaultdict
from datetime import datetime
from pathlib import Path

import numpy as np

ROOT_DIR = Path(__file__).parent
DATA_DIR = ROOT_DIR / "data_csv"
OUT_DIR = ROOT_DIR / "frontend" / "public" / "data"

RIDGE_LAMBDA = 4.0
VOL_PRIOR_K = 12.0

POWER_4_SCHOOLS = {
    "Boston College", "California", "Cal", "Clemson", "Duke", "Florida State",
    "Georgia Tech", "Louisville", "Miami", "North Carolina", "NC State",
    "North Carolina State", "Notre Dame", "Pittsburgh", "SMU",
    "Southern Methodist", "Stanford", "Syracuse", "Virginia", "Virginia Tech",
    "Wake Forest",
    "Alabama", "Arkansas", "Auburn", "Florida", "Georgia", "Kentucky", "LSU",
    "Louisiana State", "Mississippi", "Ole Miss", "Mississippi State",
    "Missouri", "Oklahoma", "South Carolina", "Tennessee", "Texas",
    "Texas A&M", "Vanderbilt",
    "Illinois", "Indiana", "Iowa", "Maryland", "Michigan", "Michigan State",
    "Minnesota", "Nebraska", "Northwestern", "Ohio State", "Oregon",
    "Penn State", "Purdue", "Rutgers", "UCLA", "USC", "Southern California",
    "Washington", "Wisconsin",
    "Arizona", "Arizona State", "Baylor", "BYU", "Brigham Young", "Cincinnati",
    "Colorado", "Houston", "Iowa State", "Kansas", "Kansas State",
    "Oklahoma State", "TCU", "Texas Christian", "Texas Tech", "UCF",
    "Central Florida", "Utah", "West Virginia",
}
P4_LOWER = {s.lower() for s in POWER_4_SCHOOLS}


def parse_start_date(date_str: str):
    if not date_str or not date_str.strip():
        return None
    ym = re.search(r"(202\d)", date_str)
    mm = re.search(r"([A-Za-z]{3,9})\.?\s+(\d{1,2})", date_str)
    if not (ym and mm):
        return None
    mon = mm.group(1)[:3].title()
    try:
        return datetime.strptime(f"{mon} {mm.group(2)} {ym.group(1)}", "%b %d %Y")
    except ValueError:
        return None


def to_float(val):
    if val is None or val == "":
        return None
    try:
        v = float(val)
        return None if math.isnan(v) else v
    except ValueError:
        return None


def to_int(val):
    v = to_float(val)
    return int(round(v)) if v is not None else None


def classify_profile(sigma: float) -> str:
    if sigma < 2.85:
        return "Steady Anchor"
    if sigma <= 3.25:
        return "Balanced"
    return "High-Upside"


def fit_ridge_cg(player_ids, round_keys, scores, lam=RIDGE_LAMBDA):
    """Fits Ridge regression y = mu + alpha_p + beta_r + eps using Conjugate Gradient."""
    p_idx = {}
    r_idx = {}
    p_arr = np.empty(len(scores), dtype=np.int32)
    r_arr = np.empty(len(scores), dtype=np.int32)

    for k, (pid, rk) in enumerate(zip(player_ids, round_keys)):
        if pid not in p_idx:
            p_idx[pid] = len(p_idx)
        if rk not in r_idx:
            r_idx[rk] = len(r_idx)
        p_arr[k] = p_idx[pid]
        r_arr[k] = r_idx[rk]

    y = np.asarray(scores, dtype=np.float64)
    n_p = len(p_idx)
    n_r = len(r_idx)

    # Center y so intercept matches Ridge(fit_intercept=True)
    y_mean = float(np.mean(y))
    y_c = y - y_mean
    p_counts = np.bincount(p_arr, minlength=n_p).astype(np.float64)
    r_counts = np.bincount(r_arr, minlength=n_r).astype(np.float64)
    p_mean_x = p_counts / len(y)
    r_mean_x = r_counts / len(y)

    def matvec(w):
        a = w[:n_p]
        b = w[n_p:]
        pred = a[p_arr] + b[r_arr]
        mean_pred = float(np.dot(p_mean_x, a) + np.dot(r_mean_x, b))
        out = np.empty_like(w)
        out[:n_p] = np.bincount(p_arr, weights=pred, minlength=n_p) - p_counts * mean_pred + lam * a
        out[n_p:] = np.bincount(r_arr, weights=pred, minlength=n_r) - r_counts * mean_pred + lam * b
        return out

    rhs = np.empty(n_p + n_r, dtype=np.float64)
    rhs[:n_p] = np.bincount(p_arr, weights=y_c, minlength=n_p)
    rhs[n_p:] = np.bincount(r_arr, weights=y_c, minlength=n_r)

    w = np.zeros_like(rhs)
    r = rhs - matvec(w)
    p = r.copy()
    rsold = float(np.dot(r, r))
    for _ in range(400):
        if rsold < 1e-12:
            break
        Ap = matvec(p)
        denom = float(np.dot(p, Ap))
        if denom <= 0:
            break
        step = rsold / denom
        w += step * p
        r -= step * Ap
        rsnew = float(np.dot(r, r))
        if math.sqrt(rsnew) < 1e-9:
            break
        p = r + (rsnew / rsold) * p
        rsold = rsnew

    a = w[:n_p]
    b = w[n_p:]
    mu = y_mean - float(np.dot(p_mean_x, a) + np.dot(r_mean_x, b))
    pred = mu + a[p_arr] + b[r_arr]
    resid = y - pred
    global_var = float(np.var(resid, ddof=1))

    sum_sq = np.bincount(p_arr, weights=resid ** 2, minlength=n_p)
    sum_y = np.bincount(p_arr, weights=y, minlength=n_p)
    cnt_y = p_counts

    inv_p = {idx: pid for pid, idx in p_idx.items()}
    inv_r = {idx: rk for rk, idx in r_idx.items()}

    player_stats = {}
    for idx in range(n_p):
        pid = inv_p[idx]
        n = int(cnt_y[idx])
        sigma = math.sqrt((float(sum_sq[idx]) + VOL_PRIOR_K * global_var) / (n + VOL_PRIOR_K))
        player_stats[pid] = {
            "alpha": float(a[idx]),
            "sigma": sigma,
            "raw_avg": float(sum_y[idx] / n),
            "rounds": n,
        }

    round_betas = {inv_r[idx]: float(b[idx]) for idx in range(n_r)}
    return mu, math.sqrt(global_var), player_stats, round_betas


def normal_cdf(z: float) -> float:
    return 0.5 * (1.0 + math.erf(z / math.sqrt(2.0)))


def h2h_win_prob(a1: float, s1: float, a2: float, s2: float) -> float:
    return normal_cdf((a2 - a1) / math.sqrt(s1 * s1 + s2 * s2))


def exact_team_win_prob(match_probs) -> float:
    dp = [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]
    for p in match_probs:
        nxt = [0.0] * 6
        for k in range(5):
            nxt[k] += dp[k] * (1.0 - p)
            nxt[k + 1] += dp[k] * p
        dp = nxt
    return dp[3] + dp[4] + dp[5]


def solve_scurve(gt_avail, opp_avail, leader, prob_matrix, locked_probs):
    if len(gt_avail) == 1:
        g = next(iter(gt_avail))
        o = next(iter(opp_avail))
        return exact_team_win_prob(locked_probs + (prob_matrix[g][o],))
    next_leader = "OPP" if leader == "GT" else "GT"
    if leader == "GT":
        best_gt = -1.0
        for g in gt_avail:
            worst_opp = 2.0
            for o in opp_avail:
                val = solve_scurve(gt_avail - {g}, opp_avail - {o}, next_leader, prob_matrix, locked_probs + (prob_matrix[g][o],))
                if val < worst_opp:
                    worst_opp = val
            if worst_opp > best_gt:
                best_gt = worst_opp
        return best_gt
    else:
        worst_opp = 2.0
        for o in opp_avail:
            best_gt = -1.0
            for g in gt_avail:
                val = solve_scurve(gt_avail - {g}, opp_avail - {o}, next_leader, prob_matrix, locked_probs + (prob_matrix[g][o],))
                if val > best_gt:
                    best_gt = val
            if best_gt < worst_opp:
                worst_opp = best_gt
        return worst_opp


def compute_validation(completed_rounds, tourney_dates, ratings_list):
    cutoff = datetime(2026, 8, 1)
    train_rows, test_rows = [], []
    for r in completed_rounds:
        dt = tourney_dates.get(r["tournament_id"])
        if dt is None:
            continue
        rk = f"{r['tournament_id']}_R{r['round_num']}"
        item = (r["player_id"], rk, r["to_par"])
        if dt < cutoff:
            train_rows.append(item)
        else:
            test_rows.append(item)

    tr_pids = [x[0] for x in train_rows]
    tr_rks = [x[1] for x in train_rows]
    tr_y = [x[2] for x in train_rows]

    def eval_lambda(lam: float):
        _, _, p_stats, _ = fit_ridge_cg(tr_pids, tr_rks, tr_y, lam=lam)
        by_rk = defaultdict(list)
        for pid, rk, tp in test_rows:
            if pid in p_stats:
                st = p_stats[pid]
                by_rk[rk].append((tp, st["alpha"], st["sigma"], st["raw_avg"]))

        eval_count = 0
        sq_ridge, sq_raw = 0.0, 0.0
        abs_ridge, abs_raw = 0.0, 0.0
        all_p, all_y = [], []

        for rk, rows in by_rk.items():
            n = len(rows)
            if n == 0:
                continue
            mean_tp = sum(x[0] for x in rows) / n
            mean_a = sum(x[1] for x in rows) / n
            mean_raw = sum(x[3] for x in rows) / n
            for tp, a, _, raw in rows:
                act_rel = tp - mean_tp
                r_rel = a - mean_a
                raw_rel = raw - mean_raw
                sq_ridge += (act_rel - r_rel) ** 2
                sq_raw += (act_rel - raw_rel) ** 2
                abs_ridge += abs(act_rel - r_rel)
                abs_raw += abs(act_rel - raw_rel)
                eval_count += 1

            if n >= 2:
                s_arr = np.array([x[0] for x in rows])
                a_arr = np.array([x[1] for x in rows])
                sig_arr = np.array([x[2] for x in rows])
                i_idx, j_idx = np.triu_indices(n, k=1)
                mask = s_arr[i_idx] != s_arr[j_idx]
                i_idx, j_idx = i_idx[mask], j_idx[mask]
                if len(i_idx) > 0:
                    z = (a_arr[j_idx] - a_arr[i_idx]) / np.sqrt(sig_arr[i_idx] ** 2 + sig_arr[j_idx] ** 2)
                    probs = 0.5 * (1.0 + np.vectorize(math.erf)(z / math.sqrt(2.0)))
                    outs = (s_arr[i_idx] < s_arr[j_idx]).astype(np.float64)
                    all_p.append(probs)
                    all_y.append(outs)

        p_vec = np.concatenate(all_p)
        y_vec = np.concatenate(all_y)
        p_clip = np.clip(p_vec, 1e-6, 1.0 - 1e-6)
        brier = float(np.mean((y_vec - p_vec) ** 2))
        log_loss = float(-np.mean(y_vec * np.log(p_clip) + (1.0 - y_vec) * np.log(1.0 - p_clip)))

        fav_p = np.where(p_vec >= 0.5, p_vec, 1.0 - p_vec)
        fav_y = np.where(p_vec >= 0.5, y_vec, 1.0 - y_vec)
        cal_gap = float((np.mean(fav_y) - np.mean(fav_p)) * 100.0)

        return {
            "lambda": lam,
            "train_rounds": len(train_rows),
            "test_rounds": len(test_rows),
            "eval_rounds": eval_count,
            "ridge_rmse": round(math.sqrt(sq_ridge / eval_count), 4),
            "raw_rmse": round(math.sqrt(sq_raw / eval_count), 4),
            "ridge_mae": round(abs_ridge / eval_count, 4),
            "raw_mae": round(abs_raw / eval_count, 4),
            "rmse_improvement": round(math.sqrt(sq_raw / eval_count) - math.sqrt(sq_ridge / eval_count), 4),
            "matchups": int(len(p_vec)),
            "brier": round(brier, 4),
            "log_loss": round(log_loss, 4),
            "fav_win_rate": round(float(np.mean(fav_y) * 100.0), 2),
            "avg_cal_gap": round(cal_gap, 2),
            "fav_p": fav_p,
            "fav_y": fav_y,
        }

    sweep_results = []
    main_res = None
    for lam in (1.0, 2.0, 4.0, 6.0, 8.0, 10.0):
        res = eval_lambda(lam)
        if lam == 4.0:
            main_res = res
        sweep_results.append({
            "lambda": lam,
            "rmse": res["ridge_rmse"],
            "brier": res["brier"],
            "log_loss": res["log_loss"],
            "avg_cal_gap": res["avg_cal_gap"],
        })

    # Calibration buckets for lambda=4.0
    bins = [(0.50, 0.55, "50-55%"), (0.55, 0.60, "55-60%"), (0.60, 0.65, "60-65%"),
            (0.65, 0.70, "65-70%"), (0.70, 0.75, "70-75%"), (0.75, 1.01, "75%+")]
    cal_buckets = []
    fp, fy = main_res["fav_p"], main_res["fav_y"]
    for lo, hi, label in bins:
        mask = (fp >= lo) & (fp < hi)
        cnt = int(np.sum(mask))
        if cnt == 0:
            continue
        pred_avg = float(np.mean(fp[mask]) * 100.0)
        act_avg = float(np.mean(fy[mask]) * 100.0)
        cal_buckets.append({
            "bucket": label,
            "matchups": cnt,
            "pred_avg": round(pred_avg, 2),
            "actual": round(act_avg, 2),
            "gap": round(act_avg - pred_avg, 2),
        })

    # Test 3: S-curve edge vs Top 15
    by_school = defaultdict(list)
    for p in ratings_list:
        if p["rounds_played"] >= 12:
            by_school[p["school_name"]].append(p)

    team_strengths = []
    for school, plist in by_school.items():
        if len(plist) >= 5:
            top5 = sorted(plist, key=lambda x: x["skill_alpha"])[:5]
            avg_a = sum(x["skill_alpha"] for x in top5) / 5.0
            team_strengths.append((avg_a, school, top5))
    team_strengths.sort(key=lambda x: x[0])

    gt_top5 = next((top5 for _, s, top5 in team_strengths if "georgia tech" in s.lower()), None)
    opponents = [(s, top5) for _, s, top5 in team_strengths if "georgia tech" not in s.lower()][:15]
    all_idx = frozenset(range(5))
    scurve_rows = []
    for opp_name, opp_top5 in opponents:
        pm = [
            [
                h2h_win_prob(
                    gt_top5[i]["skill_alpha"], gt_top5[i]["volatility_sigma"],
                    opp_top5[j]["skill_alpha"], opp_top5[j]["volatility_sigma"]
                )
                for j in range(5)
            ]
            for i in range(5)
        ]
        naive_p = exact_team_win_prob([pm[i][i] for i in range(5)])
        first_p = solve_scurve(all_idx, all_idx, "GT", pm, ())
        defer_p = solve_scurve(all_idx, all_idx, "OPP", pm, ())
        best_p = max(first_p, defer_p)
        scurve_rows.append({
            "opponent": opp_name,
            "naive_pct": round(naive_p * 100.0, 2),
            "first_pct": round(first_p * 100.0, 2),
            "defer_pct": round(defer_p * 100.0, 2),
            "best_edge": round((best_p - naive_p) * 100.0, 2),
            "rec": "1ST" if first_p >= defer_p else "DEFER",
        })

    del main_res["fav_p"]
    del main_res["fav_y"]

    return {
        "temporal_and_h2h": main_res,
        "calibration_buckets": cal_buckets,
        "lambda_sweep": sweep_results,
        "scurve_top15": scurve_rows,
        "avg_scurve_edge": round(sum(r["best_edge"] for r in scurve_rows) / len(scurve_rows), 2) if scurve_rows else 0.0,
    }


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    (OUT_DIR / "tournaments").mkdir(exist_ok=True)
    (OUT_DIR / "players_rounds").mkdir(exist_ok=True)

    # 1. Load player_ratings.csv
    ratings = []
    player_meta = {}
    with (DATA_DIR / "player_ratings.csv").open(encoding="utf-8") as f:
        for r in csv.DictReader(f):
            school = r["school_name"].strip()
            sigma = float(r["volatility_sigma"])
            item = {
                "model_rank": int(r["model_rank"]),
                "player_id": r["player_id"],
                "player_name": r["player_name"],
                "school_name": school,
                "clippd_rank": to_int(r["clippd_rank"]),
                "rounds_played": int(r["rounds_played"]),
                "raw_avg_to_par": float(r["raw_avg_to_par"]),
                "skill_alpha": float(r["skill_alpha"]),
                "volatility_sigma": sigma,
                "profile": classify_profile(sigma),
                "is_p4": school.lower() in P4_LOWER,
            }
            ratings.append(item)
            player_meta[item["player_id"]] = item

    # 2. Load portal_targets.csv
    portal_targets = []
    with (DATA_DIR / "portal_targets.csv").open(encoding="utf-8") as f:
        for r in csv.DictReader(f):
            clippd_r = to_int(r["clippd_rank"])
            model_r = int(r["model_rank"])
            portal_targets.append({
                "portal_rank": int(r["portal_rank"]),
                "model_rank": model_r,
                "player_name": r["player_name"],
                "school_name": r["school_name"],
                "rounds_played": int(r["rounds_played"]),
                "skill_alpha": float(r["skill_alpha"]),
                "volatility_sigma": float(r["volatility_sigma"]),
                "profile": r["profile"],
                "strokes_vs_gt5": float(r["strokes_vs_gt5"]),
                "strokes_vs_gt4": float(r["strokes_vs_gt4"]),
                "clippd_rank": clippd_r,
                "rank_edge": (clippd_r - model_r) if clippd_r is not None else None,
            })

    # 3. Load tournaments.csv
    tournaments_map = {}
    tourney_dates = {}
    with (DATA_DIR / "tournaments.csv").open(encoding="utf-8") as f:
        for r in csv.DictReader(f):
            tid = r["tournament_id"]
            dt = parse_start_date(r["date_info"])
            tourney_dates[tid] = dt
            tournaments_map[tid] = {
                "tournament_id": tid,
                "tournament_name": r["tournament_name"],
                "date_info": r["date_info"],
                "start_date": dt.strftime("%Y-%m-%d") if dt else None,
            }

    # 4. Load round_scores.csv (all statuses for tourney detail, completed for Ridge)
    completed_rounds = []
    all_rounds_by_tid = defaultdict(list)
    rounds_by_pid = defaultdict(list)
    status_counts = defaultdict(int)

    with (DATA_DIR / "round_scores.csv").open(encoding="utf-8") as f:
        for r in csv.DictReader(f):
            status = r["status"]
            status_counts[status] += 1
            tid = r["tournament_id"]
            pid = r["player_id"]
            rnum = to_int(r["round_num"])
            tp = to_float(r["to_par"])
            entry = {
                "tournament_id": tid,
                "player_id": pid,
                "round_num": rnum,
                "to_par": tp,
                "is_individual": str(r["is_individual"]).lower() == "true",
                "status": status,
                "tourney_finish": r["tourney_finish"],
                "thru": r["thru"],
                "pts": to_float(r["pts"]),
            }
            all_rounds_by_tid[tid].append(entry)
            t_info = tournaments_map.get(tid, {})
            rounds_by_pid[pid].append({
                **entry,
                "tournament_name": t_info.get("tournament_name", tid),
                "date_info": t_info.get("date_info", ""),
                "start_date": t_info.get("start_date"),
            })
            if status == "COMPLETED" and tp is not None and rnum is not None:
                completed_rounds.append({
                    "tournament_id": tid,
                    "player_id": pid,
                    "round_num": rnum,
                    "to_par": tp,
                })

    # 5. Fit full Ridge to get global mu, global sigma, and round_difficulty beta_{t,r}
    full_pids = [r["player_id"] for r in completed_rounds]
    full_rks = [f"{r['tournament_id']}_R{r['round_num']}" for r in completed_rounds]
    full_y = [r["to_par"] for r in completed_rounds]
    mu_full, global_sigma_full, _, round_betas = fit_ridge_cg(full_pids, full_rks, full_y, lam=RIDGE_LAMBDA)

    # 6. Load team_results.csv
    team_results_by_tid = defaultdict(list)
    gt_tourneys = defaultdict(list)
    team_round_count = 0
    with (DATA_DIR / "team_results.csv").open(encoding="utf-8") as f:
        for r in csv.DictReader(f):
            team_round_count += 1
            tid = r["tournament_id"]
            item = {
                "tournament_id": tid,
                "school_name": r["school_name"],
                "team_rank": to_int(r["team_rank"]),
                "team_finish": r["team_finish"],
                "total_to_par": to_float(r["total_to_par"]),
                "round_num": to_int(r["round_num"]),
                "round_to_par": to_float(r["round_to_par"]),
                "thru": r["thru"],
                "pts": to_float(r["pts"]),
            }
            team_results_by_tid[tid].append(item)
            if "georgia tech" in r["school_name"].lower():
                gt_tourneys[tid].append(item)

    # 7. Build tournaments summary + round difficulty summary
    tournaments_summary = []
    round_difficulty_list = []
    for tid, t_meta in tournaments_map.items():
        t_rounds = [x for x in all_rounds_by_tid[tid] if x["status"] == "COMPLETED" and x["to_par"] is not None]
        t_teams = team_results_by_tid[tid]
        unique_players = {x["player_id"] for x in t_rounds}
        unique_schools = {x["school_name"] for x in t_teams}
        round_nums = sorted({x["round_num"] for x in t_rounds if x["round_num"] is not None})

        # Compute field strength (mean skill_alpha of participants) & avg beta
        alphas = [player_meta[pid]["skill_alpha"] for pid in unique_players if pid in player_meta]
        field_alpha = round(sum(alphas) / len(alphas), 3) if alphas else None
        betas = [round_betas[f"{tid}_R{rn}"] for rn in round_nums if f"{tid}_R{rn}" in round_betas]
        avg_beta = round(sum(betas) / len(betas), 3) if betas else None
        avg_to_par = round(sum(x["to_par"] for x in t_rounds) / len(t_rounds), 3) if t_rounds else None

        # Winner
        winner = None
        for tr in t_teams:
            if tr["team_finish"] in ("1", "T1"):
                winner = tr["school_name"]
                break

        gt_rows = gt_tourneys.get(tid, [])
        gt_finish = gt_rows[0]["team_finish"] if gt_rows else None
        gt_total = gt_rows[0]["total_to_par"] if gt_rows else None

        tournaments_summary.append({
            **t_meta,
            "players_count": len(unique_players),
            "teams_count": len(unique_schools),
            "rounds_count": len(round_nums),
            "completed_player_rounds": len(t_rounds),
            "avg_to_par": avg_to_par,
            "avg_difficulty_beta": avg_beta,
            "field_avg_alpha": field_alpha,
            "winner": winner,
            "gt_competed": len(gt_rows) > 0,
            "gt_finish": gt_finish,
            "gt_total_to_par": gt_total,
        })

        for rn in round_nums:
            rk = f"{tid}_R{rn}"
            r_obs = [x["to_par"] for x in t_rounds if x["round_num"] == rn]
            if not r_obs:
                continue
            round_difficulty_list.append({
                "round_key": rk,
                "tournament_id": tid,
                "tournament_name": t_meta["tournament_name"],
                "date_info": t_meta["date_info"],
                "start_date": t_meta["start_date"],
                "round_num": rn,
                "players": len(r_obs),
                "avg_to_par": round(sum(r_obs) / len(r_obs), 3),
                "difficulty_beta": round(round_betas.get(rk, 0.0), 3),
                "gt_competed": len(gt_rows) > 0,
            })

        # Write per-tournament detail JSON
        player_totals = defaultdict(lambda: {"rounds": {}, "meta": None})
        for x in all_rounds_by_tid[tid]:
            pid = x["player_id"]
            pm = player_meta.get(pid, {})
            rec = player_totals[pid]
            rec["meta"] = {
                "player_id": pid,
                "player_name": pm.get("player_name", pid),
                "school_name": pm.get("school_name", ""),
                "skill_alpha": pm.get("skill_alpha"),
                "clippd_rank": pm.get("clippd_rank"),
                "is_individual": x["is_individual"],
                "tourney_finish": x["tourney_finish"],
                "pts": x["pts"],
            }
            if x["round_num"] is not None:
                rec["rounds"][str(x["round_num"])] = {
                    "to_par": x["to_par"],
                    "status": x["status"],
                }

        player_board = []
        for pid, rec in player_totals.items():
            completed_vals = [v["to_par"] for v in rec["rounds"].values() if v["status"] == "COMPLETED" and v["to_par"] is not None]
            player_board.append({
                **rec["meta"],
                "rounds": rec["rounds"],
                "total_to_par": sum(completed_vals) if completed_vals else None,
            })

        team_totals = {}
        for tr in t_teams:
            s = tr["school_name"]
            if s not in team_totals:
                team_totals[s] = {
                    "school_name": s,
                    "team_rank": tr["team_rank"],
                    "team_finish": tr["team_finish"],
                    "total_to_par": tr["total_to_par"],
                    "pts": tr["pts"],
                    "rounds": {},
                }
            if tr["round_num"] is not None:
                team_totals[s]["rounds"][str(tr["round_num"])] = tr["round_to_par"]

        with (OUT_DIR / "tournaments" / f"{tid}.json").open("w", encoding="utf-8") as tf:
            json.dump({
                "tournament": t_meta,
                "round_betas": {str(rn): round(round_betas.get(f"{tid}_R{rn}", 0.0), 3) for rn in round_nums},
                "teams": list(team_totals.values()),
                "players": player_board,
            }, tf)

    # 8. Build GT tournament timeline
    gt_timeline = []
    for tid, t_rows in gt_tourneys.items():
        t_meta = tournaments_map[tid]
        t_rows_sorted = sorted(t_rows, key=lambda x: x["round_num"] or 0)
        gt_players_in_t = []
        by_pid = defaultdict(list)
        for x in all_rounds_by_tid[tid]:
            pm = player_meta.get(x["player_id"])
            if pm and "georgia tech" in pm["school_name"].lower():
                by_pid[x["player_id"]].append(x)
        for pid, plist in by_pid.items():
            pm = player_meta[pid]
            plist_sorted = sorted(plist, key=lambda x: x["round_num"] or 0)
            comp = [x["to_par"] for x in plist_sorted if x["status"] == "COMPLETED" and x["to_par"] is not None]
            gt_players_in_t.append({
                "player_id": pid,
                "player_name": pm["player_name"],
                "is_individual": plist_sorted[0]["is_individual"],
                "finish": plist_sorted[0]["tourney_finish"],
                "rounds": [{"round_num": x["round_num"], "to_par": x["to_par"], "status": x["status"]} for x in plist_sorted],
                "total_to_par": sum(comp) if comp else None,
            })
        gt_players_in_t.sort(key=lambda x: (x["total_to_par"] is None, x["total_to_par"] or 999))
        gt_timeline.append({
            **t_meta,
            "team_finish": t_rows_sorted[0]["team_finish"],
            "team_rank": t_rows_sorted[0]["team_rank"],
            "total_to_par": t_rows_sorted[0]["total_to_par"],
            "pts": t_rows_sorted[0]["pts"],
            "team_rounds": [{"round_num": x["round_num"], "round_to_par": x["round_to_par"]} for x in t_rows_sorted],
            "players": gt_players_in_t,
        })
    gt_timeline.sort(key=lambda x: x["start_date"] or "9999-99-99")

    # 9. Team Power Rankings (schools with >=5 players at >=12 rounds)
    school_groups = defaultdict(list)
    for p in ratings:
        school_groups[p["school_name"]].append(p)

    team_rankings = []
    for school, plist in school_groups.items():
        qual = sorted([p for p in plist if p["rounds_played"] >= 12], key=lambda x: x["skill_alpha"])
        if len(qual) < 5:
            continue
        top5 = qual[:5]
        avg_alpha = sum(x["skill_alpha"] for x in top5) / 5.0
        avg_sigma = sum(x["volatility_sigma"] for x in top5) / 5.0
        team_rankings.append({
            "school_name": school,
            "is_p4": school.lower() in P4_LOWER,
            "top5_avg_alpha": round(avg_alpha, 3),
            "top5_avg_sigma": round(avg_sigma, 3),
            "roster_count": len(plist),
            "top5_players": [
                {
                    "player_id": x["player_id"],
                    "player_name": x["player_name"],
                    "skill_alpha": x["skill_alpha"],
                    "volatility_sigma": x["volatility_sigma"],
                    "rounds_played": x["rounds_played"],
                }
                for x in top5
            ],
        })
    team_rankings.sort(key=lambda x: x["top5_avg_alpha"])
    for idx, tr in enumerate(team_rankings, 1):
        tr["power_rank"] = idx

    # 10. Shard player round history into 16 bucket JSONs for instant modal lookup
    buckets = defaultdict(dict)
    for pid, rlist in rounds_by_pid.items():
        b_id = sum(ord(c) for c in pid) % 16
        rlist_sorted = sorted(rlist, key=lambda x: (x["start_date"] or "", x["round_num"] or 0))
        buckets[b_id][pid] = rlist_sorted
    for b_id, payload in buckets.items():
        with (OUT_DIR / "players_rounds" / f"bucket_{b_id}.json").open("w", encoding="utf-8") as bf:
            json.dump(payload, bf)

    # 11. Validation & Pipeline metadata
    validation = compute_validation(completed_rounds, tourney_dates, ratings)
    skipped_lines = []
    skipped_path = DATA_DIR / "skipped_tournaments.txt"
    if skipped_path.exists():
        skipped_lines = [s.strip() for s in skipped_path.read_text().splitlines() if s.strip()]

    gt_roster = sorted(
        [p for p in ratings if "georgia tech" in p["school_name"].lower()],
        key=lambda x: x["skill_alpha"],
    )
    gt_qual = [p for p in gt_roster if p["rounds_played"] >= 12]
    gt_4th = gt_qual[3]["skill_alpha"] if len(gt_qual) >= 4 else -2.0
    gt_5th = gt_qual[4]["skill_alpha"] if len(gt_qual) >= 5 else -0.8

    overview = {
        "stats": {
            "tournaments": len(tournaments_summary),
            "players": len(ratings),
            "completed_rounds": len(completed_rounds),
            "cancelled_rounds": status_counts.get("CNCL", 0),
            "total_round_rows": sum(status_counts.values()),
            "team_round_rows": team_round_count,
            "unique_tournament_rounds": len(round_betas),
            "portal_targets": len(portal_targets),
            "skipped_tournaments": len(skipped_lines),
            "global_mu": round(mu_full, 3),
            "global_sigma": round(global_sigma_full, 3),
            "ridge_lambda": RIDGE_LAMBDA,
            "vol_prior_k": VOL_PRIOR_K,
        },
        "gt_summary": {
            "power_rank": next((t["power_rank"] for t in team_rankings if "georgia tech" in t["school_name"].lower()), None),
            "gt_4th_alpha": gt_4th,
            "gt_5th_alpha": gt_5th,
            "roster": gt_roster,
            "timeline": gt_timeline,
        },
        "skipped_tournament_ids": skipped_lines,
    }

    with (OUT_DIR / "overview.json").open("w", encoding="utf-8") as f:
        json.dump(overview, f)
    with (OUT_DIR / "player_ratings.json").open("w", encoding="utf-8") as f:
        json.dump(ratings, f)
    with (OUT_DIR / "team_rankings.json").open("w", encoding="utf-8") as f:
        json.dump(team_rankings, f)
    with (OUT_DIR / "portal_targets.json").open("w", encoding="utf-8") as f:
        json.dump(portal_targets, f)
    with (OUT_DIR / "tournaments_summary.json").open("w", encoding="utf-8") as f:
        json.dump({"tournaments": tournaments_summary, "round_difficulty": round_difficulty_list}, f)
    with (OUT_DIR / "validation.json").open("w", encoding="utf-8") as f:
        json.dump(validation, f)

    print(f"Exported dashboard data to {OUT_DIR}:")
    print(f"  - {len(ratings)} players, {len(team_rankings)} qualified D-I teams, {len(portal_targets)} portal targets")
    print(f"  - {len(tournaments_summary)} tournaments, {len(round_difficulty_list)} rounds")
    print(f"  - Validation: RMSE gain {validation['temporal_and_h2h']['rmse_improvement']:+.4f}, "
          f"Brier {validation['temporal_and_h2h']['brier']:.4f}, "
          f"LogLoss {validation['temporal_and_h2h']['log_loss']:.4f}, "
          f"Avg S-Curve edge {validation['avg_scurve_edge']:+.2f}%")


if __name__ == "__main__":
    main()
