import { Skeleton } from "@/components/ui/skeleton";

// 1. Dashboard & Executive Overview Skeleton
export function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-7 w-64 rounded-lg bg-slate-200/80" />
        <Skeleton className="h-4 w-96 max-w-full rounded-md bg-slate-200/60" />
      </div>

      {/* 4 KPI Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-4"
          >
            <Skeleton className="w-11 h-11 rounded-xl shrink-0 bg-slate-200/80" />
            <div className="space-y-2 flex-1">
              <Skeleton className="h-3.5 w-28 rounded bg-slate-200/70" />
              <Skeleton className="h-7 w-14 rounded-md bg-slate-200/90" />
            </div>
          </div>
        ))}
      </div>

      {/* Main Content Card */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <Skeleton className="h-5 w-44 rounded-md bg-slate-200/80" />
          <Skeleton className="h-9 w-32 rounded-xl bg-slate-200/80" />
        </div>
        <div className="space-y-3 pt-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-11 w-full rounded-xl bg-slate-100" />
          ))}
        </div>
      </div>
    </div>
  );
}

// 2. Data Table Skeleton (For Sevak Directory, Room Master, Exam History, Master Hub)
export function TableRowsSkeleton({ rows = 6, cols = 6 }: { rows?: number; cols?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, rIdx) => (
        <tr key={rIdx} className="border-b border-slate-100">
          {Array.from({ length: cols }).map((__, cIdx) => (
            <td key={cIdx} className="py-3.5 px-4">
              <Skeleton
                className={`h-4 rounded bg-slate-200/75 ${
                  cIdx === 0 ? "w-10" : cIdx === 1 ? "w-24" : "w-full max-w-[140px]"
                }`}
              />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

// 3. Multi-Step Form / Profile Skeleton (For Registration & Sevak Profile Edit)
export function FormPageSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Skeleton className="h-7 w-52 rounded-lg bg-slate-200/80" />
        <Skeleton className="h-9 w-40 rounded-xl bg-slate-200/80" />
      </div>

      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs grid grid-cols-2 sm:grid-cols-6 gap-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="space-y-2">
            <div className="flex items-center gap-2">
              <Skeleton className="w-6 h-6 rounded-full bg-slate-200/90" />
              <Skeleton className="h-3.5 w-16 rounded bg-slate-200/70" />
            </div>
            <Skeleton className="h-1.5 w-full rounded-full bg-slate-100" />
          </div>
        ))}
      </div>

      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-5">
        <Skeleton className="h-5 w-48 rounded bg-slate-200/80" />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="h-3.5 w-24 rounded bg-slate-200/70" />
              <Skeleton className="h-10 w-full rounded-lg bg-slate-100" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}