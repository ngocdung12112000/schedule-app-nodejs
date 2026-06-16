import nodemailer from 'nodemailer';
import { config } from '../config';
import { TaskContext, TaskResult } from './registry';
import { emailPayloadSchema } from '../validators/task.validators';

function createTransport() {
  return nodemailer.createTransport({
    host: config.email.host,
    port: config.email.port,
    secure: false,
    ...(config.email.user ? { auth: { user: config.email.user, pass: config.email.pass } } : {}),
  });
}

export async function emailHandler(rawPayload: unknown, ctx: TaskContext): Promise<TaskResult> {
  const payload = emailPayloadSchema.parse(rawPayload);
  const transport = createTransport();

  const info = await transport.sendMail({
    from: config.email.from,
    to: payload.to.join(', '),
    cc: payload.cc?.join(', '),
    subject: payload.subject,
    text: payload.body,
    headers: { 'x-correlation-id': ctx.correlationId },
  });

  return {
    summary: `Email sent to ${payload.to.length} recipient(s): "${payload.subject}"`,
    data: {
      messageId: info.messageId,
      recipients: payload.to,
      cc: payload.cc ?? [],
      subject: payload.subject,
      accepted: info.accepted,
      rejected: info.rejected,
    },
  };
}
