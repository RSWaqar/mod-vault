-- MOD VAULT admin unlock duration choices.
-- Allowed durations are validated in the database, not only in the browser.
create or replace function public.unlock_mod_vault_admin_for_duration(
  p_password text,
  p_duration_minutes integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hash text;
  v_attempts integer;
  v_locked timestamptz;
  v_user uuid;
begin
  v_user := (select auth.uid());

  if v_user is null or not public.is_mod_vault_admin() then
    raise exception 'Admin account required';
  end if;

  if p_duration_minutes not in (10, 30, 60, 360) then
    raise exception 'Invalid admin unlock duration';
  end if;

  select failed_attempts, locked_until
    into v_attempts, v_locked
    from public.admin_security_attempts
    where user_id = v_user;

  if v_locked is not null and v_locked > now() then
    return false;
  end if;

  select password_hash into v_hash
    from public.admin_security_settings
    where id = true;

  if v_hash is null then
    raise exception 'Admin security password is not configured';
  end if;

  if p_password is not null and extensions.crypt(p_password, v_hash) = v_hash then
    insert into public.admin_security_sessions(user_id, unlocked_until, updated_at)
    values (v_user, now() + make_interval(mins => p_duration_minutes), now())
    on conflict (user_id) do update
      set unlocked_until = excluded.unlocked_until,
          updated_at = now();

    insert into public.admin_security_attempts(user_id, failed_attempts, locked_until, updated_at)
    values (v_user, 0, null, now())
    on conflict (user_id) do update
      set failed_attempts = 0,
          locked_until = null,
          updated_at = now();

    return true;
  end if;

  insert into public.admin_security_attempts(user_id, failed_attempts, locked_until, updated_at)
  values (v_user, 1, null, now())
  on conflict (user_id) do update
    set failed_attempts = case
      when public.admin_security_attempts.locked_until is not null
       and public.admin_security_attempts.locked_until <= now()
      then 1
      else public.admin_security_attempts.failed_attempts + 1
    end,
    locked_until = case
      when (case
        when public.admin_security_attempts.locked_until is not null
         and public.admin_security_attempts.locked_until <= now()
        then 1
        else public.admin_security_attempts.failed_attempts + 1
      end) >= 5
      then now() + interval '15 minutes'
      else null
    end,
    updated_at = now();

  return false;
end;
$$;

revoke all on function public.unlock_mod_vault_admin_for_duration(text, integer) from public;
grant execute on function public.unlock_mod_vault_admin_for_duration(text, integer) to authenticated;
