"use client";

import { useState, useRef, useEffect } from "react";
import { toast } from "sonner";
import { Upload, X, FileText, Music, CheckCircle2 } from "lucide-react";

interface FileUploaderProps {
  label: string;
  accept?: string;
  folder?: string;
  value?: File | string | null;
  onChange: (fileOrUrl: File | string | null) => void;
}

export function FileUploader({
  label,
  accept = "image/*",
  value = null,
  onChange,
}: FileUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [objectPreview, setObjectPreview] = useState<{
    file: File;
    url: string;
  } | null>(null);

  // Revoke previous/mounted object URL cleanly on unmount or replacement
  useEffect(() => {
    const activeUrl = objectPreview?.url;
    if (!activeUrl) return;
    return () => {
      URL.revokeObjectURL(activeUrl);
    };
  }, [objectPreview?.url]);

  const previewUrl =
    value instanceof File
      ? objectPreview?.file === value
        ? objectPreview.url
        : ""
      : typeof value === "string"
      ? value
      : "";

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 15 * 1024 * 1024) {
      toast.error("File size must be under 15 MB");
      if (inputRef.current) inputRef.current.value = "";
      return;
    }

    if (file.type.startsWith("image/")) {
      setObjectPreview({ file, url: URL.createObjectURL(file) });
    } else {
      setObjectPreview(null);
    }

    onChange(file);
    if (inputRef.current) inputRef.current.value = "";
  };

  const isImage =
    accept.includes("image") &&
    ((value instanceof File && value.type.startsWith("image/")) ||
      (typeof value === "string" && !value.toLowerCase().endsWith(".pdf")));

  const isAudio =
    accept.includes("audio") ||
    (value instanceof File && value.type.startsWith("audio/"));

  const fileName =
    value instanceof File
      ? value.name
      : typeof value === "string"
      ? "Uploaded file"
      : "";

  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-semibold text-slate-700">
        {label}
      </label>

      <input
        ref={inputRef}
        type="file"
        accept={accept}
        onChange={handleFileChange}
        className="hidden"
      />

      {value ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
          <div className="flex items-center gap-3 min-w-0">
            {isImage && previewUrl ? (
              <img
                src={previewUrl}
                alt={label}
                className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
              />
            ) : (
              <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                {isAudio ? (
                  <Music className="w-5 h-5" />
                ) : (
                  <FileText className="w-5 h-5" />
                )}
              </div>
            )}

            <div className="min-w-0">
              <div className="flex items-center gap-1 text-xs font-semibold text-blue-700">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {value instanceof File
                    ? "Ready to upload on submit"
                    : "Uploaded"}
                </span>
              </div>
              <p className="text-[11px] text-slate-600 truncate max-w-[200px]">
                {fileName}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setObjectPreview(null);
              onChange(null);
            }}
            title="Remove file"
            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="w-full h-24 rounded-xl border-2 border-dashed border-slate-300 hover:border-blue-500 hover:bg-blue-50/40 transition flex flex-col items-center justify-center gap-1.5 text-slate-500 cursor-pointer"
        >
          <Upload className="w-5 h-5 text-slate-400" />
          <span className="text-xs font-medium text-slate-700">
            Click to select {label}
          </span>
          <span className="text-[11px] text-slate-400">
            Uploads on form submission (Max 15 MB)
          </span>
        </button>
      )}
    </div>
  );
}
