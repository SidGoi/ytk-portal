"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { toast } from "sonner";
import { useBatch } from "@/context/BatchContext";
import { SmartDropdown } from "@/components/ui/SmartDropdown";
import { Pagination } from "@/components/ui/Pagination";
import { TableRowsSkeleton } from "@/components/ui/PageSkeletons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AppSelect } from "@/components/ui/AppSelect";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  computeExamSummary,
  computeMarkMetrics,
  downloadExamMarksheetXlsx,
  downloadExamMarksheetPdf,
  formatExamDate,
  getTodayDateInput,
  isExamCompleted,
  resolveExamDisplayName,
  toDateInputValue,
  validateExamPayload,
  type ExamAttendanceStatus,
  type ExamMarkEntry,
  type ExamRecord,
} from "@/lib/examUtils";
import {
  Plus,
  Search,
  Calendar,
  CheckCircle2,
  ClipboardEdit,
  Download,
  FileSpreadsheet,
  Pencil,
  Trash2,
  Loader2,
  Award,
  ArrowLeft,
  Printer,
  Clock,
  Check,
  X,
} from "lucide-react";

interface ExamTypeItem {
  _id: string;
  name: string;
}

interface ExamFormState {
  id?: string;
  examName: string;
  examType: string;
  examDate: string;
  maxMarks: string;
  passingMarks: string;
  remarks: string;
}

const createEmptyExamForm = (): ExamFormState => ({
  examName: "",
  examType: "",
  examDate: getTodayDateInput(),
  maxMarks: "100",
  passingMarks: "35",
  remarks: "",
});

type MarksFilterTab = "ALL" | "Present" | "Absent" | "Pass" | "Fail";

export default function ExamModulePage() {
  const { batches, selectedBatch } = useBatch();
  const activeBatch = selectedBatch || batches[0]?.code || "";

  const [examTypes, setExamTypes] = useState<ExamTypeItem[]>([]);
  const [exams, setExams] = useState<ExamRecord[]>([]);
  const [refreshTick, setRefreshTick] = useState(0);
  const [loadedKey, setLoadedKey] = useState("");

  // Directory filters & pagination
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | "Scheduled" | "Completed">("");
  const [pageState, setPageState] = useState<{ batch: string; page: number }>({
    batch: selectedBatch,
    page: 1,
  });

  // Create / Edit modal
  const [formOpen, setFormOpen] = useState(false);
  const [examForm, setExamForm] = useState<ExamFormState>(createEmptyExamForm);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [submittingExam, setSubmittingExam] = useState(false);

  // Completing & Deleting
  const [completingId, setCompletingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ExamRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Active Marks Entry workspace
  const [activeExam, setActiveExam] = useState<ExamRecord | null>(null);
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [marksDraft, setMarksDraft] = useState<ExamMarkEntry[]>([]);
  const [marksDirty, setMarksDirty] = useState(false);
  const [savingMarks, setSavingMarks] = useState(false);
  const [marksSearch, setMarksSearch] = useState("");
  const [marksFilterTab, setMarksFilterTab] = useState<MarksFilterTab>("ALL");
  const marksInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  // Printable Marksheet preview dialog
  const [printExam, setPrintExam] = useState<ExamRecord | null>(null);

  const page = pageState.batch === selectedBatch ? pageState.page : 1;
  const setPage = (newPage: number) =>
    setPageState({ batch: selectedBatch, page: newPage });

  const requestKey = `${selectedBatch}::${refreshTick}`;
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      fetch("/api/masters?categoryKey=EXAM_TYPE&includeUsage=0", {
        signal: controller.signal,
      }).then((r) => r.json()),
      fetch(`/api/exam?batch=${encodeURIComponent(selectedBatch)}`, {
        signal: controller.signal,
      }).then((r) => r.json()),
    ])
      .then(([typesRes, examRes]) => {
        const typeItems = Array.isArray(typesRes?.items)
          ? typesRes.items
          : Array.isArray(typesRes)
          ? typesRes
          : [];
        setExamTypes(typeItems);
        setExams(Array.isArray(examRes?.schedules) ? examRes.schedules : []);
        setLoadedKey(requestKey);
      })
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === "AbortError") return;
        toast.error("Failed to load exams.");
        setLoadedKey(requestKey);
      });

    return () => controller.abort();
  }, [selectedBatch, requestKey]);

  const filteredExams = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return exams.filter((ex) => {
      const completed = isExamCompleted(ex);
      const effectiveStatus = completed ? "Completed" : "Scheduled";
      if (statusFilter && effectiveStatus !== statusFilter) return false;
      if (!q) return true;
      const title = resolveExamDisplayName(ex).toLowerCase();
      const typeName = (ex.examType?.name || "").toLowerCase();
      return title.includes(q) || typeName.includes(q);
    });
  }, [exams, searchQuery, statusFilter]);

  const PAGE_SIZE = 10;
  const totalPages = Math.max(1, Math.ceil(filteredExams.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedExams = filteredExams.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const overviewStats = useMemo(() => {
    let scheduled = 0;
    let completed = 0;
    let resultsPublished = 0;
    for (const ex of exams) {
      if (isExamCompleted(ex)) completed += 1;
      else scheduled += 1;
      if (ex.marksSavedAt) resultsPublished += 1;
    }
    return {
      total: exams.length,
      scheduled,
      completed,
      resultsPublished,
    };
  }, [exams]);

  const openCreateModal = () => {
    setExamForm(createEmptyExamForm());
    setFormErrors({});
    setFormOpen(true);
  };

  const openEditModal = (ex: ExamRecord) => {
    setExamForm({
      id: ex._id,
      examName: resolveExamDisplayName(ex),
      examType: ex.examType?._id || "",
      examDate: toDateInputValue(ex.examDate) || getTodayDateInput(),
      maxMarks: String(ex.totalMarks || 100),
      passingMarks: String(ex.passingMarks ?? 35),
      remarks: ex.remarks || "",
    });
    setFormErrors({});
    setFormOpen(true);
  };

  const handleExamFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingExam) return;

    if (!examForm.id && !activeBatch) {
      toast.error("Please select or create a Talim Batch from the top-right selector.");
      return;
    }

    const errors = validateExamPayload({
      examName: examForm.examName,
      examDate: examForm.examDate,
      maxMarks: examForm.maxMarks,
      passingMarks: examForm.passingMarks,
    });
    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      toast.error(Object.values(errors)[0]);
      return;
    }

    setSubmittingExam(true);
    try {
      const isEditing = Boolean(examForm.id);
      const res = await fetch("/api/exam", {
        method: isEditing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          isEditing
            ? {
                id: examForm.id,
                examName: examForm.examName.trim(),
                examType: examForm.examType || null,
                examDate: examForm.examDate,
                maxMarks: Number(examForm.maxMarks),
                passingMarks: Number(examForm.passingMarks),
                remarks: examForm.remarks.trim(),
              }
            : {
                action: "CREATE_EXAM",
                talimBatch: activeBatch,
                examName: examForm.examName.trim(),
                examType: examForm.examType || null,
                examDate: examForm.examDate,
                maxMarks: Number(examForm.maxMarks),
                passingMarks: Number(examForm.passingMarks),
                remarks: examForm.remarks.trim(),
              }
        ),
      });

      const data = await res.json();
      if (!res.ok) {
        if (data?.fieldErrors) setFormErrors(data.fieldErrors);
        toast.error(data?.error || "Failed to save exam.");
        return;
      }

      toast.success(
        isEditing
          ? `Exam "${examForm.examName.trim()}" updated.`
          : `Exam "${examForm.examName.trim()}" created.`
      );
      setFormOpen(false);
      setRefreshTick((t) => t + 1);
    } catch {
      toast.error("Network error while saving exam.");
    } finally {
      setSubmittingExam(false);
    }
  };

  const handleMarkCompleted = async (ex: ExamRecord) => {
    setCompletingId(ex._id);
    try {
      const res = await fetch("/api/exam", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "COMPLETE_EXAM", scheduleId: ex._id }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data?.error || "Failed to mark exam completed.");
        return;
      }
      toast.success(`"${resolveExamDisplayName(ex)}" marked Completed. You can now add marks.`);
      setRefreshTick((t) => t + 1);
    } catch {
      toast.error("Failed to mark exam completed.");
    } finally {
      setCompletingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/exam?id=${deleteTarget._id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data?.error || "Failed to delete exam.");
        return;
      }
      toast.success(`"${resolveExamDisplayName(deleteTarget)}" deleted.`);
      if (activeExam?._id === deleteTarget._id) {
        setActiveExam(null);
        setMarksDraft([]);
      }
      setDeleteTarget(null);
      setRefreshTick((t) => t + 1);
    } catch {
      toast.error("Failed to delete exam.");
    } finally {
      setDeleting(false);
    }
  };

  const openAddMarks = async (ex: ExamRecord) => {
    setLoadingRoster(true);
    setActiveExam(ex);
    setMarksSearch("");
    setMarksFilterTab("ALL");
    setMarksDirty(false);
    try {
      const res = await fetch(`/api/exam?id=${encodeURIComponent(ex._id)}`);
      const data = await res.json();
      if (!res.ok || !data?.exam) {
        toast.error(data?.error || "Failed to load student roster.");
        setActiveExam(null);
        return;
      }
      setActiveExam(data.exam);
      setMarksDraft(data.exam.marksEntries || []);
    } catch {
      toast.error("Failed to load student roster.");
      setActiveExam(null);
    } finally {
      setLoadingRoster(false);
    }
  };

  const fetchExamDetail = async (ex: ExamRecord): Promise<ExamRecord> => {
    try {
      const res = await fetch(`/api/exam?id=${encodeURIComponent(ex._id)}`);
      const data = await res.json();
      if (res.ok && data?.exam) return data.exam as ExamRecord;
    } catch {
      // Fallback to cached row
    }
    return ex;
  };

  const openPrintableMarksheet = async (ex: ExamRecord) => {
    setPrintExam(await fetchExamDetail(ex));
  };

  const handleDownloadMarksheet = async (ex: ExamRecord) => {
    downloadExamMarksheetXlsx(await fetchExamDetail(ex));
    toast.success("Marksheet downloaded.");
  };

  const updateDraftEntry = (
    sevakId: string,
    patch: Partial<{ marks: number; status: ExamAttendanceStatus; remark: string }>
  ) => {
    setMarksDirty(true);
    setMarksDraft((prev) =>
      prev.map((row) => {
        if (row.sevakId !== sevakId) return row;
        const nextStatus: ExamAttendanceStatus = patch.status ?? row.status;
        const nextMarks =
          nextStatus === "Absent"
            ? 0
            : patch.marks !== undefined
            ? patch.marks
            : row.marks;
        return {
          ...row,
          ...patch,
          status: nextStatus,
          marks: nextMarks,
        };
      })
    );
  };

  const handleMarkAllPresent = () => {
    setMarksDirty(true);
    setMarksDraft((prev) => prev.map((row) => ({ ...row, status: "Present" })));
    toast.info("All students marked Present.");
  };

  const handleSaveMarks = async () => {
    if (!activeExam || savingMarks) return;

    const maxMarks = Number(activeExam.totalMarks || 100);
    for (const row of marksDraft) {
      if (row.status === "Present") {
        if (Number.isNaN(row.marks) || row.marks < 0 || row.marks > maxMarks) {
          toast.error(
            `Roll No ${row.rollNo} (${row.sevakName}) marks must be between 0 and ${maxMarks}.`
          );
          return;
        }
      }
    }

    setSavingMarks(true);
    try {
      const res = await fetch("/api/exam", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SAVE_MARKS",
          scheduleId: activeExam._id,
          marksEntries: marksDraft.map((r) => ({
            sevakId: r.sevakId,
            marks: r.status === "Absent" ? 0 : Number(r.marks || 0),
            status: r.status,
            remark: r.remark,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data?.error || "Failed to save marks.");
        return;
      }

      setMarksDraft(data.marksEntries || marksDraft);
      setActiveExam((prev) =>
        prev
          ? {
              ...prev,
              status: "Completed",
              marksSavedAt: data.marksSavedAt || new Date().toISOString(),
              summary: data.summary,
              marksEntries: data.marksEntries || marksDraft,
            }
          : prev
      );
      setMarksDirty(false);
      setRefreshTick((t) => t + 1);
      toast.success("All student marks saved to database.");
    } catch {
      toast.error("Failed to save marks.");
    } finally {
      setSavingMarks(false);
    }
  };

  const liveSummary = useMemo(() => {
    if (!activeExam) return null;
    return computeExamSummary(
      marksDraft,
      Number(activeExam.totalMarks || 100),
      Number(activeExam.passingMarks ?? 0),
      true
    );
  }, [activeExam, marksDraft]);

  const topRankers = useMemo(() => {
    if (!activeExam) return [];
    return [...marksDraft]
      .filter((r) => r.status === "Present" && r.marks > 0)
      .sort((a, b) => b.marks - a.marks || a.rollNo - b.rollNo)
      .slice(0, 3);
  }, [activeExam, marksDraft]);

  const filteredMarksRows = useMemo(() => {
    if (!activeExam) return [];
    const maxMarks = Number(activeExam.totalMarks || 100);
    const passingMarks = Number(activeExam.passingMarks ?? 0);
    const q = marksSearch.trim().toLowerCase();

    return marksDraft.filter((row) => {
      const evaluated = computeMarkMetrics({
        marks: row.marks,
        status: row.status,
        maxMarks,
        passingMarks,
        marksEntered: true,
      });
      if (marksFilterTab === "Present" && row.status !== "Present") return false;
      if (marksFilterTab === "Absent" && row.status !== "Absent") return false;
      if (marksFilterTab === "Pass" && evaluated.result !== "Pass") return false;
      if (marksFilterTab === "Fail" && evaluated.result !== "Fail") return false;

      if (!q) return true;
      return (
        String(row.rollNo).includes(q) ||
        row.sevakName.toLowerCase().includes(q) ||
        (row.ytkId || "").toLowerCase().includes(q)
      );
    });
  }, [activeExam, marksDraft, marksSearch, marksFilterTab]);

  // Live passing percentage hint in Create/Edit modal
  const passingPercentPreview = useMemo(() => {
    const max = Number(examForm.maxMarks);
    const pass = Number(examForm.passingMarks);
    if (!max || max <= 0 || Number.isNaN(pass) || pass < 0) return null;
    return Math.round((pass / max) * 100);
  }, [examForm.maxMarks, examForm.passingMarks]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-semibold text-slate-900">
              Exams &amp; Marksheets
            </h1>
            <span className="rounded-lg bg-blue-50 border border-blue-200/70 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
              {selectedBatch ? `Batch ${selectedBatch}` : "All Batches"}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Create exams, mark completion, enter student-wise marks, and download official marksheets.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {activeExam && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setActiveExam(null);
                setMarksDraft([]);
                setMarksDirty(false);
              }}
              className="rounded-xl text-xs cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 mr-1.5" />
              Back to Exams
            </Button>
          )}
          <Button
            type="button"
            onClick={openCreateModal}
            className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs cursor-pointer"
          >
            <Plus className="w-4 h-4 mr-1.5" />
            Create Exam
          </Button>
        </div>
      </div>

      {/* Focused Marks Entry Workspace */}
      {activeExam ? (
        <div className="space-y-5 print:hidden">
          {/* Exam Meta + Actions Card */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold text-slate-900">
                    {resolveExamDisplayName(activeExam)}
                  </h2>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                    Completed
                  </span>
                  {marksDirty && (
                    <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700">
                      Unsaved Changes
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Date: <span className="font-medium text-slate-700">{formatExamDate(activeExam.examDate)}</span>
                  {" · "}Max Marks: <span className="font-semibold text-slate-800">{activeExam.totalMarks}</span>
                  {" · "}Passing Marks: <span className="font-semibold text-slate-800">{activeExam.passingMarks}</span>
                  {activeExam.marksSavedAt ? (
                    <>
                      {" · "}Last Saved:{" "}
                      <span className="font-medium text-slate-700">
                        {formatExamDate(activeExam.marksSavedAt)}
                      </span>
                    </>
                  ) : null}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={loadingRoster || marksDraft.length === 0}
                  onClick={() =>
                    downloadExamMarksheetXlsx({
                      ...activeExam,
                      marksEntries: marksDraft,
                    })
                  }
                  className="rounded-xl text-xs cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 mr-1.5 text-emerald-600" />
                  Download Excel
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={loadingRoster || marksDraft.length === 0}
                  onClick={() =>
                    setPrintExam({
                      ...activeExam,
                      marksEntries: marksDraft,
                    })
                  }
                  className="rounded-xl text-xs cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 mr-1.5 text-blue-600" />
                  Print / PDF Marksheet
                </Button>
                <Button
                  type="button"
                  disabled={loadingRoster || savingMarks || marksDraft.length === 0}
                  onClick={handleSaveMarks}
                  className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs cursor-pointer"
                >
                  {savingMarks ? (
                    <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                  )}
                  Save Marks
                </Button>
              </div>
            </div>

            {/* Live Stats Strip */}
            {liveSummary && (
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 pt-2 border-t border-slate-100">
                <div className="rounded-xl bg-slate-50 p-2.5">
                  <p className="text-[10px] uppercase font-medium text-slate-500">Total</p>
                  <p className="text-sm font-bold text-slate-900">{liveSummary.totalStudents}</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-2.5">
                  <p className="text-[10px] uppercase font-medium text-slate-500">Present</p>
                  <p className="text-sm font-bold text-blue-600">{liveSummary.appearedCount}</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-2.5">
                  <p className="text-[10px] uppercase font-medium text-slate-500">Absent</p>
                  <p className="text-sm font-bold text-slate-600">{liveSummary.absentCount}</p>
                </div>
                <div className="rounded-xl bg-emerald-50 p-2.5">
                  <p className="text-[10px] uppercase font-medium text-emerald-700">Passed</p>
                  <p className="text-sm font-bold text-emerald-700">{liveSummary.passedCount}</p>
                </div>
                <div className="rounded-xl bg-rose-50 p-2.5">
                  <p className="text-[10px] uppercase font-medium text-rose-600">Failed</p>
                  <p className="text-sm font-bold text-rose-600">{liveSummary.failedCount}</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-2.5">
                  <p className="text-[10px] uppercase font-medium text-slate-500">Pass %</p>
                  <p className="text-sm font-bold text-slate-900">{liveSummary.passPercentage}%</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-2.5">
                  <p className="text-[10px] uppercase font-medium text-slate-500">Avg / High</p>
                  <p className="text-sm font-bold text-slate-900">
                    {liveSummary.averageMarks} / {liveSummary.highestMarks}
                  </p>
                </div>
              </div>
            )}

            {/* Top 3 Performers */}
            {topRankers.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                  <Award className="w-3.5 h-3.5" />
                  Top Performers:
                </span>
                {topRankers.map((r, i) => (
                  <span
                    key={r.sevakId}
                    className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200/70 px-2.5 py-0.5 text-[11px] font-medium text-amber-800"
                  >
                    <span>#{i + 1}</span>
                    <span>
                      Roll {r.rollNo} · {r.sevakName}
                    </span>
                    <span className="font-bold">
                      ({r.marks}/{activeExam.totalMarks})
                    </span>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Marks Table Card */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs">
            <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-64">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <Input
                    value={marksSearch}
                    onChange={(e) => setMarksSearch(e.target.value)}
                    placeholder="Search Roll No, YTK ID, Name..."
                    className="pl-9 h-9 text-xs"
                  />
                </div>

                <div className="inline-flex rounded-xl bg-slate-100 p-1 text-[11px] font-medium">
                  {(["ALL", "Present", "Absent", "Pass", "Fail"] as MarksFilterTab[]).map(
                    (tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setMarksFilterTab(tab)}
                        className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                          marksFilterTab === tab
                            ? "bg-white text-slate-900 shadow-xs font-semibold"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        {tab === "ALL" ? "All" : tab}
                      </button>
                    )
                  )}
                </div>
              </div>

              <Button
                type="button"
                variant="outline"
                onClick={handleMarkAllPresent}
                className="rounded-xl h-8 text-xs cursor-pointer"
              >
                <Check className="w-3.5 h-3.5 mr-1 text-emerald-600" />
                Mark All Present
              </Button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase text-slate-500">
                    <th className="py-3 px-4">Roll No</th>
                    <th className="py-3 px-4">YTK ID</th>
                    <th className="py-3 px-4">Student Name</th>
                    <th className="py-3 px-4">Attendance</th>
                    <th className="py-3 px-4">
                      Marks (0–{activeExam.totalMarks})
                    </th>
                    <th className="py-3 px-4">% / Grade</th>
                    <th className="py-3 px-4">Result</th>
                    <th className="py-3 px-4">Remark</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingRoster ? (
                    <TableRowsSkeleton rows={6} cols={8} />
                  ) : filteredMarksRows.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-400">
                        {marksDraft.length === 0
                          ? `No Sevaks registered in Batch ${activeExam.talimBatch} yet.`
                          : "No students match the current filter."}
                      </td>
                    </tr>
                  ) : (
                    filteredMarksRows.map((row, rowIdx) => {
                      const maxMarks = Number(activeExam.totalMarks || 100);
                      const passingMarks = Number(activeExam.passingMarks ?? 0);
                      const isInvalid =
                        row.status === "Present" &&
                        (Number.isNaN(row.marks) || row.marks < 0 || row.marks > maxMarks);
                      const liveEval = computeMarkMetrics({
                        marks: row.marks,
                        status: row.status,
                        maxMarks,
                        passingMarks,
                        marksEntered: true,
                      });

                      return (
                        <tr key={row.sevakId} className="hover:bg-slate-50/80">
                          <td className="py-2.5 px-4 font-bold text-slate-800">
                            {row.rollNo}
                          </td>
                          <td className="py-2.5 px-4 font-mono text-blue-600 font-medium">
                            {row.ytkId || "—"}
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="font-medium text-slate-900">{row.sevakName}</div>
                            {row.city && (
                              <div className="text-[11px] text-slate-500">{row.city}</div>
                            )}
                          </td>
                          <td className="py-2.5 px-4">
                            <AppSelect
                              size="sm"
                              value={row.status}
                              onValueChange={(v) =>
                                updateDraftEntry(row.sevakId, {
                                  status: v as ExamAttendanceStatus,
                                })
                              }
                              aria-label={`Attendance status for ${row.sevakName}`}
                              className={`h-8 rounded-lg px-2 text-xs font-medium ${
                                row.status === "Absent"
                                  ? "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300"
                                  : "text-slate-700"
                              }`}
                              options={[
                                { value: "Present", label: "Present" },
                                { value: "Absent", label: "Absent" },
                              ]}
                            />
                          </td>
                          <td className="py-2.5 px-4">
                            <input
                              ref={(el) => {
                                marksInputRefs.current[row.sevakId] = el;
                              }}
                              type="number"
                              disabled={row.status === "Absent"}
                              min={0}
                              max={maxMarks}
                              step="any"
                              value={row.status === "Absent" ? 0 : row.marks}
                              onChange={(e) =>
                                updateDraftEntry(row.sevakId, {
                                  marks: e.target.value === "" ? 0 : Number(e.target.value),
                                })
                              }
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === "ArrowDown") {
                                  e.preventDefault();
                                  const nextRow = filteredMarksRows[rowIdx + 1];
                                  if (nextRow) {
                                    marksInputRefs.current[nextRow.sevakId]?.focus();
                                    marksInputRefs.current[nextRow.sevakId]?.select();
                                  }
                                } else if (e.key === "ArrowUp") {
                                  e.preventDefault();
                                  const prevRow = filteredMarksRows[rowIdx - 1];
                                  if (prevRow) {
                                    marksInputRefs.current[prevRow.sevakId]?.focus();
                                    marksInputRefs.current[prevRow.sevakId]?.select();
                                  }
                                }
                              }}
                              className={`w-24 h-8 rounded-lg border px-2.5 text-xs font-semibold outline-none disabled:opacity-50 disabled:cursor-not-allowed ${
                                isInvalid
                                  ? "border-rose-500 ring-1 ring-rose-400 text-rose-700"
                                  : "border-slate-300 focus:border-blue-500"
                              }`}
                            />
                          </td>
                          <td className="py-2.5 px-4 text-slate-700">
                            {row.status === "Absent" ? (
                              <span className="text-slate-400">—</span>
                            ) : (
                              <span>
                                {liveEval.percentage}%{" "}
                                <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                                  {liveEval.grade}
                                </span>
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-4">
                            <span
                              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                liveEval.result === "Pass"
                                  ? "bg-emerald-50 text-emerald-700"
                                  : liveEval.result === "Fail"
                                  ? "bg-rose-50 text-rose-700"
                                  : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {liveEval.result}
                            </span>
                          </td>
                          <td className="py-2.5 px-4">
                            <input
                              type="text"
                              value={row.remark || ""}
                              onChange={(e) =>
                                updateDraftEntry(row.sevakId, { remark: e.target.value })
                              }
                              placeholder="Optional remark"
                              className="w-40 h-8 rounded-lg border border-slate-300 px-2.5 text-xs outline-none focus:border-blue-500"
                            />
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        /* Main Exams Overview + List */
        <div className="space-y-5 print:hidden">
          {/* KPI Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs">
              <p className="text-[11px] font-medium text-slate-500">Total Exams</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">{overviewStats.total}</p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs">
              <p className="text-[11px] font-medium text-slate-500">Scheduled</p>
              <p className="text-2xl font-bold text-blue-600 mt-1">{overviewStats.scheduled}</p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs">
              <p className="text-[11px] font-medium text-slate-500">Completed</p>
              <p className="text-2xl font-bold text-emerald-600 mt-1">{overviewStats.completed}</p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs">
              <p className="text-[11px] font-medium text-slate-500">Marks Entered</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">
                {overviewStats.resultsPublished}
              </p>
            </div>
          </div>

          {/* Exams Table */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs">
            <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="relative w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <Input
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search exam name or type..."
                  className="pl-9 pr-8 h-9 text-xs"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                    aria-label="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <AppSelect
                value={statusFilter}
                onValueChange={(v) => {
                  setStatusFilter(v as "" | "Scheduled" | "Completed");
                  setPage(1);
                }}
                aria-label="Filter by exam status"
                className="h-9 rounded-lg px-3 text-xs"
                options={[
                  { value: "", label: "All Exam Statuses" },
                  { value: "Scheduled", label: "Scheduled" },
                  { value: "Completed", label: "Completed" },
                ]}
              />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase text-slate-500">
                    <th className="py-3 px-4">Exam Name</th>
                    <th className="py-3 px-4">Exam Date</th>
                    <th className="py-3 px-4">Max / Passing</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Marks Summary</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <TableRowsSkeleton rows={4} cols={6} />
                  ) : paginatedExams.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-400">
                        {exams.length === 0 ? (
                          <div className="space-y-2">
                            <p>No exams created for {selectedBatch ? `Batch ${selectedBatch}` : "this view"} yet.</p>
                            <Button
                              type="button"
                              onClick={openCreateModal}
                              className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs h-8 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5 mr-1" />
                              Create First Exam
                            </Button>
                          </div>
                        ) : (
                          "No exams match your filter."
                        )}
                      </td>
                    </tr>
                  ) : (
                    paginatedExams.map((ex) => {
                      const completed = isExamCompleted(ex);
                      const hasMarks = Boolean(ex.marksSavedAt);
                      const summary = ex.summary;

                      return (
                        <tr key={ex._id} className="hover:bg-slate-50/80">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900">
                              {resolveExamDisplayName(ex)}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Batch {ex.talimBatch}
                              {ex.examType?.name ? ` · ${ex.examType.name}` : ""}
                              {ex.remarks ? ` · ${ex.remarks}` : ""}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-slate-700">
                            <div className="inline-flex items-center gap-1.5">
                              <Calendar className="w-3.5 h-3.5 text-slate-400" />
                              {formatExamDate(ex.examDate)}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <span className="font-semibold text-slate-900">{ex.totalMarks}</span>
                            <span className="text-slate-400 mx-1">/</span>
                            <span className="font-medium text-slate-700">{ex.passingMarks}</span>
                            <span className="ml-1 text-[10px] text-slate-400">
                              ({Math.round((ex.passingMarks / (ex.totalMarks || 1)) * 100)}%)
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            {completed ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                                <CheckCircle2 className="w-3 h-3" />
                                Completed
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
                                <Clock className="w-3 h-3" />
                                Scheduled
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            {hasMarks && summary ? (
                              <div className="space-y-0.5">
                                <div className="text-slate-800 font-medium">
                                  Pass {summary.passedCount}/{summary.appearedCount} ({summary.passPercentage}%)
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  Avg: {summary.averageMarks} · High: {summary.highestMarks} · Abs: {summary.absentCount}
                                </div>
                              </div>
                            ) : (
                              <span className="text-slate-400">Marks not entered</span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex flex-wrap items-center justify-end gap-1.5">
                              {!completed ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={completingId === ex._id}
                                  onClick={() => handleMarkCompleted(ex)}
                                  className="h-8 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] cursor-pointer"
                                >
                                  {completingId === ex._id ? (
                                    <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                                  ) : (
                                    <CheckCircle2 className="w-3 h-3 mr-1" />
                                  )}
                                  Mark Completed
                                </Button>
                              ) : (
                                <>
                                  <Button
                                    type="button"
                                    size="sm"
                                    onClick={() => openAddMarks(ex)}
                                    className={`h-8 rounded-lg text-[11px] cursor-pointer ${
                                      hasMarks
                                        ? "bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200"
                                        : "bg-emerald-600 hover:bg-emerald-700 text-white"
                                    }`}
                                  >
                                    <ClipboardEdit className="w-3.5 h-3.5 mr-1" />
                                    {hasMarks ? "Edit Marks" : "Add Marks"}
                                  </Button>

                                  <button
                                    type="button"
                                    onClick={() => handleDownloadMarksheet(ex)}
                                    title="Download Excel Marksheet"
                                    className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-slate-200 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer transition"
                                  >
                                    <Download className="w-3.5 h-3.5 text-emerald-600" />
                                    Marksheet
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => openPrintableMarksheet(ex)}
                                    title="Print / Save PDF Marksheet"
                                    className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 cursor-pointer transition"
                                  >
                                    <Printer className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}

                              <button
                                type="button"
                                onClick={() => openEditModal(ex)}
                                title="Edit Exam"
                                className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 cursor-pointer transition"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(ex)}
                                title="Delete Exam"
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

            <Pagination
              page={safePage}
              totalPages={totalPages}
              totalItems={filteredExams.length}
              onPageChange={setPage}
            />
          </div>
        </div>
      )}

      {/* Create / Edit Exam Dialog */}
      <Dialog
        open={formOpen}
        onOpenChange={(open) => {
          if (!open && !submittingExam) setFormOpen(false);
        }}
      >
        <DialogContent className="sm:max-w-lg rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-slate-900">
              {examForm.id ? "Edit Exam" : "Create New Exam"}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              {examForm.id
                ? "Update exam name, date, max marks, or passing marks."
                : `Schedule an exam for Batch ${activeBatch || "—"}. Past dates auto-complete; today/future dates start Scheduled until marked Completed.`}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleExamFormSubmit} className="space-y-4 mt-2">
            <div className="space-y-1.5">
              <Label htmlFor="exam-name" className="text-xs font-medium text-slate-700">
                Exam Name *
              </Label>
              <Input
                id="exam-name"
                value={examForm.examName}
                onChange={(e) => {
                  setExamForm((f) => ({ ...f, examName: e.target.value }));
                  setFormErrors((er) => ({ ...er, examName: "" }));
                }}
                placeholder="e.g. Monthly Assessment 1"
                className={`h-9 text-xs ${formErrors.examName ? "border-rose-500" : ""}`}
              />
              {formErrors.examName && (
                <p className="text-[11px] text-rose-600">{formErrors.examName}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="exam-date" className="text-xs font-medium text-slate-700">
                  Exam Date *
                </Label>
                <Input
                  id="exam-date"
                  type="date"
                  min="2000-01-01"
                  max="2100-12-31"
                  value={examForm.examDate}
                  onChange={(e) => {
                    setExamForm((f) => ({ ...f, examDate: e.target.value }));
                    setFormErrors((er) => ({ ...er, examDate: "" }));
                  }}
                  className={`h-9 text-xs ${formErrors.examDate ? "border-rose-500" : ""}`}
                />
                {formErrors.examDate && (
                  <p className="text-[11px] text-rose-600">{formErrors.examDate}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <SmartDropdown
                  label="Exam Category (Optional)"
                  category="EXAM_TYPE"
                  options={examTypes}
                  value={examForm.examType}
                  onChange={(val) => setExamForm((f) => ({ ...f, examType: val }))}
                  onOptionAdded={(item) =>
                    setExamTypes((prev) =>
                      prev.some((x) => x._id === item._id) ? prev : [...prev, item]
                    )
                  }
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="max-marks" className="text-xs font-medium text-slate-700">
                  Max Marks *
                </Label>
                <Input
                  id="max-marks"
                  type="number"
                  min={1}
                  max={10000}
                  value={examForm.maxMarks}
                  onChange={(e) => {
                    setExamForm((f) => ({ ...f, maxMarks: e.target.value }));
                    setFormErrors((er) => ({ ...er, maxMarks: "", passingMarks: "" }));
                  }}
                  placeholder="100"
                  className={`h-9 text-xs ${formErrors.maxMarks ? "border-rose-500" : ""}`}
                />
                {formErrors.maxMarks && (
                  <p className="text-[11px] text-rose-600">{formErrors.maxMarks}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="passing-marks" className="text-xs font-medium text-slate-700">
                    Passing Marks *
                  </Label>
                  {passingPercentPreview !== null && (
                    <span className="text-[10px] font-medium text-slate-500">
                      {passingPercentPreview}% of max
                    </span>
                  )}
                </div>
                <Input
                  id="passing-marks"
                  type="number"
                  min={0}
                  max={Number(examForm.maxMarks) || 10000}
                  value={examForm.passingMarks}
                  onChange={(e) => {
                    setExamForm((f) => ({ ...f, passingMarks: e.target.value }));
                    setFormErrors((er) => ({ ...er, passingMarks: "" }));
                  }}
                  placeholder="35"
                  className={`h-9 text-xs ${formErrors.passingMarks ? "border-rose-500" : ""}`}
                />
                {formErrors.passingMarks && (
                  <p className="text-[11px] text-rose-600">{formErrors.passingMarks}</p>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="exam-remarks" className="text-xs font-medium text-slate-700">
                Remarks / Syllabus Note (Optional)
              </Label>
              <Input
                id="exam-remarks"
                value={examForm.remarks}
                onChange={(e) => setExamForm((f) => ({ ...f, remarks: e.target.value }))}
                placeholder="e.g. Vachanamrut + Shikshapatri Chapters 1-5"
                className="h-9 text-xs"
              />
            </div>

            <DialogFooter className="pt-2 bg-transparent border-0 p-0 m-0 flex-row justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={submittingExam}
                onClick={() => setFormOpen(false)}
                className="rounded-xl text-xs cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={submittingExam}
                className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs cursor-pointer"
              >
                {submittingExam && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
                {examForm.id ? "Save Changes" : "Create Exam"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeleteTarget(null);
        }}
      >
        <DialogContent showCloseButton={false} className="sm:max-w-md rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-slate-900">
              Delete Exam
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-600">
              Are you sure you want to delete{" "}
              <span className="font-semibold text-slate-900">
                {deleteTarget ? resolveExamDisplayName(deleteTarget) : ""}
              </span>
              ? All entered marks for this exam will also be removed.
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
              onClick={handleConfirmDelete}
              className="rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs cursor-pointer"
            >
              {deleting && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
              Yes, Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Printable / PDF Marksheet Dialog */}
      <Dialog
        open={Boolean(printExam)}
        onOpenChange={(open) => {
          if (!open) setPrintExam(null);
        }}
      >
        <DialogContent className="sm:max-w-4xl max-h-[88dvh] overflow-y-auto rounded-2xl p-4 sm:p-6">
          {printExam && (
            <>
              <DialogHeader className="print:hidden">
                <DialogTitle className="text-base font-semibold text-slate-900">
                  Printable Exam Marksheet
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-500">
                  Print directly or choose &ldquo;Save as PDF&rdquo; in the print dialog.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 text-xs">
                <div className="border-b border-slate-200 pb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      Yuva Talim Kendra — Official Exam Marksheet
                    </h2>
                    <p className="text-slate-600 mt-0.5">
                      Exam: <span className="font-semibold">{resolveExamDisplayName(printExam)}</span>
                      {" · "}Batch: <span className="font-semibold">{printExam.talimBatch}</span>
                      {" · "}Date: <span className="font-semibold">{formatExamDate(printExam.examDate)}</span>
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-slate-700 font-semibold">
                      Max Marks: {printExam.totalMarks} | Passing: {printExam.passingMarks}
                    </p>
                  </div>
                </div>

                {(() => {
                  const sorted = [...(printExam.marksEntries || [])].sort(
                    (a, b) => a.rollNo - b.rollNo
                  );
                  const max = Number(printExam.totalMarks || 100);
                  const pass = Number(printExam.passingMarks ?? 0);
                  const hasSaved = Boolean(printExam.marksSavedAt);
                  const summary = computeExamSummary(sorted, max, pass, hasSaved);

                  return (
                    <>
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2 text-center">
                        <div className="rounded-lg border border-slate-200 p-2">
                          <div className="text-[10px] text-slate-500">Students</div>
                          <div className="font-bold">{summary.totalStudents}</div>
                        </div>
                        <div className="rounded-lg border border-slate-200 p-2">
                          <div className="text-[10px] text-slate-500">Present</div>
                          <div className="font-bold">{summary.appearedCount}</div>
                        </div>
                        <div className="rounded-lg border border-slate-200 p-2">
                          <div className="text-[10px] text-slate-500">Absent</div>
                          <div className="font-bold">{summary.absentCount}</div>
                        </div>
                        <div className="rounded-lg border border-slate-200 p-2">
                          <div className="text-[10px] text-slate-500">Passed</div>
                          <div className="font-bold text-emerald-700">{summary.passedCount}</div>
                        </div>
                        <div className="rounded-lg border border-slate-200 p-2">
                          <div className="text-[10px] text-slate-500">Pass %</div>
                          <div className="font-bold">{summary.passPercentage}%</div>
                        </div>
                        <div className="rounded-lg border border-slate-200 p-2">
                          <div className="text-[10px] text-slate-500">Highest</div>
                          <div className="font-bold">{summary.highestMarks}</div>
                        </div>
                      </div>

                      <div className="overflow-x-auto rounded-lg border border-slate-200">
                        <table className="w-full text-left border-collapse">
                        <thead className="bg-slate-50 text-[11px] uppercase text-slate-600 border-b border-slate-200">
                          <tr>
                            <th className="py-2 px-3">Roll</th>
                            <th className="py-2 px-3">YTK ID</th>
                            <th className="py-2 px-3">Student Name</th>
                            <th className="py-2 px-3">Status</th>
                            <th className="py-2 px-3">Marks</th>
                            <th className="py-2 px-3">%</th>
                            <th className="py-2 px-3">Grade</th>
                            <th className="py-2 px-3">Result</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {sorted.map((row) => {
                            const m = computeMarkMetrics({
                              marks: row.marks,
                              status: row.status,
                              maxMarks: max,
                              passingMarks: pass,
                              marksEntered: hasSaved || row.result !== "Pending",
                            });
                            return (
                              <tr key={row.sevakId}>
                                <td className="py-1.5 px-3 font-semibold">{row.rollNo}</td>
                                <td className="py-1.5 px-3 font-mono">{row.ytkId || "—"}</td>
                                <td className="py-1.5 px-3">{row.sevakName}</td>
                                <td className="py-1.5 px-3">{row.status}</td>
                                <td className="py-1.5 px-3 font-semibold">
                                  {row.status === "Absent" ? "AB" : `${m.marks}/${max}`}
                                </td>
                                <td className="py-1.5 px-3">
                                  {row.status === "Absent" ? "—" : `${m.percentage}%`}
                                </td>
                                <td className="py-1.5 px-3">{m.grade}</td>
                                <td className="py-1.5 px-3 font-semibold">{m.result}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                        </table>
                      </div>
                    </>
                  );
                })()}
              </div>

              <DialogFooter className="mt-4 print:hidden bg-transparent border-0 p-0 m-0 flex-wrap flex-row justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => downloadExamMarksheetXlsx(printExam)}
                  className="rounded-xl text-xs cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 mr-1.5 text-emerald-600" />
                  Download Excel
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => downloadExamMarksheetPdf(printExam)}
                  className="rounded-xl text-xs cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 mr-1.5 text-blue-600" />
                  Download PDF
                </Button>
                <Button
                  type="button"
                  onClick={() => window.print()}
                  className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 mr-1.5" />
                  Print
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
