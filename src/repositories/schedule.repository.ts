import { Prisma, ScheduleTask, TaskRun, TaskStatus } from '@prisma/client';
import prisma from '../config/prisma';

export interface FindAllOptions {
  status?: TaskStatus;
  page: number;
  limit: number;
}

export interface CreateTaskInput {
  type: string;
  payload: Prisma.InputJsonValue;
  scheduleAt?: Date;
  cronExpr?: string;
  idempotencyKey?: string;
  maxRetries: number;
  correlationId: string;
}

export const scheduleRepository = {
  async create(data: CreateTaskInput): Promise<ScheduleTask> {
    return prisma.scheduleTask.create({
      data: {
        type: data.type as ScheduleTask['type'],
        payload: data.payload,
        scheduleAt: data.scheduleAt,
        cronExpr: data.cronExpr,
        idempotencyKey: data.idempotencyKey,
        maxRetries: data.maxRetries,
        correlationId: data.correlationId,
      },
    });
  },

  async findById(id: string): Promise<(ScheduleTask & { runs: TaskRun[] }) | null> {
    return prisma.scheduleTask.findUnique({
      where: { id },
      include: { runs: { orderBy: { startedAt: 'desc' } } },
    });
  },

  async findAll(options: FindAllOptions): Promise<{ data: ScheduleTask[]; total: number }> {
    const where: Prisma.ScheduleTaskWhereInput = options.status ? { status: options.status } : {};
    const skip = (options.page - 1) * options.limit;

    const [data, total] = await Promise.all([
      prisma.scheduleTask.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: options.limit,
      }),
      prisma.scheduleTask.count({ where }),
    ]);

    return { data, total };
  },

  async updateStatus(id: string, status: TaskStatus, attempts?: number): Promise<ScheduleTask> {
    return prisma.scheduleTask.update({
      where: { id },
      data: {
        status,
        ...(attempts !== undefined ? { attempts } : {}),
      },
    });
  },

  async findByIdempotencyKey(key: string): Promise<ScheduleTask | null> {
    return prisma.scheduleTask.findUnique({ where: { idempotencyKey: key } });
  },

  async createRun(data: {
    taskId: string;
    startedAt: Date;
    finishedAt?: Date;
    status: 'success' | 'failed';
    attempt: number;
    result?: Prisma.InputJsonValue;
    error?: string;
  }): Promise<TaskRun> {
    return prisma.taskRun.create({ data });
  },

  async updateRun(
    id: string,
    data: {
      finishedAt: Date;
      status: 'success' | 'failed';
      result?: Prisma.InputJsonValue;
      error?: string;
    },
  ): Promise<TaskRun> {
    return prisma.taskRun.update({ where: { id }, data });
  },
};
