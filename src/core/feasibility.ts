import type { Records } from "./schema";
import { subtractBusy } from "./planner";
import { addDays, dayIndex, localInstant, minutes, today } from "./time";
export function goalFeasibility(
  goal: Records["goals"],
  goals: Records["goals"][],
  profile: Records["profiles"],
  events: Records["calendar_events"][],
  now = new Date(),
) {
  const start = today(profile.timezone);
  if (!goal.deadline)
    return {
      status: "unknown" as const,
      capacity: null,
      competing: null,
      shortfall: null,
      reason: "Set a confirmed deadline to evaluate time-bound feasibility.",
    };
  if (goal.deadline < start)
    return {
      status: "expired" as const,
      capacity: 0,
      competing: 0,
      shortfall: goal.estimated_minutes,
      reason: "This deadline has passed. Reassess the target before planning.",
    };
  let capacity = 0,
    date = start,
    days = 0;
  while (date <= goal.deadline && days < 366) {
    const from = localInstant(date, profile.day_start, profile.timezone),
      end = localInstant(date, profile.day_end, profile.timezone);
    const free = subtractBusy(
      [
        {
          start: Date.parse(from) < now.getTime() ? now.toISOString() : from,
          end,
        },
      ],
      events.map((e) => ({ start: e.starts_at, end: e.ends_at })),
    );
    capacity += Math.floor(
      Math.min(
        profile.daily_minutes[dayIndex(date)],
        free.reduce((n, g) => n + minutes(g.start, g.end), 0),
      ) *
        (1 - profile.reserve_percent / 100),
    );
    date = addDays(date, 1);
    days++;
  }
  if (date <= goal.deadline)
    return {
      status: "unknown" as const,
      capacity: null,
      competing: null,
      shortfall: null,
      reason: "Feasibility is limited to a one-year planning horizon.",
    };
  const competing = goals
    .filter(
      (g) =>
        g.id !== goal.id &&
        !g.parent_id &&
        g.status === "active" &&
        g.priority <= goal.priority &&
        (!g.deadline || g.deadline <= goal.deadline!),
    )
    .reduce((n, g) => n + g.estimated_minutes, 0);
  if (!goal.estimated_minutes)
    return {
      status: "unknown" as const,
      capacity,
      competing,
      shortfall: null,
      reason:
        "Add a remaining workload estimate. Zero is not proof that this goal needs no effort.",
    };
  const shortfall = Math.max(0, goal.estimated_minutes + competing - capacity);
  return {
    status: shortfall ? ("reduce" as const) : ("fits" as const),
    capacity,
    competing,
    shortfall,
    reason: shortfall
      ? "Reduce or defer work: estimated demand exceeds capacity before this deadline."
      : "The current estimate fits provisional capacity. Future commitments and uncertain estimates can change this.",
  };
}
