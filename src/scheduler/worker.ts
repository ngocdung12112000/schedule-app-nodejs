import { Worker, Job } from 'bullmq';
import { Prisma } from '@prisma/client';
import { redisConnection } from '../config/redis';
import { config } from '../config';
import { scheduleRepository } from '../repositories/schedule.repository';
import { getHandler } from '../tasks/registry';
import { childLogger } from '../utils/logger';
import { SCHEDULE_QUEUE } from './queue';

export interface JobData {
  taskId: string;
  type: string;
  payload: unknown;
  correlationId: string;
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error(`Timeout after ${ms}ms: ${label}`)), ms),
    ),
  ]);
}

async function processJob(job: Job<JobData>) {
  const { taskId, type, payload, correlationId } = job.data;
  const log = childLogger(correlationId);
  const attempt = (job.attemptsMade ?? 0) + 1;

  log.info({ taskId, type, attempt }, 'job started');

  const existingTask = await scheduleRepository.findById(taskId);
  if (!existingTask) {
    log.warn({ taskId }, 'task not found in DB, skipping stale job');
    return;
  }

  await scheduleRepository.updateStatus(taskId, 'running', attempt);

  const run = await scheduleRepository.createRun({
    taskId,
    startedAt: new Date(),
    status: 'failed',
    attempt,
  });

  try {
    const handler = getHandler(type);

    const result = await withTimeout(
      handler(payload, { taskId, correlationId, attempt }),
      config.scheduler.jobTimeoutMs,
      type,
    );

    await scheduleRepository.updateRun(run.id, {
      finishedAt: new Date(),
      status: 'success',
      result: result as unknown as Prisma.InputJsonValue,
    });

    const task = await scheduleRepository.findById(taskId);
    const isCron = !!task?.cronExpr;

    await scheduleRepository.updateStatus(taskId, isCron ? 'pending' : 'success');

    log.info({ taskId, type, attempt }, 'job completed');
    return result;
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    const task = await scheduleRepository.findById(taskId);
    const maxRetries = task?.maxRetries ?? config.scheduler.maxRetries;
    const willRetry = attempt <= maxRetries;

    await scheduleRepository.updateRun(run.id, {
      finishedAt: new Date(),
      status: 'failed',
      error,
    });

    await scheduleRepository.updateStatus(taskId, willRetry ? 'retrying' : 'failed', attempt);

    log.error({ taskId, type, attempt, error, willRetry }, 'job failed');
    throw err;
  }
}

let workerInstance: Worker | null = null;

export function startWorker() {
  if (workerInstance) return workerInstance;

  workerInstance = new Worker<JobData>(SCHEDULE_QUEUE, processJob, {
    connection: redisConnection,
    concurrency: 5,
    limiter: { max: 100, duration: 1000 },
  });

  workerInstance.on('error', (err) => {
    childLogger('worker').error({ err }, 'worker error');
  });

  return workerInstance;
}

export async function closeWorker() {
  if (workerInstance) {
    await workerInstance.close();
    workerInstance = null;
  }
}
