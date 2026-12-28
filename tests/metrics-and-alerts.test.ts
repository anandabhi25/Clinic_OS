import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import { computeClinicMetrics } from "../src/lib/domain/metrics.ts";
import { buildIstIso } from "../src/lib/domain/ist-time.ts";
import { buildDemoSandboxSnapshot, buildEmptySandboxSnapshot } from "../src/lib/store/sandbox-repository.ts";

const root = path.resolve(import.meta.dirname, "..");

test("empty clinic computes zero metrics and zero false alerts", () => {
  const empty = buildEmptySandboxSnapshot();
  const metrics = computeClinicMetrics(
    {
      bookings: empty.bookings,
      doctors: empty.doctors,
      patients: empty.patients,
      notes: empty.notes,
      followUps: empty.followUps,
    },
    new Date(buildIstIso("2026-12-26", "12:00")),
  );

  assert.equal(metrics.appointmentsTodayCount, 0);
  assert.equal(metrics.pendingApprovalsCount, 0);
  assert.equal(metrics.activeDoctorsCount, 0);
  assert.equal(metrics.needsReassignBookings.length, 0);
  assert.equal(metrics.followUpStats.overdue, 0);
  assert.equal(metrics.alerts.length, 0);
});

test("populated clinic computes real today counts, leave-reassignment alerts, and follow-up pulse", () => {
  const demo = buildDemoSandboxSnapshot();
  const metrics = computeClinicMetrics({
    bookings: demo.bookings,
    doctors: demo.doctors,
    patients: demo.patients,
    notes: demo.notes,
    followUps: demo.followUps,
  });

  // Demo seeds 4 bookings today (2 holds + 2 confirmed, including 1 on leave doctor Dr Naina)
  assert.equal(metrics.appointmentsTodayCount, 4);
  assert.equal(metrics.pendingApprovalsCount, 2);
  assert.equal(metrics.activeDoctorsCount, 4); // 4 active, 1 on leave
  assert.equal(metrics.onLeaveDoctorsCount, 1);
  assert.equal(metrics.needsReassignBookings.length, 1);
  assert.equal(metrics.followUpStats.overdue, 1);
  assert.equal(metrics.followUpStats.dueToday, 1);
  assert.equal(metrics.followUpStats.completed, 1);

  // Actionable alerts should flag pending approvals, doctor-on-leave reassignments, and overdue follow-ups
  assert.ok(metrics.alerts.some((a) => a.targetView === "Approvals"));
  assert.ok(metrics.alerts.some((a) => a.targetView === "Clinic calendar"));
  assert.ok(metrics.alerts.some((a) => a.targetView === "Follow-ups"));
});

test("app/app/page.tsx has zero hardcoded fake metrics or stale placeholder dates", () => {
  const pageSrc = fs.readFileSync(path.join(root, "app", "app", "page.tsx"), "utf8");
  assert.doesNotMatch(pageSrc, /THURSDAY,\s*24\s*JULY/i);
  assert.doesNotMatch(pageSrc, /₹18\.5k/);
  assert.doesNotMatch(pageSrc, /Allergic contact dermatitis/);
  assert.doesNotMatch(pageSrc, /initialBookings|initialDoctors|initialPatients/);
});
