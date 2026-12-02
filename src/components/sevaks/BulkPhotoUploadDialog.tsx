"use client";

import { useCallback, useRef, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  AlertTriangle,
  CheckCircle2,
  FolderOpen,
  ImagePlus,
  Loader2,
  Upload,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  fetchFreshUploadSignature,
  safeReadJson,
  uploadMediaFile,
  type UploadSignaturePayload,
} from "@/lib/clientUpload";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface LookupSevakItem {
  _id: string;
  ytkId: string;
  rollNumber: number;
  talimBatch: string;
  fullName: string;
  sevakPhotoUrl: string;
  latestPhotoUrl: string;
}

type UploadAuthPayload = UploadSignaturePayload;

interface MatchedPhotoTask {
  file: File;
  fileName: string;
  candidateId: string;
  sevak: LookupSevakItem;
}

interface UnmatchedFileItem {
  fileName: string;
  reason: string;
}

interface BulkUploadReport {
  updated: Array<{
    ytkId: string;
    rollNumber: number;
    fullName: string;
    fileName: string;
    url: string;
  }>;
  notDetected: UnmatchedFileItem[];
  failed: UnmatchedFileItem[];
}

async function readEntryFiles(entry: FileSystemEntry): Promise<File[]> {
  if (entry.isFile) {
    return new Promise((resolve) => {
      (entry as FileSystemFileEntry).file(
        (file) => resolve([file]),
        () => resolve([])
      );
    });
  }
  if (entry.isDirectory) {
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    const allEntries: FileSystemEntry[] = [];
    // readEntries returns at most 100 entries per call, so loop until empty
    const readBatch = (): Promise<FileSystemEntry[]> =>
      new Promise((resolve) => {
        reader.readEntries(
          (entries) => resolve(entries),
          () => resolve([])
        );
      });
    let batch = await readBatch();
    while (batch.length > 0) {
      allEntries.push(...batch);
      batch = await readBatch();
    }
    const nested = await Promise.all(allEntries.map(readEntryFiles));
    return nested.flat();
  }
  return [];
}

async function extractDroppedFiles(dataTransfer: DataTransfer): Promise<File[]> {
  const items = Array.from(dataTransfer.items || []);
  const entries = items
    .map((item) => item.webkitGetAsEntry?.())
    .filter((e): e is FileSystemEntry => Boolean(e));
  if (entries.length > 0) {
    const nested = await Promise.all(entries.map(readEntryFiles));
    return nested.flat();
  }
  return Array.from(dataTransfer.files || []);
}

export function BulkPhotoUploadDialog({
  batch,
  onUploaded,
}: {
  batch: string;
  onUploaded: () => void;
}) {
  const filesInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [open, setOpen] = useState(false);
  const [loadingIndex, setLoadingIndex] = useState(false);
  const [sevaksMap, setSevaksMap] = useState<Map<string, LookupSevakItem>>(
    () => new Map()
  );
  const [uploadConfigError, setUploadConfigError] = useState<string | null>(null);
  const [uploadConfigNotice, setUploadConfigNotice] = useState<string | null>(null);
  const [targetField, setTargetField] = useState<
    "both" | "latestPhotoUrl" | "sevakPhotoUrl"
  >("both");

  const [matched, setMatched] = useState<MatchedPhotoTask[]>([]);
  const [notDetected, setNotDetected] = useState<UnmatchedFileItem[]>([]);
  const [indexError, setIndexError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [report, setReport] = useState<BulkUploadReport | null>(null);

  const loadDirectoryIndex = useCallback(async () => {
    setLoadingIndex(true);
    setIndexError(null);
    setUploadConfigError(null);
    setUploadConfigNotice(null);
    try {
      const qs = batch ? `?batch=${encodeURIComponent(batch)}` : "";
      const res = await fetch(`/api/sevaks/bulk-photos${qs}`, {
        cache: "no-store",
      });
      const { data, rawText } = await safeReadJson<{
        sevaks?: LookupSevakItem[];
        uploadAuth?: UploadAuthPayload | null;
        cloudinaryConfigured?: boolean;
        uploadConfigNotice?: string | null;
        uploadConfigError?: string | null;
        error?: string;
      }>(res);
      if (!res.ok) {
        const msg =
          data?.error ||
          (rawText ? rawText.slice(0, 140) : `HTTP ${res.status}`);
        setIndexError(msg);
        toast.error(`Could not load Sevak ID index: ${msg}`);
        return;
      }
      const map = new Map<string, LookupSevakItem>();
      for (const s of data?.sevaks || []) {
        if (s.ytkId) map.set(s.ytkId.trim().toUpperCase(), s);
      }
      setSevaksMap(map);
      setUploadConfigError(data?.uploadConfigError || null);
      setUploadConfigNotice(data?.uploadConfigNotice || null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Network error";
      setIndexError(msg);
      toast.error(`Could not load Sevak ID index: ${msg}`);
    } finally {
      setLoadingIndex(false);
    }
  }, [batch]);

  const handleOpen = () => {
    setOpen(true);
    setMatched([]);
    setNotDetected([]);
    setReport(null);
    setProgress({ done: 0, total: 0 });
    void loadDirectoryIndex();
  };

  const processSelectedFiles = (fileList: FileList | File[] | null) => {
    if (!fileList || fileList.length === 0) return;
    setReport(null);

    const nextMatched: MatchedPhotoTask[] = [];
    const nextUnmatched: UnmatchedFileItem[] = [];
    const seenIds = new Set<string>();

    for (const file of Array.from(fileList)) {
      const isImg =
        file.type.startsWith("image/") ||
        /\.(jpg|jpeg|png|webp|bmp|heic|heif)$/i.test(file.name);
      if (!isImg) {
        nextUnmatched.push({
          fileName: file.name,
          reason: "Skipped (not an image file)",
        });
        continue;
      }

      const stem = file.name.replace(/\.[^.]+$/, "").trim().toUpperCase();
      // Support exact YTK ID match (e.g. YTK2027F001) or filename starting with YTK ID (e.g. YTK2027F001_photo)
      const tokenMatch = stem.match(/(YTK[A-Z0-9]+)/i);
      const lookupKey = sevaksMap.has(stem)
        ? stem
        : tokenMatch && sevaksMap.has(tokenMatch[1].toUpperCase())
        ? tokenMatch[1].toUpperCase()
        : stem;

      const sevak = sevaksMap.get(lookupKey);
      if (!sevak) {
        nextUnmatched.push({
          fileName: file.name,
          reason: `No Sevak found matching "${stem}"`,
        });
        continue;
      }

      if (seenIds.has(sevak._id)) {
        nextUnmatched.push({
          fileName: file.name,
          reason: `Duplicate image for ${sevak.ytkId}`,
        });
        continue;
      }

      seenIds.add(sevak._id);
      nextMatched.push({
        file,
        fileName: file.name,
        candidateId: sevak.ytkId,
        sevak,
      });
    }

    setMatched(nextMatched);
    setNotDetected(nextUnmatched);

    if (filesInputRef.current) filesInputRef.current.value = "";
  };

  const fetchFreshUploadAuth = async (): Promise<{
    authPayload: UploadAuthPayload | null;
    errorMessage?: string;
    code?: string;
  }> => {
    const res = await fetchFreshUploadSignature("ytk/bulk_photos");
    if (res.authPayload) {
      setUploadConfigError(null);
      return res;
    }
    if (res.errorMessage && res.code !== "CLOUDINARY_UNCONFIGURED") {
      setUploadConfigError(res.errorMessage);
    } else {
      setUploadConfigError(null);
    }
    return {
      authPayload: null,
      errorMessage: res.errorMessage,
      code: res.code,
    };
  };

  const uploadSinglePhoto = async (
    file: File,
    activeAuth: UploadAuthPayload | null,
    knownUnconfigured = false
  ): Promise<string> => {
    return uploadMediaFile({
      file,
      folder: "ytk/bulk_photos",
      cachedAuth: activeAuth,
      knownUnconfigured,
    });
  };

  const handleStartUpload = async () => {
    if (matched.length === 0 || uploading) return;
    setUploading(true);
    setProgress({ done: 0, total: matched.length });

    const uploadedItems: Array<{
      task: MatchedPhotoTask;
      url: string;
    }> = [];
    const failedItems: UnmatchedFileItem[] = [];

    try {
      const {
        authPayload: activeAuth,
        errorMessage: authErr,
        code: authCode,
      } = await fetchFreshUploadAuth();

      const isUnconfigured = authCode === "CLOUDINARY_UNCONFIGURED";
      if (!activeAuth && authErr && !isUnconfigured) {
        toast.error(`Upload config error: ${authErr}`);
        return;
      }
      if (isUnconfigured) {
        toast.info(
          "Cloudinary not configured — saving compressed photos directly in portal storage."
        );
      }

      // Direct Cloudinary allows 4 concurrent uploads; Vercel proxy uses 2 to avoid timeouts
      const CONCURRENCY = activeAuth ? 4 : 2;
      let cursor = 0;

      const runWorker = async () => {
        while (cursor < matched.length) {
          const idx = cursor++;
          const task = matched[idx];
          try {
            const url = await uploadSinglePhoto(task.file, activeAuth, isUnconfigured);
            uploadedItems.push({ task, url });
          } catch (err: unknown) {
            failedItems.push({
              fileName: task.fileName,
              reason: err instanceof Error ? err.message : "Upload failed",
            });
          } finally {
            setProgress((prev) => ({ ...prev, done: prev.done + 1 }));
          }
        }
      };

      await Promise.all(
        Array.from({ length: Math.min(CONCURRENCY, matched.length) }, () =>
          runWorker()
        )
      );

      // Save in byte-bounded chunks (<= 2 MB and <= 50 items) so embedded images never exceed Vercel 4.5 MB limit
      if (uploadedItems.length > 0) {
        const MAX_CHUNK_BYTES = 2 * 1024 * 1024;
        const chunks: Array<typeof uploadedItems> = [];
        let currentChunk: typeof uploadedItems = [];
        let currentBytes = 0;

        for (const item of uploadedItems) {
          const itemBytes = item.url.length + 128;
          if (
            currentChunk.length >= 50 ||
            (currentChunk.length > 0 && currentBytes + itemBytes > MAX_CHUNK_BYTES)
          ) {
            chunks.push(currentChunk);
            currentChunk = [];
            currentBytes = 0;
          }
          currentChunk.push(item);
          currentBytes += itemBytes;
        }
        if (currentChunk.length > 0) chunks.push(currentChunk);

        for (const chunk of chunks) {
          const saveRes = await fetch("/api/sevaks/bulk-photos", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              targetField,
              updates: chunk.map((u) => ({
                sevakId: u.task.sevak._id,
                url: u.url,
              })),
            }),
          });
          const { data: saveData, rawText } = await safeReadJson<{
            error?: string;
          }>(saveRes);
          if (!saveRes.ok) {
            const msg =
              saveData?.error ||
              (rawText ? rawText.slice(0, 140) : `HTTP ${saveRes.status}`);
            toast.error(`Failed to save uploaded photo URLs: ${msg}`);
            return;
          }
        }
      }

      const finalReport: BulkUploadReport = {
        updated: uploadedItems
          .map((u) => ({
            ytkId: u.task.sevak.ytkId,
            rollNumber: u.task.sevak.rollNumber,
            fullName: u.task.sevak.fullName,
            fileName: u.task.fileName,
            url: u.url,
          }))
          .sort((a, b) => a.rollNumber - b.rollNumber),
        notDetected,
        failed: failedItems,
      };

      setReport(finalReport);
      if (finalReport.updated.length > 0) {
        toast.success(
          `${finalReport.updated.length} Sevak photo(s) updated successfully!`
        );
        onUploaded();
      } else if (finalReport.failed.length > 0) {
        toast.error(
          `Upload failed: ${finalReport.failed[0]?.reason || "Please check configuration."}`
        );
      } else {
        toast.warning("No photos were updated.");
      }
    } finally {
      setUploading(false);
    }
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={handleOpen}
        className="rounded-xl text-xs cursor-pointer"
      >
        <ImagePlus className="w-4 h-4 mr-1.5 text-emerald-600" />
        Bulk Photo Upload
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-2xl rounded-2xl p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900 dark:text-zinc-100">
              Bulk Folder Photo Upload
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500 dark:text-zinc-400">
              Import a folder of images renamed with each Sevak&apos;s ID (e.g.{" "}
              <code className="font-mono font-semibold">YTK2027F001.jpg</code>) to update photos automatically.
            </DialogDescription>
          </DialogHeader>

          <input
            ref={filesInputRef}
            type="file"
            multiple
            accept="image/*"
            onChange={(e) => processSelectedFiles(e.target.files)}
            className="hidden"
          />

          <div className="space-y-4">
            {uploadConfigNotice && !uploadConfigError && (
              <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/90 dark:bg-amber-950/30 p-3 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <div className="space-y-1 flex-1">
                  <p className="font-semibold">Direct Portal Photo Storage Active</p>
                  <p className="text-[11px] leading-relaxed">
                    Cloudinary CDN is not configured yet (using compressed portal storage instead — you can upload photos right now).{" "}
                  </p>
                  <Link
                    href="/settings#cloud-storage"
                    onClick={() => setOpen(false)}
                    className="inline-block text-[11px] font-semibold text-amber-800 dark:text-amber-300 underline hover:opacity-80"
                  >
                    Optional: Configure Cloudinary CDN in Settings →
                  </Link>
                </div>
              </div>
            )}

            {uploadConfigError && (
              <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/90 dark:bg-rose-950/30 p-3 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                <div className="space-y-1 flex-1">
                  <p className="font-semibold">Cloud Upload Not Configured</p>
                  <p className="text-[11px] leading-relaxed">{uploadConfigError}</p>
                  <Link
                    href="/settings#cloud-storage"
                    onClick={() => setOpen(false)}
                    className="inline-block text-[11px] font-semibold text-rose-700 dark:text-rose-300 underline hover:opacity-80"
                  >
                    Configure Cloudinary in Settings →
                  </Link>
                </div>
              </div>
            )}

            {/* Target Photo Slot + Drag & Drop Folder / Files Zone */}
            <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-[#161616] p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700 dark:text-zinc-200">
                  Update Target Photo Slot
                </span>
                <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-zinc-400">
                  <span>
                    {loadingIndex ? (
                      <Skeleton className="inline-block h-3.5 w-28 rounded bg-slate-200 dark:bg-zinc-800 align-middle" />
                    ) : indexError ? (
                      "Index failed to load"
                    ) : (
                      `${sevaksMap.size} Sevaks indexed ${batch ? `(Batch ${batch})` : "(All Batches)"}`
                    )}
                  </span>
                  {indexError && !loadingIndex && (
                    <button
                      type="button"
                      onClick={() => void loadDirectoryIndex()}
                      className="text-blue-600 font-semibold hover:underline cursor-pointer"
                    >
                      Retry
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {[
                  { id: "both" as const, label: "Both Photos (Recommended)" },
                  { id: "latestPhotoUrl" as const, label: "Latest Photo Only" },
                  { id: "sevakPhotoUrl" as const, label: "Sevak Photo Only" },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={uploading}
                    onClick={() => setTargetField(opt.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                      targetField === opt.id
                        ? "bg-blue-600 text-white border-blue-600"
                        : "bg-white dark:bg-[#111] text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-zinc-800 hover:bg-slate-100"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  if (!loadingIndex && !uploading) setIsDragging(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                }}
                onDrop={async (e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  if (loadingIndex || uploading) return;
                  const dropped = await extractDroppedFiles(e.dataTransfer);
                  processSelectedFiles(dropped);
                }}
                className={`rounded-xl border-2 border-dashed p-4 text-center transition ${
                  isDragging
                    ? "border-blue-500 bg-blue-50/70 dark:bg-blue-950/30"
                    : "border-slate-300 dark:border-zinc-700 bg-white/70 dark:bg-[#111]"
                }`}
              >
                <div className="flex flex-col items-center gap-2">
                  <FolderOpen className="w-7 h-7 text-blue-600 dark:text-blue-400" />
                  <p className="text-xs font-medium text-slate-700 dark:text-zinc-200">
                    Drag &amp; Drop your Photo Folder or Images here
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Or select multiple images directly (no browser confirmation popup)
                  </p>
                  <Button
                    type="button"
                    disabled={loadingIndex || uploading}
                    onClick={() => filesInputRef.current?.click()}
                    className="mt-1 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs cursor-pointer"
                  >
                    <Upload className="w-4 h-4 mr-1.5" />
                    Select Images
                  </Button>
                </div>
              </div>
            </div>

            {/* Pre-Upload Queue Summary */}
            {!report && (matched.length > 0 || notDetected.length > 0) && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/20 p-3">
                    <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                      Detected &amp; Ready
                    </p>
                    <p className="text-xl font-bold text-emerald-800 dark:text-emerald-300">
                      {matched.length}
                    </p>
                  </div>
                  <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/20 p-3">
                    <p className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                      Not Detected / Skipped
                    </p>
                    <p className="text-xl font-bold text-amber-800 dark:text-amber-300">
                      {notDetected.length}
                    </p>
                  </div>
                </div>

                {uploading && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700 dark:text-zinc-200 flex items-center gap-1.5">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
                        Uploading photos in parallel...
                      </span>
                      <span className="font-mono font-semibold text-blue-600">
                        {progress.done} / {progress.total}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-200 dark:bg-zinc-800 overflow-hidden">
                      <div
                        className="h-full bg-blue-600 transition-all"
                        style={{
                          width: `${
                            progress.total > 0
                              ? Math.round((progress.done / progress.total) * 100)
                              : 0
                          }%`,
                        }}
                      />
                    </div>
                  </div>
                )}

                {matched.length > 0 && (
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      disabled={uploading}
                      onClick={() => void handleStartUpload()}
                      className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs cursor-pointer"
                    >
                      {uploading ? (
                        <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                      ) : (
                        <Upload className="w-4 h-4 mr-1.5" />
                      )}
                      Upload &amp; Update {matched.length} Photo(s)
                    </Button>
                  </div>
                )}
              </div>
            )}

            {/* Final Detailed Report */}
            {report && (
              <div className="space-y-4">
                <div className="grid grid-cols-3 gap-2.5 text-center">
                  <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/20 p-2.5">
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                      Photos Updated
                    </p>
                    <p className="text-lg font-bold text-emerald-700 dark:text-emerald-300">
                      {report.updated.length}
                    </p>
                  </div>
                  <div className="rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/20 p-2.5">
                    <p className="text-[11px] text-amber-700 dark:text-amber-400">
                      Not Detected
                    </p>
                    <p className="text-lg font-bold text-amber-700 dark:text-amber-300">
                      {report.notDetected.length}
                    </p>
                  </div>
                  <div className="rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/70 dark:bg-rose-950/20 p-2.5">
                    <p className="text-[11px] text-rose-700 dark:text-rose-400">
                      Failed
                    </p>
                    <p className="text-lg font-bold text-rose-700 dark:text-rose-300">
                      {report.failed.length}
                    </p>
                  </div>
                </div>

                {report.updated.length > 0 && (
                  <div className="rounded-xl border border-slate-200 dark:border-zinc-800 overflow-hidden">
                    <div className="px-3.5 py-2 bg-emerald-50/60 dark:bg-emerald-950/20 border-b border-slate-200 dark:border-zinc-800 flex items-center gap-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                      <CheckCircle2 className="w-4 h-4" />
                      Updated Sevaks ({report.updated.length})
                    </div>
                    <div className="max-h-44 overflow-y-auto divide-y divide-slate-100 dark:divide-zinc-800">
                      {report.updated.map((u) => (
                        <div
                          key={u.ytkId}
                          className="px-3.5 py-2 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <img
                              src={u.url}
                              alt={u.fullName}
                              className="w-7 h-7 rounded-full object-cover border border-slate-200 shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 dark:text-zinc-100 truncate">
                                #{u.rollNumber} · {u.fullName}
                              </p>
                              <p className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 truncate">
                                {u.ytkId} ({u.fileName})
                              </p>
                            </div>
                          </div>
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 shrink-0">
                            Updated
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {report.notDetected.length > 0 && (
                  <div className="rounded-xl border border-amber-200 dark:border-amber-900/50 overflow-hidden">
                    <div className="px-3.5 py-2 bg-amber-50/70 dark:bg-amber-950/20 border-b border-amber-200 dark:border-amber-900/50 flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                      <AlertTriangle className="w-4 h-4" />
                      Not Detected / Unmatched ({report.notDetected.length})
                    </div>
                    <div className="max-h-36 overflow-y-auto divide-y divide-amber-100 dark:divide-zinc-800 text-xs">
                      {report.notDetected.map((item, idx) => (
                        <div
                          key={`${item.fileName}-${idx}`}
                          className="px-3.5 py-2 flex items-center justify-between gap-2"
                        >
                          <span className="font-mono text-slate-800 dark:text-zinc-200 truncate">
                            {item.fileName}
                          </span>
                          <span className="text-[11px] text-amber-700 dark:text-amber-400 shrink-0">
                            {item.reason}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {report.failed.length > 0 && (
                  <div className="rounded-xl border border-rose-200 dark:border-rose-900/50 overflow-hidden">
                    <div className="px-3.5 py-2 bg-rose-50/70 dark:bg-rose-950/20 border-b border-rose-200 dark:border-rose-900/50 flex items-center gap-1.5 text-xs font-semibold text-rose-800 dark:text-rose-300">
                      <XCircle className="w-4 h-4" />
                      Failed Uploads ({report.failed.length})
                    </div>
                    <div className="max-h-36 overflow-y-auto divide-y divide-rose-100 dark:divide-zinc-800 text-xs">
                      {report.failed.map((item, idx) => (
                        <div
                          key={`${item.fileName}-${idx}`}
                          className="px-3.5 py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1"
                        >
                          <span className="font-mono font-medium truncate">
                            {item.fileName}
                          </span>
                          <span className="text-[11px] text-rose-600 dark:text-rose-400 break-words">
                            {item.reason}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
