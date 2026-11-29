import { connectDB } from "@/lib/db";
import RegistrationInvite from "@/models/RegistrationInvite";
import MasterItem from "@/models/MasterItem";
import { categoryFilter } from "@/lib/masterRegistry";

export const REGISTRATION_MASTER_CATEGORIES = [
  "CASTE",
  "CATEGORY",
  "BLOOD_GROUP",
  "KSHETRA",
  "EMPLOYMENT_SPECIALIZATION",
  "RELATIONSHIP",
  "CHHATRALAYA",
  "VIDYAMANDIR",
  "KARYAKAR_ACTIVITY",
  "DESIGNATION",
  "ACHIEVEMENT",
  "PREFERRED_LANGUAGE",
  "LANGUAGE",
] as const;

export interface LeanInviteDoc {
  _id: unknown;
  token: string;
  talimBatch: string;
  label?: string;
  isActive: boolean;
  expiresAt?: Date | null;
  maxUses?: number | null;
  usedCount?: number;
  createdBy?: string;
  lastUsedAt?: Date | null;
  createdAt?: Date;
}

export async function validateInviteToken(rawToken: string): Promise<
  | { valid: true; invite: LeanInviteDoc }
  | { valid: false; status: number; error: string }
> {
  const token = (rawToken || "").trim();
  if (!token || !/^[a-f0-9]{16,128}$/i.test(token)) {
    return { valid: false, status: 404, error: "Invalid registration link." };
  }

  await connectDB();
  const invite = await RegistrationInvite.findOne({ token }).lean<LeanInviteDoc | null>();
  if (!invite) {
    return { valid: false, status: 404, error: "Registration link does not exist." };
  }
  if (!invite.isActive) {
    return {
      valid: false,
      status: 403,
      error: "This registration link has been disabled by an administrator.",
    };
  }
  if (invite.expiresAt && new Date(invite.expiresAt).getTime() < Date.now()) {
    return {
      valid: false,
      status: 410,
      error: "This registration link has expired.",
    };
  }
  if (
    typeof invite.maxUses === "number" &&
    invite.maxUses > 0 &&
    (invite.usedCount ?? 0) >= invite.maxUses
  ) {
    return {
      valid: false,
      status: 410,
      error: "This registration link has reached its maximum submission limit.",
    };
  }

  return { valid: true, invite };
}

export async function loadRegistrationMasters(): Promise<
  Record<string, Array<{ _id: string; name: string; parentId?: string | null }>>
> {
  const filters = REGISTRATION_MASTER_CATEGORIES.map((cat) => categoryFilter(cat));
  const docs = await MasterItem.find({ $or: filters })
    .select("categoryKey category items")
    .lean<
      Array<{
        categoryKey?: string;
        category?: string;
        items?: Array<{
          _id: unknown;
          name: string;
          parentId?: unknown;
          isActive?: boolean;
        }>;
      }>
    >();

  const result: Record<
    string,
    Array<{ _id: string; name: string; parentId?: string | null }>
  > = {};
  for (const cat of REGISTRATION_MASTER_CATEGORIES) {
    result[cat] = [];
  }

  for (const doc of docs) {
    const key = doc.categoryKey || doc.category || "";
    if (!key) continue;
    const activeItems = (doc.items || [])
      .filter((item) => item.isActive !== false)
      .map((item) => ({
        _id: String(item._id),
        name: item.name,
        parentId: item.parentId ? String(item.parentId) : null,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
    result[key] = activeItems;
  }

  return result;
}
