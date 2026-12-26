import { useQuery } from '@tanstack/react-query';
import { Trophy } from 'lucide-react';
import { api } from '../lib/api';
import { CardSkeleton, EmptyState } from '../components/Skeleton';

export function LeaderboardPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['leaderboard', 'demo'],
    queryFn: () => api.getLeaderboard('demo'),
    refetchInterval: 5000,
  });

  if (isLoading) return <CardSkeleton rows={6} />;

  if (error) {
    return (
      <EmptyState
        icon={<Trophy className="h-6 w-6 text-[#FF5D68]" />}
        title="Failed to load leaderboard"
        description={error instanceof Error ? error.message : 'Please try again later.'}
      />
    );
  }

  const entries = data?.leaderboard || [];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#F5F7FA]">
          Prediction Leaderboard
        </h1>
        <p className="text-sm text-[#929BAD]">
          Live rankings updated automatically after every completed over.
        </p>
      </div>

      {entries.length === 0 ? (
        <EmptyState
          icon={<Trophy className="h-6 w-6 text-[#C6F36A]" />}
          title="No scored predictions yet"
          description="Submit an over prediction and wait for the over to complete to appear on the leaderboard."
        />
      ) : (
        <div className="rounded-2xl border border-white/8 bg-[#151D2B] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/8 bg-[#101622] text-left text-xs uppercase tracking-wider text-[#929BAD]">
                  <th className="px-4 py-3.5 font-medium">Rank</th>
                  <th className="px-4 py-3.5 font-medium">Fan</th>
                  <th className="px-4 py-3.5 text-right font-medium">Points</th>
                  <th className="px-4 py-3.5 text-right font-medium">Exact</th>
                  <th className="px-4 py-3.5 text-right font-medium">Accuracy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {entries.map((entry) => (
                  <tr key={entry.userId} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-3.5 font-mono-num font-bold">
                      <span
                        className={`inline-flex h-7 w-7 items-center justify-center rounded-lg text-xs ${
                          entry.rank === 1
                            ? 'bg-[#C6F36A]/20 text-[#C6F36A]'
                            : entry.rank === 2
                              ? 'bg-[#36C9E8]/20 text-[#36C9E8]'
                              : entry.rank === 3
                                ? 'bg-amber-400/20 text-amber-300'
                                : 'bg-white/5 text-[#929BAD]'
                        }`}
                      >
                        #{entry.rank}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 font-medium text-[#F5F7FA]">
                      {entry.username}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono-num font-bold text-[#C6F36A]">
                      {entry.totalPoints}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono-num text-[#929BAD]">
                      {entry.correctPredictions}/{entry.totalPredictions}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono-num text-[#36C9E8]">
                      {entry.accuracy.toFixed(1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
