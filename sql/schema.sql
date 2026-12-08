-- ═══════════════════════════════════════════════════════════════
-- AI GROWTH AGENCY — SUPABASE SCHEMA (with pgvector)
-- Run this ONCE in Supabase SQL Editor before starting the app.
-- ═══════════════════════════════════════════════════════════════

-- ── Enable pgvector (for content cluster embeddings) ──
create extension if not exists vector;

-- ═══════════════════════════════════════════════════════════════
-- ARTICLES — main content table
-- ═══════════════════════════════════════════════════════════════
create table if not exists articles (
  id uuid primary key default gen_random_uuid(),
  keyword text not null,
  niche text,
  country text default 'US',
  title text not null,
  meta_description text,
  content text not null,
  ai_score numeric(5,2),
  quality_score integer,
  status text default 'draft',  -- draft | needs_review | approved | rejected | published
  products jsonb default '[]'::jsonb,
  pins jsonb default '[]'::jsonb,
  video_script jsonb default '{}'::jsonb,
  geo jsonb default '{}'::jsonb,
  wp_post_id bigint,
  wp_link text,
  embedding vector(768),  -- pgvector: for internal linking
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists idx_articles_status on articles(status);
create index if not exists idx_articles_keyword on articles(keyword);
create index if not exists idx_articles_country on articles(country);
create index if not exists idx_articles_created on articles(created_at desc);

-- Vector index for fast similarity search (pgvector cosine distance)
create index if not exists idx_articles_embedding on articles
  using ivfflat (embedding vector_cosine_ops) with (lists = 100);

-- Auto-update updated_at
create or replace function update_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_articles_updated on articles;
create trigger trg_articles_updated before update on articles
  for each row execute function update_updated_at();

-- ═══════════════════════════════════════════════════════════════
-- BACKLINK OPPORTUNITIES — saved results from Backlink Agent
-- ═══════════════════════════════════════════════════════════════
create table if not exists backlink_opportunities (
  id uuid primary key default gen_random_uuid(),
  keyword text not null,
  country text default 'US',
  competitor_domains jsonb default '[]'::jsonb,
  opportunities jsonb default '[]'::jsonb,
  high_authority jsonb default '[]'::jsonb,
  multi_competitor jsonb default '[]'::jsonb,
  summary jsonb default '{}'::jsonb,
  created_at timestamptz default now()
);

create index if not exists idx_backlinks_created on backlink_opportunities(created_at desc);

-- ═══════════════════════════════════════════════════════════════
-- ADSENSE AUDITS — site readiness checks
-- ═══════════════════════════════════════════════════════════════
create table if not exists adsense_audits (
  id uuid primary key default gen_random_uuid(),
  site_url text not null,
  score integer,
  ready_to_apply boolean default false,
  checks jsonb default '[]'::jsonb,
  critical_failures jsonb default '[]'::jsonb,
  next_actions jsonb default '[]'::jsonb,
  stats jsonb default '{}'::jsonb,
  created_at timestamptz default now()
);

create index if not exists idx_adsense_created on adsense_audits(created_at desc);

-- ═══════════════════════════════════════════════════════════════
-- COST LOG — every API call recorded for spend tracking
-- ═══════════════════════════════════════════════════════════════
create table if not exists cost_logs (
  id uuid primary key default gen_random_uuid(),
  service text not null,
  cost_usd numeric(10,6) not null,
  meta jsonb default '{}'::jsonb,
  created_at timestamptz default now()
);

create index if not exists idx_costs_created on cost_logs(created_at desc);
create index if not exists idx_costs_service on cost_logs(service);

-- ═══════════════════════════════════════════════════════════════
-- AGENT RUNS — audit log of every agent execution
-- ═══════════════════════════════════════════════════════════════
create table if not exists agent_runs (
  id uuid primary key default gen_random_uuid(),
  job_id text,
  agent text not null,
  input jsonb default '{}'::jsonb,
  output jsonb default '{}'::jsonb,
  status text default 'running', -- running | success | failed
  error text,
  duration_ms integer,
  created_at timestamptz default now()
);

create index if not exists idx_runs_agent on agent_runs(agent);
create index if not exists idx_runs_created on agent_runs(created_at desc);

-- ═══════════════════════════════════════════════════════════════
-- STORAGE BUCKETS — for images & pins
-- ═══════════════════════════════════════════════════════════════
insert into storage.buckets (id, name, public)
values ('images', 'images', true)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('pins', 'pins', true)
on conflict (id) do nothing;

-- ═══════════════════════════════════════════════════════════════
-- ROW LEVEL SECURITY (RLS)
-- Since this is single-user personal tool, disable for service_role
-- (service_role bypasses RLS anyway). Enable only if you add auth later.
-- ═══════════════════════════════════════════════════════════════
-- (Intentionally no RLS policies — personal tool, service_role only.)
