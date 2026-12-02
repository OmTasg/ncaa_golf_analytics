import React, { useMemo, useState } from 'react';
import { Calendar, Search, Flame, Wind } from 'lucide-react';
import { RoundDifficulty, TournamentSummary } from '../types';
import { formatSigned, formatToPar, toParColor } from '../lib/format';

interface TournamentsTabProps {
  tournaments: TournamentSummary[];
  roundDifficulty: RoundDifficulty[];
  onSelectTournament: (tid: string) => void;
}

export const TournamentsTab: React.FC<TournamentsTabProps> = ({
  tournaments,
  roundDifficulty,
  onSelectTournament,
}) => {
  const [search, setSearch] = useState('');
  const [onlyGt, setOnlyGt] = useState(false);
  const [sortBy, setSortBy] = useState<'date' | 'hardest' | 'easiest' | 'field'>('date');

  const toughestRounds = useMemo(
    () =>
      [...roundDifficulty]
        .filter((r) => r.players >= 30)
        .sort((a, b) => b.difficulty_beta - a.difficulty_beta)
        .slice(0, 8),
    [roundDifficulty]
  );

  const easiestRounds = useMemo(
    () =>
      [...roundDifficulty]
        .filter((r) => r.players >= 30)
        .sort((a, b) => a.difficulty_beta - b.difficulty_beta)
        .slice(0, 8),
    [roundDifficulty]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = tournaments.filter((t) => {
      if (onlyGt && !t.gt_competed) return false;
      if (q) {
        return (
          t.tournament_name.toLowerCase().includes(q) ||
          (t.winner ?? '').toLowerCase().includes(q)
        );
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'date') {
        return (b.start_date ?? '').localeCompare(a.start_date ?? '');
      }
      if (sortBy === 'hardest') {
        return (b.avg_difficulty_beta ?? -99) - (a.avg_difficulty_beta ?? -99);
      }
      if (sortBy === 'easiest') {
        return (a.avg_difficulty_beta ?? 99) - (b.avg_difficulty_beta ?? 99);
      }
      return (a.field_avg_alpha ?? 99) - (b.field_avg_alpha ?? 99);
    });
    return list;
  }, [tournaments, search, onlyGt, sortBy]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-800 bg-[#0D1626] p-5 shadow-lg">
          <div className="flex items-center gap-2 text-sm font-semibold text-white mb-1">
            <Flame className="h-4 w-4 text-rose-400" />
            Toughest Tracks &amp; Weather Rounds
          </div>
          <p className="text-xs text-slate-400 mb-4">
            Rounds that played hardest after accounting for how strong the field was (30+ players)
          </p>
          <div className="space-y-2">
            {toughestRounds.map((r) => (
              <button
                key={r.round_key}
                onClick={() => onSelectTournament(r.tournament_id)}
                className="w-full flex items-center justify-between rounded-xl border border-slate-800/80 bg-[#09101D] px-3.5 py-2 text-left text-xs hover:border-rose-400/50 transition"
              >
                <div className="truncate pr-3">
                  <span className="font-semibold text-white">{r.tournament_name}</span>{' '}
                  <span className="font-mono-num text-[#B3A369]">R{r.round_num}</span>
                  {r.gt_competed && (
                    <span className="ml-2 rounded bg-[#B3A369]/20 px-1.5 py-0.5 text-[10px] text-[#E5D599]">
                      GT
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3 font-mono-num shrink-0">
                  <span className="text-slate-400">Field Avg: {formatSigned(r.avg_to_par, 1)}</span>
                  <span className="font-bold text-rose-400">
                    +{r.difficulty_beta.toFixed(1)} Harder
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#0D1626] p-5 shadow-lg">
          <div className="flex items-center gap-2 text-sm font-semibold text-white mb-1">
            <Wind className="h-4 w-4 text-emerald-400" />
            Lowest-Scoring Rounds (Birdie Fests)
          </div>
          <p className="text-xs text-slate-400 mb-4">
            Rounds that played easiest relative to the strength of the field (30+ players)
          </p>
          <div className="space-y-2">
            {easiestRounds.map((r) => (
              <button
                key={r.round_key}
                onClick={() => onSelectTournament(r.tournament_id)}
                className="w-full flex items-center justify-between rounded-xl border border-slate-800/80 bg-[#09101D] px-3.5 py-2 text-left text-xs hover:border-emerald-400/50 transition"
              >
                <div className="truncate pr-3">
                  <span className="font-semibold text-white">{r.tournament_name}</span>{' '}
                  <span className="font-mono-num text-[#B3A369]">R{r.round_num}</span>
                  {r.gt_competed && (
                    <span className="ml-2 rounded bg-[#B3A369]/20 px-1.5 py-0.5 text-[10px] text-[#E5D599]">
                      GT
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3 font-mono-num shrink-0">
                  <span className="text-slate-400">Field Avg: {formatSigned(r.avg_to_par, 1)}</span>
                  <span className="font-bold text-emerald-400">
                    {r.difficulty_beta.toFixed(1)} Easier
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Full Tournaments Browser */}
      <div className="rounded-2xl border border-slate-800 bg-[#0D1626] p-5 shadow-lg">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search tournament or winner..."
                className="w-60 rounded-xl border border-slate-700 bg-[#08101D] py-1.5 pl-8 pr-3 text-xs text-white placeholder-slate-500 focus:border-[#B3A369] focus:outline-none"
              />
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="rounded-xl border border-slate-700 bg-[#08101D] px-3 py-1.5 text-xs text-slate-200 focus:border-[#B3A369] focus:outline-none"
            >
              <option value="date">Sort: Most Recent</option>
              <option value="hardest">Sort: Toughest Courses</option>
              <option value="easiest">Sort: Easiest Courses</option>
              <option value="field">Sort: Strongest Fields</option>
            </select>

            <label className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#08101D] px-3 py-1.5 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyGt}
                onChange={(e) => setOnlyGt(e.target.checked)}
                className="accent-[#B3A369]"
              />
              Georgia Tech Events Only (16)
            </label>
          </div>
          <span className="text-xs text-slate-400">
            Showing <strong className="text-white">{filtered.length}</strong> of {tournaments.length} events (click any event for team &amp; player leaderboards)
          </span>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-800 max-h-[540px] overflow-y-auto">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-[#111C30] text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-3.5 py-2.5">Tournament</th>
                <th className="px-3 py-2.5">Dates</th>
                <th className="px-3 py-2.5 text-center">Teams / Golfers</th>
                <th className="px-3 py-2.5 text-right">Field Strength</th>
                <th className="px-3 py-2.5 text-right">Course Toughness</th>
                <th className="px-3 py-2.5">Team Champion</th>
                <th className="px-3 py-2.5 text-right">GT Finish</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filtered.map((t) => (
                <tr
                  key={t.tournament_id}
                  onClick={() => onSelectTournament(t.tournament_id)}
                  className={`cursor-pointer transition-colors ${
                    t.gt_competed
                      ? 'bg-[#B3A369]/10 hover:bg-[#B3A369]/20'
                      : 'hover:bg-slate-800/50'
                  }`}
                >
                  <td className="px-3.5 py-2.5 font-semibold text-white">
                    {t.tournament_name}
                    {t.gt_competed && (
                      <span className="ml-2 rounded bg-[#B3A369] px-1.5 py-0.5 text-[10px] font-bold text-[#070D17]">
                        GT
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-slate-400 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3 w-3 text-slate-500" />
                      {t.date_info || '—'}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-center font-mono-num text-slate-300">
                    {t.teams_count} / {t.players_count}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono-num text-sky-400">
                    {formatSigned(t.field_avg_alpha, 2)}
                  </td>
                  <td className={`px-3 py-2.5 text-right font-mono-num font-bold ${(t.avg_difficulty_beta ?? 0) > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                    {t.avg_difficulty_beta !== null
                      ? `${formatSigned(t.avg_difficulty_beta, 1)} str`
                      : '—'}
                  </td>
                  <td className="px-3 py-2.5 text-slate-200">{t.winner || '—'}</td>
                  <td className="px-3 py-2.5 text-right font-mono-num">
                    {t.gt_competed ? (
                      <span className={`font-bold ${toParColor(t.gt_total_to_par)}`}>
                        {t.gt_finish} ({formatToPar(t.gt_total_to_par)})
                      </span>
                    ) : (
                      <span className="text-slate-600">—</span>
                    )}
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
