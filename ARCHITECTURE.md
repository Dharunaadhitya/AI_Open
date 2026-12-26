# Krikbuzz Live — System Architecture

## 1. High-Level Architecture Diagram

```mermaid
flowchart LR
  User["Fan / Admin Browser (React + Vite PWA)"]
  WS["WebSocket Server (/ws?matchId&since)"]
  API["REST API (Express 5 + Zod + JWT)"]
  Sim["Ball Simulator (<= 3s tick)"]
  Score["Score Engine (Derived from Balls)"]
  PubSub["Pub/Sub Bus (Redis / In-Memory Fallback)"]
  AI["AI Engine (Gemini / Groq + Deterministic Fallback)"]
  DB[("PostgreSQL (Prisma ORM)")]

  User -- "HTTPS REST" --> API
  User -- "WSS Replay + Live" --> WS
  API --> DB
  API --> AI
  Sim -- "1. Persist Ball (seq)" --> DB
  Sim -- "2. Publish Event" --> PubSub
  Sim -- "3. Async Commentary" --> AI
  AI -- "Update Commentary" --> DB
  AI --> PubSub
  PubSub --> WS
  WS -- "Replay Missed seq > since" --> DB
  Score --> DB
```

---

## 2. Data Model (`backend/prisma/schema.prisma`)

- **`User`**: `id`, `name`, `email` (unique), `passwordHash` (bcrypt), `role` (`fan` | `admin`), `createdAt`.
- **`Match`**: `id` (`"demo"`), team names/shorts/colors, `tournament`, `venue`, `status`, `currentInnings`, `oversPerInnings`, `battingTeam`, `bowlingTeam`, `target`, `simulatorActive`.
- **`Ball`**: `id`, `matchId`, `innings`, `seq`, `over`, `ball`, `striker`, `nonStriker`, `bowler`, `batsmanRuns`, `extraRuns`, `extraType` (`NONE` | `WIDE` | `NO_BALL` | `BYE` | `LEG_BYE`), `totalRuns`, `wicket`, `wicketType`, `dismissedPlayer`, `isLegal`, `commentary`.
  - **Constraints & Indexes**: `@@unique([matchId, seq])`, `@@index([matchId, seq])`, `@@index([matchId, innings, over])`.
- **`Prediction`**: `id`, `userId`, `matchId`, `innings`, `over`, `bucket` (`0-5` | `6-10` | `11+`), `points` (`10`/`3`/`0`), `actualRuns`, `scored`.
  - **Constraints & Indexes**: `@@unique([userId, matchId, innings, over])`, `@@index([matchId, innings, over])`.
- **`ChatMessage`**: `id`, `userId`, `matchId`, `text`, `createdAt`. Indexed by `[matchId, createdAt]`.
- **`ModerationLog`**: `id`, `userId`, `matchId`, `text`, `reason`, `source` (`rule` | `ai`), `createdAt`.

---

## 3. Real-Time Delivery & Sequence Replay Flow

1. Every simulated or manual delivery is serialized through a promise queue (`generationQueue`) and persisted in PostgreSQL with a monotonically increasing `seq` **before** broadcasting.
2. When a client connects to `/ws?matchId=<id>&since=<seq>`:
   - Client enters `replaying` mode; incoming live Pub/Sub events are buffered.
   - Server queries PostgreSQL for `seq > since` in ascending order and sends each missed ball.
   - Server emits `replay_complete`, flushes buffered events with `seq > lastSentSeq`, and switches to `live` mode with per-client sequence deduplication.
3. All scoreboard metrics (runs, wickets, overs, RR, RRR, batters, bowlers) are derived deterministically from stored `Ball` rows rather than mutable counters.

---

## 4. Grounded AI & Moderation Architecture

- **Async Ball Commentary**: Runs via `setImmediate` after WebSocket broadcast so delivery latency stays sub-second (`74–76ms` across 50 clients). Uses only the current delivery JSON; falls back to deterministic templates on rate limit or missing key.
- **Ask the Match**: Queries PostgreSQL first, computes verified match statistics via `buildMatchSnapshot`, and passes only verified JSON context to the LLM. Unanswerable questions return `"I don't have enough match data to answer that question accurately yet."`.
- **Chat Moderation**: Runs a deterministic regex blocklist first (never bypassed by AI outages), followed by optional LLM classification, returning `HTTP 422` and logging to `ModerationLog` without broadcasting.

---

## 5. Key Trade-Offs

- **Modular Redis Pub/Sub with In-Memory Fallback**: Uses `ioredis` when `REDIS_URL` is configured for multi-instance fan-out, and falls back to an in-memory `EventEmitter` in single-node/free-tier environments to avoid hard infrastructure coupling.
- **Derived Scorecards vs. Cached Totals**: Computing scorecards from `Ball` rows guarantees zero drift between deliveries and totals; for 100k+ concurrent fans, snapshots and recent balls would be cached in a Redis Sorted Set (`ZADD`) with Postgres read replicas.
- **Vercel + Render Split**: Hosting the static React PWA on Vercel and the persistent Node/WebSocket/Simulator backend + PostgreSQL on Render avoids serverless WebSocket/timer limitations.
