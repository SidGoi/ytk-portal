import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { auth } from "@/lib/auth";
import Sevak from "@/models/Sevak";

interface LookupSevakDoc {
  _id: unknown;
  ytkId?: string;
  personal?: {
    firstName?: string;
    middleName?: string;
    lastName?: string;
  };
  contact?: {
    primary?: {
      mobileNo?: string;
    };
  };
  addresses?: {
    current?: {
      cityVillage?: string | { name?: string };
    };
  };
}

export async function GET(req: Request) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await connectDB();
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim();
  if (!q) return NextResponse.json(null);

  const escapedQ = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const sevak = await Sevak.findOne({
    $or: [
      { ytkId: { $regex: `^${escapedQ}$`, $options: "i" } },
      { "contact.primary.mobileNo": q },
    ],
  }).lean<LookupSevakDoc | null>();

  if (!sevak) return NextResponse.json(null);

  const cityVal = sevak.addresses?.current?.cityVillage;
  const cityName =
    typeof cityVal === "string" ? cityVal : cityVal?.name || "";

  return NextResponse.json({
    refSevakId: sevak._id,
    ytkId: sevak.ytkId,
    name: `${sevak.personal?.firstName || ""} ${sevak.personal?.middleName || ""} ${sevak.personal?.lastName || ""}`.trim(),
    city: cityName,
    mobileNo: sevak.contact?.primary?.mobileNo || "",
  });
}