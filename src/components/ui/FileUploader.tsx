"use client";
import { useState } from "react";
import { UploadCloud, CheckCircle2, Loader2 } from "lucide-react";

interface FileUploaderProps {
  label: string;
  accept: string; // e.g. "image/*" or "audio/*" or ".pdf,image/*"
  folder: string;
  value?: string;
  onChange: (url: string) => void;
}

export function FileUploader({ label, accept, folder, value, onChange }: FileUploaderProps) {
  const [uploading, setUploading] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      // 1. Get signed credentials from Next.js API
      const sigRes = await fetch("/api/upload", {
        method: "POST",
        body: JSON.stringify({ folder }),
      });
      const { timestamp, signature, apiKey, cloudName } = await sigRes.json();

      // 2. Upload directly to Cloudinary ("auto" resource_type supports image, pdf, and mp3/ogg audio)
      const formData = new FormData();
      formData.append("file", file);
      formData.append("api_key", apiKey);
      formData.append("timestamp", timestamp);
      formData.append("signature", signature);
      formData.append("folder", folder);

      const uploadRes = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`, {
        method: "POST",
        body: formData,
      });
      const data = await uploadRes.json();
      if (data.secure_url) onChange(data.secure_url);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="border border-dashed border-slate-300 rounded-xl p-4 bg-slate-50/60 hover:bg-slate-50 transition">
      <label className="flex flex-col items-center justify-center cursor-pointer gap-2 text-center">
        {uploading ? (
          <Loader2 className="w-6 h-6 text-blue-600 animate-spin" />
        ) : value ? (
          <CheckCircle2 className="w-6 h-6 text-emerald-600" />
        ) : (
          <UploadCloud className="w-6 h-6 text-slate-400" />
        )}
        <span className="text-xs font-medium text-slate-700">{label}</span>
        <span className="text-[11px] text-slate-500">
          {uploading ? "Uploading..." : value ? "Uploaded (Click to replace)" : "Click to browse file"}
        </span>
        <input type="file" accept={accept} onChange={handleFileChange} className="hidden" />
      </label>
    </div>
  );
} 