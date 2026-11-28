"use client";
import { useState, useEffect, useCallback } from "react";
import { format, addDays } from "date-fns";
import { SmartDropdown } from "@/components/ui/SmartDropdown";
import { Pagination } from "@/components/ui/Pagination";
import { Eye, Trash2, Lock, CheckCircle2 } from "lucide-react";

type ExamViewOption = "Exam Type" | "Exam Master" | "Exam Schedule" | "Exam Marks Entry";

export default function ExamModulePage() {
  const [selectedMenu, setSelectedMenu] = useState<ExamViewOption>("Exam Schedule");
  const [examTypes, setExamTypes] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);
  const [examMasters, setExamMasters] = useState<any[]>([]);
  const [schedules, setSchedules] = useState<any[]>([]);
  const [page, setPage] = useState(1);

  // Forms
  const [newExamTypeName, setNewExamTypeName] = useState("");
  const [masterForm, setMasterForm] = useState({ examType: "", examName: "" });
  const [scheduleForm, setScheduleForm] = useState({
    talimBatch: "",
    examType: "",
    examMaster: "",
    examDate: new Date().toISOString().slice(0, 10),
    totalMarks: 100,
    marksEntryStartDate: new Date().toISOString().slice(0, 10),
    numberOfDays: 7,
  });

  // Active Schedule for Marks Entry / View Modal
  const [activeSchedule, setActiveSchedule] = useState<any | null>(null);
  const [marksDraft, setMarksDraft] = useState<any[]>([]);

  const loadAll = useCallback(async () => {
    const [typesRes, batchRes, examRes] = await Promise.all([
      fetch("/api/masters/EXAM_TYPE").then((r) => r.json()),
      fetch("/api/masters/TALIM_BATCH").then((r) => r.json()),
      fetch("/api/exams").then((r) => r.json()),
    ]);
    setExamTypes(Array.isArray(typesRes) ? typesRes : []);
    setBatches(Array.isArray(batchRes) ? batchRes : []);
    setExamMasters(examRes.examMasters || []);
    setSchedules(examRes.schedules || []);
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const openMarksWindow = (sched: any) => {
    setActiveSchedule(sched);
    setMarksDraft(sched.marksEntries || []);
    setSelectedMenu("Exam Marks Entry");
  };

  const handleSaveMarks = async () => {
    if (!activeSchedule) return;
    const res = await fetch("/api/exams", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "SAVE_MARKS",
        scheduleId: activeSchedule._id,
        marksEntries: marksDraft,
      }),
    });
    const data = await res.json();
    if (!res.ok) alert(data.error);
    else {
      alert("Marks saved successfully.");
      loadAll();
    }
  };

  const computedEndDate = format(
    addDays(new Date(scheduleForm.marksEntryStartDate), Number(scheduleForm.numberOfDays || 7)),
    "dd-MM-yyyy"
  );

  const isExpired = activeSchedule ? new Date() > new Date(activeSchedule.marksEntryEndDate) : false;
  const PAGE_SIZE = 10;
  const paginatedSchedules = schedules.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="space-y-6">
      {/* Header + Single Navigation Dropdown */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Exam & Marks Management</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Switch between Exam Type, Exam Master, Exam Schedule, and Marks Entry from the unified selector.
          </p>
        </div>

        <div className="w-64">
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">Exam Module View</label>
          <select
            value={selectedMenu}
            onChange={(e) => setSelectedMenu(e.target.value as ExamViewOption)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-900 focus:border-blue-600 focus:outline-none"
          >
            <option value="Exam Type">1. Exam Type</option>
            <option value="Exam Master">2. Exam Master</option>
            <option value="Exam Schedule">3. Exam Schedule</option>
            <option value="Exam Marks Entry">4. Exam Marks Entry</option>
          </select>
        </div>
      </div>

      {/* OPTION 1: EXAM TYPE MASTER */}
      {selectedMenu === "Exam Type" && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-4 max-w-2xl">
          <h2 className="text-sm font-bold text-slate-900">Exam Type Master</h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newExamTypeName.trim()) return;
              await fetch("/api/masters/EXAM_TYPE", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ name: newExamTypeName.trim() }),
              });
              setNewExamTypeName("");
              loadAll();
            }}
            className="flex gap-3"
          >
            <input
              required
              placeholder="New Exam Type (e.g. Monthly Test)"
              value={newExamTypeName}
              onChange={(e) => setNewExamTypeName(e.target.value)}
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white">
              Add Exam Type
            </button>
          </form>

          <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
            {examTypes.map((et) => (
              <li key={et._id} className="flex items-center justify-between px-4 py-2.5 text-xs">
                <span className="font-medium text-slate-800">{et.name}</span>
                <button
                  onClick={async () => {
                    await fetch(`/api/masters/EXAM_TYPE?id=${et._id}`, { method: "DELETE" });
                    loadAll();
                  }}
                  className="text-rose-500 hover:underline"
                >
                  Delete
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* OPTION 2: EXAM MASTER */}
      {selectedMenu === "Exam Master" && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-4 max-w-3xl">
          <h2 className="text-sm font-bold text-slate-900">Exam Master (Exam Type → Exam Name)</h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await fetch("/api/exams", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "CREATE_EXAM_MASTER", ...masterForm }),
              });
              setMasterForm({ ...masterForm, examName: "" });
              loadAll();
            }}
            className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end"
          >
            <SmartDropdown
              label="Exam Type"
              category="EXAM_TYPE"
              options={examTypes}
              value={masterForm.examType}
              onChange={(val) => setMasterForm({ ...masterForm, examType: val })}
              onOptionAdded={(item) => setExamTypes([...examTypes, item])}
              required
            />
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">Exam Name *</label>
              <input
                required
                placeholder="e.g. Revision Test 1"
                value={masterForm.examName}
                onChange={(e) => setMasterForm({ ...masterForm, examName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white">
              Save Exam Name
            </button>
          </form>

          <table className="w-full text-left text-xs border-t border-slate-200">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[11px]">
              <tr>
                <th className="py-2.5 px-4">Exam Type</th>
                <th className="py-2.5 px-4">Exam Name</th>
                <th className="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {examMasters.map((em) => (
                <tr key={em._id}>
                  <td className="py-2.5 px-4">{em.examType?.name}</td>
                  <td className="py-2.5 px-4 font-semibold">{em.examName}</td>
                  <td className="py-2.5 px-4 text-right">
                    <button
                      onClick={async () => {
                        await fetch(`/api/exams?id=${em._id}&type=master`, { method: "DELETE" });
                        loadAll();
                      }}
                      className="text-rose-500 hover:underline"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* OPTION 3: EXAM SCHEDULING */}
      {selectedMenu === "Exam Schedule" && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await fetch("/api/exams", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "SCHEDULE_EXAM", ...scheduleForm }),
            });
            alert("Exam scheduled successfully.");
            loadAll();
          }}
          className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-4"
        >
          <h2 className="text-sm font-bold text-slate-900">Schedule New Exam</h2>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Talim Batch *</label>
              <select
                required
                value={scheduleForm.talimBatch}
                onChange={(e) => setScheduleForm({ ...scheduleForm, talimBatch: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              >
                <option value="">Select Batch...</option>
                {batches.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Exam Type *</label>
              <select
                required
                value={scheduleForm.examType}
                onChange={(e) => setScheduleForm({ ...scheduleForm, examType: e.target.value, examMaster: "" })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              >
                <option value="">Select Type...</option>
                {examTypes.map((et) => (
                  <option key={et._id} value={et._id}>
                    {et.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Exam Name *</label>
              <select
                required
                value={scheduleForm.examMaster}
                onChange={(e) => setScheduleForm({ ...scheduleForm, examMaster: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              >
                <option value="">Select Exam Name...</option>
                {examMasters
                  .filter((em) => !scheduleForm.examType || em.examType?._id === scheduleForm.examType)
                  .map((em) => (
                    <option key={em._id} value={em._id}>
                      {em.examName}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Exam Date *</label>
              <input
                type="date"
                required
                value={scheduleForm.examDate}
                onChange={(e) => setScheduleForm({ ...scheduleForm, examDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Total Marks *</label>
              <input
                type="number"
                required
                min={1}
                value={scheduleForm.totalMarks}
                onChange={(e) => setScheduleForm({ ...scheduleForm, totalMarks: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Marks Entry Start Date</label>
              <input
                type="date"
                required
                value={scheduleForm.marksEntryStartDate}
                onChange={(e) => setScheduleForm({ ...scheduleForm, marksEntryStartDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Number of Days (Default 7)</label>
              <input
                type="number"
                min={1}
                required
                value={scheduleForm.numberOfDays}
                onChange={(e) => setScheduleForm({ ...scheduleForm, numberOfDays: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Calculated Entry End Date</label>
              <input
                readOnly
                value={computedEndDate}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700"
              />
            </div>
          </div>

          <button type="submit" className="rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white">
            Schedule Exam
          </button>
        </form>
      )}

      {/* OPTION 4: EXAM MARKS ENTRY WINDOW */}
      {selectedMenu === "Exam Marks Entry" && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Marks Entry {activeSchedule ? `— ${activeSchedule.examMaster?.examName}` : ""}
              </h2>
              {activeSchedule && (
                <p className="text-xs text-slate-500">
                  Total Marks: {activeSchedule.totalMarks} | Entry Deadline:{" "}
                  {format(new Date(activeSchedule.marksEntryEndDate), "dd-MM-yyyy")}
                </p>
              )}
            </div>

            <select
              value={activeSchedule?._id || ""}
              onChange={(e) => {
                const found = schedules.find((s) => s._id === e.target.value);
                if (found) openMarksWindow(found);
              }}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            >
              <option value="">Select Scheduled Exam...</option>
              {schedules.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.examMaster?.examName} ({format(new Date(s.examDate), "dd-MM-yyyy")})
                </option>
              ))}
            </select>
          </div>

          {activeSchedule && (
            <>
              {isExpired && (
                <div className="flex items-center gap-2 rounded-xl bg-amber-50 border border-amber-200 px-4 py-2.5 text-xs text-amber-800">
                  <Lock className="w-4 h-4" />
                  The Marks Entry period has expired. Marks are locked in read-only mode.
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="py-2.5 px-4">Roll Number</th>
                      <th className="py-2.5 px-4">Name</th>
                      <th className="py-2.5 px-4">Marks (Max {activeSchedule.totalMarks})</th>
                      <th className="py-2.5 px-4">Present / Absent</th>
                      <th className="py-2.5 px-4">Remark</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {marksDraft.map((row, idx) => (
                      <tr key={row.sevakId}>
                        <td className="py-2.5 px-4 font-bold">{row.rollNo}</td>
                        <td className="py-2.5 px-4">{row.sevakName}</td>
                        <td className="py-2.5 px-4">
                          <input
                            type="number"
                            disabled={isExpired || row.status === "Absent"}
                            min={0}
                            max={activeSchedule.totalMarks}
                            value={row.marks}
                            onChange={(e) => {
                              const next = [...marksDraft];
                              next[idx].marks = Number(e.target.value);
                              setMarksDraft(next);
                            }}
                            className="w-24 rounded border border-slate-300 px-2 py-1 text-xs disabled:bg-slate-100"
                          />
                        </td>
                        <td className="py-2.5 px-4">
                          <select
                            disabled={isExpired}
                            value={row.status}
                            onChange={(e) => {
                              const next = [...marksDraft];
                              next[idx].status = e.target.value;
                              if (e.target.value === "Absent") next[idx].marks = 0;
                              setMarksDraft(next);
                            }}
                            className="rounded border border-slate-300 px-2 py-1 text-xs disabled:bg-slate-100"
                          >
                            <option value="Present">Present</option>
                            <option value="Absent">Absent</option>
                          </select>
                        </td>
                        <td className="py-2.5 px-4">
                          <input
                            type="text"
                            disabled={isExpired}
                            value={row.remark}
                            onChange={(e) => {
                              const next = [...marksDraft];
                              next[idx].remark = e.target.value;
                              setMarksDraft(next);
                            }}
                            className="w-full rounded border border-slate-300 px-2 py-1 text-xs disabled:bg-slate-100"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {!isExpired && (
                <button
                  type="button"
                  onClick={handleSaveMarks}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Save Exam Marks
                </button>
              )}
            </>
          )}
        </div>
      )}

      {/* 5. EXAM HISTORY TABLE (Exact 8 Columns Specified) */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs">
        <div className="p-4 border-b border-slate-200 font-bold text-sm text-slate-900">Exam History</div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="py-3 px-4">Exam Type</th>
                <th className="py-3 px-4">Exam Name</th>
                <th className="py-3 px-4">Exam Date</th>
                <th className="py-3 px-4">Total Marks</th>
                <th className="py-3 px-4">Present Count</th>
                <th className="py-3 px-4">Absent Count</th>
                <th className="py-3 px-4">View</th>
                <th className="py-3 px-4 text-right">Delete</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedSchedules.map((sched) => {
                const presentCount = (sched.marksEntries || []).filter((m: any) => m.status === "Present").length;
                const absentCount = (sched.marksEntries || []).filter((m: any) => m.status === "Absent").length;
                return (
                  <tr key={sched._id} className="hover:bg-slate-50/80">
                    <td className="py-3 px-4">{sched.examType?.name}</td>
                    <td className="py-3 px-4 font-semibold text-slate-900">{sched.examMaster?.examName}</td>
                    <td className="py-3 px-4">{format(new Date(sched.examDate), "dd-MM-yyyy")}</td>
                    <td className="py-3 px-4 font-semibold">{sched.totalMarks}</td>
                    <td className="py-3 px-4 text-emerald-700 font-semibold">{presentCount}</td>
                    <td className="py-3 px-4 text-rose-600 font-semibold">{absentCount}</td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => openMarksWindow(sched)}
                        className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                      >
                        <Eye className="w-3.5 h-3.5" /> Marks Entry / View
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          if (!confirm("Delete this exam record?")) return;
                          await fetch(`/api/exams?id=${sched._id}`, { method: "DELETE" });
                          loadAll();
                        }}
                        className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Pagination
          page={page}
          totalPages={Math.ceil(schedules.length / PAGE_SIZE)}
          totalItems={schedules.length}
          onPageChange={setPage}
        />
      </div>
    </div>
  );
}