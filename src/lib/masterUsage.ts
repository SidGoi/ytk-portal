import mongoose from "mongoose";
import MasterItem from "@/models/MasterItem";
import Sevak from "@/models/Sevak";
import Room from "@/models/Room";
import { ExamMaster, ExamSchedule } from "@/models/Exam";
import GroupSession from "@/models/GroupSession";
import ClassroomLayout from "@/models/Classroom";
import AssignedTask from "@/models/AssignedTask";
import { parseBatchInfo } from "@/lib/batchSync";

export interface MasterUsageBreakdown {
  sevakCount: number;
  childCount: number;
  otherCount: number;
  totalCount: number;
  details: string[];
}

export interface MasterRefCandidate {
  _id: mongoose.Types.ObjectId | string;
  categoryKey?: string;
  category?: string;
  name: string;
  code?: string;
  metadata?: Record<string, unknown>;
}

const SEVAK_FIELD_PATHS: Record<string, string[]> = {
  CASTE: ["personal.caste"],
  CATEGORY: ["personal.category"],
  BLOOD_GROUP: ["personal.bloodGroup"],
  GENDER: ["personal.gender"],
  MARITAL_STATUS: ["personal.maritalStatus"],
  RELATIONSHIP: ["familyMembers.relationship"],
  OCCUPATION: ["familyMembers.occupation"],
  COUNTRY: ["addresses.current.country"],
  STATE: ["addresses.current.state"],
  DISTRICT: ["addresses.current.district"],
  TALUKA: ["addresses.current.taluka"],
  CITY_VILLAGE: ["addresses.current.cityVillage", "referee.cityVillage"],
  CITY_AREA: ["addresses.current.cityArea"],
  PINCODE: ["addresses.current.pincode"],
  KSHETRA: [
    "addresses.current.kshetra",
    "addresses.talimKshetra",
    "addresses.submittedFromKshetra",
  ],
  MANDIR: [
    "addresses.current.mandir",
    "addresses.talimMandir",
    "addresses.submittedMandir",
  ],
  SANT_NIRDESHAK: [
    "addresses.current.santNirdeshak",
    "addresses.talimSantNirdeshak",
    "addresses.submittedSantNirdeshak",
  ],
  NIRDESHAK: [
    "addresses.current.nirdeshak",
    "addresses.talimNirdeshak",
    "addresses.submittedNirdeshak",
  ],
  DEGREE: ["educations.degree"],
  SPECIALIZATION: ["educations.specialization"],
  EMPLOYMENT_SPECIALIZATION: ["employments.specialization"],
  JOB_ROLE: ["employments.jobRole"],
  INDUSTRY_TYPE: ["employments.industryType", "familyMembers.industryType"],
  BUSINESS_TYPE: ["familyMembers.businessType"],
  CHHATRALAYA: ["satsang.chhatralayas.name"],
  VIDYAMANDIR: ["satsang.vidyamandirs.name"],
  SATSANG_STATUS: ["satsang.status", "familyMembers.satsangStatus"],
  KARYAKAR_ACTIVITY: ["satsang.registeredKaryakar.activity", "satsang.karyakarActivities.activity"],
  DESIGNATION: ["satsang.registeredKaryakar.designation", "satsang.karyakarActivities.designation"],
  SWAYAMSEVAK_SEVA: ["satsang.swayamsevak"],
  SEVA_DEPARTMENT: ["satsang.swayamsevak.department", "satsang.utsavSeva.department"],
  UTSAV: ["satsang.swayamsevak.utsav", "satsang.utsavSeva.utsavName"],
  TALENT: ["other.talents.talent"],
  ACHIEVEMENT: ["other.achievements.achievement"],
  PREFERRED_LANGUAGE: ["other.preferredLanguage"],
  LANGUAGE: ["other.languages.language"],
};

function buildMatchValues(item: MasterRefCandidate): unknown[] {
  const idStr = String(item._id);
  const values: unknown[] = [idStr, item.name];
  if (mongoose.isValidObjectId(idStr)) {
    values.push(new mongoose.Types.ObjectId(idStr));
  }
  if (item.code) values.push(item.code);
  return Array.from(new Set(values.filter(Boolean)));
}

/**
 * Computes linked usage counts for a list of master items in one category
 * without N+1 database queries.
 */
export async function getUsageCountsForItems(
  categoryKey: string,
  items: MasterRefCandidate[]
): Promise<Record<string, MasterUsageBreakdown>> {
  const key = categoryKey.trim().toUpperCase();
  const result: Record<string, MasterUsageBreakdown> = {};
  if (items.length === 0) return result;

  for (const item of items) {
    result[String(item._id)] = {
      sevakCount: 0,
      childCount: 0,
      otherCount: 0,
      totalCount: 0,
      details: [],
    };
  }

  const itemIds = items
    .map((i) => String(i._id))
    .filter((id) => mongoose.isValidObjectId(id))
    .map((id) => new mongoose.Types.ObjectId(id));

  // 1. Child master items (unwound from consolidated category documents)
  if (itemIds.length > 0) {
    const childAgg = await MasterItem.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
      { $unwind: "$items" },
      { $match: { "items.parentId": { $in: itemIds } } },
      { $group: { _id: "$items.parentId", count: { $sum: 1 } } },
    ]);
    for (const row of childAgg) {
      const idStr = String(row._id);
      if (result[idStr]) {
        result[idStr].childCount = row.count;
      }
    }
  }

  // 2. Sevak references
  if (key === "TALIM_BATCH") {
    const batchAgg = await Sevak.aggregate<{ _id: string; count: number }>([
      { $group: { _id: "$talimBatch", count: { $sum: 1 } } },
    ]);
    const countByCode = new Map<string, number>();
    for (const row of batchAgg) {
      if (row._id) countByCode.set(String(row._id).trim().toUpperCase(), row.count);
    }
    for (const item of items) {
      const parsed = parseBatchInfo(item.name, item.code, item.metadata);
      const candidates = new Set(
        [
          parsed.batchCode.toUpperCase(),
          (item.code || "").trim().toUpperCase(),
          item.name.trim().toUpperCase(),
        ].filter(Boolean)
      );
      let count = 0;
      for (const c of candidates) {
        count += countByCode.get(c) || 0;
      }
      result[String(item._id)].sevakCount = count;
    }
  } else if (SEVAK_FIELD_PATHS[key]) {
    const paths = SEVAK_FIELD_PATHS[key];
    // Build a reverse lookup from possible stored values -> master item ID(s)
    const valueToItemIds = new Map<string, string[]>();
    const allMatchValues: unknown[] = [];

    for (const item of items) {
      const idStr = String(item._id);
      const vals = buildMatchValues(item);
      for (const v of vals) {
        allMatchValues.push(v);
        const normKey = String(v).trim().toLowerCase();
        const existing = valueToItemIds.get(normKey) || [];
        if (!existing.includes(idStr)) existing.push(idStr);
        valueToItemIds.set(normKey, existing);
      }
    }

    const orClauses = paths.map((p) => ({ [p]: { $in: allMatchValues } }));
    const projection: Record<string, 1> = {};
    for (const p of paths) projection[p] = 1;

    const matchingSevaks = await Sevak.find({ $or: orClauses })
      .select(projection)
      .lean();

    for (const sevak of matchingSevaks) {
      const matchedItemIds = new Set<string>();
      for (const p of paths) {
        const extracted = extractValuesAtPath(sevak, p.split("."));
        for (const raw of extracted) {
          const norm = String(raw).trim().toLowerCase();
          const ids = valueToItemIds.get(norm);
          if (ids) {
            for (const id of ids) matchedItemIds.add(id);
          }
        }
      }
      for (const id of matchedItemIds) {
        if (result[id]) result[id].sevakCount += 1;
      }
    }
  }

  // 3. Other module references (Exams, Groups, Classrooms, Rooms)
  if (key === "EXAM_TYPE" && itemIds.length > 0) {
    const [emAgg, esAgg] = await Promise.all([
      ExamMaster.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
        { $match: { examType: { $in: itemIds } } },
        { $group: { _id: "$examType", count: { $sum: 1 } } },
      ]),
      ExamSchedule.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
        { $match: { examType: { $in: itemIds } } },
        { $group: { _id: "$examType", count: { $sum: 1 } } },
      ]),
    ]);
    for (const row of [...emAgg, ...esAgg]) {
      const idStr = String(row._id);
      if (result[idStr]) result[idStr].otherCount += row.count;
    }
  } else if (key === "GROUP_NAME" && itemIds.length > 0) {
    const grpAgg = await GroupSession.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
      { $match: { groupNameMaster: { $in: itemIds } } },
      { $group: { _id: "$groupNameMaster", count: { $sum: 1 } } },
    ]);
    for (const row of grpAgg) {
      const idStr = String(row._id);
      if (result[idStr]) result[idStr].otherCount += row.count;
    }
  } else if (key === "TALIM_BATCH" && itemIds.length > 0) {
    const [esAgg, gsAgg, clAgg] = await Promise.all([
      ExamSchedule.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
        { $match: { talimBatch: { $in: itemIds } } },
        { $group: { _id: "$talimBatch", count: { $sum: 1 } } },
      ]),
      GroupSession.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
        { $match: { talimBatch: { $in: itemIds } } },
        { $group: { _id: "$talimBatch", count: { $sum: 1 } } },
      ]),
      ClassroomLayout.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
        { $match: { talimBatch: { $in: itemIds } } },
        { $group: { _id: "$talimBatch", count: { $sum: 1 } } },
      ]),
    ]);
    for (const row of [...esAgg, ...gsAgg, ...clAgg]) {
      const idStr = String(row._id);
      if (result[idStr]) result[idStr].otherCount += row.count;
    }
  } else if (key === "FLOOR" || key === "ROOM_CONFIGURATION" || key === "SIDE_WING") {
    const field =
      key === "FLOOR" ? "floor" : key === "ROOM_CONFIGURATION" ? "roomConfiguration" : "side";
    const roomAgg = await Room.aggregate<{ _id: string; count: number }>([
      { $group: { _id: `$${field}`, count: { $sum: 1 } } },
    ]);
    const byVal = new Map<string, number>();
    for (const row of roomAgg) {
      if (row._id) byVal.set(String(row._id).trim().toLowerCase(), row.count);
    }
    for (const item of items) {
      const idStr = String(item._id);
      const count =
        (byVal.get(item.name.trim().toLowerCase()) || 0) +
        (byVal.get(idStr.toLowerCase()) || 0);
      result[idStr].otherCount += count;
    }
  } else if (key === "EVENT" && itemIds.length > 0) {
    const taskAgg = await AssignedTask.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
      { $match: { eventId: { $in: itemIds } } },
      { $group: { _id: "$eventId", count: { $sum: 1 } } },
    ]);
    for (const row of taskAgg) {
      const idStr = String(row._id);
      if (result[idStr]) result[idStr].otherCount += row.count;
    }
  } else if (key === "TASK_DESCRIPTION" && items.length > 0) {
    const descAgg = await AssignedTask.aggregate<{ _id: string; count: number }>([
      { $group: { _id: { $toLower: { $trim: { input: "$description" } } }, count: { $sum: 1 } } },
    ]);
    const byDesc = new Map<string, number>();
    for (const row of descAgg) {
      if (row._id) byDesc.set(String(row._id), row.count);
    }
    for (const item of items) {
      const idStr = String(item._id);
      result[idStr].otherCount += byDesc.get(item.name.trim().toLowerCase()) || 0;
    }
  }

  for (const item of items) {
    const entry = result[String(item._id)];
    entry.totalCount = entry.sevakCount + entry.childCount + entry.otherCount;
    const details: string[] = [];
    if (entry.sevakCount > 0) details.push(`${entry.sevakCount} Sevak(s)`);
    if (entry.childCount > 0) details.push(`${entry.childCount} child record(s)`);
    if (entry.otherCount > 0) details.push(`${entry.otherCount} module record(s)`);
    entry.details = details;
  }

  return result;
}

function extractValuesAtPath(obj: unknown, parts: string[]): string[] {
  if (obj === null || obj === undefined) return [];
  if (parts.length === 0) {
    if (Array.isArray(obj)) {
      return obj.map((v) => String(v));
    }
    if (typeof obj === "object" && !(obj instanceof mongoose.Types.ObjectId)) {
      return [];
    }
    return [String(obj)];
  }
  if (Array.isArray(obj)) {
    return obj.flatMap((el) => extractValuesAtPath(el, parts));
  }
  if (typeof obj === "object") {
    const [head, ...rest] = parts;
    const record = obj as Record<string, unknown>;
    return extractValuesAtPath(record[head], rest);
  }
  return [];
}

/**
 * Checks whether a single master item is safe to delete.
 */
export async function checkMasterReferences(
  item: MasterRefCandidate
): Promise<MasterUsageBreakdown> {
  const key = (item.categoryKey || item.category || "").trim().toUpperCase();
  const map = await getUsageCountsForItems(key, [item]);
  return (
    map[String(item._id)] || {
      sevakCount: 0,
      childCount: 0,
      otherCount: 0,
      totalCount: 0,
      details: [],
    }
  );
}
