import { useEffect, useRef, useState } from 'react';
import { api, getStoredToken } from '../lib/api';
import type { Ball, ChatMessage, Match } from '../types/cricket';

export type WsStatus = 'connecting' | 'replaying' | 'live' | 'reconnecting' | 'offline';

interface UseMatchSocketOptions {
  matchId: string;
  onChatEvent?: (msg: ChatMessage) => void;
  onPredictionScored?: (data: {
    innings: number;
    over: number;
    actualRuns: number;
    actualBucket: string;
  }) => void;
  onWicket?: (ball: Ball) => void;
}

const CACHE_KEY_PREFIX = 'krikbuzz_offline_match_';

export function useMatchSocket({
  matchId,
  onChatEvent,
  onPredictionScored,
  onWicket,
}: UseMatchSocketOptions) {
  const [match, setMatch] = useState<Match | null>(null);
  const [balls, setBalls] = useState<Ball[]>([]);
  const [status, setStatus] = useState<WsStatus>('connecting');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const lastSeqRef = useRef(0);
  const callbacksRef = useRef({ onChatEvent, onPredictionScored, onWicket });
  callbacksRef.current = { onChatEvent, onPredictionScored, onWicket };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    const cachedRaw = localStorage.getItem(`${CACHE_KEY_PREFIX}${matchId}`);
    if (cachedRaw) {
      try {
        const cached = JSON.parse(cachedRaw) as { match: Match; balls: Ball[] };
        if (cached.match && Array.isArray(cached.balls)) {
          setMatch(cached.match);
          setBalls(cached.balls);
          const maxSeq = cached.balls.reduce((m, b) => Math.max(m, b.seq), 0);
          lastSeqRef.current = maxSeq;
        }
      } catch {
        // Ignore corrupt cache
      }
    }

    Promise.all([api.getMatch(matchId), api.getBalls(matchId, 0)])
      .then(([snap, ballsRes]) => {
        if (cancelled) return;
        setMatch(snap.match);
        setBalls(ballsRes.balls);
        const maxSeq = ballsRes.balls.reduce((m, b) => Math.max(m, b.seq), 0);
        lastSeqRef.current = maxSeq;
        localStorage.setItem(
          `${CACHE_KEY_PREFIX}${matchId}`,
          JSON.stringify({ match: snap.match, balls: ballsRes.balls })
        );
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Failed to load match data');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [matchId]);

  useEffect(() => {
    if (match) {
      try {
        localStorage.setItem(
          `${CACHE_KEY_PREFIX}${matchId}`,
          JSON.stringify({ match, balls: balls.slice(-240) })
        );
      } catch {
        // Ignore quota errors
      }
    }
  }, [match, balls, matchId]);

  useEffect(() => {
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let unmounted = false;
    let attempt = 0;

    const connect = () => {
      if (unmounted) return;
      setStatus(attempt === 0 ? 'connecting' : 'reconnecting');

      const isLocalHost =
        window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
      const envWs = import.meta.env.VITE_WS_URL || '';
      const wsBase =
        envWs && (isLocalHost || !envWs.includes('localhost'))
          ? envWs
          : isLocalHost
            ? `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}`
            : 'wss://krikbuzz-backend-meph.onrender.com';
      const token = getStoredToken();
      const params = new URLSearchParams({
        matchId,
        since: String(lastSeqRef.current),
      });
      if (token) params.set('token', token);

      ws = new WebSocket(`${wsBase}/ws?${params.toString()}`);

      ws.onopen = () => {
        attempt = 0;
        setStatus('replaying');
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'replay_complete') {
            setStatus('live');
            return;
          }

          if (msg.type === 'ball' && msg.data) {
            const incoming = msg.data as Ball;
            if (incoming.seq <= lastSeqRef.current) return;
            lastSeqRef.current = incoming.seq;

            setBalls((prev) => {
              if (prev.some((b) => b.seq === incoming.seq)) return prev;
              return [...prev, incoming];
            });

            if (incoming.wicket && callbacksRef.current.onWicket) {
              callbacksRef.current.onWicket(incoming);
            }
            return;
          }

          if (msg.type === 'commentary' && msg.data) {
            const { seq, commentary } = msg.data as { seq: number; commentary: string };
            setBalls((prev) =>
              prev.map((b) => (b.seq === seq ? { ...b, commentary } : b))
            );
            return;
          }

          if (msg.type === 'match_update' && msg.data) {
            const updated = msg.data as Match & { reset?: boolean };
            setMatch(updated);
            if (updated.reset) {
              lastSeqRef.current = 0;
              setBalls([]);
            }
            return;
          }

          if (msg.type === 'chat' && msg.data && callbacksRef.current.onChatEvent) {
            callbacksRef.current.onChatEvent(msg.data as ChatMessage);
            return;
          }

          if (
            msg.type === 'prediction_result' &&
            msg.data &&
            callbacksRef.current.onPredictionScored
          ) {
            callbacksRef.current.onPredictionScored(msg.data);
          }
        } catch {
          // Ignore malformed WS frames
        }
      };

      ws.onclose = () => {
        if (unmounted) return;
        setStatus(navigator.onLine ? 'reconnecting' : 'offline');
        attempt += 1;
        const delay = Math.min(8000, 1000 * Math.pow(1.5, Math.min(attempt, 5)));
        reconnectTimer = window.setTimeout(connect, delay);
      };

      ws.onerror = () => {
        ws?.close();
      };
    };

    const initialTimer = window.setTimeout(connect, 50);

    return () => {
      unmounted = true;
      window.clearTimeout(initialTimer);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
        ws.close();
      }
    };
  }, [matchId]);

  return { match, balls, status, error, loading };
}
