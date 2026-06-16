import { formFillHandler } from '../../src/tasks/formFill.task';

const ctx = { taskId: 'test-id', correlationId: 'test-corr', attempt: 1 };

describe('formFillHandler', () => {
  it('replaces simple {{variable}} placeholders', async () => {
    const result = await formFillHandler(
      {
        template: { greeting: 'Hello, {{name}}!', company: '{{company}}' },
        data: { name: 'Alice', company: 'Acme Corp' },
      },
      ctx,
    );
    const output = (result.data as { output: Record<string, unknown> }).output;
    expect(output.greeting).toBe('Hello, Alice!');
    expect(output.company).toBe('Acme Corp');
  });

  it('leaves unfilled placeholders when data is missing', async () => {
    const result = await formFillHandler(
      {
        template: { field: 'Value: {{missing}}' },
        data: {},
      },
      ctx,
    );
    const output = (result.data as { output: Record<string, unknown>; unfilledPlaceholders: string[] }).output;
    const unfilled = (result.data as { unfilledPlaceholders: string[] }).unfilledPlaceholders;
    expect(output.field).toBe('Value: {{missing}}');
    expect(unfilled).toContain('{{missing}}');
  });

  it('fills nested object templates recursively', async () => {
    const result = await formFillHandler(
      {
        template: {
          user: { name: '{{name}}', email: '{{email}}' },
          message: 'Dear {{name}}',
        },
        data: { name: 'Bob', email: 'bob@example.com' },
      },
      ctx,
    );
    const output = (result.data as { output: Record<string, unknown> }).output;
    expect((output.user as Record<string, unknown>).name).toBe('Bob');
    expect((output.user as Record<string, unknown>).email).toBe('bob@example.com');
    expect(output.message).toBe('Dear Bob');
  });

  it('handles array items in template', async () => {
    const result = await formFillHandler(
      {
        template: { items: [{ label: '{{item1}}' }, { label: '{{item2}}' }] },
        data: { item1: 'First', item2: 'Second' },
      },
      ctx,
    );
    const output = (result.data as { output: Record<string, unknown> }).output;
    const items = output.items as { label: string }[];
    expect(items[0].label).toBe('First');
    expect(items[1].label).toBe('Second');
  });

  it('returns summary with field and unfilled counts', async () => {
    const result = await formFillHandler(
      {
        template: { a: '{{x}}', b: '{{y}}' },
        data: { x: 'hello' },
      },
      ctx,
    );
    expect(result.summary).toContain('2 fields');
    expect(result.summary).toContain('1 unfilled');
  });
});
