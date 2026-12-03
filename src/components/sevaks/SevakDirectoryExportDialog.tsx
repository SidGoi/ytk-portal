"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
  CheckSquare,
  Download,
  FileSpreadsheet,
  FileText,
  Square,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  downloadFormattedExcel,
  downloadFormattedPdfTable,
  sanitizeExportCell,
} from "@/lib/exportUtils";

export interface ExportableSevakRow {
  _id: string;
  ytkId?: string;
  talimBatch?: string;
  rollNumber?: number;
  rollNo?: number;
  status: string;
  availabilityStatus?: string;
  isPermanentlyInactive?: boolean;
  inactivatedAt?: string | null;
  inactiveReason?: string;
  personal?: {
    firstName?: string;
    middleName?: string;
    lastName?: string;
    birthDate?: string;
    gender?: string;
    maritalStatus?: string;
    height?: number;
    hasGoggles?: boolean;
    bloodGroup?: string | { name?: string };
    caste?: string | { name?: string };
    category?: string | { name?: string };
  };
  addresses?: {
    current?: {
      cityVillage?: string | { name?: string };
      cityArea?: string | { name?: string };
      taluka?: string;
      district?: string;
      state?: string;
    };
    talimKshetra?: string | { name?: string };
  };
  contact?: {
    primary?: {
      mobileNo?: string;
      whatsapp?: string;
      email?: string;
    };
  };
  satsang?: {
    bapsId?: string;
  };
  educations?: Array<{ degree?: string; specialization?: string }>;
  roomAllocation?: {
    roomNumber: string;
    sleepingType: string;
  } | null;
  resolvedNames?: {
    kshetra?: string;
    bloodGroup?: string;
    caste?: string;
    category?: string;
    preferredLanguage?: string;
  };
}

interface ExportColumnDef {
  id: string;
  label: string;
  getValue: (s: ExportableSevakRow, kshetraMap: Record<string, string>) => string | number;
}

const EXPORT_COLUMNS: ExportColumnDef[] = [
  {
    id: "rollNumber",
    label: "Roll No",
    getValue: (s) => s.rollNumber ?? s.rollNo ?? "",
  },
  {
    id: "ytkId",
    label: "YTK ID",
    getValue: (s) => s.ytkId || "",
  },
  {
    id: "fullName",
    label: "Full Name",
    getValue: (s) =>
      [s.personal?.firstName, s.personal?.middleName, s.personal?.lastName]
        .filter(Boolean)
        .join(" "),
  },
  {
    id: "mobileNo",
    label: "Mobile Number",
    getValue: (s) => s.contact?.primary?.mobileNo || "",
  },
  {
    id: "whatsapp",
    label: "WhatsApp No",
    getValue: (s) => s.contact?.primary?.whatsapp || "",
  },
  {
    id: "email",
    label: "Email",
    getValue: (s) => s.contact?.primary?.email || "",
  },
  {
    id: "status",
    label: "Arrival Status",
    getValue: (s) => s.status || "",
  },
  {
    id: "availabilityStatus",
    label: "Availability Status",
    getValue: (s) => s.availabilityStatus || "Available",
  },
  {
    id: "talimBatch",
    label: "Batch",
    getValue: (s) => s.talimBatch || "",
  },
  {
    id: "roomNumber",
    label: "Room No",
    getValue: (s) => s.roomAllocation?.roomNumber || "",
  },
  {
    id: "sleepingType",
    label: "Bed / Bedding",
    getValue: (s) => s.roomAllocation?.sleepingType || "",
  },
  {
    id: "cityVillage",
    label: "City / Village",
    getValue: (s) => sanitizeExportCell(s.addresses?.current?.cityVillage),
  },
  {
    id: "cityArea",
    label: "City Area",
    getValue: (s) => sanitizeExportCell(s.addresses?.current?.cityArea),
  },
  {
    id: "taluka",
    label: "Taluka",
    getValue: (s) => s.addresses?.current?.taluka || "",
  },
  {
    id: "district",
    label: "District",
    getValue: (s) => s.addresses?.current?.district || "",
  },
  {
    id: "state",
    label: "State",
    getValue: (s) => s.addresses?.current?.state || "",
  },
  {
    id: "kshetra",
    label: "Talim Kshetra",
    getValue: (s, kshetraMap) => {
      if (s.resolvedNames?.kshetra) return s.resolvedNames.kshetra;
      const raw = s.addresses?.talimKshetra;
      if (typeof raw === "object" && raw !== null) return raw.name || "";
      const str = String(raw || "").trim();
      return kshetraMap[str] || sanitizeExportCell(str);
    },
  },
  {
    id: "birthDate",
    label: "Birth Date",
    getValue: (s) => s.personal?.birthDate || "",
  },
  {
    id: "bloodGroup",
    label: "Blood Group",
    getValue: (s) =>
      s.resolvedNames?.bloodGroup || sanitizeExportCell(s.personal?.bloodGroup),
  },
  {
    id: "caste",
    label: "Caste",
    getValue: (s) =>
      s.resolvedNames?.caste || sanitizeExportCell(s.personal?.caste),
  },
  {
    id: "category",
    label: "Category",
    getValue: (s) =>
      s.resolvedNames?.category || sanitizeExportCell(s.personal?.category),
  },
  {
    id: "maritalStatus",
    label: "Marital Status",
    getValue: (s) => s.personal?.maritalStatus || "",
  },
  {
    id: "height",
    label: "Height (ft)",
    getValue: (s) => s.personal?.height ?? "",
  },
  {
    id: "hasGoggles",
    label: "Goggles",
    getValue: (s) => (s.personal?.hasGoggles ? "Yes" : "No"),
  },
  {
    id: "bapsId",
    label: "BAPS ID",
    getValue: (s) => s.satsang?.bapsId || "",
  },
  {
    id: "preferredLanguage",
    label: "Preferred Language",
    getValue: (s) => s.resolvedNames?.preferredLanguage || "",
  },
  {
    id: "education",
    label: "Education",
    getValue: (s) =>
      (s.educations || [])
        .map((e) => [e.degree, e.specialization].filter(Boolean).join(" - "))
        .filter(Boolean)
        .join(", "),
  },
];

export function SevakDirectoryExportDialog({
  sevaks,
  batch,
  kshetraMap,
}: {
  sevaks: ExportableSevakRow[];
  batch: string;
  kshetraMap: Record<string, string>;
}) {
  const [open, setOpen] = useState(false);
  const [selectedCols, setSelectedCols] = useState<string[]>([
    "rollNumber",
    "ytkId",
    "fullName",
    "mobileNo",
    "cityVillage",
    "roomNumber",
    "status",
  ]);

  const toggleColumn = (id: string) => {
    setSelectedCols((prev) =>
      prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]
    );
  };

  const orderedColumns = EXPORT_COLUMNS.filter((c) => selectedCols.includes(c.id));

  const handleExport = (format: "excel" | "pdf") => {
    if (sevaks.length === 0) {
      toast.info("No Sevaks in the current filtered list to export.");
      return;
    }
    if (orderedColumns.length === 0) {
      toast.error("Please select at least one column to export.");
      return;
    }

    const headers = orderedColumns.map((c) => c.label);
    const rows = sevaks.map((s) =>
      orderedColumns.map((c) => c.getValue(s, kshetraMap))
    );
    const batchLabel = batch ? `Batch ${batch}` : "All Batches";
    const fileSlug = `YTK_Sevaks_${batch || "All"}_${new Date()
      .toISOString()
      .slice(0, 10)}`;

    if (format === "excel") {
      downloadFormattedExcel({
        fileName: `${fileSlug}.xlsx`,
        sheetName: "Sevak Directory",
        title: "Sevak Directory Export",
        subtitle: batchLabel,
        headers,
        rows,
      });
      toast.success(
        `Exported ${sevaks.length} Sevak(s) with ${headers.length} column(s) to Excel.`
      );
    } else {
      downloadFormattedPdfTable({
        fileName: `${fileSlug}.pdf`,
        title: "Sevak Directory Report",
        subtitle: batchLabel,
        headers,
        rows,
        orientation: headers.length > 5 ? "landscape" : "portrait",
      });
      toast.success(
        `Downloaded PDF with ${sevaks.length} Sevak(s) and ${headers.length} column(s).`
      );
    }
    setOpen(false);
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={() => setOpen(true)}
        className="rounded-xl text-xs cursor-pointer"
      >
        <Download className="w-4 h-4 mr-1.5 text-blue-600" />
        Export PDF / Excel
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-2xl rounded-2xl p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900 dark:text-zinc-100">
              Export Sevak Directory (Custom Columns)
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500 dark:text-zinc-400">
              Select the exact columns you want included for {sevaks.length} currently listed Sevak(s).
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {/* Presets */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setSelectedCols(["rollNumber", "fullName", "mobileNo"])
                }
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-[#171717] text-[11px] font-medium hover:bg-slate-100 cursor-pointer"
              >
                Roll, Name &amp; Mobile
              </button>
              <button
                type="button"
                onClick={() =>
                  setSelectedCols([
                    "rollNumber",
                    "ytkId",
                    "fullName",
                    "roomNumber",
                    "sleepingType",
                    "mobileNo",
                  ])
                }
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-[#171717] text-[11px] font-medium hover:bg-slate-100 cursor-pointer"
              >
                Room &amp; Bed List
              </button>
              <button
                type="button"
                onClick={() => setSelectedCols(EXPORT_COLUMNS.map((c) => c.id))}
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-[#171717] text-[11px] font-medium hover:bg-slate-100 cursor-pointer"
              >
                Select All ({EXPORT_COLUMNS.length})
              </button>
              <button
                type="button"
                onClick={() => setSelectedCols([])}
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-[#171717] text-[11px] font-medium hover:bg-slate-100 cursor-pointer"
              >
                Clear All
              </button>
            </div>

            {/* Column Checkboxes Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-64 overflow-y-auto p-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-[#151515]">
              {EXPORT_COLUMNS.map((col) => {
                const checked = selectedCols.includes(col.id);
                return (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => toggleColumn(col.id)}
                    className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-left text-xs transition cursor-pointer ${
                      checked
                        ? "bg-blue-50 dark:bg-blue-950/40 border-blue-300 dark:border-blue-800 text-blue-800 dark:text-blue-200 font-semibold"
                        : "bg-white dark:bg-[#111] border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-300 hover:bg-slate-50"
                    }`}
                  >
                    {checked ? (
                      <CheckSquare className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    ) : (
                      <Square className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    )}
                    <span className="truncate">{col.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                {orderedColumns.length} column(s) selected
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  onClick={() => handleExport("excel")}
                  className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4 mr-1.5" />
                  Download Excel (.xlsx)
                </Button>
                <Button
                  type="button"
                  onClick={() => handleExport("pdf")}
                  className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs cursor-pointer"
                >
                  <FileText className="w-4 h-4 mr-1.5" />
                  Download PDF
                </Button>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
