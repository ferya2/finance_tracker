import { describe, expect, it } from "vitest";
import {
  evaluateCrossUserProbe,
  findMarkerOccurrences,
  snapshotUnchanged,
} from "./cross-user";

const VICTIM_ID = "22222222-2222-4222-8222-222222222222";
const VICTIM_ROW = "victim-txn-secret-1";
const VICTIM_PATH = `${VICTIM_ID}/txn-1/receipt.png`;

describe("findMarkerOccurrences", () => {
  it("returns empty when no marker appears", () => {
    expect(
      findMarkerOccurrences(
        { data: [{ id: "attacker-1", note: "lunch" }], error: null },
        [VICTIM_ID, VICTIM_ROW],
      ),
    ).toEqual([]);
  });

  it("finds markers nested in arrays, object values, and object keys", () => {
    const payload = {
      rows: [{ id: "mine", note: `ref ${VICTIM_ROW}` }],
      urlMap: { [VICTIM_PATH]: "https://example.com/signed" },
    };
    expect(findMarkerOccurrences(payload, [VICTIM_ID, VICTIM_ROW, "missing"])).toEqual([
      VICTIM_ID,
      VICTIM_ROW,
    ]);
  });

  it("scans error messages and Error instances", () => {
    expect(findMarkerOccurrences({ error: new Error(`denied ${VICTIM_ID}`) }, [VICTIM_ID])).toEqual([
      VICTIM_ID,
    ]);
    expect(findMarkerOccurrences({ error: { message: `missing ${VICTIM_ROW}` } }, [VICTIM_ROW])).toEqual([
      VICTIM_ROW,
    ]);
  });

  it("ignores empty markers and handles cyclic objects", () => {
    const cyclic: Record<string, unknown> = { note: "ok" };
    cyclic.self = cyclic;
    expect(findMarkerOccurrences(cyclic, ["", "   "])).toEqual([]);
    expect(findMarkerOccurrences(cyclic, [""])).toEqual([]);
  });

  it("deduplicates repeated matches of the same marker", () => {
    expect(
      findMarkerOccurrences({ a: VICTIM_ID, b: [VICTIM_ID, VICTIM_ID] }, [VICTIM_ID]),
    ).toEqual([VICTIM_ID]);
  });
});

describe("snapshotUnchanged", () => {
  it("ignores object key ordering but detects value, key, and array changes", () => {
    const before = { rows: [{ id: "a", amount: 100 }], meta: { b: 2, a: 1 } };
    expect(snapshotUnchanged(before, { meta: { a: 1, b: 2 }, rows: [{ amount: 100, id: "a" }] })).toBe(
      true,
    );
    expect(snapshotUnchanged(before, { rows: [{ id: "a", amount: 101 }], meta: { b: 2, a: 1 } })).toBe(
      false,
    );
    expect(snapshotUnchanged(before, { rows: [], meta: { b: 2, a: 1 } })).toBe(false);
  });
});

describe("evaluateCrossUserProbe", () => {
  it("returns no findings for an isolated, non-mutating attempt", () => {
    const victim = [{ id: VICTIM_ROW, amount: 500 }];
    expect(
      evaluateCrossUserProbe({
        returned: { data: [], error: null },
        forbiddenMarkers: [VICTIM_ID, VICTIM_ROW],
        victimBefore: victim,
        victimAfter: victim.map((r) => ({ ...r })),
      }),
    ).toEqual([]);
  });

  it("flags both data leaks (including via error text) and state tampering", () => {
    const findings = evaluateCrossUserProbe({
      returned: { data: null, error: { message: `row ${VICTIM_ROW} denied` } },
      forbiddenMarkers: [VICTIM_ROW],
      victimBefore: { rows: [{ id: VICTIM_ROW, amount: 500 }] },
      victimAfter: { rows: [{ id: VICTIM_ROW, amount: 0 }] },
    });
    expect(findings).toEqual([
      { kind: "data-leak", detail: expect.stringContaining(VICTIM_ROW) },
      { kind: "state-tamper", detail: expect.any(String) },
    ]);
  });

  it("skips tamper check when snapshots are omitted", () => {
    expect(
      evaluateCrossUserProbe({
        returned: { data: [], error: null },
        forbiddenMarkers: [VICTIM_ID],
      }),
    ).toEqual([]);
  });
});
