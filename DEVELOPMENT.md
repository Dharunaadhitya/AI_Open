# Krikbuzz Live — Development Plan & Architecture

## Overview
**Krikbuzz Live** is a real-time AI-powered cricket match centre built for the India AI Open Hackathon.
It delivers live ball-by-ball updates over WebSockets with sequence-based replay, over-by-over fan predictions with live leaderboards, moderated real-time fan chat, grounded AI commentary, an "Ask the Match" conversational assistant, match analytics, and an admin control dashboard.

## Repository Structure
```
d:\AI_Open\
├── backend/                 # Node.js + Express + TypeScript + Prisma + ws + Redis
│   ├── prisma/
│   │   ├── schema.prisma    # PostgreSQL schema (User, Match, Ball, Prediction, ChatMessage, ModerationLog)
│   │   └── seed.ts          # Admin & demo match seed script
│   ├── src/
│   │   ├── config/          # Env config, logger, db, redis
│   │   ├── middleware/      # JWT auth, role guard, error handler, rate limiter
│   │   ├── services/        # Simulator, score engine, AI (Gemini/Groq), moderation, pubsub
│   │   ├── routes/          # REST API endpoints (/api/health, /api/auth, /api/matches, /api/admin)
│   │   ├── ws/              # WebSocket server (/ws?matchId=<id>&since=<seq>) & replay
│   │   └── app.ts / server.ts
│   └── tests/               # Vitest unit & integration + 50-client WS load test
├── frontend/                # React + Vite + TypeScript + Tailwind + Framer Motion + TanStack Query
│   ├── src/
│   │   ├── components/      # Reusable UI, navigation, scoreboard, pitch/ball strips, charts
│   │   ├── pages/           # Home, Live Match, Predictions, Leaderboard, Chat, Ask AI, Stats, Auth, Admin
│   │   ├── hooks/           # WebSocket client with seq tracking & reconnect, auth, queries
│   │   ├── lib/             # API client, score derivation, types
│   │   └── sw.ts / pwa      # Service worker / offline scorecard support
├── docker-compose.yml       # PostgreSQL + Redis + Backend + Frontend
├── DEVELOPMENT.md           # This plan & phase tracking
└── README.md                # Setup, architecture, scaling to 100k users, test results
```

## Implementation Phases

### Phase 1: Project Setup, Database Schema, Auth & API Structure
- Initialize `backend/` (Express, TypeScript, Prisma, Zod, bcryptjs, jsonwebtoken, ws, ioredis) and `frontend/` (Vite, React, TypeScript, Tailwind CSS v4, Framer Motion, Lucide React, TanStack Query, React Router).
- Define normalized PostgreSQL schema in `prisma/schema.prisma` with indexes, foreign keys, and unique constraints (`@@unique([matchId, seq])`, `@@unique([userId, matchId, innings, over])`).
- Implement `GET /api/health`, `POST /api/auth/signup`, `POST /api/auth/login`, JWT middleware, role-based authorization (`fan`, `admin`), and admin seed script.
- Configure `.env.example`, `docker-compose.yml`, and error handling.

### Phase 2: Ball Simulator, Score Calculation & WebSocket Replay
- Build deterministic/realistic cricket ball simulator for match `demo` (1 delivery every <= 3s, legal vs illegal balls, strike rotation, over changes, innings transitions, indefinite loop).
- Persist every ball in PostgreSQL with monotonically increasing `seq` before broadcasting.
- Build score derivation engine from stored `Ball` rows (batting card, bowling card, current over strip, RR, RRR, target).
- Implement `/ws?matchId=<id>&since=<seq>` with sequence-based replay from PostgreSQL before live event streaming.

### Phase 3: Live Match Centre & Responsive Frontend
- Implement dark stadium-inspired design system (`#080B12`, `#101622`, `#151D2B`, `#C6F36A`, `#36C9E8`, `#FF5D68`).
- Desktop sidebar + mobile bottom navigation.
- Live Match Centre: Match header, derived scoreboard, batsmen & bowlers tables, current over horizontal ball strip, ball-by-ball feed with AI commentary, connection/reconnect indicator, loading skeletons, empty/error states.
- Landing / Home, Auth (Login/Signup), and Match Statistics pages.

### Phase 4: Prediction Engine, Scoring & Leaderboard
- Implement `POST /api/matches/:id/predictions` with over-lock validation, unique DB constraint/transaction, and `0-5`, `6-10`, `11+` buckets.
- Backend over-completion scoring (10 pts exact, 3 pts adjacent, 0 pts wrong) and WebSocket broadcast of prediction results.
- Implement `GET /api/matches/:id/leaderboard`.
- Build Predictions page (countdown, bucket buttons, lock indicator, history) and Leaderboard page.

### Phase 5: Fan Chat, Rate Limiting & AI Moderation
- Implement `POST /api/matches/:id/chat` and `GET /api/matches/:id/chat` with 5 msgs / 10s per-user rate limit.
- Fast AI moderation (Gemini + deterministic fallback blocklist/regex) returning HTTP 422 on blocked messages without broadcasting.
- Real-time chat broadcast over WebSocket and Fan Chat UI with auto-scroll and connection status.

### Phase 6: AI Commentary & Ask the Match
- Asynchronous background AI commentary generator triggered after ball persistence + broadcast, updating DB and emitting commentary WS event (with deterministic fallback).
- Grounded `POST /api/matches/:id/ask` querying PostgreSQL stats first, passing verified context to Gemini/Groq, and returning `"I don't have enough match data to answer that question accurately yet."` when insufficient.
- Build Ask the Match UI (suggested questions, history, loading, error states, voice input bonus).

### Phase 7: Admin Dashboard, Redis Integration & Bonus Features
- Modular Redis Pub/Sub adapter (`REDIS_URL`) with graceful in-memory fallback.
- Admin-only REST endpoints (`POST /api/matches/:id/simulate`, pause/resume, stats, moderation logs, connected clients).
- Admin Dashboard UI.
- Bonus features: PWA offline scorecard, wicket push/browser notifications, AI innings summary with 3 key highlights, voice Ask the Match, live match stats charts.

### Phase 8: Testing, Optimization, Documentation & Deployment
- Comprehensive Vitest test suite covering auth, roles, ball sequence, score math, legal/illegal deliveries, over transitions, WS replay, predictions, chat rate limit & moderation, Ask the Match grounding, and API contract.
- 50-client WebSocket load & latency test.
- Final `README.md` with architecture, 100k-user scaling analysis, and honest test results.
