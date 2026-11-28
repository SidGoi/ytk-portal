"use client";
import { useState } from "react";

interface GujaratiInputProps {
  label: string;
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
}

export function GujaratiInput({ label, value, onChange, placeholder }: GujaratiInputProps) {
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
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <label className="text-xs font-semibold text-slate-700">{label}</label>
        <button
          type="button"
          onClick={() => setGujaratiMode(!gujaratiMode)}
          className={`text-[11px] px-2 py-0.5 rounded-full font-medium transition ${
            gujaratiMode ? "bg-blue-100 text-blue-700" : "bg-slate-100 text-slate-600"
          }`}
        >
          {gujaratiMode ? "ગુજરાતી Phonetic: ON" : "English: ON"}
        </button>
      </div>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 focus:border-blue-600 focus:outline-none"
      />
    </div>
  );
}