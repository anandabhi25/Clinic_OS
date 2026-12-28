# Saarthi ClinicOS

> [!IMPORTANT]
> **This project has moved to [clinicosind/Clinic_OS](https://github.com/clinicosind/Clinic_OS).** All new code goes there. This repository is the older copy, kept as it was on 28 December 2026 for reference. Please open issues and pull requests in the new repository.

> Bilingual, human-controlled clinic operations platform for dermatology and orthopaedics clinics in India — plus an embedded Policy & Compliance RAG Assistant.

## What is in this repository

1. **Saarthi ClinicOS Web App (`app/`, `src/`)** — Next.js App Router application covering:
   - Command centre with live clinic metrics, patient flow, and alerts
   - Staff-approved booking workflow (`Approvals`) with conflict detection
   - Shared clinic calendar (`Clinic calendar`) with doctor lanes and Today / Tomorrow / Week views
   - Consultation review (`Consultations`) with editable drafts, doctor sign & lock, and follow-up generation
   - Patient records (`Patients`) with search, registration, and longitudinal timelines
   - Follow-up engine (`Follow-ups`) with task management and automation rules
   - Doctor & team management (`Doctors`) with shifts, leave handling, and staff invitations
   - Bilingual English / Hindi UI (`EN` / `हि`)
2. **Policy & Compliance Assistant (`public/policy-assistant.html`)** — Standalone offline-capable RAG handbook assistant preserved at `/policy-assistant.html`.
3. **Database & Migrations (`supabase/migrations/`, `database/`)** — PostgreSQL schema with Row Level Security (RLS) and audit logging.

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend & API | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4 |
| Authentication | Clerk (`@clerk/nextjs`) with Email, Password Reset, Google OAuth & Mobile OTP |
| Backend / DB | Supabase (PostgreSQL + Row Level Security via Clerk Third-Party Auth) |
| External Adapters | Provider-neutral interfaces in `src/integrations/` (Calendar, WhatsApp, SMS fallback, Voice, Video, Clinical AI) |
| Hosting | Vercel (`vercel.json` -> native Next.js build) |

## Local Setup

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000` for the landing page, `/app` for the clinic workspace (and `/policy-assistant.html` for the standalone policy handbook assistant).

- **Without keys configured:** the app boots cleanly in an explicit **Preview Sandbox Mode** so you can inspect and test all workflows without mixing fake data into a real database.
- **With Clerk + Supabase keys configured:** real Clerk authentication and Supabase RLS-protected persistence activate automatically. See `supabase/README.md` for one-time setup.

## Validation

```bash
npm run check   # typecheck + lint + tests + production build
```

Individual commands:

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

## Documentation Index

| Document | Purpose |
|---|---|
| [docs/PRD.md](./docs/PRD.md) | Product requirements, booking & clinical-note rules, release gates |
| [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) | End-to-end technical design |
| [docs/API_AND_EVENTS.md](./docs/API_AND_EVENTS.md) | API contracts, state transitions, idempotency, event envelope |
| [docs/BETA_SECURITY.md](./docs/BETA_SECURITY.md) | Security boundary and beta readiness checklist |
| [docs/EXECUTION_PLAN.md](./docs/EXECUTION_PLAN.md) | Delivery phases and test plan |
| [supabase/README.md](./supabase/README.md) | Supabase + Clerk setup and migration instructions |
| [ClinicOS - Architecture Plan.md](./ClinicOS%20-%20Architecture%20Plan.md) | Policy assistant & platform roadmap |
| [ClinicOS - Enterprise Dashboard.md](./ClinicOS%20-%20Enterprise%20Dashboard.md) | Dashboard layout, roles, and KPI definitions |
| [Integration & API Guide.md](./Integration%20%26%20API%20Guide.md) | Provider integration contracts and webhooks |
| [ClientRequirements.md](./ClientRequirements.md) | Functional and non-functional requirements |

## Safety Boundary

Saarthi drafts and routes administrative and clinical workflows. It does not independently diagnose, prescribe, sign clinical notes, or handle medical emergencies. All patient-facing bookings and clinical notes require explicit staff/doctor approval.
