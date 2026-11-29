"use client";

import { useState, useEffect, use } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2 } from "lucide-react";
import { SevakRegistrationForm } from "@/components/sevaks/SevakRegistrationForm";

export default function EditSevakPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const [sevak, setSevak] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/sevaks/${id}`)
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok || !data?._id) {
          throw new Error(data?.error || "Sevak not found");
        }
        return data;
      })
      .then((data) => {
        if (active) {
          setSevak(data);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) setError(err?.message || "Failed to load Sevak profile.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-20 text-xs text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
        Loading Sevak profile...
      </div>
    );
  }

  if (error || !sevak) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-4">
        <p className="text-sm font-medium text-slate-800">
          {error || "Sevak not found."}
        </p>
        <button
          type="button"
          onClick={() => router.push("/sevaks")}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Sevak Directory
        </button>
      </div>
    );
  }

  return <SevakRegistrationForm key={String(sevak._id)} initialData={sevak} />;
}
