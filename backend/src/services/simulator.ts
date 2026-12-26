import { Ball, ExtraType, Match } from '@prisma/client';
import { prisma } from '../config/db.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { broadcastMatchEvent } from '../ws/wsServer.js';

const LINEUPS: Record<string, { batters: string[]; bowlers: string[] }> = {
  IND: {
    batters: [
      'R. Sharma',
      'Y. Jaiswal',
      'V. Kohli',
      'S. Yadav',
      'R. Pant',
      'H. Pandya',
      'R. Jadeja',
      'A. Patel',
      'K. Yadav',
      'J. Bumrah',
      'A. Singh',
    ],
    bowlers: ['J. Bumrah', 'A. Singh', 'H. Pandya', 'K. Yadav', 'A. Patel', 'R. Jadeja'],
  },
  AUS: {
    batters: [
      'T. Head',
      'M. Marsh',
      'S. Smith',
      'G. Maxwell',
      'M. Stoinis',
      'T. David',
      'M. Wade',
      'P. Cummins',
      'M. Starc',
      'A. Zampa',
      'J. Hazlewood',
    ],
    bowlers: ['M. Starc', 'P. Cummins', 'J. Hazlewood', 'A. Zampa', 'G. Maxwell', 'M. Stoinis'],
  },
};

interface OutcomeChoice {
  weight: number;
  batsmanRuns: number;
  extraRuns: number;
  extraType: ExtraType;
  wicket: boolean;
  wicketType?: string;
  isLegal: boolean;
}

const OUTCOMES: OutcomeChoice[] = [
  { weight: 29, batsmanRuns: 0, extraRuns: 0, extraType: 'NONE', wicket: false, isLegal: true },
  { weight: 32, batsmanRuns: 1, extraRuns: 0, extraType: 'NONE', wicket: false, isLegal: true },
  { weight: 10, batsmanRuns: 2, extraRuns: 0, extraType: 'NONE', wicket: false, isLegal: true },
  { weight: 2, batsmanRuns: 3, extraRuns: 0, extraType: 'NONE', wicket: false, isLegal: true },
  { weight: 13, batsmanRuns: 4, extraRuns: 0, extraType: 'NONE', wicket: false, isLegal: true },
  { weight: 6, batsmanRuns: 6, extraRuns: 0, extraType: 'NONE', wicket: false, isLegal: true },
  { weight: 3.5, batsmanRuns: 0, extraRuns: 1, extraType: 'WIDE', wicket: false, isLegal: false },
  { weight: 1.5, batsmanRuns: 1, extraRuns: 1, extraType: 'NO_BALL', wicket: false, isLegal: false },
  { weight: 1.5, batsmanRuns: 0, extraRuns: 0, extraType: 'NONE', wicket: true, wicketType: 'Caught', isLegal: true },
  { weight: 0.9, batsmanRuns: 0, extraRuns: 0, extraType: 'NONE', wicket: true, wicketType: 'Bowled', isLegal: true },
  { weight: 0.6, batsmanRuns: 0, extraRuns: 0, extraType: 'NONE', wicket: true, wicketType: 'LBW', isLegal: true },
];

function pickOutcome(): OutcomeChoice {
  const totalWeight = OUTCOMES.reduce((sum, o) => sum + o.weight, 0);
  let r = Math.random() * totalWeight;
  for (const o of OUTCOMES) {
    r -= o.weight;
    if (r <= 0) return o;
  }
  return OUTCOMES[0];
}

export function generateDeterministicCommentary(ball: {
  batsmanRuns: number;
  extraRuns: number;
  extraType: ExtraType;
  totalRuns: number;
  wicket: boolean;
  wicketType: string | null;
  striker: string;
  bowler: string;
}): string {
  if (ball.wicket) {
    return `OUT! ${ball.striker} departs (${ball.wicketType || 'Out'}) off ${ball.bowler}. A crucial breakthrough!`;
  }
  if (ball.extraType === 'WIDE') {
    return `Wide ball signaled down the leg side by ${ball.bowler}. ${ball.extraRuns} extra run added.`;
  }
  if (ball.extraType === 'NO_BALL') {
    return `No ball from ${ball.bowler}! ${ball.striker} picks up ${ball.totalRuns} total runs.`;
  }
  if (ball.batsmanRuns === 6) {
    return `SIX! ${ball.striker} launches ${ball.bowler} cleanly over the ropes!`;
  }
  if (ball.batsmanRuns === 4) {
    return `FOUR! Crisp timing from ${ball.striker} off ${ball.bowler}, races away to the boundary.`;
  }
  if (ball.batsmanRuns === 0) {
    return `Dot ball! ${ball.bowler} keeps it tight to ${ball.striker}.`;
  }
  return `${ball.striker} works ${ball.bowler} away for ${ball.batsmanRuns} ${ball.batsmanRuns === 1 ? 'run' : 'runs'}.`;
}

// Optional hooks registered by Phase 4 (prediction scoring) & Phase 6 (AI commentary)
type OverCompletedHook = (matchId: string, innings: number, over: number) => Promise<void>;
type BallCommentaryHook = (ball: Ball) => void;

let onOverCompletedHook: OverCompletedHook | null = null;
let onBallCommentaryHook: BallCommentaryHook | null = null;

export function registerOverCompletedHook(hook: OverCompletedHook) {
  onOverCompletedHook = hook;
}

export function registerBallCommentaryHook(hook: BallCommentaryHook) {
  onBallCommentaryHook = hook;
}

class MatchSimulator {
  private timer: NodeJS.Timeout | null = null;
  private isGenerating = false;
  private generationQueue: Promise<unknown> = Promise.resolve();

  start(): void {
    if (this.timer) return;
    const interval = Math.max(1000, env.simulatorIntervalMs);
    this.timer = setInterval(() => {
      this.tick('demo').catch((err) => {
        logger.error('Simulator tick error', {
          error: err instanceof Error ? err.message : String(err),
        });
      });
    }, interval);
    logger.info('Match simulator started', { intervalMs: interval });
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
      logger.info('Match simulator stopped');
    }
  }

  isRunning(): boolean {
    return this.timer !== null;
  }

  async tick(matchId = 'demo'): Promise<Ball | null> {
    if (this.isGenerating) return null;
    this.isGenerating = true;
    try {
      const match = await prisma.match.findUnique({ where: { id: matchId } });
      if (!match || !match.simulatorActive || match.status === 'UPCOMING') {
        return null;
      }
      return await this.generateNextBall(match);
    } finally {
      this.isGenerating = false;
    }
  }

  generateNextBall(match: Match): Promise<Ball> {
    const task = this.generationQueue.then(() => this._generateNextBallInternal(match));
    this.generationQueue = task.catch(() => {});
    return task;
  }

  private async _generateNextBallInternal(match: Match): Promise<Ball> {
    const existingBalls = await prisma.ball.findMany({
      where: { matchId: match.id },
      orderBy: { seq: 'asc' },
    });

    const lastBall = existingBalls[existingBalls.length - 1];
    const nextSeq = lastBall ? lastBall.seq + 1 : 1;

    const inningsBalls = existingBalls.filter((b) => b.innings === match.currentInnings);
    const legalBallsCount = inningsBalls.filter((b) => b.isLegal).length;
    const wicketsCount = inningsBalls.filter((b) => b.wicket).length;
    const inningsRuns = inningsBalls.reduce((sum, b) => sum + b.totalRuns, 0);

    const maxLegalBalls = match.oversPerInnings * 6;
    const targetReached =
      match.currentInnings === 2 && match.target !== null && inningsRuns >= match.target;
    const inningsComplete =
      legalBallsCount >= maxLegalBalls || wicketsCount >= 10 || targetReached;

    // Handle innings transition or demo loop reset
    if (inningsComplete) {
      if (match.currentInnings === 1) {
        const newTarget = inningsRuns + 1;
        const updatedMatch = await prisma.match.update({
          where: { id: match.id },
          data: {
            currentInnings: 2,
            target: newTarget,
            battingTeam: match.bowlingTeam,
            bowlingTeam: match.battingTeam,
            status: 'LIVE',
          },
        });
        await broadcastMatchEvent(match.id, {
          type: 'match_update',
          matchId: match.id,
          data: updatedMatch,
        });
        return this.generateNextBall(updatedMatch);
      } else {
        // Demo match runs indefinitely: start a fresh match cycle while keeping seq monotonic
        // Archive/clear previous cycle balls? No — to preserve seq > since replay, we keep seq monotonic
        // Actually, clearing old balls resets seq=1 which would break clients with seq=245.
        // Instead, we delete old balls only if we broadcast match_update, OR even cleaner:
        // Reset match to innings 1 and delete old balls + predictions so the scoreboard starts fresh,
        // and send match_update with reset=true. Let's keep it clean:
        await prisma.$transaction([
          prisma.prediction.deleteMany({ where: { matchId: match.id } }),
          prisma.ball.deleteMany({ where: { matchId: match.id } }),
        ]);
        const resetMatch = await prisma.match.update({
          where: { id: match.id },
          data: {
            currentInnings: 1,
            target: null,
            battingTeam: match.teamAShort,
            bowlingTeam: match.teamBShort,
            status: 'LIVE',
          },
        });
        await broadcastMatchEvent(match.id, {
          type: 'match_update',
          matchId: match.id,
          data: { ...resetMatch, reset: true },
        });
        return this.generateNextBall(resetMatch);
      }
    }

    const battingLineup = LINEUPS[match.battingTeam]?.batters || LINEUPS.IND.batters;
    const bowlingLineup = LINEUPS[match.bowlingTeam]?.bowlers || LINEUPS.AUS.bowlers;

    const currentOver = Math.floor(legalBallsCount / 6) + 1; // 1-indexed over
    const legalInCurrentOver = legalBallsCount % 6;

    // Determine current striker, non-striker, and bowler from previous ball in same innings
    let striker = battingLineup[0];
    let nonStriker = battingLineup[1];
    const bowlerIndex = (currentOver - 1) % bowlingLineup.length;
    const bowler = bowlingLineup[bowlerIndex];

    const lastInningsBall = inningsBalls[inningsBalls.length - 1];
    if (lastInningsBall) {
      striker = lastInningsBall.striker;
      nonStriker = lastInningsBall.nonStriker;

      // If last ball was a wicket, bring in next batter
      if (lastInningsBall.wicket) {
        const nextBatterIdx = Math.min(wicketsCount + 1, battingLineup.length - 1);
        striker = battingLineup[nextBatterIdx];
      } else {
        // Rotate strike on odd runs
        const ranOdd = lastInningsBall.batsmanRuns % 2 === 1;
        if (ranOdd) {
          [striker, nonStriker] = [nonStriker, striker];
        }
      }

      // Rotate strike at end of over
      if (lastInningsBall.isLegal && legalInCurrentOver === 0 && legalBallsCount > 0) {
        [striker, nonStriker] = [nonStriker, striker];
      }
    }

    const outcome = pickOutcome();
    const ballNumberInOver = outcome.isLegal ? legalInCurrentOver + 1 : legalInCurrentOver;
    const totalRuns = outcome.batsmanRuns + outcome.extraRuns;
    const dismissedPlayer = outcome.wicket ? striker : null;

    const fallbackCommentary = generateDeterministicCommentary({
      batsmanRuns: outcome.batsmanRuns,
      extraRuns: outcome.extraRuns,
      extraType: outcome.extraType,
      totalRuns,
      wicket: outcome.wicket,
      wicketType: outcome.wicketType || null,
      striker,
      bowler,
    });

    // Store in PostgreSQL BEFORE broadcasting
    const createdBall = await prisma.ball.create({
      data: {
        matchId: match.id,
        innings: match.currentInnings,
        seq: nextSeq,
        over: currentOver,
        ball: ballNumberInOver,
        striker,
        nonStriker,
        bowler,
        batsmanRuns: outcome.batsmanRuns,
        extraRuns: outcome.extraRuns,
        extraType: outcome.extraType,
        totalRuns,
        wicket: outcome.wicket,
        wicketType: outcome.wicketType || null,
        dismissedPlayer,
        isLegal: outcome.isLegal,
        commentary: fallbackCommentary,
      },
    });

    // Broadcast immediately via WebSocket (within <1s)
    await broadcastMatchEvent(match.id, {
      type: 'ball',
      seq: createdBall.seq,
      matchId: match.id,
      data: createdBall,
    });

    // Trigger asynchronous background AI commentary enhancement (non-blocking)
    if (onBallCommentaryHook) {
      onBallCommentaryHook(createdBall);
    }

    // Check if an over just completed (6th legal ball) and score predictions
    if (outcome.isLegal && ballNumberInOver === 6 && onOverCompletedHook) {
      onOverCompletedHook(match.id, match.currentInnings, currentOver).catch((err) => {
        logger.error('Over completion hook error', {
          error: err instanceof Error ? err.message : String(err),
        });
      });
    }

    return createdBall;
  }
}

export const simulator = new MatchSimulator();
