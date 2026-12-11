# Data model and application contracts

All records have stable UUIDs, `user_id`, creation and update timestamps, and a positive integer version. Date-only deadlines and review dates remain dates. Calendar and session timestamps are UTC instants. The profile stores an explicit IANA timezone.

| Table            | Purpose                                                                                            | Important protections                                                                                                  |
| ---------------- | -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| profiles         | Name, timezone, daily capacity, learning window, reserve, revision policy, active difficulty scope | One profile per user; validated values                                                                                 |
| goals            | Goals and nested milestones                                                                        | Parent ownership, lifecycle, no hierarchy cycles                                                                       |
| problems         | Canonical DSA question catalogue                                                                   | Unique owner + canonical URL, explicit sources and difficulty                                                          |
| tasks            | Executable work and due-review tasks                                                               | Owned goal/problem references, prerequisites, no dependency cycles, positive useful durations, unique review event key |
| sessions         | Actual execution and persistent timer                                                              | One running or paused session per user; valid state and timestamps                                                     |
| attempts         | Historical learning evidence                                                                       | Append-only, same-owner references, assistance preserved, trusted verification cannot be forged by ordinary clients    |
| review_schedules | One current review state per problem                                                               | Unique owner + problem, linked attempt, anchor/due dates and stage                                                     |
| inbox_items      | Original captures                                                                                  | Preserved text and explicit idea/link/text type                                                                        |
| notes            | Knowledge, concepts, mistakes, project notes, and ideas                                            | Private flag, owner access, generated full-text-search index                                                           |
| calendar_events  | Individual commitments                                                                             | Valid intervals and owning user; manual commitments protected from automatic movement                                  |
| plans            | Approved and superseded daily plans                                                                | One approved plan per date; server checks intervals, capacity, difficulty, dependencies, and durations                 |
| sync_operations  | Exactly-once application effects                                                                   | Unique owner + operation ID, payload reuse check                                                                       |
| outbox_events    | Future external projection events                                                                  | Written in the same transaction as authoritative changes; no external publisher implemented yet                        |
| audit_logs       | Significant operation receipts                                                                     | Owner access, no privileged credentials                                                                                |

Mutable history is versioned for optimistic concurrency. Attempts are immutable. Plans are superseded during replanning or availability changes. Complete historical versions of every mutable note/goal, account-deletion tooling, and a full operational audit browser remain roadmap work; do not equate a version counter with complete revision history.

## Browser storage

`records` caches owner-scoped typed records. `operations` stores atomic batches with a transaction sequence, status, retry count, and optional retry date. `recoveries` retains explicitly preserved pending input from conflict reconciliation. Account caches are isolated by owner but are not separately encrypted at rest. An ordinary sign-out does not erase a user's unsynchronized history from the browser.

IndexedDB transactions run the shared workspace validator before accepting a batch. PostgreSQL validates independently, so bypassing the UI does not bypass authorization or critical relational and scheduling constraints.

## Transaction API

`apply_changes(p_operation_id uuid, p_changes jsonb)` is callable only by an authenticated user. Each change is:

```json
{
  "kind": "tasks",
  "base_version": 0,
  "record": {
    "id": "stable-uuid",
    "user_id": "authenticated-user-uuid",
    "version": 1
  }
}
```

The real record must include the fields defined by that table. New records use base version zero; updates increment the previous version exactly once. The operation ID is retained across retries. Reusing it with a different payload is rejected. Any invalid change rolls back the batch.

`read_workspace()` returns the authenticated user's current table arrays in one database statement snapshot. It does not accept a user ID from the caller. The client parses the response through Zod before caching it.

The first release loads the user's current workspace into the browser and searches it locally. PostgreSQL full-text indexing exists, but paginated remote search and incremental delta synchronization are not implemented. Revisit this before very large datasets make whole-workspace reads expensive.

## Service-level workflows

- Import preview → explicit import confirmation → canonical catalogue update.
- Start session → task in progress + running session in one operation.
- Finish DSA session → immutable attempt + review update + task/session completion in one operation.
- Finish generic session → task/session completion + optional private reflection.
- Plan day → due-review task maintenance → deterministic proposal generation and interval validation → supersede prior approved plan + store new approved plan.
- Edit availability/add commitment → preserve existing plan as superseded → save availability → user generates a fresh plan.
- Export → record schema, counts, checksum, application version, and timestamp.
- Restore → parse and verify → validate relationships → require empty destination → commit all restored records transactionally.
