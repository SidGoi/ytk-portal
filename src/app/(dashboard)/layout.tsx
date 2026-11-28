import { Suspense } from "react";
import { auth, signOut } from "@/lib/auth";
import { Sidebar } from "@/components/layout/Sidebar";
import { LogOut } from "lucide-react";
import { LoginToastListener } from "@/components/layout/LoginToastListener";

async function DashboardShell({ children }: { children: React.ReactNode }) {
  const session = await auth();
  const role = (session?.user as any)?.role;

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <LoginToastListener />
      <Sidebar role={role} />
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between">
          <div className="text-xs text-slate-500">
            Welcome back,{" "}
            <span className="font-semibold text-slate-800">
              {session?.user?.name}
            </span>
          </div>
          <form
            action={async () => {
              "use server";
              await signOut({ redirectTo: "/login" });
            }}
          >
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-rose-600 px-3 py-1.5 rounded-lg hover:bg-rose-50 transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </form>
        </header>
        <main className="flex-1 p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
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
