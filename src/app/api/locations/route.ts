import { NextResponse } from "next/server";

const CSC_BASE = "https://api.countrystatecity.in/v1";
const CSC_KEY = process.env.CSC_API_KEY || "";
const COUNTRIES_NOW_BASE = "https://countriesnow.space/api/v0.1/countries";

const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const locationCache = new Map<string, { data: unknown; expiresAt: number }>();

function getCached<T>(key: string): T | null {
  const entry = locationCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    locationCache.delete(key);
    return null;
  }
  return entry.data as T;
}

function setCached(key: string, data: unknown) {
  locationCache.set(key, { data, expiresAt: Date.now() + CACHE_TTL_MS });
}

function jsonWithCache(data: unknown, maxAge = 86400) {
  return NextResponse.json(data, {
    headers: {
      "Cache-Control": `public, s-maxage=${maxAge}, stale-while-revalidate=${maxAge * 7}`,
    },
  });
}

// Built-in static fallbacks so location dropdowns work even if external APIs or CSC_API_KEY fail
const FALLBACK_COUNTRIES = [
  { name: "Australia", iso2: "AU" },
  { name: "Canada", iso2: "CA" },
  { name: "India", iso2: "IN" },
  { name: "Kenya", iso2: "KE" },
  { name: "New Zealand", iso2: "NZ" },
  { name: "Singapore", iso2: "SG" },
  { name: "Tanzania", iso2: "TZ" },
  { name: "Uganda", iso2: "UG" },
  { name: "United Arab Emirates", iso2: "AE" },
  { name: "United Kingdom", iso2: "GB" },
  { name: "United States", iso2: "US" },
];

const FALLBACK_INDIA_STATES = [
  { name: "Andaman and Nicobar Islands", iso2: "AN" },
  { name: "Andhra Pradesh", iso2: "AP" },
  { name: "Arunachal Pradesh", iso2: "AR" },
  { name: "Assam", iso2: "AS" },
  { name: "Bihar", iso2: "BR" },
  { name: "Chandigarh", iso2: "CH" },
  { name: "Chhattisgarh", iso2: "CT" },
  { name: "Dadra and Nagar Haveli and Daman and Diu", iso2: "DN" },
  { name: "Delhi", iso2: "DL" },
  { name: "Goa", iso2: "GA" },
  { name: "Gujarat", iso2: "GJ" },
  { name: "Haryana", iso2: "HR" },
  { name: "Himachal Pradesh", iso2: "HP" },
  { name: "Jammu and Kashmir", iso2: "JK" },
  { name: "Jharkhand", iso2: "JH" },
  { name: "Karnataka", iso2: "KA" },
  { name: "Kerala", iso2: "KL" },
  { name: "Ladakh", iso2: "LA" },
  { name: "Lakshadweep", iso2: "LD" },
  { name: "Madhya Pradesh", iso2: "MP" },
  { name: "Maharashtra", iso2: "MH" },
  { name: "Manipur", iso2: "MN" },
  { name: "Meghalaya", iso2: "ML" },
  { name: "Mizoram", iso2: "MZ" },
  { name: "Nagaland", iso2: "NL" },
  { name: "Odisha", iso2: "OR" },
  { name: "Puducherry", iso2: "PY" },
  { name: "Punjab", iso2: "PB" },
  { name: "Rajasthan", iso2: "RJ" },
  { name: "Sikkim", iso2: "SK" },
  { name: "Tamil Nadu", iso2: "TN" },
  { name: "Telangana", iso2: "TG" },
  { name: "Tripura", iso2: "TR" },
  { name: "Uttar Pradesh", iso2: "UP" },
  { name: "Uttarakhand", iso2: "UT" },
  { name: "West Bengal", iso2: "WB" },
];

const FALLBACK_GUJARAT_CITIES = [
  "Ahmedabad", "Amreli", "Anand", "Anjar", "Ankleshwar", "Aravalli",
  "Banas Kantha", "Bharuch", "Bhavnagar", "Bhuj", "Botad",
  "Chhota Udepur", "Dahod", "Dang", "Deesa", "Devbhumi Dwarka",
  "Dholka", "Dhoraji", "Gandhidham", "Gandhinagar", "Gir Somnath",
  "Godhra", "Gondal", "Halol", "Himatnagar", "Jamnagar", "Jetpur",
  "Junagadh", "Kadi", "Kalol", "Kapadvanj", "Keshod", "Khambhat",
  "Kheda", "Kutch", "Mahesana", "Mahuva", "Mandvi", "Mangrol",
  "Modasa", "Morbi", "Nadiad", "Narmada", "Navsari", "Palanpur",
  "Palitana", "Panchmahal", "Patan", "Porbandar", "Rajkot", "Rajpipla",
  "Sabarkantha", "Sanand", "Sidhpur", "Surat", "Surendranagar", "Tapi",
  "Unjha", "Upleta", "Vadodara", "Valsad", "Vapi", "Veraval", "Visnagar",
];

const ISO_TO_COUNTRY: Record<string, string> = Object.fromEntries(
  FALLBACK_COUNTRIES.map((c) => [c.iso2, c.name])
);

const INDIA_ISO_TO_STATE: Record<string, string> = Object.fromEntries(
  FALLBACK_INDIA_STATES.map((s) => [s.iso2, s.name])
);

async function fetchJsonSafe(url: string, init?: RequestInit, timeoutMs = 6000) {
  try {
    const res = await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get("mode") || "countries";
  const countryIso = (searchParams.get("countryIso") || "IN").trim().toUpperCase();
  const stateIso = (searchParams.get("stateIso") || "GJ").trim().toUpperCase();
  const countryNameParam = (searchParams.get("countryName") || "").trim();
  const stateNameParam = (searchParams.get("stateName") || "").trim();
  const city = (searchParams.get("city") || "").trim();
  const pincode = (searchParams.get("pincode") || "").trim();

  // 1. Countries
  if (mode === "countries") {
    const cacheKey = "countries";
    const cached = getCached<{ name: string; iso2: string }[]>(cacheKey);
    if (cached) return jsonWithCache({ countries: cached });

    let countries: { name: string; iso2: string }[] = [];

    if (CSC_KEY) {
      const data = await fetchJsonSafe(`${CSC_BASE}/countries`, {
        headers: { "X-CSCAPI-KEY": CSC_KEY },
      });
      if (Array.isArray(data) && data.length > 0) {
        countries = data
          .map((c: { name: string; iso2: string }) => ({ name: c.name, iso2: c.iso2 }))
          .sort((a, b) => a.name.localeCompare(b.name));
      }
    }

    if (countries.length === 0) {
      const fallbackApi = await fetchJsonSafe(`${COUNTRIES_NOW_BASE}/iso`);
      if (Array.isArray(fallbackApi?.data) && fallbackApi.data.length > 0) {
        countries = fallbackApi.data
          .filter((c: { name?: string; Iso2?: string }) => c.name && c.Iso2)
          .map((c: { name: string; Iso2: string }) => ({ name: c.name, iso2: c.Iso2 }))
          .sort((a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name));
      }
    }

    if (countries.length === 0) {
      countries = FALLBACK_COUNTRIES;
    }

    setCached(cacheKey, countries);
    return jsonWithCache({ countries });
  }

  // 2. States
  if (mode === "states") {
    const resolvedCountryName =
      countryNameParam || ISO_TO_COUNTRY[countryIso] || "";
    const cacheKey = `states:${countryIso}:${resolvedCountryName.toLowerCase()}`;
    const cached = getCached<{ name: string; iso2: string }[]>(cacheKey);
    if (cached) return jsonWithCache({ states: cached });

    let states: { name: string; iso2: string }[] = [];

    if (CSC_KEY && countryIso) {
      const data = await fetchJsonSafe(`${CSC_BASE}/countries/${countryIso}/states`, {
        headers: { "X-CSCAPI-KEY": CSC_KEY },
      });
      if (Array.isArray(data) && data.length > 0) {
        states = data
          .map((s: { name: string; iso2: string }) => ({ name: s.name, iso2: s.iso2 }))
          .sort((a, b) => a.name.localeCompare(b.name));
      }
    }

    if (states.length === 0 && resolvedCountryName) {
      const fallbackApi = await fetchJsonSafe(`${COUNTRIES_NOW_BASE}/states`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ country: resolvedCountryName }),
      });
      const list = fallbackApi?.data?.states;
      if (Array.isArray(list) && list.length > 0) {
        states = list
          .filter((s: { name?: string }) => s.name)
          .map((s: { name: string; state_code?: string }) => ({
            name: s.name,
            iso2: s.state_code || s.name,
          }))
          .sort((a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name));
      }
    }

    if (states.length === 0 && countryIso === "IN") {
      states = FALLBACK_INDIA_STATES;
    }

    if (states.length > 0) setCached(cacheKey, states);
    return jsonWithCache({ states });
  }

  // 3. Cities
  if (mode === "cities") {
    const resolvedCountryName =
      countryNameParam || ISO_TO_COUNTRY[countryIso] || (countryIso === "IN" ? "India" : "");
    const resolvedStateName =
      stateNameParam ||
      (countryIso === "IN" ? INDIA_ISO_TO_STATE[stateIso] || "" : "") ||
      (stateIso.length > 2 ? stateIso : "");

    const cacheKey = `cities:${countryIso}:${stateIso}:${resolvedCountryName.toLowerCase()}:${resolvedStateName.toLowerCase()}`;
    const cached = getCached<string[]>(cacheKey);
    if (cached) return jsonWithCache({ cities: cached });

    let cities: string[] = [];

    if (CSC_KEY && countryIso && stateIso && stateIso.length <= 3) {
      const data = await fetchJsonSafe(
        `${CSC_BASE}/countries/${countryIso}/states/${stateIso}/cities`,
        { headers: { "X-CSCAPI-KEY": CSC_KEY } }
      );
      if (Array.isArray(data) && data.length > 0) {
        cities = Array.from(
          new Set<string>(data.map((c: { name: string }) => c.name).filter(Boolean))
        ).sort();
      }
    }

    if (cities.length === 0 && resolvedCountryName && resolvedStateName) {
      const fallbackApi = await fetchJsonSafe(`${COUNTRIES_NOW_BASE}/state/cities`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          country: resolvedCountryName,
          state: resolvedStateName,
        }),
      });
      if (Array.isArray(fallbackApi?.data) && fallbackApi.data.length > 0) {
        cities = Array.from(
          new Set<string>(
            fallbackApi.data.map((c: unknown) => String(c || "").trim()).filter(Boolean)
          )
        ).sort();
      }
    }

    if (
      cities.length === 0 &&
      countryIso === "IN" &&
      (stateIso === "GJ" || resolvedStateName.toLowerCase() === "gujarat")
    ) {
      cities = FALLBACK_GUJARAT_CITIES;
    }

    if (cities.length > 0) setCached(cacheKey, cities);
    return jsonWithCache({ cities });
  }

  // 4. Areas / Post Offices for a City (India Post API)
  if (mode === "areas" && city) {
    const cacheKey = `areas:${city.toLowerCase()}`;
    const cached = getCached<unknown[]>(cacheKey);
    if (cached) return jsonWithCache({ areas: cached });

    const json = await fetchJsonSafe(
      `https://api.postalpincode.in/postoffice/${encodeURIComponent(city)}`,
      { headers: { "User-Agent": "YTK-Portal/1.0" } },
      5000
    );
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
        .sort((a: { name: string }, b: { name: string }) =>
          a.name.localeCompare(b.name)
        );

      setCached(cacheKey, areas);
      return jsonWithCache({ areas });
    }

    return jsonWithCache({ areas: [] }, 300);
  }

  // 5. Reverse Lookup by 6-digit Pincode (India Post API)
  if (mode === "pincode" && pincode.length === 6) {
    const cacheKey = `pincode:${pincode}`;
    const cached = getCached<unknown[]>(cacheKey);
    if (cached) return jsonWithCache({ areas: cached });

    const json = await fetchJsonSafe(
      `https://api.postalpincode.in/pincode/${encodeURIComponent(pincode)}`,
      { headers: { "User-Agent": "YTK-Portal/1.0" } },
      5000
    );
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

      setCached(cacheKey, areas);
      return jsonWithCache({ areas });
    }

    return jsonWithCache({ areas: [] }, 300);
  }

  return NextResponse.json(
    { error: "Invalid location query" },
    { status: 400 }
  );
}
