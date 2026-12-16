-- Apply once to a fresh Supabase project.
create table public.profiles (
 id uuid primary key references auth.users on delete cascade,
 display_name text not null check (length(trim(display_name)) between 1 and 80)
);
create table public.workspaces (
 id uuid primary key default gen_random_uuid(),
 name text not null check (length(trim(name)) between 1 and 80),
 created_at timestamptz not null default now()
);
create table public.workspace_members (
 workspace_id uuid references public.workspaces on delete cascade,
 user_id uuid references auth.users on delete cascade,
 role text not null check(role in ('owner','editor','viewer')),
 primary key(workspace_id,user_id)
);
create index member_accounts on public.workspace_members(user_id);
create table public.sales_imports (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.workspaces on delete cascade,
 filename text not null check(length(trim(filename)) between 1 and 255),
 created_at timestamptz not null default now(),
 created_by uuid default auth.uid() references auth.users on delete set null,
 unique(workspace_id,id)
);
create index recent_sales on public.sales_imports(workspace_id,created_at desc);
create table public.products (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.workspaces on delete cascade,
 name text not null check(length(trim(name)) between 1 and 60),
 category text not null check(length(trim(category)) between 1 and 60),
 unique(workspace_id,name,category), unique(workspace_id,id)
);
create table public.sales_records (
 workspace_id uuid not null,
 import_id uuid not null,
 product_id uuid not null,
 line int not null,
 day date not null check(day between date '0001-01-01' and date '9999-12-31'),
 units int not null check(units between 1 and 99999),
 price int not null check(price between 0 and 99999999),
 cost int not null check(cost between 0 and 99999999),
 primary key(import_id,line),
 foreign key(workspace_id,import_id) references public.sales_imports(workspace_id,id) on delete cascade,
 foreign key(workspace_id,product_id) references public.products(workspace_id,id)
);
create index sales_by_product on public.sales_records(workspace_id,product_id);
alter table public.workspace_members enable row level security;
alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.sales_imports enable row level security;
alter table public.products enable row level security;
alter table public.sales_records enable row level security;
revoke all on public.workspace_members,public.profiles,public.workspaces,public.sales_imports,public.products,public.sales_records from public,anon,authenticated;
grant select on public.workspace_members,public.profiles,public.workspaces,public.sales_imports,public.products,public.sales_records to authenticated;
grant insert,update on public.profiles to authenticated;
create policy personal on public.profiles for all to authenticated using(id=(select auth.uid())) with check(id=(select auth.uid()));
create policy membership on public.workspace_members for select to authenticated using(user_id=(select auth.uid()));
create policy businesses on public.workspaces for select to authenticated using(id in (select workspace_id from public.workspace_members));
create policy imports on public.sales_imports for select to authenticated using(workspace_id in (select workspace_id from public.workspace_members));
create policy catalog on public.products for select to authenticated using(workspace_id in (select workspace_id from public.workspace_members));
create policy sales on public.sales_records for select to authenticated using(workspace_id in (select workspace_id from public.workspace_members));

create index import_creator on public.sales_imports(created_by);
create schema vyntora_internal;
revoke all on schema vyntora_internal from public,anon;
grant usage on schema vyntora_internal to authenticated;
create function vyntora_internal.new_workspace(title text) returns uuid
language plpgsql security definer set search_path='' as $$
declare w uuid;
begin
 if auth.uid() is null then raise exception 'Sign in first'; end if;
 insert into public.workspaces(name) values(trim(title)) returning id into w;
 insert into public.workspace_members values(w,auth.uid(),'owner');
 return w;
end $$;

create function vyntora_internal.manage_member(w uuid, address text, access_level text) returns void
language plpgsql security definer set search_path='' as $$
declare target uuid;
begin
 if not exists(select 1 from public.workspace_members where workspace_id=w and user_id=auth.uid() and role='owner')
 or access_level not in ('viewer','editor','remove') then raise exception 'Owner access required'; end if;
 select id into target from auth.users where lower(email)=lower(trim(address)) and email_confirmed_at is not null;
 if target is null or target=auth.uid() then raise exception 'Enter a different, verified account'; end if;
 if access_level='remove' then
 delete from public.workspace_members where workspace_id=w and user_id=target and role!='owner';
 else
 insert into public.workspace_members as m values(w,target,access_level)
 on conflict(workspace_id,user_id) do update set role=excluded.role where m.role!='owner';
 end if;
end $$;

create function vyntora_internal.save_sales(w uuid, filename text, entries jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare batch uuid;
begin
 if not exists(select 1 from public.workspace_members where workspace_id=w and user_id=auth.uid() and role in ('owner','editor')) then raise exception 'Write access required'; end if;
 if entries is null or jsonb_array_length(entries) not between 1 and 10000 then raise exception 'Invalid row count'; end if;
 insert into public.sales_imports(workspace_id,filename) values(w,filename) returning id into batch;
 insert into public.products(workspace_id,name,category)
 select distinct w,x->>'product',x->>'category' from jsonb_array_elements(entries) x
 order by 2,3 on conflict(workspace_id,name,category) do nothing;
 insert into public.sales_records(workspace_id,import_id,product_id,line,day,units,price,cost)
 select w,batch,p.id,n,(x->>'day')::date,(x->>'units')::int,(x->>'price')::int,(x->>'cost')::int
 from jsonb_array_elements(entries) with ordinality as r(x,n)
 join public.products p on p.workspace_id=w and p.name=x->>'product' and p.category=x->>'category';
 if (select count(*)<>jsonb_array_length(entries) or sum(units::bigint*greatest(price,cost))>9007199254740991 from public.sales_records where import_id=batch)
 then raise exception 'Invalid sales data'; end if;
 return batch;
end $$;

revoke all on function vyntora_internal.new_workspace(text) from public,anon;
grant execute on function vyntora_internal.new_workspace(text) to authenticated;
create function public.new_workspace(title text) returns uuid
language sql security invoker set search_path='' as $$ select vyntora_internal.new_workspace(title) $$;
revoke all on function vyntora_internal.manage_member(uuid,text,text) from public,anon;
grant execute on function vyntora_internal.manage_member(uuid,text,text) to authenticated;
create function public.manage_member(w uuid,address text,access_level text) returns void
language sql security invoker set search_path='' as $$ select vyntora_internal.manage_member(w,address,access_level) $$;
revoke all on function vyntora_internal.save_sales(uuid,text,jsonb) from public,anon;
grant execute on function vyntora_internal.save_sales(uuid,text,jsonb) to authenticated;
create function public.save_sales(w uuid,filename text,entries jsonb) returns uuid
language sql security invoker set search_path='' as $$ select vyntora_internal.save_sales(w,filename,entries) $$;
-- A scalar JSON result avoids PostgREST's default 1,000-row cutoff.
create function public.read_sales(w uuid,batch uuid) returns jsonb
language sql stable security invoker set search_path='' as $$
 select jsonb_agg(jsonb_build_object('day',r.day,'product',p.name,'category',p.category,'units',r.units,'price',r.price,'cost',r.cost) order by r.day,r.line)
 from public.sales_records r join public.products p on p.id=r.product_id and p.workspace_id=r.workspace_id
 where r.workspace_id=w and r.import_id=batch
$$;
revoke all on function public.new_workspace(text),public.manage_member(uuid,text,text),public.save_sales(uuid,text,jsonb),public.read_sales(uuid,uuid) from public,anon;
grant execute on function public.new_workspace(text),public.manage_member(uuid,text,text),public.save_sales(uuid,text,jsonb),public.read_sales(uuid,uuid) to authenticated;
