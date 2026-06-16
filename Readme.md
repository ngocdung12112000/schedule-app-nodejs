# Schedule Task Application

Hệ thống tạo và chạy tác vụ theo lịch phục vụ automation nội bộ. Hỗ trợ lên lịch một lần (`scheduleAt`) hoặc lặp lại (`cronExpr`), theo dõi trạng thái đầy đủ, và đảm bảo không chạy trùng.

## Yêu cầu

- Node.js 20+
- Docker + Docker Compose
- npm

## Chạy local (nhanh nhất)

### 1. Clone và cài dependencies

```bash
git clone <repo-url>
cd nodejs-assignment
npm install --legacy-peer-deps
```

### 2. Khởi động infrastructure (PostgreSQL + Redis + MailHog)

```bash
docker compose up -d postgres redis mailhog
```

Kiểm tra containers đã healthy:

```bash
docker compose ps
```

### 3. Cấu hình biến môi trường

```bash
cp .env.example .env
# Giá trị mặc định trong .env đã đúng cho local development
```

### 4. Chạy migration database

```bash
npm run db:migrate
```

### 5. Khởi động server

```bash
npm run dev
```

Server chạy tại **http://localhost:3000**
Swagger UI tại **http://localhost:3000/docs**
MailHog Web UI tại **http://localhost:8025**

---

## Chạy với Docker Compose (toàn bộ stack)

```bash
# Build và start tất cả services (bao gồm app)
docker compose up --build

# Chạy nền
docker compose up -d --build
```

---

## Chạy tests

### Yêu cầu: PostgreSQL + Redis phải đang chạy

```bash
docker compose up -d postgres redis
```

### Tạo test database (lần đầu)

```bash
docker exec schedule_task_db psql -U postgres -c "CREATE DATABASE schedule_task_test;"
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/schedule_task_test" npx prisma migrate deploy
```

### Chạy toàn bộ tests

```bash
npm test
```

### Chạy với coverage report

```bash
npm test -- --coverage
```

### Chạy chỉ unit tests

```bash
npx jest tests/unit/ --forceExit
```

### Chạy chỉ integration tests

```bash
npx jest tests/integration/ --forceExit
```

---

## API Endpoints

| Method | Endpoint | Mô tả |
|--------|----------|--------|
| `GET` | `/health` | Liveness check |
| `GET` | `/ready` | Readiness check (DB + Redis) |
| `POST` | `/api/schedules` | Tạo schedule task (FR-01) |
| `POST` | `/api/schedules/push` | Push task từ hệ thống ngoài (FR-02) |
| `GET` | `/api/schedules` | Danh sách task, filter + paginate (FR-08) |
| `GET` | `/api/schedules/:id` | Chi tiết task + run history (FR-08) |
| `PATCH` | `/api/schedules/:id/cancel` | Hủy task (FR-10) |
| `PATCH` | `/api/schedules/:id/pause` | Tạm dừng task (FR-10) |
| `PATCH` | `/api/schedules/:id/resume` | Tiếp tục task đã pause (FR-10) |

Xem đầy đủ tại Swagger: **http://localhost:3000/docs**

![Swagger UI](images/p1.png)

![Mail](images/p2.png)
---

## Các loại task

### FILE_READ
Đọc file từ đường dẫn hợp lệ (phải nằm trong `ALLOWED_FILE_ROOT`).
```json
{
  "type": "FILE_READ",
  "payload": { "filePath": "/absolute/path/to/file.txt" },
  "scheduleAt": "2026-07-01T09:00:00.000Z"
}
```

### FILE_IMPORT
Nhận nhiều file, parse CSV hoặc JSON, báo cáo số file thành công/thất bại.
```json
{
  "type": "FILE_IMPORT",
  "payload": {
    "filePaths": ["/data/orders.csv", "/data/users.csv"],
    "format": "csv"
  },
  "scheduleAt": "2026-07-01T00:00:00.000Z"
}
```

### FORM_FILL
Điền dữ liệu vào template JSON với các placeholder `{{variableName}}`.
```json
{
  "type": "FORM_FILL",
  "payload": {
    "template": { "greeting": "Hello, {{name}}!", "date": "{{date}}" },
    "data": { "name": "Alice", "date": "2026-07-01" }
  },
  "scheduleAt": "2026-07-01T08:00:00.000Z"
}
```

### EMAIL
Gửi email theo lịch qua SMTP (MailHog trong dev).
```json
{
  "type": "EMAIL",
  "payload": {
    "to": ["recipient@example.com"],
    "cc": ["cc@example.com"],
    "subject": "Monthly Report",
    "body": "Please find the report attached."
  },
  "cronExpr": "0 9 1 * *"
}
```
![db](images/p6.png)
---

## Tính năng Idempotency (FR-09)

Đặt `idempotencyKey` để tránh tạo trùng task khi push nhiều lần:

```json
{
  "type": "EMAIL",
  "payload": { ... },
  "scheduleAt": "2026-07-01T09:00:00.000Z",
  "idempotencyKey": "monthly-report-july-2026"
}
```

Push lần 2 với cùng key → `409 Conflict`.
![409](images/p4.png)

![400](images/p5.png)
---

## Sử dụng API collection

```bash
# Chạy toàn bộ curl requests (yêu cầu server đang chạy)
bash api-collection/requests.sh
```

Hoặc import `api-collection/postman_collection.json` vào Postman/Insomnia.

---

## Biến môi trường

| Tên | Mặc định | Mô tả |
|-----|----------|--------|
| `PORT` | `3000` | HTTP port |
| `DATABASE_URL` | `postgresql://postgres:postgres@localhost:5432/schedule_task` | PostgreSQL connection string |
| `REDIS_HOST` | `localhost` | Redis host |
| `REDIS_PORT` | `6379` | Redis port |
| `MAX_RETRIES` | `3` | Số lần retry tối đa khi task thất bại |
| `RETRY_DELAY_MS` | `5000` | Delay cơ sở giữa các retry (exponential backoff) |
| `JOB_TIMEOUT_MS` | `30000` | Timeout mỗi lần chạy task |
| `SMTP_HOST` | `localhost` | SMTP server host |
| `SMTP_PORT` | `1025` | SMTP server port |
| `EMAIL_FROM` | `noreply@schedule-task.local` | Email sender address |
| `ALLOWED_FILE_ROOT` | `./data/files` | Thư mục gốc cho phép đọc file (bảo mật path traversal) |

---

## Cấu trúc project

```
src/
  app.ts                 # Express app setup
  server.ts              # Bootstrap HTTP + worker
  config/                # Config, Prisma client, Redis client
  routes/                # Route definitions
  controllers/           # Request/response handling
  services/              # Business logic
  repositories/          # Database access (Prisma)
  scheduler/             # BullMQ queue + worker
  tasks/                 # Task handlers (FILE_READ, FILE_IMPORT, FORM_FILL, EMAIL)
  middlewares/           # correlationId, requestLogger, errorHandler
  validators/            # Zod schemas per task type
  utils/                 # Logger, custom errors
  docs/                  # OpenAPI spec
prisma/
  schema.prisma          # Database schema
  migrations/            # Migration history
tests/
  unit/                  # Unit tests per handler
  integration/           # HTTP integration tests
api-collection/
  requests.sh            # curl-based API collection
  postman_collection.json
```

File kiến trúc [ARCHITECTURE.md](ARCHITECTURE.md).

---

## Scripts

| Script | Lệnh |
|--------|-------|
| Dev server | `npm run dev` |
| Build | `npm run build` |
| Start production | `npm start` |
| Lint | `npm run lint` |
| Format | `npm run format` |
| Test | `npm test` |
| Test + coverage | `npm test -- --coverage` |
| DB migrate | `npm run db:migrate` |
| DB studio | `npm run db:studio` |

## Test report
File test report [ARCHITECTURE.md](test-report.md).
