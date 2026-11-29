import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";

export interface AttendanceRecord {
  id: string;
  ytkId?: string;
  rollNumber?: number;
  sevakName?: string;
  date?: string;
  sessionName?: string;
  checkInTime?: string;
  status?: "PRESENT" | "ABSENT" | "LATE" | "EXCUSED";
  remarks?: string;
}

export async function GET(req: Request) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const batch = (searchParams.get("batch") || "").trim().toUpperCase();
  const date = (searchParams.get("date") || "").trim();
  const search = (searchParams.get("search") || "").trim();

  const externalBaseUrl = (process.env.ATTENDANCE_API_URL || "").trim();
  const externalApiKey = (process.env.ATTENDANCE_API_KEY || "").trim();

  if (!externalBaseUrl) {
    return NextResponse.json({
      configured: false,
      integrationStatus: "PENDING_CONNECTION",
      batch: batch || null,
      date: date || null,
      summary: {
        total: 0,
        present: 0,
        absent: 0,
        late: 0,
        percentage: 0,
      },
      records: [] as AttendanceRecord[],
      syncedAt: null,
      message:
        "External Attendance System API is not connected yet. Configure ATTENDANCE_API_URL to fetch attendance records.",
    });
  }

  try {
    const upstreamUrl = new URL(externalBaseUrl);
    if (batch) upstreamUrl.searchParams.set("batch", batch);
    if (date) upstreamUrl.searchParams.set("date", date);
    if (search) upstreamUrl.searchParams.set("search", search);

    const headers: Record<string, string> = {
      Accept: "application/json",
    };
    if (externalApiKey) {
      headers.Authorization = `Bearer ${externalApiKey}`;
    }

    const upstreamRes = await fetch(upstreamUrl.toString(), {
      method: "GET",
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });

    if (!upstreamRes.ok) {
      return NextResponse.json(
        {
          configured: true,
          integrationStatus: "UPSTREAM_ERROR",
          batch: batch || null,
          date: date || null,
          summary: { total: 0, present: 0, absent: 0, late: 0, percentage: 0 },
          records: [] as AttendanceRecord[],
          syncedAt: null,
          error: `External Attendance API responded with HTTP ${upstreamRes.status}.`,
        },
        { status: 502 }
      );
    }

    const payload = (await upstreamRes.json()) as {
      records?: AttendanceRecord[];
      summary?: {
        total?: number;
        present?: number;
        absent?: number;
        late?: number;
        percentage?: number;
      };
    };

    const records = Array.isArray(payload.records) ? payload.records : [];
    const total = Number(payload.summary?.total ?? records.length);
    const present = Number(
      payload.summary?.present ??
        records.filter((r) => r.status === "PRESENT").length
    );
    const absent = Number(
      payload.summary?.absent ??
        records.filter((r) => r.status === "ABSENT").length
    );
    const late = Number(
      payload.summary?.late ?? records.filter((r) => r.status === "LATE").length
    );
    const percentage = Number(
      payload.summary?.percentage ??
        (total > 0 ? Math.round(((present + late) / total) * 100) : 0)
    );

    return NextResponse.json({
      configured: true,
      integrationStatus: "CONNECTED",
      batch: batch || null,
      date: date || null,
      summary: { total, present, absent, late, percentage },
      records,
      syncedAt: new Date().toISOString(),
    });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        configured: true,
        integrationStatus: "UNREACHABLE",
        batch: batch || null,
        date: date || null,
        summary: { total: 0, present: 0, absent: 0, late: 0, percentage: 0 },
        records: [] as AttendanceRecord[],
        syncedAt: null,
        error:
          err instanceof Error
            ? err.message
            : "Failed to reach external Attendance API.",
      },
      { status: 502 }
    );
  }
}
