import { emailHandler } from '../../src/tasks/email.task';

const ctx = { taskId: 'test-id', correlationId: 'test-corr', attempt: 1 };

// MailHog is assumed running on localhost:1025 for integration
// Here we mock nodemailer to unit-test without SMTP
jest.mock('nodemailer', () => ({
  createTransport: jest.fn().mockReturnValue({
    sendMail: jest.fn().mockResolvedValue({
      messageId: '<mock-id@test>',
      accepted: ['user@example.com'],
      rejected: [],
    }),
  }),
}));

describe('emailHandler', () => {
  it('sends email and returns summary with messageId', async () => {
    const result = await emailHandler(
      {
        to: ['user@example.com'],
        subject: 'Test Subject',
        body: 'Test body content',
      },
      ctx,
    );
    expect(result.summary).toContain('1 recipient');
    expect(result.summary).toContain('Test Subject');
    const data = result.data as { messageId: string; accepted: string[] };
    expect(data.messageId).toBe('<mock-id@test>');
    expect(data.accepted).toContain('user@example.com');
  });

  it('includes cc when provided', async () => {
    const result = await emailHandler(
      {
        to: ['a@example.com'],
        cc: ['b@example.com'],
        subject: 'CC test',
        body: 'body',
      },
      ctx,
    );
    const data = result.data as { cc: string[] };
    expect(data.cc).toContain('b@example.com');
  });

  it('throws validation error for invalid email address', async () => {
    await expect(
      emailHandler(
        { to: ['not-an-email'], subject: 'Hi', body: 'body' },
        ctx,
      ),
    ).rejects.toThrow();
  });

  it('throws validation error when to is empty array', async () => {
    await expect(
      emailHandler({ to: [], subject: 'Hi', body: 'body' }, ctx),
    ).rejects.toThrow();
  });

  it('throws validation error when subject is missing', async () => {
    await expect(
      emailHandler({ to: ['a@example.com'], body: 'body' }, ctx),
    ).rejects.toThrow();
  });
});
