# Beta security and patient-data readiness

## Current boundary

Saarthi ClinicOS is an authenticated staff product. Patients do not receive
accounts in this phase. Each first-time beta registrant receives a separate
clinic workspace; Row Level Security limits records to members of that clinic.

## Required before real patient entry

1. Apply `supabase/migrations/202607240001_saarthi_beta.sql`.
2. Confirm every table reports Row Level Security enabled.
3. Run Supabase Security Advisor and resolve actionable findings.
4. Test isolation with two synthetic clinic accounts.
5. Document the clinic's consent, retention, correction and incident-response
   process.
6. Restrict beta invitations operationally even though public sign-up is open.

## Data handling implemented

- The browser uses only a publishable Supabase key.
- Sensitive tables reject anonymous access.
- Authenticated reads are scoped through clinic membership.
- Patient and clinical-note writes record the authenticated creator.
- Consultation notes are explicitly approved before their locked state is saved.
- The data model includes an append-only audit-event table for future workflows.

## Known beta limitations

- Google login is inactive until Google credentials are configured in Supabase.
- Mobile OTP is inactive until a supported SMS provider is configured.
- Voice, video, Google Calendar and WhatsApp adapters remain sandbox/demo
  interfaces.
- The UI does not yet include staff invitation approval, MFA enforcement,
  amendment workflows, data export/deletion or production monitoring.
- The visual “EHR lock” is an application state; production immutability requires
  a database RPC and amendment ledger.

## Production hardening gate

Before a wider rollout, add administrator-approved staff invitations, role
verification, MFA for privileged users, database backups, field-level encryption
where risk analysis requires it, short-lived media storage with verified
deletion, structured audit review, rate limits and an executed data-processing
agreement with every provider.
