import React, { useMemo, useState } from 'react';
import { Search, ArrowUpDown, Trophy, Sparkles, Filter } from 'lucide-react';
import { PlayerRating, TeamRanking } from '../types';
import { formatSigned, profileBadgeClass, toParColor } from '../lib/format';

interface RankingsTabProps {
  players: PlayerRating[];
  teams: TeamRanking[];
  onSelectPlayer: (p: PlayerRating) => void;
}

type SortKey = 'model_rank' | 'clippd_rank' | 'rounds_played' | 'raw_avg_to_par' | 'skill_alpha' | 'volatility_sigma';

export const RankingsTab: React.FC<RankingsTabProps> = ({
  players,
  teams,
  onSelectPlayer,
}) => {
  const [subView, setSubView] = useState<'players' | 'teams'>('players');
  const [search, setSearch] = useState('');
  const [minRounds, setMinRounds] = useState(12);
  const [conferenceFilter, setConferenceFilter] = useState<'all' | 'p4' | 'non_p4'>('all');
  const [profileFilter, setProfileFilter] = useState<'all' | 'Steady Anchor' | 'Balanced' | 'High-Upside'>('all');
  const [sortKey, setSortKey] = useState<SortKey>('model_rank');
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(0);
  const [hoveredDot, setHoveredDot] = useState<PlayerRating | null>(null);
  const PAGE_SIZE = 50;

  const filteredPlayers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = players.filter((p) => {
      if (p.rounds_played < minRounds) return false;
      if (conferenceFilter === 'p4' && !p.is_p4) return false;
      if (conferenceFilter === 'non_p4' && p.is_p4) return false;
      if (profileFilter !== 'all' && p.profile !== profileFilter) return false;
      if (q) {
        return (
          p.player_name.toLowerCase().includes(q) ||
          p.school_name.toLowerCase().includes(q)
        );
      }
      return true;
    });

    list.sort((a, b) => {
      const va = a[sortKey] ?? 999999;
      const vb = b[sortKey] ?? 999999;
      return sortAsc ? Number(va) - Number(vb) : Number(vb) - Number(va);
    });
    return list;
  }, [players, search, minRounds, conferenceFilter, profileFilter, sortKey, sortAsc]);

  const pagePlayers = filteredPlayers.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const totalPages = Math.max(1, Math.ceil(filteredPlayers.length / PAGE_SIZE));

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc(!sortAsc);
    } else {
      setSortKey(key);
      setSortAsc(key === 'model_rank' || key === 'clippd_rank' || key === 'skill_alpha' || key === 'raw_avg_to_par' || key === 'volatility_sigma');
    }
    setPage(0);
  };

  const scatterPlayers = useMemo(() => {
    return players.filter(
      (p) => p.clippd_rank !== null && p.clippd_rank <= 250 && p.model_rank <= 250
    );
  }, [players]);

  const filteredTeams = useMemo(() => {
    const q = search.trim().toLowerCase();
    return teams.filter((t) => {
      if (conferenceFilter === 'p4' && !t.is_p4) return false;
      if (conferenceFilter === 'non_p4' && t.is_p4) return false;
      if (q) return t.school_name.toLowerCase().includes(q);
      return true;
    });
  }, [teams, search, conferenceFilter]);

  return (
    <div className="space-y-6">
      {/* Controls Bar */}
      <div className="rounded-2xl border border-slate-800 bg-[#0D1626] p-4 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setSubView('players')}
              className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
                subView === 'players'
                  ? 'bg-[#B3A369] text-[#070D17]'
                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
              }`}
            >
              Individual Golfers ({players.length.toLocaleString()})
            </button>
            <button
              onClick={() => setSubView('teams')}
              className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
                subView === 'teams'
                  ? 'bg-[#B3A369] text-[#070D17]'
                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
              }`}
            >
              Team Strength Rankings ({teams.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(0);
                }}
                placeholder="Search player or school..."
                className="w-56 rounded-xl border border-slate-700 bg-[#08101D] py-1.5 pl-8 pr-3 text-xs text-white placeholder-slate-500 focus:border-[#B3A369] focus:outline-none"
              />
            </div>

            <select
              value={conferenceFilter}
              onChange={(e) => {
                setConferenceFilter(e.target.value as typeof conferenceFilter);
                setPage(0);
              }}
              className="rounded-xl border border-slate-700 bg-[#08101D] px-3 py-1.5 text-xs text-slate-200 focus:border-[#B3A369] focus:outline-none"
            >
              <option value="all">All D-I Conferences</option>
              <option value="p4">Power-4 Only</option>
              <option value="non_p4">Non-P4 / Mid-Major</option>
            </select>

            {subView === 'players' && (
              <>
                <select
                  value={profileFilter}
                  onChange={(e) => {
                    setProfileFilter(e.target.value as typeof profileFilter);
                    setPage(0);
                  }}
                  className="rounded-xl border border-slate-700 bg-[#08101D] px-3 py-1.5 text-xs text-slate-200 focus:border-[#B3A369] focus:outline-none"
                >
                  <option value="all">All Consistency Types</option>
                  <option value="Steady Anchor">Steady Anchor (Low Swing)</option>
                  <option value="Balanced">Balanced (Normal Swing)</option>
                  <option value="High-Upside">High-Upside (Big Swing)</option>
                </select>

                <label className="flex items-center gap-2 rounded-xl border border-slate-700 bg-[#08101D] px-3 py-1.5 text-xs text-slate-300">
                  <Filter className="h-3.5 w-3.5 text-[#B3A369]" />
                  <span>Min Rds:</span>
                  <input
                    type="number"
                    min={1}
                    max={45}
                    value={minRounds}
                    onChange={(e) => {
                      setMinRounds(Math.max(1, Number(e.target.value) || 1));
                      setPage(0);
                    }}
                    className="w-12 bg-transparent font-mono-num text-white focus:outline-none"
                  />
                </label>
              </>
            )}
          </div>
        </div>
      </div>

      {subView === 'players' ? (
        <>
          {/* Hidden Gems vs Clippd Scatter */}
          <div className="rounded-2xl border border-slate-800 bg-[#0D1626] p-5 shadow-lg">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="flex items-center gap-2 text-base font-semibold text-white">
                  <Sparkles className="h-4 w-4 text-[#B3A369]" />
                  Spotting Underrated Players: Our Ranking vs. Clippd Ranking (Top 250)
                </h2>
                <p className="text-xs text-slate-400">
                  Green dots above the dashed line play tougher courses/fields than Clippd&apos;s ranking gives them credit for • Gold = Georgia Tech
                </p>
              </div>
              {hoveredDot && (
                <div className="rounded-lg border border-[#B3A369]/40 bg-[#08101D] px-3 py-1.5 text-xs">
                  <strong className="text-white">{hoveredDot.player_name}</strong>{' '}
                  <span className="text-[#B3A369]">({hoveredDot.school_name})</span> — Our Rank #{hoveredDot.model_rank} vs Clippd #{hoveredDot.clippd_rank} ({formatSigned(hoveredDot.skill_alpha, 2)} vs avg)
                </div>
              )}
            </div>

            <svg viewBox="0 0 760 220" className="w-full h-auto">
              <line x1={55} y1={185} x2={730} y2={15} stroke="#334155" strokeDasharray="4 4" />
              <line x1={55} y1={185} x2={730} y2={185} stroke="#475569" />
              <line x1={55} y1={15} x2={55} y2={185} stroke="#475569" />
              {[1, 50, 100, 150, 200, 250].map((v) => {
                const x = 55 + (v / 250) * 675;
                const y = 185 - (v / 250) * 170;
                return (
                  <g key={v}>
                    <text x={x} y={202} textAnchor="middle" className="fill-slate-500 text-[9px] font-mono-num">
                      #{v}
                    </text>
                    <text x={48} y={y + 3} textAnchor="end" className="fill-slate-500 text-[9px] font-mono-num">
                      #{v}
                    </text>
                  </g>
                );
              })}
              <text x={392} y={216} textAnchor="middle" className="fill-slate-400 text-[10px]">
                Course-Adjusted Rank (← better)
              </text>
              <text
                x={14}
                y={100}
                textAnchor="middle"
                transform="rotate(-90 14 100)"
                className="fill-slate-400 text-[10px]"
              >
                Clippd Rank
              </text>

              {scatterPlayers.map((p) => {
                const x = 55 + (p.model_rank / 250) * 675;
                const y = 185 - ((p.clippd_rank ?? 250) / 250) * 170;
                const isGt = p.school_name.toLowerCase().includes('georgia tech');
                const edge = (p.clippd_rank ?? 0) - p.model_rank;
                return (
                  <circle
                    key={p.player_id}
                    cx={x}
                    cy={y}
                    r={isGt ? 5.5 : 3.2}
                    fill={isGt ? '#EAAA00' : edge >= 25 ? '#10B981' : '#60A5FA'}
                    fillOpacity={isGt ? 1 : 0.65}
                    stroke={isGt ? '#FFFFFF' : 'none'}
                    strokeWidth={isGt ? 1.5 : 0}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredDot(p)}
                    onMouseLeave={() => setHoveredDot(null)}
                    onClick={() => onSelectPlayer(p)}
                  />
                );
              })}
            </svg>
          </div>

          {/* Player Table */}
          <div className="rounded-2xl border border-slate-800 bg-[#0D1626] p-5 shadow-lg">
            <div className="mb-3 flex items-center justify-between text-xs text-slate-400">
              <span>
                Showing <strong className="text-white">{filteredPlayers.length.toLocaleString()}</strong> golfers (click any player for full scorecard log)
              </span>
              <div className="flex items-center gap-2">
                <button
                  disabled={page === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  className="rounded-lg border border-slate-700 px-2.5 py-1 text-slate-300 disabled:opacity-40 hover:border-[#B3A369]"
                >
                  Prev
                </button>
                <span className="font-mono-num">
                  Page {page + 1} / {totalPages}
                </span>
                <button
                  disabled={page + 1 >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                  className="rounded-lg border border-slate-700 px-2.5 py-1 text-slate-300 disabled:opacity-40 hover:border-[#B3A369]"
                >
                  Next
                </button>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-800">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#111C30] text-[11px] uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-3 py-2.5">
                      <button onClick={() => toggleSort('model_rank')} className="inline-flex items-center gap-1 hover:text-white">
                        Rank <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-3 py-2.5">Player</th>
                    <th className="px-3 py-2.5">School</th>
                    <th className="px-3 py-2.5 text-center">
                      <button onClick={() => toggleSort('clippd_rank')} className="inline-flex items-center gap-1 hover:text-white">
                        Clippd <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-3 py-2.5 text-right">
                      <button onClick={() => toggleSort('rounds_played')} className="inline-flex items-center gap-1 hover:text-white">
                        Rds <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-3 py-2.5 text-right">
                      <button onClick={() => toggleSort('raw_avg_to_par')} className="inline-flex items-center gap-1 hover:text-white">
                        Raw Avg <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-3 py-2.5 text-right">
                      <button onClick={() => toggleSort('skill_alpha')} className="inline-flex items-center gap-1 hover:text-white">
                        Adj. Score <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-3 py-2.5 text-right">
                      <button onClick={() => toggleSort('volatility_sigma')} className="inline-flex items-center gap-1 hover:text-white">
                        Spread ± <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-3 py-2.5">Player Type</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {pagePlayers.map((p) => {
                    const isGt = p.school_name.toLowerCase().includes('georgia tech');
                    const edge = p.clippd_rank !== null ? p.clippd_rank - p.model_rank : null;
                    return (
                      <tr
                        key={p.player_id}
                        onClick={() => onSelectPlayer(p)}
                        className={`cursor-pointer transition-colors ${
                          isGt ? 'bg-[#B3A369]/15 hover:bg-[#B3A369]/25' : 'hover:bg-slate-800/50'
                        }`}
                      >
                        <td className="px-3 py-2.5 font-mono-num text-slate-300">#{p.model_rank}</td>
                        <td className="px-3 py-2.5 font-semibold text-white">{p.player_name}</td>
                        <td className="px-3 py-2.5 text-slate-300">
                          {p.school_name}
                          {!p.is_p4 && (
                            <span className="ml-1.5 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                              Mid-Major
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-center font-mono-num text-slate-400">
                          {p.clippd_rank !== null ? `#${p.clippd_rank}` : '—'}
                          {edge !== null && edge >= 25 && (
                            <span className="ml-1 text-[10px] text-emerald-400">(+{edge})</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num text-slate-200">{p.rounds_played}</td>
                        <td className={`px-3 py-2.5 text-right font-mono-num ${toParColor(p.raw_avg_to_par)}`}>
                          {formatSigned(p.raw_avg_to_par, 2)}
                        </td>
                        <td className={`px-3 py-2.5 text-right font-mono-num font-bold ${p.skill_alpha < 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {formatSigned(p.skill_alpha, 2)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num text-slate-200">
                          ±{p.volatility_sigma.toFixed(2)}
                        </td>
                        <td className="px-3 py-2.5">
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
        </>
      ) : (
        /* Team Power Rankings */
        <div className="rounded-2xl border border-slate-800 bg-[#0D1626] p-5 shadow-lg">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Trophy className="h-5 w-5 text-[#B3A369]" />
              <h2 className="text-base font-semibold text-white">
                D-I Men&apos;s Team Rankings (Projected 5-Man Starting Lineup Strength)
              </h2>
            </div>
            <span className="text-xs text-slate-400">{filteredTeams.length} teams with 5+ regulars</span>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-800">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#111C30] text-[11px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-3.5 py-2.5">Rank</th>
                  <th className="px-3.5 py-2.5">School</th>
                  <th className="px-3.5 py-2.5 text-right">Top-5 Avg (vs D-I)</th>
                  <th className="px-3.5 py-2.5 text-right">Avg Spread</th>
                  <th className="px-3.5 py-2.5">Projected 5-Man Lineup</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filteredTeams.slice(0, 75).map((t) => {
                  const isGt = t.school_name.toLowerCase().includes('georgia tech');
                  return (
                    <tr
                      key={t.school_name}
                      className={isGt ? 'bg-[#B3A369]/15' : 'hover:bg-slate-800/40'}
                    >
                      <td className="px-3.5 py-2.5 font-mono-num font-bold text-[#E5D599]">
                        #{t.power_rank}
                      </td>
                      <td className="px-3.5 py-2.5 font-semibold text-white">
                        {t.school_name}
                        {isGt && (
                          <span className="ml-2 rounded bg-[#B3A369] px-1.5 py-0.5 text-[10px] font-bold text-[#070D17]">
                            GT
                          </span>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono-num font-bold text-emerald-400">
                        {formatSigned(t.top5_avg_alpha, 2)}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono-num text-slate-200">
                        ±{t.top5_avg_sigma.toFixed(2)}
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div className="flex flex-wrap gap-1.5">
                          {t.top5_players.map((pl) => (
                            <span
                              key={pl.player_id}
                              className="rounded border border-slate-700/80 bg-slate-900 px-2 py-0.5 text-[11px] text-slate-300"
                            >
                              {pl.player_name.split(' ').slice(-1)[0]}{' '}
                              <span className="font-mono-num text-emerald-400">
                                {formatSigned(pl.skill_alpha, 2)}
                              </span>
                            </span>
                          ))}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
