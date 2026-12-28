"use client";

import { useMemo, useState } from "react";
import {
  bookingFormSchema,
  findNextAvailableSlots,
  validateBookingSlot,
} from "@/src/lib/domain/bookings";
import {
  addMinutesToIso,
  buildIstIso,
  getIstDateKey,
  isValidPhone,
  normalizeIndianPhone,
} from "@/src/lib/domain/ist-time";
import { canApproveBookings } from "@/src/lib/domain/permissions";
import { useClinicStore } from "@/src/lib/store/ClinicStoreProvider";
import type { VisitType } from "@/src/lib/types";
import { Modal, useToast } from "@/src/components/ui/Primitives";

export type NewBookingPrefill = {
  patientId?: string;
  patientName?: string;
  patientPhone?: string;
  doctorId?: string;
  dateKey?: string;
  startTime?: string;
  intent?: string;
  visitType?: VisitType;
  defaultState?: "CONFIRMED" | "REVIEW_REQUESTED";
  followUpTaskId?: string;
};

export function NewBookingModal({
  open,
  onClose,
  prefill,
}: {
  open: boolean;
  onClose: () => void;
  prefill?: NewBookingPrefill;
}) {
  const {
    actor,
    doctors,
    patients,
    bookings,
    automationRules,
    createBooking,
    updateFollowUpStatus,
  } = useClinicStore();
  const { pushToast } = useToast();

  const initialPatient = useMemo(
    () => patients.find((p) => p.id === prefill?.patientId) ?? null,
    [patients, prefill?.patientId],
  );
  const firstAvailableDoctor = useMemo(
    () =>
      doctors.find((d) => d.id === prefill?.doctorId) ??
      doctors.find((d) => d.status !== "ON_LEAVE") ??
      doctors[0] ??
      null,
    [doctors, prefill?.doctorId],
  );

  const [selectedPatientId, setSelectedPatientId] = useState<string>(
    initialPatient?.id ?? (prefill?.patientName ? "__manual__" : patients[0]?.id ?? "__manual__"),
  );
  const [manualName, setManualName] = useState(prefill?.patientName ?? "");
  const [manualPhone, setManualPhone] = useState(prefill?.patientPhone ?? "");
  const [doctorId, setDoctorId] = useState(firstAvailableDoctor?.id ?? "");
  const [dateKey, setDateKey] = useState(prefill?.dateKey ?? getIstDateKey());
  const [startTime, setStartTime] = useState(prefill?.startTime ?? "10:00");
  const [durationMinutes, setDurationMinutes] = useState(
    automationRules.defaultSlotMinutes || 20,
  );
  const [visitType, setVisitType] = useState<VisitType>(
    prefill?.visitType ?? "New patient",
  );
  const [language, setLanguage] = useState<"Hindi" | "English" | "Hinglish">(
    initialPatient?.preferredLanguage ?? "Hindi",
  );
  const [intent, setIntent] = useState(prefill?.intent ?? "");
  const canConfirm = canApproveBookings(actor.role);
  const [bookingState, setBookingState] = useState<"CONFIRMED" | "REVIEW_REQUESTED">(
    canConfirm ? (prefill?.defaultState ?? "CONFIRMED") : "REVIEW_REQUESTED",
  );
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [idempotencyKey] = useState(
    () => `bk-ui-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
  );

  const selectedPatient =
    selectedPatientId !== "__manual__"
      ? patients.find((p) => p.id === selectedPatientId) ?? null
      : null;
  const selectedDoctor = doctors.find((d) => d.id === doctorId) ?? null;

  const startsAt = buildIstIso(dateKey, startTime);
  const endsAt = addMinutesToIso(startsAt, durationMinutes);

  const liveSlotCheck = useMemo(
    () =>
      validateBookingSlot({
        doctor: selectedDoctor,
        startsAt,
        endsAt,
        existingBookings: bookings,
      }),
    [bookings, endsAt, selectedDoctor, startsAt],
  );

  const suggestedSlots = useMemo(() => {
    if (!selectedDoctor || liveSlotCheck.ok) return [];
    return findNextAvailableSlots({
      doctor: selectedDoctor,
      dateKey,
      fromTime: startTime,
      durationMinutes,
      existingBookings: bookings,
      count: 4,
    });
  }, [bookings, dateKey, durationMinutes, liveSlotCheck.ok, selectedDoctor, startTime]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");

    const patientName = selectedPatient?.fullName ?? manualName.trim();
    const patientPhone = selectedPatient?.phoneE164 ?? manualPhone.trim();

    const parsed = bookingFormSchema.safeParse({
      patientName,
      patientPhone,
      doctorId,
      dateKey,
      startTime,
      durationMinutes,
      visitType,
      language,
      intent,
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Check appointment fields.");
      return;
    }

    if (!isValidPhone(patientPhone)) {
      setFormError("Enter a valid 10-digit Indian mobile number (e.g. +91 98765 43210).");
      return;
    }

    if (!selectedDoctor) {
      setFormError("Add at least one active doctor before booking.");
      return;
    }

    if (!liveSlotCheck.ok) {
      setFormError(liveSlotCheck.error);
      return;
    }

    setSubmitting(true);
    const result = await createBooking({
      patientId: selectedPatient?.id ?? null,
      doctorId: selectedDoctor.id,
      patientName,
      patientPhone: normalizeIndianPhone(patientPhone),
      doctorName: selectedDoctor.displayName,
      specialty: selectedDoctor.specialty,
      startsAt,
      endsAt,
      state: bookingState,
      source: bookingState === "REVIEW_REQUESTED" ? "WEB" : "STAFF",
      visitType,
      language,
      intent: intent.trim() || `${visitType} visit`,
      confidence: 100,
      idempotencyKey,
    });
    setSubmitting(false);

    if (!result.ok) {
      setFormError(result.error);
      return;
    }

    if (prefill?.followUpTaskId) {
      await updateFollowUpStatus(
        prefill.followUpTaskId,
        "BOOKED",
        `Follow-up appointment booked for ${dateKey} at ${startTime}.`,
      );
    }

    pushToast(
      bookingState === "CONFIRMED"
        ? `Confirmed appointment for ${patientName} with ${selectedDoctor.displayName}.`
        : `Created approval hold for ${patientName}. Review it in Booking approvals.`,
      "success",
    );
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      eyebrow="SHARED CLINIC CALENDAR · ASIA/KOLKATA"
      title={
        bookingState === "REVIEW_REQUESTED"
          ? "Create booking hold for approval"
          : "Schedule new appointment"
      }
      wide
    >
      {doctors.length === 0 ? (
        <div className="empty-state">
          Add at least one doctor in <strong>Doctors</strong> before scheduling appointments.
        </div>
      ) : (
        <form className="booking-modal-form" onSubmit={handleSubmit}>
          <div className="patient-form-grid">
            <label className="wide">
              <span>Patient</span>
              <select
                value={selectedPatientId}
                onChange={(event) => {
                  const id = event.target.value;
                  setSelectedPatientId(id);
                  const found = patients.find((p) => p.id === id);
                  if (found) setLanguage(found.preferredLanguage);
                }}
              >
                {patients.map((patient) => (
                  <option key={patient.id} value={patient.id}>
                    {patient.fullName} · {patient.phoneE164} ({patient.primarySpecialty === "ORTHOPAEDICS" ? "Ortho" : "Derm"})
                  </option>
                ))}
                <option value="__manual__">+ Walk-in / unregistered patient</option>
              </select>
            </label>

            {selectedPatientId === "__manual__" && (
              <>
                <label>
                  <span>Patient name</span>
                  <input
                    required
                    value={manualName}
                    onChange={(event) => setManualName(event.target.value)}
                    placeholder="e.g. Kavita Joshi"
                  />
                </label>
                <label>
                  <span>Mobile number</span>
                  <input
                    required
                    type="tel"
                    value={manualPhone}
                    onChange={(event) => setManualPhone(event.target.value)}
                    placeholder="+91 98765 43210"
                  />
                </label>
              </>
            )}

            <label>
              <span>Doctor</span>
              <select
                value={doctorId}
                onChange={(event) => setDoctorId(event.target.value)}
                required
              >
                {doctors.map((doctor) => (
                  <option key={doctor.id} value={doctor.id}>
                    {doctor.displayName} ({doctor.specialty === "ORTHOPAEDICS" ? "Ortho" : "Derm"})
                    {doctor.status === "ON_LEAVE"
                      ? " — ON LEAVE"
                      : doctor.status === "RUNNING_LATE"
                        ? " — Running late"
                        : ""}
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span>Date (IST)</span>
              <input
                type="date"
                required
                value={dateKey}
                onChange={(event) => setDateKey(event.target.value)}
              />
            </label>

            <label>
              <span>Start time (IST)</span>
              <input
                type="time"
                required
                value={startTime}
                onChange={(event) => setStartTime(event.target.value)}
              />
            </label>

            <label>
              <span>Duration</span>
              <select
                value={durationMinutes}
                onChange={(event) => setDurationMinutes(Number(event.target.value))}
              >
                <option value={15}>15 minutes</option>
                <option value={20}>20 minutes</option>
                <option value={30}>30 minutes</option>
                <option value={45}>45 minutes</option>
              </select>
            </label>

            <label>
              <span>Visit type</span>
              <select
                value={visitType}
                onChange={(event) => setVisitType(event.target.value as VisitType)}
              >
                <option value="New patient">New patient</option>
                <option value="Follow-up">Follow-up</option>
                <option value="Procedure review">Procedure review</option>
                <option value="Walk-in">Walk-in</option>
                <option value="AI draft">AI draft</option>
              </select>
            </label>

            <label>
              <span>Booking workflow</span>
              <select
                value={bookingState}
                disabled={!canConfirm}
                onChange={(event) =>
                  setBookingState(
                    event.target.value as "CONFIRMED" | "REVIEW_REQUESTED",
                  )
                }
              >
                <option value="CONFIRMED">Confirm on calendar now</option>
                <option value="REVIEW_REQUESTED">Queue as hold for staff approval</option>
              </select>
            </label>

            <label>
              <span>Patient language</span>
              <select
                value={language}
                onChange={(event) =>
                  setLanguage(event.target.value as "Hindi" | "English" | "Hinglish")
                }
              >
                <option value="Hindi">Hindi</option>
                <option value="English">English</option>
                <option value="Hinglish">Hinglish</option>
              </select>
            </label>

            <label className="wide">
              <span>Reason / symptoms (brief)</span>
              <input
                value={intent}
                onChange={(event) => setIntent(event.target.value)}
                placeholder="e.g. Itchy rash on forearms for 3 days"
              />
            </label>
          </div>

          <div
            className={`slot-check-banner ${liveSlotCheck.ok ? "ok" : "conflict"}`}
            role={liveSlotCheck.ok ? "status" : "alert"}
          >
            <strong>
              {liveSlotCheck.ok
                ? "✓ Slot available — no conflicts on shared calendar"
                : `⚠ ${liveSlotCheck.error}`}
            </strong>
            {!liveSlotCheck.ok && suggestedSlots.length > 0 && (
              <div className="slot-suggestions">
                <span>Next free slots:</span>
                {suggestedSlots.map((slot) => (
                  <button
                    key={slot.hhmm}
                    type="button"
                    className="slot-chip"
                    onClick={() => setStartTime(slot.hhmm)}
                  >
                    {slot.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {formError && (
            <div className="auth-feedback error" role="alert">
              {formError}
            </div>
          )}

          <div className="editor-actions">
            <button type="button" className="secondary-button" onClick={onClose}>
              Cancel
            </button>
            <button
              type="submit"
              className="primary-button"
              disabled={submitting || !liveSlotCheck.ok}
            >
              {submitting
                ? "Saving…"
                : bookingState === "CONFIRMED"
                  ? "Confirm appointment"
                  : "Create approval hold"}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
