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
