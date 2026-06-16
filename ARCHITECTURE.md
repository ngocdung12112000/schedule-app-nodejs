# Architecture — Schedule Task Application

## Tổng quan

Hệ thống cho phép tạo và chạy các tác vụ theo lịch (một lần hoặc lặp lại) phục vụ automation nội bộ. Thiết kế tách biệt layer API với layer thực thi (worker), đảm bảo không chạy trùng và theo dõi đầy đủ trạng thái.

```
┌──────────────────────────────────────────────────────────┐
│                        Client / External System          │
└────────────────────┬─────────────────────────────────────┘
                     │ HTTP
┌────────────────────▼─────────────────────────────────────┐
│                   Express HTTP Server                    │
│  correlationId middleware → requestLogger → routes       │
│                                                          │
│  POST /api/schedules        → ScheduleController         │
│  POST /api/schedules/push   → ScheduleController         │
│  GET  /api/schedules        → ScheduleController         │
│  GET  /api/schedules/:id    → ScheduleController         │
│  PATCH /api/schedules/:id/cancel|pause|resume            │
│  GET  /health  GET /ready                                │
└────────────────────┬─────────────────────────────────────┘
                     │ calls
┌────────────────────▼─────────────────────────────────────┐
│               ScheduleService (business logic)           │
│  • Idempotency check (idempotencyKey unique)             │
│  • Zod validation per task type                          │
│  • enqueueTask → BullMQ (delayed / repeatable)           │
│  • cancel / pause / resume → remove from queue + DB      │
└──────────┬─────────────────────────────┬─────────────────┘
           │ reads/writes                │ enqueues
┌──────────▼──────────┐        ┌─────────▼───────────────┐
│  ScheduleRepository │        │     BullMQ Queue        │
│  (Prisma + Postgres)│        │     (Redis-backed)      │
│                     │        │  • delayed job           │
│  ScheduleTask       │        │  • repeatable cron       │
│  TaskRun (history)  │        │  • retry / backoff       │
└─────────────────────┘        └─────────┬───────────────┘
                                         │ consumes
                               ┌─────────▼───────────────┐
                               │     BullMQ Worker        │
                               │  • withTimeout wrapper   │
                               │  • writes TaskRun        │
                               │  • updates task status   │
                               └─────────┬───────────────┘
                                         │ dispatches to
                    ┌────────────────────▼──────────────────────────┐
                    │              Task Registry                     │
                    │  FILE_READ  → fileReadHandler  (path safety)  │
                    │  FILE_IMPORT→ fileImportHandler (CSV / JSON)  │
                    │  FORM_FILL  → formFillHandler  ({{template}}) │
                    │  EMAIL      → emailHandler     (Nodemailer)   │
                    └───────────────────────────────────────────────┘
```

## Tech Stack

| Layer | Technology |
|---|---|
| Runtime | Node.js 20 + TypeScript |
| HTTP | Express v5 |
| Database | PostgreSQL 16 via Prisma v7 + `@prisma/adapter-pg` |
| Queue | BullMQ v5 (Redis-backed) |
| Email | Nodemailer + MailHog (dev) |
| Validation | Zod v4 |
| Logging | Pino (JSON prod, pretty dev) + correlationId |
| Docs | swagger-ui-express (OpenAPI 3.0) |
| Test | Jest + Supertest (unit + integration) |
| Container | Docker Compose (app · postgres · redis · mailhog) |

## Data Model

```
ScheduleTask                    TaskRun
────────────────────────        ─────────────────────
id          uuid PK             id          uuid PK
type        enum                taskId      FK → ScheduleTask
payload     jsonb               startedAt   timestamp
scheduleAt  timestamp?          finishedAt  timestamp?
cronExpr    string?             status      success|failed
status      pending|running|    attempt     int
            success|failed|     result      jsonb?
            retrying|cancelled| error       text?
            paused
idempotencyKey  string? UNIQUE
maxRetries  int
attempts    int
correlationId string
```

## Luồng chính

1. **Tạo task**: Client gửi `POST /api/schedules` → validate payload theo type → lưu DB (status=pending) → enqueue BullMQ (delayed hoặc repeatable) → trả 201.
2. **Thực thi**: Worker nhận job → cập nhật status=running, tạo TaskRun → gọi handler trong timeout → ghi kết quả vào TaskRun → cập nhật status=success/failed/retrying.
3. **Retry**: BullMQ tự retry với exponential backoff đến `maxRetries` lần; mỗi lần ghi một TaskRun riêng.
4. **Idempotency**: `idempotencyKey` là unique key trong DB và là `jobId` trong BullMQ → push trùng key → 409 Conflict.
5. **Cancel/Pause/Resume**: Remove job khỏi queue + cập nhật status DB. Resume re-enqueue lại với delay gốc.

## Sơ đồ trạng thái task

```
pending ──► running ──► success
   ▲            │
   │            ▼
   │         retrying ──► failed
   │            │
paused ◄────────┘
   │
cancelled (terminal)
```
