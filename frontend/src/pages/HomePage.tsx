import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  Bot,
  MessageSquare,
  Sparkles,
  Target,
  Trophy,
  Zap,
} from 'lucide-react';
import { deriveCurrentInnings } from '../lib/scoreCalculator';
import type { Ball, Match } from '../types/cricket';
import { CardSkeleton } from '../components/Skeleton';

interface HomePageProps {
  match: Match | null;
  balls: Ball[];
  loading: boolean;
}

export function HomePage({ match, balls, loading }: HomePageProps) {
  const innings = match ? deriveCurrentInnings(match, balls) : null;

  const features = [
    {
      title: 'Live Match Centre',
      desc: 'Sub-second WebSocket ball-by-ball updates with sequence replay & derived scorecards.',
      to: '/match/demo',
      icon: Activity,
      accent: 'text-[#C6F36A]',
    },
    {
      title: 'Over Predictions',
      desc: 'Predict runs per over (0–5, 6–10, 11+) before lock and climb the live leaderboard.',
      to: '/predictions',
      icon: Target,
      accent: 'text-[#36C9E8]',
    },
    {
      title: 'Moderated Fan Chat',
      desc: 'Real-time stadium chat protected by AI + deterministic moderation.',
      to: '/chat',
      icon: MessageSquare,
      accent: 'text-[#C6F36A]',
    },
    {
      title: 'Ask the Match AI',
      desc: 'Query verified live match stats with zero hallucinations.',
      to: '/ask',
      icon: Bot,
      accent: 'text-[#36C9E8]',
    },
  ];

  return (
    <div className="space-y-8">
      {/* Hero Banner */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[#151D2B] via-[#101622] to-[#080B12] p-6 md:p-10"
      >
        <div className="absolute -right-24 -top-24 h-64 w-64 rounded-full bg-[#C6F36A]/10 blur-3xl pointer-events-none" />
        <div className="absolute -left-24 -bottom-24 h-64 w-64 rounded-full bg-[#36C9E8]/10 blur-3xl pointer-events-none" />

        <div className="relative z-10 grid gap-8 lg:grid-cols-5 lg:items-center">
          <div className="lg:col-span-3 space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#C6F36A]/30 bg-[#C6F36A]/10 px-3 py-1 text-xs font-semibold text-[#C6F36A]">
              <Sparkles className="h-3.5 w-3.5" />
              INDIA AI OPEN HACKATHON EDITION
            </div>

            <h1 className="font-display text-3xl font-bold tracking-tight text-[#F5F7FA] sm:text-4xl md:text-5xl">
              Every Ball. Every Insight.{' '}
              <span className="text-[#C6F36A]">Real-Time.</span>
            </h1>

            <p className="max-w-xl text-sm leading-relaxed text-[#929BAD] sm:text-base">
              Follow the live match with sequence-guaranteed WebSocket streaming, grounded AI
              commentary, over-by-over fan predictions, and conversational match intelligence.
            </p>

            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                to="/match/demo"
                className="inline-flex items-center gap-2 rounded-xl bg-[#C6F36A] px-5 py-3 text-sm font-semibold text-[#080B12] hover:bg-[#b8e858] transition-colors"
              >
                Enter Live Match Centre
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/leaderboard"
                className="inline-flex items-center gap-2 rounded-xl border border-white/12 bg-[#151D2B] px-5 py-3 text-sm font-semibold text-[#F5F7FA] hover:bg-[#1b2537] transition-colors"
              >
                <Trophy className="h-4 w-4 text-[#36C9E8]" />
                View Leaderboard
              </Link>
            </div>
          </div>

          {/* Live Match Preview Card */}
          <div className="lg:col-span-2">
            {loading || !match || !innings ? (
              <CardSkeleton rows={4} />
            ) : (
              <Link
                to="/match/demo"
                className="block rounded-2xl border border-white/10 bg-[#080B12]/80 p-5 hover:border-[#C6F36A]/40 transition-colors"
              >
                <div className="flex items-center justify-between text-xs text-[#929BAD]">
                  <span className="truncate font-medium">{match.tournament}</span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FF5D68]/15 px-2 py-0.5 text-[11px] font-bold text-[#FF5D68]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#FF5D68] animate-pulse" />
                    {match.status}
                  </span>
                </div>

                <div className="mt-4 flex items-baseline justify-between">
                  <div>
                    <div className="text-xs font-medium uppercase tracking-wider text-[#929BAD]">
                      {match.teamAShort} vs {match.teamBShort} · Inn {match.currentInnings}
                    </div>
                    <div className="mt-1 font-display text-3xl font-bold text-[#F5F7FA] font-mono-num">
                      {innings.battingTeam} {innings.runs}/{innings.wickets}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono-num text-lg font-semibold text-[#C6F36A]">
                      {innings.overs} ov
                    </div>
                    <div className="text-xs text-[#929BAD] font-mono-num">
                      RR: {innings.runRate.toFixed(2)}
                    </div>
                  </div>
                </div>

                {innings.target !== null && (
                  <div className="mt-3 rounded-lg bg-[#36C9E8]/10 px-3 py-1.5 text-xs font-medium text-[#36C9E8]">
                    Target: {innings.target} · RRR: {innings.requiredRunRate?.toFixed(2)}
                  </div>
                )}

                <div className="mt-4 flex items-center justify-between border-t border-white/8 pt-3 text-xs text-[#929BAD]">
                  <span className="truncate">{match.venue}</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-[#C6F36A] shrink-0">
                    <Zap className="h-3.5 w-3.5" /> Watch Live
                  </span>
                </div>
              </Link>
            )}
          </div>
        </div>
      </motion.section>

      {/* Feature Grid */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {features.map((f) => {
          const Icon = f.icon;
          return (
            <Link
              key={f.to}
              to={f.to}
              className="group rounded-2xl border border-white/8 bg-[#151D2B] p-5 hover:border-white/20 hover:bg-[#192233] transition-all"
            >
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#101622] border border-white/8">
                <Icon className={`h-5 w-5 ${f.accent}`} />
              </div>
              <h2 className="font-display text-base font-semibold text-[#F5F7FA] group-hover:text-[#C6F36A] transition-colors">
                {f.title}
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[#929BAD]">{f.desc}</p>
            </Link>
          );
        })}
      </section>
    </div>
  );
}
