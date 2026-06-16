import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { config } from './index';

const adapter = new PrismaPg({ connectionString: config.db.url });

const prisma = new PrismaClient({
  adapter,
  log: config.env === 'development' ? ['warn', 'error'] : ['error'],
});

export default prisma;
