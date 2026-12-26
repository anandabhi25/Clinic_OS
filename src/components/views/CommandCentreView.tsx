"use client";

import { useMemo, useState } from "react";
import {
  formatIst24Hour,
  formatRelativeDayLabel,
  getIstDateKey,
} from "@/src/lib/domain/ist-time";
import { computeClinicMetrics } from "@/src/lib/domain/metrics";
import { T } from "@/src/lib/i18n";
import { useClinicStore } from "@/src/lib/store/ClinicStoreProvider";
import type { AppView, Booking } from "@/src/lib/types";
import { DoctorAvatar, StatusPill } from "@/src/components/ui/Primitives";
import { NewBookingModal } from "@/src/components/views/NewBookingModal";

function MetricCard({
  label,
  value,
  note,
  tone,
  onClick,
}: {
  label: string;
  value: string;
  note: string;
  tone: "teal" | "blue" | "amber" | "violet";
  onClick?: () => void;
}) {
  return (
    <article
      className="metric-card"
      style={{ cursor: onClick ? "pointer" : "default" }}
      onClick={onClick}
    >
      <div className="metric-head">
        <span className={`metric-icon ${tone}`}>{label.slice(0, 1)}</span>
        <span className="trend">{note}</span>
      </div>
      <strong>{value}</strong>
      <p>{label}</p>
    </article>
  );
}

export function CommandCentreView({
  onNavigate,
  onStartConsultation,
}: {
  onNavigate: (view: AppView) => void;
  onStartConsultation: (booking: Booking) => void;
}) {
  const { bookings, doctors, patients, notes, followUps } = useClinicStore();
  const [newBookingOpen, setNewBookingOpen] = useState(false);

  const metrics = useMemo(
    () =>
      computeClinicMetrics({
        bookings,
        doctors,
        patients,
        notes,
        followUps,
      }),
    [bookings, doctors, followUps, notes, patients],
  );

  const doctorById = useMemo(
    () => new Map(doctors.map((d) => [d.id, d])),
    [doctors],
  );
  const todayKey = getIstDateKey();

  return (
    <>
      <section className="metric-grid" aria-label="Live clinic performance">
        <MetricCard
          label="Appointments today"
          value={String(metrics.appointmentsTodayCount)}
          note={`${metrics.confirmedTodayCount} confirmed · ${metrics.checkedInTodayCount} checked in`}
          tone="teal"
          onClick={() => onNavigate("Clinic calendar")}
        />
        <MetricCard
          label="Pending approvals"
          value={String(metrics.pendingApprovalsCount)}
          note={
            metrics.approvedTotalCount + metrics.rejectedTotalCount > 0
              ? `${metrics.approvedTotalCount} confirmed · ${metrics.rejectedTotalCount} rejected`
              : "Review queue"
          }
          tone="blue"
          onClick={() => onNavigate("Approvals")}
        />
        <MetricCard
          label="Active doctors"
          value={`${metrics.activeDoctorsCount}/${doctors.length}`}
          note={
            metrics.onLeaveDoctorsCount > 0
              ? `${metrics.onLeaveDoctorsCount} on leave`
              : "All scheduled"
          }
          tone="amber"
          onClick={() => onNavigate("Doctors")}
        />
        <MetricCard
          label="Follow-ups due"
          value={String(
            metrics.followUpStats.dueToday + metrics.followUpStats.overdue,
          )}
          note={`${metrics.followUpStats.overdue} overdue · ${metrics.followUpStats.completionRatePct}% done`}
          tone="violet"
          onClick={() => onNavigate("Follow-ups")}
        />
      </section>

      <section className="dashboard-grid">
        <article className="panel live-queue">
          <div className="panel-heading">
            <div>
              <p className="eyebrow"><T>LIVE OPERATIONS</T></p>
              <h2><T>Today’s patient flow</T></h2>
            </div>
            <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
              <button
                type="button"
                className="secondary-button"
                onClick={() => setNewBookingOpen(true)}
              >
                + New booking
              </button>
              <button
                type="button"
                className="text-button"
                onClick={() => onNavigate("Clinic calendar")}
              >
                <T>Open calendar →</T>
              </button>
            </div>
          </div>

          {metrics.todayBookings.length === 0 ? (
            <div className="empty-state">
              No appointments scheduled for today yet. Click{" "}
              <strong>+ New booking</strong> to add the first visit.
            </div>
          ) : (
            <div className="queue-list">
              {metrics.todayBookings.slice(0, 6).map((item) => {
                const doc = item.doctorId ? doctorById.get(item.doctorId) : null;
                const needsReassign = doc?.status === "ON_LEAVE";
                const pillLabel = needsReassign
                  ? "Needs reassign"
                  : item.state === "REVIEW_REQUESTED"
                    ? "Soft hold"
                    : item.state === "COMPLETED"
                      ? "Completed"
                      : item.checkedIn
                        ? "Checked in"
                        : "Confirmed";
                const pillTone = needsReassign
                  ? "danger"
                  : item.state === "REVIEW_REQUESTED"
                    ? "warning"
                    : item.checkedIn || item.state === "COMPLETED"
                      ? "active"
                      : "neutral";

                return (
                  <div
                    className="queue-row"
                    key={item.id}
                    style={{ cursor: "pointer" }}
                    onClick={() =>
                      item.state === "CONFIRMED"
                        ? onStartConsultation(item)
                        : onNavigate(
                            item.state === "REVIEW_REQUESTED"
                              ? "Approvals"
                              : "Clinic calendar",
                          )
                    }
                  >
                    <time>{formatIst24Hour(item.startsAt)}</time>
                    <span className="patient-dot">
                      {item.patientName.slice(0, 1).toUpperCase()}
                    </span>
                    <div>
                      <strong>{item.patientName}</strong>
                      <small>
                        {item.visitType} · {item.doctorName}
                      </small>
                    </div>
                    <StatusPill tone={pillTone}>{pillLabel}</StatusPill>
                  </div>
                );
              })}
            </div>
          )}
        </article>

        <article className="panel approval-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow"><T>HUMAN CHECKPOINT</T></p>
              <h2><T>AI booking drafts</T></h2>
            </div>
            <span className="count-badge">{metrics.pendingApprovalsCount}</span>
          </div>
          {metrics.pendingApprovals.slice(0, 5).map((booking) => (
            <button
              type="button"
              className="approval-preview"
              key={booking.id}
              onClick={() => onNavigate("Approvals")}
            >
              <span className="language-tag">
                {booking.language === "Hindi" ? "हि" : "EN"}
              </span>
              <span>
                <strong>{booking.patientName}</strong>
                <small>
                  {formatRelativeDayLabel(booking.startsAt)} · {booking.doctorName}
                </small>
              </span>
              <b>{booking.confidence}%</b>
            </button>
          ))}
          {metrics.pendingApprovals.length === 0 && (
            <div className="empty-state">
              <T>All booking drafts are reviewed.</T>
            </div>
          )}
        </article>
      </section>

      <section className="dashboard-grid lower-grid">
        <article className="panel doctor-strip">
          <div className="panel-heading">
            <div>
              <p className="eyebrow"><T>CARE TEAM</T></p>
              <h2><T>Doctor status</T></h2>
            </div>
            <button
              type="button"
              className="text-button"
              onClick={() => onNavigate("Doctors")}
            >
              <T>Manage team →</T>
            </button>
          </div>
          {doctors.length === 0 ? (
            <div className="empty-state">
              No doctors configured yet. Open <strong>Doctors</strong> to add your
              team.
            </div>
          ) : (
            <div className="doctor-cards">
              {doctors.slice(0, 4).map((doctor) => {
                const docToday = bookings.filter(
                  (b) =>
                    b.doctorId === doctor.id &&
                    b.state !== "REJECTED" &&
                    b.state !== "CANCELLED" &&
                    getIstDateKey(new Date(b.startsAt)) === todayKey,
                ).length;
                return (
                  <div className="doctor-mini" key={doctor.id}>
                    <DoctorAvatar doctor={doctor} />
                    <div>
                      <strong>{doctor.displayName}</strong>
                      <small>
                        {doctor.specialty === "ORTHOPAEDICS"
                          ? "Orthopaedics"
                          : "Dermatology"}{" "}
                        · {docToday} today
                      </small>
                    </div>
                    <StatusPill
                      tone={
                        doctor.status === "ON_TIME"
                          ? "active"
                          : doctor.status === "RUNNING_LATE"
                            ? "warning"
                            : "danger"
                      }
                    >
                      {doctor.status === "ON_TIME"
                        ? "On time"
                        : doctor.status === "RUNNING_LATE"
                          ? "Running late"
                          : "On leave"}
                    </StatusPill>
                  </div>
                );
              })}
            </div>
          )}
        </article>

        <article className="panel followup-card">
          <div className="panel-heading">
            <div>
              <p className="eyebrow"><T>CARE CONTINUITY</T></p>
              <h2><T>Follow-up pulse</T></h2>
            </div>
            <button
              type="button"
              className="text-button"
              onClick={() => onNavigate("Follow-ups")}
            >
              <T>View queue →</T>
            </button>
          </div>
          <div className="followup-chart">
            <div
              className="donut"
              style={{
                background: `conic-gradient(var(--teal) 0 ${metrics.followUpStats.completionRatePct}%, var(--line) ${metrics.followUpStats.completionRatePct}% 100%)`,
              }}
            >
              <span>
                <strong>{metrics.followUpStats.completionRatePct}%</strong>
                <small><T>completed</T></small>
              </span>
            </div>
            <div className="followup-legend">
              <p>
                <i className="complete" /> {metrics.followUpStats.completed} completed
              </p>
              <p>
                <i className="due" /> {metrics.followUpStats.dueToday} due today
              </p>
              <p>
                <i className="overdue" /> {metrics.followUpStats.overdue} overdue
              </p>
              <p style={{ color: "var(--muted)", fontSize: 12 }}>
                {metrics.patientsCount} patients · {metrics.signedNotesCount} signed notes
              </p>
            </div>
          </div>
        </article>
      </section>

      {newBookingOpen && (
        <NewBookingModal
          open
          onClose={() => setNewBookingOpen(false)}
        />
      )}
    </>
  );
}
