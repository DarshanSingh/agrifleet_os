-- =============================================================================
-- AgriFleet OS — Migration 0009: managers can move a maintenance record to
-- another machine (fixing a wrong pick), and both machines' statuses follow.
--
-- 0008 left machine_id out of the UPDATE grant, so saving the edit form
-- (which sends every field) was refused.
-- =============================================================================

grant update (machine_id) on public.maintenance_records to authenticated;

create or replace function private.sync_machine_repair_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  m uuid;
  open_count int;
begin
  foreach m in array array_remove(
    array[new.machine_id, case when tg_op = 'UPDATE' and old.machine_id is distinct from new.machine_id
                              then old.machine_id end], null)
  loop
    select count(*) into open_count
    from public.maintenance_records
    where machine_id = m and organization_id = new.organization_id
      and status = 'open' and voided_at is null and kind in ('breakdown', 'repair');

    if open_count > 0 then
      update public.machines set status = 'in_repair'
      where id = m and organization_id = new.organization_id and status = 'active';
    else
      update public.machines set status = 'active'
      where id = m and organization_id = new.organization_id and status = 'in_repair';
    end if;
  end loop;
  return new;
end;
$$;

revoke execute on function private.sync_machine_repair_status() from public;

drop trigger maintenance_sync_machine on public.maintenance_records;
create trigger maintenance_sync_machine
  after insert or update of status, voided_at, kind, machine_id on public.maintenance_records
  for each row execute function private.sync_machine_repair_status();
