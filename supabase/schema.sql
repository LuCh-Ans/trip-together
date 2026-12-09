-- Run once in a NEW Supabase project's SQL Editor.
begin;
create table public.trips(id uuid primary key, title text not null);
insert into public.trips values ('00000000-0000-4000-8000-000000000001','Москва');
create table public.invitations(token uuid primary key default gen_random_uuid(), trip_id uuid not null references public.trips(id));
insert into public.invitations(trip_id) select id from public.trips;
create table public.members(trip_id uuid references public.trips(id), user_id uuid references auth.users(id) on delete cascade, primary key(trip_id,user_id));
create function public.is_member(t uuid) returns boolean language sql stable security definer set search_path = '' as $$ select exists(select 1 from public.members where trip_id=t and user_id=auth.uid()) $$;
create function public.join_trip(invite_token uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare t uuid;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 select trip_id into t from public.invitations where token=invite_token;
 if t is null then raise exception 'Invalid invitation'; end if;
 insert into public.members values(t,auth.uid()) on conflict do nothing;
 return t;
end $$;
create table public.places(
 id uuid primary key default gen_random_uuid(),
 trip_id uuid not null references public.trips(id),
 author_id uuid not null default auth.uid() references auth.users(id),
 author_name text not null,
 title text not null check(length(trim(title)) between 1 and 120),
 description text not null check(length(trim(description)) between 1 and 4000),
 lat double precision not null check(lat between -90 and 90),
 lng double precision not null check(lng between -180 and 180),
 photos text[] not null check(cardinality(photos) between 1 and 3),
 created_at timestamptz not null default now()
);
create table public.votes(place_id uuid references public.places(id) on delete cascade, user_id uuid default auth.uid() references auth.users(id) on delete cascade, value smallint not null check(value in (-1,1)), primary key(place_id,user_id));
create index places_trip on public.places(trip_id);
create function public.validate_place() returns trigger language plpgsql security definer set search_path = '' as $$
declare p text;
begin
 if tg_op='UPDATE' and (new.author_id<>old.author_id or new.trip_id<>old.trip_id or new.id<>old.id) then raise exception 'Ownership cannot change'; end if;
 if tg_op='INSERT' then
  select coalesce(nullif(trim(raw_user_meta_data->>'name'),''),'Участник') into new.author_name from auth.users where id=auth.uid();
 else new.author_name:=old.author_name;
 end if;
 if cardinality(new.photos) <> (select count(distinct x) from unnest(new.photos) x) then raise exception 'Duplicate photo'; end if;
 foreach p in array new.photos loop
  if p is null or split_part(p,'/',1)<>new.trip_id::text or split_part(p,'/',2)<>new.author_id::text or split_part(p,'/',3)<>new.id::text or not exists(select 1 from storage.objects where bucket_id='place-photos' and name=p) then raise exception 'Invalid photo'; end if;
 end loop;
 return new;
end $$;
create trigger validate_place before insert or update on public.places for each row execute function public.validate_place();

alter table public.trips enable row level security;
alter table public.invitations enable row level security;
alter table public.members enable row level security;
alter table public.places enable row level security;
alter table public.votes enable row level security;
create policy trip_read on public.trips for select to authenticated using(public.is_member(id));
create policy member_read on public.members for select to authenticated using(user_id=auth.uid());
create policy place_read on public.places for select to authenticated using(public.is_member(trip_id));
create policy place_insert on public.places for insert to authenticated with check(author_id=auth.uid() and public.is_member(trip_id));
create policy place_update on public.places for update to authenticated using(author_id=auth.uid() and public.is_member(trip_id)) with check(author_id=auth.uid() and public.is_member(trip_id));
create policy place_delete on public.places for delete to authenticated using(author_id=auth.uid() and public.is_member(trip_id));
create policy vote_read on public.votes for select to authenticated using(exists(select 1 from public.places p where p.id=place_id and public.is_member(p.trip_id)));
create policy vote_insert on public.votes for insert to authenticated with check(user_id=auth.uid() and exists(select 1 from public.places p where p.id=place_id and p.author_id<>auth.uid() and public.is_member(p.trip_id)));
create policy vote_update on public.votes for update to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid() and exists(select 1 from public.places p where p.id=place_id and p.author_id<>auth.uid() and public.is_member(p.trip_id)));
create policy vote_delete on public.votes for delete to authenticated using(user_id=auth.uid());
revoke all on public.invitations from anon,authenticated;
grant select on public.trips,public.members to authenticated;
grant select,insert,update,delete on public.places,public.votes to authenticated;
revoke all on function public.join_trip(uuid),public.is_member(uuid),public.validate_place() from public;
grant execute on function public.join_trip(uuid),public.is_member(uuid) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('place-photos','place-photos',false,10485760,array['image/jpeg','image/png','image/webp']);
create policy photo_read on storage.objects for select to authenticated using(bucket_id='place-photos' and exists(select 1 from public.members m where m.user_id=auth.uid() and m.trip_id::text=split_part(name,'/',1)));
create policy photo_insert on storage.objects for insert to authenticated with check(bucket_id='place-photos' and split_part(name,'/',2)=auth.uid()::text and exists(select 1 from public.members m where m.user_id=auth.uid() and m.trip_id::text=split_part(name,'/',1)));
-- Referenced photos cannot be deleted before updating/deleting the place.
create policy photo_delete on storage.objects for delete to authenticated using(bucket_id='place-photos' and split_part(name,'/',2)=auth.uid()::text and not exists(select 1 from public.places p where name=any(p.photos)));
alter publication supabase_realtime add table public.places,public.votes;
commit;
-- Keep the invitation private; send the resulting URL only to your friends.
select 'http://localhost:5180/?invite=' || token::text as invitation_url from public.invitations;
