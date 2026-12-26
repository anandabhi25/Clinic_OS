"use client";

import {
  SignIn,
  SignUp,
  useAuth as useClerkAuth,
  useClerk,
  useSession,
  useUser,
} from "@clerk/nextjs";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import {
  clerkJwtTemplateName,
  isClerkClientConfigured,
} from "@/src/lib/clerk-config";
import { ALL_STAFF_ROLES, formatRoleLabel } from "@/src/lib/domain/permissions";
import { isSupabaseConfigured } from "@/src/lib/supabase";
import type { StaffRole } from "@/src/lib/types";

export type AppUser = {
  id: string;
  fullName: string;
  email: string;
  requestedRole: StaffRole;
  clinicName: string;
};

export type AppAuthContextValue = {
  mode: "clerk" | "sandbox";
  user: AppUser;
  getSupabaseToken: () => Promise<string | null>;
  signOut: () => Promise<void>;
  switchSandboxRole?: (role: StaffRole) => void;
};

const AuthContext = createContext<AppAuthContextValue | null>(null);

export function useAuth(): AppAuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthGate");
  return value;
}

const SANDBOX_SESSION_KEY = "saarthi.sandbox.session.v1";
const sandboxListeners = new Set<() => void>();
let cachedRawSession: string | null | undefined = undefined;
let cachedParsedSession: AppUser | null = null;

function subscribeSandboxSession(listener: () => void) {
  sandboxListeners.add(listener);
  return () => {
    sandboxListeners.delete(listener);
  };
}

function getSandboxSessionSnapshot(): AppUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(SANDBOX_SESSION_KEY);
    if (raw === cachedRawSession) return cachedParsedSession;
    cachedRawSession = raw;
    if (!raw) {
      cachedParsedSession = null;
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<AppUser>;
    if (!parsed.id || !parsed.fullName || !parsed.requestedRole) {
      cachedParsedSession = null;
      return null;
    }
    cachedParsedSession = {
      id: String(parsed.id),
      fullName: String(parsed.fullName),
      email: String(parsed.email ?? "sandbox@saarthi.clinic"),
      requestedRole: ALL_STAFF_ROLES.includes(parsed.requestedRole)
        ? parsed.requestedRole
        : "ADMINISTRATOR",
      clinicName: String(parsed.clinicName ?? "Saarthi Clinic"),
    };
    return cachedParsedSession;
  } catch {
    return null;
  }
}

function getServerSandboxSnapshot(): AppUser | null {
  return null;
}

function writeSandboxSession(next: AppUser | null) {
  try {
    if (!next) {
      window.sessionStorage.removeItem(SANDBOX_SESSION_KEY);
    } else {
      window.sessionStorage.setItem(SANDBOX_SESSION_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore storage unavailability
  }
  cachedRawSession = undefined;
  sandboxListeners.forEach((listener) => listener());
}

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

function AuthStoryShell({ badge }: { badge: string }) {
  return (
    <section className="auth-story">
      <div className="auth-story-nav">
        <div className="auth-brand">
          <span className="auth-brand-mark"><i /></span>
          <span><strong>Saarthi</strong><small>CLINIC OS</small></span>
        </div>
        <span className="beta-chip">{badge}</span>
      </div>
      <div className="auth-story-copy">
        <p className="auth-kicker">ONE CONTROLLED CARE FLOW</p>
        <h1>Your clinic, orchestrated with calm precision.</h1>
        <p>
          Staff-approved bookings, clash-checked shared calendar, doctor-signed
          consultation notes, and trackable patient follow-ups—kept together
          without taking control away from your team.
        </p>
        <div className="auth-proof">
          <span><i>✓</i>Clerk authentication (Email, Google, Reset & OTP)</span>
          <span><i>✓</i>Strict role-aware access (Admin, Doctor, Reception, Follow-up)</span>
          <span><i>✓</i>Supabase Row Level Security tenant isolation</span>
        </div>
      </div>
      <StethoscopeMotion />
      <div className="auth-glass-card">
        <div><span className="live-dot" /><small>Clinical safety boundary</small></div>
        <strong>Every booking & clinical note requires human sign-off</strong>
      </div>
    </section>
  );
}

function ClerkAuthGate({ children }: { children: React.ReactNode }) {
  const { isLoaded, isSignedIn } = useClerkAuth();
  const { user } = useUser();
  const { session } = useSession();
  const { signOut: clerkSignOut } = useClerk();
  const [authTab, setAuthTab] = useState<"sign-in" | "sign-up">("sign-in");

  const getSupabaseToken = useCallback(async () => {
    if (!session) return null;
    try {
      if (clerkJwtTemplateName) {
        return (await session.getToken({ template: clerkJwtTemplateName })) ?? null;
      }
      return (await session.getToken()) ?? null;
    } catch {
      return null;
    }
  }, [session]);

  const signOut = useCallback(async () => {
    await clerkSignOut();
  }, [clerkSignOut]);

  const value = useMemo<AppAuthContextValue | null>(() => {
    if (!isSignedIn || !user) return null;
    const rawRole = String(user.publicMetadata?.role ?? user.unsafeMetadata?.requestedRole ?? "ADMINISTRATOR");
    const requestedRole: StaffRole = ALL_STAFF_ROLES.includes(rawRole as StaffRole)
      ? (rawRole as StaffRole)
      : "ADMINISTRATOR";
    return {
      mode: "clerk",
      user: {
        id: user.id,
        fullName:
          user.fullName ||
          user.firstName ||
          user.primaryEmailAddress?.emailAddress?.split("@")[0] ||
          "Clinic staff",
        email: user.primaryEmailAddress?.emailAddress ?? "",
        requestedRole,
        clinicName: String(user.unsafeMetadata?.clinicName ?? "Saarthi Clinic"),
      },
      getSupabaseToken,
      signOut,
    };
  }, [getSupabaseToken, isSignedIn, signOut, user]);

  if (!isLoaded) {
    return (
      <main className="auth-loading" role="status">
        <span className="auth-brand-mark"><i /></span>
        <strong>Preparing your secure workspace</strong>
      </main>
    );
  }

  if (!value) {
    return (
      <main className="auth-shell">
        <AuthStoryShell badge="CLERK LIVE · INDIA" />
        <section className="auth-panel">
          <div className="auth-form-wrap">
            <div className="auth-mobile-brand">
              <div className="auth-brand">
                <span className="auth-brand-mark"><i /></span>
                <span><strong>Saarthi</strong><small>CLINIC OS</small></span>
              </div>
            </div>
            <div className="segmented compact" role="tablist" aria-label="Authentication mode" style={{ marginBottom: 16 }}>
              <button
                type="button"
                role="tab"
                aria-selected={authTab === "sign-in"}
                className={authTab === "sign-in" ? "selected" : ""}
                onClick={() => setAuthTab("sign-in")}
              >
                Sign in
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={authTab === "sign-up"}
                className={authTab === "sign-up" ? "selected" : ""}
                onClick={() => setAuthTab("sign-up")}
              >
                Create workspace
              </button>
            </div>
            {authTab === "sign-in" ? (
              <SignIn routing="hash" />
            ) : (
              <SignUp routing="hash" />
            )}
          </div>
        </section>
      </main>
    );
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

const DEFAULT_SANDBOX_NAMES: Record<StaffRole, string> = {
  ADMINISTRATOR: "Anjali Shah (Admin)",
  DOCTOR: "Dr Meera Kapoor",
  RECEPTIONIST: "Neha Front Desk",
  FOLLOWUP_STAFF: "Rohan Care Coordinator",
};

function SandboxAuthGate({ children }: { children: React.ReactNode }) {
  const sandboxUser = useSyncExternalStore(
    subscribeSandboxSession,
    getSandboxSessionSnapshot,
    getServerSandboxSnapshot,
  );
  const [role, setRole] = useState<StaffRole>("ADMINISTRATOR");
  const [fullName, setFullName] = useState(DEFAULT_SANDBOX_NAMES.ADMINISTRATOR);
  const [nameEdited, setNameEdited] = useState(false);
  const [clinicName, setClinicName] = useState("Saarthi Dermatology & Ortho Clinic");

  const signOut = useCallback(async () => {
    writeSandboxSession(null);
  }, []);

  const switchSandboxRole = useCallback((nextRole: StaffRole) => {
    const current = getSandboxSessionSnapshot();
    if (!current) return;
    writeSandboxSession({ ...current, requestedRole: nextRole });
  }, []);

  const value = useMemo<AppAuthContextValue | null>(() => {
    if (!sandboxUser) return null;
    return {
      mode: "sandbox",
      user: sandboxUser,
      getSupabaseToken: async () => null,
      signOut,
      switchSandboxRole,
    };
  }, [sandboxUser, signOut, switchSandboxRole]);

  function handleEnterSandbox(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanedName = fullName.trim() || "Clinic Staff";
    const cleanedClinic = clinicName.trim() || "Saarthi Clinic";
    writeSandboxSession({
      id: `sandbox_${role.toLowerCase()}`,
      fullName: cleanedName,
      email: `${role.toLowerCase()}@sandbox.saarthi.local`,
      requestedRole: role,
      clinicName: cleanedClinic,
    });
  }

  if (!value) {
    return (
      <main className="auth-shell">
        <AuthStoryShell badge="PREVIEW SANDBOX · CLERK READY" />
        <section className="auth-panel">
          <div className="auth-form-wrap">
            <div className="auth-mobile-brand">
              <div className="auth-brand">
                <span className="auth-brand-mark"><i /></span>
                <span><strong>Saarthi</strong><small>CLINIC OS</small></span>
              </div>
            </div>
            <p className="auth-kicker">CLERK + SUPABASE READY</p>
            <h2>Enter Preview Sandbox</h2>
            <p className="auth-intro">
              Clerk authentication keys are not connected in this environment yet.
              Test every clinic workflow and role permission in an isolated browser
              sandbox — zero real patient data is stored.
            </p>

            <form className="auth-form" onSubmit={handleEnterSandbox}>
              <div className="auth-two-col">
                <label>
                  <span>Staff name</span>
                  <input
                    name="fullName"
                    required
                    value={fullName}
                    onChange={(event) => {
                      setFullName(event.target.value);
                      setNameEdited(true);
                    }}
                    placeholder="Dr Meera Kapoor"
                  />
                </label>
                <label>
                  <span>Clinic name</span>
                  <input
                    name="clinicName"
                    required
                    value={clinicName}
                    onChange={(event) => setClinicName(event.target.value)}
                    placeholder="Saarthi Clinic"
                  />
                </label>
              </div>
              <label>
                <span>Test as role (RBAC)</span>
                <select
                  name="role"
                  value={role}
                  onChange={(event) => {
                    const nextRole = event.target.value as StaffRole;
                    setRole(nextRole);
                    if (!nameEdited) {
                      setFullName(DEFAULT_SANDBOX_NAMES[nextRole]);
                    }
                  }}
                >
                  {ALL_STAFF_ROLES.map((item) => (
                    <option key={item} value={item}>
                      {formatRoleLabel(item)}
                      {item === "DOCTOR"
                        ? " — can sign & lock clinical notes"
                        : item === "ADMINISTRATOR"
                          ? " — can invite staff, manage clinic & rules"
                          : item === "RECEPTIONIST"
                            ? " — bookings, calendar & front desk"
                            : " — follow-up queue & reminders"}
                    </option>
                  ))}
                </select>
              </label>
              <button className="auth-submit" type="submit">
                Enter Preview Sandbox <span>→</span>
              </button>
            </form>

            <div className="setup-notice" style={{ marginTop: 18 }}>
              <i>i</i>
              <p>
                <strong>To activate live Clerk login & Supabase storage</strong>
                <br />
                Set <code>NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY</code>,{" "}
                <code>CLERK_SECRET_KEY</code>,{" "}
                <code>NEXT_PUBLIC_SUPABASE_URL</code>, and{" "}
                <code>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> (currently{" "}
                {isSupabaseConfigured ? "Supabase URL set" : "no Supabase keys set"})
                and apply <code>supabase/migrations/202612260001_saarthi_clerk_hardened.sql</code>.
              </p>
            </div>
            <p className="auth-terms">
              Preview Sandbox data lives only in your browser and never mixes with a
              connected Supabase clinic workspace.
            </p>
          </div>
        </section>
      </main>
    );
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function AuthGate({ children }: { children: React.ReactNode }) {
  if (isClerkClientConfigured) {
    return <ClerkAuthGate>{children}</ClerkAuthGate>;
  }
  return <SandboxAuthGate>{children}</SandboxAuthGate>;
}
