# Supabase beta setup

The application is already connected to:

`https://lonrewrntcyuvnmyhunn.supabase.co`

## Required one-time database action

1. Open the Supabase project.
2. Open **SQL Editor**.
3. Create a new query.
4. Paste and run `migrations/202607240001_saarthi_beta.sql`.
5. Open **Database → Security Advisor** and review the result.

The migration creates clinic workspaces, staff profiles, memberships, doctors,
patients, bookings, approved consultation notes, follow-up tasks and audit
events. Row Level Security is enabled on every exposed table.

## Authentication provider status

Verified against the project on 24 July 2026:

- Email/password: enabled
- Open sign-up: enabled
- Email confirmation: enabled
- Google OAuth: not yet enabled
- Phone Auth: not yet enabled

### Google

In **Authentication → Providers → Google**, add a Google OAuth client ID and
secret. Add the localhost and public beta callback URLs shown by Supabase to the
Google OAuth client.

### Mobile OTP

Supabase requires an SMS provider. The application includes the phone-number and
OTP screens, but keeps submission disabled until a provider is configured.
For an Indian beta, validate DLT requirements and compare Textlocal, Twilio,
Vonage or an approved Send SMS Hook provider before enabling live delivery.

## Security rules

- Never put a Supabase secret/service-role key in browser code.
- Keep the publishable key paired with RLS.
- Use synthetic test patients until the migration and Security Advisor review
  are complete.
- Real patient data requires clinic-approved consent, retention, backup and
  incident-response procedures.
