import http from 'http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { checkDatabaseConnection, prisma } from './config/db.js';
import { pubsub } from './services/pubsub.js';
import { attachWebSocketServer } from './ws/wsServer.js';
import {
  simulator,
  registerOverCompletedHook,
  registerBallCommentaryHook,
} from './services/simulator.js';
import { scoreOverPredictions } from './services/predictionService.js';
import { scheduleBallCommentary } from './services/aiService.js';
import { seedDatabase } from './config/seed.js';

async function bootstrap() {
  await pubsub.init();

  registerOverCompletedHook(scoreOverPredictions);
  registerBallCommentaryHook(scheduleBallCommentary);

  const dbOk = await checkDatabaseConnection();
  if (dbOk) {
    try {
      await seedDatabase();
      simulator.start();
    } catch (err) {
      logger.warn('Auto-seed or simulator start failed (run prisma db push first)', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  } else {
    logger.warn('PostgreSQL is not connected yet. Server starting in degraded mode until DB is available.');
  }

  const app = createApp();
  const server = http.createServer(app);
  attachWebSocketServer(server);

  server.listen(env.port, () => {
    logger.info(`Krikbuzz Live backend listening on http://localhost:${env.port}`);
  });

  const shutdown = async () => {
    logger.info('Shutting down Krikbuzz Live backend...');
    simulator.stop();
    await pubsub.close();
    await prisma.$disconnect();
    server.close(() => process.exit(0));
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  logger.error('Fatal startup error', {
    error: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});
