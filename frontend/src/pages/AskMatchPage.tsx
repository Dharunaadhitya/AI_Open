import React, { useState } from 'react';
import { Bot, Mic, MicOff, Send, Sparkles } from 'lucide-react';
import { api } from '../lib/api';

interface QaMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

const SUGGESTED_QUESTIONS = [
  'Who is the top scorer?',
  'How many wickets have fallen?',
  'What is the current run rate?',
  'Which bowler has taken the most wickets?',
  'How many runs are required to win?',
  'What happened in the previous over?',
];

export function AskMatchPage({ matchId = 'demo' }: { matchId?: string }) {
  const [messages, setMessages] = useState<QaMessage[]>([]);
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);

  const ask = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed || loading) return;
    setError(null);
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: trimmed }]);
    setQuestion('');
    setLoading(true);

    try {
      const res = await api.askMatch(matchId, trimmed);
      setMessages((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, role: 'assistant', text: res.answer },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reach Match AI');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    ask(question);
  };

  const toggleVoice = () => {
    const SpeechRecognition =
      (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setError('Voice input is not supported in this browser.');
      return;
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const recognition = new (SpeechRecognition as any)();
    recognition.lang = 'en-US';
    recognition.interimResults = false;

    setListening(true);
    recognition.onresult = (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => {
      const transcript = event.results[0]?.[0]?.transcript;
      if (transcript) {
        ask(transcript);
      }
      setListening(false);
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);
    recognition.start();
  };

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      <div>
        <div className="inline-flex items-center gap-2 rounded-full border border-[#36C9E8]/30 bg-[#36C9E8]/10 px-3 py-1 text-xs font-semibold text-[#36C9E8] mb-2">
          <Sparkles className="h-3.5 w-3.5" />
          GROUNDED POSTGRESQL + GEMINI AI
        </div>
        <h1 className="font-display text-2xl font-bold text-[#F5F7FA]">Ask the Match AI</h1>
        <p className="text-sm text-[#929BAD]">
          Every answer is computed from verified match deliveries—never guessed or invented.
        </p>
      </div>

      {/* Suggested Questions */}
      <div className="flex flex-wrap gap-2">
        {SUGGESTED_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={loading}
            onClick={() => ask(q)}
            className="rounded-full border border-white/10 bg-[#151D2B] px-3.5 py-1.5 text-xs font-medium text-[#D7DFEA] hover:border-[#C6F36A]/50 hover:text-[#C6F36A] transition-colors"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Conversation */}
      <div className="min-h-[340px] max-h-[460px] overflow-y-auto rounded-2xl border border-white/8 bg-[#151D2B] p-5 space-y-4">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 text-center text-[#929BAD]">
            <Bot className="h-10 w-10 mb-3 text-[#36C9E8] opacity-80" />
            <p className="text-sm font-medium text-[#F5F7FA]">Ask anything about the live match</p>
            <p className="mt-1 text-xs max-w-md">
              Try clicking a suggested question above or use the microphone button for voice queries.
            </p>
          </div>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                  m.role === 'user'
                    ? 'bg-[#C6F36A]/15 border border-[#C6F36A]/30 text-[#F5F7FA]'
                    : 'bg-[#101622] border border-[#36C9E8]/25 text-[#F5F7FA]'
                }`}
              >
                {m.role === 'assistant' && (
                  <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-[#36C9E8]">
                    <Bot className="h-3.5 w-3.5" /> Match AI
                  </div>
                )}
                {m.text}
              </div>
            </div>
          ))
        )}

        {loading && (
          <div className="flex items-center gap-2 text-xs text-[#36C9E8] animate-pulse">
            <Bot className="h-4 w-4" /> Querying live match database...
          </div>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-[#FF5D68]/40 bg-[#FF5D68]/10 px-4 py-2.5 text-xs text-[#FF5D68]"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex gap-2">
        <button
          type="button"
          onClick={toggleVoice}
          aria-label="Voice question"
          title="Ask using voice"
          className={`rounded-xl border px-3.5 py-3 transition-colors ${
            listening
              ? 'border-[#FF5D68] bg-[#FF5D68]/20 text-[#FF5D68]'
              : 'border-white/10 bg-[#151D2B] text-[#929BAD] hover:text-[#F5F7FA]'
          }`}
        >
          {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        </button>
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about top scorer, wickets, run rate, previous over..."
          aria-label="Ask the match"
          className="flex-1 rounded-xl border border-white/10 bg-[#151D2B] px-4 py-3 text-sm text-[#F5F7FA] placeholder:text-[#929BAD]/60 focus:border-[#36C9E8] focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading || !question.trim()}
          className="inline-flex items-center gap-2 rounded-xl bg-[#36C9E8] px-5 py-3 text-sm font-semibold text-[#080B12] hover:bg-[#2bb8d6] disabled:opacity-50 transition-colors"
        >
          <Send className="h-4 w-4" />
          <span className="hidden sm:inline">Ask</span>
        </button>
      </form>
    </div>
  );
}
