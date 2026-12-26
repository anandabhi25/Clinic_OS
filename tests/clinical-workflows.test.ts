import assert from "node:assert/strict";
import test from "node:test";

import { buildIstIso, addDaysToIstDate, getIstDateKey } from "../src/lib/domain/ist-time.ts";
import { createSandboxRepository } from "../src/lib/store/sandbox-repository.ts";

test("patient registration validates phone, blocks duplicates, and persists profile updates", async () => {
  const repo = createSandboxRepository({ seed: "empty" });
  const rec = { id: "u-rec", name: "Desk", role: "RECEPTIONIST" as const };

  const invalid = await repo.registerPatient(
    {
      fullName: "Bad Phone",
      phoneE164: "123",
      age: 30,
      sex: "Male",
      preferredLanguage: "Hindi",
      primarySpecialty: "DERMATOLOGY",
      allergies: "",
      whatsappConsent: false,
    },
    rec,
  );
  assert.equal(invalid.ok, false);
  assert.equal(invalid.code, "INVALID_PHONE");

  const created = await repo.registerPatient(
    {
      fullName: "Meena Sharma",
      phoneE164: "9812345678",
      age: 36,
      sex: "Female",
      preferredLanguage: "Hindi",
      primarySpecialty: "DERMATOLOGY",
      allergies: "Latex",
      whatsappConsent: false,
    },
    rec,
  );
  assert.equal(created.ok, true);
  if (!created.ok) return;

  const dup = await repo.registerPatient(
    {
      fullName: "Meena Duplicate",
      phoneE164: "+91 98123 45678",
      age: 36,
      sex: "Female",
      preferredLanguage: "Hindi",
      primarySpecialty: "DERMATOLOGY",
      allergies: "",
      whatsappConsent: true,
    },
    rec,
  );
  assert.equal(dup.ok, false);
  assert.equal(dup.code, "DUPLICATE_PATIENT");

  const updated = await repo.updatePatient(
    created.data.id,
    { whatsappConsent: true, allergies: "Latex, Sulfa" },
    rec,
  );
  assert.equal(updated.ok, true);
  if (updated.ok) {
    assert.equal(updated.data.whatsappConsent, true);
    assert.equal(updated.data.allergies, "Latex, Sulfa");
  }
});

test("doctor archive is blocked while future appointments exist and succeeds after reassignment", async () => {
  const repo = createSandboxRepository({ seed: "empty" });
  const admin = { id: "u-admin", name: "Admin", role: "ADMINISTRATOR" as const };

  const d1 = await repo.addDoctor(
    { displayName: "Dr A", specialty: "ORTHOPAEDICS", shiftLabel: "10 AM – 2 PM" },
    admin,
  );
  const d2 = await repo.addDoctor(
    { displayName: "Dr B", specialty: "ORTHOPAEDICS", shiftLabel: "10 AM – 2 PM" },
    admin,
  );
  assert.equal(d1.ok && d2.ok, true);
  if (!d1.ok || !d2.ok) return;

  const futureDate = addDaysToIstDate(getIstDateKey(), 3);
  const startsAt = buildIstIso(futureDate, "11:00");
  const endsAt = buildIstIso(futureDate, "11:20");

  const bk = await repo.createBooking(
    {
      patientId: null,
      doctorId: d1.data.id,
      patientName: "Ravi Kumar",
      patientPhone: "+919800001122",
      doctorName: d1.data.displayName,
      specialty: "ORTHOPAEDICS",
      startsAt,
      endsAt,
      state: "CONFIRMED",
      source: "STAFF",
      visitType: "New patient",
      language: "Hindi",
      intent: "Shoulder pain",
    },
    admin,
  );
  assert.equal(bk.ok, true);
  if (!bk.ok) return;

  const blockedArchive = await repo.archiveDoctor(d1.data.id, admin);
  assert.equal(blockedArchive.ok, false);
  assert.equal(blockedArchive.code, "DOCTOR_HAS_ACTIVE_BOOKINGS");

  const reassigned = await repo.rescheduleBooking(
    bk.data.id,
    { doctorId: d2.data.id, startsAt, endsAt },
    admin,
  );
  assert.equal(reassigned.ok, true);

  const allowedArchive = await repo.archiveDoctor(d1.data.id, admin);
  assert.equal(allowedArchive.ok, true);
});

test("locked clinical notes are immutable and automation rules + staff invites require Administrator role", async () => {
  const repo = createSandboxRepository({ seed: "empty" });
  const admin = { id: "u-admin", name: "Admin", role: "ADMINISTRATOR" as const };
  const doc = { id: "u-doc", name: "Dr Rao", role: "DOCTOR" as const };
  const rec = { id: "u-rec", name: "Desk", role: "RECEPTIONIST" as const };

  // Receptionist blocked from invites & automation rules
  const badInvite = await repo.inviteStaff("new@clinic.in", "DOCTOR", rec);
  assert.equal(badInvite.ok, false);
  assert.equal(badInvite.code, "FORBIDDEN_ROLE");

  const badRules = await repo.updateAutomationRules(
    {
      autoCreateFollowUpOnSign: false,
      reminderLeadHours: 12,
      smsFallbackEnabled: true,
      overdueEscalationDays: 2,
      defaultSlotMinutes: 15,
    },
    rec,
  );
  assert.equal(badRules.ok, false);
  assert.equal(badRules.code, "FORBIDDEN_ROLE");

  // Admin succeeds
  const goodRules = await repo.updateAutomationRules(
    {
      autoCreateFollowUpOnSign: true,
      reminderLeadHours: 12,
      smsFallbackEnabled: true,
      overdueEscalationDays: 2,
      defaultSlotMinutes: 15,
    },
    admin,
  );
  assert.equal(goodRules.ok, true);

  const signed = await repo.approveAndLockNote(
    {
      patientId: null,
      bookingId: null,
      patientName: "Aarav Patel",
      specialty: "DERMATOLOGY",
      chiefComplaint: "Dry patches on elbows",
      workingDiagnosis: "Psoriasis vulgaris",
      prescription: [
        { id: "rx1", medicine: "Emollient cream", instruction: "Twice daily", duration: "14 days" },
      ],
      followUpDate: addDaysToIstDate(getIstDateKey(), 14),
      followUpReason: "Plaque clearance check",
      followUpPriority: "ROUTINE",
    },
    doc,
  );
  assert.equal(signed.ok, true);
  if (!signed.ok) return;

  // Attempting to edit locked note as draft must fail
  const tamper = await repo.saveNoteDraft(
    {
      noteId: signed.data.note.id,
      patientId: null,
      bookingId: null,
      patientName: "Aarav Patel",
      specialty: "DERMATOLOGY",
      chiefComplaint: "Altered text",
      workingDiagnosis: "Altered",
      prescription: [],
      followUpDate: null,
      followUpReason: "",
      followUpPriority: "ROUTINE",
    },
    doc,
  );
  assert.equal(tamper.ok, false);
  assert.equal(tamper.code, "NOTE_LOCKED");

  // Follow-up snooze & outreach logging work
  assert.ok(signed.data.createdFollowUp);
  if (!signed.data.createdFollowUp) return;
  const contacted = await repo.updateFollowUpStatus(
    signed.data.createdFollowUp.id,
    "CONTACTED",
    rec,
    "Queued WhatsApp reminder",
  );
  assert.equal(contacted.ok, true);
  if (contacted.ok) {
    assert.equal(contacted.data.state, "CONTACTED");
    assert.ok(contacted.data.lastContactedAt);
  }
});
