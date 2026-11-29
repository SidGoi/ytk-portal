"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { useBatch } from "@/context/BatchContext";
import { Pagination } from "@/components/ui/Pagination";
import { TableRowsSkeleton } from "@/components/ui/PageSkeletons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { UserPlus, Search, Pencil, Trash2, Loader2, X, Filter } from "lucide-react";

interface MasterItemOption {
  _id: string;
  name: string;
}

interface RoomOption {
  _id: string;
  roomNumber: string;
  floor: string;
}

interface SevakRow {
  _id: string;
  ytkId: string;
  rollNumber?: number;
  rollNo?: number;
  status: string;
  personal?: {
    firstName?: string;
    middleName?: string;
    lastName?: string;
    latestPhotoUrl?: string;
    sevakPhotoUrl?: string;
  };
  addresses?: {
    current?: {
      cityVillage?: string | { name?: string };
    };
    talimKshetra?: string | { _id?: string; name?: string };
  };
  contact?: {
    primary?: {
      mobileNo?: string;
    };
  };
  roomAllocation?: {
    roomId?: string;
    roomNumber: string;
    sleepingType: string;
  } | null;
}

export default function SevakDirectoryPage() {
  const { selectedBatch } = useBatch();
  const [sevaks, setSevaks] = useState<SevakRow[]>([]);
  const [kshetras, setKshetras] = useState<MasterItemOption[]>([]);
  const [kshetraMap, setKshetraMap] = useState<Record<string, string>>({});
  const [cities, setCities] = useState<string[]>([]);
  const [rooms, setRooms] = useState<RoomOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  // Filters
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [kshetraFilter, setKshetraFilter] = useState("");
  const [cityFilter, setCityFilter] = useState("");
  const [roomFilter, setRoomFilter] = useState("");
  const [sortBy, setSortBy] = useState("newest");

  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    name: string;
    ytkId?: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchSevaks = useCallback(async () => {
    const params = new URLSearchParams();
    params.set("page", String(page));
    if (selectedBatch) params.set("batch", selectedBatch);
    if (search.trim()) params.set("search", search.trim());
    if (statusFilter) params.set("status", statusFilter);
    if (kshetraFilter) params.set("kshetra", kshetraFilter);
    if (cityFilter) params.set("city", cityFilter);
    if (roomFilter) params.set("room", roomFilter);
    if (sortBy) params.set("sort", sortBy);

    const res = await fetch(`/api/sevaks?${params.toString()}`);
    if (!res.ok) throw new Error("Failed to load Sevaks");
    return (await res.json()) as {
      sevaks?: SevakRow[];
      totalPages?: number;
      total?: number;
      cities?: string[];
    };
  }, [page, selectedBatch, search, statusFilter, kshetraFilter, cityFilter, roomFilter, sortBy]);

  const reloadSevaks = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchSevaks();
      setSevaks(data.sevaks || []);
      setTotalPages(data.totalPages || 1);
      setTotal(data.total || 0);
      if (Array.isArray(data.cities)) setCities(data.cities);
    } catch {
      toast.error("Failed to load Sevaks.");
    } finally {
      setLoading(false);
    }
  }, [fetchSevaks]);

  useEffect(() => {
    let active = true;
    fetchSevaks()
      .then((data) => {
        if (!active) return;
        setSevaks(data.sevaks || []);
        setTotalPages(data.totalPages || 1);
        setTotal(data.total || 0);
        if (Array.isArray(data.cities)) setCities(data.cities);
      })
      .catch(() => {
        if (active) toast.error("Failed to load Sevaks.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchSevaks]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/masters/KSHETRA").then((r) => (r.ok ? r.json() : [])),
      fetch("/api/room").then((r) => (r.ok ? r.json() : [])),
    ])
      .then(([kshetraItems, roomItems]) => {
        if (!active) return;
        if (Array.isArray(kshetraItems)) {
          const valid = (kshetraItems as MasterItemOption[]).filter(
            (i) => i?._id && i?.name
          );
          setKshetras(valid);
          const map: Record<string, string> = {};
          for (const item of valid) map[String(item._id)] = item.name;
          setKshetraMap(map);
        }
        if (Array.isArray(roomItems)) {
          setRooms(roomItems as RoomOption[]);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const hasActiveFilters = Boolean(
    search.trim() ||
      statusFilter ||
      kshetraFilter ||
      cityFilter ||
      roomFilter ||
      sortBy !== "newest"
  );

  const clearAllFilters = () => {
    setSearch("");
    setStatusFilter("");
    setKshetraFilter("");
    setCityFilter("");
    setRoomFilter("");
    setSortBy("newest");
    setPage(1);
  };

  const updateStatus = async (id: string, status: string, prevStatus: string) => {
    if (status === prevStatus) return;
    setSevaks((prev) => prev.map((s) => (s._id === id ? { ...s, status } : s)));
    try {
      const res = await fetch(`/api/sevaks/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data?.error || "Failed to update status.");
      }
      toast.success(`Status updated to "${status}".`);
    } catch (err: unknown) {
      setSevaks((prev) =>
        prev.map((s) => (s._id === id ? { ...s, status: prevStatus } : s))
      );
      toast.error(err instanceof Error ? err.message : "Failed to update status.");
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/sevaks/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast.error(data?.error || "Failed to delete Sevak.");
        return;
      }
      toast.success(`${deleteTarget.name} deleted successfully.`);
      setDeleteTarget(null);
      reloadSevaks();
    } catch {
      toast.error("Failed to delete Sevak.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Sevak Directory</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {selectedBatch ? `Batch ${selectedBatch}` : "All Batches"} • {total} Sevak
            {total === 1 ? "" : "s"} found
          </p>
        </div>
        <Link href="/sevaks/register">
          <Button className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs cursor-pointer">
            <UserPlus className="w-4 h-4 mr-1.5" />
            New Registration
          </Button>
        </Link>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs">
        {/* Multi-Filter Toolbar */}
        <div className="p-4 border-b border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search YTK ID, Roll No, Name, Mobile, City..."
                className="pl-9 h-9 text-xs"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-lg border border-slate-300 px-3 text-xs bg-white"
            >
              <option value="">All Statuses</option>
              <option value="Arrived">Arrived</option>
              <option value="Not Arrived">Not Arrived</option>
              <option value="Not Complete">Not Complete</option>
            </select>

            <select
              value={kshetraFilter}
              onChange={(e) => {
                setKshetraFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-lg border border-slate-300 px-3 text-xs bg-white max-w-[180px]"
            >
              <option value="">All Kshetras</option>
              {kshetras.map((k) => (
                <option key={k._id} value={k._id}>
                  {k.name}
                </option>
              ))}
            </select>

            <select
              value={cityFilter}
              onChange={(e) => {
                setCityFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-lg border border-slate-300 px-3 text-xs bg-white max-w-[180px]"
            >
              <option value="">All Cities / Villages</option>
              {cities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={roomFilter}
              onChange={(e) => {
                setRoomFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-lg border border-slate-300 px-3 text-xs bg-white max-w-[170px]"
            >
              <option value="">All Rooms</option>
              <option value="UNALLOCATED">Unallocated (No Room)</option>
              {rooms.map((r) => (
                <option key={r._id} value={r._id}>
                  Room {r.roomNumber} ({r.floor})
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-lg border border-slate-300 px-3 text-xs bg-white"
            >
              <option value="newest">Sort: Newest First</option>
              <option value="rollAsc">Sort: Roll No (Asc)</option>
              <option value="rollDesc">Sort: Roll No (Desc)</option>
              <option value="nameAsc">Sort: Name (A - Z)</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="inline-flex items-center gap-1 h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                Clear
              </button>
            )}
          </div>

          {hasActiveFilters && (
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
              <Filter className="w-3 h-3 text-blue-600" />
              <span>
                Showing {total} matching Sevak{total === 1 ? "" : "s"}
              </span>
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/60 text-[11px] font-semibold uppercase text-slate-500">
                <th className="py-3 px-4">Roll No</th>
                <th className="py-3 px-4">Photo</th>
                <th className="py-3 px-4">YTK ID</th>
                <th className="py-3 px-4">Full Name</th>
                <th className="py-3 px-4">City / Kshetra</th>
                <th className="py-3 px-4">Room</th>
                <th className="py-3 px-4">Mobile</th>
                <th className="py-3 px-4">Sevak Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <TableRowsSkeleton rows={5} cols={9} />
              ) : sevaks.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-400">
                    {hasActiveFilters
                      ? "No Sevaks match the selected filters."
                      : "No Sevaks registered yet. Click \"New Registration\" to add the first Sevak."}
                  </td>
                </tr>
              ) : (
                sevaks.map((s) => {
                  const fullName = `${s.personal?.firstName || ""} ${s.personal?.middleName || ""} ${s.personal?.lastName || ""}`.trim();
                  const avatarUrl = s.personal?.latestPhotoUrl || s.personal?.sevakPhotoUrl;
                  const cityVal = s.addresses?.current?.cityVillage;
                  const cityDisplay =
                    typeof cityVal === "string"
                      ? cityVal
                      : cityVal?.name || "—";
                  const kshetraVal = s.addresses?.talimKshetra;
                  const kshetraDisplay =
                    typeof kshetraVal === "object" && kshetraVal !== null
                      ? kshetraVal.name || "—"
                      : kshetraMap[String(kshetraVal || "")] || kshetraVal || "—";
                  return (
                    <tr key={s._id} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4 font-semibold text-slate-700">
                        {s.rollNumber ?? s.rollNo ?? "—"}
                      </td>
                      <td className="py-3 px-4">
                        {avatarUrl ? (
                          <img
                            src={avatarUrl}
                            alt={fullName}
                            className="w-9 h-9 rounded-full object-cover border border-slate-200"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center font-semibold">
                            {s.personal?.firstName?.[0] || "S"}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono font-semibold text-blue-600">{s.ytkId}</td>
                      <td className="py-3 px-4 font-medium text-slate-900">{fullName}</td>
                      <td className="py-3 px-4 text-slate-600">
                        {cityDisplay || "—"} / {kshetraDisplay || "—"}
                      </td>
                      <td className="py-3 px-4">
                        {s.roomAllocation ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
                            Rm {s.roomAllocation.roomNumber} · {s.roomAllocation.sleepingType}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {s.contact?.primary?.mobileNo || "—"}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          {["Not Arrived", "Arrived", "Not Complete"].map((st) => (
                            <label key={st} className="inline-flex items-center gap-1 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={s.status === st}
                                onChange={() => updateStatus(s._id, st, s.status)}
                                className="rounded border-slate-300 text-blue-600 cursor-pointer"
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
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Link
                            href={`/sevaks/${s._id}`}
                            title="Edit Sevak Profile"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </Link>
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({
                                id: s._id,
                                name: fullName || s.ytkId || "this Sevak",
                                ytkId: s.ytkId,
                              })
                            }
                            title="Delete Sevak"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 cursor-pointer transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <Pagination page={page} totalPages={totalPages} totalItems={total} onPageChange={setPage} />
      </div>

      {/* Delete Confirmation Popup */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeleteTarget(null);
        }}
      >
        <DialogContent showCloseButton={false} className="sm:max-w-md rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-slate-900">
              Delete Sevak
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-600">
              Are you sure you want to delete{" "}
              <span className="font-semibold text-slate-900">
                {deleteTarget?.name}
              </span>
              {deleteTarget?.ytkId ? ` (${deleteTarget.ytkId})` : ""}? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-2 bg-transparent border-0 p-0 m-0 flex-row justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
              className="rounded-xl text-xs cursor-pointer"
            >
              No
            </Button>
            <Button
              type="button"
              disabled={deleting}
              onClick={confirmDelete}
              className="rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs cursor-pointer"
            >
              {deleting && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
              Yes, Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
