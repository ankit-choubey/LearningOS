# Scheduling and learning rules

The first-release planner seeks useful eligible work within real time. It does not fabricate capacity or truncate an uninterrupted task to make it fit.

## Capacity

Interpret the daily learning window in the configured IANA timezone and convert it to UTC. Reject ambiguous or nonexistent local times at DST transitions rather than silently guessing. Remove occupied calendar intervals, merging overlaps naturally through interval subtraction. Clamp today's start to the current time. Cap the remaining minutes at the configured daily budget, then reserve the contingency percentage.

Keep separate useful gaps. Two thirty-minute gaps do not fit a continuous sixty-minute task. An interruptible task can be split if every piece satisfies its minimum useful duration; the allocator leaves a useful-sized remainder. The database independently checks final blocks and reserved capacity.

## Eligibility and ranking

Only ready tasks are scheduled. Completed prerequisites unlock dependents; a prerequisite included earlier in the proposal may unlock its dependent later in the same proposal. Missing references and cycles are invalid. Excluded difficulties and past deadlines produce visible unscheduled reasons. Mandatory deadline-bound work and the prerequisites needed to unlock it are ranked before ordinary priority.

The current tie-breakers are priority, creation timestamp, and stable ID. The full weighted goal/deadline/weakness/revision/unlocking/preference model is later work. Replanning is blocked while a session is running or paused. Missed work remains available for reassessment; it is not multiplied into tomorrow's workload.

## Goal feasibility

Confirmed date-only deadlines permit a provisional comparison over a maximum one-year horizon. Compute capacity by daily windows, budget, protected events, current time, and reserve. Include active competing top-level goals at equal or higher priority that require capacity before that target. Show shortfall explicitly. Missing deadline or zero workload estimate remains unknown. Future unrecorded commitments and uncertain estimates prevent a guarantee of success.

The goal workload is an editable remaining estimate. Completing a session does not automatically subtract arbitrary minutes or assert goal achievement. Milestone estimates should be included consistently in the parent's estimate; the weekly summary counts top-level goals to avoid adding nested milestones twice.

## Revision

Default offsets are 1, 3, 5, 7, and 21 days from a learning or relearning anchor, not consecutive gaps. One schedule exists per problem. Missed dates do not become multiple historical backlog items. After an eligible independent review, advance to the next anchor offset or tomorrow if that offset is already past. Significant assistance or failure starts targeted reinforcement from a new anchor.

Early successful practice does not advance a future delayed review. Each revision attempt records the review date it was targeting; delayed-recall metrics only include recorded revisions completed on or after that date. Assistance levels remain attached to the historical attempt. An editorial solution remains assisted even if the learner solves the same problem independently later.

Due reviews create one planner task for the current review event when planning. A new attempt cancels obsolete ready review tasks. Finishing the review session records a revision attempt and updates its schedule in the same local/server transaction.

## Metrics

Independent solutions count unique problems with a correct A0 attempt. Assisted successes are attempts with a correct outcome and A1–A5. Independent assessment success uses correct A0 assessment/variation attempts divided by all recorded assessment/variation attempts. Ordinary practice is excluded. Delayed recall uses eligible recorded due-review attempts; pending reviews are displayed separately.

Activity time and learning outcomes have different meanings. Session time is counted once in domain analytics. Generic completion and tutorial viewing do not establish competency. Missing data yields unknown rates rather than zero. No universal interview-readiness score is claimed.
