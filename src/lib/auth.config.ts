import type { NextAuthConfig } from "next-auth";

export const authConfig: NextAuthConfig = {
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
        token.role = (user as { role?: string }).role;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        const u = session.user as { id?: string; role?: string };
        u.id = token.sub;
        u.role = typeof token.role === "string" ? token.role : undefined;
      }
      return session;
    },
  },
};
