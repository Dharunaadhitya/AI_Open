import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/db.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { buildMatchSnapshot } from '../services/scoreEngine.js';
import {
  submitPrediction,
  getMatchLeaderboard,
  PredictionBucket,
} from '../services/predictionService.js';
import { postChatMessage } from '../services/chatService.js';
import { askTheMatch, generateInningsHighlights } from '../services/aiService.js';
import { simulator } from '../services/simulator.js';

export const matchesRouter = Router();

matchesRouter.get('/', async (_req, res, next) => {
  try {
    const matches = await prisma.match.findMany({
      orderBy: { createdAt: 'asc' },
    });

    const enriched = await Promise.all(
      matches.map(async (match) => {
        const balls = await prisma.ball.findMany({
          where: { matchId: match.id },
          orderBy: { seq: 'asc' },
        });
        return buildMatchSnapshot(match, balls);
      })
    );

    res.status(200).json({ matches: enriched });
  } catch (err) {
    next(err);
  }
});

matchesRouter.get('/:id', async (req, res, next) => {
  try {
    const match = await prisma.match.findUnique({ where: { id: String(req.params.id) } });
    if (!match) {
      throw new AppError(404, 'Match not found.');
    }

    const balls = await prisma.ball.findMany({
      where: { matchId: match.id },
      orderBy: { seq: 'asc' },
    });

    res.status(200).json(buildMatchSnapshot(match, balls));
  } catch (err) {
    next(err);
  }
});

matchesRouter.get('/:id/balls', async (req, res, next) => {
  try {
    const match = await prisma.match.findUnique({ where: { id: String(req.params.id) } });
    if (!match) {
      throw new AppError(404, 'Match not found.');
    }

    const sinceRaw = req.query.since ? Number(req.query.since) : 0;
    if (!Number.isFinite(sinceRaw) || sinceRaw < 0) {
      throw new AppError(400, 'Query parameter "since" must be a non-negative integer.');
    }
    const since = Math.floor(sinceRaw);

    const balls = await prisma.ball.findMany({
      where: {
        matchId: match.id,
        seq: { gt: since },
      },
      orderBy: { seq: 'asc' },
    });

    res.status(200).json({ balls });
  } catch (err) {
    next(err);
  }
});

const predictionSchema = z.object({
  innings: z.number().int().min(1).max(2),
  over: z.number().int().min(1).max(50),
  bucket: z.enum(['0-5', '6-10', '11+']),
});

matchesRouter.post('/:id/predictions', authenticate, async (req, res, next) => {
  try {
    const parsed = predictionSchema.parse(req.body);
    const matchId = String(req.params.id);
    const prediction = await submitPrediction({
      userId: req.user!.userId,
      matchId,
      innings: parsed.innings,
      over: parsed.over,
      bucket: parsed.bucket as PredictionBucket,
    });

    res.status(201).json({ prediction });
  } catch (err) {
    next(err);
  }
});

matchesRouter.get('/:id/predictions/mine', authenticate, async (req, res, next) => {
  try {
    const predictions = await prisma.prediction.findMany({
      where: {
        matchId: String(req.params.id),
        userId: req.user!.userId,
      },
      orderBy: [{ innings: 'desc' }, { over: 'desc' }],
    });

    res.status(200).json({ predictions });
  } catch (err) {
    next(err);
  }
});

matchesRouter.get('/:id/leaderboard', async (req, res, next) => {
  try {
    const matchId = String(req.params.id);
    const match = await prisma.match.findUnique({ where: { id: matchId } });
    if (!match) {
      throw new AppError(404, 'Match not found.');
    }

    const leaderboard = await getMatchLeaderboard(matchId);
    res.status(200).json({ leaderboard });
  } catch (err) {
    next(err);
  }
});

const chatSchema = z.object({
  text: z.string().trim().min(1, 'Message cannot be empty').max(400, 'Message too long'),
});

matchesRouter.get('/:id/chat', async (req, res, next) => {
  try {
    const matchId = String(req.params.id);
    const match = await prisma.match.findUnique({ where: { id: matchId } });
    if (!match) {
      throw new AppError(404, 'Match not found.');
    }

    const messages = await prisma.chatMessage.findMany({
      where: { matchId },
      orderBy: { createdAt: 'desc' },
      take: 60,
      include: {
        user: { select: { id: true, name: true, role: true } },
      },
    });

    res.status(200).json({ messages: messages.reverse() });
  } catch (err) {
    next(err);
  }
});

matchesRouter.post('/:id/chat', authenticate, async (req, res, next) => {
  try {
    const parsed = chatSchema.parse(req.body);
    const message = await postChatMessage({
      userId: req.user!.userId,
      userName: req.user!.name,
      matchId: String(req.params.id),
      text: parsed.text,
    });

    res.status(201).json({ message });
  } catch (err) {
    next(err);
  }
});

const askSchema = z.object({
  question: z.string().trim().min(2, 'Question is required').max(300),
});

matchesRouter.post('/:id/ask', async (req, res, next) => {
  try {
    const parsed = askSchema.parse(req.body);
    const answer = await askTheMatch(String(req.params.id), parsed.question);
    res.status(200).json({ answer });
  } catch (err) {
    next(err);
  }
});

matchesRouter.get('/:id/highlights', async (req, res, next) => {
  try {
    const result = await generateInningsHighlights(String(req.params.id));
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

matchesRouter.post(
  '/:id/simulate',
  authenticate,
  requireRole('admin'),
  async (req, res, next) => {
    try {
      const match = await prisma.match.findUnique({ where: { id: String(req.params.id) } });
      if (!match) {
        throw new AppError(404, 'Match not found.');
      }

      const ball = await simulator.generateNextBall(match);
      res.status(201).json({ ball });
    } catch (err) {
      next(err);
    }
  }
);
