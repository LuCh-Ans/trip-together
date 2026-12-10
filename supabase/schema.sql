-- Trip Together: REVIEW BEFORE RUNNING in a NEW Supabase project.
-- This is a one-time schema, not a migration from the old draft.
-- No local browser data is read, imported or removed. No demo users are created.
begin;
do $$ begin
  if exists (select 1 from pg_tables where schemaname='public' and tablename in
    ('profiles','trips','trip_members','places','place_photos','votes')) then
    raise exception 'Trip Together tables already exist. Stop and prepare a migration instead.';
  end if;
end $$;

create schema trip_private;
revoke all on schema trip_private from public;
grant usage on schema trip_private to authenticated;

create table public.profiles (
  id uuid primary key references auth.users(id),
  display_name text not null check (length(btrim(display_name)) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.trips (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  title text not null check (length(btrim(title)) between 1 and 120),
  city text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.trip_members (
  trip_id uuid not null references public.trips(id) on delete cascade,
  user_id uuid not null references auth.users(id),
  joined_at timestamptz not null default now(),
  primary key (trip_id,user_id)
);
create index trip_members_user on public.trip_members(user_id,trip_id);
create table public.places (
  id uuid primary key,
  trip_id uuid not null references public.trips(id),
  author_id uuid not null references public.profiles(id),
  title text not null check (length(btrim(title)) between 1 and 120),
  description text not null check (length(btrim(description)) between 1 and 4000),
  address text not null default '',
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index places_trip_order on public.places(trip_id,created_at,id);
create table public.place_photos (
  id uuid primary key,
  place_id uuid not null references public.places(id) on delete cascade,
  position smallint not null check (position between 1 and 3),
  original_path text not null unique,
  thumbnail_path text not null unique,
  mime_type text not null check (mime_type in ('image/jpeg','image/png','image/webp')),
  byte_size bigint not null check (byte_size between 1 and 10485760),
  created_at timestamptz not null default now(),
  unique (place_id,position) deferrable initially deferred
);
create table public.votes (
  place_id uuid not null references public.places(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id),
  value smallint not null check (value in (-1,1)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (place_id,user_id)
);
create index votes_user on public.votes(user_id);

-- Helpers use fixed search_path and the caller's Auth UUID, never a caller-supplied user ID.
create function trip_private.is_member(t uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select auth.uid() is not null and exists (
    select 1 from public.trip_members where trip_id=t and user_id=auth.uid());
$$;
create function trip_private.is_owner(t uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select auth.uid() is not null and exists (
    select 1 from public.trips where id=t and owner_id=auth.uid());
$$;
create function trip_private.can_read_profile(u uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select u=auth.uid() or exists (
    select 1 from public.trip_members a join public.trip_members b using(trip_id)
    where a.user_id=auth.uid() and b.user_id=u)
    or exists (select 1 from public.places p where p.author_id=u and trip_private.is_member(p.trip_id));
$$;
create function trip_private.can_read_place(p uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.places where id=p and trip_private.is_member(trip_id));
$$;
create function trip_private.can_vote(p uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.places where id=p and author_id<>auth.uid()
    and trip_private.is_member(trip_id));
$$;
create function trip_private.touch_updated_at() returns trigger
language plpgsql set search_path='' as $$ begin new.updated_at=now(); return new; end $$;
create trigger profiles_updated before update on public.profiles for each row execute function trip_private.touch_updated_at();
create trigger trips_updated before update on public.trips for each row execute function trip_private.touch_updated_at();
create trigger votes_updated before update on public.votes for each row execute function trip_private.touch_updated_at();

alter table public.profiles enable row level security;
alter table public.trips enable row level security;
alter table public.trip_members enable row level security;
alter table public.places enable row level security;
alter table public.place_photos enable row level security;
alter table public.votes enable row level security;
revoke all on public.profiles,public.trips,public.trip_members,public.places,public.place_photos,public.votes from anon,authenticated;
grant select on public.profiles,public.trips,public.trip_members,public.places,public.place_photos,public.votes to authenticated;
grant insert(id,display_name),update(display_name) on public.profiles to authenticated;
grant update(title,city) on public.trips to authenticated;
grant delete on public.places to authenticated;
grant insert(place_id,user_id,value),update(value),delete on public.votes to authenticated;

create policy profile_read on public.profiles for select to authenticated using(trip_private.can_read_profile(id));
create policy profile_insert on public.profiles for insert to authenticated with check(id=auth.uid());
create policy profile_update on public.profiles for update to authenticated using(id=auth.uid()) with check(id=auth.uid());
create policy trip_read on public.trips for select to authenticated using(trip_private.is_member(id));
create policy trip_update on public.trips for update to authenticated using(trip_private.is_owner(id)) with check(trip_private.is_owner(id));
create policy member_read on public.trip_members for select to authenticated using(trip_private.is_member(trip_id));
create policy place_read on public.places for select to authenticated using(trip_private.is_member(trip_id));
create policy place_delete on public.places for delete to authenticated using(author_id=auth.uid() and trip_private.is_member(trip_id));
create policy photo_read on public.place_photos for select to authenticated using(trip_private.can_read_place(place_id));
create policy vote_read on public.votes for select to authenticated using(trip_private.can_read_place(place_id));
create policy vote_insert on public.votes for insert to authenticated with check(user_id=auth.uid() and trip_private.can_vote(place_id));
create policy vote_update on public.votes for update to authenticated using(user_id=auth.uid() and trip_private.can_vote(place_id)) with check(user_id=auth.uid() and trip_private.can_vote(place_id));
create policy vote_delete on public.votes for delete to authenticated using(user_id=auth.uid() and trip_private.can_read_place(place_id));

-- Create a trip and its owner membership together. No automatic shared trip.
create function public.create_trip(p_title text,p_city text default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare t uuid;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  insert into public.profiles(id,display_name) values(auth.uid(),'Участник') on conflict(id) do nothing;
  insert into public.trips(owner_id,title,city) values(auth.uid(),btrim(p_title),nullif(btrim(p_city),'')) returning id into t;
  insert into public.trip_members(trip_id,user_id) values(t,auth.uid());
  return t;
end $$;
-- First release: owner adds a known test user's Auth UUID. Email invitations are a later migration.
create function public.add_trip_member(p_trip uuid,p_user uuid) returns void
language plpgsql security definer set search_path='' as $$ begin
  if not trip_private.is_owner(p_trip) then raise exception 'Only trip owner can add members'; end if;
  insert into public.trip_members(trip_id,user_id) values(p_trip,p_user) on conflict do nothing;
end $$;
create function public.remove_trip_member(p_trip uuid,p_user uuid) returns void
language plpgsql security definer set search_path='' as $$ begin
  if not trip_private.is_owner(p_trip) then raise exception 'Only trip owner can remove members'; end if;
  if p_user=auth.uid() then raise exception 'Trip owner must remain a member'; end if;
  delete from public.trip_members where trip_id=p_trip and user_id=p_user;
end $$;

-- File paths: trip_uuid/user_uuid/place_uuid/photo_uuid/original or thumbnail.png.
-- Upload is immutable: no UPDATE/upsert policy on storage.objects.
create function trip_private.can_upload_file(n text) returns boolean
language plpgsql stable security definer set search_path='' as $$
declare a text[]; t uuid; p uuid;
begin
  a=string_to_array(n,'/');
  if cardinality(a)<>5 or a[5] not in ('original','thumbnail.png') then return false; end if;
  if a[1] !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    or a[3] !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    or a[4] !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    or a[2] is distinct from auth.uid()::text then return false; end if;
  t=a[1]::uuid; p=a[3]::uuid;
  return trip_private.is_member(t) and not exists (
    select 1 from public.places where id=p and (author_id<>auth.uid() or trip_id<>t));
end $$;
create function trip_private.file_is_referenced(n text) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.place_photos where original_path=n or thumbnail_path=n);
$$;
create function trip_private.can_read_file(n text) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.place_photos f join public.places p on p.id=f.place_id
    where (f.original_path=n or f.thumbnail_path=n) and trip_private.is_member(p.trip_id))
    or (trip_private.can_upload_file(n) and not trip_private.file_is_referenced(n));
$$;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('place-photos','place-photos',false,10485760,array['image/jpeg','image/png','image/webp']);
create policy tt_file_read on storage.objects for select to authenticated using(bucket_id='place-photos' and trip_private.can_read_file(name));
create policy tt_file_insert on storage.objects for insert to authenticated with check(bucket_id='place-photos' and trip_private.can_upload_file(name));
create policy tt_file_delete on storage.objects for delete to authenticated using(
  bucket_id='place-photos' and split_part(name,'/',2)=auth.uid()::text and not trip_private.file_is_referenced(name));

-- All metadata writes for a place and its 1-3 photos are one DB transaction.
-- p_photos is an ordered JSON array: [{"id":"photo UUID"}, ...]. Paths are derived, not trusted.
create function public.save_place(p_id uuid,p_trip uuid,p_title text,p_description text,
  p_address text,p_lat double precision,p_lng double precision,p_photos jsonb,
  p_expected_updated_at timestamptz default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare existing public.places%rowtype; item jsonb; photo uuid; base text; mime text; size bigint; i smallint:=0; ids uuid[]:='{}';
begin
  if not trip_private.is_member(p_trip) then raise exception 'Trip access denied'; end if;
  if p_id is null or p_photos is null or jsonb_typeof(p_photos)<>'array' then raise exception 'Invalid place or photos'; end if;
  if jsonb_array_length(p_photos) not between 1 and 3 then raise exception 'Attach 1 to 3 photos'; end if;
  -- Serialize updates to this place, including the first creation/retry.
  perform pg_advisory_xact_lock(hashtextextended(p_id::text,0));
  select * into existing from public.places where id=p_id for update;
  if p_expected_updated_at is not null and (existing.id is null or existing.updated_at is distinct from p_expected_updated_at)
    then raise exception 'Place changed or was deleted. Reload before editing.'; end if;
  if existing.id is not null and (existing.author_id<>auth.uid() or existing.trip_id<>p_trip) then raise exception 'Only author can edit this place'; end if;
  insert into public.profiles(id,display_name) values(auth.uid(),'Участник') on conflict(id) do nothing;
  insert into public.places(id,trip_id,author_id,title,description,address,lat,lng)
    values(p_id,p_trip,auth.uid(),btrim(p_title),btrim(p_description),coalesce(btrim(p_address),''),p_lat,p_lng)
    on conflict(id) do update set title=excluded.title,description=excluded.description,address=excluded.address,
      lat=excluded.lat,lng=excluded.lng,updated_at=now();
  for item in select value from jsonb_array_elements(p_photos) loop
    photo=(item->>'id')::uuid;
    if photo is null or photo=any(ids) then raise exception 'Invalid or duplicate photo'; end if;
    if exists(select 1 from public.place_photos where id=photo and place_id<>p_id) then raise exception 'Photo belongs to another place'; end if;
    ids=array_append(ids,photo); i=i+1;
    base=p_trip::text||'/'||auth.uid()::text||'/'||p_id::text||'/'||photo::text||'/';
    select metadata->>'mimetype',(metadata->>'size')::bigint into mime,size
      from storage.objects where bucket_id='place-photos' and name=base||'original';
    if not found or mime not in ('image/jpeg','image/png','image/webp') or mime is null
      or size is null or size not between 1 and 10485760 then raise exception 'Original file missing or invalid'; end if;
    if not exists(select 1 from storage.objects where bucket_id='place-photos' and name=base||'thumbnail.png'
      and metadata->>'mimetype'='image/png' and (metadata->>'size')::bigint between 1 and 10485760)
      then raise exception 'PNG thumbnail missing or invalid'; end if;
    insert into public.place_photos(id,place_id,position,original_path,thumbnail_path,mime_type,byte_size)
      values(photo,p_id,i,base||'original',base||'thumbnail.png',mime,size)
      on conflict(id) do update set position=excluded.position;
  end loop;
  delete from public.place_photos where place_id=p_id and not(id=any(ids));
  return p_id;
end $$;

-- Do not expose private helpers as Data API functions; do not add trip_private to exposed schemas.
revoke all on all functions in schema trip_private from public,anon,authenticated;
grant execute on function trip_private.is_member(uuid),trip_private.is_owner(uuid),trip_private.can_read_profile(uuid),
  trip_private.can_read_place(uuid),trip_private.can_vote(uuid),trip_private.can_upload_file(text),
  trip_private.file_is_referenced(text),trip_private.can_read_file(text) to authenticated;
revoke all on function public.create_trip(text,text),public.add_trip_member(uuid,uuid),public.remove_trip_member(uuid,uuid),
  public.save_place(uuid,uuid,text,text,text,double precision,double precision,jsonb,timestamptz) from public,anon,authenticated;
grant execute on function public.create_trip(text,text),public.add_trip_member(uuid,uuid),public.remove_trip_member(uuid,uuid),
  public.save_place(uuid,uuid,text,text,text,double precision,double precision,jsonb,timestamptz) to authenticated;
commit;
