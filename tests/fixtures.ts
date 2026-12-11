import { base, defaultProfile, type Records } from "../src/core/schema";
export const user = "11111111-1111-4111-8111-111111111111",
  other = "22222222-2222-4222-8222-222222222222";
export const profile = () => ({
  ...defaultProfile(user),
  daily_minutes: [300, 300, 300, 300, 300, 300, 300],
  reserve_percent: 20,
  day_start: "18:00",
  day_end: "23:00",
});
export const task = (v: Partial<Records["tasks"]> = {}): Records["tasks"] => ({
  ...base(user),
  title: "Practice",
  domain: "dsa",
  goal_id: null,
  problem_id: null,
  status: "ready",
  estimated_minutes: 60,
  minimum_minutes: 60,
  interruptible: false,
  priority: 1,
  deadline: null,
  dependency_ids: [],
  completion_criteria: "Independent reconstruction",
  review_key: null,
  ...v,
});
export const problem = (
  v: Partial<Records["problems"]> = {},
): Records["problems"] => ({
  ...base(user),
  canonical_key: "https://leetcode.com/problems/two-sum",
  title: "Two Sum",
  url: "https://leetcode.com/problems/two-sum/",
  difficulty: "easy",
  topic: "Arrays",
  patterns: ["Hashing"],
  sources: ["Test fixture"],
  representative: false,
  ...v,
});
export const attempt = (
  problem_id: string,
  v: Partial<Records["attempts"]> = {},
): Records["attempts"] => ({
  ...base(user),
  problem_id,
  session_id: null,
  attempt_type: "practice",
  assistance: 0,
  outcome: "correct",
  duration_seconds: 1800,
  mistake: "",
  insight: "",
  time_complexity: "",
  space_complexity: "",
  verification: "self_reported",
  attempted_at: "2027-01-01T14:00:00.000Z",
  scheduled_review_date: null,
  ...v,
});
