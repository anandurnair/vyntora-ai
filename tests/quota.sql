begin;
insert into auth.users(id,email) values('00000000-0000-4000-8000-000000000009','quotatest@example.invalid');
insert into vyntora_internal.ai_budget values('00000000-0000-4000-8000-000000000009',0,0,floor(extract(epoch from statement_timestamp())/86400),199);
set local role authenticated;
do $$ begin
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000009',true);
 if not public.consume_ai() then raise exception 'request 200 failed'; end if;
 if public.consume_ai() then raise exception 'request 201 passed'; end if;
 if has_function_privilege('anon','public.consume_ai()','execute') or has_table_privilege('anon','public.business_memory','select') then
   raise exception 'anonymous privilege';
 end if;
end $$;
rollback;
