export interface TaskContext {
  taskId: string;
  correlationId: string;
  attempt: number;
}

export interface TaskResult {
  summary: string;
  data?: unknown;
}

export type TaskHandler = (payload: unknown, ctx: TaskContext) => Promise<TaskResult>;

const handlers: Record<string, TaskHandler> = {};

export function registerHandler(type: string, handler: TaskHandler) {
  handlers[type] = handler;
}

export function getHandler(type: string): TaskHandler {
  const handler = handlers[type];
  if (!handler) {
    throw new Error(`No handler registered for task type: ${type}`);
  }
  return handler;
}
