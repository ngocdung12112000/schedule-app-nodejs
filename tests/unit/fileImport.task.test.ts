import path from 'path';
import { fileImportHandler } from '../../src/tasks/fileImport.task';

const ctx = { taskId: 'test-id', correlationId: 'test-corr', attempt: 1 };
const allowedRoot = path.resolve('./data/files');

describe('fileImportHandler', () => {
  it('imports a CSV file and reports record count', async () => {
    const result = await fileImportHandler(
      {
        filePaths: [path.join(allowedRoot, 'sample.csv')],
        format: 'csv',
      },
      ctx,
    );
    expect(result.summary).toContain('1/1');
    const data = result.data as { succeeded: { recordCount: number }[]; failed: unknown[] };
    expect(data.succeeded).toHaveLength(1);
    expect(data.succeeded[0].recordCount).toBe(3);
    expect(data.failed).toHaveLength(0);
  });

  it('imports a JSON file and reports record count', async () => {
    const result = await fileImportHandler(
      {
        filePaths: [path.join(allowedRoot, 'sample.json')],
        format: 'json',
      },
      ctx,
    );
    const data = result.data as { succeeded: { recordCount: number }[] };
    expect(data.succeeded[0].recordCount).toBe(2);
  });

  it('handles mixed success and failure across multiple files', async () => {
    const result = await fileImportHandler(
      {
        filePaths: [
          path.join(allowedRoot, 'sample.csv'),
          path.join(allowedRoot, 'nonexistent.csv'),
        ],
        format: 'csv',
      },
      ctx,
    );
    const data = result.data as { succeeded: unknown[]; failed: unknown[] };
    expect(data.succeeded).toHaveLength(1);
    expect(data.failed).toHaveLength(1);
    expect(result.summary).toContain('1/2');
  });

  it('blocks path traversal', async () => {
    const result = await fileImportHandler(
      {
        filePaths: [path.join(allowedRoot, '../../../etc/passwd')],
        format: 'csv',
      },
      ctx,
    );
    const data = result.data as { failed: { error: string }[] };
    expect(data.failed).toHaveLength(1);
    expect(data.failed[0].error).toContain('outside allowed');
  });
});
