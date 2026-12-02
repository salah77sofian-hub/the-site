
create type public.app_role as enum ('student','teacher','admin');
create type public.account_status as enum ('pending','approved','rejected','suspended');
create type public.verification_status as enum ('discovered','imported','needs_review','verified','published','outdated','unavailable');

-- Profiles (public-facing info only; no DOB, no roles)
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  first_name text not null,
  last_name text not null,
  level text not null default '1AS',
  class_name text not null default '1S5',
  subject text,
  status public.account_status not null default 'pending',
  preferred_locale text not null default 'ar' check (preferred_locale in ('ar','en','fr')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role public.app_role not null,
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.user_roles where user_id = _user_id and role = _role) $$;

create or replace function public.is_approved(_user_id uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.profiles where id = _user_id and status = 'approved') $$;

create policy "own profile read" on public.profiles for select to authenticated using (id = auth.uid());
create policy "admin profile read" on public.profiles for select to authenticated using (public.has_role(auth.uid(),'admin'));
create policy "own roles read" on public.user_roles for select to authenticated using (user_id = auth.uid());
create policy "admin roles read" on public.user_roles for select to authenticated using (public.has_role(auth.uid(),'admin'));

-- Private details: DOB admin-only
create table public.private_details (
  user_id uuid primary key,
  date_of_birth date not null,
  created_at timestamptz not null default now()
);
grant select on public.private_details to authenticated;
grant all on public.private_details to service_role;
alter table public.private_details enable row level security;
create policy "admin dob read" on public.private_details for select to authenticated using (public.has_role(auth.uid(),'admin'));

-- Registration requests
create table public.registration_requests (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  user_id uuid not null unique,
  email text not null,
  requested_role public.app_role not null check (requested_role in ('student','teacher')),
  first_name text not null,
  last_name text not null,
  level text not null,
  class_name text not null,
  subject text,
  verification_info text,
  status public.account_status not null default 'pending' check (status in ('pending','approved','rejected')),
  admin_note text,
  decided_by uuid,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index registration_requests_email_idx on public.registration_requests (lower(email));
grant select on public.registration_requests to authenticated;
grant all on public.registration_requests to service_role;
alter table public.registration_requests enable row level security;
create policy "own request read" on public.registration_requests for select to authenticated using (user_id = auth.uid());
create policy "admin request read" on public.registration_requests for select to authenticated using (public.has_role(auth.uid(),'admin'));

-- Rate limiting (server only)
create table public.registration_attempts (
  id bigint generated always as identity primary key,
  ip_hash text not null,
  created_at timestamptz not null default now()
);
create index on public.registration_attempts (ip_hash, created_at);
grant all on public.registration_attempts to service_role;
alter table public.registration_attempts enable row level security;

-- Audit log
create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  action text not null,
  target_type text not null,
  target_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
grant select on public.audit_log to authenticated;
grant all on public.audit_log to service_role;
alter table public.audit_log enable row level security;
create policy "admin audit read" on public.audit_log for select to authenticated using (public.has_role(auth.uid(),'admin'));

-- Site settings (singleton)
create table public.site_settings (
  id int primary key default 1 check (id = 1),
  academic_year text not null default '2026-2027',
  default_level text not null default '1AS',
  default_class text not null default '1S5',
  enabled_locales text[] not null default array['ar','en','fr'],
  registration_open boolean not null default true,
  moderation_required boolean not null default true,
  rejected_retention_days int not null default 90 check (rejected_retention_days between 1 and 3650),
  updated_at timestamptz not null default now()
);
insert into public.site_settings (id) values (1);
grant select on public.site_settings to anon, authenticated;
grant all on public.site_settings to service_role;
alter table public.site_settings enable row level security;
create policy "settings public read" on public.site_settings for select to anon, authenticated using (true);

-- Curriculum data (editable, starts empty)
create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name_ar text not null,
  name_en text not null,
  name_fr text not null,
  level text not null default '1AS',
  active boolean not null default true,
  created_at timestamptz not null default now()
);
grant select on public.subjects to authenticated;
grant all on public.subjects to service_role;
alter table public.subjects enable row level security;
create policy "approved read subjects" on public.subjects for select to authenticated using (public.is_approved(auth.uid()) or public.has_role(auth.uid(),'admin'));

create table public.resources (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  subject_id uuid references public.subjects(id) on delete set null,
  level text not null default '1AS',
  class_name text,
  academic_year text not null,
  original_language text not null check (original_language in ('ar','fr','en')),
  source_institution text,
  source_url text,
  retrieval_date date,
  license_status text not null default 'unknown',
  verification_status public.verification_status not null default 'discovered',
  reviewer_id uuid,
  last_checked_at date,
  created_by uuid,
  created_at timestamptz not null default now()
);
grant select on public.resources to authenticated;
grant all on public.resources to service_role;
alter table public.resources enable row level security;
create policy "approved read published resources" on public.resources for select to authenticated
  using ((public.is_approved(auth.uid()) and verification_status in ('verified','published')) or public.has_role(auth.uid(),'admin'));

-- Deletion requests
create table public.deletion_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  reason text check (char_length(reason) <= 1000),
  status text not null default 'open' check (status in ('open','handled')),
  created_at timestamptz not null default now(),
  handled_at timestamptz
);
create unique index deletion_one_open on public.deletion_requests (user_id) where status = 'open';
grant select, insert on public.deletion_requests to authenticated;
grant all on public.deletion_requests to service_role;
alter table public.deletion_requests enable row level security;
create policy "own deletion read" on public.deletion_requests for select to authenticated using (user_id = auth.uid());
create policy "own deletion insert" on public.deletion_requests for insert to authenticated with check (user_id = auth.uid() and status = 'open');
create policy "admin deletion read" on public.deletion_requests for select to authenticated using (public.has_role(auth.uid(),'admin'));

-- ===== RPCs (all enforce admin server-side) =====
create or replace function public.require_admin() returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(),'admin') then raise exception 'forbidden' using errcode = '42501'; end if;
end $$;

create or replace function public.admin_decide_request(_request_id uuid, _decision text, _note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare r public.registration_requests%rowtype;
begin
  perform public.require_admin();
  if _decision not in ('approved','rejected') then raise exception 'invalid decision'; end if;
  select * into r from public.registration_requests where id = _request_id for update;
  if not found then raise exception 'not found'; end if;
  if r.status <> 'pending' then raise exception 'request already decided'; end if;
  update public.registration_requests set status = _decision::public.account_status,
    admin_note = nullif(left(coalesce(_note,''),1000),''), decided_by = auth.uid(), decided_at = now()
    where id = _request_id;
  update public.profiles set status = _decision::public.account_status, updated_at = now() where id = r.user_id;
  if _decision = 'approved' then
    insert into public.user_roles (user_id, role) values (r.user_id, r.requested_role) on conflict do nothing;
  end if;
  insert into public.audit_log (actor_id, action, target_type, target_id, details)
    values (auth.uid(), 'request.' || _decision, 'registration_request', r.reference,
      jsonb_build_object('user_id', r.user_id, 'role', r.requested_role, 'note', _note));
end $$;

create or replace function public.admin_set_user_status(_user_id uuid, _status text)
returns void language plpgsql security definer set search_path = public as $$
declare cur public.account_status;
begin
  perform public.require_admin();
  if _user_id = auth.uid() then raise exception 'cannot change own status'; end if;
  select status into cur from public.profiles where id = _user_id for update;
  if not found then raise exception 'not found'; end if;
  if _status = 'suspended' and cur <> 'approved' then raise exception 'only approved users can be suspended'; end if;
  if _status = 'approved' and cur <> 'suspended' then raise exception 'only suspended users can be reactivated'; end if;
  if _status not in ('suspended','approved') then raise exception 'invalid status'; end if;
  update public.profiles set status = _status::public.account_status, updated_at = now() where id = _user_id;
  insert into public.audit_log (actor_id, action, target_type, target_id)
    values (auth.uid(), case when _status = 'suspended' then 'user.suspend' else 'user.reactivate' end, 'user', _user_id::text);
end $$;

create or replace function public.admin_update_settings(_academic_year text, _default_class text, _enabled_locales text[],
  _registration_open boolean, _moderation_required boolean, _retention_days int)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  if _academic_year !~ '^\d{4}-\d{4}$' then raise exception 'invalid academic year'; end if;
  if not ('ar' = any(_enabled_locales)) or not (_enabled_locales <@ array['ar','en','fr']) then raise exception 'invalid locales'; end if;
  if char_length(_default_class) not between 1 and 20 then raise exception 'invalid class'; end if;
  update public.site_settings set academic_year=_academic_year, default_class=_default_class, enabled_locales=_enabled_locales,
    registration_open=_registration_open, moderation_required=_moderation_required, rejected_retention_days=_retention_days, updated_at=now() where id=1;
  insert into public.audit_log (actor_id, action, target_type, target_id, details)
    values (auth.uid(),'settings.update','site_settings','1', jsonb_build_object('academic_year',_academic_year,'registration_open',_registration_open));
end $$;

create or replace function public.admin_purge_rejected()
returns int language plpgsql security definer set search_path = public as $$
declare days int; n int;
begin
  perform public.require_admin();
  select rejected_retention_days into days from public.site_settings where id=1;
  with del as (delete from public.registration_requests where status='rejected' and decided_at < now() - make_interval(days => days) returning user_id)
  select count(*) into n from del;
  delete from public.private_details pd where not exists (select 1 from public.registration_requests rr where rr.user_id = pd.user_id)
    and exists (select 1 from public.profiles p where p.id = pd.user_id and p.status='rejected');
  insert into public.audit_log (actor_id, action, target_type, details) values (auth.uid(),'retention.purge','registration_request', jsonb_build_object('deleted',n));
  return n;
end $$;

create or replace function public.admin_handle_deletion(_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  update public.deletion_requests set status='handled', handled_at=now() where id=_id and status='open';
  if not found then raise exception 'not found or already handled'; end if;
  insert into public.audit_log (actor_id, action, target_type, target_id) values (auth.uid(),'deletion.handled','deletion_request',_id::text);
end $$;

create or replace function public.admin_add_subject(_code text, _ar text, _en text, _fr text, _level text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  if char_length(trim(_code)) not between 1 and 30 or char_length(trim(_ar)) = 0 or char_length(trim(_en)) = 0 or char_length(trim(_fr)) = 0 then
    raise exception 'invalid subject'; end if;
  insert into public.subjects (code,name_ar,name_en,name_fr,level) values (upper(trim(_code)),trim(_ar),trim(_en),trim(_fr),coalesce(nullif(trim(_level),''),'1AS'));
  insert into public.audit_log (actor_id, action, target_type, target_id) values (auth.uid(),'subject.create','subject',upper(trim(_code)));
end $$;

create or replace function public.admin_toggle_subject(_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  update public.subjects set active = not active where id=_id;
  insert into public.audit_log (actor_id, action, target_type, target_id) values (auth.uid(),'subject.toggle','subject',_id::text);
end $$;

create or replace function public.admin_add_resource(_title text, _subject_id uuid, _level text, _class text, _year text, _lang text,
  _institution text, _url text, _retrieval date, _license text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  if char_length(trim(_title)) not between 2 and 300 then raise exception 'invalid title'; end if;
  if _url is not null and _url !~ '^https://' then raise exception 'source url must be https'; end if;
  insert into public.resources (title,subject_id,level,class_name,academic_year,original_language,source_institution,source_url,retrieval_date,license_status,verification_status,created_by)
  values (trim(_title),_subject_id,_level,nullif(_class,''),_year,_lang,nullif(_institution,''),nullif(_url,''),_retrieval,coalesce(nullif(_license,''),'unknown'),
    case when _url is null then 'discovered' else 'imported' end, auth.uid());
  insert into public.audit_log (actor_id, action, target_type, details) values (auth.uid(),'resource.create','resource', jsonb_build_object('title',_title));
end $$;

create or replace function public.admin_set_resource_status(_id uuid, _status text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  update public.resources set verification_status=_status::public.verification_status, reviewer_id=auth.uid(), last_checked_at=current_date where id=_id;
  if not found then raise exception 'not found'; end if;
  insert into public.audit_log (actor_id, action, target_type, target_id, details) values (auth.uid(),'resource.status','resource',_id::text, jsonb_build_object('status',_status));
end $$;

create or replace function public.admin_overview()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_admin();
  return jsonb_build_object(
    'students', (select count(*) from public.profiles p join public.user_roles r on r.user_id=p.id and r.role='student' where p.status='approved'),
    'teachers', (select count(*) from public.profiles p join public.user_roles r on r.user_id=p.id and r.role='teacher' where p.status='approved'),
    'pending', (select count(*) from public.registration_requests where status='pending'),
    'published', (select count(*) from public.resources where verification_status='published'),
    'awaiting', (select count(*) from public.resources where verification_status in ('discovered','imported','needs_review')),
    'deletions', (select count(*) from public.deletion_requests where status='open')
  );
end $$;

create or replace function public.set_my_locale(_locale text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if _locale not in ('ar','en','fr') then raise exception 'invalid locale'; end if;
  update public.profiles set preferred_locale=_locale, updated_at=now() where id=auth.uid();
end $$;

-- Admin bootstrap: callable ONLY by the database owner/service role (one-time SQL step).
create or replace function public.bootstrap_admin(_email text)
returns text language plpgsql security definer set search_path = public, auth as $$
declare uid uuid; confirmed timestamptz;
begin
  if exists (select 1 from public.user_roles where role='admin') then raise exception 'an admin already exists'; end if;
  select id, email_confirmed_at into uid, confirmed from auth.users where lower(email)=lower(_email);
  if uid is null then raise exception 'no account with that email'; end if;
  if confirmed is null then raise exception 'email not verified yet'; end if;
  insert into public.user_roles (user_id, role) values (uid,'admin') on conflict do nothing;
  update public.profiles set status='approved' where id=uid;
  update public.registration_requests set status='approved', decided_at=now(), admin_note='bootstrap admin' where user_id=uid and status='pending';
  insert into public.audit_log (actor_id, action, target_type, target_id) values (uid,'admin.bootstrap','user',uid::text);
  return 'admin granted to ' || uid::text;
end $$;

revoke execute on function public.bootstrap_admin(text) from public, anon, authenticated;
revoke execute on all functions in schema public from anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated;
