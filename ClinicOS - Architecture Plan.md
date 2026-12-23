# ClinicOS - Architecture Plan

**Legend:** ✅ Implemented · ❓ Inferred from UI, verify against source · 🟡 Planned

## 1. Scope
- Current: single-page, client-side Policy & Compliance RAG assistant.
- Target: multi-tenant clinic platform (EMR, scheduling, billing, WhatsApp automation).

## 2. System Context (Current)
```mermaid
flowchart LR
  S[Clinic staff browser] --> UI[index.html: UI, state, retrieval]
  UI -->|Offline mode| P[(Local synthetic policy text)]
  UI -->|Live mode, user key| O[OpenAI API]
  UI --> L[Escalation log -> CSV download]
  GH[GitHub main] --> V[Vercel static hosting] --> S
```

## 3. Runtime Modes
| Mode | Trigger | Retrieval/Answer | Cost |
|---|---|---|---|
| Hosted Demo (offline) ✅ | Default | Local policy text, deterministic | $0 |
| Live ✅ | API key entered + live streaming enabled | Retrieved sections sent to LLM, streamed response | User's OpenAI usage |

- Key is used only for enabled live requests (per UI copy).

## 4. Frontend & State Flow ❓
**UI regions:** sidebar (role, key, streaming toggle, counters, CSV), top bar (Settings, mode pill), tab bar (Policy Q&A, Flashcards, Evaluation Dashboard), chat panel (presets, input, Send, role filter, Clear Chat).

**Logical state:**
| Key | Type | Notes |
|---|---|---|
| `role` | enum | `all`, `nurse`, `front_desk`, `medical_assistant` |
| `apiKey` | string | Memory only; never persisted (requirement) |
| `liveStreaming` | boolean | Enables live mode |
| `messages[]` | ChatMessage | Cleared by Clear Chat |
| `escalations[]` | EscalationEntry | Drives both counters and CSV |
| `activeTab` | enum | `qa`, `flashcards`, `eval` |

```mermaid
sequenceDiagram
  participant U as Staff
  participant UI as UI
  participant R as Retriever
  participant L as LLM (live only)
  participant G as Guardrail
  U->>UI: Ask question (typed or preset)
  UI->>R: query + role filter
  R-->>UI: top policy sections
  alt Offline
    UI->>UI: compose answer from section text
  else Live
    UI->>L: prompt + sections (stream)
    L-->>UI: tokens
  end
  UI->>G: check scope, PHI, confidence
  alt Out of scope / low confidence
    G-->>UI: escalate
    UI->>UI: log entry, increment counters
  end
  UI-->>U: answer + citations (+ escalation notice)
```

## 5. Data Schema

### 5.1 Implemented (client-side, in-memory) ❓
```ts
PolicySection { id, doc, title, text, roles: Role[] }
Citation      { sectionId, title, excerpt }
ChatMessage   { id, role: 'user'|'assistant', text, citations: Citation[], mode: 'offline'|'live', ts }
EscalationEntry { id, ts, role, question, reason, status: 'open'|'resolved' }
Flashcard     { id, sectionId, prompt, answer, roles: Role[] }
EvalCase      { id, question, expectedSectionIds[], result?, score? }
```
- CSV export = `EscalationEntry` columns.

### 5.2 Planned platform schema (Postgres / Supabase) 🟡
```sql
create table clinics (id uuid primary key, name text, timezone text, created_at timestamptz default now());
create table staff_users (id uuid primary key, clinic_id uuid references clinics, role text check (role in ('admin','doctor','nurse','front_desk','medical_assistant','billing')), name text, phone text);
create table patients (id uuid primary key, clinic_id uuid references clinics, full_name text, dob date, sex text, phone text, language text, consent_whatsapp boolean default false, created_at timestamptz default now());
create table appointments (id uuid primary key, clinic_id uuid references clinics, patient_id uuid references patients, provider_id uuid references staff_users, starts_at timestamptz, status text check (status in ('booked','confirmed','completed','no_show','cancelled')), specialty text, source text);
create table encounters (id uuid primary key, clinic_id uuid, patient_id uuid, appointment_id uuid references appointments, provider_id uuid, notes jsonb, followup_due date, created_at timestamptz default now());
create table invoices (id uuid primary key, clinic_id uuid, patient_id uuid, encounter_id uuid references encounters, total_paise bigint, status text check (status in ('draft','issued','paid','void')), issued_at timestamptz);
create table invoice_items (id uuid primary key, invoice_id uuid references invoices, description text, qty int, unit_paise bigint);
create table payments (id uuid primary key, invoice_id uuid references invoices, method text, amount_paise bigint, paid_at timestamptz);
create table messages (id uuid primary key, clinic_id uuid, patient_id uuid, channel text default 'whatsapp', direction text, template text, status text, provider_msg_id text, created_at timestamptz default now());
create table workflow_runs (id uuid primary key, clinic_id uuid, workflow text, trigger_ref uuid, state text check (state in ('proposed','approved','rejected','executed','failed')), approved_by uuid, payload jsonb, created_at timestamptz default now());
create table audit_log (id bigserial primary key, clinic_id uuid, actor_id uuid, action text, entity text, entity_id uuid, ts timestamptz default now());
```
- Row-level security on `clinic_id` for every table; role checks via `staff_users.role`.

## 6. Security Baseline
- ✅ Synthetic data only; PHI warning shown in chat.
- 🟡 Move LLM calls behind a server-side proxy; no browser-held keys.
- 🟡 CSP and security headers via `vercel.json`.
- 🟡 Encryption at rest, RLS, immutable audit log for platform phase.

## 7. Deployment Pipeline (Vercel)
```mermaid
flowchart LR
  A[Feature branch / PR] -->|push| B[Vercel preview build]
  B -->|checks pass| C[Merge to main]
  C --> D[Vercel production deploy]
  D --> E[clinic-os-amber.vercel.app]
```
- ✅ Static deploy, no build step; PRs merged with passing checks (e.g. `anandabhi25-ragbot-assistant`).
- Production branch: `main`. Rollback: promote previous deployment in Vercel.
- 🟡 Env vars (`OPENAI_API_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`) via Vercel project settings once serverless functions exist.

## 8. Open Verification Items
- Retrieval method and policy corpus structure inside `index.html`.
- Contents of `Saarthi-ClinicOS-Update.zip`.
- Differences between `index.html` and `index-69af….html`.
