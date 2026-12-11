import { db, LOCAL_OWNER, replaceCache, type Operation } from "./db";
import { supabase } from "./supabase";
import {
  kinds,
  schemas,
  emptyWorkspace,
  type Records,
  type Workspace,
} from "../core/schema";
const locks = new Map<string, Promise<void>>();
export function synchronize(owner: string): Promise<void> {
  if (!supabase || owner === LOCAL_OWNER) return Promise.resolve();
  if (locks.has(owner)) return locks.get(owner)!;
  const work = run(owner).finally(() => locks.delete(owner));
  locks.set(owner, work);
  return work;
}
async function authenticated(owner: string) {
  if (!supabase || !navigator.onLine)
    throw new Error("Offline — changes remain on this device.");
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || user?.id !== owner)
    throw new Error(
      "Sign in again to synchronize. Your pending work is preserved.",
    );
}
async function fetchWorkspace(): Promise<Workspace> {
  const { data, error } = await supabase!.rpc("read_workspace");
  if (error) throw new Error("Could not refresh records from the database.");
  const ws = emptyWorkspace();
  for (const kind of kinds) {
    if (!Array.isArray(data?.[kind]))
      throw new Error("Unexpected server response");
    (ws[kind] as Records[typeof kind][]) = (data[kind] as unknown[]).map((r) =>
      schemas[kind].parse(r),
    );
  }
  return ws;
}
async function run(owner: string): Promise<void> {
  await authenticated(owner);
  // The sequence is assigned inside the IndexedDB transaction. Wall-clock time
  // and random UUID order cannot safely determine causality across quick saves.
  const ops = await db.operations
    .where("owner")
    .equals(owner)
    .sortBy("sequence");
  for (const op of ops) {
    if (op.status !== "pending")
      throw new Error(
        "A pending synchronization conflict needs review in Settings.",
      );
    if (op.retry_at && Date.parse(op.retry_at) > Date.now())
      throw new Error(
        "Sync will retry after a short backoff. Changes are retained.",
      );
    const { error } = await supabase!.rpc("apply_changes", {
      p_operation_id: op.id,
      p_changes: op.changes,
    });
    if (error) {
      const conflict = ["40001", "23505"].includes(error.code);
      const permanent = ["42501", "23503", "23514", "22023", "P0001"].includes(
        error.code,
      );
      const retries = op.retries + 1;
      const delay =
        Math.min(60000, 1000 * 2 ** Math.min(retries, 6)) +
        Math.floor(Math.random() * 1000);
      await db.operations.update(op.id, {
        retries,
        status: conflict
          ? "conflict"
          : permanent || retries >= 5
            ? "failed"
            : "pending",
        retry_at: new Date(Date.now() + delay).toISOString(),
        error: conflict
          ? "Server data changed. Your local input is preserved."
          : permanent
            ? "The server could not validate this change. Export pending input before recovery."
            : "Temporary connection failure; your changes are retained.",
      });
      throw new Error(
        conflict
          ? "Sync conflict: your local input is preserved. Review it in Settings."
          : "Sync failed. Changes are retained on this device.",
      );
    }
    await db.operations.delete(op.id);
  }
  await replaceCache(owner, await fetchWorkspace());
}
export async function retryFailed(owner: string) {
  await db.operations
    .where("owner")
    .equals(owner)
    .modify((op) => {
      if (op.status === "failed" || op.status === "pending") {
        op.status = "pending";
        op.retries = 0;
        delete op.retry_at;
        delete op.error;
      }
    });
  await synchronize(owner);
}
// Reconciliation never silently overwrites either side. A full local recovery
// copy is committed before pending operations are removed or cache is refreshed.
export async function preservePendingAndRefresh(owner: string) {
  if (locks.has(owner)) await locks.get(owner);
  await authenticated(owner);
  const ws = await fetchWorkspace();
  await db.transaction(
    "rw",
    db.records,
    db.operations,
    db.recoveries,
    async () => {
      const operations = await db.operations
        .where("owner")
        .equals(owner)
        .sortBy("sequence");
      if (!operations.length) return;
      await db.recoveries.add({
        id: crypto.randomUUID(),
        owner,
        created_at: new Date().toISOString(),
        reason:
          "User chose authoritative server state; pending input retained for manual reconciliation.",
        operations,
      });
      await db.operations.where("owner").equals(owner).delete();
      await db.records.where("owner").equals(owner).delete();
      for (const kind of kinds)
        for (const record of ws[kind]) {
          if (record.user_id !== owner)
            throw new Error("Unexpected record owner");
          await db.records.put({
            key: `${owner}:${kind}:${record.id}`,
            owner,
            kind,
            data: record,
          });
        }
    },
  );
}
export function pendingSummary(operations: Operation[]) {
  return operations.map((o) => ({
    operation: o.id,
    status: o.status,
    changes: o.changes.map((c) => ({
      kind: c.kind,
      id: c.record.id,
      version: c.record.version,
    })),
  }));
}
