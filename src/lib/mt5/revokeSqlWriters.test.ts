/**
 * TOS-SEC-2: the writes a source scan of `src` cannot see.
 *
 * `revokeBlockers.test.ts` and `revokeGrantPlan.test.ts` read every
 * `.from("<table>")` in the app. Neither reads the database. A Postgres function
 * runs with the privileges of whoever calls it unless it is SECURITY DEFINER,
 * so a function that writes `broker_trades` and is reached through
 * `supabase.rpc(...)` on the trader's client — or through a trigger on some
 * other table the trader writes — needs the very grant the revoke takes away.
 * Nothing in `src` would show it, both suites would stay green, and the first
 * sign would be a trader's action failing in production.
 *
 * So this scans the SQL that defines the database: every migration, plus the
 * two copy-paste files that were applied by hand. A write to one of the three
 * tables is fine where it runs once, as the migration owner — a backfill, a DO
 * block, a cron command. It is a revoke blocker where it sits in a function
 * body, because that runs later and as someone else.
 *
 * Today there are none: the only SQL writes are the two hub backfills in
 * `20260615120000_broker_connection_hub.sql` (and its copy-paste twin). If this
 * fails, a function now writes one of these tables. Either make it SECURITY
 * DEFINER with an owner check and say so in `docs/TOS-SEC-2-REVOKE.md`, or move
 * the write into the app behind `syncWriteClient`.
 *
 * Whole suite: npm test
 * This file only: npx tsx --test src/lib/mt5/revokeSqlWriters.test.ts
 */
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, it } from "node:test";

const TABLES = ["broker_trades", "mt5_positions", "user_broker_accounts"] as const;

const SUPABASE = resolve(process.cwd(), "supabase");

function sqlFiles(): string[] {
  const migrations = readdirSync(join(SUPABASE, "migrations"))
    .filter((name) => name.endsWith(".sql"))
    .map((name) => `migrations/${name}`);
  const handApplied = readdirSync(SUPABASE).filter((name) => name.endsWith(".sql"));
  return [...migrations, ...handApplied];
}

/** Comments out, so a commented-out `update public.broker_trades` is not a write. */
function stripComments(sql: string): string {
  return sql.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/--[^\n]*/g, " ");
}

/**
 * The SQL split into dollar-quoted bodies and the text around them. A body is
 * a function body when the statement that opens it is a CREATE FUNCTION or
 * CREATE PROCEDURE; DO blocks and `cron.schedule(…, $$…$$)` run as the
 * migration or cron owner and are not trader paths.
 */
function segments(sql: string): { text: string; inFunction: boolean }[] {
  const out: { text: string; inFunction: boolean }[] = [];
  const opener = /\$([A-Za-z_]*)\$/g;
  let cursor = 0;
  let match: RegExpExecArray | null;
  while ((match = opener.exec(sql)) !== null) {
    const before = sql.slice(cursor, match.index);
    const close = sql.indexOf(match[0], match.index + match[0].length);
    if (close === -1) break;
    const statementStart = before.lastIndexOf(";") + 1;
    const header = before.slice(statementStart);
    out.push({ text: before, inFunction: false });
    out.push({
      text: sql.slice(match.index + match[0].length, close),
      inFunction: /create\s+(or\s+replace\s+)?(function|procedure)\b/i.test(header),
    });
    cursor = close + match[0].length;
    opener.lastIndex = cursor;
  }
  out.push({ text: sql.slice(cursor), inFunction: false });
  return out;
}

const writePattern = (table: string) =>
  new RegExp(
    `\\b(insert\\s+into|update|delete\\s+from|merge\\s+into)\\s+(only\\s+)?(public\\.)?"?${table}"?\\b`,
    "gi",
  );

/** Writes per table, split by whether they run once or as a callable function. */
function scan(sql: string): { oneOff: Record<string, number>; inFunction: Record<string, number> } {
  const oneOff: Record<string, number> = {};
  const inFunction: Record<string, number> = {};
  for (const segment of segments(stripComments(sql))) {
    for (const table of TABLES) {
      const hits = segment.text.match(writePattern(table))?.length ?? 0;
      // Dynamic SQL hides the statement in a string; a function body that
      // names the table next to EXECUTE is treated as a writer until read.
      const dynamic =
        segment.inFunction && /\bexecute\b/i.test(segment.text) && segment.text.includes(table) ? 1 : 0;
      const bucket = segment.inFunction ? inFunction : oneOff;
      if (hits + dynamic > 0) bucket[table] = (bucket[table] ?? 0) + hits + dynamic;
    }
  }
  return { oneOff, inFunction };
}

describe("TOS-SEC-2: SQL that writes the owner-scoped tables", () => {
  const files = sqlFiles();
  const results = files.map((file) => ({ file, ...scan(readFileSync(join(SUPABASE, file), "utf8")) }));

  it("finds the SQL it is supposed to read", () => {
    // A scan of zero files passes everything; make sure it is looking.
    assert.ok(files.length > 30, `only ${files.length} SQL files found under supabase/`);
    assert.ok(files.includes("migrations/20260615120000_broker_connection_hub.sql"));
  });

  it("no database function writes broker_trades, mt5_positions or user_broker_accounts", () => {
    const writers = Object.fromEntries(
      results.filter((r) => Object.keys(r.inFunction).length > 0).map((r) => [r.file, r.inFunction]),
    );
    assert.deepEqual(
      writers,
      {},
      "a function body now writes an owner-scoped table. Unless it is SECURITY DEFINER it runs " +
        "with the caller's grants, so the TOS-SEC-2 revoke would break it.\n" +
        JSON.stringify(writers, null, 2),
    );
  });

  it("the one-off writes are the hub backfills and nothing else", () => {
    const oneOff = Object.fromEntries(
      results.filter((r) => Object.keys(r.oneOff).length > 0).map((r) => [r.file, r.oneOff]),
    );
    assert.deepEqual(oneOff, {
      "migrations/20260615120000_broker_connection_hub.sql": { user_broker_accounts: 2 },
      "copy-paste-broker-connection-hub.sql": { user_broker_accounts: 2 },
    });
  });

  it("the parser tells a function body from a one-off statement", () => {
    // Guards the scan: an inventory built by a broken parser proves nothing.
    const fn =
      "create or replace function public.f() returns void language plpgsql as $$\n" +
      "begin update public.broker_trades set pnl = 0; end; $$;";
    assert.deepEqual(scan(fn), { oneOff: {}, inFunction: { broker_trades: 1 } });

    const tagged =
      "create function g() returns void as $body$ insert into mt5_positions values (1); $body$ language sql;";
    assert.deepEqual(scan(tagged).inFunction, { mt5_positions: 1 });

    const backfill = "update public.user_broker_accounts set hub_status = 'x';";
    assert.deepEqual(scan(backfill), { oneOff: { user_broker_accounts: 1 }, inFunction: {} });

    const doBlock = "do $$ begin delete from public.mt5_positions; end $$;";
    assert.deepEqual(scan(doBlock), { oneOff: { mt5_positions: 1 }, inFunction: {} });

    const dynamic =
      "create function h(t text) returns void as $$ begin execute format('delete from %I', 'broker_trades'); end $$ language plpgsql;";
    assert.deepEqual(scan(dynamic).inFunction, { broker_trades: 1 });

    const commented = "-- update public.broker_trades set x = 1;\n/* insert into mt5_positions */ select 1;";
    assert.deepEqual(scan(commented), { oneOff: {}, inFunction: {} });

    // A read, and a name that only starts with the table name, are not writes.
    const read = "create function r() returns int as $$ select count(*) from public.broker_trades_archive; $$ language sql;";
    assert.deepEqual(scan(read), { oneOff: {}, inFunction: {} });
  });
});
