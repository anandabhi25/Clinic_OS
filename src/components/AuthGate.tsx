"use client";

import type { Session, User } from "@supabase/supabase-js";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { authProviderAvailability, supabase } from "@/src/lib/supabase";

type AuthContextValue = {
  session: Session | null;
  user: User;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthGate");
  return value;
}

type Mode = "sign-in" | "sign-up" | "phone";

function StethoscopeMotion() {
  return (
    <div className="stethoscope-motion" aria-hidden="true">
      <div className="scope-ear left" />
      <div className="scope-ear right" />
      <div className="scope-tube" />
      <div className="scope-chest"><i /></div>
      <div className="scope-pulse">
        <span />
        <span />
        <span />
      </div>
    </div>
  );
}

function AuthScreen() {
  const [mode, setMode] = useState<Mode>("sign-in");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [phoneStep, setPhoneStep] = useState<"number" | "code">("number");
  const [phone, setPhone] = useState("");
  const [unconfirmedEmail, setUnconfirmedEmail] = useState("");
  const [resendState, setResendState] = useState<"idle" | "sending" | "sent">("idle");

  function resetFeedback() {
    setMessage("");
    setError("");
  }

  async function handleEmail(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    resetFeedback();
    setLoading(true);
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");

    if (mode === "sign-up") {
      const fullName = String(form.get("fullName") ?? "").trim();
      const clinicName = String(form.get("clinicName") ?? "").trim();
      const requestedRole = String(form.get("role") ?? "ADMINISTRATOR");
      const { data, error: authError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/`,
          data: {
            full_name: fullName,
            clinic_name: clinicName,
            requested_role: requestedRole,
          },
        },
      });

      if (authError) setError(authError.message);
      else if (!data.session) {
        setMessage("Check your email to confirm the account, then return here to sign in.");
      }
    } else {
      setUnconfirmedEmail("");
      setResendState("idle");
      const { error: authError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (authError) {
        if (authError.message.toLowerCase().includes("email not confirmed")) {
          setError(
            "This account's email isn't confirmed yet. Check your inbox (and spam folder) for the confirmation link, or resend it below.",
          );
          setUnconfirmedEmail(email);
        } else {
          setError(authError.message);
        }
      }
    }
    setLoading(false);
  }

  async function resendConfirmation() {
    if (!unconfirmedEmail) return;
    setResendState("sending");
    const { error: authError } = await supabase.auth.resend({
      type: "signup",
      email: unconfirmedEmail,
      options: { emailRedirectTo: `${window.location.origin}/` },
    });
    if (authError) {
      setError(authError.message);
      setResendState("idle");
    } else {
      setResendState("sent");
      setMessage("Confirmation email resent. Check your inbox and spam folder.");
    }
  }

  async function handleGoogle() {
    resetFeedback();
    if (!authProviderAvailability.google) {
      setError(
        "Google login is ready in the app but is not enabled in Supabase yet. Add Google credentials in Authentication → Providers.",
      );
      return;
    }
    setLoading(true);
    const { error: authError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin },
    });
    if (authError) {
      setError(authError.message);
      setLoading(false);
    }
  }

  async function requestPhoneOtp(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    resetFeedback();
    if (!authProviderAvailability.phone) {
      setError(
        "Mobile OTP needs an SMS provider. The flow is implemented and will activate after Supabase Phone Auth is configured.",
      );
      return;
    }
    setLoading(true);
    const form = new FormData(event.currentTarget);
    const submittedPhone = String(form.get("phone") ?? "").trim();
    const { error: authError } = await supabase.auth.signInWithOtp({
      phone: submittedPhone,
    });
    if (authError) setError(authError.message);
    else {
      setPhone(submittedPhone);
      setPhoneStep("code");
      setMessage("Enter the six-digit code sent to your mobile.");
    }
    setLoading(false);
  }

  async function verifyPhoneOtp(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    resetFeedback();
    setLoading(true);
    const form = new FormData(event.currentTarget);
    const token = String(form.get("otp") ?? "").trim();
    const { error: authError } = await supabase.auth.verifyOtp({
      phone,
      token,
      type: "sms",
    });
    if (authError) setError(authError.message);
    setLoading(false);
  }

  async function sendPasswordReset() {
    resetFeedback();
    const emailInput = document.querySelector<HTMLInputElement>(
      'input[name="email"]',
    );
    if (!emailInput?.value) {
      setError("Enter your email address first.");
      return;
    }
    setLoading(true);
    const { error: authError } = await supabase.auth.resetPasswordForEmail(
      emailInput.value,
      { redirectTo: window.location.origin },
    );
    if (authError) setError(authError.message);
    else setMessage("Password reset instructions have been sent.");
    setLoading(false);
  }

  return (
    <main className="auth-shell">
      <section className="auth-story">
        <div className="auth-story-nav">
          <div className="auth-brand">
            <span className="auth-brand-mark"><i /></span>
            <span><strong>Saarthi</strong><small>CLINIC OS</small></span>
          </div>
          <span className="beta-chip">BETA · INDIA</span>
        </div>
        <div className="auth-story-copy">
          <p className="auth-kicker">ONE CONTROLLED CARE FLOW</p>
          <h1>Your clinic, orchestrated with calm precision.</h1>
          <p>
            Bilingual calls, staff-approved bookings, consultation notes and
            follow-ups—kept together without taking control away from your team.
          </p>
          <div className="auth-proof">
            <span><i>✓</i>Human-approved AI actions</span>
            <span><i>✓</i>Role-aware medical workspace</span>
            <span><i>✓</i>Encrypted Supabase foundation</span>
          </div>
        </div>
        <StethoscopeMotion />
        <div className="auth-glass-card">
          <div><span className="live-dot" /><small>Clinic operations</small></div>
          <strong>42 visits coordinated today</strong>
          <div className="mini-bars">{[31, 56, 45, 78, 62, 91, 74].map((value) => <i key={value} style={{ height: `${value}%` }} />)}</div>
        </div>
      </section>

      <section className="auth-panel">
        <div className="auth-form-wrap">
          <div className="auth-mobile-brand">
            <div className="auth-brand">
              <span className="auth-brand-mark"><i /></span>
              <span><strong>Saarthi</strong><small>CLINIC OS</small></span>
            </div>
          </div>
          <p className="auth-kicker">{mode === "sign-up" ? "START YOUR BETA WORKSPACE" : mode === "phone" ? "MOBILE ACCESS" : "WELCOME BACK"}</p>
          <h2>{mode === "sign-up" ? "Create your clinic account" : mode === "phone" ? "Sign in with mobile" : "Sign in to your workspace"}</h2>
          <p className="auth-intro">
            {mode === "sign-up"
              ? "Anyone can join the beta. Your first account creates a new clinic workspace."
              : "Protected access for clinic administrators and medical staff."}
          </p>

          {mode !== "phone" && (
            <>
              <button className="oauth-button" type="button" onClick={handleGoogle} disabled={loading}>
                <span className="google-g">G</span>
                Continue with Google
                {!authProviderAvailability.google && <small>Setup needed</small>}
              </button>
              <div className="auth-divider"><span>or continue with email</span></div>
              <form className="auth-form" onSubmit={handleEmail}>
                {mode === "sign-up" && (
                  <div className="auth-two-col">
                    <label><span>Full name</span><input name="fullName" required autoComplete="name" placeholder="Dr Anjali Shah" /></label>
                    <label><span>Clinic name</span><input name="clinicName" required autoComplete="organization" placeholder="Saarthi Clinic" /></label>
                  </div>
                )}
                {mode === "sign-up" && (
                  <label>
                    <span>Your role</span>
                    <select name="role" defaultValue="ADMINISTRATOR">
                      <option value="ADMINISTRATOR">Clinic administrator</option>
                      <option value="RECEPTIONIST">Receptionist</option>
                      <option value="DOCTOR">Doctor</option>
                      <option value="FOLLOWUP_STAFF">Follow-up staff</option>
                    </select>
                  </label>
                )}
                <label><span>Email address</span><input name="email" type="email" required autoComplete="email" placeholder="you@clinic.com" /></label>
                <label>
                  <span>Password</span>
                  <input name="password" type="password" required minLength={8} autoComplete={mode === "sign-up" ? "new-password" : "current-password"} placeholder="Minimum 8 characters" />
                </label>
                {mode === "sign-in" && <button className="forgot-button" type="button" onClick={sendPasswordReset}>Forgot password?</button>}
                <button className="auth-submit" disabled={loading}>{loading ? "Please wait…" : mode === "sign-up" ? "Create beta workspace" : "Sign in securely"}<span>→</span></button>
              </form>
              <button className="phone-option" type="button" onClick={() => { resetFeedback(); setMode("phone"); }}>
                <span>◉</span>Continue with mobile number<small>Provider setup needed</small>
              </button>
            </>
          )}

          {mode === "phone" && (
            <form className="auth-form phone-form" onSubmit={phoneStep === "number" ? requestPhoneOtp : verifyPhoneOtp}>
              {phoneStep === "number" ? (
                <label><span>Indian mobile number</span><input name="phone" type="tel" required placeholder="+91 98765 43210" autoComplete="tel" /></label>
              ) : (
                <label><span>Six-digit verification code</span><input name="otp" inputMode="numeric" pattern="[0-9]{6}" required placeholder="000000" autoComplete="one-time-code" /></label>
              )}
              <button className="auth-submit" disabled={loading || !authProviderAvailability.phone}>
                {phoneStep === "number" ? "Send secure code" : "Verify and continue"}<span>→</span>
              </button>
              <div className="setup-notice"><i>!</i><p><strong>Mobile OTP is staged</strong><br />Connect an approved SMS provider in Supabase to activate delivery.</p></div>
              <button className="back-to-email" type="button" onClick={() => { resetFeedback(); setMode("sign-in"); }}>← Use email instead</button>
            </form>
          )}

          {error && (
            <div className="auth-feedback error" role="alert">
              {error}
              {unconfirmedEmail && (
                <button
                  type="button"
                  className="resend-link"
                  onClick={resendConfirmation}
                  disabled={resendState === "sending" || resendState === "sent"}
                >
                  {resendState === "sending"
                    ? "Sending…"
                    : resendState === "sent"
                      ? "Sent ✓"
                      : "Resend confirmation email"}
                </button>
              )}
            </div>
          )}
          {message && <div className="auth-feedback success" role="status">{message}</div>}

          {mode !== "phone" && (
            <p className="auth-switch">
              {mode === "sign-in" ? "New to Saarthi?" : "Already have an account?"}
              <button type="button" onClick={() => { resetFeedback(); setMode(mode === "sign-in" ? "sign-up" : "sign-in"); }}>
                {mode === "sign-in" ? "Create a beta account" : "Sign in"}
              </button>
            </p>
          )}
          <p className="auth-terms">By continuing, you agree to the beta acceptable-use and patient-data responsibilities.</p>
        </div>
      </section>
    </main>
  );
}

export function AuthGate({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setLoading(false);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const value = useMemo<AuthContextValue | null>(
    () =>
      session
        ? {
            session,
            user: session.user,
            signOut: async () => {
              await supabase.auth.signOut();
            },
          }
        : null,
    [session],
  );

  if (loading) {
    return (
      <main className="auth-loading" role="status">
        <span className="auth-brand-mark"><i /></span>
        <strong>Preparing your secure workspace</strong>
      </main>
    );
  }

  if (!session || !value) return <AuthScreen />;
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
