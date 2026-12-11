import { z } from "zod";
const id = z.string().uuid();
const text = z.string().trim().min(1).max(500);
const iso = z.iso.datetime({ offset: true });
export const domainSchema = z.enum([
  "dsa",
  "development",
  "core_cs",
  "additional",
]);
export type Domain = z.infer<typeof domainSchema>;
export const baseSchema = z.object({
  id,
  user_id: id,
  created_at: iso,
  updated_at: iso,
  version: z.number().int().positive(),
});
const date = z.iso.date();
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const profileSchema = baseSchema
  .extend({
    name: text,
    timezone: z.string().refine((v) => {
      try {
        new Intl.DateTimeFormat("en", { timeZone: v });
        return true;
      } catch {
        return false;
      }
    }, "Use a valid IANA timezone"),
    daily_minutes: z.array(z.number().int().min(0).max(720)).length(7),
    reserve_percent: z.number().min(0).max(80),
    day_start: clock,
    day_end: clock,
    revision_offsets: z
      .array(z.number().int().min(1).max(365))
      .min(1)
      .max(20)
      .refine(
        (a) => a.every((n, i) => i === 0 || n > a[i - 1]),
        "Offsets must be strictly increasing",
      ),
    active_difficulties: z.array(z.enum(["easy", "medium", "hard"])).min(1),
  })
  .refine(
    (p) => p.day_start < p.day_end,
    "Availability end must be after start",
  );
export const goalSchema = baseSchema.extend({
  title: text,
  description: z.string().max(10000),
  domain: domainSchema,
  status: z.enum(["proposed", "active", "paused", "completed", "archived"]),
  priority: z.number().int().min(1).max(5),
  deadline: date.nullable(),
  estimated_minutes: z.number().int().min(0),
  success_criteria: z.string().max(5000),
  parent_id: id.nullable(),
});
export const problemSchema = baseSchema.extend({
  canonical_key: text,
  title: text,
  url: z.url().refine((v) => /^https?:/.test(v)),
  difficulty: z.enum(["easy", "medium", "hard"]),
  topic: text,
  patterns: z.array(text).max(30),
  sources: z.array(text).max(100),
  representative: z.boolean(),
});
export const taskSchema = baseSchema
  .extend({
    title: text,
    domain: domainSchema,
    goal_id: id.nullable(),
    problem_id: id.nullable(),
    status: z.enum([
      "ready",
      "in_progress",
      "completed",
      "blocked",
      "deferred",
      "cancelled",
    ]),
    estimated_minutes: z.number().int().min(1).max(1440),
    minimum_minutes: z.number().int().min(1).max(1440),
    interruptible: z.boolean(),
    priority: z.number().int().min(1).max(5),
    deadline: date.nullable(),
    dependency_ids: z.array(id),
    completion_criteria: z.string().max(5000),
    review_key: z.string().max(150).nullable().default(null),
  })
  .refine(
    (t) => t.minimum_minutes <= t.estimated_minutes,
    "Minimum useful duration exceeds estimated duration",
  );
export const attemptSchema = baseSchema.extend({
  problem_id: id,
  session_id: id.nullable(),
  attempt_type: z.enum([
    "initial",
    "practice",
    "revision",
    "variation",
    "assessment",
  ]),
  assistance: z.number().int().min(0).max(5),
  outcome: z.enum(["correct", "partial", "incorrect", "abandoned"]),
  duration_seconds: z.number().int().min(0).max(86400),
  mistake: z.string().max(500),
  insight: z.string().max(10000),
  time_complexity: z.string().max(500),
  space_complexity: z.string().max(500),
  verification: z.enum([
    "self_reported",
    "judge_verified",
    "reviewer_verified",
  ]),
  attempted_at: iso,
  scheduled_review_date: date.nullable().default(null),
});
export const reviewSchema = baseSchema.extend({
  problem_id: id,
  anchor_date: date,
  due_date: date,
  stage: z.number().int().min(0).max(20),
  status: z.enum(["pending", "completed"]),
  last_attempt_id: id,
  reason: text,
});
export const sessionSchema = baseSchema.extend({
  task_id: id,
  status: z.enum(["running", "paused", "completed", "abandoned"]),
  started_at: iso,
  resumed_at: iso.nullable(),
  active_seconds: z.number().int().min(0).max(86400),
  completed_at: iso.nullable(),
});
export const captureSchema = baseSchema.extend({
  content: z.string().trim().min(1).max(50000),
  status: z.enum(["captured", "needs_review", "processed", "archived"]),
  kind: z.enum(["text", "link", "idea"]),
  source: z.string().max(500),
});
export const noteSchema = baseSchema.extend({
  title: text,
  content: z.string().max(100000),
  domain: domainSchema,
  kind: z.enum(["note", "concept", "mistake", "project", "idea"]),
  source_url: z.string().max(2000),
  private: z.boolean(),
});
export const eventSchema = baseSchema
  .extend({
    title: text,
    starts_at: iso,
    ends_at: iso,
    locked: z.boolean(),
    kind: z.enum(["fixed", "protected", "flexible"]),
    external_id: z.string().nullable(),
  })
  .refine(
    (e) => Date.parse(e.starts_at) < Date.parse(e.ends_at),
    "Event must end after it starts",
  );
export const blockSchema = z.object({
  task_id: id,
  starts_at: iso,
  ends_at: iso,
});
export const planSchema = baseSchema.extend({
  date,
  blocks: z.array(blockSchema),
  unscheduled: z.array(z.object({ task_id: id, reason: z.string() })),
  available_minutes: z.number().min(0),
  status: z.enum(["approved", "superseded"]),
});
export const schemas = {
  profiles: profileSchema,
  goals: goalSchema,
  problems: problemSchema,
  tasks: taskSchema,
  attempts: attemptSchema,
  review_schedules: reviewSchema,
  sessions: sessionSchema,
  inbox_items: captureSchema,
  notes: noteSchema,
  calendar_events: eventSchema,
  plans: planSchema,
};
export type Kind = keyof typeof schemas;
export type Records = { [K in Kind]: z.infer<(typeof schemas)[K]> };
export type Workspace = { [K in Kind]: Records[K][] };
export const kinds = Object.keys(schemas) as Kind[];
export function emptyWorkspace(): Workspace {
  return Object.fromEntries(kinds.map((k) => [k, []])) as unknown as Workspace;
}
export function base(user_id: string) {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    user_id,
    created_at: now,
    updated_at: now,
    version: 1,
  };
}
export function defaultProfile(user_id: string): Records["profiles"] {
  return {
    ...base(user_id),
    id: user_id,
    name: "Learner",
    timezone: "Asia/Kolkata",
    daily_minutes: [180, 180, 180, 180, 120, 360, 300],
    reserve_percent: 20,
    day_start: "18:00",
    day_end: "23:00",
    revision_offsets: [1, 3, 5, 7, 21],
    active_difficulties: ["easy", "medium"],
  };
}
export const domainLabels: Record<Domain, string> = {
  dsa: "DSA",
  development: "Development",
  core_cs: "Core CS",
  additional: "Additional skills",
};
