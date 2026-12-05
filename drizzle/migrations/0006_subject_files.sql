-- Subject content: term assignments and exams, lesson files, student uploads, note attachments.
alter table public.study_notes
  add column if not exists attachment_path text,
  add column if not exists attachment_name text,
  add column if not exists attachment_type text;

create table if not exists public.subject_files (
  id uuid primary key default gen_random_uuid(),
  subject_code text not null check (char_length(subject_code) between 2 and 30),
  category text not null check (category in ('fr1','ex1','fr2','ex2','fr3','ex3','lesson','homework','student')),
  title text not null check (char_length(title) between 2 and 300),
  description text check (description is null or char_length(description) <= 2000),
  file_path text not null,
  file_name text not null check (char_length(file_name) between 1 and 255),
  file_type text not null check (file_type in ('application/pdf','image/png','image/jpeg','image/webp')),
  file_size int not null check (file_size > 0 and file_size <= 10485760),
  origin text not null default 'admin' check (origin in ('admin','student')),
  status text not null default 'published' check (status in ('pending','published','rejected')),
  uploader_id uuid references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists subject_files_subject_idx on public.subject_files (subject_code, category, created_at desc);
grant select, insert on public.subject_files to authenticated;
grant all on public.subject_files to service_role;
alter table public.subject_files enable row level security;

create policy files_read_published on public.subject_files for select to authenticated
  using (public.is_approved(auth.uid()) and status = 'published');
create policy files_read_own on public.subject_files for select to authenticated
  using (uploader_id = auth.uid());
create policy files_admin_read on public.subject_files for select to authenticated
  using (public.has_role(auth.uid(), 'admin'));
-- Students add only pending files in the student category under their own folder.
create policy files_student_insert on public.subject_files for insert to authenticated
  with check (public.is_approved(auth.uid()) and origin = 'student' and status = 'pending'
    and category = 'student' and uploader_id = auth.uid()
    and file_path like 'students/' || auth.uid()::text || '/%');
create policy files_admin_insert on public.subject_files for insert to authenticated
  with check (public.has_role(auth.uid(), 'admin') and origin = 'admin' and uploader_id = auth.uid()
    and file_path like 'official/%');

create or replace function public.admin_set_file_status(_id uuid, _status text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  if _status not in ('published','rejected','pending') then raise exception 'invalid status'; end if;
  update public.subject_files set status = _status where id = _id;
  if not found then raise exception 'not found'; end if;
  insert into public.audit_log (actor_id, action, target_type, target_id, details)
    values (auth.uid(), 'file.status', 'subject_file', _id::text, jsonb_build_object('status', _status));
end $$;
revoke all on function public.admin_set_file_status(uuid, text) from public, anon;
grant execute on function public.admin_set_file_status(uuid, text) to authenticated;

create or replace function public.admin_delete_file(_id uuid)
returns text language plpgsql security definer set search_path = public as $$
declare p text;
begin
  perform public.require_admin();
  delete from public.subject_files where id = _id returning file_path into p;
  if p is null then raise exception 'not found'; end if;
  delete from storage.objects where bucket_id = 'subject-files' and name = p;
  insert into public.audit_log (actor_id, action, target_type, target_id)
    values (auth.uid(), 'file.delete', 'subject_file', _id::text);
  return p;
end $$;
revoke all on function public.admin_delete_file(uuid) from public, anon;
grant execute on function public.admin_delete_file(uuid) to authenticated;

create or replace function public.admin_save_note(_subject text, _unit text, _title text, _kind text, _body text,
  _att_path text default null, _att_name text default null, _att_type text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare nid uuid;
begin
  perform public.require_admin();
  if _kind not in ('summary','definitions','lesson','method') then raise exception 'invalid kind'; end if;
  if _att_path is not null and _att_path not like 'official/%' then raise exception 'invalid path'; end if;
  insert into public.study_notes (subject_code, unit_ar, title_ar, kind, body_md, origin, reviewed, published, author_id,
      attachment_path, attachment_name, attachment_type, sort_order)
    values (upper(trim(_subject)), trim(_unit), trim(_title), _kind, _body, 'teacher', true, true, auth.uid(),
      _att_path, _att_name, _att_type, 100)
    returning id into nid;
  insert into public.audit_log (actor_id, action, target_type, target_id)
    values (auth.uid(), 'note.save', 'study_note', nid::text);
  return nid;
end $$;
revoke all on function public.admin_save_note(text, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.admin_save_note(text, text, text, text, text, text, text, text) to authenticated;

-- Private storage bucket for uploaded PDFs and images (10 MB each).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('subject-files', 'subject-files', false, 10485760,
        array['application/pdf','image/png','image/jpeg','image/webp'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types, public = false;

create policy subject_files_read on storage.objects for select to authenticated
  using (bucket_id = 'subject-files' and (public.is_approved(auth.uid()) or public.has_role(auth.uid(), 'admin')));
create policy subject_files_admin_write on storage.objects for insert to authenticated
  with check (bucket_id = 'subject-files' and name like 'official/%' and public.has_role(auth.uid(), 'admin'));
create policy subject_files_student_write on storage.objects for insert to authenticated
  with check (bucket_id = 'subject-files' and public.is_approved(auth.uid())
    and name like 'students/' || auth.uid()::text || '/%');
create policy subject_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'subject-files' and (public.has_role(auth.uid(), 'admin')
    or name like 'students/' || auth.uid()::text || '/%'));
