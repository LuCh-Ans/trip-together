-- Additive hardening; does not delete or rewrite existing records or files.
-- Apply as a new migration after schema.sql, never rerun schema.sql.
-- Limits per author: 100 owned trips, 500 places, 3000 Storage objects / 1 GiB.
-- Existing records remain readable; quota checks only block growth beyond a limit.
begin;
create function trip_private.limit_owned_records() returns trigger
language plpgsql security definer set search_path='' as $$
declare owner_uuid uuid; used bigint;
begin
  if tg_table_name='trips' then
    owner_uuid=new.owner_id;
    perform pg_advisory_xact_lock(hashtextextended('tt-quota-trips:'||owner_uuid::text,0));
    if exists(select 1 from public.trips where id=new.id) then return new; end if;
    select count(*) into used from public.trips where owner_id=owner_uuid;
    if used>=100 then raise exception 'Trip quota exceeded' using errcode='P0001'; end if;
  else
    owner_uuid=new.author_id;
    perform pg_advisory_xact_lock(hashtextextended('tt-quota-places:'||owner_uuid::text,0));
    if exists(select 1 from public.places where id=new.id) then return new; end if;
    select count(*) into used from public.places where author_id=owner_uuid;
    if used>=500 then raise exception 'Place quota exceeded' using errcode='P0001'; end if;
  end if;
  return new;
end $$;
revoke all on function trip_private.limit_owned_records() from public,anon,authenticated;
create trigger tt_trip_quota before insert on public.trips for each row execute function trip_private.limit_owned_records();
create trigger tt_place_quota before insert on public.places for each row execute function trip_private.limit_owned_records();

-- Quotas stay in an application-owned RLS helper: do not add triggers to managed storage.objects.
-- Reserve the bucket's maximum file size before admitting a new object. Missing or zero
-- metadata is also charged at that maximum while an upload is being finalized.
create or replace function trip_private.can_upload_file(n text) returns boolean
language plpgsql volatile security definer set search_path='' as $$
declare a text[]; t uuid; p uuid; used_count bigint; used_bytes bigint;
begin
  a=string_to_array(n,'/');
  if cardinality(a)<>5 or a[5] not in ('original','thumbnail.png') then return false; end if;
  if a[1] !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    or a[3] !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    or a[4] !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    or a[2] is distinct from auth.uid()::text then return false; end if;
  t=a[1]::uuid; p=a[3]::uuid;
  if not trip_private.is_member(t) or exists (
    select 1 from public.places where id=p and (author_id<>auth.uid() or trip_id<>t)) then return false; end if;
  -- Existing immutable files remain readable for retries, even at quota.
  if exists(select 1 from storage.objects where bucket_id='place-photos' and name=n) then return true; end if;
  perform pg_advisory_xact_lock(hashtextextended('tt-quota-files:'||a[2],0));
  select count(*),coalesce(sum(case when coalesce((metadata->>'size')::bigint,0)>0
    then (metadata->>'size')::bigint else 10485760 end),0) into used_count,used_bytes
    from storage.objects where bucket_id='place-photos' and split_part(name,'/',2)=a[2];
  if used_count>=3000 or used_bytes+10485760>1073741824 then
    raise exception 'Storage quota exceeded' using errcode='P0001';
  end if;
  return true;
end $$;
revoke all on function trip_private.can_upload_file(text) from public,anon;
grant execute on function trip_private.can_upload_file(text) to authenticated;

alter table public.trips add constraint tt_city_length check(city is null or length(city)<=120) not valid;
alter table public.places add constraint tt_address_length check(length(address)<=300) not valid;
commit;
