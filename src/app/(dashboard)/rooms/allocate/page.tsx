"use client";
import { useState, useEffect, useCallback } from "react";
import * as XLSX from "xlsx";
import { addDays, addMonths } from "date-fns";
import { useBatch } from "@/context/BatchContext";
import { ROOM_ALLOCATION_CRITERIA } from "@/lib/engines/roomAllocator";
import { Pagination } from "@/components/ui/Pagination";
import { BedDouble, Upload, Wand2, UserCheck, History, Trash2, Plus } from "lucide-react";

export default function RoomManagementPage() {
  const { selectedBatch } = useBatch();
  const [tab, setTab] = useState<"master" | "allocate" | "leader" | "history">("master");
  const [rooms, setRooms] = useState<any[]>([]);
  const [sevaks, setSevaks] = useState<any[]>([]);
  const [allocHistory, setAllocHistory] = useState<any[]>([]);
  const [leaderHistory, setLeaderHistory] = useState<any[]>([]);
  const [page, setPage] = useState(1);

  // Room Master Form
  const [roomForm, setRoomForm] = useState({
    roomConfiguration: "",
    floor: "",
    side: "Left Wing",
    roomNumber: "",
    roomOccupancy: 3,
    bedCount: 2,
    beddingCount: 1,
  });

  // Manual Allocation Form
  const [manualForm, setManualForm] = useState({
    sevakId: "",
    roomId: "",
    sleepingType: "Bed",
    durationLabel: "1 Month",
    startDate: new Date().toISOString().slice(0, 10),
    endDate: addMonths(new Date(), 1).toISOString().slice(0, 10),
  });

  // Auto Allocation State
  const [selectedCriteria, setSelectedCriteria] = useState<string[]>([
    "Different from Previous Roommates",
    "Room Vyavastha (Bed / Bedding)",
    "Kshetra",
  ]);
  const [autoDuration, setAutoDuration] = useState("1 Month");
  const [reshuffleAll, setReshuffleAll] = useState(false);

  // Room Leader Form
  const [selectedLeaderRoomId, setSelectedLeaderRoomId] = useState("");
  const [selectedLeaderSevakId, setSelectedLeaderSevakId] = useState("");

  const refreshAll = useCallback(async () => {
    const [rRes, sRes, ahRes, lhRes] = await Promise.all([
      fetch("/api/rooms").then((r) => r.json()),
      fetch(`/api/sevaks?page=1&limit=100&batch=${encodeURIComponent(selectedBatch)}`).then((r) => r.json()),
      fetch("/api/rooms/allocate").then((r) => r.json()),
      fetch("/api/rooms/leader").then((r) => r.json()),
    ]);
    setRooms(Array.isArray(rRes) ? rRes : []);
    setSevaks(sRes.sevaks || []);
    setAllocHistory(Array.isArray(ahRes) ? ahRes : []);
    setLeaderHistory(Array.isArray(lhRes) ? lhRes : []);
  }, [selectedBatch]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const computeEndDate = (startIso: string, dur: string) => {
    const base = new Date(startIso);
    if (dur === "15 Days") return addDays(base, 15).toISOString().slice(0, 10);
    if (dur === "2 Months") return addMonths(base, 2).toISOString().slice(0, 10);
    return addMonths(base, 1).toISOString().slice(0, 10);
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    await fetch("/api/rooms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(roomForm),
    });
    setRoomForm({ ...roomForm, roomNumber: "" });
    refreshAll();
  };

  // Bulk CSV / Excel Upload Parser
  const handleBulkUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer);
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(sheet);

    const res = await fetch("/api/rooms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bulkRooms: rows }),
    });
    const result = await res.json();
    alert(
      `Imported ${result.insertedCount} rooms.` +
        (result.errors?.length ? `\nWarnings:\n${result.errors.join("\n")}` : "")
    );
    refreshAll();
  };

  const handleManualAllocate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/rooms/allocate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "Manual", ...manualForm }),
    });
    const data = await res.json();
    if (!res.ok) alert(data.error);
    else {
      alert("Room allocated successfully.");
      refreshAll();
    }
  };

  const handleAutoAllocate = async () => {
    const startDate = new Date().toISOString();
    const endDate = computeEndDate(startDate, autoDuration);
    const res = await fetch("/api/rooms/allocate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "Automatic",
        selectedCriteria,
        durationLabel: autoDuration,
        startDate,
        endDate,
        reshuffleAll,
        talimBatch: selectedBatch,
      }),
    });
    const data = await res.json();
    if (!res.ok) alert(data.error);
    else {
      alert(`Automatically allocated ${data.allocatedCount} Sevaks.`);
      refreshAll();
    }
  };

  const handleSaveRoomLeader = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/rooms/leader", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ roomId: selectedLeaderRoomId, sevakId: selectedLeaderSevakId }),
    });
    const data = await res.json();
    if (!res.ok) alert(data.error);
    else {
      alert("Room Leader updated.");
      refreshAll();
    }
  };

  const PAGE_SIZE = 10;
  const paginatedRooms = rooms.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const activeRoomForLeader = rooms.find((r) => r._id === selectedLeaderRoomId);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Room Master & Allocation</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Configure Bed/Bedding capacities, run 16-criteria auto-allocation, and assign Room Leaders.
        </p>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          { id: "master", label: "1. Room Master & Bulk Upload", icon: BedDouble },
          { id: "allocate", label: "2. Manual & Auto Allocation", icon: Wand2 },
          { id: "leader", label: "3. Room Leader Assignment", icon: UserCheck },
          { id: "history", label: "4. Allocation & Leader History", icon: History },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id as any)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition ${
                tab === t.id
                  ? "bg-blue-600 text-white"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: ROOM MASTER */}
      {tab === "master" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form onSubmit={handleCreateRoom} className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900">Add Room Manually</h2>
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 cursor-pointer hover:underline">
                  <Upload className="w-3.5 h-3.5" />
                  Bulk CSV/XLSX
                  <input type="file" accept=".csv,.xlsx,.xls" onChange={handleBulkUpload} className="hidden" />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold text-slate-700">Floor *</label>
                  <input
                    required
                    placeholder="3rd Floor"
                    value={roomForm.floor}
                    onChange={(e) => setRoomForm({ ...roomForm, floor: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-700">Room Number *</label>
                  <input
                    required
                    placeholder="301"
                    value={roomForm.roomNumber}
                    onChange={(e) => setRoomForm({ ...roomForm, roomNumber: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-700">Side / Wing</label>
                  <select
                    value={roomForm.side}
                    onChange={(e) => setRoomForm({ ...roomForm, side: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  >
                    <option value="Left Wing">Left Wing</option>
                    <option value="Right Wing">Right Wing</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-700">Max Occupancy *</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={roomForm.roomOccupancy}
                    onChange={(e) => setRoomForm({ ...roomForm, roomOccupancy: Number(e.target.value) })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-700">Bed Count *</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={roomForm.bedCount}
                    onChange={(e) => setRoomForm({ ...roomForm, bedCount: Number(e.target.value) })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-700">Bedding Count *</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={roomForm.beddingCount}
                    onChange={(e) => setRoomForm({ ...roomForm, beddingCount: Number(e.target.value) })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
              </div>

              <div className="p-2.5 rounded-lg bg-blue-50 text-blue-800 text-xs font-semibold flex justify-between">
                <span>Total Sleeping Capacity (Bed + Bedding):</span>
                <span>{roomForm.bedCount + roomForm.beddingCount}</span>
              </div>

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Plus className="w-4 h-4" /> Save Room
              </button>
            </form>

            {/* Room List Table (Floor placed right after Sr. No + Delete action) */}
            <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/60 text-[11px] font-semibold uppercase text-slate-500">
                      <th className="py-3 px-4">Sr. No</th>
                      <th className="py-3 px-4">Floor</th>
                      <th className="py-3 px-4">Room No</th>
                      <th className="py-3 px-4">Side</th>
                      <th className="py-3 px-4">Beds (Avail/Tot)</th>
                      <th className="py-3 px-4">Bedding (Avail/Tot)</th>
                      <th className="py-3 px-4">Total Cap</th>
                      <th className="py-3 px-4">Leader</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {paginatedRooms.map((r, i) => (
                      <tr key={r._id} className="hover:bg-slate-50/80">
                        <td className="py-3 px-4">{(page - 1) * PAGE_SIZE + i + 1}</td>
                        <td className="py-3 px-4 font-medium">{r.floor}</td>
                        <td className="py-3 px-4 font-bold text-blue-600">{r.roomNumber}</td>
                        <td className="py-3 px-4">{r.side || "—"}</td>
                        <td className="py-3 px-4">
                          {r.availableBeds} / {r.bedCount}
                        </td>
                        <td className="py-3 px-4">
                          {r.availableBedding} / {r.beddingCount}
                        </td>
                        <td className="py-3 px-4 font-semibold">{r.totalSleepingCapacity}</td>
                        <td className="py-3 px-4 text-emerald-700 font-medium">
                          {r.activeLeader?.sevakName || "—"}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={async () => {
                              if (!confirm(`Delete Room ${r.roomNumber}?`)) return;
                              await fetch(`/api/rooms?id=${r._id}`, { method: "DELETE" });
                              refreshAll();
                            }}
                            title="Delete Room"
                            className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination
                page={page}
                totalPages={Math.ceil(rooms.length / PAGE_SIZE)}
                totalItems={rooms.length}
                onPageChange={setPage}
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: MANUAL & AUTO ALLOCATION */}
      {tab === "allocate" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Manual Room Selection */}
          <form onSubmit={handleManualAllocate} className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-4 h-fit">
            <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2">
              2.1 Manual Room Selection
            </h2>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-700">Select Sevak *</label>
                <select
                  required
                  value={manualForm.sevakId}
                  onChange={(e) => setManualForm({ ...manualForm, sevakId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                >
                  <option value="">Choose Sevak...</option>
                  {sevaks.map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.ytkId} - {s.personal?.firstName} {s.personal?.lastName}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700">Select Room *</label>
                  <select
                    required
                    value={manualForm.roomId}
                    onChange={(e) => setManualForm({ ...manualForm, roomId: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="">Choose Room...</option>
                    {rooms.map((r) => (
                      <option key={r._id} value={r._id}>
                        Room {r.roomNumber} (Beds: {r.availableBeds}, Bedding: {r.availableBedding})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Sleeping Type *</label>
                  <select
                    value={manualForm.sleepingType}
                    onChange={(e) => setManualForm({ ...manualForm, sleepingType: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="Bed">Bed</option>
                    <option value="Bedding">Bedding</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700">Duration</label>
                  <select
                    value={manualForm.durationLabel}
                    onChange={(e) => {
                      const dur = e.target.value;
                      setManualForm({
                        ...manualForm,
                        durationLabel: dur,
                        endDate: dur === "Custom" ? manualForm.endDate : computeEndDate(manualForm.startDate, dur),
                      });
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="15 Days">15 Days</option>
                    <option value="1 Month">1 Month</option>
                    <option value="2 Months">2 Months</option>
                    <option value="Custom">Custom Duration</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">Start Date</label>
                  <input
                    type="date"
                    value={manualForm.startDate}
                    onChange={(e) => setManualForm({ ...manualForm, startDate: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">End Date</label>
                  <input
                    type="date"
                    value={manualForm.endDate}
                    onChange={(e) => setManualForm({ ...manualForm, endDate: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                  />
                </div>
              </div>
            </div>
            <button
              type="submit"
              className="w-full rounded-xl bg-blue-600 py-2.5 text-xs font-semibold text-white hover:bg-blue-700"
            >
              Allocate Room Manually
            </button>
          </form>

          {/* 16-Criteria Automatic Allocation */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
            <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2">
              2.2 Automatic Room Allocation (16 Criteria)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto p-3 rounded-xl bg-slate-50 border border-slate-200">
              {ROOM_ALLOCATION_CRITERIA.map((crit) => {
                const checked = selectedCriteria.includes(crit);
                return (
                  <label key={crit} className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedCriteria((prev) =>
                          checked ? prev.filter((c) => c !== crit) : [...prev, crit]
                        )
                      }
                      className="mt-0.5 rounded border-slate-300 text-blue-600"
                    />
                    <span>{crit}</span>
                  </label>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Stay Duration</label>
                <select
                  value={autoDuration}
                  onChange={(e) => setAutoDuration(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                >
                  <option value="15 Days">15 Days</option>
                  <option value="1 Month">1 Month</option>
                  <option value="2 Months">2 Months</option>
                </select>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-amber-700">
                <input
                  type="checkbox"
                  checked={reshuffleAll}
                  onChange={(e) => setReshuffleAll(e.target.checked)}
                  className="rounded border-slate-300 text-amber-600"
                />
                Reshuffle All Active Rooms
              </label>
            </div>

            <button
              type="button"
              onClick={handleAutoAllocate}
              className="w-full rounded-xl bg-emerald-600 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              Run Automatic Room Allocation
            </button>
          </div>
        </div>
      )}

      {/* TAB 3: ROOM LEADER ASSIGNMENT */}
      {tab === "leader" && (
        <form onSubmit={handleSaveRoomLeader} className="max-w-xl bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
          <h2 className="text-sm font-bold text-slate-900">2.3 Assign / Replace Room Leader</h2>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Select Room Number *</label>
            <select
              required
              value={selectedLeaderRoomId}
              onChange={(e) => {
                setSelectedLeaderRoomId(e.target.value);
                setSelectedLeaderSevakId("");
              }}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            >
              <option value="">Choose Room...</option>
              {rooms.map((r) => (
                <option key={r._id} value={r._id}>
                  Room {r.roomNumber} ({r.occupants?.length || 0} allocated Sevaks)
                </option>
              ))}
            </select>
          </div>

          {activeRoomForLeader && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Select Room Leader (Only currently allocated Sevaks shown)
              </label>
              <select
                value={selectedLeaderSevakId}
                onChange={(e) => setSelectedLeaderSevakId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              >
                <option value="">-- Remove Active Leader --</option>
                {activeRoomForLeader.occupants.map((occ: any) => (
                  <option key={occ.sevakId?._id} value={occ.sevakId?._id}>
                    {occ.sevakId?.ytkId} - {occ.sevakId?.personal?.firstName} {occ.sevakId?.personal?.lastName} ({occ.sleepingType})
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            type="submit"
            disabled={!selectedLeaderRoomId}
            className="rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-40"
          >
            Save Room Leader
          </button>
        </form>
      )}

      {/* TAB 4: ALLOCATION & LEADER AUDIT HISTORY */}
      {tab === "history" && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-x-auto">
            <div className="p-4 border-b border-slate-200 font-bold text-sm text-slate-900">
              Room Allocation Audit Log
            </div>
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="py-2.5 px-4">Sevak</th>
                  <th className="py-2.5 px-4">Previous Room / Type</th>
                  <th className="py-2.5 px-4">New Room / Type</th>
                  <th className="py-2.5 px-4">Mode</th>
                  <th className="py-2.5 px-4">Duration</th>
                  <th className="py-2.5 px-4">Updated By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {allocHistory.map((h) => (
                  <tr key={h._id}>
                    <td className="py-2.5 px-4 font-medium">
                      {h.sevakName} ({h.sevakYtkId})
                    </td>
                    <td className="py-2.5 px-4 text-slate-500">
                      {h.previousRoom ? `${h.previousRoom} (${h.previousSleepingType})` : "—"}
                    </td>
                    <td className="py-2.5 px-4 font-semibold text-blue-600">
                      {h.newRoom} ({h.newSleepingType})
                    </td>
                    <td className="py-2.5 px-4">{h.allocationType}</td>
                    <td className="py-2.5 px-4">{h.duration}</td>
                    <td className="py-2.5 px-4 text-slate-500">{h.updatedBy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-x-auto">
            <div className="p-4 border-b border-slate-200 font-bold text-sm text-slate-900">
              Room Leader Assignment History
            </div>
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="py-2.5 px-4">Room No</th>
                  <th className="py-2.5 px-4">Previous Leader</th>
                  <th className="py-2.5 px-4">New Leader</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4">Assigned By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {leaderHistory.map((lh) => (
                  <tr key={lh._id}>
                    <td className="py-2.5 px-4 font-bold">{lh.roomNumber}</td>
                    <td className="py-2.5 px-4 text-slate-500">{lh.previousLeaderName || "—"}</td>
                    <td className="py-2.5 px-4 font-semibold text-emerald-700">
                      {lh.sevakName} ({lh.sevakYtkId})
                    </td>
                    <td className="py-2.5 px-4">{lh.isActive ? "Active" : "Ended"}</td>
                    <td className="py-2.5 px-4 text-slate-500">{lh.updatedBy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}