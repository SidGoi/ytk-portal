import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { auth } from "@/lib/auth";
import {
  computeFieldChanges,
  formatFieldChangesSummary,
  recordAuditLog,
} from "@/lib/auditLogger";
import {
  countViewableModules,
  hasModulePermission,
  isProtectedPermanentUser,
  resolveEffectivePermissions,
  sanitizePermissions,
} from "@/lib/permissions";
import User from "@/models/User";

const ALLOWED_ROLES = new Set(["SUPER_ADMIN", "ADMIN", "OPERATOR"]);

function getSessionUser(session: unknown): {
  id?: string;
  role?: string;
  isPermanent?: boolean;
  permissions?: unknown;
} {
  if (!session || typeof session !== "object") return {};
  const user = (
    session as {
      user?: {
        id?: string;
        role?: string;
        isPermanent?: boolean;
        permissions?: unknown;
      };
    }
  ).user;
  return user || {};
}

function serializeUserRow(u: Record<string, unknown>) {
  const permanent = isProtectedPermanentUser(u, process.env.MASTER_ADMIN_EMAIL);
  return {
    _id: String(u._id),
    name: String(u.name || ""),
    email: String(u.email || ""),
    role: String(u.role || "ADMIN"),
    isActive: u.isActive !== false,
    isPermanent: permanent,
    permissions: resolveEffectivePermissions(
      String(u.role || "ADMIN"),
      u.permissions,
      permanent
    ),
    createdAt: u.createdAt,
  };
}

export async function GET() {
  const session = await auth();
  const me = getSessionUser(session);
  if (!hasModulePermission(me, "users", "view")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  await connectDB();
  const users = await User.find()
    .select("-passwordHash")
    .sort({ createdAt: -1 })
    .lean<Array<Record<string, unknown>>>();

  // Keep permanent Super Admin pinned first cleanly
  const serialized = users
    .map(serializeUserRow)
    .sort((a, b) => Number(b.isPermanent) - Number(a.isPermanent));
  return NextResponse.json(serialized);
}

export async function POST(req: Request) {
  try {
    const session = await auth();
    const me = getSessionUser(session);
    if (!hasModulePermission(me, "users", "edit")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await connectDB();
    const body = (await req.json()) as Record<string, unknown>;
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const rawRole = String(body.role || "ADMIN").trim().toUpperCase();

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
    if (!ALLOWED_ROLES.has(rawRole)) {
      return NextResponse.json({ error: "Invalid role." }, { status: 400 });
    }
    const role = rawRole as "SUPER_ADMIN" | "ADMIN" | "OPERATOR";

    const exists = await User.findOne({ email }).lean();
    if (exists) {
      return NextResponse.json({ error: "Email address is already registered." }, { status: 400 });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const permissions = sanitizePermissions(role, body.permissions);

    if (countViewableModules(permissions, role, false) === 0) {
      return NextResponse.json(
        {
          error:
            "Please grant access to at least 1 feature module. Cannot create a user with 0 access.",
        },
        { status: 400 }
      );
    }

    const created = await User.create({
      name,
      email,
      passwordHash,
      role,
      isActive: body.isActive !== false,
      isPermanent: false,
      permissions,
    });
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
    return NextResponse.json(serializeUserRow(created.toObject()), { status: 201 });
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
    if (!hasModulePermission(me, "users", "edit")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await connectDB();
    const body = (await req.json()) as Record<string, unknown>;
    const id = String(body.id || "").trim();
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Valid User ID is required." }, { status: 400 });
    }

    const existing = await User.findById(id)
      .select("-passwordHash")
      .lean<Record<string, unknown> | null>();
    if (!existing) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    const targetIsPermanent = isProtectedPermanentUser(
      existing,
      process.env.MASTER_ADMIN_EMAIL
    );
    if (targetIsPermanent) {
      if (
        body.isActive === false ||
        (body.role !== undefined && String(body.role).toUpperCase() !== "SUPER_ADMIN") ||
        body.permissions !== undefined
      ) {
        return NextResponse.json(
          { error: "YTK Master Super Admin is a permanent protected account." },
          { status: 403 }
        );
      }
    }

    if (me.id && me.id === id && (body.role !== undefined || body.isActive !== undefined)) {
      return NextResponse.json(
        { error: "You cannot modify your own role or active status here." },
        { status: 400 }
      );
    }

    const update: Record<string, unknown> = {};
    if (body.name !== undefined) {
      const nextName = String(body.name).trim();
      if (nextName.length < 2) {
        return NextResponse.json({ error: "Name must be at least 2 characters." }, { status: 400 });
      }
      update.name = nextName;
    }
    if (body.email !== undefined) {
      const nextEmail = String(body.email).trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
        return NextResponse.json({ error: "Valid email address is required." }, { status: 400 });
      }
      if (nextEmail !== String(existing.email || "").toLowerCase()) {
        const dup = await User.findOne({ email: nextEmail, _id: { $ne: id } }).lean();
        if (dup) {
          return NextResponse.json({ error: "Email address is already in use." }, { status: 400 });
        }
        update.email = nextEmail;
      }
    }
    if (typeof body.password === "string" && body.password.length > 0) {
      if (body.password.length < 8) {
        return NextResponse.json(
          { error: "New password must be at least 8 characters." },
          { status: 400 }
        );
      }
      update.passwordHash = await bcrypt.hash(body.password, 10);
    }

    const effectiveNextRole =
      body.role !== undefined
        ? String(body.role).trim().toUpperCase()
        : String(existing.role || "ADMIN");
    if (body.role !== undefined) {
      if (!ALLOWED_ROLES.has(effectiveNextRole)) {
        return NextResponse.json({ error: "Invalid role." }, { status: 400 });
      }
      update.role = effectiveNextRole;
    }
    if (body.isActive !== undefined) {
      update.isActive = Boolean(body.isActive);
    }
    if (body.permissions !== undefined && !targetIsPermanent) {
      const nextPerms = sanitizePermissions(effectiveNextRole, body.permissions);
      if (countViewableModules(nextPerms, effectiveNextRole, false) === 0) {
        return NextResponse.json(
          {
            error:
              "A user must retain access to at least 1 feature module.",
          },
          { status: 400 }
        );
      }
      update.permissions = nextPerms;
    }

    const changes = computeFieldChanges(existing, {
      ...update,
      ...(update.passwordHash ? { passwordHash: "[UPDATED]" } : {}),
    });
    const updated = await User.findByIdAndUpdate(id, { $set: update }, { new: true })
      .select("-passwordHash")
      .lean<Record<string, unknown> | null>();
    if (!updated) return NextResponse.json({ error: "User not found." }, { status: 404 });

    const diffSummary = formatFieldChangesSummary(changes);
    await recordAuditLog({
      session,
      req,
      action: "UPDATE",
      module: "USERS",
      targetId: String(updated._id),
      targetLabel: String(updated.email || id),
      description: `Updated user ${updated.email || id}${diffSummary ? ` · ${diffSummary}` : ""}`,
      severity: "WARNING",
      metadata: { changes },
    });
    return NextResponse.json(serializeUserRow(updated));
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
    if (!hasModulePermission(me, "users", "delete")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await connectDB();
    const { searchParams } = new URL(req.url);
    const id = String(searchParams.get("id") || "").trim();
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Valid User ID is required." }, { status: 400 });
    }

    if (me.id && me.id === id) {
      return NextResponse.json(
        { error: "You cannot delete your currently signed-in account." },
        { status: 400 }
      );
    }

    const target = await User.findById(id)
      .select("name email role isPermanent")
      .lean<Record<string, unknown> | null>();
    if (!target) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    if (isProtectedPermanentUser(target, process.env.MASTER_ADMIN_EMAIL)) {
      return NextResponse.json(
        { error: "YTK Master Super Admin is a permanent account and cannot be deleted." },
        { status: 403 }
      );
    }

    await User.findByIdAndDelete(id);
    await recordAuditLog({
      session,
      req,
      action: "DELETE",
      module: "USERS",
      targetId: String(target._id),
      targetLabel: String(target.email || id),
      description: `Deleted portal user ${target.name || ""} (${target.email || id}, role ${target.role || "unknown"})`,
      severity: "CRITICAL",
    });
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete user." },
      { status: 500 }
    );
  }
}
