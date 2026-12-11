# Security and recovery

## Identity and authorization

Supabase Auth establishes identity in connected mode. Every private table enables RLS; owner-scoped SELECT policies apply. Direct client inserts, updates, and deletes are revoked. The authenticated transaction API derives ownership from `auth.uid()`, allows only known tables, checks versions and foreign keys, rejects forged trusted verification, and validates the resulting schedule. Anonymous function execution is denied.

The test suite executes the migration using separate authenticated/anonymous test roles and verifies cross-user denial. Real Supabase OAuth, redirect settings, and the hosted database still need live smoke checks after account setup.

The local workspace has no account login. Device/browser profile access controls protect it. IndexedDB holds cached personal records, operations, and optional recovery copies; they are not separately encrypted. Sign out leaves unsynchronized data recoverable. On a shared device, export important input first and then clear the site data intentionally when finished.

## Credentials and external data

Only the project URL and public publishable/legacy anon key belong in `VITE_` configuration. OAuth client secrets live in Supabase provider configuration. Service-role credentials, API keys, database passwords, provider refresh tokens, and backup keys must never be committed or exposed in frontend bundles.

`npm run security:scan` scans source and generated build text for selected privileged-token and private-key patterns. This is a regression check, not a complete secret-detection guarantee. Git ignores local environment files, generated reports, and backup directories.

Production static response headers include CSP, no framing, nosniff, referrer policy, and disabled camera/microphone/geolocation. Private API responses are not cached by the service worker. Capture is plain text; imported content does not authorize privileged operations. No LLM API requests or external private-journal access exists in this release.

## Sync and conflict recovery

An operation updates the local records and queue atomically. The server applies the same operation once, even if its response is lost and the request is repeated. Operations retain causality through a local sequence. Version mismatches preserve both server authority and local pending input. Transient errors use bounded exponential backoff with jitter; permanent validation errors need attention.

For a conflict, export the pending operation or the full portable local workspace first. Settings also offers Preserve input and use server records: it writes a recovery copy to IndexedDB before clearing the pending chain and refreshing server records. Download that recovery copy and deliberately re-enter changes to keep. There is no silent last-write-wins merge. Full side-by-side merging is deferred.

Browser eviction or a failed device can destroy unsynchronized changes and local recovery copies. The status interface distinguishes local/pending state from server acknowledgement.

## Portable backup and restore

A portable JSON export includes all first-release record arrays, schema/application versions, export timestamp, counts, and a SHA-256 checksum of the serialized data. It excludes provider credentials. Checksums detect ordinary corruption; they do not authenticate a hostile file. Validate the source of any backup you import.

Restoration checks the envelope, checksum, schemas, owner consistency, identifiers, relations, session state, and approved plans. It requires an empty destination apart from its default profile. It commits the restored batch atomically. A local export can be adopted by the user's empty cloud account; an unrelated cloud account's backup cannot be imported there. Oversized portable restores are limited to 20 MB in this first release.

Use a fresh browser profile for a recovery drill: open the app, restore the JSON, inspect record counts and representative attempts/notes, and compare revisions with the original. Do not erase the only live copy to test restoration. The automated suite performs round-trip and corruption checks on fixture records.

JSON/Markdown exports are **unencrypted**. Store them privately. For encryption, use a trusted encrypted archive or encrypted storage you already control and keep its recovery password independently. Built-in encrypted scheduled backups and key recovery are later work.

## Full PostgreSQL backups

The code repository is not a learning-data backup. A portable export is not a full database dump of auth metadata, outbox/audit history, and PostgreSQL configuration. Supabase Free should not be treated as a guaranteed independent backup service.

For operational database recovery, use the current Supabase CLI/database-dump workflow documented at [Supabase backup and restore](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore). Keep connection credentials outside shell history and Git. Verify the generated dump and test restoration into a separate project before relying on it. Do not overwrite a production database to perform a drill.

Migrations are versioned. The initial migration runs inside a transaction. For future migrations: export first, test migration/recovery in a separate environment, record compatibility assumptions, then apply through the managed process. Destructive production rollback is not automated here.

Account deletion, complete history correction/version browsing, encrypted automated off-device backups, and tested full hosted restore procedures are outstanding operational features. Until those pass, describe this as the initial release, not the fully resilient version of LearningOS.
