import { describe, expect, it } from "vitest";
import { sanitizeHref, sanitizeHttpUrl } from "./url";

describe("sanitizeHttpUrl", () => {
  it("allows https and http URLs", () => {
    expect(sanitizeHttpUrl("https://example.com/a.png?x=1#y")).toBe(
      "https://example.com/a.png?x=1#y",
    );
    expect(sanitizeHttpUrl("http://localhost:3000/file")).toBe(
      "http://localhost:3000/file",
    );
  });

  it("rejects non-http schemes and dangerous payloads", () => {
    expect(sanitizeHttpUrl("javascript:alert(1)")).toBeNull();
    expect(sanitizeHttpUrl("data:text/html,<script>alert(1)</script>")).toBeNull();
    expect(sanitizeHttpUrl("vbscript:msgbox(1)")).toBeNull();
    expect(sanitizeHttpUrl("file:///etc/passwd")).toBeNull();
  });

  it("rejects relative paths, blanks, and malformed values", () => {
    expect(sanitizeHttpUrl("/dashboard")).toBeNull();
    expect(sanitizeHttpUrl("//evil.example")).toBeNull();
    expect(sanitizeHttpUrl("   ")).toBeNull();
    expect(sanitizeHttpUrl(null)).toBeNull();
    expect(sanitizeHttpUrl(undefined)).toBeNull();
    expect(sanitizeHttpUrl("not a url")).toBeNull();
  });

  it("rejects control characters that could smuggle a scheme", () => {
    expect(sanitizeHttpUrl("java\nscript:alert(1)")).toBeNull();
    expect(sanitizeHttpUrl("https://example.com/\u0000x")).toBeNull();
  });
});

describe("sanitizeHref", () => {
  it("allows same-origin relative paths and in-page hashes", () => {
    expect(sanitizeHref("/dashboard/transactions")).toBe("/dashboard/transactions");
    expect(sanitizeHref("/dashboard?page=2&q=a")).toBe("/dashboard?page=2&q=a");
    expect(sanitizeHref("#features")).toBe("#features");
  });

  it("allows absolute http(s) URLs", () => {
    expect(sanitizeHref("https://example.com")).toBe("https://example.com/");
  });

  it("rejects protocol-relative and non-http schemes", () => {
    expect(sanitizeHref("//evil.example")).toBeNull();
    expect(sanitizeHref("javascript:alert(1)")).toBeNull();
    expect(sanitizeHref("mailto:test@example.com")).toBeNull();
    expect(sanitizeHref("tel:+123")).toBeNull();
    expect(sanitizeHref("data:image/png;base64,abc")).toBeNull();
  });

  it("rejects empty or malformed targets", () => {
    expect(sanitizeHref("")).toBeNull();
    expect(sanitizeHref("#")).toBeNull();
    expect(sanitizeHref("   ")).toBeNull();
    expect(sanitizeHref("dashboard")).toBeNull();
  });
});
