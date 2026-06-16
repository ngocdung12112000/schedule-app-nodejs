#!/bin/bash
# Schedule Task API — curl collection
# Run: bash api-collection/requests.sh
# Requires: server running on localhost:3000, jq (optional for pretty output)

BASE="http://localhost:3000"
PRETTY='python3 -m json.tool'

echo "=========================================="
echo " Schedule Task API — curl collection"
echo "=========================================="

echo ""
echo "── Health & Readiness ──────────────────"

echo "[GET /health]"
curl -s "$BASE/health" | $PRETTY
echo ""

echo "[GET /ready]"
curl -s "$BASE/ready" | $PRETTY
echo ""

echo "── Create Tasks (FR-01) ─────────────────"

echo "[POST /api/schedules] EMAIL — one-time"
EMAIL_RESP=$(curl -s -X POST "$BASE/api/schedules" \
  -H "Content-Type: application/json" \
  -H "x-correlation-id: demo-email-001" \
  -d '{
    "type": "EMAIL",
    "payload": {
      "to": ["recipient@example.com"],
      "subject": "Hello from Schedule Task",
      "body": "This is a scheduled email."
    },
    "scheduleAt": "2030-01-01T09:00:00.000Z",
    "idempotencyKey": "demo-email-001",
    "maxRetries": 2
  }')
echo "$EMAIL_RESP" | $PRETTY
EMAIL_ID=$(echo "$EMAIL_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin)['data']['id'])" 2>/dev/null)
echo "  → Task ID: $EMAIL_ID"
echo ""

echo "[POST /api/schedules] FILE_READ — one-time"
FILE_RESP=$(curl -s -X POST "$BASE/api/schedules" \
  -H "Content-Type: application/json" \
  -d "{
    \"type\": \"FILE_READ\",
    \"payload\": { \"filePath\": \"$(pwd)/data/files/sample.txt\" },
    \"scheduleAt\": \"2030-06-01T08:00:00.000Z\",
    \"idempotencyKey\": \"demo-file-read-001\"
  }")
echo "$FILE_RESP" | $PRETTY
FILE_ID=$(echo "$FILE_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin)['data']['id'])" 2>/dev/null)
echo ""

echo "[POST /api/schedules] FILE_IMPORT — CSV"
curl -s -X POST "$BASE/api/schedules" \
  -H "Content-Type: application/json" \
  -d "{
    \"type\": \"FILE_IMPORT\",
    \"payload\": {
      \"filePaths\": [\"$(pwd)/data/files/sample.csv\", \"$(pwd)/data/files/sample.json\"],
      \"format\": \"csv\"
    },
    \"scheduleAt\": \"2030-06-01T07:00:00.000Z\",
    \"idempotencyKey\": \"demo-file-import-001\"
  }" | $PRETTY
echo ""

echo "[POST /api/schedules] FORM_FILL — template with placeholders"
curl -s -X POST "$BASE/api/schedules" \
  -H "Content-Type: application/json" \
  -d '{
    "type": "FORM_FILL",
    "payload": {
      "template": {
        "greeting": "Hello, {{name}}!",
        "report": "Monthly report for {{month}} {{year}}"
      },
      "data": { "name": "Alice", "month": "July", "year": "2026" }
    },
    "scheduleAt": "2030-06-01T06:00:00.000Z",
    "idempotencyKey": "demo-form-fill-001"
  }' | $PRETTY
echo ""

echo "[POST /api/schedules] FILE_READ — recurring cron (weekdays 9am)"
CRON_RESP=$(curl -s -X POST "$BASE/api/schedules" \
  -H "Content-Type: application/json" \
  -d "{
    \"type\": \"FILE_READ\",
    \"payload\": { \"filePath\": \"$(pwd)/data/files/sample.txt\" },
    \"cronExpr\": \"0 9 * * 1-5\"
  }")
echo "$CRON_RESP" | $PRETTY
CRON_ID=$(echo "$CRON_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin)['data']['id'])" 2>/dev/null)
echo ""

echo "── Push from External System (FR-02) ───"

echo "[POST /api/schedules/push]"
curl -s -X POST "$BASE/api/schedules/push" \
  -H "Content-Type: application/json" \
  -d '{
    "type": "EMAIL",
    "payload": {
      "to": ["ops@example.com"],
      "subject": "Alert from external system",
      "body": "System triggered this notification."
    },
    "scheduleAt": "2030-06-01T10:00:00.000Z",
    "idempotencyKey": "demo-push-001"
  }' | $PRETTY
echo ""

echo "── Idempotency (FR-09) ──────────────────"

echo "[POST /api/schedules] duplicate idempotencyKey → expect 409"
curl -s -X POST "$BASE/api/schedules" \
  -H "Content-Type: application/json" \
  -d '{
    "type": "EMAIL",
    "payload": { "to": ["a@example.com"], "subject": "Hi", "body": "body" },
    "scheduleAt": "2030-01-01T09:00:00.000Z",
    "idempotencyKey": "demo-email-001"
  }' | $PRETTY
echo ""

echo "── List & Get (FR-08) ───────────────────"

echo "[GET /api/schedules] all tasks, page 1"
curl -s "$BASE/api/schedules?page=1&limit=10" | $PRETTY
echo ""

echo "[GET /api/schedules?status=pending]"
curl -s "$BASE/api/schedules?status=pending" | $PRETTY
echo ""

if [ -n "$EMAIL_ID" ]; then
  echo "[GET /api/schedules/:id] detail with runs"
  curl -s "$BASE/api/schedules/$EMAIL_ID" | $PRETTY
  echo ""
fi

echo "── Cancel / Pause / Resume (FR-10) ──────"

if [ -n "$EMAIL_ID" ]; then
  echo "[PATCH /api/schedules/:id/cancel]"
  curl -s -X PATCH "$BASE/api/schedules/$EMAIL_ID/cancel" | $PRETTY
  echo ""

  echo "[PATCH /api/schedules/:id/cancel] already cancelled → expect 400"
  curl -s -X PATCH "$BASE/api/schedules/$EMAIL_ID/cancel" | $PRETTY
  echo ""
fi

if [ -n "$FILE_ID" ]; then
  echo "[PATCH /api/schedules/:id/pause]"
  curl -s -X PATCH "$BASE/api/schedules/$FILE_ID/pause" | $PRETTY
  echo ""

  echo "[PATCH /api/schedules/:id/resume]"
  curl -s -X PATCH "$BASE/api/schedules/$FILE_ID/resume" | $PRETTY
  echo ""
fi

if [ -n "$CRON_ID" ]; then
  echo "[PATCH /api/schedules/:id/cancel] cron task"
  curl -s -X PATCH "$BASE/api/schedules/$CRON_ID/cancel" | $PRETTY
  echo ""
fi

echo "── 404 handling ─────────────────────────"
echo "[GET /api/schedules/non-existent-id] → expect 404"
curl -s "$BASE/api/schedules/00000000-0000-0000-0000-000000000000" | $PRETTY
echo ""

echo "=========================================="
echo " Done. Open http://localhost:8025 to see"
echo " emails captured by MailHog."
echo "=========================================="
