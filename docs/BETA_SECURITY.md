# Beta Security & Patient-Data Readiness

## Current Architecture Boundary

Saarthi ClinicOS is an authenticated staff operations platform. Authentication is handled by **Clerk** (`@clerk/nextjs`) and clinic records are stored in **Supabase PostgreSQL** with **Row Level Security (RLS)** authenticated via Supabase's native **Clerk Third-Party Auth** integration (`auth.jwt() ->> 'sub'`).

Each first-time clinic registrant provisions an isolated clinic workspace; invited staff automatically join the inviting clinic with the role configured by their clinic administrator.

## Required Before Entering Real Patient Data

1. Configure Clerk + Supabase Third-Party Auth per [`supabase/README.md`](../supabase/README.md).
2. Apply the hardened schema migration `supabase/migrations/202612260001_saarthi_clerk_hardened.sql`, then `supabase/migrations/202612280001_invites_and_booking_rules.sql` and `supabase/migrations/202612280002_waitlist.sql`.
3. Confirm in **Supabase -> Database -> Security Advisor** that every table in `public` reports **Row Level Security enabled** with zero anonymous access.
4. Configure `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in Vercel environment settings.
5. Verify tenant isolation and RBAC with two test accounts (an Administrator/Receptionist cannot sign clinical notes; a Receptionist cannot modify `clinic_memberships` or `staff_invitations`).
6. Document the clinic's DPDP Act 2023 consent, retention, correction, and incident-response procedures.

## Data-Handling & Security Controls Implemented

- **Strict tenant isolation:** every clinical table enforces `public.is_clinic_member(clinic_id)` via Postgres RLS.
- **Role-Based Access Control (SQL + domain + UI):**
  - `is_clinic_admin()` strictly guards `clinic_memberships`, `staff_invitations`, `clinics`, `clinic_settings`, and `audit_log` reads (preventing receptionist privilege escalation).
  - `is_clinic_doctor()` strictly guards `consultation_notes` transitions to `APPROVED_LOCKED`.
  - `can_manage_clinic_ops()` allows Administrators and Receptionists to manage doctor schedules and booking approvals.
- **Immutable signed EHR notes:** `notes_draft_update` allows doctors to sign saved `DRAFT` notes (`DRAFT` -> `APPROVED_LOCKED`) with a SHA-256 `content_hash`, `signed_by`, and `approved_at`, while blocking any subsequent `UPDATE` or `DELETE` on locked notes.
- **Transactional clash protection:** `create_booking_checked(...)` uses `pg_advisory_xact_lock` + idempotency keys to reject `ON_LEAVE` doctors and overlapping slots.
- **Strict sandbox separation:** when Supabase is configured, synthetic demo data is never mixed into real clinics; every failed write surfaces explicitly.
- **Zero anonymous exposure:** `revoke all on all tables in schema public from anon`.

## Still Staged Before Wider Production Launch

- Live WhatsApp Cloud API / SMS DLT credentials and webhook signature verification.
- Live Indian telephony (Exotel), ASR (Deepgram), and Daily telehealth recording deletion workers.
- MFA enforcement in Clerk for Administrator and Doctor roles.
- Formal automated backups + tested restore drill, Sentry error reporting, and signed DPAs with vendors.
