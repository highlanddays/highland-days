create table public.perf_reports (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  build text not null check (char_length(build) between 1 and 40),
  area text not null check (char_length(area) between 1 and 40),
  tier text not null check (tier in ('low', 'balanced', 'high')),
  relief smallint not null check (relief between 0 and 10),
  fps_cap smallint not null check (fps_cap between 0 and 240),
  gpu text not null check (char_length(gpu) <= 120),
  touch boolean not null,
  screen text not null check (char_length(screen) <= 24),
  seconds integer not null check (seconds between 1 and 86400),
  frames integer not null check (frames between 1 and 10000000),
  fps real not null check (fps >= 0 and fps <= 1000),
  p95 real not null check (p95 >= 0 and p95 <= 10000),
  worst real not null check (worst >= 0 and worst <= 600000),
  janks integer not null check (janks between 0 and 10000000),
  jank_area integer not null check (jank_area >= 0),
  jank_shader integer not null check (jank_shader >= 0),
  jank_other integer not null check (jank_other >= 0)
);

create index perf_reports_created_at on public.perf_reports (created_at);

alter table public.perf_reports enable row level security;

grant insert on public.perf_reports to anon, authenticated;

create policy "kirim laporan performa anonim" on public.perf_reports
  for insert to anon, authenticated
  with check (created_at > now() - interval '5 minutes');

create view public.perf_summary with (security_invoker = true) as
select
  date_trunc('day', created_at) as day,
  tier,
  touch,
  gpu,
  count(*) as reports,
  round(avg(fps)::numeric, 1) as fps,
  round(avg(p95)::numeric, 1) as p95,
  round(sum(janks)::numeric / greatest(sum(seconds), 1) * 60, 2) as janks_per_minute,
  round(avg(relief)::numeric, 2) as relief
from public.perf_reports
group by 1, 2, 3, 4;

revoke all on public.perf_summary from anon, authenticated;

create extension if not exists pg_cron;

select cron.schedule(
  'hapus-laporan-performa-lama',
  '17 3 * * *',
  $$delete from public.perf_reports where created_at < now() - interval '90 days'$$
);
