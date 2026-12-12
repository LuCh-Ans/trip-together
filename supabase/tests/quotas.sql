-- Run after the security_limits migration. Fixtures are rolled back; no actual file bytes are uploaded.
begin;
create temp table quota_fixture as select gen_random_uuid() u, gen_random_uuid() t, gen_random_uuid() p;
grant select on quota_fixture to authenticated;
insert into auth.users(id,aud,role,email) select u,'authenticated','authenticated',u::text||'@quota-test.invalid' from quota_fixture;
insert into public.profiles(id,display_name) select u,'Quota fixture' from quota_fixture;
insert into public.trips(id,owner_id,title) select t,u,'Quota fixture' from quota_fixture;
insert into public.trip_members(trip_id,user_id) select t,u from quota_fixture;
insert into public.trips(owner_id,title) select u,'Quota fixture' from quota_fixture,generate_series(1,99);
insert into public.places(id,trip_id,author_id,title,description,lat,lng)
  select gen_random_uuid(),t,u,'Quota fixture','Test',55,37 from quota_fixture,generate_series(1,500);
-- One metadata-only fixture occupies almost all storage allowance; never committed.
insert into storage.objects(bucket_id,name,metadata)
  select 'place-photos',t||'/'||u||'/'||p||'/'||gen_random_uuid()||'/original',
    jsonb_build_object('mimetype','image/png','size',1073741824) from quota_fixture;
set local role authenticated;
select set_config('request.jwt.claim.sub',(select u::text from quota_fixture),true);
do $$ declare f record; denied boolean; begin
  select * into f from quota_fixture;
  denied:=false;
  begin perform public.create_trip('Over limit'); exception when others then
    if sqlerrm<>'Trip quota exceeded' then raise; end if; denied:=true;
  end;
  assert denied,'Trip quota bypassed';
  denied:=false;
  begin perform public.save_place(f.p,f.t,'Over limit','Test','',55,37,jsonb_build_array(jsonb_build_object('id',gen_random_uuid()))); exception when others then
    if sqlerrm<>'Place quota exceeded' then raise; end if; denied:=true;
  end;
  assert denied,'Place quota bypassed';
  denied:=false;
  begin perform trip_private.can_upload_file(f.t||'/'||f.u||'/'||f.p||'/'||gen_random_uuid()||'/original'); exception when others then
    if sqlerrm<>'Storage quota exceeded' then raise; end if; denied:=true;
  end;
  assert denied,'Storage quota bypassed';
  -- Existing unreferenced originals remain readable at quota for safe upload retries.
  assert (select count(*)=1 from storage.objects where bucket_id='place-photos' and name like f.t||'/%'),'Quota hid existing own files';
end $$;
reset role;
select 'Trip, place and storage quota boundaries; existing file reads' as check_name,'passed' as result;
rollback;
