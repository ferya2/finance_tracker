export type AuditOutcome = "success" | "failure" | "denied";

export type AuditEventType =
  | "auth.sign_in"
  | "auth.sign_up"
  | "auth.sign_out"
  | "auth.password_reset_request"
  | "auth.password_change"
  | "security.csrf_blocked"
  | "security.rate_limited";

export interface AuditEvent {
  type: AuditEventType;
  outcome: AuditOutcome;
  at: string;
  actorId?: string;
  target?: string;
  details?: Record<string, string | number | boolean | null>;
}

export type AuditSink = (event: AuditEvent) => void;

const REDACTED = "[redacted]";
const SECRET_KEY_PATTERN = /(password|secret|token|key|cookie|authorization|session)/i;
const EMAIL_PATTERN = /([^\s@]+)@([^\s@]+\.[^\s@]+)/g;

export function redactAuditValue(key: string, value: unknown): string | number | boolean | null {
  if (SECRET_KEY_PATTERN.test(key)) return REDACTED;
  if (value === null) return null;
  if (typeof value === "boolean" || typeof value === "number") {
    if (typeof value === "number" && !Number.isFinite(value)) return null;
    return value;
  }
  if (typeof value === "string") {
    const masked = value.replace(EMAIL_PATTERN, (_, local: string, domain: string) => {
      const head = local.length <= 2 ? `${local[0] ?? "*"}*` : `${local.slice(0, 2)}***`;
      return `${head}@${domain}`;
    });
    return masked.length > 120 ? `${masked.slice(0, 117)}...` : masked;
  }
  return REDACTED;
}

export function redactAuditDetails(
  details: Record<string, unknown> | undefined,
): Record<string, string | number | boolean | null> | undefined {
  if (!details) return undefined;
  const entries = Object.entries(details)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => [key, redactAuditValue(key, value)] as const);
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

export function createAuditEvent(options: {
  type: AuditEventType;
  outcome: AuditOutcome;
  actorId?: string | null;
  target?: string | null;
  details?: Record<string, unknown>;
  now?: () => number;
}): AuditEvent {
  const now = options.now ?? (() => Date.now());
  const event: AuditEvent = {
    type: options.type,
    outcome: options.outcome,
    at: new Date(now()).toISOString(),
  };

  if (options.actorId) event.actorId = options.actorId;
  if (options.target) event.target = options.target;
  const details = redactAuditDetails(options.details);
  if (details) event.details = details;
  return event;
}

const defaultSink: AuditSink = (event) => {
  // Structured log for platform log drains. Never include secrets.
  console.info("[security-audit]", JSON.stringify(event));
};

let sink: AuditSink = defaultSink;

export function setAuditSink(next: AuditSink | null): void {
  sink = next ?? defaultSink;
}

export function recordSecurityEvent(
  options: Parameters<typeof createAuditEvent>[0],
): AuditEvent {
  const event = createAuditEvent(options);
  sink(event);
  return event;
}
