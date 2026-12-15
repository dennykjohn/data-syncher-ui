import { type MigrationBatch } from "@/types/connectors";

/** Maximum tables assignable to a single migration batch (pipeline + API guard). */
export const MAX_TABLES_PER_BATCH = 150;

/**
 * Legacy chunk size for Save selection POSTs. The API now bulk-updates in one request;
 * keep this high so typical connections (thousands of tables) avoid sequential round-trips.
 */
export const SAVE_SELECTION_CHUNK_SIZE = 5000;

export function chunkTableNames(
  names: string[],
  size: number = MAX_TABLES_PER_BATCH,
): string[][] {
  if (size < 1 || names.length === 0) return names.length ? [names] : [];
  const chunks: string[][] = [];
  for (let i = 0; i < names.length; i += size) {
    chunks.push(names.slice(i, i + size));
  }
  return chunks;
}

export function nextBatchName(
  existingBatches: MigrationBatch[],
  indexOffset = 0,
): string {
  let maxNum = 0;
  const pattern = /^batch\s+(\d+)$/i;
  for (const b of existingBatches) {
    const match = pattern.exec((b.name || "").trim());
    if (match) {
      maxNum = Math.max(maxNum, parseInt(match[1], 10));
    }
  }
  const n = Math.max(existingBatches.length, maxNum) + 1 + indexOffset;
  return `Batch ${n}`;
}

export function batchCapacityRemaining(batch: MigrationBatch): number {
  const count = batch.table_count ?? batch.tables?.length ?? 0;
  return Math.max(0, MAX_TABLES_PER_BATCH - count);
}

export function canAssignTablesToBatch(
  batch: MigrationBatch,
  tableCount: number,
): boolean {
  return (
    (batch.table_count ?? batch.tables?.length ?? 0) + tableCount <=
    MAX_TABLES_PER_BATCH
  );
}
