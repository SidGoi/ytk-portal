import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { connectDB } from "@/lib/db";
import User from "@/models/User";
import MasterItem from "@/models/MasterItem";

export async function GET() {
  try {
    await connectDB();

    if (!process.env.MASTER_ADMIN_EMAIL || !process.env.MASTER_ADMIN_PASSWORD) {
      return NextResponse.json(
        { success: false, error: "Missing MASTER_ADMIN_EMAIL or MASTER_ADMIN_PASSWORD in .env.local" },
        { status: 500 }
      );
    }

    const existingSuperAdmin = await User.findOne({ role: "SUPER_ADMIN" });
    if (!existingSuperAdmin) {
      const passwordHash = await bcrypt.hash(process.env.MASTER_ADMIN_PASSWORD, 12);
      await User.create({
        name: "YTK Master Super Admin",
        email: process.env.MASTER_ADMIN_EMAIL,
        passwordHash,
        role: "SUPER_ADMIN",
      });
    }

    const defaultMasters = [
      { category: "TALIM_BATCH", name: "2026-Second" },
      { category: "EXAM_TYPE", name: "Annual Test" },
      { category: "EXAM_TYPE", name: "Revision Test" },
      { category: "EXAM_TYPE", name: "Subject-wise Test" },
      { category: "BLOOD_GROUP", name: "A+" },
      { category: "BLOOD_GROUP", name: "B+" },
      { category: "BLOOD_GROUP", name: "O+" },
      { category: "BLOOD_GROUP", name: "AB+" },
      { category: "LANGUAGE", name: "Gujarati" },
      { category: "LANGUAGE", name: "Hindi" },
      { category: "LANGUAGE", name: "English" },
    ];

    for (const item of defaultMasters) {
      await MasterItem.updateOne(
        { category: item.category, name: item.name },
        { $setOnInsert: item },
        { upsert: true }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Master Admin & Initial Masters Seeded Successfully",
      adminEmail: process.env.MASTER_ADMIN_EMAIL,
    });
  } catch (error: any) {
    console.error("Seed Error:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Unknown server error" },
      { status: 500 }
    );
  }
}