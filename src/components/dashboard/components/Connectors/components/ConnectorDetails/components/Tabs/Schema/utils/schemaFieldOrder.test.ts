import { describe, expect, it } from "vitest";

import { orderedFieldNames, sortTableFieldEntries } from "./schemaFieldOrder";

describe("sortTableFieldEntries", () => {
  const fields = {
    zcol: { data_type: "STRING" },
    itemsegment: { data_type: "LONG" },
    name: { data_type: "STRING" },
    entitygroup: { data_type: "LONG" },
  };

  it("places composite primary keys first in primary_keys order", () => {
    const sorted = sortTableFieldEntries(fields, [
      "entitygroup",
      "itemsegment",
    ]);
    expect(sorted.map(([n]) => n)).toEqual([
      "entitygroup",
      "itemsegment",
      "name",
      "zcol",
    ]);
  });

  it("matches primary key names case-insensitively", () => {
    const sorted = sortTableFieldEntries(fields, [
      "EntityGroup",
      "ITEMSEGMENT",
    ]);
    expect(sorted.slice(0, 2).map(([n]) => n)).toEqual([
      "entitygroup",
      "itemsegment",
    ]);
  });

  it("orders PK columns by pk_key_seq when primary_keys is empty", () => {
    const withPkSeq = {
      zcol: { data_type: "STRING" },
      itemsegment: {
        data_type: "LONG",
        is_primary_key: true,
        pk_key_seq: 2,
      },
      entitygroup: {
        data_type: "LONG",
        is_primary_key: true,
        pk_key_seq: 1,
      },
    };
    const sorted = sortTableFieldEntries(withPkSeq, []);
    expect(sorted.map(([n]) => n)).toEqual([
      "entitygroup",
      "itemsegment",
      "zcol",
    ]);
  });

  it("re-sorts primary_keys by pk_key_seq when API list order is wrong", () => {
    const withPkSeq = {
      itemsegment: {
        data_type: "LONG",
        is_primary_key: true,
        pk_key_seq: 2,
      },
      entitygroup: {
        data_type: "LONG",
        is_primary_key: true,
        pk_key_seq: 1,
      },
    };
    const sorted = sortTableFieldEntries(withPkSeq, [
      "itemsegment",
      "entitygroup",
    ]);
    expect(sorted.map(([n]) => n)).toEqual(["entitygroup", "itemsegment"]);
  });

  it("sorts non-PK fields by ordinal_position then name", () => {
    const withOrd = {
      b: { data_type: "STRING", ordinal_position: 2 },
      a: { data_type: "STRING", ordinal_position: 1 },
      c: { data_type: "STRING" },
    };
    const sorted = sortTableFieldEntries(withOrd, []);
    expect(sorted.map(([n]) => n)).toEqual(["a", "b", "c"]);
  });
});

describe("orderedFieldNames", () => {
  it("returns names only", () => {
    expect(orderedFieldNames({ id: { data_type: "ID" } }, ["id"])).toEqual([
      "id",
    ]);
  });
});
