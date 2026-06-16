export const openApiSpec = {
  openapi: '3.0.0',
  info: {
    title: 'Schedule Task API',
    version: '1.0.0',
    description:
      'API for creating and managing scheduled tasks (one-time or recurring). Supports FILE_READ, FILE_IMPORT, FORM_FILL, and EMAIL task types.',
  },
  servers: [{ url: 'http://localhost:3000', description: 'Local development' }],
  tags: [
    { name: 'Schedules', description: 'Schedule task management' },
    { name: 'Health', description: 'Health and readiness checks' },
  ],
  paths: {
    '/health': {
      get: {
        tags: ['Health'],
        summary: 'Liveness check',
        responses: {
          '200': {
            description: 'Service is alive',
            content: {
              'application/json': {
                example: { status: 'ok', timestamp: '2026-06-15T10:00:00.000Z' },
              },
            },
          },
        },
      },
    },
    '/ready': {
      get: {
        tags: ['Health'],
        summary: 'Readiness check — verifies DB and Redis connectivity',
        responses: {
          '200': {
            description: 'All dependencies ready',
            content: {
              'application/json': {
                example: {
                  status: 'ready',
                  checks: { db: 'ok', redis: 'ok' },
                  timestamp: '2026-06-15T10:00:00.000Z',
                },
              },
            },
          },
          '503': { description: 'One or more dependencies unavailable' },
        },
      },
    },
    '/api/schedules': {
      post: {
        tags: ['Schedules'],
        summary: 'Create a scheduled task (FR-01)',
        description:
          'Creates a new task with type, payload, and either `scheduleAt` (one-time) or `cronExpr` (recurring). Optionally provide `idempotencyKey` to prevent duplicate creation.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/CreateScheduleRequest' },
              examples: {
                email_once: {
                  summary: 'One-time email',
                  value: {
                    type: 'EMAIL',
                    payload: {
                      to: ['user@example.com'],
                      subject: 'Monthly Report',
                      body: 'Please find the report attached.',
                    },
                    scheduleAt: '2026-07-01T09:00:00.000Z',
                    idempotencyKey: 'monthly-report-july-2026',
                  },
                },
                file_read_cron: {
                  summary: 'Recurring file read (weekdays 9am)',
                  value: {
                    type: 'FILE_READ',
                    payload: { filePath: '/data/files/daily-log.txt' },
                    cronExpr: '0 9 * * 1-5',
                  },
                },
                form_fill: {
                  summary: 'Form fill task',
                  value: {
                    type: 'FORM_FILL',
                    payload: {
                      template: { greeting: 'Hello, {{name}}!', month: '{{month}}' },
                      data: { name: 'Alice', month: 'July' },
                    },
                    scheduleAt: '2026-07-01T08:00:00.000Z',
                  },
                },
                file_import: {
                  summary: 'Import multiple CSV files',
                  value: {
                    type: 'FILE_IMPORT',
                    payload: {
                      filePaths: ['/data/files/orders.csv', '/data/files/users.csv'],
                      format: 'csv',
                    },
                    scheduleAt: '2026-07-01T00:00:00.000Z',
                  },
                },
              },
            },
          },
        },
        responses: {
          '201': {
            description: 'Task created successfully',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/TaskResponse' } },
            },
          },
          '400': {
            description: 'Validation error',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } },
            },
          },
          '409': {
            description: 'Idempotency key already exists',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } },
            },
          },
        },
      },
      get: {
        tags: ['Schedules'],
        summary: 'List scheduled tasks (FR-08)',
        parameters: [
          {
            name: 'status',
            in: 'query',
            schema: { $ref: '#/components/schemas/TaskStatus' },
            description: 'Filter by status',
          },
          {
            name: 'page',
            in: 'query',
            schema: { type: 'integer', default: 1, minimum: 1 },
          },
          {
            name: 'limit',
            in: 'query',
            schema: { type: 'integer', default: 20, minimum: 1, maximum: 100 },
          },
        ],
        responses: {
          '200': {
            description: 'Paginated list of tasks',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/TaskListResponse' } },
            },
          },
        },
      },
    },
    '/api/schedules/push': {
      post: {
        tags: ['Schedules'],
        summary: 'Push task from external system (FR-02)',
        description:
          'Accepts a task from an external system and enqueues it immediately. Returns 202 Accepted. Supports idempotency key to prevent duplicate runs.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/CreateScheduleRequest' },
            },
          },
        },
        responses: {
          '202': {
            description: 'Task accepted and queued',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/TaskResponse' } },
            },
          },
          '400': { description: 'Validation error' },
          '409': { description: 'Idempotency key conflict' },
        },
      },
    },
    '/api/schedules/{id}': {
      get: {
        tags: ['Schedules'],
        summary: 'Get task detail with run history (FR-08)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: {
          '200': {
            description: 'Task with full run history',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/TaskDetailResponse' } },
            },
          },
          '404': { description: 'Task not found' },
        },
      },
    },
    '/api/schedules/{id}/cancel': {
      patch: {
        tags: ['Schedules'],
        summary: 'Cancel a pending/paused/retrying task (FR-10)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: {
          '200': { description: 'Task cancelled' },
          '400': { description: 'Task is not in a cancellable state' },
          '404': { description: 'Task not found' },
        },
      },
    },
    '/api/schedules/{id}/pause': {
      patch: {
        tags: ['Schedules'],
        summary: 'Pause a pending/retrying task (FR-10)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: {
          '200': { description: 'Task paused' },
          '400': { description: 'Task cannot be paused in current state' },
          '404': { description: 'Task not found' },
        },
      },
    },
    '/api/schedules/{id}/resume': {
      patch: {
        tags: ['Schedules'],
        summary: 'Resume a paused task (FR-10)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: {
          '200': { description: 'Task resumed and re-enqueued' },
          '400': { description: 'Task is not paused' },
          '404': { description: 'Task not found' },
        },
      },
    },
  },
  components: {
    schemas: {
      TaskType: {
        type: 'string',
        enum: ['FILE_READ', 'FILE_IMPORT', 'FORM_FILL', 'EMAIL'],
      },
      TaskStatus: {
        type: 'string',
        enum: ['pending', 'running', 'success', 'failed', 'retrying', 'cancelled', 'paused'],
      },
      FileReadPayload: {
        type: 'object',
        required: ['filePath'],
        properties: {
          filePath: { type: 'string', description: 'Absolute path to the file (must be within ALLOWED_FILE_ROOT)' },
        },
      },
      FileImportPayload: {
        type: 'object',
        required: ['filePaths'],
        properties: {
          filePaths: { type: 'array', items: { type: 'string' }, minItems: 1 },
          format: { type: 'string', enum: ['csv', 'json'], default: 'csv' },
        },
      },
      FormFillPayload: {
        type: 'object',
        required: ['template', 'data'],
        properties: {
          template: { type: 'object', description: 'JSON object with {{placeholder}} strings' },
          data: { type: 'object', description: 'Key-value pairs to replace placeholders' },
        },
      },
      EmailPayload: {
        type: 'object',
        required: ['to', 'subject', 'body'],
        properties: {
          to: { type: 'array', items: { type: 'string', format: 'email' }, minItems: 1 },
          cc: { type: 'array', items: { type: 'string', format: 'email' } },
          subject: { type: 'string' },
          body: { type: 'string' },
        },
      },
      CreateScheduleRequest: {
        type: 'object',
        required: ['type', 'payload'],
        properties: {
          type: { $ref: '#/components/schemas/TaskType' },
          payload: {
            type: 'object',
            description: 'Payload shape depends on task type (see FileReadPayload, FileImportPayload, FormFillPayload, EmailPayload)',
          },
          scheduleAt: { type: 'string', format: 'date-time', description: 'ISO 8601 — for one-time tasks' },
          cronExpr: { type: 'string', example: '0 9 * * 1-5', description: 'Cron expression — for recurring tasks' },
          idempotencyKey: { type: 'string', description: 'Unique key to prevent duplicate task creation' },
          maxRetries: { type: 'integer', minimum: 0, maximum: 10, default: 3 },
        },
      },
      ScheduleTask: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          type: { $ref: '#/components/schemas/TaskType' },
          payload: { type: 'object' },
          scheduleAt: { type: 'string', format: 'date-time', nullable: true },
          cronExpr: { type: 'string', nullable: true },
          status: { $ref: '#/components/schemas/TaskStatus' },
          idempotencyKey: { type: 'string', nullable: true },
          maxRetries: { type: 'integer' },
          attempts: { type: 'integer' },
          correlationId: { type: 'string' },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
        },
      },
      TaskRun: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          taskId: { type: 'string', format: 'uuid' },
          startedAt: { type: 'string', format: 'date-time' },
          finishedAt: { type: 'string', format: 'date-time', nullable: true },
          status: { type: 'string', enum: ['success', 'failed'] },
          attempt: { type: 'integer' },
          result: { type: 'object', nullable: true },
          error: { type: 'string', nullable: true },
        },
      },
      TaskResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: true },
          data: { $ref: '#/components/schemas/ScheduleTask' },
        },
      },
      TaskDetailResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: true },
          data: {
            allOf: [
              { $ref: '#/components/schemas/ScheduleTask' },
              {
                type: 'object',
                properties: {
                  runs: { type: 'array', items: { $ref: '#/components/schemas/TaskRun' } },
                },
              },
            ],
          },
        },
      },
      TaskListResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: true },
          data: { type: 'array', items: { $ref: '#/components/schemas/ScheduleTask' } },
          meta: {
            type: 'object',
            properties: {
              total: { type: 'integer' },
              page: { type: 'integer' },
              limit: { type: 'integer' },
              totalPages: { type: 'integer' },
            },
          },
        },
      },
      ErrorResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          code: { type: 'string', example: 'VALIDATION_ERROR' },
          message: { type: 'string' },
          correlationId: { type: 'string' },
          details: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                path: { type: 'string' },
                message: { type: 'string' },
              },
            },
          },
        },
      },
    },
  },
};
