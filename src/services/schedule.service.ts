import { Prisma, ScheduleTask, TaskStatus } from '@prisma/client';
import { scheduleRepository, CreateTaskInput, FindAllOptions } from '../repositories/schedule.repository';
import { getTaskQueue } from '../scheduler/queue';
import { JobData } from '../scheduler/worker';
import { config } from '../config';
import { ConflictError, AppError, NotFoundError } from '../utils/errors';

export interface CreateScheduleInput {
  type: string;
  payload: Record<string, unknown>;
  scheduleAt?: string;
  cronExpr?: string;
  idempotencyKey?: string;
  maxRetries: number;
  correlationId: string;
}

async function enqueueTask(task: ScheduleTask) {
  const queue = getTaskQueue();
  const jobData: JobData = {
    taskId: task.id,
    type: task.type,
    payload: task.payload,
    correlationId: task.correlationId,
  };

  const jobOpts: Record<string, unknown> = {
    jobId: task.idempotencyKey ?? task.id,
    attempts: task.maxRetries + 1,
    backoff: { type: 'exponential', delay: config.scheduler.retryDelayMs },
  };

  if (task.cronExpr) {
    jobOpts.repeat = { pattern: task.cronExpr };
  } else if (task.scheduleAt) {
    const delay = Math.max(0, task.scheduleAt.getTime() - Date.now());
    jobOpts.delay = delay;
  }

  await queue.add(task.type, jobData, jobOpts);
}

export const scheduleService = {
  async create(input: CreateScheduleInput): Promise<ScheduleTask> {
    if (input.idempotencyKey) {
      const existing = await scheduleRepository.findByIdempotencyKey(input.idempotencyKey);
      if (existing) {
        throw new ConflictError(
          `Task with idempotencyKey '${input.idempotencyKey}' already exists`,
        );
      }
    }

    const repoInput: CreateTaskInput = {
      type: input.type,
      payload: input.payload as unknown as Prisma.InputJsonValue,
      scheduleAt: input.scheduleAt ? new Date(input.scheduleAt) : undefined,
      cronExpr: input.cronExpr,
      idempotencyKey: input.idempotencyKey,
      maxRetries: input.maxRetries,
      correlationId: input.correlationId,
    };

    const task = await scheduleRepository.create(repoInput);
    await enqueueTask(task);
    return task;
  },

  async push(input: CreateScheduleInput): Promise<ScheduleTask> {
    return this.create(input);
  },

  async findById(id: string) {
    const task = await scheduleRepository.findById(id);
    if (!task) throw new NotFoundError('Task', id);
    return task;
  },

  async findAll(options: FindAllOptions) {
    return scheduleRepository.findAll(options);
  },

  async cancel(id: string): Promise<ScheduleTask> {
    const task = await scheduleRepository.findById(id);
    if (!task) throw new NotFoundError('Task', id);

    const cancellable: TaskStatus[] = ['pending', 'paused', 'retrying'];
    if (!cancellable.includes(task.status)) {
      throw new AppError(
        'CANNOT_CANCEL',
        `Task with status '${task.status}' cannot be cancelled`,
        400,
      );
    }

    const queue = getTaskQueue();
    const jobId = task.idempotencyKey ?? task.id;

    try {
      if (task.cronExpr) {
        await queue.removeRepeatable(task.type, { pattern: task.cronExpr }, jobId);
      } else {
        const job = await queue.getJob(jobId);
        if (job) await job.remove();
      }
    } catch {
      // job may have already been picked up; proceed to update status
    }

    return scheduleRepository.updateStatus(id, 'cancelled');
  },

  async pause(id: string): Promise<ScheduleTask> {
    const task = await scheduleRepository.findById(id);
    if (!task) throw new NotFoundError('Task', id);

    if (task.status !== 'pending' && task.status !== 'retrying') {
      throw new AppError(
        'CANNOT_PAUSE',
        `Task with status '${task.status}' cannot be paused`,
        400,
      );
    }

    const queue = getTaskQueue();
    const jobId = task.idempotencyKey ?? task.id;

    try {
      const job = await queue.getJob(jobId);
      if (job) await job.remove();
    } catch {
      // job may not exist in queue yet
    }

    return scheduleRepository.updateStatus(id, 'paused');
  },

  async resume(id: string): Promise<ScheduleTask> {
    const task = await scheduleRepository.findById(id);
    if (!task) throw new NotFoundError('Task', id);

    if (task.status !== 'paused') {
      throw new AppError(
        'CANNOT_RESUME',
        `Only paused tasks can be resumed, current status: '${task.status}'`,
        400,
      );
    }

    await enqueueTask(task);
    return scheduleRepository.updateStatus(id, 'pending');
  },
};
