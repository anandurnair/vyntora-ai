create table public.business_memory (
 workspace_id uuid not null,
 user_id uuid not null default auth.uid(),
 industry text not null default '' check(length(industry)<=140),
 audience text not null default '' check(length(audience)<=140),
 goal text not null default '' check(length(goal)<=140),
 primary key(workspace_id,user_id),
 foreign key(workspace_id,user_id) references public.workspace_members(workspace_id,user_id) on delete cascade
);
alter table public.business_memory enable row level security;
revoke all on public.business_memory from public,anon,authenticated;
grant select,insert,update,delete on public.business_memory to authenticated;
create policy own_memory on public.business_memory for all to authenticated
 using(user_id=(select auth.uid()) and workspace_id in (select workspace_id from public.workspace_members))
 with check(user_id=(select auth.uid()) and workspace_id in (select workspace_id from public.workspace_members));

create table vyntora_internal.ai_budget (
 account uuid primary key references auth.users on delete cascade,
 minute_start bigint not null, minute_used int not null,
 day_start bigint not null, day_used int not null
);
revoke all on vyntora_internal.ai_budget from public,anon,authenticated;
create function vyntora_internal.consume_ai() returns boolean
language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid();
 m bigint:=floor(extract(epoch from statement_timestamp())/60);
 d bigint:=m/1440;
begin
 if uid is null then return false; end if;
 insert into vyntora_internal.ai_budget as b values(uid,m,1,d,1)
 on conflict(account) do update set
 minute_start=m,minute_used=case when b.minute_start=m then b.minute_used+1 else 1 end,
 day_start=d,day_used=case when b.day_start=d then b.day_used+1 else 1 end
 where (b.minute_start<m or (b.minute_start=m and b.minute_used<12))
 and (b.day_start<d or (b.day_start=d and b.day_used<200));
 return found;
end $$;
create function public.consume_ai() returns boolean language sql security invoker set search_path=''
as $$ select vyntora_internal.consume_ai() $$;
revoke all on function public.consume_ai(),vyntora_internal.consume_ai() from public,anon;
grant execute on function public.consume_ai(),vyntora_internal.consume_ai() to authenticated;
