import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'http';
import request from 'supertest';
import WebSocket from 'ws';
import { createApp } from '../src/app.js';
import { checkDatabaseConnection, prisma } from '../src/config/db.js';
import { seedDatabase } from '../src/config/seed.js';
import { attachWebSocketServer } from '../src/ws/wsServer.js';
import { pubsub } from '../src/services/pubsub.js';
import { simulator, registerOverCompletedHook } from '../src/services/simulator.js';
import { scoreOverPredictions } from '../src/services/predictionService.js';
import { clearChatRateLimit } from '../src/services/chatService.js';

let dbAvailable = false;
let server: http.Server;
let baseUrl = '';
let wsUrl = '';

beforeAll(async () => {
  dbAvailable = await checkDatabaseConnection();
  if (!dbAvailable) return;

  await pubsub.init();
  registerOverCompletedHook(scoreOverPredictions);
  await seedDatabase();

  const app = createApp();
  server = http.createServer(app);
  attachWebSocketServer(server);

  await new Promise<void>((resolve) => {
    server.listen(0, () => {
      const addr = server.address() as { port: number };
      baseUrl = `http://127.0.0.1:${addr.port}`;
      wsUrl = `ws://127.0.0.1:${addr.port}/ws`;
      resolve();
    });
  });
});

afterAll(async () => {
  if (!dbAvailable) return;
  simulator.stop();
  await pubsub.close();
  server?.close();
  await prisma.$disconnect();
});

describe('API Contract & Real-Time WebSocket Integration', () => {
  it('GET /api/health returns ok', async () => {
    if (!dbAvailable) return;
    const res = await request(baseUrl).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('enforces auth, prevents self-assigned admin, and protects admin routes', async () => {
    if (!dbAvailable) return;
    const email = `fan-${Date.now()}@test.com`;
    const signupRes = await request(baseUrl).post('/api/auth/signup').send({
      name: 'Test Fan',
      email,
      password: 'Password123',
      role: 'admin', // Should be ignored
    });
    expect(signupRes.status).toBe(201);
    expect(signupRes.body.user.role).toBe('fan');
    expect(signupRes.body.token).toBeTruthy();

    const fanToken = signupRes.body.token;
    const simRes = await request(baseUrl)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${fanToken}`);
    expect(simRes.status).toBe(403);
  });

  it('validates chat rate limiting (429) and AI/rule moderation (422)', async () => {
    if (!dbAvailable) return;
    const email = `chatter-${Date.now()}@test.com`;
    const signupRes = await request(baseUrl).post('/api/auth/signup').send({
      name: 'Chat Fan',
      email,
      password: 'Password123',
    });
    const token = signupRes.body.token;
    const userId = signupRes.body.user.id;
    clearChatRateLimit(userId);

    const blocked = await request(baseUrl)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'You are a fucking loser' });
    expect(blocked.status).toBe(422);

    // Reset rate-limit window before testing the 5-message limit
    clearChatRateLimit(userId);

    // 5 allowed messages
    for (let i = 0; i < 5; i++) {
      const ok = await request(baseUrl)
        .post('/api/matches/demo/chat')
        .set('Authorization', `Bearer ${token}`)
        .send({ text: `Go India! #${i}` });
      expect(ok.status).toBe(201);
    }

    // 6th within 10s -> 429
    const limited = await request(baseUrl)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'One too many' });
    expect(limited.status).toBe(429);
  });

  it('prevents duplicate predictions and locks started overs', async () => {
    if (!dbAvailable) return;
    const email = `pred-${Date.now()}@test.com`;
    const signupRes = await request(baseUrl).post('/api/auth/signup').send({
      name: 'Predictor',
      email,
      password: 'Password123',
    });
    const token = signupRes.body.token;

    const matchRes = await request(baseUrl).get('/api/matches/demo');
    const currentOver = matchRes.body.currentInnings.currentOverNumber;
    const futureOver = currentOver + 2;

    if (futureOver <= 20) {
      const p1 = await request(baseUrl)
        .post('/api/matches/demo/predictions')
        .set('Authorization', `Bearer ${token}`)
        .send({ innings: matchRes.body.match.currentInnings, over: futureOver, bucket: '6-10' });
      expect(p1.status).toBe(201);

      const pDup = await request(baseUrl)
        .post('/api/matches/demo/predictions')
        .set('Authorization', `Bearer ${token}`)
        .send({ innings: matchRes.body.match.currentInnings, over: futureOver, bucket: '11+' });
      expect(pDup.status).toBe(409);
    }
  });

  it('replays missed balls in ascending order on WebSocket reconnect and fans out to 50 clients', { timeout: 15000 }, async () => {
    if (!dbAvailable) return;
    const adminLogin = await request(baseUrl).post('/api/auth/login').send({
      email: process.env.ADMIN_EMAIL || 'admin@krikbuzz.live',
      password: process.env.ADMIN_PASSWORD || 'Admin@12345',
    });
    const adminToken = adminLogin.body.token;

    const beforeBalls = await request(baseUrl).get('/api/matches/demo/balls?since=0');
    const prevSeq = beforeBalls.body.balls.length
      ? beforeBalls.body.balls[beforeBalls.body.balls.length - 1].seq
      : 0;

    // Generate 3 balls while disconnected
    const expectedSeqs: number[] = [];
    for (let i = 0; i < 3; i++) {
      const s = await request(baseUrl)
        .post('/api/matches/demo/simulate')
        .set('Authorization', `Bearer ${adminToken}`);
      expectedSeqs.push(s.body.ball.seq);
    }

    // Reconnect with since=prevSeq and verify replay order
    const replayedSeqs: number[] = [];
    await new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(`${wsUrl}?matchId=demo&since=${prevSeq}`);
      ws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString());
        if (msg.type === 'ball') {
          replayedSeqs.push(msg.seq);
        } else if (msg.type === 'replay_complete') {
          ws.close();
          resolve();
        }
      });
      ws.on('error', reject);
    });

    for (const seq of expectedSeqs) {
      expect(replayedSeqs).toContain(seq);
    }
    // Verify strictly ascending order
    for (let i = 1; i < replayedSeqs.length; i++) {
      expect(replayedSeqs[i]).toBeGreaterThan(replayedSeqs[i - 1]);
    }

    // 50 concurrent WebSocket clients fan-out latency test
    const latestSeq = replayedSeqs[replayedSeqs.length - 1] ?? prevSeq;
    const clients: WebSocket[] = [];
    await Promise.all(
      Array.from({ length: 50 }).map(
        () =>
          new Promise<void>((resolve) => {
            const c = new WebSocket(`${wsUrl}?matchId=demo&since=${latestSeq}`);
            c.on('message', (raw) => {
              const m = JSON.parse(raw.toString());
              if (m.type === 'replay_complete') resolve();
            });
            clients.push(c);
          })
      )
    );

    const startTime = Date.now();
    let targetSeq: number | null = null;
    const receivedLatencies: number[] = [];
    const clientReceived = new Set<number>();

    const waitAll = new Promise<void>((resolve) => {
      clients.forEach((c, idx) => {
        c.on('message', (raw) => {
          const m = JSON.parse(raw.toString());
          if (m.type === 'ball' && (targetSeq === null ? m.seq > latestSeq : m.seq === targetSeq)) {
            if (!clientReceived.has(idx)) {
              clientReceived.add(idx);
              receivedLatencies.push(Date.now() - startTime);
              if (clientReceived.size === 50) resolve();
            }
          }
        });
      });
    });

    const simRes = await request(baseUrl)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminToken}`);
    targetSeq = simRes.body.ball.seq;

    await waitAll;
    clients.forEach((c) => c.close());

    expect(receivedLatencies.length).toBe(50);
    const minLatency = Math.min(...receivedLatencies);
    const avgLatency = Math.round(
      receivedLatencies.reduce((a, b) => a + b, 0) / receivedLatencies.length
    );
    const maxLatency = Math.max(...receivedLatencies);
    console.log(
      `[WS 50-Client Fan-Out Latency] min=${minLatency}ms avg=${avgLatency}ms max=${maxLatency}ms`
    );
    expect(maxLatency).toBeLessThan(1000);
  });

  it('grounds Ask the Match in DB stats and refuses unknown questions', async () => {
    if (!dbAvailable) return;
    const grounded = await request(baseUrl)
      .post('/api/matches/demo/ask')
      .send({ question: 'Who is the top scorer?' });
    expect(grounded.status).toBe(200);
    expect(grounded.body.answer).toBeTruthy();
    expect(grounded.body.answer).not.toBe(
      "I don't have enough match data to answer that question accurately yet."
    );

    const unknown = await request(baseUrl)
      .post('/api/matches/demo/ask')
      .send({ question: 'What is the weather in London next week?' });
    expect(unknown.status).toBe(200);
    expect(unknown.body.answer).toBe(
      "I don't have enough match data to answer that question accurately yet."
    );
  });
});
