import { Suspense } from "react";
import { cookies } from "next/headers";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import BatchStore from "@/models/BatchStore";
import { Sidebar } from "@/components/layout/Sidebar";
import { LoginToastListener } from "@/components/layout/LoginToastListener";
import { SignOutButton } from "@/components/layout/SignOutButton";
import { BatchProvider } from "@/context/BatchContext";
import { BatchSelector } from "@/components/layout/BatchSelector";

async function DashboardShell({ children }: { children: React.ReactNode }) {
  const [session, cookieStore] = await Promise.all([auth(), cookies()]);
  const role = (session?.user as any)?.role;
  const savedBatchCode = cookieStore.get("ytk_active_batch")?.value || "";

  await connectDB();
  const store = await BatchStore.findOne({ key: "YTK_BATCHES" }).lean();

  const initialBatches = [...((store as any)?.items || [])]
    .sort(
      (a: any, b: any) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    )
    .map((b: any) => ({
      code: String(b.code),
      year: Number(b.year),
      term: b.term as "F" | "S",
    }));

  // Default to the latest batch (index 0) unless a valid saved cookie exists
  const activeBatchCode =
    savedBatchCode && initialBatches.some((b) => b.code === savedBatchCode)
      ? savedBatchCode
      : initialBatches[0]?.code || "";

  return (
    <BatchProvider
      initialBatches={initialBatches}
      initialSelected={activeBatchCode}
    >
      <div className="min-h-screen flex bg-slate-50 text-slate-900">
        <LoginToastListener />

        <Sidebar role={role} />
        <div className="flex-1 flex flex-col min-w-0 sticky top-0 ">
          <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-4">
            <div className="text-xs text-slate-500 truncate">
              Jay Swaminarayan,{" "}
              <span className="font-semibold text-slate-800">
                {session?.user?.name}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <BatchSelector />
              <div className="h-5 w-px bg-slate-200 hidden sm:block" />
              <SignOutButton />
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
    <Suspense fallback={<div className="min-h-screen bg-slate-50" />}>
      <DashboardShell>{children}</DashboardShell>
    </Suspense>
  );
}