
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
ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS site_title text NOT NULL DEFAULT '1S5 HUB', ADD COLUMN IF NOT EXISTS ai_enabled boolean NOT NULL DEFAULT true, ADD COLUMN IF NOT EXISTS ai_pause_reason text, ADD COLUMN IF NOT EXISTS upload_max_mb integer NOT NULL DEFAULT 10;
CREATE TABLE public.study_groups(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, owner_id uuid NOT NULL, invite_code uuid NOT NULL DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.study_groups TO authenticated; GRANT ALL ON public.study_groups TO service_role;
ALTER TABLE public.study_groups ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.group_members(group_id uuid NOT NULL REFERENCES public.study_groups(id) ON DELETE CASCADE, user_id uuid NOT NULL, joined_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(group_id,user_id));
GRANT SELECT ON public.group_members TO authenticated; GRANT ALL ON public.group_members TO service_role;
ALTER TABLE public.group_members ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.is_group_member(_group uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT public.is_approved(auth.uid()) AND EXISTS(SELECT 1 FROM public.group_members WHERE group_id=_group AND user_id=auth.uid()); $$;
CREATE POLICY group_read ON public.study_groups FOR SELECT TO authenticated USING(public.is_group_member(id));
CREATE POLICY member_read ON public.group_members FOR SELECT TO authenticated USING(public.is_group_member(group_id));
CREATE TABLE public.group_messages(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), group_id uuid NOT NULL REFERENCES public.study_groups(id) ON DELETE CASCADE, user_id uuid NOT NULL, author_name text NOT NULL, body text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.group_messages TO authenticated; GRANT ALL ON public.group_messages TO service_role;
ALTER TABLE public.group_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY message_read ON public.group_messages FOR SELECT TO authenticated USING(public.is_group_member(group_id));
CREATE FUNCTION public.manage_study_group(_action text,_name text DEFAULT '',_group uuid DEFAULT NULL,_code uuid DEFAULT NULL,_body text DEFAULT '') RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE gid uuid; uname text; BEGIN IF NOT public.is_approved(auth.uid()) THEN RAISE EXCEPTION 'forbidden'; END IF;
IF _action='create' THEN IF length(trim(_name))<2 OR length(_name)>80 THEN RAISE EXCEPTION 'invalid group name'; END IF; IF (SELECT count(*) FROM public.study_groups WHERE owner_id=auth.uid())>=10 THEN RAISE EXCEPTION 'group limit reached'; END IF; INSERT INTO public.study_groups(name,owner_id) VALUES(trim(_name),auth.uid()) RETURNING id INTO gid; INSERT INTO public.group_members(group_id,user_id) VALUES(gid,auth.uid()); RETURN gid;
ELSIF _action='join' THEN SELECT id INTO gid FROM public.study_groups WHERE invite_code=_code; IF gid IS NULL THEN RAISE EXCEPTION 'invalid invitation'; END IF; INSERT INTO public.group_members(group_id,user_id) VALUES(gid,auth.uid()) ON CONFLICT DO NOTHING; RETURN gid;
ELSIF _action='message' THEN IF NOT public.is_group_member(_group) THEN RAISE EXCEPTION 'forbidden'; END IF; IF length(trim(_body))<1 OR length(_body)>4000 THEN RAISE EXCEPTION 'invalid message'; END IF; PERFORM pg_advisory_xact_lock(hashtext(auth.uid()::text)); IF (SELECT count(*) FROM public.group_messages WHERE user_id=auth.uid() AND created_at>now()-interval '1 minute')>=10 THEN RAISE EXCEPTION 'posting limit'; END IF; SELECT first_name||' '||last_name INTO uname FROM public.profiles WHERE id=auth.uid(); INSERT INTO public.group_messages(group_id,user_id,author_name,body) VALUES(_group,auth.uid(),uname,trim(_body)); RETURN _group;
ELSIF _action='rotate' THEN UPDATE public.study_groups SET invite_code=gen_random_uuid() WHERE id=_group AND owner_id=auth.uid(); IF NOT FOUND THEN RAISE EXCEPTION 'forbidden'; END IF; RETURN _group;
ELSIF _action='leave' THEN IF EXISTS(SELECT 1 FROM public.study_groups WHERE id=_group AND owner_id=auth.uid()) THEN RAISE EXCEPTION 'owner cannot leave'; END IF; DELETE FROM public.group_members WHERE group_id=_group AND user_id=auth.uid(); RETURN _group;
ELSE RAISE EXCEPTION 'invalid action'; END IF; END $$;
REVOKE ALL ON FUNCTION public.manage_study_group(text,text,uuid,uuid,text) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.manage_study_group(text,text,uuid,uuid,text) TO authenticated;
CREATE TABLE public.study_conversations(user_id uuid PRIMARY KEY, messages jsonb NOT NULL DEFAULT '[]', updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT,INSERT,UPDATE ON public.study_conversations TO authenticated; GRANT ALL ON public.study_conversations TO service_role;
ALTER TABLE public.study_conversations ENABLE ROW LEVEL SECURITY;
CREATE POLICY chat_read ON public.study_conversations FOR SELECT TO authenticated USING(user_id=auth.uid() AND public.is_approved(auth.uid()));
CREATE POLICY chat_insert ON public.study_conversations FOR INSERT TO authenticated WITH CHECK(user_id=auth.uid() AND public.is_approved(auth.uid()));
CREATE POLICY chat_update ON public.study_conversations FOR UPDATE TO authenticated USING(user_id=auth.uid() AND public.is_approved(auth.uid())) WITH CHECK(user_id=auth.uid() AND public.is_approved(auth.uid()));
CREATE TABLE public.ai_requests(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.ai_requests TO service_role;
ALTER TABLE public.ai_requests ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.reserve_ai_request() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN IF NOT public.is_approved(auth.uid()) THEN RAISE EXCEPTION 'forbidden'; END IF; IF NOT EXISTS(SELECT 1 FROM public.site_settings WHERE id=1 AND ai_enabled AND ai_pause_reason IS NULL) THEN RAISE EXCEPTION 'AI disabled'; END IF; PERFORM pg_advisory_xact_lock(hashtext(auth.uid()::text)); IF (SELECT count(*) FROM public.ai_requests WHERE user_id=auth.uid() AND created_at>now()-interval '1 hour')>=20 THEN RAISE EXCEPTION 'AI hourly limit'; END IF; INSERT INTO public.ai_requests(user_id) VALUES(auth.uid()); END $$;
REVOKE ALL ON FUNCTION public.reserve_ai_request() FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.reserve_ai_request() TO authenticated;
CREATE TABLE public.homework(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),teacher_id uuid NOT NULL,subject_id uuid NOT NULL REFERENCES public.subjects(id),title text NOT NULL,instructions text NOT NULL,due_at timestamptz NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT,INSERT,DELETE ON public.homework TO authenticated; GRANT ALL ON public.homework TO service_role;
ALTER TABLE public.homework ENABLE ROW LEVEL SECURITY;
CREATE POLICY homework_read ON public.homework FOR SELECT TO authenticated USING(public.is_approved(auth.uid()));
CREATE POLICY homework_create ON public.homework FOR INSERT TO authenticated WITH CHECK(teacher_id=auth.uid() AND public.is_approved(auth.uid()) AND (public.has_role(auth.uid(),'teacher') OR public.has_role(auth.uid(),'admin')));
CREATE POLICY homework_delete ON public.homework FOR DELETE TO authenticated USING(teacher_id=auth.uid() AND public.is_approved(auth.uid()));
CREATE FUNCTION public.admin_study_settings(_title text,_enabled boolean,_max integer) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN PERFORM public.require_admin(); IF NOT public.is_approved(auth.uid()) OR length(trim(_title))<1 OR length(_title)>80 OR _max<1 OR _max>10 THEN RAISE EXCEPTION 'invalid settings'; END IF; UPDATE public.site_settings SET site_title=trim(_title),ai_enabled=_enabled,ai_pause_reason=CASE WHEN _enabled THEN NULL ELSE ai_pause_reason END,upload_max_mb=_max WHERE id=1; INSERT INTO public.audit_log(actor_id,action,target_type,details) VALUES(auth.uid(),'study_settings','site_settings',jsonb_build_object('ai_enabled',_enabled,'upload_max_mb',_max)); END $$;
REVOKE ALL ON FUNCTION public.admin_study_settings(text,boolean,integer) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.admin_study_settings(text,boolean,integer) TO authenticated;ALTER TABLE public.resources ADD COLUMN moderation_status text NOT NULL DEFAULT 'pending' CHECK (moderation_status IN ('pending','approved','rejected','correction_requested','hidden','removed'));
UPDATE public.resources SET moderation_status='approved' WHERE verification_status='published';
ALTER POLICY "approved read published resources" ON public.resources USING ((public.is_approved(auth.uid()) AND verification_status='published' AND moderation_status='approved') OR (public.is_approved(auth.uid()) AND public.has_role(auth.uid(),'admin')));
CREATE OR REPLACE FUNCTION public.review_resource_publication() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN IF NEW.verification_status='published' AND OLD.verification_status IS DISTINCT FROM NEW.verification_status THEN PERFORM public.require_admin(); IF NEW.source_url IS NULL OR NEW.license_status='unknown' THEN RAISE EXCEPTION 'source and license required'; END IF; NEW.moderation_status:='approved'; ELSIF NEW.verification_status IS DISTINCT FROM OLD.verification_status THEN NEW.moderation_status:='pending'; END IF; RETURN NEW; END $$;
CREATE TRIGGER resource_publication_review BEFORE UPDATE ON public.resources FOR EACH ROW EXECUTE FUNCTION public.review_resource_publication();
REVOKE ALL ON FUNCTION public.is_group_member(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.is_group_member(uuid) TO authenticated;CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT _user_id=auth.uid() AND EXISTS(SELECT 1 FROM public.user_roles r JOIN public.profiles p ON p.id=r.user_id WHERE r.user_id=_user_id AND r.role=_role AND p.status='approved') $$;
REVOKE ALL ON FUNCTION public.has_role(uuid,public.app_role) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid,public.app_role) TO authenticated;
REVOKE INSERT,UPDATE ON public.study_conversations FROM authenticated;
ALTER POLICY "settings public read" ON public.site_settings USING (id=1);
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
-- Unofficial AI-written draft summaries. origin='ai_draft', reviewed=false. They must be reviewed by a teacher before trust.
insert into public.study_notes (subject_code, unit_ar, title_ar, kind, body_md, origin, reviewed, published, sort_order) values
('MATH','المجموعات والأعداد','مجموعات الأعداد: N ⊂ Z ⊂ D ⊂ Q ⊂ R','summary',
$$**تنبيه:** ملخص غير رسمي كتبه مساعد ذكاء اصطناعي ويحتاج مراجعة أستاذ.

- **N**: الأعداد الطبيعية 0، 1، 2، ...
- **Z**: الأعداد الصحيحة النسبية (تضم السالبة).
- **D**: الأعداد العشرية، وهي من الشكل a/10^n.
- **Q**: الأعداد الناطقة، وهي من الشكل a/b حيث b ≠ 0.
- **R**: الأعداد الحقيقية، وتضم الناطقة وغير الناطقة مثل √2 وπ.
- الاحتواء: N ⊂ Z ⊂ D ⊂ Q ⊂ R.
- √2 عدد غير ناطق (يُبرهن بالخلف).
- **الفواصل:** [a;b] مغلق، ]a;b[ مفتوح، ويُستعمل الاتحاد ∪ والتقاطع ∩ بين المجالات.$$,
'ai_draft',false,true,1),
('MATH','الدوال','تعريف الدالة والتمثيل البياني','definitions',
$$**تنبيه:** ملخص غير رسمي ويحتاج مراجعة أستاذ.

- **الدالة** f من D إلى R تُرفق بكل x من D عددا حقيقيا وحيدا f(x).
- **مجموعة التعريف** D_f: مجموعة قيم x التي يكون لها صورة. في f(x)=1/x يجب x ≠ 0، وفي f(x)=√x يجب x ≥ 0.
- **المنحنى** C_f هو مجموعة النقاط (x; f(x)).
- **الدالة الزوجية:** f(-x)=f(x) ومنحناها متناظر بالنسبة لمحور التراتيب.
- **الدالة الفردية:** f(-x)=-f(x) ومنحناها متناظر بالنسبة للمبدأ.
- **التزايد:** f متزايدة على I إذا كان x1 < x2 يؤدي إلى f(x1) ≤ f(x2).
- **الحل البياني:** حل f(x)=k هو فواصل نقاط تقاطع C_f مع المستقيم y=k.$$,
'ai_draft',false,true,2),
('MATH','المعادلات والمتراجحات','حل معادلة من الدرجة الثانية','method',
$$**تنبيه:** ملخص غير رسمي ويحتاج مراجعة أستاذ.

المعادلة: ax² + bx + c = 0 حيث a ≠ 0.

1. نحسب المميز Δ = b² - 4ac.
2. إذا Δ > 0: حلان x = (-b ± √Δ) / (2a).
3. إذا Δ = 0: حل مضاعف x = -b / (2a).
4. إذا Δ < 0: لا حل في R.

**مثال:** x² - 5x + 6 = 0 فيه Δ = 25 - 24 = 1، والحلان x = 2 و x = 3.
مجموع الحلين = -b/a ، وجداؤهما = c/a.$$,
'ai_draft',false,true,3),
('PHYS','الكيمياء: المادة','المول والكمية المادية','definitions',
$$**تنبيه:** ملخص غير رسمي ويحتاج مراجعة أستاذ.

- **المول (mol):** وحدة كمية المادة، ويحوي عدد أفوغادرو N_A ≈ 6.02 × 10²³ كيانا.
- **كمية المادة:** n = N / N_A.
- **الكتلة المولية M** بالغرام لكل مول: n = m / M.
- **الحجم المولي للغاز** V_m ≈ 24 L/mol في الشروط العادية للمخبر (20 °C و1 atm)، وn = V / V_m.
- **التركيز المولي:** C = n / V بوحدة mol/L.
- التمديد: C1·V1 = C2·V2 (كمية المادة تبقى ثابتة).$$,
'ai_draft',false,true,1),
('PHYS','الميكانيك','مبدأ العطالة والقوى','summary',
$$**تنبيه:** ملخص غير رسمي ويحتاج مراجعة أستاذ.

- **القوة** مقدار شعاعي، وحدتها النيوتن (N).
- **مبدأ العطالة:** إذا كانت محصلة القوى المؤثرة على جسم معدومة فهو ساكن أو في حركة مستقيمة منتظمة، والعكس صحيح.
- **الثقل:** P = m·g حيث g ≈ 9.8 N/kg على سطح الأرض.
- **قوة التجاذب الكوني:** F = G·m1·m2 / d².
- **الحركة** نسبية: تتعلق بالمرجع المختار.
- **السرعة المتوسطة:** v = d / t، والتحويل: 1 m/s = 3.6 km/h.$$,
'ai_draft',false,true,2),
('SVT','الخلية','الخلية وحدة بنائية ووظيفية للكائن الحي','summary',
$$**تنبيه:** ملخص غير رسمي ويحتاج مراجعة أستاذ.

- الخلية هي الوحدة البنائية والوظيفية في الكائنات الحية.
- **الخلية الحيوانية:** غشاء هيولي، هيولى، نواة، ميتوكوندريا.
- **الخلية النباتية:** تضيف جدارا خلويا وبلاستيدات خضراء وفجوة كبيرة.
- **النواة** تحمل المادة الوراثية (ADN).
- **الميتوكوندريا** مقر التنفس الخلوي وإنتاج الطاقة.
- **اليخضور** في البلاستيدات الخضراء يقوم بالتركيب الضوئي.
- تُلاحَظ الخلية بالمجهر الضوئي، والتكبير الكلي = تكبير العدسة العينية × تكبير العدسة الشيئية.$$,
'ai_draft',false,true,1)
on conflict do nothing;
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
-- Public chat rooms: students, teachers, and a mixed room.
create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  room text not null check (room in ('students','teachers','mixed')),
  user_id uuid not null references auth.users(id) on delete cascade,
  author_name text not null,
  author_role text not null check (author_role in ('student','teacher','admin')),
  body text not null check (char_length(body) between 1 and 1000),
  reply_to uuid references public.chat_messages(id) on delete set null,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists chat_messages_room_idx on public.chat_messages (room, created_at desc);

create table if not exists public.chat_reactions (
  message_id uuid not null references public.chat_messages(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  emoji text not null check (emoji in ('👍','❤️','😂','🔥','🤲')),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, emoji)
);

create or replace function public.can_access_chat(_room text)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_approved(auth.uid()) and (
    public.has_role(auth.uid(), 'admin')
    or (_room = 'mixed')
    or (_room = 'students' and public.has_role(auth.uid(), 'student'))
    or (_room = 'teachers' and public.has_role(auth.uid(), 'teacher'))
  )
$$;
revoke all on function public.can_access_chat(text) from public, anon;
grant execute on function public.can_access_chat(text) to authenticated;

grant select on public.chat_messages, public.chat_reactions to authenticated;
grant all on public.chat_messages, public.chat_reactions to service_role;
alter table public.chat_messages enable row level security;
alter table public.chat_reactions enable row level security;

create policy chat_read on public.chat_messages for select to authenticated
  using (public.can_access_chat(room) and (not hidden or public.has_role(auth.uid(), 'admin')));
create policy chat_reactions_read on public.chat_reactions for select to authenticated
  using (exists (select 1 from public.chat_messages m where m.id = message_id
    and public.can_access_chat(m.room) and not m.hidden));

create or replace function public.send_chat_message(_room text, _body text, _reply uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare nid uuid; nm text; rl text; b text := trim(_body); recent int;
begin
  if not public.can_access_chat(_room) then raise exception 'forbidden'; end if;
  if char_length(b) < 1 or char_length(b) > 1000 then raise exception 'invalid body'; end if;
  select count(*) into recent from public.chat_messages
    where user_id = auth.uid() and created_at > now() - interval '10 seconds';
  if recent >= 5 then raise exception 'slow down'; end if;
  select count(*) into recent from public.chat_messages
    where user_id = auth.uid() and created_at > now() - interval '1 minute';
  if recent >= 20 then raise exception 'slow down'; end if;
  if _reply is not null and not exists (select 1 from public.chat_messages where id = _reply and room = _room) then
    raise exception 'invalid reply';
  end if;
  select first_name || ' ' || left(last_name, 1) || '.' into nm from public.profiles where id = auth.uid();
  rl := case when public.has_role(auth.uid(), 'admin') then 'admin'
             when public.has_role(auth.uid(), 'teacher') then 'teacher' else 'student' end;
  insert into public.chat_messages (room, user_id, author_name, author_role, body, reply_to)
    values (_room, auth.uid(), coalesce(nm, '...'), rl, b, _reply) returning id into nid;
  return nid;
end $$;
revoke all on function public.send_chat_message(text, text, uuid) from public, anon;
grant execute on function public.send_chat_message(text, text, uuid) to authenticated;

create or replace function public.toggle_chat_reaction(_message uuid, _emoji text)
returns boolean language plpgsql security definer set search_path = public as $$
declare r text; gone int;
begin
  select room into r from public.chat_messages where id = _message and not hidden;
  if r is null or not public.can_access_chat(r) then raise exception 'forbidden'; end if;
  delete from public.chat_reactions where message_id = _message and user_id = auth.uid() and emoji = _emoji;
  get diagnostics gone = row_count;
  if gone > 0 then return false; end if;
  insert into public.chat_reactions (message_id, user_id, emoji) values (_message, auth.uid(), _emoji);
  return true;
end $$;
revoke all on function public.toggle_chat_reaction(uuid, text) from public, anon;
grant execute on function public.toggle_chat_reaction(uuid, text) to authenticated;

-- Owners hide their own messages; admins hide or restore any message.
create or replace function public.set_chat_hidden(_id uuid, _hidden boolean)
returns void language plpgsql security definer set search_path = public as $$
declare owner uuid; adm boolean := public.has_role(auth.uid(), 'admin');
begin
  select user_id into owner from public.chat_messages where id = _id;
  if owner is null then raise exception 'not found'; end if;
  if not (adm or (owner = auth.uid() and _hidden and public.is_approved(auth.uid()))) then raise exception 'forbidden'; end if;
  update public.chat_messages set hidden = _hidden where id = _id;
  if adm then
    insert into public.audit_log (actor_id, action, target_type, target_id, details)
      values (auth.uid(), 'chat.hide', 'chat_message', _id::text, jsonb_build_object('hidden', _hidden));
  end if;
end $$;
revoke all on function public.set_chat_hidden(uuid, boolean) from public, anon;
grant execute on function public.set_chat_hidden(uuid, boolean) to authenticated;

do $$ begin
  alter publication supabase_realtime add table public.chat_messages;
  alter publication supabase_realtime add table public.chat_reactions;
exception when others then null; end $$;

-- 0008 avatars bucket
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
create policy avatars_read on storage.objects for select to authenticated using (bucket_id = 'avatars');
create policy avatars_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and public.is_approved(auth.uid()) and name like auth.uid()::text || '/%');
create policy avatars_update on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and name like auth.uid()::text || '/%');
create policy avatars_delete on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and name like auth.uid()::text || '/%');

-- 0009 reset assistant conversation
create or replace function public.reset_study_conversation()
returns void language sql security definer set search_path = public as $$
  update public.study_conversations set messages = '[]'::jsonb, updated_at = now()
  where user_id = auth.uid() and public.is_approved(auth.uid());
$$;
revoke all on function public.reset_study_conversation() from public, anon;
grant execute on function public.reset_study_conversation() to authenticated;

-- 0010 exam mode (see Supabase migration exam_mode): exam_goals, review_cards, quiz_results with own-row RLS.
-- Social features: preferences, friendships, direct messages, chat attachments, admin notifications.
create table if not exists public.user_prefs (
  user_id uuid primary key references auth.users(id) on delete cascade,
  bio text check (bio is null or char_length(bio) <= 200),
  theme text check (theme is null or char_length(theme) <= 20),
  show_online boolean not null default true,
  updated_at timestamptz not null default now()
);
grant select, insert, update on public.user_prefs to authenticated;
grant all on public.user_prefs to service_role;
alter table public.user_prefs enable row level security;
create policy prefs_own on public.user_prefs for all to authenticated
  using (user_id = auth.uid() and public.is_approved(auth.uid()))
  with check (user_id = auth.uid() and public.is_approved(auth.uid()));

create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester uuid not null references auth.users(id) on delete cascade,
  addressee uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted')),
  created_at timestamptz not null default now(),
  check (requester <> addressee)
);
create unique index if not exists friendships_pair on public.friendships (least(requester, addressee), greatest(requester, addressee));
grant select on public.friendships to authenticated;
grant all on public.friendships to service_role;
alter table public.friendships enable row level security;
create policy friendships_read on public.friendships for select to authenticated
  using (auth.uid() in (requester, addressee));

create or replace function public.person_name(_id uuid) returns text
language sql stable security definer set search_path = public as $$
  select first_name || ' ' || left(last_name, 1) || '.' from public.profiles where id = _id
$$;
revoke all on function public.person_name(uuid) from public, anon;

create or replace function public.are_friends(_a uuid, _b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.friendships where status = 'accepted'
    and ((requester = _a and addressee = _b) or (requester = _b and addressee = _a)))
$$;
revoke all on function public.are_friends(uuid, uuid) from public, anon;

create or replace function public.send_friend_request(_to uuid) returns void
language plpgsql security definer set search_path = public as $$
declare ex record;
begin
  if not public.is_approved(auth.uid()) or _to = auth.uid()
     or not exists (select 1 from public.profiles where id = _to and status = 'approved') then
    raise exception 'forbidden';
  end if;
  select * into ex from public.friendships
    where (requester = auth.uid() and addressee = _to) or (requester = _to and addressee = auth.uid());
  if found then
    if ex.status = 'pending' and ex.addressee = auth.uid() then
      update public.friendships set status = 'accepted' where id = ex.id;
    end if;
    return;
  end if;
  if (select count(*) from public.friendships where requester = auth.uid() and status = 'pending') >= 30 then
    raise exception 'too many requests';
  end if;
  insert into public.friendships (requester, addressee) values (auth.uid(), _to);
end $$;
revoke all on function public.send_friend_request(uuid) from public, anon;
grant execute on function public.send_friend_request(uuid) to authenticated;

create or replace function public.respond_friend_request(_id uuid, _accept boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if _accept then
    update public.friendships set status = 'accepted' where id = _id and addressee = auth.uid() and status = 'pending';
  else
    delete from public.friendships where id = _id and addressee = auth.uid() and status = 'pending';
  end if;
end $$;
revoke all on function public.respond_friend_request(uuid, boolean) from public, anon;
grant execute on function public.respond_friend_request(uuid, boolean) to authenticated;

create or replace function public.remove_friend(_other uuid) returns void
language sql security definer set search_path = public as $$
  delete from public.friendships
  where (requester = auth.uid() and addressee = _other) or (requester = _other and addressee = auth.uid());
$$;
revoke all on function public.remove_friend(uuid) from public, anon;
grant execute on function public.remove_friend(uuid) to authenticated;

create or replace function public.search_people(_q text)
returns table (id uuid, name text, class_name text, is_teacher boolean)
language sql stable security definer set search_path = public as $$
  select p.id, p.first_name || ' ' || left(p.last_name, 1) || '.', p.class_name,
         exists (select 1 from public.user_roles r where r.user_id = p.id and r.role = 'teacher')
  from public.profiles p
  where public.is_approved(auth.uid()) and p.status = 'approved' and p.id <> auth.uid()
    and char_length(trim(_q)) >= 2
    and (p.first_name ilike trim(_q) || '%' or p.last_name ilike trim(_q) || '%')
  order by p.first_name limit 20
$$;
revoke all on function public.search_people(text) from public, anon;
grant execute on function public.search_people(text) to authenticated;

create or replace function public.my_friend_list()
returns table (friendship_id uuid, other_id uuid, name text, status text, incoming boolean, show_online boolean)
language sql stable security definer set search_path = public as $$
  select f.id, o.oid, public.person_name(o.oid), f.status, f.addressee = auth.uid(),
         coalesce((select u.show_online from public.user_prefs u where u.user_id = o.oid), true)
  from public.friendships f
  cross join lateral (select case when f.requester = auth.uid() then f.addressee else f.requester end as oid) o
  where public.is_approved(auth.uid()) and auth.uid() in (f.requester, f.addressee)
  order by f.created_at desc
$$;
revoke all on function public.my_friend_list() from public, anon;
grant execute on function public.my_friend_list() to authenticated;

create or replace function public.get_person(_uid uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare rel text := 'none'; fr record; ok boolean; res jsonb;
begin
  if not public.is_approved(auth.uid()) then raise exception 'forbidden'; end if;
  if _uid = auth.uid() then rel := 'self';
  else
    select * into fr from public.friendships
      where (requester = auth.uid() and addressee = _uid) or (requester = _uid and addressee = auth.uid());
    if found then
      rel := case when fr.status = 'accepted' then 'friends' when fr.addressee = auth.uid() then 'pending_in' else 'pending_out' end;
    end if;
  end if;
  ok := rel in ('self', 'friends');
  select jsonb_build_object('id', p.id, 'name', public.person_name(p.id), 'relation', rel,
    'is_teacher', exists (select 1 from public.user_roles r where r.user_id = p.id and r.role = 'teacher'),
    'class_name', case when ok then p.class_name end, 'level', case when ok then p.level end,
    'bio', case when ok then (select bio from public.user_prefs where user_id = p.id) end,
    'show_online', coalesce((select show_online from public.user_prefs where user_id = p.id), true))
  into res from public.profiles p where p.id = _uid and p.status = 'approved';
  return res;
end $$;
revoke all on function public.get_person(uuid) from public, anon;
grant execute on function public.get_person(uuid) to authenticated;

-- Direct messages between friends.
create table if not exists public.dm_messages (
  id uuid primary key default gen_random_uuid(),
  sender uuid not null references auth.users(id) on delete cascade,
  recipient uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  att_path text, att_name text, att_type text,
  created_at timestamptz not null default now()
);
create index if not exists dm_pair_idx on public.dm_messages (least(sender, recipient), greatest(sender, recipient), created_at desc);
grant select on public.dm_messages to authenticated;
grant all on public.dm_messages to service_role;
alter table public.dm_messages enable row level security;
create policy dm_read on public.dm_messages for select to authenticated
  using (auth.uid() in (sender, recipient));

create or replace function public.send_dm(_to uuid, _body text, _att_path text default null, _att_name text default null, _att_type text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare nid uuid; b text := trim(coalesce(_body, '')); recent int;
begin
  if not public.is_approved(auth.uid()) or not public.are_friends(auth.uid(), _to) then raise exception 'forbidden'; end if;
  if _att_path is not null and _att_path not like 'dm/' || auth.uid()::text || '/%' then raise exception 'invalid path'; end if;
  if b = '' and _att_path is not null then b := '📎 ' || coalesce(_att_name, ''); end if;
  if char_length(b) < 1 or char_length(b) > 1000 then raise exception 'invalid body'; end if;
  select count(*) into recent from public.dm_messages where sender = auth.uid() and created_at > now() - interval '10 seconds';
  if recent >= 5 then raise exception 'slow down'; end if;
  insert into public.dm_messages (sender, recipient, body, att_path, att_name, att_type)
    values (auth.uid(), _to, b, _att_path, _att_name, _att_type) returning id into nid;
  return nid;
end $$;
revoke all on function public.send_dm(uuid, text, text, text, text) from public, anon;
grant execute on function public.send_dm(uuid, text, text, text, text) to authenticated;

-- Attachments in public rooms.
alter table public.chat_messages add column if not exists att_path text, add column if not exists att_name text, add column if not exists att_type text;
drop function if exists public.send_chat_message(text, text, uuid);
create or replace function public.send_chat_message(_room text, _body text, _reply uuid default null,
  _att_path text default null, _att_name text default null, _att_type text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare nid uuid; nm text; rl text; b text := trim(coalesce(_body, '')); recent int;
begin
  if not public.can_access_chat(_room) then raise exception 'forbidden'; end if;
  if _att_path is not null and _att_path not like _room || '/' || auth.uid()::text || '/%' then raise exception 'invalid path'; end if;
  if b = '' and _att_path is not null then b := '📎 ' || coalesce(_att_name, ''); end if;
  if char_length(b) < 1 or char_length(b) > 1000 then raise exception 'invalid body'; end if;
  select count(*) into recent from public.chat_messages where user_id = auth.uid() and created_at > now() - interval '10 seconds';
  if recent >= 5 then raise exception 'slow down'; end if;
  select count(*) into recent from public.chat_messages where user_id = auth.uid() and created_at > now() - interval '1 minute';
  if recent >= 20 then raise exception 'slow down'; end if;
  if _reply is not null and not exists (select 1 from public.chat_messages where id = _reply and room = _room) then
    raise exception 'invalid reply';
  end if;
  select first_name || ' ' || left(last_name, 1) || '.' into nm from public.profiles where id = auth.uid();
  rl := case when public.has_role(auth.uid(), 'admin') then 'admin'
             when public.has_role(auth.uid(), 'teacher') then 'teacher' else 'student' end;
  insert into public.chat_messages (room, user_id, author_name, author_role, body, reply_to, att_path, att_name, att_type)
    values (_room, auth.uid(), coalesce(nm, '...'), rl, b, _reply, _att_path, _att_name, _att_type) returning id into nid;
  return nid;
end $$;
revoke all on function public.send_chat_message(text, text, uuid, text, text, text) from public, anon;
grant execute on function public.send_chat_message(text, text, uuid, text, text, text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-files', 'chat-files', false, 5242880, array['application/pdf','image/png','image/jpeg','image/webp'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types, public = false;
-- Path layouts: <room>/<uid>/<file> for rooms, dm/<sender>/<recipient>/<file> for direct messages.
create policy chat_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'chat-files' and (storage.foldername(name))[2] = auth.uid()::text and (
    ((storage.foldername(name))[1] in ('students','teachers','mixed') and public.can_access_chat((storage.foldername(name))[1]))
    or ((storage.foldername(name))[1] = 'dm' and public.are_friends(auth.uid(), ((storage.foldername(name))[3])::uuid))));
create policy chat_files_read on storage.objects for select to authenticated
  using (bucket_id = 'chat-files' and (
    ((storage.foldername(name))[1] in ('students','teachers','mixed') and public.can_access_chat((storage.foldername(name))[1]))
    or ((storage.foldername(name))[1] = 'dm' and auth.uid()::text in ((storage.foldername(name))[2], (storage.foldername(name))[3]))));

-- Important announcements from the admin to every member.
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 2 and 120),
  body text not null check (char_length(body) between 2 and 1000),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists public.notification_reads (
  user_id uuid not null references auth.users(id) on delete cascade,
  notification_id uuid not null references public.notifications(id) on delete cascade,
  primary key (user_id, notification_id)
);
grant select on public.notifications, public.notification_reads to authenticated;
grant all on public.notifications, public.notification_reads to service_role;
alter table public.notifications enable row level security;
alter table public.notification_reads enable row level security;
create policy notif_read on public.notifications for select to authenticated using (public.is_approved(auth.uid()));
create policy notif_reads_own on public.notification_reads for select to authenticated using (user_id = auth.uid());

create or replace function public.admin_broadcast(_title text, _body text) returns uuid
language plpgsql security definer set search_path = public as $$
declare nid uuid;
begin
  perform public.require_admin();
  insert into public.notifications (title, body, created_by) values (trim(_title), trim(_body), auth.uid()) returning id into nid;
  insert into public.audit_log (actor_id, action, target_type, target_id) values (auth.uid(), 'notification.send', 'notification', nid::text);
  return nid;
end $$;
revoke all on function public.admin_broadcast(text, text) from public, anon;
grant execute on function public.admin_broadcast(text, text) to authenticated;

create or replace function public.admin_delete_notification(_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  delete from public.notifications where id = _id;
  insert into public.audit_log (actor_id, action, target_type, target_id) values (auth.uid(), 'notification.delete', 'notification', _id::text);
end $$;
revoke all on function public.admin_delete_notification(uuid) from public, anon;
grant execute on function public.admin_delete_notification(uuid) to authenticated;

create or replace function public.mark_notifications_read() returns void
language sql security definer set search_path = public as $$
  insert into public.notification_reads (user_id, notification_id)
  select auth.uid(), n.id from public.notifications n where public.is_approved(auth.uid())
  on conflict do nothing;
$$;
revoke all on function public.mark_notifications_read() from public, anon;
grant execute on function public.mark_notifications_read() to authenticated;

do $$ begin
  alter publication supabase_realtime add table public.dm_messages;
  alter publication supabase_realtime add table public.friendships;
  alter publication supabase_realtime add table public.notifications;
exception when others then null; end $$;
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
