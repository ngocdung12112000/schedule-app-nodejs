import { TaskContext, TaskResult } from './registry';
import { formFillPayloadSchema } from '../validators/task.validators';

function fillTemplate(
  template: Record<string, unknown>,
  data: Record<string, unknown>,
): Record<string, unknown> {
  const result: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(template)) {
    if (typeof value === 'string') {
      // Replace {{variableName}} placeholders with data values
      result[key] = value.replace(/\{\{(\w+)\}\}/g, (_, varName: string) => {
        const replacement = data[varName];
        return replacement !== undefined ? String(replacement) : `{{${varName}}}`;
      });
    } else if (Array.isArray(value)) {
      result[key] = value.map((item) =>
        typeof item === 'object' && item !== null
          ? fillTemplate(item as Record<string, unknown>, data)
          : item,
      );
    } else if (typeof value === 'object' && value !== null) {
      result[key] = fillTemplate(value as Record<string, unknown>, data);
    } else {
      result[key] = value;
    }
  }

  return result;
}

function findUnfilledPlaceholders(obj: unknown, found: string[] = []): string[] {
  if (typeof obj === 'string') {
    const matches = obj.match(/\{\{(\w+)\}\}/g);
    if (matches) found.push(...matches);
  } else if (Array.isArray(obj)) {
    obj.forEach((item) => findUnfilledPlaceholders(item, found));
  } else if (typeof obj === 'object' && obj !== null) {
    Object.values(obj).forEach((v) => findUnfilledPlaceholders(v, found));
  }
  return found;
}

export async function formFillHandler(
  rawPayload: unknown,
  _ctx: TaskContext,
): Promise<TaskResult> {
  const payload = formFillPayloadSchema.parse(rawPayload);

  const output = fillTemplate(payload.template, payload.data);
  const unfilled = findUnfilledPlaceholders(output);

  return {
    summary: `Form filled: ${Object.keys(output).length} fields, ${unfilled.length} unfilled placeholder(s)`,
    data: {
      output,
      unfilledPlaceholders: [...new Set(unfilled)],
    },
  };
}
