import React, { useEffect, useState } from 'react';
import { X, Trophy, Users, Calendar } from 'lucide-react';
import { TournamentDetailData } from '../types';
import { formatSigned, formatToPar, toParColor } from '../lib/format';

interface TournamentModalProps {
  tournamentId: string | null;
  onClose: () => void;
}

const tourneyCache = new Map<string, TournamentDetailData>();

export const TournamentModal: React.FC<TournamentModalProps> = ({
  tournamentId,
  onClose,
}) => {
  const [data, setData] = useState<TournamentDetailData | null>(null);
  const [view, setView] = useState<'teams' | 'players'>('teams');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!tournamentId) return;
    let cancelled = false;

    const load = async () => {
      if (tourneyCache.has(tournamentId)) {
        const cached = tourneyCache.get(tournamentId)!;
        setData(cached);
        setView(cached.teams.length > 0 ? 'teams' : 'players');
        return;
      }
      setLoading(true);
      try {
        const resp = await fetch(`/data/tournaments/${tournamentId}.json`);
        const json = (await resp.json()) as TournamentDetailData;
        tourneyCache.set(tournamentId, json);
        if (!cancelled) {
          setData(json);
          setView(json.teams.length > 0 ? 'teams' : 'players');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [tournamentId]);

  if (!tournamentId) return null;

  const roundKeys = data
    ? Object.keys(data.round_betas).sort((a, b) => Number(a) - Number(b))
    : [];

  const sortedTeams = data
    ? [...data.teams].sort((a, b) => (a.total_to_par ?? 9999) - (b.total_to_par ?? 9999))
    : [];

  const sortedPlayers = data
    ? [...data.players].sort((a, b) => (a.total_to_par ?? 9999) - (b.total_to_par ?? 9999))
    : [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[#B3A369]/40 bg-[#0B1322] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-slate-800 bg-gradient-to-r from-[#003057]/80 via-[#0B1322] to-[#0B1322] px-6 py-5">
          <div>
            {data?.tournament.date_info && (
              <div className="flex items-center gap-1.5 text-xs text-[#B3A369]">
                <Calendar className="h-3.5 w-3.5" /> {data.tournament.date_info}
              </div>
            )}
            <h2 className="mt-1 text-xl font-bold text-white">
              {data?.tournament.tournament_name ?? 'Loading Tournament...'}
            </h2>
            {data && roundKeys.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-2">
                {roundKeys.map((rk) => {
                  const beta = data.round_betas[rk];
                  return (
                    <span
                      key={rk}
                      className="rounded-md border border-slate-700/80 bg-slate-900/90 px-2.5 py-1 font-mono-num text-[11px] text-slate-300"
                    >
                      R{rk} Course Toughness:{' '}
                      <strong className={beta > 0 ? 'text-rose-400' : 'text-emerald-400'}>
                        {formatSigned(beta, 1)} str
                      </strong>
                    </span>
                  );
                })}
              </div>
            )}
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex items-center justify-between border-b border-slate-800 bg-[#09101D] px-6 py-3">
          <div className="flex gap-2">
            <button
              onClick={() => setView('teams')}
              disabled={!data?.teams.length}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                view === 'teams'
                  ? 'bg-[#B3A369] text-[#070D17]'
                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800 disabled:opacity-40'
              }`}
            >
              <Trophy className="h-3.5 w-3.5" />
              Team Leaderboard ({data?.teams.length ?? 0})
            </button>
            <button
              onClick={() => setView('players')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                view === 'players'
                  ? 'bg-[#B3A369] text-[#070D17]'
                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              Individual Leaderboard ({data?.players.length ?? 0})
            </button>
          </div>
          <span className="text-[11px] text-slate-400">
            Positive course toughness = played harder than an average D-I course
          </span>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4">
          {loading || !data ? (
            <div className="py-12 text-center text-sm text-slate-400">Loading leaderboard...</div>
          ) : view === 'teams' ? (
            <div className="overflow-x-auto rounded-xl border border-slate-800">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#111C30] text-[11px] uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-3 py-2.5">Pos</th>
                    <th className="px-3 py-2.5">School</th>
                    <th className="px-3 py-2.5 text-center">Clippd Rank</th>
                    {roundKeys.map((rk) => (
                      <th key={rk} className="px-3 py-2.5 text-right">
                        R{rk}
                      </th>
                    ))}
                    <th className="px-3 py-2.5 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {sortedTeams.map((t, idx) => {
                    const isGt = t.school_name.toLowerCase().includes('georgia tech');
                    return (
                      <tr
                        key={idx}
                        className={
                          isGt
                            ? 'bg-[#B3A369]/15 font-semibold'
                            : 'hover:bg-slate-800/40 transition-colors'
                        }
                      >
                        <td className="px-3 py-2 font-mono-num text-slate-300">
                          {t.team_finish || idx + 1}
                        </td>
                        <td className="px-3 py-2 text-white">
                          {t.school_name}
                          {isGt && (
                            <span className="ml-2 rounded bg-[#B3A369] px-1.5 py-0.5 text-[10px] font-bold text-[#070D17]">
                              GT
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-center font-mono-num text-slate-400">
                          {t.team_rank ? `#${t.team_rank}` : '—'}
                        </td>
                        {roundKeys.map((rk) => (
                          <td
                            key={rk}
                            className={`px-3 py-2 text-right font-mono-num ${toParColor(t.rounds[rk])}`}
                          >
                            {formatToPar(t.rounds[rk])}
                          </td>
                        ))}
                        <td className={`px-3 py-2 text-right font-mono-num font-bold ${toParColor(t.total_to_par)}`}>
                          {formatToPar(t.total_to_par)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-800">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#111C30] text-[11px] uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-3 py-2.5">Pos</th>
                    <th className="px-3 py-2.5">Golfer</th>
                    <th className="px-3 py-2.5">School</th>
                    <th className="px-3 py-2.5 text-right">Adj. Rating</th>
                    {roundKeys.map((rk) => (
                      <th key={rk} className="px-3 py-2.5 text-right">
                        R{rk}
                      </th>
                    ))}
                    <th className="px-3 py-2.5 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {sortedPlayers.map((p, idx) => {
                    const isGt = p.school_name.toLowerCase().includes('georgia tech');
                    return (
                      <tr
                        key={p.player_id}
                        className={
                          isGt
                            ? 'bg-[#B3A369]/15 font-semibold'
                            : 'hover:bg-slate-800/40 transition-colors'
                        }
                      >
                        <td className="px-3 py-2 font-mono-num text-slate-300">
                          {p.tourney_finish || idx + 1}
                        </td>
                        <td className="px-3 py-2 text-white">
                          {p.player_name}
                          {p.is_individual && (
                            <span className="ml-1.5 rounded bg-slate-800 px-1 py-0.5 text-[10px] text-slate-400">
                              IND
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-slate-300">{p.school_name}</td>
                        <td className="px-3 py-2 text-right font-mono-num text-[#B3A369]">
                          {formatSigned(p.skill_alpha, 2)}
                        </td>
                        {roundKeys.map((rk) => {
                          const cell = p.rounds[rk];
                          return (
                            <td
                              key={rk}
                              className={`px-3 py-2 text-right font-mono-num ${
                                cell?.status === 'COMPLETED'
                                  ? toParColor(cell.to_par)
                                  : 'text-amber-400'
                              }`}
                            >
                              {!cell
                                ? '—'
                                : cell.status === 'COMPLETED'
                                ? formatToPar(cell.to_par)
                                : cell.status}
                            </td>
                          );
                        })}
                        <td className={`px-3 py-2 text-right font-mono-num font-bold ${toParColor(p.total_to_par)}`}>
                          {formatToPar(p.total_to_par)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
