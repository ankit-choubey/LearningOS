import Dexie, { type EntityTable } from "dexie";
import { validateWorkspace, upsertRecord } from "../core/workspace";
import {
  kinds,
  schemas,
  emptyWorkspace,
  type Kind,
  type Records,
  type Workspace,
} from "../core/schema";
export interface Change {
  kind: Kind;
  record: Records[Kind];
  base_version: number;
}
interface CachedRecord {
  key: string;
  owner: string;
  kind: Kind;
  data: Records[Kind];
}
export interface Operation {
  id: string;
  owner: string;
  changes: Change[];
  sequence: number;
  created_at: string;
  status: "pending" | "conflict" | "failed";
  retries: number;
  error?: string;
  retry_at?: string;
}
export interface Recovery {
  id: string;
  owner: string;
  created_at: string;
  operations: Operation[];
  reason: string;
}
export const db = new Dexie("learningos-v1") as Dexie & {
  records: EntityTable<CachedRecord, "key">;
  operations: EntityTable<Operation, "id">;
  recoveries: EntityTable<Recovery, "id">;
};
db.version(1).stores({
  records: "key, owner, [owner+kind]",
  operations: "id, owner, [owner+status]",
});
db.version(2)
  .stores({
    records: "key, owner, [owner+kind]",
    operations: "id, owner, [owner+status], sequence",
    recoveries: "id, owner",
  })
  .upgrade(async (tx) => {
    const rows = await tx.table("operations").toArray();
    rows.sort((a, b) => a.created_at.localeCompare(b.created_at));
    for (let i = 0; i < rows.length; i++) {
      rows[i].sequence = i + 1;
      await tx.table("operations").put(rows[i]);
    }
  });
export const LOCAL_OWNER = "00000000-0000-4000-8000-000000000001";
export function change<K extends Kind>(
  kind: K,
  record: Records[K],
  previous?: Records[K],
): Change {
  return {
    kind,
    record: schemas[kind].parse({
      ...record,
      version: previous ? previous.version + 1 : 1,
      updated_at: new Date().toISOString(),
    }) as Records[Kind],
    base_version: previous?.version ?? 0,
  };
}
export async function readWorkspace(owner: string): Promise<Workspace> {
  const ws = emptyWorkspace();
  for (const r of await db.records.where("owner").equals(owner).toArray())
    (ws[r.kind] as Records[Kind][]).push(r.data);
  return ws;
}
export async function commit(
  owner: string,
  changes: Change[],
  operationId = crypto.randomUUID(),
): Promise<void> {
  if (!changes.length) return;
  for (const c of changes) {
    schemas[c.kind].parse(c.record);
    if (c.record.user_id !== owner)
      throw new Error("Record belongs to another workspace");
  }
  await db.transaction("rw", db.records, db.operations, async () => {
    const existing = await db.operations.get(operationId);
    if (existing) {
      if (
        existing.owner !== owner ||
        JSON.stringify(existing.changes) !== JSON.stringify(changes)
      )
        throw new Error("Idempotency key reused with different content");
      return;
    }
    const workspace = await readWorkspace(owner);
    for (const c of changes) upsertRecord(workspace, c.kind, c.record);
    validateWorkspace(workspace, owner);
    const sequence =
      (await db.operations.orderBy("sequence").last())?.sequence ?? 0;
    for (const c of changes) {
      const key = `${owner}:${c.kind}:${c.record.id}`,
        old = await db.records.get(key);
      if ((old?.data.version ?? 0) !== c.base_version)
        throw new Error("This record changed. Refresh and try again.");
      if (c.kind === "attempts" && old)
        throw new Error("Attempt history is append-only");
      await db.records.put({ key, owner, kind: c.kind, data: c.record });
    }
    await db.operations.add({
      id: operationId,
      sequence: sequence + 1,
      owner,
      changes,
      created_at: new Date().toISOString(),
      status: "pending",
      retries: 0,
    });
  });
}
export async function replaceCache(
  owner: string,
  workspace: Workspace,
): Promise<void> {
  await db.transaction("rw", db.records, db.operations, async () => {
    // Preserve local changes that have not reached PostgreSQL.
    const pending = await db.operations
      .where("owner")
      .equals(owner)
      .sortBy("sequence");
    await db.records.where("owner").equals(owner).delete();
    for (const kind of kinds)
      for (const record of workspace[kind]) {
        if (record.user_id !== owner)
          throw new Error("Unexpected owner in server response");
        schemas[kind].parse(record);
        await db.records.put({
          key: `${owner}:${kind}:${record.id}`,
          owner,
          kind,
          data: record,
        });
      }
    for (const op of pending)
      for (const c of op.changes)
        await db.records.put({
          key: `${owner}:${c.kind}:${c.record.id}`,
          owner,
          kind: c.kind,
          data: c.record,
        });
  });
}
