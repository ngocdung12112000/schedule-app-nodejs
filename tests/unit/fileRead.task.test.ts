import path from 'path';
import { fileReadHandler } from '../../src/tasks/fileRead.task';

const ctx = { taskId: 'test-id', correlationId: 'test-corr', attempt: 1 };
const allowedRoot = path.resolve('./data/files');

describe('fileReadHandler', () => {
  it('reads a valid file and returns summary + metadata', async () => {
    const result = await fileReadHandler(
      { filePath: path.join(allowedRoot, 'sample.txt') },
      ctx,
    );
    expect(result.summary).toContain('sample.txt');
    expect(result.data).toMatchObject({
      fileName: 'sample.txt',
      lines: expect.any(Number),
      sizeBytes: expect.any(Number),
      preview: expect.any(String),
    });
  });

  it('throws FORBIDDEN_PATH for path traversal attack', async () => {
    await expect(
      fileReadHandler({ filePath: path.join(allowedRoot, '../../../etc/passwd') }, ctx),
    ).rejects.toMatchObject({ code: 'FORBIDDEN_PATH' });
  });

  it('throws for non-existent file', async () => {
    await expect(
      fileReadHandler({ filePath: path.join(allowedRoot, 'no-such-file.txt') }, ctx),
    ).rejects.toThrow();
  });

  it('throws VALIDATION_ERROR for missing filePath', async () => {
    await expect(fileReadHandler({}, ctx)).rejects.toThrow();
  });
});
