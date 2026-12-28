-- Closes three gaps in 202612260001_saarthi_clerk_hardened.sql. Apply after it.

-- 1. Invitations were matched on an email sent by the browser, so anyone signed in could take
--    another person's invitation and its role. Only the email in the sign-in token counts now.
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
  actor_email text := coalesce(public.current_actor_email(), '');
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
  elsif exists (
    select 1 from public.staff_invitations
    where lower(email) = lower(trim(p_email)) and status = 'PENDING' and expires_at > now()
  ) then
    raise exception 'INVITE_EMAIL_UNVERIFIED: Your sign-in does not include a verified email, so the invitation cannot be accepted. Ask your administrator to check the Clerk email claim.';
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

-- 2. Moving or restoring a booking skipped the clash check in create_booking_checked().
create extension if not exists btree_gist;
alter table public.bookings
  add constraint bookings_no_doctor_overlap
  exclude using gist (doctor_id with =, tstzrange(starts_at, ends_at) with &&)
  where (state in ('REVIEW_REQUESTED', 'APPROVED', 'CONFIRMED'));

-- 3. Only the app stopped follow-up staff from approving or rejecting bookings.
create or replace function public.guard_booking_decision()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.state not in ('APPROVED', 'CONFIRMED', 'REJECTED') then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.state = new.state then
    return new;
  end if;
  if exists (
    select 1 from public.clinic_memberships m
    where m.clinic_id = new.clinic_id
      and m.user_id = public.current_actor_id()
      and m.role = 'FOLLOWUP_STAFF'
      and not m.is_owner
  ) then
    raise exception 'BOOKING_ROLE_FORBIDDEN: Your role can request bookings but not approve or reject them.';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_booking_decision on public.bookings;
create trigger guard_booking_decision
  before insert or update on public.bookings
  for each row execute function public.guard_booking_decision();
