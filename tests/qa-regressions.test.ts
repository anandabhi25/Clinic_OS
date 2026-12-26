import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import { computeSnoozedDueDate } from "../src/lib/domain/followups.ts";
import { buildIstIso } from "../src/lib/domain/ist-time.ts";
import { createSandboxRepository } from "../src/lib/store/sandbox-repository.ts";

const root = path.resolve(import.meta.dirname, "..");

test("snooze adds days relative to max(today, existing dueDate) so future tasks never move earlier", () => {
  const now = new Date(buildIstIso("2026-12-26", "12:00"));

  // Overdue task (24 Dec) snoozed +3d -> today + 3d = 29 Dec
  assert.equal(
    computeSnoozedDueDate(buildIstIso("2026-12-24", "10:00"), 3, now),
    "2026-12-29",
  );

  // Today task (26 Dec) snoozed +3d -> 29 Dec
  assert.equal(
    computeSnoozedDueDate(buildIstIso("2026-12-26", "10:00"), 3, now),
    "2026-12-29",
  );

  // Future task (2 Jan 2027) snoozed +3d -> 5 Jan 2027 (NEVER pulled back to 29 Dec!)
  assert.equal(
    computeSnoozedDueDate(buildIstIso("2027-01-02", "10:00"), 3, now),
    "2027-01-05",
  );
});

test("createFollowUp rejects empty or whitespace-only reasons instead of silently substituting fallback", async () => {
  const repo = createSandboxRepository({ seed: "empty" });
  const admin = { id: "u-admin", name: "Admin", role: "ADMINISTRATOR" as const };

  const res = await repo.createFollowUp(
    {
      patientId: null,
      doctorId: null,
      patientName: "Riya Sharma",
      patientPhone: "+919820104312",
      doctorName: "Dr Meera Kapoor",
      reason: "   ",
      dueAt: buildIstIso("2026-12-29", "10:00"),
      priority: "ROUTINE",
      channel: "WHATSAPP",
    },
    admin,
  );
  assert.equal(res.ok, false);
  assert.equal(res.code, "INVALID_REASON");
});

test("implementation docs reference hardened Clerk migration and contain zero dead Supabase project IDs", () => {
  const betaSecurity = fs.readFileSync(
    path.join(root, "docs", "BETA_SECURITY.md"),
    "utf8",
  );
  const authDoc = fs.readFileSync(
    path.join(root, "docs", "AUTH_FIX_SMTP_SETUP.md"),
    "utf8",
  );
  assert.match(betaSecurity, /202612260001_saarthi_clerk_hardened\.sql/);
  assert.doesNotMatch(authDoc, /lonrewrntcyuvnmyhunn/i);
});
