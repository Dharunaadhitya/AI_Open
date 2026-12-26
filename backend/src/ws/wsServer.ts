import { Server as HttpServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { URL } from 'url';
import { prisma } from '../config/db.js';
import { logger } from '../config/logger.js';
import { verifyToken, AuthPayload } from '../middleware/auth.js';
import { pubsub } from '../services/pubsub.js';

export interface WsEventPayload {
  type: 'ball' | 'commentary' | 'chat' | 'prediction_result' | 'match_update' | 'replay_complete';
  seq?: number;
  matchId: string;
  data?: unknown;
  lastSeq?: number;
}

interface ClientState {
  ws: WebSocket;
  matchId: string;
  user: AuthPayload | null;
  replaying: boolean;
  lastSentSeq: number;
  buffer: WsEventPayload[];
  connectedAt: Date;
}

const clients = new Set<ClientState>();
const subscribedMatchChannels = new Set<string>();

function matchChannel(matchId: string): string {
  return `match:${matchId}:events`;
}

function sendJson(ws: WebSocket, payload: WsEventPayload): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function deliverToClient(client: ClientState, event: WsEventPayload): void {
  if (client.ws.readyState !== WebSocket.OPEN) return;

  if (client.replaying) {
    client.buffer.push(event);
    return;
  }

  if (event.type === 'ball' && typeof event.seq === 'number') {
    if (event.seq <= client.lastSentSeq) {
      return; // Deduplicate / prevent out-of-order
    }
    client.lastSentSeq = event.seq;
  }

  sendJson(client.ws, event);
}

async function ensureMatchSubscription(matchId: string): Promise<void> {
  const channel = matchChannel(matchId);
  if (subscribedMatchChannels.has(channel)) return;
  subscribedMatchChannels.add(channel);

  await pubsub.subscribe(channel, (raw) => {
    try {
      const event = JSON.parse(raw) as WsEventPayload;
      for (const client of clients) {
        if (client.matchId === matchId) {
          deliverToClient(client, event);
        }
      }
    } catch (err) {
      logger.error('Failed to parse pubsub WS event', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });
}

export async function broadcastMatchEvent(matchId: string, event: WsEventPayload): Promise<void> {
  await ensureMatchSubscription(matchId);
  await pubsub.publish(matchChannel(matchId), event);
}

export function getConnectedClientsInfo() {
  const list = Array.from(clients).map((c) => ({
    matchId: c.matchId,
    userId: c.user?.userId || null,
    userName: c.user?.name || 'Guest',
    replaying: c.replaying,
    lastSentSeq: c.lastSentSeq,
    connectedAt: c.connectedAt.toISOString(),
  }));

  return {
    totalConnected: clients.size,
    clients: list,
  };
}

export function attachWebSocketServer(server: HttpServer): WebSocketServer {
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', async (ws, req) => {
    try {
      const reqUrl = new URL(req.url || '/ws', 'http://localhost');
      const matchId = reqUrl.searchParams.get('matchId') || 'demo';
      const sinceParam = parseInt(reqUrl.searchParams.get('since') || '0', 10);
      const since = Number.isFinite(sinceParam) && sinceParam >= 0 ? sinceParam : 0;
      const token = reqUrl.searchParams.get('token');

      let user: AuthPayload | null = null;
      if (token) {
        try {
          user = verifyToken(token);
        } catch {
          // Allow anonymous fan spectating; invalid token simply means guest
        }
      }

      const client: ClientState = {
        ws,
        matchId,
        user,
        replaying: true,
        lastSentSeq: since,
        buffer: [],
        connectedAt: new Date(),
      };

      clients.add(client);
      await ensureMatchSubscription(matchId);

      ws.on('close', () => {
        clients.delete(client);
      });

      ws.on('error', (err) => {
        logger.warn('WebSocket client error', { error: err.message });
        clients.delete(client);
      });

      // Step 1-5: Replay all missed balls from PostgreSQL in ascending seq order
      const missedBalls = await prisma.ball.findMany({
        where: {
          matchId,
          seq: { gt: since },
        },
        orderBy: { seq: 'asc' },
      });

      for (const ball of missedBalls) {
        if (ws.readyState !== WebSocket.OPEN) break;
        if (ball.seq > client.lastSentSeq) {
          client.lastSentSeq = ball.seq;
          sendJson(ws, {
            type: 'ball',
            seq: ball.seq,
            matchId,
            data: ball,
          });
        }
      }

      // Notify client replay is complete
      sendJson(ws, {
        type: 'replay_complete',
        matchId,
        lastSeq: client.lastSentSeq,
      });

      // Step 6: Flush buffered live events strictly after replay
      client.replaying = false;
      const buffered = client.buffer.splice(0, client.buffer.length);
      buffered.sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0));
      for (const evt of buffered) {
        deliverToClient(client, evt);
      }
    } catch (err) {
      logger.error('WebSocket connection setup error', {
        error: err instanceof Error ? err.message : String(err),
      });
      if (ws.readyState === WebSocket.OPEN) {
        ws.close(1011, 'Internal server error');
      }
    }
  });

  logger.info('WebSocket server attached at /ws');
  return wss;
}
