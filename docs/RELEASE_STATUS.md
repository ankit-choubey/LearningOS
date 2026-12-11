# Release status

**Delivery: LearningOS 0.1 implementation with local verification. Production readiness is pending live account and device checks.** This is the first usable slice of the full master specification, not a claim that the entire v1.0 system is complete.

## Implemented

The local app supports configuration, goals/milestones, task editing and planning, individual commitments, capture, normalized DSA imports, immutable attempts, revision, focus sessions, searchable notes/history, defined analytics, JSON/Markdown/context exports, and safe restoration. The connected implementation includes Supabase authentication, owner-isolated PostgreSQL transactions, local queueing, retry/idempotency, and preserved conflict input.

## Verification

See [ACCEPTANCE_TESTS.md](ACCEPTANCE_TESTS.md) for the current exact test results and their scope. All reported results must come from executed commands. PostgreSQL tests use PGlite with the actual migration and separate roles. Sync protocol tests use a mocked Supabase client. Browser tests use real Chromium with desktop and mobile emulation.

## Required before real cloud use

- Create Supabase project and run the versioned migration.
- Configure GitHub OAuth and exact redirect URLs.
- Set public client variables and sign in on the actual deployed app.
- Verify authenticated writes, synchronization, second-account isolation, and backup export on the hosted project.
- Test the app on the actual laptop/browser and iPhone/Safari, including installed-PWA offline behavior.
- Supply actual question files/resources and inspect their formats before claiming source-specific import compatibility.

No cloud account, API key, personal curriculum, competency history, or internship deadline was fabricated. No production database or deployed URL is claimed without live setup.

## Material limits

- A single daily learning window and individual commitments; no recurring rules or calendar import.
- Whole-workspace refresh and local substring search; no pagination/delta sync yet.
- Generic tasks and project/idea notes; no complete specialized development/Core CS/project workflows.
- Goal feasibility uses editable remaining estimates and current provisional capacity, not a probability or a guarantee.
- Historical attempts are immutable; a full user-facing correction/history mechanism is still needed.
- Conflicts preserve pending input and offer explicit refresh/re-entry; automated field merging is absent.
- Portable exports are unencrypted; full automatic off-device encrypted backups and hosted restore drills are outstanding.
- OAuth, Supabase deployment, actual cross-device behavior, and iPhone storage behavior remain unverified until setup.
- Notion, YouTube, Google Calendar integration and integrated AI are not implemented. Outbox tables and UI statuses are groundwork only.

The full [roadmap](ROADMAP.md) preserves the remaining requirements and acceptance gates.
