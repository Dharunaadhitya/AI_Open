# Krikbuzz Live — Pre-Hackathon QA Audit

**Audit Date:** 2026-12-26  
**Workspace:** `D:\AI_Open`  
**Audit Scope:** Full codebase inspection, PostgreSQL schema/runtime verification, Vitest unit & integration suite (`16/16` passing), live server API checks, and 50-client WebSocket latency measurement.

---

## Executive Summary

| # | Area | Status | Notes |
|---|------|--------|-------|
| 1 | Authentication & Roles | **PASS** | Signup, login, bcryptjs hashing, JWT validation, and server-side `admin` role enforcement verified by tests. |
| 2 | Live Match & Score Engine | **PASS** | Legal vs. illegal deliveries, strike rotation, overs, innings transitions, and derived scorecards verified. Concurrent `tick()`/`/simulate` race fixed. |
| 3 | WebSockets & Replay | **PASS** | Sequence-based replay (`since`), ascending order, duplicate prevention, and 50 concurrent clients verified (`min=74ms, avg=75ms, max=76ms`). |
| 4 | Predictions & Leaderboard | **PASS** | Over-lock enforcement, duplicate prevention (`409`), scoring math (`10`/`3`/`0`), and live leaderboard verified. |
| 5 | Fan Chat & Moderation | **PASS** | 5 msgs/10s rate limiting (`429`), abusive message rejection (`422`), persistence, and WS broadcast verified. |
| 6 | AI Integration | **PARTIAL / PASS (Fallback)** | Grounded DB stats & refusal fallback verified (fixed unknown-question fallback bug). **Live Gemini API calls NOT TESTED** because `GEMINI_API_KEY` is unset in `backend/.env`. |
| 7 | Frontend UI & Pages | **PARTIAL / NOT TESTED (Browser DOM)** | TypeScript + Vite production build passes (`0` errors) and `http://localhost:5173` serves `200 OK`. Interactive Chrome DOM testing **NOT TESTED** (`DevToolsActivePort` unavailable). |
| 8 | Database Schema & Integrity | **PASS** | PostgreSQL 18 synced via Prisma (`db push`), unique constraints, indexes, and transactions verified. |
| 9 | Security | **PASS** | Zero secrets in `frontend/src`, Zod validation on inputs, server-side role checks, signup locks `role` to `fan`. |
| 10 | Deployment & Config | **PARTIAL** | Dockerfiles, `docker-compose.yml`, `.env.example`, Vite `/api` + `/ws` proxy verified. Live Redis Pub/Sub **NOT TESTED** (`REDIS_URL` unset; in-memory fallback active). |

---

## Detailed Findings by Area

### 1. Authentication — **PASS**
- **Verified Files:** `backend/src/routes/auth.ts` (lines 18–118), `backend/src/middleware/auth.ts` (lines 19–77), `backend/src/config/seed.ts` (lines 5–42).
- **Checks:**
  - `POST /api/auth/signup` hashes passwords with `bcryptjs` (`bcrypt.hash(..., 10)`), enforces unique email (`409`), and hardcodes `role: 'fan'` (`auth.ts:37`), preventing privilege escalation.
  - `POST /api/auth/login` verifies password hashes and issues 7-day JWTs.
  - `requireRole('admin')` (`auth.ts:66–77`) enforces server-side authorization (`401`/`403`).
- **Evidence:** Verified in `tests/domain.test.ts` (JWT & role middleware) and `tests/integration.test.ts` (signup with `role: 'admin'` returns `'fan'`; `POST /api/matches/demo/simulate` returns `403` for fans).

### 2. Live Match & Score Engine — **PASS**
- **Verified Files:** `backend/src/services/simulator.ts` (lines 122–288), `backend/src/services/scoreEngine.ts` (lines 38–228), `frontend/src/lib/scoreCalculator.ts`.
- **Issue Found & Fixed:**
  - **Concurrency Race (`backend/src/services/simulator.ts:154–160`)**: Previously, `simulator.tick()` guarded `isGenerating`, while `POST /api/matches/:id/simulate` called `simulator.generateNextBall(match)` directly without synchronization, risking a `seq` unique constraint collision if both fired simultaneously.
  - **Fix Applied:** Added a promise-serialized `generationQueue` inside `generateNextBall()` (`simulator.ts:156–160`) so all ball generations execute sequentially.
- **Evidence:** `tests/domain.test.ts` verified that `WIDE` and `NO_BALL` increment `totalRuns` without incrementing `legalBalls` or overs, and verified `requiredRunRate` in innings 2. Live simulator observed running at `2500ms` intervals on `demo`.

### 3. WebSockets & 50-Client Fan-Out — **PASS**
- **Verified Files:** `backend/src/ws/wsServer.ts` (lines 72–173), `frontend/src/hooks/useMatchSocket.ts` (lines 89–203).
- **Checks:**
  - Reconnection replay queries PostgreSQL (`seq > since`, ascending), emits `replay_complete`, and flushes buffered live events with `seq <= lastSentSeq` deduplication (`wsServer.ts:39–43`, `134–162`).
  - **50-Client Measurement (`tests/integration.test.ts:144–236`)**: Connected 50 concurrent `ws` clients, triggered a delivery via `POST /api/matches/demo/simulate`, and measured delivery latency across all 50 clients:
    - **Min:** `74 ms`
    - **Avg:** `75 ms`
    - **Max:** `76 ms`

### 4. Predictions & Leaderboard — **PASS**
- **Verified Files:** `backend/src/services/predictionService.ts` (lines 25–155), `backend/src/routes/matches.ts` (lines 77–128).
- **Checks:**
  - Transactional submission (`prisma.$transaction`) rejects started/past overs (`409`) and duplicate user+match+innings+over predictions (`409`, backed by `@@unique([userId, matchId, innings, over])` in `schema.prisma:101`).
  - Scoring awards `10` (exact), `3` (adjacent), `0` (other) in `predictionService.ts:14–23`.
- **Evidence:** Verified in `tests/domain.test.ts` and `tests/integration.test.ts`.

### 5. Fan Chat & Moderation — **PASS**
- **Verified Files:** `backend/src/services/chatService.ts` (lines 7–68), `backend/src/services/aiService.ts` (lines 163–204).
- **Checks:**
  - Sliding-window rate limit enforces max 5 messages per 10 seconds per user (`429`).
  - Deterministic regex blocklist runs before any AI call (`aiService.ts:163–183`) and rejects abusive/threatening messages with `HTTP 422`, logging to `ModerationLog` without broadcasting.
- **Evidence:** Verified in `tests/domain.test.ts`, `tests/integration.test.ts`, and live `POST /api/matches/demo/chat` checks.

### 6. AI Integration — **PASS (Deterministic Fallback) / NOT TESTED (Live Gemini API)**
- **Verified Files:** `backend/src/services/aiService.ts` (lines 15–392).
- **Issue Found & Fixed:**
  - **Unknown Question Refusal (`backend/src/services/aiService.ts:387–392`)**: When `GEMINI_API_KEY` was unset, the deterministic fallback returned the current match score for *any* unrecognized question instead of the required refusal message (`"I don't have enough match data to answer that question accurately yet."`).
  - **Fix Applied:** Restricted the score fallback to explicit score/status/innings queries and returned `"I don't have enough match data to answer that question accurately yet."` for all other unknown questions (`aiService.ts:387–392`).
- **What Is NOT TESTED:**
  - Live `callGemini`, `callGroq`, and `callOpenRouter` network requests were **NOT TESTED** because `GEMINI_API_KEY`, `GROQ_API_KEY`, and `OPENROUTER_API_KEY` are currently empty in `backend/.env`.

### 7. Frontend — **PASS (Build & Serving) / NOT TESTED (Interactive Browser DOM)**
- **Verified Files:** `frontend/src/App.tsx`, `frontend/src/pages/*`, `frontend/src/hooks/useMatchSocket.ts`.
- **Checks:**
  - `tsc -b && vite build` passed cleanly (`0` TypeScript errors, bundle built in `7.25s`).
  - `http://localhost:5173` returned `HTTP 200`.
- **What Is NOT TESTED:**
  - Interactive browser click-through across all 9 pages in Chrome was **NOT TESTED** because Chrome remote debugging (`DevToolsActivePort`) is not enabled in the local environment.

### 8. Database Schema & Persistence — **PASS**
- **Verified Files:** `backend/prisma/schema.prisma` (lines 1–125).
- **Checks:**
  - `@@unique([matchId, seq])` and `@@index([matchId, seq])` on `Ball` (`schema.prisma:85–86`).
  - `@@unique([userId, matchId, innings, over])` on `Prediction` (`schema.prisma:101`).
  - PostgreSQL 18 schema synced via `npx prisma db push` and seeded via `npm run seed`.

### 9. Security — **PASS**
- **Checks:**
  - Searched `frontend/src/**/*.ts*` for `GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `JWT_SECRET`, and `DATABASE_URL`: **0 matches**.
  - Zod schema validation on auth, predictions, chat, and ask endpoints.
  - Admin routes (`/api/admin/*` and `POST /api/matches/:id/simulate`) enforce `authenticate` + `requireRole('admin')`.

### 10. Deployment & Environment — **PARTIAL**
- **Verified Files:** `docker-compose.yml`, `backend/Dockerfile`, `frontend/Dockerfile`, `backend/.env.example`, `frontend/vite.config.ts`.
- **What Is NOT TESTED:**
  - Docker Compose multi-container build (`docker` CLI is not installed on this Windows host).
  - Live Redis Pub/Sub (`REDIS_URL` is empty in `backend/.env`; `PubSubService` verified running in `in-memory-fallback` mode).

---

## Remaining Action Items Before Demo
1. *(Optional for live LLM)* Add a valid `GEMINI_API_KEY` to `backend/.env` and restart the backend to enable live Gemini commentary, AI moderation, and Gemini-phrased *Ask the Match* responses.
2. *(Manual UI check)* Open `http://localhost:5173` in your browser and click through `/match/demo`, `/predictions`, `/leaderboard`, `/chat`, `/ask`, `/stats`, `/auth`, and `/admin` to visually confirm all interactions.
