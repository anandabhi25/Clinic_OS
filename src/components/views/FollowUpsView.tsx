"use client";

import { useMemo, useState } from "react";
import {
  classifyFollowUpBucket,
  computeFollowUpStats,
  computeSnoozedDueDate,
} from "@/src/lib/domain/followups";
import {
  addDaysToIstDate,
  buildIstIso,
  formatIstShortDate,
  getIstDateKey,
} from "@/src/lib/domain/ist-time";
import { canManageAutomationRules } from "@/src/lib/domain/permissions";
import { T } from "@/src/lib/i18n";
import { useClinicStore } from "@/src/lib/store/ClinicStoreProvider";
import type {
  FollowUpChannel,
  FollowUpPriority,
  FollowUpTask,
} from "@/src/lib/types";
import { Modal, StatusPill, useToast } from "@/src/components/ui/Primitives";
import {
  NewBookingModal,
  type NewBookingPrefill,
} from "@/src/components/views/NewBookingModal";

type FilterBucket = "all" | "overdue" | "due_today" | "upcoming" | "contacted" | "completed";

export function FollowUpsView() {
  const {
    actor,
    patients,
    doctors,
    followUps,
    automationRules,
    createFollowUp,
    updateFollowUpStatus,
    snoozeFollowUp,
    updateAutomationRules,
  } = useClinicStore();
  const { pushToast } = useToast();

  const [filter, setFilter] = useState<FilterBucket>("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [newTaskOpen, setNewTaskOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [bookingPrefill, setBookingPrefill] = useState<NewBookingPrefill | null>(null);

  // New task form state
  const [newPatientId, setNewPatientId] = useState(patients[0]?.id ?? "");
  const [newDoctorId, setNewDoctorId] = useState(doctors[0]?.id ?? "");
  const [newReason, setNewReason] = useState("");
  const [newDueDate, setNewDueDate] = useState(
    addDaysToIstDate(getIstDateKey(), 7),
  );
  const [newPriority, setNewPriority] = useState<FollowUpPriority>("ROUTINE");
  const [newChannel, setNewChannel] = useState<FollowUpChannel>("WHATSAPP");
  const [newTaskError, setNewTaskError] = useState("");

  // Automation rules form state
  const [rulesDraft, setRulesDraft] = useState(automationRules);

  const stats = useMemo(() => computeFollowUpStats(followUps), [followUps]);

  const shown = useMemo(
    () =>
      followUps.filter((task) => {
        if (filter === "all") return true;
        return classifyFollowUpBucket(task) === filter;
      }),
    [filter, followUps],
  );

  const canEditRules = canManageAutomationRules(actor.role);

  async function handleQueueOutreach(task: FollowUpTask) {
    setBusyId(task.id);
    const channelLabel =
      task.channel === "WHATSAPP"
        ? "WhatsApp (SMS fallback)"
        : task.channel === "SMS"
          ? "SMS"
          : "Staff phone call";
    const note =
      task.channel === "STAFF_CALL"
        ? `Staff call outreach logged by ${actor.name}.`
        : `${channelLabel} reminder queued by ${actor.name} — automatic delivery activates once messaging provider keys are configured.`;
    const res = await updateFollowUpStatus(task.id, "CONTACTED", note);
    setBusyId(null);
    if (!res.ok) {
      pushToast(res.error, "error");
      return;
    }
    pushToast(note, "success");
  }

  async function handleSnooze(task: FollowUpTask, days: number) {
    setBusyId(task.id);
    const nextDate = computeSnoozedDueDate(task.dueAt, days);
    const res = await snoozeFollowUp(task.id, buildIstIso(nextDate, "10:00"));
    setBusyId(null);
    if (!res.ok) {
      pushToast(res.error, "error");
      return;
    }
    pushToast(`Snoozed ${task.patientName}'s follow-up to ${formatIstShortDate(nextDate)}.`, "info");
  }

  async function handleMarkDone(task: FollowUpTask) {
    setBusyId(task.id);
    const res = await updateFollowUpStatus(
      task.id,
      "COMPLETED",
      `Marked completed by ${actor.name}.`,
    );
    setBusyId(null);
    if (!res.ok) {
      pushToast(res.error, "error");
      return;
    }
    pushToast(`Completed follow-up for ${task.patientName}.`, "success");
  }

  async function handleCreateTask(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNewTaskError("");
    const patient = patients.find((p) => p.id === newPatientId);
    const doctor = doctors.find((d) => d.id === newDoctorId);
    if (!patient) {
      setNewTaskError("Register and select a patient first.");
      return;
    }
    const cleanedReason = newReason.trim();
    if (cleanedReason.length < 3) {
      setNewTaskError("Enter a follow-up care reason (at least 3 characters).");
      return;
    }
    setBusyId("new-task");
    const res = await createFollowUp({
      patientId: patient.id,
      doctorId: doctor?.id ?? null,
      patientName: patient.fullName,
      patientPhone: patient.phoneE164,
      doctorName: doctor?.displayName ?? actor.name,
      reason: cleanedReason,
      dueAt: buildIstIso(newDueDate, "10:00"),
      priority: newPriority,
      channel: newChannel,
    });
    setBusyId(null);
    if (!res.ok) {
      setNewTaskError(res.error);
      return;
    }
    setNewReason("");
    setNewTaskError("");
    setNewTaskOpen(false);
    pushToast(`Follow-up created for ${patient.fullName}.`, "success");
  }

  async function handleSaveRules(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusyId("rules");
    const res = await updateAutomationRules(rulesDraft);
    setBusyId(null);
    if (!res.ok) {
      pushToast(res.error, "error");
      return;
    }
    setRulesOpen(false);
    pushToast("Follow-up automation rules saved.", "success");
  }

  return (
    <>
      <section className="followup-summary">
        <div>
          <span>{stats.dueToday}</span>
          <p><T>Due today</T></p>
        </div>
        <div>
          <span>{stats.overdue}</span>
          <p><T>Overdue</T></p>
        </div>
        <div>
          <span>{stats.completionRatePct}%</span>
          <p>Completion rate</p>
        </div>
        <div>
          <span>{stats.contacted}</span>
          <p>Outreach logged</p>
        </div>
      </section>

      <div className="approvals-bar">
        <div className="filter-row">
          {(
            [
              ["all", "All", followUps.length],
              ["overdue", "Overdue", stats.overdue],
              ["due_today", "Due today", stats.dueToday],
              ["upcoming", "Upcoming", stats.upcoming],
              ["contacted", "Contacted", stats.contacted],
              ["completed", "Completed", stats.completed],
            ] as const
          ).map(([key, label, count]) => (
            <button
              type="button"
              key={key}
              className={filter === key ? "active" : ""}
              onClick={() => setFilter(key)}
            >
              {label}
              <span>{count}</span>
            </button>
          ))}
        </div>

        <div className="approvals-bar-actions">
          <button
            type="button"
            className="secondary-button"
            onClick={() => {
              setRulesDraft(automationRules);
              setRulesOpen(true);
            }}
          >
            <T>Automation rules</T>
          </button>
          <button
            type="button"
            className="primary-button"
            onClick={() => {
              setNewPatientId(patients[0]?.id ?? "");
              setNewDoctorId(doctors[0]?.id ?? "");
              setNewTaskError("");
              setNewTaskOpen(true);
            }}
          >
            + New follow-up
          </button>
        </div>
      </div>

      <article className="panel followup-table-panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow"><T>ACTION QUEUE</T></p>
            <h2><T>Patient follow-ups</T></h2>
          </div>
          <small style={{ color: "var(--muted)" }}>
            WhatsApp/SMS auto-dispatch activates after provider setup; outreach is tracked here now.
          </small>
        </div>

        {shown.length === 0 ? (
          <div className="empty-state tall">
            No follow-up tasks in this view. Sign a consultation note with a
            follow-up date or click <strong>+ New follow-up</strong>.
          </div>
        ) : (
          <div className="followup-table">
            <div className="table-head">
              <span><T>Patient</T></span>
              <span><T>Care task</T></span>
              <span><T>Owner</T></span>
              <span><T>Channel</T></span>
              <span><T>Status</T></span>
              <span>Actions</span>
            </div>
            {shown.map((item) => {
              const bucket = classifyFollowUpBucket(item);
              const isDone = bucket === "completed" || bucket === "closed";
              return (
                <div className="table-row" key={item.id}>
                  <span>
                    <strong>{item.patientName}</strong>
                    <small>{item.patientPhone || item.id}</small>
                  </span>
                  <span>
                    <strong>{item.reason}</strong>
                    <small>
                      Due {formatIstShortDate(item.dueAt)}
                      {bucket === "overdue" ? " · OVERDUE" : ""}
                      {item.outreachNote ? ` · ${item.outreachNote}` : ""}
                    </small>
                  </span>
                  <span>{item.doctorName || "Clinic team"}</span>
                  <span>
                    {item.channel === "STAFF_CALL" ? "Staff call" : item.channel}
                  </span>
                  <span>
                    <StatusPill
                      tone={
                        isDone
                          ? "active"
                          : bucket === "overdue" || item.priority === "PRIORITY"
                            ? "danger"
                            : bucket === "contacted"
                              ? "lavender"
                              : "warning"
                      }
                    >
                      {bucket === "overdue" ? "Overdue" : item.state}
                    </StatusPill>
                  </span>
                  <span style={{ display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
                    {!isDone && (
                      <>
                        <button
                          type="button"
                          className={`row-action ${item.state === "CONTACTED" ? "sent" : ""}`}
                          disabled={busyId === item.id}
                          onClick={() => handleQueueOutreach(item)}
                        >
                          {item.state === "CONTACTED"
                            ? "Queued ✓"
                            : item.channel === "STAFF_CALL"
                              ? "Log call"
                              : "Queue reminder"}
                        </button>
                        <button
                          type="button"
                          className="sandbox-pill-btn"
                          onClick={() =>
                            setBookingPrefill({
                              patientId: item.patientId ?? undefined,
                              patientName: item.patientName,
                              patientPhone: item.patientPhone,
                              doctorId: item.doctorId ?? undefined,
                              visitType: "Follow-up",
                              intent: item.reason,
                              followUpTaskId: item.id,
                            })
                          }
                        >
                          Book
                        </button>
                        <button
                          type="button"
                          className="sandbox-pill-btn"
                          disabled={busyId === item.id}
                          onClick={() => handleSnooze(item, 3)}
                        >
                          +3d
                        </button>
                        <button
                          type="button"
                          className="sandbox-pill-btn"
                          disabled={busyId === item.id}
                          onClick={() => handleMarkDone(item)}
                        >
                          Done
                        </button>
                      </>
                    )}
                    {isDone && (
                      <small style={{ color: "var(--teal-dark)", fontWeight: 600 }}>
                        {item.state === "BOOKED" ? "Booked ✓" : "Completed ✓"}
                      </small>
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </article>

      <Modal
        open={newTaskOpen}
        onClose={() => setNewTaskOpen(false)}
        eyebrow="CARE CONTINUITY"
        title="Create follow-up task"
      >
        {patients.length === 0 ? (
          <div className="empty-state">
            Register a patient first before creating a follow-up task.
          </div>
        ) : (
          <form className="booking-modal-form" onSubmit={handleCreateTask}>
            <div className="patient-form-grid">
              <label className="wide">
                <span>Patient</span>
                <select
                  value={newPatientId}
                  onChange={(event) => setNewPatientId(event.target.value)}
                  required
                >
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.fullName} · {p.phoneE164}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Care owner (doctor)</span>
                <select
                  value={newDoctorId}
                  onChange={(event) => setNewDoctorId(event.target.value)}
                >
                  {doctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.displayName}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Due date (IST)</span>
                <input
                  type="date"
                  required
                  value={newDueDate}
                  onChange={(event) => setNewDueDate(event.target.value)}
                />
              </label>
              <label>
                <span>Priority</span>
                <select
                  value={newPriority}
                  onChange={(event) =>
                    setNewPriority(event.target.value as FollowUpPriority)
                  }
                >
                  <option value="ROUTINE">Routine</option>
                  <option value="PRIORITY">Priority</option>
                </select>
              </label>
              <label>
                <span>Preferred channel</span>
                <select
                  value={newChannel}
                  onChange={(event) =>
                    setNewChannel(event.target.value as FollowUpChannel)
                  }
                >
                  <option value="WHATSAPP">WhatsApp (with SMS fallback)</option>
                  <option value="SMS">SMS only</option>
                  <option value="STAFF_CALL">Staff phone call</option>
                </select>
              </label>
              <label className="wide">
                <span>Follow-up reason</span>
                <input
                  required
                  minLength={3}
                  value={newReason}
                  onChange={(event) => {
                    setNewReason(event.target.value);
                    if (newTaskError) setNewTaskError("");
                  }}
                  placeholder="e.g. Review topical response / check MRI report"
                />
              </label>
            </div>
            {newTaskError && (
              <div className="auth-feedback error" role="alert" style={{ marginTop: 12 }}>
                {newTaskError}
              </div>
            )}
            <div className="editor-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setNewTaskOpen(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="primary-button"
                disabled={busyId === "new-task"}
              >
                {busyId === "new-task" ? "Saving…" : "Save follow-up task"}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        open={rulesOpen}
        onClose={() => setRulesOpen(false)}
        eyebrow="CLINIC AUTOMATION SETTINGS"
        title="Follow-up & scheduling rules"
      >
        <form className="booking-modal-form" onSubmit={handleSaveRules}>
          <div className="patient-form-grid">
            <label className="wide" style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <input
                type="checkbox"
                disabled={!canEditRules}
                checked={rulesDraft.autoCreateFollowUpOnSign}
                onChange={(event) =>
                  setRulesDraft((cur) => ({
                    ...cur,
                    autoCreateFollowUpOnSign: event.target.checked,
                  }))
                }
                style={{ width: 18, height: 18 }}
              />
              <span>Auto-create follow-up task when a Doctor signs a note with a follow-up date</span>
            </label>
            <label className="wide" style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <input
                type="checkbox"
                disabled={!canEditRules}
                checked={rulesDraft.smsFallbackEnabled}
                onChange={(event) =>
                  setRulesDraft((cur) => ({
                    ...cur,
                    smsFallbackEnabled: event.target.checked,
                  }))
                }
                style={{ width: 18, height: 18 }}
              />
              <span>Automatically fall back to SMS when WhatsApp consent is missing or fails</span>
            </label>
            <label>
              <span>Reminder lead time (hours before due)</span>
              <input
                type="number"
                min={1}
                max={168}
                disabled={!canEditRules}
                value={rulesDraft.reminderLeadHours}
                onChange={(event) =>
                  setRulesDraft((cur) => ({
                    ...cur,
                    reminderLeadHours: Number(event.target.value) || 24,
                  }))
                }
              />
            </label>
            <label>
              <span>Overdue escalation threshold (days)</span>
              <input
                type="number"
                min={1}
                max={30}
                disabled={!canEditRules}
                value={rulesDraft.overdueEscalationDays}
                onChange={(event) =>
                  setRulesDraft((cur) => ({
                    ...cur,
                    overdueEscalationDays: Number(event.target.value) || 3,
                  }))
                }
              />
            </label>
            <label className="wide">
              <span>Default calendar slot duration (minutes)</span>
              <select
                disabled={!canEditRules}
                value={rulesDraft.defaultSlotMinutes}
                onChange={(event) =>
                  setRulesDraft((cur) => ({
                    ...cur,
                    defaultSlotMinutes: Number(event.target.value),
                  }))
                }
              >
                <option value={15}>15 minutes</option>
                <option value={20}>20 minutes</option>
                <option value={30}>30 minutes</option>
                <option value={45}>45 minutes</option>
              </select>
            </label>
          </div>
          {!canEditRules && (
            <p className="rejection-note">
              Only Clinic Administrators can modify automation rules (current role: {actor.role}).
            </p>
          )}
          <div className="editor-actions">
            <button
              type="button"
              className="secondary-button"
              onClick={() => setRulesOpen(false)}
            >
              Close
            </button>
            {canEditRules && (
              <button
                type="submit"
                className="primary-button"
                disabled={busyId === "rules"}
              >
                {busyId === "rules" ? "Saving…" : "Save rules"}
              </button>
            )}
          </div>
        </form>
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
