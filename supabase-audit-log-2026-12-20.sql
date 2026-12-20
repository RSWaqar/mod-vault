-- MOD VAULT automatic audit log, 2026-12-20.
-- Applied to project fwjsrquadpcajzdrllzh as migration "automatic_audit_log_2026_12_20".
-- Safe to run more than once.
--
-- Every insert, update and delete on published content and roles is written to
-- public.admin_audit_log with the signed-in user who made it. Updates store only
-- the fields that changed ("from" and "to"). Drafts and the admin security tables
-- are not logged. Only an unlocked admin can read the log (existing RLS policy).

create or replace function private.log_content_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb;
  v_new jsonb;
  v_changed jsonb := '{}'::jsonb;
  v_action text := lower(tg_op);
begin
  if tg_op in ('UPDATE', 'DELETE') then v_old := to_jsonb(old); end if;
  if tg_op in ('INSERT', 'UPDATE') then v_new := to_jsonb(new); end if;

  if tg_op = 'UPDATE' then
    select coalesce(jsonb_object_agg(e.key, jsonb_build_object('from', v_old -> e.key, 'to', e.value)), '{}'::jsonb)
      into v_changed
      from jsonb_each(v_new) as e
     where e.key <> 'updated_at'
       and (v_old -> e.key) is distinct from e.value;
    if v_changed = '{}'::jsonb then
      return new;
    end if;
    if tg_table_name = 'modpacks' and v_changed ? 'status' then
      v_action := 'status:' || (v_new ->> 'status');
    end if;
  end if;

  insert into public.admin_audit_log (actor_user_id, action, entity_type, entity_id, details)
  values (
    (select auth.uid()),
    v_action,
    tg_table_name,
    coalesce(v_new ->> 'id', v_old ->> 'id', v_new ->> 'user_id', v_old ->> 'user_id',
             v_new ->> 'setting_key', v_old ->> 'setting_key'),
    case tg_op
      when 'UPDATE' then jsonb_build_object('changed', v_changed)
      when 'INSERT' then jsonb_build_object('new', v_new)
      else jsonb_build_object('old', v_old)
    end
  );
  return coalesce(new, old);
end;
$$;

revoke all on function private.log_content_change() from public, anon, authenticated;

do $$
declare
  t text;
begin
  foreach t in array array['modpacks', 'modpack_entries', 'author_profiles', 'admin_users', 'site_pages', 'site_settings']
  loop
    execute format('drop trigger if exists %I on public.%I', t || '_audit_log', t);
    execute format(
      'create trigger %I after insert or update or delete on public.%I for each row execute function private.log_content_change()',
      t || '_audit_log', t);
  end loop;
end;
$$;
