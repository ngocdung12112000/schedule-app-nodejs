import { Queue } from 'bullmq';
import { redisConnection } from '../config/redis';

export const SCHEDULE_QUEUE = 'schedule-tasks';

let taskQueue: Queue | null = null;

export function getTaskQueue(): Queue {
  if (!taskQueue) {
    taskQueue = new Queue(SCHEDULE_QUEUE, {
      connection: redisConnection,
      defaultJobOptions: {
        removeOnComplete: { count: 100 },
        removeOnFail: { count: 200 },
      },
    });
  }
  return taskQueue;
}

export async function closeQueue() {
  if (taskQueue) {
    await taskQueue.close();
    taskQueue = null;
  }
}
