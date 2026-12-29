-- Only the published question bank belongs here. Accounts and attempts stay on Neon.
create table public.apexjee_bank_metadata (
  singleton boolean primary key default true check (singleton),
  chapters jsonb not null check (jsonb_typeof(chapters) = 'array'),
  papers jsonb not null check (jsonb_typeof(papers) = 'array')
);

create table public.apexjee_questions (
  id text primary key,
  sequence_no integer not null unique check (sequence_no >= 0),
  chapter smallint not null check (chapter >= 0),
  ordinal integer not null check (ordinal >= 0),
  paper smallint not null check (paper >= 0),
  mode text not null check (mode in ('single','multi','numeric','review')),
  topic text not null,
  item jsonb not null check (
    jsonb_typeof(item) = 'object' and item ?& array['stem','options','steps','answer']
  ),
  unique (chapter, ordinal)
);

alter table public.apexjee_bank_metadata enable row level security;
alter table public.apexjee_questions enable row level security;

create policy "Read public exam metadata" on public.apexjee_bank_metadata
  for select to anon, authenticated using (true);
create policy "Read public exam questions" on public.apexjee_questions
  for select to anon, authenticated using (true);

-- The published index uses paper order. Chapters use the original item offsets.
create view public.apexjee_question_index with (security_invoker = true) as
  select m.chapters, m.papers, (
    select jsonb_agg(jsonb_build_array(q.id, q.chapter, q.paper, q.mode, q.ordinal, q.topic)
                     order by q.sequence_no)
    from public.apexjee_questions q
  ) as entries
  from public.apexjee_bank_metadata m;

revoke all on public.apexjee_questions, public.apexjee_bank_metadata,
  public.apexjee_question_index from public, anon, authenticated;
grant select on public.apexjee_questions, public.apexjee_bank_metadata,
  public.apexjee_question_index to anon, authenticated;
notify pgrst, 'reload schema';
