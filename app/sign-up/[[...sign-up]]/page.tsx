import Link from "next/link";
import { SignUp } from "@clerk/nextjs";
import { isClerkClientConfigured } from "@/src/lib/clerk-config";

export default function SignUpPage() {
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
          <p className="auth-kicker">START YOUR CLINIC WORKSPACE</p>
          <h1>Provision an isolated clinic workspace in minutes.</h1>
          <p>
            Invited staff automatically join their clinic with the role set by
            their clinic administrator.
          </p>
          <div className="auth-proof">
            <span><i>✓</i>Strict tenant isolation via Supabase RLS</span>
            <span><i>✓</i>Doctor-only clinical signature enforcement</span>
            <span><i>✓</i>Immutable audit trail on every approval</span>
          </div>
        </div>
      </section>

      <section className="auth-panel">
        <div className="auth-form-wrap">
          {isClerkClientConfigured ? (
            <SignUp path="/sign-up" routing="path" signInUrl="/sign-in" />
          ) : (
            <div className="setup-notice">
              <i>!</i>
              <p>
                <strong>Clerk keys are not configured yet</strong>
                <br />
                Add <code>NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY</code> and{" "}
                <code>CLERK_SECRET_KEY</code> to activate live sign-up, or{" "}
                <Link href="/app">return to the workspace Preview Sandbox</Link>.
              </p>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
