import {
  base,
  defaultProfile,
  type Records,
  type Workspace,
} from "../core/schema";
import { commit, change, type Change, readWorkspace, LOCAL_OWNER } from "./db";
import { nextReview } from "../core/learning";
import { today } from "../core/time";
import { synchronize } from "./sync";
import { type ImportRow } from "../core/imports";
const initializing = new Map<string, Promise<void>>();
export function initialize(owner: string): Promise<void> {
  if (initializing.has(owner)) return initializing.get(owner)!;
  const promise = (async () => {
    const ws = await readWorkspace(owner);
    if (!ws.profiles.length)
      await commit(owner, [change("profiles", defaultProfile(owner))]);
  })().finally(() => initializing.delete(owner));
  initializing.set(owner, promise);
  return promise;
}
export async function importProblems(owner: string, rows: ImportRow[]) {
  const ws = await readWorkspace(owner);
  const changes: Change[] = [];
  let added = 0,
    merged = 0;
  for (const r of rows) {
    const existing = ws.problems.find(
      (p) => p.canonical_key === r.canonical_key,
    );
    if (existing) {
      const sources = [...new Set([...existing.sources, ...r.sources])];
      if (sources.length !== existing.sources.length) {
        changes.push(change("problems", { ...existing, sources }, existing));
        merged++;
      }
      continue;
    }
    changes.push(
      change("problems", {
        ...base(owner),
        canonical_key: r.canonical_key,
        title: r.title,
        url: r.url,
        difficulty: r.difficulty,
        topic: r.topic,
        patterns: r.patterns,
        sources: r.sources,
        representative: false,
      }),
    );
    added++;
  }
  await commit(owner, changes);
  return { added, merged };
}
export async function createTask(
  owner: string,
  values: Pick<
    Records["tasks"],
    | "title"
    | "domain"
    | "estimated_minutes"
    | "priority"
    | "goal_id"
    | "deadline"
  > & { problem_id?: string | null; status?: Records["tasks"]["status"] },
  existing?: Records["tasks"],
) {
  const record: Records["tasks"] = {
    ...(existing ?? base(owner)),
    ...values,
    problem_id: values.problem_id ?? existing?.problem_id ?? null,
    status: values.status ?? existing?.status ?? "ready",
    minimum_minutes: values.estimated_minutes,
    interruptible: false,
    dependency_ids: [],
    review_key: existing?.review_key ?? null,
    completion_criteria: "Record an outcome and the most useful learning.",
  };
  if (existing) {
    if (existing.status === "completed" || existing.status === "in_progress")
      throw new Error("Only unfinished, inactive tasks can be edited.");
    await commitAvailabilityChange(owner, [change("tasks", record, existing)]);
  } else await commit(owner, [change("tasks", record)]);
  return record;
}
export function elapsed(session: Records["sessions"], now = Date.now()) {
  return (
    session.active_seconds +
    (session.status === "running" && session.resumed_at
      ? Math.max(0, Math.floor((now - Date.parse(session.resumed_at)) / 1000))
      : 0)
  );
}
export async function startSession(owner: string, task: Records["tasks"]) {
  const ws = await readWorkspace(owner);
  if (ws.sessions.some((s) => ["running", "paused"].includes(s.status)))
    throw new Error("Finish or abandon the current session first.");
  if (!["ready", "in_progress"].includes(task.status))
    throw new Error("This task cannot be started.");
  if (
    task.dependency_ids.some(
      (id) => ws.tasks.find((t) => t.id === id)?.status !== "completed",
    )
  )
    throw new Error("Complete prerequisites first.");
  const now = new Date().toISOString();
  await commit(owner, [
    change("sessions", {
      ...base(owner),
      task_id: task.id,
      status: "running",
      started_at: now,
      resumed_at: now,
      active_seconds: 0,
      completed_at: null,
    }),
    change("tasks", { ...task, status: "in_progress" }, task),
  ]);
}
export async function toggleSession(
  owner: string,
  session: Records["sessions"],
) {
  const running = session.status === "running";
  await commit(owner, [
    change(
      "sessions",
      {
        ...session,
        status: running ? "paused" : "running",
        active_seconds: elapsed(session),
        resumed_at: running ? null : new Date().toISOString(),
      },
      session,
    ),
  ]);
}
export async function abandonSession(
  owner: string,
  session: Records["sessions"],
  task: Records["tasks"],
) {
  await commit(owner, [
    change(
      "sessions",
      {
        ...session,
        status: "abandoned",
        active_seconds: elapsed(session),
        resumed_at: null,
        completed_at: new Date().toISOString(),
      },
      session,
    ),
    change("tasks", { ...task, status: "ready" }, task),
  ]);
}
export type AttemptInput = Pick<
  Records["attempts"],
  | "outcome"
  | "assistance"
  | "attempt_type"
  | "duration_seconds"
  | "mistake"
  | "insight"
  | "time_complexity"
  | "space_complexity"
>;
export async function recordAttempt(
  owner: string,
  problem: Records["problems"],
  input: AttemptInput,
  session?: Records["sessions"],
  task?: Records["tasks"],
) {
  const ws = await readWorkspace(owner);
  const profile = ws.profiles[0] ?? defaultProfile(owner);
  const previous = ws.review_schedules.find((r) => r.problem_id === problem.id);
  const attempt: Records["attempts"] = {
    ...base(owner),
    ...input,
    problem_id: problem.id,
    session_id: session?.id ?? null,
    verification: "self_reported",
    attempted_at: new Date().toISOString(),
    scheduled_review_date:
      input.attempt_type === "revision" ? (previous?.due_date ?? null) : null,
  };
  const review = {
    ...(previous ?? base(owner)),
    ...nextReview(
      attempt,
      today(profile.timezone),
      profile.revision_offsets,
      previous,
    ),
    problem_id: problem.id,
    last_attempt_id: attempt.id,
  };
  const changes: Change[] = [
    ...ws.tasks
      .filter(
        (t) =>
          t.problem_id === problem.id &&
          t.review_key &&
          t.status === "ready" &&
          t.id !== task?.id,
      )
      .map((t) => change("tasks", { ...t, status: "cancelled" }, t)),
    change("attempts", attempt),
    change("review_schedules", review, previous),
  ];
  if (session && task) {
    changes.push(
      change(
        "sessions",
        {
          ...session,
          status: "completed",
          active_seconds: elapsed(session),
          resumed_at: null,
          completed_at: new Date().toISOString(),
        },
        session,
      ),
      change("tasks", { ...task, status: "completed" }, task),
    );
  }
  await commit(owner, changes);
}
export async function completeGenericSession(
  owner: string,
  session: Records["sessions"],
  task: Records["tasks"],
  insight: string,
) {
  const changes: Change[] = [
    change(
      "sessions",
      {
        ...session,
        status: "completed",
        active_seconds: elapsed(session),
        resumed_at: null,
        completed_at: new Date().toISOString(),
      },
      session,
    ),
    change("tasks", { ...task, status: "completed" }, task),
  ];
  if (insight.trim())
    changes.push(
      change("notes", {
        ...base(owner),
        title: task.title,
        content: insight,
        domain: task.domain,
        kind: "note",
        source_url: "",
        private: true,
      }),
    );
  await commit(owner, changes);
}
export async function restoreIntoEmpty(owner: string, ws: Workspace) {
  if (owner !== LOCAL_OWNER) await synchronize(owner);
  const existing = await readWorkspace(owner);
  if (Object.entries(existing).some(([k, v]) => k !== "profiles" && v.length))
    throw new Error(
      "Restore requires an empty workspace to protect existing history.",
    );
  if (
    owner !== LOCAL_OWNER &&
    ws.profiles.some((p) => p.user_id !== owner && p.user_id !== LOCAL_OWNER)
  )
    throw new Error(
      "This backup belongs to another account. Only your own or a local workspace backup can be restored here.",
    );
  const changes: Change[] = [];
  for (const kind of Object.keys(ws) as (keyof Workspace)[])
    for (const r of ws[kind]) {
      const record = {
        ...r,
        user_id: owner,
        ...(kind === "profiles" ? { id: owner } : {}),
      };
      const previous = kind === "profiles" ? existing.profiles[0] : undefined;
      changes.push(change(kind, record, previous));
    }
  await commit(owner, changes);
}

export async function commitAvailabilityChange(
  owner: string,
  changes: Change[],
) {
  const ws = await readWorkspace(owner);
  if (ws.sessions.some((s) => ["running", "paused"].includes(s.status)))
    throw new Error(
      "Finish or stop your current session before changing availability.",
    );
  await commit(owner, [
    ...ws.plans
      .filter((p) => p.status === "approved")
      .map((p) => change("plans", { ...p, status: "superseded" }, p)),
    ...changes,
  ]);
}

export async function prepareDueReviewTasks(owner: string) {
  const ws = await readWorkspace(owner),
    profile = ws.profiles[0] ?? defaultProfile(owner),
    date = today(profile.timezone),
    changes: Change[] = [];
  for (const r of ws.review_schedules.filter(
    (r) => r.status === "pending" && r.due_date <= date,
  )) {
    const p = ws.problems.find((p) => p.id === r.problem_id);
    if (!p || !profile.active_difficulties.includes(p.difficulty)) continue;
    const key = `${r.id}:${r.last_attempt_id}`;
    if (ws.tasks.some((t) => t.review_key === key)) continue;
    changes.push(
      change("tasks", {
        ...base(owner),
        title: `Review · ${p.title}`,
        domain: "dsa",
        goal_id: null,
        problem_id: p.id,
        status: "ready",
        estimated_minutes: 25,
        minimum_minutes: 25,
        interruptible: false,
        priority: 1,
        deadline: null,
        dependency_ids: [],
        completion_criteria:
          "Reconstruct independently, test, and explain the approach.",
        review_key: key,
      }),
    );
  }
  await commit(owner, changes);
  return readWorkspace(owner);
}
