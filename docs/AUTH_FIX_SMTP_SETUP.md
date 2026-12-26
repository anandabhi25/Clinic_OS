# Authentication Setup Guide (Clerk + Supabase Third-Party Auth)

Saarthi ClinicOS has migrated from legacy Supabase Email Auth to **Clerk** (`@clerk/nextjs` v7) paired with **Supabase Native Third-Party Auth**. This resolves email-confirmation rate limits, missing password-reset screens, and OAuth setup in one place.

## Why Clerk + Supabase Third-Party Auth?

1. **Reliable transactional auth emails:** Clerk manages sign-up verification codes and one-time password-reset flows out of the box without hitting Supabase's default 3-email/hour SMTP cap.
2. **All sign-in methods built in:** Email + Password, full Password Reset (including set-new-password), Google OAuth, and Phone OTP are toggled directly in the Clerk Dashboard.
3. **No shared JWT secrets:** Supabase verifies Clerk session tokens cryptographically against Clerk's JWKS endpoint via **Third-Party Auth**.

## Step-by-Step Setup (5 Minutes)

### 1. Clerk Dashboard
1. Create an application at [dashboard.clerk.com](https://dashboard.clerk.com).
2. Enable **Email + Password**, **Google OAuth**, and optionally **Phone OTP** under **User & Authentication**.
3. Open **Integrations -> Supabase**, activate the integration, and copy your **Clerk Domain** (e.g. `your-app.clerk.accounts.dev`).
4. Copy `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` from **API Keys**.

### 2. Supabase Dashboard
1. Create a new Supabase project at [supabase.com](https://supabase.com).
2. Open **Authentication -> Sign In / Providers -> Third-Party Auth**, click **Add provider -> Clerk**, and paste your **Clerk Domain**.
3. Open **SQL Editor** and run [`supabase/migrations/202612260001_saarthi_clerk_hardened.sql`](../supabase/migrations/202612260001_saarthi_clerk_hardened.sql).
4. Copy `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from **Project Settings -> API**.

### 3. Vercel / Local Environment Variables
Add these four keys to `.env.local` or **Vercel -> Project Settings -> Environment Variables**:

```env
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_...
CLERK_SECRET_KEY=sk_...
NEXT_PUBLIC_SUPABASE_URL=https://<your-project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

### 4. Verify
1. Visit `/api/health` and confirm `"auth": "clerk"` and `"database": "supabase"`.
2. Sign up at `/sign-up` — your first user provisions an isolated clinic workspace via `bootstrap_my_workspace`.
3. Invite a second staff member under **Doctors -> Team & invitations** and confirm they join your clinic with the assigned role.
