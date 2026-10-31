-- =============================================================================
-- AgriFleet OS — Migration 0002: onboarding RPCs
--
-- public.create_organization(...)  -> creates a tenant, makes the caller its
--                                     owner, writes an audit entry. Atomic.
-- public.my_memberships()          -> the caller's active organizations + role.
--
-- The caller's identity always comes from auth.uid(). Nothing the client sends
-- can choose the owner, the creator or the role.
-- =============================================================================

-- How many organizations one user may create. Stops scripted abuse of sign-up;
-- raise it in a later migration if real customers need more.
create function private.max_orgs_per_creator()
returns integer
language sql
immutable
set search_path = ''
as $$ select 5 $$;

revoke execute on function private.max_orgs_per_creator() from public;

-- Turns a display name into a URL slug. ASCII only; returns '' when nothing
-- usable remains (e.g. a name written fully in Devanagari).
create function private.slugify(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select left(
    btrim(regexp_replace(lower(coalesce(p_text, '')), '[^a-z0-9]+', '-', 'g'), '-'),
    40
  );
$$;

revoke execute on function private.slugify(text) from public;

-- -----------------------------------------------------------------------------
-- create_organization
-- -----------------------------------------------------------------------------
create function public.create_organization(
  p_name           text,
  p_slug           text default null,
  p_state_code     text default null,
  p_district       text default null,
  p_default_locale text default 'hi'
)
returns public.organizations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid      uuid := auth.uid();
  v_name     text := btrim(coalesce(p_name, ''));
  v_slug     text := nullif(btrim(lower(coalesce(p_slug, ''))), '');
  v_state    text := nullif(btrim(upper(coalesce(p_state_code, ''))), '');
  v_district text := nullif(btrim(coalesce(p_district, '')), '');
  v_locale   text := coalesce(nullif(btrim(p_default_locale), ''), 'hi');
  v_auto     boolean := v_slug is null;
  v_base     text;
  v_org      public.organizations;
  v_attempt  integer := 0;
begin
  if v_uid is null then
    raise exception 'You must be signed in to create an organization'
      using errcode = '42501';
  end if;

  -- Validation with clear messages (table constraints remain the final guard).
  if char_length(v_name) not between 2 and 120 then
    raise exception 'Organization name must be 2 to 120 characters'
      using errcode = '22023';
  end if;
  if v_state is not null and v_state !~ '^[A-Z]{2}$' then
    raise exception 'State code must be two letters, e.g. HR or PB'
      using errcode = '22023';
  end if;
  if v_district is not null and char_length(v_district) > 80 then
    raise exception 'District must be at most 80 characters'
      using errcode = '22023';
  end if;
  if v_locale not in ('en', 'hi') then
    raise exception 'Language must be en or hi'
      using errcode = '22023';
  end if;
  if not v_auto and v_slug !~ '^[a-z0-9](?:[a-z0-9-]{1,46}[a-z0-9])$' then
    raise exception 'Web address must be 3 to 48 lowercase letters, digits or hyphens'
      using errcode = '22023';
  end if;

  -- Serialise concurrent calls by the same user so the limit can't be raced.
  perform pg_advisory_xact_lock(hashtextextended('create_organization:' || v_uid::text, 0));

  if (select count(*) from public.organizations o where o.created_by = v_uid)
       >= private.max_orgs_per_creator() then
    raise exception 'You have reached the limit of % organizations', private.max_orgs_per_creator()
      using errcode = '54000';
  end if;

  if v_auto then
    v_base := private.slugify(v_name);
    if char_length(v_base) < 3 then
      v_base := 'org';
    end if;
    v_slug := v_base;
  end if;

  loop
    begin
      insert into public.organizations (name, slug, state_code, district, default_locale, created_by)
      values (v_name, v_slug, v_state, v_district, v_locale, v_uid)
      returning * into v_org;
      exit;
    exception when unique_violation then
      if not v_auto then
        raise exception 'That web address is already taken. Try another.'
          using errcode = '23505';
      end if;
      v_attempt := v_attempt + 1;
      if v_attempt > 5 then
        raise exception 'Could not generate a unique web address. Enter one manually.'
          using errcode = '23505';
      end if;
      v_slug := left(v_base, 40) || '-' || substr(md5(random()::text || clock_timestamp()::text), 1, 6);
    end;
  end loop;

  insert into public.organization_members (organization_id, user_id, role)
  values (v_org.id, v_uid, 'owner');

  perform private.write_audit(
    v_org.id,
    'organization.created',
    'organization',
    v_org.id,
    jsonb_build_object('slug', v_org.slug, 'owner_role', 'owner')
  );

  return v_org;
end;
$$;

comment on function public.create_organization(text, text, text, text, text) is
  'Creates an organization owned by the caller. Slug is generated from the name when omitted.';

revoke execute on function public.create_organization(text, text, text, text, text) from public, anon;
grant  execute on function public.create_organization(text, text, text, text, text) to authenticated;

-- -----------------------------------------------------------------------------
-- my_memberships
-- SECURITY INVOKER: it reads through the caller's own RLS policies, so it can
-- never return more than the caller could select directly.
-- -----------------------------------------------------------------------------
create function public.my_memberships()
returns table (
  organization_id     uuid,
  organization_name   text,
  slug                text,
  role                text,
  organization_status text,
  default_locale      text,
  joined_at           timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select o.id, o.name, o.slug, m.role, o.status, o.default_locale, m.created_at
  from public.organization_members m
  join public.organizations o on o.id = m.organization_id
  where m.user_id = (select auth.uid())
    and m.status = 'active'
  order by m.created_at, o.name;
$$;

comment on function public.my_memberships() is
  'Active organizations of the signed-in user with their role. Used for the org switcher.';

revoke execute on function public.my_memberships() from public, anon;
grant  execute on function public.my_memberships() to authenticated;
