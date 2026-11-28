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
  })
    .populate("addresses.current.cityVillage", "name")
    .lean();

  if (!sevak) return NextResponse.json(null);

  return NextResponse.json({
    refSevakId: sevak._id,
    ytkId: sevak.ytkId,
    name: `${sevak.personal.firstName} ${sevak.personal.middleName} ${sevak.personal.lastName}`.trim(),
    city: sevak.addresses?.current?.cityVillage?.name || "",
    mobileNo: sevak.contact?.primary?.mobileNo || "",
  });
}