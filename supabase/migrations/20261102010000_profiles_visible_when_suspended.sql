-- =============================================================================
-- AgriFleet OS — Migration 0005: managers can still see suspended members' names
--
-- Found by E2E: private.can_view_profile_of() required the TARGET member to be
-- active, so suspending someone blanked their name and phone on the Team page
-- and the owner could no longer tell whom to reactivate or remove.
--
-- Now: an active owner/admin/fleet manager sees profiles of everyone who has a
-- membership (active or suspended) in an organization they manage. The viewer
-- must still be active; other tenants and non-managers are unaffected.
-- =============================================================================

create or replace function private.can_view_profile_of(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_members me
    join public.organization_members them
      on them.organization_id = me.organization_id
    where me.user_id = (select auth.uid())
      and me.status = 'active'
      and me.role in ('owner', 'admin', 'fleet_manager')
      and them.user_id = target
  );
$$;

revoke execute on function private.can_view_profile_of(uuid) from public;
grant execute on function private.can_view_profile_of(uuid) to authenticated;
