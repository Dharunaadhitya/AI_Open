import { Router } from 'express';
import { prisma, checkDatabaseConnection } from '../config/db.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { getConnectedClientsInfo, broadcastMatchEvent } from '../ws/wsServer.js';
import { pubsub } from '../services/pubsub.js';
import { simulator } from '../services/simulator.js';
import { buildMatchSnapshot } from '../services/scoreEngine.js';

export const adminRouter = Router();

// All admin routes require authenticated admin role
adminRouter.use(authenticate, requireRole('admin'));

adminRouter.get('/overview', async (req, res, next) => {
  try {
    const matchId = (req.query.matchId as string) || 'demo';
    const [match, balls, moderationLogs, userCount, predictionCount, chatCount, dbOk] =
      await Promise.all([
        prisma.match.findUnique({ where: { id: matchId } }),
        prisma.ball.findMany({ where: { matchId }, orderBy: { seq: 'desc' }, take: 20 }),
        prisma.moderationLog.findMany({
          where: { matchId },
          orderBy: { createdAt: 'desc' },
          take: 25,
          include: { user: { select: { id: true, name: true, email: true } } },
        }),
        prisma.user.count(),
        prisma.prediction.count({ where: { matchId } }),
        prisma.chatMessage.count({ where: { matchId } }),
        checkDatabaseConnection(),
      ]);

    const allBalls = await prisma.ball.findMany({
      where: { matchId },
      orderBy: { seq: 'asc' },
    });

    res.status(200).json({
      health: {
        status: 'ok',
        database: dbOk ? 'connected' : 'unavailable',
        redis: pubsub.isRedisActive() ? 'connected' : 'in-memory-fallback',
        simulatorRunning: simulator.isRunning(),
        uptimeSeconds: Math.floor(process.uptime()),
      },
      websocket: getConnectedClientsInfo(),
      counts: {
        users: userCount,
        balls: allBalls.length,
        predictions: predictionCount,
        chatMessages: chatCount,
        blockedMessages: moderationLogs.length,
      },
      snapshot: match ? buildMatchSnapshot(match, allBalls) : null,
      recentBalls: balls,
      moderationLogs,
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/matches/:id/toggle-simulator', async (req, res, next) => {
  try {
    const match = await prisma.match.findUnique({ where: { id: req.params.id } });
    if (!match) throw new AppError(404, 'Match not found.');

    const updated = await prisma.match.update({
      where: { id: match.id },
      data: { simulatorActive: !match.simulatorActive },
    });

    if (updated.simulatorActive && !simulator.isRunning()) {
      simulator.start();
    }

    await broadcastMatchEvent(match.id, {
      type: 'match_update',
      matchId: match.id,
      data: updated,
    });

    res.status(200).json({ match: updated });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/matches/:id/start', async (req, res, next) => {
  try {
    const match = await prisma.match.findUnique({ where: { id: req.params.id } });
    if (!match) throw new AppError(404, 'Match not found.');

    const updated = await prisma.match.update({
      where: { id: match.id },
      data: { status: 'LIVE', simulatorActive: true },
    });

    if (!simulator.isRunning()) {
      simulator.start();
    }

    await broadcastMatchEvent(match.id, {
      type: 'match_update',
      matchId: match.id,
      data: updated,
    });

    res.status(200).json({ match: updated });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/matches/:id/reset', async (req, res, next) => {
  try {
    const match = await prisma.match.findUnique({ where: { id: req.params.id } });
    if (!match) throw new AppError(404, 'Match not found.');

    await prisma.$transaction([
      prisma.prediction.deleteMany({ where: { matchId: match.id } }),
      prisma.ball.deleteMany({ where: { matchId: match.id } }),
    ]);

    const updated = await prisma.match.update({
      where: { id: match.id },
      data: {
        currentInnings: 1,
        target: null,
        battingTeam: match.teamAShort,
        bowlingTeam: match.teamBShort,
        status: 'LIVE',
        simulatorActive: true,
      },
    });

    await broadcastMatchEvent(match.id, {
      type: 'match_update',
      matchId: match.id,
      data: { ...updated, reset: true },
    });

    res.status(200).json({ match: updated });
  } catch (err) {
    next(err);
  }
});
