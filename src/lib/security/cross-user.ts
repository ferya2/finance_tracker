/**
 * Pure cross-user penetration-test assertions.
 *
 * A cross-user pen test looks for two outcomes that must never happen:
 * 1. Victim-owned identifiers, paths or secrets appearing anywhere in what is
 *    returned to the attacker (rows, nested objects, map keys, or error text).
 * 2. Victim-owned state being modified or deleted as a side effect.
 *
 * Keeping the detector pure lets tests evaluate real data-layer responses and
 * backend state snapshots without a database or network.
 */

export type CrossUserFindingKind = "data-leak" | "state-tamper";

export interface CrossUserFinding {
  kind: CrossUserFindingKind;
  detail: string;
}

export interface CrossUserProbeOutcome {
  /** Full value returned to the attacker (pass `{ data, error }`, not just `data`). */
  returned: unknown;
  /** Non-empty victim markers (row ids, user id, storage paths) that must not leak. */
  forbiddenMarkers: readonly string[];
  /** Victim state before the attempt; omit with `victimAfter` to skip tamper checks. */
  victimBefore?: unknown;
  /** Victim state after the attempt. */
  victimAfter?: unknown;
}

/**
 * Return the unique non-empty `markers` that appear anywhere in `value`:
 * inside strings (including URLs), array items, object values, or object keys
 * (e.g. a `{ [storagePath]: signedUrl }` map). Safe on cyclic structures.
 */
export function findMarkerOccurrences(
  value: unknown,
  markers: readonly string[],
): string[] {
  const activeMarkers = [
    ...new Set(markers.filter((m) => typeof m === "string" && m.length > 0)),
  ];
  if (activeMarkers.length === 0) return [];

  const found = new Set<string>();
  const visited = new WeakSet<object>();

  const visit = (node: unknown): void => {
    if (typeof node === "string") {
      for (const marker of activeMarkers) {
        if (node.includes(marker)) found.add(marker);
      }
      return;
    }
    if (node === null || typeof node !== "object") return;
    if (visited.has(node)) return;
    visited.add(node);

    if (Array.isArray(node)) {
      for (const item of node) visit(item);
      return;
    }

    if (node instanceof Error) {
      visit(node.message);
      return;
    }

    for (const [key, child] of Object.entries(node as Record<string, unknown>)) {
      visit(key);
      visit(child);
    }
  };

  visit(value);
  return activeMarkers.filter((marker) => found.has(marker));
}

function normalizeForSnapshot(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalizeForSnapshot);
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return Object.fromEntries(entries.map(([k, v]) => [k, normalizeForSnapshot(v)]));
  }
  return value;
}

/** True when two state snapshots are deep-equal regardless of object key order. */
export function snapshotUnchanged(before: unknown, after: unknown): boolean {
  return (
    JSON.stringify(normalizeForSnapshot(before)) ===
    JSON.stringify(normalizeForSnapshot(after))
  );
}

/**
 * Evaluate one cross-user pen-test probe. Returns an empty list only when no
 * victim marker leaked and victim state was left untouched.
 */
export function evaluateCrossUserProbe(
  outcome: CrossUserProbeOutcome,
): CrossUserFinding[] {
  const findings: CrossUserFinding[] = [];

  for (const marker of findMarkerOccurrences(outcome.returned, outcome.forbiddenMarkers)) {
    findings.push({
      kind: "data-leak",
      detail: `Attacker-visible response exposed victim marker: ${marker}`,
    });
  }

  if (
    outcome.victimBefore !== undefined &&
    outcome.victimAfter !== undefined &&
    !snapshotUnchanged(outcome.victimBefore, outcome.victimAfter)
  ) {
    findings.push({
      kind: "state-tamper",
      detail: "Victim-owned state changed during cross-user attempt",
    });
  }

  return findings;
}
