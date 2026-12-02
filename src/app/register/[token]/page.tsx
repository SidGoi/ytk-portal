import { Suspense } from "react";
import { connection } from "next/server";
import { Lock } from "lucide-react";
import {
  loadRegistrationMasters,
  validateInviteToken,
} from "@/lib/registrationInvite";
import { PublicRegistrationClient } from "@/components/sevaks/PublicRegistrationClient";
import { FormPageSkeleton } from "@/components/ui/PageSkeletons";

async function PublicRegistrationLoader({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  await connection();
  const { token } = await params;
  const check = await validateInviteToken(token);

  if (!check.valid) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-black flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl bg-white dark:bg-[#111] border border-slate-200 dark:border-zinc-800 p-8 text-center space-y-3 shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-zinc-100">
            Registration Link Unavailable
          </h1>
          <p className="text-xs leading-relaxed text-slate-500 dark:text-zinc-400">
            {check.error}
          </p>
        </div>
      </div>
    );
  }

  const masters = await loadRegistrationMasters();

  return (
    <PublicRegistrationClient
      token={token}
      talimBatch={check.invite.talimBatch}
      label={check.invite.label || `Batch ${check.invite.talimBatch} Registration`}
      masters={masters}
    />
  );
}

export default function PublicRegistrationPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 dark:bg-black p-4 sm:p-8">
          <div className="max-w-5xl mx-auto">
            <FormPageSkeleton />
          </div>
        </div>
      }
    >
      <PublicRegistrationLoader params={params} />
    </Suspense>
  );
}
