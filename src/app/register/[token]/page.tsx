import { Suspense } from "react";
import { connection } from "next/server";
import { Lock } from "lucide-react";
import Sevak from "@/models/Sevak";
import {
  loadRegistrationMasters,
  validateInviteToken,
} from "@/lib/registrationInvite";
import { PublicRegistrationClient } from "@/components/sevaks/PublicRegistrationClient";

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

  const [masters, lastRollDoc] = await Promise.all([
    loadRegistrationMasters(),
    Sevak.findOne({ talimBatch: check.invite.talimBatch })
      .sort({ rollNumber: -1 })
      .select("rollNumber")
      .lean<{ rollNumber?: number } | null>(),
  ]);

  const suggestedRollNumber = Number(lastRollDoc?.rollNumber || 0) + 1;

  return (
    <PublicRegistrationClient
      token={token}
      talimBatch={check.invite.talimBatch}
      label={check.invite.label || `Batch ${check.invite.talimBatch} Registration`}
      suggestedRollNumber={suggestedRollNumber}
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
        <div className="min-h-screen bg-slate-50 dark:bg-black flex items-center justify-center p-6 text-xs text-slate-500 dark:text-zinc-400">
          Loading registration form...
        </div>
      }
    >
      <PublicRegistrationLoader params={params} />
    </Suspense>
  );
}
