# AXE Companion — cron runbook (VPS + pg_cron)

Production runs on the IONOS Ubuntu host (`www.axecompanion.com`). `vercel.json`
was deleted in PR #108. The broadcast feed stopped on 2026-07-06 and the
briefings on 2026-07-18 because those jobs never ran on this host.

Scheduling now lives inside Supabase, using the same `pg_cron` + `pg_net`
mechanism AXE Core already uses for its two memory jobs. That is deliberate:
it survives a VPS restart, it does not depend on the owner's Mac being awake,
and AXE Core can manage it as the ecosystem's cron manager.

```
pg_cron (Supabase)  ──►  axe_ops.dispatch_cron(job, path)
                              │  reads CRON_SECRET from Supabase Vault
                              ▼
                    pg_net  ──► https://www.axecompanion.com/api/cron/<job>
                                Authorization: Bearer <CRON_SECRET>
```

## One remaining step: the shared secret

`dispatch_cron` reads the secret from Vault under the name
`axe_companion_cron_secret`. Until it exists, every job logs a skip and makes no
network call — nothing breaks, nothing runs.

Insert the **same value** that `CRON_SECRET` has on the VPS. Run this in the
Supabase SQL editor (the value never has to leave that window).

> **Replace the whole quoted string, angle brackets included.** They are a
> placeholder, not syntax. Pasting `'<CRON_SECRET van je VPS>'` verbatim stores
> that text as the secret, Vault returns an id as if it worked, and every job
> then fails with a plain `401` that looks exactly like a wrong key.
> `dispatch_cron` now detects that shape and reports
> `vault_secret_is_placeholder:` in `cron_health` instead of calling the app.

```sql
select vault.create_secret(
  'PASTE_THE_VPS_CRON_SECRET_HERE',
  'axe_companion_cron_secret',
  'Shared bearer for /api/cron/* on the VPS'
);
```

If a secret already exists under that name — including a placeholder — do **not**
run `create_secret` again; that adds a second row. Replace the value instead:

```sql
select vault.update_secret(
  (select id from vault.secrets where name = 'axe_companion_cron_secret'),
  'NEW_VALUE'
);
```

## Verifying it works

Fire one job by hand and read the response back:

The Supabase SQL editor only renders the result of the **last** statement, so
run these as two separate executions or the HTTP result is hidden by whatever
follows it:

```sql
select axe_ops.dispatch_cron('manual-check', '/api/cron/intel-warmup');
```

```sql
select status_code, left(content, 300)
from net._http_response
order by id desc
limit 1;
```

`401 {"error":"unauthorized"}` means the secret does not match the VPS.
`200` means the chain is live.

Then confirm the data actually lands:

```sql
select max(created_at) from axe_broadcast_feed;   -- should move within 10 min
select max(created_at) from axe_daily_briefings;  -- should move within a day
```

## Is the secret the same on both sides?

Every `/api/cron/*` route answers `401` both when `CRON_SECRET` is missing on the
host and when the caller's value is wrong. From outside those are
indistinguishable and they need opposite fixes, so compare the two sides
directly. Neither reveals the secret — they return the same non-reversible
digest, and equal digests mean equal strings.

Vault side:

```sql
select * from axe_ops.cron_secret_fingerprint();
```

Host side:

```bash
curl -s https://www.axecompanion.com/api/debug/cron-health
```

Read it like this:

| What you see | What it means |
|---|---|
| `cron_secret_configured: false` | The VPS has no `CRON_SECRET`. No value in Vault will ever work — set it on the host first. |
| Both configured, **different** fingerprints | Two different strings. Copy the host's value into Vault. |
| Both configured, **same** fingerprint | They match. A remaining 401 is something else. |
| `had_surrounding_whitespace: true` | The host's value has stray whitespace the routes compare literally. |

The digest implementations were checked against each other: `hello` gives
`4f9f2cab2e558763` on both sides.

> `/api/debug/cron-health` only exists once the host runs a build that contains
> it. If it 404s, production is still on older code.

## Day-to-day health

```sql
select * from axe_ops.cron_health;
```

One row per job with its schedule, last dispatch, last skip reason, and the last
HTTP status the VPS returned. The two-month outage was invisible precisely
because nothing reported it — this is the thing to check first when a feed looks
stale.

## The jobs

| Job | Schedule (UTC) | Route |
|---|---|---|
| `axe-companion-mt5-sync` | `*/10 * * * *` | `/api/cron/mt5-sync` |
| `axe-companion-axe-watcher` | `*/15 * * * *` | `/api/cron/axe-watcher` |
| `axe-companion-intel-warmup` | `*/30 * * * *` | `/api/cron/intel-warmup` |
| `axe-companion-daily-briefing` | `*/15 4-11 * * *` | `/api/cron/daily-briefing` |
| `axe-companion-weekly-briefing` | `*/15 4-11 * * 1` | `/api/cron/weekly-briefing` |
| `axe-companion-cockpit-snapshots` | `30 6 * * *` | `/api/cron/cockpit-snapshots` |
| `axe-companion-knowledge-sync` | `0 5 * * 0` | `/api/cron/knowledge-sync` |
| `axe-companion-intel-correlate` | `5 * * * *` | `/api/cron/intel-correlate` |
| `axe-companion-journal-sweep` | `25 * * * *` | `/api/cron/journal-sweep` |
| `axe-companion-user-knowledge-sync` | `40 5 * * *` | `/api/cron/user-knowledge-sync` |
| `axe-companion-price-alerts` | `* * * * *` | `/api/cron/price-alerts` (price alerts for every user; the watcher still checks them too, a firing is claimed once) |
| `congress-trades-sync` (IONOS crontab only) | `20 6 * * *` | `/api/cron/congress-trades-sync` |

The original Vercel schedules (minus the retired Krater feed-sync) are already
written in UTC. `axe-companion-krater-feed-sync` is paused in production and
unscheduled by migration `20261017140000`; do not list or re-enable it.
`intel-correlate` is new here: its route has always existed but was never
in `vercel.json`, so it would not have run even on Vercel.

### journal-sweep

Added 2026-10-10. AXE's auto-journaling used to run only as a side effect of a
successful MT5 sync, so anything that closed while sync was broken stayed
unjournaled forever — nothing ever looked back. The sweep is that backward
glance: every hour it finds closed trades from the last seven days with no AXE
label and scores them, whatever happened to the sync.

Registered 2026-10-10, after the build containing `/api/cron/journal-sweep`
went live. Registering it before that would have dispatched into a 404 every
hour. Two steps, because the table and pg_cron are separate:

```sql
-- 1. The job definition. `app` is NOT NULL and the unique key is (app, name) —
--    an insert without `app`, or an `on conflict (name)`, fails.
insert into axe_ops.cron_job (app, name, path, schedule, owner, enabled, description)
values ('companion', 'journal-sweep', '/api/cron/journal-sweep', '25 * * * *', 'pg_cron', true,
        'Catch-up: closed trades from the last 7 days with no axe_label, independent of MT5 sync')
on conflict (app, name) do update
  set path = excluded.path, schedule = excluded.schedule, enabled = excluded.enabled;

-- 2. The schedule itself. The dispatch name carries the `axe-companion-` prefix,
--    matching the other ten jobs.
select cron.schedule(
  'axe-companion-journal-sweep',
  '25 * * * *',
  $$SELECT axe_ops.dispatch_cron('axe-companion-journal-sweep', '/api/cron/journal-sweep');$$
);
```

Minute 25 on purpose: it keeps the sweep away from `mt5-sync` (:00, :10, …) and
`intel-correlate` (:05), so a slow sweep cannot delay the sync that feeds it.

Verify by hand before trusting the schedule:

```sql
select axe_ops.dispatch_cron('manual-check', '/api/cron/journal-sweep');
```

A healthy answer names what it did: `accountsPending`, `journaled`, and
`blockers`. A non-empty `blockers` array is the point of the route — it says
which model failure is stopping AXE from journaling, and whether a human has to
fix it (`no_credits`, `auth_failed`, `not_configured`) or it should clear on its
own.

## Moving hosts

The base URL is one row, not nine job definitions:

```sql
update axe_ops.cron_target set base_url = 'https://new-host.example', updated_at = now();
```

## vercel.json / dual scheduling

`vercel.json` was deleted in PR #108. **Do not schedule the same route from
both the IONOS crontab and `pg_cron`.** Ownership as of 2026-10-17 is in
`docs/vps-deploy.md` (Who owns cron). `scripts/vps.crontab` is only the
fallback for jobs that are not live in `cron.job` — today that is
`congress-trades-sync` alone.

## congress-trades-sync — de congresfeed terug, gratis

`intel_congress_trades` had sinds het vertrek van Unusual Whales niets meer
dat erin schreef, dus de intel-pagina zei tegen iedereen "No congressional
feed yet." Alpha Vantage serveert dezelfde STOCK Act-aangiftes gratis, House
én Senate.

Eerst de sleutel op de host, anders geeft de route 503 en blijft de tabel
leeg (met zoveel woorden in het antwoord — geen stille 200 over niets):

```
ALPHAVANTAGE_API_KEY=<je sleutel>
```

Dan inplannen. Eén keer per dag is ruim: dit zijn aangiftes, geen ticks — de
wet geeft leden 45 dagen om te melden.

```sql
-- 1. de job registreren (app is NOT NULL, unieke sleutel is (app, name))
insert into axe_ops.cron_job (app, name, path, schedule)
values ('companion', 'congress-trades-sync', '/api/cron/congress-trades-sync', '20 6 * * *')
on conflict (app, name) do update
  set path = excluded.path, schedule = excluded.schedule;

-- 2. en pg_cron hem laten draaien (aparte stap — de tabel plant niks in)
select cron.schedule(
  'companion-congress-trades-sync',
  '20 6 * * *',
  $$select axe_ops.dispatch_cron('congress-trades-sync', '/api/cron/congress-trades-sync')$$
);
```

Controleren:

```
curl -s -H "Authorization: Bearer $CRON_SECRET" \
  https://www.axecompanion.com/api/cron/congress-trades-sync | jq
```

Wat je terugkrijgt zegt per symbool hoeveel er opgehaald en gemapt is, en
`skipped` telt wat er is weggegooid en waarom. Loopt `skipped` op terwijl
`upserted` daalt, dan is het formaat van de API veranderd — dat is het signaal,
niet een stille lege tabel.
