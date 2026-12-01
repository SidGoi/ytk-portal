import { NextResponse } from "next/server";
import { connection } from "next/server";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { auth } from "@/lib/auth";
import User from "@/models/User";
import MasterItem, { type IMasterValue } from "@/models/MasterItem";
import { categoryFilter } from "@/lib/masterRegistry";
import {
  ensureBatchesSyncedToMasters,
  ensureMasterCollectionConsolidated,
} from "@/lib/batchSync";

export async function GET() {
  await connection();
  try {
    await connectDB();

    if (!process.env.MASTER_ADMIN_EMAIL || !process.env.MASTER_ADMIN_PASSWORD) {
      return NextResponse.json(
        { success: false, error: "Missing MASTER_ADMIN_EMAIL or MASTER_ADMIN_PASSWORD in .env.local" },
        { status: 500 }
      );
    }

    const existingSuperAdmin = await User.findOne({ role: "SUPER_ADMIN" });
    if (existingSuperAdmin) {
      const session = await auth();
      const role = (session?.user as { role?: string } | undefined)?.role;
      if (role !== "SUPER_ADMIN") {
        return NextResponse.json(
          { error: "Forbidden: Super Admin session required after initial setup." },
          { status: 403 }
        );
      }
    } else {
      const passwordHash = await bcrypt.hash(process.env.MASTER_ADMIN_PASSWORD, 10);
      await User.create({
        name: "YTK Master Super Admin",
        email: process.env.MASTER_ADMIN_EMAIL,
        passwordHash,
        role: "SUPER_ADMIN",
        isPermanent: true,
      });
    }

    await ensureMasterCollectionConsolidated();

    const groupedDefaults: Record<string, string[]> = {
      TALIM_BATCH: ["2027F"],
      BLOOD_GROUP: ["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"],
      GENDER: ["Male", "Female"],
      MARITAL_STATUS: ["Single", "Married"],
      LANGUAGE: ["Gujarati", "Hindi", "English"],
      PREFERRED_LANGUAGE: ["Gujarati", "Hindi", "English"],
      EXAM_TYPE: ["Annual Test", "Revision Test", "Subject-wise Test"],
      FLOOR: ["Ground Floor", "First Floor", "Second Floor"],
      SIDE_WING: ["Left Wing", "Right Wing"],
      SLEEPING_TYPE: ["Bed", "Bedding"],
    };

    for (const [catKey, names] of Object.entries(groupedDefaults)) {
      let catDoc = await MasterItem.findOne(categoryFilter(catKey));
      if (!catDoc) {
        catDoc = new MasterItem({
          categoryKey: catKey,
          category: catKey,
          items: [],
        });
      }
      const existingNorms = new Set(
        (catDoc.items || []).map((it: IMasterValue) =>
          (it.normalizedName || it.name || "").trim().toLowerCase()
        )
      );
      let changed = false;
      for (const name of names) {
        if (!existingNorms.has(name.toLowerCase())) {
          catDoc.items.push({
            _id: new mongoose.Types.ObjectId(),
            name,
            normalizedName: name.toLowerCase(),
            code: "",
            parentId: null,
            metadata: {},
            isActive: true,
            sortOrder: 0,
            createdBy: "seed",
            updatedBy: "seed",
          });
          changed = true;
        }
      }
      if (changed || catDoc.isNew) {
        await catDoc.save();
      }
    }

    await ensureBatchesSyncedToMasters();

    return NextResponse.json({
      success: true,
      message: "Master Admin & Initial Masters Seeded Successfully",
      adminEmail: process.env.MASTER_ADMIN_EMAIL,
    });
  } catch (error: unknown) {
    console.error("Seed Error:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Unknown server error",
      },
      { status: 500 }
    );
  }
}