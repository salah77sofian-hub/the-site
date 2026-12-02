-- 0004: security fixes, real account deletion, role management, reports, study notes.
-- Apply AFTER 0000-0003. Safe to read top to bottom; each block is independent.

-- ============================================================
-- 2. Consent record for the privacy notice
-- ============================================================
alter table public.registration_requests
  add column if not exists privacy_accepted_at timestamptz not null default now(),
  add column if not exists privacy_version text not null default '2026-12';

-- ============================================================
-- 3. Real account erasure (deletion requests, rejected purge, admin delete)
-- ============================================================
create or replace function public.erase_user_data(_uid uuid)
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  delete from public.reports where reporter_id = _uid;
  delete from public.group_messages where user_id = _uid;
  delete from public.study_groups where owner_id = _uid;
  delete from public.group_members where user_id = _uid;
  delete from public.study_conversations where user_id = _uid;
  delete from public.ai_requests where user_id = _uid;
  delete from public.private_details where user_id = _uid;
  delete from public.registration_requests where user_id = _uid;
  delete from public.deletion_requests where user_id = _uid;
  delete from public.profiles where id = _uid;
  delete from auth.users where id = _uid;
end $$;
revoke all on function public.erase_user_data(uuid) from public, anon, authenticated;

create or replace function public.admin_handle_deletion(_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid;
begin
  perform public.require_admin();
  select user_id into uid from public.deletion_requests where id = _id and status = 'open' for update;
  if uid is null then raise exception 'not found or already handled'; end if;
  if uid = auth.uid() then raise exception 'cannot delete own account here'; end if;
  if exists (select 1 from public.user_roles where user_id = uid and role = 'admin') then
    raise exception 'cannot delete an administrator';
  end if;
  insert into public.audit_log (actor_id, action, target_type, target_id)
    values (auth.uid(), 'deletion.erased', 'user', uid::text);
  perform public.erase_user_data(uid);
end $$;
revoke all on function public.admin_handle_deletion(uuid) from public, anon;
grant execute on function public.admin_handle_deletion(uuid) to authenticated;

create or replace function public.admin_delete_user(_user_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  if _user_id = auth.uid() then raise exception 'cannot delete yourself'; end if;
  if exists (select 1 from public.user_roles where user_id = _user_id and role = 'admin') then
    raise exception 'cannot delete an administrator';
  end if;
  insert into public.audit_log (actor_id, action, target_type, target_id)
    values (auth.uid(), 'user.delete', 'user', _user_id::text);
  perform public.erase_user_data(_user_id);
end $$;
revoke all on function public.admin_delete_user(uuid) from public, anon;
grant execute on function public.admin_delete_user(uuid) to authenticated;

create or replace function public.admin_purge_rejected()
returns int language plpgsql security definer set search_path = public as $$
declare days int; n int := 0; r record;
begin
  perform public.require_admin();
  select rejected_retention_days into days from public.site_settings where id = 1;
  for r in
    select user_id from public.registration_requests
    where status = 'rejected' and decided_at < now() - make_interval(days => days)
  loop
    perform public.erase_user_data(r.user_id);
    n := n + 1;
  end loop;
  insert into public.audit_log (actor_id, action, target_type, details)
    values (auth.uid(), 'retention.purge', 'registration_request', jsonb_build_object('deleted', n));
  return n;
end $$;
revoke all on function public.admin_purge_rejected() from public, anon;
grant execute on function public.admin_purge_rejected() to authenticated;

-- ============================================================
-- 4. Role management (promote / demote); an admin cannot change their own role
-- ============================================================
create or replace function public.admin_set_role(_user_id uuid, _role public.app_role, _grant boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  if _user_id = auth.uid() then raise exception 'cannot change own role'; end if;
  if not exists (select 1 from public.profiles where id = _user_id and status = 'approved') then
    raise exception 'user must be approved';
  end if;
  if _grant then
    insert into public.user_roles (user_id, role) values (_user_id, _role) on conflict do nothing;
  else
    delete from public.user_roles where user_id = _user_id and role = _role;
  end if;
  insert into public.audit_log (actor_id, action, target_type, target_id, details)
    values (auth.uid(), case when _grant then 'role.grant' else 'role.revoke' end, 'user', _user_id::text,
            jsonb_build_object('role', _role));
end $$;
revoke all on function public.admin_set_role(uuid, public.app_role, boolean) from public, anon;
grant execute on function public.admin_set_role(uuid, public.app_role, boolean) to authenticated;

-- ============================================================
-- 5. Resource moderation actions (approve / reject / request correction / hide / remove)
-- ============================================================
create or replace function public.admin_set_moderation(_id uuid, _status text, _note text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  if _status not in ('pending','approved','rejected','correction_requested','hidden','removed') then
    raise exception 'invalid status';
  end if;
  update public.resources set moderation_status = _status where id = _id;
  if not found then raise exception 'not found'; end if;
  insert into public.audit_log (actor_id, action, target_type, target_id, details)
    values (auth.uid(), 'resource.moderation', 'resource', _id::text,
            jsonb_build_object('status', _status, 'note', left(coalesce(_note, ''), 500)));
end $$;
revoke all on function public.admin_set_moderation(uuid, text, text) from public, anon;
grant execute on function public.admin_set_moderation(uuid, text, text) to authenticated;

-- ============================================================
-- 6. Group messages: hidden flag + reports
-- ============================================================
alter table public.group_messages add column if not exists hidden boolean not null default false;
drop policy if exists message_read on public.group_messages;
create policy message_read on public.group_messages for select to authenticated
  using (public.is_group_member(group_id) and not hidden);
create policy message_admin_read on public.group_messages for select to authenticated
  using (public.has_role(auth.uid(), 'admin'));

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null,
  target_type text not null check (target_type in ('group_message')),
  target_id uuid not null,
  reason text not null check (char_length(reason) between 3 and 500),
  status text not null default 'open' check (status in ('open','dismissed','actioned')),
  created_at timestamptz not null default now()
);
create unique index if not exists reports_one_per_user on public.reports (reporter_id, target_type, target_id);
grant select on public.reports to authenticated;
grant all on public.reports to service_role;
alter table public.reports enable row level security;
create policy reports_admin_read on public.reports for select to authenticated
  using (public.has_role(auth.uid(), 'admin'));
create policy reports_own_read on public.reports for select to authenticated
  using (reporter_id = auth.uid());

create or replace function public.report_group_message(_message uuid, _reason text)
returns void language plpgsql security definer set search_path = public as $$
declare gid uuid;
begin
  if not public.is_approved(auth.uid()) then raise exception 'forbidden'; end if;
  select group_id into gid from public.group_messages where id = _message;
  if gid is null or not public.is_group_member(gid) then raise exception 'forbidden'; end if;
  if char_length(trim(_reason)) < 3 or char_length(_reason) > 500 then raise exception 'invalid reason'; end if;
  insert into public.reports (reporter_id, target_type, target_id, reason)
    values (auth.uid(), 'group_message', _message, trim(_reason))
    on conflict do nothing;
end $$;
revoke all on function public.report_group_message(uuid, text) from public, anon;
grant execute on function public.report_group_message(uuid, text) to authenticated;

create or replace function public.admin_resolve_report(_id uuid, _action text)
returns void language plpgsql security definer set search_path = public as $$
declare r public.reports%rowtype;
begin
  perform public.require_admin();
  if _action not in ('dismiss','hide') then raise exception 'invalid action'; end if;
  select * into r from public.reports where id = _id and status = 'open' for update;
  if not found then raise exception 'not found or already resolved'; end if;
  if _action = 'hide' then
    update public.group_messages set hidden = true where id = r.target_id;
    update public.reports set status = 'actioned' where target_type = r.target_type and target_id = r.target_id and status = 'open';
  else
    update public.reports set status = 'dismissed' where id = _id;
  end if;
  insert into public.audit_log (actor_id, action, target_type, target_id, details)
    values (auth.uid(), 'report.' || _action, 'report', _id::text, jsonb_build_object('target', r.target_id));
end $$;
revoke all on function public.admin_resolve_report(uuid, text) from public, anon;
grant execute on function public.admin_resolve_report(uuid, text) to authenticated;

-- ============================================================
-- 7. Study notes (lessons, summaries, definitions). Always labelled by origin.
-- ============================================================
create table if not exists public.study_notes (
  id uuid primary key default gen_random_uuid(),
  subject_code text not null check (char_length(subject_code) between 2 and 30),
  unit_ar text not null check (char_length(unit_ar) between 1 and 200),
  title_ar text not null check (char_length(title_ar) between 2 and 300),
  kind text not null default 'summary' check (kind in ('summary','definitions','lesson','method')),
  body_md text not null check (char_length(body_md) between 1 and 20000),
  origin text not null default 'ai_draft' check (origin in ('ai_draft','teacher','official')),
  reviewed boolean not null default false,
  published boolean not null default false,
  author_id uuid,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  fts tsvector generated always as (
    to_tsvector('simple', coalesce(title_ar, '') || ' ' || coalesce(unit_ar, '') || ' ' || coalesce(body_md, ''))
  ) stored
);
create index if not exists study_notes_fts_idx on public.study_notes using gin (fts);
create index if not exists study_notes_subject_idx on public.study_notes (subject_code, sort_order);
grant select on public.study_notes to authenticated;
grant all on public.study_notes to service_role;
alter table public.study_notes enable row level security;
create policy notes_read_published on public.study_notes for select to authenticated
  using (public.is_approved(auth.uid()) and published);
create policy notes_read_own on public.study_notes for select to authenticated
  using (author_id = auth.uid());
create policy notes_admin_read on public.study_notes for select to authenticated
  using (public.has_role(auth.uid(), 'admin'));

-- Teachers and admins submit notes; teacher notes need admin publication.
create or replace function public.submit_note(_subject text, _unit text, _title text, _kind text, _body text)
returns uuid language plpgsql security definer set search_path = public as $$
declare nid uuid; is_admin boolean; is_teacher boolean;
begin
  if not public.is_approved(auth.uid()) then raise exception 'forbidden'; end if;
  is_admin := public.has_role(auth.uid(), 'admin');
  is_teacher := public.has_role(auth.uid(), 'teacher');
  if not (is_admin or is_teacher) then raise exception 'forbidden'; end if;
  if _kind not in ('summary','definitions','lesson','method') then raise exception 'invalid kind'; end if;
  insert into public.study_notes (subject_code, unit_ar, title_ar, kind, body_md, origin, published, author_id)
    values (upper(trim(_subject)), trim(_unit), trim(_title), _kind, _body,
            case when is_admin then 'teacher' else 'teacher' end, is_admin, auth.uid())
    returning id into nid;
  insert into public.audit_log (actor_id, action, target_type, target_id)
    values (auth.uid(), 'note.submit', 'study_note', nid::text);
  return nid;
end $$;
revoke all on function public.submit_note(text, text, text, text, text) from public, anon;
grant execute on function public.submit_note(text, text, text, text, text) to authenticated;

create or replace function public.admin_set_note_flags(_id uuid, _published boolean, _reviewed boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  update public.study_notes set published = _published, reviewed = _reviewed where id = _id;
  if not found then raise exception 'not found'; end if;
  insert into public.audit_log (actor_id, action, target_type, target_id, details)
    values (auth.uid(), 'note.flags', 'study_note', _id::text,
            jsonb_build_object('published', _published, 'reviewed', _reviewed));
end $$;
revoke all on function public.admin_set_note_flags(uuid, boolean, boolean) from public, anon;
grant execute on function public.admin_set_note_flags(uuid, boolean, boolean) to authenticated;

create or replace function public.admin_delete_note(_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  delete from public.study_notes where id = _id;
  if not found then raise exception 'not found'; end if;
  insert into public.audit_log (actor_id, action, target_type, target_id)
    values (auth.uid(), 'note.delete', 'study_note', _id::text);
end $$;
revoke all on function public.admin_delete_note(uuid) from public, anon;
grant execute on function public.admin_delete_note(uuid) to authenticated;
