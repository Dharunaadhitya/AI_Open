# Krikbuzz Live — Real-Time Cricket Match Centre with AI Intelligence

Built for the **India AI Open Hackathon**.

Krikbuzz Live is a production-quality, real-time cricket match platform featuring sub-second WebSocket ball delivery with sequence-based replay, over-by-over fan predictions with live leaderboards, moderated real-time fan chat, grounded AI commentary, an "Ask the Match" conversational assistant, match analytics, and an admin control console.

---

## Architecture

- **Frontend**: React 19, Vite, TypeScript, Tailwind CSS v4, Framer Motion, TanStack Query, React Router, PWA Service Worker & Offline Cache.
- **Backend**: Node.js, Express 5, TypeScript, Prisma ORM, `ws` WebSocket Server, Zod validation, `bcryptjs` + JWT auth.
- **Database**: PostgreSQL (normalized `User`, `Match`, `Ball`, `Prediction`, `ChatMessage`, `ModerationLog` models with unique sequence & prediction constraints).
- **Pub/Sub**: Modular Redis Pub/Sub (`ioredis`) with automatic in-memory fallback when `REDIS_URL` is not configured.
- **AI Engine**: Google Gemini (`gemini-2.5-flash`) primary with Groq / OpenRouter fallback and deterministic rule/template fallbacks so core functionality never breaks if an API key is absent or rate-limited.

---

## Quick Start

### Option A: Docker Compose (Recommended)
```bash
docker compose up --build
```
- Frontend: `http://localhost:5173`
- Backend API & WS: `http://localhost:4000`

### Option B: Local Development
1. **Configure Backend**:
   ```bash
   cd backend
   cp .env.example .env
   # Set DATABASE_URL to your PostgreSQL instance and optionally GEMINI_API_KEY
   npm install
   npx prisma db push
   npm run seed
   npm run dev
   ```
2. **Configure Frontend**:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```

Default seeded admin credentials (override via `.env`):
- Email: `admin@krikbuzz.live`
- Password: `Admin@12345`

---

## Feature Status

| Feature | Status | Notes |
|---|---|---|
| Live Match Centre & Ball Simulator | Complete | Continuous `demo` match, 2.5s deliveries, derived scorecards |
| WebSocket Fan-Out & Replay | Complete | `/ws?matchId&since`, ascending replay, 50-client tested (`74–76ms`) |
| Over Predictions & Leaderboard | Complete | `0-5`, `6-10`, `11+` buckets, over-lock, `10`/`3`/`0` scoring |
| Moderated Fan Chat | Complete | 5 msgs/10s rate limit (`429`), rule + AI moderation (`422`) |
| Grounded Ask the Match & Commentary | Complete | PostgreSQL-grounded stats, refusal fallback, async commentary |
| Admin Console & Auth | Complete | bcrypt + JWT, role guards, simulator controls, moderation logs |
| Bonus Features | Complete | PWA offline cache, wicket alerts, 3 AI highlights, voice Ask AI, Manhattan chart |

---

## AI Usage Log

- **LLM Providers**: Designed for Google Gemini (`gemini-2.5-flash`) primary with Groq (`openai/gpt-oss-20b`) and OpenRouter fallbacks, plus deterministic rule/template fallbacks when keys are absent or rate-limited (`429`).
- **Development & QA**: Built and audited using Antigravity AI coding assistant for scaffolding, TypeScript/Prisma implementation, test authoring, and pre-hackathon verification (documented in `HACKATHON_AUDIT.md`).

---

## Required API Contract

| Method / Protocol | Endpoint | Description |
|---|---|---|
| `GET` | `/api/health` | Service & DB health check (`{ "status": "ok" }`) |
| `POST` | `/api/auth/signup` | Register fan account (`role` locked to `fan`) |
| `POST` | `/api/auth/login` | Authenticate and receive JWT + user |
| `GET` | `/api/matches` | List matches with derived snapshots |
| `GET` | `/api/matches/:id/balls?since=<seq>` | Fetch balls with `seq > since` in ascending order |
| `WS` | `/ws?matchId=<id>&since=<seq>` | Replay missed balls then stream live events |
| `POST` | `/api/matches/:id/predictions` | Submit over prediction (`0-5`, `6-10`, `11+`) |
| `GET` | `/api/matches/:id/leaderboard` | Match prediction leaderboard |
| `POST` | `/api/matches/:id/chat` | Post moderated fan chat message |
| `POST` | `/api/matches/:id/ask` | Grounded Ask the Match AI query |
| `POST` | `/api/matches/:id/simulate` | Admin-only manual delivery trigger |

---

## Scaling from 50 to 100,000 Concurrent Fans

The current architecture is designed and tested for 50+ simultaneous WebSocket clients on a single Node.js instance with PostgreSQL and optional Redis Pub/Sub. To scale to **100,000 concurrent fans**, the following changes would be required:

1. **Horizontal WebSocket Gateway Tier**: Run multiple stateless WebSocket fan-out nodes behind an L7 load balancer (NGINX / Envoy / AWS ALB) with Redis Pub/Sub or NATS JetStream broadcasting each delivery once to all gateway nodes.
2. **Read Replicas & Connection Pooling**: Place PgBouncer in front of PostgreSQL and route `GET /api/matches/:id/balls?since=<seq>` replay queries to read replicas or a Redis Sorted Set (`ZADD match:<id>:balls <seq> <json>`) cache so 100k reconnects never hit primary Postgres.
3. **Edge Caching & CDN**: Cache static assets and initial match snapshots at the CDN edge; use incremental delta sync (`since=<seq>`) over WebSockets.
4. **Rate Limiting & Moderation Queue**: Move chat rate limiting from in-memory Maps to Redis sliding-window counters (`INCR` + `EXPIRE`), and offload heavy AI tasks to a dedicated worker queue (BullMQ).
5. **Load Testing**: Validate with k6 or Artillery before claiming 100k capacity.
