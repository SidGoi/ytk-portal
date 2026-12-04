"use client";
import { useState } from "react";

interface GujaratiInputProps {
  label: string;
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  error?: string;
  dataField?: string;
}

export function GujaratiInput({
  label,
  value,
  onChange,
  placeholder,
  error,
  dataField,
}: GujaratiInputProps) {
  const [gujaratiMode, setGujaratiMode] = useState(true);

  const transliterateWord = async (word: string) => {
    try {
      const res = await fetch(
        `https://inputtools.google.com/request?text=${encodeURIComponent(word)}&itc=gu-t-i0-und&num=1&cp=0&cs=1&ie=utf-8&oe=utf-8`
      );
      const data = await res.json();
      if (data[0] === "SUCCESS" && data[1]?.[0]?.[1]?.[0]) {
        return data[1][0][1][0];
      }
    } catch {
      return word;
    }
    return word;
  };

  const handleKeyDown = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (gujaratiMode && e.key === " ") {
      const words = value.split(" ");
      const lastWord = words[words.length - 1];
      if (lastWord && /^[a-zA-Z]+$/.test(lastWord)) {
        e.preventDefault();
        const converted = await transliterateWord(lastWord);
        words[words.length - 1] = converted;
        onChange(words.join(" ") + " ");
      }
    }
  };

  return (
    <div data-field={dataField} className="space-y-1.5">
      <div className="flex items-center justify-between">
        <label className="text-xs font-medium text-slate-700">{label}</label>
        <button
          type="button"
          onClick={() => setGujaratiMode(!gujaratiMode)}
          className={`text-[11px] px-2 py-0.5 rounded-full font-medium transition cursor-pointer ${
            gujaratiMode ? "bg-blue-100 text-blue-700" : "bg-slate-100 text-slate-600"
          }`}
        >
          {gujaratiMode ? "ગુજરાતી Phonetic: ON" : "English: ON"}
        </button>
      </div>
      <input
        type="text"
        lang={gujaratiMode ? "gu" : "en"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        aria-invalid={Boolean(error)}
        className={`w-full h-10 rounded-xl border bg-white px-3 text-sm text-slate-800 font-sans focus:outline-none focus:ring-2 transition ${
          error
            ? "border-rose-500 ring-2 ring-rose-500/20 focus:border-rose-600 focus:ring-rose-500/20"
            : "border-slate-300 focus:border-blue-600 focus:ring-blue-600/20"
        }`}
      />
      {error && <p className="text-[11px] font-medium text-rose-600">{error}</p>}
    </div>
  );
}