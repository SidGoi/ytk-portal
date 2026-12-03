"use client";

import { useState } from "react";
import { useBatch } from "@/context/BatchContext";
import { toast } from "sonner";
import { Layers, Plus, Loader2, Calendar, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectSeparator,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const CURRENT_YEAR = new Date().getFullYear();
const YEAR_OPTIONS = Array.from({ length: 8 }, (_, i) => String(CURRENT_YEAR - 1 + i));

export function BatchSelector() {
  const { batches, selectedBatch, setBatch, createBatch } = useBatch();

  const [isOpen, setIsOpen] = useState(false);
  const [year, setYear] = useState<string>(String(CURRENT_YEAR));
  const [term, setTerm] = useState<"F" | "S">("F");
  const [saving, setSaving] = useState(false);

  const generatedCode = `${year}${term}`;

  const handleSelectChange = (val: string | null) => {
    if (!val) return;
    if (val === "__CREATE_BATCH__") {
      setIsOpen(true);
      return;
    }
    setBatch(val === "ALL" ? "" : val);
  };

  const handleCreateBatch = async () => {
    const exists = batches.some((b) => b.code === generatedCode);
    if (exists) {
      toast.info(`Batch ${generatedCode} already exists — selected it.`);
      setBatch(generatedCode);
      setIsOpen(false);
      return;
    }

    setSaving(true);
    try {
      const code = await createBatch(Number(year), term);
      if (!code) {
        toast.error("Failed to create batch.");
        return;
      }
      toast.success(`Batch ${code} created!`, { duration: 2500 });
      setIsOpen(false);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to create batch.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="flex items-center gap-2">
        <div className="hidden sm:flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-zinc-400">
          <Layers className="w-3.5 h-3.5 text-blue-600" />
          <span>Batch:</span>
        </div>

        <Select value={selectedBatch || "ALL"} onValueChange={handleSelectChange}>
          <SelectTrigger className="h-9 min-w-0 max-w-[132px] sm:max-w-none sm:min-w-[165px] rounded-full border-slate-200/80 bg-slate-100/80 hover:bg-slate-200/70 dark:bg-zinc-900/80 text-xs font-semibold text-slate-800 cursor-pointer transition focus:ring-blue-600 px-3.5">
            <SelectValue placeholder="Select Batch">
              {selectedBatch ? `Batch ${selectedBatch}` : "All Batches"}
            </SelectValue>
          </SelectTrigger>

          <SelectContent
            sideOffset={6}
            align="end"
            className="z-50 min-w-[205px] rounded-xl border-slate-200 bg-white p-1 shadow-xl"
          >
            <SelectItem value="ALL" className="rounded-lg text-xs font-medium cursor-pointer">
              All Batches
            </SelectItem>

            {batches.length > 0 && <SelectSeparator className="my-1" />}

            {batches.map((b, idx) => (
              <SelectItem
                key={b.code}
                value={b.code}
                className="rounded-lg text-xs font-semibold text-slate-800 cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2 w-full">
                  <span>Batch {b.code}</span>
                  {idx === 0 && (
                    <span className="text-[10px] font-medium px-1.5 py-0.2 rounded bg-emerald-50 text-emerald-700 border border-emerald-200/70">
                      Latest
                    </span>
                  )}
                </div>
              </SelectItem>
            ))}

            <SelectSeparator className="my-1" />

            <SelectItem
              value="__CREATE_BATCH__"
              className="rounded-lg text-xs font-semibold text-blue-600 focus:text-blue-700 focus:bg-blue-50 cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5">
                <Plus className="w-3.5 h-3.5" />
                Create New Batch
              </span>
            </SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Create New Satra Batch Modal */}
      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl bg-white border-slate-200 shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold text-slate-900 flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                <Calendar className="w-4 h-4" />
              </div>
              Create New Satra Batch
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Select the year and whether this is the First (F) or Second (S) Satra batch.
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-2 gap-4 py-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-slate-700">Batch Year</Label>
              <Select value={year} onValueChange={(v) => v && setYear(v)}>
                <SelectTrigger className="h-10 rounded-xl border-slate-300 text-sm font-medium cursor-pointer">
                  <SelectValue>{year}</SelectValue>
                </SelectTrigger>
                <SelectContent
                  sideOffset={4}
                  className="z-[60] rounded-xl border-slate-200 bg-white shadow-xl"
                >
                  {YEAR_OPTIONS.map((yr) => (
                    <SelectItem key={yr} value={yr} className="text-sm cursor-pointer">
                      {yr}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-slate-700">Batch Term</Label>
              <Select
                value={term}
                onValueChange={(v) => {
                  if (v === "F" || v === "S") setTerm(v);
                }}
              >
                <SelectTrigger className="h-10 rounded-xl border-slate-300 text-sm font-medium cursor-pointer">
                  <SelectValue>
                    {term === "F" ? "First Batch (F)" : "Second Batch (S)"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent
                  sideOffset={4}
                  className="z-[60] rounded-xl border-slate-200 bg-white shadow-xl"
                >
                  <SelectItem value="F" className="text-sm cursor-pointer">
                    First Batch (F)
                  </SelectItem>
                  <SelectItem value="S" className="text-sm cursor-pointer">
                    Second Batch (S)
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-4 py-3 flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Generated Batch Code:</span>
            <span className="text-sm font-mono font-bold text-blue-600 bg-blue-50 border border-blue-200/70 px-3 py-0.5 rounded-lg">
              {generatedCode}
            </span>
          </div>

          <DialogFooter className="gap-2 sm:gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsOpen(false)}
              className="rounded-xl text-xs cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={saving}
              onClick={handleCreateBatch}
              className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs cursor-pointer"
            >
              {saving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                  Creating...
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5 mr-1.5" />
                  Create & Select {generatedCode}
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}