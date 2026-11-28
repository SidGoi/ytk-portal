"use client";
import { useState, useEffect, use } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { ArrowLeft, Save, UserCheck, Phone, MapPin, BookOpen } from "lucide-react";

export default function SevakProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [sevak, setSevak] = useState<any | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch(`/api/sevaks/${id}`)
      .then((r) => r.json())
      .then((data) => setSevak(data));
  }, [id]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await fetch(`/api/sevaks/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status: sevak.status,
        personal: sevak.personal,
        contact: sevak.contact,
        satsang: sevak.satsang,
      }),
    });
    setSaving(false);
    alert("Sevak profile updated.");
    router.refresh();
  };

  if (!sevak) return <div className="p-6 text-xs text-slate-500">Loading Sevak profile...</div>;

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => router.push("/sevaks")}
            className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50"
          >
            <ArrowLeft className="w-4 h-4 text-slate-600" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-slate-900">
                {sevak.personal?.firstName} {sevak.personal?.middleName} {sevak.personal?.lastName}
              </h1>
              <span className="rounded-lg bg-blue-50 px-2.5 py-0.5 text-xs font-mono font-bold text-blue-700">
                {sevak.ytkId}
              </span>
            </div>
            <p className="text-xs text-slate-500">Roll No: {sevak.rollNo}</p>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          {saving ? "Saving..." : "Save Changes"}
        </button>
      </div>

      {/* Photos & Status */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-blue-600" /> Arrival Status & Photos
          </h2>
          <div className="space-y-2">
            {["Not Arrived", "Arrived", "Not Complete"].map((st) => (
              <label key={st} className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="radio"
                  checked={sevak.status === st}
                  onChange={() => setSevak({ ...sevak, status: st })}
                  className="text-blue-600"
                />
                {st}
              </label>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3 pt-2">
            {sevak.personal?.sevakPhotoUrl && (
              <img
                src={sevak.personal.sevakPhotoUrl}
                alt="Sevak"
                className="w-full h-28 object-cover rounded-xl border border-slate-200"
              />
            )}
            {sevak.personal?.latestPhotoUrl && (
              <img
                src={sevak.personal.latestPhotoUrl}
                alt="Latest"
                className="w-full h-28 object-cover rounded-xl border border-slate-200"
              />
            )}
          </div>
        </div>

        {/* Personal & Contact */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-3">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Phone className="w-4 h-4 text-blue-600" /> Personal & Primary Contact
          </h2>
          <div className="space-y-2.5 text-xs">
            <div>
              <label className="font-semibold text-slate-600 block mb-1">First Name</label>
              <input
                value={sevak.personal?.firstName || ""}
                onChange={(e) =>
                  setSevak({ ...sevak, personal: { ...sevak.personal, firstName: e.target.value } })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-600 block mb-1">Last Name</label>
              <input
                value={sevak.personal?.lastName || ""}
                onChange={(e) =>
                  setSevak({ ...sevak, personal: { ...sevak.personal, lastName: e.target.value } })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-600 block mb-1">Primary Mobile</label>
              <input
                value={sevak.contact?.primary?.mobileNo || ""}
                onChange={(e) =>
                  setSevak({
                    ...sevak,
                    contact: {
                      ...sevak.contact,
                      primary: { ...sevak.contact?.primary, mobileNo: e.target.value },
                    },
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
            <p className="text-slate-500 pt-1">
              Birth Date:{" "}
              <span className="font-semibold text-slate-800">
                {sevak.personal?.birthDate ? format(new Date(sevak.personal.birthDate), "dd-MM-yyyy") : "—"}
              </span>
            </p>
          </div>
        </div>

        {/* Satsang & Address Summary */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-3">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <MapPin className="w-4 h-4 text-blue-600" /> Satsang & Address
          </h2>
          <div className="space-y-2.5 text-xs">
            <div>
              <label className="font-semibold text-slate-600 block mb-1">BAPS ID</label>
              <input
                value={sevak.satsang?.bapsId || ""}
                onChange={(e) =>
                  setSevak({ ...sevak, satsang: { ...sevak.satsang, bapsId: e.target.value } })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
            <p className="text-slate-600">
              Current Address: <span className="font-medium text-slate-900">{sevak.addresses?.current?.address || "—"}</span>
            </p>
            <p className="text-slate-600">
              Mandir: <span className="font-medium text-slate-900">{sevak.addresses?.current?.mandir || "—"}</span>
            </p>
            <p className="text-slate-600 flex items-center gap-1 pt-1">
              <BookOpen className="w-3.5 h-3.5 text-slate-400" />
              Height: <span className="font-semibold">{sevak.personal?.height || "—"} ft</span> | Lens:{" "}
              <span className="font-semibold">{sevak.personal?.lensNumber ?? 0}</span>
            </p>
          </div>
        </div>
      </div>
    </form>
  );
}