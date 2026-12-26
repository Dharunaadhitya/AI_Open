import type {
  Ball,
  ChatMessage,
  LeaderboardEntry,
  MatchSnapshot,
  Prediction,
  PredictionBucket,
  User,
} from '../types/cricket';

const isLocalHost =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

const envApi = import.meta.env.VITE_API_URL || '';
const API_BASE =
  envApi && (isLocalHost || !envApi.includes('localhost'))
    ? envApi
    : isLocalHost
      ? ''
      : 'https://krikbuzz-backend-meph.onrender.com';

export function getStoredToken(): string | null {
  return localStorage.getItem('krikbuzz_token');
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem('krikbuzz_token', token);
  } else {
    localStorage.removeItem('krikbuzz_token');
  }
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(res.status, data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  health: () => request<{ status: string; database: string }>('/api/health'),

  signup: (body: { name: string; email: string; password: string }) =>
    request<{ token: string; user: User }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  login: (body: { email: string; password: string }) =>
    request<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  me: () => request<{ user: User }>('/api/auth/me'),

  getMatches: () => request<{ matches: MatchSnapshot[] }>('/api/matches'),

  getMatch: (id: string) => request<MatchSnapshot>(`/api/matches/${id}`),

  getBalls: (id: string, since = 0) =>
    request<{ balls: Ball[] }>(`/api/matches/${id}/balls?since=${since}`),

  submitPrediction: (
    id: string,
    body: { innings: number; over: number; bucket: PredictionBucket }
  ) =>
    request<{ prediction: Prediction }>(`/api/matches/${id}/predictions`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  getMyPredictions: (id: string) =>
    request<{ predictions: Prediction[] }>(`/api/matches/${id}/predictions/mine`),

  getLeaderboard: (id: string) =>
    request<{ leaderboard: LeaderboardEntry[] }>(`/api/matches/${id}/leaderboard`),

  getChat: (id: string) => request<{ messages: ChatMessage[] }>(`/api/matches/${id}/chat`),

  postChat: (id: string, text: string) =>
    request<{ message: ChatMessage }>(`/api/matches/${id}/chat`, {
      method: 'POST',
      body: JSON.stringify({ text }),
    }),

  askMatch: (id: string, question: string) =>
    request<{ answer: string }>(`/api/matches/${id}/ask`, {
      method: 'POST',
      body: JSON.stringify({ question }),
    }),

  getHighlights: (id: string) =>
    request<{ highlights: string[] }>(`/api/matches/${id}/highlights`),

  // Admin
  getAdminOverview: (matchId = 'demo') =>
    request<Record<string, unknown>>(`/api/admin/overview?matchId=${matchId}`),

  simulateBall: (id: string) =>
    request<{ ball: Ball }>(`/api/matches/${id}/simulate`, { method: 'POST' }),

  toggleSimulator: (id: string) =>
    request<{ match: MatchSnapshot['match'] }>(
      `/api/admin/matches/${id}/toggle-simulator`,
      { method: 'POST' }
    ),

  startMatch: (id: string) =>
    request<{ match: MatchSnapshot['match'] }>(`/api/admin/matches/${id}/start`, {
      method: 'POST',
    }),

  resetMatch: (id: string) =>
    request<{ match: MatchSnapshot['match'] }>(`/api/admin/matches/${id}/reset`, {
      method: 'POST',
    }),
};
