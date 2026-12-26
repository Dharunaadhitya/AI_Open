import { BarChart3 } from 'lucide-react';
import { deriveCurrentInnings } from '../lib/scoreCalculator';
import type { Ball, Match } from '../types/cricket';
import { CardSkeleton, EmptyState } from '../components/Skeleton';

interface StatsPageProps {
  match: Match | null;
  balls: Ball[];
  loading: boolean;
}

export function StatsPage({ match, balls, loading }: StatsPageProps) {
  if (loading) return <CardSkeleton rows={6} />;

  if (!match || balls.length === 0) {
    return (
      <EmptyState
        icon={<BarChart3 className="h-6 w-6" />}
        title="No match statistics yet"
        description="Statistics will populate automatically as deliveries are bowled."
      />
    );
  }

  const innings = deriveCurrentInnings(match, balls);
  const innBalls = balls.filter((b) => b.innings === match.currentInnings);

  const dots = innBalls.filter((b) => b.totalRuns === 0 && !b.wicket).length;
  const fours = innBalls.filter((b) => b.batsmanRuns === 4).length;
  const sixes = innBalls.filter((b) => b.batsmanRuns === 6).length;
  const extras = innBalls.reduce((s, b) => s + b.extraRuns, 0);
  const maxOverRuns = Math.max(12, ...innings.overBreakdown.map((o) => o.runs));

  const topBatsmen = [...innings.batsmen].sort((a, b) => b.runs - a.runs).slice(0, 6);
  const topBowlers = [...innings.bowlers]
    .sort((a, b) => b.wickets - a.wickets || a.economy - b.economy)
    .slice(0, 6);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#F5F7FA]">Match Analytics</h1>
        <p className="text-sm text-[#929BAD]">
          Live derived statistics for {match.teamAShort} vs {match.teamBShort} (Innings{' '}
          {match.currentInnings})
        </p>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-white/8 bg-[#151D2B] p-4">
          <div className="text-xs text-[#929BAD]">Boundaries (4s / 6s)</div>
          <div className="mt-1 font-mono-num text-2xl font-bold text-[#36C9E8]">
            {fours} <span className="text-sm text-[#929BAD]">/</span>{' '}
            <span className="text-[#C6F36A]">{sixes}</span>
          </div>
        </div>
        <div className="rounded-2xl border border-white/8 bg-[#151D2B] p-4">
          <div className="text-xs text-[#929BAD]">Dot Balls</div>
          <div className="mt-1 font-mono-num text-2xl font-bold text-[#F5F7FA]">{dots}</div>
        </div>
        <div className="rounded-2xl border border-white/8 bg-[#151D2B] p-4">
          <div className="text-xs text-[#929BAD]">Extras Conceded</div>
          <div className="mt-1 font-mono-num text-2xl font-bold text-amber-300">{extras}</div>
        </div>
        <div className="rounded-2xl border border-white/8 bg-[#151D2B] p-4">
          <div className="text-xs text-[#929BAD]">Current Run Rate</div>
          <div className="mt-1 font-mono-num text-2xl font-bold text-[#C6F36A]">
            {innings.runRate.toFixed(2)}
          </div>
        </div>
      </div>

      {/* Runs per Over Bar Chart */}
      <div className="rounded-2xl border border-white/8 bg-[#151D2B] p-5">
        <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-[#929BAD] mb-4">
          Runs Per Over (Manhattan)
        </h2>
        <div className="flex items-end gap-2 h-44 overflow-x-auto pb-2">
          {innings.overBreakdown.map((ov) => {
            const heightPct = Math.max(8, Math.round((ov.runs / maxOverRuns) * 100));
            return (
              <div key={ov.over} className="flex flex-col items-center gap-1.5 min-w-[28px] flex-1">
                <span className="font-mono-num text-[11px] text-[#929BAD]">{ov.runs}</span>
                <div className="w-full flex items-end justify-center h-28 bg-[#101622] rounded-lg p-1">
                  <div
                    className={`w-full rounded-md transition-all ${
                      ov.wickets > 0
                        ? 'bg-[#FF5D68]'
                        : ov.runs >= 11
                          ? 'bg-[#C6F36A]'
                          : 'bg-[#36C9E8]'
                    }`}
                    style={{ height: `${heightPct}%` }}
                    title={`Over ${ov.over}: ${ov.runs} runs, ${ov.wickets} wicket(s)`}
                  />
                </div>
                <span className="font-mono-num text-[11px] text-[#929BAD]">Ov {ov.over}</span>
              </div>
            );
          })}
        </div>
        <div className="mt-3 flex flex-wrap gap-4 text-[11px] text-[#929BAD]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#C6F36A]" /> 11+ Runs
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#36C9E8]" /> Standard Over
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#FF5D68]" /> Wicket Over
          </span>
        </div>
      </div>

      {/* Top Performers */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-white/8 bg-[#151D2B] p-5">
          <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-[#929BAD] mb-3">
            Full Batting Card
          </h2>
          <div className="space-y-2">
            {topBatsmen.map((b) => (
              <div
                key={b.name}
                className="flex items-center justify-between rounded-xl bg-[#101622] px-3.5 py-2.5 text-sm"
              >
                <div>
                  <span className="font-medium text-[#F5F7FA]">{b.name}</span>
                  <span className="ml-2 text-xs text-[#929BAD]">
                    {b.isOut ? `(${b.dismissal})` : 'not out'}
                  </span>
                </div>
                <div className="font-mono-num text-xs">
                  <span className="text-sm font-bold text-[#C6F36A]">{b.runs}</span> ({b.balls}) ·
                  SR {b.strikeRate}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-white/8 bg-[#151D2B] p-5">
          <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-[#929BAD] mb-3">
            Bowling Figures
          </h2>
          <div className="space-y-2">
            {topBowlers.map((bw) => (
              <div
                key={bw.name}
                className="flex items-center justify-between rounded-xl bg-[#101622] px-3.5 py-2.5 text-sm"
              >
                <span className="font-medium text-[#F5F7FA]">{bw.name}</span>
                <div className="font-mono-num text-xs">
                  <span className="text-sm font-bold text-[#36C9E8]">
                    {bw.wickets}/{bw.runsConceded}
                  </span>{' '}
                  ({bw.overs} ov) · Econ {bw.economy}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
