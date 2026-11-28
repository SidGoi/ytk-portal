"use client";
import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { Pagination } from "@/components/ui/Pagination";
import { UserPlus, Search } from "lucide-react";

export default function SevakDirectoryPage() {
  const [sevaks, setSevaks] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const loadSevaks = useCallback(async () => {
    const res = await fetch(
      `/api/sevaks?page=${page}&search=${encodeURIComponent(search)}&status=${encodeURIComponent(statusFilter)}`
    );
    const data = await res.json();
    setSevaks(data.sevaks || []);
    setTotalPages(data.totalPages || 1);
    setTotal(data.total || 0);
  }, [page, search, statusFilter]);

  useEffect(() => {
    loadSevaks();
  }, [loadSevaks]);

  const updateStatus = async (id: string, status: string) => {
    setSevaks((prev) => prev.map((s) => (s._id === id ? { ...s, status } : s)));
    await fetch(`/api/sevaks/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Sevak Directory</h1>
          <p className="text-xs text-slate-500 mt-0.5">Search Sevaks, view generated YTK IDs, and update arrival status.</p>
        </div>
        <Link
          href="/sevaks/register"
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700"
        >
          <UserPlus className="w-4 h-4" />
          New Registration
        </Link>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search YTK ID, Name, Mobile..."
              className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:border-blue-600 focus:outline-none"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
          >
            <option value="">All Statuses</option>
            <option value="Arrived">Arrived</option>
            <option value="Not Arrived">Not Arrived</option>
            <option value="Not Complete">Not Complete</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/60 text-[11px] font-semibold uppercase text-slate-500">
                <th className="py-3 px-4">Roll No</th>
                <th className="py-3 px-4">YTK ID</th>
                <th className="py-3 px-4">Full Name</th>
                <th className="py-3 px-4">Batch</th>
                <th className="py-3 px-4">City / Kshetra</th>
                <th className="py-3 px-4">Mobile</th>
                <th className="py-3 px-4">Sevak Status (Instant Sync)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {sevaks.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No Sevaks registered yet. Click “New Registration” to add the first Sevak.
                  </td>
                </tr>
              ) : (
                sevaks.map((s) => (
                  <tr key={s._id} className="hover:bg-slate-50/80">
                    <td className="py-3 px-4 font-semibold text-slate-700">{s.rollNo}</td>
                    <td className="py-3 px-4 font-mono font-bold text-blue-600">{s.ytkId}</td>
                    <td className="py-3 px-4 font-medium text-slate-900">
                      {s.personal?.firstName} {s.personal?.middleName} {s.personal?.lastName}
                    </td>
                    <td className="py-3 px-4 text-slate-600">{s.talimBatch?.name || "—"}</td>
                    <td className="py-3 px-4 text-slate-600">
                      {s.addresses?.current?.cityVillage?.name || "—"} / {s.addresses?.talimKshetra?.name || "—"}
                    </td>
                    <td className="py-3 px-4 text-slate-600">{s.contact?.primary?.mobileNo || "—"}</td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        {["Not Arrived", "Arrived", "Not Complete"].map((st) => (
                          <label key={st} className="inline-flex items-center gap-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={s.status === st}
                              onChange={() => updateStatus(s._id, st)}
                              className="rounded border-slate-300 text-blue-600"
                            />
                            <span
                              className={`text-[11px] font-medium ${
                                s.status === st
                                  ? st === "Arrived"
                                    ? "text-emerald-700"
                                    : st === "Not Complete"
                                    ? "text-amber-700"
                                    : "text-rose-700"
                                  : "text-slate-500"
                              }`}
                            >
                              {st}
                            </span>
                          </label>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <Pagination page={page} totalPages={totalPages} totalItems={total} onPageChange={setPage} />
      </div>
    </div>
  );
}