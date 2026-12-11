# Working on LearningOS

Read README.md, docs/RELEASE_STATUS.md, and docs/ARCHITECTURE.md before changing behavior. The user-provided specification describes the full roadmap; do not claim future integrations work merely because their design is documented.

Keep deterministic business rules outside React components. Preserve PostgreSQL as authority in connected mode and clearly label local-only storage. Use strict TypeScript, Zod validation, database constraints, stable UUIDs, transactional operation IDs, optimistic versions, and per-user isolation. Important historical records must not be silently overwritten.

Keep attempts append-only. Distinguish assistance, activity, delayed recall, transfer, and target-specific readiness. Missing records mean unknown activity. Do not seed fictitious progress or infer a confirmed deadline.

Protect fixed commitments and real capacity. Reject dependency cycles, overlaps, expired deadlines, and infeasible durations. Preserve active sessions during ordinary replanning. New ideas are not active commitments.

Treat imported content as untrusted data. Do not add external paid services, send private records to models, or expose privileged credentials in the frontend. Any future assistant must use restricted validated tools. Notion remains a projection with controlled input.

For changes to engines, persistence, or authorization, add meaningful regression coverage. Run npm run check, npm run security:scan, and relevant browser tests. Changes to the schema must be versioned migrations. Run migrations against the test PostgreSQL engine and verify negative authorization cases.

Keep setup, recovery, requirement coverage, and known limitations current. Live integrations and actual device behavior must be marked unverified until exercised. Keep generated test reports and personal backups out of Git. Use the existing repository license and review dependency licenses.
