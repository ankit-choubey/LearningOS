# LearningOS

A personal learning workspace that connects goals, realistic daily plans, DSA practice, learning evidence, revision, and knowledge. The deterministic core works without an AI subscription.

**Current delivery: release 0.1 implementation, ready for local use and cloud setup.** The full product specification is a staged roadmap. Live Supabase authentication, production deployment, and actual iPhone behavior still need account and device verification. See [release status](docs/RELEASE_STATUS.md).

## Start locally

Requires Node.js **22.19+**, npm, and a modern browser. Node 24 LTS is used in CI. No Docker or local database is needed for the normal development workflow.

```sh
cd /Users/theankit/Documents/AK/Projects/LearningOS
npm ci
npm run dev
```

Open the local URL printed by Vite, normally `http://127.0.0.1:5173`. Without environment configuration, the app opens an explicitly labeled local workspace. Records remain in that browser; export a backup before clearing browser data or moving devices.

Follow the [step-by-step setup guide](docs/SETUP.md) for Supabase, GitHub sign-in, deployment, phone installation, and moving local records to your account. The [free options comparison](docs/FREE_OPTIONS.md) explains what is sufficient, the limits, and alternatives.

## Available workflows

- Goals and milestones with explicit activation, priority, remaining estimates, optional confirmed deadlines, and provisional feasibility checks.
- Editable daily time budgets, a daily learning window, contingency reserve, and individual protected calendar commitments.
- Text, link, and idea capture preserving the original input.
- Validated JSON/CSV question imports with preview, canonical URL deduplication, and multiple source collections. Hard questions remain outside the default scheduling scope.
- Independent and assisted attempt logging with immutable historical evidence, mistakes, complexity, and insights.
- Configurable revision offsets anchored to learning or relearning. One review schedule per problem, due review tasks, and early-practice safeguards.
- Capacity-aware daily plans, dependency checks, no-overlap validation, visible unscheduled work, and stable active sessions.
- Persistent start/pause/resume/finish session tracking, searchable notes and learning history, and evidence-based metrics.
- Portable JSON backup with integrity checks, safe restoration into an empty workspace, Markdown knowledge export, and inspectable AI context export.
- PWA shell caching and offline capture. When configured, authenticated PostgreSQL synchronization uses transactional operation IDs, optimistic versions, bounded retries, and preserved conflict input.

Notion, YouTube, Google Calendar synchronization, full project management, adaptive competency, integrated AI calls, and encrypted automated backups are **not implemented**. Generic development/Core CS tasks and notes are available; full domain-specific workflows are on the roadmap.

## Verification

```sh
npm run check
npm run security:scan
npm audit --audit-level=moderate
npx playwright install chromium
npm run test:e2e
```

Unit tests exercise the engines. IndexedDB tests verify transactions and recovery. PGlite executes the actual PostgreSQL migration and authorization functions with separate test roles; it does not replace live Supabase validation. Protocol tests mock the Supabase client. Browser tests run on Chromium desktop and mobile emulation, including offline reloads and selected accessibility checks.

## Architecture

React + strict TypeScript + Vite PWA, with pure TypeScript engines and Dexie for the local cache and operation queue. Supabase Auth and PostgreSQL are authoritative in connected mode. PostgreSQL enforces ownership, relational integrity, versions, operation idempotency, and plan constraints independently of the interface.

- [Architecture and decisions](docs/ARCHITECTURE.md)
- [Data model and API contracts](docs/DATA_MODEL.md)
- [Scheduler and learning rules](docs/SCHEDULER.md)
- [Import contract](docs/RESOURCE_INGESTION.md)
- [Security and recovery](docs/SECURITY_AND_RECOVERY.md)
- [Acceptance tests](docs/ACCEPTANCE_TESTS.md)
- [Implementation checklist and roadmap](docs/ROADMAP.md)

Only public Supabase client configuration belongs in frontend environment variables. Never put service-role keys, OAuth secrets, private notes, database dumps, or personal backups into this public repository.

## Deployment

The repository includes Cloudflare Workers Static Assets configuration and Pages-compatible static output. `npm run deploy:check` builds and performs a local deployment dry run; `npm run deploy` publishes to your authenticated Cloudflare account. Both cloud setup and live smoke tests are described in [SETUP.md](docs/SETUP.md).

Source code uses the existing repository [license](LICENSE). Third-party packages retain their own licenses; see [dependency notices](docs/DEPENDENCIES.md).
