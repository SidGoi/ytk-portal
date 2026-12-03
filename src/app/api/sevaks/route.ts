import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { auth } from "@/lib/auth";
import { recordAuditLog } from "@/lib/auditLogger";

import Sevak from "@/models/Sevak";
import MasterItem from "@/models/MasterItem";
import { RoomAllocation } from "@/models/RoomAllocation";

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

interface AllocationSummary {
  sevakId: { toString(): string };
  roomId?: { toString(): string };
  roomNumber: string;
  sleepingType: string;
}

interface SevakFacetDoc {
  rollNumber?: number;
  status?: string;
  availabilityStatus?: string;
  isPermanentlyInactive?: boolean;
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
    case "rollDesc":
      return { rollNumber: -1, ytkId: -1, createdAt: -1 };
    case "name_asc":
    case "nameAsc":
      return { "personal.firstName": 1, "personal.lastName": 1, rollNumber: 1 };
    case "name_desc":
      return { "personal.firstName": -1, "personal.lastName": -1, rollNumber: 1 };
    case "city_asc":
      return { "addresses.current.cityVillage": 1, "addresses.current.cityArea": 1, rollNumber: 1 };
    case "newest":
      return { createdAt: -1 };
    case "roll_asc":
    case "rollAsc":
      return { rollNumber: 1, ytkId: 1, createdAt: -1 };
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
      "rollNumber status availabilityStatus isPermanentlyInactive personal.firstName personal.bloodGroup personal.caste personal.category personal.maritalStatus addresses.current.cityVillage addresses.current.cityArea addresses.current.district addresses.current.taluka addresses.talimKshetra"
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
  const availabilityCounts: Record<string, number> = {
    Available: 0,
    Sick: 0,
    Unavailable: 0,
  };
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
  let permanentlyInactiveCount = 0;

  for (const s of docs) {
    if (typeof s.rollNumber === "number" && !Number.isNaN(s.rollNumber)) {
      minRoll = minRoll === null ? s.rollNumber : Math.min(minRoll, s.rollNumber);
      maxRoll = maxRoll === null ? s.rollNumber : Math.max(maxRoll, s.rollNumber);
    }

    const firstChar = String(s.personal?.firstName || "").trim().charAt(0).toUpperCase();
    if (/^[A-Z]$/.test(firstChar)) {
      alphabetCounts[firstChar] = (alphabetCounts[firstChar] || 0) + 1;
    }

    if (s.isPermanentlyInactive) {
      permanentlyInactiveCount += 1;
    } else {
      if (s.status) {
        statusCounts[s.status] = (statusCounts[s.status] || 0) + 1;
      }
      const availKey =
        s.availabilityStatus === "Sick" || s.availabilityStatus === "Unavailable"
          ? s.availabilityStatus
          : "Available";
      availabilityCounts[availKey] = (availabilityCounts[availKey] || 0) + 1;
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
    totalActiveInBatch: docs.length - permanentlyInactiveCount,
    permanentlyInactiveCount,
    rollRange: minRoll !== null && maxRoll !== null ? { min: minRoll, max: maxRoll } : null,
    alphabetCounts,
    statusCounts,
    availabilityCounts,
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
  try {
    const [session] = await Promise.all([auth(), connectDB()]);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { searchParams } = new URL(req.url);
    const mode = (searchParams.get("mode") || "").trim();
    const batch = (searchParams.get("batch") || "").trim();

    if (mode === "nextRoll") {
      const rollFilter = batch ? { talimBatch: batch.toUpperCase() } : {};
      const lastRollDoc = await Sevak.findOne(rollFilter)
        .sort({ rollNumber: -1 })
        .select("rollNumber")
        .lean<{ rollNumber?: number } | null>();
      return NextResponse.json({
        nextRollNumber: Number(lastRollDoc?.rollNumber || 0) + 1,
      });
    }

    const rawLimit = (searchParams.get("limit") || "").trim();
    const isAll = rawLimit === "all";
    const page = isAll ? 1 : Math.max(1, Number(searchParams.get("page") || 1));
    const limit = isAll
      ? 5000
      : Math.min(5000, Math.max(1, Number(rawLimit || 20)));
    const search = (searchParams.get("search") || "").trim();
    const status = (searchParams.get("status") || "").trim();
    const availabilityStatus = (searchParams.get("availabilityStatus") || "").trim();
    const includeInactive = searchParams.get("includeInactive") === "1";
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
    const room = (searchParams.get("room") || "").trim();
    const sort = (searchParams.get("sort") || "").trim();
    const view = (searchParams.get("view") || "").trim();
    const includeMeta = searchParams.get("includeMeta") === "1";

    const andClauses: MongoCondition[] = [];
    if (batch) andClauses.push({ talimBatch: batch });
    if (status === "Permanently Inactive") {
      andClauses.push({ isPermanentlyInactive: true });
    } else if (status === "All (Incl. Inactive)") {
      // Explicitly show both active and permanently inactive Sevaks
    } else {
      if (status) andClauses.push({ status });
      if (!includeInactive) {
        andClauses.push({ isPermanentlyInactive: { $ne: true } });
      }
    }
    if (availabilityStatus) {
      if (availabilityStatus === "Available") {
        andClauses.push({
          $or: [
            { availabilityStatus: "Available" },
            { availabilityStatus: { $exists: false } },
            { availabilityStatus: null },
            { availabilityStatus: "" },
          ],
        });
      } else {
        andClauses.push({ availabilityStatus });
      }
    }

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
      const cityRegex = { $regex: `^${escapeRegex(city)}$`, $options: "i" };
      andClauses.push({
        $or: [
          { "addresses.current.cityVillage": cityRegex },
          { "addresses.current.cityVillage.name": cityRegex },
        ],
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

    if (room) {
      if (room === "UNALLOCATED") {
        const allocatedIds = await RoomAllocation.distinct("sevakId");
        andClauses.push({ _id: { $nin: allocatedIds } });
      } else {
        const roomFilter = mongoose.Types.ObjectId.isValid(room)
          ? { $or: [{ roomId: room }, { roomNumber: room }] }
          : { roomNumber: room };
        const roomSevakIds = await RoomAllocation.find(roomFilter).distinct("sevakId");
        andClauses.push({ _id: { $in: roomSevakIds } });
      }
    }

    const needMasters =
      includeMeta ||
      view === "directory" ||
      Boolean(kshetra || bloodGroup || caste || category);
    const masterItems: MasterDoc[] = [];
    if (needMasters) {
      const cats = [
        "KSHETRA",
        "BLOOD_GROUP",
        "CASTE",
        "CATEGORY",
        "PREFERRED_LANGUAGE",
      ];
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
    const cityBaseQuery = batch ? { talimBatch: batch } : {};

    const findQuery = Sevak.find(query).sort(sortSpec);
    if (!isAll) {
      findQuery.skip((page - 1) * limit).limit(limit);
    }
    if (view === "directory") {
      findQuery.select(
        "ytkId talimBatch rollNumber status availabilityStatus isPermanentlyInactive inactivatedAt inactiveReason inactivatedBy personal addresses contact satsang.bapsId educations employments other.preferredLanguage createdAt"
      );
    }

    const [sevaks, totalDocsCount, rawCities, meta] = await Promise.all([
      findQuery.lean<Array<{ _id: { toString(): string } } & Record<string, unknown>>>(),
      isAll ? Promise.resolve(-1) : Sevak.countDocuments(query),
      view === "directory"
        ? Promise.resolve([])
        : Sevak.distinct("addresses.current.cityVillage", cityBaseQuery),
      includeMeta ? computeFilterMeta(batch, masterItems) : Promise.resolve(undefined),
    ]);
    const total = isAll ? sevaks.length : totalDocsCount;

    const sevakIds = sevaks.map((s) => s._id.toString());
    const allocations =
      sevakIds.length > 0
        ? await RoomAllocation.find({ sevakId: { $in: sevakIds } })
            .select("sevakId roomId roomNumber sleepingType")
            .lean<AllocationSummary[]>()
        : [];

    const allocMap = new Map(
      allocations.map((a) => [
        a.sevakId.toString(),
        {
          roomId: a.roomId?.toString() || "",
          roomNumber: a.roomNumber,
          sleepingType: a.sleepingType,
        },
      ])
    );

    const masterById = new Map<string, string>();
    for (const m of masterItems) {
      masterById.set(String(m._id), m.name);
    }
    const resolveMasterLabel = (val: unknown): string => {
      if (!val) return "";
      if (typeof val === "object") {
        const obj = val as { _id?: unknown; name?: unknown };
        if (obj.name) return String(obj.name).trim();
        if (obj._id) return masterById.get(String(obj._id)) || "";
        return "";
      }
      const s = String(val).trim();
      if (mongoose.Types.ObjectId.isValid(s)) {
        return masterById.get(s) || "";
      }
      return s;
    };

    const enrichedSevaks = sevaks.map((s) => {
      const personal = (s.personal || {}) as Record<string, unknown>;
      const addresses = (s.addresses || {}) as Record<string, unknown>;
      const other = (s.other || {}) as Record<string, unknown>;
      return {
        ...s,
        roomAllocation: allocMap.get(s._id.toString()) || null,
        resolvedNames: {
          kshetra: resolveMasterLabel(addresses.talimKshetra),
          submittedFromKshetra: resolveMasterLabel(addresses.submittedFromKshetra),
          bloodGroup: resolveMasterLabel(personal.bloodGroup),
          caste: resolveMasterLabel(personal.caste),
          category: resolveMasterLabel(personal.category),
          preferredLanguage: resolveMasterLabel(other.preferredLanguage),
        },
      };
    });

    const cities = (rawCities as unknown[])
      .map((c) => (typeof c === "string" ? c.trim() : ""))
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b));

    return NextResponse.json({
      sevaks: enrichedSevaks,
      total,
      page,
      totalPages: Math.ceil(total / limit) || 1,
      cities: Array.from(new Set(cities)),
      ...(meta ? { meta } : {}),
    });
  } catch (err: unknown) {
    console.error("GET /api/sevaks error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load Sevaks." },
      { status: 500 }
    );
  }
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
    delete body._id;
    delete body.ytkId;
    delete body.createdAt;
    delete body.updatedAt;

    const batchCode = String(body.talimBatch || "").trim().toUpperCase();
    if (!batchCode) {
      return NextResponse.json({ error: "Talim Batch is required." }, { status: 400 });
    }

    const rollNum = Number(body.rollNumber);
    if (!Number.isInteger(rollNum) || rollNum < 1) {
      return NextResponse.json(
        { error: "Roll Number must be a positive whole number." },
        { status: 400 }
      );
    }

    const personal = (body.personal || {}) as Record<string, unknown>;
    if (
      !String(personal.firstName || "").trim() ||
      !String(personal.middleName || "").trim() ||
      !String(personal.lastName || "").trim() ||
      !String(personal.birthDate || "").trim()
    ) {
      return NextResponse.json(
        { error: "First Name, Middle Name, Last Name, and Birth Date are required." },
        { status: 400 }
      );
    }

    if (personal.height !== undefined) {
      const parsedHeight = Number(personal.height);
      if (Number.isFinite(parsedHeight) && parsedHeight > 0 && parsedHeight < 10) {
        personal.height = parsedHeight;
      } else {
        delete personal.height;
      }
      body.personal = personal;
    }

    // Generate next numeric YTK ID for this batch (avoids lexicographical sort traps above 99/999)
    const prefix = `YTK${batchCode}`;
    const escapedPrefix = escapeRegex(prefix);
    const existingIds = await Sevak.find({ ytkId: { $regex: `^${escapedPrefix}` } })
      .select("ytkId")
      .lean<Array<{ ytkId?: string }>>();

    let maxSeq = 0;
    for (const row of existingIds) {
      const suffix = String(row.ytkId || "").replace(prefix, "");
      const parsed = parseInt(suffix, 10);
      if (!Number.isNaN(parsed) && parsed > maxSeq) maxSeq = parsed;
    }

    let created = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const ytkId = `${prefix}${String(maxSeq + 1 + attempt).padStart(3, "0")}`;
      try {
        created = await Sevak.create({
          ...body,
          talimBatch: batchCode,
          rollNumber: rollNum,
          ytkId,
        });
        break;
      } catch (err: unknown) {
        const mongoErr = err as { code?: number; keyPattern?: Record<string, unknown> };
        if (mongoErr?.code === 11000 && mongoErr?.keyPattern?.ytkId) {
          continue;
        }
        throw err;
      }
    }

    if (!created) {
      return NextResponse.json(
        { error: "Could not assign a unique YTK ID. Please try again." },
        { status: 500 }
      );
    }

    const cPersonal = (body.personal || {}) as Record<string, unknown>;
    const fullName = [cPersonal.firstName, cPersonal.middleName, cPersonal.lastName]
      .filter(Boolean)
      .join(" ");
    await recordAuditLog({
      session,
      req,
      action: "CREATE",
      module: "SEVAKS",
      targetId: String(created._id),
      targetLabel: `${created.ytkId} (Roll #${rollNum})`,
      talimBatch: batchCode,
      description: `Registered new Sevak ${fullName || created.ytkId} (${created.ytkId}, Roll #${rollNum}) in Batch ${batchCode}`,
      metadata: { ytkId: created.ytkId, rollNumber: rollNum },
    });

    return NextResponse.json(created, { status: 201 });
  } catch (err: unknown) {
    console.error("POST /api/sevaks error:", err);
    const mongoErr = err as {
      code?: number;
      keyPattern?: Record<string, unknown>;
      message?: string;
    };
    if (mongoErr?.code === 11000) {
      if (mongoErr?.keyPattern?.rollNumber || mongoErr?.keyPattern?.talimBatch) {
        return NextResponse.json(
          { error: "This Roll Number is already registered in this Talim Batch. Choose another Roll Number." },
          { status: 400 }
        );
      }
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
