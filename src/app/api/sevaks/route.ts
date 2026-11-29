import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { auth } from "@/lib/auth";
import Sevak from "@/models/Sevak";
import MasterItem from "@/models/MasterItem";

type MongoCondition = Record<string, unknown>;

interface MasterDoc {
  _id: unknown;
  category: string;
  name: string;
}

interface FacetItem {
  value: string;
  label: string;
  count: number;
  extra?: string;
}

interface SevakFacetDoc {
  rollNumber?: number;
  status?: string;
  personal?: {
    firstName?: string;
    bloodGroup?: unknown;
    caste?: unknown;
    category?: unknown;
    maritalStatus?: string;
  };
  addresses?: {
    current?: {
      cityVillage?: string;
      cityArea?: string;
      district?: string;
      taluka?: string;
    };
    talimKshetra?: unknown;
  };
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parseRollFilter(
  rollRaw: string,
  rollFromRaw: string,
  rollToRaw: string
): MongoCondition | null {
  const fromNum = rollFromRaw !== "" ? Number(rollFromRaw) : NaN;
  const toNum = rollToRaw !== "" ? Number(rollToRaw) : NaN;

  if (!Number.isNaN(fromNum) || !Number.isNaN(toNum)) {
    const hasFrom = !Number.isNaN(fromNum) && Number.isInteger(fromNum);
    const hasTo = !Number.isNaN(toNum) && Number.isInteger(toNum);
    if (hasFrom && hasTo) {
      return { $gte: Math.min(fromNum, toNum), $lte: Math.max(fromNum, toNum) };
    }
    if (hasFrom) return { $gte: fromNum };
    if (hasTo) return { $lte: toNum };
  }

  const trimmed = rollRaw.trim();
  if (!trimmed) return null;

  const segments = trimmed
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (segments.length === 0) return null;

  const conditions: MongoCondition[] = [];
  for (const seg of segments) {
    const rangeMatch = seg.match(/^(\d+)\s*(?:-|–|\.\.|to)\s*(\d+)$/i);
    if (rangeMatch) {
      const a = Number(rangeMatch[1]);
      const b = Number(rangeMatch[2]);
      conditions.push({ rollNumber: { $gte: Math.min(a, b), $lte: Math.max(a, b) } });
      continue;
    }
    if (/^\d+$/.test(seg)) {
      conditions.push({ rollNumber: Number(seg) });
      continue;
    }
    return { rollNumber: -1 };
  }

  if (conditions.length === 1) return conditions[0];
  return { $or: conditions };
}

function extractMixedIdAndName(val: unknown): { id: string; name: string } {
  if (!val) return { id: "", name: "" };
  if (typeof val === "object") {
    const record = val as { _id?: unknown; name?: unknown };
    return {
      id: record._id ? String(record._id).trim() : "",
      name: record.name ? String(record.name).trim() : "",
    };
  }
  const str = String(val).trim();
  return { id: str, name: str };
}

function buildMixedMasterCondition(
  fieldPath: string,
  filterVal: string,
  masterDocs: MasterDoc[]
): MongoCondition {
  const trimmed = filterVal.trim();
  const candidates = new Set<string>([trimmed]);
  const objectIds: mongoose.Types.ObjectId[] = [];

  for (const m of masterDocs) {
    const idStr = String(m._id);
    const nameStr = String(m.name || "").trim();
    if (idStr === trimmed || nameStr.toLowerCase() === trimmed.toLowerCase()) {
      candidates.add(idStr);
      if (nameStr) candidates.add(nameStr);
    }
  }

  for (const c of candidates) {
    if (mongoose.Types.ObjectId.isValid(c)) {
      objectIds.push(new mongoose.Types.ObjectId(c));
    }
  }

  const orClauses: MongoCondition[] = [];
  for (const c of candidates) {
    orClauses.push({ [fieldPath]: c });
    orClauses.push({ [fieldPath]: { $regex: `^${escapeRegex(c)}$`, $options: "i" } });
    orClauses.push({ [`${fieldPath}._id`]: c });
    orClauses.push({ [`${fieldPath}.name`]: { $regex: `^${escapeRegex(c)}$`, $options: "i" } });
  }
  for (const oid of objectIds) {
    orClauses.push({ [fieldPath]: oid });
    orClauses.push({ [`${fieldPath}._id`]: oid });
  }

  return { $or: orClauses };
}

function buildSortSpec(sortParam: string, hasBatch: boolean): Record<string, 1 | -1> {
  switch (sortParam) {
    case "roll_desc":
      return { rollNumber: -1, createdAt: -1 };
    case "name_asc":
      return { "personal.firstName": 1, "personal.lastName": 1, rollNumber: 1 };
    case "name_desc":
      return { "personal.firstName": -1, "personal.lastName": -1, rollNumber: 1 };
    case "city_asc":
      return { "addresses.current.cityVillage": 1, "addresses.current.cityArea": 1, rollNumber: 1 };
    case "newest":
      return { createdAt: -1 };
    case "roll_asc":
      return { rollNumber: 1, createdAt: -1 };
    default:
      return hasBatch ? { rollNumber: 1, createdAt: -1 } : { createdAt: -1 };
  }
}

function addFacetCount(
  map: Map<string, FacetItem>,
  value: string,
  label: string,
  extra?: string
) {
  if (!value || !label) return;
  const existing = map.get(value);
  if (existing) {
    existing.count += 1;
  } else {
    map.set(value, { value, label, count: 1, ...(extra ? { extra } : {}) });
  }
}

async function computeFilterMeta(batch: string, masterItems: MasterDoc[]) {
  const baseFilter = batch ? { talimBatch: batch } : {};
  const docs = (await Sevak.find(baseFilter)
    .select(
      "rollNumber status personal.firstName personal.bloodGroup personal.caste personal.category personal.maritalStatus addresses.current.cityVillage addresses.current.cityArea addresses.current.district addresses.current.taluka addresses.talimKshetra"
    )
    .lean()) as SevakFacetDoc[];

  const masterById: Record<string, Record<string, string>> = {};
  for (const m of masterItems) {
    if (!masterById[m.category]) masterById[m.category] = {};
    masterById[m.category][String(m._id)] = m.name;
  }

  const resolveMixed = (category: string, raw: unknown) => {
    const { id, name } = extractMixedIdAndName(raw);
    if (!id && !name) return { value: "", label: "" };
    const mapped = masterById[category]?.[id];
    if (mapped) return { value: id, label: mapped };
    return { value: id || name, label: name || id };
  };

  const alphabetCounts: Record<string, number> = {};
  const statusCounts: Record<string, number> = {};
  const citiesMap = new Map<string, FacetItem>();
  const areasMap = new Map<string, FacetItem>();
  const districtsMap = new Map<string, FacetItem>();
  const talukasMap = new Map<string, FacetItem>();
  const kshetrasMap = new Map<string, FacetItem>();
  const bloodGroupsMap = new Map<string, FacetItem>();
  const castesMap = new Map<string, FacetItem>();
  const categoriesMap = new Map<string, FacetItem>();
  const maritalMap = new Map<string, FacetItem>();

  let minRoll: number | null = null;
  let maxRoll: number | null = null;

  for (const s of docs) {
    if (typeof s.rollNumber === "number" && !Number.isNaN(s.rollNumber)) {
      minRoll = minRoll === null ? s.rollNumber : Math.min(minRoll, s.rollNumber);
      maxRoll = maxRoll === null ? s.rollNumber : Math.max(maxRoll, s.rollNumber);
    }

    const firstChar = String(s.personal?.firstName || "").trim().charAt(0).toUpperCase();
    if (/^[A-Z]$/.test(firstChar)) {
      alphabetCounts[firstChar] = (alphabetCounts[firstChar] || 0) + 1;
    }

    if (s.status) {
      statusCounts[s.status] = (statusCounts[s.status] || 0) + 1;
    }

    const city = String(s.addresses?.current?.cityVillage || "").trim();
    const area = String(s.addresses?.current?.cityArea || "").trim();
    const district = String(s.addresses?.current?.district || "").trim();
    const taluka = String(s.addresses?.current?.taluka || "").trim();

    if (city) addFacetCount(citiesMap, city, city);
    if (area) addFacetCount(areasMap, area, area, city);
    if (district) addFacetCount(districtsMap, district, district);
    if (taluka) addFacetCount(talukasMap, taluka, taluka);

    const kshetra = resolveMixed("KSHETRA", s.addresses?.talimKshetra);
    addFacetCount(kshetrasMap, kshetra.value, kshetra.label);

    const bg = resolveMixed("BLOOD_GROUP", s.personal?.bloodGroup);
    addFacetCount(bloodGroupsMap, bg.value, bg.label);

    const caste = resolveMixed("CASTE", s.personal?.caste);
    addFacetCount(castesMap, caste.value, caste.label);

    const cat = resolveMixed("CATEGORY", s.personal?.category);
    addFacetCount(categoriesMap, cat.value, cat.label);

    const marital = String(s.personal?.maritalStatus || "").trim();
    if (marital) {
      const label = marital.charAt(0).toUpperCase() + marital.slice(1).toLowerCase();
      addFacetCount(maritalMap, marital, label);
    }
  }

  const sortByLabel = <T extends { label: string }>(arr: T[]) =>
    arr.sort((a, b) => a.label.localeCompare(b.label));

  return {
    totalInBatch: docs.length,
    rollRange: minRoll !== null && maxRoll !== null ? { min: minRoll, max: maxRoll } : null,
    alphabetCounts,
    statusCounts,
    cities: sortByLabel(Array.from(citiesMap.values())),
    cityAreas: sortByLabel(Array.from(areasMap.values())),
    districts: sortByLabel(Array.from(districtsMap.values())),
    talukas: sortByLabel(Array.from(talukasMap.values())),
    kshetras: sortByLabel(Array.from(kshetrasMap.values())),
    bloodGroups: sortByLabel(Array.from(bloodGroupsMap.values())),
    castes: sortByLabel(Array.from(castesMap.values())),
    categories: sortByLabel(Array.from(categoriesMap.values())),
    maritalStatuses: sortByLabel(Array.from(maritalMap.values())),
  };
}

// Recursively remove empty strings "" so optional ObjectId refs don't throw CastError
function stripEmptyStrings(obj: unknown): unknown {
  if (Array.isArray(obj)) {
    return obj.map(stripEmptyStrings);
  }
  if (obj && typeof obj === "object") {
    const cleaned: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(obj as Record<string, unknown>)) {
      if (val === "") continue;
      cleaned[key] = stripEmptyStrings(val);
    }
    return cleaned;
  }
  return obj;
}

export async function GET(req: Request) {
  await connectDB();
  const { searchParams } = new URL(req.url);
  const page = Math.max(1, Number(searchParams.get("page") || 1));
  const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit") || 20)));
  const search = (searchParams.get("search") || "").trim();
  const status = (searchParams.get("status") || "").trim();
  const batch = (searchParams.get("batch") || "").trim();
  const roll = (searchParams.get("roll") || "").trim();
  const rollFrom = (searchParams.get("rollFrom") || "").trim();
  const rollTo = (searchParams.get("rollTo") || "").trim();
  const startsWith = (searchParams.get("startsWith") || "").trim();
  const city = (searchParams.get("city") || "").trim();
  const cityArea = (searchParams.get("cityArea") || "").trim();
  const district = (searchParams.get("district") || "").trim();
  const taluka = (searchParams.get("taluka") || "").trim();
  const kshetra = (searchParams.get("kshetra") || "").trim();
  const bloodGroup = (searchParams.get("bloodGroup") || "").trim();
  const caste = (searchParams.get("caste") || "").trim();
  const category = (searchParams.get("category") || "").trim();
  const maritalStatus = (searchParams.get("maritalStatus") || "").trim();
  const hasGoggles = (searchParams.get("hasGoggles") || "").trim();
  const sort = (searchParams.get("sort") || "").trim();
  const includeMeta = searchParams.get("includeMeta") === "1";

  const andClauses: MongoCondition[] = [];
  if (batch) andClauses.push({ talimBatch: batch });
  if (status) andClauses.push({ status });

  const rollCondition = parseRollFilter(roll, rollFrom, rollTo);
  if (rollCondition) {
    if ("rollNumber" in rollCondition || "$or" in rollCondition) {
      andClauses.push(rollCondition);
    } else {
      andClauses.push({ rollNumber: rollCondition });
    }
  }

  if (/^[A-Za-z]$/.test(startsWith)) {
    andClauses.push({
      "personal.firstName": { $regex: `^${escapeRegex(startsWith)}`, $options: "i" },
    });
  }

  if (city) {
    andClauses.push({
      "addresses.current.cityVillage": { $regex: `^${escapeRegex(city)}$`, $options: "i" },
    });
  }
  if (cityArea) {
    andClauses.push({
      "addresses.current.cityArea": { $regex: `^${escapeRegex(cityArea)}$`, $options: "i" },
    });
  }
  if (district) {
    andClauses.push({
      "addresses.current.district": { $regex: `^${escapeRegex(district)}$`, $options: "i" },
    });
  }
  if (taluka) {
    andClauses.push({
      "addresses.current.taluka": { $regex: `^${escapeRegex(taluka)}$`, $options: "i" },
    });
  }
  if (maritalStatus) {
    andClauses.push({
      "personal.maritalStatus": { $regex: `^${escapeRegex(maritalStatus)}$`, $options: "i" },
    });
  }
  if (hasGoggles === "true") {
    andClauses.push({ "personal.hasGoggles": true });
  } else if (hasGoggles === "false") {
    andClauses.push({ "personal.hasGoggles": { $ne: true } });
  }

  const needMasters = includeMeta || Boolean(kshetra || bloodGroup || caste || category);
  let masterItems: MasterDoc[] = [];
  if (needMasters) {
    const cats = ["KSHETRA", "BLOOD_GROUP", "CASTE", "CATEGORY"];
    const catDocs = (await MasterItem.find({
      $or: [{ categoryKey: { $in: cats } }, { category: { $in: cats } }],
    })
      .select("categoryKey category items")
      .lean()) as unknown as Array<{
      categoryKey?: string;
      category?: string;
      items?: Array<{ _id: unknown; name: string; isActive?: boolean }>;
    }>;

    for (const doc of catDocs) {
      const cat = String(doc.categoryKey || doc.category || "").toUpperCase();
      if (!cat) continue;
      for (const item of doc.items || []) {
        if (item.isActive === false) continue;
        masterItems.push({ _id: item._id, category: cat, name: item.name });
      }
    }
  }

  if (kshetra) {
    andClauses.push(
      buildMixedMasterCondition(
        "addresses.talimKshetra",
        kshetra,
        masterItems.filter((m) => m.category === "KSHETRA")
      )
    );
  }
  if (bloodGroup) {
    andClauses.push(
      buildMixedMasterCondition(
        "personal.bloodGroup",
        bloodGroup,
        masterItems.filter((m) => m.category === "BLOOD_GROUP")
      )
    );
  }
  if (caste) {
    andClauses.push(
      buildMixedMasterCondition(
        "personal.caste",
        caste,
        masterItems.filter((m) => m.category === "CASTE")
      )
    );
  }
  if (category) {
    andClauses.push(
      buildMixedMasterCondition(
        "personal.category",
        category,
        masterItems.filter((m) => m.category === "CATEGORY")
      )
    );
  }

  if (search) {
    const tokens = search.split(/\s+/).filter(Boolean);
    const buildTokenOr = (tok: string) => {
      const rx = { $regex: escapeRegex(tok), $options: "i" };
      const clauses: MongoCondition[] = [
        { ytkId: rx },
        { "personal.firstName": rx },
        { "personal.middleName": rx },
        { "personal.lastName": rx },
        { "contact.primary.mobileNo": rx },
        { "addresses.current.cityVillage": rx },
        { "addresses.current.cityArea": rx },
      ];
      if (/^\d+$/.test(tok)) {
        clauses.push({ rollNumber: Number(tok) });
      }
      return { $or: clauses };
    };
    if (tokens.length === 1) {
      andClauses.push(buildTokenOr(tokens[0]));
    } else if (tokens.length > 1) {
      andClauses.push({ $and: tokens.map(buildTokenOr) });
    }
  }

  const query: MongoCondition =
    andClauses.length === 0 ? {} : andClauses.length === 1 ? andClauses[0] : { $and: andClauses };
  const sortSpec = buildSortSpec(sort, Boolean(batch));

  const [sevaks, total, meta] = await Promise.all([
    Sevak.find(query)
      .sort(sortSpec)
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Sevak.countDocuments(query),
    includeMeta ? computeFilterMeta(batch, masterItems) : Promise.resolve(undefined),
  ]);

  return NextResponse.json({
    sevaks,
    total,
    page,
    totalPages: Math.ceil(total / limit) || 1,
    ...(meta ? { meta } : {}),
  });
}

export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectDB();
    const rawBody = await req.json();
    const body = stripEmptyStrings(rawBody) as Record<string, unknown>;

    const batchCode = String(body.talimBatch || "").trim().toUpperCase();
    if (!batchCode) {
      return NextResponse.json({ error: "Talim Batch is required." }, { status: 400 });
    }

    // Generate sequential YTK ID for this batch: e.g., YTK2026F001
    const prefix = `YTK${batchCode}`;
    const lastSevak = (await Sevak.findOne({ ytkId: { $regex: `^${prefix}` } })
      .sort({ ytkId: -1 })
      .select("ytkId")
      .lean()) as { ytkId?: string } | null;

    let nextSeq = 1;
    if (lastSevak?.ytkId) {
      const numPart = String(lastSevak.ytkId).replace(prefix, "");
      const parsed = parseInt(numPart, 10);
      if (!isNaN(parsed)) nextSeq = parsed + 1;
    }
    const ytkId = `${prefix}${String(nextSeq).padStart(3, "0")}`;

    const created = await Sevak.create({
      ...body,
      talimBatch: batchCode,
      ytkId,
    });

    return NextResponse.json(created, { status: 201 });
  } catch (err: unknown) {
    console.error("POST /api/sevaks error:", err);
    const mongoErr = err as { code?: number; message?: string };
    if (mongoErr?.code === 11000) {
      return NextResponse.json(
        { error: "A Sevak with this Roll Number or YTK ID already exists in this Talim Batch." },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: mongoErr?.message || "Failed to save Sevak registration." },
      { status: 500 }
    );
  }
}
