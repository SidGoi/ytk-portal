import type { NextAuthConfig } from "next-auth";
import type { UserPermissionsMap } from "./permissions";
import { STAFF_SESSION_MAX_AGE_SEC } from "./sessionTimeout";

export const authConfig: NextAuthConfig = {
  trustHost: true,
  session: {
    strategy: "jwt",
    // Keep base cookie persistent for staff task alerts; Super Admin strict expiry is enforced per-role
    maxAge: STAFF_SESSION_MAX_AGE_SEC,
    updateAge: 60 * 60,
  },
  pages: { signIn: "/login" },
  providers: [], // Providers using Mongoose/bcrypt stay in src/lib/auth.ts
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        const u = user as {
          role?: string;
          isPermanent?: boolean;
          permissions?: UserPermissionsMap;
        };
        token.role = u.role;
        token.isPermanent = Boolean(u.isPermanent);
        token.permissions = u.permissions;
        token.loginAt = Date.now();
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        const u = session.user as {
          id?: string;
          role?: string;
          isPermanent?: boolean;
          permissions?: UserPermissionsMap;
        };
        u.id = token.sub;
        u.role = typeof token.role === "string" ? token.role : undefined;
        u.isPermanent = Boolean(token.isPermanent);
        u.permissions = token.permissions as UserPermissionsMap | undefined;
      }
      (session as { loginAt?: number }).loginAt =
        typeof token.loginAt === "number" ? token.loginAt : undefined;
      return session;
    },
  },
};
