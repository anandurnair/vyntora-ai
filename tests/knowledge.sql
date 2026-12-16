begin;
insert into auth.users(id,email,email_confirmed_at) values
 ('00000000-0000-4000-8000-000000000001','first@example.invalid',now()),
 ('00000000-0000-4000-8000-000000000002','second@example.invalid',now());
set local role authenticated;
do $$
declare w uuid; doc uuid; chunks jsonb; v extensions.vector;
begin
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
 w:=public.new_workspace('Shop');
 v:=array_fill(1::real,array[384])::extensions.vector;
 chunks:=jsonb_build_array(jsonb_build_object('embedding',v::text,'page',2,'passage','Policy'));
 doc:=public.index_document(w,'policy.pdf',chunks);
 if not exists(select from public.search_documents(w,v) where page=2) then raise exception 'No match'; end if;
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
 if exists(select from public.search_documents(w,v)) then raise exception 'Tenant leak'; end if;
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
 perform public.manage_member(w,'second@example.invalid','viewer');
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
 if not exists(select from public.search_documents(w,v)) then raise exception 'Viewer blocked'; end if;
 begin
 perform public.index_document(w,'blocked',chunks);
 raise exception 'Viewer wrote';
 exception when insufficient_privilege then null; end;
 delete from public.documents where id=doc;
 if found then raise exception 'Viewer deleted'; end if;
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
 delete from public.documents where id=doc;
 if exists(select from public.search_documents(w,v)) then raise exception 'Delete failed'; end if;
end $$;
rollback;
