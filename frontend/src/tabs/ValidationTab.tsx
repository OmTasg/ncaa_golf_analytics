import React from 'react';
import { ShieldCheck, TrendingUp, Swords, Compass } from 'lucide-react';
import { OverviewData, ValidationData } from '../types';
import { StatCard } from '../components/StatCard';

interface ValidationTabProps {
  validation: ValidationData;
  overview: OverviewData;
}

export const ValidationTab: React.FC<ValidationTabProps> = ({
  validation,
  overview,
}) => {
  const { temporal_and_h2h: th, calibration_buckets, scurve_top15, avg_scurve_edge } =
    validation;

  const calW = 480;
  const calH = 260;
  const calPad = { l: 48, r: 24, t: 20, b: 40 };
  const cPlotW = calW - calPad.l - calPad.r;
  const cPlotH = calH - calPad.t - calPad.b;
  const cScaleX = (v: number) => calPad.l + ((v - 48) / (92 - 48)) * cPlotW;
  const cScaleY = (v: number) => calPad.t + ((92 - v) / (92 - 48)) * cPlotH;

  return (
    <div className="space-y-6">
      {/* Coach Intro Banner */}
      <div className="rounded-2xl border border-[#B3A369]/35 bg-gradient-to-r from-[#003057]/80 via-[#0C182D] to-[#0D1626] p-5 shadow-lg">
        <h2 className="text-lg font-bold text-white">
          Can Coaches Trust These Numbers? (Tested on Real Fall 2026 Tournaments)
        </h2>
        <p className="mt-1 text-sm text-slate-300 max-w-3xl">
          To make sure the ratings actually work on the golf course—not just on paper—we trained the system strictly on 2025–26 season scores and tested how well it predicted brand-new Fall 2026 tournaments it had never seen.
        </p>
      </div>

      {/* Plain-English Proof Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="More Accurate Than Raw Avg"
          value={`+${th.rmse_improvement.toFixed(2)} str/rd`}
          subvalue={`Beats raw scoring average on ${th.eval_rounds.toLocaleString()} Fall '26 rounds`}
          accent="emerald"
          icon={<TrendingUp className="h-4 w-4" />}
        />
        <StatCard
          label="Head-to-Head Matchups Tested"
          value={th.matchups.toLocaleString()}
          subvalue={`Favored player won ${th.fav_win_rate.toFixed(1)}% of head-to-head rounds`}
          accent="gold"
          icon={<ShieldCheck className="h-4 w-4" />}
        />
        <StatCard
          label="Prediction Calibration"
          value={`${Math.abs(th.avg_cal_gap).toFixed(2)}% off`}
          subvalue="Predicted win % matches real-world win % within 1%"
          accent="sky"
        />
        <StatCard
          label="Dataset Coverage"
          value={`${overview.stats.tournaments} Events`}
          subvalue={`${overview.stats.completed_rounds.toLocaleString()} rounds across ${overview.stats.players.toLocaleString()} D-I golfers`}
          accent="neutral"
          icon={<Compass className="h-4 w-4" />}
        />
      </div>

      {/* How the Ratings Work + Win-Probability Calibration */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-6 rounded-2xl border border-slate-800 bg-[#0D1626] p-5 shadow-lg">
          <h2 className="text-base font-semibold text-white">
            When We Say a Golfer Has a 70% Chance, Do They Actually Win 70%?
          </h2>
          <p className="text-xs text-slate-400 mb-3">
            Checked across {th.matchups.toLocaleString()} real head-to-head rounds in Fall 2026. Dots close to the gold dashed line mean the match-play odds are spot-on.
          </p>

          <svg viewBox={`0 0 ${calW} ${calH}`} className="w-full h-auto">
            <line
              x1={cScaleX(50)}
              y1={cScaleY(50)}
              x2={cScaleX(90)}
              y2={cScaleY(90)}
              stroke="#B3A369"
              strokeDasharray="5 4"
              strokeOpacity={0.75}
            />
            <line x1={calPad.l} x2={calW - calPad.r} y1={calH - calPad.b} y2={calH - calPad.b} stroke="#475569" />
            <line x1={calPad.l} x2={calPad.l} y1={calPad.t} y2={calH - calPad.b} stroke="#475569" />

            {[50, 60, 70, 80, 90].map((v) => (
              <g key={v}>
                <text x={cScaleX(v)} y={calH - calPad.b + 16} textAnchor="middle" className="fill-slate-400 text-[10px] font-mono-num">
                  {v}%
                </text>
                <text x={calPad.l - 8} y={cScaleY(v) + 3} textAnchor="end" className="fill-slate-400 text-[10px] font-mono-num">
                  {v}%
                </text>
              </g>
            ))}

            <polyline
              fill="none"
              stroke="#10B981"
              strokeWidth={2.5}
              points={calibration_buckets
                .map((b) => `${cScaleX(b.pred_avg)},${cScaleY(b.actual)}`)
                .join(' ')}
            />

            {calibration_buckets.map((b) => (
              <g key={b.bucket}>
                <circle
                  cx={cScaleX(b.pred_avg)}
                  cy={cScaleY(b.actual)}
                  r={5}
                  fill="#10B981"
                  stroke="#070D17"
                  strokeWidth={1.5}
                />
                <text
                  x={cScaleX(b.pred_avg)}
                  y={cScaleY(b.actual) - 9}
                  textAnchor="middle"
                  className="fill-slate-200 text-[9px] font-mono-num"
                >
                  {b.actual.toFixed(1)}%
                </text>
              </g>
            ))}

            <text x={calPad.l + cPlotW / 2} y={calH - 6} textAnchor="middle" className="fill-slate-400 text-[10px]">
              Predicted Win Chance (%)
            </text>
          </svg>

          <div className="mt-3 overflow-x-auto rounded-xl border border-slate-800">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#111C30] text-[10px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-3 py-2">Predicted Odds</th>
                  <th className="px-3 py-2 text-right">Matchups</th>
                  <th className="px-3 py-2 text-right">Expected Win %</th>
                  <th className="px-3 py-2 text-right">Actual Win %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 font-mono-num">
                {calibration_buckets.map((b) => (
                  <tr key={b.bucket}>
                    <td className="px-3 py-1.5 text-slate-200">{b.bucket}</td>
                    <td className="px-3 py-1.5 text-right text-slate-400">{b.matchups.toLocaleString()}</td>
                    <td className="px-3 py-1.5 text-right text-slate-200">{b.pred_avg.toFixed(1)}%</td>
                    <td className="px-3 py-1.5 text-right text-emerald-400 font-semibold">{b.actual.toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* How It Works in Plain English */}
        <div className="xl:col-span-6 rounded-2xl border border-slate-800 bg-[#0D1626] p-5 shadow-lg space-y-4">
          <h2 className="text-base font-semibold text-white">
            How We Evaluate Players &amp; Lineups (In Plain Golf Terms)
          </h2>

          <div className="space-y-3 text-xs">
            <div className="rounded-xl border border-slate-800 bg-[#09101D] p-4">
              <div className="font-semibold text-[#E5D599] text-sm">
                1. Adjusting for Course &amp; Weather Difficulty
              </div>
              <p className="mt-1 text-slate-300 leading-relaxed">
                Shooting +1 in 25 mph wind at a U.S. Open setup is often better golf than shooting -3 on an easy resort track. For every tournament round, we separate how hard the course played that day from how well each golfer actually played relative to the field.
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#09101D] p-4">
              <div className="font-semibold text-[#E5D599] text-sm">
                2. Separating Steady Anchors from Boom-or-Bust Scorers
              </div>
              <p className="mt-1 text-slate-300 leading-relaxed">
                Two golfers can average the exact same score—one shoots 70–71 every day (<span className="text-emerald-400 font-semibold">Steady Anchor</span>), while the other shoots 65 or 76 (<span className="text-amber-400 font-semibold">High-Upside</span>). Measuring round-to-round spread lets coaches balance reliable counting scores in stroke play and target upset matchups in match play.
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#09101D] p-4">
              <div className="font-semibold text-[#E5D599] text-sm">
                3. Smart Sample-Size Guardrails
              </div>
              <p className="mt-1 text-slate-300 leading-relaxed">
                If a freshman or backup only has 3 or 6 rounds on record, one hot weekend won&apos;t rocket them to #1 in the country. Low-round players are tempered until they prove it across 12–15+ tournament rounds.
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#09101D] p-4">
              <div className="font-semibold text-[#E5D599] text-sm">
                4. Finding Transfer Portal Value
              </div>
              <p className="mt-1 text-slate-300 leading-relaxed">
                Mid-major stars often get overlooked if they play weaker schedules or fly under national rankings. We benchmark every non-Power-4 player directly against Georgia Tech&apos;s current #4 and #5 lineup bags so coaches immediately see who moves the needle.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Match Play Draft Edge vs Top 15 */}
      <div className="rounded-2xl border border-slate-800 bg-[#0D1626] p-5 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-white">
              <Swords className="h-4 w-4 text-[#B3A369]" />
              Match Play Scouting: GT vs. Top 15 D-I Contenders
            </h2>
            <p className="text-xs text-slate-400">
              Comparing straight #1-vs-#1 pairings against optimal alternating match-play drafting (assuming GT&apos;s projected Top 5)
            </p>
          </div>
          <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 font-mono-num text-xs font-bold text-emerald-300 border border-emerald-500/30">
            Avg Draft Edge: {avg_scurve_edge >= 0 ? `+${avg_scurve_edge.toFixed(2)}%` : `${avg_scurve_edge.toFixed(2)}%`}
          </span>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-800 max-h-[380px] overflow-y-auto">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-[#111C30] text-[10px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-3 py-2">Opponent</th>
                <th className="px-3 py-2 text-right">Straight #1v#1</th>
                <th className="px-3 py-2 text-right">If GT Goes 1st</th>
                <th className="px-3 py-2 text-right">If GT Defers</th>
                <th className="px-3 py-2 text-right">Draft Gain</th>
                <th className="px-3 py-2 text-center">Coach Call</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 font-mono-num">
              {scurve_top15.map((r) => (
                <tr key={r.opponent} className="hover:bg-slate-800/40">
                  <td className="px-3 py-2 font-sans font-medium text-white">{r.opponent}</td>
                  <td className="px-3 py-2 text-right text-slate-300">{r.naive_pct.toFixed(1)}%</td>
                  <td className="px-3 py-2 text-right text-slate-200">{r.first_pct.toFixed(1)}%</td>
                  <td className="px-3 py-2 text-right text-slate-200">{r.defer_pct.toFixed(1)}%</td>
                  <td className={`px-3 py-2 text-right font-bold ${r.best_edge >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {r.best_edge >= 0 ? `+${r.best_edge.toFixed(2)}%` : `${r.best_edge.toFixed(2)}%`}
                  </td>
                  <td className="px-3 py-2 text-center">
                    <span className="rounded bg-[#003057] px-2 py-0.5 text-[10px] font-bold text-[#F0DF9E] border border-[#B3A369]/40">
                      {r.rec === '1ST' ? 'GO FIRST' : 'DEFER'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
