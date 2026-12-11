# Architecture and implementation decisions

LearningOS is a modular monolith with an independent deterministic core. React is the interface; PostgreSQL is authoritative in connected mode. AI and external integrations are optional. The first release also exposes a clearly labeled local workspace for evaluation before cloud setup.

## Boundaries

- `src/core`: schemas, time conversion, scheduling, feasibility, revision, metrics, import normalization, and workspace validation. No network calls or React state.
- `src/storage`: IndexedDB records, queued transactions, service operations, Supabase adapter, synchronization, and exports.
- `src/modules`: workflow forms and screens. Forms submit validated operations through storage services; components do not calculate revision rules or database authorization.
- `src/components`: shared accessible interface controls.
- `supabase/migrations`: authoritative relational constraints, RLS, transaction API, and server plan validation.
- `tests`: pure engines, local storage, synchronization protocol, PostgreSQL authorization, and browser workflows.

## Decisions

**ADR 001 PostgreSQL authority.** Keep stable UUIDs and owner-scoped relationships in PostgreSQL. Browser cache, future Notion pages, Markdown exports, and AI suggestions do not replace that authority.

**ADR 002 Local workspace is an explicit bootstrap mode.** No provider credentials are invented. Local records use a reserved local owner identifier and are isolated from authenticated account caches. They can be exported and adopted by an empty connected account. Local data is not advertised as backed up or protected by account authentication. It relies on the device/browser profile's security.

**ADR 003 Transactional operation API.** Client tables are read-only under RLS. The `apply_changes` security-definer function has an explicit table allowlist, derives ownership from `auth.uid()`, rejects foreign owners and stale versions, validates the final workspace, and commits the record changes, idempotency record, outbox, and audit event together. `search_path` is empty. Function execution privileges are explicitly restricted.

**ADR 004 Offline queue with causality.** The same IndexedDB transaction updates the local cache and creates one operation containing all affected records. A monotonically increasing sequence orders rapid writes; wall-clock ties and random UUIDs cannot order them. Server acknowledgement removes the operation. A response lost after server commit can be retried with the same ID. New local edits are reapplied after server refresh.

**ADR 005 Conflict preservation.** Optimistic version conflicts stop dependent sync. The interface exposes pending input and permits a deliberate recovery path: preserve all pending operations in a local recovery copy before refreshing authoritative server records. Reapply chosen changes manually after inspection. Full side-by-side field merging is deferred. Recovery copies themselves need export if they must survive loss of browser storage.

**ADR 006 Deterministic first release.** Deadline constraints precede ordinary priority. The first scheduler uses explicit priority and dependency eligibility, fixed revision offsets, and understandable workload comparisons. The full six-factor normalized scoring model, uncertainty distributions, and adaptive competency are roadmap items. Do not imply they have been scientifically validated.

**ADR 007 PWA and static hosting.** A generated service worker caches the app shell. Private Supabase responses are not runtime-cached by the service worker; IndexedDB controls record storage and queues. Cloudflare Workers Static Assets is the current recommended deployment path, with Pages-compatible output retained. This updates the original Pages preference based on Cloudflare's current documentation without changing the backend or engines.

**ADR 008 No automatic external disclosure.** Context generation is local and inspectable. Notes are private by default and excluded from context when private. Paid AI calls, external journal access, terminal tools, and model-controlled writes are not present. The outbox is groundwork for later integrations, not evidence that a Notion worker exists.

## Assumptions and unresolved inputs

No internship deadline has been confirmed. No personal question-sheet schemas, development playlists, Core CS resources, or initial competency evidence have been supplied. Initial availability and revision values are editable defaults. No fictitious curriculum or history is seeded.

Manual calendar input currently stores individual events in UTC with a profile IANA timezone used for interpretation and display. A single daily time window and seven daily budgets are supported. Recurring events, multiple daily windows, travel rules, and external calendar freshness are later work.

The full master specification contains later releases. [ROADMAP.md](ROADMAP.md) maps them without confusing implementation with verified deployment.
