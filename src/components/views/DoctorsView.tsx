"use client";

import { useState } from "react";
import { getIstDateKey } from "@/src/lib/domain/ist-time";
import {
  canInviteStaff,
  canManageDoctors,
  formatRoleLabel,
} from "@/src/lib/domain/permissions";
import { T, useLanguage } from "@/src/lib/i18n";
import { useClinicStore } from "@/src/lib/store/ClinicStoreProvider";
import type { Doctor, DoctorStatus, StaffRole } from "@/src/lib/types";
import {
  DoctorAvatar,
  Modal,
  useToast,
} from "@/src/components/ui/Primitives";

export function DoctorsView({
  onOpenCalendar,
}: {
  onOpenCalendar: () => void;
}) {
  const {
    actor,
    doctors,
    bookings,
    invitations,
    addDoctor,
    updateDoctor,
    updateDoctorStatus,
    archiveDoctor,
    inviteStaff,
    revokeInvitation,
  } = useClinicStore();
  const { t } = useLanguage();
  const { pushToast } = useToast();

  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [editingDoctor, setEditingDoctor] = useState<Doctor | null>(null);

  // Staff invitations
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<StaffRole>("RECEPTIONIST");
  const [inviting, setInviting] = useState(false);

  const canEditDoctors = canManageDoctors(actor.role);
  const canInvite = canInviteStaff(actor.role);
  const todayKey = getIstDateKey();

  async function handleAddDoctor(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSaving(true);
    const res = await addDoctor({
      displayName: String(form.get("name") || ""),
      specialty:
        String(form.get("specialty")) === "ORTHOPAEDICS"
          ? "ORTHOPAEDICS"
          : "DERMATOLOGY",
      shiftLabel: String(form.get("shift") || "10:00 AM – 2:00 PM"),
    });
    setSaving(false);
    if (!res.ok) {
      pushToast(res.error, "error");
      return;
    }
    setShowForm(false);
    pushToast(`Added ${res.data.displayName} to the clinic team.`, "success");
  }

  async function handleSaveEditDoctor(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingDoctor) return;
    const form = new FormData(event.currentTarget);
    setSaving(true);
    const res = await updateDoctor(editingDoctor.id, {
      displayName: String(form.get("name") || editingDoctor.displayName),
      specialty:
        String(form.get("specialty")) === "ORTHOPAEDICS"
          ? "ORTHOPAEDICS"
          : "DERMATOLOGY",
      shiftLabel: String(form.get("shift") || editingDoctor.shiftLabel),
    });
    setSaving(false);
    if (!res.ok) {
      pushToast(res.error, "error");
      return;
    }
    setEditingDoctor(null);
    pushToast(`Updated ${res.data.displayName}.`, "success");
  }

  async function handleStatusChange(doctor: Doctor, status: DoctorStatus) {
    const res = await updateDoctorStatus(doctor.id, status);
    if (!res.ok) {
      pushToast(res.error, "error");
      return;
    }
    const affectedToday = bookings.filter(
      (b) =>
        b.doctorId === doctor.id &&
        b.state === "CONFIRMED" &&
        getIstDateKey(new Date(b.startsAt)) === todayKey,
    ).length;
    if (status === "ON_LEAVE" && affectedToday > 0) {
      pushToast(
        `${doctor.displayName} marked On leave. ${affectedToday} appointment(s) today need reassignment on the calendar.`,
        "info",
      );
    } else {
      pushToast(`${doctor.displayName} status updated.`, "success");
    }
  }

  async function handleArchiveDoctor(doctor: Doctor) {
    setOpenMenuId(null);
    const res = await archiveDoctor(doctor.id);
    if (!res.ok) {
      pushToast(res.error, "error");
      return;
    }
    pushToast(`Archived ${doctor.displayName}.`, "info");
  }

  async function handleSendInvite(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setInviting(true);
    const res = await inviteStaff(inviteEmail, inviteRole);
    setInviting(false);
    if (!res.ok) {
      pushToast(res.error, "error");
      return;
    }
    setInviteEmail("");
    pushToast(
      `Invitation saved for ${res.data.email} as ${formatRoleLabel(res.data.role)}. No email is sent, so ask them to sign up with this address.`,
      "success",
    );
  }

  return (
    <>
      <div className="section-actions">
        <div>
          <strong>
            {doctors.length} active profile{doctors.length === 1 ? "" : "s"}
          </strong>
          <small><T>Shared clinic calendar · Asia/Kolkata</T></small>
        </div>
        <button
          type="button"
          className="primary-button"
          disabled={!canEditDoctors}
          onClick={() => setShowForm(true)}
        >
          + Add doctor
        </button>
      </div>

      {showForm && (
        <form className="panel add-doctor-form" onSubmit={handleAddDoctor}>
          <label>
            <span><T>Doctor name</T></span>
            <input name="name" required placeholder="e.g. Aditi Sharma" />
          </label>
          <label>
            <span><T>Specialty</T></span>
            <select name="specialty">
              <option value="DERMATOLOGY">Dermatology</option>
              <option value="ORTHOPAEDICS">Orthopaedics</option>
            </select>
          </label>
          <label>
            <span><T>Shift</T></span>
            <input name="shift" required defaultValue="10:00 AM – 2:00 PM" />
          </label>
          <button
            className="secondary-button"
            type="button"
            onClick={() => setShowForm(false)}
          >
            <T>Cancel</T>
          </button>
          <button className="primary-button" type="submit" disabled={saving}>
            {saving ? "Saving…" : "Save doctor"}
          </button>
        </form>
      )}

      {doctors.length === 0 ? (
        <div className="panel empty-state tall">
          No doctors added yet. Click <strong>+ Add doctor</strong> to set up
          your clinic schedule.
        </div>
      ) : (
        <section className="doctor-grid">
          {doctors.map((doctor) => {
            const todayCount = bookings.filter(
              (b) =>
                b.doctorId === doctor.id &&
                b.state !== "REJECTED" &&
                b.state !== "CANCELLED" &&
                getIstDateKey(new Date(b.startsAt)) === todayKey,
            ).length;

            return (
              <article className="panel doctor-card" key={doctor.id}>
                <div className="doctor-card-head popover-anchor">
                  <DoctorAvatar doctor={doctor} />
                  <button
                    type="button"
                    aria-label={`More options for ${doctor.displayName}`}
                    aria-expanded={openMenuId === doctor.id}
                    onClick={() =>
                      setOpenMenuId((cur) => (cur === doctor.id ? null : doctor.id))
                    }
                  >
                    •••
                  </button>
                  {openMenuId === doctor.id && (
                    <div className="doctor-menu-dropdown" role="menu">
                      <button
                        type="button"
                        role="menuitem"
                        disabled={!canEditDoctors}
                        onClick={() => {
                          setOpenMenuId(null);
                          setEditingDoctor(doctor);
                        }}
                      >
                        Edit profile & shift
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setOpenMenuId(null);
                          onOpenCalendar();
                        }}
                      >
                        View on calendar ({todayCount} today)
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        disabled={!canEditDoctors}
                        onClick={() => {
                          setOpenMenuId(null);
                          void handleStatusChange(
                            doctor,
                            doctor.status === "ON_LEAVE" ? "ON_TIME" : "ON_LEAVE",
                          );
                        }}
                      >
                        {doctor.status === "ON_LEAVE"
                          ? "Return from leave"
                          : "Mark On leave"}
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        disabled={!canEditDoctors}
                        style={{ color: "var(--danger)" }}
                        onClick={() => handleArchiveDoctor(doctor)}
                      >
                        Archive doctor
                      </button>
                    </div>
                  )}
                </div>

                <h2>{doctor.displayName}</h2>
                <p>
                  {doctor.specialty === "ORTHOPAEDICS"
                    ? "Orthopaedics"
                    : "Dermatology"}
                </p>
                <dl>
                  <div>
                    <dt><T>Today’s shift</T></dt>
                    <dd>{doctor.shiftLabel}</dd>
                  </div>
                  <div>
                    <dt><T>Appointments</T></dt>
                    <dd>
                      {todayCount} scheduled today
                      {doctor.status === "ON_LEAVE" && todayCount > 0
                        ? " (needs reassign)"
                        : ""}
                    </dd>
                  </div>
                </dl>
                <div className="doctor-card-actions">
                  <select
                    aria-label={`Status for ${doctor.displayName}`}
                    disabled={!canEditDoctors}
                    value={doctor.status}
                    onChange={(event) =>
                      void handleStatusChange(
                        doctor,
                        event.target.value as DoctorStatus,
                      )
                    }
                  >
                    <option value="ON_TIME">On time</option>
                    <option value="RUNNING_LATE">Running late</option>
                    <option value="ON_LEAVE">On leave</option>
                  </select>
                  <button
                    type="button"
                    className="remove-button"
                    disabled={!canEditDoctors}
                    onClick={() => handleArchiveDoctor(doctor)}
                  >
                    <T>Remove</T>
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      )}

      <section className="panel staff-invitations">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">TEAM & RBAC</p>
            <h2><T>Team & invitations</T></h2>
          </div>
        </div>
        <p className="section-note">
          {canInvite
            ? t("Invite staff by email; they get the role you set once they sign up.")
            : `Only Clinic Administrators can invite or revoke staff (current role: ${formatRoleLabel(actor.role)}).`}
        </p>

        {canInvite && (
          <form className="invite-form" onSubmit={handleSendInvite}>
            <label>
              <span><T>Email address</T></span>
              <input
                type="email"
                required
                value={inviteEmail}
                onChange={(event) => setInviteEmail(event.target.value)}
                placeholder="staff@clinic.com"
              />
            </label>
            <label>
              <span><T>Role</T></span>
              <select
                value={inviteRole}
                onChange={(event) => setInviteRole(event.target.value as StaffRole)}
              >
                <option value="ADMINISTRATOR">{t("Administrator")}</option>
                <option value="RECEPTIONIST">{t("Receptionist")}</option>
                <option value="DOCTOR">{t("Doctor")}</option>
                <option value="FOLLOWUP_STAFF">{t("Follow-up staff")}</option>
              </select>
            </label>
            <button className="primary-button" type="submit" disabled={inviting}>
              {inviting ? t("Sending…") : t("Send invite")}
            </button>
          </form>
        )}

        <div className="invite-list">
          <p className="eyebrow"><T>Pending invitations</T></p>
          {invitations.length === 0 ? (
            <div className="empty-state"><T>No pending invitations.</T></div>
          ) : (
            invitations.map((invite) => (
              <div className="invite-row" key={invite.id}>
                <span>{invite.email}</span>
                <span className="invite-role">{formatRoleLabel(invite.role)}</span>
                {canInvite && (
                  <button
                    type="button"
                    className="remove-button"
                    onClick={async () => {
                      const res = await revokeInvitation(invite.id);
                      if (!res.ok) pushToast(res.error, "error");
                      else pushToast(`Revoked invitation for ${invite.email}.`, "info");
                    }}
                  >
                    <T>Revoke</T>
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </section>

      <Modal
        open={Boolean(editingDoctor)}
        onClose={() => setEditingDoctor(null)}
        eyebrow="DOCTOR PROFILE"
        title={`Edit ${editingDoctor?.displayName ?? "doctor"}`}
      >
        {editingDoctor && (
          <form className="booking-modal-form" onSubmit={handleSaveEditDoctor}>
            <div className="patient-form-grid">
              <label className="wide">
                <span>Doctor name</span>
                <input name="name" required defaultValue={editingDoctor.displayName} />
              </label>
              <label>
                <span>Specialty</span>
                <select name="specialty" defaultValue={editingDoctor.specialty}>
                  <option value="DERMATOLOGY">Dermatology</option>
                  <option value="ORTHOPAEDICS">Orthopaedics</option>
                </select>
              </label>
              <label>
                <span>Today’s shift</span>
                <input name="shift" required defaultValue={editingDoctor.shiftLabel} />
              </label>
            </div>
            <div className="editor-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setEditingDoctor(null)}
              >
                Cancel
              </button>
              <button type="submit" className="primary-button" disabled={saving}>
                {saving ? "Saving…" : "Save changes"}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}
