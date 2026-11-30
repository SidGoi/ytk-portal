import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { connectDB } from "./db";
import User from "@/models/User";
import { authConfig } from "./auth.config";
import { recordAuditLog } from "./auditLogger";
import {
  isProtectedPermanentUser,
  resolveEffectivePermissions,
} from "./permissions";

export const { handlers, signIn, signOut, auth } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials, req) {
        const email = String(credentials?.email || "").trim().toLowerCase();
        const password = String(credentials?.password || "");

        if (!email || !password) return null;

        await connectDB();

        // Fast indexed lowercase lookup; fallback to regex only for legacy mixed-case docs
        let user: {
          _id: { toString(): string };
          name: string;
          email: string;
          role: string;
          passwordHash: string;
          isActive?: boolean;
          isPermanent?: boolean;
          permissions?: unknown;
        } | null = await User.findOne({
          email,
          isActive: { $ne: false },
        })
          .select("name email role passwordHash isActive isPermanent permissions")
          .lean();

        if (!user) {
          const escapedEmail = email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
          user = await User.findOne({
            email: { $regex: new RegExp(`^${escapedEmail}$`, "i") },
            isActive: { $ne: false },
          })
            .select("name email role passwordHash isActive isPermanent permissions")
            .lean();
        }

        if (!user || !user.passwordHash) {
          void recordAuditLog({
            req,
            actorName: email,
            actorEmail: email,
            actorRole: "UNKNOWN",
            action: "LOGIN_FAILED",
            module: "AUTH",
            status: "FAILED",
            severity: "WARNING",
            targetLabel: email,
            description: `Failed login attempt for unknown or disabled account "${email}"`,
          });
          return null;
        }

        const isValid = await bcrypt.compare(password, user.passwordHash);
        if (!isValid) {
          void recordAuditLog({
            req,
            actorId: user._id.toString(),
            actorName: user.name,
            actorEmail: user.email,
            actorRole: user.role,
            action: "LOGIN_FAILED",
            module: "AUTH",
            status: "FAILED",
            severity: "WARNING",
            targetId: user._id.toString(),
            targetLabel: user.email,
            description: `Invalid password entered for "${user.email}"`,
          });
          return null;
        }

        void recordAuditLog({
          req,
          actorId: user._id.toString(),
          actorName: user.name,
          actorEmail: user.email,
          actorRole: user.role,
          action: "LOGIN",
          module: "AUTH",
          status: "SUCCESS",
          severity: "INFO",
          targetId: user._id.toString(),
          targetLabel: `${user.name} (${user.role})`,
          description: `User signed in to Yuva Talim Kendra Portal`,
        });

        const permanent = isProtectedPermanentUser(
          user,
          process.env.MASTER_ADMIN_EMAIL
        );
        const effectivePermissions = resolveEffectivePermissions(
          user.role,
          user.permissions,
          permanent
        );

        return {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          role: user.role,
          isPermanent: permanent,
          permissions: effectivePermissions,
        };
      },
    }),
  ],
  events: {
    async signOut(message) {
      const token =
        message && "token" in message
          ? (message.token as {
              sub?: string;
              name?: string;
              email?: string;
              role?: string;
            } | null)
          : null;
      if (!token) return;
      await recordAuditLog({
        actorId: String(token.sub || ""),
        actorName: String(token.name || token.email || "User"),
        actorEmail: String(token.email || ""),
        actorRole: String(token.role || "ADMIN"),
        action: "LOGOUT",
        module: "AUTH",
        status: "SUCCESS",
        severity: "INFO",
        targetId: String(token.sub || ""),
        targetLabel: String(token.email || token.name || ""),
        description: `User signed out of Yuva Talim Kendra Portal`,
      });
    },
  },
});