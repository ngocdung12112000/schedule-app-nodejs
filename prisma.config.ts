import { defineConfig } from 'prisma/config';
import 'dotenv/config';

export default defineConfig({
  earlyAccess: true,
  schema: './prisma/schema.prisma',
  datasource: {
    url:
      process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5432/schedule_task',
  },
  migrate: {
    async adapter() {
      const { PrismaPg } = await import('@prisma/adapter-pg');
      const connectionString =
        process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5432/schedule_task';
      return new PrismaPg({ connectionString });
    },
  },
});
