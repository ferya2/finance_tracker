import { afterEach, describe, expect, it, vi } from "vitest";
import {
  TAG_ASSIGNMENTS_CHANGE_EVENT,
  TAG_ASSIGNMENTS_STORAGE_PREFIX,
  loadTagAssignments,
  parseTagAssignments,
  saveTagAssignments,
  tagAssignmentStorageKey,
  type TagAssignmentStorage,
} from "./tags";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.localStorage.clear();
});

function memoryStorage(initial: Record<string, string> = {}): TagAssignmentStorage {
  const store = new Map(Object.entries(initial));
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
  };
}

describe("tagAssignmentStorageKey", () => {
  it("scopes the key by user id", () => {
    expect(tagAssignmentStorageKey("user-1")).toBe(
      `${TAG_ASSIGNMENTS_STORAGE_PREFIX}:user-1`,
    );
  });

  it("falls back to an anonymous key", () => {
    expect(tagAssignmentStorageKey(null)).toBe(
      `${TAG_ASSIGNMENTS_STORAGE_PREFIX}:anonymous`,
    );
    expect(tagAssignmentStorageKey("  ")).toBe(
      `${TAG_ASSIGNMENTS_STORAGE_PREFIX}:anonymous`,
    );
  });
});

describe("parseTagAssignments", () => {
  it("parses and sanitizes stored assignments", () => {
    expect(
      parseTagAssignments(
        JSON.stringify([
          { transactionId: "txn-1", tagIds: ["tag-1", "tag-1"] },
        ]),
      ),
    ).toEqual([{ transactionId: "txn-1", tagIds: ["tag-1"] }]);
  });

  it("returns no assignments for missing or invalid JSON", () => {
    expect(parseTagAssignments(null)).toEqual([]);
    expect(parseTagAssignments("{")).toEqual([]);
  });
});

describe("loadTagAssignments", () => {
  it("reads the signed-in user's assignments", () => {
    const storage = memoryStorage({
      [tagAssignmentStorageKey("user-1")]: JSON.stringify([
        { transactionId: "txn-1", tagIds: ["tag-1"] },
      ]),
    });

    expect(loadTagAssignments("user-1", storage)).toEqual([
      { transactionId: "txn-1", tagIds: ["tag-1"] },
    ]);
  });

  it("returns no assignments without storage", () => {
    expect(loadTagAssignments("user-1", null)).toEqual([]);
  });

  it("returns no assignments when reading storage throws", () => {
    const storage: TagAssignmentStorage = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: vi.fn(),
    };

    expect(loadTagAssignments("user-1", storage)).toEqual([]);
  });

  it("defaults to the browser's local storage", () => {
    window.localStorage.setItem(
      tagAssignmentStorageKey("user-1"),
      JSON.stringify([{ transactionId: "txn-1", tagIds: ["tag-1"] }]),
    );

    expect(loadTagAssignments("user-1")).toEqual([
      { transactionId: "txn-1", tagIds: ["tag-1"] },
    ]);
  });

  it("survives blocked browser storage", () => {
    vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new Error("blocked");
    });

    expect(loadTagAssignments("user-1")).toEqual([]);
    expect(() => saveTagAssignments("user-1", [])).not.toThrow();
  });
});

describe("saveTagAssignments", () => {
  it("sanitizes and writes the assignments under the user's key", () => {
    const storage = memoryStorage();
    const setItem = vi.spyOn(storage, "setItem");

    saveTagAssignments(
      "user-1",
      [{ transactionId: " txn-1 ", tagIds: ["tag-1", "tag-1"] }],
      storage,
    );

    expect(setItem).toHaveBeenCalledWith(
      tagAssignmentStorageKey("user-1"),
      JSON.stringify([{ transactionId: "txn-1", tagIds: ["tag-1"] }]),
    );
    expect(loadTagAssignments("user-1", storage)).toEqual([
      { transactionId: "txn-1", tagIds: ["tag-1"] },
    ]);
  });

  it("swallows a storage failure", () => {
    const storage: TagAssignmentStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error("quota");
      },
    };

    expect(() =>
      saveTagAssignments("user-1", [], storage),
    ).not.toThrow();
  });

  it("defaults to the browser's local storage", () => {
    saveTagAssignments("user-1", [
      { transactionId: "txn-1", tagIds: ["tag-1"] },
    ]);

    expect(
      window.localStorage.getItem(tagAssignmentStorageKey("user-1")),
    ).toBe(JSON.stringify([{ transactionId: "txn-1", tagIds: ["tag-1"] }]));
  });

  it("announces the change on the window", () => {
    const storage = memoryStorage();
    const dispatch = vi.fn();
    vi.stubGlobal("window", { dispatchEvent: dispatch });

    saveTagAssignments("user-1", [], storage);

    expect(dispatch).toHaveBeenCalledWith(
      expect.objectContaining({ type: TAG_ASSIGNMENTS_CHANGE_EVENT }),
    );

    vi.unstubAllGlobals();
  });
});
