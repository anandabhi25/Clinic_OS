import type {
  ActionResult,
  AuditEntry,
  Booking,
  ClinicAutomationRules,
  ConsultationNote,
  Doctor,
  DoctorStatus,
  FollowUpStatus,
  FollowUpTask,
  Patient,
  Specialty,
  StaffInvitation,
  StaffRole,
} from "../types.ts";
import {
  isValidBookingTransition,
  validateBookingSlot,
} from "../domain/bookings.ts";
import {
  addDaysToIstDate,
  addMinutesToIso,
  buildIstIso,
  getIstDateKey,
  isValidPhone,
  normalizeIndianPhone,
} from "../domain/ist-time.ts";
import { computeNoteContentHash, validateNoteForSign } from "../domain/notes.ts";
import {
  canApproveBookings,
  canInviteStaff,
  canManageAutomationRules,
  canManageDoctors,
} from "../domain/permissions.ts";
import {
  DEFAULT_AUTOMATION_RULES,
  type ActorContext,
  type ClinicRepository,
  type ClinicSnapshot,
  type CreateBookingInput,
  type CreateFollowUpInput,
  type RegisterPatientInput,
  type SaveNoteInput,
} from "./clinic-repository.ts";

const ACCENTS: readonly Doctor["accent"][] = [
  "mint",
  "blue",
  "amber",
  "violet",
  "rose",
];

function computeInitials(name: string): string {
  return name
    .replace(/^Dr\.?\s+/i, "")
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase() || "DR";
}

function makeId(prefix: string): string {
  const rand =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(16).slice(2, 10);
  return `${prefix}-${rand}`;
}

export function buildDemoSandboxSnapshot(
  clinicName = "Saarthi Clinic",
  role: StaffRole = "ADMINISTRATOR",
): ClinicSnapshot {
  const clinicId = "sandbox-clinic-1";
  const today = getIstDateKey();
  const tomorrow = addDaysToIstDate(today, 1);
  const inTwoDays = addDaysToIstDate(today, 2);
  const twoDaysAgo = addDaysToIstDate(today, -2);
  const fourDaysAgo = addDaysToIstDate(today, -4);
  const nowIso = new Date().toISOString();

  const doctors: Doctor[] = [
    {
      id: "doc-meera",
      clinicId,
      displayName: "Dr Meera Kapoor",
      initials: "MK",
      specialty: "DERMATOLOGY",
      shiftLabel: "10:00 AM – 2:00 PM",
      status: "ON_TIME",
      active: true,
      accent: "mint",
    },
    {
      id: "doc-vikram",
      clinicId,
      displayName: "Dr Vikram Rao",
      initials: "VR",
      specialty: "ORTHOPAEDICS",
      shiftLabel: "4:00 PM – 8:00 PM",
      status: "RUNNING_LATE",
      active: true,
      accent: "blue",
    },
    {
      id: "doc-kabir",
      clinicId,
      displayName: "Dr Kabir Anand",
      initials: "KA",
      specialty: "DERMATOLOGY",
      shiftLabel: "9:30 AM – 1:30 PM",
      status: "ON_TIME",
      active: true,
      accent: "amber",
    },
    {
      id: "doc-naina",
      clinicId,
      displayName: "Dr Naina Singh",
      initials: "NS",
      specialty: "ORTHOPAEDICS",
      shiftLabel: "11:00 AM – 3:00 PM",
      status: "ON_LEAVE",
      active: true,
      accent: "violet",
    },
    {
      id: "doc-pranav",
      clinicId,
      displayName: "Dr Pranav Iyer",
      initials: "PI",
      specialty: "ORTHOPAEDICS",
      shiftLabel: "5:00 PM – 9:00 PM",
      status: "ON_TIME",
      active: true,
      accent: "rose",
    },
  ];

  const patients: Patient[] = [
    {
      id: "pt-riya",
      clinicId,
      fullName: "Riya Sharma",
      phoneE164: "+919820104312",
      age: 29,
      sex: "Female",
      preferredLanguage: "Hindi",
      primarySpecialty: "DERMATOLOGY",
      allergies: "None reported",
      whatsappConsent: true,
      lastVisitAt: buildIstIso(twoDaysAgo, "11:00"),
      createdAt: buildIstIso(fourDaysAgo, "09:30"),
    },
    {
      id: "pt-arjun",
      clinicId,
      fullName: "Arjun Verma",
      phoneE164: "+918765402091",
      age: 34,
      sex: "Male",
      preferredLanguage: "English",
      primarySpecialty: "ORTHOPAEDICS",
      allergies: "Penicillin",
      whatsappConsent: true,
      lastVisitAt: buildIstIso(fourDaysAgo, "16:30"),
      createdAt: buildIstIso(fourDaysAgo, "16:00"),
    },
    {
      id: "pt-sunita",
      clinicId,
      fullName: "Sunita Yadav",
      phoneE164: "+919911008864",
      age: 42,
      sex: "Female",
      preferredLanguage: "Hindi",
      primarySpecialty: "DERMATOLOGY",
      allergies: "None reported",
      whatsappConsent: false,
      lastVisitAt: buildIstIso(fourDaysAgo, "10:15"),
      createdAt: buildIstIso(fourDaysAgo, "10:00"),
    },
    {
      id: "pt-dev",
      clinicId,
      fullName: "Dev Malhotra",
      phoneE164: "+919811223344",
      age: 46,
      sex: "Male",
      preferredLanguage: "Hinglish",
      primarySpecialty: "ORTHOPAEDICS",
      allergies: "NSAID gastritis",
      whatsappConsent: true,
      lastVisitAt: null,
      createdAt: buildIstIso(twoDaysAgo, "12:00"),
    },
    {
      id: "pt-anaya",
      clinicId,
      fullName: "Anaya Joshi",
      phoneE164: "+919822334455",
      age: 25,
      sex: "Female",
      preferredLanguage: "English",
      primarySpecialty: "DERMATOLOGY",
      allergies: "None reported",
      whatsappConsent: true,
      lastVisitAt: buildIstIso(twoDaysAgo, "09:30"),
      createdAt: buildIstIso(fourDaysAgo, "09:00"),
    },
  ];

  const bookings: Booking[] = [
    {
      id: "bk-1048",
      clinicId,
      patientId: "pt-riya",
      doctorId: "doc-meera",
      patientName: "Riya Sharma",
      patientPhone: "+919820104312",
      doctorName: "Dr Meera Kapoor",
      specialty: "DERMATOLOGY",
      startsAt: buildIstIso(today, "17:30"),
      endsAt: buildIstIso(today, "17:50"),
      state: "REVIEW_REQUESTED",
      source: "VOICE_AI",
      visitType: "AI draft",
      language: "Hindi",
      intent: "Itchy rash on forearms for three days",
      confidence: 96,
      checkedIn: false,
      rejectionReason: null,
      notificationStatus: "NOT_SENT",
      reviewedBy: null,
      reviewedAt: null,
      createdAt: nowIso,
    },
    {
      id: "bk-1047",
      clinicId,
      patientId: "pt-arjun",
      doctorId: "doc-vikram",
      patientName: "Arjun Verma",
      patientPhone: "+918765402091",
      doctorName: "Dr Vikram Rao",
      specialty: "ORTHOPAEDICS",
      startsAt: buildIstIso(today, "18:00"),
      endsAt: buildIstIso(today, "18:20"),
      state: "REVIEW_REQUESTED",
      source: "VOICE_AI",
      visitType: "AI draft",
      language: "English",
      intent: "Knee pain after a weekend football injury",
      confidence: 91,
      checkedIn: false,
      rejectionReason: null,
      notificationStatus: "NOT_SENT",
      reviewedBy: null,
      reviewedAt: null,
      createdAt: nowIso,
    },
    {
      id: "bk-1040",
      clinicId,
      patientId: "pt-anaya",
      doctorId: "doc-kabir",
      patientName: "Anaya Joshi",
      patientPhone: "+919822334455",
      doctorName: "Dr Kabir Anand",
      specialty: "DERMATOLOGY",
      startsAt: buildIstIso(today, "09:30"),
      endsAt: buildIstIso(today, "09:50"),
      state: "CONFIRMED",
      source: "STAFF",
      visitType: "Follow-up",
      language: "English",
      intent: "Acne scar review",
      confidence: 100,
      checkedIn: true,
      rejectionReason: null,
      notificationStatus: "QUEUED_SANDBOX",
      reviewedBy: "sandbox_seed",
      reviewedAt: nowIso,
      createdAt: nowIso,
    },
    {
      id: "bk-1041",
      clinicId,
      patientId: "pt-dev",
      doctorId: "doc-naina",
      patientName: "Dev Malhotra",
      patientPhone: "+919811223344",
      doctorName: "Dr Naina Singh",
      specialty: "ORTHOPAEDICS",
      startsAt: buildIstIso(today, "11:15"),
      endsAt: buildIstIso(today, "11:45"),
      state: "CONFIRMED",
      source: "STAFF",
      visitType: "New patient",
      language: "Hinglish",
      intent: "Chronic right knee stiffness",
      confidence: 100,
      checkedIn: false,
      rejectionReason: null,
      notificationStatus: "QUEUED_SANDBOX",
      reviewedBy: "sandbox_seed",
      reviewedAt: nowIso,
      createdAt: nowIso,
    },
    {
      id: "bk-1042",
      clinicId,
      patientId: "pt-sunita",
      doctorId: "doc-kabir",
      patientName: "Sunita Yadav",
      patientPhone: "+919911008864",
      doctorName: "Dr Kabir Anand",
      specialty: "DERMATOLOGY",
      startsAt: buildIstIso(tomorrow, "11:15"),
      endsAt: buildIstIso(tomorrow, "11:35"),
      state: "CONFIRMED",
      source: "VOICE_AI",
      visitType: "Follow-up",
      language: "Hindi",
      intent: "Follow-up for acne medication",
      confidence: 98,
      checkedIn: false,
      rejectionReason: null,
      notificationStatus: "QUEUED_SANDBOX",
      reviewedBy: "sandbox_seed",
      reviewedAt: nowIso,
      createdAt: nowIso,
    },
    {
      id: "bk-1043",
      clinicId,
      patientId: "pt-arjun",
      doctorId: "doc-pranav",
      patientName: "Arjun Verma",
      patientPhone: "+918765402091",
      doctorName: "Dr Pranav Iyer",
      specialty: "ORTHOPAEDICS",
      startsAt: buildIstIso(inTwoDays, "17:00"),
      endsAt: buildIstIso(inTwoDays, "17:20"),
      state: "CONFIRMED",
      source: "STAFF",
      visitType: "Procedure review",
      language: "English",
      intent: "MRI report walkthrough",
      confidence: 100,
      checkedIn: false,
      rejectionReason: null,
      notificationStatus: "QUEUED_SANDBOX",
      reviewedBy: "sandbox_seed",
      reviewedAt: nowIso,
      createdAt: nowIso,
    },
  ];

  const notes: ConsultationNote[] = [
    {
      id: "note-seed-1",
      clinicId,
      patientId: "pt-arjun",
      bookingId: null,
      patientName: "Arjun Verma",
      authorId: "doc-vikram",
      authorName: "Dr Vikram Rao",
      specialty: "ORTHOPAEDICS",
      noteState: "APPROVED_LOCKED",
      chiefComplaint: "Medial right knee pain after twisting injury during football.",
      workingDiagnosis: "Suspected Grade 1 MCL sprain",
      prescription: [
        {
          id: "rx-seed-1",
          medicine: "Aceclofenac 100 mg + Paracetamol 325 mg",
          instruction: "Twice daily after meals",
          duration: "5 days",
        },
        {
          id: "rx-seed-2",
          medicine: "Hinged knee brace + RICE protocol",
          instruction: "Wear while walking",
          duration: "14 days",
        },
      ],
      followUpDate: addDaysToIstDate(today, 2),
      followUpReason: "Review knee stability and MRI",
      followUpPriority: "PRIORITY",
      approvedAt: buildIstIso(fourDaysAgo, "17:05"),
      signedBy: "doc-vikram",
      contentHash: "a1b2c3d4e5f60718293a4b5c6d7e8f90123456789abcdef0123456789abcdef0",
      createdAt: buildIstIso(fourDaysAgo, "16:40"),
      updatedAt: buildIstIso(fourDaysAgo, "17:05"),
    },
  ];

  const followUps: FollowUpTask[] = [
    {
      id: "fu-201",
      clinicId,
      patientId: "pt-riya",
      doctorId: "doc-meera",
      sourceNoteId: null,
      patientName: "Riya Sharma",
      patientPhone: "+919820104312",
      doctorName: "Dr Meera Kapoor",
      reason: "Dermatitis response check",
      dueAt: buildIstIso(today, "10:00"),
      state: "DUE",
      priority: "ROUTINE",
      channel: "WHATSAPP",
      outreachNote: null,
      lastContactedAt: null,
      completedAt: null,
      createdAt: buildIstIso(twoDaysAgo, "12:00"),
    },
    {
      id: "fu-199",
      clinicId,
      patientId: "pt-arjun",
      doctorId: "doc-vikram",
      sourceNoteId: "note-seed-1",
      patientName: "Arjun Verma",
      patientPhone: "+918765402091",
      doctorName: "Dr Vikram Rao",
      reason: "Post-sprain knee stability & MRI check",
      dueAt: buildIstIso(twoDaysAgo, "11:00"),
      state: "DUE",
      priority: "PRIORITY",
      channel: "WHATSAPP",
      outreachNote: null,
      lastContactedAt: null,
      completedAt: null,
      createdAt: buildIstIso(fourDaysAgo, "17:05"),
    },
    {
      id: "fu-198",
      clinicId,
      patientId: "pt-sunita",
      doctorId: "doc-kabir",
      sourceNoteId: null,
      patientName: "Sunita Yadav",
      patientPhone: "+919911008864",
      doctorName: "Dr Kabir Anand",
      reason: "Acne topical tolerance follow-up",
      dueAt: buildIstIso(tomorrow, "11:00"),
      state: "SCHEDULED",
      priority: "ROUTINE",
      channel: "SMS",
      outreachNote: null,
      lastContactedAt: null,
      completedAt: null,
      createdAt: buildIstIso(fourDaysAgo, "11:00"),
    },
    {
      id: "fu-195",
      clinicId,
      patientId: "pt-anaya",
      doctorId: "doc-kabir",
      sourceNoteId: null,
      patientName: "Anaya Joshi",
      patientPhone: "+919822334455",
      doctorName: "Dr Kabir Anand",
      reason: "Peel post-care check-in",
      dueAt: buildIstIso(twoDaysAgo, "15:00"),
      state: "COMPLETED",
      priority: "ROUTINE",
      channel: "WHATSAPP",
      outreachNote: "Patient confirmed improvement and booked review.",
      lastContactedAt: buildIstIso(twoDaysAgo, "15:30"),
      completedAt: buildIstIso(twoDaysAgo, "16:00"),
      createdAt: buildIstIso(fourDaysAgo, "10:00"),
    },
  ];

  return {
    workspace: {
      clinicId,
      clinicName,
      timezone: "Asia/Kolkata",
      role,
      isOwner: role === "ADMINISTRATOR",
    },
    doctors,
    patients,
    bookings,
    notes,
    followUps,
    invitations: [],
    auditLog: [
      {
        id: "aud-1",
        clinicId,
        actorId: "system",
        actorName: "Preview Sandbox",
        action: "sandbox.initialized",
        entityType: "clinic",
        entityId: clinicId,
        metadata: { seed: "demo" },
        occurredAt: nowIso,
      },
    ],
    automationRules: { ...DEFAULT_AUTOMATION_RULES },
  };
}

export function buildEmptySandboxSnapshot(
  clinicName = "Saarthi Clinic",
  role: StaffRole = "ADMINISTRATOR",
): ClinicSnapshot {
  return {
    workspace: {
      clinicId: "sandbox-clinic-1",
      clinicName,
      timezone: "Asia/Kolkata",
      role,
      isOwner: role === "ADMINISTRATOR",
    },
    doctors: [],
    patients: [],
    bookings: [],
    notes: [],
    followUps: [],
    invitations: [],
    auditLog: [],
    automationRules: { ...DEFAULT_AUTOMATION_RULES },
  };
}

export function createSandboxRepository(options?: {
  seed?: "demo" | "empty";
  storageKey?: string;
  clinicName?: string;
  role?: StaffRole;
}): ClinicRepository & {
  resetDemo(): ClinicSnapshot;
  clearToEmpty(): ClinicSnapshot;
  syncRole(role: StaffRole, clinicName?: string): void;
} {
  const storageKey = options?.storageKey;
  const clinicName = options?.clinicName ?? "Saarthi Clinic";
  const initialRole = options?.role ?? "ADMINISTRATOR";
  const idempotencyMap = new Map<string, string>();

  function loadInitial(): ClinicSnapshot {
    if (storageKey && typeof window !== "undefined") {
      try {
        const raw = window.localStorage.getItem(storageKey);
        if (raw) {
          const parsed = JSON.parse(raw) as ClinicSnapshot;
          if (parsed && parsed.workspace && Array.isArray(parsed.bookings)) {
            return {
              ...parsed,
              workspace: {
                ...parsed.workspace,
                clinicName,
                role: initialRole,
                isOwner: initialRole === "ADMINISTRATOR",
              },
            };
          }
        }
      } catch {
        // fall through to fresh seed
      }
    }
    return options?.seed === "empty"
      ? buildEmptySandboxSnapshot(clinicName, initialRole)
      : buildDemoSandboxSnapshot(clinicName, initialRole);
  }

  let state: ClinicSnapshot = loadInitial();

  function persist() {
    if (!storageKey || typeof window === "undefined") return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(state));
    } catch {
      // ignore storage quota errors in sandbox
    }
  }

  function recordAudit(
    actor: ActorContext,
    action: string,
    entityType: string,
    entityId: string,
    metadata: Record<string, unknown> = {},
  ) {
    const entry: AuditEntry = {
      id: makeId("aud"),
      clinicId: state.workspace.clinicId,
      actorId: actor.id,
      actorName: actor.name,
      action,
      entityType,
      entityId,
      metadata,
      occurredAt: new Date().toISOString(),
    };
    state = { ...state, auditLog: [entry, ...state.auditLog].slice(0, 150) };
  }

  return {
    mode: "sandbox",

    syncRole(role: StaffRole, nextClinicName?: string) {
      state = {
        ...state,
        workspace: {
          ...state.workspace,
          role,
          isOwner: role === "ADMINISTRATOR",
          clinicName: nextClinicName ?? state.workspace.clinicName,
        },
      };
      persist();
    },

    resetDemo() {
      idempotencyMap.clear();
      state = buildDemoSandboxSnapshot(
        state.workspace.clinicName,
        state.workspace.role,
      );
      persist();
      return structuredClone(state);
    },

    clearToEmpty() {
      idempotencyMap.clear();
      state = buildEmptySandboxSnapshot(
        state.workspace.clinicName,
        state.workspace.role,
      );
      persist();
      return structuredClone(state);
    },

    async loadAll() {
      return { ok: true, data: structuredClone(state) };
    },

    async createBooking(
      input: CreateBookingInput,
      actor: ActorContext,
    ): Promise<ActionResult<Booking>> {
      if (input.idempotencyKey && idempotencyMap.has(input.idempotencyKey)) {
        const existingId = idempotencyMap.get(input.idempotencyKey);
        const existing = state.bookings.find((b) => b.id === existingId);
        if (existing) return { ok: true, data: structuredClone(existing) };
      }

      const doctor =
        state.doctors.find((d) => d.id === input.doctorId && d.active) ?? null;
      const check = validateBookingSlot({
        doctor,
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        existingBookings: state.bookings,
      });
      if (!check.ok) {
        return { ok: false, error: check.error, code: check.code };
      }

      const now = new Date().toISOString();
      const created: Booking = {
        id: makeId("bk"),
        clinicId: state.workspace.clinicId,
        patientId: input.patientId,
        doctorId: input.doctorId,
        patientName: input.patientName.trim(),
        patientPhone: normalizeIndianPhone(input.patientPhone),
        doctorName: doctor?.displayName ?? input.doctorName,
        specialty: doctor?.specialty ?? input.specialty,
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        state: input.state,
        source: input.source,
        visitType: input.visitType,
        language: input.language,
        intent: input.intent.trim(),
        confidence: input.confidence ?? 100,
        checkedIn: false,
        rejectionReason: null,
        notificationStatus:
          input.state === "CONFIRMED" ? "QUEUED_SANDBOX" : "NOT_SENT",
        reviewedBy: input.state === "CONFIRMED" ? actor.id : null,
        reviewedAt: input.state === "CONFIRMED" ? now : null,
        createdAt: now,
      };

      state = {
        ...state,
        bookings: [...state.bookings, created].sort((a, b) =>
          a.startsAt.localeCompare(b.startsAt),
        ),
      };
      if (input.idempotencyKey) {
        idempotencyMap.set(input.idempotencyKey, created.id);
      }
      recordAudit(actor, "booking.created", "booking", created.id, {
        state: created.state,
        doctorName: created.doctorName,
        startsAt: created.startsAt,
      });
      persist();
      return { ok: true, data: structuredClone(created) };
    },

    async approveBooking(bookingId: string, actor: ActorContext) {
      if (!canApproveBookings(actor.role)) {
        return {
          ok: false,
          code: "FORBIDDEN_ROLE",
          error: "Your role cannot approve clinic bookings.",
        };
      }
      const existing = state.bookings.find((b) => b.id === bookingId);
      if (!existing) {
        return { ok: false, code: "NOT_FOUND", error: "Booking not found." };
      }
      if (!isValidBookingTransition(existing.state, "CONFIRMED")) {
        return {
          ok: false,
          code: "INVALID_TRANSITION",
          error: `Cannot approve a booking in ${existing.state} state.`,
        };
      }
      const doctor =
        state.doctors.find((d) => d.id === existing.doctorId && d.active) ?? null;
      const check = validateBookingSlot({
        doctor,
        startsAt: existing.startsAt,
        endsAt: existing.endsAt,
        existingBookings: state.bookings,
        ignoreBookingId: existing.id,
      });
      if (!check.ok) {
        return { ok: false, error: check.error, code: check.code };
      }

      const now = new Date().toISOString();
      const updated: Booking = {
        ...existing,
        state: "CONFIRMED",
        rejectionReason: null,
        reviewedBy: actor.id,
        reviewedAt: now,
        notificationStatus: "QUEUED_SANDBOX",
      };
      state = {
        ...state,
        bookings: state.bookings.map((b) => (b.id === bookingId ? updated : b)),
      };
      recordAudit(actor, "booking.approved", "booking", bookingId, {
        patientName: updated.patientName,
        doctorName: updated.doctorName,
        startsAt: updated.startsAt,
      });
      persist();
      return { ok: true, data: structuredClone(updated) };
    },

    async rejectBooking(bookingId: string, reason: string, actor: ActorContext) {
      if (!canApproveBookings(actor.role)) {
        return {
          ok: false,
          code: "FORBIDDEN_ROLE",
          error: "Your role cannot reject clinic bookings.",
        };
      }
      const existing = state.bookings.find((b) => b.id === bookingId);
      if (!existing) {
        return { ok: false, code: "NOT_FOUND", error: "Booking not found." };
      }
      if (!isValidBookingTransition(existing.state, "REJECTED")) {
        return {
          ok: false,
          code: "INVALID_TRANSITION",
          error: `Cannot reject a booking in ${existing.state} state.`,
        };
      }
      const updated: Booking = {
        ...existing,
        state: "REJECTED",
        rejectionReason: reason.trim() || "Rejected by clinic staff",
        reviewedBy: actor.id,
        reviewedAt: new Date().toISOString(),
      };
      state = {
        ...state,
        bookings: state.bookings.map((b) => (b.id === bookingId ? updated : b)),
      };
      recordAudit(actor, "booking.rejected", "booking", bookingId, {
        reason: updated.rejectionReason,
      });
      persist();
      return { ok: true, data: structuredClone(updated) };
    },

    async returnBookingToReview(bookingId: string, actor: ActorContext) {
      if (!canApproveBookings(actor.role)) {
        return {
          ok: false,
          code: "FORBIDDEN_ROLE",
          error: "Your role cannot reopen booking reviews.",
        };
      }
      const existing = state.bookings.find((b) => b.id === bookingId);
      if (!existing) {
        return { ok: false, code: "NOT_FOUND", error: "Booking not found." };
      }
      if (!isValidBookingTransition(existing.state, "REVIEW_REQUESTED")) {
        return {
          ok: false,
          code: "INVALID_TRANSITION",
          error: `Completed bookings cannot be returned to review.`,
        };
      }
      const updated: Booking = {
        ...existing,
        state: "REVIEW_REQUESTED",
        rejectionReason: null,
        reviewedBy: null,
        reviewedAt: null,
      };
      state = {
        ...state,
        bookings: state.bookings.map((b) => (b.id === bookingId ? updated : b)),
      };
      recordAudit(actor, "booking.returned_to_review", "booking", bookingId);
      persist();
      return { ok: true, data: structuredClone(updated) };
    },

    async rescheduleBooking(
      bookingId: string,
      next: { doctorId: string; startsAt: string; endsAt: string; approve?: boolean },
      actor: ActorContext,
    ) {
      const existing = state.bookings.find((b) => b.id === bookingId);
      if (!existing) {
        return { ok: false, code: "NOT_FOUND", error: "Booking not found." };
      }
      const doctor =
        state.doctors.find((d) => d.id === next.doctorId && d.active) ?? null;
      if (!doctor) {
        return { ok: false, code: "NOT_FOUND", error: "Selected doctor not found." };
      }
      const check = validateBookingSlot({
        doctor,
        startsAt: next.startsAt,
        endsAt: next.endsAt,
        existingBookings: state.bookings,
        ignoreBookingId: bookingId,
      });
      if (!check.ok) {
        return { ok: false, error: check.error, code: check.code };
      }

      const now = new Date().toISOString();
      const updated: Booking = {
        ...existing,
        doctorId: doctor.id,
        doctorName: doctor.displayName,
        specialty: doctor.specialty,
        startsAt: next.startsAt,
        endsAt: next.endsAt,
        state: next.approve ? "CONFIRMED" : existing.state,
        reviewedBy: next.approve ? actor.id : existing.reviewedBy,
        reviewedAt: next.approve ? now : existing.reviewedAt,
        notificationStatus: next.approve
          ? "QUEUED_SANDBOX"
          : existing.notificationStatus,
      };
      state = {
        ...state,
        bookings: state.bookings
          .map((b) => (b.id === bookingId ? updated : b))
          .sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
      };
      recordAudit(actor, "booking.rescheduled", "booking", bookingId, {
        doctorName: doctor.displayName,
        startsAt: next.startsAt,
        approved: Boolean(next.approve),
      });
      persist();
      return { ok: true, data: structuredClone(updated) };
    },

    async updateBookingStatus(
      bookingId: string,
      nextState: "CONFIRMED" | "COMPLETED" | "CANCELLED",
      actor: ActorContext,
    ) {
      const existing = state.bookings.find((b) => b.id === bookingId);
      if (!existing) {
        return { ok: false, code: "NOT_FOUND", error: "Booking not found." };
      }
      if (!isValidBookingTransition(existing.state, nextState)) {
        return {
          ok: false,
          code: "INVALID_TRANSITION",
          error: `Cannot move booking from ${existing.state} to ${nextState}.`,
        };
      }
      const updated: Booking = { ...existing, state: nextState };
      state = {
        ...state,
        bookings: state.bookings.map((b) => (b.id === bookingId ? updated : b)),
      };
      recordAudit(actor, `booking.${nextState.toLowerCase()}`, "booking", bookingId);
      persist();
      return { ok: true, data: structuredClone(updated) };
    },

    async toggleBookingCheckIn(
      bookingId: string,
      checkedIn: boolean,
      actor: ActorContext,
    ) {
      const existing = state.bookings.find((b) => b.id === bookingId);
      if (!existing) {
        return { ok: false, code: "NOT_FOUND", error: "Booking not found." };
      }
      const updated: Booking = { ...existing, checkedIn };
      state = {
        ...state,
        bookings: state.bookings.map((b) => (b.id === bookingId ? updated : b)),
      };
      recordAudit(
        actor,
        checkedIn ? "booking.checked_in" : "booking.check_in_reverted",
        "booking",
        bookingId,
      );
      persist();
      return { ok: true, data: structuredClone(updated) };
    },

    async registerPatient(input: RegisterPatientInput, actor: ActorContext) {
      const normalizedPhone = normalizeIndianPhone(input.phoneE164);
      if (!isValidPhone(normalizedPhone)) {
        return {
          ok: false,
          code: "INVALID_PHONE",
          error: "Enter a valid 10-digit Indian mobile number or E.164 number.",
        };
      }
      const duplicate = state.patients.find(
        (p) => p.phoneE164 === normalizedPhone,
      );
      if (duplicate) {
        return {
          ok: false,
          code: "DUPLICATE_PATIENT",
          error: `A patient with ${normalizedPhone} already exists (${duplicate.fullName}).`,
        };
      }
      const created: Patient = {
        id: makeId("pt"),
        clinicId: state.workspace.clinicId,
        fullName: input.fullName.trim(),
        phoneE164: normalizedPhone,
        age: input.age,
        sex: input.sex || "Not specified",
        preferredLanguage: input.preferredLanguage,
        primarySpecialty: input.primarySpecialty,
        allergies: input.allergies.trim() || "None reported",
        whatsappConsent: input.whatsappConsent,
        lastVisitAt: null,
        createdAt: new Date().toISOString(),
      };
      state = { ...state, patients: [created, ...state.patients] };
      recordAudit(actor, "patient.registered", "patient", created.id, {
        fullName: created.fullName,
      });
      persist();
      return { ok: true, data: structuredClone(created) };
    },

    async updatePatient(
      patientId: string,
      patch: Partial<RegisterPatientInput>,
      actor: ActorContext,
    ) {
      const existing = state.patients.find((p) => p.id === patientId);
      if (!existing) {
        return { ok: false, code: "NOT_FOUND", error: "Patient not found." };
      }
      const nextPhone = patch.phoneE164
        ? normalizeIndianPhone(patch.phoneE164)
        : existing.phoneE164;
      if (!isValidPhone(nextPhone)) {
        return {
          ok: false,
          code: "INVALID_PHONE",
          error: "Enter a valid phone number.",
        };
      }
      const updated: Patient = {
        ...existing,
        fullName: patch.fullName?.trim() || existing.fullName,
        phoneE164: nextPhone,
        age: patch.age !== undefined ? patch.age : existing.age,
        sex: patch.sex ?? existing.sex,
        preferredLanguage: patch.preferredLanguage ?? existing.preferredLanguage,
        primarySpecialty: patch.primarySpecialty ?? existing.primarySpecialty,
        allergies:
          patch.allergies !== undefined
            ? patch.allergies.trim() || "None reported"
            : existing.allergies,
        whatsappConsent:
          patch.whatsappConsent !== undefined
            ? patch.whatsappConsent
            : existing.whatsappConsent,
      };
      state = {
        ...state,
        patients: state.patients.map((p) => (p.id === patientId ? updated : p)),
      };
      recordAudit(actor, "patient.updated", "patient", patientId);
      persist();
      return { ok: true, data: structuredClone(updated) };
    },

    async saveNoteDraft(input: SaveNoteInput, actor: ActorContext) {
      const now = new Date().toISOString();
      if (input.noteId) {
        const existing = state.notes.find((n) => n.id === input.noteId);
        if (!existing) {
          return { ok: false, code: "NOT_FOUND", error: "Draft note not found." };
        }
        if (existing.noteState === "APPROVED_LOCKED") {
          return {
            ok: false,
            code: "NOTE_LOCKED",
            error: "Signed clinical notes are immutable and cannot be edited.",
          };
        }
        const updated: ConsultationNote = {
          ...existing,
          patientId: input.patientId,
          bookingId: input.bookingId,
          patientName: input.patientName.trim(),
          specialty: input.specialty,
          chiefComplaint: input.chiefComplaint.trim(),
          workingDiagnosis: input.workingDiagnosis.trim(),
          prescription: input.prescription,
          followUpDate: input.followUpDate || null,
          followUpReason: input.followUpReason.trim(),
          followUpPriority: input.followUpPriority,
          updatedAt: now,
        };
        state = {
          ...state,
          notes: state.notes.map((n) => (n.id === existing.id ? updated : n)),
        };
        recordAudit(actor, "note.draft_updated", "consultation_note", updated.id);
        persist();
        return { ok: true, data: structuredClone(updated) };
      }

      const created: ConsultationNote = {
        id: makeId("note"),
        clinicId: state.workspace.clinicId,
        patientId: input.patientId,
        bookingId: input.bookingId,
        patientName: input.patientName.trim(),
        authorId: actor.id,
        authorName: actor.name,
        specialty: input.specialty,
        noteState: "DRAFT",
        chiefComplaint: input.chiefComplaint.trim(),
        workingDiagnosis: input.workingDiagnosis.trim(),
        prescription: input.prescription,
        followUpDate: input.followUpDate || null,
        followUpReason: input.followUpReason.trim(),
        followUpPriority: input.followUpPriority,
        approvedAt: null,
        signedBy: null,
        contentHash: null,
        createdAt: now,
        updatedAt: now,
      };
      state = { ...state, notes: [created, ...state.notes] };
      recordAudit(actor, "note.draft_saved", "consultation_note", created.id);
      persist();
      return { ok: true, data: structuredClone(created) };
    },

    async approveAndLockNote(input: SaveNoteInput, actor: ActorContext) {
      const validation = validateNoteForSign({
        role: actor.role,
        patientName: input.patientName,
        chiefComplaint: input.chiefComplaint,
        workingDiagnosis: input.workingDiagnosis,
      });
      if (!validation.ok) {
        return { ok: false, code: validation.code, error: validation.error };
      }

      const existing = input.noteId
        ? state.notes.find((n) => n.id === input.noteId)
        : undefined;
      if (existing && existing.noteState === "APPROVED_LOCKED") {
        return {
          ok: false,
          code: "NOTE_LOCKED",
          error: "This consultation note is already signed and locked.",
        };
      }

      const now = new Date().toISOString();
      const contentHash = await computeNoteContentHash({
        patientName: input.patientName,
        chiefComplaint: input.chiefComplaint,
        workingDiagnosis: input.workingDiagnosis,
        prescription: input.prescription,
        followUpDate: input.followUpDate,
      });

      const signedNote: ConsultationNote = {
        id: existing?.id ?? makeId("note"),
        clinicId: state.workspace.clinicId,
        patientId: input.patientId,
        bookingId: input.bookingId,
        patientName: input.patientName.trim(),
        authorId: existing?.authorId ?? actor.id,
        authorName: actor.name,
        specialty: input.specialty,
        noteState: "APPROVED_LOCKED",
        chiefComplaint: input.chiefComplaint.trim(),
        workingDiagnosis: input.workingDiagnosis.trim(),
        prescription: input.prescription,
        followUpDate: input.followUpDate || null,
        followUpReason: input.followUpReason.trim(),
        followUpPriority: input.followUpPriority,
        approvedAt: now,
        signedBy: actor.id,
        contentHash,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };

      const nextNotes = existing
        ? state.notes.map((n) => (n.id === existing.id ? signedNote : n))
        : [signedNote, ...state.notes];

      // Mark linked booking completed & update patient's lastVisitAt
      const nextBookings = input.bookingId
        ? state.bookings.map((b) =>
            b.id === input.bookingId ? { ...b, state: "COMPLETED" as const } : b,
          )
        : state.bookings;

      const matchedPatient = state.patients.find((p) => p.id === input.patientId);
      const nextPatients = input.patientId
        ? state.patients.map((p) =>
            p.id === input.patientId ? { ...p, lastVisitAt: now } : p,
          )
        : state.patients;

      let createdFollowUp: FollowUpTask | null = null;
      let nextFollowUps = state.followUps;
      if (input.followUpDate && state.automationRules.autoCreateFollowUpOnSign) {
        createdFollowUp = {
          id: makeId("fu"),
          clinicId: state.workspace.clinicId,
          patientId: input.patientId,
          doctorId: null,
          sourceNoteId: signedNote.id,
          patientName: signedNote.patientName,
          patientPhone: matchedPatient?.phoneE164 ?? "",
          doctorName: actor.name,
          reason:
            signedNote.followUpReason ||
            `Follow-up: ${signedNote.workingDiagnosis}`,
          dueAt: buildIstIso(input.followUpDate, "10:00"),
          state: "SCHEDULED",
          priority: signedNote.followUpPriority,
          channel: matchedPatient?.whatsappConsent ? "WHATSAPP" : "SMS",
          outreachNote: null,
          lastContactedAt: null,
          completedAt: null,
          createdAt: now,
        };
        nextFollowUps = [createdFollowUp, ...state.followUps];
      }

      state = {
        ...state,
        notes: nextNotes,
        bookings: nextBookings,
        patients: nextPatients,
        followUps: nextFollowUps,
      };
      recordAudit(actor, "note.approved_locked", "consultation_note", signedNote.id, {
        patientName: signedNote.patientName,
        contentHash: contentHash.slice(0, 12),
        followUpCreated: Boolean(createdFollowUp),
      });
      persist();
      return {
        ok: true,
        data: {
          note: structuredClone(signedNote),
          createdFollowUp: createdFollowUp ? structuredClone(createdFollowUp) : null,
        },
      };
    },

    async createFollowUp(input: CreateFollowUpInput, actor: ActorContext) {
      const cleanedReason = input.reason.trim();
      if (cleanedReason.length < 3) {
        return {
          ok: false,
          code: "INVALID_REASON",
          error: "Enter a clear follow-up care reason (at least 3 characters).",
        };
      }
      const created: FollowUpTask = {
        id: makeId("fu"),
        clinicId: state.workspace.clinicId,
        patientId: input.patientId,
        doctorId: input.doctorId,
        sourceNoteId: input.sourceNoteId ?? null,
        patientName: input.patientName.trim(),
        patientPhone: input.patientPhone,
        doctorName: input.doctorName,
        reason: cleanedReason,
        dueAt: input.dueAt,
        state: "SCHEDULED",
        priority: input.priority,
        channel: input.channel,
        outreachNote: null,
        lastContactedAt: null,
        completedAt: null,
        createdAt: new Date().toISOString(),
      };
      state = { ...state, followUps: [created, ...state.followUps] };
      recordAudit(actor, "followup.created", "follow_up_task", created.id, {
        patientName: created.patientName,
      });
      persist();
      return { ok: true, data: structuredClone(created) };
    },

    async updateFollowUpStatus(
      taskId: string,
      nextState: FollowUpStatus,
      actor: ActorContext,
      outreachNote?: string,
    ) {
      const existing = state.followUps.find((t) => t.id === taskId);
      if (!existing) {
        return { ok: false, code: "NOT_FOUND", error: "Follow-up task not found." };
      }
      const now = new Date().toISOString();
      const updated: FollowUpTask = {
        ...existing,
        state: nextState,
        outreachNote: outreachNote !== undefined ? outreachNote : existing.outreachNote,
        lastContactedAt:
          nextState === "CONTACTED" ? now : existing.lastContactedAt,
        completedAt:
          nextState === "COMPLETED" || nextState === "BOOKED"
            ? now
            : existing.completedAt,
      };
      state = {
        ...state,
        followUps: state.followUps.map((t) => (t.id === taskId ? updated : t)),
      };
      recordAudit(actor, `followup.${nextState.toLowerCase()}`, "follow_up_task", taskId);
      persist();
      return { ok: true, data: structuredClone(updated) };
    },

    async snoozeFollowUp(taskId: string, newDueAt: string, actor: ActorContext) {
      const existing = state.followUps.find((t) => t.id === taskId);
      if (!existing) {
        return { ok: false, code: "NOT_FOUND", error: "Follow-up task not found." };
      }
      const updated: FollowUpTask = {
        ...existing,
        dueAt: newDueAt,
        state: "SNOOZED",
      };
      state = {
        ...state,
        followUps: state.followUps.map((t) => (t.id === taskId ? updated : t)),
      };
      recordAudit(actor, "followup.snoozed", "follow_up_task", taskId, {
        newDueAt,
      });
      persist();
      return { ok: true, data: structuredClone(updated) };
    },

    async updateAutomationRules(
      rules: ClinicAutomationRules,
      actor: ActorContext,
    ) {
      if (!canManageAutomationRules(actor.role)) {
        return {
          ok: false,
          code: "FORBIDDEN_ROLE",
          error: "Only clinic administrators can edit follow-up automation rules.",
        };
      }
      state = { ...state, automationRules: { ...rules } };
      recordAudit(
        actor,
        "clinic.automation_rules_updated",
        "clinic_settings",
        state.workspace.clinicId,
        rules,
      );
      persist();
      return { ok: true, data: { ...rules } };
    },

    async addDoctor(
      input: { displayName: string; specialty: Specialty; shiftLabel: string },
      actor: ActorContext,
    ) {
      if (!canManageDoctors(actor.role)) {
        return {
          ok: false,
          code: "FORBIDDEN_ROLE",
          error: "Only clinic administrators and receptionists can add doctors.",
        };
      }
      const displayName = input.displayName.trim().startsWith("Dr ")
        ? input.displayName.trim()
        : `Dr ${input.displayName.trim()}`;
      const created: Doctor = {
        id: makeId("doc"),
        clinicId: state.workspace.clinicId,
        displayName,
        initials: computeInitials(displayName),
        specialty: input.specialty,
        shiftLabel: input.shiftLabel.trim() || "10:00 AM – 2:00 PM",
        status: "ON_TIME",
        active: true,
        accent: ACCENTS[state.doctors.length % ACCENTS.length],
      };
      state = { ...state, doctors: [...state.doctors, created] };
      recordAudit(actor, "doctor.added", "doctor", created.id, { displayName });
      persist();
      return { ok: true, data: structuredClone(created) };
    },

    async updateDoctor(
      doctorId: string,
      patch: { displayName?: string; specialty?: Specialty; shiftLabel?: string },
      actor: ActorContext,
    ) {
      if (!canManageDoctors(actor.role)) {
        return {
          ok: false,
          code: "FORBIDDEN_ROLE",
          error: "Only clinic administrators and receptionists can edit doctors.",
        };
      }
      const existing = state.doctors.find((d) => d.id === doctorId);
      if (!existing) {
        return { ok: false, code: "NOT_FOUND", error: "Doctor not found." };
      }
      const nextName = patch.displayName?.trim()
        ? patch.displayName.trim().startsWith("Dr ")
          ? patch.displayName.trim()
          : `Dr ${patch.displayName.trim()}`
        : existing.displayName;
      const updated: Doctor = {
        ...existing,
        displayName: nextName,
        initials: computeInitials(nextName),
        specialty: patch.specialty ?? existing.specialty,
        shiftLabel: patch.shiftLabel?.trim() || existing.shiftLabel,
      };
      state = {
        ...state,
        doctors: state.doctors.map((d) => (d.id === doctorId ? updated : d)),
      };
      recordAudit(actor, "doctor.updated", "doctor", doctorId, {
        displayName: nextName,
      });
      persist();
      return { ok: true, data: structuredClone(updated) };
    },

    async updateDoctorStatus(
      doctorId: string,
      status: DoctorStatus,
      actor: ActorContext,
    ) {
      if (!canManageDoctors(actor.role)) {
        return {
          ok: false,
          code: "FORBIDDEN_ROLE",
          error: "Your role cannot update doctor shift statuses.",
        };
      }
      const existing = state.doctors.find((d) => d.id === doctorId);
      if (!existing) {
        return { ok: false, code: "NOT_FOUND", error: "Doctor not found." };
      }
      const updated: Doctor = { ...existing, status };
      state = {
        ...state,
        doctors: state.doctors.map((d) => (d.id === doctorId ? updated : d)),
      };
      recordAudit(actor, "doctor.status_changed", "doctor", doctorId, { status });
      persist();
      return { ok: true, data: structuredClone(updated) };
    },

    async archiveDoctor(doctorId: string, actor: ActorContext) {
      if (!canManageDoctors(actor.role)) {
        return {
          ok: false,
          code: "FORBIDDEN_ROLE",
          error: "Your role cannot remove doctors.",
        };
      }
      const nowMs = Date.now();
      const activeFutureBookings = state.bookings.filter(
        (b) =>
          b.doctorId === doctorId &&
          (b.state === "CONFIRMED" || b.state === "REVIEW_REQUESTED") &&
          new Date(b.endsAt).getTime() > nowMs,
      );
      if (activeFutureBookings.length > 0) {
        return {
          ok: false,
          code: "DOCTOR_HAS_ACTIVE_BOOKINGS",
          error: `Reassign or cancel ${activeFutureBookings.length} upcoming appointment(s) before removing this doctor.`,
        };
      }
      state = {
        ...state,
        doctors: state.doctors.filter((d) => d.id !== doctorId),
      };
      recordAudit(actor, "doctor.archived", "doctor", doctorId);
      persist();
      return { ok: true, data: { id: doctorId } };
    },

    async inviteStaff(email: string, role: StaffRole, actor: ActorContext) {
      if (!canInviteStaff(actor.role)) {
        return {
          ok: false,
          code: "FORBIDDEN_ROLE",
          error: "Only clinic administrators can invite staff.",
        };
      }
      const normalizedEmail = email.trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(normalizedEmail)) {
        return {
          ok: false,
          code: "INVALID_EMAIL",
          error: "Enter a valid staff email address.",
        };
      }
      const created: StaffInvitation = {
        id: makeId("inv"),
        clinicId: state.workspace.clinicId,
        email: normalizedEmail,
        role,
        status: "PENDING",
        createdAt: new Date().toISOString(),
      };
      state = {
        ...state,
        invitations: [
          created,
          ...state.invitations.filter(
            (i) => i.email.toLowerCase() !== normalizedEmail,
          ),
        ],
      };
      recordAudit(actor, "staff.invited", "staff_invitation", created.id, {
        email: normalizedEmail,
        role,
      });
      persist();
      return { ok: true, data: structuredClone(created) };
    },

    async revokeInvitation(invitationId: string, actor: ActorContext) {
      if (!canInviteStaff(actor.role)) {
        return {
          ok: false,
          code: "FORBIDDEN_ROLE",
          error: "Only clinic administrators can revoke invitations.",
        };
      }
      state = {
        ...state,
        invitations: state.invitations.filter((i) => i.id !== invitationId),
      };
      recordAudit(
        actor,
        "staff.invitation_revoked",
        "staff_invitation",
        invitationId,
      );
      persist();
      return { ok: true, data: { id: invitationId } };
    },
  };
}

export { addMinutesToIso };
