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
