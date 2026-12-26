"use client";

import { useEffect, useMemo, useState } from "react";
import { AuthGate, useAuth } from "@/src/components/AuthGate";
import { supabase } from "@/src/lib/supabase";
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

type Doctor = {
  id: string;
  name: string;
  initials: string;
  specialty: "Dermatology" | "Orthopaedics";
  shift: string;
  status: "On time" | "Running late" | "On leave";
  accent: string;
};

type PatientRecord = {
  id: string;
  name: string;
  phone: string;
  age: string;
  sex: string;
  language: string;
  specialty: "Dermatology" | "Orthopaedics";
  lastVisit: string;
  allergies: string;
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

const initialDoctors: Doctor[] = [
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

const initialPatients: PatientRecord[] = [
  { id: "PT-2104", name: "Riya Sharma", phone: "+91 98••• 4312", age: "29", sex: "Female", language: "Hindi", specialty: "Dermatology", lastVisit: "Today", allergies: "None reported" },
  { id: "PT-2098", name: "Arjun Verma", phone: "+91 87••• 2091", age: "34", sex: "Male", language: "English", specialty: "Orthopaedics", lastVisit: "18 Jul 2026", allergies: "Penicillin" },
  { id: "PT-2077", name: "Sunita Yadav", phone: "+91 99••• 8864", age: "42", sex: "Female", language: "Hindi", specialty: "Dermatology", lastVisit: "11 Jul 2026", allergies: "None reported" },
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

function Avatar({ doctor }: { doctor: Doctor }) {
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
  const displayName = String(user.user_metadata?.full_name ?? user.email?.split("@")[0] ?? "Beta user");
  const initials = displayName.split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase();
  const role = String(user.user_metadata?.requested_role ?? "CLINIC STAFF").replaceAll("_", " ").toLowerCase();
  return (
    <header className="topbar">
      <div>
        <p className="eyebrow"><T>THURSDAY, 24 JULY</T></p>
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
  doctors: Doctor[];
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

function Approvals({
  bookings,
  setBookingState,
}: {
  bookings: Booking[];
  setBookingState: (id: string, state: BookingState) => void;
}) {
  const [filter, setFilter] = useState<BookingState | "All">("Needs review");
  const shown = bookings.filter((booking) => filter === "All" || booking.state === filter);
  return (
    <>
      <Header title="Booking approvals" subtitle="Every AI-created hold requires a staff decision before reaching the shared calendar." alerts={bookings.filter((b) => b.state === "Needs review").length} />
      <div className="filter-row">
        {(["Needs review", "Approved", "Rejected", "All"] as const).map((state) => (
          <button key={state} className={filter === state ? "active" : ""} onClick={() => setFilter(state)}>
            {state}
            <span>{state === "All" ? bookings.length : bookings.filter((b) => b.state === state).length}</span>
          </button>
        ))}
      </div>
      <section className="approval-list">
        {shown.map((booking) => (
          <article className="panel booking-card" key={booking.id}>
            <div className="booking-main">
              <span className="patient-avatar">{booking.patient.split(" ").map((part) => part[0]).join("")}</span>
              <div className="booking-details">
                <div>
                  <h2>{booking.patient}</h2>
                  <StatusPill tone={booking.state === "Approved" ? "active" : booking.state === "Rejected" ? "danger" : "warning"}>{booking.state}</StatusPill>
                </div>
                <p>{booking.phone} · {booking.language} · AI confidence {booking.confidence}%</p>
                <blockquote>“{booking.intent}”</blockquote>
              </div>
            </div>
            <div className="booking-slot">
              <p className="eyebrow"><T>PROPOSED SLOT</T></p>
              <strong>{booking.time}</strong>
              <span>{booking.doctor}</span>
              <small>{booking.specialty} · Shared clinic calendar</small>
            </div>
            <div className="booking-actions">
              {booking.state === "Needs review" ? (
                <>
                  <button className="secondary-button danger-text" onClick={() => setBookingState(booking.id, "Rejected")}><T>Reject</T></button>
                  <button className="primary-button" onClick={() => setBookingState(booking.id, "Approved")}><T>Approve & notify</T></button>
                </>
              ) : (
                <button className="secondary-button" onClick={() => setBookingState(booking.id, "Needs review")}><T>Return to review</T></button>
              )}
            </div>
          </article>
        ))}
        {shown.length === 0 && <div className="panel empty-state tall"><T>No bookings in this state.</T></div>}
      </section>
    </>
  );
}

function ClinicCalendar({ doctors }: { doctors: Doctor[] }) {
  const [day, setDay] = useState("Today");
  return (
    <>
      <Header title="Shared clinic calendar" subtitle="One operating calendar, with doctor-specific lanes and conflict protection." alerts={2} />
      <article className="panel calendar-panel">
        <div className="calendar-toolbar">
          <div className="segmented compact">
            {["Today", "Tomorrow", "Week"].map((item) => <button key={item} className={day === item ? "selected" : ""} onClick={() => setDay(item)}>{item}</button>)}
          </div>
          <div className="calendar-legend"><span><i className="derm" /> Dermatology</span><span><i className="ortho" /> Orthopaedics</span><span><i className="hold" /> AI soft hold</span></div>
          <button className="primary-button">+ New appointment</button>
        </div>
        <div className="calendar-grid">
          <div className="time-column">
            <span />
            {["09:00", "10:00", "11:00", "12:00", "13:00", "16:00", "17:00", "18:00"].map((time) => <time key={time}>{time}</time>)}
          </div>
          {doctors.slice(0, 5).map((doctor, doctorIndex) => (
            <div className="doctor-lane" key={doctor.id}>
              <div className="lane-head"><Avatar doctor={doctor} /><span><strong>{doctor.name.replace("Dr ", "")}</strong><small>{doctor.specialty}</small></span></div>
              <div className="lane-slots">
                {doctor.status === "On leave" && <div className="leave-block"><T>ON LEAVE</T></div>}
                {schedule.filter((_, index) => index % 5 === doctorIndex).map((item, index) => (
                  <div className={`calendar-event ${doctor.specialty === "Dermatology" ? "derm" : "ortho"} ${item.status === "Soft hold" ? "soft" : ""}`} style={{ top: `${14 + index * 42}%` }} key={item.patient}>
                    <strong>{item.patient}</strong><small>{item.time} · {item.type}</small>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </article>
    </>
  );
}

function Consultations() {
  const [locked, setLocked] = useState(false);
  const [note, setNote] = useState("Localized pruritic erythematous rash over bilateral forearms for three days. No fever, facial swelling, breathing difficulty, or recent medication change.");
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "local">("idle");
  const { user } = useAuth();

  async function approveNote() {
    setLocked(true);
    setSaveState("saving");
    const { data: membership, error: membershipError } = await supabase
      .from("clinic_memberships")
      .select("clinic_id")
      .eq("user_id", user.id)
      .limit(1)
      .maybeSingle();
    if (membershipError || !membership) {
      setSaveState("local");
      return;
    }
    const { error } = await supabase.from("consultation_notes").insert({
      clinic_id: membership.clinic_id,
      author_id: user.id,
      patient_name_snapshot: "Riya Sharma",
      specialty: "DERMATOLOGY",
      note_state: "APPROVED_LOCKED",
      chief_complaint: note,
      working_diagnosis: "Allergic contact dermatitis",
      prescription: [
        { medicine: "Cetirizine 10 mg", instruction: "Once at night × 5 days" },
        { medicine: "Calamine lotion", instruction: "Apply locally twice daily × 7 days" },
      ],
      follow_up_date: "2026-08-07",
      approved_at: new Date().toISOString(),
    });
    setSaveState(error ? "local" : "saved");
  }
  return (
    <>
      <Header title="Consultation review" subtitle="Doctor-controlled summary approval with visible AI provenance." alerts={1} />
      <section className="consult-layout">
        <article className="panel consult-video">
          <div className="video-stage">
            <div className="video-person doctor-video"><span><T>MK</T></span><small><T>Dr Meera Kapoor</T></small></div>
            <div className="video-person patient-video"><span><T>RS</T></span><small><T>Riya Sharma</T></small></div>
            <div className="recording-chip"><i /> REC · Consent captured</div>
            <div className="video-controls"><button>◖</button><button>▣</button><button className="hangup">×</button></div>
          </div>
          <div className="media-state">
            <span className="success-mark">✓</span>
            <div><strong><T>Recording processed securely</T></strong><small><T>Temporary encrypted media · scheduled for deletion after note approval</T></small></div>
          </div>
          <div className="pipeline-mini">
            {["Audio extracted", "Speakers separated", "Transcript complete", "Draft generated"].map((step) => <span key={step}><i>✓</i>{step}</span>)}
          </div>
        </article>

        <article className="panel note-editor">
          <div className="panel-heading">
            <div><p className="eyebrow"><T>AI CLINICAL DRAFT</T></p><h2><T>Visit summary</T></h2></div>
            <StatusPill tone={locked ? "active" : "warning"}>{locked ? "Locked to EHR" : "Doctor review required"}</StatusPill>
          </div>
          <label>
            <span><T>Chief complaint & history</T></span>
            <textarea value={note} disabled={locked} onChange={(event) => setNote(event.target.value)} />
          </label>
          <div className="note-fields">
            <label><span><T>Working diagnosis</T></span><input defaultValue="Allergic contact dermatitis" disabled={locked} /></label>
            <label><span><T>Follow-up</T></span><input defaultValue="Review in 14 days" disabled={locked} /></label>
          </div>
          <label>
            <span><T>Prescription draft</T></span>
            <div className="rx-box"><strong>1. Cetirizine 10 mg</strong><small><T>Once at night × 5 days</T></small><strong>2. Calamine lotion</strong><small><T>Apply locally twice daily × 7 days</T></small></div>
          </label>
          <div className="safety-banner"><span>!</span><p><strong><T>Clinical safety checkpoint</T></strong><br /><T>AI content is a draft. Diagnosis and medication remain the doctor’s responsibility.</T></p></div>
          <div className="editor-actions">
            <button className="secondary-button" disabled={locked}><T>Save draft</T></button>
            <button className="primary-button" onClick={approveNote} disabled={locked}>{locked ? "Approved & locked" : "Approve, sign & schedule follow-up"}</button>
          </div>
          {saveState !== "idle" && (
            <p className={`record-save-state ${saveState}`}>
              {saveState === "saving" ? "Saving approved note…" : saveState === "saved" ? "✓ Approved note saved to Supabase" : "Approved locally · database migration is still required"}
            </p>
          )}
        </article>
      </section>
    </>
  );
}

function Patients() {
  const [patients, setPatients] = useState<PatientRecord[]>(initialPatients);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [connectionNote, setConnectionNote] = useState("");
  const { user } = useAuth();

  useEffect(() => {
    let active = true;
    async function loadPatients() {
      const { data: membership } = await supabase
        .from("clinic_memberships")
        .select("clinic_id")
        .eq("user_id", user.id)
        .limit(1)
        .maybeSingle();
      if (!membership) return;
      const { data } = await supabase
        .from("patients")
        .select("id,full_name,phone_e164,age,sex,preferred_language,primary_specialty,last_visit_at,allergies")
        .eq("clinic_id", membership.clinic_id)
        .order("created_at", { ascending: false });
      if (!active || !data?.length) return;
      setPatients(data.map((patient) => ({
        id: patient.id,
        name: patient.full_name,
        phone: patient.phone_e164,
        age: String(patient.age ?? "—"),
        sex: patient.sex ?? "Not specified",
        language: patient.preferred_language ?? "Hindi",
        specialty: patient.primary_specialty === "ORTHOPAEDICS" ? "Orthopaedics" : "Dermatology",
        lastVisit: patient.last_visit_at ? new Date(patient.last_visit_at).toLocaleDateString("en-IN") : "New patient",
        allergies: patient.allergies ?? "None reported",
      })));
    }
    loadPatients();
    return () => { active = false; };
  }, [user.id]);

  async function addPatient(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const patient: PatientRecord = {
      id: `PT-${Date.now()}`,
      name: String(form.get("name") ?? ""),
      phone: String(form.get("phone") ?? ""),
      age: String(form.get("age") ?? ""),
      sex: String(form.get("sex") ?? ""),
      language: String(form.get("language") ?? "Hindi"),
      specialty: String(form.get("specialty")) as PatientRecord["specialty"],
      lastVisit: "New patient",
      allergies: String(form.get("allergies") || "None reported"),
    };
    setPatients((current) => [patient, ...current]);
    setShowForm(false);

    const { data: membership } = await supabase
      .from("clinic_memberships")
      .select("clinic_id")
      .eq("user_id", user.id)
      .limit(1)
      .maybeSingle();
    if (!membership) {
      setConnectionNote("Patient retained in this session. Apply the Supabase migration to persist clinical records.");
      return;
    }
    const { error } = await supabase.from("patients").insert({
      clinic_id: membership.clinic_id,
      created_by: user.id,
      full_name: patient.name,
      phone_e164: patient.phone,
      age: Number(patient.age) || null,
      sex: patient.sex,
      preferred_language: patient.language,
      primary_specialty: patient.specialty === "Orthopaedics" ? "ORTHOPAEDICS" : "DERMATOLOGY",
      allergies: patient.allergies,
    });
    setConnectionNote(error ? `Saved for this session · ${error.message}` : "✓ Patient saved securely to Supabase.");
  }

  const filtered = patients.filter((patient) =>
    `${patient.name} ${patient.phone} ${patient.id}`.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <>
      <Header title="Patient records" subtitle="Clinic-owned patient information, available only to authenticated staff." alerts={1} />
      <div className="patient-toolbar">
        <label className="patient-search"><span>⌕</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by patient name, phone or ID" /></label>
        <button className="primary-button" onClick={() => setShowForm(true)}>+ Register patient</button>
      </div>
      {showForm && (
        <form className="panel patient-form" onSubmit={addPatient}>
          <div className="panel-heading"><div><p className="eyebrow"><T>NEW CLINICAL RECORD</T></p><h2><T>Register patient</T></h2></div><button type="button" className="form-close" onClick={() => setShowForm(false)}>×</button></div>
          <div className="patient-form-grid">
            <label><span><T>Full name</T></span><input name="name" required autoComplete="name" placeholder="Patient name" /></label>
            <label><span><T>Mobile number</T></span><input name="phone" required type="tel" placeholder="+91 98765 43210" /></label>
            <label><span><T>Age</T></span><input name="age" required inputMode="numeric" placeholder="34" /></label>
            <label><span><T>Sex</T></span><select name="sex"><option><T>Female</T></option><option><T>Male</T></option><option><T>Other</T></option><option><T>Prefer not to say</T></option></select></label>
            <label><span><T>Preferred language</T></span><select name="language"><option><T>Hindi</T></option><option><T>English</T></option><option><T>Hinglish</T></option></select></label>
            <label><span><T>Primary specialty</T></span><select name="specialty"><option><T>Dermatology</T></option><option><T>Orthopaedics</T></option></select></label>
            <label className="wide"><span><T>Known allergies</T></span><input name="allergies" placeholder="None reported" /></label>
          </div>
          <div className="editor-actions"><button type="button" className="secondary-button" onClick={() => setShowForm(false)}><T>Cancel</T></button><button className="primary-button"><T>Save patient record</T></button></div>
        </form>
      )}
      {connectionNote && <div className="patient-connection-note">{connectionNote}</div>}
      <section className="patient-grid">
        {filtered.map((patient) => (
          <article className="panel patient-card" key={patient.id}>
            <div className="patient-card-top">
              <span className="patient-avatar large">{patient.name.split(" ").map((part) => part[0]).join("").slice(0, 2)}</span>
              <StatusPill tone={patient.specialty === "Dermatology" ? "active" : "lavender"}>{patient.specialty}</StatusPill>
            </div>
            <h2>{patient.name}</h2><p>{patient.id} · {patient.phone}</p>
            <dl><div><dt><T>Age / sex</T></dt><dd>{patient.age} · {patient.sex}</dd></div><div><dt><T>Language</T></dt><dd>{patient.language}</dd></div><div><dt><T>Last visit</T></dt><dd>{patient.lastVisit}</dd></div><div><dt><T>Allergies</T></dt><dd>{patient.allergies}</dd></div></dl>
            <button className="patient-open"><T>Open longitudinal record</T> <span>→</span></button>
          </article>
        ))}
      </section>
      {filtered.length === 0 && <div className="panel empty-state tall"><T>No matching patient records.</T></div>}
    </>
  );
}

function FollowUps() {
  const [sent, setSent] = useState<string[]>([]);
  const items = [
    { id: "FU-201", patient: "Riya Sharma", reason: "Dermatitis review", due: "Due today", doctor: "Dr Meera Kapoor", channel: "WhatsApp", risk: "Routine" },
    { id: "FU-199", patient: "Rajesh Mehta", reason: "Post-injection knee review", due: "2 days overdue", doctor: "Dr Vikram Rao", channel: "WhatsApp", risk: "Priority" },
    { id: "FU-198", patient: "Farah Khan", reason: "Acne medication review", due: "Due tomorrow", doctor: "Dr Kabir Anand", channel: "WhatsApp", risk: "Routine" },
    { id: "FU-194", patient: "Amit Patel", reason: "MRI result discussion", due: "4 days overdue", doctor: "Dr Pranav Iyer", channel: "Staff call", risk: "Priority" },
  ];
  return (
    <>
      <Header title="Follow-up engine" subtitle="Turn approved care plans into trackable, consent-aware patient outreach." alerts={2} />
      <section className="followup-summary">
        <div><span>12</span><p><T>Due today</T></p></div><div><span>5</span><p><T>Overdue</T></p></div><div><span>74%</span><p>30-day completion</p></div><div><span>₹18.5k</span><p><T>Recovered this month</T></p></div>
      </section>
      <article className="panel followup-table-panel">
        <div className="panel-heading"><div><p className="eyebrow"><T>ACTION QUEUE</T></p><h2><T>Patient follow-ups</T></h2></div><button className="secondary-button"><T>Automation rules</T></button></div>
        <div className="followup-table">
          <div className="table-head"><span><T>Patient</T></span><span><T>Care task</T></span><span><T>Owner</T></span><span><T>Channel</T></span><span><T>Status</T></span><span /></div>
          {items.map((item) => (
            <div className="table-row" key={item.id}>
              <span><strong>{item.patient}</strong><small>{item.id}</small></span>
              <span><strong>{item.reason}</strong><small>{item.due}</small></span>
              <span>{item.doctor}</span>
              <span>{item.channel}</span>
              <span><StatusPill tone={item.risk === "Priority" ? "danger" : "neutral"}>{item.risk}</StatusPill></span>
              <span><button className={`row-action ${sent.includes(item.id) ? "sent" : ""}`} onClick={() => setSent((current) => [...current, item.id])}>{sent.includes(item.id) ? "Sent ✓" : "Send reminder"}</button></span>
            </div>
          ))}
        </div>
      </article>
    </>
  );
}

function Doctors({
  doctors,
  onAdd,
  onRemove,
  onStatus,
}: {
  doctors: Doctor[];
  onAdd: (doctor: Omit<Doctor, "id">) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
  onStatus: (id: string, status: Doctor["status"]) => Promise<void>;
}) {
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  async function addDoctor(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") || "New doctor");
    setSaving(true);
    await onAdd({
      name: name.startsWith("Dr ") ? name : `Dr ${name}`,
      initials: name.split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase(),
      specialty: String(form.get("specialty")) as Doctor["specialty"],
      shift: String(form.get("shift")),
      status: "On time",
      accent: "blue",
    });
    setSaving(false);
    setShowForm(false);
  }
  return (
    <>
      <Header title="Doctor management" subtitle="Add, modify or remove doctors and shifts without changing the booking workflow." alerts={1} />
      <div className="section-actions"><div><strong>{doctors.length} active profiles</strong><small><T>Shared clinic calendar · Asia/Kolkata</T></small></div><button className="primary-button" onClick={() => setShowForm(true)}>+ Add doctor</button></div>
      {showForm && (
        <form className="panel add-doctor-form" onSubmit={addDoctor}>
          <label><span><T>Doctor name</T></span><input name="name" required placeholder="e.g. Aditi Sharma" /></label>
          <label><span><T>Specialty</T></span><select name="specialty"><option><T>Dermatology</T></option><option><T>Orthopaedics</T></option></select></label>
          <label><span><T>Shift</T></span><input name="shift" required defaultValue="10:00 AM – 2:00 PM" /></label>
          <button className="secondary-button" type="button" onClick={() => setShowForm(false)}><T>Cancel</T></button>
          <button className="primary-button" type="submit" disabled={saving}>{saving ? "Saving…" : "Save doctor"}</button>
        </form>
      )}
      <section className="doctor-grid">
        {doctors.map((doctor) => (
          <article className="panel doctor-card" key={doctor.id}>
            <div className="doctor-card-head"><Avatar doctor={doctor} /><button aria-label={`More options for ${doctor.name}`}>•••</button></div>
            <h2>{doctor.name}</h2><p>{doctor.specialty}</p>
            <dl><div><dt><T>Today’s shift</T></dt><dd>{doctor.shift}</dd></div><div><dt><T>Appointments</T></dt><dd>{doctor.status === "On leave" ? "0" : "8 scheduled"}</dd></div></dl>
            <div className="doctor-card-actions">
              <select aria-label={`Status for ${doctor.name}`} value={doctor.status} onChange={(event) => onStatus(doctor.id, event.target.value as Doctor["status"])}>
                <option><T>On time</T></option><option><T>Running late</T></option><option><T>On leave</T></option>
              </select>
              <button className="remove-button" onClick={() => onRemove(doctor.id)}><T>Remove</T></button>
            </div>
          </article>
        ))}
      </section>
      <StaffInvitations />
    </>
  );
}

type Invitation = {
  id: string;
  email: string;
  role: string;
  status: string;
  created_at: string;
};

function StaffInvitations() {
  const { t } = useLanguage();
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("RECEPTIONIST");
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [loaded, setLoaded] = useState(false);

  async function refresh() {
    const { data } = await supabase
      .from("staff_invitations")
      .select("id,email,role,status,created_at")
      .eq("status", "PENDING")
      .order("created_at", { ascending: false });
    setInvitations(data ?? []);
    setLoaded(true);
  }

  useEffect(() => {
    let active = true;
    async function loadInvitations() {
      const { data } = await supabase
        .from("staff_invitations")
        .select("id,email,role,status,created_at")
        .eq("status", "PENDING")
        .order("created_at", { ascending: false });
      if (!active) return;
      setInvitations(data ?? []);
      setLoaded(true);
    }
    void loadInvitations();
    return () => {
      active = false;
    };
  }, []);

  async function sendInvite(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSending(true);
    setFeedback("");
    const { error } = await supabase.rpc("invite_staff_member", {
      p_email: email,
      p_role: role,
    });
    if (error) {
      setFeedback(
        error.message.includes("administrators")
          ? "Only clinic administrators can invite staff."
          : error.message,
      );
    } else {
      setEmail("");
      setFeedback("Invitation sent. They can now sign up with this email to join your clinic.");
      await refresh();
    }
    setSending(false);
  }

  async function revoke(id: string) {
    await supabase.rpc("revoke_staff_invitation", { p_invitation_id: id });
    await refresh();
  }

  if (!loaded) return null;

  return (
    <section className="panel staff-invitations">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">TEAM</p>
          <h2><T>Team & invitations</T></h2>
        </div>
      </div>
      <p className="section-note"><T>Invite staff by email; they get the role you set once they sign up.</T></p>
      <form className="invite-form" onSubmit={sendInvite}>
        <label>
          <span><T>Email address</T></span>
          <input
            type="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="staff@clinic.com"
          />
        </label>
        <label>
          <span><T>Role</T></span>
          <select value={role} onChange={(event) => setRole(event.target.value)}>
            <option value="ADMINISTRATOR">{t("Administrator")}</option>
            <option value="RECEPTIONIST">{t("Receptionist")}</option>
            <option value="DOCTOR">{t("Doctor")}</option>
            <option value="FOLLOWUP_STAFF">{t("Follow-up staff")}</option>
          </select>
        </label>
        <button className="primary-button" type="submit" disabled={sending}>
          {sending ? t("Sending…") : t("Send invite")}
        </button>
      </form>
      {feedback && <p className="invite-feedback">{feedback}</p>}
      <div className="invite-list">
        <p className="eyebrow"><T>Pending invitations</T></p>
        {invitations.length === 0 && <div className="empty-state"><T>No pending invitations.</T></div>}
        {invitations.map((invite) => (
          <div className="invite-row" key={invite.id}>
            <span>{invite.email}</span>
            <span className="invite-role">{t(invite.role === "ADMINISTRATOR" ? "Administrator" : invite.role === "RECEPTIONIST" ? "Receptionist" : invite.role === "DOCTOR" ? "Doctor" : "Follow-up staff")}</span>
            <button className="remove-button" onClick={() => revoke(invite.id)}><T>Revoke</T></button>
          </div>
        ))}
      </div>
    </section>
  );
}

function ClinicApp() {
  const [view, setView] = useState<View>("Command centre");
  const [bookings, setBookings] = useState(initialBookings);
  const [doctors, setDoctors] = useState(initialDoctors);
  const [clinicId, setClinicId] = useState<string | null>(null);
  const pendingCount = useMemo(() => bookings.filter((booking) => booking.state === "Needs review").length, [bookings]);
  const [backendState, setBackendState] = useState<"connecting" | "connected" | "setup-needed">("connecting");
  const { user } = useAuth();

  useEffect(() => {
    let active = true;
    async function connectWorkspace() {
      const { data: workspaceId, error } = await supabase.rpc("bootstrap_my_workspace");
      if (!active) return;
      setBackendState(error ? "setup-needed" : "connected");
      if (error || !workspaceId) return;
      setClinicId(workspaceId);
      const [{ data: doctorRows }, { data: bookingRows }] = await Promise.all([
        supabase
          .from("doctors")
          .select("id,display_name,specialty,shift_label,status")
          .eq("clinic_id", workspaceId)
          .eq("active", true)
          .order("created_at"),
        supabase
          .from("bookings")
          .select("id,patient_name_snapshot,doctor_name_snapshot,specialty,starts_at,state,language,intent")
          .eq("clinic_id", workspaceId)
          .order("starts_at")
          .limit(30),
      ]);
      if (!active) return;
      if (doctorRows?.length) {
        setDoctors(doctorRows.map((doctor, index) => ({
          id: doctor.id,
          name: doctor.display_name,
          initials: String(doctor.display_name).replace(/^Dr\s+/i, "").split(" ").map((part: string) => part[0]).join("").slice(0, 2).toUpperCase(),
          specialty: doctor.specialty === "ORTHOPAEDICS" ? "Orthopaedics" : "Dermatology",
          shift: doctor.shift_label,
          status: doctor.status === "ON_LEAVE" ? "On leave" : doctor.status === "RUNNING_LATE" ? "Running late" : "On time",
          accent: ["teal", "blue", "violet", "amber"][index % 4] as Doctor["accent"],
        })));
      }
      if (bookingRows?.length) {
        setBookings(bookingRows.map((booking) => ({
          id: booking.id,
          patient: booking.patient_name_snapshot,
          phone: "Stored in patient record",
          doctor: booking.doctor_name_snapshot,
          specialty: booking.specialty === "ORTHOPAEDICS" ? "Orthopaedics" : "Dermatology",
          time: new Date(booking.starts_at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }),
          language: booking.language === "English" ? "English" : "Hindi",
          intent: booking.intent ?? "Clinic visit",
          confidence: 100,
          state: booking.state === "APPROVED" || booking.state === "CONFIRMED" ? "Approved" : booking.state === "REJECTED" || booking.state === "CANCELLED" ? "Rejected" : "Needs review",
        })));
      }
    }
    connectWorkspace();
    return () => {
      active = false;
    };
  }, [user.id]);

  function setBookingState(id: string, state: BookingState) {
    setBookings((current) => current.map((booking) => booking.id === id ? { ...booking, state } : booking));
    if (/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(id)) {
      void supabase
        .from("bookings")
        .update({
          state: state === "Approved" ? "APPROVED" : state === "Rejected" ? "REJECTED" : "REVIEW_REQUESTED",
          reviewed_by: user.id,
          reviewed_at: new Date().toISOString(),
        })
        .eq("id", id);
    }
  }

  async function addDoctor(doctor: Omit<Doctor, "id">) {
    if (!clinicId) {
      setDoctors((current) => [...current, { ...doctor, id: `DR-${Date.now()}` }]);
      return;
    }
    const { data, error } = await supabase
      .from("doctors")
      .insert({
        clinic_id: clinicId,
        display_name: doctor.name,
        specialty: doctor.specialty === "Orthopaedics" ? "ORTHOPAEDICS" : "DERMATOLOGY",
        shift_label: doctor.shift,
        status: "ON_TIME",
        created_by: user.id,
      })
      .select("id")
      .single();
    setDoctors((current) => [...current, { ...doctor, id: error || !data ? `DR-${Date.now()}` : data.id }]);
  }

  async function removeDoctor(id: string) {
    setDoctors((current) => current.filter((doctor) => doctor.id !== id));
    if (/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(id)) {
      await supabase.from("doctors").update({ active: false }).eq("id", id);
    }
  }

  async function updateDoctorStatus(id: string, status: Doctor["status"]) {
    setDoctors((current) => current.map((doctor) => doctor.id === id ? { ...doctor, status } : doctor));
    if (/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(id)) {
      await supabase.from("doctors").update({
        status: status === "On leave" ? "ON_LEAVE" : status === "Running late" ? "RUNNING_LATE" : "ON_TIME",
      }).eq("id", id);
    }
  }

  function createDemoDraft() {
    const next = initialBookings[0];
    setBookings((current) => current.some((booking) => booking.id === next.id) ? current.map((booking) => booking.id === next.id ? { ...booking, state: "Needs review" } : booking) : [next, ...current]);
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
        <div className={`backend-ribbon ${backendState}`}>
          <span />
          {backendState === "connecting"
            ? "Connecting secure clinic data…"
            : backendState === "connected"
              ? "Supabase clinic data connected"
              : "Authentication is live · Apply the supplied Supabase migration to activate clinical records"}
        </div>
        {view === "Command centre" && <CommandCentre bookings={bookings} doctors={doctors} onNavigate={setView} />}
        {view === "Voice desk" && <VoiceDesk onDraft={createDemoDraft} />}
        {view === "Approvals" && <Approvals bookings={bookings} setBookingState={setBookingState} />}
        {view === "Clinic calendar" && <ClinicCalendar doctors={doctors} />}
        {view === "Consultations" && <Consultations />}
        {view === "Patients" && <Patients />}
        {view === "Follow-ups" && <FollowUps />}
        {view === "Doctors" && <Doctors doctors={doctors} onAdd={addDoctor} onRemove={removeDoctor} onStatus={updateDoctorStatus} />}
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
        <ClinicApp />
      </AuthGate>
    </LanguageProvider>
  );
}
