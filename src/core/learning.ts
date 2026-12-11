import type { Records } from "./schema";
import { addDays, today } from "./time";
export function nextReview(
  attempt: Records["attempts"],
  date: string,
  offsets: number[],
  existing?: Records["review_schedules"],
) {
  const independent = attempt.outcome === "correct" && attempt.assistance === 0;
  if (
    existing &&
    independent &&
    (existing.status === "completed" || date < existing.due_date)
  )
    return {
      anchor_date: existing.anchor_date,
      stage: existing.stage,
      status: existing.status,
      due_date: existing.due_date,
      reason: existing.reason,
    };
  if (attempt.attempt_type === "revision" && existing && independent) {
    const stage = existing.stage + 1;
    return {
      anchor_date: existing.anchor_date,
      stage,
      status:
        stage >= offsets.length ? ("completed" as const) : ("pending" as const),
      due_date:
        stage >= offsets.length
          ? date
          : [addDays(existing.anchor_date, offsets[stage]), addDays(date, 1)]
              .sort()
              .at(-1)!,
      reason: "Independent recall; continue spaced revision",
    };
  }
  if (existing && attempt.attempt_type !== "revision" && independent)
    return {
      anchor_date: existing.anchor_date,
      stage: existing.stage,
      status: existing.status,
      due_date: existing.due_date,
      reason: existing.reason,
    };
  return {
    anchor_date: date,
    stage: 0,
    status: "pending" as const,
    due_date: addDays(date, offsets[0]),
    reason: independent
      ? "First delayed independent recall"
      : attempt.assistance >= 2
        ? "Relearn and reconstruct without the solution"
        : "Targeted reinforcement after difficulty",
  };
}
export function learningMetrics(
  attempts: Records["attempts"][],
  timezone = "Asia/Kolkata",
) {
  const independent = attempts.filter(
    (a) => a.outcome === "correct" && a.assistance === 0,
  );
  const assessments = attempts.filter(
    (a) => a.attempt_type === "assessment" || a.attempt_type === "variation",
  );
  const successful = assessments.filter(
    (a) => a.outcome === "correct" && a.assistance === 0,
  );
  const revisions = attempts.filter(
    (a) =>
      a.attempt_type === "revision" &&
      a.scheduled_review_date !== null &&
      today(timezone, new Date(a.attempted_at)) >= a.scheduled_review_date,
  );
  return {
    attempted: new Set(attempts.map((a) => a.problem_id)).size,
    independent: new Set(independent.map((a) => a.problem_id)).size,
    assisted: attempts.filter(
      (a) => a.outcome === "correct" && a.assistance > 0,
    ).length,
    assessmentSamples: assessments.length,
    assessmentRate: assessments.length
      ? successful.length / assessments.length
      : null,
    retentionSamples: revisions.length,
    retentionRate: revisions.length
      ? revisions.filter((a) => a.outcome === "correct" && a.assistance === 0)
          .length / revisions.length
      : null,
    recordedMinutes: attempts.reduce((n, a) => n + a.duration_seconds / 60, 0),
  };
}
export function estimateDuration(initial: number, comparable: number[]) {
  const sorted = comparable
    .filter((n) => n > 0 && Number.isFinite(n))
    .slice(-20)
    .sort((a, b) => a - b);
  const n = sorted.length;
  const median = n
    ? (sorted[Math.floor((n - 1) / 2)] + sorted[Math.floor(n / 2)]) / 2
    : initial;
  return {
    minutes: n >= 5 ? median : Math.round((initial * (5 - n) + median * n) / 5),
    sampleSize: n,
    confidence: n >= 5 ? "medium" : "low",
  };
}
