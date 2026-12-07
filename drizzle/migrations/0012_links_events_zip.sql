-- 0012: chat accepts ZIP, best-teacher links per subject, exam calendar.
update storage.buckets set file_size_limit = 10485760,
  allowed_mime_types = array['application/pdf','image/png','image/jpeg','image/webp','application/zip','application/x-zip-compressed']
where id = 'chat-files';

create table if not exists public.subject_links (
  id uuid primary key default gen_random_uuid(),
  subject_code text not null check (char_length(subject_code) between 2 and 30),
  title text not null check (char_length(title) between 2 and 120),
  url text not null check (url ~* '^https://[^ ]{4,500}$'),
  kind text not null default 'website' check (kind in ('youtube','telegram','website','facebook')),
  description text check (description is null or char_length(description) <= 300),
  created_at timestamptz not null default now()
);
create index if not exists subject_links_subject_idx on public.subject_links (subject_code, created_at desc);
alter table public.subject_links enable row level security;
grant select on public.subject_links to authenticated;
grant all on public.subject_links to service_role;
create policy links_read on public.subject_links for select to authenticated using (public.is_approved(auth.uid()));

create or replace function public.admin_add_link(_subject text, _title text, _url text, _kind text, _desc text)
returns uuid language plpgsql security definer set search_path = public as $$
declare nid uuid;
begin
  perform public.require_admin();
  insert into public.subject_links (subject_code, title, url, kind, description)
    values (_subject, btrim(_title), btrim(_url), coalesce(nullif(_kind,''),'website'), nullif(btrim(coalesce(_desc,'')),'')) returning id into nid;
  insert into public.audit_log (actor_id, action, target_type, target_id, details)
    values (auth.uid(), 'link.add', 'subject_link', nid::text, jsonb_build_object('subject', _subject));
  return nid;
end $$;
create or replace function public.admin_delete_link(_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  delete from public.subject_links where id = _id;
  insert into public.audit_log (actor_id, action, target_type, target_id, details)
    values (auth.uid(), 'link.delete', 'subject_link', _id::text, '{}'::jsonb);
end $$;
revoke all on function public.admin_add_link(text,text,text,text,text), public.admin_delete_link(uuid) from public, anon;
grant execute on function public.admin_add_link(text,text,text,text,text), public.admin_delete_link(uuid) to authenticated;

create table if not exists public.exam_events (
  id uuid primary key default gen_random_uuid(),
  subject_code text check (subject_code is null or char_length(subject_code) between 2 and 30),
  title text not null check (char_length(title) between 2 and 120),
  kind text not null default 'exam' check (kind in ('exam','homework','test')),
  event_date date not null,
  created_at timestamptz not null default now()
);
create index if not exists exam_events_date_idx on public.exam_events (event_date);
alter table public.exam_events enable row level security;
grant select on public.exam_events to authenticated;
grant all on public.exam_events to service_role;
create policy events_read on public.exam_events for select to authenticated using (public.is_approved(auth.uid()));

create or replace function public.admin_add_event(_subject text, _title text, _kind text, _date date)
returns uuid language plpgsql security definer set search_path = public as $$
declare nid uuid;
begin
  perform public.require_admin();
  insert into public.exam_events (subject_code, title, kind, event_date)
    values (nullif(_subject,''), btrim(_title), coalesce(nullif(_kind,''),'exam'), _date) returning id into nid;
  insert into public.audit_log (actor_id, action, target_type, target_id, details)
    values (auth.uid(), 'event.add', 'exam_event', nid::text, jsonb_build_object('date', _date));
  return nid;
end $$;
create or replace function public.admin_delete_event(_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  delete from public.exam_events where id = _id;
  insert into public.audit_log (actor_id, action, target_type, target_id, details)
    values (auth.uid(), 'event.delete', 'exam_event', _id::text, '{}'::jsonb);
end $$;
revoke all on function public.admin_add_event(text,text,text,date), public.admin_delete_event(uuid) from public, anon;
grant execute on function public.admin_add_event(text,text,text,date), public.admin_delete_event(uuid) to authenticated;
