import assert from "node:assert/strict";
import test from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";

import { hasNoKnownAllergies } from "../src/lib/domain/allergies.ts";
import { createSupabaseRepository } from "../src/lib/store/supabase-repository.ts";

type Row = Record<string, unknown>;
type Reply = { data: unknown; error: { message: string; code?: string } | null };

/** Just enough of the Supabase client: sorts and limits `rows`; `writes` sets the reply to a write on a table. */
function fakeClient(rows: Record<string, Row[]>, writes: Record<string, Reply> = {}) {
  const from = (table: string) => {
    let found = [...(rows[table] ?? [])];
    let reply: Reply | null = null;
    const write = () => {
      reply = writes[table] ?? { data: { id: "new" }, error: null };
      return query;
    };
    const query = {
      select: () => query, eq: () => query, insert: write, update: write,
      single: () => query, maybeSingle: () => query,
      order(column: string, { ascending = true } = {}) {
        found.sort((a, b) => String(a[column]).localeCompare(String(b[column])) * (ascending ? 1 : -1));
        return query;
      },
      limit(count: number) {
        found = found.slice(0, count);
        return query;
      },
      then: (done: (r: Reply) => unknown) => done(reply ?? { data: found, error: null }),
    };
    return query;
  };
  const rpc = async () => ({ data: { clinic_id: "c1", role: "DOCTOR" }, error: null });
  return { from, rpc } as unknown as SupabaseClient;
}

const repoWith = (client: SupabaseClient) =>
  createSupabaseRepository(client, { fullName: "D", email: "d@example.com", clinicName: "C", requestedRole: "DOCTOR" });
const doctor = { id: "u1", name: "Dr D", role: "DOCTOR" as const };
const day = (n: number) => new Date(Date.UTC(2020, 0, n)).toISOString();

test("a clinic with a long history still sees its newest bookings and follow-ups, oldest first", async () => {
  const count = 1200;
  const range = Array.from({ length: count }, (_, i) => i + 1);
  const res = await repoWith(fakeClient({
    bookings: range.map((n) => ({ id: `b${n}`, starts_at: day(n), ends_at: day(n) })),
    follow_up_tasks: range.map((n) => ({ id: `f${n}`, due_at: day(n) })),
  })).loadAll();
  assert.ok(res.ok);
  assert.equal(res.data.bookings.at(-1)?.id, `b${count}`);
  assert.equal(res.data.followUps.at(-1)?.id, `f${count}`);
  assert.ok(res.data.bookings[0].startsAt < res.data.bookings[1].startsAt);
});

test("moving a booking onto a slot someone else just took gives a clear message", async () => {
  const repo = repoWith(fakeClient({
    doctors: [{ id: "d1", display_name: "Dr X", specialty: "DERMATOLOGY", status: "ON_TIME" }],
  }, {
    bookings: { data: null, error: { code: "23P01", message: "conflicting key value violates exclusion constraint" } },
  }));
  await repo.loadAll();
  const startsAt = new Date(Date.now() + 86_400_000).toISOString();
  const endsAt = new Date(Date.now() + 86_400_000 + 1_200_000).toISOString();
  const res = await repo.rescheduleBooking("b1", { doctorId: "d1", startsAt, endsAt }, doctor);
  assert.ok(!res.ok);
  assert.equal(res.code, "BOOKING_SLOT_CONFLICT");
  assert.doesNotMatch(res.error, /constraint/);
});

test("signing a note says so when its follow-up could not be saved", async () => {
  const repo = repoWith(fakeClient({}, { follow_up_tasks: { data: null, error: { message: "offline" } } }));
  const res = await repo.approveAndLockNote({
    patientId: "p1", bookingId: null, patientName: "Riya", specialty: "DERMATOLOGY",
    chiefComplaint: "Itchy rash on both arms", workingDiagnosis: "Contact dermatitis", prescription: [],
    followUpDate: "2027-01-10", followUpReason: "Review", followUpPriority: "ROUTINE",
  }, doctor);
  assert.ok(res.ok, "the note itself was signed");
  assert.equal(res.data.createdFollowUp, null);
  assert.match(res.data.followUpError ?? "", /offline/);
});

test("the no-allergies banner never hides a recorded allergy", () => {
  for (const text of ["None reported", "none", "None known.", "No known allergies", "NKDA", " nil ", ""]) {
    assert.equal(hasNoKnownAllergies(text), true, text);
  }
  for (const text of ["Hydroquinone", "Penicillin, none other", "None to food; sulfa rash", "Latex"]) {
    assert.equal(hasNoKnownAllergies(text), false, text);
  }
});
