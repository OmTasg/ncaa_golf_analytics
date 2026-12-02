export type VolatilityProfile = 'Steady Anchor' | 'Balanced' | 'High-Upside';

export interface PlayerRating {
  model_rank: number;
  player_id: string;
  player_name: string;
  school_name: string;
  clippd_rank: number | null;
  rounds_played: number;
  raw_avg_to_par: number;
  skill_alpha: number;
  volatility_sigma: number;
  profile: VolatilityProfile;
  is_p4: boolean;
}

export interface PortalTarget {
  portal_rank: number;
  model_rank: number;
  player_name: string;
  school_name: string;
  rounds_played: number;
  skill_alpha: number;
  volatility_sigma: number;
  profile: VolatilityProfile;
  strokes_vs_gt5: number;
  strokes_vs_gt4: number;
  clippd_rank: number | null;
  rank_edge: number | null;
}

export interface TeamRanking {
  power_rank: number;
  school_name: string;
  is_p4: boolean;
  top5_avg_alpha: number;
  top5_avg_sigma: number;
  roster_count: number;
  top5_players: {
    player_id: string;
    player_name: string;
    skill_alpha: number;
    volatility_sigma: number;
    rounds_played: number;
  }[];
}

export interface TournamentSummary {
  tournament_id: string;
  tournament_name: string;
  date_info: string;
  start_date: string | null;
  players_count: number;
  teams_count: number;
  rounds_count: number;
  completed_player_rounds: number;
  avg_to_par: number | null;
  avg_difficulty_beta: number | null;
  field_avg_alpha: number | null;
  winner: string | null;
  gt_competed: boolean;
  gt_finish: string | null;
  gt_total_to_par: number | null;
}

export interface RoundDifficulty {
  round_key: string;
  tournament_id: string;
  tournament_name: string;
  date_info: string;
  start_date: string | null;
  round_num: number;
  players: number;
  avg_to_par: number;
  difficulty_beta: number;
  gt_competed: boolean;
}

export interface GtTimelineItem {
  tournament_id: string;
  tournament_name: string;
  date_info: string;
  start_date: string | null;
  team_finish: string;
  team_rank: number | null;
  total_to_par: number | null;
  pts: number | null;
  team_rounds: { round_num: number; round_to_par: number | null }[];
  players: {
    player_id: string;
    player_name: string;
    is_individual: boolean;
    finish: string;
    rounds: { round_num: number; to_par: number | null; status: string }[];
    total_to_par: number | null;
  }[];
}

export interface OverviewData {
  stats: {
    tournaments: number;
    players: number;
    completed_rounds: number;
    cancelled_rounds: number;
    total_round_rows: number;
    team_round_rows: number;
    unique_tournament_rounds: number;
    portal_targets: number;
    skipped_tournaments: number;
    global_mu: number;
    global_sigma: number;
    ridge_lambda: number;
    vol_prior_k: number;
  };
  gt_summary: {
    power_rank: number | null;
    gt_4th_alpha: number;
    gt_5th_alpha: number;
    roster: PlayerRating[];
    timeline: GtTimelineItem[];
  };
  skipped_tournament_ids: string[];
}

export interface ValidationData {
  temporal_and_h2h: {
    lambda: number;
    train_rounds: number;
    test_rounds: number;
    eval_rounds: number;
    ridge_rmse: number;
    raw_rmse: number;
    ridge_mae: number;
    raw_mae: number;
    rmse_improvement: number;
    matchups: number;
    brier: number;
    log_loss: number;
    fav_win_rate: number;
    avg_cal_gap: number;
  };
  calibration_buckets: {
    bucket: string;
    matchups: number;
    pred_avg: number;
    actual: number;
    gap: number;
  }[];
  lambda_sweep: {
    lambda: number;
    rmse: number;
    brier: number;
    log_loss: number;
    avg_cal_gap: number;
  }[];
  scurve_top15: {
    opponent: string;
    naive_pct: number;
    first_pct: number;
    defer_pct: number;
    best_edge: number;
    rec: '1ST' | 'DEFER';
  }[];
  avg_scurve_edge: number;
}

export interface PlayerRoundEntry {
  tournament_id: string;
  tournament_name: string;
  date_info: string;
  start_date: string | null;
  player_id: string;
  round_num: number;
  to_par: number | null;
  is_individual: boolean;
  status: string;
  tourney_finish: string;
  thru: string;
  pts: number | null;
}

export interface TournamentDetailData {
  tournament: {
    tournament_id: string;
    tournament_name: string;
    date_info: string;
    start_date: string | null;
  };
  round_betas: Record<string, number>;
  teams: {
    school_name: string;
    team_rank: number | null;
    team_finish: string;
    total_to_par: number | null;
    pts: number | null;
    rounds: Record<string, number | null>;
  }[];
  players: {
    player_id: string;
    player_name: string;
    school_name: string;
    skill_alpha: number | null;
    clippd_rank: number | null;
    is_individual: boolean;
    tourney_finish: string;
    pts: number | null;
    rounds: Record<string, { to_par: number | null; status: string }>;
    total_to_par: number | null;
  }[];
}
