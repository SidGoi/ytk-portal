"use client";
import { useState } from "react";
import { toast } from "sonner";
import { Plus, X } from "lucide-react";

interface SmartDropdownProps {
  label: string;
  category: string; // e.g., "CASTE", "DEGREE", "CHHATRALAYA"
  parentId?: string | null;
  options: { _id: string; name: string }[];
  value: string;
  onChange: (id: string) => void;
  onOptionAdded: (newOption: { _id: string; name: string }) => void;
  required?: boolean;
  error?: string;
  dataField?: string;
}

export function SmartDropdown({
  label,
  category,
  parentId = null,
  options,
  value,
  onChange,
  onOptionAdded,
  required,
  error,
  dataField,
}: SmartDropdownProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSelect = (val: string) => {
    if (val === "__ADD_NEW__") {
      setIsModalOpen(true);
    } else {
      onChange(val);
    }
  };

  const handleSaveNew = async () => {
    if (!newName.trim() || saving) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/masters/${category}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName.trim(), parentId }),
      });
      const created = await res.json();

      if (res.ok && created?._id) {
        onOptionAdded(created);
        onChange(created._id); // Instantly pre-select new item
        setNewName("");
        setIsModalOpen(false);
        toast.success(`${label} "${created.name}" added.`);
      } else {
        toast.error(created?.error || `Failed to add ${label}.`);
      }
    } catch {
      toast.error(`Failed to add ${label}.`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div data-field={dataField} className="space-y-1.5">
      <label className="block text-xs font-medium text-slate-700">
        {label} {required && <span className="text-rose-500">*</span>}
      </label>
      <select
        value={value}
        onChange={(e) => handleSelect(e.target.value)}
        aria-invalid={Boolean(error)}
        className={`w-full h-10 rounded-lg border bg-white px-3 text-sm text-slate-800 focus:outline-none focus:ring-2 cursor-pointer transition ${
          error
            ? "border-rose-500 ring-2 ring-rose-500/20 focus:border-rose-600 focus:ring-rose-500/20"
            : "border-slate-300 focus:border-blue-600 focus:ring-blue-600/20"
        }`}
      >
        <option value="">Select {label}</option>
        {options.map((opt) => (
          <option key={opt._id} value={opt._id}>
            {opt.name}
          </option>
        ))}
        <option value="__ADD_NEW__" className="font-semibold text-blue-600">
          + Add New {label}
        </option>
      </select>
      {error && <p className="text-[11px] font-medium text-rose-600">{error}</p>}

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-slate-200">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold text-slate-900">Add New {label}</h3>
              <button type="button" onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              type="text"
              autoFocus
              placeholder={`Enter ${label} name...`}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm mb-4 focus:border-blue-600 focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveNew}
                className="flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                {saving ? "Saving..." : "Save & Select"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}