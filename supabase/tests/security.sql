-- Database authorization regression test. Run as postgres in SQL Editor.
-- Fixtures exist only inside this transaction. No real files are uploaded.
-- Assertions run as anon/authenticated, not as the administrator.
-- ROLLBACK removes every test user, trip, place and storage metadata row.
begin;
create temp table security_fixture as select gen_random_uuid() a,gen_random_uuid() b,gen_random_uuid() c,
  gen_random_uuid() trip,gen_random_uuid() place_a,gen_random_uuid() place_b,gen_random_uuid() photo;
create temp table security_results (check_name text);
grant select on security_fixture to anon,authenticated;
grant insert,select on security_results to anon,authenticated;
insert into auth.users(id,aud,role,email) select id,'authenticated','authenticated',id::text||'@security-test.invalid'
  from security_fixture cross join lateral unnest(array[a,b,c]) id;
insert into public.profiles(id,display_name) select id,'Security fixture'
  from security_fixture cross join lateral unnest(array[a,b,c]) id;
insert into public.trips(id,owner_id,title) select trip,a,'Security fixture' from security_fixture;
insert into public.trip_members(trip_id,user_id) select trip,id from security_fixture cross join lateral unnest(array[a,b]) id;
insert into public.places(id,trip_id,author_id,title,description,lat,lng)
  select place_a,trip,a,'Fixture A','Test only',55,37 from security_fixture union all
  select place_b,trip,b,'Fixture B','Test only',55,37 from security_fixture;
insert into public.place_photos(id,place_id,position,original_path,thumbnail_path,mime_type,byte_size)
  select photo,place_a,1,trip||'/'||a||'/'||place_a||'/'||photo||'/original',
    trip||'/'||a||'/'||place_a||'/'||photo||'/thumbnail.png','image/png',100 from security_fixture;
insert into storage.objects(bucket_id,name,metadata)
  select 'place-photos',trip||'/'||a||'/'||place_a||'/'||photo||'/original','{"mimetype":"image/png","size":100}'::jsonb from security_fixture;

set local role anon;
do $$ declare denied boolean:=false; begin
  begin perform 1 from public.trips; exception when insufficient_privilege then denied:=true; end;
  assert denied,'Guest must not read trips';
  denied:=false;
  begin perform public.create_trip('Forbidden'); exception when insufficient_privilege then denied:=true; end;
  assert denied,'Guest must not execute privileged RPC';
  insert into security_results values('Guest: table and RPC denied');
end $$;
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub',(select c::text from security_fixture),true);
do $$ declare f record; begin
  select * into f from security_fixture;
  assert (select count(*)=0 from public.trips where id=f.trip),'Outsider can read trip';
  assert (select count(*)=0 from public.places where id=f.place_a),'Outsider can read place';
  assert (select count(*)=0 from public.place_photos where id=f.photo),'Outsider can read photos';
  assert (select count(*)=0 from public.profiles where id=f.a),'Outsider can read profile';
  assert (select count(*)=0 from storage.objects where bucket_id='place-photos' and name like f.trip||'/%'),'Outsider can read file';
  insert into security_results values('Outsider: trip, place, profile, photo and storage hidden');
end $$;

select set_config('request.jwt.claim.sub',(select b::text from security_fixture),true);
do $$ declare f record; denied boolean:=false; affected integer; begin
  select * into f from security_fixture;
  assert (select count(*)=1 from public.trips where id=f.trip),'Member cannot read trip';
  assert (select count(*)=1 from storage.objects where bucket_id='place-photos' and name like f.trip||'/%'),'Member cannot read referenced file';
  begin perform public.add_trip_member(f.trip,f.c); exception when others then
    if sqlerrm not like 'Only trip owner%' then raise; end if; denied:=true;
  end;
  assert denied,'Non-owner added member';
  denied:=false;
  begin perform public.save_place(f.place_a,f.trip,'Forbidden','Forbidden','',55,37,jsonb_build_array(jsonb_build_object('id',f.photo))); exception when others then
    if sqlerrm not like 'Only author%' then raise; end if; denied:=true;
  end;
  assert denied,'Member changed another author place';
  delete from public.places where id=f.place_a; get diagnostics affected=row_count;
  assert affected=0,'Member deleted another author place';
  denied:=false;
  begin insert into public.votes(place_id,user_id,value) values(f.place_a,f.a,1); exception when insufficient_privilege then denied:=true; end;
  assert denied,'Vote user ID spoofing allowed';
  denied:=false;
  begin insert into public.votes(place_id,user_id,value) values(f.place_b,f.b,1); exception when insufficient_privilege then denied:=true; end;
  assert denied,'Self voting allowed';
  insert into public.votes(place_id,user_id,value) values(f.place_a,f.b,1);
  assert (select count(*)=1 from public.votes where place_id=f.place_a and user_id=f.b),'Member vote missing';
  denied:=false;
  begin insert into storage.objects(bucket_id,name,metadata) values('place-photos',f.trip||'/'||f.a||'/'||f.place_a||'/'||gen_random_uuid()||'/original','{"mimetype":"image/png","size":100}'); exception when insufficient_privilege then denied:=true; end;
  assert denied,'File owner spoofing allowed';
  begin
    delete from storage.objects where bucket_id='place-photos' and name like f.trip||'/%'; get diagnostics affected=row_count;
  exception when insufficient_privilege then affected:=0; -- Managed Storage also rejects raw SQL deletes.
  end;
  assert affected=0,'Referenced foreign file deleted';
  insert into security_results values('Member: read/vote allowed; foreign write, membership, self-vote and file spoofing denied');
end $$;

select set_config('request.jwt.claim.sub',(select a::text from security_fixture),true);
do $$ declare f record; affected integer; begin
  select * into f from security_fixture;
  begin
    delete from storage.objects where bucket_id='place-photos' and name like f.trip||'/%'; get diagnostics affected=row_count;
  exception when insufficient_privilege then affected:=0; -- Managed Storage also rejects raw SQL deletes.
  end;
  assert affected=0,'Author deleted a still referenced file';
  perform public.add_trip_member(f.trip,f.c);
  assert exists(select 1 from public.trip_members where trip_id=f.trip and user_id=f.c),'Owner cannot add member';
  perform public.remove_trip_member(f.trip,f.b);
  insert into security_results values('Owner: membership allowed; referenced file deletion denied');
end $$;

select set_config('request.jwt.claim.sub',(select b::text from security_fixture),true);
do $$ declare f record; begin
  select * into f from security_fixture;
  assert (select count(*)=0 from public.trips where id=f.trip),'Revoked member can read trip';
  assert (select count(*)=0 from public.places where id=f.place_a),'Revoked member can read place';
  assert (select count(*)=0 from storage.objects where bucket_id='place-photos' and name like f.trip||'/%'),'Revoked member can read file';
  insert into security_results values('Removed member: fresh database reads denied');
end $$;
reset role;
select check_name,'passed' as result from security_results;
rollback;
