-- Saarthi ClinicOS hardened schema for Clerk Third-Party Auth + Supabase RLS
-- Apply this migration in the Supabase SQL Editor on a new Supabase project
-- after enabling Clerk under Authentication -> Third-Party Auth.

create extension if not exists pgcrypto;

-- Helper functions reading the Clerk JWT claims verified by Supabase Third-Party Auth.
create or replace function public.current_actor_id()
returns text
language sql
stable
as $$
  select nullif(coalesce((select auth.jwt() ->> 'sub'), ''), '');
$$;

create or replace function public.current_actor_email()
returns text
language sql
stable
as $$
  select lower(nullif(coalesce((select auth.jwt() ->> 'email'), ''), ''));
$$;

create table if not exists public.profiles (
  id text primary key,
  full_name text not null default '',
  email text,
  phone text,
  requested_role text not null default 'ADMINISTRATOR'
    check (requested_role in ('ADMINISTRATOR', 'RECEPTIONIST', 'DOCTOR', 'FOLLOWUP_STAFF')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.clinics (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  timezone text not null default 'Asia/Kolkata',
  created_by text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.clinic_memberships (
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  user_id text not null,
  role text not null
    check (role in ('ADMINISTRATOR', 'RECEPTIONIST', 'DOCTOR', 'FOLLOWUP_STAFF')),
  is_owner boolean not null default false,
  joined_at timestamptz not null default now(),
  primary key (clinic_id, user_id)
);

create index if not exists memberships_user_idx on public.clinic_memberships(user_id);

create table if not exists public.clinic_settings (
  clinic_id uuid primary key references public.clinics(id) on delete cascade,
  auto_create_followup_on_sign boolean not null default true,
  reminder_lead_hours integer not null default 24 check (reminder_lead_hours between 1 and 168),
  sms_fallback_enabled boolean not null default true,
  overdue_escalation_days integer not null default 3 check (overdue_escalation_days between 1 and 30),
  default_slot_minutes integer not null default 20 check (default_slot_minutes between 10 and 120),
  updated_by text,
  updated_at timestamptz not null default now()
);

create table if not exists public.doctors (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  display_name text not null,
  specialty text not null check (specialty in ('DERMATOLOGY', 'ORTHOPAEDICS')),
  shift_label text not null default '10:00 AM – 2:00 PM',
  status text not null default 'ON_TIME'
    check (status in ('ON_TIME', 'RUNNING_LATE', 'ON_LEAVE')),
  active boolean not null default true,
  created_by text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists doctors_clinic_idx on public.doctors(clinic_id, active);

create table if not exists public.patients (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  created_by text not null,
  full_name text not null,
  phone_e164 text not null,
  age integer check (age between 0 and 125),
  sex text,
  preferred_language text not null default 'Hindi'
    check (preferred_language in ('Hindi', 'English', 'Hinglish')),
  primary_specialty text not null default 'DERMATOLOGY'
    check (primary_specialty in ('DERMATOLOGY', 'ORTHOPAEDICS')),
  allergies text not null default 'None reported',
  whatsapp_consent boolean not null default false,
  last_visit_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (clinic_id, phone_e164)
);

create index if not exists patients_clinic_name_idx on public.patients(clinic_id, full_name);

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid references public.patients(id) on delete set null,
  doctor_id uuid references public.doctors(id) on delete set null,
  patient_name_snapshot text not null,
  patient_phone_snapshot text not null default '',
  doctor_name_snapshot text not null,
  specialty text not null check (specialty in ('DERMATOLOGY', 'ORTHOPAEDICS')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  state text not null default 'REVIEW_REQUESTED'
    check (state in ('REVIEW_REQUESTED', 'APPROVED', 'CONFIRMED', 'REJECTED', 'CANCELLED', 'COMPLETED')),
  source text not null default 'STAFF'
    check (source in ('VOICE_AI', 'STAFF', 'WEB', 'WHATSAPP', 'WALK_IN')),
  visit_type text not null default 'New patient',
  language text not null default 'Hindi',
  intent text not null default '',
  confidence integer not null default 100 check (confidence between 0 and 100),
  checked_in boolean not null default false,
  rejection_reason text,
  notification_status text not null default 'NOT_SENT'
    check (notification_status in ('NOT_SENT', 'QUEUED_SANDBOX', 'SENT_WHATSAPP', 'SENT_SMS', 'FAILED')),
  idempotency_key text,
  created_by text not null,
  reviewed_by text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

create index if not exists bookings_clinic_time_idx on public.bookings(clinic_id, starts_at);
create index if not exists bookings_doctor_time_idx on public.bookings(clinic_id, doctor_id, starts_at, ends_at);
create index if not exists bookings_review_idx on public.bookings(clinic_id, state)
  where state = 'REVIEW_REQUESTED';
create unique index if not exists bookings_idempotency_unique
  on public.bookings(clinic_id, idempotency_key)
  where idempotency_key is not null;

create table if not exists public.consultation_notes (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid references public.patients(id) on delete set null,
  booking_id uuid references public.bookings(id) on delete set null,
  patient_name_snapshot text not null,
  author_id text not null,
  author_name_snapshot text not null default '',
  signed_by text,
  specialty text not null check (specialty in ('DERMATOLOGY', 'ORTHOPAEDICS')),
  note_state text not null default 'DRAFT'
    check (note_state in ('DRAFT', 'APPROVED_LOCKED', 'AMENDED')),
  chief_complaint text not null,
  working_diagnosis text not null default '',
  prescription jsonb not null default '[]'::jsonb,
  follow_up_date date,
  follow_up_reason text not null default '',
  follow_up_priority text not null default 'ROUTINE'
    check (follow_up_priority in ('ROUTINE', 'PRIORITY')),
  approved_at timestamptz,
  content_hash text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    note_state <> 'APPROVED_LOCKED'
    or (signed_by is not null and approved_at is not null and content_hash is not null)
  )
);

create index if not exists notes_clinic_patient_idx
  on public.consultation_notes(clinic_id, patient_id, created_at desc);

create table if not exists public.follow_up_tasks (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid references public.patients(id) on delete set null,
  doctor_id uuid references public.doctors(id) on delete set null,
  source_note_id uuid references public.consultation_notes(id) on delete set null,
  patient_name_snapshot text not null,
  patient_phone_snapshot text not null default '',
  doctor_name_snapshot text not null default '',
  reason text not null,
  due_at timestamptz not null,
  state text not null default 'SCHEDULED'
    check (state in ('SCHEDULED', 'DUE', 'CONTACTED', 'BOOKED', 'COMPLETED', 'SNOOZED', 'DECLINED', 'UNREACHABLE', 'CANCELLED')),
  priority text not null default 'ROUTINE' check (priority in ('ROUTINE', 'PRIORITY')),
  channel text not null default 'WHATSAPP' check (channel in ('WHATSAPP', 'SMS', 'STAFF_CALL')),
  outreach_note text,
  last_contacted_at timestamptz,
  completed_at timestamptz,
  deduplication_key text,
  assigned_to text,
  created_by text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists followups_due_idx on public.follow_up_tasks(clinic_id, state, due_at);
create unique index if not exists followups_dedup_unique
  on public.follow_up_tasks(clinic_id, deduplication_key)
  where deduplication_key is not null;

create table if not exists public.audit_log (
  id bigint generated by default as identity primary key,
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  actor_id text not null,
  actor_name text not null default '',
  action text not null,
  entity_type text not null,
  entity_id text not null,
  metadata jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null default now()
);

create index if not exists audit_clinic_time_idx on public.audit_log(clinic_id, occurred_at desc);

create table if not exists public.staff_invitations (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  email text not null,
  role text not null
    check (role in ('ADMINISTRATOR', 'RECEPTIONIST', 'DOCTOR', 'FOLLOWUP_STAFF')),
  invited_by text not null,
  status text not null default 'PENDING'
    check (status in ('PENDING', 'ACCEPTED', 'REVOKED', 'EXPIRED')),
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_at timestamptz,
  accepted_by text,
  created_at timestamptz not null default now()
);

create unique index if not exists staff_invitations_pending_unique
  on public.staff_invitations (clinic_id, lower(email))
  where status = 'PENDING';

create index if not exists staff_invitations_clinic_idx
  on public.staff_invitations (clinic_id, created_at desc);

-- Role helper functions (strict separation: admin != receptionist != doctor)
create or replace function public.is_clinic_member(target_clinic uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.clinic_memberships m
    where m.clinic_id = target_clinic
      and m.user_id = public.current_actor_id()
  );
$$;

create or replace function public.is_clinic_admin(target_clinic uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.clinic_memberships m
    where m.clinic_id = target_clinic
      and m.user_id = public.current_actor_id()
      and (m.is_owner or m.role = 'ADMINISTRATOR')
  );
$$;

create or replace function public.can_manage_clinic_ops(target_clinic uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.clinic_memberships m
    where m.clinic_id = target_clinic
      and m.user_id = public.current_actor_id()
      and (m.is_owner or m.role in ('ADMINISTRATOR', 'RECEPTIONIST'))
  );
$$;

create or replace function public.is_clinic_doctor(target_clinic uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.clinic_memberships m
    where m.clinic_id = target_clinic
      and m.user_id = public.current_actor_id()
      and m.role = 'DOCTOR'
  );
$$;

-- Workspace bootstrap RPC called after Clerk login.
-- Consumes pending staff invitations first; otherwise provisions an isolated clinic.
create or replace function public.bootstrap_my_workspace(
  p_full_name text default null,
  p_email text default null,
  p_clinic_name text default null,
  p_requested_role text default 'ADMINISTRATOR'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  actor_id text := public.current_actor_id();
  actor_email text := lower(coalesce(nullif(trim(p_email), ''), public.current_actor_email(), ''));
  existing_membership record;
  matched_invite public.staff_invitations;
  selected_role text;
  new_clinic_id uuid;
  resolved_clinic_name text;
begin
  if actor_id is null then
    raise exception 'Authentication required';
  end if;

  select m.clinic_id, c.name as clinic_name, c.timezone, m.role, m.is_owner
  into existing_membership
  from public.clinic_memberships m
  join public.clinics c on c.id = m.clinic_id
  where m.user_id = actor_id
  order by m.joined_at
  limit 1;

  if existing_membership.clinic_id is not null then
    return jsonb_build_object(
      'clinic_id', existing_membership.clinic_id,
      'clinic_name', existing_membership.clinic_name,
      'timezone', existing_membership.timezone,
      'role', existing_membership.role,
      'is_owner', existing_membership.is_owner
    );
  end if;

  if actor_email <> '' then
    select * into matched_invite
    from public.staff_invitations
    where lower(email) = actor_email
      and status = 'PENDING'
      and expires_at > now()
    order by created_at desc
    limit 1;
  end if;

  selected_role := coalesce(matched_invite.role, p_requested_role, 'ADMINISTRATOR');
  if selected_role not in ('ADMINISTRATOR', 'RECEPTIONIST', 'DOCTOR', 'FOLLOWUP_STAFF') then
    selected_role := 'ADMINISTRATOR';
  end if;

  insert into public.profiles (id, full_name, email, requested_role)
  values (
    actor_id,
    coalesce(nullif(trim(p_full_name), ''), split_part(actor_email, '@', 1), 'Clinic staff'),
    nullif(actor_email, ''),
    selected_role
  )
  on conflict (id) do update set
    full_name = excluded.full_name,
    email = coalesce(excluded.email, public.profiles.email),
    updated_at = now();

  if matched_invite.id is not null then
    insert into public.clinic_memberships (clinic_id, user_id, role, is_owner)
    values (matched_invite.clinic_id, actor_id, matched_invite.role, false)
    on conflict (clinic_id, user_id) do nothing;

    update public.staff_invitations
      set status = 'ACCEPTED', accepted_at = now(), accepted_by = actor_id
      where id = matched_invite.id;

    insert into public.audit_log (clinic_id, actor_id, actor_name, action, entity_type, entity_id)
    values (
      matched_invite.clinic_id,
      actor_id,
      coalesce(nullif(trim(p_full_name), ''), actor_email),
      'staff.joined_via_invite',
      'clinic_membership',
      actor_id
    );

    select name into resolved_clinic_name from public.clinics where id = matched_invite.clinic_id;

    return jsonb_build_object(
      'clinic_id', matched_invite.clinic_id,
      'clinic_name', coalesce(resolved_clinic_name, 'Saarthi Clinic'),
      'timezone', 'Asia/Kolkata',
      'role', matched_invite.role,
      'is_owner', false
    );
  end if;

  resolved_clinic_name := coalesce(nullif(trim(p_clinic_name), ''), 'Saarthi Clinic');

  insert into public.clinics (name, created_by)
  values (resolved_clinic_name, actor_id)
  returning id into new_clinic_id;

  insert into public.clinic_memberships (clinic_id, user_id, role, is_owner)
  values (new_clinic_id, actor_id, selected_role, true);

  insert into public.clinic_settings (clinic_id, updated_by)
  values (new_clinic_id, actor_id)
  on conflict (clinic_id) do nothing;

  insert into public.audit_log (clinic_id, actor_id, actor_name, action, entity_type, entity_id)
  values (
    new_clinic_id,
    actor_id,
    coalesce(nullif(trim(p_full_name), ''), actor_email),
    'workspace.created',
    'clinic',
    new_clinic_id::text
  );

  return jsonb_build_object(
    'clinic_id', new_clinic_id,
    'clinic_name', resolved_clinic_name,
    'timezone', 'Asia/Kolkata',
    'role', selected_role,
    'is_owner', true
  );
end;
$$;

-- Staff invitations: strictly administrators only.
create or replace function public.invite_staff_member(p_email text, p_role text)
returns public.staff_invitations
language plpgsql
security definer
set search_path = public
as $$
declare
  caller text := public.current_actor_id();
  caller_clinic uuid;
  new_invite public.staff_invitations;
begin
  if caller is null then
    raise exception 'Authentication required';
  end if;
  if p_email is null or p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'A valid email is required';
  end if;
  if p_role not in ('ADMINISTRATOR', 'RECEPTIONIST', 'DOCTOR', 'FOLLOWUP_STAFF') then
    raise exception 'Invalid role';
  end if;

  select clinic_id into caller_clinic
  from public.clinic_memberships
  where user_id = caller
    and (is_owner or role = 'ADMINISTRATOR')
  order by joined_at
  limit 1;

  if caller_clinic is null then
    raise exception 'Only clinic administrators can invite staff';
  end if;

  insert into public.staff_invitations (clinic_id, email, role, invited_by)
  values (caller_clinic, lower(trim(p_email)), p_role, caller)
  on conflict (clinic_id, lower(email)) where status = 'PENDING'
  do update set role = excluded.role, expires_at = now() + interval '7 days'
  returning * into new_invite;

  insert into public.audit_log (clinic_id, actor_id, action, entity_type, entity_id, metadata)
  values (
    caller_clinic, caller, 'staff.invited', 'staff_invitation', new_invite.id::text,
    jsonb_build_object('email', new_invite.email, 'role', p_role)
  );

  return new_invite;
end;
$$;

create or replace function public.revoke_staff_invitation(p_invitation_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  caller text := public.current_actor_id();
  target_clinic uuid;
begin
  select clinic_id into target_clinic
  from public.staff_invitations
  where id = p_invitation_id and status = 'PENDING';

  if target_clinic is null or not public.is_clinic_admin(target_clinic) then
    raise exception 'Only clinic administrators can revoke invitations';
  end if;

  update public.staff_invitations set status = 'REVOKED' where id = p_invitation_id;

  insert into public.audit_log (clinic_id, actor_id, action, entity_type, entity_id)
  values (target_clinic, caller, 'staff.invitation_revoked', 'staff_invitation', p_invitation_id::text);
end;
$$;

-- Transactional booking creation with advisory lock + doctor leave & slot overlap check
create or replace function public.create_booking_checked(
  p_clinic_id uuid,
  p_patient_id uuid,
  p_doctor_id uuid,
  p_patient_name text,
  p_patient_phone text,
  p_doctor_name text,
  p_specialty text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_state text default 'CONFIRMED',
  p_source text default 'STAFF',
  p_visit_type text default 'New patient',
  p_language text default 'Hindi',
  p_intent text default '',
  p_confidence integer default 100,
  p_idempotency_key text default null
)
returns public.bookings
language plpgsql
security definer
set search_path = public
as $$
declare
  caller text := public.current_actor_id();
  doc_status text;
  existing_booking public.bookings;
  conflict_count integer;
  created_row public.bookings;
begin
  if caller is null or not public.is_clinic_member(p_clinic_id) then
    raise exception 'Not permitted for this clinic';
  end if;
  if p_ends_at <= p_starts_at then
    raise exception 'Booking end time must be after start time';
  end if;

  if p_idempotency_key is not null then
    select * into existing_booking
    from public.bookings
    where clinic_id = p_clinic_id and idempotency_key = p_idempotency_key
    limit 1;
    if existing_booking.id is not null then
      return existing_booking;
    end if;
  end if;

  if p_doctor_id is not null then
    perform pg_advisory_xact_lock(hashtext(p_doctor_id::text || ':' || to_char(p_starts_at at time zone 'UTC', 'YYYY-MM-DD')));

    select status into doc_status
    from public.doctors
    where id = p_doctor_id and clinic_id = p_clinic_id and active = true;

    if doc_status = 'ON_LEAVE' then
      raise exception 'BOOKING_DOCTOR_ON_LEAVE: Selected doctor is currently on leave';
    end if;

    select count(*) into conflict_count
    from public.bookings
    where clinic_id = p_clinic_id
      and doctor_id = p_doctor_id
      and state in ('REVIEW_REQUESTED', 'APPROVED', 'CONFIRMED')
      and starts_at < p_ends_at
      and ends_at > p_starts_at;

    if conflict_count > 0 then
      raise exception 'BOOKING_SLOT_CONFLICT: Another appointment overlaps this time slot';
    end if;
  end if;

  insert into public.bookings (
    clinic_id, patient_id, doctor_id,
    patient_name_snapshot, patient_phone_snapshot, doctor_name_snapshot,
    specialty, starts_at, ends_at, state, source, visit_type,
    language, intent, confidence, idempotency_key, created_by,
    reviewed_by, reviewed_at, notification_status
  ) values (
    p_clinic_id, p_patient_id, p_doctor_id,
    p_patient_name, coalesce(p_patient_phone, ''), p_doctor_name,
    p_specialty, p_starts_at, p_ends_at, p_state, p_source, p_visit_type,
    p_language, coalesce(p_intent, ''), p_confidence, p_idempotency_key, caller,
    case when p_state in ('APPROVED', 'CONFIRMED') then caller else null end,
    case when p_state in ('APPROVED', 'CONFIRMED') then now() else null end,
    case when p_state in ('APPROVED', 'CONFIRMED') then 'QUEUED_SANDBOX' else 'NOT_SENT' end
  )
  returning * into created_row;

  insert into public.audit_log (clinic_id, actor_id, action, entity_type, entity_id, metadata)
  values (
    p_clinic_id, caller, 'booking.created', 'booking', created_row.id::text,
    jsonb_build_object('state', p_state, 'doctor_id', p_doctor_id, 'starts_at', p_starts_at)
  );

  return created_row;
end;
$$;

-- Enable Row Level Security on every exposed table
alter table public.profiles enable row level security;
alter table public.clinics enable row level security;
alter table public.clinic_memberships enable row level security;
alter table public.clinic_settings enable row level security;
alter table public.doctors enable row level security;
alter table public.patients enable row level security;
alter table public.bookings enable row level security;
alter table public.consultation_notes enable row level security;
alter table public.follow_up_tasks enable row level security;
alter table public.audit_log enable row level security;
alter table public.staff_invitations enable row level security;

-- Profiles: own profile only
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles for select to authenticated
  using (public.current_actor_id() = id);
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles for update to authenticated
  using (public.current_actor_id() = id)
  with check (public.current_actor_id() = id);

-- Clinics: members read; admins only update
drop policy if exists "clinics_member_select" on public.clinics;
create policy "clinics_member_select" on public.clinics for select to authenticated
  using (public.is_clinic_member(id));
drop policy if exists "clinics_admin_update" on public.clinics;
create policy "clinics_admin_update" on public.clinics for update to authenticated
  using (public.is_clinic_admin(id))
  with check (public.is_clinic_admin(id));

-- Clinic settings: members read; admins write
drop policy if exists "settings_member_select" on public.clinic_settings;
create policy "settings_member_select" on public.clinic_settings for select to authenticated
  using (public.is_clinic_member(clinic_id));
drop policy if exists "settings_admin_manage" on public.clinic_settings;
create policy "settings_admin_manage" on public.clinic_settings for all to authenticated
  using (public.is_clinic_admin(clinic_id))
  with check (public.is_clinic_admin(clinic_id));

-- Memberships: members read same clinic; STRICTLY admins manage (blocks receptionist self-escalation)
drop policy if exists "memberships_same_clinic_select" on public.clinic_memberships;
create policy "memberships_same_clinic_select" on public.clinic_memberships for select to authenticated
  using (public.is_clinic_member(clinic_id));
drop policy if exists "memberships_admin_manage" on public.clinic_memberships;
create policy "memberships_admin_manage" on public.clinic_memberships for all to authenticated
  using (public.is_clinic_admin(clinic_id) and not is_owner)
  with check (public.is_clinic_admin(clinic_id) and not is_owner);

-- Staff invitations: STRICTLY admins manage; invitee may read own pending invite
drop policy if exists "invitations_admin_manage" on public.staff_invitations;
create policy "invitations_admin_manage" on public.staff_invitations for all to authenticated
  using (public.is_clinic_admin(clinic_id))
  with check (public.is_clinic_admin(clinic_id));
drop policy if exists "invitations_invitee_select" on public.staff_invitations;
create policy "invitations_invitee_select" on public.staff_invitations for select to authenticated
  using (status = 'PENDING' and lower(email) = public.current_actor_email());

-- Doctors: members read; admins + receptionists manage schedules
drop policy if exists "doctors_member_select" on public.doctors;
create policy "doctors_member_select" on public.doctors for select to authenticated
  using (public.is_clinic_member(clinic_id));
drop policy if exists "doctors_ops_manage" on public.doctors;
create policy "doctors_ops_manage" on public.doctors for all to authenticated
  using (public.can_manage_clinic_ops(clinic_id))
  with check (public.can_manage_clinic_ops(clinic_id));

-- Patients: clinic members read/insert/update
drop policy if exists "patients_member_select" on public.patients;
create policy "patients_member_select" on public.patients for select to authenticated
  using (public.is_clinic_member(clinic_id));
drop policy if exists "patients_member_insert" on public.patients;
create policy "patients_member_insert" on public.patients for insert to authenticated
  with check (public.is_clinic_member(clinic_id) and created_by = public.current_actor_id());
drop policy if exists "patients_member_update" on public.patients;
create policy "patients_member_update" on public.patients for update to authenticated
  using (public.is_clinic_member(clinic_id))
  with check (public.is_clinic_member(clinic_id));

-- Bookings: clinic members read/write within their clinic
drop policy if exists "bookings_member_all" on public.bookings;
create policy "bookings_member_all" on public.bookings for all to authenticated
  using (public.is_clinic_member(clinic_id))
  with check (public.is_clinic_member(clinic_id));

-- Consultation notes:
-- 1. Members read clinic notes.
-- 2. Drafts can be created by doctors/admins; APPROVED_LOCKED notes require is_clinic_doctor().
-- 3. Drafts can be updated to DRAFT or transitioned to APPROVED_LOCKED ONLY by a DOCTOR (fixes previous RLS lock-out).
-- 4. Once APPROVED_LOCKED, UPDATE and DELETE are blocked (immutable EHR record).
drop policy if exists "notes_member_select" on public.consultation_notes;
create policy "notes_member_select" on public.consultation_notes for select to authenticated
  using (public.is_clinic_member(clinic_id));

drop policy if exists "notes_author_insert" on public.consultation_notes;
create policy "notes_author_insert" on public.consultation_notes for insert to authenticated
  with check (
    public.is_clinic_member(clinic_id)
    and author_id = public.current_actor_id()
    and (
      note_state = 'DRAFT'
      or (
        note_state = 'APPROVED_LOCKED'
        and public.is_clinic_doctor(clinic_id)
        and signed_by = public.current_actor_id()
        and approved_at is not null
        and content_hash is not null
      )
    )
  );

drop policy if exists "notes_draft_update" on public.consultation_notes;
create policy "notes_draft_update" on public.consultation_notes for update to authenticated
  using (
    public.is_clinic_member(clinic_id)
    and author_id = public.current_actor_id()
    and note_state = 'DRAFT'
  )
  with check (
    public.is_clinic_member(clinic_id)
    and author_id = public.current_actor_id()
    and (
      note_state = 'DRAFT'
      or (
        note_state = 'APPROVED_LOCKED'
        and public.is_clinic_doctor(clinic_id)
        and signed_by = public.current_actor_id()
        and approved_at is not null
        and content_hash is not null
      )
    )
  );

drop policy if exists "notes_draft_delete" on public.consultation_notes;
create policy "notes_draft_delete" on public.consultation_notes for delete to authenticated
  using (
    public.is_clinic_member(clinic_id)
    and author_id = public.current_actor_id()
    and note_state = 'DRAFT'
  );

-- Follow-up tasks: clinic members manage within clinic
drop policy if exists "followups_member_all" on public.follow_up_tasks;
create policy "followups_member_all" on public.follow_up_tasks for all to authenticated
  using (public.is_clinic_member(clinic_id))
  with check (public.is_clinic_member(clinic_id));

-- Audit log: append-only (select for admins, insert for clinic members; no update/delete)
drop policy if exists "audit_admin_select" on public.audit_log;
create policy "audit_admin_select" on public.audit_log for select to authenticated
  using (public.is_clinic_admin(clinic_id));
drop policy if exists "audit_member_insert" on public.audit_log;
create policy "audit_member_insert" on public.audit_log for insert to authenticated
  with check (public.is_clinic_member(clinic_id) and actor_id = public.current_actor_id());

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.clinics to authenticated;
grant select, insert, update, delete on public.clinic_memberships to authenticated;
grant select, insert, update, delete on public.clinic_settings to authenticated;
grant select, insert, update, delete on public.doctors to authenticated;
grant select, insert, update, delete on public.patients to authenticated;
grant select, insert, update, delete on public.bookings to authenticated;
grant select, insert, update, delete on public.consultation_notes to authenticated;
grant select, insert, update, delete on public.follow_up_tasks to authenticated;
grant select, insert on public.audit_log to authenticated;
grant select, insert, update, delete on public.staff_invitations to authenticated;
grant usage, select on all sequences in schema public to authenticated;

grant execute on function public.current_actor_id() to authenticated;
grant execute on function public.current_actor_email() to authenticated;
grant execute on function public.is_clinic_member(uuid) to authenticated;
grant execute on function public.is_clinic_admin(uuid) to authenticated;
grant execute on function public.can_manage_clinic_ops(uuid) to authenticated;
grant execute on function public.is_clinic_doctor(uuid) to authenticated;
grant execute on function public.bootstrap_my_workspace(text, text, text, text) to authenticated;
grant execute on function public.invite_staff_member(text, text) to authenticated;
grant execute on function public.revoke_staff_invitation(uuid) to authenticated;
grant execute on function public.create_booking_checked(uuid, uuid, uuid, text, text, text, text, timestamptz, timestamptz, text, text, text, text, text, integer, text) to authenticated;

revoke all on all tables in schema public from anon;
