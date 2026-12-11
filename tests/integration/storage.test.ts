import { afterEach, describe, expect, it } from "vitest";
import {
  commit,
  change,
  db,
  readWorkspace,
  replaceCache,
  LOCAL_OWNER,
} from "../../src/storage/db";
import { base, defaultProfile, emptyWorkspace } from "../../src/core/schema";
import {
  exportBackup,
  parseBackup,
  contextExport,
} from "../../src/storage/exports";
import {
  initialize,
  importProblems,
  recordAttempt,
  restoreIntoEmpty,
} from "../../src/storage/services";
import { previewImport } from "../../src/core/imports";
import { user, other, problem, attempt } from "../fixtures";
afterEach(async () => {
  await db.records.clear();
  await db.operations.clear();
});
describe("storage and recovery", () => {
  it("initializes once under concurrent startup", async () => {
    await Promise.all([initialize(user), initialize(user)]);
    expect((await readWorkspace(user)).profiles).toHaveLength(1);
    expect(await db.operations.count()).toBe(1);
  });
  it("deduplicates retried operations", async () => {
    const p = problem(),
      id = crypto.randomUUID(),
      changes = [change("problems", p)];
    await commit(user, changes, id);
    await commit(user, changes, id);
    expect((await readWorkspace(user)).problems).toHaveLength(1);
    expect(await db.operations.count()).toBe(1);
  });
  it("isolates owners", async () => {
    await commit(user, [change("problems", problem())]);
    expect((await readWorkspace(other)).problems).toHaveLength(0);
    await expect(
      commit(other, [change("problems", problem())]),
    ).rejects.toThrow("another workspace");
  });
  it("rolls back a batch on a version conflict", async () => {
    const p = problem();
    await commit(user, [change("problems", p)]);
    await expect(
      commit(user, [
        change("problems", problem({ canonical_key: "other" })),
        change("problems", p),
      ]),
    ).rejects.toThrow("changed");
    expect((await readWorkspace(user)).problems).toHaveLength(1);
  });
  it("keeps attempts append-only", async () => {
    const p = problem(),
      a = attempt(p.id);
    await commit(user, [change("problems", p), change("attempts", a)]);
    await expect(
      commit(user, [change("attempts", { ...a, assistance: 5 }, a)]),
    ).rejects.toThrow("append-only");
  });
  it("preserves pending work on server refresh", async () => {
    const p = problem();
    await commit(user, [change("problems", p)]);
    await replaceCache(user, emptyWorkspace());
    expect((await readWorkspace(user)).problems[0].title).toBe(p.title);
  });
  it("merges exact resources across collections", async () => {
    const raw = {
      title: "Two Sum",
      url: "https://leetcode.com/problems/two-sum",
      difficulty: "easy",
      source: "Striver",
    };
    await importProblems(
      user,
      previewImport(JSON.stringify([raw]), "json").rows,
    );
    await importProblems(
      user,
      previewImport(JSON.stringify([{ ...raw, source: "NeetCode" }]), "json")
        .rows,
    );
    const ws = await readWorkspace(user);
    expect(ws.problems).toHaveLength(1);
    expect(ws.problems[0].sources).toEqual(["Striver", "NeetCode"]);
  });
  it("atomically records attempts and one review", async () => {
    await initialize(user);
    const p = problem();
    await commit(user, [change("problems", p)]);
    const input = {
      outcome: "correct" as const,
      assistance: 4,
      attempt_type: "practice" as const,
      duration_seconds: 1500,
      mistake: "Boundary condition",
      insight: "Check empty input",
      time_complexity: "O(n)",
      space_complexity: "O(n)",
    };
    await recordAttempt(user, p, input);
    await recordAttempt(user, p, {
      ...input,
      attempt_type: "revision",
      assistance: 0,
    });
    const ws = await readWorkspace(user);
    expect(ws.attempts).toHaveLength(2);
    expect(ws.review_schedules).toHaveLength(1);
    expect(
      ws.attempts.find((a) => a.attempt_type === "practice")?.assistance,
    ).toBe(4);
  });
  it("round-trips checksummed exports and rejects corruption", async () => {
    const ws = emptyWorkspace();
    ws.profiles = [defaultProfile(user)];
    ws.problems = [problem()];
    const raw = await exportBackup(ws);
    expect(await parseBackup(raw)).toEqual(ws);
    await expect(
      parseBackup(raw.replace("Two Sum", "Changed")),
    ).rejects.toThrow("checksum");
  });
  it("restores only into an empty workspace", async () => {
    const ws = emptyWorkspace();
    ws.profiles = [defaultProfile(user)];
    ws.problems = [problem()];
    await restoreIntoEmpty(LOCAL_OWNER, ws);
    expect((await readWorkspace(LOCAL_OWNER)).problems[0].user_id).toBe(
      LOCAL_OWNER,
    );
    await expect(restoreIntoEmpty(LOCAL_OWNER, ws)).rejects.toThrow(
      "empty workspace",
    );
  });
  it("excludes private notes from AI context", () => {
    const ws = emptyWorkspace();
    ws.notes = [
      {
        ...base(user),
        title: "Private",
        content: "secret reflection",
        domain: "dsa",
        kind: "note",
        source_url: "",
        private: true,
      },
    ];
    expect(contextExport(ws)).not.toContain("secret reflection");
  });
});

describe("pending operation integrity", () => {
  it("rejects an idempotency ID reused for another payload", async () => {
    const id = crypto.randomUUID();
    await commit(user, [change("problems", problem())], id);
    await expect(
      commit(user, [change("problems", problem({ title: "Different" }))], id),
    ).rejects.toThrow("reused");
  });
  it("validates backup relationships even with a valid checksum", async () => {
    const ws = emptyWorkspace();
    ws.profiles = [defaultProfile(user)];
    ws.attempts = [attempt(crypto.randomUUID())];
    await expect(parseBackup(await exportBackup(ws))).rejects.toThrow(
      "reference",
    );
  });
});

describe("review task maintenance", () => {
  it("creates one task for a due review and preserves an explicit deferral", async () => {
    const { prepareDueReviewTasks } =
      await import("../../src/storage/services");
    const { today, addDays } = await import("../../src/core/time");
    await initialize(user);
    const p = problem(),
      a = attempt(p.id),
      date = today();
    await commit(user, [
      change("problems", p),
      change("attempts", a),
      change("review_schedules", {
        ...base(user),
        problem_id: p.id,
        last_attempt_id: a.id,
        anchor_date: addDays(date, -1),
        due_date: date,
        stage: 0,
        status: "pending",
        reason: "Due recall",
      }),
    ]);
    await prepareDueReviewTasks(user);
    await prepareDueReviewTasks(user);
    let ws = await readWorkspace(user);
    expect(ws.tasks).toHaveLength(1);
    const task = ws.tasks[0];
    await commit(user, [
      change("tasks", { ...task, status: "deferred" }, task),
    ]);
    await prepareDueReviewTasks(user);
    ws = await readWorkspace(user);
    expect(ws.tasks).toHaveLength(1);
    expect(ws.tasks[0].status).toBe("deferred");
  });
});
