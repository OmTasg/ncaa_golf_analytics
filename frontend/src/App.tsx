import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Trophy,
  Target,
  Swords,
  Flag,
  ShieldCheck,
} from 'lucide-react';
import {
  OverviewData,
  PlayerRating,
  PortalTarget,
  RoundDifficulty,
  TeamRanking,
  TournamentSummary,
  ValidationData,
} from './types';
import { OverviewTab } from './tabs/OverviewTab';
import { RankingsTab } from './tabs/RankingsTab';
import { PortalTab } from './tabs/PortalTab';
import { MatchPlayTab } from './tabs/MatchPlayTab';
import { TournamentsTab } from './tabs/TournamentsTab';
import { ValidationTab } from './tabs/ValidationTab';
import { PlayerModal } from './components/PlayerModal';
import { TournamentModal } from './components/TournamentModal';

type TabId = 'overview' | 'rankings' | 'portal' | 'matchplay' | 'tournaments' | 'validation';

const TABS: { id: TabId; label: string; icon: React.ReactNode }[] = [
  { id: 'overview', label: 'GT Team Hub', icon: <LayoutDashboard className="h-4 w-4" /> },
  { id: 'rankings', label: 'Player & Team Rankings', icon: <Trophy className="h-4 w-4" /> },
  { id: 'portal', label: 'Transfer Portal', icon: <Target className="h-4 w-4" /> },
  { id: 'matchplay', label: 'Match Play Sim', icon: <Swords className="h-4 w-4" /> },
  { id: 'tournaments', label: 'Tournaments & Courses', icon: <Flag className="h-4 w-4" /> },
  { id: 'validation', label: 'How Accurate Is It?', icon: <ShieldCheck className="h-4 w-4" /> },
];

export function App() {
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [players, setPlayers] = useState<PlayerRating[]>([]);
  const [teams, setTeams] = useState<TeamRanking[]>([]);
  const [portalTargets, setPortalTargets] = useState<PortalTarget[]>([]);
  const [tournaments, setTournaments] = useState<TournamentSummary[]>([]);
  const [roundDifficulty, setRoundDifficulty] = useState<RoundDifficulty[]>([]);
  const [validation, setValidation] = useState<ValidationData | null>(null);

  const [selectedPlayer, setSelectedPlayer] = useState<PlayerRating | null>(null);
  const [selectedTournamentId, setSelectedTournamentId] = useState<string | null>(null);

  useEffect(() => {
    const loadAll = async () => {
      try {
        const [ovR, plR, tmR, ptR, trR, vaR] = await Promise.all([
          fetch('/data/overview.json'),
          fetch('/data/player_ratings.json'),
          fetch('/data/team_rankings.json'),
          fetch('/data/portal_targets.json'),
          fetch('/data/tournaments_summary.json'),
          fetch('/data/validation.json'),
        ]);
        if (!ovR.ok || !plR.ok || !tmR.ok || !ptR.ok || !trR.ok || !vaR.ok) {
          throw new Error('Failed to load compiled analytics JSON files from /data/');
        }
        const [ov, pl, tm, pt, tr, va] = await Promise.all([
          ovR.json(),
          plR.json(),
          tmR.json(),
          ptR.json(),
          trR.json(),
          vaR.json(),
        ]);
        setOverview(ov);
        setPlayers(pl);
        setTeams(tm);
        setPortalTargets(pt);
        setTournaments(tr.tournaments);
        setRoundDifficulty(tr.round_difficulty);
        setValidation(va);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unknown loading error');
      } finally {
        setLoading(false);
      }
    };
    loadAll();
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#070D17] text-slate-300">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-[#B3A369] border-t-transparent" />
        <p className="mt-4 text-sm font-medium text-[#E5D599]">
          Loading Georgia Tech NCAA Golf Analytics...
        </p>
      </div>
    );
  }

  if (error || !overview || !validation) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#070D17] p-6">
        <div className="max-w-md rounded-2xl border border-rose-500/40 bg-[#0D1626] p-6 text-center">
          <h2 className="text-lg font-bold text-rose-400">Dataset Load Error</h2>
          <p className="mt-2 text-xs text-slate-300">{error}</p>
          <p className="mt-3 text-xs text-slate-400">
            Run <code className="text-[#E5D599]">python3 build_frontend_data.py</code> to regenerate public JSON files.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#070D17] text-slate-100">
      {/* Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-slate-800/90 bg-[#070D17]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#003057] to-[#0B1E3B] border border-[#B3A369]/60 font-display text-sm font-bold text-[#EAAA00] shadow">
              GT
            </div>
            <div>
              <div className="text-sm font-bold tracking-tight text-white">
                NCAA D-I Golf Analytics
              </div>
              <div className="text-[11px] text-[#B3A369]">
                Georgia Tech Sports Performance Lab
              </div>
            </div>
          </div>

          <nav className="flex flex-wrap gap-1.5">
            {TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all ${
                    isActive
                      ? 'bg-[#B3A369] text-[#070D17] shadow-md shadow-[#B3A369]/15'
                      : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
        {activeTab === 'overview' && (
          <OverviewTab
            overview={overview}
            validation={validation}
            onSelectPlayer={(p) => setSelectedPlayer(p)}
            onSelectTournament={(tid) => setSelectedTournamentId(tid)}
          />
        )}
        {activeTab === 'rankings' && (
          <RankingsTab
            players={players}
            teams={teams}
            onSelectPlayer={(p) => setSelectedPlayer(p)}
          />
        )}
        {activeTab === 'portal' && (
          <PortalTab
            targets={portalTargets}
            overview={overview}
            allPlayers={players}
            onSelectPlayer={(p) => setSelectedPlayer(p)}
          />
        )}
        {activeTab === 'matchplay' && (
          <MatchPlayTab
            allPlayers={players}
            teams={teams}
            gtRoster={overview.gt_summary.roster}
          />
        )}
        {activeTab === 'tournaments' && (
          <TournamentsTab
            tournaments={tournaments}
            roundDifficulty={roundDifficulty}
            onSelectTournament={(tid) => setSelectedTournamentId(tid)}
          />
        )}
        {activeTab === 'validation' && (
          <ValidationTab validation={validation} overview={overview} />
        )}
      </main>

      {/* Detail Modals */}
      <PlayerModal
        player={selectedPlayer}
        onClose={() => setSelectedPlayer(null)}
        onSelectTournament={(tid) => {
          setSelectedPlayer(null);
          setSelectedTournamentId(tid);
        }}
      />
      <TournamentModal
        tournamentId={selectedTournamentId}
        onClose={() => setSelectedTournamentId(null)}
      />
    </div>
  );
}

export default App;
