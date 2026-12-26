"use client";

import { useMemo, useState } from "react";
import {
  findNextAvailableSlots,
  validateBookingSlot,
} from "@/src/lib/domain/bookings";
import {
  addDaysToIstDate,
  addMinutesToIso,
  buildIstIso,
  formatIst24Hour,
  formatIstTime,
  formatIstWeekdayShort,
  getIstDateKey,
  getIstMinutesSinceMidnight,
} from "@/src/lib/domain/ist-time";
import { useClinicStore } from "@/src/lib/store/ClinicStoreProvider";
import { T } from "@/src/lib/i18n";
import type { Booking, Specialty } from "@/src/lib/types";
import {
  DoctorAvatar,
  Modal,
  StatusPill,
  useToast,
} from "@/src/components/ui/Primitives";
import {
  NewBookingModal,
  type NewBookingPrefill,
} from "@/src/components/views/NewBookingModal";

const DEFAULT_START_HOUR = 8;
const DEFAULT_END_HOUR = 19;
const HOUR_HEIGHT_PX = 96; // 1.6px/min -> aligns accurately with hourly grid rows

export function ClinicCalendarView({
  onStartConsultation,
}: {
  onStartConsultation: (booking: Booking) => void;
}) {
  const {
    doctors,
    bookings,
    approveBooking,
    updateBookingStatus,
    toggleBookingCheckIn,
    rescheduleBooking,
  } = useClinicStore();
  const { pushToast } = useToast();

  const todayKey = getIstDateKey();
  const tomorrowKey = addDaysToIstDate(todayKey, 1);

  const [rangeMode, setRangeMode] = useState<"Today" | "Tomorrow" | "Week">("Today");
  const [specialtyFilter, setSpecialtyFilter] = useState<"ALL" | Specialty>("ALL");
  const [newBookingPrefill, setNewBookingPrefill] = useState<NewBookingPrefill | null>(null);
  const [activeBookingId, setActiveBookingId] = useState<string | null>(null);
  const [rescheduleMode, setRescheduleMode] = useState(false);
  const [rescheduleDoctorId, setRescheduleDoctorId] = useState("");
  const [rescheduleDateKey, setRescheduleDateKey] = useState(todayKey);
  const [rescheduleTime, setRescheduleTime] = useState("10:00");
  const [busyAction, setBusyAction] = useState(false);
  const [detailError, setDetailError] = useState("");

  const visibleDoctors = useMemo(
    () =>
      doctors.filter(
        (doctor) =>
          specialtyFilter === "ALL" || doctor.specialty === specialtyFilter,
      ),
    [doctors, specialtyFilter],
  );

  const activeDateKey = rangeMode === "Tomorrow" ? tomorrowKey : todayKey;

  const weekDateKeys = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDaysToIstDate(todayKey, i)),
    [todayKey],
  );

  const nonRejectedBookings = useMemo(
    () =>
      bookings.filter(
        (b) => b.state !== "REJECTED" && b.state !== "CANCELLED",
      ),
    [bookings],
  );

  const dayBookings = useMemo(
    () =>
      nonRejectedBookings.filter(
        (b) => getIstDateKey(new Date(b.startsAt)) === activeDateKey,
      ),
    [activeDateKey, nonRejectedBookings],
  );

  // Dynamically expand start/end hour if early-morning or late-evening visits exist
  const { hours, startMinute, laneTotalHeightPx } = useMemo(() => {
    let minHour = DEFAULT_START_HOUR;
    let maxHour = DEFAULT_END_HOUR;
    for (const b of dayBookings) {
      const startH = Math.floor(getIstMinutesSinceMidnight(b.startsAt) / 60);
      const endH = Math.ceil(getIstMinutesSinceMidnight(b.endsAt) / 60);
      if (startH < minHour) minHour = Math.max(0, startH);
      if (endH > maxHour) maxHour = Math.min(23, endH);
    }
    const list: string[] = [];
    for (let h = minHour; h <= maxHour; h += 1) {
      list.push(`${String(h).padStart(2, "0")}:00`);
    }
    return {
      hours: list,
      startMinute: minHour * 60,
      laneTotalHeightPx: list.length * HOUR_HEIGHT_PX,
    };
  }, [dayBookings]);

  const activeBooking = useMemo(
    () => bookings.find((b) => b.id === activeBookingId) ?? null,
    [activeBookingId, bookings],
  );

  function openDetail(booking: Booking) {
    setActiveBookingId(booking.id);
    setRescheduleMode(false);
    setDetailError("");
    setRescheduleDoctorId(booking.doctorId ?? doctors[0]?.id ?? "");
    setRescheduleDateKey(getIstDateKey(new Date(booking.startsAt)));
    setRescheduleTime(formatIst24Hour(booking.startsAt));
  }

  const rescheduleDurationMin = activeBooking
    ? Math.max(
        15,
        Math.round(
          (new Date(activeBooking.endsAt).getTime() -
            new Date(activeBooking.startsAt).getTime()) /
            60_000,
        ),
      )
    : 20;

  const rescheduleDoctor =
    doctors.find((d) => d.id === rescheduleDoctorId) ?? null;
  const rescheduleStartsAt = buildIstIso(rescheduleDateKey, rescheduleTime);
  const rescheduleEndsAt = addMinutesToIso(rescheduleStartsAt, rescheduleDurationMin);

  const rescheduleCheck = useMemo(() => {
    if (!activeBooking || !rescheduleMode) return { ok: true as const };
    return validateBookingSlot({
      doctor: rescheduleDoctor,
      startsAt: rescheduleStartsAt,
      endsAt: rescheduleEndsAt,
      existingBookings: bookings,
      ignoreBookingId: activeBooking.id,
    });
  }, [
    activeBooking,
    bookings,
    rescheduleDoctor,
    rescheduleEndsAt,
    rescheduleMode,
    rescheduleStartsAt,
  ]);

  const rescheduleSuggestions = useMemo(() => {
    if (!activeBooking || !rescheduleMode || !rescheduleDoctor || rescheduleCheck.ok) {
      return [];
    }
    return findNextAvailableSlots({
      doctor: rescheduleDoctor,
      dateKey: rescheduleDateKey,
      fromTime: rescheduleTime,
      durationMinutes: rescheduleDurationMin,
      existingBookings: bookings,
      ignoreBookingId: activeBooking.id,
      count: 4,
    });
  }, [
    activeBooking,
    bookings,
    rescheduleCheck.ok,
    rescheduleDateKey,
    rescheduleDoctor,
    rescheduleDurationMin,
    rescheduleMode,
    rescheduleTime,
  ]);

  async function handleSaveReschedule() {
    if (!activeBooking || !rescheduleDoctor) return;
    setDetailError("");
    setBusyAction(true);
    const res = await rescheduleBooking(activeBooking.id, {
      doctorId: rescheduleDoctor.id,
      startsAt: rescheduleStartsAt,
      endsAt: rescheduleEndsAt,
    });
    setBusyAction(false);
    if (!res.ok) {
      setDetailError(res.error);
      return;
    }
    pushToast(
      `Rescheduled ${activeBooking.patientName} to ${rescheduleDoctor.displayName} at ${formatIstTime(rescheduleStartsAt)}.`,
      "success",
    );
    setRescheduleMode(false);
  }

  return (
    <>
      <article className="panel calendar-panel">
        <div className="calendar-toolbar">
          <div className="segmented compact" role="tablist" aria-label="Calendar range">
            {(["Today", "Tomorrow", "Week"] as const).map((item) => (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={rangeMode === item}
                className={rangeMode === item ? "selected" : ""}
                onClick={() => setRangeMode(item)}
              >
                {item}
              </button>
            ))}
          </div>

          <div className="calendar-filters">
            <select
              aria-label="Filter by specialty"
              value={specialtyFilter}
              onChange={(event) =>
                setSpecialtyFilter(event.target.value as "ALL" | Specialty)
              }
            >
              <option value="ALL">All specialties</option>
              <option value="DERMATOLOGY">Dermatology</option>
              <option value="ORTHOPAEDICS">Orthopaedics</option>
            </select>
            <div className="calendar-legend">
              <span><i className="derm" /> Dermatology</span>
              <span><i className="ortho" /> Orthopaedics</span>
              <span><i className="hold" /> AI hold</span>
            </div>
          </div>

          <button
            type="button"
            className="primary-button"
            onClick={() =>
              setNewBookingPrefill({
                dateKey: rangeMode === "Tomorrow" ? tomorrowKey : todayKey,
                startTime: "10:00",
              })
            }
          >
            + New appointment
          </button>
        </div>

        <p className="calendar-date-summary">
          {rangeMode === "Week"
            ? `7-day view: ${formatIstWeekdayShort(weekDateKeys[0])} – ${formatIstWeekdayShort(weekDateKeys[6])} · ${nonRejectedBookings.filter((b) => weekDateKeys.includes(getIstDateKey(new Date(b.startsAt)))).length} scheduled`
            : `${formatIstWeekdayShort(activeDateKey)} · ${dayBookings.length} appointment${dayBookings.length === 1 ? "" : "s"}`}
        </p>

        {visibleDoctors.length === 0 ? (
          <div className="empty-state tall">
            No doctors match this filter. Add a doctor in the Doctors screen to build your schedule.
          </div>
        ) : rangeMode === "Week" ? (
          <div className="week-grid">
            {weekDateKeys.map((dayKey) => {
              const items = nonRejectedBookings
                .filter(
                  (b) =>
                    getIstDateKey(new Date(b.startsAt)) === dayKey &&
                    (specialtyFilter === "ALL" || b.specialty === specialtyFilter),
                )
                .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
              return (
                <section className={`week-day-column ${dayKey === todayKey ? "today" : ""}`} key={dayKey}>
                  <header className="week-day-head">
                    <strong>{formatIstWeekdayShort(dayKey)}</strong>
                    <span>{items.length}</span>
                  </header>
                  <div className="week-day-events">
                    {items.length === 0 ? (
                      <p className="week-empty">No visits</p>
                    ) : (
                      items.map((item) => {
                        const doc = doctors.find((d) => d.id === item.doctorId);
                        const needsReassign = doc?.status === "ON_LEAVE";
                        return (
                          <button
                            key={item.id}
                            type="button"
                            className={`week-event ${item.specialty === "DERMATOLOGY" ? "derm" : "ortho"} ${item.state === "REVIEW_REQUESTED" ? "soft" : ""} ${needsReassign ? "needs-reassign" : ""}`}
                            onClick={() => openDetail(item)}
                          >
                            <time>{formatIstTime(item.startsAt)}</time>
                            <strong>{item.patientName}</strong>
                            <small>
                              {item.doctorName.replace(/^Dr\s+/, "Dr ")}
                              {needsReassign ? " · Reassign" : ""}
                            </small>
                          </button>
                        );
                      })
                    )}
                    <button
                      type="button"
                      className="week-add-slot"
                      onClick={() =>
                        setNewBookingPrefill({ dateKey: dayKey, startTime: "10:00" })
                      }
                    >
                      + Add slot
                    </button>
                  </div>
                </section>
              );
            })}
          </div>
        ) : (
          <div
            className="calendar-grid dynamic-lanes"
            style={{
              gridTemplateColumns: `68px repeat(${visibleDoctors.length}, minmax(175px, 1fr))`,
            }}
          >
            <div
              className="time-column"
              style={{
                gridTemplateRows: `56px repeat(${hours.length}, ${HOUR_HEIGHT_PX}px)`,
              }}
            >
              <span />
              {hours.map((time) => (
                <time key={time}>{time}</time>
              ))}
            </div>
            {visibleDoctors.map((doctor) => {
              const laneItems = dayBookings
                .filter((b) => b.doctorId === doctor.id)
                .sort((a, b) => a.startsAt.localeCompare(b.startsAt));

              // Prevent consecutive compact cards from visually occluding each other
              const positioned = laneItems.reduce<
                Array<{ item: Booking; topPx: number; heightPx: number }>
              >((acc, item) => {
                const mins = getIstMinutesSinceMidnight(item.startsAt);
                const duration = Math.max(
                  15,
                  (new Date(item.endsAt).getTime() -
                    new Date(item.startsAt).getTime()) /
                    60_000,
                );
                const rawTop = Math.max(
                  2,
                  ((mins - startMinute) / 60) * HOUR_HEIGHT_PX,
                );
                const prev = acc[acc.length - 1];
                const topPx = prev
                  ? Math.max(rawTop, prev.topPx + prev.heightPx + 4)
                  : rawTop;
                const heightPx = Math.max(44, (duration / 60) * HOUR_HEIGHT_PX - 4);
                acc.push({
                  item,
                  topPx: Math.min(laneTotalHeightPx - heightPx - 2, topPx),
                  heightPx,
                });
                return acc;
              }, []);

              return (
                <div
                  className="doctor-lane"
                  key={doctor.id}
                  style={{
                    gridTemplateRows: `56px ${laneTotalHeightPx}px`,
                  }}
                >
                  <div className="lane-head">
                    <DoctorAvatar doctor={doctor} />
                    <span>
                      <strong>{doctor.displayName.replace(/^Dr\s+/, "")}</strong>
                      <small>
                        {doctor.specialty === "ORTHOPAEDICS" ? "Orthopaedics" : "Dermatology"}
                        {doctor.status === "RUNNING_LATE" ? " · Late" : ""}
                      </small>
                    </span>
                  </div>
                  <div
                    className="lane-slots tall-lane"
                    style={{
                      height: `${laneTotalHeightPx}px`,
                      background: `repeating-linear-gradient(to bottom, #fff 0, #fff ${HOUR_HEIGHT_PX - 1}px, #edf0f2 ${HOUR_HEIGHT_PX}px)`,
                    }}
                  >
                    {doctor.status === "ON_LEAVE" && (
                      <div className="leave-block"><T>ON LEAVE</T></div>
                    )}
                    {positioned.map(({ item, topPx, heightPx }) => {
                      const needsReassign = doctor.status === "ON_LEAVE";

                      return (
                        <button
                          type="button"
                          key={item.id}
                          className={`calendar-event interactive ${doctor.specialty === "DERMATOLOGY" ? "derm" : "ortho"} ${item.state === "REVIEW_REQUESTED" ? "soft" : ""} ${item.state === "COMPLETED" ? "done" : ""} ${needsReassign ? "needs-reassign" : ""}`}
                          style={{ top: `${topPx}px`, height: `${heightPx}px` }}
                          onClick={() => openDetail(item)}
                        >
                          <strong>
                            {item.patientName}
                            {item.checkedIn ? " ✓" : ""}
                          </strong>
                          <small>
                            {formatIstTime(item.startsAt)} · {item.visitType}
                            {item.state === "REVIEW_REQUESTED"
                              ? " · Hold"
                              : needsReassign
                                ? " · Needs reassign"
                                : ""}
                          </small>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </article>

      {newBookingPrefill && (
        <NewBookingModal
          open
          prefill={newBookingPrefill}
          onClose={() => setNewBookingPrefill(null)}
        />
      )}

      <Modal
        open={Boolean(activeBooking)}
        onClose={() => setActiveBookingId(null)}
        eyebrow={activeBooking ? `APPOINTMENT · ${activeBooking.id}` : undefined}
        title={activeBooking?.patientName ?? "Appointment details"}
      >
        {activeBooking && (
          <div className="booking-detail-modal">
            <div className="detail-meta-row">
              <StatusPill
                tone={
                  activeBooking.state === "CONFIRMED" || activeBooking.state === "COMPLETED"
                    ? "active"
                    : activeBooking.state === "REVIEW_REQUESTED"
                      ? "warning"
                      : "danger"
                }
              >
                {activeBooking.state.replaceAll("_", " ")}
              </StatusPill>
              {activeBooking.checkedIn && <StatusPill tone="active">Checked in</StatusPill>}
              {doctors.find((d) => d.id === activeBooking.doctorId)?.status === "ON_LEAVE" && (
                <StatusPill tone="danger">Doctor on leave — reassign</StatusPill>
              )}
            </div>

            <dl className="detail-grid">
              <div>
                <dt>Time (IST)</dt>
                <dd>
                  {formatIstWeekdayShort(getIstDateKey(new Date(activeBooking.startsAt)))} ·{" "}
                  {formatIstTime(activeBooking.startsAt)} – {formatIstTime(activeBooking.endsAt)}
                </dd>
              </div>
              <div>
                <dt>Doctor</dt>
                <dd>{activeBooking.doctorName}</dd>
              </div>
              <div>
                <dt>Mobile</dt>
                <dd>{activeBooking.patientPhone || "On patient file"}</dd>
              </div>
              <div>
                <dt>Visit type / source</dt>
                <dd>
                  {activeBooking.visitType} ({activeBooking.source})
                </dd>
              </div>
              <div className="wide">
                <dt>Reason</dt>
                <dd>{activeBooking.intent || "General consultation"}</dd>
              </div>
            </dl>

            {rescheduleMode && (
              <div className="reschedule-box">
                <p className="eyebrow">RESCHEDULE OR REASSIGN DOCTOR</p>
                <div className="patient-form-grid">
                  <label>
                    <span>Doctor</span>
                    <select
                      value={rescheduleDoctorId}
                      onChange={(event) => setRescheduleDoctorId(event.target.value)}
                    >
                      {doctors.map((doctor) => (
                        <option key={doctor.id} value={doctor.id}>
                          {doctor.displayName}
                          {doctor.status === "ON_LEAVE" ? " (On leave)" : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span>Date</span>
                    <input
                      type="date"
                      value={rescheduleDateKey}
                      onChange={(event) => setRescheduleDateKey(event.target.value)}
                    />
                  </label>
                  <label>
                    <span>Start time</span>
                    <input
                      type="time"
                      value={rescheduleTime}
                      onChange={(event) => setRescheduleTime(event.target.value)}
                    />
                  </label>
                </div>
                <div
                  className={`slot-check-banner ${rescheduleCheck.ok ? "ok" : "conflict"}`}
                >
                  <strong>
                    {rescheduleCheck.ok
                      ? "✓ New slot is conflict-free"
                      : `⚠ ${rescheduleCheck.error}`}
                  </strong>
                  {!rescheduleCheck.ok && rescheduleSuggestions.length > 0 && (
                    <div className="slot-suggestions">
                      <span>Try:</span>
                      {rescheduleSuggestions.map((slot) => (
                        <button
                          key={slot.hhmm}
                          type="button"
                          className="slot-chip"
                          onClick={() => setRescheduleTime(slot.hhmm)}
                        >
                          {slot.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="editor-actions">
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => setRescheduleMode(false)}
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    className="primary-button"
                    disabled={busyAction || !rescheduleCheck.ok}
                    onClick={handleSaveReschedule}
                  >
                    {busyAction ? "Saving…" : "Save new slot"}
                  </button>
                </div>
              </div>
            )}

            {detailError && (
              <div className="auth-feedback error" role="alert">
                {detailError}
              </div>
            )}

            {!rescheduleMode && (
              <div className="detail-actions">
                {activeBooking.state === "REVIEW_REQUESTED" && (
                  <button
                    type="button"
                    className="primary-button"
                    disabled={busyAction}
                    onClick={async () => {
                      setBusyAction(true);
                      const res = await approveBooking(activeBooking.id);
                      setBusyAction(false);
                      if (!res.ok) setDetailError(res.error);
                      else {
                        pushToast("Booking approved and confirmed on calendar.", "success");
                        setActiveBookingId(null);
                      }
                    }}
                  >
                    Approve & confirm
                  </button>
                )}

                {activeBooking.state === "CONFIRMED" && (
                  <>
                    <button
                      type="button"
                      className="secondary-button"
                      disabled={busyAction}
                      onClick={async () => {
                        setBusyAction(true);
                        const res = await toggleBookingCheckIn(
                          activeBooking.id,
                          !activeBooking.checkedIn,
                        );
                        setBusyAction(false);
                        if (!res.ok) setDetailError(res.error);
                        else
                          pushToast(
                            activeBooking.checkedIn
                              ? "Check-in reverted."
                              : `${activeBooking.patientName} checked in.`,
                            "success",
                          );
                      }}
                    >
                      {activeBooking.checkedIn ? "Undo check-in" : "Check in patient"}
                    </button>
                    <button
                      type="button"
                      className="primary-button"
                      onClick={() => {
                        const target = activeBooking;
                        setActiveBookingId(null);
                        onStartConsultation(target);
                      }}
                    >
                      Start consultation →
                    </button>
                  </>
                )}

                {activeBooking.state !== "COMPLETED" && (
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => setRescheduleMode(true)}
                  >
                    Reschedule / reassign
                  </button>
                )}

                {activeBooking.state === "CONFIRMED" && (
                  <button
                    type="button"
                    className="secondary-button danger-text"
                    disabled={busyAction}
                    onClick={async () => {
                      setBusyAction(true);
                      const res = await updateBookingStatus(
                        activeBooking.id,
                        "CANCELLED",
                      );
                      setBusyAction(false);
                      if (!res.ok) setDetailError(res.error);
                      else {
                        pushToast("Appointment cancelled.", "info");
                        setActiveBookingId(null);
                      }
                    }}
                  >
                    Cancel booking
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}
