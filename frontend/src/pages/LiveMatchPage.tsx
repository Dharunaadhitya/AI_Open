import { useEffect, useState } from 'react';
import { Bell, BellOff, MapPin, Sparkles, Trophy } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { deriveCurrentInnings } from '../lib/scoreCalculator';
import { api } from '../lib/api';
import type { Ball, Match } from '../types/cricket';
import { BallBadge } from '../components/BallBadge';
import { CardSkeleton, EmptyState } from '../components/Skeleton';
import { useToast } from '../context/ToastContext';

interface LiveMatchPageProps {
  match: Match | null;
  balls: Ball[];
  loading: boolean;
  error: string | null;
}

export function LiveMatchPage({ match, balls, loading, error }: LiveMatchPageProps) {
  const { showToast } = useToast();
  const [highlights, setHighlights] = useState<string[]>([]);
  const [loadingHighlights, setLoadingHighlights] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState(
    typeof Notification !== 'undefined' && Notification.permission === 'granted'
  );

  useEffect(() => {
    if (!match) return;
    setLoadingHighlights(true);
    api
      .getHighlights(match.id)
      .then((res) => setHighlights(res.highlights))
      .catch(() => {})
      .finally(() => setLoadingHighlights(false));
  }, [match?.id, Math.floor(balls.length / 12)]);

  const toggleNotifications = async () => {
    if (typeof Notification === 'undefined') {
      showToast('Browser notifications are not supported in this browser.', 'error');
      return;
    }
    if (Notification.permission === 'granted') {
      setNotificationsEnabled((prev) => !prev);
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      setNotificationsEnabled(true);
      showToast('Wicket alerts enabled!', 'success');
    } else {
      showToast('Notification permission denied.', 'error');
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <CardSkeleton rows={4} />
        <div className="grid gap-4 lg:grid-cols-2">
          <CardSkeleton rows={5} />
          <CardSkeleton rows={5} />
        </div>
      </div>
    );
  }

  if (error || !match) {
    return (
      <EmptyState
        icon={<Trophy className="h-6 w-6 text-[#FF5D68]" />}
        title="Unable to load live match"
        description={error || 'Match data is currently unavailable. Please try again shortly.'}
      />
    );
  }

  const innings = deriveCurrentInnings(match, balls);
  const currentInningsBalls = balls
    .filter((b) => b.innings === match.currentInnings)
    .sort((a, b) => b.seq - a.seq);

  const activeBatters = innings.batsmen.filter((b) => !b.isOut);
  const activeBowlers = innings.bowlers.slice(-3).reverse();

  return (
    <div className="space-y-5">
      {/* Match Header + Scoreboard Card */}
      <section className="rounded-3xl border border-white/10 bg-gradient-to-br from-[#151D2B] to-[#101622] p-5 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-[#929BAD]">
              <span className="font-semibold text-[#36C9E8]">{match.tournament}</span>
              <span>•</span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3 w-3" /> {match.venue}
              </span>
            </div>
            <div className="flex items-center gap-3 pt-1">
              <div className="flex items-center gap-2">
                <span
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-xs font-bold text-[#080B12]"
                  style={{ backgroundColor: match.teamAColor }}
                >
                  {match.teamAShort}
                </span>
                <span className="font-display font-semibold text-[#F5F7FA]">
                  {match.teamAName}
                </span>
              </div>
              <span className="text-xs font-semibold text-[#929BAD]">VS</span>
              <div className="flex items-center gap-2">
                <span
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-xs font-bold text-[#080B12]"
                  style={{ backgroundColor: match.teamBColor }}
                >
                  {match.teamBShort}
                </span>
                <span className="font-display font-semibold text-[#F5F7FA]">
                  {match.teamBName}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="rounded-full border border-white/10 bg-[#080B12]/60 px-3 py-1 text-xs font-medium text-[#929BAD]">
              Innings {match.currentInnings} of 2
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FF5D68]/15 px-3 py-1 text-xs font-bold text-[#FF5D68]">
              <span className="h-2 w-2 rounded-full bg-[#FF5D68] animate-pulse" />
              {match.status}
            </span>
            <button
              onClick={toggleNotifications}
              aria-label="Toggle wicket notifications"
              title="Toggle wicket push alerts"
              className={`rounded-xl border p-2 transition-colors ${
                notificationsEnabled
                  ? 'border-[#C6F36A]/40 bg-[#C6F36A]/10 text-[#C6F36A]'
                  : 'border-white/10 bg-[#080B12]/60 text-[#929BAD] hover:text-[#F5F7FA]'
              }`}
            >
              {notificationsEnabled ? (
                <Bell className="h-4 w-4" />
              ) : (
                <BellOff className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {/* Main Score Readout */}
        <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-[#929BAD]">
              {innings.battingTeam} Batting
            </div>
            <div className="mt-1 flex items-baseline gap-3">
              <span className="font-display text-4xl font-bold tracking-tight text-[#F5F7FA] font-mono-num sm:text-5xl">
                {innings.runs}/{innings.wickets}
              </span>
              <span className="font-mono-num text-xl font-semibold text-[#C6F36A]">
                {innings.overs} <span className="text-xs text-[#929BAD] font-sans">Overs</span>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <div className="rounded-xl border border-white/8 bg-[#080B12]/60 px-4 py-2.5">
              <div className="text-[11px] uppercase tracking-wider text-[#929BAD]">Run Rate</div>
              <div className="font-mono-num text-lg font-bold text-[#F5F7FA]">
                {innings.runRate.toFixed(2)}
              </div>
            </div>

            {innings.target !== null && (
              <>
                <div className="rounded-xl border border-[#36C9E8]/25 bg-[#36C9E8]/10 px-4 py-2.5">
                  <div className="text-[11px] uppercase tracking-wider text-[#36C9E8]">Target</div>
                  <div className="font-mono-num text-lg font-bold text-[#F5F7FA]">
                    {innings.target}
                  </div>
                </div>
                <div className="rounded-xl border border-[#C6F36A]/25 bg-[#C6F36A]/10 px-4 py-2.5">
                  <div className="text-[11px] uppercase tracking-wider text-[#C6F36A]">Req. RR</div>
                  <div className="font-mono-num text-lg font-bold text-[#F5F7FA]">
                    {innings.requiredRunRate?.toFixed(2)}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Current Over Strip */}
        <div className="mt-5 flex flex-wrap items-center gap-3 rounded-2xl border border-white/8 bg-[#080B12]/70 px-4 py-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#929BAD]">
            Over {innings.currentOverNumber}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {innings.currentOverBalls.length === 0 ? (
              <span className="text-xs text-[#929BAD]">Waiting for first delivery...</span>
            ) : (
              innings.currentOverBalls.map((b) => <BallBadge key={b.seq} ball={b} />)
            )}
          </div>
        </div>
      </section>

      {/* Batsmen & Bowlers Tables */}
      <section className="grid gap-4 lg:grid-cols-2">
        {/* Batsmen */}
        <div className="rounded-2xl border border-white/8 bg-[#151D2B] p-4 md:p-5">
          <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-[#929BAD] mb-3">
            Batters
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/8 text-left text-xs text-[#929BAD]">
                  <th className="pb-2 font-medium">Batter</th>
                  <th className="pb-2 text-right font-medium">R</th>
                  <th className="pb-2 text-right font-medium">B</th>
                  <th className="pb-2 text-right font-medium">4s</th>
                  <th className="pb-2 text-right font-medium">6s</th>
                  <th className="pb-2 text-right font-medium">SR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {activeBatters.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-4 text-center text-xs text-[#929BAD]">
                      No batting data yet
                    </td>
                  </tr>
                ) : (
                  activeBatters.map((bat) => (
                    <tr key={bat.name}>
                      <td className="py-2.5 font-medium text-[#F5F7FA]">
                        {bat.name}
                        {bat.isStriker && (
                          <span className="ml-1.5 text-[#C6F36A] font-bold">*</span>
                        )}
                      </td>
                      <td className="py-2.5 text-right font-mono-num font-bold text-[#F5F7FA]">
                        {bat.runs}
                      </td>
                      <td className="py-2.5 text-right font-mono-num text-[#929BAD]">
                        {bat.balls}
                      </td>
                      <td className="py-2.5 text-right font-mono-num text-[#929BAD]">
                        {bat.fours}
                      </td>
                      <td className="py-2.5 text-right font-mono-num text-[#929BAD]">
                        {bat.sixes}
                      </td>
                      <td className="py-2.5 text-right font-mono-num text-[#36C9E8]">
                        {bat.strikeRate.toFixed(1)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Bowlers */}
        <div className="rounded-2xl border border-white/8 bg-[#151D2B] p-4 md:p-5">
          <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-[#929BAD] mb-3">
            Bowlers
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/8 text-left text-xs text-[#929BAD]">
                  <th className="pb-2 font-medium">Bowler</th>
                  <th className="pb-2 text-right font-medium">O</th>
                  <th className="pb-2 text-right font-medium">R</th>
                  <th className="pb-2 text-right font-medium">W</th>
                  <th className="pb-2 text-right font-medium">ECON</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {activeBowlers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-4 text-center text-xs text-[#929BAD]">
                      No bowling data yet
                    </td>
                  </tr>
                ) : (
                  activeBowlers.map((bowl) => (
                    <tr key={bowl.name}>
                      <td className="py-2.5 font-medium text-[#F5F7FA]">{bowl.name}</td>
                      <td className="py-2.5 text-right font-mono-num text-[#929BAD]">
                        {bowl.overs}
                      </td>
                      <td className="py-2.5 text-right font-mono-num text-[#929BAD]">
                        {bowl.runsConceded}
                      </td>
                      <td className="py-2.5 text-right font-mono-num font-bold text-[#C6F36A]">
                        {bowl.wickets}
                      </td>
                      <td className="py-2.5 text-right font-mono-num text-[#36C9E8]">
                        {bowl.economy.toFixed(2)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* AI Key Highlights */}
      {highlights.length > 0 && (
        <section className="rounded-2xl border border-[#36C9E8]/25 bg-[#151D2B] p-4 md:p-5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#36C9E8] mb-2.5">
            <Sparkles className="h-4 w-4" />
            AI Match Highlights {loadingHighlights && '· Updating...'}
          </div>
          <ul className="grid gap-2 md:grid-cols-3">
            {highlights.map((h, i) => (
              <li
                key={i}
                className="rounded-xl border border-white/8 bg-[#101622] px-3.5 py-2.5 text-xs leading-relaxed text-[#F5F7FA]"
              >
                {h}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Ball-by-Ball Feed */}
      <section className="rounded-2xl border border-white/8 bg-[#151D2B] p-4 md:p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-[#929BAD]">
            Ball-by-Ball Commentary
          </h2>
          <span className="text-xs text-[#929BAD] font-mono-num">
            {currentInningsBalls.length} deliveries
          </span>
        </div>

        {currentInningsBalls.length === 0 ? (
          <div className="py-8 text-center text-sm text-[#929BAD]">
            Waiting for the next delivery from the live simulator...
          </div>
        ) : (
          <div className="space-y-3">
            <AnimatePresence initial={false}>
              {currentInningsBalls.slice(0, 40).map((b) => (
                <motion.div
                  key={b.seq}
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex items-start gap-3.5 rounded-xl border border-white/6 bg-[#101622] p-3.5"
                >
                  <div className="flex flex-col items-center gap-1 shrink-0">
                    <BallBadge ball={b} size="sm" />
                    <span className="font-mono-num text-[11px] text-[#929BAD]">
                      {b.over - 1}.{b.ball}
                    </span>
                  </div>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#F5F7FA]">
                        {b.bowler} to {b.striker}
                        {b.wicket && (
                          <span className="ml-2 rounded bg-[#FF5D68]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#FF5D68]">
                            WICKET ({b.wicketType})
                          </span>
                        )}
                      </span>
                      <span className="text-[11px] text-[#929BAD]">
                        #{b.seq} · {new Date(b.createdAt).toLocaleTimeString()}
                      </span>
                    </div>

                    {b.commentary && (
                      <div className="flex items-start gap-1.5 rounded-lg bg-[#151D2B] px-3 py-2 text-xs leading-relaxed text-[#D7DFEA] border border-white/5">
                        <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#C6F36A] mt-0.5" />
                        <span>{b.commentary}</span>
                      </div>
                    )}
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </section>
    </div>
  );
}
