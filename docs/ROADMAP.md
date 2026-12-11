# Implementation checklist and product roadmap

The user-provided final master specification is the baseline. Its product requirements are organized into verified incremental releases. The original private document is not committed to the public repository. No credentials, personal curriculum, or confirmed internship deadline have been invented.

Status terminology: **implemented** means code exists and automated coverage is described in ACCEPTANCE_TESTS.md; **manual verification** means an account/device must still be exercised; **planned** means the behavior is not claimed to exist.

## Release 0.1

| Requirement                                          | Specification      | Status                                                                                                          |
| ---------------------------------------------------- | ------------------ | --------------------------------------------------------------------------------------------------------------- |
| Repository, strict TypeScript, build, lockfile, CI   | Parts 2, 3, 33, 34 | Implemented; hosted CI checked separately                                                                       |
| Supabase identity and PostgreSQL authority           | Parts 24, 25, 28   | Implemented; RLS/RPC tests pass in test PostgreSQL; real Supabase/OAuth manual verification                     |
| Editable configuration and initial capacity          | Parts 1.5, 7, 37   | Implemented; no confirmed deadline seeded                                                                       |
| Goals and nested milestones                          | Part 6             | Implemented, with explicit activation and editable estimates; complete goal-change history planned              |
| Manual daily availability and individual commitments | Part 7             | Implemented; multiple windows and recurrence planned                                                            |
| Text/link/idea capture                               | Part 5             | Implemented; original text retained                                                                             |
| DSA JSON/CSV preview and commit                      | Parts 5, 10        | Implemented normalized contract; actual source-file mapping awaits supplied files                               |
| Canonical problems and multi-source deduplication    | Parts 5.5, 10.3    | Implemented exact URL identities; no automatic semantic merging                                                 |
| Append-only assistance-aware attempts                | Parts 10.5–10.8    | Implemented; trusted external verification adapters planned                                                     |
| Fixed review schedule and due review tasks           | Part 10.11         | Implemented; one pending schedule, learning anchors, early-practice handling                                    |
| Basic feasible daily planning                        | Part 8             | Implemented hard constraints and priority/dependency ordering; full weighted ranking planned                    |
| Session lifecycle and minimal result capture         | Part 22.3          | Implemented persistent timer and atomic result save                                                             |
| Searchable history, mistakes, insights, notes        | Parts 15, 22       | Implemented current-workspace search; paginated remote search planned                                           |
| Portable export and safe restore                     | Parts 27, 34       | Implemented JSON checksums/counts and empty-workspace restoration; automated encrypted/full DB recovery planned |
| Responsive UI                                        | Part 22            | Implemented, tested with Chromium desktop/mobile emulation; actual iPhone/Safari manual verification            |
| Online deployment                                    | Parts 29, 34       | Configured and locally dry-run; publishing and real smoke checks await account setup                            |

The first practical release is complete only after the live account/deployment/device acceptance steps pass. Code generation and passing local tests alone do not establish that status.

## Useful groundwork already implemented

Provisional deadline feasibility, generic development/Core CS/additional tasks, private notes, project/idea note categories, deterministic analytics, portable AI context, PWA shell caching, queued operations, sequence ordering, bounded retries, and deliberate conflict recovery are present. These do not imply all later-release requirements have been delivered.

## Release 0.2 Integrated learning and visual management

- [ ] Actual Striver/NeetCode adapters after inspecting source exports.
- [ ] Development resource/course workflow and practical evidence, beyond generic tasks.
- [ ] Core CS concept workflow and assessments, beyond notes and generic tasks.
- [ ] Additional skills and interview target/experience workflows.
- [ ] Dedicated projects, milestones, backlog, bugs, repository evidence, and idea evaluation.
- [ ] Resource snapshots, refresh differences, reliable ingestion states and retryable imports.
- [ ] YouTube official API import, ordering, duration/availability gaps, preview and workload estimates.
- [ ] Google Calendar read-only import, cancellation/recurrence/timezone handling, dedicated export calendar, ICS.
- [ ] Shared concepts, cross-domain relationships, overlap proposals, and evidence reuse without double-counted time.
- [ ] Notion projection worker with stable mappings, field ownership, bounded retry, and controlled inbox commands.
- [ ] Deterministic weekly reviews with date ranges, completeness, blockers, and next-week planning.

## Release 0.3 Adaptive intelligence

- [ ] Full normalized goal/deadline/weakness/revision/unlocking/preference priority scoring.
- [ ] Optimistic/expected/conservative workload estimation and opportunity-cost recommendations.
- [ ] Evidence-derived duration/capacity adaptation with sample sizes, provenance, expiry, and user correction. Median estimator exists as a tested pure function but is not automatically applied.
- [ ] Domain-specific competency, delayed retention and unseen-transfer readiness rubrics with sufficient samples.
- [ ] Provider-neutral optional model adapter and current model evaluation.
- [ ] Restricted typed tool catalogue, authorization, confirmation, iteration limits, and injection-resistant orchestration.
- [ ] Atomic AI budget reservation/reconciliation and provider spending limits.
- [ ] Target-specific interview preparation, project explanations, and final-week consolidation.

## Release 0.4 Reliability and recovery

- [ ] Complete automated encrypted off-device backup pipeline and independent key-recovery procedure.
- [ ] Full hosted database/auth recovery drills and migration failure recovery.
- [ ] Side-by-side conflict inspection and field reconciliation. Current preservation + server refresh is intentionally simpler.
- [ ] Incremental delta sync, pagination, and realistic large-dataset benchmarks.
- [ ] Complete mutable record revision history and correction records for immutable evidence.
- [ ] Account/selected-data deletion and backup-retention handling.
- [ ] Actual device persistence/eviction, expired-auth, mobile background restrictions, and multi-device race checks.
- [ ] External worker rate limits, revoked tokens, deletion ownership, outbox processing and monitoring.
- [ ] Production monitoring, operational incident handling, and tested provider migration.

## Release 1.0

Validate the integrated system through sustained real learning use, measure administrative overhead, and establish that it improves useful work. Do not claim universal interview readiness, guaranteed uptime, or a learning speed multiplier from activity counts. Maintain independent portability and a deterministic core.

## Full specification coverage map

| Parts | Subject                                    | Delivery location or next work                                                           |
| ----- | ------------------------------------------ | ---------------------------------------------------------------------------------------- |
| 1–3   | Product, boundaries, stack                 | README, ARCHITECTURE, configuration; compatible versions in lockfile                     |
| 4–5   | Modules and ingestion                      | First-release capture/import; resource adapters and snapshots in 0.2                     |
| 6–8   | Goals, capacity, planning                  | Core engines and UI; complete scoring/recovery/uncertainty in 0.2–0.3                    |
| 9–10  | Learning and DSA                           | Evidence/attempt/review core; advanced pattern/readiness work in 0.3                     |
| 11–14 | Development, CS, interviews, overlap       | Generic tasks/notes now; dedicated domain/target/concept workflows in 0.2–0.3            |
| 15–17 | Memory, personalization, projects/ideas    | Notes/search/context now; provenance, adaptation, structured projects in 0.2–0.3         |
| 18–19 | Assistant and cost                         | AI-disabled core/context now; restricted provider orchestration and budgets in 0.3       |
| 20–21 | Notion and other integrations              | Boundaries documented; integration workers/adapters in 0.2+                              |
| 22–23 | Daily UX and analytics                     | Responsive first release and defined metrics; weekly reports in 0.2                      |
| 24–26 | Database, APIs, automation                 | Migration/RPC/outbox groundwork now; workers and full entities added as releases require |
| 27–29 | Offline, security, infrastructure          | Queue/recovery/headers/setup now; full resilient operations in 0.4                       |
| 30–32 | Acceptance, simulations, measured value    | ACCEPTANCE_TESTS; live simulations and baseline measurement remain required              |
| 33–37 | Repository, roadmap, execution, onboarding | Repository docs, AGENTS, SETUP, checklist                                                |
| 38–41 | References, constitution, audit            | Current source checks, permanent principles, explicit unresolved items                   |
| 42    | Definition of done                         | RELEASE_STATUS, live smoke checklist, integrated/resilient gates                         |
