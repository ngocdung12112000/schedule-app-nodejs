import 'dotenv/config';
import app from './app';
import { config } from './config';
import prisma from './config/prisma';
import { getRedis, closeRedis } from './config/redis';
import { logger } from './utils/logger';
import { startWorker, closeWorker } from './scheduler/worker';
import { closeQueue } from './scheduler/queue';

// Register task handlers before worker starts
import './tasks/register';

async function bootstrap() {
  await prisma.$connect();
  logger.info('Database connected');

  getRedis();
  logger.info('Redis connected');

  startWorker();
  logger.info('Scheduler worker started');

  const server = app.listen(config.port, () => {
    logger.info({ port: config.port }, `Server started`);
    logger.info(`Swagger docs: http://localhost:${config.port}/docs`);
  });

  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Shutting down');
    await closeWorker();
    await closeQueue();
    server.close(async () => {
      await prisma.$disconnect();
      await closeRedis();
      logger.info('Graceful shutdown complete');
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

bootstrap().catch((err) => {
  logger.error({ err }, 'Failed to start server');
  process.exit(1);
});
