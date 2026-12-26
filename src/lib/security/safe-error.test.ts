import { describe, expect, it } from "vitest";
import type { PostgrestError } from "@supabase/supabase-js";
import { safeAuthErrorMessage, safeDbErrorMessage, safeUnknownMessage } from "./safe-error";

function pg(partial: Partial<PostgrestError>): PostgrestError {
  return {
    message: "relation \"transactions\" does not exist",
    details: "some internal detail",
    hint: "",
    code: "42P01",
    name: "PostgrestError",
    ...partial,
  } as PostgrestError;
}

describe("safeDbErrorMessage", () => {
  it("returns fallback for nullish errors", () => {
    expect(safeDbErrorMessage(null)).toBe("Something went wrong. Please try again.");
    expect(safeDbErrorMessage(undefined, "Oops")).toBe("Oops");
  });

  it("hides internal database errors behind a generic message", () => {
    const message = safeDbErrorMessage(pg({ message: "duplicate key value violates unique constraint \"tx_pkey\"" }));
    expect(message).toBe("Something went wrong. Please try again.");
    expect(message).not.toContain("duplicate key");
    expect(message).not.toContain("tx_pkey");
  });

  it("never leaks schema or SQL details", () => {
    const message = safeDbErrorMessage(
      pg({ message: "select * from secrets where id = 1; permission denied for table users" }),
    );
    expect(message).not.toMatch(/select|secrets|permission denied|users/i);
  });

  it("preserves app-authored validation errors (P0001)", () => {
    expect(
      safeDbErrorMessage(
        pg({ code: "P0001", hint: "", message: "Amount must be a whole number." }),
      ),
    ).toBe("Amount must be a whole number.");
  });

  it("preserves rate-limit errors (429)", () => {
    expect(
      safeDbErrorMessage(
        pg({ code: "429", hint: "rate_limited", message: "Too many attempts. Please try again in 12s." }),
      ),
    ).toBe("Too many attempts. Please try again in 12s.");
  });

  it("preserves rate-limit errors identified by hint", () => {
    expect(
      safeDbErrorMessage(
        pg({ code: "XX000", hint: "rate_limited", message: "Too many attempts. Please try again in 5s." }),
      ),
    ).toBe("Too many attempts. Please try again in 5s.");
  });

  it("uses a custom fallback when provided", () => {
    expect(safeDbErrorMessage(pg({}), "Could not load data.")).toBe("Could not load data.");
  });
});

describe("safeUnknownMessage", () => {
  it("hides raw Error messages and stacks by default", () => {
    const err = new Error("select password from auth.users failed");
    err.stack = "Error: select password from auth.users failed\n    at secret.ts:1:1";
    const message = safeUnknownMessage(err);
    expect(message).toBe("Something went wrong. Please try again.");
    expect(message).not.toContain("password");
    expect(message).not.toContain("secret.ts");
  });

  it("allows explicitly safe-marked errors", () => {
    const err = Object.assign(new Error("Please confirm your email."), { safeMessage: true });
    expect(safeUnknownMessage(err)).toBe("Please confirm your email.");
  });

  it("falls back for non-error values", () => {
    expect(safeUnknownMessage("boom")).toBe("Something went wrong. Please try again.");
    expect(safeUnknownMessage({ message: "leak" })).toBe("Something went wrong. Please try again.");
  });
});

describe("safeAuthErrorMessage", () => {
  it("returns auth messages that are user-safe", () => {
    expect(safeAuthErrorMessage({ message: "Invalid login credentials" })).toBe("Invalid login credentials");
  });

  it("hides messages containing secrets or internals", () => {
    expect(safeAuthErrorMessage({ message: "service_role key leaked" })).toBe("Something went wrong. Please try again.");
    expect(safeAuthErrorMessage({ message: "token=abc" }, "fallback")).toBe("fallback");
  });

  it("falls back when missing", () => {
    expect(safeAuthErrorMessage(null, "Auth failed")).toBe("Auth failed");
  });
});
