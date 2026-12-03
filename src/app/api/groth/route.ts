import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { hasModulePermission } from "@/lib/permissions";
import { recordAuditLog } from "@/lib/auditLogger";
import Sevak from "@/models/Sevak";
import SevakGrowth, {
  GROWTH_CATEGORIES,
  GROWTH_LEVELS,
  type GrowthCategory,
  type GrowthLevel,
} from "@/models/SevakGrowth";

interface PopulatedSevak {
  _id: unknown;
  ytkId?: string;
  rollNumber?: number;
  talimBatch?: string;
  isPermanentlyInactive?: boolean;
  personal?: {
    firstName?: string;
    middleName?: string;
    lastName?: string;
    latestPhotoUrl?: string;
    sevakPhotoUrl?: string;
  };
  addresses?: {
    current?: {
      cityVillage?: string | { name?: string };
    };
  };
}

function getCityName(city?: string | { name?: string }): string {
  if (!city) return "";
  if (typeof city === "string") return city.trim();
  return String(city.name || "").trim();
}

function formatFullName(p?: PopulatedSevak["personal"]): string {
  return [p?.firstName, p?.middleName, p?.lastName].filter(Boolean).join(" ").trim();
}

function normalizeTags(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return Array.from(
      new Set(raw.map((t) => String(t || "").trim()).filter(Boolean))
    ).slice(0, 12);
  }
  if (typeof raw === "string") {
    return Array.from(
      new Set(
        raw
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean)
      )
    ).slice(0, 12);
  }
  return [];
}

export async function GET(req: Request) {
  try {
    const [session] = await Promise.all([auth(), connectDB()]);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const actor = session.user as {
      role?: string;
      isPermanent?: boolean;
      permissions?: unknown;
    };
    if (!hasModulePermission(actor, "groth", "view")) {
      return NextResponse.json({ error: "Permission denied" }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const batch = (searchParams.get("batch") || "").trim().toUpperCase();
    const sevakId = (searchParams.get("sevakId") || "").trim();
    const category = (searchParams.get("category") || "").trim();
    const level = (searchParams.get("level") || "").trim();
    const search = (searchParams.get("search") || "").trim().toLowerCase();

    const baseFilter: Record<string, unknown> = {};
    if (batch) baseFilter.talimBatch = batch;
    if (sevakId) {
      if (!mongoose.Types.ObjectId.isValid(sevakId)) {
        return NextResponse.json({ error: "Invalid Sevak ID" }, { status: 400 });
      }
      baseFilter.sevakId = new mongoose.Types.ObjectId(sevakId);
    }

    const entryFilter: Record<string, unknown> = { ...baseFilter };
    if (category && (GROWTH_CATEGORIES as readonly string[]).includes(category)) {
      entryFilter.category = category;
    }
    if (level && (GROWTH_LEVELS as readonly string[]).includes(level)) {
      entryFilter.level = level;
    }

    const [rawEntries, catCountsAgg, evaluatedSevakIds] = await Promise.all([
      SevakGrowth.find(entryFilter)
        .populate(
          "sevakId",
          "ytkId rollNumber talimBatch isPermanentlyInactive personal.firstName personal.middleName personal.lastName personal.latestPhotoUrl personal.sevakPhotoUrl addresses.current.cityVillage"
        )
        .sort({ eventDate: -1, createdAt: -1 })
        .lean(),
      SevakGrowth.aggregate<{ _id: string; count: number }>([
        { $match: baseFilter },
        { $group: { _id: "$category", count: { $sum: 1 } } },
      ]),
      SevakGrowth.distinct("sevakId", baseFilter),
    ]);

    const byCategory: Record<GrowthCategory, number> = {
      Prasang: 0,
      Gun: 0,
      Skill: 0,
      "Vishesh Seva": 0,
    };
    let totalEntriesInScope = 0;
    for (const c of catCountsAgg) {
      if ((GROWTH_CATEGORIES as readonly string[]).includes(c._id)) {
        byCategory[c._id as GrowthCategory] = c.count;
      }
      totalEntriesInScope += c.count;
    }

    const mapped = (rawEntries as unknown as Array<{
      _id: unknown;
      sevakId?: PopulatedSevak | null;
      talimBatch?: string;
      category: GrowthCategory;
      title: string;
      description: string;
      level?: GrowthLevel;
      eventDate?: Date;
      tags?: string[];
      recordedById?: string;
      recordedByName?: string;
      recordedByEmail?: string;
      createdAt?: Date;
      updatedAt?: Date;
    }>).map((entry) => {
      const sv = entry.sevakId;
      const fullName = sv ? formatFullName(sv.personal) : "Sevak";
      const city = sv ? getCityName(sv.addresses?.current?.cityVillage) : "";
      const photoUrl =
        sv?.personal?.latestPhotoUrl || sv?.personal?.sevakPhotoUrl || "";

      return {
        _id: String(entry._id),
        sevakId: sv ? String(sv._id) : "",
        sevakName: fullName || sv?.ytkId || "Unnamed Sevak",
        sevakYtkId: sv?.ytkId || "",
        sevakRollNumber: typeof sv?.rollNumber === "number" ? sv.rollNumber : null,
        sevakCity: city,
        sevakPhotoUrl: photoUrl,
        sevakInactive: Boolean(sv?.isPermanentlyInactive),
        talimBatch: entry.talimBatch || sv?.talimBatch || "",
        category: entry.category,
        title: entry.title,
        description: entry.description,
        level: entry.level || "Notable",
        eventDate: entry.eventDate
          ? new Date(entry.eventDate).toISOString().slice(0, 10)
          : "",
        tags: Array.isArray(entry.tags) ? entry.tags : [],
        recordedByName: entry.recordedByName || "",
        createdAt: entry.createdAt ? new Date(entry.createdAt).toISOString() : "",
      };
    });

    const filtered = search
      ? mapped.filter((item) => {
          return (
            item.title.toLowerCase().includes(search) ||
            item.description.toLowerCase().includes(search) ||
            item.sevakName.toLowerCase().includes(search) ||
            item.sevakYtkId.toLowerCase().includes(search) ||
            String(item.sevakRollNumber ?? "").includes(search) ||
            item.recordedByName.toLowerCase().includes(search) ||
            item.tags.some((t) => t.toLowerCase().includes(search))
          );
        })
      : mapped;

    return NextResponse.json({
      entries: filtered,
      total: filtered.length,
      summary: {
        totalEntries: totalEntriesInScope,
        evaluatedSevaksCount: evaluatedSevakIds.length,
        byCategory,
      },
    });
  } catch (err) {
    console.error("GET /api/groth error:", err);
    return NextResponse.json(
      { error: "Failed to load Groth evaluation records." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const [session] = await Promise.all([auth(), connectDB()]);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const actor = session.user as {
      id?: string;
      name?: string | null;
      email?: string | null;
      role?: string;
      isPermanent?: boolean;
      permissions?: unknown;
    };
    if (!hasModulePermission(actor, "groth", "edit")) {
      return NextResponse.json({ error: "Permission denied" }, { status: 403 });
    }

    const body = (await req.json()) as {
      sevakId?: unknown;
      category?: unknown;
      title?: unknown;
      description?: unknown;
      level?: unknown;
      eventDate?: unknown;
      tags?: unknown;
    };

    const sevakId = String(body.sevakId || "").trim();
    const category = String(body.category || "").trim() as GrowthCategory;
    const title = String(body.title || "").trim();
    const description = String(body.description || "").trim();
    const levelRaw = String(body.level || "Notable").trim();
    const level: GrowthLevel = (GROWTH_LEVELS as readonly string[]).includes(levelRaw)
      ? (levelRaw as GrowthLevel)
      : "Notable";
    const eventDateRaw = String(body.eventDate || "").trim();
    const tags = normalizeTags(body.tags);

    if (!sevakId || !mongoose.Types.ObjectId.isValid(sevakId)) {
      return NextResponse.json({ error: "Please select a valid Sevak." }, { status: 400 });
    }
    if (!(GROWTH_CATEGORIES as readonly string[]).includes(category)) {
      return NextResponse.json(
        { error: "Category must be Prasang, Gun, Skill, or Vishesh Seva." },
        { status: 400 }
      );
    }
    if (!title || title.length < 2) {
      return NextResponse.json(
        { error: "Please enter a brief title (at least 2 characters)." },
        { status: 400 }
      );
    }
    if (!description || description.length < 4) {
      return NextResponse.json(
        { error: "Please enter details / story / evaluation notes." },
        { status: 400 }
      );
    }

    const sevak = await Sevak.findById(sevakId)
      .select("ytkId rollNumber talimBatch personal.firstName personal.lastName")
      .lean<{
        _id: unknown;
        ytkId?: string;
        rollNumber?: number;
        talimBatch?: string;
        personal?: { firstName?: string; lastName?: string };
      } | null>();

    if (!sevak) {
      return NextResponse.json({ error: "Selected Sevak not found." }, { status: 404 });
    }

    const parsedDate = eventDateRaw ? new Date(`${eventDateRaw}T00:00:00.000Z`) : new Date();
    const eventDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;

    const created = await SevakGrowth.create({
      sevakId: new mongoose.Types.ObjectId(sevakId),
      talimBatch: String(sevak.talimBatch || "").trim().toUpperCase() || "GENERAL",
      category,
      title,
      description,
      level,
      eventDate,
      tags,
      recordedById: String(actor.id || ""),
      recordedByName: String(actor.name || actor.email || "Portal User"),
      recordedByEmail: String(actor.email || ""),
    });

    const sName = [sevak.personal?.firstName, sevak.personal?.lastName]
      .filter(Boolean)
      .join(" ");
    await recordAuditLog({
      session,
      req,
      action: "CREATE",
      module: "GROTH",
      targetId: String(created._id),
      targetLabel: `${sevak.ytkId || ""} ${sName ? `(${sName})` : ""} · ${category}`.trim(),
      talimBatch: sevak.talimBatch,
      description: `Added Groth [${category}] for ${sName || sevak.ytkId || sevakId}: "${title}"`,
      metadata: { sevakId, category, level },
    });

    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    console.error("POST /api/groth error:", err);
    return NextResponse.json(
      { error: "Failed to save Groth entry." },
      { status: 500 }
    );
  }
}
