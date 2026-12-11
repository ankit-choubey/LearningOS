import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { change, type Change } from "../../src/storage/db";
import { user, other, profile, problem, attempt, task } from "../fixtures";
import { base } from "../../src/core/schema";
import { localInstant } from "../../src/core/time";
let pg: PGlite;
async function asUser(id: string) {
  await pg.exec(
    `reset role; set role authenticated; select set_config('request.jwt.claim.sub','${id}',false);`,
  );
}
async function apply(changes: Change[], id = crypto.randomUUID()) {
  return pg.query("select public.apply_changes($1,$2)", [
    id,
    JSON.stringify(changes),
  ]);
}
async function read() {
  return (
    await pg.query<{ data: Record<string, unknown[]> }>(
      "select public.read_workspace() as data",
    )
  ).rows[0].data;
}
beforeAll(async () => {
  pg = new PGlite();
  await pg.exec(
    `create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon; insert into auth.users values('${user}'),('${other}');`,
  );
  await pg.exec(
    await readFile(
      new URL(
        "../../supabase/migrations/202612110001_core.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
}, 60000);
beforeEach(async () => {
  await pg.exec(
    "reset role; truncate public.profiles,public.goals,public.problems,public.tasks,public.sessions,public.attempts,public.review_schedules,public.notes,public.inbox_items,public.calendar_events,public.plans,public.sync_operations,public.outbox_events,public.audit_logs cascade;",
  );
  await asUser(user);
});
afterAll(async () => {
  await pg?.close();
});
describe("PostgreSQL authorization and transactions", () => {
  it("applies the full migration and reads a typed workspace", async () => {
    await apply([change("profiles", profile()), change("problems", problem())]);
    const ws = await read();
    expect(ws.profiles).toHaveLength(1);
    expect(ws.problems).toHaveLength(1);
  });
  it("denies cross-user reads through RLS and RPC", async () => {
    await apply([change("problems", problem())]);
    await asUser(other);
    expect((await pg.query("select * from public.problems")).rows).toHaveLength(
      0,
    );
    expect((await read()).problems).toHaveLength(0);
  });
  it("denies cross-user writes and direct table mutations", async () => {
    await asUser(other);
    await expect(apply([change("problems", problem())])).rejects.toThrow(
      "ownership",
    );
    await expect(
      pg.exec(
        "insert into public.inbox_items(id,user_id,content,status,kind) values(gen_random_uuid(),auth.uid(),'unauthorized','captured','text')",
      ),
    ).rejects.toThrow("permission denied");
  });
  it("denies anonymous access", async () => {
    await pg.exec(
      "reset role;set role anon;select set_config('request.jwt.claim.sub','',false)",
    );
    await expect(read()).rejects.toThrow("permission denied");
  });
  it("deduplicates retries and rejects idempotency key reuse", async () => {
    const changes = [change("problems", problem())],
      id = crypto.randomUUID();
    await apply(changes, id);
    await apply(changes, id);
    expect((await read()).problems).toHaveLength(1);
    await expect(apply([change("problems", problem())], id)).rejects.toThrow(
      "reused",
    );
  });
  it("rolls back the whole batch on stale writes", async () => {
    const p = problem();
    await apply([change("problems", p)]);
    await expect(
      apply([
        change("problems", problem({ canonical_key: "different" })),
        change("problems", { ...p, title: "Stale" }),
      ]),
    ).rejects.toThrow("Version conflict");
    expect((await read()).problems).toHaveLength(1);
  });
  it("enforces canonical uniqueness", async () => {
    await apply([change("problems", problem())]);
    await expect(apply([change("problems", problem())])).rejects.toThrow(
      "duplicate key",
    );
  });
  it("enforces same-owner foreign keys", async () => {
    const p = problem();
    await apply([change("problems", p)]);
    await asUser(other);
    await expect(
      apply([change("attempts", { ...attempt(p.id), user_id: other })]),
    ).rejects.toThrow("foreign key");
    expect((await read()).attempts).toHaveLength(0);
  });
  it("preserves attempt history and refuses forged verification", async () => {
    const p = problem(),
      a = attempt(p.id);
    await apply([change("problems", p), change("attempts", a)]);
    await expect(
      apply([change("attempts", { ...a, assistance: 4 }, a)]),
    ).rejects.toThrow("immutable");
    await expect(
      apply([
        change("attempts", attempt(p.id, { verification: "judge_verified" })),
      ]),
    ).rejects.toThrow("trusted integration");
  });
  it("rejects cyclic task prerequisites", async () => {
    const a = task(),
      b = task({ dependency_ids: [a.id] });
    a.dependency_ids = [b.id];
    await expect(
      apply([change("tasks", a), change("tasks", b)]),
    ).rejects.toThrow("cycle");
    expect((await read()).tasks).toHaveLength(0);
  });
  it("enqueues audit and outbox events atomically", async () => {
    await apply([change("problems", problem())]);
    expect(
      (await pg.query("select * from public.outbox_events")).rows,
    ).toHaveLength(1);
    expect(
      (await pg.query("select * from public.audit_logs")).rows,
    ).toHaveLength(1);
  });
  it("rejects a plan that overlaps a protected commitment", async () => {
    const p = profile(),
      t = task();
    const start = localInstant("2027-01-01", "18:00", p.timezone),
      end = localInstant("2027-01-01", "19:00", p.timezone);
    await apply([
      change("profiles", p),
      change("tasks", t),
      change("calendar_events", {
        ...base(user),
        title: "Fixed event",
        starts_at: start,
        ends_at: end,
        locked: true,
        kind: "fixed",
        external_id: null,
      }),
    ]);
    await expect(
      apply([
        change("plans", {
          ...base(user),
          date: "2027-01-01",
          blocks: [{ task_id: t.id, starts_at: start, ends_at: end }],
          unscheduled: [],
          available_minutes: 240,
          status: "approved",
        }),
      ]),
    ).rejects.toThrow("protected");
  });
  it("rejects plan overlaps in the database", async () => {
    const p = profile(),
      a = task(),
      b = task();
    await apply([
      change("profiles", p),
      change("tasks", a),
      change("tasks", b),
    ]);
    const block = {
      starts_at: localInstant("2027-01-01", "18:00", p.timezone),
      ends_at: localInstant("2027-01-01", "19:00", p.timezone),
    };
    await expect(
      apply([
        change("plans", {
          ...base(user),
          date: "2027-01-01",
          blocks: [
            { task_id: a.id, ...block },
            { task_id: b.id, ...block },
          ],
          unscheduled: [],
          available_minutes: 240,
          status: "approved",
        }),
      ]),
    ).rejects.toThrow("overlap");
  });
});
