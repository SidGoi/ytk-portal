import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { connectDB } from "./db";
import User from "@/models/User";
import { authConfig } from "./auth.config";

export const { handlers, signIn, signOut, auth } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const email = String(credentials?.email || "").trim().toLowerCase();
        const password = String(credentials?.password || "");

        if (!email || !password) return null;

        await connectDB();

        // Fast indexed lowercase lookup; fallback to regex only for legacy mixed-case docs
        let user: any = await User.findOne({
          email,
          isActive: { $ne: false },
        })
          .select("name email role passwordHash")
          .lean();

        if (!user) {
          const escapedEmail = email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
          user = await User.findOne({
            email: { $regex: new RegExp(`^${escapedEmail}$`, "i") },
            isActive: { $ne: false },
          })
            .select("name email role passwordHash")
            .lean();
        }

        if (!user || !user.passwordHash) return null;

        const isValid = await bcrypt.compare(password, user.passwordHash);
        if (!isValid) return null;

        return {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          role: user.role,
        };
      },
    }),
  ],
});