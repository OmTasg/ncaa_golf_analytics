import React, { useMemo, useState } from 'react';
import { Target, Search, Shield, ArrowRightLeft } from 'lucide-react';
import { OverviewData, PlayerRating, PortalTarget } from '../types';
import { StatCard } from '../components/StatCard';
import { formatSigned, profileBadgeClass } from '../lib/format';

interface PortalTabProps {
  targets: PortalTarget[];
  overview: OverviewData;
  allPlayers: PlayerRating[];
  onSelectPlayer: (p: PlayerRating) => void;
}

export const PortalTab: React.FC<PortalTabProps> = ({
  targets,
  overview,
  allPlayers,
  onSelectPlayer,
}) => {
  const [search, setSearch] = useState('');
  const [profile, setProfile] = useState<'all' | 'Steady Anchor' | 'Balanced' | 'High-Upside'>('all');
  const [onlyUpgradesGt5, setOnlyUpgradesGt5] = useState(false);
  const [onlyUpgradesGt4, setOnlyUpgradesGt4] = useState(false);
  const [onlyUndervalued, setOnlyUndervalued] = useState(false);
  const [minRounds, setMinRounds] = useState(15);
  const [selectedTarget, setSelectedTarget] = useState<PortalTarget | null>(targets[0] ?? null);
  const [hoveredTarget, setHoveredTarget] = useState<PortalTarget | null>(null);

  const { gt_4th_alpha, gt_5th_alpha, roster } = overview.gt_summary;
  const gtTop5 = roster.filter((p) => p.rounds_played >= 12).slice(0, 5);

  const upgradesGt5Count = useMemo(
    () => targets.filter((t) => t.strokes_vs_gt5 > 0).length,
    [targets]
  );
  const upgradesGt4Count = useMemo(
    () => targets.filter((t) => t.strokes_vs_gt4 > 0).length,
    [targets]
  );
  const steadyAnchorUpgrades = useMemo(
    () => targets.filter((t) => t.strokes_vs_gt5 > 0 && t.profile === 'Steady Anchor').length,
    [targets]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return targets.filter((t) => {
      if (t.rounds_played < minRounds) return false;
      if (profile !== 'all' && t.profile !== profile) return false;
      if (onlyUpgradesGt5 && t.strokes_vs_gt5 <= 0) return false;
      if (onlyUpgradesGt4 && t.strokes_vs_gt4 <= 0) return false;
      if (onlyUndervalued && !(t.rank_edge !== null && t.rank_edge >= 25)) return false;
      if (q) {
        return (
          t.player_name.toLowerCase().includes(q) ||
          t.school_name.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [targets, search, profile, onlyUpgradesGt5, onlyUpgradesGt4, onlyUndervalued, minRounds]);

  const gtTop5Avg =
    gtTop5.length >= 5
      ? gtTop5.reduce((s, p) => s + p.skill_alpha, 0) / 5
      : -2.67;
  const newTop5Avg =
    selectedTarget && gtTop5.length >= 5
      ? (gtTop5.slice(0, 4).reduce((s, p) => s + p.skill_alpha, 0) +
          selectedTarget.skill_alpha) /
        5
      : gtTop5Avg;
  const deltaTop5 = gtTop5Avg - newTop5Avg;

  const W = 640;
  const H = 310;
  const pad = { l: 54, r: 22, t: 24, b: 44 };
  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;
  const minA = -4.6;
  const maxA = 1.5;
  const minS = 2.0;
  const maxS = 4.2;

  const xScale = (a: number) => pad.l + ((maxA - Math.max(minA, Math.min(maxA, a))) / (maxA - minA)) * plotW;
  const yScale = (s: number) => pad.t + ((maxS - Math.max(minS, Math.min(maxS, s))) / (maxS - minS)) * plotH;

  const openTargetModal = (t: PortalTarget) => {
    const match = allPlayers.find((p) => p.model_rank === t.model_rank);
    if (match) onSelectPlayer(match);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="Mid-Major Scouting Pool"
          value={targets.length.toLocaleString()}
          subvalue="Non-Power-4 players with 15+ completed rounds"
          accent="gold"
          icon={<Target className="h-4 w-4" />}
        />
        <StatCard
          label="Better Than GT #5 Bag"
          value={upgradesGt5Count.toString()}
          subvalue={`Beat GT #5 benchmark (${formatSigned(gt_5th_alpha, 2)} vs avg)`}
          accent="emerald"
        />
        <StatCard
          label="Better Than GT #4 Bag"
          value={upgradesGt4Count.toString()}
          subvalue={`Beat GT #4 benchmark (${formatSigned(gt_4th_alpha, 2)} vs avg)`}
          accent="sky"
        />
        <StatCard
          label="Steady Anchor Upgrades"
          value={steadyAnchorUpgrades.toString()}
          subvalue="Consistent floor (±2.85 or tighter) + beats GT #5"
          accent="neutral"
          icon={<Shield className="h-4 w-4" />}
        />
      </div>

      {/* Quadrant Plot + Impact Simulator */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-8 rounded-2xl border border-slate-800 bg-[#0D1626] p-5 shadow-lg">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-white">
                Transfer Recruiting Board: Scoring vs. Consistency
              </h2>
              <p className="text-xs text-slate-400">
                GT&apos;s current Top 5 in Gold • Mid-Major players who beat GT&apos;s #5 bag in Green
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-[#EAAA00]" /> GT Top 5
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" /> Beats GT #5
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-slate-500" /> Other Targets
              </span>
            </div>
          </div>

          <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto">
            <rect
              x={xScale(gt_5th_alpha)}
              y={yScale(2.85)}
              width={xScale(minA) - xScale(gt_5th_alpha)}
              height={yScale(minS) - yScale(2.85)}
              fill="rgba(16,185,129,0.08)"
              stroke="rgba(16,185,129,0.25)"
              strokeDasharray="3 3"
            />
            <text
              x={xScale(minA) - 6}
              y={yScale(minS) - 6}
              textAnchor="end"
              className="fill-emerald-400 text-[9.5px] font-semibold"
            >
              Ideal Steady-Anchor Upgrade Zone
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
              x1={xScale(gt_4th_alpha)}
              x2={xScale(gt_4th_alpha)}
              y1={pad.t}
              y2={H - pad.b}
              stroke="#38BDF8"
              strokeDasharray="3 3"
            />
            <text x={xScale(gt_4th_alpha)} y={pad.t - 6} textAnchor="middle" className="fill-sky-400 text-[9.5px] font-mono-num">
              GT #4 ({formatSigned(gt_4th_alpha, 2)})
            </text>

            <line
              x1={xScale(gt_5th_alpha)}
              x2={xScale(gt_5th_alpha)}
              y1={pad.t}
              y2={H - pad.b}
              stroke="#10B981"
              strokeDasharray="3 3"
            />
            <text x={xScale(gt_5th_alpha)} y={pad.t - 6} textAnchor="middle" className="fill-emerald-400 text-[9.5px] font-mono-num">
              GT #5 ({formatSigned(gt_5th_alpha, 2)})
            </text>

            <line x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} stroke="#475569" />
            <line x1={pad.l} x2={pad.l} y1={pad.t} y2={H - pad.b} stroke="#475569" />

            {[-4, -3, -2, -1, 0, 1].map((v) => (
              <text key={v} x={xScale(v)} y={H - pad.b + 16} textAnchor="middle" className="fill-slate-400 text-[10px] font-mono-num">
                {v > 0 ? `+${v}` : v}
              </text>
            ))}
            {[2.2, 2.6, 3.0, 3.4, 3.8].map((v) => (
              <text key={v} x={pad.l - 8} y={yScale(v) + 3} textAnchor="end" className="fill-slate-400 text-[10px] font-mono-num">
                ±{v.toFixed(1)}
              </text>
            ))}
            <text x={pad.l + plotW / 2} y={H - 6} textAnchor="middle" className="fill-slate-400 text-[10px]">
              Adjusted Scoring vs. D-I Average (better →)
            </text>

            {filtered.slice(0, 400).map((t) => {
              const isSelected = selectedTarget?.player_name === t.player_name && selectedTarget?.school_name === t.school_name;
              const isUpgrade = t.strokes_vs_gt5 > 0;
              return (
                <circle
                  key={`${t.portal_rank}-${t.player_name}`}
                  cx={xScale(t.skill_alpha)}
                  cy={yScale(t.volatility_sigma)}
                  r={isSelected ? 6 : isUpgrade ? 3.8 : 2.5}
                  fill={isUpgrade ? '#10B981' : '#64748B'}
                  fillOpacity={isSelected ? 1 : isUpgrade ? 0.78 : 0.35}
                  stroke={isSelected ? '#FFFFFF' : 'none'}
                  strokeWidth={1.5}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredTarget(t)}
                  onMouseLeave={() => setHoveredTarget(null)}
                  onClick={() => setSelectedTarget(t)}
                />
              );
            })}

            {gtTop5.map((g) => (
              <g key={g.player_id}>
                <circle
                  cx={xScale(g.skill_alpha)}
                  cy={yScale(g.volatility_sigma)}
                  r={6}
                  fill="#EAAA00"
                  stroke="#070D17"
                  strokeWidth={1.5}
                />
                <text
                  x={xScale(g.skill_alpha)}
                  y={yScale(g.volatility_sigma) - 9}
                  textAnchor="middle"
                  className="fill-[#F0DF9E] text-[9px] font-semibold"
                >
                  {g.player_name.split(' ').slice(-1)[0]}
                </text>
              </g>
            ))}
          </svg>

          {hoveredTarget && (
            <div className="mt-2 flex items-center justify-between rounded-lg border border-emerald-500/40 bg-[#08101D] px-3 py-1.5 text-xs">
              <span>
                <strong className="text-white">{hoveredTarget.player_name}</strong>{' '}
                <span className="text-slate-400">({hoveredTarget.school_name})</span>
              </span>
              <span className="font-mono-num text-emerald-400">
                Adj: {formatSigned(hoveredTarget.skill_alpha, 2)} | Spread: ±{hoveredTarget.volatility_sigma.toFixed(2)} | Edge vs GT#5: {formatSigned(hoveredTarget.strokes_vs_gt5, 2)} str/rd
              </span>
            </div>
          )}
        </div>

        {/* Lineup Impact Card */}
        <div className="xl:col-span-4 rounded-2xl border border-[#B3A369]/35 bg-[#0D1626] p-5 shadow-lg flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#B3A369]">
              <ArrowRightLeft className="h-4 w-4" />
              Lineup Fit Preview
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Click any prospect to see how adding them impacts Georgia Tech&apos;s starting five.
            </p>

            {selectedTarget ? (
              <div className="mt-4 space-y-4">
                <div className="rounded-xl border border-slate-800 bg-[#09101D] p-4">
                  <div className="flex items-center justify-between">
                    <span className="font-mono-num text-xs text-[#E5D599]">
                      Portal #{selectedTarget.portal_rank} • National #{selectedTarget.model_rank}
                    </span>
                    <span className={`rounded px-2 py-0.5 text-[10px] font-medium ${profileBadgeClass(selectedTarget.profile)}`}>
                      {selectedTarget.profile}
                    </span>
                  </div>
                  <div className="mt-1.5 text-lg font-bold text-white">
                    {selectedTarget.player_name}
                  </div>
                  <div className="text-xs text-slate-400">
                    {selectedTarget.school_name} • {selectedTarget.rounds_played} rounds
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-800 pt-3 font-mono-num text-xs">
                    <div>
                      <div className="text-[10px] text-slate-500">Adj. Score</div>
                      <div className="font-bold text-emerald-400">
                        {formatSigned(selectedTarget.skill_alpha, 2)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">vs GT #5</div>
                      <div className={`font-bold ${selectedTarget.strokes_vs_gt5 > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {formatSigned(selectedTarget.strokes_vs_gt5, 2)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">vs GT #4</div>
                      <div className={`font-bold ${selectedTarget.strokes_vs_gt4 > 0 ? 'text-emerald-400' : 'text-slate-300'}`}>
                        {formatSigned(selectedTarget.strokes_vs_gt4, 2)}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#09101D] p-4 space-y-2">
                  <div className="text-xs font-semibold text-slate-300">
                    If Added to GT&apos;s #5 Spot
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Current Top-5 Avg</span>
                    <span className="font-mono-num text-slate-200">{formatSigned(gtTop5Avg, 2)}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">With {selectedTarget.player_name.split(' ').slice(-1)[0]}</span>
                    <span className="font-mono-num font-bold text-emerald-400">
                      {formatSigned(newTop5Avg, 2)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-t border-slate-800 pt-2 text-xs">
                    <span className="text-slate-300">Lineup Gain per Round</span>
                    <span className={`font-mono-num font-bold ${deltaTop5 > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {deltaTop5 > 0 ? `+${deltaTop5.toFixed(2)}` : deltaTop5.toFixed(2)} str/rd
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Est. 54-Hole Team Savings</span>
                    <span className="font-mono-num font-semibold text-[#E5D599]">
                      ~{((selectedTarget.strokes_vs_gt5) * 3 * 0.75).toFixed(1)} strokes/event
                    </span>
                  </div>
                </div>
              </div>
            ) : null}
          </div>

          {selectedTarget && (
            <button
              onClick={() => openTargetModal(selectedTarget)}
              className="mt-4 w-full rounded-xl bg-[#B3A369] py-2 text-xs font-bold text-[#070D17] hover:bg-[#cbb97b] transition"
            >
              View {selectedTarget.player_name}&apos;s Scorecards
            </button>
          )}
        </div>
      </div>

      {/* Filters & Target Table */}
      <div className="rounded-2xl border border-slate-800 bg-[#0D1626] p-5 shadow-lg">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search player or school..."
                className="w-52 rounded-xl border border-slate-700 bg-[#08101D] py-1.5 pl-8 pr-3 text-xs text-white placeholder-slate-500 focus:border-[#B3A369] focus:outline-none"
              />
            </div>

            <select
              value={profile}
              onChange={(e) => setProfile(e.target.value as typeof profile)}
              className="rounded-xl border border-slate-700 bg-[#08101D] px-3 py-1.5 text-xs text-slate-200 focus:border-[#B3A369] focus:outline-none"
            >
              <option value="all">All Player Types</option>
              <option value="Steady Anchor">Steady Anchor</option>
              <option value="Balanced">Balanced</option>
              <option value="High-Upside">High-Upside</option>
            </select>

            <label className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#08101D] px-3 py-1.5 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyUpgradesGt5}
                onChange={(e) => setOnlyUpgradesGt5(e.target.checked)}
                className="accent-[#B3A369]"
              />
              Beats GT #5
            </label>

            <label className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#08101D] px-3 py-1.5 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyUpgradesGt4}
                onChange={(e) => setOnlyUpgradesGt4(e.target.checked)}
                className="accent-[#B3A369]"
              />
              Beats GT #4
            </label>

            <label className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#08101D] px-3 py-1.5 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyUndervalued}
                onChange={(e) => setOnlyUndervalued(e.target.checked)}
                className="accent-[#B3A369]"
              />
              Underrated (+25 vs Clippd)
            </label>

            <label className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#08101D] px-3 py-1.5 text-xs text-slate-300">
              <span>Min Rds:</span>
              <input
                type="number"
                min={15}
                max={45}
                value={minRounds}
                onChange={(e) => setMinRounds(Math.max(15, Number(e.target.value) || 15))}
                className="w-10 bg-transparent font-mono-num text-white focus:outline-none"
              />
            </label>
          </div>
          <span className="text-xs text-slate-400">
            Showing <strong className="text-white">{filtered.length}</strong> targets (double-click for scorecards)
          </span>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-800 max-h-[520px] overflow-y-auto">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-[#111C30] text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-3 py-2.5">Portal #</th>
                <th className="px-3 py-2.5">Natl #</th>
                <th className="px-3 py-2.5">Player</th>
                <th className="px-3 py-2.5">School</th>
                <th className="px-3 py-2.5 text-right">Rds</th>
                <th className="px-3 py-2.5 text-right">Adj. Score</th>
                <th className="px-3 py-2.5 text-right">Spread ±</th>
                <th className="px-3 py-2.5">Player Type</th>
                <th className="px-3 py-2.5 text-right">Edge vs GT #5</th>
                <th className="px-3 py-2.5 text-right">Edge vs GT #4</th>
                <th className="px-3 py-2.5 text-center">Clippd / Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filtered.slice(0, 150).map((t) => {
                const isSel = selectedTarget?.portal_rank === t.portal_rank;
                return (
                  <tr
                    key={t.portal_rank}
                    onClick={() => setSelectedTarget(t)}
                    onDoubleClick={() => openTargetModal(t)}
                    className={`cursor-pointer transition-colors ${
                      isSel ? 'bg-[#B3A369]/15' : 'hover:bg-slate-800/50'
                    }`}
                  >
                    <td className="px-3 py-2 font-mono-num font-bold text-[#E5D599]">#{t.portal_rank}</td>
                    <td className="px-3 py-2 font-mono-num text-slate-400">#{t.model_rank}</td>
                    <td className="px-3 py-2 font-semibold text-white">{t.player_name}</td>
                    <td className="px-3 py-2 text-slate-300">{t.school_name}</td>
                    <td className="px-3 py-2 text-right font-mono-num text-slate-200">{t.rounds_played}</td>
                    <td className="px-3 py-2 text-right font-mono-num font-bold text-emerald-400">
                      {formatSigned(t.skill_alpha, 2)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono-num text-slate-200">
                      ±{t.volatility_sigma.toFixed(2)}
                    </td>
                    <td className="px-3 py-2">
                      <span className={`rounded-md px-2 py-0.5 text-[10px] font-medium ${profileBadgeClass(t.profile)}`}>
                        {t.profile}
                      </span>
                    </td>
                    <td className={`px-3 py-2 text-right font-mono-num font-semibold ${t.strokes_vs_gt5 > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {formatSigned(t.strokes_vs_gt5, 2)}
                    </td>
                    <td className={`px-3 py-2 text-right font-mono-num ${t.strokes_vs_gt4 > 0 ? 'text-sky-400 font-semibold' : 'text-slate-400'}`}>
                      {formatSigned(t.strokes_vs_gt4, 2)}
                    </td>
                    <td className="px-3 py-2 text-center font-mono-num text-slate-400">
                      {t.clippd_rank !== null ? `#${t.clippd_rank}` : 'Unranked'}
                      {t.rank_edge !== null && t.rank_edge >= 25 && (
                        <span className="ml-1 rounded bg-emerald-500/15 px-1 text-[10px] text-emerald-300">
                          +{t.rank_edge}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
