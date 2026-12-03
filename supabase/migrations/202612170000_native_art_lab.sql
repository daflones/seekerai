begin;

-- Snapshots and samples are internal to the admin lab, not customer posts.
create table public.art_lab_cases (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.social_workspaces on delete cascade,
  snapshot jsonb not null,
  created_at timestamptz not null default now()
);
create table public.art_lab_samples (
  id uuid primary key,
  case_id uuid not null references public.art_lab_cases on delete cascade,
  mode text not null check (mode in ('A','B','C')),
  parent_id uuid references public.art_lab_samples,
  status text not null default 'started' check (status in ('started','done','failed')),
  trace jsonb not null default '{}',
  approved boolean,
  billed_usd numeric check (billed_usd >= 0),
  created_at timestamptz not null default now()
);
create index art_lab_samples_case_idx on public.art_lab_samples(case_id, created_at);
alter table public.art_lab_cases enable row level security;
alter table public.art_lab_samples enable row level security;
revoke all on public.art_lab_cases, public.art_lab_samples from anon, authenticated;
grant select,insert,update on public.art_lab_cases, public.art_lab_samples to service_role;
insert into storage.buckets(id,name,public) values ('art-lab','art-lab',false);
commit;
