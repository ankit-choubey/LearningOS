import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
const client = vi.hoisted(() => ({ auth: { getUser: vi.fn() }, rpc: vi.fn() }));
vi.mock("../../src/storage/supabase", () => ({ supabase: client }));
import { db, commit, change, readWorkspace } from "../../src/storage/db";
import { synchronize, preservePendingAndRefresh } from "../../src/storage/sync";
import { emptyWorkspace, type Kind, type Records } from "../../src/core/schema";
import { user, other, problem } from "../fixtures";
let server = emptyWorkspace();
beforeEach(() => {
  server = emptyWorkspace();
  vi.stubGlobal("navigator", { onLine: true });
  client.auth.getUser
    .mockReset()
    .mockResolvedValue({ data: { user: { id: user } }, error: null });
  client.rpc.mockReset().mockImplementation(async (method, args) => {
    if (method === "read_workspace")
      return { data: structuredClone(server), error: null };
    for (const c of args.p_changes) {
      const rows = server[c.kind as Kind] as Records[Kind][];
      const index = rows.findIndex((r) => r.id === c.record.id);
      if (index < 0) rows.push(c.record);
      else rows[index] = c.record;
    }
    return { data: { status: "committed" }, error: null };
  });
});
afterEach(async () => {
  await db.records.clear();
  await db.operations.clear();
  await db.recoveries.clear();
  vi.unstubAllGlobals();
});
describe("synchronization protocol", () => {
  it("uses transaction sequence for rapid edits with equal wall-clock timestamps", async () => {
    const p = problem();
    await commit(user, [change("problems", p)]);
    await commit(user, [change("problems", { ...p, title: "Updated" }, p)]);
    await db.operations.toCollection().modify((op) => {
      op.created_at = "2027-01-01T00:00:00Z";
    });
    await synchronize(user);
    expect(
      client.rpc.mock.calls
        .filter((c) => c[0] === "apply_changes")
        .map((c) => c[1].p_changes[0].base_version),
    ).toEqual([0, 1]);
    expect((await readWorkspace(user)).problems[0].title).toBe("Updated");
    expect(await db.operations.count()).toBe(0);
  });
  it("coalesces concurrent sync calls", async () => {
    await commit(user, [change("problems", problem())]);
    await Promise.all([synchronize(user), synchronize(user)]);
    expect(
      client.rpc.mock.calls.filter((c) => c[0] === "apply_changes"),
    ).toHaveLength(1);
  });
  it("retains offline input and rejects a different authenticated owner", async () => {
    await commit(user, [change("problems", problem())]);
    vi.stubGlobal("navigator", { onLine: false });
    await expect(synchronize(user)).rejects.toThrow("Offline");
    expect(await db.operations.count()).toBe(1);
    vi.stubGlobal("navigator", { onLine: true });
    client.auth.getUser.mockResolvedValue({
      data: { user: { id: other } },
      error: null,
    });
    await expect(synchronize(user)).rejects.toThrow("Sign in");
    expect(client.rpc).not.toHaveBeenCalled();
  });
  it("preserves conflicting input before refreshing authoritative state", async () => {
    await commit(user, [change("problems", problem())]);
    client.rpc.mockResolvedValueOnce({
      error: { code: "40001", message: "conflict" },
    });
    await expect(synchronize(user)).rejects.toThrow("conflict");
    expect((await db.operations.toArray())[0].status).toBe("conflict");
    await preservePendingAndRefresh(user);
    expect(await db.operations.count()).toBe(0);
    expect((await readWorkspace(user)).problems).toHaveLength(0);
    expect(
      (await db.recoveries.toArray())[0].operations[0].changes[0].record,
    ).toMatchObject({ title: "Two Sum" });
  });
  it("bounds retries for a transient failure and never reports it as saved remotely", async () => {
    await commit(user, [change("problems", problem())]);
    client.rpc.mockResolvedValue({
      error: { code: "NETWORK", message: "network error" },
    });
    for (let i = 0; i < 5; i++) {
      await expect(synchronize(user)).rejects.toThrow("Sync failed");
      await db.operations.toCollection().modify((op) => {
        op.retry_at = "2020-01-01T00:00:00Z";
      });
    }
    const op = (await db.operations.toArray())[0];
    expect(op.retries).toBe(5);
    expect(op.status).toBe("failed");
    expect((await readWorkspace(user)).problems).toHaveLength(1);
  });
});
