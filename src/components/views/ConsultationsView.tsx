"use client";

import { useMemo, useState } from "react";
import {
  addDaysToIstDate,
  formatIstShortDate,
  formatIstTime,
  getIstDateKey,
} from "@/src/lib/domain/ist-time";
import { canSignClinicalNote } from "@/src/lib/domain/permissions";
import { hasNoKnownAllergies } from "@/src/lib/domain/allergies";
import { T } from "@/src/lib/i18n";
import { useClinicStore } from "@/src/lib/store/ClinicStoreProvider";
import type {
  FollowUpPriority,
  PrescriptionItem,
  Specialty,
} from "@/src/lib/types";
import { StatusPill, useToast } from "@/src/components/ui/Primitives";

function makeRxItem(): PrescriptionItem {
  return {
    id: `rx-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
    medicine: "",
    instruction: "",
    duration: "",
  };
}

export function ConsultationsView({
  initialPatientId,
  initialBookingId,
}: {
  initialPatientId?: string | null;
  initialBookingId?: string | null;
}) {
  const {
    actor,
    patients,
    bookings,
    notes,
    saveNoteDraft,
    approveAndLockNote,
  } = useClinicStore();
  const { pushToast } = useToast();

  const initialBooking = bookings.find((b) => b.id === initialBookingId) ?? null;
  const defaultPatientId =
    initialPatientId ??
    initialBooking?.patientId ??
    patients[0]?.id ??
    "";

  const [selectedPatientId, setSelectedPatientId] = useState(defaultPatientId);
  const [selectedBookingId, setSelectedBookingId] = useState(
    initialBookingId ?? "",
  );
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);
  const [specialty, setSpecialty] = useState<Specialty>(
    initialBooking?.specialty ??
      patients.find((p) => p.id === defaultPatientId)?.primarySpecialty ??
      "DERMATOLOGY",
  );
  const [chiefComplaint, setChiefComplaint] = useState(
    initialBooking?.intent ?? "",
  );
  const [workingDiagnosis, setWorkingDiagnosis] = useState("");
  const [prescription, setPrescription] = useState<PrescriptionItem[]>([
    makeRxItem(),
  ]);
  const [followUpDate, setFollowUpDate] = useState(
    addDaysToIstDate(getIstDateKey(), 14),
  );
  const [followUpReason, setFollowUpReason] = useState("");
  const [followUpPriority, setFollowUpPriority] =
    useState<FollowUpPriority>("ROUTINE");
  const [busyMode, setBusyMode] = useState<"idle" | "draft" | "sign">("idle");
  const [formError, setFormError] = useState("");

  const canSign = canSignClinicalNote(actor.role);
  const selectedPatient =
    patients.find((p) => p.id === selectedPatientId) ?? null;

  const patientBookings = useMemo(
    () =>
      bookings.filter(
        (b) =>
          b.patientId === selectedPatientId &&
          b.state !== "REJECTED" &&
          b.state !== "CANCELLED",
      ),
    [bookings, selectedPatientId],
  );

  const patientNotes = useMemo(
    () =>
      notes.filter(
        (n) =>
          (selectedPatientId && n.patientId === selectedPatientId) ||
          (selectedPatient && n.patientName === selectedPatient.fullName),
      ),
    [notes, selectedPatient, selectedPatientId],
  );

  const draftNotes = patientNotes.filter((n) => n.noteState === "DRAFT");
  const lockedNotes = patientNotes.filter((n) => n.noteState === "APPROVED_LOCKED");

  function resetComposer(nextPatientId: string) {
    const nextPatient = patients.find((p) => p.id === nextPatientId);
    setSelectedPatientId(nextPatientId);
    setSelectedBookingId("");
    setActiveDraftId(null);
    setSpecialty(nextPatient?.primarySpecialty ?? "DERMATOLOGY");
    setChiefComplaint("");
    setWorkingDiagnosis("");
    setPrescription([makeRxItem()]);
    setFollowUpDate(addDaysToIstDate(getIstDateKey(), 14));
    setFollowUpReason("");
    setFollowUpPriority("ROUTINE");
    setFormError("");
  }

  function loadDraftIntoEditor(noteId: string) {
    const draft = notes.find((n) => n.id === noteId);
    if (!draft) return;
    setActiveDraftId(draft.id);
    setSpecialty(draft.specialty);
    setSelectedBookingId(draft.bookingId ?? "");
    setChiefComplaint(draft.chiefComplaint);
    setWorkingDiagnosis(draft.workingDiagnosis);
    setPrescription(
      draft.prescription.length > 0 ? draft.prescription : [makeRxItem()],
    );
    setFollowUpDate(draft.followUpDate ?? "");
    setFollowUpReason(draft.followUpReason);
    setFollowUpPriority(draft.followUpPriority);
    setFormError("");
    pushToast("Loaded saved draft into editor.", "info");
  }

  function cleanedPrescription(): PrescriptionItem[] {
    return prescription
      .map((item) => ({
        ...item,
        medicine: item.medicine.trim(),
        instruction: item.instruction.trim(),
        duration: item.duration.trim(),
      }))
      .filter((item) => item.medicine.length > 0);
  }

  async function handleSaveDraft() {
    setFormError("");
    if (!selectedPatient) {
      setFormError("Register and select a patient before saving a draft.");
      return;
    }
    if (!chiefComplaint.trim()) {
      setFormError("Enter the chief complaint / clinical history first.");
      return;
    }
    setBusyMode("draft");
    const res = await saveNoteDraft({
      noteId: activeDraftId ?? undefined,
      patientId: selectedPatient.id,
      bookingId: selectedBookingId || null,
      patientName: selectedPatient.fullName,
      specialty,
      chiefComplaint,
      workingDiagnosis,
      prescription: cleanedPrescription(),
      followUpDate: followUpDate || null,
      followUpReason,
      followUpPriority,
    });
    setBusyMode("idle");
    if (!res.ok) {
      setFormError(res.error);
      return;
    }
    setActiveDraftId(res.data.id);
    pushToast(
      `Draft saved for ${selectedPatient.fullName}. You can resume editing or sign when ready.`,
      "success",
    );
  }

  async function handleSignAndLock() {
    setFormError("");
    if (!selectedPatient) {
      setFormError("Select a patient before signing the clinical note.");
      return;
    }
    setBusyMode("sign");
    const res = await approveAndLockNote({
      noteId: activeDraftId ?? undefined,
      patientId: selectedPatient.id,
      bookingId: selectedBookingId || null,
      patientName: selectedPatient.fullName,
      specialty,
      chiefComplaint,
      workingDiagnosis,
      prescription: cleanedPrescription(),
      followUpDate: followUpDate || null,
      followUpReason,
      followUpPriority,
    });
    setBusyMode("idle");
    if (!res.ok) {
      setFormError(res.error);
      pushToast(res.error, "error");
      return;
    }

    if (res.data.followUpError) {
      pushToast(
        `Note signed & locked for ${selectedPatient.fullName}, but the follow-up was not saved (${res.data.followUpError}). Add it in Follow-ups.`,
        "error",
      );
      resetComposer(selectedPatient.id);
      return;
    }
    pushToast(
      res.data.createdFollowUp
        ? `Clinical note signed & locked for ${selectedPatient.fullName}. Follow-up scheduled for ${formatIstShortDate(res.data.createdFollowUp.dueAt)}.`
        : `Clinical note signed & locked for ${selectedPatient.fullName}.`,
      "success",
    );
    resetComposer(selectedPatient.id);
  }

  return (
    <section className="consult-layout">
      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        <article className="panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">ACTIVE PATIENT & ENCOUNTER</p>
              <h2>Select patient</h2>
            </div>
            {selectedPatient && (
              <StatusPill tone={specialty === "DERMATOLOGY" ? "active" : "lavender"}>
                {specialty === "ORTHOPAEDICS" ? "Orthopaedics" : "Dermatology"}
              </StatusPill>
            )}
          </div>

          {patients.length === 0 ? (
            <div className="empty-state">
              No patients registered yet. Register a patient in the{" "}
              <strong>Patients</strong> screen first.
            </div>
          ) : (
            <div className="patient-form-grid">
              <label className="wide">
                <span>Patient</span>
                <select
                  aria-label="Select patient for consultation"
                  value={selectedPatientId}
                  onChange={(event) => resetComposer(event.target.value)}
                >
                  {patients.map((patient) => (
                    <option key={patient.id} value={patient.id}>
                      {patient.fullName} · {patient.phoneE164} ({patient.age ?? "—"}y,{" "}
                      {patient.sex})
                    </option>
                  ))}
                </select>
              </label>

              <label className="wide">
                <span>Linked appointment (optional)</span>
                <select
                  aria-label="Linked appointment"
                  value={selectedBookingId}
                  onChange={(event) => {
                    const id = event.target.value;
                    setSelectedBookingId(id);
                    const bk = bookings.find((b) => b.id === id);
                    if (bk && !chiefComplaint.trim()) {
                      setChiefComplaint(bk.intent);
                      setSpecialty(bk.specialty);
                    }
                  }}
                >
                  <option value="">Standalone consultation (no linked booking)</option>
                  {patientBookings.map((bk) => (
                    <option key={bk.id} value={bk.id}>
                      {formatIstShortDate(bk.startsAt)} {formatIstTime(bk.startsAt)} ·{" "}
                      {bk.doctorName} ({bk.state})
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}

          {selectedPatient && (
            <div
              className={`allergy-banner ${hasNoKnownAllergies(selectedPatient.allergies) ? "clear" : ""}`}
              style={{ marginTop: 14, marginBottom: 0 }}
            >
              {hasNoKnownAllergies(selectedPatient.allergies)
                ? `✓ No known allergies on file · Language: ${selectedPatient.preferredLanguage}`
                : `⚠ ALLERGY ALERT: ${selectedPatient.allergies} · Verify before prescribing`}
            </div>
          )}
        </article>

        <article className="panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">SAVED DRAFTS & SIGNED EHR NOTES</p>
              <h2>{selectedPatient ? `${selectedPatient.fullName}'s notes` : "Patient history"}</h2>
            </div>
            <span className="count-badge">{patientNotes.length}</span>
          </div>

          {draftNotes.length > 0 && (
            <div style={{ marginBottom: 14 }}>
              <p className="eyebrow">UNFINISHED DRAFTS (CLICK TO RESUME)</p>
              <div className="timeline-list">
                {draftNotes.map((draft) => (
                  <button
                    type="button"
                    key={draft.id}
                    className="popover-item"
                    onClick={() => loadDraftIntoEditor(draft.id)}
                  >
                    <div className="timeline-card-head">
                      <strong>{draft.workingDiagnosis || "Untitled draft"}</strong>
                      <StatusPill tone="warning">
                        {activeDraftId === draft.id ? "Editing now" : "Draft"}
                      </StatusPill>
                    </div>
                    <small>{draft.chiefComplaint.slice(0, 95)}</small>
                  </button>
                ))}
              </div>
            </div>
          )}

          <p className="eyebrow">SIGNED & LOCKED NOTES ({lockedNotes.length})</p>
          {lockedNotes.length === 0 ? (
            <div className="empty-state">
              No signed consultation notes for this patient yet.
            </div>
          ) : (
            <div className="timeline-list">
              {lockedNotes.map((item) => (
                <div className="timeline-card" key={item.id}>
                  <div className="timeline-card-head">
                    <strong>{item.workingDiagnosis}</strong>
                    <StatusPill tone="active">Locked EHR</StatusPill>
                  </div>
                  <p>{item.chiefComplaint}</p>
                  {item.prescription.length > 0 && (
                    <p>
                      <strong>Rx:</strong>{" "}
                      {item.prescription
                        .map((rx) =>
                          [rx.medicine, rx.instruction, rx.duration]
                            .filter(Boolean)
                            .join(" — "),
                        )
                        .join("; ")}
                    </p>
                  )}
                  <small style={{ color: "var(--muted)" }}>
                    Signed by {item.authorName}
                    {item.approvedAt ? ` · ${formatIstShortDate(item.approvedAt)}` : ""}
                    {item.followUpDate
                      ? ` · Follow-up ${formatIstShortDate(item.followUpDate)}`
                      : ""}
                    {item.contentHash ? ` · SHA-256 ${item.contentHash.slice(0, 10)}` : ""}
                  </small>
                </div>
              ))}
            </div>
          )}
        </article>

        <article className="panel">
          <div className="media-state">
            <span className="success-mark">i</span>
            <div>
              <strong>Telehealth video & recording (staged)</strong>
              <small>
                Daily video room & encrypted recording pipeline activates once{" "}
                <code>DAILY_API_KEY</code> and consent storage are configured.
                In-clinic notes work live now.
              </small>
            </div>
          </div>
        </article>
      </div>

      <article className="panel note-editor">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">
              {activeDraftId ? `EDITING DRAFT · ${activeDraftId}` : "NEW CLINICAL NOTE"}
            </p>
            <h2><T>Visit summary</T></h2>
          </div>
          <StatusPill tone={canSign ? "warning" : "neutral"}>
            {canSign ? "Doctor signature ready" : `View / draft (${actor.role})`}
          </StatusPill>
        </div>

        <label>
          <span><T>Specialty</T></span>
          <select
            value={specialty}
            onChange={(event) => setSpecialty(event.target.value as Specialty)}
          >
            <option value="DERMATOLOGY">Dermatology</option>
            <option value="ORTHOPAEDICS">Orthopaedics</option>
          </select>
        </label>

        <label>
          <span><T>Chief complaint & history</T></span>
          <textarea
            rows={4}
            value={chiefComplaint}
            onChange={(event) => setChiefComplaint(event.target.value)}
            placeholder="Document symptoms, onset, examination findings, and relevant negatives…"
          />
        </label>

        <label>
          <span><T>Working diagnosis</T></span>
          <input
            value={workingDiagnosis}
            onChange={(event) => setWorkingDiagnosis(event.target.value)}
            placeholder="e.g. Allergic contact dermatitis / Grade 1 ankle sprain"
          />
        </label>

        <div>
          <div className="panel-heading" style={{ marginBottom: 8 }}>
            <span style={{ fontWeight: 700, fontSize: 13 }}>Prescription</span>
            <button
              type="button"
              className="secondary-button"
              onClick={() => setPrescription((cur) => [...cur, makeRxItem()])}
            >
              + Add medicine
            </button>
          </div>
          <div className="rx-editor">
            {prescription.map((item, idx) => (
              <div className="rx-row" key={item.id}>
                <input
                  aria-label={`Medicine ${idx + 1}`}
                  placeholder="Medicine & strength"
                  value={item.medicine}
                  onChange={(event) =>
                    setPrescription((cur) =>
                      cur.map((row) =>
                        row.id === item.id
                          ? { ...row, medicine: event.target.value }
                          : row,
                      ),
                    )
                  }
                />
                <input
                  aria-label={`Dosage ${idx + 1}`}
                  placeholder="Dosage / frequency"
                  value={item.instruction}
                  onChange={(event) =>
                    setPrescription((cur) =>
                      cur.map((row) =>
                        row.id === item.id
                          ? { ...row, instruction: event.target.value }
                          : row,
                      ),
                    )
                  }
                />
                <input
                  aria-label={`Duration ${idx + 1}`}
                  placeholder="Duration (e.g. 5 days)"
                  value={item.duration}
                  onChange={(event) =>
                    setPrescription((cur) =>
                      cur.map((row) =>
                        row.id === item.id
                          ? { ...row, duration: event.target.value }
                          : row,
                      ),
                    )
                  }
                />
                <button
                  type="button"
                  className="remove-button"
                  aria-label={`Remove prescription row ${idx + 1}`}
                  onClick={() =>
                    setPrescription((cur) =>
                      cur.length > 1
                        ? cur.filter((row) => row.id !== item.id)
                        : [makeRxItem()],
                    )
                  }
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="note-fields">
          <label>
            <span>Follow-up date (auto-creates task on sign)</span>
            <input
              type="date"
              value={followUpDate}
              onChange={(event) => setFollowUpDate(event.target.value)}
            />
          </label>
          <label>
            <span>Follow-up priority</span>
            <select
              value={followUpPriority}
              onChange={(event) =>
                setFollowUpPriority(event.target.value as FollowUpPriority)
              }
            >
              <option value="ROUTINE">Routine</option>
              <option value="PRIORITY">Priority</option>
            </select>
          </label>
        </div>

        <div className="slot-suggestions" style={{ marginTop: -4 }}>
          <span>Quick follow-up:</span>
          {[7, 14, 30].map((days) => (
            <button
              key={days}
              type="button"
              className="slot-chip"
              onClick={() =>
                setFollowUpDate(addDaysToIstDate(getIstDateKey(), days))
              }
            >
              +{days} days
            </button>
          ))}
          <button
            type="button"
            className="slot-chip"
            onClick={() => setFollowUpDate("")}
          >
            None
          </button>
        </div>

        <label>
          <span>Follow-up care reason</span>
          <input
            value={followUpReason}
            onChange={(event) => setFollowUpReason(event.target.value)}
            placeholder="e.g. Reassess rash clearance and adjust antihistamine"
          />
        </label>

        <div className="safety-banner">
          <span>!</span>
          <p>
            <strong><T>Clinical safety checkpoint</T></strong>
            <br />
            {canSign
              ? "Signing computes a SHA-256 fingerprint, locks this note immutably, and creates a real follow-up task if a date is set."
              : `Signed clinical notes require the DOCTOR role (current role: ${actor.role}). You may save drafts, or switch to Doctor role in Sandbox to test signing.`}
          </p>
        </div>

        {formError && (
          <div className="auth-feedback error" role="alert">
            {formError}
          </div>
        )}

        <div className="editor-actions">
          <button
            type="button"
            className="secondary-button"
            disabled={busyMode !== "idle" || !selectedPatient}
            onClick={handleSaveDraft}
          >
            {busyMode === "draft" ? "Saving draft…" : "Save draft"}
          </button>
          <button
            type="button"
            className="primary-button"
            disabled={busyMode !== "idle" || !selectedPatient || !canSign}
            onClick={handleSignAndLock}
          >
            {busyMode === "sign"
              ? "Signing & locking…"
              : "Approve, sign & schedule follow-up"}
          </button>
        </div>
      </article>
    </section>
  );
}
