"use client";

import { useState, useMemo } from "react";
import { toast } from "sonner";
import { Download, Upload, Loader2, AlertCircle, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { MasterDefinition } from "@/lib/masterRegistry";

export interface ParentOption {
  _id: string;
  name: string;
  code?: string;
}

interface ParsedCsvRow {
  name: string;
  code?: string;
  parentName?: string;
  sortOrder?: number;
}

interface BulkImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  category: MasterDefinition;
  parentOptions: ParentOption[];
  onImported: () => Promise<void>;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function BulkImportDialog({
  open,
  onOpenChange,
  category,
  parentOptions,
  onImported,
}: BulkImportDialogProps) {
  const [rawText, setRawText] = useState("");
  const [defaultParentId, setDefaultParentId] = useState("");
  const [importing, setImporting] = useState(false);
  const [resultSummary, setResultSummary] = useState<{
    inserted: number;
    skipped: number;
    errors: string[];
  } | null>(null);

  const parsedRows = useMemo<ParsedCsvRow[]>(() => {
    const lines = rawText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return [];

    const firstCols = parseCsvLine(lines[0]).map((c) => c.toLowerCase());
    const hasHeader =
      firstCols.includes("name") ||
      firstCols.includes("code") ||
      firstCols.includes("parent") ||
      firstCols.includes("parentname");

    const dataLines = hasHeader ? lines.slice(1) : lines;
    const nameIdx = hasHeader && firstCols.indexOf("name") >= 0 ? firstCols.indexOf("name") : 0;
    const codeIdx = hasHeader ? firstCols.indexOf("code") : 1;
    const parentIdx = hasHeader
      ? Math.max(firstCols.indexOf("parentname"), firstCols.indexOf("parent"))
      : 2;
    const sortIdx = hasHeader ? firstCols.indexOf("sortorder") : -1;

    return dataLines
      .map((line): ParsedCsvRow | null => {
        const cols = parseCsvLine(line);
        const name = (cols[nameIdx] || "").trim();
        if (!name) return null;
        return {
          name,
          code: codeIdx >= 0 ? (cols[codeIdx] || "").trim() : "",
          parentName: parentIdx >= 0 ? (cols[parentIdx] || "").trim() : "",
          sortOrder:
            sortIdx >= 0 && cols[sortIdx] !== undefined && cols[sortIdx] !== ""
              ? Number(cols[sortIdx]) || 0
              : 0,
        };
      })
      .filter((row): row is ParsedCsvRow => row !== null);
  }, [rawText]);

  const handleDownloadTemplate = () => {
    const headers = category.parentCategory
      ? ["name", "code", "parentName", "sortOrder"]
      : ["name", "code", "sortOrder"];
    const sampleParent = parentOptions[0]?.name || `Sample ${category.parentLabel || "Parent"}`;
    const sampleRow = category.parentCategory
      ? [`Sample ${category.label} 1`, "SMP1", sampleParent, "1"]
      : [`Sample ${category.label} 1`, "SMP1", "1"];

    const csv = `${headers.join(",")}\n${sampleRow.join(",")}\n`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${category.key.toLowerCase()}_template.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setRawText(text);
    setResultSummary(null);
  };

  const handleImport = async () => {
    if (parsedRows.length === 0) {
      toast.error("Please upload a CSV file or paste at least one row.");
      return;
    }

    setImporting(true);
    setResultSummary(null);
    try {
      const res = await fetch("/api/masters/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          categoryKey: category.key,
          defaultParentId: defaultParentId || null,
          items: parsedRows,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Bulk import failed");
      }

      setResultSummary({
        inserted: data.inserted || 0,
        skipped: data.skipped || 0,
        errors: Array.isArray(data.errors) ? data.errors : [],
      });

      if (data.inserted > 0) {
        toast.success(`Imported ${data.inserted} ${category.label} item(s).`);
        await onImported();
      } else {
        toast.info("No new items were imported (all rows skipped).");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Bulk import failed";
      toast.error(msg);
    } finally {
      setImporting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setResultSummary(null);
        }
        onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-2xl rounded-2xl bg-white border-slate-200 shadow-2xl p-6">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-slate-900">
            Bulk Import — {category.label}
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            Upload a CSV file or paste rows (<code className="text-slate-700">name, code{category.parentCategory ? ", parentName" : ""}, sortOrder</code>). Duplicates are skipped automatically.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 px-3.5 py-2 text-xs font-medium text-slate-700 cursor-pointer transition">
              <Upload className="w-3.5 h-3.5 text-blue-600" />
              <span>Choose CSV File</span>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleDownloadTemplate}
              className="rounded-xl text-xs cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 mr-1.5" />
              Sample CSV Template
            </Button>
          </div>

          {category.parentCategory && (
            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-slate-700">
                Default {category.parentLabel} (used if CSV row omits parentName)
              </Label>
              <Select
                value={defaultParentId || "__NONE__"}
                onValueChange={(v) => setDefaultParentId(v === "__NONE__" || !v ? "" : v)}
              >
                <SelectTrigger className="w-full h-9 rounded-xl border-slate-300 text-xs">
                  <SelectValue placeholder={`Select default ${category.parentLabel}`}>
                    {defaultParentId
                      ? parentOptions.find((p) => p._id === defaultParentId)?.name ||
                        "Selected Parent"
                      : "None (use parentName column in CSV)"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent className="z-[70] rounded-xl bg-white border-slate-200 shadow-xl max-h-60">
                  <SelectItem value="__NONE__" className="text-xs">
                    None (use parentName column in CSV)
                  </SelectItem>
                  {parentOptions.map((p) => (
                    <SelectItem key={p._id} value={p._id} className="text-xs">
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-slate-700">
              CSV Content ({parsedRows.length} row{parsedRows.length === 1 ? "" : "s"} detected)
            </Label>
            <textarea
              rows={5}
              value={rawText}
              onChange={(e) => {
                setRawText(e.target.value);
                setResultSummary(null);
              }}
              placeholder={
                category.parentCategory
                  ? `name,code,parentName\nItem 1,ITM1,${parentOptions[0]?.name || "Parent Name"}`
                  : "name,code\nItem 1,ITM1\nItem 2,ITM2"
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono text-slate-800 focus:border-blue-600 focus:outline-none"
            />
          </div>

          {parsedRows.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 max-h-36 overflow-y-auto">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-slate-100/80 text-slate-500 uppercase sticky top-0">
                  <tr>
                    <th className="py-1.5 px-3">Name</th>
                    <th className="py-1.5 px-3">Code</th>
                    {category.parentCategory && <th className="py-1.5 px-3">Parent</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70">
                  {parsedRows.slice(0, 8).map((row, idx) => (
                    <tr key={`${row.name}-${idx}`}>
                      <td className="py-1.5 px-3 font-medium text-slate-800">{row.name}</td>
                      <td className="py-1.5 px-3 text-slate-500">{row.code || "—"}</td>
                      {category.parentCategory && (
                        <td className="py-1.5 px-3 text-slate-500">
                          {row.parentName ||
                            parentOptions.find((p) => p._id === defaultParentId)?.name ||
                            "—"}
                        </td>
                      )}
                    </tr>
                  ))}
                  {parsedRows.length > 8 && (
                    <tr>
                      <td
                        colSpan={category.parentCategory ? 3 : 2}
                        className="py-1.5 px-3 text-slate-400 italic"
                      >
                        + {parsedRows.length - 8} more row(s)...
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {resultSummary && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1.5 text-xs">
              <div className="flex items-center gap-4 font-medium">
                <span className="inline-flex items-center gap-1 text-emerald-700">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Inserted: {resultSummary.inserted}
                </span>
                <span className="inline-flex items-center gap-1 text-amber-700">
                  <AlertCircle className="w-3.5 h-3.5" />
                  Skipped: {resultSummary.skipped}
                </span>
              </div>
              {resultSummary.errors.length > 0 && (
                <ul className="max-h-24 overflow-y-auto text-[11px] text-slate-600 list-disc pl-4 space-y-0.5">
                  {resultSummary.errors.slice(0, 15).map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="rounded-xl text-xs cursor-pointer"
          >
            Close
          </Button>
          <Button
            type="button"
            disabled={importing || parsedRows.length === 0}
            onClick={handleImport}
            className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs cursor-pointer"
          >
            {importing ? (
              <>
                <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                Importing...
              </>
            ) : (
              `Import ${parsedRows.length} Row(s)`
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
