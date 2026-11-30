import { connectDB } from "@/lib/db";
import AuditLog, {
  type AuditAction,
  type AuditModule,
  type AuditSeverity,
  type AuditStatus,
} from "@/models/AuditLog";

interface SessionLike {
  user?: {
    id?: string;
    name?: string | null;
    email?: string | null;
    role?: string;
  };
}

export interface AuditLogInput {
  session?: SessionLike | null;
  req?: Request;
  actorId?: string;
  actorName?: string;
  actorEmail?: string;
  actorRole?: string;
  action: AuditAction;
  module: AuditModule;
  targetId?: string;
  targetLabel?: string;
  talimBatch?: string;
  description: string;
  status?: AuditStatus;
  severity?: AuditSeverity;
  metadata?: Record<string, unknown>;
}

const SENSITIVE_KEY_REGEX = /(password|hash|secret|token|cookie|authorization)/i;

function sanitizeMetadata(
  input: Record<string, unknown> | undefined
): Record<string, unknown> {
  if (!input) return {};
  const clean: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(input)) {
    if (SENSITIVE_KEY_REGEX.test(key)) continue;
    clean[key] = val;
  }
  return clean;
}

export function extractRequestContext(req?: Request): {
  ipAddress: string;
  userAgent: string;
} {
  if (!req) return { ipAddress: "", userAgent: "" };
  try {
    const forwarded = req.headers.get("x-forwarded-for") || "";
    const realIp = req.headers.get("x-real-ip") || "";
    const ipAddress =
      forwarded.split(",")[0]?.trim() || realIp.trim() || "";
    const userAgent = (req.headers.get("user-agent") || "").slice(0, 220);
    return { ipAddress, userAgent };
  } catch {
    return { ipAddress: "", userAgent: "" };
  }
}

export interface AuditFieldChange {
  field: string;
  from: unknown;
  to: unknown;
}

const SKIP_DIFF_KEYS = new Set(["_id", "__v", "createdAt", "updatedAt"]);

function normalizeDiffValue(val: unknown): unknown {
  if (val === undefined || val === null) return "";
  if (val instanceof Date) return val.toISOString();
  if (typeof val === "object") {
    const asObj = val as { toHexString?: () => string; _id?: unknown };
    if (typeof asObj.toHexString === "function") return asObj.toHexString();
    return val;
  }
  return val;
}

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return (
    typeof val === "object" &&
    val !== null &&
    !Array.isArray(val) &&
    !(val instanceof Date) &&
    typeof (val as { toHexString?: unknown }).toHexString !== "function"
  );
}

export function computeFieldChanges(
  before: Record<string, unknown> | null | undefined,
  patch: Record<string, unknown> | null | undefined,
  prefix = "",
  depth = 0
): AuditFieldChange[] {
  if (!before || !patch || depth > 3) return [];
  const changes: AuditFieldChange[] = [];

  for (const [key, rawNext] of Object.entries(patch)) {
    if (SKIP_DIFF_KEYS.has(key) || SENSITIVE_KEY_REGEX.test(key)) continue;
    const fieldPath = prefix ? `${prefix}.${key}` : key;
    const rawPrev = before[key];

    if (isPlainRecord(rawNext) && isPlainRecord(rawPrev)) {
      changes.push(...computeFieldChanges(rawPrev, rawNext, fieldPath, depth + 1));
      continue;
    }

    const prevNorm = normalizeDiffValue(rawPrev);
    const nextNorm = normalizeDiffValue(rawNext);
    if (JSON.stringify(prevNorm) !== JSON.stringify(nextNorm)) {
      changes.push({
        field: fieldPath,
        from: prevNorm === "" ? "—" : prevNorm,
        to: nextNorm === "" ? "—" : nextNorm,
      });
    }
    if (changes.length >= 40) break;
  }

  return changes;
}

function formatCompactVal(val: unknown): string {
  if (val === null || val === undefined || val === "") return "—";
  if (typeof val === "string") return val.length > 28 ? `${val.slice(0, 25)}...` : val;
  if (typeof val === "number" || typeof val === "boolean") return String(val);
  if (Array.isArray(val)) return `[${val.length} item(s)]`;
  return "{...}";
}

export function formatFieldChangesSummary(
  changes: AuditFieldChange[],
  maxItems = 4
): string {
  if (!changes.length) return "";
  const shown = changes
    .slice(0, maxItems)
    .map((c) => `${c.field}: ${formatCompactVal(c.from)} → ${formatCompactVal(c.to)}`);
  const rest = changes.length - shown.length;
  return rest > 0 ? `${shown.join(", ")} (+${rest} more)` : shown.join(", ");
}

export async function recordAuditLog(input: AuditLogInput): Promise<void> {
  try {
    await connectDB();

    const sessionUser = input.session?.user;
    const reqCtx = extractRequestContext(input.req);

    const actorId = input.actorId ?? sessionUser?.id ?? "";
    const actorName =
      input.actorName || sessionUser?.name || input.actorEmail || "System";
    const actorEmail = (input.actorEmail ?? sessionUser?.email ?? "")
      .trim()
      .toLowerCase();
    const actorRole = input.actorRole || sessionUser?.role || "SYSTEM";

    const defaultSeverity: AuditSeverity =
      input.action === "DELETE" || input.action === "SECURITY"
        ? "WARNING"
        : input.action === "LOGIN_FAILED"
        ? "WARNING"
        : "INFO";

    await AuditLog.create({
      actorId: String(actorId),
      actorName: String(actorName),
      actorEmail,
      actorRole: String(actorRole),
      action: input.action,
      module: input.module,
      targetId: String(input.targetId || ""),
      targetLabel: String(input.targetLabel || ""),
      talimBatch: String(input.talimBatch || "").toUpperCase(),
      description: input.description,
      status: input.status || "SUCCESS",
      severity: input.severity || defaultSeverity,
      ipAddress: reqCtx.ipAddress,
      userAgent: reqCtx.userAgent,
      metadata: sanitizeMetadata(input.metadata),
    });
  } catch (err) {
    // Audit logging must never break primary business operations
    console.error("recordAuditLog error:", err);
  }
}
