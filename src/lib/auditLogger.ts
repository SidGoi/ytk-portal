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
