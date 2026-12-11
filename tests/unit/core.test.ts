import { describe, expect, it } from "vitest";
import {
  generatePlan,
  subtractBusy,
  validateBlocks,
  validateDependencies,
  feasibility,
} from "../../src/core/planner";
import { addDays, localInstant, today } from "../../src/core/time";
import { previewImport, canonicalUrl } from "../../src/core/imports";
import {
  estimateDuration,
  learningMetrics,
  nextReview,
} from "../../src/core/learning";
import { base, profileSchema } from "../../src/core/schema";
import { profile, task, problem, attempt, user } from "../fixtures";
const date = "2027-01-01",
  now = new Date("2026-12-01T00:00:00Z");
describe("scheduler", () => {
  it("reserves capacity and reports impossible workloads", () => {
    const r = generatePlan(
      Array.from({ length: 6 }, () => task()),
      [],
      profile(),
      date,
      [],
      now,
    );
    expect(r.available_minutes).toBe(240);
    expect(r.blocks).toHaveLength(4);
    expect(r.unscheduled).toHaveLength(2);
    expect(feasibility(380 * 60, 240 * 60).shortfall).toBe(140 * 60);
  });
  it("merges occupied intervals", () => {
    expect(
      subtractBusy(
        [{ start: "2027-01-01T10:00Z", end: "2027-01-01T14:00Z" }],
        [
          { start: "2027-01-01T11:00Z", end: "2027-01-01T12:30Z" },
          { start: "2027-01-01T12:00Z", end: "2027-01-01T13:00Z" },
        ],
      ),
    ).toEqual([
      { start: "2027-01-01T10:00:00.000Z", end: "2027-01-01T11:00:00.000Z" },
      { start: "2027-01-01T13:00:00.000Z", end: "2027-01-01T14:00:00.000Z" },
    ]);
  });
  it("does not combine separate gaps for uninterrupted work", () => {
    const p = {
      ...profile(),
      day_start: "18:00",
      day_end: "20:00",
      reserve_percent: 0,
    };
    const e = {
      ...base(user),
      title: "Protected",
      starts_at: localInstant(date, "18:30", p.timezone),
      ends_at: localInstant(date, "19:30", p.timezone),
      locked: true,
      kind: "protected" as const,
      external_id: null,
    };
    const r = generatePlan([task()], [e], p, date, [], now);
    expect(r.blocks).toHaveLength(0);
    expect(r.unscheduled[0].reason).toContain("uninterrupted");
  });
  it("orders prerequisites before dependents despite priority", () => {
    const a = task({ priority: 5 }),
      b = task({ dependency_ids: [a.id] });
    const r = generatePlan([b, a], [], profile(), date, [], now);
    expect(r.blocks.map((b) => b.task_id)).toEqual([a.id, b.id]);
    expect(Date.parse(r.blocks[1].starts_at)).toBeGreaterThanOrEqual(
      Date.parse(r.blocks[0].ends_at),
    );
  });
  it("blocks deferred prerequisites", () => {
    const a = task({ status: "deferred" });
    expect(
      generatePlan(
        [a, task({ dependency_ids: [a.id] })],
        [],
        profile(),
        date,
        [],
        now,
      ).unscheduled[0].reason,
    ).toContain("prerequisite");
  });
  it("rejects dependency cycles and missing dependencies", () => {
    const a = task(),
      b = task({ dependency_ids: [a.id] });
    a.dependency_ids = [b.id];
    expect(() => validateDependencies([a, b])).toThrow("cycle");
    expect(() =>
      validateDependencies([task({ dependency_ids: [crypto.randomUUID()] })]),
    ).toThrow("does not exist");
  });
  it("excludes Hard problems from active scheduling", () => {
    const p = problem({ difficulty: "hard" });
    expect(
      generatePlan([task({ problem_id: p.id })], [], profile(), date, [p], now)
        .blocks,
    ).toHaveLength(0);
  });
  it("places deadline-bound work first", () => {
    const a = task({ priority: 5, deadline: date });
    expect(
      generatePlan([task(), a], [], profile(), date, [], now).blocks[0].task_id,
    ).toBe(a.id);
  });
  it("does not schedule past intervals or expired deadlines", () => {
    expect(
      generatePlan(
        [task()],
        [],
        profile(),
        date,
        [],
        new Date("2027-01-02T00:00Z"),
      ).blocks,
    ).toHaveLength(0);
    expect(
      generatePlan(
        [task({ deadline: "2026-12-30" })],
        [],
        profile(),
        date,
        [],
        now,
      ).unscheduled[0].reason,
    ).toContain("passed");
  });
  it("rejects overlaps", () => {
    const id = task().id;
    expect(() =>
      validateBlocks(
        [
          {
            task_id: id,
            starts_at: "2027-01-01T10:00Z",
            ends_at: "2027-01-01T11:30Z",
          },
          {
            task_id: id,
            starts_at: "2027-01-01T11:00Z",
            ends_at: "2027-01-01T12:00Z",
          },
        ],
        [{ start: "2027-01-01T10:00Z", end: "2027-01-01T13:00Z" }],
      ),
    ).toThrow("overlapping");
  });
});
describe("time, imports, evidence", () => {
  it("keeps date-only data and handles leap years", () => {
    expect(today("Asia/Kolkata", new Date("2027-01-01T20:00:00Z"))).toBe(
      "2027-01-02",
    );
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
  });
  it("rejects ambiguous DST time and invalid preferences", () => {
    expect(() =>
      localInstant("2027-11-07", "01:30", "America/New_York"),
    ).toThrow();
    expect(
      profileSchema.safeParse({ ...profile(), timezone: "invalid" }).success,
    ).toBe(false);
    expect(
      profileSchema.safeParse({ ...profile(), revision_offsets: [3, 1] })
        .success,
    ).toBe(false);
  });
  it("canonicalizes platform IDs without merging distinct questions", () => {
    const rows = [
      {
        title: "Sum",
        url: "https://leetcode.com/problems/two-sum/description/?utm_source=test",
        difficulty: "Easy",
      },
      {
        title: "Sum",
        url: "https://www.leetcode.com/problems/two-sum/",
        difficulty: "easy",
      },
    ];
    expect(previewImport(JSON.stringify(rows), "json").duplicates).toBe(1);
    expect(canonicalUrl("https://example.com/a")).not.toBe(
      canonicalUrl("https://example.com/b"),
    );
  });
  it("parses quoted CSV and pattern separators", () => {
    const p = previewImport(
      'title,url,difficulty,topic,patterns\n"Sum, two",https://example.com/a,Medium,Arrays,Hashing|Pointers',
      "csv",
    );
    expect(p.rows[0].title).toBe("Sum, two");
    expect(p.rows[0].patterns).toEqual(["Hashing", "Pointers"]);
  });
  it("rejects malformed data, unsafe URLs, oversized uploads", () => {
    expect(() => previewImport("{no", "json")).toThrow("Invalid JSON");
    expect(() => previewImport('[{"title":"Missing URL"}]', "json")).toThrow(
      "Row 1",
    );
    expect(() => canonicalUrl("javascript:alert(1)")).toThrow();
    expect(() => previewImport("x".repeat(2_000_001), "json")).toThrow("2 MB");
  });
  it("keeps assisted outcomes distinct from independent evidence", () => {
    const p = problem(),
      a = attempt(p.id, { assistance: 4 });
    expect(learningMetrics([a]).independent).toBe(0);
    expect(learningMetrics([a, attempt(p.id)]).independent).toBe(1);
    expect(a.assistance).toBe(4);
  });
  it("returns unknown rates without data and defines assessment denominator", () => {
    expect(learningMetrics([]).assessmentRate).toBeNull();
    const p = problem();
    const r = learningMetrics([
      attempt(p.id),
      attempt(p.id, { attempt_type: "assessment", assistance: 1 }),
    ]);
    expect(r.assessmentSamples).toBe(1);
    expect(r.assessmentRate).toBe(0);
  });
  it("uses anchor offsets and collapses missed reviews", () => {
    const p = problem(),
      a = attempt(p.id),
      first = nextReview(a, "2027-01-01", [1, 3, 5, 7, 21]);
    expect(first.due_date).toBe("2027-01-02");
    const existing = {
      ...base(user),
      ...first,
      problem_id: p.id,
      last_attempt_id: a.id,
    };
    const next = nextReview(
      attempt(p.id, { attempt_type: "revision" }),
      "2027-01-10",
      [1, 3, 5, 7, 21],
      existing,
    );
    expect(next.due_date).toBe("2027-01-11");
    expect(next.stage).toBe(1);
  });
  it("resets anchor after assisted review", () => {
    const r = nextReview(
      attempt(problem().id, { assistance: 4, attempt_type: "revision" }),
      "2027-01-10",
      [1, 3, 5],
    );
    expect(r.anchor_date).toBe("2027-01-10");
    expect(r.reason).toContain("Relearn");
  });
  it("uses median estimates and low confidence with small samples", () => {
    expect(estimateDuration(45, [35, 42, 50, 40, 43]).minutes).toBe(42);
    expect(estimateDuration(45, [100]).confidence).toBe("low");
  });
});

describe("review eligibility", () => {
  it("does not advance delayed review for early practice", () => {
    const p = problem(),
      a = attempt(p.id),
      existing = {
        ...base(user),
        problem_id: p.id,
        anchor_date: "2027-01-01",
        due_date: "2027-01-02",
        stage: 0,
        status: "pending" as const,
        last_attempt_id: a.id,
        reason: "Delayed recall",
      };
    expect(
      nextReview(
        { ...a, attempt_type: "revision" },
        "2027-01-01",
        [1, 3, 5],
        existing,
      ).stage,
    ).toBe(0);
    expect(
      learningMetrics([
        { ...a, attempt_type: "revision", scheduled_review_date: "2027-01-02" },
      ]).retentionRate,
    ).toBeNull();
    expect(
      learningMetrics([
        { ...a, attempt_type: "revision", scheduled_review_date: "2027-01-01" },
      ]).retentionRate,
    ).toBe(1);
  });
  it("preserves both source references when duplicate rows share one canonical problem", () => {
    const raw = {
      title: "Two Sum",
      url: "https://leetcode.com/problems/two-sum",
      difficulty: "easy",
    };
    expect(
      previewImport(
        JSON.stringify([
          { ...raw, source: "Striver" },
          { ...raw, source: "NeetCode" },
        ]),
        "json",
      ).rows[0].sources,
    ).toEqual(["Striver", "NeetCode"]);
  });
});

describe("deadline dependencies and split allocation", () => {
  it("gives a mandatory task prerequisite its deadline urgency", () => {
    const p = {
      ...profile(),
      daily_minutes: [120, 120, 120, 120, 120, 120, 120],
      reserve_percent: 0,
    };
    const prerequisite = task({ priority: 5 }),
      mandatory = task({ dependency_ids: [prerequisite.id], deadline: date }),
      optional = task({ priority: 1 });
    const r = generatePlan(
      [optional, mandatory, prerequisite],
      [],
      p,
      date,
      [],
      now,
    );
    expect(r.blocks.map((b) => b.task_id)).toEqual([
      prerequisite.id,
      mandatory.id,
    ]);
    expect(r.unscheduled[0].task_id).toBe(optional.id);
  });
  it("leaves a useful minimum-sized remainder when splitting", () => {
    const p = {
      ...profile(),
      day_start: "18:00",
      day_end: "20:00",
      reserve_percent: 0,
    };
    const event = {
      ...base(user),
      title: "Break",
      starts_at: localInstant(date, "19:00", p.timezone),
      ends_at: localInstant(date, "19:15", p.timezone),
      kind: "protected" as const,
      locked: true,
      external_id: null,
    };
    const r = generatePlan(
      [
        task({
          estimated_minutes: 90,
          minimum_minutes: 45,
          interruptible: true,
        }),
      ],
      [event],
      p,
      date,
      [],
      now,
    );
    expect(r.blocks).toHaveLength(2);
    expect(
      r.blocks.map(
        (b) => (Date.parse(b.ends_at) - Date.parse(b.starts_at)) / 60000,
      ),
    ).toEqual([45, 45]);
  });
});
