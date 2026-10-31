-- =============================================================================
-- AgriFleet OS — Migration 0003: fix slug truncation
--
-- private.slugify() cut the slug to 40 characters AFTER trimming hyphens, so a
-- long name could produce a slug ending in '-' (e.g. 39 letters + ' b' ->
-- 'aaa…a-'). That violates the organizations.slug CHECK constraint, and
-- create_organization() then failed for a perfectly valid name.
--
-- Fix: trim hyphens again after truncating. Same signature, so callers are
-- unchanged. packages/domain/src/slug.ts mirrors this function.
-- =============================================================================

create or replace function private.slugify(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select btrim(
    left(
      btrim(regexp_replace(lower(coalesce(p_text, '')), '[^a-z0-9]+', '-', 'g'), '-'),
      40
    ),
    '-'
  );
$$;

revoke execute on function private.slugify(text) from public;
