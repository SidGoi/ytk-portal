import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { connectDB } from "@/lib/db";
import { auth } from "@/lib/auth";
import {
  computeFieldChanges,
  formatFieldChangesSummary,
  recordAuditLog,
} from "@/lib/auditLogger";
import User from "@/models/User";

const ALLOWED_ROLES = new Set(["SUPER_ADMIN", "ADMIN", "OPERATOR"]);

function getSessionUser(session: unknown): { id?: string; role?: string } {
  if (!session || typeof session !== "object") return {};
  const user = (session as { user?: { id?: string; role?: string } }).user;
  return user || {};
}

export async function GET() {
  const session = await auth();
  const me = getSessionUser(session);
  if (me.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  await connectDB();
  const users = await User.find().select("-passwordHash").sort({ createdAt: -1 }).lean();
  return NextResponse.json(users);
}

export async function POST(req: Request) {
  try {
    const session = await auth();
    const me = getSessionUser(session);
    if (me.role !== "SUPER_ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await connectDB();
    const body = (await req.json()) as Record<string, unknown>;
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const role = String(body.role || "ADMIN").trim().toUpperCase();

    if (!name || name.length < 2) {
      return NextResponse.json({ error: "Name must be at least 2 characters." }, { status: 400 });
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Valid email address is required." }, { status: 400 });
    }
    if (password.length < 8) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters." },
        { status: 400 }
      );
    }
    if (!ALLOWED_ROLES.has(role)) {
      return NextResponse.json({ error: "Invalid role." }, { status: 400 });
    }

    const exists = await User.findOne({ email }).lean();
    if (exists) {
      return NextResponse.json({ error: "Email address is already registered." }, { status: 400 });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const created = await User.create({ name, email, passwordHash, role, isActive: true });
    await recordAuditLog({
      session,
      req,
      action: "CREATE",
      module: "USERS",
      targetId: String(created._id),
      targetLabel: `${created.email} (${created.role})`,
      description: `Created portal user ${created.name} (${created.email}) with role ${created.role}`,
      severity: "WARNING",
      metadata: { role: created.role },
    });
    return NextResponse.json(
      {
        _id: created._id,
        name: created.name,
        email: created.email,
        role: created.role,
        isActive: created.isActive,
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create user." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const session = await auth();
    const me = getSessionUser(session);
    if (me.role !== "SUPER_ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await connectDB();
    const body = (await req.json()) as Record<string, unknown>;
    const id = String(body.id || "").trim();
    if (!id) return NextResponse.json({ error: "User ID is required." }, { status: 400 });

    if (me.id && me.id === id) {
      return NextResponse.json(
        { error: "You cannot modify your own role or active status here." },
        { status: 400 }
      );
    }

    const update: Record<string, unknown> = {};
    if (body.role !== undefined) {
      const role = String(body.role).trim().toUpperCase();
      if (!ALLOWED_ROLES.has(role)) {
        return NextResponse.json({ error: "Invalid role." }, { status: 400 });
      }
      update.role = role;
    }
    if (body.isActive !== undefined) {
      update.isActive = Boolean(body.isActive);
    }

    const existing = await User.findById(id).select("-passwordHash").lean<Record<string, unknown> | null>();
    if (!existing) return NextResponse.json({ error: "User not found." }, { status: 404 });

    const changes = computeFieldChanges(existing, update);
    const updated = await User.findByIdAndUpdate(id, { $set: update }, { new: true })
      .select("-passwordHash")
      .lean();
    if (!updated) return NextResponse.json({ error: "User not found." }, { status: 404 });
    const uRec = updated as unknown as { _id: unknown; name?: string; email?: string; role?: string; isActive?: boolean };
    const diffSummary = formatFieldChangesSummary(changes);
    await recordAuditLog({
      session,
      req,
      action: "UPDATE",
      module: "USERS",
      targetId: String(uRec._id),
      targetLabel: String(uRec.email || id),
      description: `Updated user ${uRec.email || id}${diffSummary ? ` · ${diffSummary}` : ""}`,
      severity: "WARNING",
      metadata: { changes, ...update },
    });
    return NextResponse.json(updated);
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update user." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const session = await auth();
    const me = getSessionUser(session);
    if (me.role !== "SUPER_ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await connectDB();
    const { searchParams } = new URL(req.url);
    const id = String(searchParams.get("id") || "").trim();
    if (!id) return NextResponse.json({ error: "User ID is required." }, { status: 400 });

    if (me.id && me.id === id) {
      return NextResponse.json(
        { error: "You cannot delete your currently signed-in account." },
        { status: 400 }
      );
    }

    const deleted = await User.findByIdAndDelete(id).lean<{
      _id: unknown;
      name?: string;
      email?: string;
      role?: string;
    } | null>();
    if (deleted) {
      await recordAuditLog({
        session,
        req,
        action: "DELETE",
        module: "USERS",
        targetId: String(deleted._id),
        targetLabel: deleted.email || id,
        description: `Deleted portal user ${deleted.name || ""} (${deleted.email || id}, role ${deleted.role || "unknown"})`,
        severity: "CRITICAL",
      });
    }
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete user." },
      { status: 500 }
    );
  }
}
