create extension if not exists vector with schema extensions;

create table public.documents (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.workspaces on delete cascade,
 filename text not null check (length(trim(filename)) between 1 and 200),
 created_at timestamptz not null default now(),
 unique(workspace_id,id)
);
create table public.document_chunks (
 workspace_id uuid not null,
 document_id uuid not null,
 position int not null check(position between 1 and 80),
 page int not null check(page between 1 and 50),
 passage text not null check(length(trim(passage)) between 1 and 1500),
 embedding extensions.vector(384) not null,
 primary key(workspace_id,document_id,position),
 foreign key(workspace_id,document_id) references public.documents(workspace_id,id) on delete cascade
);
alter table public.documents enable row level security;
alter table public.document_chunks enable row level security;
revoke all on public.documents, public.document_chunks from public,anon,authenticated;
grant select,insert,delete on public.documents to authenticated;
grant select,insert on public.document_chunks to authenticated;

create policy read_docs on public.documents for select to authenticated
 using(workspace_id in (select workspace_id from public.workspace_members));
create policy read_chunks on public.document_chunks for select to authenticated
 using(workspace_id in (select workspace_id from public.workspace_members));
create policy add_docs on public.documents for insert to authenticated
 with check(workspace_id in (select workspace_id from public.workspace_members where role in ('owner','editor')));
create policy add_chunks on public.document_chunks for insert to authenticated
 with check(workspace_id in (select workspace_id from public.workspace_members where role in ('owner','editor')));
create policy remove_docs on public.documents for delete to authenticated
 using(workspace_id in (select workspace_id from public.workspace_members where role in ('owner','editor')));

create function public.index_document(w uuid, filename text, chunks jsonb) returns uuid
language plpgsql security invoker set search_path='' as $$
declare doc uuid;
begin
 if coalesce(jsonb_array_length(chunks),0) not between 1 and 80 then
  raise exception 'Expected 1 to 80 passages';
 end if;
 insert into public.documents(workspace_id,filename) values(w,filename) returning id into doc;
 insert into public.document_chunks(workspace_id,document_id,position,page,passage,embedding)
 select w,doc,n,(item->>'page')::int,item->>'passage',(item->>'embedding')::extensions.vector
 from jsonb_array_elements(chunks) with ordinality as items(item,n);
 return doc;
end $$;

create function public.search_documents(w uuid, query_vector extensions.vector)
returns table(document_id uuid, filename text, page int, passage text, score float8)
language sql stable security invoker set search_path='' as $$
 select d.id,d.filename,c.page,c.passage,1-(c.embedding operator(extensions.<=>) query_vector) as score
 from public.document_chunks c join public.documents d on d.workspace_id=c.workspace_id and d.id=c.document_id
 where c.workspace_id=w and (c.embedding operator(extensions.<=>) query_vector) <= 0.65
 order by c.embedding operator(extensions.<=>) query_vector
 limit 4
$$;
revoke all on function public.index_document(uuid,text,jsonb),public.search_documents(uuid,extensions.vector) from public,anon;
grant execute on function public.index_document(uuid,text,jsonb),public.search_documents(uuid,extensions.vector) to authenticated;
