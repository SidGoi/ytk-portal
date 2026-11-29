import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import Sevak from "@/models/Sevak";

export async function GET(req: Request) {
  await connectDB();
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim();
  if (!q) return NextResponse.json(null);

  const sevak: any = await Sevak.findOne({
    $or: [
      { ytkId: { $regex: `^${q}$`, $options: "i" } },
      { "contact.primary.mobileNo": q },
    ],
  }).lean();

  if (!sevak) return NextResponse.json(null);

  const cityVal = sevak.addresses?.current?.cityVillage;
  const cityName =
    typeof cityVal === "string" ? cityVal : cityVal?.name || "";

  return NextResponse.json({
    refSevakId: sevak._id,
    ytkId: sevak.ytkId,
    name: `${sevak.personal.firstName} ${sevak.personal.middleName} ${sevak.personal.lastName}`.trim(),
    city: cityName,
    mobileNo: sevak.contact?.primary?.mobileNo || "",
  });
}