"use client";

import { useMemo, useState } from "react";
import {
  findNextAvailableSlots,
  validateBookingSlot,
} from "@/src/lib/domain/bookings";
import {
  addMinutesToIso,
  buildIstIso,
  formatIstTime,
  formatRelativeDayLabel,
  getIstDateKey,
} from "@/src/lib/domain/ist-time";
import { canApproveBookings } from "@/src/lib/domain/permissions";
import { T } from "@/src/lib/i18n";
import { useClinicStore } from "@/src/lib/store/ClinicStoreProvider";
import type { Booking } from "@/src/lib/types";
import { Modal, StatusPill, useToast } from "@/src/components/ui/Primitives";
import { NewBookingModal } from "@/src/components/views/NewBookingModal";

type FilterTab = "Needs review" | "Approved" | "Rejected" | "All";

const REJECTION_REASONS = [
  "Doctor unavailable for this slot",
  "Slot clashes with another patient",
  "Duplicate booking request",
  "Patient requested cancellation",
];

function bookingBucket(booking: Booking): Exclude<FilterTab, "All"> {
  if (booking.state === "REVIEW_REQUESTED") return "Needs review";
  if (booking.state === "REJECTED" || booking.state === "CANCELLED") {
    return "Rejected";
  }
  return "Approved";
}

export function ApprovalsView({
  onOpenCalendar,
}: {
  onOpenCalendar: () => void;
}) {
  const {
    actor,
    doctors,
    bookings,
    approveBooking,
    rejectBooking,
    returnBookingToReview,
    rescheduleBooking,
  } = useClinicStore();
  const { pushToast } = useToast();

  const [filter, setFilter] = useState<FilterTab>("Needs review");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState(REJECTION_REASONS[0]);
  const [rescheduleBookingItem, setRescheduleBookingItem] = useState<Booking | null>(null);
  const [newHoldOpen, setNewHoldOpen] = useState(false);

  const canAct = canApproveBookings(actor.role);

  const shown = useMemo(
    () =>
      bookings.filter(
        (booking) => filter === "All" || bookingBucket(booking) === filter,
      ),
    [bookings, filter],
  );

  async function handleApprove(booking: Booking) {
    setBusyId(booking.id);
    const res = await approveBooking(booking.id);
    setBusyId(null);
    if (!res.ok) {
      pushToast(res.error, "error");
      if (
        res.code === "BOOKING_SLOT_CONFLICT" ||
        res.code === "BOOKING_DOCTOR_ON_LEAVE"
      ) {
        setRescheduleBookingItem(booking);
      }
      return;
    }
    pushToast(
      `Approved ${booking.patientName} (${formatRelativeDayLabel(booking.startsAt)}). Saved to calendar. No message was sent: WhatsApp/SMS is not set up yet, so please tell the patient.`,
      "success",
    );
  }

  async function handleRejectConfirm(booking: Booking) {
    setBusyId(booking.id);
    const res = await rejectBooking(booking.id, rejectReason);
    setBusyId(null);
    if (!res.ok) {
      pushToast(res.error, "error");
      return;
    }
    setRejectingId(null);
    pushToast(`Rejected hold for ${booking.patientName}.`, "info");
  }

  async function handleReturnToReview(booking: Booking) {
    setBusyId(booking.id);
    const res = await returnBookingToReview(booking.id);
    setBusyId(null);
    if (!res.ok) {
      pushToast(res.error, "error");
      return;
    }
    pushToast(`Returned ${booking.patientName} to review queue.`, "info");
  }

  return (
    <>
      <div className="approvals-bar">
        <div className="filter-row">
          {(["Needs review", "Approved", "Rejected", "All"] as const).map((tab) => (
            <button
              type="button"
              key={tab}
              className={filter === tab ? "active" : ""}
              onClick={() => setFilter(tab)}
            >
              {tab}
              <span>
                {tab === "All"
                  ? bookings.length
                  : bookings.filter((b) => bookingBucket(b) === tab).length}
              </span>
            </button>
          ))}
        </div>
        <div className="approvals-bar-actions">
          <button type="button" className="secondary-button" onClick={onOpenCalendar}>
            View calendar
          </button>
          <button
            type="button"
            className="primary-button"
            onClick={() => setNewHoldOpen(true)}
          >
            + New hold request
          </button>
        </div>
      </div>

      {!canAct && (
        <div className="setup-notice" style={{ marginBottom: 14 }}>
          <i>i</i>
          <p>
            <strong>Read-only approval view</strong> — your current role (
            <code>{actor.role}</code>) can inspect bookings, while Administrators,
            Receptionists, and Doctors can approve or reject holds.
          </p>
        </div>
      )}

      <section className="approval-list">
        {shown.map((booking) => {
          const bucket = bookingBucket(booking);
          const doctor = doctors.find((d) => d.id === booking.doctorId) ?? null;
          const slotCheck =
            booking.state === "REVIEW_REQUESTED"
              ? validateBookingSlot({
                  doctor,
                  startsAt: booking.startsAt,
                  endsAt: booking.endsAt,
                  existingBookings: bookings,
                  ignoreBookingId: booking.id,
                })
              : { ok: true as const };

          return (
            <article className="panel booking-card" key={booking.id}>
              <div className="booking-main">
                <span className="patient-avatar">
                  {booking.patientName
                    .split(" ")
                    .map((part) => part[0])
                    .join("")
                    .slice(0, 2)
                    .toUpperCase()}
                </span>
                <div className="booking-details">
                  <div>
                    <h2>{booking.patientName}</h2>
                    <StatusPill
                      tone={
                        bucket === "Approved"
                          ? "active"
                          : bucket === "Rejected"
                            ? "danger"
                            : "warning"
                      }
                    >
                      {booking.state === "COMPLETED"
                        ? "Completed"
                        : bucket}
                    </StatusPill>
                    {booking.notificationStatus === "QUEUED_SANDBOX" && (
                      <StatusPill tone="lavender">
                        Patient not messaged (WhatsApp/SMS not set up)
                      </StatusPill>
                    )}
                  </div>
                  <p>
                    {booking.patientPhone || "Phone on file"} · {booking.language} ·{" "}
                    {booking.source === "VOICE_AI"
                      ? `AI confidence ${booking.confidence}%`
                      : `Source: ${booking.source}`}
                  </p>
                  <blockquote>“{booking.intent || "Clinic consultation"}”</blockquote>
                  {!slotCheck.ok && (
                    <p className="inline-conflict-warning" role="alert">
                      ⚠ {slotCheck.error}
                    </p>
                  )}
                  {booking.rejectionReason && (
                    <p className="rejection-note">
                      Rejection reason: {booking.rejectionReason}
                    </p>
                  )}
                </div>
              </div>

              <div className="booking-slot">
                <p className="eyebrow"><T>PROPOSED SLOT</T></p>
                <strong>{formatRelativeDayLabel(booking.startsAt)}</strong>
                <span>{booking.doctorName}</span>
                <small>
                  {booking.specialty === "ORTHOPAEDICS" ? "Orthopaedics" : "Dermatology"} ·{" "}
                  {booking.visitType}
                </small>
              </div>

              <div className="booking-actions">
                {booking.state === "REVIEW_REQUESTED" ? (
                  rejectingId === booking.id ? (
                    <div className="reject-inline-box">
                      <select
                        aria-label="Rejection reason"
                        value={rejectReason}
                        onChange={(event) => setRejectReason(event.target.value)}
                      >
                        {REJECTION_REASONS.map((reason) => (
                          <option key={reason} value={reason}>
                            {reason}
                          </option>
                        ))}
                      </select>
                      <div className="reject-inline-buttons">
                        <button
                          type="button"
                          className="secondary-button"
                          onClick={() => setRejectingId(null)}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          className="secondary-button danger-text"
                          disabled={busyId === booking.id}
                          onClick={() => handleRejectConfirm(booking)}
                        >
                          Confirm reject
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="secondary-button danger-text"
                        disabled={!canAct || busyId === booking.id}
                        onClick={() => {
                          setRejectReason(REJECTION_REASONS[0]);
                          setRejectingId(booking.id);
                        }}
                      >
                        <T>Reject</T>
                      </button>
                      {!slotCheck.ok ? (
                        <button
                          type="button"
                          className="primary-button"
                          disabled={!canAct || busyId === booking.id}
                          onClick={() => setRescheduleBookingItem(booking)}
                        >
                          Reschedule & approve
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="primary-button"
                          disabled={!canAct || busyId === booking.id}
                          onClick={() => handleApprove(booking)}
                        >
                          {busyId === booking.id ? "Saving…" : "Approve & confirm"}
                        </button>
                      )}
                    </>
                  )
                ) : booking.state !== "COMPLETED" ? (
                  <button
                    type="button"
                    className="secondary-button"
                    disabled={!canAct || busyId === booking.id}
                    onClick={() => handleReturnToReview(booking)}
                  >
                    <T>Return to review</T>
                  </button>
                ) : (
                  <span className="completed-tag">Visit completed</span>
                )}
              </div>
            </article>
          );
        })}

        {shown.length === 0 && (
          <div className="panel empty-state tall">
            <T>No bookings in this state.</T>
          </div>
        )}
      </section>

      {newHoldOpen && (
        <NewBookingModal
          open
          prefill={{ defaultState: "REVIEW_REQUESTED", visitType: "AI draft" }}
          onClose={() => setNewHoldOpen(false)}
        />
      )}

      {rescheduleBookingItem && (
        <RescheduleAndApproveModal
          booking={rescheduleBookingItem}
          onClose={() => setRescheduleBookingItem(null)}
          onRescheduleApprove={async (doctorId, startsAt, endsAt) => {
            const res = await rescheduleBooking(rescheduleBookingItem.id, {
              doctorId,
              startsAt,
              endsAt,
              approve: true,
            });
            if (!res.ok) return res;
            pushToast(
              `Rescheduled & approved ${rescheduleBookingItem.patientName} for ${formatIstTime(startsAt)}.`,
              "success",
            );
            setRescheduleBookingItem(null);
            return res;
          }}
        />
      )}
    </>
  );
}

function RescheduleAndApproveModal({
  booking,
  onClose,
  onRescheduleApprove,
}: {
  booking: Booking;
  onClose: () => void;
  onRescheduleApprove: (
    doctorId: string,
    startsAt: string,
    endsAt: string,
  ) => Promise<{ ok: boolean; error?: string }>;
}) {
  const { doctors, bookings } = useClinicStore();
  const [doctorId, setDoctorId] = useState(
    doctors.find((d) => d.id === booking.doctorId && d.status !== "ON_LEAVE")?.id ??
      doctors.find((d) => d.specialty === booking.specialty && d.status !== "ON_LEAVE")?.id ??
      doctors[0]?.id ??
      "",
  );
  const [dateKey, setDateKey] = useState(getIstDateKey(new Date(booking.startsAt)));
  const [time, setTime] = useState("10:00");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const duration = Math.max(
    15,
    Math.round(
      (new Date(booking.endsAt).getTime() - new Date(booking.startsAt).getTime()) /
        60_000,
    ),
  );
  const doctor = doctors.find((d) => d.id === doctorId) ?? null;
  const startsAt = buildIstIso(dateKey, time);
  const endsAt = addMinutesToIso(startsAt, duration);

  const check = validateBookingSlot({
    doctor,
    startsAt,
    endsAt,
    existingBookings: bookings,
    ignoreBookingId: booking.id,
  });

  const suggestions = doctor
    ? findNextAvailableSlots({
        doctor,
        dateKey,
        fromTime: time,
        durationMinutes: duration,
        existingBookings: bookings,
        ignoreBookingId: booking.id,
        count: 4,
      })
    : [];

  return (
    <Modal
      open
      onClose={onClose}
      eyebrow="RESOLVE SLOT CONFLICT"
      title={`Reschedule & approve: ${booking.patientName}`}
    >
      <div className="patient-form-grid">
        <label className="wide">
          <span>Doctor</span>
          <select
            value={doctorId}
            onChange={(event) => setDoctorId(event.target.value)}
          >
            {doctors.map((doc) => (
              <option key={doc.id} value={doc.id}>
                {doc.displayName} ({doc.specialty === "ORTHOPAEDICS" ? "Ortho" : "Derm"})
                {doc.status === "ON_LEAVE" ? " — ON LEAVE" : ""}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Date (IST)</span>
          <input
            type="date"
            value={dateKey}
            onChange={(event) => setDateKey(event.target.value)}
          />
        </label>
        <label>
          <span>Time (IST)</span>
          <input
            type="time"
            value={time}
            onChange={(event) => setTime(event.target.value)}
          />
        </label>
      </div>

      <div className={`slot-check-banner ${check.ok ? "ok" : "conflict"}`}>
        <strong>{check.ok ? "✓ Conflict resolved — ready to approve" : `⚠ ${check.error}`}</strong>
        {!check.ok && suggestions.length > 0 && (
          <div className="slot-suggestions">
            <span>Free slots:</span>
            {suggestions.map((slot) => (
              <button
                key={slot.hhmm}
                type="button"
                className="slot-chip"
                onClick={() => setTime(slot.hhmm)}
              >
                {slot.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {error && (
        <div className="auth-feedback error" role="alert">
          {error}
        </div>
      )}

      <div className="editor-actions">
        <button type="button" className="secondary-button" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="primary-button"
          disabled={saving || !check.ok || !doctor}
          onClick={async () => {
            setSaving(true);
            setError("");
            const res = await onRescheduleApprove(doctorId, startsAt, endsAt);
            setSaving(false);
            if (!res.ok) setError(res.error ?? "Failed to approve booking.");
          }}
        >
          {saving ? "Saving…" : "Reschedule & approve"}
        </button>
      </div>
    </Modal>
  );
}
