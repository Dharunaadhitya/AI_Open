import React from 'react';
import { NavLink, Link } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Bot,
  Home,
  LogIn,
  LogOut,
  MessageSquare,
  ShieldCheck,
  Target,
  Trophy,
  Wifi,
  WifiOff,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { WsStatus } from '../hooks/useMatchSocket';

interface LayoutProps {
  children: React.ReactNode;
  wsStatus?: WsStatus;
}

const navItems = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/match/demo', label: 'Live Match', icon: Activity },
  { to: '/predictions', label: 'Predict', icon: Target },
  { to: '/leaderboard', label: 'Leaderboard', icon: Trophy },
  { to: '/chat', label: 'Fan Chat', icon: MessageSquare },
  { to: '/ask', label: 'Ask AI', icon: Bot },
  { to: '/stats', label: 'Stats', icon: BarChart3 },
];

export function ConnectionPill({ status }: { status: WsStatus }) {
  if (status === 'live') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C6F36A]/30 bg-[#C6F36A]/10 px-2.5 py-1 text-xs font-medium text-[#C6F36A]">
        <span className="h-2 w-2 rounded-full bg-[#C6F36A] animate-pulse" />
        LIVE STREAM
      </span>
    );
  }
  if (status === 'replaying' || status === 'connecting' || status === 'reconnecting') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#36C9E8]/30 bg-[#36C9E8]/10 px-2.5 py-1 text-xs font-medium text-[#36C9E8]">
        <RefreshCw className="h-3 w-3 animate-spin" />
        {status === 'replaying' ? 'SYNCING' : 'RECONNECTING'}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FF5D68]/30 bg-[#FF5D68]/10 px-2.5 py-1 text-xs font-medium text-[#FF5D68]">
      <WifiOff className="h-3 w-3" />
      OFFLINE
    </span>
  );
}

export function Layout({ children, wsStatus }: LayoutProps) {
  const { user, logout } = useAuth();

  return (
    <div className="min-h-screen bg-[#080B12] text-[#F5F7FA] flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 border-r border-white/8 bg-[#101622]">
        <div className="flex h-16 items-center gap-2.5 px-5 border-b border-white/8">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#C6F36A] to-[#36C9E8] text-[#080B12] font-bold font-display text-lg">
            K
          </div>
          <div>
            <div className="font-display text-base font-bold tracking-tight text-[#F5F7FA]">
              KRIKBUZZ <span className="text-[#C6F36A]">LIVE</span>
            </div>
            <div className="text-[11px] text-[#929BAD]">AI Cricket Match Centre</div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4 overflow-y-auto" aria-label="Main Navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#C6F36A]/12 text-[#C6F36A] border border-[#C6F36A]/25'
                      : 'text-[#929BAD] hover:bg-white/5 hover:text-[#F5F7FA] border border-transparent'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </NavLink>
            );
          })}

          {user?.role === 'admin' && (
            <NavLink
              to="/admin"
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[#36C9E8]/12 text-[#36C9E8] border border-[#36C9E8]/25'
                    : 'text-[#929BAD] hover:bg-white/5 hover:text-[#F5F7FA] border border-transparent'
                }`
              }
            >
              <ShieldCheck className="h-4 w-4 shrink-0" />
              Admin Console
            </NavLink>
          )}
        </nav>

        <div className="border-t border-white/8 p-4">
          {user ? (
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate text-sm font-medium text-[#F5F7FA]">{user.name}</div>
                <div className="truncate text-xs text-[#929BAD] capitalize">{user.role}</div>
              </div>
              <button
                onClick={logout}
                aria-label="Log out"
                className="rounded-lg p-2 text-[#929BAD] hover:bg-white/5 hover:text-[#FF5D68] transition-colors"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <Link
              to="/auth"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#C6F36A] px-4 py-2.5 text-sm font-semibold text-[#080B12] hover:bg-[#b5e456] transition-colors"
            >
              <LogIn className="h-4 w-4" />
              Sign In / Join
            </Link>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 md:pl-64 flex flex-col min-h-screen">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-white/8 bg-[#080B12]/90 px-4 backdrop-blur-md md:px-6">
          <div className="flex items-center gap-2 md:hidden">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-[#C6F36A] to-[#36C9E8] text-[#080B12] font-bold font-display text-sm">
              K
            </div>
            <span className="font-display text-sm font-bold tracking-tight">
              KRIKBUZZ <span className="text-[#C6F36A]">LIVE</span>
            </span>
          </div>

          <div className="hidden md:flex items-center gap-2 text-xs text-[#929BAD]">
            <Wifi className="h-3.5 w-3.5 text-[#36C9E8]" />
            <span>Match ID: <code className="text-[#F5F7FA]">demo</code></span>
          </div>

          <div className="flex items-center gap-3">
            {wsStatus && <ConnectionPill status={wsStatus} />}
            <div className="md:hidden">
              {user ? (
                <button
                  onClick={logout}
                  className="rounded-lg border border-white/10 bg-[#151D2B] px-2.5 py-1 text-xs text-[#929BAD]"
                >
                  {user.name.split(' ')[0]} · Out
                </button>
              ) : (
                <Link
                  to="/auth"
                  className="rounded-lg bg-[#C6F36A] px-3 py-1 text-xs font-semibold text-[#080B12]"
                >
                  Sign In
                </Link>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 py-5 pb-24 md:px-6 md:py-6 md:pb-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Compact Bottom Navigation */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed bottom-0 inset-x-0 z-40 flex items-center justify-around border-t border-white/10 bg-[#101622]/95 px-1 py-1.5 backdrop-blur-lg md:hidden"
      >
        {navItems.slice(0, 6).map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `flex flex-col items-center gap-0.5 rounded-lg px-2 py-1 text-[10px] font-medium transition-colors ${
                  isActive ? 'text-[#C6F36A]' : 'text-[#929BAD]'
                }`
              }
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
