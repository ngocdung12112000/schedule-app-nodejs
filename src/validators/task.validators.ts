import { z } from 'zod';

export const fileReadPayloadSchema = z.object({
  filePath: z.string().min(1),
});

export const fileImportPayloadSchema = z.object({
  filePaths: z.array(z.string().min(1)).min(1),
  format: z.enum(['csv', 'json']).default('csv'),
});

export const formFillPayloadSchema = z.object({
  template: z.record(z.string(), z.unknown()),
  data: z.record(z.string(), z.unknown()),
});

export const emailPayloadSchema = z.object({
  to: z.array(z.string().email()).min(1),
  subject: z.string().min(1),
  body: z.string().min(1),
  cc: z.array(z.string().email()).optional(),
});

export const payloadSchemas = {
  FILE_READ: fileReadPayloadSchema,
  FILE_IMPORT: fileImportPayloadSchema,
  FORM_FILL: formFillPayloadSchema,
  EMAIL: emailPayloadSchema,
} as const;

export type TaskType = keyof typeof payloadSchemas;

const taskTypeEnum = z.enum(['FILE_READ', 'FILE_IMPORT', 'FORM_FILL', 'EMAIL']);

const baseScheduleSchema = z.object({
  type: taskTypeEnum,
  payload: z.record(z.string(), z.unknown()),
  scheduleAt: z.string().datetime().optional(),
  cronExpr: z.string().optional(),
  idempotencyKey: z.string().optional(),
  maxRetries: z.number().int().min(0).max(10).default(3),
});

export const createScheduleSchema = baseScheduleSchema.superRefine((val, ctx) => {
  if (!val.scheduleAt && !val.cronExpr) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Either scheduleAt or cronExpr must be provided',
      path: ['scheduleAt'],
    });
    return;
  }

  const schema = payloadSchemas[val.type];
  const result = schema.safeParse(val.payload);
  if (!result.success) {
    result.error.issues.forEach((issue) => {
      ctx.addIssue({ ...issue, path: ['payload', ...issue.path] });
    });
  }
});

export const listScheduleSchema = z.object({
  status: z
    .enum(['pending', 'running', 'success', 'failed', 'retrying', 'cancelled', 'paused'])
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
