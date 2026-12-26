import { prisma } from '../config/db.js';
import { AppError } from '../middleware/errorHandler.js';
import { broadcastMatchEvent } from '../ws/wsServer.js';

export type PredictionBucket = '0-5' | '6-10' | '11+';

export const BUCKET_ORDER: PredictionBucket[] = ['0-5', '6-10', '11+'];

export function getBucketForRuns(runs: number): PredictionBucket {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

export function calculatePredictionPoints(
  predicted: PredictionBucket,
  actualRuns: number
): number {
  const actualBucket = getBucketForRuns(actualRuns);
  if (predicted === actualBucket) return 10;

  const predIdx = BUCKET_ORDER.indexOf(predicted);
  const actualIdx = BUCKET_ORDER.indexOf(actualBucket);
  if (Math.abs(predIdx - actualIdx) === 1) return 3;

  return 0;
}

export async function submitPrediction(params: {
  userId: string;
  matchId: string;
  innings: number;
  over: number;
  bucket: PredictionBucket;
}) {
  const { userId, matchId, innings, over, bucket } = params;

  return prisma.$transaction(async (tx) => {
    const match = await tx.match.findUnique({ where: { id: matchId } });
    if (!match) {
      throw new AppError(404, 'Match not found.');
    }

    if (innings !== match.currentInnings) {
      throw new AppError(
        400,
        `Predictions are only accepted for the current innings (${match.currentInnings}).`
      );
    }

    if (over < 1 || over > match.oversPerInnings) {
      throw new AppError(400, `Over must be between 1 and ${match.oversPerInnings}.`);
    }

    // Check if the target over has already started (any ball bowled in that over or beyond)
    const existingBallsInOrPastOver = await tx.ball.findFirst({
      where: {
        matchId,
        innings,
        over: { gte: over },
      },
    });

    if (existingBallsInOrPastOver) {
      throw new AppError(
        409,
        `Predictions for Over ${over} are locked because the over has already started.`
      );
    }

    const existingPrediction = await tx.prediction.findUnique({
      where: {
        userId_matchId_innings_over: {
          userId,
          matchId,
          innings,
          over,
        },
      },
    });

    if (existingPrediction) {
      throw new AppError(
        409,
        `You have already submitted a prediction for Innings ${innings}, Over ${over}.`
      );
    }

    return tx.prediction.create({
      data: {
        userId,
        matchId,
        innings,
        over,
        bucket,
      },
    });
  });
}

export async function scoreOverPredictions(
  matchId: string,
  innings: number,
  over: number
): Promise<void> {
  const overBalls = await prisma.ball.findMany({
    where: { matchId, innings, over },
  });

  if (overBalls.length === 0) return;

  const actualRuns = overBalls.reduce((sum, b) => sum + b.totalRuns, 0);
  const actualBucket = getBucketForRuns(actualRuns);

  const pendingPredictions = await prisma.prediction.findMany({
    where: {
      matchId,
      innings,
      over,
      scored: false,
    },
  });

  if (pendingPredictions.length === 0) return;

  await prisma.$transaction(
    pendingPredictions.map((pred) =>
      prisma.prediction.update({
        where: { id: pred.id },
        data: {
          points: calculatePredictionPoints(pred.bucket as PredictionBucket, actualRuns),
          actualRuns,
          scored: true,
        },
      })
    )
  );

  await broadcastMatchEvent(matchId, {
    type: 'prediction_result',
    matchId,
    data: {
      innings,
      over,
      actualRuns,
      actualBucket,
      scoredCount: pendingPredictions.length,
    },
  });
}

export async function getMatchLeaderboard(matchId: string) {
  const predictions = await prisma.prediction.findMany({
    where: { matchId, scored: true },
    include: {
      user: {
        select: { id: true, name: true },
      },
    },
  });

  const statsMap = new Map<
    string,
    {
      userId: string;
      username: string;
      totalPoints: number;
      correctPredictions: number;
      totalPredictions: number;
    }
  >();

  for (const p of predictions) {
    const entry = statsMap.get(p.userId) || {
      userId: p.userId,
      username: p.user.name,
      totalPoints: 0,
      correctPredictions: 0,
      totalPredictions: 0,
    };

    entry.totalPredictions += 1;
    entry.totalPoints += p.points ?? 0;
    if (p.points === 10) {
      entry.correctPredictions += 1;
    }

    statsMap.set(p.userId, entry);
  }

  const leaderboard = Array.from(statsMap.values())
    .map((e) => ({
      ...e,
      accuracy:
        e.totalPredictions > 0
          ? Number(((e.correctPredictions * 100) / e.totalPredictions).toFixed(1))
          : 0,
    }))
    .sort(
      (a, b) =>
        b.totalPoints - a.totalPoints ||
        b.correctPredictions - a.correctPredictions ||
        a.username.localeCompare(b.username)
    )
    .map((entry, idx) => ({
      rank: idx + 1,
      ...entry,
    }));

  return leaderboard;
}
