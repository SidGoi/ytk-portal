import { Skeleton } from "@/components/ui/skeleton";

// 1. Dashboard & Executive Overview Skeleton
export function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-7 w-64 rounded-lg bg-slate-200/80 dark:bg-zinc-800" />
        <Skeleton className="h-4 w-96 max-w-full rounded-md bg-slate-200/60 dark:bg-zinc-800/70" />
      </div>

      {/* 4 KPI Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="bg-white/95 dark:bg-[#111216] p-5 rounded-3xl border border-slate-200/75 dark:border-zinc-800 shadow-xs flex items-center gap-4"
          >
            <Skeleton className="w-11 h-11 rounded-2xl shrink-0 bg-slate-200/80 dark:bg-zinc-800" />
            <div className="space-y-2 flex-1">
              <Skeleton className="h-3.5 w-28 rounded-full bg-slate-200/70 dark:bg-zinc-800/80" />
              <Skeleton className="h-7 w-14 rounded-lg bg-slate-200/90 dark:bg-zinc-700" />
            </div>
          </div>
        ))}
      </div>

      {/* Main Content Card */}
      <div className="bg-white/95 dark:bg-[#111216] p-6 rounded-3xl border border-slate-200/75 dark:border-zinc-800 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <Skeleton className="h-5 w-44 rounded-full bg-slate-200/80 dark:bg-zinc-800" />
          <Skeleton className="h-9 w-32 rounded-full bg-slate-200/80 dark:bg-zinc-800" />
        </div>
        <div className="space-y-3 pt-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full rounded-2xl bg-slate-100 dark:bg-zinc-900" />
          ))}
        </div>
      </div>
    </div>
  );
}

// 2. Data Table Skeleton (For Sevak Directory, Room Master, Exam History, Audit Logs, Users, Attendance)
export function TableRowsSkeleton({ rows = 6, cols = 6 }: { rows?: number; cols?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, rIdx) => (
        <tr key={rIdx} className="border-b border-slate-100 dark:border-zinc-800/80">
          {Array.from({ length: cols }).map((__, cIdx) => (
            <td key={cIdx} className="py-3.5 px-4">
              <Skeleton
                className={`h-4 rounded bg-slate-200/75 dark:bg-zinc-800 ${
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
        <Skeleton className="h-7 w-52 rounded-lg bg-slate-200/80 dark:bg-zinc-800" />
        <Skeleton className="h-9 w-40 rounded-xl bg-slate-200/80 dark:bg-zinc-800" />
      </div>

      <div className="bg-white dark:bg-[#111] p-4 rounded-2xl border border-slate-200/80 dark:border-zinc-800 shadow-xs grid grid-cols-2 sm:grid-cols-6 gap-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="space-y-2">
            <div className="flex items-center gap-2">
              <Skeleton className="w-6 h-6 rounded-full bg-slate-200/90 dark:bg-zinc-800" />
              <Skeleton className="h-3.5 w-16 rounded bg-slate-200/70 dark:bg-zinc-800/80" />
            </div>
            <Skeleton className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-zinc-900" />
          </div>
        ))}
      </div>

      <div className="bg-white dark:bg-[#111] p-6 rounded-2xl border border-slate-200/80 dark:border-zinc-800 shadow-xs space-y-5">
        <Skeleton className="h-5 w-48 rounded bg-slate-200/80 dark:bg-zinc-800" />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="h-3.5 w-24 rounded bg-slate-200/70 dark:bg-zinc-800/80" />
              <Skeleton className="h-10 w-full rounded-lg bg-slate-100 dark:bg-zinc-900" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// 4. Task Card List Skeleton (For My Tasks & Assign Task)
export function TaskListSkeleton({
  count = 4,
  showCheckbox = true,
}: {
  count?: number;
  showCheckbox?: boolean;
}) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading tasks">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="rounded-2xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-[#111] p-4 sm:p-5 shadow-xs space-y-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3.5 flex-1 min-w-0">
              {showCheckbox && (
                <Skeleton className="mt-0.5 w-6 h-6 rounded-lg shrink-0 bg-slate-200/80 dark:bg-zinc-800" />
              )}
              <div className="flex-1 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Skeleton className="h-4 w-56 sm:w-72 max-w-full rounded bg-slate-200/85 dark:bg-zinc-800" />
                  <Skeleton className="h-5 w-20 rounded-md bg-slate-100 dark:bg-zinc-900" />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Skeleton className="h-5 w-24 rounded-md bg-slate-100 dark:bg-zinc-900" />
                  <Skeleton className="h-5 w-28 rounded-md bg-slate-100 dark:bg-zinc-900" />
                  <Skeleton className="h-5 w-20 rounded-md bg-slate-100 dark:bg-zinc-900" />
                </div>
              </div>
            </div>
            <Skeleton className="h-8 w-20 rounded-xl shrink-0 bg-slate-200/75 dark:bg-zinc-800" />
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-zinc-800/80">
            <Skeleton className="h-3.5 w-44 rounded bg-slate-100 dark:bg-zinc-900" />
            <Skeleton className="h-3.5 w-20 rounded bg-slate-100 dark:bg-zinc-900" />
          </div>
        </div>
      ))}
    </div>
  );
}

// 5. Room Allocation Drag-and-Drop Board Skeleton
export function RoomBoardSkeleton() {
  return (
    <div
      className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start"
      aria-busy="true"
      aria-label="Loading room board"
    >
      <div className="xl:col-span-4 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-[#111] p-4 space-y-3">
        <div className="space-y-1.5">
          <Skeleton className="h-4 w-36 rounded bg-slate-200/80 dark:bg-zinc-800" />
          <Skeleton className="h-3 w-52 max-w-full rounded bg-slate-200/60 dark:bg-zinc-800/70" />
        </div>
        <Skeleton className="h-8 w-full rounded-lg bg-white dark:bg-zinc-900" />
        <Skeleton className="h-11 w-full rounded-xl bg-white dark:bg-zinc-900" />
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="flex items-center gap-2.5 p-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950"
            >
              <Skeleton className="w-7 h-7 rounded-full shrink-0 bg-slate-200/80 dark:bg-zinc-800" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-3.5 w-28 rounded bg-slate-200/80 dark:bg-zinc-800" />
                <Skeleton className="h-2.5 w-20 rounded bg-slate-100 dark:bg-zinc-900" />
              </div>
              <Skeleton className="h-7 w-24 rounded-md bg-slate-100 dark:bg-zinc-900" />
            </div>
          ))}
        </div>
      </div>

      <div className="xl:col-span-8 grid grid-cols-1 md:grid-cols-2 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#111] p-3.5 space-y-3"
          >
            <div className="flex items-start justify-between border-b border-slate-100 dark:border-zinc-800 pb-2">
              <div className="space-y-1.5">
                <Skeleton className="h-4 w-24 rounded bg-slate-200/85 dark:bg-zinc-800" />
                <Skeleton className="h-3 w-36 rounded bg-slate-100 dark:bg-zinc-900" />
              </div>
              <Skeleton className="h-5 w-12 rounded-full bg-slate-200/80 dark:bg-zinc-800" />
            </div>
            <div className="space-y-1.5">
              <Skeleton className="h-11 w-full rounded-xl bg-slate-100 dark:bg-zinc-900" />
              <Skeleton className="h-11 w-full rounded-xl bg-slate-100 dark:bg-zinc-900" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// 6. Classroom Seating Workspace Skeleton
export function SeatingWorkspaceSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading seating layout">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="bg-white dark:bg-[#111] rounded-2xl border border-slate-200/80 dark:border-zinc-800 p-3.5 space-y-2"
          >
            <Skeleton className="h-3 w-20 rounded bg-slate-200/75 dark:bg-zinc-800" />
            <Skeleton className="h-6 w-12 rounded bg-slate-200/90 dark:bg-zinc-700" />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-8 bg-white dark:bg-[#111] rounded-2xl border border-slate-200/80 dark:border-zinc-800 p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <Skeleton className="h-5 w-44 rounded bg-slate-200/80 dark:bg-zinc-800" />
            <div className="flex gap-2">
              <Skeleton className="h-8 w-24 rounded-xl bg-slate-100 dark:bg-zinc-900" />
              <Skeleton className="h-8 w-24 rounded-xl bg-slate-100 dark:bg-zinc-900" />
            </div>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5 pt-2">
            {Array.from({ length: 15 }).map((_, i) => (
              <Skeleton
                key={i}
                className="h-16 w-full rounded-xl bg-slate-100 dark:bg-zinc-900"
              />
            ))}
          </div>
        </div>

        <div className="xl:col-span-4 bg-white dark:bg-[#111] rounded-2xl border border-slate-200/80 dark:border-zinc-800 p-4 space-y-3">
          <Skeleton className="h-4 w-36 rounded bg-slate-200/80 dark:bg-zinc-800" />
          <Skeleton className="h-9 w-full rounded-xl bg-slate-100 dark:bg-zinc-900" />
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-10 w-full rounded-xl bg-slate-100 dark:bg-zinc-900" />
          ))}
        </div>
      </div>
    </div>
  );
}

// 7. Invite Links Card List Skeleton (Settings & Share Registration Modal)
export function InviteLinksSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-2.5" aria-busy="true" aria-label="Loading invite links">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-[#161616] p-3.5 space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="h-4 w-44 rounded bg-slate-200/85 dark:bg-zinc-800" />
            <Skeleton className="h-5 w-16 rounded-full bg-slate-200/75 dark:bg-zinc-800" />
          </div>
          <Skeleton className="h-3 w-36 rounded bg-slate-200/65 dark:bg-zinc-800/80" />
          <div className="flex items-center gap-2 pt-1">
            <Skeleton className="h-8 flex-1 rounded-lg bg-white dark:bg-zinc-900" />
            <Skeleton className="h-8 w-20 rounded-lg bg-slate-200/80 dark:bg-zinc-800" />
          </div>
        </div>
      ))}
    </div>
  );
}

// 8. Sevak Profile Modal Skeleton
export function SevakProfileModalSkeleton() {
  return (
    <div className="p-5 sm:p-6 space-y-5" aria-busy="true" aria-label="Loading Sevak profile">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-zinc-800 pb-4">
        <div className="flex items-center gap-3.5">
          <Skeleton className="w-14 h-14 rounded-full shrink-0 bg-slate-200/85 dark:bg-zinc-800" />
          <div className="space-y-2">
            <Skeleton className="h-5 w-44 rounded bg-slate-200/90 dark:bg-zinc-800" />
            <Skeleton className="h-3.5 w-32 rounded bg-slate-200/70 dark:bg-zinc-800/80" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-8 w-24 rounded-xl bg-slate-200/80 dark:bg-zinc-800" />
          <Skeleton className="h-8 w-20 rounded-xl bg-slate-200/80 dark:bg-zinc-800" />
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-8 w-24 rounded-xl bg-slate-100 dark:bg-zinc-900" />
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="rounded-xl border border-slate-100 dark:border-zinc-800 p-3 space-y-2"
          >
            <Skeleton className="h-3 w-24 rounded bg-slate-200/75 dark:bg-zinc-800" />
            <Skeleton className="h-4 w-40 max-w-full rounded bg-slate-100 dark:bg-zinc-900" />
          </div>
        ))}
      </div>
    </div>
  );
}

// 9. Group Allocation Sessions Skeleton
export function GroupSessionsSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading group sessions">
      <div className="bg-white dark:bg-[#111] p-4 rounded-2xl border border-slate-200/80 dark:border-zinc-800 space-y-2.5">
        <Skeleton className="h-3.5 w-28 rounded bg-slate-200/80 dark:bg-zinc-800" />
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-9 w-36 rounded-xl bg-slate-100 dark:bg-zinc-900" />
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {Array.from({ length: 2 }).map((_, i) => (
          <div
            key={i}
            className="rounded-2xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-[#111] p-5 space-y-3"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-zinc-800 pb-3">
              <div className="space-y-1.5">
                <Skeleton className="h-4 w-32 rounded bg-slate-200/85 dark:bg-zinc-800" />
                <Skeleton className="h-3 w-24 rounded bg-slate-100 dark:bg-zinc-900" />
              </div>
              <Skeleton className="h-6 w-20 rounded-lg bg-slate-100 dark:bg-zinc-900" />
            </div>
            <div className="space-y-2">
              {Array.from({ length: 4 }).map((__, j) => (
                <Skeleton key={j} className="h-8 w-full rounded-lg bg-slate-100 dark:bg-zinc-900" />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
