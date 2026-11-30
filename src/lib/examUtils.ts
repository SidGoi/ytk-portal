import * as XLSX from "xlsx";
import { downloadFormattedPdfTable } from "@/lib/exportUtils";

export type ExamAttendanceStatus = "Present" | "Absent";
export type ExamResultStatus = "Pass" | "Fail" | "Absent" | "Pending";
export type ExamLifecycleStatus = "Scheduled" | "Completed";

export interface ExamMarkEntry {
  sevakId: string;
  ytkId?: string;
  rollNo: number;
  sevakName: string;
  city?: string;
  marks: number;
  percentage: number;
  grade: string;
  result: ExamResultStatus;
  status: ExamAttendanceStatus;
  remark: string;
}

export interface ExamSummary {
  totalStudents: number;
  appearedCount: number;
  absentCount: number;
  passedCount: number;
  failedCount: number;
  passPercentage: number;
  highestMarks: number;
  lowestMarks: number;
  averageMarks: number;
}

export interface ExamRecord {
  _id: string;
  talimBatch: string;
  examName: string;
  examDate: string;
  totalMarks: number;
  passingMarks: number;
  status: ExamLifecycleStatus;
  completedAt?: string | null;
  marksSavedAt?: string | null;
  marksUpdatedBy?: string;
  remarks?: string;
  examType?: { _id: string; name: string } | null;
  examMaster?: { _id: string; examName: string } | null;
  summary?: ExamSummary;
  marksEntries: ExamMarkEntry[];
}

export function getTodayDateInput(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function toDateInputValue(dateVal: string | Date | undefined): string {
  if (!dateVal) return "";
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

export function formatExamDate(dateVal: string | Date | undefined): string {
  if (!dateVal) return "—";
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function isValidCalendarDate(dateStr: string): boolean {
  const match = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

export function validateExamPayload(input: {
  examName: string;
  examDate: string;
  maxMarks: number | string;
  passingMarks: number | string;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  const name = String(input.examName || "").trim();
  const dateStr = String(input.examDate || "").trim();
  const max = Number(input.maxMarks);
  const passing = Number(input.passingMarks);

  if (!name) {
    errors.examName = "Exam name is required.";
  } else if (name.length < 2) {
    errors.examName = "Exam name must be at least 2 characters.";
  } else if (name.length > 120) {
    errors.examName = "Exam name must be 120 characters or fewer.";
  }

  if (!dateStr) {
    errors.examDate = "Exam date is required.";
  } else if (!isValidCalendarDate(dateStr)) {
    errors.examDate = "Enter a valid calendar date (year 2000–2100).";
  }

  if (input.maxMarks === "" || Number.isNaN(max) || max <= 0) {
    errors.maxMarks = "Max marks must be greater than 0.";
  } else if (max > 10000) {
    errors.maxMarks = "Max marks cannot exceed 10,000.";
  }

  if (input.passingMarks === "" || Number.isNaN(passing) || passing < 0) {
    errors.passingMarks = "Passing marks must be 0 or greater.";
  } else if (!Number.isNaN(max) && max > 0 && passing > max) {
    errors.passingMarks = "Passing marks cannot exceed max marks.";
  }

  return errors;
}

export function resolveExamDisplayName(exam: {
  examName?: string;
  examMaster?: { examName?: string } | null;
}): string {
  return (exam.examName || exam.examMaster?.examName || "Untitled Exam").trim();
}

export function isExamCompleted(exam: {
  status?: string;
  examDate?: string | Date;
}): boolean {
  if (exam.status === "Completed") return true;
  const dateStr = toDateInputValue(exam.examDate);
  if (!dateStr) return false;
  return dateStr < getTodayDateInput();
}

export function computeMarkMetrics(params: {
  marks: number;
  status: ExamAttendanceStatus;
  maxMarks: number;
  passingMarks: number;
  marksEntered?: boolean;
}): {
  marks: number;
  percentage: number;
  grade: string;
  result: ExamResultStatus;
} {
  const { status, maxMarks, passingMarks, marksEntered = true } = params;

  if (status === "Absent") {
    return { marks: 0, percentage: 0, grade: "AB", result: "Absent" };
  }

  const safeMarks = Math.max(0, Math.min(maxMarks, Number(params.marks) || 0));
  if (!marksEntered) {
    return { marks: safeMarks, percentage: 0, grade: "-", result: "Pending" };
  }

  const pct = maxMarks > 0 ? Number(((safeMarks / maxMarks) * 100).toFixed(2)) : 0;
  const passed = safeMarks >= passingMarks;

  let grade = "D";
  if (!passed) grade = "F";
  else if (pct >= 90) grade = "A+";
  else if (pct >= 80) grade = "A";
  else if (pct >= 70) grade = "B+";
  else if (pct >= 60) grade = "B";
  else if (pct >= 50) grade = "C";

  return {
    marks: safeMarks,
    percentage: pct,
    grade,
    result: passed ? "Pass" : "Fail",
  };
}

export function computeExamSummary(
  entries: ExamMarkEntry[],
  maxMarks: number,
  passingMarks: number,
  marksEntered = true
): ExamSummary {
  const totalStudents = entries.length;
  let appearedCount = 0;
  let absentCount = 0;
  let passedCount = 0;
  let failedCount = 0;
  let sumMarks = 0;
  let highestMarks = 0;
  let lowestMarks = totalStudents > 0 ? maxMarks : 0;

  for (const row of entries) {
    if (row.status === "Absent") {
      absentCount += 1;
      continue;
    }
    const evaluated = computeMarkMetrics({
      marks: row.marks,
      status: row.status,
      maxMarks,
      passingMarks,
      marksEntered,
    });
    appearedCount += 1;
    sumMarks += evaluated.marks;
    if (appearedCount === 1) {
      highestMarks = evaluated.marks;
      lowestMarks = evaluated.marks;
    } else {
      highestMarks = Math.max(highestMarks, evaluated.marks);
      lowestMarks = Math.min(lowestMarks, evaluated.marks);
    }
    if (evaluated.result === "Pass") passedCount += 1;
    else if (evaluated.result === "Fail") failedCount += 1;
  }

  if (appearedCount === 0) {
    lowestMarks = 0;
  }

  const averageMarks =
    appearedCount > 0 ? Number((sumMarks / appearedCount).toFixed(2)) : 0;
  const passPercentage =
    appearedCount > 0 ? Number(((passedCount / appearedCount) * 100).toFixed(1)) : 0;

  return {
    totalStudents,
    appearedCount,
    absentCount,
    passedCount,
    failedCount,
    passPercentage,
    highestMarks,
    lowestMarks,
    averageMarks,
  };
}

export function downloadExamMarksheetXlsx(exam: ExamRecord) {
  const examTitle = resolveExamDisplayName(exam);
  const passingMarks = Number(exam.passingMarks ?? 0);
  const maxMarks = Number(exam.totalMarks || 100);
  const hasSavedMarks = Boolean(exam.marksSavedAt);
  const entries = [...(exam.marksEntries || [])].sort((a, b) => a.rollNo - b.rollNo);
  const summary = computeExamSummary(entries, maxMarks, passingMarks, hasSavedMarks);

  const sheetRows: (string | number)[][] = [
    ["Yuva Talim Kendra — Official Exam Marksheet"],
    ["Exam Name", examTitle, "Batch", exam.talimBatch],
    ["Exam Date", formatExamDate(exam.examDate), "Max Marks", maxMarks],
    ["Passing Marks", passingMarks, "Pass %", `${summary.passPercentage}%`],
    [],
    [
      "Roll No",
      "YTK ID",
      "Student Name",
      "City",
      "Attendance",
      "Marks Obtained",
      "Max Marks",
      "Percentage (%)",
      "Grade",
      "Result",
      "Remark",
    ],
    ...entries.map((entry) => {
      const m = computeMarkMetrics({
        marks: entry.marks,
        status: entry.status,
        maxMarks,
        passingMarks,
        marksEntered: hasSavedMarks || entry.result !== "Pending",
      });
      return [
        entry.rollNo,
        entry.ytkId || "",
        entry.sevakName,
        entry.city || "",
        entry.status,
        entry.status === "Absent" ? "AB" : m.marks,
        maxMarks,
        entry.status === "Absent" ? 0 : m.percentage,
        m.grade,
        m.result,
        entry.remark || "",
      ];
    }),
  ];

  const summaryRows: (string | number)[][] = [
    ["Exam Summary Report"],
    ["Exam Name", examTitle],
    ["Talim Batch", exam.talimBatch],
    ["Exam Date", formatExamDate(exam.examDate)],
    ["Max Marks", maxMarks],
    ["Passing Marks", passingMarks],
    [],
    ["Metric", "Value"],
    ["Total Students", summary.totalStudents],
    ["Present (Appeared)", summary.appearedCount],
    ["Absent", summary.absentCount],
    ["Passed", summary.passedCount],
    ["Failed", summary.failedCount],
    ["Pass Percentage", `${summary.passPercentage}%`],
    ["Highest Marks", summary.highestMarks],
    ["Lowest Marks (Present)", summary.lowestMarks],
    ["Average Marks", summary.averageMarks],
  ];

  const wb = XLSX.utils.book_new();
  const wsMarks = XLSX.utils.aoa_to_sheet(sheetRows);
  wsMarks["!cols"] = [
    { wch: 10 },
    { wch: 16 },
    { wch: 28 },
    { wch: 18 },
    { wch: 12 },
    { wch: 15 },
    { wch: 12 },
    { wch: 15 },
    { wch: 9 },
    { wch: 10 },
    { wch: 24 },
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary["!cols"] = [{ wch: 24 }, { wch: 28 }];

  XLSX.utils.book_append_sheet(wb, wsMarks, "Marksheet");
  XLSX.utils.book_append_sheet(wb, wsSummary, "Summary");

  const safeSlug = examTitle.replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_|_$/g, "");
  XLSX.writeFile(wb, `${safeSlug || "Exam"}_Marksheet_${exam.talimBatch}.xlsx`);
}

export function downloadExamMarksheetPdf(exam: ExamRecord) {
  const examTitle = resolveExamDisplayName(exam);
  const passingMarks = Number(exam.passingMarks ?? 0);
  const maxMarks = Number(exam.totalMarks || 100);
  const hasSavedMarks = Boolean(exam.marksSavedAt);
  const entries = [...(exam.marksEntries || [])].sort((a, b) => a.rollNo - b.rollNo);
  const summary = computeExamSummary(entries, maxMarks, passingMarks, hasSavedMarks);

  const headers = [
    "Roll No",
    "YTK ID",
    "Student Name",
    "City",
    "Attendance",
    "Marks",
    "Max",
    "%",
    "Grade",
    "Result",
    "Remark",
  ];

  const rows = entries.map((entry) => {
    const m = computeMarkMetrics({
      marks: entry.marks,
      status: entry.status,
      maxMarks,
      passingMarks,
      marksEntered: hasSavedMarks || entry.result !== "Pending",
    });
    return [
      entry.rollNo,
      entry.ytkId || "",
      entry.sevakName,
      entry.city || "",
      entry.status,
      entry.status === "Absent" ? "AB" : m.marks,
      maxMarks,
      entry.status === "Absent" ? "—" : `${m.percentage}%`,
      m.grade,
      m.result,
      entry.remark || "",
    ];
  });

  const safeSlug = examTitle.replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_|_$/g, "");
  downloadFormattedPdfTable({
    fileName: `${safeSlug || "Exam"}_Marksheet_${exam.talimBatch}.pdf`,
    title: `Official Exam Marksheet — ${examTitle}`,
    subtitle: `Batch: ${exam.talimBatch}  |  Exam Date: ${formatExamDate(
      exam.examDate
    )}  |  Max: ${maxMarks}  |  Passing: ${passingMarks}`,
    headers,
    rows,
    orientation: "landscape",
    summaryPills: [
      `Total: ${summary.totalStudents}`,
      `Present: ${summary.appearedCount}`,
      `Absent: ${summary.absentCount}`,
      `Passed: ${summary.passedCount}`,
      `Failed: ${summary.failedCount}`,
      `Pass %: ${summary.passPercentage}%`,
      `Highest: ${summary.highestMarks}`,
      `Average: ${summary.averageMarks}`,
    ],
  });
}
