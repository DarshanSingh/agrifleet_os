-- =============================================================================
-- AgriFleet OS — Migration 0011: audit business-detail changes
--
-- Owners and admins could already update name, state, district and default
-- language (migration 0001 grants + RLS). This records each change in the
-- audit log: which fields changed, never their values.
-- =============================================================================

create function private.audit_organization_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  changed text[] := array[]::text[];
begin
  if new.name is distinct from old.name then changed := array_append(changed, 'name'); end if;
  if new.state_code is distinct from old.state_code then changed := array_append(changed, 'state_code'); end if;
  if new.district is distinct from old.district then changed := array_append(changed, 'district'); end if;
  if new.default_locale is distinct from old.default_locale then changed := array_append(changed, 'default_locale'); end if;
  if cardinality(changed) > 0 then
    perform private.write_audit(new.id, 'organization.updated', 'organization', new.id,
      jsonb_build_object('fields', to_jsonb(changed)));
  end if;
  return new;
end;
$$;

revoke execute on function private.audit_organization_update() from public;

create trigger organizations_audit_update
  after update on public.organizations
  for each row execute function private.audit_organization_update();
