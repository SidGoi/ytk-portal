"use client";
import { useState, useEffect, useCallback } from "react";
import { format } from "date-fns";
import { toast } from "sonner";
import { useBatch } from "@/context/BatchContext";
import { SmartDropdown } from "@/components/ui/SmartDropdown";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { AppSelect } from "@/components/ui/AppSelect";
import { GroupSessionsSkeleton } from "@/components/ui/PageSkeletons";
import {
  downloadFormattedExcel,
  downloadFormattedPdfTable,
  sanitizeExportCell,
} from "@/lib/exportUtils";
import {
  Download,
  FileText,
  Wand2,
  Save,
  Plus,
  Trash2,
  PowerOff,
} from "lucide-react";

export default function GroupAllocationPage() {
  const { batches, selectedBatch } = useBatch();
  const activeBatch = selectedBatch || batches[0]?.code || "";

  const [groupNames, setGroupNames] = useState<any[]>([]);
  const [sevaks, setSevaks] = useState<any[]>([]);
  const [sessions, setSessions] = useState<any[]>([]);
  const [activeSession, setActiveSession] = useState<any | null>(null);
  const [loadedBatch, setLoadedBatch] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletingSession, setDeletingSession] = useState(false);

  const loadingSessions = loadedBatch !== selectedBatch;

  // Configuration Inputs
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
    const [gRes, sRes, sessRes] = await Promise.all([
      fetch("/api/masters/GROUP_NAME", { cache: "no-store" }).then((r) => r.json()),
      fetch(`/api/sevaks?limit=all&view=directory&batch=${encodeURIComponent(selectedBatch)}`).then((r) => r.json()),
      fetch(`/api/groups/allocate?batch=${encodeURIComponent(selectedBatch)}`, { cache: "no-store" }).then((r) => r.json()),
    ]);
    setGroupNames(Array.isArray(gRes) ? gRes : []);
    setSevaks(sRes.sevaks || []);
    const list = Array.isArray(sessRes) ? sessRes : [];
    setSessions(list);
    setActiveSession((curr: any) =>
      curr && list.some((s: any) => s._id === curr._id) ? curr : list[0] || null
    );
  }, [selectedBatch]);

  useEffect(() => {
    let active = true;
    const batchKey = selectedBatch;
    Promise.all([
      fetch("/api/masters/GROUP_NAME", { cache: "no-store" }).then((r) => r.json()),
      fetch(`/api/sevaks?limit=all&view=directory&batch=${encodeURIComponent(batchKey)}`).then((r) => r.json()),
      fetch(`/api/groups/allocate?batch=${encodeURIComponent(batchKey)}`, { cache: "no-store" }).then((r) => r.json()),
    ])
      .then(([gRes, sRes, sessRes]) => {
        if (!active) return;
        setGroupNames(Array.isArray(gRes) ? gRes : []);
        setSevaks(sRes.sevaks || []);
        const list = Array.isArray(sessRes) ? sessRes : [];
        setSessions(list);
        setActiveSession((curr: any) =>
          curr && list.some((s: any) => s._id === curr._id) ? curr : list[0] || null
        );
        setLoadedBatch(batchKey);
      })
      .catch(() => {
        if (active) setLoadedBatch(batchKey);
      });
    return () => {
      active = false;
    };
  }, [selectedBatch]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBatch) {
      toast.error("Please select or create a Talim Batch from the top-right menu.");
      return;
    }
    const res = await fetch("/api/groups/allocate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "GENERATE",
        talimBatch: activeBatch,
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
      toast.error(created?.error || "Failed to generate groups.");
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
    const sv = sevaks.find((s) => Number(s.rollNumber ?? s.rollNo) === roll);
    if (!sv) return;

    const updatedGroups = [...activeSession.groups];
    updatedGroups[gIdx].members.push({
      sevakId: sv._id,
      rollNo: Number(sv.rollNumber ?? sv.rollNo ?? roll),
      ytkId: sv.ytkId,
      fullName: `${sv.personal.firstName} ${sv.personal.lastName}`.trim(),
      city: sanitizeExportCell(sv.addresses?.current?.cityVillage) || "",
      kshetra: sv.resolvedNames?.kshetra || sanitizeExportCell(sv.addresses?.talimKshetra) || "",
      roomNumber: sv.roomAllocation?.roomNumber || "",
      seatId: "",
      preferredLanguage: sv.resolvedNames?.preferredLanguage || "",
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
    setSessions((prev) =>
      prev.map((s) => (s._id === updated._id ? updated : s))
    );
    toast.success("Group changes saved.");
  };

  const handleDeleteGroupCard = async (gIdx: number) => {
    if (!activeSession) return;
    const target = activeSession.groups[gIdx];
    const remaining = activeSession.groups.filter((_: any, i: number) => i !== gIdx);
    const updatedSession = { ...activeSession, groups: remaining };
    setActiveSession(updatedSession);
    const res = await fetch("/api/groups/allocate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "UPDATE_SESSION",
        sessionId: activeSession._id,
        groups: remaining,
        auditMessage: `Deleted ${target?.groupTitle || `Group ${gIdx + 1}`}`,
      }),
    });
    if (res.ok) {
      const saved = await res.json();
      setActiveSession(saved);
      setSessions((prev) => prev.map((s) => (s._id === saved._id ? saved : s)));
      toast.success(`Removed ${target?.groupTitle || "group"}.`);
    }
  };

  const handleDeleteSession = () => {
    if (!activeSession?._id) return;
    setConfirmDeleteOpen(true);
  };

  const confirmDeleteSession = async () => {
    if (!activeSession?._id) return;
    setDeletingSession(true);
    try {
      const res = await fetch(
        `/api/groups/allocate?id=${encodeURIComponent(activeSession._id)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) {
        toast.error(data?.error || "Failed to delete group session.");
        return;
      }
      const nextSessions = sessions.filter((s) => s._id !== activeSession._id);
      setSessions(nextSessions);
      setActiveSession(nextSessions[0] || null);
      setConfirmDeleteOpen(false);
      toast.success("Group allocation session deleted.");
    } finally {
      setDeletingSession(false);
    }
  };

  const buildGroupExportRows = () => {
    if (!activeSession) return [];
    const rows: Array<Array<string | number>> = [];
    for (const grp of activeSession.groups) {
      for (const m of grp.members) {
        rows.push([
          grp.groupTitle,
          grp.isActive ? "Active" : "Inactive",
          m.rollNo,
          m.ytkId || "",
          m.fullName || "",
          sanitizeExportCell(m.city),
          sanitizeExportCell(m.kshetra),
          m.roomNumber || "",
          m.seatId || "",
          sanitizeExportCell(m.preferredLanguage),
        ]);
      }
    }
    return rows;
  };

  const GROUP_EXPORT_HEADERS = [
    "Group Name",
    "Status",
    "Roll No",
    "YTK ID",
    "Sevak Name",
    "City / Village",
    "Kshetra",
    "Room No",
    "Seat No",
    "Preferred Language",
  ];

  // Export Roster to formatted .xlsx
  const handleDownloadExcel = () => {
    if (!activeSession) return;
    const rows = buildGroupExportRows();
    downloadFormattedExcel({
      fileName: `${activeSession.groupBaseName}_Roster_${activeSession.talimBatch || activeBatch || "All"}.xlsx`,
      sheetName: "Group Allocation",
      title: `Group Allocation Roster — ${activeSession.groupBaseName}`,
      subtitle: `Batch: ${activeSession.talimBatch || activeBatch || "All"}  |  Groups: ${activeSession.groups.length}`,
      headers: GROUP_EXPORT_HEADERS,
      rows,
    });
    toast.success("Formatted Group Allocation Excel downloaded.");
  };

  const handleDownloadPdf = () => {
    if (!activeSession) return;
    const rows = buildGroupExportRows();
    downloadFormattedPdfTable({
      fileName: `${activeSession.groupBaseName}_Roster_${activeSession.talimBatch || activeBatch || "All"}.pdf`,
      title: `Group Allocation Roster — ${activeSession.groupBaseName}`,
      subtitle: `Batch: ${activeSession.talimBatch || activeBatch || "All"}  |  Groups: ${activeSession.groups.length}`,
      headers: GROUP_EXPORT_HEADERS,
      rows,
      orientation: "landscape",
    });
    toast.success("Formatted Group Allocation PDF downloaded.");
  };

  const assignedRolls = new Set(
    (activeSession?.groups || []).flatMap((g: any) => g.members.map((m: any) => m.rollNo))
  );
  const unassignedPool = sevaks.filter(
    (s) => !assignedRolls.has(Number(s.rollNumber ?? s.rollNo))
  );
  const allInactive = activeSession?.groups?.every((g: any) => !g.isActive) ?? false;

  // Group saved sessions by Group Name (e.g., "Ravi Sabha", "Team Seva") for tab navigation
  const groupNameTabs = Array.from(
    sessions.reduce((map, s: any) => {
      const name = String(s.groupBaseName || "Untitled Group").trim();
      const existing = map.get(name) || [];
      existing.push(s);
      map.set(name, existing);
      return map;
    }, new Map<string, any[]>())
  ) as Array<[string, any[]]>;

  const activeGroupBaseName = activeSession?.groupBaseName || "";
  const sessionsForActiveName =
    groupNameTabs.find(([name]) => name === activeGroupBaseName)?.[1] || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-bold text-slate-900">Group Allocation Module</h1>
            {activeBatch && (
              <span className="rounded-lg bg-blue-50 border border-blue-200/70 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
                Batch {activeBatch}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Generate balanced cohorts with anti-sequential rules, historical shuffling, and Excel export.
          </p>
        </div>

        {sessions.length > 0 && (
          <AppSelect
            value={activeSession?._id || ""}
            onValueChange={(v) => {
              const found = sessions.find((s) => s._id === v);
              setActiveSession(found || null);
            }}
            align="end"
            aria-label="Select group session"
            className="w-full sm:w-auto max-w-full h-9 rounded-xl px-3.5 text-xs font-semibold"
            options={sessions.map((s) => ({
              value: s._id,
              label: `${s.groupBaseName} — ${format(new Date(s.generatedAt), "dd/MM/yyyy HH:mm")}`,
            }))}
          />
        )}
      </div>

      {/* 1. Group Configuration & Criteria Engine */}
      <form onSubmit={handleGenerate} className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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
            <>
              <button
                type="button"
                onClick={handleDownloadExcel}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Download Excel (.xlsx)
              </button>
              <button
                type="button"
                onClick={handleDownloadPdf}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
              >
                <FileText className="w-4 h-4" />
                Download PDF
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteSession()}
                className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                Delete Session
              </button>
            </>
          )}
        </div>
      </form>

      {/* Group Name Tabs (e.g. Ravi Sabha) */}
      {loadingSessions && sessions.length === 0 ? (
        <GroupSessionsSkeleton />
      ) : groupNameTabs.length > 0 && (
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-xs space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Group Name
            </span>
            <span className="text-[11px] text-slate-400">
              Click a Group Name tab to view all generated groups
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {groupNameTabs.map(([name, matchingSessions]) => {
              const isSelected = name === activeGroupBaseName;
              const latestSession = matchingSessions[0];
              const totalGroups = latestSession?.groups?.length || 0;
              return (
                <button
                  key={name}
                  type="button"
                  onClick={() => setActiveSession(latestSession)}
                  className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                    isSelected
                      ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  <span>{name}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                      isSelected
                        ? "bg-white/20 text-white"
                        : "bg-slate-200/80 text-slate-600"
                    }`}
                  >
                    {totalGroups} Group{totalGroups === 1 ? "" : "s"}
                  </span>
                </button>
              );
            })}
          </div>

          {sessionsForActiveName.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 text-[11px]">
              <span className="text-slate-500 mr-1">Saved Generations:</span>
              {sessionsForActiveName.map((sess: any) => (
                <button
                  key={sess._id}
                  type="button"
                  onClick={() => setActiveSession(sess)}
                  className={`rounded-lg px-2.5 py-1 border font-medium transition cursor-pointer ${
                    activeSession?._id === sess._id
                      ? "bg-blue-50 border-blue-300 text-blue-700"
                      : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {format(new Date(sess.generatedAt), "dd MMM, HH:mm")} ({sess.groups?.length || 0} groups)
                </button>
              ))}
            </div>
          )}
        </div>
      )}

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
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3 mb-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{grp.groupTitle}</h3>
                    <p className="text-[11px] text-slate-500">
                      Members: {grp.members.length} / {grp.capacity}
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5">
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
                    <button
                      type="button"
                      title={`Delete ${grp.groupTitle}`}
                      onClick={() => void handleDeleteGroupCard(gIdx)}
                      className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Add Unassigned Member */}
                <div className="flex gap-2 mb-3">
                  <AppSelect
                    value={addMemberRoll[gIdx] || ""}
                    onValueChange={(v) => setAddMemberRoll({ ...addMemberRoll, [gIdx]: v })}
                    aria-label="Add unassigned Sevak"
                    className="flex-1 min-w-0 h-8 rounded-lg text-xs"
                    options={[
                      { value: "", label: "Add unassigned Sevak..." },
                      ...unassignedPool.map((sv) => {
                        const rNo = Number(sv.rollNumber ?? sv.rollNo ?? 0);
                        return {
                          value: String(rNo),
                          label: `Roll ${rNo} - ${sv.personal?.firstName} ${sv.personal?.lastName}`,
                        };
                      }),
                    ]}
                  />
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
                        <AppSelect
                          size="sm"
                          title="Move to another group"
                          aria-label={`Move ${m.fullName} to another group`}
                          value={String(gIdx)}
                          onValueChange={(v) => moveMemberToGroup(gIdx, m.rollNo, Number(v))}
                          align="end"
                          className="h-7 rounded border-slate-200 px-2 text-[11px]"
                          options={activeSession.groups.map((targetGrp: any, tIdx: number) => ({
                            value: String(tIdx),
                            label: `G${targetGrp.groupNumber}`,
                          }))}
                        />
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

      <ConfirmDialog
        open={confirmDeleteOpen}
        onOpenChange={setConfirmDeleteOpen}
        title="Delete Group Allocation Session?"
        description={`Are you sure you want to delete "${activeSession?.groupBaseName || "this session"}"? This action cannot be undone.`}
        confirmLabel="Delete Session"
        loading={deletingSession}
        onConfirm={confirmDeleteSession}
      />
    </div>
  );
}