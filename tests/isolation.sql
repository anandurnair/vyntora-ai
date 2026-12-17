begin;
insert into auth.users(id,email,email_confirmed_at) values
 ('00000000-0000-4000-8000-000000000001','first@example.invalid',now()),
 ('00000000-0000-4000-8000-000000000002','second@example.invalid',now());
set local role authenticated;
do $$
declare w uuid; batch uuid; payload jsonb;
begin
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
 w:=public.new_workspace('Shop');
 insert into public.business_memory(workspace_id,goal) values(w,'private');
 insert into public.business_memory(workspace_id,goal) values(w,'updated')
 on conflict(workspace_id,user_id) do update set goal=excluded.goal;
 if not exists(select from public.business_memory where workspace_id=w and goal='updated') then raise exception 'memory missing';end if;
 for i in 1..12 loop
 if not public.consume_ai() then raise exception 'quota refused';end if;
 end loop;
 if public.consume_ai() then raise exception 'limit bypassed';end if;
 payload:='[{"day":"2026-01-01","price":10000,"cost":6000,"units":3,"product":"Arc","category":"Audio"}]';
 batch:=public.save_sales(w,'sales.csv',payload);
 if public.read_sales(w,batch) is distinct from payload then raise exception 'Read failed'; end if;
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
 if not public.consume_ai() then raise exception 'quota leaked';end if;
 begin
 insert into public.business_memory(workspace_id,goal) values(w,'blocked');
 raise exception 'outsider memory';
 exception when insufficient_privilege then null;end;
 if public.read_sales(w,batch) is not null or exists(select from public.workspaces where id=w) then raise exception 'Isolation failed'; end if;
 begin
 perform public.save_sales(w,'blocked',payload);
 raise exception 'Outsider wrote';
 exception when raise_exception then if sqlerrm!='Write access required' then raise; end if; end;
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
 perform public.manage_member(w,'second@example.invalid','viewer');
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
 if public.read_sales(w,batch) is distinct from payload then raise exception 'Viewer failed'; end if;
 begin
 perform public.save_sales(w,'blocked',payload);
 raise exception 'Viewer wrote';
 exception when raise_exception then if sqlerrm!='Write access required' then raise; end if; end;
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
 perform public.manage_member(w,'second@example.invalid','editor');
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
 if exists(select from public.business_memory where workspace_id=w) then raise exception 'member read private goal';end if;
 insert into public.business_memory(workspace_id,goal) values(w,'different');
 perform public.save_sales(w,'editor.csv',payload);
end $$;
rollback;
