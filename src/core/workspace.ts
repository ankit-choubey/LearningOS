import type { Kind, Records, Workspace } from "./schema";
import { validateBlocks, validateDependencies, subtractBusy } from "./planner";
import { dayIndex, localInstant, minutes } from "./time";

// Shared validation for local transactions and portable recovery. PostgreSQL
// independently enforces ownership, foreign keys, versions, and plan constraints.
export function validateWorkspace(ws: Workspace, owner: string): void {
  for (const records of Object.values(ws)) {
    if (records.some((r) => r.user_id !== owner))
      throw new Error("Records must belong to one workspace");
    if (new Set(records.map((r) => r.id)).size !== records.length)
      throw new Error("Duplicate record IDs");
  }
  if (ws.profiles.length > 1 || ws.profiles.some((p) => p.id !== owner))
    throw new Error("Invalid workspace profile");
  const has = (kind: Kind, id: string | null) =>
    id === null || ws[kind].some((r) => r.id === id);
  function reference(kind: Kind, id: string | null) {
    if (!has(kind, id)) throw new Error(`Missing ${kind} reference`);
  }
  for (const goal of ws.goals) reference("goals", goal.parent_id);
  for (const goal of ws.goals) {
    const path = new Set<string>([goal.id]);
    let id = goal.parent_id;
    while (id) {
      if (path.has(id)) throw new Error("Goal hierarchy cycle");
      path.add(id);
      id = ws.goals.find((g) => g.id === id)!.parent_id;
    }
  }
  if (
    new Set(ws.problems.map((p) => p.canonical_key)).size !== ws.problems.length
  )
    throw new Error("Duplicate canonical problem");
  validateDependencies(ws.tasks);
  const reviewKeys = ws.tasks
    .map((t) => t.review_key)
    .filter((k) => k !== null);
  if (new Set(reviewKeys).size !== reviewKeys.length)
    throw new Error("A review event can have only one task");
  for (const task of ws.tasks) {
    reference("goals", task.goal_id);
    reference("problems", task.problem_id);
  }
  for (const session of ws.sessions) {
    reference("tasks", session.task_id);
    if ((session.status === "running") !== (session.resumed_at !== null))
      throw new Error("Invalid session timer state");
    if (
      ["completed", "abandoned"].includes(session.status) !==
      (session.completed_at !== null)
    )
      throw new Error("Invalid session completion state");
  }
  if (
    ws.sessions.filter((s) => ["running", "paused"].includes(s.status)).length >
    1
  )
    throw new Error("Another session is already active");
  for (const a of ws.attempts) {
    reference("problems", a.problem_id);
    reference("sessions", a.session_id);
    if (a.session_id) {
      const session = ws.sessions.find((s) => s.id === a.session_id)!;
      if (
        ws.tasks.find((t) => t.id === session.task_id)?.problem_id !==
        a.problem_id
      )
        throw new Error("Attempt does not match its session problem");
    }
  }
  if (
    new Set(ws.review_schedules.map((r) => r.problem_id)).size !==
    ws.review_schedules.length
  )
    throw new Error("A problem can have only one review schedule");
  for (const r of ws.review_schedules) {
    reference("problems", r.problem_id);
    reference("attempts", r.last_attempt_id);
    if (
      ws.attempts.find((a) => a.id === r.last_attempt_id)?.problem_id !==
      r.problem_id
    )
      throw new Error("Review does not match its attempt");
  }
  const approved = ws.plans.filter((p) => p.status === "approved");
  if (new Set(approved.map((p) => p.date)).size !== approved.length)
    throw new Error("Only one approved plan per date is allowed");
  for (const plan of approved) {
    const profile = ws.profiles[0];
    if (!profile) throw new Error("Configure availability first");
    const free = subtractBusy(
      [
        {
          start: localInstant(plan.date, profile.day_start, profile.timezone),
          end: localInstant(plan.date, profile.day_end, profile.timezone),
        },
      ],
      ws.calendar_events.map((e) => ({ start: e.starts_at, end: e.ends_at })),
    );
    validateBlocks(plan.blocks, free);
    const capacity = Math.floor(
      Math.min(
        profile.daily_minutes[dayIndex(plan.date)],
        free.reduce((sum, g) => sum + minutes(g.start, g.end), 0),
      ) *
        (1 - profile.reserve_percent / 100),
    );
    const total = plan.blocks.reduce(
      (n, b) => n + minutes(b.starts_at, b.ends_at),
      0,
    );
    if (total > plan.available_minutes || total > capacity)
      throw new Error("Plan exceeds available reserved capacity");
    for (const id of new Set(plan.blocks.map((b) => b.task_id))) {
      reference("tasks", id);
      const task = ws.tasks.find((t) => t.id === id)!;
      const blocks = plan.blocks.filter((b) => b.task_id === id);
      if (
        blocks.some(
          (b) => minutes(b.starts_at, b.ends_at) < task.minimum_minutes,
        ) ||
        Math.abs(
          blocks.reduce((n, b) => n + minutes(b.starts_at, b.ends_at), 0) -
            task.estimated_minutes,
        ) > 0.01 ||
        (!task.interruptible && blocks.length !== 1)
      )
        throw new Error("Plan violates task duration");
      if (task.deadline && task.deadline < plan.date)
        throw new Error("Plan schedules work after its deadline");
      const problem = ws.problems.find((p) => p.id === task.problem_id);
      if (problem && !profile.active_difficulties.includes(problem.difficulty))
        throw new Error("Problem difficulty excluded from scheduling");
      for (const dep of task.dependency_ids) {
        if (ws.tasks.find((t) => t.id === dep)?.status === "completed")
          continue;
        const predecessors = plan.blocks.filter((b) => b.task_id === dep);
        if (
          !predecessors.length ||
          Math.max(...predecessors.map((b) => Date.parse(b.ends_at))) >
            Math.min(...blocks.map((b) => Date.parse(b.starts_at)))
        )
          throw new Error("Plan violates task prerequisites");
      }
    }
  }
}
export function upsertRecord(ws: Workspace, kind: Kind, record: Records[Kind]) {
  const rows = ws[kind] as Records[Kind][];
  const i = rows.findIndex((r) => r.id === record.id);
  if (i < 0) rows.push(record);
  else rows[i] = record;
}
