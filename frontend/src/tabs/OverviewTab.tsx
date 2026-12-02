import React, { useState } from 'react';
import {
  Trophy,
  Users,
  Target,
  Activity,
  ChevronDown,
  ChevronRight,
  Flag,
  TrendingUp,
  CheckCircle2,
} from 'lucide-react';
import { OverviewData, PlayerRating, ValidationData } from '../types';
import { StatCard } from '../components/StatCard';
import { formatSigned, formatToPar, profileBadgeClass, toParColor } from '../lib/format';

interface OverviewTabProps {
  overview: OverviewData;
  validation: ValidationData;
  onSelectPlayer: (p: PlayerRating) => void;
  onSelectTournament: (tid: string) => void;
}

export const OverviewTab: React.FC<OverviewTabProps> = ({
  overview,
  validation,
  onSelectPlayer,
  onSelectTournament,
}) => {
  const [expandedTid, setExpandedTid] = useState<string | null>(
    overview.gt_summary.timeline[overview.gt_summary.timeline.length - 1]?.tournament_id ?? null
  );
  const [hoveredPlayer, setHoveredPlayer] = useState<PlayerRating | null>(null);

  const { stats, gt_summary } = overview;
  const roster = gt_summary.roster;
  const top5 = roster.filter((p) => p.rounds_played >= 12).slice(0, 5);
  const top5AvgAlpha =
    top5.length > 0 ? top5.reduce((s, p) => s + p.skill_alpha, 0) / top5.length : 0;

  const minAlpha = Math.min(-4.2, ...roster.map((p) => p.skill_alpha)) - 0.3;
  const maxAlpha = Math.max(2.0, ...roster.map((p) => p.skill_alpha)) + 0.3;
  const minSigma = 2.2;
  const maxSigma = 3.95;

  const W = 560;
  const H = 310;
  const pad = { l: 56, r: 22, t: 24, b: 44 };
  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;

  const xScale = (a: number) => pad.l + ((maxAlpha - a) / (maxAlpha - minAlpha)) * plotW;
  const yScale = (s: number) => pad.t + ((maxSigma - s) / (maxSigma - minSigma)) * plotH;

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-[#B3A369]/35 bg-gradient-to-r from-[#003057]/90 via-[#0C182D] to-[#0D1626] p-6 shadow-xl">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[#B3A369]/40 bg-[#B3A369]/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-widest text-[#F0DF9E]">
              Georgia Tech Men&apos;s Golf • Coaching &amp; Scouting Hub
            </div>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Yellow Jackets Team Overview
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-300">
              Every player is rated by <strong className="text-white">Adjusted Scoring</strong> (how many strokes better or worse they play than an average D-I golfer once we account for tough courses and weather) and <strong className="text-white">Consistency</strong> (how much their score swings from round to round).
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <div className="rounded-xl border border-[#B3A369]/35 bg-[#070D17]/75 px-4 py-3 text-right">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">
                GT National Rank (Top-5)
              </div>
              <div className="font-mono-num text-2xl font-bold text-[#EAAA00]">
                #{gt_summary.power_rank ?? '—'}
              </div>
              <div className="text-[11px] text-slate-400">
                Top 5 avg: {formatSigned(top5AvgAlpha, 2)} str/rd vs D-I avg
              </div>
            </div>
            <div className="rounded-xl border border-slate-700/70 bg-[#070D17]/75 px-4 py-3 text-right">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">
                Current #4 &amp; #5 Bag Benchmarks
              </div>
              <div className="font-mono-num text-sm font-semibold text-slate-200 mt-1">
                #4 Bag: <span className="text-emerald-400">{formatSigned(gt_summary.gt_4th_alpha, 2)} str/rd</span>
              </div>
              <div className="font-mono-num text-sm font-semibold text-slate-200">
                #5 Bag: <span className="text-sky-400">{formatSigned(gt_summary.gt_5th_alpha, 2)} str/rd</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatCard
          label="D-I Golfers Tracked"
          value={stats.players.toLocaleString()}
          subvalue={`${stats.tournaments} tournaments • ${stats.completed_rounds.toLocaleString()} rounds`}
          accent="gold"
          icon={<Flag className="h-4 w-4" />}
        />
        <StatCard
          label="GT Season Events"
          value={gt_summary.timeline.length.toString()}
          subvalue={`Full tournament & round-by-round cards`}
          accent="neutral"
          icon={<Trophy className="h-4 w-4" />}
        />
        <StatCard
          label="Better Than Raw Avg"
          value={`+${validation.temporal_and_h2h.rmse_improvement.toFixed(2)} str`}
          subvalue="More accurate per round on Fall '26 events"
          accent="emerald"
          icon={<TrendingUp className="h-4 w-4" />}
        />
        <StatCard
          label="Head-to-Head Accuracy"
          value={`${validation.temporal_and_h2h.fav_win_rate.toFixed(1)}%`}
          subvalue={`Favorite win rate across ${validation.temporal_and_h2h.matchups.toLocaleString()} pairings`}
          accent="sky"
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
        <StatCard
          label="Transfer Portal Pool"
          value={stats.portal_targets.toLocaleString()}
          subvalue="Non-Power-4 players with 15+ rounds"
          accent="neutral"
          icon={<Target className="h-4 w-4" />}
        />
      </div>

      {/* Roster Quadrant + Schedule Strength */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-6 rounded-2xl border border-slate-800 bg-[#0D1626] p-5 shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="text-base font-semibold text-white">
                GT Roster Map: Scoring Strength vs. Consistency
              </h2>
              <p className="text-xs text-slate-400">
                Further right = lower scores • Lower down = steadier round-to-round play
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-[#EAAA00]" /> Projected Top 5
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-sky-400" /> Squad Depth
              </span>
            </div>
          </div>

          <div className="relative">
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto overflow-visible">
              <rect
                x={pad.l}
                y={yScale(2.85)}
                width={plotW}
                height={yScale(minSigma) - yScale(2.85)}
                fill="rgba(16,185,129,0.06)"
              />
              <rect
                x={pad.l}
                y={yScale(3.25)}
                width={plotW}
                height={yScale(2.85) - yScale(3.25)}
                fill="rgba(56,189,248,0.05)"
              />
              <rect
                x={pad.l}
                y={pad.t}
                width={plotW}
                height={yScale(3.25) - pad.t}
                fill="rgba(245,158,11,0.05)"
              />

              <text x={pad.l + 8} y={yScale(2.45)} className="fill-emerald-400/70 text-[9px] font-semibold">
                STEADY ANCHOR ZONE (Low Swing)
              </text>
              <text x={pad.l + 8} y={yScale(3.7)} className="fill-amber-400/70 text-[9px] font-semibold">
                HIGH-UPSIDE / BIG SWING ZONE
              </text>

              {[2.85, 3.25].map((sig) => (
                <line
                  key={sig}
                  x1={pad.l}
                  x2={W - pad.r}
                  y1={yScale(sig)}
                  y2={yScale(sig)}
                  stroke="#334155"
                  strokeDasharray="4 4"
                />
              ))}

              <line
                x1={xScale(gt_summary.gt_4th_alpha)}
                x2={xScale(gt_summary.gt_4th_alpha)}
                y1={pad.t}
                y2={H - pad.b}
                stroke="#10B981"
                strokeDasharray="3 3"
                strokeOpacity={0.65}
              />
              <text
                x={xScale(gt_summary.gt_4th_alpha)}
                y={pad.t - 6}
                textAnchor="middle"
                className="fill-emerald-400 text-[9px] font-mono-num"
              >
                #4 Bag ({formatSigned(gt_summary.gt_4th_alpha, 2)})
              </text>

              <line
                x1={xScale(gt_summary.gt_5th_alpha)}
                x2={xScale(gt_summary.gt_5th_alpha)}
                y1={pad.t}
                y2={H - pad.b}
                stroke="#38BDF8"
                strokeDasharray="3 3"
                strokeOpacity={0.65}
              />
              <text
                x={xScale(gt_summary.gt_5th_alpha)}
                y={pad.t - 6}
                textAnchor="middle"
                className="fill-sky-400 text-[9px] font-mono-num"
              >
                #5 Bag ({formatSigned(gt_summary.gt_5th_alpha, 2)})
              </text>

              <line x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} stroke="#475569" />
              <line x1={pad.l} x2={pad.l} y1={pad.t} y2={H - pad.b} stroke="#475569" />

              {[-4, -3, -2, -1, 0, 1].map((tick) => (
                <g key={tick}>
                  <line x1={xScale(tick)} x2={xScale(tick)} y1={H - pad.b} y2={H - pad.b + 4} stroke="#64748B" />
                  <text x={xScale(tick)} y={H - pad.b + 16} textAnchor="middle" className="fill-slate-400 text-[10px] font-mono-num">
                    {tick > 0 ? `+${tick}` : tick}
                  </text>
                </g>
              ))}

              {[2.4, 2.8, 3.2, 3.6].map((tick) => (
                <g key={tick}>
                  <line x1={pad.l - 4} x2={pad.l} y1={yScale(tick)} y2={yScale(tick)} stroke="#64748B" />
                  <text x={pad.l - 8} y={yScale(tick) + 3} textAnchor="end" className="fill-slate-400 text-[10px] font-mono-num">
                    ±{tick.toFixed(1)}
                  </text>
                </g>
              ))}

              <text x={pad.l + plotW / 2} y={H - 6} textAnchor="middle" className="fill-slate-400 text-[10px]">
                Strokes vs. D-I Average per Round (better →)
              </text>
              <text
                x={14}
                y={pad.t + plotH / 2}
                textAnchor="middle"
                transform={`rotate(-90 14 ${pad.t + plotH / 2})`}
                className="fill-slate-400 text-[10px]"
              >
                Round-to-Round Spread (± str)
              </text>

              {roster.map((p) => {
                const isTop5 = top5.some((t) => t.player_id === p.player_id);
                const cx = xScale(p.skill_alpha);
                const cy = yScale(p.volatility_sigma);
                const r = Math.max(4.5, Math.min(9, 3.5 + Math.sqrt(p.rounds_played) * 0.75));
                const isHov = hoveredPlayer?.player_id === p.player_id;
                return (
                  <g
                    key={p.player_id}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredPlayer(p)}
                    onMouseLeave={() => setHoveredPlayer(null)}
                    onClick={() => onSelectPlayer(p)}
                  >
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isHov ? r + 2.5 : r}
                      fill={isTop5 ? '#EAAA00' : '#38BDF8'}
                      fillOpacity={isTop5 ? 0.92 : 0.65}
                      stroke={isHov ? '#FFFFFF' : '#070D17'}
                      strokeWidth={isHov ? 2 : 1.2}
                    />
                    {(isTop5 || p.rounds_played >= 15) && (
                      <text
                        x={cx}
                        y={cy - r - 4}
                        textAnchor="middle"
                        className="fill-slate-200 text-[9.5px] font-medium pointer-events-none"
                      >
                        {p.player_name.split(' ').slice(-1)[0]}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>

            {hoveredPlayer && (
              <div className="mt-2 flex items-center justify-between rounded-lg border border-[#B3A369]/40 bg-[#08101D] px-3 py-2 text-xs">
                <div>
                  <span className="font-semibold text-white">{hoveredPlayer.player_name}</span>{' '}
                  <span className="text-slate-400">({hoveredPlayer.rounds_played} rds)</span>
                </div>
                <div className="flex items-center gap-4 font-mono-num">
                  <span>
                    Adj. Score: <strong className="text-emerald-400">{formatSigned(hoveredPlayer.skill_alpha, 2)}</strong>
                  </span>
                  <span>
                    Spread: <strong className="text-slate-100">±{hoveredPlayer.volatility_sigma.toFixed(2)}</strong>
                  </span>
                  <span className={`rounded px-1.5 py-0.5 text-[10px] ${profileBadgeClass(hoveredPlayer.profile)}`}>
                    {hoveredPlayer.profile}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Schedule Strength Impact */}
        <div className="xl:col-span-6 rounded-2xl border border-slate-800 bg-[#0D1626] p-5 shadow-lg">
          <div className="mb-3">
            <h2 className="text-base font-semibold text-white">
              Why Raw Scoring Avg Undervalues GT&apos;s Schedule
            </h2>
            <p className="text-xs text-slate-400">
              GT plays championship-level courses and top fields—here is each player&apos;s raw to-par average vs. their course-adjusted rating
            </p>
          </div>
          <div className="space-y-2.5 max-h-[320px] overflow-y-auto pr-1">
            {roster.slice(0, 10).map((p) => {
              const adj = p.skill_alpha - p.raw_avg_to_par;
              return (
                <button
                  key={p.player_id}
                  onClick={() => onSelectPlayer(p)}
                  className="w-full rounded-xl border border-slate-800/80 bg-[#09101D] px-3.5 py-2.5 text-left hover:border-[#B3A369]/50 transition"
                >
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num text-[11px] text-slate-500">
                        #{p.model_rank}
                      </span>
                      <span className="font-semibold text-white">{p.player_name}</span>
                      <span className="text-[11px] text-slate-400">({p.rounds_played} rds)</span>
                    </div>
                    <div className="flex items-center gap-3 font-mono-num text-xs">
                      <span className="text-slate-400">
                        Raw: <strong className="text-slate-200">{formatSigned(p.raw_avg_to_par, 2)}</strong>
                      </span>
                      <span className="text-[#B3A369]">
                        Course Credit: <strong>{formatSigned(adj, 2)}</strong>
                      </span>
                      <span className="text-emerald-400 font-bold">
                        Adj: {formatSigned(p.skill_alpha, 2)}
                      </span>
                    </div>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <div className="h-1.5 flex-1 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#B3A369] to-emerald-400"
                        style={{
                          width: `${Math.max(8, Math.min(100, ((-p.skill_alpha + 1.5) / 5.5) * 100))}%`,
                        }}
                      />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Full GT Roster Table */}
      <div className="rounded-2xl border border-slate-800 bg-[#0D1626] p-5 shadow-lg">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-[#B3A369]" />
            <h2 className="text-base font-semibold text-white">
              Georgia Tech Full Roster ({roster.length} Players)
            </h2>
          </div>
          <span className="text-xs text-slate-400">Click any player to open their tournament-by-tournament scorecard log</span>
        </div>
        <div className="overflow-x-auto rounded-xl border border-slate-800">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#111C30] text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-3.5 py-2.5">National Rank</th>
                <th className="px-3.5 py-2.5">Player</th>
                <th className="px-3.5 py-2.5 text-center">Clippd Rank</th>
                <th className="px-3.5 py-2.5 text-right">Rounds</th>
                <th className="px-3.5 py-2.5 text-right">Raw Scoring Avg</th>
                <th className="px-3.5 py-2.5 text-right">Adjusted (vs D-I Avg)</th>
                <th className="px-3.5 py-2.5 text-right">Round Spread</th>
                <th className="px-3.5 py-2.5">Player Type</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {roster.map((p) => {
                const isStarter = top5.some((t) => t.player_id === p.player_id);
                return (
                  <tr
                    key={p.player_id}
                    onClick={() => onSelectPlayer(p)}
                    className="cursor-pointer hover:bg-slate-800/50 transition-colors"
                  >
                    <td className="px-3.5 py-2.5 font-mono-num text-slate-300">
                      #{p.model_rank}
                    </td>
                    <td className="px-3.5 py-2.5 font-semibold text-white">
                      {p.player_name}
                      {isStarter && (
                        <span className="ml-2 rounded bg-[#B3A369]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[#E5D599] border border-[#B3A369]/40">
                          Top 5
                        </span>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 text-center font-mono-num text-slate-400">
                      {p.clippd_rank !== null ? `#${p.clippd_rank}` : '—'}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono-num text-slate-200">
                      {p.rounds_played}
                    </td>
                    <td className={`px-3.5 py-2.5 text-right font-mono-num ${toParColor(p.raw_avg_to_par)}`}>
                      {formatSigned(p.raw_avg_to_par, 2)}
                    </td>
                    <td className={`px-3.5 py-2.5 text-right font-mono-num font-bold ${p.skill_alpha < 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {formatSigned(p.skill_alpha, 2)}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono-num text-slate-200">
                      ±{p.volatility_sigma.toFixed(2)}
                    </td>
                    <td className="px-3.5 py-2.5">
                      <span className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${profileBadgeClass(p.profile)}`}>
                        {p.profile}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* GT 16-Tournament Season Timeline */}
      <div className="rounded-2xl border border-slate-800 bg-[#0D1626] p-5 shadow-lg">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-[#B3A369]" />
            <h2 className="text-base font-semibold text-white">
              Georgia Tech Tournament Results ({gt_summary.timeline.length} Events)
            </h2>
          </div>
          <span className="text-xs text-slate-400">
            Click any event to inspect GT&apos;s individual scores, or open the full field leaderboard
          </span>
        </div>

        <div className="space-y-2.5">
          {gt_summary.timeline.map((ev) => {
            const isOpen = expandedTid === ev.tournament_id;
            return (
              <div
                key={ev.tournament_id}
                className="overflow-hidden rounded-xl border border-slate-800 bg-[#09101D]"
              >
                <div
                  onClick={() => setExpandedTid(isOpen ? null : ev.tournament_id)}
                  className="flex cursor-pointer flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-slate-800/40 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    {isOpen ? (
                      <ChevronDown className="h-4 w-4 text-[#B3A369]" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-slate-500" />
                    )}
                    <div>
                      <div className="font-semibold text-white text-sm">
                        {ev.tournament_name}
                      </div>
                      <div className="text-xs text-slate-400">{ev.date_info}</div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-xs font-mono-num">
                    <div className="flex items-center gap-1.5">
                      {ev.team_rounds.map((tr) => (
                        <span
                          key={tr.round_num}
                          className={`rounded bg-slate-900 px-2 py-0.5 border border-slate-800 ${toParColor(tr.round_to_par)}`}
                        >
                          R{tr.round_num}: {formatToPar(tr.round_to_par)}
                        </span>
                      ))}
                    </div>
                    <div className="text-right">
                      <span className="text-slate-400 mr-1.5">Team:</span>
                      <span className={`font-bold ${toParColor(ev.total_to_par)}`}>
                        {formatToPar(ev.total_to_par)}
                      </span>
                    </div>
                    <span className="rounded-md bg-[#003057] px-2.5 py-1 font-bold text-[#F0DF9E] border border-[#B3A369]/40">
                      Finish: {ev.team_finish || '—'}
                    </span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectTournament(ev.tournament_id);
                      }}
                      className="rounded-md border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-[11px] font-sans font-medium text-slate-200 hover:border-[#B3A369] hover:text-[#EAAA00] transition"
                    >
                      Full Field Leaderboard
                    </button>
                  </div>
                </div>

                {isOpen && (
                  <div className="border-t border-slate-800/80 bg-[#070D17]/70 px-4 py-3">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="text-[10px] uppercase tracking-wider text-slate-400">
                          <tr>
                            <th className="py-1.5 pr-3">GT Golfer</th>
                            <th className="py-1.5 px-2 text-center">Finish</th>
                            <th className="py-1.5 px-2">Rounds</th>
                            <th className="py-1.5 pl-2 text-right">Total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/60">
                          {ev.players.map((pl) => (
                            <tr key={pl.player_id}>
                              <td className="py-1.5 pr-3 font-medium text-slate-200">
                                {pl.player_name}
                                {pl.is_individual && (
                                  <span className="ml-1.5 rounded bg-slate-800 px-1 py-0.5 text-[10px] text-slate-400">
                                    IND
                                  </span>
                                )}
                              </td>
                              <td className="py-1.5 px-2 text-center font-mono-num text-slate-400">
                                {pl.finish || '—'}
                              </td>
                              <td className="py-1.5 px-2 font-mono-num">
                                <div className="flex gap-1.5">
                                  {pl.rounds.map((r) => (
                                    <span
                                      key={r.round_num}
                                      className={`rounded px-1.5 py-0.5 bg-slate-900 border border-slate-800 ${
                                        r.status === 'COMPLETED'
                                          ? toParColor(r.to_par)
                                          : 'text-amber-400'
                                      }`}
                                    >
                                      R{r.round_num}: {r.status === 'COMPLETED' ? formatToPar(r.to_par) : r.status}
                                    </span>
                                  ))}
                                </div>
                              </td>
                              <td className={`py-1.5 pl-2 text-right font-mono-num font-bold ${toParColor(pl.total_to_par)}`}>
                                {formatToPar(pl.total_to_par)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
