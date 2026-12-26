import { EventEmitter } from 'events';
import { Redis } from 'ioredis';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

export type PubSubHandler = (channel: string, message: string) => void;

class PubSubService {
  private emitter = new EventEmitter();
  private pubClient: Redis | null = null;
  private subClient: Redis | null = null;
  private redisEnabled = false;
  private subscribedChannels = new Set<string>();

  async init(): Promise<void> {
    if (!env.redisUrl) {
      logger.info('REDIS_URL not set; using in-memory Pub/Sub bus');
      return;
    }

    try {
      this.pubClient = new Redis(env.redisUrl, {
        maxRetriesPerRequest: 2,
        lazyConnect: true,
      });
      this.subClient = new Redis(env.redisUrl, {
        maxRetriesPerRequest: 2,
        lazyConnect: true,
      });

      this.pubClient.on('error', (err) => {
        logger.warn('Redis publisher error', { error: err.message });
      });
      this.subClient.on('error', (err) => {
        logger.warn('Redis subscriber error', { error: err.message });
      });

      await this.pubClient.connect();
      await this.subClient.connect();

      this.subClient.on('message', (channel, message) => {
        this.emitter.emit(channel, message);
      });

      this.redisEnabled = true;
      logger.info('Redis Pub/Sub connected');
    } catch (err) {
      logger.warn('Redis unavailable, falling back to in-memory Pub/Sub', {
        error: err instanceof Error ? err.message : String(err),
      });
      this.redisEnabled = false;
      this.pubClient?.disconnect();
      this.subClient?.disconnect();
      this.pubClient = null;
      this.subClient = null;
    }
  }

  isRedisActive(): boolean {
    return this.redisEnabled;
  }

  async publish(channel: string, payload: unknown): Promise<void> {
    const serialized = JSON.stringify(payload);
    if (this.redisEnabled && this.pubClient) {
      try {
        await this.pubClient.publish(channel, serialized);
        return;
      } catch (err) {
        logger.warn('Redis publish failed, falling back to local emitter', {
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
    this.emitter.emit(channel, serialized);
  }

  async subscribe(channel: string, handler: (payload: string) => void): Promise<() => void> {
    this.emitter.on(channel, handler);

    if (this.redisEnabled && this.subClient && !this.subscribedChannels.has(channel)) {
      this.subscribedChannels.add(channel);
      try {
        await this.subClient.subscribe(channel);
      } catch (err) {
        logger.warn('Redis subscribe failed', {
          channel,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    return () => {
      this.emitter.off(channel, handler);
    };
  }

  async close(): Promise<void> {
    if (this.pubClient) await this.pubClient.quit().catch(() => {});
    if (this.subClient) await this.subClient.quit().catch(() => {});
  }
}

export const pubsub = new PubSubService();
