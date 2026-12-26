import assert from "node:assert/strict";
import test from "node:test";

import {
  buildIstIso,
  getIstDateKey,
  addDaysToIstDate,
  normalizeIndianPhone,
} from "../src/lib/domain/ist-time.ts";
import {
  findNextAvailableSlots,
  isValidBookingTransition,
  validateBookingSlot,
} from "../src/lib/domain/bookings.ts";
import {
  computeNoteContentHash,
  validateNoteForSign,
} from "../src/lib/domain/notes.ts";
import {
  classifyFollowUpBucket,
  computeFollowUpStats,
} from "../src/lib/domain/followups.ts";
import { createSandboxRepository } from "../src/lib/store/sandbox-repository.ts";
import type { Booking, Doctor, FollowUpTask } from "../src/lib/types.ts";

const sampleDoctor: Doctor = {
  id: "doc-1",
  clinicId: "clinic-1",
  displayName: "Dr Meera Kapoor",
  initials: "MK",
  specialty: "DERMATOLOGY",
  shiftLabel: "10:00 AM – 2:00 PM",
  status: "ON_TIME",
  active: true,
  accent: "mint",
};

const leaveDoctor: Doctor = {
  ...sampleDoctor,
  id: "doc-leave",
  displayName: "Dr Naina Singh",
  status: "ON_LEAVE",
};

function makeBooking(overrides: Partial<Booking>): Booking {
  return {
    id: "bk-1",
    clinicId: "clinic-1",
    patientId: "pt-1",
    doctorId: "doc-1",
    patientName: "Asha Devi",
    patientPhone: "+919876543210",
    doctorName: "Dr Meera Kapoor",
    specialty: "DERMATOLOGY",
    startsAt: buildIstIso("2026-12-26", "10:00"),
    endsAt: buildIstIso("2026-12-26", "10:20"),
    state: "CONFIRMED",
    source: "STAFF",
    visitType: "New patient",
    language: "Hindi",
    intent: "Skin consultation",
    confidence: 100,
    checkedIn: false,
    rejectionReason: null,
    notificationStatus: "QUEUED_SANDBOX",
    reviewedBy: "user-1",
    reviewedAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

test("IST date helpers build canonical timestamps and normalize Indian phone numbers", () => {
  const iso = buildIstIso("2026-12-26", "17:30");
  assert.equal(getIstDateKey(new Date(iso)), "2026-12-26");
  assert.equal(addDaysToIstDate("2026-12-26", 1), "2026-12-27");
  assert.equal(normalizeIndianPhone("9876543210"), "+919876543210");
  assert.equal(normalizeIndianPhone("+91 98765 43210"), "+919876543210");
  assert.equal(normalizeIndianPhone("09876543210"), "+919876543210");
});

test("booking slot clash detection blocks overlaps, leave doctors, and invalid ranges", () => {
  const existing = [
    makeBooking({
      id: "bk-confirmed",
      startsAt: buildIstIso("2026-12-26", "10:00"),
      endsAt: buildIstIso("2026-12-26", "10:20"),
      state: "CONFIRMED",
    }),
    makeBooking({
      id: "bk-hold",
      startsAt: buildIstIso("2026-12-26", "11:00"),
      endsAt: buildIstIso("2026-12-26", "11:20"),
      state: "REVIEW_REQUESTED",
    }),
    makeBooking({
      id: "bk-cancelled",
      startsAt: buildIstIso("2026-12-26", "12:00"),
      endsAt: buildIstIso("2026-12-26", "12:20"),
      state: "CANCELLED",
    }),
  ];

  // Exact overlap with confirmed booking
  const overlapConfirmed = validateBookingSlot({
    doctor: sampleDoctor,
    startsAt: buildIstIso("2026-12-26", "10:10"),
    endsAt: buildIstIso("2026-12-26", "10:30"),
    existingBookings: existing,
  });
  assert.equal(overlapConfirmed.ok, false);
  assert.equal(overlapConfirmed.code, "BOOKING_SLOT_CONFLICT");

  // Overlap with active review hold
  const overlapHold = validateBookingSlot({
    doctor: sampleDoctor,
    startsAt: buildIstIso("2026-12-26", "11:00"),
    endsAt: buildIstIso("2026-12-26", "11:20"),
    existingBookings: existing,
  });
  assert.equal(overlapHold.ok, false);
  assert.equal(overlapHold.code, "BOOKING_SLOT_CONFLICT");

  // Back-to-back adjacent slot is allowed
  const adjacent = validateBookingSlot({
    doctor: sampleDoctor,
    startsAt: buildIstIso("2026-12-26", "10:20"),
    endsAt: buildIstIso("2026-12-26", "10:40"),
    existingBookings: existing,
  });
  assert.equal(adjacent.ok, true);

  // Slot previously held by a CANCELLED booking is allowed
  const freed = validateBookingSlot({
    doctor: sampleDoctor,
    startsAt: buildIstIso("2026-12-26", "12:00"),
    endsAt: buildIstIso("2026-12-26", "12:20"),
    existingBookings: existing,
  });
  assert.equal(freed.ok, true);

  // Doctor on leave is blocked
  const onLeave = validateBookingSlot({
    doctor: leaveDoctor,
    startsAt: buildIstIso("2026-12-26", "14:00"),
    endsAt: buildIstIso("2026-12-26", "14:20"),
    existingBookings: existing,
  });
  assert.equal(onLeave.ok, false);
  assert.equal(onLeave.code, "BOOKING_DOCTOR_ON_LEAVE");

  // Next available slot skips occupied 10:00 slot
  const suggested = findNextAvailableSlots({
    doctor: sampleDoctor,
    dateKey: "2026-12-26",
    fromTime: "10:00",
    durationMinutes: 20,
    existingBookings: existing,
    count: 2,
  });
  assert.equal(suggested.length, 2);
  assert.equal(suggested[0].hhmm, "10:20");
  assert.equal(suggested[1].hhmm, "10:40");
});

test("booking state machine enforces valid transitions", () => {
  assert.equal(isValidBookingTransition("REVIEW_REQUESTED", "CONFIRMED"), true);
  assert.equal(isValidBookingTransition("REVIEW_REQUESTED", "REJECTED"), true);
  assert.equal(isValidBookingTransition("CONFIRMED", "COMPLETED"), true);
  assert.equal(isValidBookingTransition("CONFIRMED", "CANCELLED"), true);
  assert.equal(isValidBookingTransition("COMPLETED", "REVIEW_REQUESTED"), false);
  assert.equal(isValidBookingTransition("COMPLETED", "CANCELLED"), false);
});

test("clinical note signing enforces doctor role and reflects exact edited fields in content hash", async () => {
  const denied = validateNoteForSign({
    role: "RECEPTIONIST",
    patientName: "Riya Sharma",
    chiefComplaint: "Forearm rash",
    workingDiagnosis: "Eczema",
  });
  assert.equal(denied.ok, false);
  assert.equal(denied.code, "FORBIDDEN_ROLE");

  const allowed = validateNoteForSign({
    role: "DOCTOR",
    patientName: "Riya Sharma",
    chiefComplaint: "Forearm rash",
    workingDiagnosis: "Eczema",
  });
  assert.equal(allowed.ok, true);

  const hashA = await computeNoteContentHash({
    patientName: "Riya Sharma",
    chiefComplaint: "Forearm rash",
    workingDiagnosis: "Contact eczema",
    prescription: [{ id: "1", medicine: "Hydrocortisone 1%", instruction: "BD", duration: "5 days" }],
    followUpDate: "2027-01-10",
  });
  const hashB = await computeNoteContentHash({
    patientName: "Riya Sharma",
    chiefComplaint: "Forearm rash",
    workingDiagnosis: "Urticaria",
    prescription: [{ id: "1", medicine: "Hydrocortisone 1%", instruction: "BD", duration: "5 days" }],
    followUpDate: "2027-01-10",
  });
  assert.notEqual(hashA, hashB);
  assert.equal(hashA.length, 64);
});

test("follow-up classification and stats compute real overdue, due-today, and completion metrics", () => {
  const now = new Date(buildIstIso("2026-12-26", "12:00"));
  const tasks: FollowUpTask[] = [
    {
      id: "fu-1",
      clinicId: "clinic-1",
      patientId: "p1",
      doctorId: "d1",
      sourceNoteId: null,
      patientName: "A",
      patientPhone: "+919000000001",
      doctorName: "Dr X",
      reason: "Overdue review",
      dueAt: buildIstIso("2026-12-24", "10:00"),
      state: "DUE",
      priority: "PRIORITY",
      channel: "WHATSAPP",
      outreachNote: null,
      lastContactedAt: null,
      completedAt: null,
      createdAt: buildIstIso("2026-12-20", "10:00"),
    },
    {
      id: "fu-2",
      clinicId: "clinic-1",
      patientId: "p2",
      doctorId: "d1",
      sourceNoteId: null,
      patientName: "B",
      patientPhone: "+919000000002",
      doctorName: "Dr X",
      reason: "Today review",
      dueAt: buildIstIso("2026-12-26", "16:00"),
      state: "SCHEDULED",
      priority: "ROUTINE",
      channel: "SMS",
      outreachNote: null,
      lastContactedAt: null,
      completedAt: null,
      createdAt: buildIstIso("2026-12-20", "10:00"),
    },
    {
      id: "fu-3",
      clinicId: "clinic-1",
      patientId: "p3",
      doctorId: "d1",
      sourceNoteId: null,
      patientName: "C",
      patientPhone: "+919000000003",
      doctorName: "Dr X",
      reason: "Completed review",
      dueAt: buildIstIso("2026-12-25", "10:00"),
      state: "COMPLETED",
      priority: "ROUTINE",
      channel: "WHATSAPP",
      outreachNote: null,
      lastContactedAt: null,
      completedAt: buildIstIso("2026-12-25", "12:00"),
      createdAt: buildIstIso("2026-12-18", "10:00"),
    },
  ];

  assert.equal(classifyFollowUpBucket(tasks[0], now), "overdue");
  assert.equal(classifyFollowUpBucket(tasks[1], now), "due_today");
  assert.equal(classifyFollowUpBucket(tasks[2], now), "completed");

  const stats = computeFollowUpStats(tasks, now);
  assert.equal(stats.overdue, 1);
  assert.equal(stats.dueToday, 1);
  assert.equal(stats.completed, 1);
  assert.equal(stats.completionRatePct, 33);
});

test("service-boundary workflow: register -> book (with clash & idempotency) -> approve -> draft -> doctor sign -> auto follow-up", async () => {
  const repo = createSandboxRepository({ seed: "empty" });
  const adminActor = { id: "u-admin", name: "Admin", role: "ADMINISTRATOR" as const };
  const doctorActor = { id: "u-doc", name: "Dr Meera Kapoor", role: "DOCTOR" as const };
  const receptionActor = { id: "u-rec", name: "Neha Desk", role: "RECEPTIONIST" as const };

  // Empty clinic must stay empty (never inject fake data)
  const initial = await repo.loadAll();
  assert.equal(initial.ok, true);
  if (!initial.ok) return;
  assert.equal(initial.data.patients.length, 0);
  assert.equal(initial.data.bookings.length, 0);

  // Add doctor & register patient
  const docRes = await repo.addDoctor(
    { displayName: "Dr Meera Kapoor", specialty: "DERMATOLOGY", shiftLabel: "10:00 AM – 2:00 PM" },
    adminActor,
  );
  assert.equal(docRes.ok, true);
  if (!docRes.ok) return;

  const patRes = await repo.registerPatient(
    {
      fullName: "Kavita Joshi",
      phoneE164: "9876501234",
      age: 31,
      sex: "Female",
      preferredLanguage: "Hindi",
      primarySpecialty: "DERMATOLOGY",
      allergies: "Sulfa drugs",
      whatsappConsent: true,
    },
    receptionActor,
  );
  assert.equal(patRes.ok, true);
  if (!patRes.ok) return;
  assert.equal(patRes.data.phoneE164, "+919876501234");

  // Create soft-hold booking with idempotency key
  const startsAt = buildIstIso("2026-12-27", "10:00");
  const endsAt = buildIstIso("2026-12-27", "10:20");
  const hold1 = await repo.createBooking(
    {
      patientId: patRes.data.id,
      doctorId: docRes.data.id,
      patientName: patRes.data.fullName,
      patientPhone: patRes.data.phoneE164,
      doctorName: docRes.data.displayName,
      specialty: "DERMATOLOGY",
      startsAt,
      endsAt,
      state: "REVIEW_REQUESTED",
      source: "VOICE_AI",
      visitType: "AI draft",
      language: "Hindi",
      intent: "Scalp itching",
      confidence: 95,
      idempotencyKey: "idem-hold-1",
    },
    receptionActor,
  );
  assert.equal(hold1.ok, true);
  if (!hold1.ok) return;

  // Retry same idempotency key returns same booking (no duplicate)
  const hold1Retry = await repo.createBooking(
    {
      patientId: patRes.data.id,
      doctorId: docRes.data.id,
      patientName: patRes.data.fullName,
      patientPhone: patRes.data.phoneE164,
      doctorName: docRes.data.displayName,
      specialty: "DERMATOLOGY",
      startsAt,
      endsAt,
      state: "REVIEW_REQUESTED",
      source: "VOICE_AI",
      visitType: "AI draft",
      language: "Hindi",
      intent: "Scalp itching",
      confidence: 95,
      idempotencyKey: "idem-hold-1",
    },
    receptionActor,
  );
  assert.equal(hold1Retry.ok, true);
  if (hold1Retry.ok) assert.equal(hold1Retry.data.id, hold1.data.id);

  // Conflicting booking at same slot is rejected
  const conflict = await repo.createBooking(
    {
      patientId: patRes.data.id,
      doctorId: docRes.data.id,
      patientName: "Another Patient",
      patientPhone: "+919999999999",
      doctorName: docRes.data.displayName,
      specialty: "DERMATOLOGY",
      startsAt,
      endsAt,
      state: "CONFIRMED",
      source: "STAFF",
      visitType: "New patient",
      language: "English",
      intent: "Rash",
      confidence: 100,
    },
    receptionActor,
  );
  assert.equal(conflict.ok, false);
  assert.equal(conflict.code, "BOOKING_SLOT_CONFLICT");

  // Approve hold -> CONFIRMED + audit entry
  const approved = await repo.approveBooking(hold1.data.id, receptionActor);
  assert.equal(approved.ok, true);
  if (!approved.ok) return;
  assert.equal(approved.data.state, "CONFIRMED");

  // Save draft consultation note with custom edited diagnosis & rx
  const draftRes = await repo.saveNoteDraft(
    {
      patientId: patRes.data.id,
      bookingId: approved.data.id,
      patientName: patRes.data.fullName,
      specialty: "DERMATOLOGY",
      chiefComplaint: "Scalp scaling for 2 weeks",
      workingDiagnosis: "Seborrheic dermatitis",
      prescription: [
        { id: "rx-1", medicine: "Ketoconazole 2% shampoo", instruction: "Twice weekly", duration: "4 weeks" },
      ],
      followUpDate: "2027-01-15",
      followUpReason: "Reassess scalp flaking",
      followUpPriority: "ROUTINE",
    },
    doctorActor,
  );
  assert.equal(draftRes.ok, true);
  if (!draftRes.ok) return;
  assert.equal(draftRes.data.noteState, "DRAFT");

  // Receptionist CANNOT sign the note
  const badSign = await repo.approveAndLockNote(
    {
      noteId: draftRes.data.id,
      patientId: patRes.data.id,
      bookingId: approved.data.id,
      patientName: patRes.data.fullName,
      specialty: "DERMATOLOGY",
      chiefComplaint: "Scalp scaling for 2 weeks",
      workingDiagnosis: "Seborrheic dermatitis",
      prescription: draftRes.data.prescription,
      followUpDate: "2027-01-15",
      followUpReason: "Reassess scalp flaking",
      followUpPriority: "ROUTINE",
    },
    receptionActor,
  );
  assert.equal(badSign.ok, false);
  assert.equal(badSign.code, "FORBIDDEN_ROLE");

  // Doctor signs the saved draft -> exact edited fields persisted + auto follow-up created!
  const signed = await repo.approveAndLockNote(
    {
      noteId: draftRes.data.id,
      patientId: patRes.data.id,
      bookingId: approved.data.id,
      patientName: patRes.data.fullName,
      specialty: "DERMATOLOGY",
      chiefComplaint: "Scalp scaling for 2 weeks, mild pruritus",
      workingDiagnosis: "Seborrheic dermatitis",
      prescription: [
        { id: "rx-1", medicine: "Ketoconazole 2% shampoo", instruction: "Twice weekly", duration: "4 weeks" },
      ],
      followUpDate: "2027-01-15",
      followUpReason: "Reassess scalp flaking",
      followUpPriority: "ROUTINE",
    },
    doctorActor,
  );
  assert.equal(signed.ok, true);
  if (!signed.ok) return;
  assert.equal(signed.data.note.noteState, "APPROVED_LOCKED");
  assert.equal(signed.data.note.workingDiagnosis, "Seborrheic dermatitis");
  assert.equal(signed.data.note.prescription[0].medicine, "Ketoconazole 2% shampoo");
  assert.equal(signed.data.note.followUpDate, "2027-01-15");
  assert.ok(signed.data.note.contentHash && signed.data.note.contentHash.length === 64);
  assert.ok(signed.data.createdFollowUp, "Signing a note with followUpDate must auto-create a FollowUpTask");
  assert.equal(signed.data.createdFollowUp?.reason, "Reassess scalp flaking");
});
