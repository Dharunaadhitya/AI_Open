import { useCallback, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider, useToast } from './context/ToastContext';
import { Layout } from './components/Layout';
import { useMatchSocket } from './hooks/useMatchSocket';
import { HomePage } from './pages/HomePage';
import { LiveMatchPage } from './pages/LiveMatchPage';
import { PredictionsPage } from './pages/PredictionsPage';
import { LeaderboardPage } from './pages/LeaderboardPage';
import { ChatPage } from './pages/ChatPage';
import { AskMatchPage } from './pages/AskMatchPage';
import { StatsPage } from './pages/StatsPage';
import { AuthPage } from './pages/AuthPage';
import { AdminPage } from './pages/AdminPage';
import type { Ball, ChatMessage } from './types/cricket';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 2000,
    },
  },
});

function AppShell() {
  const { showToast } = useToast();
  const [liveChatMessages, setLiveChatMessages] = useState<ChatMessage[]>([]);

  const handleChatEvent = useCallback((msg: ChatMessage) => {
    setLiveChatMessages((prev) =>
      prev.some((m) => m.id === msg.id) ? prev : [...prev.slice(-80), msg]
    );
  }, []);

  const handlePredictionScored = useCallback(
    (data: { innings: number; over: number; actualRuns: number; actualBucket: string }) => {
      showToast(
        `Over ${data.over} complete (${data.actualRuns} runs · ${data.actualBucket}). Leaderboard updated!`,
        'info'
      );
      queryClient.invalidateQueries({ queryKey: ['leaderboard'] });
      queryClient.invalidateQueries({ queryKey: ['my-predictions'] });
    },
    [showToast]
  );

  const handleWicket = useCallback(
    (ball: Ball) => {
      showToast(
        `WICKET! ${ball.dismissedPlayer} (${ball.wicketType}) off ${ball.bowler}`,
        'error'
      );
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try {
          new Notification('Krikbuzz Live — WICKET!', {
            body: `${ball.dismissedPlayer} is out (${ball.wicketType}) off ${ball.bowler}!`,
          });
        } catch {
          // Ignore browser notification errors
        }
      }
    },
    [showToast]
  );

  const { match, balls, status, error, loading } = useMatchSocket({
    matchId: 'demo',
    onChatEvent: handleChatEvent,
    onPredictionScored: handlePredictionScored,
    onWicket: handleWicket,
  });

  return (
    <Layout wsStatus={status}>
      <Routes>
        <Route path="/" element={<HomePage match={match} balls={balls} loading={loading} />} />
        <Route
          path="/match/:id"
          element={
            <LiveMatchPage match={match} balls={balls} loading={loading} error={error} />
          }
        />
        <Route
          path="/predictions"
          element={<PredictionsPage match={match} balls={balls} />}
        />
        <Route path="/leaderboard" element={<LeaderboardPage />} />
        <Route
          path="/chat"
          element={<ChatPage matchId="demo" wsStatus={status} liveMessages={liveChatMessages} />}
        />
        <Route path="/ask" element={<AskMatchPage matchId="demo" />} />
        <Route path="/stats" element={<StatsPage match={match} balls={balls} loading={loading} />} />
        <Route path="/auth" element={<AuthPage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ToastProvider>
          <BrowserRouter>
            <AppShell />
          </BrowserRouter>
        </ToastProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
