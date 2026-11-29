import { Suspense } from "react";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { ensureBatchesSyncedToMasters, syncMastersToBatchStore } from "@/lib/batchSync";
import { Sidebar } from "@/components/layout/Sidebar";
import { LoginToastListener } from "@/components/layout/LoginToastListener";
import { BatchProvider } from "@/context/BatchContext";
import { BatchSelector } from "@/components/layout/BatchSelector";
import { sortBatchesLatestFirst } from "@/lib/batchUtils";

interface BatchStoreLean {
  items?: {
    code: string;
    year: number;
    term: "F" | "S" | string;
  }[];
}

async function DashboardShell({ children }: { children: React.ReactNode }) {
  // Defer to request time before cookies/auth/Mongoose calls touch timestamps during prerendering.
  await connection();
  const cookieStore = await cookies();
  const [session, syncedBatches] = await Promise.all([
    auth(),
<<<<<<< HEAD
    connectDB().then(() =>
      BatchStore.findOne({ key: "YTK_BATCHES" })
        .select("items")
        .lean<BatchStoreLean | null>()
    ),
=======
    connectDB().then(async () => {
      await ensureBatchesSyncedToMasters();
      return syncMastersToBatchStore();
    }),
>>>>>>> 515f948dd0b82918f469078773b50d6172a11cc1
  ]);
  const role = (session?.user as { role?: string } | undefined)?.role;
  const savedBatchCode = cookieStore.get("ytk_active_batch")?.value || "";

<<<<<<< HEAD
  const initialBatches = sortBatchesLatestFirst(store?.items || []).map(
    (b) => ({
      code: String(b.code),
      year: Number(b.year),
      term: b.term as "F" | "S",
    })
  );
=======
  const initialBatches = sortBatchesLatestFirst(syncedBatches || []).map((b) => ({
    code: String(b.code),
    year: Number(b.year),
    term: b.term as "F" | "S",
  }));
>>>>>>> 515f948dd0b82918f469078773b50d6172a11cc1

  // Default to the latest batch (index 0) unless a valid saved cookie exists (or "ALL" was chosen)
  const activeBatchCode =
    savedBatchCode === "ALL"
      ? ""
      : savedBatchCode && initialBatches.some((b) => b.code === savedBatchCode)
      ? savedBatchCode
      : initialBatches[0]?.code || "";

  return (
    <BatchProvider
      initialBatches={initialBatches}
      initialSelected={activeBatchCode}
    >
      <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
        <LoginToastListener />

        <Sidebar role={role} />
        <div className="flex-1 flex flex-col min-w-0">
          <header className="h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-6 flex items-center justify-between gap-4 print:hidden">
            <div className="text-xs text-slate-500 truncate">
              Jay Swaminarayan,{" "}
              <span className="font-semibold text-slate-800">
                {session?.user?.name}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <BatchSelector />
            </div>
          </header>

          <main className="flex-1 p-6 max-w-7xl w-full mx-auto">{children}</main>
        </div>
      </div>
    </BatchProvider>
  );
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950">
          <div className="w-64 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hidden sm:block" />
          <div className="flex-1 flex flex-col">
            <div className="h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800" />
            <div className="p-6 max-w-7xl w-full mx-auto space-y-4 animate-pulse">
              <div className="h-8 w-48 bg-slate-200/70 dark:bg-slate-800 rounded-xl" />
              <div className="h-32 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800" />
            </div>
          </div>
        </div>
      }
    >
      <DashboardShell>{children}</DashboardShell>
    </Suspense>
  );
}