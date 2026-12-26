-- Saarthi ClinicOS PostgreSQL reference schema
-- Use UUIDv7/ULID generation in the application or a supported database extension.

create type user_role as enum ('ADMIN', 'RECEPTIONIST', 'DOCTOR', 'FOLLOWUP_STAFF');
create type specialty_code as enum ('DERMATOLOGY', 'ORTHOPAEDICS');
create type booking_source as enum ('VOICE_AI', 'STAFF', 'WEB', 'WHATSAPP', 'WALK_IN');
create type booking_state as enum (
  'CALL_RECEIVED',
  'INTENT_CAPTURED',
  'SOFT_HELD',
  'REVIEW_REQUESTED',
  'APPROVED_CALENDAR_PENDING',
  'INTEGRATION_RETRY',
  'CONFIRMED',
  'REJECTED',
  'EXPIRED',
  'APPROVAL_CONFLICT',
  'CANCELLED',
  'COMPLETED'
);
create type note_state as enum ('PROCESSING', 'DRAFT_READY', 'DOCTOR_EDITING', 'APPROVED_LOCKED', 'AMENDED', 'FAILED');
create type task_state as enum ('SCHEDULED', 'DUE', 'CONTACTED', 'BOOKED', 'COMPLETED', 'SNOOZED', 'DECLINED', 'UNREACHABLE', 'CANCELLED');

create table clinics (
  id uuid primary key,
  name text not null,
  timezone text not null default 'Asia/Kolkata',
  shared_google_calendar_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table users (
  id uuid primary key,
  clinic_id uuid not null references clinics(id),
  email text not null,
  display_name text not null,
  role user_role not null,
  doctor_id uuid,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (clinic_id, email)
);

create table doctors (
  id uuid primary key,
  clinic_id uuid not null references clinics(id),
  display_name text not null,
  specialty specialty_code not null,
  default_appointment_minutes integer not null check (default_appointment_minutes between 5 and 180),
  active boolean not null default true,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table users
  add constraint users_doctor_fk foreign key (doctor_id) references doctors(id);

create table doctor_shifts (
  id uuid primary key,
  doctor_id uuid not null references doctors(id),
  weekday smallint not null check (weekday between 0 and 6),
  starts_at time not null,
  ends_at time not null,
  effective_from date not null,
  effective_to date,
  check (ends_at > starts_at)
);

create table doctor_exceptions (
  id uuid primary key,
  doctor_id uuid not null references doctors(id),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  reason text,
  availability_override boolean not null default false,
  check (ends_at > starts_at)
);

create table patients (
  id uuid primary key,
  clinic_id uuid not null references clinics(id),
  display_name text not null,
  phone_e164 text not null,
  preferred_language text not null default 'HI',
  whatsapp_consent boolean not null default false,
  whatsapp_consent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (clinic_id, phone_e164)
);

create table channel_sessions (
  id uuid primary key,
  clinic_id uuid not null references clinics(id),
  patient_id uuid references patients(id),
  provider text not null,
  external_session_id text not null,
  channel text not null,
  detected_language text,
  started_at timestamptz not null,
  ended_at timestamptz,
  disposition text,
  unique (provider, external_session_id)
);

create table bookings (
  id uuid primary key,
  clinic_id uuid not null references clinics(id),
  patient_id uuid not null references patients(id),
  doctor_id uuid not null references doctors(id),
  channel_session_id uuid references channel_sessions(id),
  source booking_source not null,
  state booking_state not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  hold_expires_at timestamptz,
  reason_verbatim text,
  language text,
  field_confidence jsonb not null default '{}'::jsonb,
  google_event_id text,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

create unique index bookings_google_event_unique
  on bookings (clinic_id, google_event_id)
  where google_event_id is not null;

create index bookings_doctor_time_idx on bookings (doctor_id, starts_at, ends_at);
create index bookings_review_idx on bookings (clinic_id, state, created_at)
  where state = 'REVIEW_REQUESTED';
create index bookings_hold_expiry_idx on bookings (hold_expires_at)
  where state in ('SOFT_HELD', 'REVIEW_REQUESTED');

create table booking_transitions (
  id uuid primary key,
  booking_id uuid not null references bookings(id),
  from_state booking_state,
  to_state booking_state not null,
  actor_type text not null,
  actor_id text,
  reason_code text,
  metadata jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null default now()
);

create table encounters (
  id uuid primary key,
  clinic_id uuid not null references clinics(id),
  booking_id uuid references bookings(id),
  patient_id uuid not null references patients(id),
  doctor_id uuid not null references doctors(id),
  started_at timestamptz,
  ended_at timestamptz,
  video_provider text,
  external_room_id text,
  created_at timestamptz not null default now()
);

create table recording_consents (
  id uuid primary key,
  encounter_id uuid not null references encounters(id),
  patient_id uuid not null references patients(id),
  policy_version text not null,
  consented boolean not null,
  captured_via text not null,
  captured_at timestamptz not null,
  revoked_at timestamptz
);

create table media_objects (
  id uuid primary key,
  encounter_id uuid not null references encounters(id),
  consent_id uuid not null references recording_consents(id),
  object_key text not null,
  content_hash text,
  encryption_key_ref text not null,
  delete_after timestamptz not null,
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);

create table transcripts (
  id uuid primary key,
  encounter_id uuid not null references encounters(id),
  version integer not null,
  language text,
  diarized_segments jsonb not null,
  provider_metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (encounter_id, version)
);

create table clinical_notes (
  id uuid primary key,
  encounter_id uuid not null references encounters(id),
  transcript_id uuid references transcripts(id),
  previous_note_id uuid references clinical_notes(id),
  state note_state not null,
  content jsonb not null,
  ai_provenance jsonb not null default '{}'::jsonb,
  version integer not null default 1,
  signed_by uuid references users(id),
  signed_at timestamptz,
  content_hash text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index one_locked_note_version
  on clinical_notes (encounter_id, version)
  where state in ('APPROVED_LOCKED', 'AMENDED');

create table followup_tasks (
  id uuid primary key,
  clinic_id uuid not null references clinics(id),
  patient_id uuid not null references patients(id),
  doctor_id uuid not null references doctors(id),
  source_note_id uuid references clinical_notes(id),
  due_at timestamptz not null,
  reason text not null,
  state task_state not null default 'SCHEDULED',
  priority text not null default 'ROUTINE',
  deduplication_key text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index followup_due_idx on followup_tasks (clinic_id, state, due_at);

create table communications (
  id uuid primary key,
  clinic_id uuid not null references clinics(id),
  patient_id uuid not null references patients(id),
  followup_task_id uuid references followup_tasks(id),
  channel text not null,
  provider text not null,
  external_message_id text,
  template_name text,
  state text not null,
  sent_at timestamptz,
  delivered_at timestamptz,
  read_at timestamptz,
  responded_at timestamptz,
  failure_code text,
  created_at timestamptz not null default now()
);

create table outbox_events (
  id uuid primary key,
  clinic_id uuid not null references clinics(id),
  aggregate_type text not null,
  aggregate_id uuid not null,
  event_type text not null,
  event_version integer not null default 1,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  published_at timestamptz,
  attempt_count integer not null default 0
);

create index outbox_unpublished_idx on outbox_events (created_at)
  where published_at is null;

create table processed_external_events (
  provider text not null,
  external_event_id text not null,
  processed_at timestamptz not null default now(),
  primary key (provider, external_event_id)
);

create table audit_log (
  id uuid primary key,
  clinic_id uuid not null references clinics(id),
  actor_type text not null,
  actor_id text,
  action text not null,
  entity_type text not null,
  entity_id text not null,
  correlation_id text,
  ip_hash text,
  metadata jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null default now()
);

create index audit_entity_idx on audit_log (clinic_id, entity_type, entity_id, occurred_at);
