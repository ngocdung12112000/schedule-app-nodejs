import fs from 'fs/promises';
import path from 'path';
import { config } from '../config';
import { AppError } from '../utils/errors';
import { TaskContext, TaskResult } from './registry';
import { fileReadPayloadSchema } from '../validators/task.validators';

export async function fileReadHandler(rawPayload: unknown, ctx: TaskContext): Promise<TaskResult> {
  const payload = fileReadPayloadSchema.parse(rawPayload);

  const resolved = path.resolve(payload.filePath);
  const allowedRoot = path.resolve(config.file.allowedRoot);

  if (!resolved.startsWith(allowedRoot + path.sep) && resolved !== allowedRoot) {
    throw new AppError('FORBIDDEN_PATH', `File path is outside the allowed directory`, 400);
  }

  const stat = await fs.stat(resolved);
  if (!stat.isFile()) {
    throw new AppError('NOT_A_FILE', `Path is not a file: ${payload.filePath}`, 400);
  }

  const content = await fs.readFile(resolved, 'utf-8');
  const lines = content.split('\n').length;
  const sizeBytes = stat.size;
  const preview = content.slice(0, 200);

  return {
    summary: `Read file '${path.basename(resolved)}': ${lines} lines, ${sizeBytes} bytes`,
    data: {
      filePath: resolved,
      fileName: path.basename(resolved),
      sizeBytes,
      lines,
      preview,
    },
  };
}
