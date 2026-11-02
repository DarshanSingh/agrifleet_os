-- =============================================================================
-- AgriFleet OS — Migration 0004: team invitations and member management
--
-- Invites are links, shared by the owner however they like (WhatsApp, in
-- person). No paid SMS or email provider is needed.
--
--   create_invitation(org, role, label)  -> one-time token (only its SHA-256
--                                           hash is stored), valid 7 days
--   invitation_preview(token)            -> org name + role, so the invitee
--                                           sees what they're joining
--   accept_invitation(token)             -> caller becomes a member
--   revoke_invitation(id)
--   change_member_role(member, role)
--   set_member_status(member, status)    -> suspend / reactivate
--   remove_member(member)
--   list_members(org)                    -> roster with names (RLS applies)
--
-- Role rules mirror packages/domain/src/roles.ts (assignableRoles):
--   owner -> may manage every role; admin -> fleet_manager, accountant,
--   operator only. Nobody can change their own role or status. The
--   last-owner trigger from migration 0001 still applies underneath.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Table
-- -----------------------------------------------------------------------------
create table public.organization_invitations (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  role            text not null
                    check (role in ('owner', 'admin', 'fleet_manager', 'accountant', 'operator')),
  -- Who it's meant for, as the inviter wrote it ("Ramesh, baler driver"). Shown
  -- only to the org's owners/admins. Kept short and optional.
  label           text check (label is null or char_length(label) <= 80),
  token_hash      bytea not null unique,
  created_by      uuid references auth.users (id) on delete set null,
  created_at      timestamptz not null default now(),
  expires_at      timestamptz not null default now() + interval '7 days',
  accepted_by     uuid references auth.users (id) on delete set null,
  accepted_at     timestamptz,
  revoked_by      uuid references auth.users (id) on delete set null,
  revoked_at      timestamptz,
  constraint organization_invitations_single_outcome
    check (not (accepted_at is not null and revoked_at is not null))
);

comment on table public.organization_invitations is
  'One-time join links. Only a SHA-256 hash of the token is stored. Written only by RPCs.';

create index organization_invitations_org_idx on public.organization_invitations (organization_id, created_at desc);
create index organization_invitations_created_by_idx on public.organization_invitations (created_by);
create index organization_invitations_accepted_by_idx on public.organization_invitations (accepted_by);
create index organization_invitations_revoked_by_idx on public.organization_invitations (revoked_by);

alter table public.organization_invitations enable row level security;

revoke all on public.organization_invitations from anon, authenticated;
grant select (id, organization_id, role, label, created_by, created_at, expires_at,
              accepted_by, accepted_at, revoked_at)
  on public.organization_invitations to authenticated;

create policy organization_invitations_select on public.organization_invitations
  for select to authenticated
  using (private.has_role(organization_id, array['owner', 'admin']));

-- -----------------------------------------------------------------------------
-- Helpers
-- -----------------------------------------------------------------------------
create function private.role_of(org uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select m.role from public.organization_members m
  where m.organization_id = org and m.user_id = (select auth.uid()) and m.status = 'active';
$$;

-- Mirrors assignableRoles() in packages/domain.
create function private.can_manage_role(actor_role text, target_role text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case actor_role
    when 'owner' then target_role in ('owner', 'admin', 'fleet_manager', 'accountant', 'operator')
    when 'admin' then target_role in ('fleet_manager', 'accountant', 'operator')
    else false
  end;
$$;

create function private.hash_token(p_token text)
returns bytea
language sql
immutable
set search_path = ''
as $$ select sha256(convert_to(coalesce(p_token, ''), 'UTF8')) $$;

revoke execute on function private.role_of(uuid) from public;
revoke execute on function private.can_manage_role(text, text) from public;
revoke execute on function private.hash_token(text) from public;

-- Loads a member row of an org the caller manages, enforcing every rule.
create function private.managed_member(p_member uuid, p_new_role text default null)
returns public.organization_members
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member public.organization_members;
  v_actor  text;
begin
  select * into v_member from public.organization_members where id = p_member;
  if not found then
    raise exception 'Member not found' using errcode = 'P0002';
  end if;

  v_actor := private.role_of(v_member.organization_id);
  if v_actor is null then
    -- Not a member of that org: indistinguishable from "doesn't exist".
    raise exception 'Member not found' using errcode = 'P0002';
  end if;
  if v_member.user_id = (select auth.uid()) then
    raise exception 'You cannot change your own membership' using errcode = '42501';
  end if;
  if not private.can_manage_role(v_actor, v_member.role)
     or (p_new_role is not null and not private.can_manage_role(v_actor, p_new_role)) then
    raise exception 'Your role cannot manage this member' using errcode = '42501';
  end if;
  return v_member;
end;
$$;

revoke execute on function private.managed_member(uuid, text) from public;

-- -----------------------------------------------------------------------------
-- create_invitation
-- -----------------------------------------------------------------------------
create function public.create_invitation(p_organization_id uuid, p_role text, p_label text default null)
returns table (invitation_id uuid, token text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor text := private.role_of(p_organization_id);
  v_label text := nullif(btrim(coalesce(p_label, '')), '');
  v_token text;
  v_row   public.organization_invitations;
begin
  if (select auth.uid()) is null then
    raise exception 'You must be signed in' using errcode = '42501';
  end if;
  if v_actor is null or not private.can_manage_role(v_actor, p_role) then
    raise exception 'Your role cannot invite this role' using errcode = '42501';
  end if;
  if v_label is not null and char_length(v_label) > 80 then
    raise exception 'Label must be at most 80 characters' using errcode = '22023';
  end if;
  if (select count(*) from public.organization_invitations i
      where i.organization_id = p_organization_id
        and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()) >= 50 then
    raise exception 'Too many open invitations. Revoke some first.' using errcode = '54000';
  end if;

  -- 64 hex characters from two random UUIDs (244 random bits).
  v_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');

  insert into public.organization_invitations (organization_id, role, label, token_hash, created_by)
  values (p_organization_id, p_role, v_label, private.hash_token(v_token), (select auth.uid()))
  returning * into v_row;

  perform private.write_audit(p_organization_id, 'invitation.created', 'invitation', v_row.id,
                              jsonb_build_object('role', p_role));

  invitation_id := v_row.id;
  token := v_token;
  expires_at := v_row.expires_at;
  return next;
end;
$$;

-- -----------------------------------------------------------------------------
-- invitation_preview / accept_invitation
-- -----------------------------------------------------------------------------
create function public.invitation_preview(p_token text)
returns table (organization_name text, role text, status text)
language sql
stable
security definer
set search_path = ''
as $$
  select o.name, i.role,
         case
           when i.revoked_at is not null then 'revoked'
           when i.accepted_at is not null then 'used'
           when i.expires_at <= now() then 'expired'
           else 'valid'
         end
  from public.organization_invitations i
  join public.organizations o on o.id = i.organization_id
  where (select auth.uid()) is not null
    and i.token_hash = private.hash_token(p_token);
$$;

create function public.accept_invitation(p_token text)
returns table (organization_id uuid, slug text, role text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_inv public.organization_invitations;
begin
  if v_uid is null then
    raise exception 'You must be signed in' using errcode = '42501';
  end if;

  select * into v_inv from public.organization_invitations
  where token_hash = private.hash_token(p_token)
  for update;

  if not found or v_inv.revoked_at is not null or v_inv.accepted_at is not null
     or v_inv.expires_at <= now() then
    raise exception 'This invite link is invalid, used or expired' using errcode = 'P0002';
  end if;

  if exists (select 1 from public.organization_members m
             where m.organization_id = v_inv.organization_id and m.user_id = v_uid) then
    raise exception 'You are already a member of this business' using errcode = '23505';
  end if;

  insert into public.organization_members (organization_id, user_id, role, invited_by)
  values (v_inv.organization_id, v_uid, v_inv.role, v_inv.created_by);

  update public.organization_invitations
     set accepted_by = v_uid, accepted_at = now()
   where id = v_inv.id;

  perform private.write_audit(v_inv.organization_id, 'member.joined', 'invitation', v_inv.id,
                              jsonb_build_object('role', v_inv.role));

  return query
    select o.id, o.slug, v_inv.role from public.organizations o where o.id = v_inv.organization_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- revoke_invitation
-- -----------------------------------------------------------------------------
create function public.revoke_invitation(p_invitation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inv   public.organization_invitations;
  v_actor text;
begin
  select * into v_inv from public.organization_invitations where id = p_invitation_id for update;
  v_actor := case when found then private.role_of(v_inv.organization_id) end;
  if v_actor is null or not private.can_manage_role(v_actor, v_inv.role) then
    raise exception 'Invitation not found' using errcode = 'P0002';
  end if;
  if v_inv.accepted_at is not null or v_inv.revoked_at is not null then
    raise exception 'This invitation is already closed' using errcode = '22023';
  end if;

  update public.organization_invitations
     set revoked_at = now(), revoked_by = (select auth.uid())
   where id = v_inv.id;

  perform private.write_audit(v_inv.organization_id, 'invitation.revoked', 'invitation', v_inv.id,
                              jsonb_build_object('role', v_inv.role));
end;
$$;

-- -----------------------------------------------------------------------------
-- Member management
-- -----------------------------------------------------------------------------
create function public.change_member_role(p_member_id uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member public.organization_members := private.managed_member(p_member_id, p_role);
begin
  if v_member.role = p_role then
    return;
  end if;
  update public.organization_members set role = p_role where id = v_member.id;
  perform private.write_audit(v_member.organization_id, 'member.role_changed', 'member', v_member.id,
                              jsonb_build_object('from', v_member.role, 'to', p_role));
end;
$$;

create function public.set_member_status(p_member_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member public.organization_members := private.managed_member(p_member_id);
begin
  if p_status not in ('active', 'suspended') then
    raise exception 'Status must be active or suspended' using errcode = '22023';
  end if;
  if v_member.status = p_status then
    return;
  end if;
  update public.organization_members set status = p_status where id = v_member.id;
  perform private.write_audit(v_member.organization_id,
                              case p_status when 'suspended' then 'member.suspended' else 'member.reactivated' end,
                              'member', v_member.id, jsonb_build_object('role', v_member.role));
end;
$$;

create function public.remove_member(p_member_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member public.organization_members := private.managed_member(p_member_id);
begin
  delete from public.organization_members where id = v_member.id;
  perform private.write_audit(v_member.organization_id, 'member.removed', 'member', v_member.id,
                              jsonb_build_object('role', v_member.role));
end;
$$;

-- SECURITY INVOKER: returns only what the caller's RLS already allows
-- (managers see the roster and profiles; others see only themselves).
create function public.list_members(p_organization_id uuid)
returns table (
  member_id  uuid,
  user_id    uuid,
  full_name  text,
  phone      text,
  role       text,
  status     text,
  joined_at  timestamptz,
  is_me      boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  select m.id, m.user_id, coalesce(p.full_name, ''), p.phone, m.role, m.status, m.created_at,
         m.user_id = (select auth.uid())
  from public.organization_members m
  left join public.profiles p on p.id = m.user_id
  where m.organization_id = p_organization_id
  order by array_position(array['owner','admin','fleet_manager','accountant','operator'], m.role),
           p.full_name nulls last, m.created_at;
$$;

-- -----------------------------------------------------------------------------
-- Grants
-- -----------------------------------------------------------------------------
revoke execute on function public.create_invitation(uuid, text, text) from public, anon;
revoke execute on function public.invitation_preview(text) from public, anon;
revoke execute on function public.accept_invitation(text) from public, anon;
revoke execute on function public.revoke_invitation(uuid) from public, anon;
revoke execute on function public.change_member_role(uuid, text) from public, anon;
revoke execute on function public.set_member_status(uuid, text) from public, anon;
revoke execute on function public.remove_member(uuid) from public, anon;
revoke execute on function public.list_members(uuid) from public, anon;

grant execute on function public.create_invitation(uuid, text, text) to authenticated;
grant execute on function public.invitation_preview(text) to authenticated;
grant execute on function public.accept_invitation(text) to authenticated;
grant execute on function public.revoke_invitation(uuid) to authenticated;
grant execute on function public.change_member_role(uuid, text) to authenticated;
grant execute on function public.set_member_status(uuid, text) to authenticated;
grant execute on function public.remove_member(uuid) to authenticated;
grant execute on function public.list_members(uuid) to authenticated;
