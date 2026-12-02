import React, { useEffect, useState } from 'react';
import { X, Calendar, Award, Activity, Flag } from 'lucide-react';
import { PlayerRating, PlayerRoundEntry } from '../types';
import {
  formatSigned,
  formatToPar,
  playerBucketId,
  profileBadgeClass,
  toParColor,
} from '../lib/format';

interface PlayerModalProps {
  player: PlayerRating | null;
  onClose: () => void;
  onSelectTournament?: (tid: string) => void;
}

const bucketCache = new Map<number, Record<string, PlayerRoundEntry[]>>();

export const PlayerModal: React.FC<PlayerModalProps> = ({
  player,
  onClose,
  onSelectTournament,
}) => {
  const [rounds, setRounds] = useState<PlayerRoundEntry[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!player) return;
    let cancelled = false;
    const bId = playerBucketId(player.player_id);

    const load = async () => {
      if (bucketCache.has(bId)) {
        const cached = bucketCache.get(bId)!;
        setRounds(cached[player.player_id] ?? []);
        return;
      }
      setLoading(true);
      try {
        const resp = await fetch(`/data/players_rounds/bucket_${bId}.json`);
        const json = (await resp.json()) as Record<string, PlayerRoundEntry[]>;
        bucketCache.set(bId, json);
        if (!cancelled) {
          setRounds(json[player.player_id] ?? []);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [player]);

  if (!player) return null;

  const byTourney = new Map<
    string,
    {
      tournament_id: string;
      tournament_name: string;
      date_info: string;
      finish: string;
      is_individual: boolean;
      pts: number | null;
      rounds: PlayerRoundEntry[];
    }
  >();

  for (const r of rounds) {
    if (!byTourney.has(r.tournament_id)) {
      byTourney.set(r.tournament_id, {
        tournament_id: r.tournament_id,
        tournament_name: r.tournament_name,
        date_info: r.date_info,
        finish: r.tourney_finish,
        is_individual: r.is_individual,
        pts: r.pts,
        rounds: [],
      });
    }
    byTourney.get(r.tournament_id)!.rounds.push(r);
  }

  const completedScores = rounds
    .filter((r) => r.status === 'COMPLETED' && r.to_par !== null)
    .map((r) => r.to_par as number);
  const underParCount = completedScores.filter((s) => s < 0).length;
  const lowRound = completedScores.length ? Math.min(...completedScores) : null;
  const highRound = completedScores.length ? Math.max(...completedScores) : null;
  const schedAdj = player.skill_alpha - player.raw_avg_to_par;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#B3A369]/40 bg-[#0B1322] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-slate-800 bg-gradient-to-r from-[#003057]/80 via-[#0B1322] to-[#0B1322] px-6 py-5">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="rounded-md bg-[#B3A369]/20 px-2 py-0.5 font-mono-num text-xs font-semibold text-[#E5D599] border border-[#B3A369]/40">
                National #{player.model_rank}
              </span>
              {player.clippd_rank !== null && (
                <span className="rounded-md bg-slate-800 px-2 py-0.5 font-mono-num text-xs text-slate-300 border border-slate-700">
                  Clippd #{player.clippd_rank}
                </span>
              )}
              <span className={`rounded-md px-2 py-0.5 text-xs font-medium ${profileBadgeClass(player.profile)}`}>
                {player.profile}
              </span>
              <span className="rounded-md bg-slate-800/80 px-2 py-0.5 text-xs text-slate-400">
                {player.is_p4 ? 'Power-4' : 'Non-P4 / Mid-Major'}
              </span>
            </div>
            <h2 className="mt-2 text-2xl font-bold text-white">{player.player_name}</h2>
            <p className="text-sm text-[#B3A369] font-medium">{player.school_name}</p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 border-b border-slate-800/80 bg-[#09101D] px-6 py-4 sm:grid-cols-5">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-slate-400">Adj. Score (vs D-I)</div>
            <div className={`font-mono-num text-lg font-bold ${player.skill_alpha < 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
              {formatSigned(player.skill_alpha, 2)}
            </div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wider text-slate-400">Round Spread</div>
            <div className="font-mono-num text-lg font-bold text-slate-100">
              ±{player.volatility_sigma.toFixed(2)}
            </div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wider text-slate-400">Raw Avg</div>
            <div className="font-mono-num text-lg font-bold text-slate-200">
              {formatSigned(player.raw_avg_to_par, 2)}
            </div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wider text-slate-400">Schedule Credit</div>
            <div className="font-mono-num text-lg font-bold text-[#B3A369]">
              {formatSigned(schedAdj, 2)}
            </div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wider text-slate-400">Rounds / Under Par</div>
            <div className="font-mono-num text-lg font-bold text-slate-100">
              {player.rounds_played}{' '}
              <span className="text-xs font-normal text-slate-400">
                ({underParCount} under)
              </span>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {completedScores.length > 0 && (
            <div className="rounded-xl border border-slate-800 bg-[#0E1729] p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
                  <Activity className="h-4 w-4 text-[#B3A369]" />
                  Round-by-Round Scoring Form ({completedScores.length} rounds)
                </div>
                <div className="flex items-center gap-4 font-mono-num text-xs text-slate-400">
                  <span>
                    Low Round:{' '}
                    <strong className={toParColor(lowRound)}>{formatToPar(lowRound)}</strong>
                  </span>
                  <span>
                    High Round:{' '}
                    <strong className={toParColor(highRound)}>{formatToPar(highRound)}</strong>
                  </span>
                </div>
              </div>
              <div className="flex h-24 items-center gap-1 overflow-x-auto pb-1">
                {completedScores.map((sc, idx) => {
                  const clamped = Math.max(-10, Math.min(10, sc));
                  const pct = (Math.abs(clamped) / 10) * 44;
                  const isUnder = sc < 0;
                  const isEven = sc === 0;
                  return (
                    <div
                      key={idx}
                      className="group relative flex h-full min-w-[10px] flex-1 flex-col items-center justify-center"
                      title={`Round ${idx + 1}: ${formatToPar(sc)}`}
                    >
                      <div className="h-[1px] w-full bg-slate-700/60 absolute top-1/2" />
                      {isEven ? (
                        <div className="h-1.5 w-full rounded-full bg-slate-400 z-10" />
                      ) : isUnder ? (
                        <div
                          className="w-full max-w-[14px] rounded-t bg-emerald-400/85 group-hover:bg-emerald-300 z-10"
                          style={{
                            height: `${Math.max(4, pct)}%`,
                            marginBottom: `${Math.max(4, pct)}%`,
                          }}
                        />
                      ) : (
                        <div
                          className="w-full max-w-[14px] rounded-b bg-rose-400/85 group-hover:bg-rose-300 z-10"
                          style={{
                            height: `${Math.max(4, pct)}%`,
                            marginTop: `${Math.max(4, pct)}%`,
                          }}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="mt-1 flex justify-between text-[10px] text-slate-500">
                <span>Earliest</span>
                <span>Green above line = under par | Red below = over par</span>
                <span>Most Recent</span>
              </div>
            </div>
          )}

          <div>
            <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-200">
              <Award className="h-4 w-4 text-[#B3A369]" />
              Tournament Scorecards ({byTourney.size} events)
            </h3>

            {loading ? (
              <div className="py-8 text-center text-sm text-slate-400">
                Loading scorecards...
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#111C30] text-[11px] uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="px-4 py-2.5">Tournament</th>
                      <th className="px-3 py-2.5">Date</th>
                      <th className="px-3 py-2.5 text-center">Finish</th>
                      <th className="px-3 py-2.5 text-center">Rounds</th>
                      <th className="px-3 py-2.5 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {Array.from(byTourney.values()).map((t) => {
                      const comp = t.rounds
                        .filter((r) => r.status === 'COMPLETED' && r.to_par !== null)
                        .map((r) => r.to_par as number);
                      const tot = comp.length ? comp.reduce((a, b) => a + b, 0) : null;
                      return (
                        <tr
                          key={t.tournament_id}
                          className="hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="px-4 py-2.5 font-medium text-slate-100">
                            {onSelectTournament ? (
                              <button
                                onClick={() => onSelectTournament(t.tournament_id)}
                                className="text-left hover:text-[#EAAA00] hover:underline flex items-center gap-1.5"
                              >
                                <Flag className="h-3 w-3 text-[#B3A369] shrink-0" />
                                <span>{t.tournament_name}</span>
                              </button>
                            ) : (
                              t.tournament_name
                            )}
                            {t.is_individual && (
                              <span className="ml-2 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                                IND
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-slate-400 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3 w-3 text-slate-500" />
                              {t.date_info || '—'}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-center font-mono-num text-slate-200">
                            {t.finish || '—'}
                          </td>
                          <td className="px-3 py-2.5 text-center">
                            <div className="inline-flex items-center gap-1.5 font-mono-num">
                              {t.rounds.map((r, i) => (
                                <span
                                  key={i}
                                  className={`rounded px-1.5 py-0.5 text-[11px] bg-slate-900 border border-slate-800 ${
                                    r.status === 'COMPLETED'
                                      ? toParColor(r.to_par)
                                      : 'text-amber-400'
                                  }`}
                                >
                                  {r.status === 'COMPLETED' ? formatToPar(r.to_par) : r.status}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className={`px-3 py-2.5 text-right font-mono-num font-bold ${toParColor(tot)}`}>
                            {formatToPar(tot)}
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
    </div>
  );
};
