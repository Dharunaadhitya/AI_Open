import { Router } from 'express';
import { checkDatabaseConnection } from '../config/db.js';

export const healthRouter = Router();

healthRouter.get('/health', async (_req, res) => {
  const dbOk = await checkDatabaseConnection();
  res.status(200).json({
    status: 'ok',
    database: dbOk ? 'connected' : 'unavailable',
    timestamp: new Date().toISOString(),
  });
});
