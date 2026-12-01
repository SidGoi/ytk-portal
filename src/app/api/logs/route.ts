import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { auth } from "@/lib/auth";
import AuditLog from "@/models/AuditLog";
import { recordAuditLog } from "@/lib/auditLogger";
import { hasModulePermission } from "@/lib/permissions";

interface SessionUserLike {
  id?: string;
  name?: string | null;
  email?: string | null;
  role?: string;
  isPermanent?: boolean;
  permissions?: unknown;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getSessionUser(session: unknown): SessionUserLike {
  return ((session as { user?: SessionUserLike } | null)?.user || {});
}

export async function GET(req: Request) {
  try {
    const session = await auth();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const me = getSessionUser(session);
    const role = String(me.role || "");
    if (!hasModulePermission(me, "logs", "view")) {
      await recordAuditLog({
        session,
        req,
        action: "SECURITY",
        module: "AUDIT_LOGS",
        description: "Unauthorized attempt to access Audit Logs history",
        status: "DENIED",
        severity: "WARNING",
      });
      return NextResponse.json(
        { error: "Administrator access required to view audit logs." },
        { status: 403 }
      );
    }

    await connectDB();

    const { searchParams } = new URL(req.url);
    const action = (searchParams.get("action") || "").trim().toUpperCase();
    const logModule = (searchParams.get("module") || "").trim().toUpperCase();
    const status = (searchParams.get("status") || "").trim().toUpperCase();
    const severity = (searchParams.get("severity") || "").trim().toUpperCase();
    const search = (searchParams.get("search") || "").trim();
    const dateFrom = (searchParams.get("dateFrom") || "").trim();
    const dateTo = (searchParams.get("dateTo") || "").trim();
    const isExport = searchParams.get("export") === "1";

    const rawLimit = Number(searchParams.get("limit") || (isExport ? 5000 : 200));
    const maxCap = isExport ? 5000 : 500;
    const limit =
      !Number.isNaN(rawLimit) && rawLimit > 0 ? Math.min(Math.floor(rawLimit), maxCap) : 200;

    const filter: Record<string, unknown> = {};
    if (action && action !== "ALL") filter.action = action;
    if (logModule && logModule !== "ALL") filter.module = logModule;
    if (status && status !== "ALL") filter.status = status;
    if (severity && severity !== "ALL") filter.severity = severity;

    if (dateFrom || dateTo) {
      const range: Record<string, Date> = {};
      if (dateFrom) {
        const start = new Date(`${dateFrom}T00:00:00.000Z`);
        if (!Number.isNaN(start.getTime())) range.$gte = start;
      }
      if (dateTo) {
        const end = new Date(`${dateTo}T23:59:59.999Z`);
        if (!Number.isNaN(end.getTime())) range.$lte = end;
      }
      if (Object.keys(range).length > 0) {
        filter.createdAt = range;
      }
    }

    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      filter.$or = [
        { actorName: regex },
        { actorEmail: regex },
        { targetLabel: regex },
        { description: regex },
        { ipAddress: regex },
        { talimBatch: regex },
      ];
    }

    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const [logs, total, totalLogs, logins24h, failedLogins24h, crud24h, criticalCount] =
      await Promise.all([
        AuditLog.find(filter).sort({ createdAt: -1 }).limit(limit).lean(),
        AuditLog.countDocuments(filter),
        AuditLog.countDocuments({}),
        AuditLog.countDocuments({ action: "LOGIN", createdAt: { $gte: since24h } }),
        AuditLog.countDocuments({ action: "LOGIN_FAILED", createdAt: { $gte: since24h } }),
        AuditLog.countDocuments({
          action: { $in: ["CREATE", "UPDATE", "DELETE"] },
          createdAt: { $gte: since24h },
        }),
        AuditLog.countDocuments({
          $or: [{ severity: "CRITICAL" }, { status: "DENIED" }],
          createdAt: { $gte: since24h },
        }),
      ]);

    return NextResponse.json({
      logs,
      total,
      summary: {
        totalLogs,
        logins24h,
        failedLogins24h,
        crud24h,
        criticalCount,
      },
      currentUserRole: role,
    });
  } catch (err: unknown) {
    console.error("GET /api/logs error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load audit logs." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const session = await auth();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const me = getSessionUser(session);
    if (!hasModulePermission(me, "logs", "delete")) {
      await recordAuditLog({
        session,
        req,
        action: "SECURITY",
        module: "AUDIT_LOGS",
        description: "Denied attempt to delete audit logs (requires delete permission)",
        status: "DENIED",
        severity: "CRITICAL",
      });
      return NextResponse.json(
        { error: "You do not have permission to delete audit logs." },
        { status: 403 }
      );
    }

    await connectDB();

    const { searchParams } = new URL(req.url);
    const id = (searchParams.get("id") || "").trim();
    const mode = (searchParams.get("mode") || "").trim().toLowerCase();
    const olderThanDaysRaw = searchParams.get("olderThanDays");

    // 1. Delete single log entry (?id=...)
    if (id) {
      if (!mongoose.isValidObjectId(id)) {
        return NextResponse.json({ error: "Invalid log ID." }, { status: 400 });
      }
      const deleted = await AuditLog.findByIdAndDelete(id).lean<{
        _id: unknown;
        action?: string;
        module?: string;
        actorEmail?: string;
      } | null>();
      if (!deleted) {
        return NextResponse.json({ error: "Log entry not found." }, { status: 404 });
      }
      return NextResponse.json({ success: true, deletedCount: 1 });
    }

    // 2. Purge all or older-than-N-days logs (?mode=all)
    if (mode === "all") {
      const olderThanDays = olderThanDaysRaw ? Number(olderThanDaysRaw) : 0;
      const deleteQuery: Record<string, unknown> = {};
      if (!Number.isNaN(olderThanDays) && olderThanDays > 0) {
        deleteQuery.createdAt = {
          $lt: new Date(Date.now() - olderThanDays * 24 * 60 * 60 * 1000),
        };
      }

      const res = await AuditLog.deleteMany(deleteQuery);
      await recordAuditLog({
        session,
        req,
        action: "DELETE",
        module: "AUDIT_LOGS",
        targetLabel: olderThanDays > 0 ? `Older than ${olderThanDays} days` : "All Audit Logs",
        description:
          olderThanDays > 0
            ? `Purged ${res.deletedCount} audit log(s) older than ${olderThanDays} day(s)`
            : `Cleared entire audit log history (${res.deletedCount} record(s) removed)`,
        severity: "CRITICAL",
        metadata: { deletedCount: res.deletedCount, olderThanDays: olderThanDays || null },
      });

      return NextResponse.json({ success: true, deletedCount: res.deletedCount });
    }

    // 3. Bulk delete selected IDs via request body { ids: string[] }
    let bodyIds: string[] = [];
    try {
      const body = (await req.json()) as { ids?: unknown };
      if (Array.isArray(body?.ids)) {
        bodyIds = body.ids
          .map((item) => String(item || "").trim())
          .filter((item) => mongoose.isValidObjectId(item));
      }
    } catch {
      bodyIds = [];
    }

    if (bodyIds.length === 0) {
      return NextResponse.json(
        { error: "Specify a log id, ids array, or mode=all." },
        { status: 400 }
      );
    }

    const res = await AuditLog.deleteMany({ _id: { $in: bodyIds } });
    if (res.deletedCount > 1) {
      await recordAuditLog({
        session,
        req,
        action: "DELETE",
        module: "AUDIT_LOGS",
        targetLabel: `${res.deletedCount} log entries`,
        description: `Bulk deleted ${res.deletedCount} selected audit log record(s)`,
        severity: "CRITICAL",
        metadata: { deletedCount: res.deletedCount },
      });
    }

    return NextResponse.json({ success: true, deletedCount: res.deletedCount });
  } catch (err: unknown) {
    console.error("DELETE /api/logs error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete audit logs." },
      { status: 500 }
    );
  }
}
