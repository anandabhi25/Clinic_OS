import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import {
  canApproveBookings,
  canInviteStaff,
  canManageDoctors,
  canManageMemberships,
  canSignClinicalNote,
} from "../src/lib/domain/permissions.ts";
import { isClerkPublishableKeyValid } from "../src/lib/clerk-config.ts";

const root = path.resolve(import.meta.dirname, "..");

test("RBAC matrix enforces least privilege across clinic staff roles", () => {
  // Only doctors can sign & lock clinical notes (Release Gate #2)
  assert.equal(canSignClinicalNote("DOCTOR"), true);
  assert.equal(canSignClinicalNote("ADMINISTRATOR"), false);
  assert.equal(canSignClinicalNote("RECEPTIONIST"), false);
  assert.equal(canSignClinicalNote("FOLLOWUP_STAFF"), false);

  // Only administrators can manage memberships or invite staff (blocks receptionist self-escalation)
  assert.equal(canManageMemberships("ADMINISTRATOR"), true);
  assert.equal(canManageMemberships("RECEPTIONIST"), false);
  assert.equal(canManageMemberships("DOCTOR"), false);
  assert.equal(canManageMemberships("FOLLOWUP_STAFF"), false);

  assert.equal(canInviteStaff("ADMINISTRATOR"), true);
  assert.equal(canInviteStaff("RECEPTIONIST"), false);
  assert.equal(canInviteStaff("DOCTOR"), false);
  assert.equal(canInviteStaff("FOLLOWUP_STAFF"), false);

  // Operational staff (admin + receptionist) can approve bookings & manage doctors
  assert.equal(canApproveBookings("ADMINISTRATOR"), true);
  assert.equal(canApproveBookings("RECEPTIONIST"), true);
  assert.equal(canApproveBookings("DOCTOR"), true);
  assert.equal(canApproveBookings("FOLLOWUP_STAFF"), false);

  assert.equal(canManageDoctors("ADMINISTRATOR"), true);
  assert.equal(canManageDoctors("RECEPTIONIST"), true);
  assert.equal(canManageDoctors("DOCTOR"), false);
  assert.equal(canManageDoctors("FOLLOWUP_STAFF"), false);
});

test("Clerk key validation rejects empty and placeholder keys", () => {
  assert.equal(isClerkPublishableKeyValid(""), false);
  assert.equal(isClerkPublishableKeyValid("pk_test_replace_me"), false);
  assert.equal(isClerkPublishableKeyValid("pk_test_Y2xlcmsuZXhhbXBsZS5jb20k"), true);
  assert.equal(isClerkPublishableKeyValid("pk_live_Y2xlcmsuZXhhbXBsZS5jb20k"), true);
});

test("hardened Clerk + Supabase SQL migration fixes all RLS safety issues", () => {
  const migrationPath = path.join(
    root,
    "supabase",
    "migrations",
    "202612260001_saarthi_clerk_hardened.sql",
  );
  assert.equal(fs.existsSync(migrationPath), true, "Hardened migration must exist");
  const sql = fs.readFileSync(migrationPath, "utf8");

  // 1. Clerk JWT sub claim support (string actor IDs, not auth.users UUID FK)
  assert.match(sql, /auth\.jwt\(\)\s*->>\s*'sub'/i);
  assert.doesNotMatch(sql, /references\s+auth\.users\(/i);

  // 2. Receptionist cannot manage clinic_memberships or staff_invitations
  assert.match(sql, /create or replace function public\.is_clinic_admin\(/i);
  assert.match(sql, /create or replace function public\.is_clinic_doctor\(/i);
  assert.match(
    sql,
    /create policy "memberships_admin_manage"[\s\S]*?public\.is_clinic_admin\(clinic_id\)/i,
  );
  assert.match(
    sql,
    /create policy "invitations_admin_manage"[\s\S]*?public\.is_clinic_admin\(clinic_id\)/i,
  );

  // 3. Consultation notes: only doctors may insert/update APPROVED_LOCKED, and DRAFT -> APPROVED_LOCKED is explicitly permitted via WITH CHECK
  assert.match(
    sql,
    /create policy "notes_draft_update"[\s\S]*?using\s*\([\s\S]*?note_state\s*=\s*'DRAFT'[\s\S]*?\)[\s\S]*?with check\s*\([\s\S]*?note_state\s*=\s*'APPROVED_LOCKED'[\s\S]*?public\.is_clinic_doctor\(clinic_id\)/i,
  );

  // 4. Anonymous access revoked
  assert.match(sql, /revoke all on all tables in schema public from anon/i);
});
