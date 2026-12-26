import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageSquare, Send, ShieldAlert } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { ChatMessage } from '../types/cricket';
import type { WsStatus } from '../hooks/useMatchSocket';
import { ConnectionPill } from '../components/Layout';
import { CardSkeleton } from '../components/Skeleton';

interface ChatPageProps {
  matchId?: string;
  wsStatus: WsStatus;
  liveMessages: ChatMessage[];
}

export function ChatPage({ matchId = 'demo', wsStatus, liveMessages }: ChatPageProps) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [history, setHistory] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [modError, setModError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setLoading(true);
    api
      .getChat(matchId)
      .then((res) => setHistory(res.messages))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [matchId]);

  const combined = [...history];
  for (const m of liveMessages) {
    if (!combined.some((x) => x.id === m.id)) {
      combined.push(m);
    }
  }

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [combined.length]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || sending) return;
    setModError(null);
    setSending(true);
    try {
      const res = await api.postChat(matchId, text.trim());
      setHistory((prev) =>
        prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
      );
      setText('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to send message';
      setModError(msg);
      showToast(msg, 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-10rem)] md:h-[calc(100vh-7rem)] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F5F7FA]">Live Fan Chat</h1>
          <p className="text-xs text-[#929BAD]">
            Protected by real-time AI + rule moderation · Max 5 messages per 10s
          </p>
        </div>
        <ConnectionPill status={wsStatus} />
      </div>

      <div className="flex-1 overflow-y-auto rounded-2xl border border-white/8 bg-[#151D2B] p-4 space-y-3">
        {loading ? (
          <CardSkeleton rows={5} />
        ) : combined.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center text-[#929BAD]">
            <MessageSquare className="h-8 w-8 mb-2 opacity-60" />
            <p className="text-sm">No fan messages yet. Start the stadium chant!</p>
          </div>
        ) : (
          combined.map((m) => {
            const isSelf = user?.id === m.userId;
            return (
              <div
                key={m.id}
                className={`flex flex-col ${isSelf ? 'items-end' : 'items-start'}`}
              >
                <div className="flex items-center gap-2 text-[11px] text-[#929BAD] mb-1">
                  <span className="font-semibold text-[#F5F7FA]">{m.user.name}</span>
                  {m.user.role === 'admin' && (
                    <span className="rounded bg-[#36C9E8]/20 px-1.5 py-0.2 text-[10px] text-[#36C9E8] font-bold">
                      ADMIN
                    </span>
                  )}
                  <span>{new Date(m.createdAt).toLocaleTimeString()}</span>
                </div>
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${
                    isSelf
                      ? 'bg-[#C6F36A]/15 text-[#F5F7FA] border border-[#C6F36A]/30'
                      : 'bg-[#101622] text-[#F5F7FA] border border-white/8'
                  }`}
                >
                  {m.text}
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {modError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-[#FF5D68]/40 bg-[#FF5D68]/10 px-4 py-2.5 text-xs text-[#FF5D68]"
        >
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>{modError}</span>
        </div>
      )}

      {user ? (
        <form onSubmit={handleSend} className="flex gap-2">
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={400}
            placeholder="Cheer for your team..."
            aria-label="Chat message"
            className="flex-1 rounded-xl border border-white/10 bg-[#151D2B] px-4 py-3 text-sm text-[#F5F7FA] placeholder:text-[#929BAD]/60 focus:border-[#C6F36A] focus:outline-none"
          />
          <button
            type="submit"
            disabled={sending || !text.trim()}
            aria-label="Send message"
            className="inline-flex items-center gap-2 rounded-xl bg-[#C6F36A] px-5 py-3 text-sm font-semibold text-[#080B12] hover:bg-[#b5e456] disabled:opacity-50 transition-colors"
          >
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
      ) : (
        <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#151D2B] px-4 py-3 text-sm">
          <span className="text-[#929BAD]">Sign in to join the live fan chat.</span>
          <Link
            to="/auth"
            className="rounded-lg bg-[#C6F36A] px-4 py-1.5 text-xs font-semibold text-[#080B12]"
          >
            Sign In
          </Link>
        </div>
      )}
    </div>
  );
}
