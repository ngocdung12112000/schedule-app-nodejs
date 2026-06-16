# Plan triển khai — Schedule Task Application

> Mục tiêu: Xây dựng hệ thống nhận lịch chạy, xử lý task đúng giờ, theo dõi trạng thái, đảm bảo không chạy trùng. Thời lượng gợi ý: 2 tuần.

---

## 1. Tech stack đề xuất

| Thành phần | Lựa chọn | Lý do |
|---|---|---|
| Runtime | Node.js 20 + TypeScript | Type-safe, dễ maintain, đúng "kiến trúc rõ ràng" |
| HTTP framework | Express | Đơn giản, tách layer route/controller dễ |
| DB | PostgreSQL | Lưu schedule + run history bền vững (FR-01, FR-03 log) |
| ORM/Query | Prisma | Migration + type-safe repository |
| Queue + Scheduler | BullMQ + Redis | Delayed job (`scheduleAt`), repeatable job (`cronExpr`), retry/backoff, idempotency qua `jobId` — map gần như 1-1 với đề |
| Validation | Zod | Validate payload theo từng loại task (NFR-05) |
| Email | Nodemailer (+ MailHog khi dev) | FR-07, test local không cần SMTP thật |
| Logging | Pino + correlationId middleware | NFR-02 logging có trace |
| API docs | swagger-ui-express + zod-to-openapi | NFR-08 |
| Test | Jest + Supertest | NFR-06 unit + integration/smoke |
| Container | Docker + docker-compose (app, postgres, redis, mailhog) | NFR-07 |

> Ghi chú: Nếu muốn tránh Redis, có thể thay BullMQ bằng scheduler tự viết (polling DB + `node-cron`). Nhưng BullMQ cho retry/idempotency/timeout sẵn nên tiết kiệm thời gian và đáp ứng NFR tốt hơn. Plan này đi theo hướng BullMQ.

---

## 2. Kiến trúc (NFR-01)

```
src/
  app.ts                 # khởi tạo express, middleware, swagger
  server.ts              # bootstrap http + worker
  config/                # env, constants, redis, db
  routes/                # định nghĩa endpoint -> controller
  controllers/           # nhận req/res, gọi service
  services/              # business logic (schedule, dispatch)
  repositories/          # truy cập DB (Prisma)
  scheduler/
    queue.ts             # khai báo BullMQ queue
    worker.ts            # consume job, gọi task handler, retry/timeout
  tasks/                 # handler theo loại task
    fileRead.task.ts
    fileImport.task.ts
    formFill.task.ts
    email.task.ts
    registry.ts          # map type -> handler + schema
  middlewares/           # correlationId, errorHandler, validate
  validators/            # zod schema theo từng task type
  utils/                 # logger, errors, time/cron helpers
  docs/                  # openapi spec
prisma/
  schema.prisma
tests/
  unit/
  integration/
```

Luồng: `route → controller → service → repository` và `service → queue → worker → task handler`.

---

## 3. Data model

**ScheduleTask**
- `id` (uuid)
- `type` (enum: FILE_READ | FILE_IMPORT | FORM_FILL | EMAIL)
- `payload` (jsonb)
- `scheduleAt` (timestamp, nullable) — chạy một lần
- `cronExpr` (string, nullable) — lặp lại
- `status` (enum: pending | running | success | failed | retrying | cancelled | paused)
- `idempotencyKey` (string, unique nullable) — FR-09
- `maxRetries`, `attempts`
- `correlationId`
- `createdAt`, `updatedAt`

**TaskRun** (lịch sử mỗi lần chạy — FR-03 "log thời gian chạy thực tế")
- `id`, `taskId` (FK)
- `startedAt`, `finishedAt`
- `status` (success | failed)
- `attempt`
- `result` (jsonb) — summary/metadata/output
- `error` (text, nullable)

---

## 4. Mapping yêu cầu → công việc

### Functional
| ID | Yêu cầu | Việc cần làm |
|---|---|---|
| FR-01 | Tạo lịch task | `POST /api/schedules`: validate type+payload+scheduleAt/cronExpr → lưu DB → enqueue (delayed hoặc repeatable) |
| FR-02 | Push task | `POST /api/schedules/push`: nhận task từ ngoài, vào queue/scheduler |
| FR-03 | Scheduler engine | BullMQ worker chạy đúng thời điểm, retry khi lỗi (backoff), ghi `TaskRun` với thời gian thực tế |
| FR-04 | File Read Task | Handler đọc file từ path hợp lệ (chống path traversal), lưu summary/metadata vào `result` |
| FR-05 | File Import Task | Nhận nhiều file (upload `multipart` hoặc danh sách path), parse CSV/JSON, báo cáo số file success/fail |
| FR-06 | Form Fill Task | Điền data theo template JSON, sinh output chuẩn theo template |
| FR-07 | Email Task | Gửi mail theo lịch (subject/body/recipients) qua Nodemailer, log + status |
| FR-08 | Task status API | `GET /api/schedules` (list, filter, paginate), `GET /api/schedules/:id` (detail + runs) |
| FR-09 | Idempotency | `idempotencyKey` unique + dùng làm `jobId` BullMQ → push trùng key không tạo run mới |
| FR-10 | Cancel/Pause | `PATCH /api/schedules/:id/cancel`: chỉ task chưa chạy (pending/paused) → cập nhật status + remove khỏi queue |

### Non-functional
| ID | Việc cần làm |
|---|---|
| NFR-01 | Tách layer route/controller/service/repository như mục 2 |
| NFR-02 | Middleware sinh `correlationId` (header `x-correlation-id` hoặc tự tạo), gắn vào logger + truyền vào job |
| NFR-03 | Custom `AppError` (code + message), global error handler trả format chuẩn, không crash; bọc try/catch ở worker |
| NFR-04 | Job có `timeout` khi gọi xử lý ngoài, `attempts`/`backoff` cấu hình qua env |
| NFR-05 | Zod schema riêng mỗi task type, validate trước khi lưu/enqueue |
| NFR-06 | Unit test (validator, task handler, service); integration/smoke test cho flow tạo→chạy→trạng thái |
| NFR-07 | `docker-compose.yml`: app + postgres + redis + mailhog; `Dockerfile` |
| NFR-08 | OpenAPI/Swagger tại `/docs` |

### API tối thiểu
`POST /api/schedules` · `POST /api/schedules/push` · `GET /api/schedules` · `GET /api/schedules/:id` · `PATCH /api/schedules/:id/cancel` · `GET /health` · `GET /ready`

---

## 5. Các bước thực hiện (theo thứ tự)

**Giai đoạn 1 — Khởi tạo (ngày 1-2)**
1. `npm init`, cài TypeScript + ESLint + Prettier, cấu hình `tsconfig`.
2. Dựng khung Express + Pino logger + correlationId + global error handler (NFR-01, 02, 03).
3. Docker compose: postgres + redis + mailhog; kết nối được (NFR-07).
4. Prisma schema + migration cho `ScheduleTask`, `TaskRun`.
5. `GET /health`, `GET /ready` (check DB + Redis).

**Giai đoạn 2 — Core scheduling (ngày 3-5)**
6. Repository + service cho ScheduleTask.
7. `POST /api/schedules` + validation chung (FR-01, NFR-05).
8. BullMQ queue + worker; hỗ trợ delayed (`scheduleAt`) và repeatable (`cronExpr`) (FR-03).
9. Retry + timeout + backoff cấu hình env (NFR-04); ghi `TaskRun` (FR-03).
10. `GET /api/schedules`, `GET /api/schedules/:id` (FR-08).
11. `PATCH /api/schedules/:id/cancel` (FR-10).

**Giai đoạn 3 — Task handlers (ngày 6-9)**
12. Task registry (type → handler + schema).
13. FR-04 File Read (chống path traversal).
14. FR-05 File Import (multi-file, report success/fail).
15. FR-06 Form Fill (template JSON).
16. FR-07 Email (Nodemailer + MailHog).

**Giai đoạn 4 — Push & Idempotency (ngày 10)**
17. `POST /api/schedules/push` (FR-02).
18. Idempotency key unique + dedupe (FR-09).

**Giai đoạn 5 — Docs, Test, Deliverables (ngày 11-14)**
19. OpenAPI/Swagger `/docs` (NFR-08).
20. Unit tests các validator + handler.
21. Integration/smoke test flow chính (NFR-06).
22. API collection (Postman/Bruno/curl).
23. README (chạy local + test), Kiến trúc ngắn 1 trang, Test report (ảnh/log).

---

## 6. Deliverables checklist
- [ ] Source code
- [ ] README (chạy local + test)
- [ ] API collection (Postman/Bruno/curl)
- [ ] Test report (ảnh/chụp log)
- [ ] Kiến trúc ngắn (1 trang)

---

## 7. Rủi ro & lưu ý
- **Idempotency**: dùng `idempotencyKey` làm `jobId` BullMQ + unique constraint DB → tránh race condition khi push song song.
- **Timeout task ngoài**: bọc `Promise.race` với timeout trong worker, đánh dấu failed→retry.
- **Path traversal (FR-04/05)**: resolve path và kiểm tra nằm trong thư mục cho phép.
- **Cancel khi đang chạy**: chỉ cho cancel task `pending`/`paused`; task `running` trả lỗi rõ ràng (hoặc cờ cancel mềm).
- **Không Redis?**: có thể fallback `node-cron` + polling DB, nhưng phải tự xử lý retry/idempotency.
