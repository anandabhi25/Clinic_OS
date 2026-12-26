import type {
  AppView,
  Booking,
  ConsultationNote,
  Doctor,
  FollowUpTask,
  Patient,
} from "../types.ts";
import { computeFollowUpStats, type FollowUpStats } from "./followups.ts";
import { getIstDateKey } from "./ist-time.ts";

export type ClinicAlert = {
  id: string;
  severity: "danger" | "warning" | "info";
  title: string;
  detail: string;
  targetView: AppView;
};

export type ClinicMetrics = {
  todayKey: string;
  todayBookings: Booking[];
  appointmentsTodayCount: number;
  confirmedTodayCount: number;
  checkedInTodayCount: number;
  completedTodayCount: number;
  pendingApprovals: Booking[];
  pendingApprovalsCount: number;
  approvedTotalCount: number;
  rejectedTotalCount: number;
  approvalRatePct: number;
  activeDoctorsCount: number;
  onLeaveDoctorsCount: number;
  needsReassignBookings: Booking[];
  signedNotesCount: number;
  patientsCount: number;
  followUpStats: FollowUpStats;
  alerts: ClinicAlert[];
};

export function computeClinicMetrics(
  input: {
    bookings: readonly Booking[];
    doctors: readonly Doctor[];
    patients: readonly Patient[];
    notes: readonly ConsultationNote[];
    followUps: readonly FollowUpTask[];
  },
  now: Date = new Date(),
): ClinicMetrics {
  const todayKey = getIstDateKey(now);
  const doctorById = new Map(input.doctors.map((d) => [d.id, d]));

  const todayBookings = input.bookings
    .filter(
      (b) =>
        b.state !== "REJECTED" &&
        b.state !== "CANCELLED" &&
        getIstDateKey(new Date(b.startsAt)) === todayKey,
    )
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));

  const confirmedTodayCount = todayBookings.filter(
    (b) => b.state === "CONFIRMED" || b.state === "APPROVED",
  ).length;
  const checkedInTodayCount = todayBookings.filter((b) => b.checkedIn).length;
  const completedTodayCount = todayBookings.filter(
    (b) => b.state === "COMPLETED",
  ).length;

  const pendingApprovals = input.bookings.filter(
    (b) => b.state === "REVIEW_REQUESTED",
  );
  const reviewedCount = input.bookings.filter(
    (b) =>
      b.state === "CONFIRMED" ||
      b.state === "APPROVED" ||
      b.state === "COMPLETED" ||
      b.state === "REJECTED",
  ).length;
  const approvedTotalCount = input.bookings.filter(
    (b) =>
      b.state === "CONFIRMED" ||
      b.state === "APPROVED" ||
      b.state === "COMPLETED",
  ).length;
  const rejectedTotalCount = input.bookings.filter(
    (b) => b.state === "REJECTED",
  ).length;
  const approvalRatePct =
    reviewedCount === 0
      ? 0
      : Math.round((approvedTotalCount / reviewedCount) * 100);

  const activeDoctorsCount = input.doctors.filter(
    (d) => d.active && d.status !== "ON_LEAVE",
  ).length;
  const onLeaveDoctorsCount = input.doctors.filter(
    (d) => d.active && d.status === "ON_LEAVE",
  ).length;

  const needsReassignBookings = input.bookings.filter((b) => {
    if (b.state !== "CONFIRMED" && b.state !== "REVIEW_REQUESTED") return false;
    if (!b.doctorId) return false;
    const doc = doctorById.get(b.doctorId);
    return doc?.status === "ON_LEAVE";
  });

  const signedNotesCount = input.notes.filter(
    (n) => n.noteState === "APPROVED_LOCKED",
  ).length;
  const followUpStats = computeFollowUpStats(input.followUps, now);

  const alerts: ClinicAlert[] = [];
  if (needsReassignBookings.length > 0) {
    alerts.push({
      id: "alert-reassign",
      severity: "danger",
      title: `${needsReassignBookings.length} booking${needsReassignBookings.length === 1 ? " needs" : "s need"} doctor reassignment`,
      detail: `${needsReassignBookings[0].patientName} is assigned to a doctor marked On leave.`,
      targetView: "Clinic calendar",
    });
  }
  if (pendingApprovals.length > 0) {
    alerts.push({
      id: "alert-approvals",
      severity: "warning",
      title: `${pendingApprovals.length} booking hold${pendingApprovals.length === 1 ? "" : "s"} awaiting review`,
      detail: "Approve or reschedule holds so patients receive confirmed slots.",
      targetView: "Approvals",
    });
  }
  if (followUpStats.overdue > 0) {
    alerts.push({
      id: "alert-overdue-fu",
      severity: "danger",
      title: `${followUpStats.overdue} overdue follow-up task${followUpStats.overdue === 1 ? "" : "s"}`,
      detail: "Review overdue patients and queue WhatsApp/SMS or staff call outreach.",
      targetView: "Follow-ups",
    });
  }
  if (followUpStats.dueToday > 0) {
    alerts.push({
      id: "alert-due-today-fu",
      severity: "info",
      title: `${followUpStats.dueToday} follow-up${followUpStats.dueToday === 1 ? "" : "s"} due today`,
      detail: "Log outreach or book follow-up visits directly from the queue.",
      targetView: "Follow-ups",
    });
  }

  return {
    todayKey,
    todayBookings,
    appointmentsTodayCount: todayBookings.length,
    confirmedTodayCount,
    checkedInTodayCount,
    completedTodayCount,
    pendingApprovals,
    pendingApprovalsCount: pendingApprovals.length,
    approvedTotalCount,
    rejectedTotalCount,
    approvalRatePct,
    activeDoctorsCount,
    onLeaveDoctorsCount,
    needsReassignBookings,
    signedNotesCount,
    patientsCount: input.patients.length,
    followUpStats,
    alerts,
  };
}
