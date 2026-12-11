# Acceptance tests and verification scope

The repository uses repeatable automated checks and a separate live-service checklist. Passing one layer does not imply every layer is verified.

## Automated commands

```sh
npm run check
npm run security:scan
npm audit --audit-level=moderate
npm run deploy:check
npx playwright install chromium
npm run test:e2e
```

`npm run check` runs strict TypeScript checking, Vitest, and the production build including service-worker generation. GitHub CI repeats these checks, the credential scan, dependency audit, and Chromium browser tests on Linux. Provider credentials are not required for those tests.

## Cases covered

| Area                       | Executable evidence                                                                                                                                                                                                                                                                  |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Resource imports           | Invalid JSON/rows, safe URLs, size limits, quoted CSV, canonical deduplication, distinct problem IDs, multiple source references                                                                                                                                                     |
| Planning                   | Capacity shortfalls, reserved time, merged commitments, insufficient continuous gaps, prerequisite ordering, blocked dependencies, cycles, deadlines, excluded Hard scope, overlapping blocks                                                                                        |
| Time                       | Date-only preservation, leap years, invalid timezone/configuration, ambiguous DST rejection                                                                                                                                                                                          |
| Learning                   | Assisted success distinct from independent history, explicit assessment denominator, unknown rates, anchored revision, missed-date collapse, early review eligibility, cautious small-sample estimates                                                                               |
| Feasibility                | Explicit shortfall, missing date/workload, competing active objectives                                                                                                                                                                                                               |
| Local transactions         | Concurrent initialization, operation deduplication, idempotency misuse, owner isolation, version rollback, append-only attempts, preserved pending changes                                                                                                                           |
| Recovery                   | Portable round-trip, checksum corruption, relational validation, empty-workspace guard, private-note context exclusion                                                                                                                                                               |
| Sync protocol              | Rapid equal-timestamp ordering, coalesced requests, offline/auth rejection, preserved conflicts, bounded retry failures                                                                                                                                                              |
| PostgreSQL                 | Full migration execution, authenticated/anonymous roles, cross-user read/write denial, revoked direct mutations, same-owner foreign keys, canonical uniqueness, immutable attempts, forged verification rejection, cycles, atomic audit/outbox, protected-time and overlap rejection |
| Desktop and mobile browser | Empty-state honesty and layout, persistent idea capture, import/reimport, assisted attempt + independent review, session pause/resume across reload, result note, offline reload/capture, backup download, goal/note editing, selected accessibility checks                          |

The browser mobile project uses Chromium with an iPhone-sized device profile. It is not Safari or a physical iPhone. Automated axe checks cover the initial Today screen and capture dialog; they are not a full accessibility audit of every screen and populated state.

## Live-service acceptance

After following SETUP.md, verify:

- GitHub OAuth succeeds with the exact deployed redirect URL.
- `apply_changes` and `read_workspace` work under the real user's token.
- Another account cannot see or modify those records through the hosted API.
- A retry after a lost response creates one effect, not duplicate history.
- Two actual browsers display the same acknowledged records.
- Offline input is retained, marked pending, and committed once after reconnecting.
- On a deliberate conflicting edit, both versions remain recoverable and the UI exposes a resolution path.
- JSON backup restores correctly into a separate empty workspace.
- The real iPhone PWA can reopen cached data offline and can synchronize when foregrounded again.
- A Supabase pause, revoked session, or network failure produces visible status without false cloud-success claims.

These checks remain manual until hosted credentials and devices are available. Notion/Calendar/YouTube/AI outage scenarios are future tests for integrations that are not implemented yet. No mock result is reported as a successful real-service integration.

## Recorded run

Executed locally on 12 December 2026:

| Check                                                  | Observed result                                                                        |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| Deployment configuration tests                         | 6 Node test-runner tests passed; missing/unsafe public configuration blocks publishing |
| Strict TypeScript                                      | Passed                                                                                 |
| Vitest engines, storage, sync protocol, and PostgreSQL | 59 tests passed across 5 files                                                         |
| Chromium desktop and mobile browser workflows          | 16 tests passed                                                                        |
| Production build and PWA generation                    | Passed                                                                                 |
| Cloudflare static-assets deployment dry run            | Passed; no deployment published                                                        |
| Source/build credential pattern scan                   | Passed                                                                                 |
| npm dependency audit                                   | 0 known vulnerabilities at the time of the run                                         |
| Formatting check                                       | Passed                                                                                 |

The local runtime was Node 25.2.1 on macOS. CI uses Node 24 on Linux. These results do not establish compatibility with every older Intel macOS release. See GitHub Actions for the results on the pushed commit; local success does not guarantee a later remote job succeeds.
