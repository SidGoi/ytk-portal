import { NextResponse } from "next/server";

const CSC_BASE = "https://api.countrystatecity.in/v1";
const CSC_KEY = process.env.CSC_API_KEY || "";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get("mode") || "countries";
  const countryIso = (searchParams.get("countryIso") || "IN")
    .trim()
    .toUpperCase();
  const stateIso = (searchParams.get("stateIso") || "GJ").trim().toUpperCase();
  const city = (searchParams.get("city") || "").trim();
  const pincode = (searchParams.get("pincode") || "").trim();

  // 1. Get all Countries (Authenticated CSC API)
  if (mode === "countries") {
    if (!CSC_KEY) {
      return NextResponse.json(
        { error: "CSC_API_KEY is missing in environment variables." },
        { status: 500 }
      );
    }

    const res = await fetch(`${CSC_BASE}/countries`, {
      headers: { "X-CSCAPI-KEY": CSC_KEY },
      next: { revalidate: 86400 },
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: "Failed to fetch countries from CountryStateCity API" },
        { status: res.status }
      );
    }

    const data = await res.json();
    const countries = Array.isArray(data)
      ? data
          .map((c: any) => ({ name: c.name, iso2: c.iso2 }))
          .sort((a, b) => a.name.localeCompare(b.name))
      : [];

    return NextResponse.json({ countries });
  }

  // 2. Get all States / Provinces for a Country (Authenticated CSC API)
  if (mode === "states") {
    if (!CSC_KEY) {
      return NextResponse.json(
        { error: "CSC_API_KEY is missing in environment variables." },
        { status: 500 }
      );
    }

    const res = await fetch(`${CSC_BASE}/countries/${countryIso}/states`, {
      headers: { "X-CSCAPI-KEY": CSC_KEY },
      next: { revalidate: 86400 },
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: "Failed to fetch states from CountryStateCity API" },
        { status: res.status }
      );
    }

    const data = await res.json();
    const states = Array.isArray(data)
      ? data
          .map((s: any) => ({ name: s.name, iso2: s.iso2 }))
          .sort((a, b) => a.name.localeCompare(b.name))
      : [];

    return NextResponse.json({ states });
  }

  // 3. Get ALL Cities & Towns in a State (Authenticated CSC API)
  if (mode === "cities") {
    if (!CSC_KEY) {
      return NextResponse.json(
        { error: "CSC_API_KEY is missing in environment variables." },
        { status: 500 }
      );
    }

    const res = await fetch(
      `${CSC_BASE}/countries/${countryIso}/states/${stateIso}/cities`,
      {
        headers: { "X-CSCAPI-KEY": CSC_KEY },
        next: { revalidate: 86400 },
      }
    );

    if (!res.ok) {
      return NextResponse.json(
        { error: "Failed to fetch cities from CountryStateCity API" },
        { status: res.status }
      );
    }

    const data = await res.json();
    const cities = Array.isArray(data)
      ? Array.from(new Set<string>(data.map((c: any) => c.name))).sort()
      : [];

    return NextResponse.json({ cities });
  }

  // 4. Get ALL Areas / Post Offices + Pincodes for a City (India Post API)
  if (mode === "areas" && city) {
    const res = await fetch(
      `https://api.postalpincode.in/postoffice/${encodeURIComponent(city)}`,
      { next: { revalidate: 86400 } }
    );
    const json = await res.json();
    const postOffices = json?.[0]?.PostOffice;

    if (json?.[0]?.Status === "Success" && Array.isArray(postOffices)) {
      const areas = postOffices
        .map((po: any) => ({
          name: po.Name,
          pincode: po.Pincode,
          taluka:
            po.Block && po.Block !== "NA" ? po.Block : po.Division || city,
          district: po.District || city,
          state: po.State || "",
          country: po.Country || "India",
        }))
        .sort((a: any, b: any) => a.name.localeCompare(b.name));

      return NextResponse.json({ areas });
    }

    return NextResponse.json({ areas: [] });
  }

  // 5. Reverse Lookup by 6-digit Pincode (India Post API)
  if (mode === "pincode" && pincode.length === 6) {
    const res = await fetch(
      `https://api.postalpincode.in/pincode/${encodeURIComponent(pincode)}`,
      { next: { revalidate: 86400 } }
    );
    const json = await res.json();
    const postOffices = json?.[0]?.PostOffice;

    if (json?.[0]?.Status === "Success" && Array.isArray(postOffices)) {
      const areas = postOffices.map((po: any) => ({
        name: po.Name,
        pincode,
        taluka:
          po.Block && po.Block !== "NA" ? po.Block : po.Division || po.District,
        district: po.District || "",
        state: po.State || "",
        country: po.Country || "India",
      }));

      return NextResponse.json({ areas });
    }

    return NextResponse.json({ areas: [] });
  }

  return NextResponse.json(
    { error: "Invalid location query" },
    { status: 400 }
  );
}