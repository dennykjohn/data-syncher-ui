import { type TableFieldInfo } from "@/types/connectors";

type FieldEntry = [string, TableFieldInfo | string];

const ordinalKey = (info: TableFieldInfo | string | undefined): number => {
  if (!info || typeof info !== "string") {
    const pos = (info as TableFieldInfo)?.ordinal_position;
    if (pos === undefined || pos === null) return 999999;
    const n = Number(pos);
    return Number.isFinite(n) ? n : 999999;
  }
  return 999999;
};

const pkKeySeqKey = (info: TableFieldInfo | string | undefined): number => {
  if (!info || typeof info === "string") return 999999;
  const raw = info.pk_key_seq;
  if (raw === undefined || raw === null) return 999999;
  const n = Number(raw);
  return Number.isFinite(n) ? n : 999999;
};

const resolveFieldKey = (
  fields: Record<string, TableFieldInfo | string>,
  pk: string,
): string | null => {
  if (pk in fields) return pk;
  const lower = pk.toLowerCase();
  const match = Object.keys(fields).find((k) => k.toLowerCase() === lower);
  return match ?? null;
};

const isFieldPrimaryKey = (info: TableFieldInfo | string): boolean =>
  typeof info === "object" && info !== null && Boolean(info.is_primary_key);

/** Effective PK column order: API list, re-sorted by pk_key_seq when present, else flagged fields. */
export function resolveEffectivePrimaryKeys(
  tableFields: Record<string, TableFieldInfo | string> | undefined,
  primaryKeys?: string[],
): string[] {
  const fields = tableFields || {};

  const reorderByMeta = (names: string[]): string[] => {
    const items = names
      .map((pk) => {
        const key = resolveFieldKey(fields, pk);
        if (!key) return null;
        return {
          seq: pkKeySeqKey(fields[key]),
          name: key,
        };
      })
      .filter((item): item is { seq: number; name: string } => item !== null);
    if (items.length === 0) return [];
    const allMissingSeq = items.every((item) => item.seq >= 999999);
    if (allMissingSeq) {
      return names
        .map((pk) => resolveFieldKey(fields, pk))
        .filter((k): k is string => Boolean(k));
    }
    items.sort((a, b) => a.seq - b.seq || a.name.localeCompare(b.name));
    return items.map((item) => item.name);
  };

  if (primaryKeys?.length) {
    return reorderByMeta(primaryKeys);
  }

  const flagged = Object.entries(fields)
    .filter(([, info]) => isFieldPrimaryKey(info))
    .map(([name, info]) => ({
      seq: pkKeySeqKey(info),
      name,
    }));
  flagged.sort((a, b) => a.seq - b.seq || a.name.localeCompare(b.name));
  return flagged.map((item) => item.name);
}

/**
 * Order table field entries: primary_keys first (array order), then remainder
 * by ordinal_position when present, else localeCompare on name.
 */
export function sortTableFieldEntries(
  tableFields: Record<string, TableFieldInfo | string> | undefined,
  primaryKeys?: string[],
): FieldEntry[] {
  const fields = tableFields || {};
  const entries = Object.entries(fields);
  if (entries.length === 0) return [];

  const effectivePks = resolveEffectivePrimaryKeys(fields, primaryKeys);
  const used = new Set<string>();
  const ordered: FieldEntry[] = [];

  for (const pk of effectivePks) {
    const key = resolveFieldKey(fields, pk) ?? pk;
    if (key in fields && !used.has(key)) {
      used.add(key);
      ordered.push([key, fields[key]]);
    }
  }

  const rest = entries
    .filter(([name]) => !used.has(name))
    .sort(([nameA, infoA], [nameB, infoB]) => {
      const ordA = ordinalKey(infoA);
      const ordB = ordinalKey(infoB);
      if (ordA !== ordB) return ordA - ordB;
      return nameA.localeCompare(nameB);
    });

  return [...ordered, ...rest];
}

export function orderedFieldNames(
  tableFields: Record<string, TableFieldInfo | string> | undefined,
  primaryKeys?: string[],
): string[] {
  return sortTableFieldEntries(tableFields, primaryKeys).map(([name]) => name);
}
