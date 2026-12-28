import Link from "next/link";
import { SignIn } from "@clerk/nextjs";
import { isClerkClientConfigured } from "@/src/lib/clerk-config";

export default function SignInPage() {
  return (
    <main className="auth-shell">
      <section className="auth-story">
        <div className="auth-story-nav">
          <div className="auth-brand">
            <span className="auth-brand-mark"><i /></span>
            <span><strong>Saarthi</strong><small>CLINIC OS</small></span>
          </div>
          <span className="beta-chip">CLERK AUTH · INDIA</span>
        </div>
        <div className="auth-story-copy">
          <p className="auth-kicker">ONE CONTROLLED CARE FLOW</p>
          <h1>Your clinic, orchestrated with calm precision.</h1>
          <p>
            Staff-approved bookings, clash-checked shared calendar, doctor-signed
            consultation notes, and trackable follow-ups.
          </p>
          <div className="auth-proof">
            <span><i>✓</i>Clerk sign-in, Google OAuth & password reset</span>
            <span><i>✓</i>Role-aware medical workspace (RBAC)</span>
            <span><i>✓</i>Supabase Row Level Security isolation</span>
          </div>
        </div>
      </section>

      <section className="auth-panel">
        <div className="auth-form-wrap">
          {isClerkClientConfigured ? (
            <SignIn path="/sign-in" routing="path" signUpUrl="/sign-up" />
          ) : (
            <div className="setup-notice">
              <i>!</i>
              <p>
                <strong>Clerk keys are not configured yet</strong>
                <br />
                Add <code>NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY</code> and{" "}
                <code>CLERK_SECRET_KEY</code> to activate live sign-in, or{" "}
                <Link href="/app">return to the workspace Preview Sandbox</Link>.
              </p>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
