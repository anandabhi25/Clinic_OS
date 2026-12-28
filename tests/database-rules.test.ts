// Runs the real migrations in an in-memory Postgres, signed in as different staff.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

const migrations = path.resolve(import.meta.dirname, "..", "supabase", "migrations");

async function setup() {
  const db = new PGlite({ extensions: { btree_gist, pgcrypto } });
  await db.exec(`
    create role anon; create role authenticated; create schema auth;
    grant usage on schema auth to authenticated;
    create function auth.jwt() returns jsonb language sql stable
      as $$ select nullif(current_setting('request.jwt', true), '')::jsonb $$;
  `);
  // The July beta migration predates Clerk and must not be applied; see supabase/README.md.
  for (const file of fs.readdirSync(migrations).filter((f) => f >= "202612").sort()) {
    await db.exec(fs.readFileSync(path.join(migrations, file), "utf8"));
  }
  await db.exec("set role authenticated");

  const as = (id: string, email: string | null = `${id}@example.com`) =>
    db.query("select set_config('request.jwt', $1, false)", [
      JSON.stringify(email ? { sub: id, email } : { sub: id }),
    ]);
  const join = async (claimedEmail: string | null = null) =>
    (await db.query<{ w: { clinic_id: string; role: string } }>(
      "select bootstrap_my_workspace('Name', $1, 'Clinic', 'ADMINISTRATOR') w", [claimedEmail],
    )).rows[0].w;

  await as("owner");
  const clinic = (await join()).clinic_id;
  for (const [id, role] of [["reception", "RECEPTIONIST"], ["followup", "FOLLOWUP_STAFF"], ["doctor", "DOCTOR"]]) {
    await as("owner");
    await db.query("select invite_staff_member($1, $2)", [`${id}@example.com`, role]);
    await as(id);
    assert.equal((await join()).role, role);
  }
  await as("owner");
  const doctor = (await db.query<{ id: string }>(
    "insert into doctors(clinic_id, display_name, specialty, created_by) values ($1, 'Dr X', 'DERMATOLOGY', 'owner') returning id",
    [clinic],
  )).rows[0].id;

  const book = async (from: string, to: string, state = "CONFIRMED") =>
    (await db.query<{ id: string }>(
      `select id from create_booking_checked($1, null, $2, 'P', '', 'Dr X', 'DERMATOLOGY',
        ('2027-01-05 ' || $3 || '+00')::timestamptz, ('2027-01-05 ' || $4 || '+00')::timestamptz, $5)`,
      [clinic, doctor, from, to, state],
    )).rows[0].id;
  return { db, as, join, clinic, book };
}

test("an invitation can only be used by the person who owns that email", async () => {
  const { db, as, join, clinic } = await setup();
  await db.query("select invite_staff_member('newadmin@example.com', 'ADMINISTRATOR')");

  await as("stranger");
  assert.notEqual((await join("newadmin@example.com")).clinic_id, clinic);

  // No verified email in the token: refuse, instead of quietly creating a separate clinic.
  await as("noemail", null);
  await assert.rejects(join("newadmin@example.com"), /INVITE_EMAIL_UNVERIFIED/);

  await as("newadmin");
  assert.deepEqual([(await join()).clinic_id, (await join()).role], [clinic, "ADMINISTRATOR"]);
});

test("another clinic's staff can't see or change this clinic's records", async () => {
  const { db, as, join, book } = await setup();
  await book("10:00", "10:20");
  await as("outsider");
  await join();
  for (const table of ["bookings", "doctors", "patients", "consultation_notes", "follow_up_tasks"]) {
    assert.equal((await db.query(`select 1 from ${table}`)).rows.length, 0, table);
  }
  assert.equal((await db.query("update bookings set state = 'CANCELLED'")).affectedRows, 0);
});

test("a receptionist can't become an administrator or sign a clinical note", async () => {
  const { db, as, clinic } = await setup();
  await as("reception");
  const res = await db.query("update clinic_memberships set role = 'ADMINISTRATOR' where user_id = 'reception'");
  assert.equal(res.affectedRows, 0);
  await assert.rejects(
    db.query(
      `insert into consultation_notes(clinic_id, patient_name_snapshot, author_id, specialty, note_state,
        chief_complaint, signed_by, approved_at, content_hash)
       values ($1, 'P', 'reception', 'DERMATOLOGY', 'APPROVED_LOCKED', 'x', 'reception', now(), 'h')`, [clinic]),
    /row-level security/,
  );
});

test("a doctor can sign a saved draft, and nobody can change it afterwards", async () => {
  const { db, as, clinic } = await setup();
  await as("doctor");
  await db.query(
    `insert into consultation_notes(clinic_id, patient_name_snapshot, author_id, specialty, chief_complaint)
     values ($1, 'P', 'doctor', 'DERMATOLOGY', 'x')`, [clinic]);
  const signed = await db.query(
    "update consultation_notes set note_state = 'APPROVED_LOCKED', signed_by = 'doctor', approved_at = now(), content_hash = 'h'");
  assert.equal(signed.affectedRows, 1);
  for (const who of ["doctor", "owner"]) {
    await as(who);
    assert.equal((await db.query("update consultation_notes set working_diagnosis = 'changed'")).affectedRows, 0);
    assert.equal((await db.query("delete from consultation_notes")).affectedRows, 0);
  }
});

test("a doctor can't be double-booked, by a new booking or by moving one", async () => {
  const { db, book } = await setup();
  await book("10:00", "10:20");
  await assert.rejects(book("10:10", "10:30"), /BOOKING_SLOT_CONFLICT/);
  const next = await book("10:20", "10:40"); // back to back is fine
  await assert.rejects(
    db.query("update bookings set starts_at = starts_at - interval '10 min' where id = $1", [next]),
    /bookings_no_doctor_overlap/,
  );
  // A cancelled booking frees its slot.
  await db.query("update bookings set state = 'CANCELLED' where id = $1", [next]);
  await book("10:20", "10:40");
});

test("follow-up staff can request a booking but not approve or reject one", async () => {
  const { db, as, book } = await setup();
  await as("followup");
  await assert.rejects(book("10:00", "10:20", "CONFIRMED"), /BOOKING_ROLE_FORBIDDEN/);
  const id = await book("10:00", "10:20", "REVIEW_REQUESTED");
  for (const state of ["APPROVED", "CONFIRMED", "REJECTED"]) {
    await assert.rejects(db.query("update bookings set state = $1 where id = $2", [state, id]), /BOOKING_ROLE_FORBIDDEN/);
  }
  await as("reception");
  assert.equal((await db.query("update bookings set state = 'CONFIRMED' where id = $1", [id])).affectedRows, 1);
  // Checking a patient in doesn't decide anything, so it stays allowed.
  await as("followup");
  assert.equal((await db.query("update bookings set checked_in = true where id = $1", [id])).affectedRows, 1);
});
