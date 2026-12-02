import React, { useMemo, useState } from 'react';
import {
  Swords,
  RotateCcw,
  Zap,
  CheckCircle2,
  ArrowRight,
  Play,
  FastForward,
  BarChart3,
} from 'lucide-react';
import { PlayerRating, TeamRanking } from '../types';
import {
  exactTeamWinProb,
  getDefaultTop5,
  h2hWinProb,
  Leader,
  rankGtCounterOptions,
  rankGtLeadOptions,
  rankOppLeadOptions,
  SimulatedMatchHoleByHole,
  simulateMatch18Holes,
  solveScurve,
} from '../lib/scurve';
import { formatSigned } from '../lib/format';

interface MatchPlayTabProps {
  allPlayers: PlayerRating[];
  teams: TeamRanking[];
  gtRoster: PlayerRating[];
}

interface LockedMatch {
  matchNum: number;
  leader: Leader;
  gtIdx: number;
  oppIdx: number;
  winProb: number;
}

export const MatchPlayTab: React.FC<MatchPlayTabProps> = ({
  allPlayers,
  teams,
  gtRoster,
}) => {
  const defaultOpp = useMemo(
    () => teams.find((t) => !t.school_name.toLowerCase().includes('georgia tech'))?.school_name ?? 'Auburn',
    [teams]
  );

  const [oppSchool, setOppSchool] = useState(defaultOpp);
  const [gtCustomIds, setGtCustomIds] = useState<string[]>(() =>
    getDefaultTop5(gtRoster, 12).map((p) => p.player_id)
  );

  // Draft state (matches match_play_sim.py step-by-step flow)
  const [firstLeader, setFirstLeader] = useState<Leader>('GT');
  const [lockedMatches, setLockedMatches] = useState<LockedMatch[]>([]);
  const [pendingOppPick, setPendingOppPick] = useState<number | null>(null);
  const [pendingGtPick, setPendingGtPick] = useState<number | null>(null);

  // Round-by-round 18-hole live simulation state
  const [simMatches, setSimMatches] = useState<SimulatedMatchHoleByHole[] | null>(null);
  const [thruHole, setThruHole] = useState<number>(0);
  const [monteCarlo, setMonteCarlo] = useState<{
    trials: number;
    gtWins: number;
    scorelines: Record<string, number>;
  } | null>(null);

  const oppRoster = useMemo(
    () => allPlayers.filter((p) => p.school_name === oppSchool).sort((a, b) => a.skill_alpha - b.skill_alpha),
    [allPlayers, oppSchool]
  );

  const gtLineup = useMemo(() => {
    const map = new Map(gtRoster.map((p) => [p.player_id, p]));
    return gtCustomIds.map((id) => map.get(id)).filter((p): p is PlayerRating => Boolean(p));
  }, [gtRoster, gtCustomIds]);

  const oppLineup = useMemo(() => getDefaultTop5(oppRoster, 12), [oppRoster]);

  const resetDraft = (newLeader?: Leader) => {
    if (newLeader) setFirstLeader(newLeader);
    setLockedMatches([]);
    setPendingOppPick(null);
    setPendingGtPick(null);
    setSimMatches(null);
    setThruHole(0);
    setMonteCarlo(null);
  };

  const handleOppChange = (school: string) => {
    setOppSchool(school);
    resetDraft();
  };

  const handleSwapGtSlot = (slotIdx: number, newPid: string) => {
    setGtCustomIds((prev) => {
      const next = [...prev];
      const existingIdx = next.indexOf(newPid);
      if (existingIdx !== -1) next[existingIdx] = next[slotIdx];
      next[slotIdx] = newPid;
      return next;
    });
    resetDraft();
  };

  const probMatrix = useMemo(() => {
    if (gtLineup.length < 5 || oppLineup.length < 5) return [];
    return gtLineup.map((g) =>
      oppLineup.map((o) =>
        h2hWinProb(g.skill_alpha, g.volatility_sigma, o.skill_alpha, o.volatility_sigma)
      )
    );
  }, [gtLineup, oppLineup]);

  const preDraft = useMemo(() => {
    if (probMatrix.length !== 5) return null;
    const all = [0, 1, 2, 3, 4];
    const pFirst = solveScurve(all, all, 'GT', probMatrix, []);
    const pDefer = solveScurve(all, all, 'OPP', probMatrix, []);
    const pNaive = exactTeamWinProb([0, 1, 2, 3, 4].map((i) => probMatrix[i][i]));
    return {
      pFirst,
      pDefer,
      pNaive,
      rec: pFirst >= pDefer ? ('PUT UP FIRST' as const) : ('DEFER' as const),
      edgeVsNaive: Math.max(pFirst, pDefer) - pNaive,
    };
  }, [probMatrix]);

  const currentMatchNum = lockedMatches.length + 1;
  const gtAvail = useMemo(() => {
    const used = new Set(lockedMatches.map((m) => m.gtIdx));
    return [0, 1, 2, 3, 4].filter((i) => !used.has(i));
  }, [lockedMatches]);

  const oppAvail = useMemo(() => {
    const used = new Set(lockedMatches.map((m) => m.oppIdx));
    return [0, 1, 2, 3, 4].filter((i) => !used.has(i));
  }, [lockedMatches]);

  const lockedProbs = useMemo(() => lockedMatches.map((m) => m.winProb), [lockedMatches]);

  const currentLeader: Leader =
    currentMatchNum % 2 === 1 ? firstLeader : firstLeader === 'GT' ? 'OPP' : 'GT';

  const gtLeadOptions = useMemo(() => {
    if (probMatrix.length !== 5 || currentMatchNum > 4 || currentLeader !== 'GT') return [];
    return rankGtLeadOptions(gtAvail, oppAvail, probMatrix, lockedProbs);
  }, [probMatrix, currentMatchNum, currentLeader, gtAvail, oppAvail, lockedProbs]);

  const gtCounterOptions = useMemo(() => {
    if (
      probMatrix.length !== 5 ||
      currentMatchNum > 4 ||
      currentLeader !== 'OPP' ||
      pendingOppPick === null
    )
      return [];
    return rankGtCounterOptions(pendingOppPick, gtAvail, oppAvail, probMatrix, lockedProbs);
  }, [probMatrix, currentMatchNum, currentLeader, pendingOppPick, gtAvail, oppAvail, lockedProbs]);

  const oppLeadOptions = useMemo(() => {
    if (probMatrix.length !== 5 || currentMatchNum > 4 || currentLeader !== 'OPP') return [];
    return rankOppLeadOptions(gtAvail, oppAvail, probMatrix, lockedProbs);
  }, [probMatrix, currentMatchNum, currentLeader, gtAvail, oppAvail, lockedProbs]);

  const lockMatch = (gIdx: number, oIdx: number) => {
    const p = probMatrix[gIdx][oIdx];
    const nextLocked: LockedMatch[] = [
      ...lockedMatches,
      {
        matchNum: currentMatchNum,
        leader: currentLeader,
        gtIdx: gIdx,
        oppIdx: oIdx,
        winProb: p,
      },
    ];
    if (nextLocked.length === 4) {
      const usedG = new Set(nextLocked.map((m) => m.gtIdx));
      const usedO = new Set(nextLocked.map((m) => m.oppIdx));
      const g5 = [0, 1, 2, 3, 4].find((i) => !usedG.has(i))!;
      const o5 = [0, 1, 2, 3, 4].find((i) => !usedO.has(i))!;
      nextLocked.push({
        matchNum: 5,
        leader: firstLeader,
        gtIdx: g5,
        oppIdx: o5,
        winProb: probMatrix[g5][o5],
      });
    }
    setLockedMatches(nextLocked);
    setPendingGtPick(null);
    setPendingOppPick(null);
    setSimMatches(null);
    setThruHole(0);
    setMonteCarlo(null);
  };

  const autoSimulateOptimal = () => {
    if (probMatrix.length !== 5) return;
    const bestStart: Leader = preDraft && preDraft.pFirst >= preDraft.pDefer ? 'GT' : 'OPP';
    let gAv = [0, 1, 2, 3, 4];
    let oAv = [0, 1, 2, 3, 4];
    const matches: LockedMatch[] = [];
    const probs: number[] = [];
    let ldr: Leader = bestStart;

    for (let m = 1; m <= 4; m++) {
      let gPick = gAv[0];
      let oPick = oAv[0];
      if (ldr === 'GT') {
        const opts = rankGtLeadOptions(gAv, oAv, probMatrix, probs);
        gPick = opts[0].gtIndex;
        oPick = opts[0].expectedOppCounter;
      } else {
        const oppOpts = rankOppLeadOptions(gAv, oAv, probMatrix, probs);
        oPick = oppOpts[0].oppIndex;
        const gtOpts = rankGtCounterOptions(oPick, gAv, oAv, probMatrix, probs);
        gPick = gtOpts[0].gtIndex;
      }
      const p = probMatrix[gPick][oPick];
      matches.push({ matchNum: m, leader: ldr, gtIdx: gPick, oppIdx: oPick, winProb: p });
      probs.push(p);
      gAv = gAv.filter((x) => x !== gPick);
      oAv = oAv.filter((x) => x !== oPick);
      ldr = ldr === 'GT' ? 'OPP' : 'GT';
    }
    const g5 = gAv[0];
    const o5 = oAv[0];
    matches.push({ matchNum: 5, leader: bestStart, gtIdx: g5, oppIdx: o5, winProb: probMatrix[g5][o5] });
    setFirstLeader(bestStart);
    setLockedMatches(matches);
    setPendingGtPick(null);
    setPendingOppPick(null);
    setSimMatches(null);
    setThruHole(0);
    setMonteCarlo(null);
  };

  // Start or advance the 18-hole round simulation
  const startNewRoundSim = (jumpToHole: number) => {
    if (lockedMatches.length !== 5) return;
    const sims = lockedMatches.map((m) =>
      simulateMatch18Holes(gtLineup[m.gtIdx], oppLineup[m.oppIdx])
    );
    setSimMatches(sims);
    setThruHole(jumpToHole);
  };

  const advanceSimHoles = (delta: number) => {
    if (!simMatches) {
      startNewRoundSim(delta);
      return;
    }
    const maxHole = Math.max(...simMatches.map((s) => s.clinchedHole));
    setThruHole((h) => Math.min(maxHole, h + delta));
  };

  const run1000Trials = () => {
    if (lockedMatches.length !== 5) return;
    const counts: Record<string, number> = {
      '5-0': 0,
      '4-1': 0,
      '3-2': 0,
      '2-3': 0,
      '1-4': 0,
      '0-5': 0,
    };
    let gtWins = 0;
    const trials = 1000;
    for (let t = 0; t < trials; t++) {
      let gw = 0;
      for (const m of lockedMatches) {
        if (Math.random() < m.winProb) gw++;
      }
      if (gw >= 3) gtWins++;
      counts[`${gw}-${5 - gw}`]++;
    }
    setMonteCarlo({ trials, gtWins, scorelines: counts });
  };

  const finalTeamWinProb =
    lockedMatches.length === 5
      ? exactTeamWinProb(lockedMatches.map((m) => m.winProb))
      : null;

  const cellBg = (p: number) => {
    if (p >= 0.65) return 'bg-emerald-500/30 text-emerald-200 border-emerald-500/40';
    if (p >= 0.54) return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25';
    if (p >= 0.46) return 'bg-slate-800/70 text-slate-200 border-slate-700/70';
    if (p >= 0.35) return 'bg-rose-500/15 text-rose-300 border-rose-500/25';
    return 'bg-rose-500/30 text-rose-200 border-rose-500/40';
  };

  const formatLiveMatchStatus = (sim: SimulatedMatchHoleByHole, currentHole: number) => {
    if (currentHole >= sim.clinchedHole) {
      return {
        label: sim.winner === 'GT' ? `GT Wins ${sim.resultText}` : `${oppSchool} ${sim.resultText}`,
        done: true,
        margin: sim.winner === 'GT' ? 1 : -1,
      };
    }
    const idx = Math.min(currentHole, sim.gtMarginsByHole.length) - 1;
    const m = idx >= 0 ? sim.gtMarginsByHole[idx] : 0;
    if (m === 0) return { label: `All Square thru ${currentHole}`, done: false, margin: 0 };
    return {
      label: `${m > 0 ? 'GT' : oppSchool} ${Math.abs(m)} UP thru ${currentHole}`,
      done: false,
      margin: m,
    };
  };

  // Compute live simulated team points
  const liveTeamScore = useMemo(() => {
    if (!simMatches || thruHole === 0) return null;
    let gtPts = 0;
    let oppPts = 0;
    let gtLeading = 0;
    let oppLeading = 0;
    let allFinished = true;
    for (const s of simMatches) {
      if (thruHole >= s.clinchedHole) {
        if (s.winner === 'GT') gtPts += 1;
        else oppPts += 1;
      } else {
        allFinished = false;
        const m = s.gtMarginsByHole[Math.min(thruHole, s.gtMarginsByHole.length) - 1] ?? 0;
        if (m > 0) gtLeading++;
        else if (m < 0) oppLeading++;
      }
    }
    return { gtPts, oppPts, gtLeading, oppLeading, allFinished };
  }, [simMatches, thruHole]);

  return (
    <div className="space-y-6">
      {/* Header / Opponent Picker */}
      <div className="rounded-2xl border border-[#B3A369]/35 bg-[#0D1626] p-5 shadow-lg">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#B3A369]">
              <Swords className="h-4 w-4" />
              Match Play Pairing Draft &amp; 18-Hole Round Simulator
            </div>
            <h2 className="mt-1 text-xl font-bold text-white">
              Georgia Tech vs. {oppSchool}
            </h2>
            <p className="text-xs text-slate-400">
              Step 1: Pick your lineup &amp; opponent. Step 2: Draft Matches 1–5 turn-by-turn. Step 3: Tee it up and simulate the 18-hole matches!
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div>
              <label className="block text-[10px] uppercase tracking-wider text-slate-400 mb-1">
                Select Opponent
              </label>
              <select
                value={oppSchool}
                onChange={(e) => handleOppChange(e.target.value)}
                className="rounded-xl border border-slate-700 bg-[#08101D] px-3 py-2 text-xs font-medium text-white focus:border-[#B3A369] focus:outline-none"
              >
                {teams
                  .filter((t) => !t.school_name.toLowerCase().includes('georgia tech'))
                  .map((t) => (
                    <option key={t.school_name} value={t.school_name}>
                      #{t.power_rank} {t.school_name} ({formatSigned(t.top5_avg_alpha, 2)} vs D-I avg)
                    </option>
                  ))}
              </select>
            </div>

            <div className="flex items-end gap-2 pt-4">
              <button
                onClick={autoSimulateOptimal}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#B3A369] px-3.5 py-2 text-xs font-bold text-[#070D17] hover:bg-[#cbb97b] transition"
              >
                <Zap className="h-3.5 w-3.5" />
                Auto-Draft Best Pairings
              </button>
              <button
                onClick={() => resetDraft()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-[#B3A369] transition"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-slate-400 mr-1">Top Contenders:</span>
          {teams
            .filter((t) => !t.school_name.toLowerCase().includes('georgia tech'))
            .slice(0, 10)
            .map((t) => (
              <button
                key={t.school_name}
                onClick={() => handleOppChange(t.school_name)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                  oppSchool === t.school_name
                    ? 'bg-[#003057] text-[#F0DF9E] border border-[#B3A369]'
                    : 'bg-[#08101D] text-slate-400 border border-slate-800 hover:text-white'
                }`}
              >
                #{t.power_rank} {t.school_name}
              </button>
            ))}
        </div>
      </div>

      {/* GT Lineup + Coin Toss Strategy */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-5 rounded-2xl border border-slate-800 bg-[#0D1626] p-5 shadow-lg">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">Georgia Tech Starting 5</h3>
            <button
              onClick={() => {
                setGtCustomIds(getDefaultTop5(gtRoster, 12).map((p) => p.player_id));
                resetDraft();
              }}
              className="text-[11px] text-[#B3A369] hover:underline"
            >
              Reset to Top 5
            </button>
          </div>
          <div className="space-y-2">
            {gtLineup.map((p, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#09101D] px-3 py-2"
              >
                <span className="font-mono-num text-xs font-bold text-[#E5D599] w-6">
                  #{idx + 1}
                </span>
                <select
                  value={p.player_id}
                  onChange={(e) => handleSwapGtSlot(idx, e.target.value)}
                  className="flex-1 bg-transparent text-xs font-medium text-white focus:outline-none"
                >
                  {gtRoster.map((opt) => (
                    <option key={opt.player_id} value={opt.player_id} className="bg-[#0B1322]">
                      {opt.player_name} ({formatSigned(opt.skill_alpha, 2)} vs avg • {opt.profile})
                    </option>
                  ))}
                </select>
                <span className="font-mono-num text-[11px] text-emerald-400">
                  {formatSigned(p.skill_alpha, 2)}
                </span>
              </div>
            ))}
          </div>
        </div>

        {preDraft && (
          <div className="xl:col-span-7 rounded-2xl border border-slate-800 bg-[#0D1626] p-5 shadow-lg flex flex-col justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">
                Higher-Seed / Coin Toss Call: Put Up First or Defer?
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Shows Georgia Tech&apos;s chance to win 3+ points depending on who reveals their Match 1 player first.
              </p>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div
                  className={`rounded-xl border p-4 ${
                    preDraft.rec === 'PUT UP FIRST'
                      ? 'border-[#B3A369] bg-[#B3A369]/10'
                      : 'border-slate-800 bg-[#09101D]'
                  }`}
                >
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">
                    If GT Puts Up First
                  </div>
                  <div className="mt-1 font-mono-num text-2xl font-bold text-white">
                    {(preDraft.pFirst * 100).toFixed(1)}%
                  </div>
                  {preDraft.rec === 'PUT UP FIRST' && (
                    <span className="mt-1 inline-block rounded bg-[#B3A369] px-2 py-0.5 text-[10px] font-bold text-[#070D17]">
                      COACH CALL: GO FIRST
                    </span>
                  )}
                </div>

                <div
                  className={`rounded-xl border p-4 ${
                    preDraft.rec === 'DEFER'
                      ? 'border-[#B3A369] bg-[#B3A369]/10'
                      : 'border-slate-800 bg-[#09101D]'
                  }`}
                >
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">
                    If GT Defers
                  </div>
                  <div className="mt-1 font-mono-num text-2xl font-bold text-white">
                    {(preDraft.pDefer * 100).toFixed(1)}%
                  </div>
                  {preDraft.rec === 'DEFER' && (
                    <span className="mt-1 inline-block rounded bg-[#B3A369] px-2 py-0.5 text-[10px] font-bold text-[#070D17]">
                      COACH CALL: DEFER
                    </span>
                  )}
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#09101D] p-4">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">
                    Straight #1v#1 .. #5v#5
                  </div>
                  <div className="mt-1 font-mono-num text-2xl font-bold text-slate-300">
                    {(preDraft.pNaive * 100).toFixed(1)}%
                  </div>
                  <div className="mt-1 font-mono-num text-[11px] text-emerald-400">
                    Draft Edge: {preDraft.edgeVsNaive >= 0 ? '+' : ''}
                    {(preDraft.edgeVsNaive * 100).toFixed(2)}%
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
              <span className="text-xs text-slate-300">Who puts up Match 1 on the tee first?</span>
              <div className="flex gap-2">
                <button
                  onClick={() => resetDraft('GT')}
                  className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                    firstLeader === 'GT'
                      ? 'bg-[#B3A369] text-[#070D17]'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  GT Puts Up First
                </button>
                <button
                  onClick={() => resetDraft('OPP')}
                  className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                    firstLeader === 'OPP'
                      ? 'bg-[#B3A369] text-[#070D17]'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {oppSchool} Puts Up First
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 5x5 Scouting Board + Match-by-Match Pairing Draft */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-6 rounded-2xl border border-slate-800 bg-[#0D1626] p-5 shadow-lg">
          <h3 className="text-sm font-semibold text-white mb-1">
            Head-to-Head Matchup Board (GT vs. {oppSchool})
          </h3>
          <p className="text-xs text-slate-400 mb-4">
            Chance for each GT golfer to win an 18-hole match against each {oppSchool} starter
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-center text-xs border-separate border-spacing-1.5">
              <thead>
                <tr>
                  <th className="text-left text-[11px] text-slate-400 px-2">GT \ {oppSchool}</th>
                  {oppLineup.map((o, j) => (
                    <th key={o.player_id} className="px-2 py-1 text-[11px] text-slate-200 font-semibold">
                      <div>#{j + 1} {o.player_name.split(' ').slice(-1)[0]}</div>
                      <div className="font-mono-num text-[10px] font-normal text-slate-400">
                        {formatSigned(o.skill_alpha, 2)}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {gtLineup.map((g, i) => (
                  <tr key={g.player_id}>
                    <td className="text-left px-2 py-1.5">
                      <div className="font-semibold text-white">
                        #{i + 1} {g.player_name.split(' ').slice(-1)[0]}
                      </div>
                      <div className="font-mono-num text-[10px] text-slate-400">
                        {formatSigned(g.skill_alpha, 2)}
                      </div>
                    </td>
                    {oppLineup.map((o, j) => {
                      const p = probMatrix[i]?.[j] ?? 0.5;
                      const isLocked = lockedMatches.some((m) => m.gtIdx === i && m.oppIdx === j);
                      return (
                        <td
                          key={o.player_id}
                          className={`rounded-lg border px-2 py-2.5 font-mono-num font-bold transition ${cellBg(p)} ${
                            isLocked ? 'ring-2 ring-[#EAAA00]' : ''
                          }`}
                        >
                          {(p * 100).toFixed(0)}%
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Step-by-Step Draft Wizard */}
        <div className="xl:col-span-6 rounded-2xl border border-slate-800 bg-[#0D1626] p-5 shadow-lg">
          {/* 5-Match Progress Pills */}
          <div className="mb-4 flex items-center gap-1.5">
            {[1, 2, 3, 4, 5].map((m) => {
              const isDone = lockedMatches.some((x) => x.matchNum === m);
              const isCurrent = lockedMatches.length + 1 === m;
              return (
                <div
                  key={m}
                  className={`flex-1 rounded-lg py-1.5 text-center font-mono-num text-[11px] font-bold border ${
                    isDone
                      ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                      : isCurrent
                      ? 'bg-[#B3A369]/20 border-[#B3A369] text-[#F0DF9E]'
                      : 'bg-[#09101D] border-slate-800 text-slate-500'
                  }`}
                >
                  Match {m}
                </div>
              );
            })}
          </div>

          {lockedMatches.length < 5 ? (
            <div>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-base font-bold text-white">
                  Match {currentMatchNum}:{' '}
                  {currentLeader === 'GT'
                    ? 'Georgia Tech Puts a Player Up First'
                    : `${oppSchool} Puts a Player Up First`}
                </h3>
                <span className="text-xs text-slate-400">
                  {gtAvail.length} left on each side
                </span>
              </div>

              {currentLeader === 'GT' ? (
                <div className="space-y-4">
                  <div>
                    <div className="text-xs font-semibold text-[#B3A369] mb-2">
                      1. Pick GT&apos;s Player (ordered by best chance for GT to win the team match):
                    </div>
                    <div className="space-y-1.5">
                      {gtLeadOptions.map((opt, rank) => {
                        const g = gtLineup[opt.gtIndex];
                        const expO = oppLineup[opt.expectedOppCounter];
                        const bestP = gtLeadOptions[0].teamWinProb;
                        const delta = (opt.teamWinProb - bestP) * 100;
                        const isPicked = pendingGtPick === opt.gtIndex;
                        return (
                          <button
                            key={opt.gtIndex}
                            onClick={() => setPendingGtPick(opt.gtIndex)}
                            className={`w-full flex items-center justify-between rounded-xl border px-3.5 py-2 text-xs transition ${
                              isPicked
                                ? 'border-[#EAAA00] bg-[#B3A369]/20'
                                : 'border-slate-800 bg-[#09101D] hover:border-slate-600'
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <span className="font-mono-num text-slate-400">{rank + 1}.</span>
                              <span className="font-semibold text-white">{g.player_name}</span>
                            </div>
                            <div className="flex items-center gap-3 font-mono-num">
                              <span className="text-slate-400 text-[11px]">
                                Likely Counter: {expO.player_name.split(' ').slice(-1)[0]}
                              </span>
                              <span className="font-bold text-emerald-400">
                                {(opt.teamWinProb * 100).toFixed(1)}% Team
                              </span>
                              <span className="text-slate-400 text-[11px] w-12 text-right">
                                ({delta >= 0 ? `+${delta.toFixed(1)}` : delta.toFixed(1)}%)
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {pendingGtPick !== null && (
                    <div>
                      <div className="text-xs font-semibold text-sky-400 mb-2">
                        2. Who did {oppSchool} send out against {gtLineup[pendingGtPick].player_name}?
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {oppAvail.map((oIdx) => {
                          const o = oppLineup[oIdx];
                          const mp = probMatrix[pendingGtPick][oIdx];
                          return (
                            <button
                              key={oIdx}
                              onClick={() => lockMatch(pendingGtPick, oIdx)}
                              className="rounded-xl border border-slate-700 bg-[#09101D] px-3 py-2 text-xs hover:border-[#B3A369] transition text-left"
                            >
                              <div className="font-semibold text-white">{o.player_name}</div>
                              <div className="font-mono-num text-[11px] text-slate-400">
                                GT Match Win: {(mp * 100).toFixed(0)}%
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <div>
                    <div className="text-xs font-semibold text-sky-400 mb-2">
                      1. Who did {oppSchool} put up first?
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {oppLeadOptions.map((opt, idx) => {
                        const o = oppLineup[opt.oppIndex];
                        const isPicked = pendingOppPick === opt.oppIndex;
                        return (
                          <button
                            key={opt.oppIndex}
                            onClick={() => setPendingOppPick(opt.oppIndex)}
                            className={`rounded-xl border px-3 py-2 text-xs text-left transition ${
                              isPicked
                                ? 'border-[#EAAA00] bg-[#B3A369]/20'
                                : 'border-slate-800 bg-[#09101D] hover:border-slate-600'
                            }`}
                          >
                            <div className="font-semibold text-white">
                              {o.player_name}
                              {idx === 0 && (
                                <span className="ml-1.5 rounded bg-sky-500/20 px-1 py-0.5 text-[9px] text-sky-300">
                                  Likely Pick
                                </span>
                              )}
                            </div>
                            <div className="font-mono-num text-[11px] text-slate-400">
                              Best GT Team%: {(opt.gtWinProb * 100).toFixed(1)}%
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {pendingOppPick !== null && (
                    <div>
                      <div className="text-xs font-semibold text-[#B3A369] mb-2">
                        2. Pick GT&apos;s Counter vs. {oppLineup[pendingOppPick].player_name}:
                      </div>
                      <div className="space-y-1.5">
                        {gtCounterOptions.map((opt, rank) => {
                          const g = gtLineup[opt.gtIndex];
                          const bestP = gtCounterOptions[0].teamWinProb;
                          const delta = (opt.teamWinProb - bestP) * 100;
                          return (
                            <button
                              key={opt.gtIndex}
                              onClick={() => lockMatch(opt.gtIndex, pendingOppPick)}
                              className="w-full flex items-center justify-between rounded-xl border border-slate-800 bg-[#09101D] px-3.5 py-2 text-xs hover:border-[#B3A369] transition"
                            >
                              <div className="flex items-center gap-2">
                                <span className="font-mono-num text-slate-400">{rank + 1}.</span>
                                <span className="font-semibold text-white">{g.player_name}</span>
                              </div>
                              <div className="flex items-center gap-3 font-mono-num">
                                <span className="text-slate-300">
                                  Match: {(opt.matchWinProb * 100).toFixed(0)}%
                                </span>
                                <span className="font-bold text-emerald-400">
                                  Team: {(opt.teamWinProb * 100).toFixed(1)}%
                                </span>
                                <span className="text-slate-400 text-[11px] w-12 text-right">
                                  ({delta >= 0 ? `+${delta.toFixed(1)}` : delta.toFixed(1)}%)
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-emerald-400 font-semibold text-sm">
                  <CheckCircle2 className="h-5 w-5" />
                  All 5 Pairings Locked!
                </div>
                <div className="rounded-xl border border-[#B3A369]/50 bg-[#B3A369]/15 px-3.5 py-1.5 font-mono-num text-sm font-bold text-[#F0DF9E]">
                  GT Win Chance: {((finalTeamWinProb ?? 0) * 100).toFixed(1)}%
                </div>
              </div>

              <div className="space-y-2">
                {lockedMatches.map((m) => (
                  <div
                    key={m.matchNum}
                    className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#09101D] px-4 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono-num font-bold text-[#B3A369]">M{m.matchNum}</span>
                      <span className="font-semibold text-white">
                        {gtLineup[m.gtIdx].player_name}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 text-slate-500" />
                      <span className="text-slate-300">{oppLineup[m.oppIdx].player_name}</span>
                    </div>
                    <span
                      className={`font-mono-num font-bold ${
                        m.winProb >= 0.5 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {(m.winProb * 100).toFixed(0)}% GT
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {lockedMatches.length > 0 && lockedMatches.length < 5 && (
            <div className="mt-5 border-t border-slate-800 pt-4">
              <div className="text-[11px] uppercase tracking-wider text-slate-400 mb-2">
                Matches Set So Far
              </div>
              <div className="space-y-1.5">
                {lockedMatches.map((m) => (
                  <div
                    key={m.matchNum}
                    className="flex items-center justify-between rounded-lg bg-[#08101D] px-3 py-1.5 text-xs"
                  >
                    <span>
                      <strong className="text-[#B3A369] font-mono-num">M{m.matchNum}:</strong>{' '}
                      <span className="text-white">{gtLineup[m.gtIdx].player_name}</span> vs{' '}
                      <span className="text-slate-300">{oppLineup[m.oppIdx].player_name}</span>
                    </span>
                    <span className="font-mono-num text-emerald-400">
                      {(m.winProb * 100).toFixed(0)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Round-by-Round / Hole-by-Hole 18-Hole Match Play Simulation */}
      {lockedMatches.length === 5 && (
        <div className="rounded-2xl border border-[#B3A369]/40 bg-[#0D1626] p-5 shadow-xl space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-base font-bold text-white">
                Simulate the 18-Hole Round (Hole-by-Hole Scoreboard)
              </h3>
              <p className="text-xs text-slate-400">
                Plays out all 5 matches hole-by-hole (plus sudden death if All Square after 18) based on each golfer&apos;s scoring skill and round-to-round spread.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => startNewRoundSim(3)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#B3A369] px-3.5 py-2 text-xs font-bold text-[#070D17] hover:bg-[#cbb97b] transition"
              >
                <Play className="h-3.5 w-3.5" />
                {simMatches ? 'New Round Sim' : 'Tee Off (Holes 1–3)'}
              </button>
              {simMatches && (
                <>
                  <button
                    onClick={() => advanceSimHoles(3)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-white hover:border-[#B3A369] transition"
                  >
                    Next 3 Holes
                  </button>
                  <button
                    onClick={() => advanceSimHoles(25)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 transition"
                  >
                    <FastForward className="h-3.5 w-3.5" />
                    Finish Round
                  </button>
                </>
              )}
              <button
                onClick={run1000Trials}
                className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/15 px-3 py-2 text-xs font-semibold text-sky-300 hover:bg-sky-500/25 transition"
              >
                <BarChart3 className="h-3.5 w-3.5" />
                Simulate 1,000 Rounds
              </button>
            </div>
          </div>

          {simMatches && liveTeamScore && (
            <div className="space-y-4">
              {/* Live Team Scoreboard Banner */}
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-[#08101D] px-5 py-3.5">
                <div className="flex items-center gap-4">
                  <div className="text-sm font-bold text-[#E5D599]">GEORGIA TECH</div>
                  <div className="font-mono-num text-2xl font-bold text-white">
                    {liveTeamScore.gtPts} – {liveTeamScore.oppPts}
                  </div>
                  <div className="text-sm font-bold text-slate-300">{oppSchool.toUpperCase()}</div>
                </div>
                <div className="text-xs text-slate-300">
                  {liveTeamScore.allFinished ? (
                    <span
                      className={`rounded-lg px-3 py-1 font-bold ${
                        liveTeamScore.gtPts >= 3
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                      }`}
                    >
                      {liveTeamScore.gtPts >= 3
                        ? `GEORGIA TECH WINS ${liveTeamScore.gtPts}–${liveTeamScore.oppPts}`
                        : `${oppSchool.toUpperCase()} WINS ${liveTeamScore.oppPts}–${liveTeamScore.gtPts}`}
                    </span>
                  ) : (
                    <span>
                      Thru Hole <strong className="font-mono-num text-white">{thruHole}</strong> •{' '}
                      Currently leading in <strong className="text-emerald-400">{liveTeamScore.gtLeading}</strong>, trailing in{' '}
                      <strong className="text-rose-400">{liveTeamScore.oppLeading}</strong>
                    </span>
                  )}
                </div>
              </div>

              {/* Hole-by-Hole 5-Match Board */}
              <div className="space-y-2.5">
                {lockedMatches.map((m, idx) => {
                  const sim = simMatches[idx];
                  const status = formatLiveMatchStatus(sim, thruHole);
                  const visibleHoles = Math.min(thruHole, sim.clinchedHole);
                  return (
                    <div
                      key={m.matchNum}
                      className="rounded-xl border border-slate-800 bg-[#09101D] p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                        <div className="text-xs">
                          <span className="font-mono-num font-bold text-[#B3A369] mr-2">
                            MATCH {m.matchNum}
                          </span>
                          <span className="font-semibold text-white">
                            {gtLineup[m.gtIdx].player_name}
                          </span>{' '}
                          <span className="text-slate-500">vs.</span>{' '}
                          <span className="text-slate-300">{oppLineup[m.oppIdx].player_name}</span>
                        </div>
                        <span
                          className={`rounded-md px-2.5 py-1 font-mono-num text-xs font-bold ${
                            status.done
                              ? sim.winner === 'GT'
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                              : status.margin > 0
                              ? 'bg-emerald-500/10 text-emerald-300'
                              : status.margin < 0
                              ? 'bg-rose-500/10 text-rose-300'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {status.label}
                        </span>
                      </div>

                      {/* 18-hole pips */}
                      <div className="flex flex-wrap gap-1">
                        {sim.holeDiffs.slice(0, visibleHoles).map((d, hIdx) => (
                          <div
                            key={hIdx}
                            title={`Hole ${hIdx + 1}: ${d === 1 ? 'GT won hole' : d === -1 ? `${oppSchool} won hole` : 'Halved'}`}
                            className={`flex h-6 w-7 flex-col items-center justify-center rounded border font-mono-num text-[10px] ${
                              d === 1
                                ? 'border-emerald-500/40 bg-emerald-500/20 text-emerald-200 font-bold'
                                : d === -1
                                ? 'border-rose-500/40 bg-rose-500/20 text-rose-200 font-bold'
                                : 'border-slate-800 bg-slate-900 text-slate-500'
                            }`}
                          >
                            <span className="text-[8px] opacity-70">{hIdx + 1}</span>
                            <span>{d === 1 ? 'W' : d === -1 ? 'L' : '—'}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {monteCarlo && (
            <div className="rounded-xl border border-slate-800 bg-[#08101D] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="text-xs font-semibold text-white">
                  1,000-Round Match Play Simulation Results
                </div>
                <div className="font-mono-num text-xs text-emerald-400 font-bold">
                  Georgia Tech won {monteCarlo.gtWins} of {monteCarlo.trials} rounds ({((monteCarlo.gtWins / monteCarlo.trials) * 100).toFixed(1)}%)
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {Object.entries(monteCarlo.scorelines).map(([line, cnt]) => {
                  const isWin = line.startsWith('5') || line.startsWith('4') || line.startsWith('3');
                  return (
                    <div
                      key={line}
                      className={`rounded-lg border p-2.5 text-center font-mono-num ${
                        isWin
                          ? 'border-emerald-500/30 bg-emerald-500/10'
                          : 'border-rose-500/30 bg-rose-500/10'
                      }`}
                    >
                      <div className="text-xs font-bold text-white">{line}</div>
                      <div className={`text-sm font-bold ${isWin ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {((cnt / monteCarlo.trials) * 100).toFixed(1)}%
                      </div>
                      <div className="text-[10px] text-slate-400">{cnt} sims</div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
