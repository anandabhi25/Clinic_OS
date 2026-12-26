-- Saarthi ClinicOS beta schema for Supabase
-- Apply in the Supabase SQL Editor before inviting beta users.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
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
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.clinic_memberships (
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null
    check (role in ('ADMINISTRATOR', 'RECEPTIONIST', 'DOCTOR', 'FOLLOWUP_STAFF')),
  is_owner boolean not null default false,
  joined_at timestamptz not null default now(),
  primary key (clinic_id, user_id)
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
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists doctors_clinic_idx on public.doctors(clinic_id, active);

create table if not exists public.patients (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  created_by uuid not null references auth.users(id),
  full_name text not null,
  phone_e164 text not null,
  age integer check (age between 0 and 125),
  sex text,
  preferred_language text not null default 'Hindi',
  primary_specialty text check (primary_specialty in ('DERMATOLOGY', 'ORTHOPAEDICS')),
  allergies text,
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
  doctor_name_snapshot text not null,
  specialty text not null check (specialty in ('DERMATOLOGY', 'ORTHOPAEDICS')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  state text not null default 'REVIEW_REQUESTED'
    check (state in ('REVIEW_REQUESTED', 'APPROVED', 'REJECTED', 'CONFIRMED', 'CANCELLED', 'COMPLETED')),
  source text not null default 'STAFF',
  language text,
  intent text,
  created_by uuid not null references auth.users(id),
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

create index if not exists bookings_clinic_time_idx on public.bookings(clinic_id, starts_at);
create index if not exists bookings_review_idx on public.bookings(clinic_id, state)
  where state = 'REVIEW_REQUESTED';

create table if not exists public.consultation_notes (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid references public.patients(id) on delete set null,
  patient_name_snapshot text not null,
  author_id uuid not null references auth.users(id),
  specialty text not null check (specialty in ('DERMATOLOGY', 'ORTHOPAEDICS')),
  note_state text not null default 'DRAFT'
    check (note_state in ('DRAFT', 'APPROVED_LOCKED', 'AMENDED')),
  chief_complaint text not null,
  working_diagnosis text,
  prescription jsonb not null default '[]'::jsonb,
  follow_up_date date,
  approved_at timestamptz,
  content_hash text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists notes_clinic_patient_idx on public.consultation_notes(clinic_id, patient_id, created_at desc);

create table if not exists public.follow_up_tasks (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid references public.patients(id) on delete set null,
  source_note_id uuid references public.consultation_notes(id) on delete set null,
  patient_name_snapshot text not null,
  reason text not null,
  due_at timestamptz not null,
  state text not null default 'SCHEDULED'
    check (state in ('SCHEDULED', 'DUE', 'CONTACTED', 'BOOKED', 'COMPLETED', 'SNOOZED', 'DECLINED', 'UNREACHABLE', 'CANCELLED')),
  priority text not null default 'ROUTINE',
  assigned_to uuid references auth.users(id),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists followups_due_idx on public.follow_up_tasks(clinic_id, state, due_at);

create table if not exists public.audit_log (
  id bigint generated by default as identity primary key,
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  actor_id uuid not null references auth.users(id),
  action text not null,
  entity_type text not null,
  entity_id text not null,
  metadata jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null default now()
);

create table if not exists public.staff_invitations (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  email text not null,
  role text not null
    check (role in ('ADMINISTRATOR', 'RECEPTIONIST', 'DOCTOR', 'FOLLOWUP_STAFF')),
  invited_by uuid not null references auth.users(id),
  status text not null default 'PENDING'
    check (status in ('PENDING', 'ACCEPTED', 'REVOKED', 'EXPIRED')),
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_at timestamptz,
  accepted_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create unique index if not exists staff_invitations_pending_unique
  on public.staff_invitations (clinic_id, lower(email))
  where status = 'PENDING';

create index if not exists staff_invitations_clinic_idx
  on public.staff_invitations (clinic_id, created_at desc);

create or replace function public.is_clinic_member(target_clinic uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.clinic_memberships membership
    where membership.clinic_id = target_clinic
      and membership.user_id = (select auth.uid())
  );
$$;

create or replace function public.can_manage_clinic(target_clinic uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.clinic_memberships membership
    where membership.clinic_id = target_clinic
      and membership.user_id = (select auth.uid())
      and (membership.is_owner or membership.role in ('ADMINISTRATOR', 'RECEPTIONIST'))
  );
$$;

create or replace function public.bootstrap_my_workspace()
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid := auth.uid();
  user_metadata jsonb := coalesce(auth.jwt() -> 'user_metadata', '{}'::jsonb);
  new_clinic_id uuid;
  selected_role text;
begin
  if current_user_id is null then
    raise exception 'Authentication required';
  end if;

  select clinic_id into new_clinic_id
  from public.clinic_memberships
  where user_id = current_user_id
  order by joined_at
  limit 1;

  if new_clinic_id is not null then
    return new_clinic_id;
  end if;

  -- Fallback path only: normal signups are already resolved by the
  -- on_auth_user_created trigger below, which checks staff_invitations first.
  -- This RPC re-checks invitations too, in case it runs before that trigger's
  -- work is visible in this transaction.
  declare
    matched_invite public.staff_invitations;
  begin
    select * into matched_invite
    from public.staff_invitations
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      and status = 'PENDING'
      and expires_at > now()
    order by created_at desc
    limit 1;

    if matched_invite.id is not null then
      insert into public.clinic_memberships (clinic_id, user_id, role, is_owner)
      values (matched_invite.clinic_id, current_user_id, matched_invite.role, false)
      on conflict (clinic_id, user_id) do nothing;

      update public.staff_invitations
        set status = 'ACCEPTED', accepted_at = now(), accepted_by = current_user_id
        where id = matched_invite.id;

      return matched_invite.clinic_id;
    end if;
  end;

  selected_role := coalesce(user_metadata ->> 'requested_role', 'ADMINISTRATOR');
  if selected_role not in ('ADMINISTRATOR', 'RECEPTIONIST', 'DOCTOR', 'FOLLOWUP_STAFF') then
    selected_role := 'ADMINISTRATOR';
  end if;

  insert into public.profiles (id, full_name, phone, requested_role)
  values (
    current_user_id,
    coalesce(user_metadata ->> 'full_name', split_part(coalesce(auth.jwt() ->> 'email', ''), '@', 1)),
    user_metadata ->> 'phone',
    selected_role
  )
  on conflict (id) do update set
    full_name = excluded.full_name,
    requested_role = excluded.requested_role,
    updated_at = now();

  insert into public.clinics (name, created_by)
  values (
    coalesce(nullif(user_metadata ->> 'clinic_name', ''), 'My Beta Clinic'),
    current_user_id
  )
  returning id into new_clinic_id;

  insert into public.clinic_memberships (clinic_id, user_id, role, is_owner)
  values (new_clinic_id, current_user_id, selected_role, true);

  insert into public.audit_log (clinic_id, actor_id, action, entity_type, entity_id)
  values (new_clinic_id, current_user_id, 'workspace.created', 'clinic', new_clinic_id::text);

  return new_clinic_id;
end;
$$;

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  selected_role text;
  new_clinic_id uuid;
  matched_invite public.staff_invitations;
begin
  -- Invited staff join the inviting clinic instead of getting a new one.
  select * into matched_invite
  from public.staff_invitations
  where lower(email) = lower(coalesce(new.email, ''))
    and status = 'PENDING'
    and expires_at > now()
  order by created_at desc
  limit 1;

  selected_role := coalesce(
    matched_invite.role,
    new.raw_user_meta_data ->> 'requested_role',
    'ADMINISTRATOR'
  );
  if selected_role not in ('ADMINISTRATOR', 'RECEPTIONIST', 'DOCTOR', 'FOLLOWUP_STAFF') then
    selected_role := 'ADMINISTRATOR';
  end if;

  insert into public.profiles (id, full_name, phone, requested_role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(coalesce(new.email, ''), '@', 1)),
    new.phone,
    selected_role
  )
  on conflict (id) do nothing;

  if matched_invite.id is not null then
    insert into public.clinic_memberships (clinic_id, user_id, role, is_owner)
    values (matched_invite.clinic_id, new.id, matched_invite.role, false)
    on conflict (clinic_id, user_id) do nothing;

    update public.staff_invitations
      set status = 'ACCEPTED', accepted_at = now(), accepted_by = new.id
      where id = matched_invite.id;

    insert into public.audit_log (clinic_id, actor_id, action, entity_type, entity_id)
    values (matched_invite.clinic_id, new.id, 'staff.joined_via_invite', 'clinic_membership', new.id::text);

    return new;
  end if;

  insert into public.clinics (name, created_by)
  values (
    coalesce(nullif(new.raw_user_meta_data ->> 'clinic_name', ''), 'My Beta Clinic'),
    new.id
  )
  returning id into new_clinic_id;

  insert into public.clinic_memberships (clinic_id, user_id, role, is_owner)
  values (new_clinic_id, new.id, selected_role, true);

  insert into public.audit_log (clinic_id, actor_id, action, entity_type, entity_id)
  values (new_clinic_id, new.id, 'workspace.created', 'clinic', new_clinic_id::text);

  return new;
end;
$$;

-- Admins invite staff by email; the invite is consumed automatically by
-- handle_new_auth_user() when that email signs up.
create or replace function public.invite_staff_member(p_email text, p_role text)
returns public.staff_invitations
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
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
  caller uuid := auth.uid();
  target_clinic uuid;
begin
  select clinic_id into target_clinic
  from public.staff_invitations
  where id = p_invitation_id and status = 'PENDING';

  if target_clinic is null or not public.can_manage_clinic(target_clinic) then
    raise exception 'Not permitted';
  end if;

  update public.staff_invitations set status = 'REVOKED' where id = p_invitation_id;

  insert into public.audit_log (clinic_id, actor_id, action, entity_type, entity_id)
  values (target_clinic, caller, 'staff.invitation_revoked', 'staff_invitation', p_invitation_id::text);
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

alter table public.profiles enable row level security;
alter table public.clinics enable row level security;
alter table public.clinic_memberships enable row level security;
alter table public.doctors enable row level security;
alter table public.patients enable row level security;
alter table public.bookings enable row level security;
alter table public.consultation_notes enable row level security;
alter table public.follow_up_tasks enable row level security;
alter table public.audit_log enable row level security;
alter table public.staff_invitations enable row level security;

drop policy if exists "invitations_admin_manage" on public.staff_invitations;
create policy "invitations_admin_manage" on public.staff_invitations for all to authenticated
  using (public.can_manage_clinic(clinic_id))
  with check (public.can_manage_clinic(clinic_id));

drop policy if exists "invitations_invitee_select" on public.staff_invitations;
create policy "invitations_invitee_select" on public.staff_invitations for select to authenticated
  using (
    status = 'PENDING'
    and lower(email) = lower(coalesce((select auth.jwt() ->> 'email'), ''))
  );

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles for select to authenticated
using ((select auth.uid()) = id);
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles for update to authenticated
using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

drop policy if exists "clinics_member_select" on public.clinics;
create policy "clinics_member_select" on public.clinics for select to authenticated
using (public.is_clinic_member(id));
drop policy if exists "clinics_owner_update" on public.clinics;
create policy "clinics_owner_update" on public.clinics for update to authenticated
using (public.can_manage_clinic(id)) with check (public.can_manage_clinic(id));

drop policy if exists "memberships_same_clinic_select" on public.clinic_memberships;
create policy "memberships_same_clinic_select" on public.clinic_memberships for select to authenticated
using (public.is_clinic_member(clinic_id));
drop policy if exists "memberships_owner_manage" on public.clinic_memberships;
create policy "memberships_owner_manage" on public.clinic_memberships for all to authenticated
using (public.can_manage_clinic(clinic_id)) with check (public.can_manage_clinic(clinic_id));

drop policy if exists "doctors_member_select" on public.doctors;
create policy "doctors_member_select" on public.doctors for select to authenticated
using (public.is_clinic_member(clinic_id));
drop policy if exists "doctors_staff_manage" on public.doctors;
create policy "doctors_staff_manage" on public.doctors for all to authenticated
using (public.can_manage_clinic(clinic_id)) with check (public.can_manage_clinic(clinic_id));

drop policy if exists "patients_member_select" on public.patients;
create policy "patients_member_select" on public.patients for select to authenticated
using (public.is_clinic_member(clinic_id));
drop policy if exists "patients_member_insert" on public.patients;
create policy "patients_member_insert" on public.patients for insert to authenticated
with check (public.is_clinic_member(clinic_id) and created_by = (select auth.uid()));
drop policy if exists "patients_member_update" on public.patients;
create policy "patients_member_update" on public.patients for update to authenticated
using (public.is_clinic_member(clinic_id)) with check (public.is_clinic_member(clinic_id));

drop policy if exists "bookings_member_all" on public.bookings;
create policy "bookings_member_all" on public.bookings for all to authenticated
using (public.is_clinic_member(clinic_id)) with check (public.is_clinic_member(clinic_id));

drop policy if exists "notes_member_select" on public.consultation_notes;
create policy "notes_member_select" on public.consultation_notes for select to authenticated
using (public.is_clinic_member(clinic_id));
drop policy if exists "notes_author_insert" on public.consultation_notes;
create policy "notes_author_insert" on public.consultation_notes for insert to authenticated
with check (public.is_clinic_member(clinic_id) and author_id = (select auth.uid()));
drop policy if exists "notes_draft_update" on public.consultation_notes;
create policy "notes_draft_update" on public.consultation_notes for update to authenticated
using (
  public.is_clinic_member(clinic_id)
  and author_id = (select auth.uid())
  and note_state = 'DRAFT'
);

drop policy if exists "followups_member_all" on public.follow_up_tasks;
create policy "followups_member_all" on public.follow_up_tasks for all to authenticated
using (public.is_clinic_member(clinic_id)) with check (public.is_clinic_member(clinic_id));

drop policy if exists "audit_admin_select" on public.audit_log;
create policy "audit_admin_select" on public.audit_log for select to authenticated
using (public.can_manage_clinic(clinic_id));
drop policy if exists "audit_member_insert" on public.audit_log;
create policy "audit_member_insert" on public.audit_log for insert to authenticated
with check (public.is_clinic_member(clinic_id) and actor_id = (select auth.uid()));

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.clinics to authenticated;
grant select, insert, update, delete on public.clinic_memberships to authenticated;
grant select, insert, update, delete on public.doctors to authenticated;
grant select, insert, update, delete on public.patients to authenticated;
grant select, insert, update, delete on public.bookings to authenticated;
grant select, insert, update, delete on public.consultation_notes to authenticated;
grant select, insert, update, delete on public.follow_up_tasks to authenticated;
grant select, insert on public.audit_log to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on function public.bootstrap_my_workspace() to authenticated;
grant select, insert, update, delete on public.staff_invitations to authenticated;
grant execute on function public.invite_staff_member(text, text) to authenticated;
grant execute on function public.revoke_staff_invitation(uuid) to authenticated;
grant execute on function public.is_clinic_member(uuid) to authenticated;
grant execute on function public.can_manage_clinic(uuid) to authenticated;

revoke all on all tables in schema public from anon;
