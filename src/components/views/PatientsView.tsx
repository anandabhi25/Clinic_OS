"use client";

import { useEffect, useMemo, useState } from "react";
import {
  formatIstShortDate,
  formatIstTime,
} from "@/src/lib/domain/ist-time";
import { hasNoKnownAllergies } from "@/src/lib/domain/allergies";
import { T } from "@/src/lib/i18n";
import { useClinicStore } from "@/src/lib/store/ClinicStoreProvider";
import type { Patient, Specialty } from "@/src/lib/types";
import { Modal, StatusPill, useToast } from "@/src/components/ui/Primitives";
import {
  NewBookingModal,
  type NewBookingPrefill,
} from "@/src/components/views/NewBookingModal";

export function PatientsView({
  onStartConsultationForPatient,
}: {
  onStartConsultationForPatient: (patientId: string) => void;
}) {
  const {
    patients,
    bookings,
    notes,
    followUps,
    registerPatient,
    updatePatient,
  } = useClinicStore();
  const { pushToast } = useToast();

  const [rawSearch, setRawSearch] = useState("");
  const [search, setSearch] = useState("");
  const [specialtyFilter, setSpecialtyFilter] = useState<"ALL" | Specialty>("ALL");
  const [showRegisterForm, setShowRegisterForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);
  const [bookingPrefill, setBookingPrefill] = useState<NewBookingPrefill | null>(null);
  const [editingProfile, setEditingProfile] = useState(false);

  // Debounce search (~250ms)
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(rawSearch.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [rawSearch]);

  const filtered = useMemo(() => {
    const query = search.toLowerCase();
    return patients.filter((patient) => {
      if (
        specialtyFilter !== "ALL" &&
        patient.primarySpecialty !== specialtyFilter
      ) {
        return false;
      }
      if (!query) return true;
      return `${patient.fullName} ${patient.phoneE164} ${patient.id} ${patient.allergies}`
        .toLowerCase()
        .includes(query);
    });
  }, [patients, search, specialtyFilter]);

  const selectedPatient = useMemo(
    () => patients.find((p) => p.id === selectedPatientId) ?? null,
    [patients, selectedPatientId],
  );

  async function handleRegister(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    const form = new FormData(event.currentTarget);
    const ageRaw = String(form.get("age") ?? "").trim();
    const age = ageRaw ? Number(ageRaw) : null;
    if (age !== null && (Number.isNaN(age) || age < 0 || age > 125)) {
      setFormError("Enter a valid age between 0 and 125.");
      return;
    }

    setSubmitting(true);
    const res = await registerPatient({
      fullName: String(form.get("name") ?? ""),
      phoneE164: String(form.get("phone") ?? ""),
      age,
      sex: String(form.get("sex") ?? "Female"),
      preferredLanguage: String(form.get("language") ?? "Hindi") as Patient["preferredLanguage"],
      primarySpecialty:
        String(form.get("specialty")) === "ORTHOPAEDICS"
          ? "ORTHOPAEDICS"
          : "DERMATOLOGY",
      allergies: String(form.get("allergies") ?? "None reported"),
      whatsappConsent: form.get("whatsappConsent") === "on",
    });
    setSubmitting(false);

    if (!res.ok) {
      setFormError(res.error);
      return;
    }

    setShowRegisterForm(false);
    pushToast(`Registered ${res.data.fullName} (${res.data.phoneE164}).`, "success");
  }

  async function handleUpdateProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedPatient) return;
    const form = new FormData(event.currentTarget);
    setSubmitting(true);
    const res = await updatePatient(selectedPatient.id, {
      fullName: String(form.get("name") ?? selectedPatient.fullName),
      phoneE164: String(form.get("phone") ?? selectedPatient.phoneE164),
      allergies: String(form.get("allergies") ?? selectedPatient.allergies),
      preferredLanguage: String(
        form.get("language") ?? selectedPatient.preferredLanguage,
      ) as Patient["preferredLanguage"],
      whatsappConsent: form.get("whatsappConsent") === "on",
    });
    setSubmitting(false);
    if (!res.ok) {
      pushToast(res.error, "error");
      return;
    }
    setEditingProfile(false);
    pushToast("Patient record updated.", "success");
  }

  return (
    <>
      <div className="patient-toolbar">
        <label className="patient-search">
          <span>⌕</span>
          <input
            value={rawSearch}
            onChange={(event) => setRawSearch(event.target.value)}
            placeholder="Search by patient name, phone, allergies or ID"
          />
        </label>
        <div className="calendar-filters">
          <select
            aria-label="Filter patients by specialty"
            value={specialtyFilter}
            onChange={(event) =>
              setSpecialtyFilter(event.target.value as "ALL" | Specialty)
            }
          >
            <option value="ALL">All specialties ({patients.length})</option>
            <option value="DERMATOLOGY">Dermatology</option>
            <option value="ORTHOPAEDICS">Orthopaedics</option>
          </select>
          <button
            type="button"
            className="primary-button"
            onClick={() => {
              setFormError("");
              setShowRegisterForm(true);
            }}
          >
            + Register patient
          </button>
        </div>
      </div>

      {showRegisterForm && (
        <form className="panel patient-form" onSubmit={handleRegister}>
          <div className="panel-heading">
            <div>
              <p className="eyebrow"><T>NEW CLINICAL RECORD</T></p>
              <h2><T>Register patient</T></h2>
            </div>
            <button
              type="button"
              className="form-close"
              onClick={() => setShowRegisterForm(false)}
              aria-label="Close registration form"
            >
              ×
            </button>
          </div>
          <div className="patient-form-grid">
            <label>
              <span><T>Full name</T></span>
              <input name="name" required autoComplete="name" placeholder="Patient name" />
            </label>
            <label>
              <span><T>Mobile number</T></span>
              <input name="phone" required type="tel" placeholder="+91 98765 43210" />
            </label>
            <label>
              <span><T>Age</T></span>
              <input name="age" required inputMode="numeric" placeholder="34" />
            </label>
            <label>
              <span><T>Sex</T></span>
              <select name="sex">
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Other">Other</option>
                <option value="Prefer not to say">Prefer not to say</option>
              </select>
            </label>
            <label>
              <span><T>Preferred language</T></span>
              <select name="language">
                <option value="Hindi">Hindi</option>
                <option value="English">English</option>
                <option value="Hinglish">Hinglish</option>
              </select>
            </label>
            <label>
              <span><T>Primary specialty</T></span>
              <select name="specialty">
                <option value="DERMATOLOGY">Dermatology</option>
                <option value="ORTHOPAEDICS">Orthopaedics</option>
              </select>
            </label>
            <label className="wide">
              <span><T>Known allergies</T></span>
              <input name="allergies" placeholder="None reported" />
            </label>
            <label className="wide" style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <input type="checkbox" name="whatsappConsent" defaultChecked style={{ width: 18, height: 18 }} />
              <span>Patient consented to WhatsApp appointment & follow-up reminders</span>
            </label>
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
              onClick={() => setShowRegisterForm(false)}
            >
              <T>Cancel</T>
            </button>
            <button type="submit" className="primary-button" disabled={submitting}>
              {submitting ? "Saving…" : "Save patient record"}
            </button>
          </div>
        </form>
      )}

      <section className="patient-grid">
        {filtered.map((patient) => {
          const visitCount = bookings.filter(
            (b) => b.patientId === patient.id && b.state !== "REJECTED" && b.state !== "CANCELLED",
          ).length;
          const noteCount = notes.filter((n) => n.patientId === patient.id).length;

          return (
            <article className="panel patient-card" key={patient.id}>
              <div className="patient-card-top">
                <span className="patient-avatar large">
                  {patient.fullName
                    .split(" ")
                    .map((part) => part[0])
                    .join("")
                    .slice(0, 2)
                    .toUpperCase()}
                </span>
                <StatusPill
                  tone={patient.primarySpecialty === "DERMATOLOGY" ? "active" : "lavender"}
                >
                  {patient.primarySpecialty === "ORTHOPAEDICS"
                    ? "Orthopaedics"
                    : "Dermatology"}
                </StatusPill>
              </div>
              <h2>{patient.fullName}</h2>
              <p>
                {patient.phoneE164} · {visitCount} visit{visitCount === 1 ? "" : "s"} ·{" "}
                {noteCount} note{noteCount === 1 ? "" : "s"}
              </p>
              <dl>
                <div>
                  <dt><T>Age / sex</T></dt>
                  <dd>
                    {patient.age ?? "—"} · {patient.sex}
                  </dd>
                </div>
                <div>
                  <dt><T>Language</T></dt>
                  <dd>{patient.preferredLanguage}</dd>
                </div>
                <div>
                  <dt><T>Last visit</T></dt>
                  <dd>
                    {patient.lastVisitAt
                      ? formatIstShortDate(patient.lastVisitAt)
                      : "New patient"}
                  </dd>
                </div>
                <div>
                  <dt><T>Allergies</T></dt>
                  <dd>{patient.allergies}</dd>
                </div>
              </dl>
              <button
                type="button"
                className="patient-open"
                onClick={() => {
                  setEditingProfile(false);
                  setSelectedPatientId(patient.id);
                }}
              >
                <T>Open longitudinal record</T> <span>→</span>
              </button>
            </article>
          );
        })}
      </section>

      {filtered.length === 0 && (
        <div className="panel empty-state tall">
          {patients.length === 0
            ? "No patients registered in this clinic yet. Click '+ Register patient' to create the first record."
            : "No matching patient records."}
        </div>
      )}

      <Modal
        open={Boolean(selectedPatient)}
        onClose={() => setSelectedPatientId(null)}
        eyebrow={selectedPatient ? `LONGITUDINAL RECORD · ${selectedPatient.id}` : undefined}
        title={selectedPatient?.fullName ?? "Patient record"}
        wide
      >
        {selectedPatient && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div
              className={`allergy-banner ${hasNoKnownAllergies(selectedPatient.allergies) ? "clear" : ""}`}
              style={{ marginBottom: 0 }}
            >
              {hasNoKnownAllergies(selectedPatient.allergies)
                ? "✓ No known drug/contact allergies reported"
                : `⚠ Allergies: ${selectedPatient.allergies}`}
            </div>

            {editingProfile ? (
              <form className="booking-modal-form" onSubmit={handleUpdateProfile}>
                <div className="patient-form-grid">
                  <label>
                    <span>Full name</span>
                    <input name="name" required defaultValue={selectedPatient.fullName} />
                  </label>
                  <label>
                    <span>Mobile number</span>
                    <input name="phone" required defaultValue={selectedPatient.phoneE164} />
                  </label>
                  <label>
                    <span>Preferred language</span>
                    <select name="language" defaultValue={selectedPatient.preferredLanguage}>
                      <option value="Hindi">Hindi</option>
                      <option value="English">English</option>
                      <option value="Hinglish">Hinglish</option>
                    </select>
                  </label>
                  <label>
                    <span>Allergies</span>
                    <input name="allergies" defaultValue={selectedPatient.allergies} />
                  </label>
                  <label className="wide" style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                    <input
                      type="checkbox"
                      name="whatsappConsent"
                      defaultChecked={selectedPatient.whatsappConsent}
                      style={{ width: 18, height: 18 }}
                    />
                    <span>WhatsApp reminder consent active</span>
                  </label>
                </div>
                <div className="editor-actions">
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => setEditingProfile(false)}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="primary-button" disabled={submitting}>
                    Save changes
                  </button>
                </div>
              </form>
            ) : (
              <>
                <dl className="detail-grid" style={{ marginBottom: 0 }}>
                  <div>
                    <dt>Mobile</dt>
                    <dd>{selectedPatient.phoneE164}</dd>
                  </div>
                  <div>
                    <dt>Demographics</dt>
                    <dd>
                      {selectedPatient.age ?? "—"} yrs · {selectedPatient.sex} ·{" "}
                      {selectedPatient.preferredLanguage}
                    </dd>
                  </div>
                  <div>
                    <dt>Primary specialty</dt>
                    <dd>
                      {selectedPatient.primarySpecialty === "ORTHOPAEDICS"
                        ? "Orthopaedics"
                        : "Dermatology"}
                    </dd>
                  </div>
                  <div>
                    <dt>Reminder consent</dt>
                    <dd>
                      {selectedPatient.whatsappConsent
                        ? "WhatsApp consented"
                        : "SMS / Staff call fallback only"}
                    </dd>
                  </div>
                </dl>

                <div className="detail-actions" style={{ marginTop: 0, justifyContent: "flex-start" }}>
                  <button
                    type="button"
                    className="primary-button"
                    onClick={() =>
                      setBookingPrefill({
                        patientId: selectedPatient.id,
                        patientName: selectedPatient.fullName,
                        patientPhone: selectedPatient.phoneE164,
                      })
                    }
                  >
                    + Book appointment
                  </button>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => {
                      const id = selectedPatient.id;
                      setSelectedPatientId(null);
                      onStartConsultationForPatient(id);
                    }}
                  >
                    + Start consultation
                  </button>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => setEditingProfile(true)}
                  >
                    Edit demographics
                  </button>
                </div>
              </>
            )}

            <section>
              <p className="eyebrow">APPOINTMENTS</p>
              <div className="timeline-list">
                {bookings.filter((b) => b.patientId === selectedPatient.id).length === 0 ? (
                  <p style={{ color: "var(--muted)", margin: 0 }}>No appointments recorded yet.</p>
                ) : (
                  bookings
                    .filter((b) => b.patientId === selectedPatient.id)
                    .map((bk) => (
                      <div className="timeline-card" key={bk.id}>
                        <div className="timeline-card-head">
                          <strong>
                            {formatIstShortDate(bk.startsAt)} · {formatIstTime(bk.startsAt)} —{" "}
                            {bk.doctorName}
                          </strong>
                          <StatusPill
                            tone={
                              bk.state === "CONFIRMED" || bk.state === "COMPLETED"
                                ? "active"
                                : bk.state === "REVIEW_REQUESTED"
                                  ? "warning"
                                  : "danger"
                            }
                          >
                            {bk.state}
                          </StatusPill>
                        </div>
                        <p>{bk.intent || bk.visitType}</p>
                      </div>
                    ))
                )}
              </div>
            </section>

            <section>
              <p className="eyebrow">CLINICAL NOTES & PRESCRIPTIONS</p>
              <div className="timeline-list">
                {notes.filter((n) => n.patientId === selectedPatient.id).length === 0 ? (
                  <p style={{ color: "var(--muted)", margin: 0 }}>No consultation notes yet.</p>
                ) : (
                  notes
                    .filter((n) => n.patientId === selectedPatient.id)
                    .map((note) => (
                      <div className="timeline-card" key={note.id}>
                        <div className="timeline-card-head">
                          <strong>{note.workingDiagnosis || "Draft consultation"}</strong>
                          <StatusPill tone={note.noteState === "APPROVED_LOCKED" ? "active" : "warning"}>
                            {note.noteState === "APPROVED_LOCKED" ? "Signed & locked" : "Draft"}
                          </StatusPill>
                        </div>
                        <p>{note.chiefComplaint}</p>
                        {note.prescription.length > 0 && (
                          <p>
                            <strong>Rx:</strong>{" "}
                            {note.prescription
                              .map((rx) => `${rx.medicine} (${rx.instruction})`)
                              .join(" · ")}
                          </p>
                        )}
                      </div>
                    ))
                )}
              </div>
            </section>

            <section>
              <p className="eyebrow">FOLLOW-UP TASKS</p>
              <div className="timeline-list">
                {followUps.filter((f) => f.patientId === selectedPatient.id).length === 0 ? (
                  <p style={{ color: "var(--muted)", margin: 0 }}>No follow-up tasks scheduled.</p>
                ) : (
                  followUps
                    .filter((f) => f.patientId === selectedPatient.id)
                    .map((task) => (
                      <div className="timeline-card" key={task.id}>
                        <div className="timeline-card-head">
                          <strong>{task.reason}</strong>
                          <StatusPill tone={task.state === "COMPLETED" || task.state === "BOOKED" ? "active" : "warning"}>
                            {task.state} · Due {formatIstShortDate(task.dueAt)}
                          </StatusPill>
                        </div>
                        {task.outreachNote && <p>{task.outreachNote}</p>}
                      </div>
                    ))
                )}
              </div>
            </section>
          </div>
        )}
      </Modal>

      {bookingPrefill && (
        <NewBookingModal
          open
          prefill={bookingPrefill}
          onClose={() => setBookingPrefill(null)}
        />
      )}
    </>
  );
}
