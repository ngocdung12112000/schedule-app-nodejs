import path from 'path';

export const config = {
  env: process.env.NODE_ENV ?? 'development',
  port: parseInt(process.env.PORT ?? '3000', 10),

  db: {
    url: process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5432/schedule_task',
  },

  redis: {
    host: process.env.REDIS_HOST ?? 'localhost',
    port: parseInt(process.env.REDIS_PORT ?? '6379', 10),
  },

  scheduler: {
    maxRetries: parseInt(process.env.MAX_RETRIES ?? '3', 10),
    retryDelayMs: parseInt(process.env.RETRY_DELAY_MS ?? '5000', 10),
    jobTimeoutMs: parseInt(process.env.JOB_TIMEOUT_MS ?? '30000', 10),
  },

  email: {
    host: process.env.SMTP_HOST ?? 'localhost',
    port: parseInt(process.env.SMTP_PORT ?? '1025', 10),
    user: process.env.SMTP_USER ?? '',
    pass: process.env.SMTP_PASS ?? '',
    from: process.env.EMAIL_FROM ?? 'noreply@schedule-task.local',
  },

  file: {
    allowedRoot: path.resolve(process.env.ALLOWED_FILE_ROOT ?? './data/files'),
  },
};
