import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { CheckCircle2, Clock, Lock, Target } from 'lucide-react';
import { api } from '../lib/api';
import { deriveCurrentInnings } from '../lib/scoreCalculator';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { Ball, Match, PredictionBucket } from '../types/cricket';
import { CardSkeleton, EmptyState } from '../components/Skeleton';

interface PredictionsPageProps {
  match: Match | null;
  balls: Ball[];
}

const BUCKETS: Array<{ value: PredictionBucket; label: string; desc: string }> = [
  { value: '0-5', label: '0 – 5 Runs', desc: 'Tight / Defensive over' },
  { value: '6-10', label: '6 – 10 Runs', desc: 'Balanced scoring over' },
  { value: '11+', label: '11+ Runs', desc: 'Big boundary over' },
];

export function PredictionsPage({ match, balls }: PredictionsPageProps) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [selectedBucket, setSelectedBucket] = useState<PredictionBucket | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const matchId = match?.id || 'demo';

  const { data, isLoading } = useQuery({
    queryKey: ['my-predictions', matchId],
    queryFn: () => api.getMyPredictions(matchId),
    enabled: Boolean(user && match),
    refetchInterval: 5000,
  });

  if (!match) return <CardSkeleton rows={5} />;

  const innings = deriveCurrentInnings(match, balls);
  const targetOver = innings.currentOverNumber + 1;
  const ballsRemainingInCurrentOver = 6 - (innings.legalBalls % 6);
  const approxSecondsToLock = ballsRemainingInCurrentOver * 2.5;
  const isFinalOver = targetOver > match.oversPerInnings;

  const myPredictions = data?.predictions || [];
  const existingForTarget = myPredictions.find(
    (p) => p.innings === match.currentInnings && p.over === targetOver
  );

  const handleSubmit = async () => {
    if (!selectedBucket || !user) return;
    setSubmitting(true);
    try {
      await api.submitPrediction(matchId, {
        innings: match.currentInnings,
        over: targetOver,
        bucket: selectedBucket,
      });
      showToast(
        `Prediction locked: ${selectedBucket} runs for Over ${targetOver}!`,
        'success'
      );
      setSelectedBucket(null);
      queryClient.invalidateQueries({ queryKey: ['my-predictions', matchId] });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Prediction failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F5F7FA]">Over Predictions</h1>
          <p className="text-sm text-[#929BAD]">
            Exact bucket = <span className="text-[#C6F36A] font-semibold">10 pts</span> · Adjacent
            bucket = <span className="text-[#36C9E8] font-semibold">3 pts</span>
          </p>
        </div>
        <Link
          to="/leaderboard"
          className="rounded-xl border border-white/10 bg-[#151D2B] px-4 py-2 text-xs font-semibold text-[#F5F7FA] hover:border-[#C6F36A]/40 transition-colors"
        >
          View Leaderboard →
        </Link>
      </div>

      {/* Prediction Card */}
      <div className="rounded-3xl border border-white/10 bg-gradient-to-br from-[#151D2B] to-[#101622] p-5 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#C6F36A]/15 text-[#C6F36A]">
              <Target className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs text-[#929BAD]">
                Innings {match.currentInnings} · {innings.battingTeam} {innings.runs}/
                {innings.wickets} ({innings.overs})
              </div>
              <h2 className="font-display text-lg font-bold text-[#F5F7FA]">
                {isFinalOver ? 'Final Over Reached' : `Predict Over ${targetOver}`}
              </h2>
            </div>
          </div>

          {!isFinalOver && (
            <div className="inline-flex items-center gap-2 rounded-full border border-[#36C9E8]/30 bg-[#36C9E8]/10 px-3.5 py-1.5 text-xs font-medium text-[#36C9E8]">
              <Clock className="h-3.5 w-3.5" />
              Locks in {ballsRemainingInCurrentOver} ball(s) (~{Math.ceil(approxSecondsToLock)}s)
            </div>
          )}
        </div>

        {!user ? (
          <div className="py-8 text-center space-y-3">
            <p className="text-sm text-[#929BAD]">
              Sign in to submit over predictions and earn leaderboard points.
            </p>
            <Link
              to="/auth"
              className="inline-block rounded-xl bg-[#C6F36A] px-5 py-2.5 text-sm font-semibold text-[#080B12]"
            >
              Sign In to Predict
            </Link>
          </div>
        ) : isFinalOver ? (
          <div className="py-6 text-center text-sm text-[#929BAD]">
            <Lock className="mx-auto h-6 w-6 mb-2 text-[#929BAD]" />
            No more upcoming overs in this innings.
          </div>
        ) : existingForTarget ? (
          <div className="mt-5 flex items-center gap-3 rounded-2xl border border-[#C6F36A]/30 bg-[#C6F36A]/10 p-4">
            <CheckCircle2 className="h-5 w-5 text-[#C6F36A] shrink-0" />
            <div>
              <div className="text-sm font-semibold text-[#F5F7FA]">
                Prediction Locked for Over {targetOver}: {existingForTarget.bucket} runs
              </div>
              <div className="text-xs text-[#929BAD]">
                Points will be awarded automatically once Over {targetOver} completes.
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              {BUCKETS.map((b) => {
                const active = selectedBucket === b.value;
                return (
                  <button
                    key={b.value}
                    type="button"
                    onClick={() => setSelectedBucket(b.value)}
                    className={`rounded-2xl border p-4 text-left transition-all ${
                      active
                        ? 'border-[#C6F36A] bg-[#C6F36A]/15 shadow-sm'
                        : 'border-white/10 bg-[#080B12]/60 hover:border-white/25'
                    }`}
                  >
                    <div className="font-display text-lg font-bold text-[#F5F7FA]">
                      {b.label}
                    </div>
                    <div className="mt-0.5 text-xs text-[#929BAD]">{b.desc}</div>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              disabled={!selectedBucket || submitting}
              onClick={handleSubmit}
              className="w-full sm:w-auto rounded-xl bg-[#C6F36A] px-6 py-3 text-sm font-semibold text-[#080B12] hover:bg-[#b5e456] disabled:opacity-50 transition-colors"
            >
              {submitting ? 'Submitting...' : `Lock Prediction for Over ${targetOver}`}
            </button>
          </div>
        )}
      </div>

      {/* Prediction History */}
      <div className="rounded-2xl border border-white/8 bg-[#151D2B] p-5">
        <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-[#929BAD] mb-3">
          Your Prediction History
        </h2>
        {!user ? (
          <p className="text-sm text-[#929BAD]">Sign in to view your prediction history.</p>
        ) : isLoading ? (
          <CardSkeleton rows={3} />
        ) : myPredictions.length === 0 ? (
          <EmptyState
            icon={<Target className="h-5 w-5" />}
            title="No predictions yet"
            description="Select a run bucket above before the next over starts!"
          />
        ) : (
          <div className="space-y-2">
            {myPredictions.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/6 bg-[#101622] px-4 py-3 text-sm"
              >
                <div>
                  <span className="font-semibold text-[#F5F7FA]">
                    Inn {p.innings} · Over {p.over}
                  </span>
                  <span className="ml-3 rounded-md bg-white/5 px-2 py-0.5 font-mono-num text-xs text-[#36C9E8]">
                    Predicted: {p.bucket}
                  </span>
                </div>
                <div className="font-mono-num text-xs">
                  {p.scored ? (
                    <span
                      className={`font-bold ${
                        p.points === 10
                          ? 'text-[#C6F36A]'
                          : p.points === 3
                            ? 'text-[#36C9E8]'
                            : 'text-[#929BAD]'
                      }`}
                    >
                      Actual: {p.actualRuns} runs · +{p.points} pts
                    </span>
                  ) : (
                    <span className="text-[#929BAD]">Pending completion</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
