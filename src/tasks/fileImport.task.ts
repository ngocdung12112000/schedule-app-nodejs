import fs from 'fs/promises';
import path from 'path';
import { config } from '../config';
import { AppError } from '../utils/errors';
import { TaskContext, TaskResult } from './registry';
import { fileImportPayloadSchema } from '../validators/task.validators';

interface ParsedFile {
  filePath: string;
  fileName: string;
  format: string;
  recordCount: number;
}

interface FailedFile {
  filePath: string;
  error: string;
}

function parseCsv(content: string): Record<string, string>[] {
  const lines = content.trim().split('\n').filter(Boolean);
  if (lines.length === 0) return [];
  const headers = lines[0].split(',').map((h) => h.trim().replace(/^"|"$/g, ''));
  return lines.slice(1).map((line) => {
    const values = line.split(',').map((v) => v.trim().replace(/^"|"$/g, ''));
    return Object.fromEntries(headers.map((h, i) => [h, values[i] ?? '']));
  });
}

function parseJson(content: string): unknown[] {
  const parsed = JSON.parse(content);
  return Array.isArray(parsed) ? parsed : [parsed];
}

async function importFile(
  filePath: string,
  format: string,
  allowedRoot: string,
): Promise<ParsedFile> {
  const resolved = path.resolve(filePath);

  if (!resolved.startsWith(allowedRoot + path.sep) && resolved !== allowedRoot) {
    throw new AppError('FORBIDDEN_PATH', `Path '${filePath}' is outside allowed directory`, 400);
  }

  const content = await fs.readFile(resolved, 'utf-8');
  let records: unknown[];

  if (format === 'json') {
    records = parseJson(content);
  } else {
    records = parseCsv(content);
  }

  return {
    filePath: resolved,
    fileName: path.basename(resolved),
    format,
    recordCount: records.length,
  };
}

export async function fileImportHandler(
  rawPayload: unknown,
  _ctx: TaskContext,
): Promise<TaskResult> {
  const payload = fileImportPayloadSchema.parse(rawPayload);
  const allowedRoot = path.resolve(config.file.allowedRoot);

  const succeeded: ParsedFile[] = [];
  const failed: FailedFile[] = [];

  await Promise.allSettled(
    payload.filePaths.map(async (fp) => {
      try {
        const result = await importFile(fp, payload.format, allowedRoot);
        succeeded.push(result);
      } catch (err) {
        failed.push({
          filePath: fp,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }),
  );

  const totalRecords = succeeded.reduce((sum, f) => sum + f.recordCount, 0);

  return {
    summary: `Imported ${succeeded.length}/${payload.filePaths.length} files, ${totalRecords} total records`,
    data: { succeeded, failed, totalFiles: payload.filePaths.length },
  };
}
