-- MOD VAULT admin review workflow
-- Run this migration in Supabase SQL Editor after the admin dashboard files are deployed.

create or replace function public.admin_review_submission(
  p_submission_id uuid,
  p_status text,
  p_reviewer_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_submission public.author_submissions%rowtype;
  v_handle text;
begin
  if not public.is_mod_vault_admin() then
    raise exception 'Admin access required';
  end if;

  if p_status not in ('approved', 'rejected', 'needs_changes') then
    raise exception 'Invalid review status';
  end if;

  select *
    into v_submission
    from public.author_submissions
   where id = p_submission_id
   for update;

  if not found then
    raise exception 'Submission not found';
  end if;

  if v_submission.status in ('approved', 'rejected') then
    raise exception 'This submission has already been closed';
  end if;

  if p_status = 'approved' then
    select handle into v_handle
      from public.author_profiles
     where id = v_submission.author_id;

    insert into public.mods (
      title, author_handle, original_author, game, category, description,
      nexus_url, version, image_url, tags, requirements, published,
      author_profile_id, nexus_mod_id
    ) values (
      v_submission.title, '@' || v_handle, '@' || v_handle,
      v_submission.game, v_submission.category, v_submission.description,
      v_submission.nexus_url, v_submission.version, v_submission.image_url,
      v_submission.tags, v_submission.requirements, true,
      v_submission.author_id,
      case
        when v_submission.nexus_url ~* '/mods/[0-9]+'
        then substring(v_submission.nexus_url from '/mods/([0-9]+)')::bigint
        else null
      end
    );
  end if;

  update public.author_submissions
     set status = p_status,
         reviewer_note = p_reviewer_note,
         reviewed_by = auth.uid(),
         reviewed_at = now()
   where id = p_submission_id;

  insert into public.admin_audit_log (
    actor_user_id, action, entity_type, entity_id, details
  ) values (
    auth.uid(), p_status, 'author_submission', p_submission_id::text,
    jsonb_build_object('reviewer_note', p_reviewer_note)
  );
end;
$$;

revoke all on function public.admin_review_submission(uuid, text, text) from public;
grant execute on function public.admin_review_submission(uuid, text, text) to authenticated;
