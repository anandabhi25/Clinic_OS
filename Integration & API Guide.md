# Integration & API Guide

**Legend:** ✅ Implemented · ❓ Inferred, verify · 🟡 Planned/Proposed. No WhatsApp, n8n, or backend code is present in the repository today.

## 1. Integration Map
| Integration | Status | Direction | Notes |
|---|---|---|---|
| OpenAI API | ✅ | Browser → OpenAI | Live mode only, user-supplied key, optional streaming |
| Vercel | ✅ | Git → Vercel | Static hosting, preview + production |
| Supabase | 🟡 | App ↔ DB | Postgres, Auth, RLS |
| WhatsApp Business (Cloud) API | 🟡 | Bi-directional | Reminders, bookings, follow-ups |
| n8n | 🟡 | Webhook ↔ App | Agentic workflows with approval gate |
| Payments gateway | 🟡 | App ↔ PSP | UPI / cards for invoices |

## 2. LLM Call (Current) ❓
```http
POST https://api.openai.com/v1/chat/completions
Authorization: Bearer <user key>
Content-Type: application/json

{ "model": "<configured>", "stream": true,
  "messages": [
    {"role":"system","content":"Answer only from the provided policy sections. Cite section ids. Escalate if unsure or if PHI appears."},
    {"role":"user","content":"<question>\n\nSections:\n<retrieved sections>"} ] }
```
- Streaming via SSE (`data:` chunks, terminated by `[DONE]`).
- Risk: key held in browser. Mitigation: proxy in §3.

## 3. Proposed API (Vercel serverless / Supabase Edge) 🟡
Base: `/api/v1` · Auth: `Authorization: Bearer <Supabase JWT>` · Format: JSON · Errors: `{ "error": { "code", "message" } }`

| Method | Endpoint | Purpose | Roles |
|---|---|---|---|
| POST | `/policy/query` | RAG answer (streams SSE) | all staff |
| GET | `/policy/sections?role=` | List sections | all staff |
| POST | `/escalations` | Create escalation | all staff |
| GET | `/escalations` / `/escalations.csv` | List / export | admin |
| PATCH | `/escalations/{id}` | Resolve | admin |
| GET | `/eval/runs` | Evaluation results | admin |
| GET/POST | `/patients` | List / create | front_desk, doctor, admin |
| GET/POST/PATCH | `/appointments` | Schedule | front_desk, doctor, admin |
| POST | `/encounters` | Consult note | doctor |
| POST | `/invoices` | Create from encounter | billing, admin |
| POST | `/invoices/{id}/payments` | Record payment | billing |
| GET | `/workflow-runs?state=proposed` | Approval queue | front_desk, admin |
| POST | `/workflow-runs/{id}/approve` · `/reject` | Approve or reject action | front_desk, admin |

`POST /policy/query` request/response:
```json
{ "question": "Can a nurse reschedule a follow-up?", "role": "nurse", "stream": true }
```
```json
{ "answer": "...", "citations": [{"sectionId":"SEC-12","title":"Rescheduling"}], "escalated": false }
```

## 4. WhatsApp Webhooks 🟡
| Endpoint | Method | Behavior |
|---|---|---|
| `/webhooks/whatsapp` | GET | Verification: echo `hub.challenge` if `hub.verify_token` matches |
| `/webhooks/whatsapp` | POST | Inbound messages and delivery statuses |

- Verify `X-Hub-Signature-256` (HMAC-SHA256, app secret) before processing.
- Respond `200` within 5s; enqueue work.
- Store `provider_msg_id`; dedupe on it (idempotency).
- Outbound: approved template messages only outside the 24-hour window; honor `patients.consent_whatsapp`.

## 5. n8n Workflow Pattern 🟡
```mermaid
flowchart LR
  T[Trigger: schedule or inbound webhook] --> A[Agent drafts action]
  A --> Q[POST /workflow-runs state=proposed]
  Q --> H{Staff approves?}
  H -->|yes| X[Execute: send WhatsApp / update record]
  H -->|no| R[Reject + log]
  X --> W[Write back status + audit_log]
```
- n8n → app: `POST /api/v1/workflow-runs` with header `X-Service-Key`.
- App → n8n: webhook `POST {N8N_URL}/webhook/{workflow}` with `{ runId, action, payload }`.
- Retries: exponential backoff, max 5; dead-letter to `workflow_runs.state = 'failed'`.

## 6. Data Sync Patterns
| Pattern | Use |
|---|---|
| Event-driven webhooks | WhatsApp status, payment confirmation |
| Polling (fallback) | Message status every 60s if webhook missed |
| Idempotency keys | `Idempotency-Key` header on all POSTs |
| Audit | Every state change writes `audit_log` |
| Conflict | Last-write-wins on notes with `updated_at` check; reject stale writes (`409`) |

## 7. Configuration
| Variable | Purpose |
|---|---|
| `OPENAI_API_KEY` | Server-side LLM key |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_KEY` | Data and auth |
| `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN` | Messaging |
| `N8N_URL`, `N8N_SERVICE_KEY` | Workflow bridge |
- Set in Vercel project settings. Never commit.
