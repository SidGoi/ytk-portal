"use client";
import { useState, useEffect, useCallback } from "react";
import { SEATING_CRITERIA } from "@/lib/engines/seatingAllocator";
import { Grid3X3, Plus, Wand2, Save, Pin, Ban, RotateCcw } from "lucide-react";

export default function SeatingArrangementPage() {
  const [layouts, setLayouts] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);
  const [sevaks, setSevaks] = useState<any[]>([]);
  const [activeLayout, setActiveLayout] = useState<any | null>(null);

  // New Classroom Map Form
  const [mapName, setMapName] = useState("");
  const [selectedBatch, setSelectedBatch] = useState("");
  const [sectionsCount, setSectionsCount] = useState(2);
  const [rows, setRows] = useState([
    { rowLabel: "A", sectionCounts: [4, 4] },
    { rowLabel: "B", sectionCounts: [4, 4] },
    { rowLabel: "C", sectionCounts: [4, 4] },
  ]);

  // Pre-Allocation Setup
  const [selectedCriteria, setSelectedCriteria] = useState<string[]>([
    "Height",
    "Lens Number (Spectacles / Vision)",
    "Area / Kshetra",
  ]);
  const [restrictionInput, setRestrictionInput] = useState("");
  const [negativeRestrictions, setNegativeRestrictions] = useState<number[][]>([]);
  const [draggedSeatId, setDraggedSeatId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const [lRes, bRes, sRes] = await Promise.all([
      fetch("/api/seating").then((r) => r.json()),
      fetch("/api/masters/TALIM_BATCH").then((r) => r.json()),
      fetch("/api/sevaks?page=1").then((r) => r.json()),
    ]);
    const list = Array.isArray(lRes) ? lRes : [];
    setLayouts(list);
    setBatches(Array.isArray(bRes) ? bRes : []);
    setSevaks(sRes.sevaks || []);
    if (list.length > 0 && !activeLayout) {
      setActiveLayout(list[0]);
      setNegativeRestrictions(list[0].negativeRestrictions || []);
    }
  }, [activeLayout]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSectionsChange = (count: number) => {
    setSectionsCount(count);
    setRows((prev) =>
      prev.map((r) => ({
        ...r,
        sectionCounts: Array.from({ length: count }, (_, idx) => r.sectionCounts[idx] ?? 4),
      }))
    );
  };

  const addRow = () => {
    const nextChar = String.fromCharCode(65 + rows.length);
    setRows([...rows, { rowLabel: nextChar, sectionCounts: Array(sectionsCount).fill(4) }]);
  };

  const handleCreateMap = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/seating", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "CREATE_MAP",
        name: mapName,
        talimBatch: selectedBatch,
        sectionsCount,
        rows,
      }),
    });
    const created = await res.json();
    if (created?._id) {
      setMapName("");
      setActiveLayout(created);
      setNegativeRestrictions([]);
      loadData();
    }
  };

  const addRestrictionGroup = () => {
    const rolls = restrictionInput
      .split(",")
      .map((n) => Number(n.trim()))
      .filter((n) => !isNaN(n) && n > 0);
    if (rolls.length >= 2) {
      setNegativeRestrictions([...negativeRestrictions, rolls]);
      setRestrictionInput("");
    }
  };

  const handleAutoGenerate = async () => {
    if (!activeLayout) return;
    const res = await fetch("/api/seating", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "AUTO_ALLOCATE",
        layoutId: activeLayout._id,
        seats: activeLayout.seats,
        negativeRestrictions,
        selectedCriteria,
      }),
    });
    const updated = await res.json();
    setActiveLayout(updated);
  };

  // Drag-and-Drop Seat Swapping
  const handleDropOnSeat = (targetSeatId: string) => {
    if (!draggedSeatId || draggedSeatId === targetSeatId || !activeLayout) return;
    const updatedSeats = [...activeLayout.seats];
    const srcIdx = updatedSeats.findIndex((s) => s.seatId === draggedSeatId);
    const dstIdx = updatedSeats.findIndex((s) => s.seatId === targetSeatId);
    if (srcIdx === -1 || dstIdx === -1) return;

    if (updatedSeats[dstIdx].status !== "Available") return;

    const tempRoll = updatedSeats[srcIdx].assignedRollNo;
    const tempSevak = updatedSeats[srcIdx].assignedSevakId;
    updatedSeats[srcIdx].assignedRollNo = updatedSeats[dstIdx].assignedRollNo;
    updatedSeats[srcIdx].assignedSevakId = updatedSeats[dstIdx].assignedSevakId;
    updatedSeats[dstIdx].assignedRollNo = tempRoll;
    updatedSeats[dstIdx].assignedSevakId = tempSevak;

    setActiveLayout({ ...activeLayout, seats: updatedSeats });
    setDraggedSeatId(null);
  };

  // Assign unassigned roll number directly into an empty seat
  const handleAssignRollToSeat = (seatId: string, rollStr: string) => {
    if (!activeLayout) return;
    const roll = Number(rollStr);
    const sevakObj = sevaks.find((sv) => sv.rollNo === roll);
    const updatedSeats = activeLayout.seats.map((s: any) =>
      s.seatId === seatId
        ? { ...s, assignedRollNo: roll || null, assignedSevakId: sevakObj?._id || null }
        : s
    );
    setActiveLayout({ ...activeLayout, seats: updatedSeats });
  };

  const toggleSeatPin = (seatId: string) => {
    const updatedSeats = activeLayout.seats.map((s: any) =>
      s.seatId === seatId ? { ...s, isPinned: !s.isPinned } : s
    );
    setActiveLayout({ ...activeLayout, seats: updatedSeats });
  };

  const cycleSeatStatus = (seatId: string) => {
    const order = ["Available", "Reserved", "Blocked"];
    const updatedSeats = activeLayout.seats.map((s: any) => {
      if (s.seatId !== seatId) return s;
      const nextStatus = order[(order.indexOf(s.status) + 1) % order.length];
      return {
        ...s,
        status: nextStatus,
        assignedRollNo: nextStatus === "Available" ? s.assignedRollNo : null,
        assignedSevakId: nextStatus === "Available" ? s.assignedSevakId : null,
      };
    });
    setActiveLayout({ ...activeLayout, seats: updatedSeats });
  };

  const handleSaveLayout = async () => {
    if (!activeLayout) return;
    await fetch("/api/seating", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "SAVE_LAYOUT",
        layoutId: activeLayout._id,
        seats: activeLayout.seats,
        negativeRestrictions,
      }),
    });
    alert("Seating layout saved to database.");
  };

  const assignedRolls = new Set(
    (activeLayout?.seats || []).filter((s: any) => s.assignedRollNo).map((s: any) => s.assignedRollNo)
  );
  const unassignedSevaks = sevaks.filter((sv) => !assignedRolls.has(sv.rollNo));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Classroom Seating Arrangement</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Define custom aisle layouts, configure negative constraints, auto-allocate, and drag-and-drop seats.
          </p>
        </div>

        {layouts.length > 0 && (
          <select
            value={activeLayout?._id || ""}
            onChange={(e) => {
              const found = layouts.find((l) => l._id === e.target.value);
              setActiveLayout(found || null);
              setNegativeRestrictions(found?.negativeRestrictions || []);
            }}
            className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold"
          >
            {layouts.map((l) => (
              <option key={l._id} value={l._id}>
                {l.name} ({l.talimBatch?.name})
              </option>
            ))}
          </select>
        )}
      </div>

      {/* 1. Custom Classroom Map Definition */}
      <form onSubmit={handleCreateMap} className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Grid3X3 className="w-4 h-4 text-blue-600" />
            1. Define New Classroom Map
          </h2>
          <button
            type="button"
            onClick={addRow}
            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
          >
            <Plus className="w-3.5 h-3.5" /> Add Row ({String.fromCharCode(65 + rows.length)})
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <input
            required
            placeholder="Classroom / Hall Name (e.g. Hall 1)"
            value={mapName}
            onChange={(e) => setMapName(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
          <select
            required
            value={selectedBatch}
            onChange={(e) => setSelectedBatch(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
          >
            <option value="">Select Target Talim Batch *</option>
            {batches.map((b) => (
              <option key={b._id} value={b._id}>
                {b.name}
              </option>
            ))}
          </select>
          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-slate-700 whitespace-nowrap">Sections / Aisles:</label>
            <input
              type="number"
              min={1}
              max={6}
              value={sectionsCount}
              onChange={(e) => handleSectionsChange(Number(e.target.value))}
              className="w-20 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          {rows.map((r, rIdx) => (
            <div key={r.rowLabel} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <p className="text-xs font-bold text-slate-800">Row {r.rowLabel}</p>
              <div className="flex gap-2">
                {r.sectionCounts.map((cnt, sIdx) => (
                  <div key={sIdx}>
                    <span className="block text-[10px] text-slate-500">Block {sIdx + 1}</span>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={cnt}
                      onChange={(e) => {
                        const next = [...rows];
                        next[rIdx].sectionCounts[sIdx] = Number(e.target.value);
                        setRows(next);
                      }}
                      className="w-14 rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                    />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <button
          type="submit"
          className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
        >
          Generate Classroom Grid
        </button>
      </form>

      {/* 2 & 3. Pre-Allocation Controls & Interactive Visual Seating Chart */}
      {activeLayout && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Negative Constraints */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Members Not Come Together (Adjacency Restrictions)</h3>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={restrictionInput}
                  onChange={(e) => setRestrictionInput(e.target.value)}
                  placeholder="Enter comma-separated Roll Nos (e.g. 1, 5, 18)"
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={addRestrictionGroup}
                  className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  Add Pair
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {negativeRestrictions.map((grp, i) => (
                  <span
                    key={i}
                    className="inline-flex items-center gap-2 rounded-full bg-rose-50 border border-rose-200 px-3 py-1 text-xs font-medium text-rose-700"
                  >
                    Rolls: {grp.join(", ")}
                    <button
                      type="button"
                      onClick={() => setNegativeRestrictions(negativeRestrictions.filter((_, idx) => idx !== i))}
                      className="font-bold hover:text-rose-900"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            </div>

            {/* Distribution Criteria */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Distribution Criteria Checkboxes</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {SEATING_CRITERIA.map((crit) => {
                  const checked = selectedCriteria.includes(crit);
                  return (
                    <label key={crit} className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedCriteria((prev) =>
                            checked ? prev.filter((c) => c !== crit) : [...prev, crit]
                          )
                        }
                        className="rounded border-slate-300 text-blue-600"
                      />
                      {crit}
                    </label>
                  );
                })}
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleAutoGenerate}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  Generate Allocation
                </button>
                <button
                  type="button"
                  onClick={handleSaveLayout}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <Save className="w-3.5 h-3.5" />
                  Save Seating Layout
                </button>
              </div>
            </div>
          </div>

          {/* 4. Visual Chart (Displays ONLY Seat ID on top & Roll Number below; supports Drag-and-Drop) */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-5 overflow-x-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Visual Seating Chart — {activeLayout.name} (Drag seats to swap, click Pin to lock)
              </h3>
              <div className="flex items-center gap-4 text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <span className="w-3 h-3 rounded bg-blue-50 border border-blue-300 inline-block" /> Assigned
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-3 h-3 rounded bg-amber-50 border border-amber-400 inline-block" /> Pinned
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-3 h-3 rounded bg-rose-100 border border-rose-300 inline-block" /> Reserved / Blocked
                </span>
              </div>
            </div>

            <div className="space-y-4 min-w-max">
              {activeLayout.rows.map((r: any, rIdx: number) => (
                <div key={r.rowLabel} className="flex items-center gap-8">
                  <span className="w-6 text-xs font-bold text-slate-400">{r.rowLabel}</span>
                  {Array.from({ length: activeLayout.sectionsCount }).map((_, secIdx) => {
                    const blockSeats = activeLayout.seats.filter(
                      (s: any) => s.rowIndex === rIdx && s.sectionIndex === secIdx
                    );
                    return (
                      <div key={secIdx} className="flex gap-2 p-2 rounded-xl bg-slate-50 border border-slate-200/70">
                        {blockSeats.map((seat: any) => (
                          <div
                            key={seat.seatId}
                            draggable={seat.status === "Available"}
                            onDragStart={() => setDraggedSeatId(seat.seatId)}
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={() => handleDropOnSeat(seat.seatId)}
                            className={`w-20 rounded-xl border p-2 text-center transition select-none ${
                              seat.status !== "Available"
                                ? "bg-rose-50 border-rose-200 text-rose-700"
                                : seat.isPinned
                                ? "bg-amber-50 border-amber-400 text-amber-900"
                                : seat.assignedRollNo
                                ? "bg-blue-50 border-blue-300 text-blue-900 cursor-grab"
                                : "bg-white border-slate-200 text-slate-600"
                            }`}
                          >
                            {/* Top: Seat ID + Quick Pin/Block Controls */}
                            <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 mb-1">
                              <span>{seat.seatId}</span>
                              <div className="flex gap-1">
                                <button
                                  type="button"
                                  title="Pin / Lock Seat"
                                  onClick={() => toggleSeatPin(seat.seatId)}
                                  className={seat.isPinned ? "text-amber-600" : "text-slate-300 hover:text-slate-600"}
                                >
                                  <Pin className="w-2.5 h-2.5" />
                                </button>
                                <button
                                  type="button"
                                  title="Toggle Available / Reserved / Blocked"
                                  onClick={() => cycleSeatStatus(seat.seatId)}
                                  className="text-slate-300 hover:text-rose-600"
                                >
                                  <Ban className="w-2.5 h-2.5" />
                                </button>
                              </div>
                            </div>

                            {/* Bottom: ONLY Roll Number (or Vacant selector) */}
                            {seat.status !== "Available" ? (
                              <div className="text-[10px] font-semibold py-1">{seat.status}</div>
                            ) : seat.assignedRollNo ? (
                              <div className="flex items-center justify-center gap-1">
                                <span className="text-sm font-extrabold font-mono">{seat.assignedRollNo}</span>
                                <button
                                  type="button"
                                  title="Clear Seat"
                                  onClick={() => handleAssignRollToSeat(seat.seatId, "")}
                                  className="text-slate-400 hover:text-rose-600"
                                >
                                  <RotateCcw className="w-2.5 h-2.5" />
                                </button>
                              </div>
                            ) : (
                              <select
                                value=""
                                onChange={(e) => handleAssignRollToSeat(seat.seatId, e.target.value)}
                                className="w-full text-[10px] border border-slate-200 rounded bg-slate-50 py-0.5"
                              >
                                <option value="">Empty</option>
                                {unassignedSevaks.map((sv) => (
                                  <option key={sv._id} value={sv.rollNo}>
                                    {sv.rollNo}
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>
                        ))}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}