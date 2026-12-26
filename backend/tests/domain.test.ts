import { describe, it, expect, beforeEach } from 'vitest';
import type { Ball, Match } from '@prisma/client';
import { computeInningsSummary, buildMatchSnapshot, formatOvers } from '../src/services/scoreEngine.js';
import { calculatePredictionPoints, getBucketForRuns } from '../src/services/predictionService.js';
import { checkChatRateLimit, clearChatRateLimit } from '../src/services/chatService.js';
import { moderateChatMessage } from '../src/services/aiService.js';
import { generateDeterministicCommentary } from '../src/services/simulator.js';
import { signToken, verifyToken, requireRole } from '../src/middleware/auth.js';

function makeBall(overrides: Partial<Ball>): Ball {
  return {
    id: `b-${overrides.seq ?? 1}`,
    matchId: 'demo',
    innings: 1,
    seq: 1,
    over: 1,
    ball: 1,
    striker: 'R. Sharma',
    nonStriker: 'Y. Jaiswal',
    bowler: 'M. Starc',
    batsmanRuns: 0,
    extraRuns: 0,
    extraType: 'NONE',
    totalRuns: 0,
    wicket: false,
    wicketType: null,
    dismissedPlayer: null,
    isLegal: true,
    commentary: null,
    createdAt: new Date(),
    ...overrides,
  };
}

const demoMatch: Match = {
  id: 'demo',
  teamAName: 'India',
  teamAShort: 'IND',
  teamAColor: '#36C9E8',
  teamBName: 'Australia',
  teamBShort: 'AUS',
  teamBColor: '#C6F36A',
  tournament: 'AI Open T20',
  venue: 'Mumbai',
  status: 'LIVE',
  currentInnings: 1,
  oversPerInnings: 20,
  battingTeam: 'IND',
  bowlingTeam: 'AUS',
  target: null,
  simulatorActive: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

describe('Score Calculation & Legal/Illegal Deliveries', () => {
  it('formats overs accurately from legal balls', () => {
    expect(formatOvers(0)).toBe('0.0');
    expect(formatOvers(5)).toBe('0.5');
    expect(formatOvers(6)).toBe('1.0');
    expect(formatOvers(15)).toBe('2.3');
  });

  it('excludes wides and no-balls from legal ball count while counting runs', () => {
    const balls: Ball[] = [
      makeBall({ seq: 1, over: 1, ball: 1, batsmanRuns: 4, totalRuns: 4, isLegal: true }),
      makeBall({ seq: 2, over: 1, ball: 1, batsmanRuns: 0, extraRuns: 1, extraType: 'WIDE', totalRuns: 1, isLegal: false }),
      makeBall({ seq: 3, over: 1, ball: 1, batsmanRuns: 1, extraRuns: 1, extraType: 'NO_BALL', totalRuns: 2, isLegal: false }),
      makeBall({ seq: 4, over: 1, ball: 2, batsmanRuns: 6, totalRuns: 6, isLegal: true }),
      makeBall({ seq: 5, over: 1, ball: 3, batsmanRuns: 0, totalRuns: 0, wicket: true, wicketType: 'Bowled', dismissedPlayer: 'R. Sharma', isLegal: true }),
    ];

    const summary = computeInningsSummary(balls, 1, 'IND', 'AUS', 20, null);
    expect(summary.runs).toBe(13);
    expect(summary.wickets).toBe(1);
    expect(summary.legalBalls).toBe(3);
    expect(summary.overs).toBe('0.3');
    expect(summary.runRate).toBe(26);
  });

  it('computes required run rate in 2nd innings with target', () => {
    const balls: Ball[] = [
      makeBall({ seq: 1, innings: 2, over: 1, ball: 1, batsmanRuns: 4, totalRuns: 4, isLegal: true }),
    ];
    const summary = computeInningsSummary(balls, 2, 'AUS', 'IND', 20, 124);
    expect(summary.target).toBe(124);
    expect(summary.requiredRunRate).toBeGreaterThan(0);
    const snap = buildMatchSnapshot({ ...demoMatch, currentInnings: 2, target: 124 }, balls);
    expect(snap.lastSeq).toBe(1);
  });
});

describe('Prediction Scoring', () => {
  it('maps runs to buckets correctly', () => {
    expect(getBucketForRuns(0)).toBe('0-5');
    expect(getBucketForRuns(5)).toBe('0-5');
    expect(getBucketForRuns(6)).toBe('6-10');
    expect(getBucketForRuns(10)).toBe('6-10');
    expect(getBucketForRuns(11)).toBe('11+');
  });

  it('awards 10 for exact, 3 for adjacent, 0 for opposite', () => {
    expect(calculatePredictionPoints('0-5', 3)).toBe(10);
    expect(calculatePredictionPoints('0-5', 8)).toBe(3);
    expect(calculatePredictionPoints('0-5', 14)).toBe(0);
    expect(calculatePredictionPoints('6-10', 2)).toBe(3);
    expect(calculatePredictionPoints('6-10', 12)).toBe(3);
    expect(calculatePredictionPoints('11+', 15)).toBe(10);
  });
});

describe('Fan Chat Rate Limiting & Deterministic Moderation', () => {
  beforeEach(() => {
    clearChatRateLimit('user-1');
  });

  it('allows up to 5 messages in 10 seconds and blocks the 6th', () => {
    const now = 1_000_000;
    for (let i = 0; i < 5; i++) {
      expect(checkChatRateLimit('user-1', now + i * 100)).toBe(true);
    }
    expect(checkChatRateLimit('user-1', now + 600)).toBe(false);
    // After 10s window expires, allows again
    expect(checkChatRateLimit('user-1', now + 10_500)).toBe(true);
  });

  it('blocks abusive or threatening messages deterministically', async () => {
    const bad1 = await moderateChatMessage('You are a fucking idiot');
    expect(bad1.allowed).toBe(false);

    const bad2 = await moderateChatMessage('I will kill you');
    expect(bad2.allowed).toBe(false);

    const good = await moderateChatMessage('What a cracking cover drive by Kohli!');
    expect(good.allowed).toBe(true);
  });
});

describe('Auth JWT & Role Authorization', () => {
  it('signs and verifies JWT tokens', () => {
    const token = signToken({
      userId: 'u1',
      email: 'fan@example.com',
      name: 'Fan',
      role: 'fan',
    });
    const decoded = verifyToken(token);
    expect(decoded.userId).toBe('u1');
    expect(decoded.role).toBe('fan');
  });

  it('rejects non-admin users on admin-only middleware', () => {
    const mw = requireRole('admin');
    let statusCode = 0;
    const req = { user: { userId: 'u1', email: 'a@b.com', name: 'Fan', role: 'fan' } } as any;
    const res = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json() {
        return this;
      },
    } as any;
    let nextCalled = false;
    mw(req, res, () => {
      nextCalled = true;
    });
    expect(statusCode).toBe(403);
    expect(nextCalled).toBe(false);
  });
});

describe('Grounded Commentary Template', () => {
  it('generates accurate commentary for wickets and boundaries', () => {
    const wicketText = generateDeterministicCommentary({
      batsmanRuns: 0,
      extraRuns: 0,
      extraType: 'NONE',
      totalRuns: 0,
      wicket: true,
      wicketType: 'Bowled',
      striker: 'V. Kohli',
      bowler: 'M. Starc',
    });
    expect(wicketText).toContain('OUT!');
    expect(wicketText).toContain('V. Kohli');
  });
});
