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
        <div className="min-h-screen flex bg-slate-50 dark:bg-black">
          <div className="w-64 shrink-0 border-r border-slate-200 dark:border-[#262626] bg-white dark:bg-[#111111] hidden md:block" />
          <div className="flex-1 flex flex-col min-w-0">
            <div className="h-14 sm:h-16 bg-white dark:bg-[#111111] border-b border-slate-200 dark:border-[#262626]" />
            <div className="p-3 sm:p-6 max-w-7xl w-full mx-auto space-y-4 animate-pulse">
              <div className="h-8 w-48 bg-slate-200/70 dark:bg-[#222222] rounded-xl" />
              <div className="h-32 bg-white dark:bg-[#111111] rounded-2xl border border-slate-200/80 dark:border-[#262626]" />
            </div>
          </div>
        </div>
      }
    >
      <DashboardShell>{children}</DashboardShell>
    </Suspense>
  );
}