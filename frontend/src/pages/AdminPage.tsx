import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Users,
  Zap,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { CardSkeleton, EmptyState } from '../components/Skeleton';
import type { Ball } from '../types/cricket';

interface AdminOverviewData {
  health: {
    status: string;
    database: string;
    redis: string;
    simulatorRunning: boolean;
    uptimeSeconds: number;
  };
  websocket: {
    totalConnected: number;
    clients: Array<{
      matchId: string;
      userName: string;
      lastSentSeq: number;
      connectedAt: string;
    }>;
  };
  counts: {
    users: number;
    balls: number;
    predictions: number;
    chatMessages: number;
    blockedMessages: number;
  };
  snapshot: {
    match: { simulatorActive: boolean; status: string };
  } | null;
  recentBalls: Ball[];
  moderationLogs: Array<{
    id: string;
    text: string;
    reason: string;
    source: string;
    createdAt: string;
    user: { name: string; email: string };
  }>;
}

export function AdminPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-overview'],
    queryFn: () => api.getAdminOverview('demo') as unknown as Promise<AdminOverviewData>,
    enabled: user?.role === 'admin',
    refetchInterval: 3000,
  });

  if (user?.role !== 'admin') {
    return (
      <EmptyState
        icon={<ShieldCheck className="h-6 w-6 text-[#FF5D68]" />}
        title="Admin Access Required"
        description="You must be signed in with an administrator account to access this console."
      />
    );
  }

  if (isLoading || !data) return <CardSkeleton rows={6} />;

  if (error) {
    return (
      <EmptyState
        icon={<ShieldAlert className="h-6 w-6 text-[#FF5D68]" />}
        title="Failed to load admin overview"
        description={error instanceof Error ? error.message : 'Server error'}
      />
    );
  }

  const simActive = data.snapshot?.match.simulatorActive ?? false;

  const runAction = async (fn: () => Promise<unknown>, successMsg: string) => {
    try {
      await fn();
      showToast(successMsg, 'success');
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Action failed', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F5F7FA]">Admin Control Console</h1>
          <p className="text-sm text-[#929BAD]">
            Manage demo simulator, inspect WebSocket connections, and audit chat moderation.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => runAction(() => api.startMatch('demo'), 'Demo match started!')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#C6F36A] px-3.5 py-2 text-xs font-semibold text-[#080B12]"
          >
            <Play className="h-3.5 w-3.5" /> Start Demo
          </button>
          <button
            onClick={() =>
              runAction(
                () => api.toggleSimulator('demo'),
                simActive ? 'Simulator paused' : 'Simulator resumed'
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#151D2B] px-3.5 py-2 text-xs font-semibold text-[#F5F7FA]"
          >
            {simActive ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {simActive ? 'Pause Simulator' : 'Resume Simulator'}
          </button>
          <button
            onClick={() => runAction(() => api.simulateBall('demo'), 'Triggered 1 delivery')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#36C9E8] px-3.5 py-2 text-xs font-semibold text-[#080B12]"
          >
            <Zap className="h-3.5 w-3.5" /> Trigger Ball
          </button>
          <button
            onClick={() => runAction(() => api.resetMatch('demo'), 'Match reset to 0/0')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#FF5D68]/40 bg-[#FF5D68]/10 px-3.5 py-2 text-xs font-semibold text-[#FF5D68]"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset Match
          </button>
        </div>
      </div>

      {/* System Health & Counts */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-2xl border border-white/8 bg-[#151D2B] p-4">
          <div className="text-xs text-[#929BAD]">Database</div>
          <div className="mt-1 font-mono-num text-base font-bold text-[#C6F36A]">
            {data.health.database}
          </div>
        </div>
        <div className="rounded-2xl border border-white/8 bg-[#151D2B] p-4">
          <div className="text-xs text-[#929BAD]">Pub/Sub Bus</div>
          <div className="mt-1 font-mono-num text-base font-bold text-[#36C9E8]">
            {data.health.redis}
          </div>
        </div>
        <div className="rounded-2xl border border-white/8 bg-[#151D2B] p-4">
          <div className="text-xs text-[#929BAD]">WS Connected Fans</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-[#F5F7FA]">
            {data.websocket.totalConnected}
          </div>
        </div>
        <div className="rounded-2xl border border-white/8 bg-[#151D2B] p-4">
          <div className="text-xs text-[#929BAD]">Total Deliveries</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-[#F5F7FA]">
            {data.counts.balls}
          </div>
        </div>
        <div className="rounded-2xl border border-white/8 bg-[#151D2B] p-4">
          <div className="text-xs text-[#929BAD]">Blocked Messages</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-[#FF5D68]">
            {data.counts.blockedMessages}
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Connected WebSocket Clients */}
        <div className="rounded-2xl border border-white/8 bg-[#151D2B] p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#F5F7FA] mb-3">
            <Users className="h-4 w-4 text-[#36C9E8]" /> Connected WebSocket Clients
          </div>
          {data.websocket.clients.length === 0 ? (
            <p className="text-xs text-[#929BAD]">No active WebSocket clients.</p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {data.websocket.clients.map((c, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between rounded-xl bg-[#101622] px-3 py-2 text-xs"
                >
                  <span className="font-medium text-[#F5F7FA]">{c.userName}</span>
                  <span className="font-mono-num text-[#929BAD]">
                    match: {c.matchId} · seq #{c.lastSentSeq}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Moderation Activity */}
        <div className="rounded-2xl border border-white/8 bg-[#151D2B] p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#F5F7FA] mb-3">
            <ShieldAlert className="h-4 w-4 text-[#FF5D68]" /> Chat Moderation Log
          </div>
          {data.moderationLogs.length === 0 ? (
            <p className="text-xs text-[#929BAD]">No blocked messages recorded.</p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {data.moderationLogs.map((log) => (
                <div key={log.id} className="rounded-xl bg-[#101622] p-3 text-xs space-y-1">
                  <div className="flex justify-between text-[#929BAD]">
                    <span className="font-semibold text-[#F5F7FA]">{log.user.name}</span>
                    <span className="text-[#FF5D68]">
                      {log.reason} ({log.source})
                    </span>
                  </div>
                  <div className="text-[#929BAD] italic">"{log.text}"</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Deliveries */}
      <div className="rounded-2xl border border-white/8 bg-[#151D2B] p-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#F5F7FA] mb-3">
          <Activity className="h-4 w-4 text-[#C6F36A]" /> Recent Deliveries
        </div>
        <div className="space-y-2 max-h-72 overflow-y-auto">
          {data.recentBalls.map((b) => (
            <div
              key={b.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#101622] px-3.5 py-2 text-xs"
            >
              <span className="font-mono-num text-[#C6F36A]">
                #{b.seq} · {b.over - 1}.{b.ball}
              </span>
              <span className="text-[#F5F7FA]">
                {b.bowler} → {b.striker}
              </span>
              <span className="font-mono-num text-[#36C9E8]">
                {b.wicket ? `WICKET (${b.wicketType})` : `${b.totalRuns} run(s)`}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
