import type { Records } from "./schema";
import { dayIndex, localInstant, minutes } from "./time";
export interface Interval {
  start: string;
  end: string;
}
export interface PlanResult {
  blocks: Records["plans"]["blocks"];
  unscheduled: Records["plans"]["unscheduled"];
  available_minutes: number;
}
export function subtractBusy(
  available: Interval[],
  busy: Interval[],
): Interval[] {
  let gaps = available
    .map((i) => ({ start: Date.parse(i.start), end: Date.parse(i.end) }))
    .filter((i) => i.end > i.start);
  for (const b of busy) {
    const start = Date.parse(b.start),
      end = Date.parse(b.end);
    gaps = gaps.flatMap((i) =>
      end <= i.start || start >= i.end
        ? [i]
        : [
            { start: i.start, end: Math.min(i.end, start) },
            { start: Math.max(i.start, end), end: i.end },
          ].filter((j) => j.end > j.start),
    );
  }
  return gaps
    .sort((a, b) => a.start - b.start)
    .map((i) => ({
      start: new Date(i.start).toISOString(),
      end: new Date(i.end).toISOString(),
    }));
}
export function validateDependencies(tasks: Records["tasks"][]): void {
  const map = new Map(tasks.map((t) => [t.id, t]));
  const active = new Set<string>(),
    done = new Set<string>();
  function visit(id: string) {
    if (active.has(id)) throw new Error("Task dependencies contain a cycle");
    if (done.has(id)) return;
    const t = map.get(id);
    if (!t) throw new Error("Task prerequisite does not exist");
    active.add(id);
    t.dependency_ids.forEach(visit);
    active.delete(id);
    done.add(id);
  }
  tasks.forEach((t) => visit(t.id));
}
export function validateBlocks(
  blocks: Records["plans"]["blocks"],
  free: Interval[],
): void {
  const ordered = [...blocks].sort(
    (a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at),
  );
  ordered.forEach((b, i) => {
    const s = Date.parse(b.starts_at),
      e = Date.parse(b.ends_at);
    if (
      !(e > s) ||
      !free.some((g) => s >= Date.parse(g.start) && e <= Date.parse(g.end))
    )
      throw new Error("Plan violates availability");
    if (i && s < Date.parse(ordered[i - 1].ends_at))
      throw new Error("Plan contains overlapping sessions");
  });
}
export function generatePlan(
  tasks: Records["tasks"][],
  events: Records["calendar_events"][],
  profile: Records["profiles"],
  date: string,
  problems: Records["problems"][] = [],
  now = new Date(),
): PlanResult {
  validateDependencies(tasks);
  const available = [
    {
      start: localInstant(date, profile.day_start, profile.timezone),
      end: localInstant(date, profile.day_end, profile.timezone),
    },
  ];
  if (Date.parse(available[0].start) < now.getTime())
    available[0].start = now.toISOString();
  const free = subtractBusy(
    available,
    events.map((e) => ({ start: e.starts_at, end: e.ends_at })),
  );
  const reserve = 1 - profile.reserve_percent / 100;
  const capacity = Math.floor(
    Math.min(
      profile.daily_minutes[dayIndex(date)],
      free.reduce((n, i) => n + minutes(i.start, i.end), 0),
    ) * reserve,
  );
  let remaining = capacity;
  const gaps = free.map((g) => ({
    start: Date.parse(g.start),
    end: Date.parse(g.end),
  }));
  const result: PlanResult = {
    blocks: [],
    unscheduled: [],
    available_minutes: capacity,
  };
  const eligible = tasks.filter((t) => t.status === "ready");
  const deadlines = new Map(tasks.map((t) => [t.id, t.deadline]));
  const taskMap = new Map(tasks.map((t) => [t.id, t]));
  function inheritDeadline(id: string, deadline: string) {
    const old = deadlines.get(id);
    if (old && old < deadline) deadline = old;
    deadlines.set(id, deadline);
    for (const dep of taskMap.get(id)!.dependency_ids) {
      if (!deadlines.get(dep) || deadline < deadlines.get(dep)!)
        inheritDeadline(dep, deadline);
    }
  }
  for (const task of tasks)
    if (task.deadline) inheritDeadline(task.id, task.deadline);
  const ranked = [...eligible].sort((a, b) => {
    const ad = deadlines.get(a.id),
      bd = deadlines.get(b.id);
    if (ad !== bd) {
      if (!ad) return 1;
      if (!bd) return -1;
      return ad.localeCompare(bd);
    }
    return (
      a.priority - b.priority ||
      a.created_at.localeCompare(b.created_at) ||
      a.id.localeCompare(b.id)
    );
  });
  const completed = new Set(
    tasks.filter((t) => t.status === "completed").map((t) => t.id),
  );
  const pending = [...ranked];
  while (pending.length) {
    const idx = pending.findIndex((t) =>
      t.dependency_ids.every((d) => completed.has(d)),
    );
    if (idx < 0) {
      pending.forEach((t) =>
        result.unscheduled.push({
          task_id: t.id,
          reason: "Unfinished prerequisite",
        }),
      );
      break;
    }
    const t = pending.splice(idx, 1)[0];
    const p = problems.find((p) => p.id === t.problem_id);
    if (p && !profile.active_difficulties.includes(p.difficulty)) {
      result.unscheduled.push({
        task_id: t.id,
        reason: "Difficulty excluded from current scope",
      });
      continue;
    }
    if (t.deadline && t.deadline < date) {
      result.unscheduled.push({
        task_id: t.id,
        reason: "Deadline has passed; reassess before scheduling",
      });
      continue;
    }
    const prereqEnd = Math.max(
      0,
      ...result.blocks
        .filter((b) => t.dependency_ids.includes(b.task_id))
        .map((b) => Date.parse(b.ends_at)),
    );
    const trial = gaps.map((g) => ({
      ...g,
      start: Math.max(g.start, prereqEnd),
    }));
    let needed = t.estimated_minutes;
    const blocks: Records["plans"]["blocks"] = [];
    if (needed <= remaining) {
      for (const g of trial) {
        const fit = Math.floor((g.end - g.start) / 60000);
        let amount = t.interruptible
          ? Math.min(fit, needed)
          : fit >= needed
            ? needed
            : 0;
        if (
          t.interruptible &&
          needed > amount &&
          needed - amount < t.minimum_minutes
        )
          amount = needed - t.minimum_minutes;
        if (amount < t.minimum_minutes) continue;
        if (amount <= 0) continue;
        blocks.push({
          task_id: t.id,
          starts_at: new Date(g.start).toISOString(),
          ends_at: new Date(g.start + amount * 60000).toISOString(),
        });
        g.start += amount * 60000;
        needed -= amount;
        if (!needed) break;
      }
    }
    if (needed) {
      result.unscheduled.push({
        task_id: t.id,
        reason:
          t.estimated_minutes > remaining
            ? "Exceeds remaining reserved capacity"
            : "No suitable uninterrupted interval",
      });
      continue;
    }
    for (const b of blocks) {
      const i = gaps.findIndex(
        (g) =>
          Date.parse(b.starts_at) >= g.start && Date.parse(b.ends_at) <= g.end,
      );
      if (i >= 0) {
        const g = gaps[i];
        gaps.splice(
          i,
          1,
          ...[
            { start: g.start, end: Date.parse(b.starts_at) },
            { start: Date.parse(b.ends_at), end: g.end },
          ].filter((x) => x.end > x.start),
        );
      }
    }
    remaining -= t.estimated_minutes;
    result.blocks.push(...blocks);
    completed.add(t.id);
  }
  result.blocks.sort(
    (a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at),
  );
  validateBlocks(result.blocks, free);
  return result;
}
export function feasibility(demand: number, available: number) {
  if (demand < 0 || available < 0)
    throw new Error("Workload and capacity must be nonnegative");
  return {
    demand,
    available,
    shortfall: Math.max(0, demand - available),
    recommendation:
      demand > available ? ("reduce" as const) : ("accept" as const),
  };
}
