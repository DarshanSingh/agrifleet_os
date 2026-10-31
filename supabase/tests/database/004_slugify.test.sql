-- pgTAP tests for migration 0003 (slug truncation fix).
begin;
create extension if not exists pgtap with schema extensions;

select plan(9);

select is(private.slugify('Maan Balers'), 'maan-balers', 'basic name');
select is(private.slugify('  Maan   & Sons, Jind!  '), 'maan-sons-jind', 'punctuation and spaces collapse');
select is(private.slugify('मान बेलर्स'), '', 'Devanagari-only name yields empty (caller falls back to org)');
select is(private.slugify(repeat('a', 39) || ' b'), repeat('a', 39), 'no trailing hyphen after truncation');
select is(char_length(private.slugify(repeat('word ', 30))) <= 40, true, 'never longer than 40');
select is(
  private.slugify(repeat('a', 39) || ' b') ~ '^[a-z0-9](?:[a-z0-9-]{1,46}[a-z0-9])$',
  true,
  'truncated slug satisfies the organizations.slug constraint'
);

insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000000a1', 'a@test.local');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
select lives_ok(
  $$ select public.create_organization(repeat('a', 39) || ' b') $$,
  'create_organization accepts a long name that used to fail'
);
select is(
  (select slug from public.organizations limit 1),
  repeat('a', 39),
  'the stored slug is the trimmed version'
);
select lives_ok(
  $$ select public.create_organization(repeat('a', 39) || ' b') $$,
  'a second org with the same long name gets a valid suffixed slug'
);
reset role;

select * from finish();
rollback;
