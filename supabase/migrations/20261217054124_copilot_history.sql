create table public.copilot_turns (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null,
 report_id uuid not null,
 user_id uuid not null default auth.uid() references auth.users on delete cascade,
 created_at timestamptz not null default now(),
 question text not null check(length(trim(question)) between 1 and 500),
 response jsonb not null check(jsonb_typeof(response)='object' and octet_length(response::text)<=60000),
 foreign key(workspace_id,report_id) references public.sales_imports(workspace_id,id) on delete cascade
);
create index copilot_personal_history on public.copilot_turns(user_id,workspace_id,report_id,created_at desc);
create index copilot_report on public.copilot_turns(workspace_id,report_id);
alter table public.copilot_turns enable row level security;
revoke all on public.copilot_turns from public,anon,authenticated;
grant select, delete on public.copilot_turns to authenticated;
grant insert(workspace_id,report_id,question,response) on public.copilot_turns to authenticated;
create policy own_conversation on public.copilot_turns for all to authenticated
 using(user_id=(select auth.uid()) and workspace_id in (select workspace_id from public.workspace_members))
 with check(user_id=(select auth.uid()) and workspace_id in (select workspace_id from public.workspace_members));
