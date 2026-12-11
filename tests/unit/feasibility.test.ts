import { describe, it, expect } from "vitest";
import { goalFeasibility } from "../../src/core/feasibility";
import { base, type Records } from "../../src/core/schema";
import { profile, user } from "../fixtures";
const goal = (v: Partial<Records["goals"]> = {}): Records["goals"] => ({
  ...base(user),
  title: "Interview preparation",
  description: "",
  domain: "dsa",
  status: "active",
  priority: 1,
  deadline: "2027-01-01",
  estimated_minutes: 300,
  success_criteria: "Independent solutions",
  parent_id: null,
  ...v,
});
describe("goal feasibility", () => {
  it("reports the real shortfall and does not shorten tasks to fit", () => {
    const r = goalFeasibility(
      goal(),
      [],
      profile(),
      [],
      new Date("2027-01-01T00:00Z"),
    );
    expect(r.capacity).toBe(240);
    expect(r.shortfall).toBe(60);
    expect(r.status).toBe("reduce");
  });
  it("treats unconfirmed dates and zero workload as unknown", () => {
    expect(
      goalFeasibility(goal({ deadline: null }), [], profile(), []).status,
    ).toBe("unknown");
    expect(
      goalFeasibility(
        goal({ estimated_minutes: 0 }),
        [],
        profile(),
        [],
        new Date("2027-01-01T00:00Z"),
      ).status,
    ).toBe("unknown");
  });
  it("accounts for competing active commitments", () => {
    const a = goal({ estimated_minutes: 120 }),
      b = goal({ estimated_minutes: 180 });
    const r = goalFeasibility(
      a,
      [a, b],
      profile(),
      [],
      new Date("2027-01-01T00:00Z"),
    );
    expect(r.competing).toBe(180);
    expect(r.shortfall).toBe(60);
  });
});
