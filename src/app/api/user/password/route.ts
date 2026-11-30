import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { connectDB } from "@/lib/db";
import { auth } from "@/lib/auth";
import { recordAuditLog } from "@/lib/auditLogger";
import User from "@/models/User";

export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectDB();
    const body = (await req.json()) as {
      currentPassword?: string;
      newPassword?: string;
    };
    const currentPassword = String(body.currentPassword || "");
    const newPassword = String(body.newPassword || "");

    if (!currentPassword || !newPassword) {
      return NextResponse.json(
        { error: "Current password and new password are required." },
        { status: 400 }
      );
    }
    if (newPassword.length < 8) {
      return NextResponse.json(
        { error: "New password must be at least 8 characters." },
        { status: 400 }
      );
    }

    const user = await User.findOne({
      email: String(session.user.email).toLowerCase(),
    });
    if (!user || !user.passwordHash) {
      return NextResponse.json({ error: "User account not found." }, { status: 404 });
    }

    const matches = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!matches) {
      await recordAuditLog({
        session,
        req,
        action: "SECURITY",
        module: "AUTH",
        targetId: String(user._id),
        targetLabel: user.email,
        description: `Failed password change attempt (wrong current password) for ${user.email}`,
        status: "FAILED",
        severity: "WARNING",
      });
      return NextResponse.json(
        { error: "Current password is incorrect." },
        { status: 400 }
      );
    }

    user.passwordHash = await bcrypt.hash(newPassword, 12);
    await user.save();

    await recordAuditLog({
      session,
      req,
      action: "SECURITY",
      module: "AUTH",
      targetId: String(user._id),
      targetLabel: user.email,
      description: `User changed account password (${user.email})`,
      severity: "WARNING",
    });

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update password." },
      { status: 500 }
    );
  }
}
