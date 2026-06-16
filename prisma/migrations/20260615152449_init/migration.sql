-- CreateEnum
CREATE TYPE "TaskType" AS ENUM ('FILE_READ', 'FILE_IMPORT', 'FORM_FILL', 'EMAIL');

-- CreateEnum
CREATE TYPE "TaskStatus" AS ENUM ('pending', 'running', 'success', 'failed', 'retrying', 'cancelled', 'paused');

-- CreateEnum
CREATE TYPE "RunStatus" AS ENUM ('success', 'failed');

-- CreateTable
CREATE TABLE "ScheduleTask" (
    "id" TEXT NOT NULL,
    "type" "TaskType" NOT NULL,
    "payload" JSONB NOT NULL,
    "scheduleAt" TIMESTAMP(3),
    "cronExpr" TEXT,
    "status" "TaskStatus" NOT NULL DEFAULT 'pending',
    "idempotencyKey" TEXT,
    "maxRetries" INTEGER NOT NULL DEFAULT 3,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "correlationId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ScheduleTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaskRun" (
    "id" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "finishedAt" TIMESTAMP(3),
    "status" "RunStatus" NOT NULL,
    "attempt" INTEGER NOT NULL,
    "result" JSONB,
    "error" TEXT,

    CONSTRAINT "TaskRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ScheduleTask_idempotencyKey_key" ON "ScheduleTask"("idempotencyKey");

-- CreateIndex
CREATE INDEX "ScheduleTask_status_idx" ON "ScheduleTask"("status");

-- CreateIndex
CREATE INDEX "ScheduleTask_scheduleAt_idx" ON "ScheduleTask"("scheduleAt");

-- CreateIndex
CREATE INDEX "TaskRun_taskId_idx" ON "TaskRun"("taskId");

-- AddForeignKey
ALTER TABLE "TaskRun" ADD CONSTRAINT "TaskRun_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "ScheduleTask"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
