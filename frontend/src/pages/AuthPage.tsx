import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, Mail, User as UserIcon } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export function AuthPage() {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { login, signup } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const u = await login(email, password);
        showToast(`Welcome back, ${u.name}!`, 'success');
      } else {
        const u = await signup(name, email, password);
        showToast(`Account created! Welcome, ${u.name}.`, 'success');
      }
      navigate('/match/demo');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication failed';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md py-6">
      <div className="rounded-3xl border border-white/10 bg-[#151D2B] p-6 md:p-8 shadow-xl">
        <div className="text-center mb-6">
          <h1 className="font-display text-2xl font-bold text-[#F5F7FA]">
            {mode === 'login' ? 'Sign in to Krikbuzz Live' : 'Create your Fan Account'}
          </h1>
          <p className="mt-1.5 text-sm text-[#929BAD]">
            {mode === 'login'
              ? 'Predict overs, join fan chat, and compete on the live leaderboard.'
              : 'Join thousands of cricket fans following the match live.'}
          </p>
        </div>

        <div className="mb-6 grid grid-cols-2 rounded-xl bg-[#101622] p-1 border border-white/8">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`rounded-lg py-2 text-sm font-semibold transition-colors ${
              mode === 'login' ? 'bg-[#C6F36A] text-[#080B12]' : 'text-[#929BAD]'
            }`}
          >
            Login
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setError(null);
            }}
            className={`rounded-lg py-2 text-sm font-semibold transition-colors ${
              mode === 'signup' ? 'bg-[#C6F36A] text-[#080B12]' : 'text-[#929BAD]'
            }`}
          >
            Sign Up
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-[#FF5D68]/40 bg-[#FF5D68]/10 px-4 py-3 text-xs text-[#FF5D68]"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'signup' && (
            <div>
              <label htmlFor="auth-name" className="block text-xs font-medium text-[#929BAD] mb-1.5">
                Full Name
              </label>
              <div className="relative">
                <UserIcon className="absolute left-3.5 top-3 h-4 w-4 text-[#929BAD]" />
                <input
                  id="auth-name"
                  type="text"
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Virat Fan"
                  className="w-full rounded-xl border border-white/10 bg-[#101622] pl-10 pr-4 py-2.5 text-sm text-[#F5F7FA] placeholder:text-[#929BAD]/50 focus:border-[#C6F36A] focus:outline-none"
                />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-medium text-[#929BAD] mb-1.5">
              Email Address
            </label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-3 h-4 w-4 text-[#929BAD]" />
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="fan@krikbuzz.live"
                className="w-full rounded-xl border border-white/10 bg-[#101622] pl-10 pr-4 py-2.5 text-sm text-[#F5F7FA] placeholder:text-[#929BAD]/50 focus:border-[#C6F36A] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="block text-xs font-medium text-[#929BAD] mb-1.5"
            >
              Password
            </label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-3 h-4 w-4 text-[#929BAD]" />
              <input
                id="auth-password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-white/10 bg-[#101622] pl-10 pr-4 py-2.5 text-sm text-[#F5F7FA] placeholder:text-[#929BAD]/50 focus:border-[#C6F36A] focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-[#C6F36A] py-3 text-sm font-semibold text-[#080B12] hover:bg-[#b5e456] disabled:opacity-60 transition-colors"
          >
            {submitting
              ? 'Please wait...'
              : mode === 'login'
                ? 'Sign In'
                : 'Create Fan Account'}
          </button>
        </form>
      </div>
    </div>
  );
}
