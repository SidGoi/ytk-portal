"use client";

import { useState, useRef } from "react";
import { Upload, X, FileText, Volume2, Loader2, CheckCircle2 } from "lucide-react";
import { Label } from "@/components/ui/label";

interface FileUploaderProps {
  label: string;
  accept?: string;
  folder?: string;
  value?: string;
  onChange: (url: string) => void;
  required?: boolean;
}

export function FileUploader({
  label,
  accept = "image/*",
  folder = "ytk_portal",
  value,
  onChange,
  required,
}: FileUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  const handleFile = async (file: File) => {
    setUploading(true);
    setError("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", folder);

      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok || !data.url) {
        setError(data.error || "Upload failed");
      } else {
        onChange(data.url);
      }
    } catch {
      setError("Network error while uploading file.");
    } finally {
      setUploading(false);
    }
  };

  const isAudio = accept.includes("audio") || (value && /\.(mp3|wav|ogg|m4a)$/i.test(value));
  const isPdf = value && /\.pdf$/i.test(value);

  return (
    <div className="space-y-2">
      <Label className="text-xs font-medium text-slate-700">
        {label} {required && <span className="text-rose-500">*</span>}
      </Label>

      {!value ? (
        <div
          onClick={() => !uploading && inputRef.current?.click()}
          className="flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/60 hover:bg-blue-50/40 hover:border-blue-400 p-4 text-center cursor-pointer transition"
        >
          {uploading ? (
            <>
              <Loader2 className="w-5 h-5 text-blue-600 animate-spin" />
              <span className="text-xs font-medium text-slate-600">Uploading to Cloudinary...</span>
            </>
          ) : (
            <>
              <Upload className="w-5 h-5 text-slate-400" />
              <span className="text-xs font-medium text-slate-700">Click to upload {label}</span>
              <span className="text-[11px] text-slate-400">Supports Cloudinary secure storage</span>
            </>
          )}
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-2.5 shadow-2xs">
          <div className="flex items-center gap-3 min-w-0">
            {isAudio ? (
              <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                <Volume2 className="w-5 h-5" />
              </div>
            ) : isPdf ? (
              <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                <FileText className="w-5 h-5" />
              </div>
            ) : (
              <img
                src={value}
                alt={label}
                className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
              />
            )}
            <div className="min-w-0">
              <p className="text-xs font-medium text-emerald-700 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> Uploaded
              </p>
              <a
                href={value}
                target="_blank"
                rel="noreferrer"
                className="text-[11px] text-blue-600 hover:underline truncate block"
              >
                View File
              </a>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onChange("")}
            title="Remove file"
            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {error && <p className="text-[11px] text-rose-600">{error}</p>}

      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleFile(f);
          e.target.value = "";
        }}
      />
    </div>
  );
}