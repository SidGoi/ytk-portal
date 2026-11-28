"use client";
import { useState, useEffect, useCallback } from "react";
import * as XLSX from "xlsx";
import { format } from "date-fns";
import { SmartDropdown } from "@/components/ui/SmartDropdown";
import { Network, Download, Wand2, Save, Plus, Trash2, PowerOff } from "lucide-react";

export default function GroupAllocationPage() {
  const [batches, setBatches] = useState<any[]>([]);
  const [groupNames, setGroupNames] = useState<any[]>([]);
  const [sevaks, setSevaks] = useState<any[]>([]);
  const [sessions, setSessions] = useState<any[]>([]);
  const [activeSession, setActiveSession] = useState<any | null>(null);

  // Configuration Inputs
  const [talimBatch, setTalimBatch] = useState("");
  const [groupNameMaster, setGroupNameMaster] = useState("");
  const [maxMembersPerGroup, setMaxMembersPerGroup] = useState(13);
  const [timestampDisplay] = useState(() => format(new Date(), "dd/MM/yyyy HH:mm"));
  const [restrictionInput, setRestrictionInput] = useState("");
  const [negativeConstraints, setNegativeConstraints] = useState<number[][]>([]);

  const [criteria, setCriteria] = useState({
    sequentialOverride: false,
    avoidSequentialRolls: true,
    diversifyRoom: true,
    diversifySeating: false,
    diversifyArea: true,
    diversifyExamMarks: false,
    diversifyRaviSabha: false,
    diversifyChhatralaya: false,
    historyMode: "NONE" as "NONE" | "STRICT" | "FLEXIBLE",
    flexibleOverlapLimit: 2,
    matchPreferredLanguage: false,
  });

  // Post-generation manual controls
  const [addMemberRoll, setAddMemberRoll] = useState<Record<number, string>>({});

  const loadData = useCallback(async () => {
    const [bRes, gRes, sRes, sessRes] = await Promise.all([
      fetch("/api/masters/TALIM_BATCH").then((r) => r.json()),
      fetch("/api/masters/GROUP_NAME").then((r) => r.json()),
      fetch("/api/sevaks?page=1").then((r) => r.json()),
      fetch("/api/groups/allocate").then((r) => r.json()),
    ]);
    setBatches(Array.isArray(bRes) ? bRes : []);
    setGroupNames(Array.isArray(gRes) ? gRes : []);
    setSevaks(sRes.sevaks || []);
    const list = Array.isArray(sessRes) ? sessRes : [];
    setSessions(list);
    if (list.length > 0 && !activeSession) setActiveSession(list[0]);
  }, [activeSession]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/groups/allocate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "GENERATE",
        talimBatch,
        groupNameMaster,
        maxMembersPerGroup,
        negativeConstraints,
        criteriaConfig: criteria,
      }),
    });
    const created = await res.json();
    if (created?._id) {
      setActiveSession(created);
      loadData();
    } else {
      alert(created?.error || "Failed to generate groups.");
    }
  };

  // Deactivate All Toggle
  const handleDeactivateAll = (deactivate: boolean) => {
    if (!activeSession) return;
    const updatedGroups = activeSession.groups.map((g: any) => ({
      ...g,
      isActive: !deactivate,
    }));
    setActiveSession({ ...activeSession, groups: updatedGroups });
  };

  // Toggle Single Group Active State
  const toggleGroupActive = (gIdx: number) => {
    const updatedGroups = [...activeSession.groups];
    updatedGroups[gIdx].isActive = !updatedGroups[gIdx].isActive;
    setActiveSession({ ...activeSession, groups: updatedGroups });
  };

  // Move / Reassign Member to Another Group
  const moveMemberToGroup = (fromGroupIdx: number, memberRollNo: number, toGroupIdx: number) => {
    if (fromGroupIdx === toGroupIdx) return;
    const updatedGroups = [...activeSession.groups];
    const memberObj = updatedGroups[fromGroupIdx].members.find((m: any) => m.rollNo === memberRollNo);
    if (!memberObj) return;

    updatedGroups[fromGroupIdx].members = updatedGroups[fromGroupIdx].members.filter(
      (m: any) => m.rollNo !== memberRollNo
    );
    updatedGroups[toGroupIdx].members.push(memberObj);
    setActiveSession({ ...activeSession, groups: updatedGroups });
  };

  // Remove Member Back to Unallocated Pool
  const removeMember = (gIdx: number, rollNo: number) => {
    const updatedGroups = [...activeSession.groups];
    updatedGroups[gIdx].members = updatedGroups[gIdx].members.filter((m: any) => m.rollNo !== rollNo);
    setActiveSession({ ...activeSession, groups: updatedGroups });
  };

  // Add Unassigned Member to Group
  const addUnassignedMember = (gIdx: number) => {
    const roll = Number(addMemberRoll[gIdx]);
    const sv = sevaks.find((s) => s.rollNo === roll);
    if (!sv) return;

    const updatedGroups = [...activeSession.groups];
    updatedGroups[gIdx].members.push({
      sevakId: sv._id,
      rollNo: sv.rollNo,
      ytkId: sv.ytkId,
      fullName: `${sv.personal.firstName} ${sv.personal.lastName}`.trim(),
      city: sv.addresses?.current?.cityVillage?.name || "",
      kshetra: sv.addresses?.talimKshetra?.name || "",
      roomNumber: "",
      seatId: "",
      preferredLanguage: "",
    });
    setActiveSession({ ...activeSession, groups: updatedGroups });
    setAddMemberRoll({ ...addMemberRoll, [gIdx]: "" });
  };

  // Add Custom New Group in Active Session
  const addNewGroupCard = () => {
    if (!activeSession) return;
    const nextNum = activeSession.groups.length + 1;
    const updatedGroups = [
      ...activeSession.groups,
      {
        groupNumber: nextNum,
        groupTitle: `${activeSession.groupBaseName} - Group ${nextNum}`,
        capacity: activeSession.maxMembersPerGroup,
        isActive: true,
        members: [],
      },
    ];
    setActiveSession({ ...activeSession, groups: updatedGroups });
  };

  const handleSaveChanges = async (auditMessage = "Saved post-generation group edits & states") => {
    if (!activeSession) return;
    const res = await fetch("/api/groups/allocate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "UPDATE_SESSION",
        sessionId: activeSession._id,
        groups: activeSession.groups,
        auditMessage,
      }),
    });
    const updated = await res.json();
    setActiveSession(updated);
    alert("Group changes & audit trail saved.");
  };

  // Export Roster to .xlsx
  const handleDownloadExcel = () => {
    if (!activeSession) return;
    const rows: any[] = [];
    for (const grp of activeSession.groups) {
      for (const m of grp.members) {
        rows.push({
          "Group Name": grp.groupTitle,
          "Group Status": grp.isActive ? "Active" : "Inactive",
          "Roll No": m.rollNo,
          "YTK ID": m.ytkId,
          "Sevak Name": m.fullName,
          "City / Village": m.city,
          "Kshetra": m.kshetra,
          "Room No": m.roomNumber,
          "Seat ID": m.seatId,
          "Preferred Language": m.preferredLanguage,
        });
      }
    }
    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Group Allocation");
    XLSX.writeFile(workbook, `${activeSession.groupBaseName}_Roster.xlsx`);
  };

  const assignedRolls = new Set(
    (activeSession?.groups || []).flatMap((g: any) => g.members.map((m: any) => m.rollNo))
  );
  const unassignedPool = sevaks.filter((s) => !assignedRolls.has(s.rollNo));
  const allInactive = activeSession?.groups?.every((g: any) => !g.isActive) ?? false;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Group Allocation Module</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Generate balanced cohorts with anti-sequential rules, historical shuffling, and Excel export.
          </p>
        </div>

        {sessions.length > 0 && (
          <select
            value={activeSession?._id || ""}
            onChange={(e) => {
              const found = sessions.find((s) => s._id === e.target.value);
              setActiveSession(found || null);
            }}
            className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold"
          >
            {sessions.map((s) => (
              <option key={s._id} value={s._id}>
                {s.groupBaseName} — {format(new Date(s.generatedAt), "dd/MM/yyyy HH:mm")}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* 1. Group Configuration & Criteria Engine */}
      <form onSubmit={handleGenerate} className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Talim Batch *</label>
            <select
              required
              value={talimBatch}
              onChange={(e) => setTalimBatch(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Select Batch...</option>
              {batches.map((b) => (
                <option key={b._id} value={b._id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <SmartDropdown
            label="Group Name"
            category="GROUP_NAME"
            options={groupNames}
            value={groupNameMaster}
            onChange={setGroupNameMaster}
            onOptionAdded={(item) => setGroupNames([...groupNames, item])}
            required
          />

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">Total Members per Group *</label>
            <input
              type="number"
              min={1}
              required
              value={maxMembersPerGroup}
              onChange={(e) => setMaxMembersPerGroup(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">Date & Time</label>
            <input
              readOnly
              value={timestampDisplay}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-mono text-slate-600"
            />
          </div>
        </div>

        {/* Negative Constraints ("Members Not Come Together") */}
        <div className="space-y-2 pt-2 border-t border-slate-100">
          <label className="block text-xs font-bold text-slate-800">
            Negative Constraints (“Members Not Come Together”)
          </label>
          <div className="flex gap-2 max-w-lg">
            <input
              type="text"
              value={restrictionInput}
              onChange={(e) => setRestrictionInput(e.target.value)}
              placeholder="Enter Roll Nos (e.g. 1, 7, 14)"
              className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            />
            <button
              type="button"
              onClick={() => {
                const rolls = restrictionInput
                  .split(",")
                  .map((x) => Number(x.trim()))
                  .filter((n) => !isNaN(n) && n > 0);
                if (rolls.length >= 2) {
                  setNegativeConstraints([...negativeConstraints, rolls]);
                  setRestrictionInput("");
                }
              }}
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
            >
              Add Restriction
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {negativeConstraints.map((pair, idx) => (
              <span
                key={idx}
                className="inline-flex items-center gap-2 rounded-full bg-rose-50 border border-rose-200 px-3 py-1 text-xs text-rose-700 font-medium"
              >
                Never Together: {pair.join(", ")}
                <button
                  type="button"
                  onClick={() => setNegativeConstraints(negativeConstraints.filter((_, i) => i !== idx))}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        </div>

        {/* Criteria Rules Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-3 border-t border-slate-100">
          {/* 2.1 Roll Number Allocation Modes (Mutually Exclusive) */}
          <div className="space-y-2.5 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <p className="text-xs font-bold text-slate-900">Roll Number Allocation Modes</p>
            <label className="flex items-start gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={criteria.sequentialOverride}
                onChange={(e) =>
                  setCriteria({
                    ...criteria,
                    sequentialOverride: e.target.checked,
                    avoidSequentialRolls: e.target.checked ? false : true,
                  })
                }
                className="mt-0.5 rounded border-slate-300 text-blue-600"
              />
              <span>Sequential ID / Serial Number (Ascending Order)</span>
            </label>
            <label
              className={`flex items-start gap-2 text-xs ${
                criteria.sequentialOverride ? "text-slate-400" : "text-slate-700"
              }`}
            >
              <input
                type="checkbox"
                disabled={criteria.sequentialOverride}
                checked={criteria.avoidSequentialRolls}
                onChange={(e) => setCriteria({ ...criteria, avoidSequentialRolls: e.target.checked })}
                className="mt-0.5 rounded border-slate-300 text-blue-600"
              />
              <span>Avoid Sequential Roll Numbers (Line-wise roll no na aavva joiye)</span>
            </label>
          </div>

          {/* 2.2 Diversification / Anti-Clustering */}
          <div className="space-y-2 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <p className="text-xs font-bold text-slate-900">Diversification (Must Differ)</p>
            {[
              { key: "diversifyRoom", label: "Room" },
              { key: "diversifySeating", label: "Seating Arrangement" },
              { key: "diversifyArea", label: "Area-wise (City / Kshetra)" },
              { key: "diversifyExamMarks", label: "Exam Marks" },
              { key: "diversifyRaviSabha", label: "Ravi Sabha" },
              { key: "diversifyChhatralaya", label: "Chhatralaya / Vidyamandir" },
            ].map((item) => (
              <label key={item.key} className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={(criteria as any)[item.key]}
                  onChange={(e) => setCriteria({ ...criteria, [item.key]: e.target.checked })}
                  className="rounded border-slate-300 text-blue-600"
                />
                {item.label}
              </label>
            ))}
          </div>

          {/* 2.3 & 2.4 Historical Shuffling & Homogeneous Language */}
          <div className="space-y-2.5 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <p className="text-xs font-bold text-slate-900">Previous Group History & Language</p>
            <label className="flex items-start gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={criteria.historyMode === "STRICT"}
                onChange={(e) =>
                  setCriteria({ ...criteria, historyMode: e.target.checked ? "STRICT" : "NONE" })
                }
                className="mt-0.5 rounded border-slate-300 text-blue-600"
              />
              <span>Strict Historical Shuffling (Exclude Previous Group Members)</span>
            </label>
            <label className="flex items-start gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={criteria.historyMode === "FLEXIBLE"}
                onChange={(e) =>
                  setCriteria({ ...criteria, historyMode: e.target.checked ? "FLEXIBLE" : "NONE" })
                }
                className="mt-0.5 rounded border-slate-300 text-blue-600"
              />
              <span>Allow Partial Previous Group Members (Max 2–3 overlap)</span>
            </label>
            <div className="pt-2 border-t border-slate-200">
              <label className="flex items-center gap-2 text-xs font-semibold text-blue-800">
                <input
                  type="checkbox"
                  checked={criteria.matchPreferredLanguage}
                  onChange={(e) => setCriteria({ ...criteria, matchPreferredLanguage: e.target.checked })}
                  className="rounded border-slate-300 text-blue-600"
                />
                Match Preferred Language (Same Language Cohort)
              </label>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-3 pt-2">
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <Wand2 className="w-4 h-4" />
            Generate Groups
          </button>
          {activeSession && (
            <button
              type="button"
              onClick={handleDownloadExcel}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Download className="w-4 h-4" />
              Download Excel (.xlsx)
            </button>
          )}
        </div>
      </form>

      {/* 2. Generated Groups Roster, Deactivation Controls & Post-Generation Management */}
      {activeSession && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200">
            <div className="flex items-center gap-4">
              <label className="inline-flex items-center gap-2 text-xs font-bold text-rose-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allInactive}
                  onChange={(e) => handleDeactivateAll(e.target.checked)}
                  className="rounded border-slate-300 text-rose-600"
                />
                <PowerOff className="w-3.5 h-3.5" />
                Deactivate All Groups
              </label>
              <button
                type="button"
                onClick={addNewGroupCard}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
              >
                <Plus className="w-3.5 h-3.5" /> Add New Group
              </button>
            </div>

            <button
              type="button"
              onClick={() => handleSaveChanges()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Save className="w-3.5 h-3.5" />
              Save Changes
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {activeSession.groups.map((grp: any, gIdx: number) => (
              <div
                key={grp.groupNumber}
                className={`rounded-2xl border p-5 transition ${
                  grp.isActive
                    ? "bg-white border-slate-200/80 shadow-xs"
                    : "bg-slate-100/80 border-slate-300 opacity-75"
                }`}
              >
                <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{grp.groupTitle}</h3>
                    <p className="text-[11px] text-slate-500">
                      Members: {grp.members.length} / {grp.capacity}
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!grp.isActive}
                      onChange={() => toggleGroupActive(gIdx)}
                      className="rounded border-slate-300 text-rose-600"
                    />
                    <span className={grp.isActive ? "text-emerald-700" : "text-rose-600"}>
                      {grp.isActive ? "Active" : "Deactivated"}
                    </span>
                  </label>
                </div>

                {/* Add Unassigned Member */}
                <div className="flex gap-2 mb-3">
                  <select
                    value={addMemberRoll[gIdx] || ""}
                    onChange={(e) => setAddMemberRoll({ ...addMemberRoll, [gIdx]: e.target.value })}
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="">Add unassigned Sevak...</option>
                    {unassignedPool.map((sv) => (
                      <option key={sv._id} value={sv.rollNo}>
                        Roll {sv.rollNo} - {sv.personal?.firstName} {sv.personal?.lastName}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => addUnassignedMember(gIdx)}
                    className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Add
                  </button>
                </div>

                {/* Member Rows with Swap & Remove */}
                <div className="divide-y divide-slate-100 text-xs">
                  {grp.members.map((m: any) => (
                    <div key={m.rollNo} className="py-2 flex items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-bold text-blue-600 mr-2">#{m.rollNo}</span>
                        <span className="font-medium text-slate-900">{m.fullName}</span>
                        <span className="text-[11px] text-slate-400 ml-2">
                          ({m.kshetra || m.city || "—"})
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <select
                          title="Move to another group"
                          value={gIdx}
                          onChange={(e) => moveMemberToGroup(gIdx, m.rollNo, Number(e.target.value))}
                          className="rounded border border-slate-200 px-1.5 py-0.5 text-[11px]"
                        >
                          {activeSession.groups.map((targetGrp: any, tIdx: number) => (
                            <option key={tIdx} value={tIdx}>
                              G{targetGrp.groupNumber}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => removeMember(gIdx, m.rollNo)}
                          className="p-1 text-rose-500 hover:bg-rose-50 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}