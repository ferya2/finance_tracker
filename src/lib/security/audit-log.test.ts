import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createAuditEvent,
  recordSecurityEvent,
  redactAuditDetails,
  setAuditSink,
} from "./audit-log";

afterEach(() => {
  setAuditSink(null);
  vi.restoreAllMocks();
});

describe("redactAuditDetails", () => {
  it("redacts secret-like keys and masks emails", () => {
    expect(
      redactAuditDetails({
        email: "alice@example.com",
        password: "super-secret",
        token: "abc",
        reason: "origin-mismatch",
      }),
    ).toEqual({
      email: "al***@example.com",
      password: "[redacted]",
      token: "[redacted]",
      reason: "origin-mismatch",
    });
  });

  it("drops undefined and normalizes unsupported values", () => {
    expect(
      redactAuditDetails({
        ok: true,
        count: 2,
        skip: undefined,
        weird: { nested: true },
      }),
    ).toEqual({ ok: true, count: 2, weird: "[redacted]" });
  });
});

describe("createAuditEvent", () => {
  it("builds a normalized event with stable timestamp", () => {
    const event = createAuditEvent({
      type: "auth.sign_in",
      outcome: "failure",
      actorId: "user-1",
      target: "self",
      details: { email: "alice@example.com" },
      now: () => Date.UTC(2026, 0, 2, 3, 4, 5),
    });

    expect(event).toEqual({
      type: "auth.sign_in",
      outcome: "failure",
      at: "2026-01-02T03:04:05.000Z",
      actorId: "user-1",
      target: "self",
      details: { email: "al***@example.com" },
    });
  });
});

describe("recordSecurityEvent", () => {
  it("sends the event to the configured sink", () => {
    const sink = vi.fn();
    setAuditSink(sink);

    const event = recordSecurityEvent({
      type: "security.csrf_blocked",
      outcome: "denied",
      details: { reason: "origin-mismatch", origin: "https://evil.example" },
      now: () => 0,
    });

    expect(sink).toHaveBeenCalledOnce();
    expect(sink).toHaveBeenCalledWith(event);
  });

  it("uses a console sink by default without leaking secrets", () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});

    recordSecurityEvent({
      type: "auth.password_change",
      outcome: "success",
      actorId: "user-1",
      details: { password: "secret" },
      now: () => 0,
    });

    expect(info).toHaveBeenCalledOnce();
    const payload = String(info.mock.calls[0]?.[1] ?? "");
    expect(payload).toContain("auth.password_change");
    expect(payload).toContain("[redacted]");
    expect(payload).not.toContain("secret");
  });
});
