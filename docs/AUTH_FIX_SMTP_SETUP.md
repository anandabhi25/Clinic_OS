# Fixing sign-in: email confirmation & SMTP (Supabase Dashboard steps)

**Important:** This part cannot be fixed by editing code or redeploying a zip. It
lives in your Supabase project's dashboard, which only you can access (I have no
credentials for it, and this environment can't reach `supabase.com`). Do one of
the two options below — Option A is fastest for beta testing, Option B is what
you need before real patient data.

Project: `lonrewrntcyuvnmyhunn` → https://supabase.com/dashboard/project/lonrewrntcyuvnmyhunn

## Why login is failing today

1. Someone signs up → `supabase.auth.signUp()` succeeds, but **"Confirm email"
   is ON**, so Supabase does not return a session — it just queues a
   confirmation email.
2. Supabase's **built-in/default email sender is rate-limited (a few emails per
   hour) and frequently lands in spam or never arrives**, especially for
   non-Gmail/Indian domains.
3. The user never confirms → every later sign-in attempt fails with
   `Email not confirmed`.

The app code was already correct — this was a dashboard configuration gap. I've
also shipped a code fix in this zip: sign-in now detects the "email not
confirmed" case and shows a **Resend confirmation email** button instead of a
dead-end error.

## Option A — Turn off email confirmation (fastest, for beta only)

1. Dashboard → **Authentication → Sign In / Providers → Email**.
2. Turn **"Confirm email" OFF**.
3. Save. New sign-ups now get a session immediately — no email step at all.
4. For any beta accounts already stuck unconfirmed, go to **Authentication →
   Users**, open the user, and click **Confirm email** manually (or delete and
   let them re-sign-up).

Downside: anyone can sign up with any email, unverified. Fine for a closed
beta, not for production.

## Option B — Connect real SMTP (recommended before real patients)

1. Create a free sender account at **Resend** (resend.com) or **Postmark**.
   Verify a sending domain (or use their shared test domain while piloting).
2. Get the SMTP credentials (host, port 587, username, password/API key).
3. Dashboard → **Project Settings → Authentication → SMTP Settings**.
4. Enable **"Enable Custom SMTP"** and fill in:
   - Sender email: e.g. `no-reply@yourclinic.app`
   - Sender name: `Saarthi ClinicOS`
   - Host / Port / Username / Password from your provider
5. Save, then use the **"Send test email"** button to confirm delivery.
6. Keep "Confirm email" ON — it will now actually work.

## Also required either way: allow-list the redirect URL

Dashboard → **Authentication → URL Configuration**:

- **Site URL:** `https://saarthi-clinicos-source.vercel.app`
- **Redirect URLs:** add `https://saarthi-clinicos-source.vercel.app/*`

If this is missing, confirmation links and password-reset links will fail even
with SMTP working.

## Verify

1. Redeploy this zip to Vercel (it includes the resend-confirmation UI fix).
2. Sign up with a fresh email on the live site.
3. Option A: you should land straight in the app. Option B: check the inbox,
   click confirm, then sign in.
4. If sign-in shows "email not confirmed," click **Resend confirmation email**
   on the error banner — no need to re-fill the sign-up form.
