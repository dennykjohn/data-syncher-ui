import { describe, expect, it } from "vitest";

import {
  MAX_TABLES_PER_BATCH,
  batchCapacityRemaining,
  canAssignTablesToBatch,
  chunkTableNames,
  nextBatchName,
} from "./batches";

describe("chunkTableNames", () => {
  it("splits at max batch size", () => {
    const names = Array.from({ length: 320 }, (_, i) => `t${i}`);
    const chunks = chunkTableNames(names);
    expect(chunks).toHaveLength(3);
    expect(chunks[0]).toHaveLength(150);
    expect(chunks[1]).toHaveLength(150);
    expect(chunks[2]).toHaveLength(20);
  });
});

describe("nextBatchName", () => {
  it("increments after numbered batches", () => {
    const name = nextBatchName([
      { id: 1, name: "Batch 2" } as never,
      { id: 2, name: "Batch 5" } as never,
    ]);
    expect(name).toBe("Batch 6");
  });
});

describe("batch capacity", () => {
  it("respects MAX_TABLES_PER_BATCH", () => {
    const batch = { table_count: 140 } as never;
    expect(batchCapacityRemaining(batch)).toBe(10);
    expect(canAssignTablesToBatch(batch, 10)).toBe(true);
    expect(canAssignTablesToBatch(batch, 11)).toBe(false);
    expect(MAX_TABLES_PER_BATCH).toBe(150);
  });
});
