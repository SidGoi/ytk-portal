import type { NextAuthConfig } from "next-auth";
import type { UserPermissionsMap } from "./permissions";

export const authConfig: NextAuthConfig = {
  trustHost: true,
  session: {
    strategy: "jwt",
    maxAge: 12 * 60 * 60, // 12 hours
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
      return session;
    },
  },
};
