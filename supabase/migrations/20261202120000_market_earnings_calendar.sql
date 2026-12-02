-- Earnings calendar, shared by AXE Companion and Trading OS.
-- Filled by /api/cron/earnings-calendar-sync (Finnhub /calendar/earnings),
-- read by signed-in users. Writes only through the service role.

create table if not exists public.market_earnings_calendar (
  symbol text not null,
  report_date date not null,
  hour text check (hour in ('bmo', 'amc', 'dmh')),
  quarter integer,
  fiscal_year integer,
  eps_estimate double precision,
  eps_actual double precision,
  revenue_estimate double precision,
  revenue_actual double precision,
  source text not null default 'finnhub',
  fetched_at timestamptz not null default now(),
  primary key (symbol, report_date)
);

create index if not exists market_earnings_calendar_date_idx
  on public.market_earnings_calendar (report_date);

alter table public.market_earnings_calendar enable row level security;

drop policy if exists market_earnings_calendar_read_authenticated on public.market_earnings_calendar;
create policy market_earnings_calendar_read_authenticated
  on public.market_earnings_calendar
  for select
  to authenticated
  using (true);

-- Every six hours, offset from the other jobs. Same dispatcher as the rest
-- (axe_ops.dispatch_cron reads CRON_SECRET from Vault).
do $$
begin
  if exists (select 1 from cron.job where jobname = 'axe-companion-earnings-calendar-sync') then
    perform cron.unschedule('axe-companion-earnings-calendar-sync');
  end if;
  perform cron.schedule(
    'axe-companion-earnings-calendar-sync',
    '47 */6 * * *',
    $cmd$SELECT axe_ops.dispatch_cron('axe-companion-earnings-calendar-sync', '/api/cron/earnings-calendar-sync');$cmd$
  );
end
$$;
