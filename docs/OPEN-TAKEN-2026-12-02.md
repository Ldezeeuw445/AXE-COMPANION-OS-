# Open tasks — AXE Companion + Trading OS (2 Dec 2026)

Paste this whole file into a new Claude Code session. It is written so a
session can start without any earlier conversation.

---

## Who and what

You work for Luka, the owner of three apps on **one** Supabase project
(`pqnngpcgbdwxavbatbia`):

- **AXE Companion** — phone app, axecompanion.com, repo `Ldezeeuw445/AXE-COMPANION-OS-` (Next.js 16).
- **Trading OS** — desktop terminal, tradingosapp.com, repo `Ldezeeuw445/trading-os-app` (Vite + React).
  The Tauri app on Luka's Mac just loads tradingosapp.com, so a deploy is enough; no app build.
- **AXE Core** — private, not in scope.

Talk to Luka in **Dutch**: short, plain sentences. Write code, commits and PRs in **English**.

## Rules (from Luka, non-negotiable)

1. **No mock or demo data anywhere.** Show the real app or nothing. Never invent stats, quotes,
   user counts, logos or screenshots. An empty slot is removed, not filled.
2. **Every claim must be true.** Check each one against the code, and against the database when
   it is about data. If something is not live, remove it or plainly label it.
3. **Mobile first.** Every visible change is measured with Playwright screenshots at 375×812 and
   1440×900: no horizontal scroll, nothing clipped, readable text. Look at the screenshots yourself.
4. **Gates before every push.**
   - Companion: `npm run typecheck`, `npm run lint`, **`npm run verify`**, `npm test`,
     `npx next build`. Check the exit code of **each step separately** — never
     `npm run verify | grep …`, which reports the exit code of the grep, not of npm.
     (`npm run verify` only started doing its job on 2 Dec: it was an `&&` chain that
     died at step 12 of 57, so 46 checks never ran. Now 57/57, 883 checks. See
     `docs/HANDOFF-SESSIE-2026-12-02.md`.)
   - Trading OS: `npm run typecheck`, `npm test`, `npm run build`.
5. **Shipping.**
   - Make small PRs into `main` and squash-merge them.
   - AXE Companion: Luka has given standing approval to merge finished, tested work.
     Companion deploys itself every 5 minutes (`scripts/autodeploy.sh`). After a merge, check the live page.
   - Trading OS: **ask Luka before you merge.**
6. **Never touch:**
   - the live order route `/api/mt5/order`, billing, Stripe ids or plan keys, `services/mt5-bridge`;
   - secrets, `.env`, `.env.local`;
   - the signup consent checkboxes, which stay mandatory.

   Never put model identifiers in commits or PRs.
7. Read `AGENTS.md` in each repo first. In Companion, read the relevant guide in
   `node_modules/next/dist/docs/` before writing Next.js code (`priority` on next/image is
   deprecated in 16: use `loading="eager"` + `fetchPriority="high"`).

## Useful facts (checked 2 Dec 2026)

- **Cron:** pg_cron in Supabase calls `axe_ops.dispatch_cron(job, '/api/cron/<job>')`. Fire one by
  hand with `select axe_ops.dispatch_cron(...)`, then read `net._http_response` by the returned id.
  See `docs/CRON-RUNBOOK.md`.
- **Migrations:** the GitHub workflow `apply-supabase-migrations.yml` has **failed on every run since 9 Nov**.
  Migrations are applied through the Supabase MCP `apply_migration`. Commit the SQL file as well.
- **Intel feeds** log every run to `intel_sync_log` (feed_id, last_sync_at, rows_synced, last_error, source).
- **Earnings:** live since PR #240. Table `market_earnings_calendar`, cron every 6 h, 390 rows, no error.
- **Chokepoints:** 5 straits in `STATIC_CHOKEPOINTS` (`src/lib/intel/intelClient.ts`): Hormuz, Malacca,
  Suez, Bab-el-Mandeb and the Taiwan Strait. Ships/day and risk are **reference figures**. Since #240 each
  chokepoint also carries `liveActivity`: military aircraft in 24 h (adsb.lol) and natural events in 7 d
  (USGS/EONET), within 2.5× its radius. The current vessel feed (Digitraffic) covers only Finnish/Baltic waters.
- **GitHub:** use `gh api` (REST). `gh pr` and other GraphQL-based commands do not work in cloud sessions.

---

## Tasks, in order

### A. Can be done right away (nothing needed from Luka)

**A1. Trading OS: earnings in the Home calendar**
- Trading OS Home shows "No healthy earnings provider available"
  (`src/engine/services/earningsService.ts` uses FMP and fails).
- Read the shared table `market_earnings_calendar` instead: it is filled by Companion and has an
  `authenticated` read policy. Show the next 7 days, ranked by `revenue_estimate`.
- If the table is empty, say so honestly.
- Done when: real rows show on Trading OS Home, the gates pass, and a PR is open. Ask Luka before merging.

**A2. Trading OS: live activity per chokepoint**
- Add the same live line as Companion (#240, `src/lib/intel/chokepointActivity.ts`) to the Trading OS intel view.
- Label ships/day and risk as reference figures.
- Done when: the same counts show as in Companion, the gates pass, and a PR is open.

**A3. Companion: congressional trades sync gives 0 rows**
- `intel_sync_log` congressTrades: last run 1 Dec 21:15, `rows_synced = 0`, no error. The job is also
  **missing** from `cron.job`.
- Find out what runs it and why it returns 0 (rate limit? empty filter?). Fix it, so the "Policy Flow" tile is not empty.
- Done when: rows_synced > 0 and the job is in cron.job, or there is a clear reason it cannot be.

**A4. Companion: public probe routes with fixture data**
- These answer 200 publicly (noindex): `/marketing/poster`, `/marketing/pwa-probe`, `/marketing/shell-probe`,
  `/marketing/ui-premium`, `/demo/embed`, `/welcome`.
- Some use fixture or demo data, which breaks rule 1.
- Show the evidence of who uses them (grep the scripts, e.g. `scripts/capture-marketing.mjs`). Then gate them
  to development only (404 in production) or remove them. Report which routes and why before deleting.

**A5. Companion: Home cards use their own palette**
- `src/components/home/home.css` (Home on /cockpit) has its own colours (`--home-bg-1: #0d0e10`,
  accent `#6aaebc`), apart from the rest of the app.
- Luka wants all cards to look the same (Trading OS was fixed in trading-os-app#188).
- Make Companion Home use the shared card surface. Compare computed styles before and after
  (load the built CSS in Playwright, as in #188).

**A6. GitHub migration workflow**
- Find why `apply-supabase-migrations.yml` fails (read the job logs through `gh api .../actions/runs/<id>/jobs`).
  Fix it, or remove it and document that migrations go through the Supabase MCP.
- Do not apply old migrations blindly: compare `supabase_migrations.schema_migrations` with `supabase/migrations/`.

### B. Needs something from Luka first (ask in Dutch, one short message)

**B1. Live ship counts per chokepoint (AIS)**
- Needs a global AIS key, for example aisstream.io (free with an account).
- Luka puts it in Supabase → Edge Functions → Secrets as `AISSTREAM_API_KEY`, or you ask for it with
  `request_credential`. **Never in chat.**
- Then build a collector: AIS is a websocket, so use a short cron job (connect for about 60 s every 15 min)
  or a small worker on the VPS. Count unique MMSI per chokepoint box, store them in a new table
  (e.g. `intel_chokepoint_transits`), log to `intel_sync_log`.
- Show "ships seen (last X h)" next to the reference ships/day.
- Update the landing tile (`src/lib/marketing/landingCopy.ts`) only when it is live, and run
  `npx tsx scripts/verify-landing-claims.mjs`.

**B2. Check the new panels on screen**
- The Market page "Earnings (7d)" and the Intel page live chokepoint line are only visible when signed in.
  They have never been looked at on a screen.
- Ask Luka either to check them himself at phone size, or to give a test account (credentials via a secure
  route, never in chat). Then screenshot both at 375×812 and 1440×900.

**B3. New landing screenshots**
- `public/launch/app-real/intel-chokepoints.png` predates the live line.
- Ask Luka for fresh screenshots from his phone (Intel, Market with earnings), or use the test account from B2.
- Replace the screenshots, with the date in the filename.

**B4. Decision: Free plan and Trading OS**
- `src/lib/billing/tiers.ts` says Free includes the "Trading OS desk terminal", but Trading OS is in beta
  with a waitlist (`src/lib/ecosystem/apps.ts`: availability `beta`, invite-only).
- Ask Luka: do Free users really get Trading OS now, or should the promise change?
- **Do not change plan keys or Stripe ids.** Only the copy changes, and only after his answer.

### C. Nice to have

- **C1.** Remove unused assets in `public/landing/fragments/`. Check first that nothing references them.
- **C2.** `public/landing/photos` and `public/hero-demo` are already gone (PR #225). Make sure nothing
  links to them (`node scripts/verify-internal-links.mjs`).

---

## How to finish

- After each merged item, check the live site at 375×812 and 1440×900.
- Then tell Luka in a few Dutch lines: what changed, what you removed because it was not true, and the PR links.
- At the end, give a short list of what is done, what is waiting on Luka, and what was not attempted and why.
