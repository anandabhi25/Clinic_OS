"use client";

import { useMemo, useState } from "react";
import { AuthGate, useAuth } from "@/src/components/AuthGate";
import { ErrorBoundary, ToastProvider, useToast } from "@/src/components/ui/Primitives";
import { ApprovalsView } from "@/src/components/views/ApprovalsView";
import { ClinicCalendarView } from "@/src/components/views/ClinicCalendarView";
import { ConsultationsView } from "@/src/components/views/ConsultationsView";
import { DoctorsView } from "@/src/components/views/DoctorsView";
import { FollowUpsView } from "@/src/components/views/FollowUpsView";
import { PatientsView } from "@/src/components/views/PatientsView";
import { findNextAvailableSlots } from "@/src/lib/domain/bookings";
import { formatIstDayHeader, getIstDateKey } from "@/src/lib/domain/ist-time";
import {
  ClinicStoreProvider,
  useClinicStore,
} from "@/src/lib/store/ClinicStoreProvider";
import { LanguageProvider, LanguageToggle, T, useLanguage } from "@/src/lib/i18n";

type View =
  | "Command centre"
  | "Voice desk"
  | "Approvals"
  | "Clinic calendar"
  | "Consultations"
  | "Patients"
  | "Follow-ups"
  | "Doctors";

type BookingState = "Needs review" | "Approved" | "Rejected";

type Booking = {
  id: string;
  patient: string;
  phone: string;
  specialty: "Dermatology" | "Orthopaedics";
  doctor: string;
  time: string;
  intent: string;
  language: "Hindi" | "English";
  confidence: number;
  state: BookingState;
};

type LegacyDoctor = {
  id: string;
  name: string;
  initials: string;
  specialty: "Dermatology" | "Orthopaedics";
  shift: string;
  status: "On time" | "Running late" | "On leave";
  accent: string;
};

const navigation: { label: View; icon: string }[] = [
  { label: "Command centre", icon: "⌂" },
  { label: "Voice desk", icon: "◖" },
  { label: "Approvals", icon: "✓" },
  { label: "Clinic calendar", icon: "▦" },
  { label: "Consultations", icon: "✚" },
  { label: "Patients", icon: "◎" },
  { label: "Follow-ups", icon: "↻" },
  { label: "Doctors", icon: "♙" },
];

const initialBookings: Booking[] = [
  {
    id: "BK-1048",
    patient: "Riya Sharma",
    phone: "+91 98••• 4312",
    specialty: "Dermatology",
    doctor: "Dr Meera Kapoor",
    time: "Today · 5:30 PM",
    intent: "Itchy rash on forearms for three days",
    language: "Hindi",
    confidence: 96,
    state: "Needs review",
  },
  {
    id: "BK-1047",
    patient: "Arjun Verma",
    phone: "+91 87••• 2091",
    specialty: "Orthopaedics",
    doctor: "Dr Vikram Rao",
    time: "Today · 6:00 PM",
    intent: "Knee pain after a weekend football injury",
    language: "English",
    confidence: 91,
    state: "Needs review",
  },
  {
    id: "BK-1042",
    patient: "Sunita Yadav",
    phone: "+91 99••• 8864",
    specialty: "Dermatology",
    doctor: "Dr Kabir Anand",
    time: "Tomorrow · 11:15 AM",
    intent: "Follow-up for acne medication",
    language: "Hindi",
    confidence: 98,
    state: "Approved",
  },
];

const initialDoctors: LegacyDoctor[] = [
  {
    id: "DR-01",
    name: "Dr Meera Kapoor",
    initials: "MK",
    specialty: "Dermatology",
    shift: "10:00 AM – 2:00 PM",
    status: "On time",
    accent: "mint",
  },
  {
    id: "DR-02",
    name: "Dr Vikram Rao",
    initials: "VR",
    specialty: "Orthopaedics",
    shift: "4:00 PM – 8:00 PM",
    status: "Running late",
    accent: "blue",
  },
  {
    id: "DR-03",
    name: "Dr Kabir Anand",
    initials: "KA",
    specialty: "Dermatology",
    shift: "9:30 AM – 1:30 PM",
    status: "On time",
    accent: "amber",
  },
  {
    id: "DR-04",
    name: "Dr Naina Singh",
    initials: "NS",
    specialty: "Orthopaedics",
    shift: "11:00 AM – 3:00 PM",
    status: "On leave",
    accent: "violet",
  },
  {
    id: "DR-05",
    name: "Dr Pranav Iyer",
    initials: "PI",
    specialty: "Orthopaedics",
    shift: "5:00 PM – 9:00 PM",
    status: "On time",
    accent: "rose",
  },
];

const schedule = [
  { time: "09:30", patient: "Anaya Joshi", doctor: "Dr Kabir Anand", type: "Follow-up", status: "Checked in" },
  { time: "10:00", patient: "Mohit Bansal", doctor: "Dr Meera Kapoor", type: "New patient", status: "In consult" },
  { time: "10:30", patient: "Priya Nair", doctor: "Dr Meera Kapoor", type: "Procedure review", status: "Waiting" },
  { time: "11:15", patient: "Dev Malhotra", doctor: "Dr Naina Singh", type: "Knee pain", status: "Needs reassign" },
  { time: "12:00", patient: "Neha Gupta", doctor: "Dr Kabir Anand", type: "New patient", status: "Confirmed" },
  { time: "17:30", patient: "Riya Sharma", doctor: "Dr Meera Kapoor", type: "AI draft", status: "Soft hold" },
];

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

function StatusPill({ children, tone = "neutral" }: { children: React.ReactNode; tone?: string }) {
  return <span className={`status-pill ${tone}`}>{children}</span>;
}

function Avatar({ doctor }: { doctor: LegacyDoctor }) {
  return <span className={`avatar ${doctor.accent}`}>{doctor.initials}</span>;
}

function Header({
  title,
  subtitle,
  alerts,
}: {
  title: string;
  subtitle: string;
  alerts: number;
}) {
  const { user, signOut } = useAuth();
  const { t } = useLanguage();
  const displayName = user.fullName || user.email.split("@")[0] || "Clinic staff";
  const initials = displayName.split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase();
  const role = user.requestedRole.replaceAll("_", " ").toLowerCase();
  return (
    <header className="topbar">
      <div>
        <p className="eyebrow">{formatIstDayHeader()}</p>
        <h1>{t(title)}</h1>
        <p className="page-subtitle">{t(subtitle)}</p>
      </div>
      <div className="top-actions">
        <LanguageToggle />
        <button className="icon-button" aria-label={`${alerts} alerts`}>
          <span>♢</span>
          {alerts > 0 && <b>{alerts}</b>}
        </button>
        <button className="profile" onClick={signOut} title="Sign out">
          <span>{initials}</span>
          <div>
            <strong>{displayName}</strong>
            <small>{role} · Sign out</small>
          </div>
        </button>
      </div>
    </header>
  );
}

function MetricCard({
  label,
  value,
  note,
  tone,
  spark,
}: {
  label: string;
  value: string;
  note: string;
  tone: string;
  spark: number[];
}) {
  return (
    <article className="metric-card">
      <div className="metric-head">
        <span className={`metric-icon ${tone}`}>{label.slice(0, 1)}</span>
        <span className="trend">↗ {note}</span>
      </div>
      <strong>{value}</strong>
      <p>{label}</p>
      <div className={`spark ${tone}`} aria-hidden="true">
        {spark.map((height, index) => (
          <i key={index} style={{ height: `${height}%` }} />
        ))}
      </div>
    </article>
  );
}

function CommandCentre({
  bookings,
  doctors,
  onNavigate,
}: {
  bookings: Booking[];
  doctors: LegacyDoctor[];
  onNavigate: (view: View) => void;
}) {
  const pending = bookings.filter((booking) => booking.state === "Needs review");
  return (
    <>
      <Header
        title="Command centre"
        subtitle="A live view of calls, appointments and clinical follow-ups."
        alerts={pending.length + 2}
      />

      <section className="metric-grid" aria-label="Today’s clinic performance">
        <MetricCard label="Appointments today" value="42" note="8%" tone="teal" spark={[34, 48, 44, 62, 58, 74, 86]} />
        <MetricCard label="Calls resolved by AI" value="87%" note="12%" tone="blue" spark={[28, 42, 51, 47, 66, 78, 84]} />
        <MetricCard label="Average wait" value="18 min" note="-21%" tone="amber" spark={[88, 74, 79, 61, 56, 48, 39]} />
        <MetricCard label="Follow-ups recovered" value="₹18.5k" note="16%" tone="violet" spark={[21, 30, 37, 46, 56, 67, 82]} />
      </section>

      <section className="dashboard-grid">
        <article className="panel live-queue">
          <div className="panel-heading">
            <div>
              <p className="eyebrow"><T>LIVE OPERATIONS</T></p>
              <h2><T>Today’s patient flow</T></h2>
            </div>
            <button className="text-button" onClick={() => onNavigate("Clinic calendar")}><T>Open calendar →</T></button>
          </div>
          <div className="queue-list">
            {schedule.slice(0, 4).map((item) => (
              <div className="queue-row" key={`${item.time}-${item.patient}`}>
                <time>{item.time}</time>
                <span className="patient-dot">{item.patient.slice(0, 1)}</span>
                <div>
                  <strong>{item.patient}</strong>
                  <small>{item.type} · {item.doctor}</small>
                </div>
                <StatusPill tone={item.status === "Needs reassign" ? "danger" : item.status === "In consult" ? "active" : "neutral"}>
                  {item.status}
                </StatusPill>
              </div>
            ))}
          </div>
        </article>

        <article className="panel approval-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow"><T>HUMAN CHECKPOINT</T></p>
              <h2><T>AI booking drafts</T></h2>
            </div>
            <span className="count-badge">{pending.length}</span>
          </div>
          {pending.map((booking) => (
            <button className="approval-preview" key={booking.id} onClick={() => onNavigate("Approvals")}>
              <span className="language-tag">{booking.language === "Hindi" ? "हि" : "EN"}</span>
              <span>
                <strong>{booking.patient}</strong>
                <small>{booking.time} · {booking.doctor}</small>
              </span>
              <b>{booking.confidence}%</b>
            </button>
          ))}
          {pending.length === 0 && <div className="empty-state"><T>All booking drafts are reviewed.</T></div>}
        </article>
      </section>

      <section className="dashboard-grid lower-grid">
        <article className="panel doctor-strip">
          <div className="panel-heading">
            <div>
              <p className="eyebrow"><T>CARE TEAM</T></p>
              <h2><T>Doctor status</T></h2>
            </div>
            <button className="text-button" onClick={() => onNavigate("Doctors")}><T>Manage team →</T></button>
          </div>
          <div className="doctor-cards">
            {doctors.slice(0, 4).map((doctor) => (
              <div className="doctor-mini" key={doctor.id}>
                <Avatar doctor={doctor} />
                <div>
                  <strong>{doctor.name}</strong>
                  <small>{doctor.specialty}</small>
                </div>
                <StatusPill tone={doctor.status === "On time" ? "active" : doctor.status === "Running late" ? "warning" : "neutral"}>
                  {doctor.status}
                </StatusPill>
              </div>
            ))}
          </div>
        </article>

        <article className="panel followup-card">
          <div className="panel-heading">
            <div>
              <p className="eyebrow"><T>CARE CONTINUITY</T></p>
              <h2><T>Follow-up pulse</T></h2>
            </div>
            <button className="text-button" onClick={() => onNavigate("Follow-ups")}><T>View queue →</T></button>
          </div>
          <div className="followup-chart">
            <div className="donut"><span><strong>74%</strong><small><T>completed</T></small></span></div>
            <div className="followup-legend">
              <p><i className="complete" /> 48 completed</p>
              <p><i className="due" /> 12 due today</p>
              <p><i className="overdue" /> 5 overdue</p>
            </div>
          </div>
        </article>
      </section>
    </>
  );
}

function VoiceDesk({ onDraft }: { onDraft: () => void }) {
  const [phase, setPhase] = useState<"idle" | "calling" | "complete">("idle");
  const [language, setLanguage] = useState<"Hindi" | "English">("Hindi");
  const transcript =
    language === "Hindi"
      ? [
          ["AI", "नमस्ते, सारथी क्लिनिक। मैं आपकी कैसे मदद कर सकती हूँ?"],
          ["Patient", "मेरे हाथों पर तीन दिन से लाल rash और खुजली है।"],
          ["AI", "समझ गई। त्वचा विशेषज्ञ के लिए आज 5:30 बजे का समय उपलब्ध है। क्या मैं इसे अस्थायी रूप से रोक दूँ?"],
          ["Patient", "हाँ, Dr Meera के साथ कर दीजिए।"],
        ]
      : [
          ["AI", "Welcome to Saarthi Clinic. How may I help you today?"],
          ["Patient", "I hurt my knee playing football and need an orthopaedic consultation."],
          ["AI", "Dr Vikram has a 6 PM slot today. May I place a temporary hold for staff approval?"],
          ["Patient", "Yes, please reserve it."],
        ];

  function startDemo() {
    setPhase("calling");
    window.setTimeout(() => setPhase("complete"), 1300);
  }

  return (
    <>
      <Header
        title="Voice desk"
        subtitle="Test the bilingual receptionist before connecting a real Indian phone line."
        alerts={2}
      />
      <section className="voice-layout">
        <article className="panel voice-console">
          <div className="call-hero">
            <div className={`voice-orb ${phase}`}>
              {Array.from({ length: 9 }).map((_, index) => <i key={index} />)}
            </div>
            <p className="eyebrow">{phase === "idle" ? "BROWSER DEMO READY" : phase === "calling" ? "SIMULATING LIVE CALL" : "INTENT CAPTURED"}</p>
            <h2>{phase === "idle" ? "Meet Asha, your AI receptionist" : phase === "calling" ? "Listening in Hindi + English" : "Soft booking ready for review"}</h2>
            <p><T>A safe scripted demo of the same events the Exotel voice adapter will emit.</T></p>
            <div className="segmented" role="group" aria-label="Demo language">
              <button className={language === "Hindi" ? "selected" : ""} onClick={() => setLanguage("Hindi")}>हिन्दी</button>
              <button className={language === "English" ? "selected" : ""} onClick={() => setLanguage("English")}><T>English</T></button>
            </div>
            <button className="primary-button large" onClick={phase === "complete" ? onDraft : startDemo}>
              {phase === "idle" ? "Start browser call demo" : phase === "calling" ? "Analysing conversation…" : "Create booking draft"}
            </button>
            <small className="privacy-note"><T>No microphone or recording is used in this scripted MVP demo.</T></small>
          </div>
        </article>

        <article className="panel transcript-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow"><T>LIVE TRANSCRIPT</T></p>
              <h2><T>Code-switch aware</T></h2>
            </div>
            <StatusPill tone={phase === "complete" ? "active" : "neutral"}>{phase === "complete" ? "96% confidence" : "Waiting"}</StatusPill>
          </div>
          <div className="transcript">
            {phase === "idle" ? (
              <div className="transcript-empty">
                <span>◖</span>
                <p><T>Start the demo to see bilingual intent capture and calendar tool calls.</T></p>
              </div>
            ) : (
              transcript.map(([speaker, line], index) => (
                <div className={`utterance ${speaker === "AI" ? "ai" : ""}`} key={line} style={{ animationDelay: `${index * 150}ms` }}>
                  <span>{speaker === "AI" ? "AS" : "PT"}</span>
                  <div><strong>{speaker}</strong><p>{line}</p></div>
                </div>
              ))
            )}
          </div>
          {phase === "complete" && (
            <div className="tool-call">
              <span>✓</span>
              <div>
                <strong><T>check_shared_calendar</T></strong>
                <small><T>Dermatology · today · after 5 PM</T></small>
              </div>
              <code>200 OK</code>
            </div>
          )}
        </article>
      </section>

      <section className="provider-strip">
        <div><strong><T>MVP</T></strong><span><T>Browser event simulator</T></span></div>
        <b>→</b>
        <div><strong><T>India voice</T></strong><span><T>Exotel bidirectional stream</T></span></div>
        <b>→</b>
        <div><strong><T>Speech</T></strong><span><T>Deepgram Hindi + English</T></span></div>
        <b>→</b>
        <div><strong><T>Reasoning</T></strong><span><T>Tool-restricted AI orchestrator</T></span></div>
      </section>
    </>
  );
}

function ClinicApp() {
  const {
    bookings: storeBookings,
    doctors: storeDoctors,
    patients: storePatients,
    storageMode,
    createBooking,
  } = useClinicStore();
  const { pushToast } = useToast();
  const [view, setView] = useState<View>("Command centre");
  const [consultContext, setConsultContext] = useState<{
    patientId: string | null;
    bookingId: string | null;
  }>({ patientId: null, bookingId: null });

  const pendingCount = useMemo(
    () =>
      storeBookings.filter((booking) => booking.state === "REVIEW_REQUESTED")
        .length,
    [storeBookings],
  );

  async function createDemoDraft() {
    const targetDoctor =
      storeDoctors.find((d) => d.status !== "ON_LEAVE") ?? storeDoctors[0];
    if (!targetDoctor) {
      pushToast("Add a doctor first to create an AI voice booking hold.", "error");
      return;
    }
    const targetPatient = storePatients[0] ?? null;
    const todayKey = getIstDateKey();
    const freeSlots = findNextAvailableSlots({
      doctor: targetDoctor,
      dateKey: todayKey,
      fromTime: "16:00",
      durationMinutes: 20,
      existingBookings: storeBookings,
      count: 1,
    });
    if (freeSlots.length === 0) {
      pushToast(`No free afternoon slots left today for ${targetDoctor.displayName}.`, "error");
      setView("Clinic calendar");
      return;
    }
    const res = await createBooking({
      patientId: targetPatient?.id ?? null,
      doctorId: targetDoctor.id,
      patientName: targetPatient?.fullName ?? "Walk-in Voice Caller",
      patientPhone: targetPatient?.phoneE164 ?? "+919820104312",
      doctorName: targetDoctor.displayName,
      specialty: targetDoctor.specialty,
      startsAt: freeSlots[0].startsAt,
      endsAt: freeSlots[0].endsAt,
      state: "REVIEW_REQUESTED",
      source: "VOICE_AI",
      visitType: "AI draft",
      language: "Hindi",
      intent: "Itchy rash on forearms for three days (captured from browser voice demo)",
      confidence: 96,
    });
    if (!res.ok) {
      pushToast(res.error, "error");
      return;
    }
    pushToast(
      `Created voice-desk hold for ${res.data.patientName} at ${freeSlots[0].label}.`,
      "success",
    );
    setView("Approvals");
  }

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <Logo />
        <div className="clinic-switcher">
          <span><T>SC</T></span>
          <div><strong><T>Saarthi Clinic</T></strong><small><T>Indore · Main branch</T></small></div>
          <b>⌄</b>
        </div>
        <nav aria-label="Main navigation">
          <p><T>WORKSPACE</T></p>
          {navigation.map((item) => (
            <button key={item.label} className={view === item.label ? "active" : ""} onClick={() => setView(item.label)}>
              <span>{item.icon}</span>{item.label}
              {item.label === "Approvals" && pendingCount > 0 && <b>{pendingCount}</b>}
            </button>
          ))}
        </nav>
        <div className="system-health">
          <div><span className="pulse-dot" /><strong><T>Systems healthy</T></strong></div>
          <small><T>Calendar connected</T><br /><T>Messaging in sandbox</T></small>
        </div>
        <button className="help-button"><span>?</span><div><strong><T>Need help?</T></strong><small><T>Open implementation guide</T></small></div></button>
      </aside>
      <section className="main-content">
        <div className={`backend-ribbon ${storageMode === "supabase" ? "connected" : "setup-needed"}`}>
          <span />
          {storageMode === "supabase"
            ? "Clerk + Supabase connected (Row Level Security active)"
            : "Preview Sandbox Mode (local browser storage only — connect Clerk + Supabase keys for live clinic persistence)"}
        </div>
        {view === "Command centre" && <CommandCentre bookings={initialBookings} doctors={initialDoctors} onNavigate={setView} />}
        {view === "Voice desk" && <VoiceDesk onDraft={createDemoDraft} />}
        {view === "Approvals" && (
          <ErrorBoundary fallbackTitle="Booking approvals error">
            <Header
              title="Booking approvals"
              subtitle="Every hold requires a staff decision and clash check before reaching the shared calendar."
              alerts={pendingCount}
            />
            <ApprovalsView onOpenCalendar={() => setView("Clinic calendar")} />
          </ErrorBoundary>
        )}
        {view === "Clinic calendar" && (
          <ErrorBoundary fallbackTitle="Clinic calendar error">
            <Header
              title="Shared clinic calendar"
              subtitle="One operating calendar, with doctor-specific lanes and conflict protection."
              alerts={pendingCount}
            />
            <ClinicCalendarView
              onStartConsultation={(booking) => {
                setConsultContext({
                  patientId: booking.patientId,
                  bookingId: booking.id,
                });
                setView("Consultations");
              }}
            />
          </ErrorBoundary>
        )}
        {view === "Consultations" && (
          <ErrorBoundary fallbackTitle="Consultations error">
            <Header
              title="Consultation review"
              subtitle="Doctor-controlled visit summary, editable prescriptions, EHR lock, and auto follow-up scheduling."
              alerts={pendingCount}
            />
            <ConsultationsView
              key={`${consultContext.patientId ?? "default"}-${consultContext.bookingId ?? "none"}`}
              initialPatientId={consultContext.patientId}
              initialBookingId={consultContext.bookingId}
              onClearContext={() =>
                setConsultContext({ patientId: null, bookingId: null })
              }
            />
          </ErrorBoundary>
        )}
        {view === "Patients" && (
          <ErrorBoundary fallbackTitle="Patients error">
            <Header
              title="Patient records"
              subtitle="Clinic-owned patient directory with longitudinal visits, notes, prescriptions, and follow-ups."
              alerts={pendingCount}
            />
            <PatientsView
              onStartConsultationForPatient={(patientId) => {
                setConsultContext({ patientId, bookingId: null });
                setView("Consultations");
              }}
            />
          </ErrorBoundary>
        )}
        {view === "Follow-ups" && (
          <ErrorBoundary fallbackTitle="Follow-ups error">
            <Header
              title="Follow-up engine"
              subtitle="Turn approved care plans into trackable, consent-aware patient outreach."
              alerts={pendingCount}
            />
            <FollowUpsView />
          </ErrorBoundary>
        )}
        {view === "Doctors" && (
          <ErrorBoundary fallbackTitle="Doctors error">
            <Header
              title="Doctor management"
              subtitle="Manage doctors, shifts, leave status, and administrator-only staff invitations."
              alerts={pendingCount}
            />
            <DoctorsView onOpenCalendar={() => setView("Clinic calendar")} />
          </ErrorBoundary>
        )}
      </section>
      <nav className="mobile-nav" aria-label="Mobile navigation">
        {navigation.slice(0, 5).map((item) => <button key={item.label} className={view === item.label ? "active" : ""} onClick={() => setView(item.label)}><span>{item.icon}</span><small>{item.label.split(" ")[0]}</small></button>)}
      </nav>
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
