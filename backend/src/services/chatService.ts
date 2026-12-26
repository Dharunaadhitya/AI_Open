import { prisma } from '../config/db.js';
import { AppError } from '../middleware/errorHandler.js';
import { moderateChatMessage } from './aiService.js';
import { broadcastMatchEvent } from '../ws/wsServer.js';

// In-memory sliding window rate limiter: max 5 messages per user every 10 seconds
const userMessageTimestamps = new Map<string, number[]>();
const RATE_LIMIT_WINDOW_MS = 10_000;
const RATE_LIMIT_MAX = 5;

export function checkChatRateLimit(userId: string, now = Date.now()): boolean {
  const timestamps = userMessageTimestamps.get(userId) || [];
  const recent = timestamps.filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
  if (recent.length >= RATE_LIMIT_MAX) {
    userMessageTimestamps.set(userId, recent);
    return false;
  }
  recent.push(now);
  userMessageTimestamps.set(userId, recent);
  return true;
}

export function clearChatRateLimit(userId?: string): void {
  if (userId) {
    userMessageTimestamps.delete(userId);
  } else {
    userMessageTimestamps.clear();
  }
}

export async function postChatMessage(params: {
  userId: string;
  userName: string;
  matchId: string;
  text: string;
}) {
  const { userId, matchId, text } = params;

  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) {
    throw new AppError(404, 'Match not found.');
  }

  if (!checkChatRateLimit(userId)) {
    throw new AppError(
      429,
      'Rate limit exceeded: maximum 5 messages every 10 seconds. Please slow down.'
    );
  }

  const mod = await moderateChatMessage(text);
  if (!mod.allowed) {
    await prisma.moderationLog.create({
      data: {
        userId,
        matchId,
        text,
        reason: mod.reason || 'Policy violation',
        source: mod.source,
      },
    });
    throw new AppError(
      422,
      `Message blocked by moderation: ${mod.reason || 'Inappropriate content'}`
    );
  }

  const created = await prisma.chatMessage.create({
    data: {
      userId,
      matchId,
      text,
    },
    include: {
      user: {
        select: { id: true, name: true, role: true },
      },
    },
  });

  await broadcastMatchEvent(matchId, {
    type: 'chat',
    matchId,
    data: created,
  });

  return created;
}
