import type { StaffRole } from "../types.ts";

export const ALL_STAFF_ROLES: readonly StaffRole[] = [
  "ADMINISTRATOR",
  "DOCTOR",
  "RECEPTIONIST",
  "FOLLOWUP_STAFF",
] as const;

export function canSignClinicalNote(role: StaffRole): boolean {
  return role === "DOCTOR";
}

export function canDraftClinicalNote(role: StaffRole): boolean {
  return role === "DOCTOR" || role === "ADMINISTRATOR";
}

export function canManageMemberships(role: StaffRole): boolean {
  return role === "ADMINISTRATOR";
}

export function canInviteStaff(role: StaffRole): boolean {
  return role === "ADMINISTRATOR";
}

export function canApproveBookings(role: StaffRole): boolean {
  return role === "ADMINISTRATOR" || role === "RECEPTIONIST" || role === "DOCTOR";
}

export function canManageDoctors(role: StaffRole): boolean {
  return role === "ADMINISTRATOR" || role === "RECEPTIONIST";
}

export function canManageFollowUps(role: StaffRole): boolean {
  return (
    role === "ADMINISTRATOR" ||
    role === "RECEPTIONIST" ||
    role === "DOCTOR" ||
    role === "FOLLOWUP_STAFF"
  );
}

export function canManageAutomationRules(role: StaffRole): boolean {
  return role === "ADMINISTRATOR";
}

export function canViewAuditLog(role: StaffRole): boolean {
  return role === "ADMINISTRATOR";
}

export function formatRoleLabel(role: StaffRole): string {
  switch (role) {
    case "ADMINISTRATOR":
      return "Administrator";
    case "DOCTOR":
      return "Doctor";
    case "RECEPTIONIST":
      return "Receptionist";
    case "FOLLOWUP_STAFF":
      return "Follow-up staff";
  }
}
