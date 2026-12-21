alter table public.perf_reports
  add column p99 real not null default 0 check (p99 >= 0 and p99 <= 10000),
  add column jank_ms smallint not null default 50 check (jank_ms between 1 and 1000),
  add column jank_chunk integer not null default 0 check (jank_chunk >= 0),
  add column jank_upload integer not null default 0 check (jank_upload >= 0),
  add column jank_gpu integer not null default 0 check (jank_gpu >= 0);

drop view public.perf_summary;

create view public.perf_summary with (security_invoker = true) as
select
  date_trunc('day', created_at) as day,
  tier,
  touch,
  gpu,
  count(*) as reports,
  round(avg(fps)::numeric, 1) as fps,
  round(avg(p95)::numeric, 1) as p95,
  round(avg(p99)::numeric, 1) as p99,
  round(sum(janks)::numeric / greatest(sum(seconds), 1) * 60, 2) as janks_per_minute,
  round(avg(relief)::numeric, 2) as relief,
  sum(jank_area) as jank_area,
  sum(jank_shader) as jank_shader,
  sum(jank_chunk) as jank_chunk,
  sum(jank_upload) as jank_upload,
  sum(jank_gpu) as jank_gpu,
  sum(jank_other) as jank_other
from public.perf_reports
group by 1, 2, 3, 4;

revoke all on public.perf_summary from anon, authenticated;
