"use client";

import { useEffect, useMemo, useState } from "react";
import { AuthGate, useAuth } from "@/src/components/AuthGate";
import {
  ErrorBoundary,
  Modal,
  StatusPill,
  ToastProvider,
  useToast,
} from "@/src/components/ui/Primitives";
import { ApprovalsView } from "@/src/components/views/ApprovalsView";
import { ClinicCalendarView } from "@/src/components/views/ClinicCalendarView";
import { CommandCentreView } from "@/src/components/views/CommandCentreView";
import { ConsultationsView } from "@/src/components/views/ConsultationsView";
import { DoctorsView } from "@/src/components/views/DoctorsView";
import { FollowUpsView } from "@/src/components/views/FollowUpsView";
import { PatientsView } from "@/src/components/views/PatientsView";
import { VoiceDeskView } from "@/src/components/views/VoiceDeskView";
import { formatIstDayHeader, formatIstShortDate, formatIstTime } from "@/src/lib/domain/ist-time";
import { computeClinicMetrics, type ClinicAlert } from "@/src/lib/domain/metrics";
import {
  ALL_STAFF_ROLES,
  canViewAuditLog,
  formatRoleLabel,
} from "@/src/lib/domain/permissions";
import { LanguageProvider, LanguageToggle, T, useLanguage } from "@/src/lib/i18n";
import {
  ClinicStoreProvider,
  useClinicStore,
} from "@/src/lib/store/ClinicStoreProvider";
import type { AppView, StaffRole } from "@/src/lib/types";

const NAVIGATION: { label: AppView; icon: string }[] = [
  { label: "Command centre", icon: "⌂" },
  { label: "Approvals", icon: "✓" },
  { label: "Clinic calendar", icon: "▦" },
  { label: "Consultations", icon: "✚" },
  { label: "Patients", icon: "◎" },
  { label: "Follow-ups", icon: "↻" },
  { label: "Doctors", icon: "♙" },
  { label: "Voice desk", icon: "◖" },
];

const VIEW_HEADERS: Record<AppView, { title: string; subtitle: string }> = {
  "Command centre": {
    title: "Command centre",
    subtitle: "A live view of appointments, approvals, doctors, and clinical follow-ups.",
  },
  Approvals: {
    title: "Booking approvals",
    subtitle: "Every hold requires staff approval and clash protection before confirming.",
  },
  "Clinic calendar": {
    title: "Shared clinic calendar",
    subtitle: "One operating calendar with doctor lanes, Today/Tomorrow/Week views, and clash checks.",
  },
  Consultations: {
    title: "Consultation review",
    subtitle: "Editable visit summaries, dynamic prescriptions, doctor sign-off, and auto follow-ups.",
  },
  Patients: {
    title: "Patient records",
    subtitle: "Clinic-owned directory with longitudinal visits, signed notes, and follow-ups.",
  },
  "Follow-ups": {
    title: "Follow-up engine",
    subtitle: "Trackable care tasks, outreach logging, and clinic automation rules.",
  },
  Doctors: {
    title: "Doctor management",
    subtitle: "Manage doctors, shifts, leave status, and administrator-only staff invitations.",
  },
  "Voice desk": {
    title: "Voice desk",
    subtitle: "Scripted bilingual receptionist simulator wired into the live booking approval queue.",
  },
};

function Logo() {
  return (
    <div className="brand">
      <span className="brand-mark" aria-hidden="true">
        <i />
      </span>
      <span>
        <strong><T>Saarthi</T></strong>
        <small><T>CLINIC OS</T></small>
      </span>
    </div>
  );
}

function TopHeader({
  title,
  subtitle,
  alerts,
  alertsOpen,
  setAlertsOpen,
  onSelectAlert,
}: {
  title: string;
  subtitle: string;
  alerts: ClinicAlert[];
  alertsOpen: boolean;
  setAlertsOpen: (open: boolean | ((cur: boolean) => boolean)) => void;
  onSelectAlert: (view: AppView) => void;
}) {
  const { user, signOut } = useAuth();
  const { workspace } = useClinicStore();
  const { t } = useLanguage();

  useEffect(() => {
    if (!alertsOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setAlertsOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [alertsOpen, setAlertsOpen]);

  const displayName = user.fullName || user.email.split("@")[0] || "Clinic staff";
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className="topbar">
      <div>
        <p className="eyebrow">{formatIstDayHeader()}</p>
        <h1>{t(title)}</h1>
        <p className="page-subtitle">{t(subtitle)}</p>
      </div>
      <div className="top-actions">
        <LanguageToggle />

        <div className="popover-anchor">
          <button
            type="button"
            className="icon-button"
            aria-label={`${alerts.length} clinic alerts`}
            aria-expanded={alertsOpen}
            onClick={() => setAlertsOpen((open) => !open)}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
              <path d="M13.73 21a2 2 0 0 1-3.46 0" />
            </svg>
            {alerts.length > 0 && <b>{alerts.length}</b>}
          </button>

          {alertsOpen && (
            <div className="popover-menu" role="dialog" aria-label="Clinic alerts">
              <div className="panel-heading" style={{ marginBottom: 8 }}>
                <div>
                  <p className="eyebrow">LIVE ALERTS</p>
                  <h2 style={{ fontSize: 16, margin: 0 }}>Action needed ({alerts.length})</h2>
                </div>
                <button
                  type="button"
                  className="form-close"
                  onClick={() => setAlertsOpen(false)}
                  aria-label="Close alerts"
                >
                  ×
                </button>
              </div>
              {alerts.length === 0 ? (
                <p style={{ color: "var(--muted)", margin: "10px 0 0", fontSize: 13 }}>
                  All clear — no pending holds, leave conflicts, or overdue follow-ups.
                </p>
              ) : (
                alerts.map((alert) => (
                  <button
                    type="button"
                    key={alert.id}
                    className="popover-item"
                    onClick={() => {
                      setAlertsOpen(false);
                      onSelectAlert(alert.targetView);
                    }}
                  >
                    <div className="timeline-card-head" style={{ marginBottom: 2 }}>
                      <strong style={{ fontSize: 13 }}>{alert.title}</strong>
                      <StatusPill tone={alert.severity === "danger" ? "danger" : alert.severity === "warning" ? "warning" : "active"}>
                        Open →
                      </StatusPill>
                    </div>
                    <small style={{ color: "var(--muted)" }}>{alert.detail}</small>
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        <button type="button" className="profile" onClick={() => void signOut()} title="Sign out">
          <span>{initials}</span>
          <div>
            <strong>{displayName}</strong>
            <small>{formatRoleLabel(workspace.role)} · Sign out</small>
          </div>
        </button>
      </div>
    </header>
  );
}

function ClinicApp() {
  const { mode: authMode, switchSandboxRole } = useAuth();
  const {
    storageMode,
    loading,
    loadError,
    workspace,
    actor,
    bookings,
    doctors,
    patients,
    notes,
    followUps,
    auditLog,
    refresh,
    resetSandboxData,
    clearSandboxToEmpty,
  } = useClinicStore();
  const { pushToast } = useToast();

  const [view, setView] = useState<AppView>("Command centre");
  const [consultContext, setConsultContext] = useState<{
    patientId: string | null;
    bookingId: string | null;
    launchSeq: number;
  }>({ patientId: null, bookingId: null, launchSeq: 0 });
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [auditOpen, setAuditOpen] = useState(false);
  const [showAllAudit, setShowAllAudit] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);

  useEffect(() => {
    if (!switcherOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setSwitcherOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [switcherOpen]);

  function openView(nextView: AppView) {
    setSwitcherOpen(false);
    setAlertsOpen(false);
    setView(nextView);
  }

  function launchConsultation(patientId: string | null, bookingId: string | null) {
    setSwitcherOpen(false);
    setAlertsOpen(false);
    setConsultContext((prev) => ({
      patientId,
      bookingId,
      launchSeq: prev.launchSeq + 1,
    }));
    setView("Consultations");
  }

  const metrics = useMemo(
    () =>
      computeClinicMetrics({
        bookings,
        doctors,
        patients,
        notes,
        followUps,
      }),
    [bookings, doctors, followUps, notes, patients],
  );

  const clinicInitials = workspace.clinicName
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase() || "SC";

  const activeHeader = VIEW_HEADERS[view];

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <Logo />

        <div className="popover-anchor">
          <button
            type="button"
            className="clinic-switcher"
            style={{ width: "100%", textAlign: "left", cursor: "pointer" }}
            aria-expanded={switcherOpen}
            onClick={() => setSwitcherOpen((open) => !open)}
          >
            <span>{clinicInitials}</span>
            <div>
              <strong>{workspace.clinicName}</strong>
              <small>
                {workspace.timezone} · {formatRoleLabel(workspace.role)}
              </small>
            </div>
            <b>⌄</b>
          </button>

          {switcherOpen && (
            <div
              className="popover-menu left-anchor"
              role="dialog"
              aria-label="Workspace switcher"
            >
              <div className="panel-heading" style={{ marginBottom: 8 }}>
                <div>
                  <p className="eyebrow">ACTIVE WORKSPACE</p>
                  <h2 style={{ fontSize: 15, margin: 0 }}>{workspace.clinicName}</h2>
                </div>
                <button
                  type="button"
                  className="form-close"
                  onClick={() => setSwitcherOpen(false)}
                  aria-label="Close workspace menu"
                >
                  ×
                </button>
              </div>
              <p style={{ margin: "0 0 10px", fontSize: 12, color: "var(--muted)" }}>
                Auth: <strong>{authMode === "clerk" ? "Clerk Live" : "Preview Sandbox"}</strong>{" "}
                · DB: <strong>{storageMode === "supabase" ? "Supabase RLS" : "Browser Sandbox"}</strong>
              </p>

              {authMode === "sandbox" && switchSandboxRole && (
                <div style={{ marginBottom: 12 }}>
                  <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12 }}>
                    <span style={{ fontWeight: 700 }}>Test RBAC as role</span>
                    <select
                      aria-label="Switch sandbox role"
                      value={workspace.role}
                      onChange={(event) => {
                        const nextRole = event.target.value as StaffRole;
                        switchSandboxRole(nextRole);
                        pushToast(`Switched sandbox role to ${formatRoleLabel(nextRole)}.`, "info");
                      }}
                      style={{
                        padding: "7px 10px",
                        borderRadius: 9,
                        border: "1px solid var(--line)",
                        background: "var(--panel)",
                      }}
                    >
                      {ALL_STAFF_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {formatRoleLabel(r)}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              )}

              {storageMode === "sandbox" && (
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="secondary-button"
                    style={{ fontSize: 12, padding: "6px 10px" }}
                    onClick={() => {
                      resetSandboxData?.();
                      setSwitcherOpen(false);
                      pushToast("Reset Preview Sandbox to sample clinic data.", "info");
                    }}
                  >
                    Reset sample data
                  </button>
                  <button
                    type="button"
                    className="secondary-button"
                    style={{ fontSize: 12, padding: "6px 10px" }}
                    onClick={() => {
                      clearSandboxToEmpty?.();
                      setSwitcherOpen(false);
                      pushToast("Cleared Sandbox to empty clinic state.", "info");
                    }}
                  >
                    Test empty clinic
                  </button>
                </div>
              )}

              {canViewAuditLog(actor.role) && (
                <button
                  type="button"
                  className="popover-item"
                  onClick={() => {
                    setSwitcherOpen(false);
                    setAuditOpen(true);
                  }}
                >
                  <strong style={{ fontSize: 12 }}>View clinic audit log ({auditLog.length})</strong>
                  <small style={{ color: "var(--muted)" }}>
                    Inspect recent approvals, clinical signatures & staff changes
                  </small>
                </button>
              )}
            </div>
          )}
        </div>

        <nav aria-label="Main navigation">
          <p><T>WORKSPACE</T></p>
          {NAVIGATION.map((item) => (
            <button
              type="button"
              key={item.label}
              className={view === item.label ? "active" : ""}
              onClick={() => openView(item.label)}
            >
              <span>{item.icon}</span>
              <T>{item.label}</T>
              {item.label === "Approvals" && metrics.pendingApprovalsCount > 0 && (
                <b>{metrics.pendingApprovalsCount}</b>
              )}
              {item.label === "Follow-ups" && metrics.followUpStats.overdue > 0 && (
                <b>{metrics.followUpStats.overdue}</b>
              )}
            </button>
          ))}
          <a
            href="/policy-assistant.html"
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 11,
              padding: "10px 12px",
              marginTop: 6,
              borderRadius: 11,
              color: "#a7c3d3",
              textDecoration: "none",
              fontSize: 13,
              fontWeight: 500,
            }}
          >
            <span>§</span>
            <T>Policy assistant</T> ↗
          </a>
        </nav>

        <div className="system-health">
          <div>
            <span className="pulse-dot" />
            <strong>
              {storageMode === "supabase" ? "Live database active" : "Sandbox ready"}
            </strong>
          </div>
          <small>
            {authMode === "clerk" ? "Clerk auth live" : "Clerk auth ready"}
            <br />
            WhatsApp/SMS staged
          </small>
        </div>

        <button
          type="button"
          className="help-button"
          onClick={() => setHelpOpen(true)}
        >
          <span>?</span>
          <div>
            <strong><T>Need help?</T></strong>
            <small><T>Open implementation guide</T></small>
          </div>
        </button>
      </aside>

      <section className="main-content">
        <div
          className={`backend-ribbon sandbox-banner-bar ${storageMode === "supabase" ? "connected" : "setup-needed"}`}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span />
            {storageMode === "supabase"
              ? `Clerk + Supabase live · ${workspace.clinicName} (${formatRoleLabel(workspace.role)})`
              : `Preview Sandbox Mode (${formatRoleLabel(workspace.role)}) · Browser storage only — connect Clerk + Supabase keys for live clinic persistence`}
          </div>
          {storageMode === "sandbox" && switchSandboxRole && (
            <div className="sandbox-banner-actions">
              {ALL_STAFF_ROLES.map((r) => (
                <button
                  key={r}
                  type="button"
                  className="sandbox-pill-btn"
                  style={
                    workspace.role === r
                      ? { background: "var(--nav)", color: "#fff", borderColor: "var(--nav)" }
                      : undefined
                  }
                  onClick={() => {
                    switchSandboxRole(r);
                    pushToast(`Active sandbox role: ${formatRoleLabel(r)}`, "info");
                  }}
                >
                  {formatRoleLabel(r)}
                </button>
              ))}
            </div>
          )}
        </div>

        <TopHeader
          title={activeHeader.title}
          subtitle={activeHeader.subtitle}
          alerts={metrics.alerts}
          alertsOpen={alertsOpen}
          setAlertsOpen={setAlertsOpen}
          onSelectAlert={(targetView) => openView(targetView)}
        />

        {loadError && (
          <div className="panel error-boundary-card" role="alert" style={{ marginBottom: 18 }}>
            <p className="eyebrow">CONNECTION ERROR</p>
            <h2>Could not load clinic records</h2>
            <p>{loadError}</p>
            <button type="button" className="primary-button" onClick={() => void refresh()}>
              Retry connection
            </button>
          </div>
        )}

        {loading ? (
          <div className="panel empty-state tall" role="status">
            Loading clinic workspace…
          </div>
        ) : (
          <ErrorBoundary key={view} fallbackTitle={`${activeHeader.title} encountered an error`}>
            {view === "Command centre" && (
              <CommandCentreView
                onNavigate={openView}
                onStartConsultation={(booking) =>
                  launchConsultation(booking.patientId, booking.id)
                }
              />
            )}
            {view === "Approvals" && (
              <ApprovalsView onOpenCalendar={() => openView("Clinic calendar")} />
            )}
            {view === "Clinic calendar" && (
              <ClinicCalendarView
                onStartConsultation={(booking) =>
                  launchConsultation(booking.patientId, booking.id)
                }
              />
            )}
            {view === "Consultations" && (
              <ConsultationsView
                key={`consult-${consultContext.launchSeq}`}
                initialPatientId={consultContext.patientId}
                initialBookingId={consultContext.bookingId}
              />
            )}
            {view === "Patients" && (
              <PatientsView
                onStartConsultationForPatient={(patientId) =>
                  launchConsultation(patientId, null)
                }
              />
            )}
            {view === "Follow-ups" && <FollowUpsView />}
            {view === "Doctors" && (
              <DoctorsView onOpenCalendar={() => openView("Clinic calendar")} />
            )}
            {view === "Voice desk" && (
              <VoiceDeskView onDraftCreated={() => openView("Approvals")} />
            )}
          </ErrorBoundary>
        )}
      </section>

      <nav className="mobile-nav" aria-label="Mobile navigation">
        {(
          [
            { label: "Command centre" as AppView, short: "Home", icon: "⌂" },
            { label: "Approvals" as AppView, short: "Approve", icon: "✓" },
            { label: "Clinic calendar" as AppView, short: "Calendar", icon: "▦" },
            { label: "Follow-ups" as AppView, short: "Follow", icon: "↻" },
          ]
        ).map((item) => (
          <button
            type="button"
            key={item.label}
            className={view === item.label ? "active" : ""}
            onClick={() => setView(item.label)}
          >
            <span>{item.icon}</span>
            <small>{item.short}</small>
          </button>
        ))}
        <button
          type="button"
          className={mobileMoreOpen ? "active" : ""}
          onClick={() => {
            setAlertsOpen(false);
            setSwitcherOpen(false);
            setMobileMoreOpen(true);
          }}
        >
          <span>⋯</span>
          <small>More</small>
        </button>
      </nav>

      <Modal
        open={mobileMoreOpen}
        onClose={() => setMobileMoreOpen(false)}
        eyebrow="NAVIGATION"
        title="All clinic workspaces"
      >
        <div className="timeline-list">
          {NAVIGATION.map((item) => (
            <button
              type="button"
              key={item.label}
              className="popover-item"
              onClick={() => {
                setView(item.label);
                setMobileMoreOpen(false);
              }}
            >
              <strong>
                {item.icon} {item.label}
              </strong>
            </button>
          ))}
          <a
            href="/policy-assistant.html"
            target="_blank"
            rel="noopener noreferrer"
            className="popover-item"
            style={{ textDecoration: "none", color: "inherit" }}
          >
            <strong>§ Policy & Compliance Assistant ↗</strong>
            <small style={{ color: "var(--muted)" }}>Open offline handbook Q&A</small>
          </a>
          <button
            type="button"
            className="popover-item"
            onClick={() => {
              setMobileMoreOpen(false);
              setHelpOpen(true);
            }}
          >
            <strong>? Implementation & Setup Guide</strong>
            <small style={{ color: "var(--muted)" }}>Clerk + Supabase linking & RBAC guide</small>
          </button>
          {canViewAuditLog(actor.role) && (
            <button
              type="button"
              className="popover-item"
              onClick={() => {
                setMobileMoreOpen(false);
                setShowAllAudit(false);
                setAuditOpen(true);
              }}
            >
              <strong>Clinic Audit Log ({auditLog.length})</strong>
              <small style={{ color: "var(--muted)" }}>Immutable activity trail</small>
            </button>
          )}
          {storageMode === "sandbox" && (
            <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
              <button
                type="button"
                className="secondary-button"
                style={{ fontSize: 12, padding: "7px 10px" }}
                onClick={() => {
                  resetSandboxData?.();
                  setMobileMoreOpen(false);
                  pushToast("Reset Preview Sandbox to sample clinic data.", "info");
                }}
              >
                Reset sample data
              </button>
              <button
                type="button"
                className="secondary-button"
                style={{ fontSize: 12, padding: "7px 10px" }}
                onClick={() => {
                  clearSandboxToEmpty?.();
                  setMobileMoreOpen(false);
                  pushToast("Cleared Sandbox to empty clinic state.", "info");
                }}
              >
                Test empty clinic
              </button>
            </div>
          )}
        </div>
      </Modal>

      <Modal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        eyebrow="IMPLEMENTATION & SETUP GUIDE"
        title="Saarthi ClinicOS — Clerk + Supabase Readiness"
        wide
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 14, fontSize: 13 }}>
          <div className="timeline-card">
            <strong>1. Link Clerk Authentication</strong>
            <p>
              Create a Clerk application, enable Email/Password, Google OAuth, and Phone OTP,
              then activate the <strong>Supabase integration</strong> in Clerk Dashboard and copy your
              Clerk Domain.
            </p>
          </div>
          <div className="timeline-card">
            <strong>2. Link Supabase Database & Hardened RLS</strong>
            <p>
              In Supabase Dashboard → Authentication → Third-Party Auth, add Clerk with your Clerk Domain.
              Then apply <code>supabase/migrations/202612260001_saarthi_clerk_hardened.sql</code> in SQL Editor.
            </p>
          </div>
          <div className="timeline-card">
            <strong>3. Add 4 Environment Variables in Vercel</strong>
            <p>
              <code>NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY</code>, <code>CLERK_SECRET_KEY</code>,{" "}
              <code>NEXT_PUBLIC_SUPABASE_URL</code>, and{" "}
              <code>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code>.
            </p>
          </div>
          <div className="timeline-card">
            <strong>Role-Based Access Control (RBAC)</strong>
            <p>
              <strong>Doctor:</strong> can sign & lock clinical notes.{" "}
              <strong>Administrator:</strong> can invite/revoke staff, edit automation rules, and view audit logs.{" "}
              <strong>Receptionist:</strong> can manage bookings, approvals, calendar, and doctor shifts.{" "}
              <strong>Follow-up staff:</strong> manages follow-up tasks and patient outreach.
            </p>
          </div>
          <div className="detail-actions">
            {canViewAuditLog(actor.role) && (
              <button
                type="button"
                className="secondary-button"
                onClick={() => {
                  setHelpOpen(false);
                  setAuditOpen(true);
                }}
              >
                Open Audit Log ({auditLog.length})
              </button>
            )}
            <a
              href="/policy-assistant.html"
              target="_blank"
              rel="noopener noreferrer"
              className="secondary-button"
              style={{ textDecoration: "none" }}
            >
              Open Policy Assistant ↗
            </a>
            <button
              type="button"
              className="primary-button"
              onClick={() => setHelpOpen(false)}
            >
              Done
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        open={auditOpen}
        onClose={() => {
          setAuditOpen(false);
          setShowAllAudit(false);
        }}
        eyebrow="IMMUTABLE AUDIT TRAIL"
        title={`Clinic audit log (${auditLog.length})`}
        wide
      >
        {auditLog.length === 0 ? (
          <div className="empty-state">No audit events recorded yet.</div>
        ) : (
          <>
            {auditLog.length > 30 && !showAllAudit && (
              <div className="sandbox-banner-bar" style={{ marginBottom: 10, fontSize: 12, color: "var(--muted)" }}>
                <span>Showing latest 30 of {auditLog.length} events</span>
                <button
                  type="button"
                  className="secondary-button"
                  style={{ fontSize: 12, padding: "5px 10px" }}
                  onClick={() => setShowAllAudit(true)}
                >
                  Show all ({auditLog.length})
                </button>
              </div>
            )}
            <div className="timeline-list">
              {(showAllAudit ? auditLog : auditLog.slice(0, 30)).map((entry) => (
                <div className="timeline-card" key={entry.id}>
                  <div className="timeline-card-head">
                    <strong>{entry.action}</strong>
                    <small style={{ color: "var(--muted)" }}>
                      {formatIstShortDate(entry.occurredAt)} · {formatIstTime(entry.occurredAt)}
                    </small>
                  </div>
                  <p>
                    Actor: <strong>{entry.actorName}</strong> · Target:{" "}
                    <code>{entry.entityType}</code> ({entry.entityId})
                  </p>
                </div>
              ))}
            </div>
          </>
        )}
      </Modal>
    </main>
  );
}

export default function Home() {
  return (
    <LanguageProvider>
      <AuthGate>
        <ToastProvider>
          <ClinicStoreProvider>
            <ClinicApp />
          </ClinicStoreProvider>
        </ToastProvider>
      </AuthGate>
    </LanguageProvider>
  );
}
