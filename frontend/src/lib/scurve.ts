import type { PlayerRating } from '../types';

/** Abramowitz & Stegun 7.1.26 erf approximation (max error ~1.5e-7) */
function erf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1.0 / (1.0 + 0.3275911 * ax);
  const y =
    1.0 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
      0.254829592) *
      t *
      Math.exp(-ax * ax);
  return sign * y;
}

export function normalCdf(z: number): number {
  return 0.5 * (1.0 + erf(z / Math.SQRT2));
}

export function h2hWinProb(
  alphaGt: number,
  sigmaGt: number,
  alphaOpp: number,
  sigmaOpp: number
): number {
  const denom = Math.sqrt(sigmaGt * sigmaGt + sigmaOpp * sigmaOpp);
  if (denom === 0) return alphaGt < alphaOpp ? 1 : alphaGt > alphaOpp ? 0 : 0.5;
  return normalCdf((alphaOpp - alphaGt) / denom);
}

export function exactTeamWinProb(matchProbs: number[]): number {
  let dp = [1.0, 0.0, 0.0, 0.0, 0.0, 0.0];
  for (const p of matchProbs) {
    const nextDp = [0.0, 0.0, 0.0, 0.0, 0.0, 0.0];
    for (let k = 0; k < 5; k++) {
      nextDp[k] += dp[k] * (1.0 - p);
      nextDp[k + 1] += dp[k] * p;
    }
    dp = nextDp;
  }
  return dp[3] + dp[4] + dp[5];
}

export type Leader = 'GT' | 'OPP';

export function solveScurve(
  gtAvail: number[],
  oppAvail: number[],
  leader: Leader,
  probMatrix: number[][],
  lockedProbs: number[]
): number {
  if (gtAvail.length === 1) {
    const g = gtAvail[0];
    const o = oppAvail[0];
    return exactTeamWinProb([...lockedProbs, probMatrix[g][o]]);
  }

  const nextLeader: Leader = leader === 'GT' ? 'OPP' : 'GT';

  if (leader === 'GT') {
    let bestGtVal = -1.0;
    for (const g of gtAvail) {
      const nextGt = gtAvail.filter((x) => x !== g);
      let worstOppVal = 2.0;
      for (const o of oppAvail) {
        const nextOpp = oppAvail.filter((x) => x !== o);
        const val = solveScurve(
          nextGt,
          nextOpp,
          nextLeader,
          probMatrix,
          [...lockedProbs, probMatrix[g][o]]
        );
        if (val < worstOppVal) worstOppVal = val;
      }
      if (worstOppVal > bestGtVal) bestGtVal = worstOppVal;
    }
    return bestGtVal;
  } else {
    let worstOppVal = 2.0;
    for (const o of oppAvail) {
      const nextOpp = oppAvail.filter((x) => x !== o);
      let bestGtVal = -1.0;
      for (const g of gtAvail) {
        const nextGt = gtAvail.filter((x) => x !== g);
        const val = solveScurve(
          nextGt,
          nextOpp,
          nextLeader,
          probMatrix,
          [...lockedProbs, probMatrix[g][o]]
        );
        if (val > bestGtVal) bestGtVal = val;
      }
      if (bestGtVal < worstOppVal) worstOppVal = bestGtVal;
    }
    return worstOppVal;
  }
}

export interface LeadOption {
  gtIndex: number;
  teamWinProb: number;
  expectedOppCounter: number;
}

export function rankGtLeadOptions(
  gtAvail: number[],
  oppAvail: number[],
  probMatrix: number[][],
  lockedProbs: number[]
): LeadOption[] {
  const results: LeadOption[] = [];
  for (const g of [...gtAvail].sort((a, b) => a - b)) {
    const nextGt = gtAvail.filter((x) => x !== g);
    let worstOppVal = 2.0;
    let bestOppCounter = oppAvail[0];
    for (const o of oppAvail) {
      const nextOpp = oppAvail.filter((x) => x !== o);
      const val = solveScurve(
        nextGt,
        nextOpp,
        'OPP',
        probMatrix,
        [...lockedProbs, probMatrix[g][o]]
      );
      if (val < worstOppVal) {
        worstOppVal = val;
        bestOppCounter = o;
      }
    }
    results.push({
      gtIndex: g,
      teamWinProb: worstOppVal,
      expectedOppCounter: bestOppCounter,
    });
  }
  results.sort((a, b) => b.teamWinProb - a.teamWinProb);
  return results;
}

export interface CounterOption {
  gtIndex: number;
  matchWinProb: number;
  teamWinProb: number;
}

export function rankGtCounterOptions(
  oppPick: number,
  gtAvail: number[],
  oppAvail: number[],
  probMatrix: number[][],
  lockedProbs: number[]
): CounterOption[] {
  const nextOpp = oppAvail.filter((x) => x !== oppPick);
  const results: CounterOption[] = [];
  for (const g of [...gtAvail].sort((a, b) => a - b)) {
    const matchP = probMatrix[g][oppPick];
    const nextGt = gtAvail.filter((x) => x !== g);
    const teamP = solveScurve(
      nextGt,
      nextOpp,
      'GT',
      probMatrix,
      [...lockedProbs, matchP]
    );
    results.push({
      gtIndex: g,
      matchWinProb: matchP,
      teamWinProb: teamP,
    });
  }
  results.sort((a, b) => b.teamWinProb - a.teamWinProb);
  return results;
}

export function rankOppLeadOptions(
  gtAvail: number[],
  oppAvail: number[],
  probMatrix: number[][],
  lockedProbs: number[]
): { oppIndex: number; gtWinProb: number; expectedGtCounter: number }[] {
  const results: { oppIndex: number; gtWinProb: number; expectedGtCounter: number }[] = [];
  for (const o of [...oppAvail].sort((a, b) => a - b)) {
    const nextOpp = oppAvail.filter((x) => x !== o);
    let bestGtVal = -1.0;
    let bestGtCounter = gtAvail[0];
    for (const g of gtAvail) {
      const nextGt = gtAvail.filter((x) => x !== g);
      const val = solveScurve(
        nextGt,
        nextOpp,
        'GT',
        probMatrix,
        [...lockedProbs, probMatrix[g][o]]
      );
      if (val > bestGtVal) {
        bestGtVal = val;
        bestGtCounter = g;
      }
    }
    results.push({
      oppIndex: o,
      gtWinProb: bestGtVal,
      expectedGtCounter: bestGtCounter,
    });
  }
  results.sort((a, b) => a.gtWinProb - b.gtWinProb);
  return results;
}

export function getDefaultTop5(players: PlayerRating[], minRounds = 12): PlayerRating[] {
  const qualified = players
    .filter((p) => p.rounds_played >= minRounds)
    .sort((a, b) => a.skill_alpha - b.skill_alpha);
  if (qualified.length >= 5) return qualified.slice(0, 5);
  return [...players].sort((a, b) => a.skill_alpha - b.skill_alpha).slice(0, 5);
}

/** Box-Muller standard normal sample */
function randn(): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

export interface SimulatedMatchHoleByHole {
  holeDiffs: number[]; // +1 GT won hole, 0 halved, -1 OPP won hole (length 18..24)
  gtMarginsByHole: number[]; // cumulative GT lead (+ = GT UP, - = GT DN)
  clinchedHole: number; // hole index (1-based) when match ended
  winner: 'GT' | 'OPP';
  resultText: string; // e.g., "3&2", "1 UP", "Won 19th"
}

export function simulateMatch18Holes(
  gtPlayer: PlayerRating,
  oppPlayer: PlayerRating
): SimulatedMatchHoleByHole {
  const meanDiffPerHole = (oppPlayer.skill_alpha - gtPlayer.skill_alpha) / 18.0;
  const sdPerHole = Math.sqrt(
    (gtPlayer.volatility_sigma ** 2 + oppPlayer.volatility_sigma ** 2) / 18.0
  );

  // Calibrated hole-outcome threshold so realistic ~55% of holes are halved
  const halveHalfWidth = 0.52 * sdPerHole;
  const holeDiffs: number[] = [];
  const gtMarginsByHole: number[] = [];
  let margin = 0;
  let clinchedHole = 0;

  for (let h = 1; h <= 18; h++) {
    const z = meanDiffPerHole + sdPerHole * randn();
    const res = z > halveHalfWidth ? 1 : z < -halveHalfWidth ? -1 : 0;
    holeDiffs.push(res);
    margin += res;
    gtMarginsByHole.push(margin);

    const holesLeft = 18 - h;
    if (Math.abs(margin) > holesLeft) {
      clinchedHole = h;
      const absM = Math.abs(margin);
      const winner: 'GT' | 'OPP' = margin > 0 ? 'GT' : 'OPP';
      const resultText = holesLeft === 0 ? `${absM} UP` : `${absM}&${holesLeft}`;
      return { holeDiffs, gtMarginsByHole, clinchedHole, winner, resultText };
    }
  }

  // Tied after 18 -> sudden death playoff holes
  let extra = 18;
  while (margin === 0 && extra < 28) {
    extra++;
    const z = meanDiffPerHole + sdPerHole * randn();
    const res = z > halveHalfWidth ? 1 : z < -halveHalfWidth ? -1 : 0;
    holeDiffs.push(res);
    margin += res;
    gtMarginsByHole.push(margin);
  }
  if (margin === 0) {
    const res = Math.random() < 0.5 ? 1 : -1;
    extra++;
    holeDiffs.push(res);
    margin += res;
    gtMarginsByHole.push(margin);
  }

  const winner: 'GT' | 'OPP' = margin > 0 ? 'GT' : 'OPP';
  const resultText = extra === 18 ? '1 UP' : `${extra}th Hole`;
  return { holeDiffs, gtMarginsByHole, clinchedHole: extra, winner, resultText };
}
