import { Redis } from 'ioredis';
import { config } from './index';

export const redisConnection = {
  host: config.redis.host,
  port: config.redis.port,
};

let redisClient: Redis | null = null;

export function getRedis(): Redis {
  if (!redisClient) {
    redisClient = new Redis({
      ...redisConnection,
      maxRetriesPerRequest: null,
    });
  }
  return redisClient;
}

export async function closeRedis() {
  if (redisClient) {
    await redisClient.quit();
    redisClient = null;
  }
}
