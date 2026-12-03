import { Suspense } from "react";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { ensureBatchesSyncedToMasters, syncMastersToBatchStore } from "@/lib/batchSync";
import BatchStore from "@/models/BatchStore";
import User from "@/models/User";
import { DashboardFrame } from "@/components/layout/DashboardFrame";
import { BatchProvider } from "@/context/BatchContext";
import { BatchSelector } from "@/components/layout/BatchSelector";
import { sortBatchesLatestFirst } from "@/lib/batchUtils";

async function DashboardShell({ children }: { children: React.ReactNode }) {
  // Defer to request time before cookies/auth/Mongoose calls touch timestamps during prerendering.
  await connection();
  const dbPromise = connectDB();
  const [cookieStore, { session, liveUser }, batchesList] = await Promise.all([
    cookies(),
    auth().then(async (s) => {
      const sUser = s?.user as { id?: string } | undefined;
      if (!sUser?.id) return { session: s, liveUser: null };
      await dbPromise;
      const u = await User.findById(sUser.id)
        .select("name role isPermanent permissions isActive")
        .lean<{
          name?: string;
          role?: string;
          isPermanent?: boolean;
          permissions?: unknown;
          isActive?: boolean;
        } | null>();
      return { session: s, liveUser: u };
    }),
    dbPromise.then(async () => {
      const store = await BatchStore.findOne({ key: "YTK_BATCHES" })
        .select("items")
        .lean<{ items?: Array<{ code: string; year: number; term: "F" | "S" }> } | null>();
      if (store?.items?.length) return store.items;
      await ensureBatchesSyncedToMasters();
      return syncMastersToBatchStore();
    }),
  ]);
  const sessionUser = session?.user as
    | { id?: string; role?: string; isPermanent?: boolean; permissions?: unknown }
    | undefined;
  let role = sessionUser?.role;
  let isPermanent = sessionUser?.isPermanent;
  let permissions = sessionUser?.permissions;
  let userName = session?.user?.name;

  if (liveUser && liveUser.isActive !== false) {
    role = liveUser.role || role;
    isPermanent = liveUser.isPermanent ?? isPermanent;
    permissions = liveUser.permissions ?? permissions;
    userName = liveUser.name || userName;
  }
  const savedBatchCode = cookieStore.get("ytk_active_batch")?.value || "";

  const initialBatches = sortBatchesLatestFirst(batchesList || []).map((b) => ({
    code: String(b.code),
    year: Number(b.year),
    term: b.term as "F" | "S",
  }));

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
      <DashboardFrame
        role={role}
        isPermanent={isPermanent}
        permissions={permissions}
        userName={userName}
        batchSelector={<BatchSelector />}
      >
        {children}
      </DashboardFrame>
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
        <div className="min-h-screen flex bg-[#edf1f7] dark:bg-[#07080a]">
          <div className="w-64 shrink-0 border-r border-slate-200/75 dark:border-zinc-800/80 bg-[#f4f6fa] dark:bg-[#0d0e12] hidden md:block" />
          <div className="flex-1 flex flex-col min-w-0">
            <div className="px-3 sm:px-5 lg:px-6 pt-2.5 sm:pt-3.5 pb-1">
              <div className="max-w-7xl mx-auto h-13 sm:h-14 rounded-2xl bg-white/90 dark:bg-[#111216]/90 border border-slate-200/75 dark:border-zinc-800/90" />
            </div>
            <div className="px-3 pb-6 pt-3 sm:px-5 sm:pt-4 lg:px-6 max-w-7xl w-full mx-auto space-y-4 animate-pulse">
              <div className="h-8 w-48 bg-slate-200/70 dark:bg-[#21242c] rounded-full" />
              <div className="h-32 bg-white/95 dark:bg-[#111216] rounded-3xl border border-slate-200/75 dark:border-zinc-800" />
            </div>
          </div>
        </div>
      }
    >
      <DashboardShell>{children}</DashboardShell>
    </Suspense>
  );
}