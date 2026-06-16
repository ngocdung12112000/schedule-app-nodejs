import request from 'supertest';
import app from '../../src/app';
import prisma from '../../src/config/prisma';
import { closeQueue } from '../../src/scheduler/queue';

beforeAll(async () => {
  await prisma.$connect();
});

afterAll(async () => {
  await prisma.taskRun.deleteMany();
  await prisma.scheduleTask.deleteMany();
  await prisma.$disconnect();
  await closeQueue();
});

beforeEach(async () => {
  await prisma.taskRun.deleteMany();
  await prisma.scheduleTask.deleteMany();
});

const validEmailBody = {
  type: 'EMAIL',
  payload: { to: ['test@example.com'], subject: 'Hello', body: 'World' },
  scheduleAt: '2030-01-01T00:00:00.000Z',
};

describe('POST /api/schedules', () => {
  it('creates a task and returns 201', async () => {
    const res = await request(app).post('/api/schedules').send(validEmailBody);
    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.type).toBe('EMAIL');
    expect(res.body.data.status).toBe('pending');
  });

  it('returns 400 when neither scheduleAt nor cronExpr provided', async () => {
    const res = await request(app)
      .post('/api/schedules')
      .send({ type: 'EMAIL', payload: { to: ['a@b.com'], subject: 'Hi', body: 'Hi' } });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  it('returns 400 for invalid payload (missing required fields)', async () => {
    const res = await request(app)
      .post('/api/schedules')
      .send({ type: 'EMAIL', payload: {}, scheduleAt: '2030-01-01T00:00:00.000Z' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  it('returns 409 for duplicate idempotencyKey', async () => {
    const body = { ...validEmailBody, idempotencyKey: 'dup-key' };
    await request(app).post('/api/schedules').send(body);
    const res = await request(app).post('/api/schedules').send(body);
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('CONFLICT');
  });

  it('accepts cronExpr without scheduleAt', async () => {
    const res = await request(app).post('/api/schedules').send({
      type: 'FILE_READ',
      payload: { filePath: '/tmp/test.txt' },
      cronExpr: '0 9 * * *',
    });
    expect(res.status).toBe(201);
    expect(res.body.data.cronExpr).toBe('0 9 * * *');
  });
});

describe('POST /api/schedules/push', () => {
  it('returns 202 and creates task', async () => {
    const res = await request(app)
      .post('/api/schedules/push')
      .send({ ...validEmailBody, idempotencyKey: 'push-001' });
    expect(res.status).toBe(202);
    expect(res.body.data.status).toBe('pending');
  });
});

describe('GET /api/schedules', () => {
  it('returns paginated list', async () => {
    await request(app).post('/api/schedules').send(validEmailBody);
    const res = await request(app).get('/api/schedules?page=1&limit=10');
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.meta.total).toBe(1);
  });

  it('filters by status', async () => {
    await request(app).post('/api/schedules').send(validEmailBody);
    const res = await request(app).get('/api/schedules?status=pending');
    expect(res.status).toBe(200);
    expect(res.body.data.every((t: { status: string }) => t.status === 'pending')).toBe(true);
  });
});

describe('GET /api/schedules/:id', () => {
  it('returns task with runs array', async () => {
    const created = await request(app).post('/api/schedules').send(validEmailBody);
    const id = created.body.data.id;
    const res = await request(app).get(`/api/schedules/${id}`);
    expect(res.status).toBe(200);
    expect(res.body.data.runs).toBeDefined();
  });

  it('returns 404 for unknown id', async () => {
    const res = await request(app).get('/api/schedules/non-existent-id');
    expect(res.status).toBe(404);
  });
});

describe('PATCH /api/schedules/:id/cancel', () => {
  it('cancels a pending task', async () => {
    const created = await request(app).post('/api/schedules').send(validEmailBody);
    const id = created.body.data.id;
    const res = await request(app).patch(`/api/schedules/${id}/cancel`);
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('cancelled');
  });

  it('returns 400 when cancelling already-cancelled task', async () => {
    const created = await request(app).post('/api/schedules').send(validEmailBody);
    const id = created.body.data.id;
    await request(app).patch(`/api/schedules/${id}/cancel`);
    const res = await request(app).patch(`/api/schedules/${id}/cancel`);
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('CANNOT_CANCEL');
  });
});

describe('PATCH /api/schedules/:id/pause and /resume', () => {
  it('pauses a pending task', async () => {
    const created = await request(app).post('/api/schedules').send(validEmailBody);
    const id = created.body.data.id;
    const res = await request(app).patch(`/api/schedules/${id}/pause`);
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('paused');
  });

  it('resumes a paused task back to pending', async () => {
    const created = await request(app).post('/api/schedules').send(validEmailBody);
    const id = created.body.data.id;
    await request(app).patch(`/api/schedules/${id}/pause`);
    const res = await request(app).patch(`/api/schedules/${id}/resume`);
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('pending');
  });

  it('returns 400 when pausing a cancelled task', async () => {
    const created = await request(app).post('/api/schedules').send(validEmailBody);
    const id = created.body.data.id;
    await request(app).patch(`/api/schedules/${id}/cancel`);
    const res = await request(app).patch(`/api/schedules/${id}/pause`);
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('CANNOT_PAUSE');
  });

  it('returns 400 when resuming a non-paused task', async () => {
    const created = await request(app).post('/api/schedules').send(validEmailBody);
    const id = created.body.data.id;
    const res = await request(app).patch(`/api/schedules/${id}/resume`);
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('CANNOT_RESUME');
  });
});
