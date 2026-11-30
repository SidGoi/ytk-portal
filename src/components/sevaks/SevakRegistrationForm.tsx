"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useBatch } from "@/context/BatchContext";
import { SmartDropdown } from "@/components/ui/SmartDropdown";
import { GujaratiInput } from "@/components/ui/GujaratiInput";
import { FileUploader } from "@/components/ui/FileUploader";
import { PhoneInput, COUNTRY_RULES } from "@/components/ui/PhoneInput";
import { uploadMediaFile } from "@/lib/clientUpload";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Plus,
  Trash2,
  Check,
  ArrowRight,
  ArrowLeft,
  Search,
  Loader2,
  ChevronDown,
  Save,
} from "lucide-react";

const STEPS = [
  "1. Personal",
  "2. Education/Employment",
  "3. Family",
  "4. Contact",
  "5. Satsang",
  "6. Other",
];

const MONTHS = [
  { val: "01", label: "January" },
  { val: "02", label: "February" },
  { val: "03", label: "March" },
  { val: "04", label: "April" },
  { val: "05", label: "May" },
  { val: "06", label: "June" },
  { val: "07", label: "July" },
  { val: "08", label: "August" },
  { val: "09", label: "September" },
  { val: "10", label: "October" },
  { val: "11", label: "November" },
  { val: "12", label: "December" },
];

const DEFAULT_BASE_YEAR = 2026;
const buildDobYears = (yr: number) =>
  Array.from({ length: 85 }, (_, i) => String(yr - 5 - i));
const buildExpYears = (yr: number) =>
  Array.from({ length: 45 }, (_, i) => String(yr - i));
const DOB_YEARS = buildDobYears(DEFAULT_BASE_YEAR);
const EXP_YEARS = buildExpYears(DEFAULT_BASE_YEAR);

const DEFAULT_DEGREES = [
  "10th (SSC)",
  "12th (HSC)",
  "Diploma",
  "B.A. (Bachelor of Arts)",
  "B.Com (Bachelor of Commerce)",
  "B.Sc (Bachelor of Science)",
  "B.Sc IT (Information Technology)",
  "BCA (Bachelor of Computer Applications)",
  "BBA (Bachelor of Business Administration)",
  "B.E. / B.Tech (Engineering)",
  "B.Pharm (Bachelor of Pharmacy)",
  "B.Arch (Bachelor of Architecture)",
  "LLB (Bachelor of Laws)",
  "MBBS",
  "BAMS / BHMS",
  "M.A. (Master of Arts)",
  "M.Com (Master of Commerce)",
  "M.Sc (Master of Science)",
  "M.Sc IT (Information Technology)",
  "MCA (Master of Computer Applications)",
  "MBA (Master of Business Administration)",
  "M.E. / M.Tech (Master of Engineering)",
  "M.Pharm (Master of Pharmacy)",
  "CA (Chartered Accountant)",
  "CS (Company Secretary)",
  "Ph.D. (Doctorate)",
];

const DEFAULT_SPECIALIZATIONS: Record<string, string[]> = {
  "B.E. / B.Tech (Engineering)": [
    "Computer Engineering",
    "Information Technology",
    "Mechanical Engineering",
    "Civil Engineering",
    "Electrical Engineering",
    "Electronics & Communication",
    "Chemical Engineering",
    "AI & Data Science",
  ],
  "M.E. / M.Tech (Master of Engineering)": [
    "Computer Science",
    "Structural Engineering",
    "VLSI & Embedded Systems",
    "Thermal Engineering",
    "Power Systems",
  ],
  "B.Sc IT (Information Technology)": [
    "Cloud & Application Development",
    "Software Development",
    "Cyber Security",
    "Data Science",
  ],
  "M.Sc IT (Information Technology)": [
    "Cloud & Application Development",
    "Full Stack Web & Mobile",
    "Artificial Intelligence",
    "Network Security",
  ],
  "MBA (Master of Business Administration)": [
    "Finance",
    "Marketing",
    "Human Resources (HR)",
    "Operations & Supply Chain",
    "Information Technology",
    "International Business",
  ],
  "BBA (Bachelor of Business Administration)": [
    "General Management",
    "Finance",
    "Marketing",
    "Entrepreneurship",
  ],
  "B.Com (Bachelor of Commerce)": [
    "Accounting & Finance",
    "Banking & Insurance",
    "Taxation",
    "Auditing",
  ],
  "M.Com (Master of Commerce)": [
    "Accounting & Finance",
    "Business Management",
    "Taxation",
  ],
  "B.Sc (Bachelor of Science)": [
    "Computer Science",
    "Mathematics",
    "Physics",
    "Chemistry",
    "Microbiology",
    "Biotechnology",
  ],
  "M.Sc (Master of Science)": [
    "Computer Science",
    "Organic Chemistry",
    "Physics",
    "Mathematics",
    "Biotechnology",
  ],
  Diploma: [
    "Computer Engineering",
    "Information Technology",
    "Mechanical Engineering",
    "Civil Engineering",
    "Electrical Engineering",
  ],
};

const DEFAULT_RELATIONSHIPS = [
  "Father",
  "Mother",
  "Brother",
  "Sister",
  "Wife",
  "Son",
  "Daughter",
  "Grandfather",
  "Grandmother",
  "Uncle",
  "Aunt",
  "Cousin",
];

const DEFAULT_JOB_ROLES = [
  "Software Engineer",
  "Full Stack Developer",
  "Data Analyst",
  "Accountant",
  "Chartered Accountant",
  "Project Manager",
  "Mechanical Engineer",
  "Civil Engineer",
  "Electrical Engineer",
  "Teacher / Professor",
  "Doctor / Medical Officer",
  "Pharmacist",
  "Business Owner / Entrepreneur",
  "Sales & Marketing Executive",
  "Operations Manager",
  "HR Executive",
  "Graphic Designer",
  "Technician",
  "Supervisor",
];

const DEFAULT_EMPLOYMENT_SPECIALIZATIONS = [
  "Software & IT",
  "Web & Mobile Development",
  "Cloud & DevOps",
  "Data Science & AI",
  "Accounting & Taxation",
  "Banking & Finance",
  "Sales & Business Development",
  "Digital Marketing",
  "Human Resources",
  "Operations & Supply Chain",
  "Manufacturing & Production",
  "Civil & Structural Design",
  "Electrical & Automation",
  "Mechanical Design",
  "Healthcare & Clinical",
  "Education & Training",
  "Administration & Management",
];

const DEFAULT_INDUSTRY_TYPES = [
  "Information Technology & Software",
  "Manufacturing & Industrial",
  "Banking, Finance & Insurance",
  "Healthcare & Pharmaceuticals",
  "Education & EdTech",
  "Construction & Real Estate",
  "Textile & Apparel",
  "Gems & Jewellery",
  "Agriculture & Agro-Processing",
  "Retail & E-Commerce",
  "Logistics & Transportation",
  "Chemicals & Petrochemicals",
  "Automobiles & Engineering",
  "Media & Design",
  "Hospitality & Food Services",
  "Energy & Power",
  "Government & Public Sector",
  "Self-Employed / Trade",
];

const TALENT_GRADE_OPTIONS = ["A", "A+", "B", "B+", "C", "C+"];

const sanitizeName = (val: string) => val.replace(/[0-9]/g, "");

interface ApiAreaOption {
  name: string;
  pincode: string;
  taluka: string;
  district: string;
  state: string;
  country?: string;
}

// Typeable Combobox Select (supports typing to filter/select + keyboard Enter/Arrows + click)
function TypeableSelect({
  options,
  value,
  placeholder,
  onChange,
  error,
  disabled = false,
  className = "",
}: {
  options: { value: string; label: string; searchTerms?: string }[];
  value: string;
  placeholder: string;
  onChange: (val: string) => void;
  error?: string;
  disabled?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlightIdx, setHighlightIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedOption = useMemo(
    () => options.find((o) => o.value === value),
    [options, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    const starts: typeof options = [];
    const contains: typeof options = [];
    for (const o of options) {
      const lbl = o.label.toLowerCase();
      const val = o.value.toLowerCase();
      const extra = (o.searchTerms || "").toLowerCase();
      if (
        lbl.startsWith(q) ||
        val.startsWith(q) ||
        extra.split(" ").some((w) => w.startsWith(q))
      ) {
        starts.push(o);
      } else if (lbl.includes(q) || val.includes(q) || extra.includes(q)) {
        contains.push(o);
      }
    }
    return [...starts, ...contains];
  }, [options, query]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  const selectOption = (val: string) => {
    onChange(val);
    setOpen(false);
    setQuery("");
    setHighlightIdx(0);
  };

  const tryCommitExactMatch = () => {
    const q = query.trim().toLowerCase();
    if (!q) return;
    const exact = options.find(
      (o) =>
        o.label.toLowerCase() === q ||
        o.value.toLowerCase() === q ||
        (o.searchTerms || "")
          .toLowerCase()
          .split(" ")
          .some((w) => w === q)
    );
    if (exact) {
      selectOption(exact.value);
    } else if (filtered.length === 1) {
      selectOption(filtered[0].value);
    }
  };

  const displayValue = open ? query : selectedOption?.label || value || "";

  return (
    <div ref={containerRef} className={`relative min-w-0 ${className}`}>
      <div className="relative">
        <input
          type="text"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          value={displayValue}
          placeholder={placeholder}
          onFocus={() => {
            if (disabled) return;
            setOpen(true);
            setQuery("");
            setHighlightIdx(0);
          }}
          onChange={(e) => {
            if (!open) setOpen(true);
            setQuery(e.target.value);
            setHighlightIdx(0);
          }}
          onKeyDown={(e) => {
            if (!open && (e.key === "ArrowDown" || e.key === "Enter")) {
              e.preventDefault();
              setOpen(true);
              setQuery("");
              return;
            }
            if (!open) return;
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setHighlightIdx((i) => Math.min(filtered.length - 1, i + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setHighlightIdx((i) => Math.max(0, i - 1));
            } else if (e.key === "Enter") {
              e.preventDefault();
              const target = filtered[highlightIdx] || filtered[0];
              if (target) selectOption(target.value);
            } else if (e.key === "Escape") {
              e.preventDefault();
              setOpen(false);
              setQuery("");
            } else if (e.key === "Tab") {
              tryCommitExactMatch();
              setOpen(false);
              setQuery("");
            }
          }}
          className={`h-10 w-full rounded-lg border bg-white pl-2.5 pr-7 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 transition disabled:bg-slate-100 disabled:cursor-not-allowed ${
            error
              ? "border-rose-500 ring-2 ring-rose-500/20 focus:border-rose-600 focus:ring-rose-500/20"
              : "border-slate-300 focus:border-blue-600 focus:ring-blue-600/20"
          }`}
        />
        <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />
      </div>

      {open && !disabled && (
        <div className="absolute z-50 mt-1 w-full min-w-[96px] rounded-xl border border-slate-200 bg-white shadow-xl p-1 max-h-52 overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="px-2.5 py-2 text-xs text-slate-400">No match</div>
          ) : (
            filtered.slice(0, 120).map((opt, idx) => (
              <button
                key={opt.value}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  selectOption(opt.value);
                }}
                className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs cursor-pointer flex items-center justify-between ${
                  value === opt.value
                    ? "bg-blue-50 font-semibold text-blue-700"
                    : idx === highlightIdx
                    ? "bg-slate-100 text-slate-900"
                    : "text-slate-700 hover:bg-blue-50/60"
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {value === opt.value && (
                  <Check className="w-3 h-3 text-blue-600 shrink-0" />
                )}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

// Fast 3-dropdown Date of Birth picker (Day / Month / Year) with typing support
function FastDobPicker({
  label = "Birth Date",
  required = false,
  colSpanClass = "md:col-span-2",
  value,
  onChange,
  error,
  dataField,
}: {
  label?: string;
  required?: boolean;
  colSpanClass?: string;
  value: string;
  onChange: (isoDate: string) => void;
  error?: string;
  dataField?: string;
}) {
  const [initY = "", initM = "", initD = ""] = (value || "").split("-");
  const [year, setYear] = useState(initY);
  const [month, setMonth] = useState(initM);
  const [day, setDay] = useState(initD);
  const [nowTs, setNowTs] = useState<number | null>(null);

  useEffect(() => {
    setNowTs(Date.now());
  }, []);

  useEffect(() => {
    if (value) {
      const [y = "", m = "", d = ""] = value.split("-");
      setYear(y);
      setMonth(m);
      setDay(d);
    } else {
      setYear("");
      setMonth("");
      setDay("");
    }
  }, [value]);

  const daysInMonth = useMemo(() => {
    if (!year || !month) return 31;
    return new Date(Number(year), Number(month), 0).getDate();
  }, [year, month]);

  const dayOptions = useMemo(
    () =>
      Array.from({ length: daysInMonth }, (_, i) => {
        const dStr = String(i + 1).padStart(2, "0");
        return {
          value: dStr,
          label: String(i + 1),
          searchTerms: `${i + 1} ${dStr}`,
        };
      }),
    [daysInMonth]
  );

  const monthOptions = useMemo(
    () =>
      MONTHS.map((m) => ({
        value: m.val,
        label: m.label.slice(0, 3),
        searchTerms: `${m.val} ${Number(m.val)} ${m.label}`,
      })),
    []
  );

  const yearOptions = useMemo(
    () => DOB_YEARS.map((y) => ({ value: y, label: y })),
    []
  );

  const updateParts = (nextD: string, nextM: string, nextY: string) => {
    setDay(nextD);
    setMonth(nextM);
    setYear(nextY);
    if (nextY && nextM && nextD) {
      const maxD = new Date(Number(nextY), Number(nextM), 0).getDate();
      const clampedD = String(Math.min(Number(nextD), maxD)).padStart(2, "0");
      onChange(`${nextY}-${nextM}-${clampedD}`);
    } else {
      onChange("");
    }
  };

  const age = useMemo(() => {
    if (!year || !month || !day || nowTs === null) return null;
    const dob = new Date(`${year}-${month}-${day}`);
    if (isNaN(dob.getTime())) return null;
    const diff = nowTs - dob.getTime();
    return Math.floor(diff / (365.25 * 24 * 60 * 60 * 1000));
  }, [year, month, day, nowTs]);

  return (
    <div data-field={dataField} className={`space-y-1.5 ${colSpanClass}`}>
      <div className="flex items-center justify-between">
        <label className="block text-xs font-medium text-slate-700">
          {label} {required && <span className="text-rose-500">*</span>}
        </label>
        {age !== null && age >= 0 && (
          <span className="text-[11px] font-medium text-blue-600">
            Age: {age} yrs
          </span>
        )}
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        <TypeableSelect
          placeholder="Day"
          options={dayOptions}
          value={day}
          error={error}
          onChange={(val) => updateParts(val, month, year)}
        />

        <TypeableSelect
          placeholder="Month"
          options={monthOptions}
          value={month}
          error={error}
          onChange={(val) => updateParts(day, val, year)}
        />

        <TypeableSelect
          placeholder="Year"
          options={yearOptions}
          value={year}
          error={error}
          onChange={(val) => updateParts(day, month, val)}
        />
      </div>
      {error && <p className="text-[11px] font-medium text-rose-600">{error}</p>}
    </div>
  );
}

// Searchable Dropdown for API + Master Data (Locations, Degrees, Specializations, Relationships, etc.)
function SearchableOptionSelect({
  label,
  placeholder,
  options,
  value,
  loading = false,
  disabled = false,
  allowCustom = true,
  masterCategory,
  masterOptions,
  masterParentId,
  onMasterAdded,
  allowMasterCreate = true,
  onChange,
}: {
  label: string;
  placeholder: string;
  options: string[];
  value: string;
  loading?: boolean;
  disabled?: boolean;
  allowCustom?: boolean;
  masterCategory?: string;
  masterOptions?: { _id: string; name: string }[];
  masterParentId?: string | null;
  onMasterAdded?: (item: { _id: string; name: string }) => void;
  allowMasterCreate?: boolean;
  onChange: (val: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlightIdx, setHighlightIdx] = useState(0);
  const [savingMaster, setSavingMaster] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const mergedOptions = useMemo(() => {
    const masterNames = (masterOptions || [])
      .map((m) => String(m?.name || "").trim())
      .filter(Boolean);
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of [...masterNames, ...options]) {
      const trimmed = String(item || "").trim();
      if (!trimmed) continue;
      const key = trimmed.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        out.push(trimmed);
      }
    }
    return out;
  }, [masterOptions, options]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery("");
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return mergedOptions.slice(0, 120);
    const starts = mergedOptions.filter((o) => o.toLowerCase().startsWith(q));
    const contains = mergedOptions.filter(
      (o) => !o.toLowerCase().startsWith(q) && o.toLowerCase().includes(q)
    );
    return [...starts, ...contains].slice(0, 120);
  }, [mergedOptions, query]);

  const pickValue = (val: string) => {
    onChange(val);
    setOpen(false);
    setQuery("");
    setHighlightIdx(0);
  };

  const addAndPickMaster = async (rawName: string) => {
    const clean = rawName.trim();
    if (!clean) return;
    if (!masterCategory || !allowMasterCreate) {
      pickValue(clean);
      return;
    }
    setSavingMaster(true);
    try {
      const res = await fetch(`/api/masters/${masterCategory}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: clean,
          ...(masterParentId ? { parentId: masterParentId } : {}),
        }),
      });
      const created = await res.json();
      if (res.ok && created?._id) {
        onMasterAdded?.(created);
        toast.success(`${label} "${created.name}" added to Master Data.`);
        pickValue(created.name);
        return;
      }
      pickValue(clean);
    } catch {
      pickValue(clean);
    } finally {
      setSavingMaster(false);
    }
  };

  return (
    <div ref={containerRef} className="space-y-1.5 relative min-w-0">
      <label className="flex items-center justify-between text-xs font-medium text-slate-700">
        <span className="truncate">{label}</span>
        {loading && (
          <span className="text-[10px] text-blue-600 font-medium shrink-0">
            Loading...
          </span>
        )}
      </label>

      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          setOpen((prev) => !prev);
          setHighlightIdx(0);
        }}
        onKeyDown={(e) => {
          if (disabled) return;
          if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
            e.preventDefault();
            setOpen(true);
            setQuery(e.key);
            setHighlightIdx(0);
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
            setHighlightIdx(0);
          }
        }}
        className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-left text-sm flex items-center justify-between gap-2 cursor-pointer disabled:bg-slate-100 disabled:cursor-not-allowed focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
      >
        <span
          className={value ? "text-slate-900 truncate" : "text-slate-400 truncate"}
        >
          {value || placeholder}
        </span>
        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
      </button>

      {open && !disabled && (
        <div className="absolute z-50 mt-1 w-full min-w-[210px] rounded-xl border border-slate-200 bg-white shadow-xl p-2 space-y-1.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setHighlightIdx(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setHighlightIdx((i) => Math.min(filtered.length - 1, i + 1));
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setHighlightIdx((i) => Math.max(0, i - 1));
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  const target = filtered[highlightIdx] || filtered[0];
                  if (target) {
                    pickValue(target);
                  } else if ((allowCustom || (masterCategory && allowMasterCreate)) && query.trim()) {
                    void addAndPickMaster(query.trim());
                  }
                }
              }}
              placeholder={`Search ${label}...`}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-2.5 py-1.5 text-xs focus:bg-white focus:border-blue-500 outline-none"
            />
          </div>

          <div className="max-h-48 overflow-y-auto divide-y divide-slate-50">
            {filtered.length === 0 ? (
              <div className="p-2 text-xs text-slate-500 space-y-1.5">
                <p>No match found.</p>
                {(allowCustom || (masterCategory && allowMasterCreate)) && query.trim() && (
                  <button
                    type="button"
                    disabled={savingMaster}
                    onClick={() => void addAndPickMaster(query.trim())}
                    className="w-full text-left font-medium text-blue-600 hover:underline cursor-pointer"
                  >
                    {savingMaster
                      ? "Adding to Master Data..."
                      : masterCategory && allowMasterCreate
                      ? `+ Add “${query.trim()}” to Master Data`
                      : `+ Use “${query.trim()}”`}
                  </button>
                )}
              </div>
            ) : (
              filtered.map((opt, idx) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => pickValue(opt)}
                  className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs hover:bg-blue-50 cursor-pointer flex items-center justify-between ${
                    value === opt
                      ? "bg-blue-50/70 font-medium text-blue-700"
                      : idx === highlightIdx
                      ? "bg-slate-100 text-slate-900"
                      : "text-slate-700"
                  }`}
                >
                  <span className="truncate">{opt}</span>
                  {value === opt && (
                    <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  )}
                </button>
              ))
            )}
          </div>
          {masterCategory &&
            allowMasterCreate &&
            query.trim() &&
            filtered.length > 0 &&
            !filtered.some((f) => f.toLowerCase() === query.trim().toLowerCase()) && (
              <div className="border-t border-slate-100 pt-1">
                <button
                  type="button"
                  disabled={savingMaster}
                  onClick={() => void addAndPickMaster(query.trim())}
                  className="w-full text-left px-2 py-1 rounded-lg text-xs font-medium text-blue-600 hover:bg-blue-50 cursor-pointer"
                >
                  {savingMaster
                    ? "Saving..."
                    : `+ Add “${query.trim()}” to Master Data`}
                </button>
              </div>
            )}
        </div>
      )}
    </div>
  );
}

const emptyEducation = () => ({
  degree: "",
  specialization: "",
  passoutYear: "",
  remark: "",
});
const emptyEmployment = () => ({
  companyName: "",
  jobRole: "",
  industryType: "",
  fromYear: "",
  toYear: "",
  specialization: "",
  remark: "",
});
const emptyFamilyMember = () => ({
  satsangStatus: "Satsangi",
  relationship: "",
  name: "",
  countryCode: "+91",
  mobileNo: "",
  email: "",
  birthDate: "",
  occupation: "Job",
  industryType: "",
  companyName: "",
  businessType: "",
  details: "",
});
const emptyChhatralaya = () => ({ name: "", from: "", to: "" });
const emptyVidyamandir = () => ({ name: "", from: "", to: "" });
const emptyKaryakar = () => ({ activity: "", designation: "", details: "" });
const emptyUtsavSeva = () => ({
  utsavName: "",
  department: "",
  roleType: "Swayam Sevak",
  skillDetails: "",
  santName: "",
  days: "",
});
const emptyTalent = () => ({ talent: "", grade: "", detail: "", experience: "" });
const emptyAchievement = () => ({ category: "", otherAchievement: "", remarks: "" });
const emptyLanguageProficiency = () => ({
  language: "",
  listening: "Good",
  reading: "Good",
  speaking: "Good",
  writing: "Good",
});

const createInitialFormState = (defaultBatch = "") => ({
  talimBatch: defaultBatch,
  rollNumber: "",
  status: "Arrived",
  availabilityStatus: "Available",
  personal: {
    firstName: "",
    middleName: "",
    lastName: "",
    birthDate: "",
    caste: "",
    category: "",
    bloodGroup: "",
    gender: "Male",
    maritalStatus: "SINGLE",
    height: "",
    hasGoggles: false,
    sevakPhotoUrl: "",
    latestPhotoUrl: "",
  },
  addresses: {
    current: {
      address: "",
      cityVillage: "",
      cityArea: "",
      taluka: "",
      district: "",
      state: "Gujarat",
      country: "India",
      pincode: "",
      kshetra: "",
      santNirdeshak: "",
      nirdeshak: "",
      mandir: "",
    },
    isPermanentSameAsCurrent: true,
    isTalimSameAsCurrent: true,
    talimKshetra: "",
    talimSantNirdeshak: "",
    talimNirdeshak: "",
    talimMandir: "",
    submittedFromKshetra: "",
    submittedSantNirdeshak: "",
    submittedNirdeshak: "",
    submittedMandir: "",
  },
  referee: { name: "", cityVillage: "", countryCode: "+91", mobileNo: "" },
  inspiredBy: {
    ytkSevak: {
      selected: false,
      lookupMode: "YTK ID",
      ytkId: "",
      name: "",
      city: "",
      mobileNo: "",
    },
    sant: { selected: false, santName: "" },
    bapa: { selected: false, interactions: [] },
    yuvaSabha: { selected: false, note: "" },
    other: { selected: false, note: "" },
  },
  educations: [emptyEducation()],
  employments: [emptyEmployment()],
  familyMembers: [emptyFamilyMember()],
  contact: {
    primary: { countryCode: "+91", mobileNo: "", email: "", whatsapp: "" },
    secondary: { countryCode: "+91", mobileNo: "", email: "", whatsapp: "" },
  },
  satsang: {
    bapsId: "",
    satsangiSince: "",
    hasChhatralaya: false,
    chhatralayas: [],
    hasVidyamandir: false,
    vidyamandirs: [],
    registeredKaryakar: [emptyKaryakar()],
    swayamsevak: [],
    utsavSeva: [emptyUtsavSeva()],
  },
  other: {
    talents: [emptyTalent()],
    achievements: [emptyAchievement()],
    preferredLanguage: "",
    languageProficiency: [emptyLanguageProficiency()],
  },
});

const toIdString = (val: any): string => {
  if (!val) return "";
  if (typeof val === "object") return String(val._id || val.name || "");
  return String(val);
};

const toNameString = (val: any): string => {
  if (!val) return "";
  if (typeof val === "object") return String(val.name || val._id || "");
  return String(val);
};

const normalizeFormData = (raw: any, defaultBatch = "") => {
  const base = createInitialFormState(defaultBatch);
  if (!raw) return base;

  return {
    ...base,
    talimBatch: raw.talimBatch || defaultBatch,
    rollNumber:
      raw.rollNumber !== undefined && raw.rollNumber !== null
        ? String(raw.rollNumber)
        : raw.rollNo !== undefined && raw.rollNo !== null
        ? String(raw.rollNo)
        : "",
    status: raw.status || "Arrived",
    availabilityStatus: raw.availabilityStatus || "Available",
    personal: {
      ...base.personal,
      ...raw.personal,
      firstName: raw.personal?.firstName || "",
      middleName: raw.personal?.middleName || "",
      lastName: raw.personal?.lastName || "",
      birthDate: raw.personal?.birthDate || "",
      caste: toIdString(raw.personal?.caste),
      category: toIdString(raw.personal?.category),
      bloodGroup: toIdString(raw.personal?.bloodGroup),
      gender: raw.personal?.gender || "Male",
      maritalStatus: raw.personal?.maritalStatus || "SINGLE",
      height:
        raw.personal?.height !== undefined && raw.personal?.height !== null
          ? String(raw.personal.height)
          : "",
      hasGoggles: Boolean(raw.personal?.hasGoggles),
      sevakPhotoUrl: raw.personal?.sevakPhotoUrl || "",
      latestPhotoUrl: raw.personal?.latestPhotoUrl || "",
    },
    addresses: {
      ...base.addresses,
      ...raw.addresses,
      current: {
        ...base.addresses.current,
        ...raw.addresses?.current,
        address: raw.addresses?.current?.address || "",
        cityVillage: toNameString(raw.addresses?.current?.cityVillage),
        cityArea: toNameString(raw.addresses?.current?.cityArea),
        taluka: raw.addresses?.current?.taluka || "",
        district: raw.addresses?.current?.district || "",
        state: raw.addresses?.current?.state || "",
        country: raw.addresses?.current?.country || "India",
        pincode: raw.addresses?.current?.pincode || "",
        kshetra: toIdString(raw.addresses?.current?.kshetra),
        santNirdeshak: raw.addresses?.current?.santNirdeshak || "",
        nirdeshak: raw.addresses?.current?.nirdeshak || "",
        mandir: raw.addresses?.current?.mandir || "",
      },
      isPermanentSameAsCurrent:
        raw.addresses?.isPermanentSameAsCurrent ?? true,
      isTalimSameAsCurrent: raw.addresses?.isTalimSameAsCurrent ?? true,
      talimKshetra: toIdString(raw.addresses?.talimKshetra),
      talimSantNirdeshak: raw.addresses?.talimSantNirdeshak || "",
      talimNirdeshak: raw.addresses?.talimNirdeshak || "",
      talimMandir: raw.addresses?.talimMandir || "",
      submittedFromKshetra: toIdString(raw.addresses?.submittedFromKshetra),
      submittedSantNirdeshak: raw.addresses?.submittedSantNirdeshak || "",
      submittedNirdeshak: raw.addresses?.submittedNirdeshak || "",
      submittedMandir: raw.addresses?.submittedMandir || "",
    },
    referee: {
      ...base.referee,
      ...raw.referee,
      name: raw.referee?.name || "",
      cityVillage: toNameString(raw.referee?.cityVillage),
      countryCode: raw.referee?.countryCode || "+91",
      mobileNo: raw.referee?.mobileNo || "",
    },
    inspiredBy: {
      ytkSevak: {
        ...base.inspiredBy.ytkSevak,
        ...raw.inspiredBy?.ytkSevak,
        selected: Boolean(raw.inspiredBy?.ytkSevak?.selected),
        lookupMode: raw.inspiredBy?.ytkSevak?.lookupMode || "YTK ID",
        ytkId: raw.inspiredBy?.ytkSevak?.ytkId || "",
        name: raw.inspiredBy?.ytkSevak?.name || "",
        city: raw.inspiredBy?.ytkSevak?.city || "",
        mobileNo: raw.inspiredBy?.ytkSevak?.mobileNo || "",
      },
      sant: {
        selected: Boolean(raw.inspiredBy?.sant?.selected),
        santName: raw.inspiredBy?.sant?.santName || "",
      },
      bapa: {
        selected: Boolean(raw.inspiredBy?.bapa?.selected),
        interactions: Array.isArray(raw.inspiredBy?.bapa?.interactions)
          ? raw.inspiredBy.bapa.interactions.map((i: any) => ({
              type: i.type || "",
              fileUrl: i.fileUrl || "",
              note: i.note || "",
            }))
          : [],
      },
      yuvaSabha: {
        selected: Boolean(raw.inspiredBy?.yuvaSabha?.selected),
        note: raw.inspiredBy?.yuvaSabha?.note || "",
      },
      other: {
        selected: Boolean(raw.inspiredBy?.other?.selected),
        note: raw.inspiredBy?.other?.note || "",
      },
    },
    educations: Array.isArray(raw.educations)
      ? raw.educations.map((e: any) => ({
          degree: e.degree || "",
          specialization: e.specialization || "",
          passoutYear: e.passoutYear ? String(e.passoutYear) : "",
          remark: e.remark || "",
        }))
      : [],
    employments: Array.isArray(raw.employments)
      ? raw.employments.map((e: any) => ({
          companyName: e.companyName || "",
          jobRole: e.jobRole || "",
          industryType: e.industryType || "",
          fromYear: e.fromYear ? String(e.fromYear) : "",
          toYear: e.toYear ? String(e.toYear) : "",
          specialization: toIdString(e.specialization),
          remark: e.remark || "",
        }))
      : [],
    familyMembers: Array.isArray(raw.familyMembers)
      ? raw.familyMembers.map((f: any) => ({
          satsangStatus: f.satsangStatus || "Satsangi",
          relationship: toNameString(f.relationship),
          name: f.name || "",
          countryCode: f.countryCode || "+91",
          mobileNo: f.mobileNo || "",
          email: f.email || "",
          birthDate: f.birthDate || "",
          occupation: f.occupation || "Job",
          industryType: f.industryType || "",
          companyName: f.companyName || "",
          businessType: f.businessType || "",
          details: f.details || "",
        }))
      : [],
    contact: {
      primary: {
        countryCode: raw.contact?.primary?.countryCode || "+91",
        mobileNo: raw.contact?.primary?.mobileNo || "",
        email: raw.contact?.primary?.email || "",
        whatsapp: raw.contact?.primary?.whatsapp || "",
      },
      secondary: {
        countryCode: raw.contact?.secondary?.countryCode || "+91",
        mobileNo: raw.contact?.secondary?.mobileNo || "",
        email: raw.contact?.secondary?.email || "",
        whatsapp: raw.contact?.secondary?.whatsapp || "",
      },
    },
    satsang: {
      bapsId: raw.satsang?.bapsId || "",
      satsangiSince:
        raw.satsang?.satsangiSince !== undefined &&
        raw.satsang?.satsangiSince !== null
          ? String(raw.satsang.satsangiSince)
          : "",
      hasChhatralaya: Boolean(raw.satsang?.hasChhatralaya),
      chhatralayas: Array.isArray(raw.satsang?.chhatralayas)
        ? raw.satsang.chhatralayas.map((c: any) => ({
            name: toIdString(c.name),
            from: c.from ? String(c.from) : "",
            to: c.to ? String(c.to) : "",
          }))
        : [],
      hasVidyamandir: Boolean(raw.satsang?.hasVidyamandir),
      vidyamandirs: Array.isArray(raw.satsang?.vidyamandirs)
        ? raw.satsang.vidyamandirs.map((v: any) => ({
            name: toIdString(v.name),
            from: v.from ? String(v.from) : "",
            to: v.to ? String(v.to) : "",
          }))
        : [],
      registeredKaryakar: Array.isArray(raw.satsang?.registeredKaryakar)
        ? raw.satsang.registeredKaryakar.map((rk: any) => ({
            activity: toIdString(rk.activity),
            designation: toIdString(rk.designation),
            details: rk.details || "",
          }))
        : [],
      swayamsevak: Array.isArray(raw.satsang?.swayamsevak)
        ? raw.satsang.swayamsevak
        : [],
      utsavSeva: Array.isArray(raw.satsang?.utsavSeva)
        ? raw.satsang.utsavSeva.map((u: any) => ({
            utsavName: u.utsavName || "",
            department: u.department || "",
            roleType: u.roleType || "Swayam Sevak",
            skillDetails: u.skillDetails || "",
            santName: u.santName || "",
            days: u.days ? String(u.days) : "",
          }))
        : [],
    },
    other: {
      talents: Array.isArray(raw.other?.talents)
        ? raw.other.talents.map((t: any) => ({
            talent: t.talent || "",
            grade: t.grade || "",
            detail: t.detail || "",
            experience: t.experience || "",
          }))
        : [],
      achievements: Array.isArray(raw.other?.achievements)
        ? raw.other.achievements.map((a: any) => ({
            category: toIdString(a.category),
            otherAchievement: a.otherAchievement || "",
            remarks: a.remarks || "",
          }))
        : [],
      preferredLanguage: toIdString(raw.other?.preferredLanguage),
      languageProficiency: Array.isArray(raw.other?.languageProficiency)
        ? raw.other.languageProficiency.map((l: any) => ({
            language: toIdString(l.language),
            listening: l.listening || "Good",
            reading: l.reading || "Good",
            speaking: l.speaking || "Good",
            writing: l.writing || "Good",
          }))
        : [],
    },
  };
};

const serializeFormForCompare = (val: any): string => {
  const normalizeNode = (node: any): any => {
    if (node instanceof File) {
      return `__FILE__:${node.name}:${node.size}:${node.lastModified}`;
    }
    if (node === null || node === undefined) return "";
    if (Array.isArray(node)) return node.map(normalizeNode);
    if (typeof node === "object") {
      const sorted: Record<string, any> = {};
      for (const k of Object.keys(node).sort()) {
        sorted[k] = normalizeNode(node[k]);
      }
      return sorted;
    }
    return node;
  };
  return JSON.stringify(normalizeNode(val));
};

export interface PublicRegistrationReceipt {
  ytkId: string;
  rollNumber: number;
  talimBatch: string;
  fullName: string;
}

export function SevakRegistrationForm({
  initialData,
  publicToken,
  lockedBatch,
  suggestedRollNumber,
  preloadedMasters,
  onPublicSuccess,
}: {
  initialData?: any;
  publicToken?: string;
  lockedBatch?: string;
  suggestedRollNumber?: number;
  preloadedMasters?: Record<string, any[]>;
  onPublicSuccess?: (receipt: PublicRegistrationReceipt) => void;
}) {
  const isEditMode = Boolean(initialData?._id);
  const isPublicMode = Boolean(publicToken);
  const router = useRouter();
  const { batches, selectedBatch } = useBatch();
  const [batchOptions, setBatchOptions] = useState<string[]>(() =>
    lockedBatch ? [lockedBatch] : batches.map((b) => b.code)
  );

  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<string>("");
  const [savedSevakId, setSavedSevakId] = useState<string | null>(
    initialData?._id || null
  );
  const [showEditConfirm, setShowEditConfirm] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formResetKey, setFormResetKey] = useState(0);
  const [lookupLoading, setLookupLoading] = useState(false);

  const clearError = (...keys: string[]) => {
    setErrors((prev) => {
      if (!keys.some((k) => prev[k])) return prev;
      const next = { ...prev };
      for (const k of keys) delete next[k];
      return next;
    });
  };

  // Authenticated Location API State (Country -> State -> City -> Area -> Auto Pincode/Taluka/District)
  const [apiCountries, setApiCountries] = useState<
    { name: string; iso2: string }[]
  >([]);
  const [countriesLoading, setCountriesLoading] = useState(false);
  const [selectedCountryIso, setSelectedCountryIso] = useState<string>("IN");

  const [apiStates, setApiStates] = useState<{ name: string; iso2: string }[]>(
    []
  );
  const [statesLoading, setStatesLoading] = useState(false);

  const [apiCities, setApiCities] = useState<string[]>([]);
  const [citiesLoading, setCitiesLoading] = useState(false);

  const [apiAreas, setApiAreas] = useState<ApiAreaOption[]>([]);
  const [areasLoading, setAreasLoading] = useState(false);
  const [pincodeLoading, setPincodeLoading] = useState(false);

  // API-fetched Degrees, Specializations, Job Roles & Industry Types
  const [apiDegrees, setApiDegrees] = useState<string[]>(DEFAULT_DEGREES);
  const [degreesLoading, setDegreesLoading] = useState(false);
  const [apiSpecializations, setApiSpecializations] = useState<
    Record<string, string[]>
  >({});
  const [apiJobRoles, setApiJobRoles] = useState<string[]>(DEFAULT_JOB_ROLES);
  const [apiEmploymentSpecs, setApiEmploymentSpecs] = useState<string[]>(
    DEFAULT_EMPLOYMENT_SPECIALIZATIONS
  );
  const [apiIndustryTypes, setApiIndustryTypes] = useState<string[]>(
    DEFAULT_INDUSTRY_TYPES
  );

  // Master data cache
  const [masters, setMasters] = useState<Record<string, any[]>>(
    () => preloadedMasters || {}
  );
  const [lookupQuery, setLookupQuery] = useState("");
  const [nextSuggestedRoll, setNextSuggestedRoll] = useState<number | null>(
    suggestedRollNumber || null
  );

  const activeBatchCode =
    lockedBatch || selectedBatch || batches[0]?.code || batchOptions[0] || "";

  // Complete 6-Step Form State
  const [form, setForm] = useState<any>(() => {
    const base = normalizeFormData(
      initialData,
      initialData?.talimBatch || lockedBatch || selectedBatch || batches[0]?.code || ""
    );
    if (!initialData && suggestedRollNumber && !base.rollNumber) {
      base.rollNumber = String(suggestedRollNumber);
    }
    return base;
  });
  const [initialSnapshot, setInitialSnapshot] = useState<string>(() =>
    initialData?._id
      ? serializeFormForCompare(
          normalizeFormData(
            initialData,
            initialData?.talimBatch || selectedBatch || batches[0]?.code || ""
          )
        )
      : ""
  );
  const hasChanges = isEditMode
    ? serializeFormForCompare(form) !== initialSnapshot
    : true;
  const hydratedEditRef = useRef(false);

  // Automatically sync Create-mode talimBatch with the top-right global BatchSelector (skip when lockedBatch is provided)
  useEffect(() => {
    if (lockedBatch) return;
    if (batches.length > 0) {
      const codes = batches.map((b) => b.code);
      setBatchOptions(codes);
      const targetCode = selectedBatch || codes[0] || "";
      if (!isEditMode && targetCode) {
        setForm((prev: any) =>
          prev.talimBatch === targetCode
            ? prev
            : { ...prev, talimBatch: targetCode }
        );
      }
    } else {
      fetch("/api/batches")
        .then((r) => r.json())
        .then((data) => {
          const codes = Array.isArray(data?.items)
            ? data.items.map((b: any) => String(b.code))
            : [];
          setBatchOptions(codes);
          const targetCode = selectedBatch || data?.latestBatch || codes[0] || "";
          if (!isEditMode && targetCode) {
            setForm((prev: any) =>
              prev.talimBatch === targetCode
                ? prev
                : { ...prev, talimBatch: targetCode }
            );
          }
        })
        .catch(() => {});
    }
  }, [batches, selectedBatch, isEditMode, lockedBatch]);

  // Fetch Degrees & Career Options from Open API merged with Indian defaults
  useEffect(() => {
    setDegreesLoading(true);
    const titleCaseWords = (words: any[]) =>
      words
        .map((w: any) =>
          String(w.word || "")
            .split(" ")
            .map((p) => (p ? p[0].toUpperCase() + p.slice(1) : ""))
            .join(" ")
        )
        .filter((w) => w.length > 2);

    Promise.all([
      fetch("https://api.datamuse.com/words?ml=bachelor+master+degree+diploma&topics=education,university&max=60")
        .then((r) => r.json())
        .then((words) => {
          if (Array.isArray(words)) {
            setApiDegrees(Array.from(new Set([...DEFAULT_DEGREES, ...titleCaseWords(words)])));
          }
        })
        .catch(() => {}),
      fetch("https://api.datamuse.com/words?ml=engineer+manager+developer+accountant+consultant&topics=business,work&max=45")
        .then((r) => r.json())
        .then((words) => {
          if (Array.isArray(words)) {
            setApiJobRoles(Array.from(new Set([...DEFAULT_JOB_ROLES, ...titleCaseWords(words)])));
          }
        })
        .catch(() => {}),
      fetch("https://api.datamuse.com/words?ml=software+finance+marketing+engineering+management&topics=business,technology&max=45")
        .then((r) => r.json())
        .then((words) => {
          if (Array.isArray(words)) {
            setApiEmploymentSpecs(
              Array.from(new Set([...DEFAULT_EMPLOYMENT_SPECIALIZATIONS, ...titleCaseWords(words)]))
            );
          }
        })
        .catch(() => {}),
      fetch("https://api.datamuse.com/words?ml=manufacturing+healthcare+finance+software+retail+construction&topics=industry,business&max=45")
        .then((r) => r.json())
        .then((words) => {
          if (Array.isArray(words)) {
            setApiIndustryTypes(
              Array.from(new Set([...DEFAULT_INDUSTRY_TYPES, ...titleCaseWords(words)]))
            );
          }
        })
        .catch(() => {}),
    ]).finally(() => setDegreesLoading(false));
  }, []);

  // Load Countries, Indian States & default Gujarat ("GJ") Cities via /api/locations
  useEffect(() => {
    setCountriesLoading(true);
    fetch("/api/locations?mode=countries")
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data?.countries)) {
          setApiCountries(data.countries);
        }
      })
      .catch(() => {})
      .finally(() => setCountriesLoading(false));

    setStatesLoading(true);
    fetch("/api/locations?mode=states&countryIso=IN")
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data?.states)) {
          setApiStates(data.states);
        }
      })
      .catch(() => {})
      .finally(() => setStatesLoading(false));

    setCitiesLoading(true);
    fetch("/api/locations?mode=cities&countryIso=IN&stateIso=GJ")
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data?.cities)) {
          setApiCities(data.cities);
        }
      })
      .catch(() => {})
      .finally(() => setCitiesLoading(false));
  }, []);

  // Hydrate location & degree dropdown options in Edit mode without overwriting saved values
  useEffect(() => {
    if (!isEditMode || hydratedEditRef.current || apiCountries.length === 0) {
      return;
    }
    hydratedEditRef.current = true;

    const existingEducations = Array.isArray(initialData?.educations)
      ? initialData.educations
      : [];
    if (existingEducations.length > 0) {
      const presetMap: Record<string, string[]> = {};
      for (const edu of existingEducations) {
        if (edu?.degree && DEFAULT_SPECIALIZATIONS[edu.degree]) {
          presetMap[edu.degree] = DEFAULT_SPECIALIZATIONS[edu.degree];
        }
      }
      if (Object.keys(presetMap).length > 0) {
        setApiSpecializations((prev) => ({ ...presetMap, ...prev }));
      }
    }

    const savedCountry = String(initialData?.addresses?.current?.country || "India");
    const savedState = String(initialData?.addresses?.current?.state || "");
    const savedCity = String(initialData?.addresses?.current?.cityVillage || "");

    const matchedCountry = apiCountries.find(
      (c) => c.name.toLowerCase() === savedCountry.toLowerCase()
    );
    const countryIso = matchedCountry?.iso2 || "IN";

    const hydrateLocations = async () => {
      try {
        const statesRes = await fetch(
          `/api/locations?mode=states&countryIso=${countryIso}&countryName=${encodeURIComponent(
            savedCountry
          )}`
        ).then((r) => r.json());
        setSelectedCountryIso(countryIso);
        const statesList: { name: string; iso2: string }[] = Array.isArray(
          statesRes?.states
        )
          ? statesRes.states
          : [];
        if (statesList.length > 0) setApiStates(statesList);

        if (savedState) {
          const matchedState = statesList.find(
            (s) => s.name.toLowerCase() === savedState.toLowerCase()
          );
          const stIso = matchedState?.iso2 || "";
          const citiesRes = await fetch(
            `/api/locations?mode=cities&countryIso=${countryIso}&stateIso=${encodeURIComponent(
              stIso
            )}&countryName=${encodeURIComponent(
              savedCountry
            )}&stateName=${encodeURIComponent(savedState)}`
          ).then((r) => r.json());
          if (Array.isArray(citiesRes?.cities)) {
            setApiCities(citiesRes.cities);
          }
        }

        if (countryIso === "IN" && savedCity) {
          const areasRes = await fetch(
            `/api/locations?mode=areas&city=${encodeURIComponent(savedCity)}`
          ).then((r) => r.json());
          if (Array.isArray(areasRes?.areas)) {
            setApiAreas(areasRes.areas);
          }
        }
      } catch {
        // Keep saved values editable manually
      }
    };

    hydrateLocations();
  }, [isEditMode, initialData, apiCountries]);

  // Load initial master lists in ONE single batch request (skip when preloadedMasters are provided in public mode)
  useEffect(() => {
    if (preloadedMasters) return;
    const categories = [
      "CASTE",
      "CATEGORY",
      "BLOOD_GROUP",
      "GENDER",
      "MARITAL_STATUS",
      "RELATIONSHIP",
      "OCCUPATION",
      "PREFERRED_LANGUAGE",
      "LANGUAGE",
      "COUNTRY",
      "STATE",
      "CITY_VILLAGE",
      "CITY_AREA",
      "KSHETRA",
      "MANDIR",
      "SANT_NIRDESHAK",
      "NIRDESHAK",
      "DEGREE",
      "SPECIALIZATION",
      "EMPLOYMENT_SPECIALIZATION",
      "JOB_ROLE",
      "INDUSTRY_TYPE",
      "BUSINESS_TYPE",
      "TALENT",
      "ACHIEVEMENT",
      "CHHATRALAYA",
      "VIDYAMANDIR",
      "SATSANG_STATUS",
      "INSPIRED_BY_TYPE",
      "KARYAKAR_ACTIVITY",
      "DESIGNATION",
      "UTSAV",
      "SEVA_DEPARTMENT",
    ];
    fetch(`/api/masters?categories=${encodeURIComponent(categories.join(","))}`, {
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.categories && typeof data.categories === "object") {
          setMasters(data.categories);
        }
      })
      .catch(() => {});
  }, [preloadedMasters]);

  // Fetch next suggested Roll Number for internal Create mode so admin never collides on Roll No
  useEffect(() => {
    if (isEditMode || isPublicMode || !activeBatchCode) return;
    let active = true;
    fetch(`/api/sevaks?mode=nextRoll&batch=${encodeURIComponent(activeBatchCode)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { nextRollNumber?: number } | null) => {
        if (!active || !data?.nextRollNumber) return;
        setNextSuggestedRoll(data.nextRollNumber);
        setForm((prev: any) =>
          prev.rollNumber
            ? prev
            : { ...prev, rollNumber: String(data.nextRollNumber) }
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [activeBatchCode, isEditMode, isPublicMode, formResetKey]);

  const appendMaster = (cat: string, item: any) => {
    setMasters((prev) => ({ ...prev, [cat]: [...(prev[cat] || []), item] }));
  };

  const resolveMasterDisplay = (cat: string, val: string) => {
    if (!val) return "";
    const found = (masters[cat] || []).find((m: any) => String(m._id) === val);
    return found?.name || val;
  };

  // Merge Master Relationships with Default Family Relationships
  const relationshipOptions = useMemo(() => {
    const fromMasters = (masters.RELATIONSHIP || []).map((r: any) => r.name);
    return Array.from(new Set([...DEFAULT_RELATIONSHIPS, ...fromMasters]));
  }, [masters.RELATIONSHIP]);

  // 1. Country -> Load States from CountryStateCity API
  const handleApiCountrySelect = async (countryName: string) => {
    const found = apiCountries.find(
      (c) => c.name.toLowerCase() === countryName.toLowerCase()
    );
    const iso2 = found?.iso2 || "";
    setSelectedCountryIso(iso2);

    setForm((prev: any) => ({
      ...prev,
      addresses: {
        ...prev.addresses,
        current: {
          ...prev.addresses.current,
          country: countryName,
          state: "",
          cityVillage: "",
          cityArea: "",
          pincode: "",
          taluka: "",
          district: "",
        },
      },
    }));
    setApiStates([]);
    setApiCities([]);
    setApiAreas([]);

    if (!iso2 && !countryName) return;
    setStatesLoading(true);
    try {
      const res = await fetch(
        `/api/locations?mode=states&countryIso=${encodeURIComponent(
          iso2
        )}&countryName=${encodeURIComponent(countryName)}`
      );
      const data = await res.json();
      setApiStates(Array.isArray(data?.states) ? data.states : []);
    } catch {
      setApiStates([]);
    } finally {
      setStatesLoading(false);
    }
  };

  // 2. State -> Load Cities from Location API
  const handleApiStateSelect = async (stateName: string) => {
    const found = apiStates.find(
      (s) => s.name.toLowerCase() === stateName.toLowerCase()
    );
    const iso2 = found?.iso2 || "";
    const countryName = form.addresses.current.country || "";

    setForm((prev: any) => ({
      ...prev,
      addresses: {
        ...prev.addresses,
        current: {
          ...prev.addresses.current,
          state: stateName,
          cityVillage: "",
          cityArea: "",
          pincode: "",
          taluka: "",
          district: "",
        },
      },
    }));
    setApiAreas([]);

    if (!stateName) return;
    setCitiesLoading(true);
    try {
      const res = await fetch(
        `/api/locations?mode=cities&countryIso=${encodeURIComponent(
          selectedCountryIso
        )}&stateIso=${encodeURIComponent(
          iso2
        )}&countryName=${encodeURIComponent(
          countryName
        )}&stateName=${encodeURIComponent(stateName)}`
      );
      const data = await res.json();
      setApiCities(Array.isArray(data?.cities) ? data.cities : []);
    } catch {
      setApiCities([]);
    } finally {
      setCitiesLoading(false);
    }
  };

  // 3. City -> Load Areas & Pincodes from India Post API (when in India)
  const handleApiCitySelect = async (cityName: string) => {
    setForm((prev: any) => ({
      ...prev,
      addresses: {
        ...prev.addresses,
        current: {
          ...prev.addresses.current,
          cityVillage: cityName,
          cityArea: "",
          pincode: "",
          taluka: cityName,
          district: "",
        },
      },
    }));

    if (!cityName || selectedCountryIso !== "IN") {
      setApiAreas([]);
      return;
    }

    setAreasLoading(true);
    try {
      const res = await fetch(
        `/api/locations?mode=areas&city=${encodeURIComponent(cityName)}`
      );
      const data = await res.json();
      const areas: ApiAreaOption[] = Array.isArray(data?.areas)
        ? data.areas
        : [];
      setApiAreas(areas);

      if (areas.length > 0) {
        const first = areas[0];
        setForm((prev: any) => ({
          ...prev,
          addresses: {
            ...prev.addresses,
            current: {
              ...prev.addresses.current,
              cityVillage: cityName,
              taluka: first.taluka,
              district: first.district,
              state: first.state || prev.addresses.current.state,
              pincode: first.pincode,
            },
          },
        }));
      }
    } catch {
      setApiAreas([]);
    } finally {
      setAreasLoading(false);
    }
  };

  // 4. Area -> Auto-fill exact Pincode, Taluka, District, State
  const handleApiAreaSelect = (areaName: string) => {
    const matched = apiAreas.find(
      (a) => a.name.toLowerCase() === areaName.toLowerCase()
    );
    setForm((prev: any) => ({
      ...prev,
      addresses: {
        ...prev.addresses,
        current: {
          ...prev.addresses.current,
          cityArea: areaName,
          pincode: matched?.pincode || prev.addresses.current.pincode,
          taluka: matched?.taluka || prev.addresses.current.taluka,
          district: matched?.district || prev.addresses.current.district,
          state: matched?.state || prev.addresses.current.state,
        },
      },
    }));
  };

  // 5. Typing 6-digit Pincode -> Reverse-fill Area, City, Taluka, District, State
  const handlePincodeChange = async (rawVal: string) => {
    const pin =
      selectedCountryIso === "IN"
        ? rawVal.replace(/\D/g, "").slice(0, 6)
        : rawVal.slice(0, 12);

    setForm((prev: any) => ({
      ...prev,
      addresses: {
        ...prev.addresses,
        current: { ...prev.addresses.current, pincode: pin },
      },
    }));

    if (selectedCountryIso === "IN" && pin.length === 6) {
      setPincodeLoading(true);
      try {
        const res = await fetch(`/api/locations?mode=pincode&pincode=${pin}`);
        const data = await res.json();
        const areas: ApiAreaOption[] = Array.isArray(data?.areas)
          ? data.areas
          : [];
        if (areas.length > 0) {
          setApiAreas(areas);
          const first = areas[0];
          setForm((prev: any) => ({
            ...prev,
            addresses: {
              ...prev.addresses,
              current: {
                ...prev.addresses.current,
                pincode: pin,
                country: first.country || "India",
                state: first.state || prev.addresses.current.state,
                district: first.district || prev.addresses.current.district,
                cityVillage:
                  prev.addresses.current.cityVillage || first.district,
                cityArea: prev.addresses.current.cityArea || first.name,
                taluka: first.taluka || prev.addresses.current.taluka,
              },
            },
          }));
        }
      } catch {
        // Allow manual entry
      } finally {
        setPincodeLoading(false);
      }
    }
  };

  // Auto-populate Sant Nirdeshak, Nirdeshak, Mandir when Kshetra changes (remains editable)
  const handleKshetraSelect = (
    kshetraId: string,
    target: "current" | "talim" | "submitted"
  ) => {
    const kObj = (masters.KSHETRA || []).find((k) => k._id === kshetraId);
    const meta = kObj?.metadata || {};

    setForm((prev: any) => {
      if (target === "current") {
        return {
          ...prev,
          addresses: {
            ...prev.addresses,
            current: {
              ...prev.addresses.current,
              kshetra: kshetraId,
              santNirdeshak:
                meta.santNirdeshak || prev.addresses.current.santNirdeshak,
              nirdeshak: meta.nirdeshak || prev.addresses.current.nirdeshak,
              mandir: meta.mandir || prev.addresses.current.mandir,
            },
          },
        };
      }
      if (target === "talim") {
        return {
          ...prev,
          addresses: {
            ...prev.addresses,
            talimKshetra: kshetraId,
            talimSantNirdeshak:
              meta.santNirdeshak || prev.addresses.talimSantNirdeshak,
            talimNirdeshak: meta.nirdeshak || prev.addresses.talimNirdeshak,
            talimMandir: meta.mandir || prev.addresses.talimMandir,
          },
        };
      }
      return {
        ...prev,
        addresses: {
          ...prev.addresses,
          submittedFromKshetra: kshetraId,
          submittedSantNirdeshak:
            meta.santNirdeshak || prev.addresses.submittedSantNirdeshak,
          submittedNirdeshak:
            meta.nirdeshak || prev.addresses.submittedNirdeshak,
          submittedMandir: meta.mandir || prev.addresses.submittedMandir,
        },
      };
    });
  };

  // Lookup Inspired-By YTK Sevak
  const handleLookupSevak = async () => {
    if (!lookupQuery.trim() || lookupLoading) return;
    setLookupLoading(true);
    try {
      const res = await fetch(
        `/api/sevaks/lookup?q=${encodeURIComponent(lookupQuery.trim())}`
      );
      const data = await res.json();
      if (data && data.ytkId) {
        setForm((prev: any) => ({
          ...prev,
          inspiredBy: {
            ...prev.inspiredBy,
            ytkSevak: { ...prev.inspiredBy.ytkSevak, ...data },
          },
        }));
        toast.success(`Found Sevak ${data.ytkId}`);
      } else {
        toast.info(
          "No existing Sevak found with that YTK ID or Mobile Number."
        );
      }
    } catch {
      toast.error("Failed to look up Sevak details.");
    } finally {
      setLookupLoading(false);
    }
  };

  // Dependent Degree -> Specialization fetch from Free API + Preset Specializations
  const handleDegreeSelect = async (idx: number, degreeName: string) => {
    const updated = form.educations.map((item: any, i: number) =>
      i === idx ? { ...item, degree: degreeName, specialization: "" } : item
    );
    setForm((prev: any) => ({ ...prev, educations: updated }));

    if (!degreeName) return;

    const presets = DEFAULT_SPECIALIZATIONS[degreeName] || [];
    setApiSpecializations((prev) =>
      prev[degreeName] ? prev : { ...prev, [degreeName]: presets }
    );

    try {
      const cleanQuery = degreeName.replace(/\(.*?\)/g, "").trim();
      const words = await fetch(
        `https://api.datamuse.com/words?ml=${encodeURIComponent(cleanQuery)}&topics=science,engineering,business,technology,arts&max=30`
      ).then((r) => r.json());

      if (Array.isArray(words)) {
        const fetched = words.map((w: any) =>
          String(w.word || "")
            .split(" ")
            .map((p) => (p ? p[0].toUpperCase() + p.slice(1) : ""))
            .join(" ")
        );
        setApiSpecializations((prev) => ({
          ...prev,
          [degreeName]: Array.from(new Set([...presets, ...fetched])),
        }));
      }
    } catch {
      // Keep presets on network error
    }
  };

  // Bapa Multi-Select Toggle
  const toggleBapaInteraction = (type: string) => {
    const current = form.inspiredBy.bapa.interactions || [];
    const exists = current.find((i: any) => i.type === type);
    const next = exists
      ? current.filter((i: any) => i.type !== type)
      : [...current, { type, fileUrl: "", note: "" }];

    setForm({
      ...form,
      inspiredBy: {
        ...form.inspiredBy,
        bapa: { ...form.inspiredBy.bapa, interactions: next },
      },
    });
  };

  const handleStatusChange = (newStatus: string) => {
    setForm((prev: any) => ({ ...prev, status: newStatus }));
  };

  const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  // Validate a single step and return field-keyed errors
  const getStepErrors = (targetStep: number): Record<string, string> => {
    const stepErrors: Record<string, string> = {};

    if (targetStep === 0) {
      const p = form.personal;
      const rollStr = String(form.rollNumber || "").trim();
      const rollNum = Number(rollStr);

      if (!(isEditMode ? form.talimBatch : activeBatchCode || form.talimBatch)) {
        stepErrors["talimBatch"] =
          "Please select or create a Talim Batch from the top-right dropdown";
      }
      if (!isPublicMode) {
        if (!rollStr) {
          stepErrors["rollNumber"] = "Roll Number is required";
        } else if (!Number.isInteger(rollNum) || rollNum < 1) {
          stepErrors["rollNumber"] = "Roll Number must be a positive whole number";
        }
      }
      if (!p.firstName.trim()) {
        stepErrors["personal.firstName"] = "First Name is required";
      }
      if (!p.middleName.trim()) {
        stepErrors["personal.middleName"] = "Middle Name is required";
      }
      if (!p.lastName.trim()) {
        stepErrors["personal.lastName"] = "Last Name is required";
      }
      if (!p.birthDate) {
        stepErrors["personal.birthDate"] = "Birth Date is required";
      }
      if (p.height !== "" && p.height !== null && p.height !== undefined) {
        const h = Number(p.height);
        if (isNaN(h) || h <= 0 || h >= 10) {
          stepErrors["personal.height"] = "Enter a valid height in ft (e.g. 5.8)";
        }
      }
      if (
        form.addresses.current.country === "India" &&
        form.addresses.current.pincode &&
        !/^\d{6}$/.test(form.addresses.current.pincode)
      ) {
        stepErrors["addresses.current.pincode"] = "PIN code must be 6 digits";
      }
      if (!form.addresses.talimKshetra) {
        stepErrors["addresses.talimKshetra"] = "Talim Kshetra is required";
      }
      if (!form.addresses.submittedFromKshetra) {
        stepErrors["addresses.submittedFromKshetra"] =
          "Form Submitted from (Kshetra) is required";
      }
      if (form.referee.mobileNo) {
        const refDigits = COUNTRY_RULES[form.referee.countryCode]?.digits || 10;
        if (form.referee.mobileNo.length !== refDigits) {
          stepErrors["referee.mobileNo"] = `Must be ${refDigits} digits for ${form.referee.countryCode}`;
        }
      }
    }

    if (targetStep === 1) {
      form.educations.forEach((edu: any, idx: number) => {
        if (!String(edu.degree || "").trim()) {
          stepErrors[`educations.${idx}`] = `Education #${
            idx + 1
          }: Select a Degree or click Remove`;
        }
      });
      form.employments.forEach((emp: any, idx: number) => {
        if (
          !String(emp.companyName || "").trim() &&
          !String(emp.jobRole || "").trim()
        ) {
          stepErrors[`employments.${idx}`] = `Experience #${
            idx + 1
          }: Enter Company / Job Role or click Remove`;
        }
      });
    }

    if (targetStep === 2) {
      form.familyMembers.forEach((fam: any, idx: number) => {
        if (!String(fam.relationship || "").trim()) {
          stepErrors[`familyMembers.${idx}`] = `Family Member #${
            idx + 1
          }: Select Relationship or click Remove`;
        } else if (!String(fam.name || "").trim()) {
          stepErrors[`familyMembers.${idx}`] = `Family Member #${
            idx + 1
          }: Enter Full Name or click Remove`;
        }
        if (fam.mobileNo) {
          const digits = COUNTRY_RULES[fam.countryCode]?.digits || 10;
          if (fam.mobileNo.length !== digits) {
            stepErrors[`familyMembers.${idx}.mobileNo`] = `Must be ${digits} digits for ${fam.countryCode}`;
          }
        }
        if (fam.email && !EMAIL_REGEX.test(fam.email.trim())) {
          stepErrors[`familyMembers.${idx}.email`] = "Enter a valid email address";
        }
      });
    }

    if (targetStep === 3) {
      const c1 = form.contact.primary;
      const expected1 = COUNTRY_RULES[c1.countryCode]?.digits || 10;
      if (!c1.mobileNo) {
        stepErrors["contact.primary.mobileNo"] = "Primary mobile number is required";
      } else if (c1.mobileNo.length !== expected1) {
        stepErrors["contact.primary.mobileNo"] = `Must be ${expected1} digits for ${c1.countryCode}`;
      }
      if (c1.email && !EMAIL_REGEX.test(c1.email.trim())) {
        stepErrors["contact.primary.email"] = "Enter a valid email address";
      }

      const c2 = form.contact.secondary;
      const expected2 = COUNTRY_RULES[c2.countryCode]?.digits || 10;
      if (c2.mobileNo && c2.mobileNo.length !== expected2) {
        stepErrors["contact.secondary.mobileNo"] = `Must be ${expected2} digits for ${c2.countryCode}`;
      }
      if (c2.email && !EMAIL_REGEX.test(c2.email.trim())) {
        stepErrors["contact.secondary.email"] = "Enter a valid email address";
      }
    }

    if (targetStep === 4) {
      if (form.satsang.hasChhatralaya) {
        if (form.satsang.chhatralayas.length === 0) {
          stepErrors["satsang.chhatralayas.0"] =
            "Add at least one Chhatralaya entry or select No";
        } else {
          form.satsang.chhatralayas.forEach((ch: any, idx: number) => {
            if (!String(ch.name || "").trim()) {
              stepErrors[`satsang.chhatralayas.${idx}`] = `Chhatralaya #${
                idx + 1
              }: Select Chhatralaya Name or click Remove`;
            }
          });
        }
      }

      if (form.satsang.hasVidyamandir) {
        if (form.satsang.vidyamandirs.length === 0) {
          stepErrors["satsang.vidyamandirs.0"] =
            "Add at least one Vidyamandir entry or select No";
        } else {
          form.satsang.vidyamandirs.forEach((vm: any, idx: number) => {
            if (!String(vm.name || "").trim()) {
              stepErrors[`satsang.vidyamandirs.${idx}`] = `Vidyamandir #${
                idx + 1
              }: Select Vidyamandir Name or click Remove`;
            }
          });
        }
      }

      form.satsang.registeredKaryakar.forEach((rk: any, idx: number) => {
        if (
          !String(rk.activity || "").trim() &&
          !String(rk.designation || "").trim() &&
          !String(rk.details || "").trim()
        ) {
          stepErrors[`satsang.registeredKaryakar.${idx}`] = `Karyakar Seva #${
            idx + 1
          }: Fill Activity / Designation or click Remove`;
        }
      });

      form.satsang.utsavSeva.forEach((ut: any, idx: number) => {
        if (
          !String(ut.utsavName || "").trim() &&
          !String(ut.department || "").trim()
        ) {
          stepErrors[`satsang.utsavSeva.${idx}`] = `Utsav Seva #${
            idx + 1
          }: Enter Utsav Name / Department or click Remove`;
        } else if (
          ut.roleType === "Skilled" &&
          !String(ut.skillDetails || "").trim()
        ) {
          stepErrors[`satsang.utsavSeva.${idx}.skillDetails`] =
            "Skill Details is required when role is Skilled";
        }
      });
    }

    if (targetStep === 5) {
      form.other.talents.forEach((tal: any, idx: number) => {
        if (!String(tal.talent || "").trim()) {
          stepErrors[`other.talents.${idx}`] = `Talent #${
            idx + 1
          }: Enter Talent or click Remove`;
        }
      });
      form.other.achievements.forEach((ach: any, idx: number) => {
        if (
          !String(ach.category || "").trim() &&
          !String(ach.otherAchievement || "").trim()
        ) {
          stepErrors[`other.achievements.${idx}`] = `Achievement #${
            idx + 1
          }: Select Category / Achievement or click Remove`;
        }
      });
      form.other.languageProficiency.forEach((lang: any, idx: number) => {
        if (!String(lang.language || "").trim()) {
          stepErrors[`other.languageProficiency.${idx}`] = `Language #${
            idx + 1
          }: Select Language or click Remove`;
        }
      });
    }

    return stepErrors;
  };

  const focusField = (fieldKey: string) => {
    setTimeout(() => {
      const wrapper = document.querySelector<HTMLElement>(
        `[data-field="${fieldKey}"]`
      );
      if (!wrapper) return;
      wrapper.scrollIntoView({ behavior: "smooth", block: "center" });
      const focusable = wrapper.querySelector<HTMLElement>(
        "input, select, textarea, button"
      );
      focusable?.focus({ preventScroll: true });
    }, 60);
  };

  const showValidationFailure = (
    stepIdx: number,
    stepErrs: Record<string, string>
  ) => {
    setStep(stepIdx);
    setErrors(stepErrs);
    const entries = Object.entries(stepErrs);
    const preview = entries
      .slice(0, 3)
      .map(([, msg]) => msg)
      .join(" • ");
    const suffix =
      entries.length > 3 ? ` (+${entries.length - 3} more)` : "";
    toast.error(`${preview}${suffix}`, { duration: 4000 });
    if (entries[0]?.[0]) {
      focusField(entries[0][0]);
    }
  };

  const validateAllSteps = (): boolean => {
    for (let s = 0; s < STEPS.length; s++) {
      const stepErrs = getStepErrors(s);
      if (Object.keys(stepErrs).length > 0) {
        showValidationFailure(s, stepErrs);
        return false;
      }
    }
    setErrors({});
    return true;
  };

  const handleNextStep = () => {
    const stepErrs = getStepErrors(step);
    if (Object.keys(stepErrs).length > 0) {
      showValidationFailure(step, stepErrs);
      return;
    }
    setErrors({});
    setStep((prev) => Math.min(STEPS.length - 1, prev + 1));
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleStepTabClick = (idx: number) => {
    if (isEditMode) {
      setStep(idx);
      return;
    }
    if (idx <= step) {
      setStep(idx);
      return;
    }
    for (let s = step; s < idx; s++) {
      const stepErrs = getStepErrors(s);
      if (Object.keys(stepErrs).length > 0) {
        showValidationFailure(s, stepErrs);
        return;
      }
    }
    setErrors({});
    setStep(idx);
  };

  const requestEditSave = () => {
    if (!hasChanges || submitting) return;
    if (!validateAllSteps()) return;
    setShowEditConfirm(true);
  };

  // Deferred Cloudinary Upload Helper (runs only on final form submit)
  const uploadSingleFile = async (
    fileOrUrl: File | string | null,
    folder: string
  ): Promise<string> => {
    if (!fileOrUrl) return "";
    if (typeof fileOrUrl === "string") return fileOrUrl;
    return uploadMediaFile({
      file: fileOrUrl,
      folder,
      publicToken,
    });
  };

  const handleFinalSubmit = async () => {
    if (!isEditMode && !validateAllSteps()) return;
    setSubmitting(true);
    try {
      const hasQueuedFiles =
        form.personal.sevakPhotoUrl instanceof File ||
        form.personal.latestPhotoUrl instanceof File ||
        (form.inspiredBy.bapa.interactions || []).some(
          (i: any) => i.fileUrl instanceof File
        );

      if (hasQueuedFiles) {
        setSubmitStatus("Uploading photos & documents...");
      }

      const [sevakPhotoUrl, latestPhotoUrl, uploadedInteractions] =
        await Promise.all([
          uploadSingleFile(form.personal.sevakPhotoUrl, "ytk/sevak_photos"),
          uploadSingleFile(form.personal.latestPhotoUrl, "ytk/latest_photos"),
          Promise.all(
            (form.inspiredBy.bapa.interactions || []).map(async (inter: any) => ({
              ...inter,
              fileUrl: await uploadSingleFile(
                inter.fileUrl,
                "ytk/bapa_interactions"
              ),
            }))
          ),
        ]);

      setSubmitStatus("Saving Sevak record...");

      const effectiveBatch = isEditMode
        ? form.talimBatch
        : activeBatchCode || form.talimBatch;
      if (!effectiveBatch) {
        toast.error("Please create or select a Talim Batch from the top-right dropdown.");
        setSubmitting(false);
        return;
      }

      const rawHeight = String(form.personal.height || "").trim();
      const parsedHeight = rawHeight !== "" ? parseFloat(rawHeight) : NaN;
      const payload = {
        ...form,
        talimBatch: effectiveBatch,
        rollNumber: isPublicMode ? undefined : Number(form.rollNumber),
        personal: {
          ...form.personal,
          sevakPhotoUrl,
          latestPhotoUrl,
          height: Number.isFinite(parsedHeight)
            ? parsedHeight
            : isEditMode
            ? null
            : undefined,
          hasGoggles: Boolean(form.personal.hasGoggles),
        },
        inspiredBy: {
          ...form.inspiredBy,
          bapa: {
            ...form.inspiredBy.bapa,
            interactions: uploadedInteractions,
          },
        },
        satsang: {
          ...form.satsang,
          chhatralayas: form.satsang.hasChhatralaya ? form.satsang.chhatralayas : [],
          vidyamandirs: form.satsang.hasVidyamandir ? form.satsang.vidyamandirs : [],
        },
      };

      const url = isPublicMode && publicToken
        ? `/api/public/register/${encodeURIComponent(publicToken)}`
        : isEditMode
        ? `/api/sevaks/${savedSevakId}`
        : "/api/sevaks";
      const method = isEditMode && !isPublicMode ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const rawText = await res.text();
      let saved: any = null;
      try {
        saved = rawText ? JSON.parse(rawText) : null;
      } catch {
        throw new Error(
          res.ok
            ? "Unexpected response from server while saving Sevak."
            : `Registration failed (HTTP ${res.status}). Please retry.`
        );
      }

      if (!res.ok || !saved?._id) {
        toast.error(saved?.error || "Failed to save Sevak record.");
        return;
      }

      if (isPublicMode && onPublicSuccess) {
        toast.success(
          `Registration submitted! YTK ID: ${saved.ytkId} (Roll #${saved.rollNumber})`,
          { duration: 4000 }
        );
        onPublicSuccess({
          ytkId: String(saved.ytkId || ""),
          rollNumber: Number(saved.rollNumber || 0),
          talimBatch: String(saved.talimBatch || effectiveBatch),
          fullName: String(saved.fullName || ""),
        });
        return;
      }

      if (isEditMode) {
        const nextForm = normalizeFormData(
          saved,
          saved.talimBatch || form.talimBatch
        );
        setForm(nextForm);
        setInitialSnapshot(serializeFormForCompare(nextForm));
        toast.success("Sevak profile updated successfully!", { duration: 2500 });
        router.refresh();
        return;
      }

      toast.success(
        `Sevak (Roll #${saved.rollNumber || form.rollNumber}) registered successfully!`,
        { duration: 2500 }
      );

      // Reset form back to blank fields on Stage 1 for next registration
      const defaultBatch =
        lockedBatch || selectedBatch || batches[0]?.code || batchOptions[0] || "";
      const needsLocationReset =
        selectedCountryIso !== "IN" ||
        form.addresses.current.state !== "Gujarat";

      setForm(createInitialFormState(defaultBatch));
      setStep(0);
      setSavedSevakId(null);
      setLookupQuery("");
      setApiAreas([]);
      setSelectedCountryIso("IN");
      setErrors({});
      setFormResetKey((k) => k + 1);

      if (needsLocationReset) {
        fetch("/api/locations?mode=states&countryIso=IN")
          .then((r) => r.json())
          .then((data) => {
            if (Array.isArray(data?.states)) setApiStates(data.states);
          })
          .catch(() => {});
        fetch("/api/locations?mode=cities&countryIso=IN&stateIso=GJ")
          .then((r) => r.json())
          .then((data) => {
            if (Array.isArray(data?.cities)) setApiCities(data.cities);
          })
          .catch(() => {});
      }

      router.refresh();
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    } catch (err: any) {
      toast.error(
        err?.message || "Error uploading files or saving registration."
      );
    } finally {
      setSubmitting(false);
      setSubmitStatus("");
    }
  };

  const inputClass = (fieldKey: string, extra = "") =>
    `w-full h-10 rounded-lg border px-3 text-sm focus:outline-none focus:ring-2 transition ${
      errors[fieldKey]
        ? "border-rose-500 ring-2 ring-rose-500/20 focus:border-rose-600 focus:ring-rose-500/20"
        : "border-slate-300 focus:border-blue-600 focus:ring-blue-600/20"
    } ${extra}`;

  return (
    <div key={formResetKey} className="space-y-6">
      {/* Top Page Title */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {isEditMode && (
            <button
              type="button"
              onClick={() => router.push("/sevaks")}
              title="Back to Sevak Directory"
              className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 transition cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 text-slate-600" />
            </button>
          )}
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl font-bold text-slate-900">
                {isEditMode
                  ? "Edit Sevak Profile"
                  : isPublicMode
                  ? "Sevak Self-Registration"
                  : "New registration"}
              </h1>
              {isEditMode && initialData?.ytkId && (
                <span className="rounded-lg bg-blue-50 px-2.5 py-0.5 text-xs font-mono font-bold text-blue-700">
                  {initialData.ytkId}
                </span>
              )}
              {(isEditMode ? form.talimBatch : activeBatchCode) && (
                <span className="rounded-lg bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                  Batch {isEditMode ? form.talimBatch : activeBatchCode}
                </span>
              )}
            </div>
            {isEditMode && (
              <p className="text-xs text-slate-500">
                Edit any section or photo below and save changes.
              </p>
            )}
          </div>
        </div>

        {isEditMode && (
          <button
            type="button"
            disabled={!hasChanges || submitting}
            onClick={requestEditSave}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            {submitting ? submitStatus || "Saving..." : "Save Changes"}
          </button>
        )}
      </div>

      {/* Clean Numbered Stepper with Line Progress */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
          {STEPS.map((label, idx) => {
            const isCompleted = idx < step;
            const isCurrent = idx === step;
            return (
              <button
                key={label}
                type="button"
                onClick={() => handleStepTabClick(idx)}
                className="flex flex-col gap-2 text-left group cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold transition ${
                      isCompleted
                        ? "bg-emerald-600 text-white"
                        : isCurrent
                        ? "bg-blue-600 text-white"
                        : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {isCompleted ? <Check className="w-3.5 h-3.5" /> : idx + 1}
                  </span>
                  <span
                    className={`text-xs font-medium truncate ${
                      isCurrent
                        ? "text-blue-700 font-semibold"
                        : isCompleted
                        ? "text-slate-800"
                        : "text-slate-400"
                    }`}
                  >
                    {label.replace(/^\d+\.\s*/, "")}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      isCompleted
                        ? "w-full bg-emerald-500"
                        : isCurrent
                        ? "w-1/2 bg-blue-600"
                        : "w-0"
                    }`}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* STEP 1: PERSONAL INFORMATION */}
      {step === 0 && (
        <div className="space-y-6">
          <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-5">
            <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">
              Personal Details & Photos
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              {/* Roll Number */}
              <div data-field="rollNumber" className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700">
                  Roll Number {!isPublicMode && <span className="text-rose-500">*</span>}
                  {isPublicMode ? (
                    <span className="ml-1.5 text-[10px] font-semibold text-blue-600">
                      (Auto-assigned)
                    </span>
                  ) : nextSuggestedRoll && !isEditMode ? (
                    <span className="ml-1.5 text-[10px] font-medium text-slate-500">
                      (Next: #{nextSuggestedRoll})
                    </span>
                  ) : null}
                </label>
                <input
                  type="number"
                  min={1}
                  required={!isPublicMode}
                  readOnly={isPublicMode}
                  placeholder={isPublicMode ? "Auto-assigned" : "e.g. 101"}
                  value={form.rollNumber}
                  onChange={(e) => {
                    if (isPublicMode) return;
                    clearError("rollNumber");
                    setForm({ ...form, rollNumber: e.target.value });
                  }}
                  className={inputClass(
                    "rollNumber",
                    isPublicMode ? "bg-slate-50 text-slate-500 cursor-not-allowed" : ""
                  )}
                />
                {errors["rollNumber"] && (
                  <p className="text-[11px] font-medium text-rose-600">
                    {errors["rollNumber"]}
                  </p>
                )}
              </div>

              <div data-field="personal.firstName" className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700">
                  First Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={form.personal.firstName}
                  onChange={(e) => {
                    clearError("personal.firstName");
                    setForm({
                      ...form,
                      personal: {
                        ...form.personal,
                        firstName: sanitizeName(e.target.value),
                      },
                    });
                  }}
                  className={inputClass("personal.firstName")}
                />
                {errors["personal.firstName"] && (
                  <p className="text-[11px] font-medium text-rose-600">
                    {errors["personal.firstName"]}
                  </p>
                )}
              </div>
              <div data-field="personal.middleName" className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700">
                  Middle Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={form.personal.middleName}
                  onChange={(e) => {
                    clearError("personal.middleName");
                    setForm({
                      ...form,
                      personal: {
                        ...form.personal,
                        middleName: sanitizeName(e.target.value),
                      },
                    });
                  }}
                  className={inputClass("personal.middleName")}
                />
                {errors["personal.middleName"] && (
                  <p className="text-[11px] font-medium text-rose-600">
                    {errors["personal.middleName"]}
                  </p>
                )}
              </div>
              <div data-field="personal.lastName" className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700">
                  Last Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={form.personal.lastName}
                  onChange={(e) => {
                    clearError("personal.lastName");
                    setForm({
                      ...form,
                      personal: {
                        ...form.personal,
                        lastName: sanitizeName(e.target.value),
                      },
                    });
                  }}
                  className={inputClass("personal.lastName")}
                />
                {errors["personal.lastName"] && (
                  <p className="text-[11px] font-medium text-rose-600">
                    {errors["personal.lastName"]}
                  </p>
                )}
              </div>

              {/* Simplified 3-Dropdown DOB Picker (Day / Month / Year) */}
              <FastDobPicker
                label="Birth Date"
                required
                dataField="personal.birthDate"
                error={errors["personal.birthDate"]}
                value={form.personal.birthDate}
                onChange={(iso) => {
                  clearError("personal.birthDate");
                  setForm({
                    ...form,
                    personal: { ...form.personal, birthDate: iso },
                  });
                }}
              />

              <SmartDropdown
                allowCreate={!isPublicMode}
                label="Caste"
                category="CASTE"
                options={masters.CASTE || []}
                value={form.personal.caste}
                onChange={(val) =>
                  setForm({
                    ...form,
                    personal: { ...form.personal, caste: val },
                  })
                }
                onOptionAdded={(item) => appendMaster("CASTE", item)}
              />
              <SmartDropdown
                allowCreate={!isPublicMode}
                label="Category"
                category="CATEGORY"
                options={masters.CATEGORY || []}
                value={form.personal.category}
                onChange={(val) =>
                  setForm({
                    ...form,
                    personal: { ...form.personal, category: val },
                  })
                }
                onOptionAdded={(item) => appendMaster("CATEGORY", item)}
              />
              <SmartDropdown
                allowCreate={!isPublicMode}
                label="Blood Group"
                category="BLOOD_GROUP"
                options={masters.BLOOD_GROUP || []}
                value={form.personal.bloodGroup}
                onChange={(val) =>
                  setForm({
                    ...form,
                    personal: { ...form.personal, bloodGroup: val },
                  })
                }
                onOptionAdded={(item) => appendMaster("BLOOD_GROUP", item)}
              />
              <SearchableOptionSelect
                label="Gender"
                placeholder="Select Gender"
                options={["Male", "Female"]}
                value={form.personal.gender}
                masterCategory="GENDER"
                masterOptions={masters.GENDER || []}
                allowMasterCreate={!isPublicMode}
                onMasterAdded={(item) => appendMaster("GENDER", item)}
                onChange={(val) =>
                  setForm({
                    ...form,
                    personal: { ...form.personal, gender: val },
                  })
                }
              />
              <SearchableOptionSelect
                label="Marital Status"
                placeholder="Select Marital Status"
                options={["SINGLE", "MARRIED"]}
                value={form.personal.maritalStatus}
                masterCategory="MARITAL_STATUS"
                masterOptions={masters.MARITAL_STATUS || []}
                allowMasterCreate={!isPublicMode}
                onMasterAdded={(item) => appendMaster("MARITAL_STATUS", item)}
                onChange={(val) =>
                  setForm({
                    ...form,
                    personal: { ...form.personal, maritalStatus: val },
                  })
                }
              />
              <div data-field="personal.height" className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700">
                  Height (ft, e.g., 5.8)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  maxLength={5}
                  value={form.personal.height}
                  onChange={(e) => {
                    clearError("personal.height");
                    const prevVal = String(form.personal.height || "");
                    let raw = e.target.value.replace(/[^0-9.]/g, "");
                    const firstDot = raw.indexOf(".");
                    if (firstDot !== -1) {
                      raw =
                        raw.slice(0, firstDot + 1) +
                        raw.slice(firstDot + 1).replace(/\./g, "").slice(0, 2);
                    }
                    const isTypingForward = e.target.value.length > prevVal.length;
                    if (isTypingForward && /^[1-9]$/.test(raw) && !prevVal.includes(".")) {
                      raw = `${raw}.`;
                    }
                    setForm({
                      ...form,
                      personal: { ...form.personal, height: raw },
                    });
                  }}
                  placeholder="5.8"
                  className={inputClass("personal.height")}
                />
                {errors["personal.height"] && (
                  <p className="text-[11px] font-medium text-rose-600">
                    {errors["personal.height"]}
                  </p>
                )}
              </div>

              {/* Goggles / Vision Checkbox */}
              <div className="space-y-1.5 flex flex-col justify-end">
                <label className="inline-flex items-center gap-2.5 h-10 rounded-lg border border-slate-300 bg-slate-50/70 px-3.5 text-xs font-medium text-slate-800 cursor-pointer hover:bg-slate-100/80 transition">
                  <input
                    type="checkbox"
                    checked={Boolean(form.personal.hasGoggles)}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        personal: {
                          ...form.personal,
                          hasGoggles: e.target.checked,
                        },
                      })
                    }
                    className="h-4 w-4 rounded border-slate-300 text-blue-600 cursor-pointer"
                  />
                  <span>Goggles / Vision</span>
                </label>
              </div>
            </div>

            {/* Dual Photo Uploads */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              <FileUploader
                label="Sevak Photo"
                accept="image/*"
                folder="ytk/sevak_photos"
                value={form.personal.sevakPhotoUrl}
                onChange={(fileOrUrl) =>
                  setForm({
                    ...form,
                    personal: { ...form.personal, sevakPhotoUrl: fileOrUrl },
                  })
                }
              />
              <FileUploader
                label="Latest Photo"
                accept="image/*"
                folder="ytk/latest_photos"
                value={form.personal.latestPhotoUrl}
                onChange={(fileOrUrl) =>
                  setForm({
                    ...form,
                    personal: { ...form.personal, latestPhotoUrl: fileOrUrl },
                  })
                }
              />
            </div>
          </div>

          {/* Current Address & Country -> State -> City -> Area -> Pincode Dependency Cycle */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-5">
            <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">
              Address & Kshetra Mapping
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              {/* English Current Address */}
              <div className="md:col-span-4 space-y-1.5">
                <label className="block text-xs font-medium text-slate-700">
                  Current Address
                </label>
                <input
                  type="text"
                  placeholder="House / Street / Landmark in English"
                  value={form.addresses.current.address}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      addresses: {
                        ...form.addresses,
                        current: {
                          ...form.addresses.current,
                          address: e.target.value,
                        },
                      },
                    })
                  }
                  className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>

              {/* 1. Country (Defaults to India) */}
              <SearchableOptionSelect
                label="Country"
                placeholder="Select Country"
                options={apiCountries.map((c) => c.name)}
                value={form.addresses.current.country}
                loading={countriesLoading}
                masterCategory="COUNTRY"
                masterOptions={masters.COUNTRY || []}
                allowMasterCreate={!isPublicMode}
                onMasterAdded={(item) => appendMaster("COUNTRY", item)}
                onChange={handleApiCountrySelect}
              />

              {/* 2. State (Defaults to Gujarat) */}
              <SearchableOptionSelect
                label="State"
                placeholder={
                  form.addresses.current.country
                    ? "Select State"
                    : "Select Country first"
                }
                options={apiStates.map((s) => s.name)}
                value={form.addresses.current.state}
                loading={statesLoading}
                disabled={!form.addresses.current.country}
                masterCategory="STATE"
                masterOptions={masters.STATE || []}
                allowMasterCreate={!isPublicMode}
                onMasterAdded={(item) => appendMaster("STATE", item)}
                onChange={handleApiStateSelect}
              />

              {/* 3. City / Town dependent on State */}
              <SearchableOptionSelect
                label="City / Village"
                placeholder={
                  form.addresses.current.state
                    ? "Select City / Town"
                    : "Select State first"
                }
                options={apiCities}
                value={form.addresses.current.cityVillage}
                loading={citiesLoading}
                disabled={!form.addresses.current.state}
                masterCategory="CITY_VILLAGE"
                masterOptions={masters.CITY_VILLAGE || []}
                allowMasterCreate={!isPublicMode}
                onMasterAdded={(item) => appendMaster("CITY_VILLAGE", item)}
                onChange={handleApiCitySelect}
              />

              {/* 4. City Area / Village dependent on City */}
              <SearchableOptionSelect
                label="City Area / Village"
                placeholder={
                  form.addresses.current.cityVillage
                    ? apiAreas.length > 0
                      ? `Select Area (${apiAreas.length} found)`
                      : "Type or select Area"
                    : "Select City first"
                }
                options={Array.from(new Set(apiAreas.map((a) => a.name)))}
                value={form.addresses.current.cityArea}
                loading={areasLoading}
                disabled={!form.addresses.current.cityVillage}
                masterCategory="CITY_AREA"
                masterOptions={masters.CITY_AREA || []}
                allowMasterCreate={!isPublicMode}
                onMasterAdded={(item) => appendMaster("CITY_AREA", item)}
                onChange={handleApiAreaSelect}
              />

              {/* 5. Pincode auto-filled by Area (or type 6 digits for reverse lookup) */}
              <div data-field="addresses.current.pincode" className="space-y-1.5">
                <label className="flex items-center justify-between text-xs font-medium text-slate-700">
                  <span>Pincode / Postal Code</span>
                  {pincodeLoading && (
                    <span className="text-[10px] text-blue-600 font-medium">
                      Looking up...
                    </span>
                  )}
                </label>
                <input
                  type="text"
                  maxLength={12}
                  placeholder="Auto or enter PIN"
                  value={form.addresses.current.pincode}
                  onChange={(e) => {
                    clearError("addresses.current.pincode");
                    handlePincodeChange(e.target.value);
                  }}
                  className={inputClass("addresses.current.pincode")}
                />
                {errors["addresses.current.pincode"] && (
                  <p className="text-[11px] font-medium text-rose-600">
                    {errors["addresses.current.pincode"]}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700">
                  Taluka
                </label>
                <input
                  type="text"
                  value={form.addresses.current.taluka}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      addresses: {
                        ...form.addresses,
                        current: {
                          ...form.addresses.current,
                          taluka: e.target.value,
                        },
                      },
                    })
                  }
                  className="w-full h-10 rounded-lg border border-slate-300 bg-slate-50/70 px-3 text-sm"
                />
              </div>

              <div className="space-y-1.5 md:col-span-2">
                <label className="block text-xs font-medium text-slate-700">
                  District
                </label>
                <input
                  type="text"
                  value={form.addresses.current.district}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      addresses: {
                        ...form.addresses,
                        current: {
                          ...form.addresses.current,
                          district: e.target.value,
                        },
                      },
                    })
                  }
                  className="w-full h-10 rounded-lg border border-slate-300 bg-slate-50/70 px-3 text-sm"
                />
              </div>
            </div>

            {/* Current Kshetra Group (Editable Sant Nirdeshak, Nirdeshak, Mandir) */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-2 border-t border-slate-100">
              <SmartDropdown
                allowCreate={!isPublicMode}
                label="Current Kshetra"
                category="KSHETRA"
                options={masters.KSHETRA || []}
                value={form.addresses.current.kshetra}
                onChange={(val) => handleKshetraSelect(val, "current")}
                onOptionAdded={(item) => appendMaster("KSHETRA", item)}
              />
              <SearchableOptionSelect
                label="Sant Nirdeshak"
                placeholder="Select or add Sant Nirdeshak"
                options={[]}
                value={form.addresses.current.santNirdeshak}
                masterCategory="SANT_NIRDESHAK"
                masterOptions={masters.SANT_NIRDESHAK || []}
                allowMasterCreate={!isPublicMode}
                onMasterAdded={(item) => appendMaster("SANT_NIRDESHAK", item)}
                onChange={(val) =>
                  setForm({
                    ...form,
                    addresses: {
                      ...form.addresses,
                      current: {
                        ...form.addresses.current,
                        santNirdeshak: val,
                      },
                    },
                  })
                }
              />
              <SearchableOptionSelect
                label="Nirdeshak"
                placeholder="Select or add Nirdeshak"
                options={[]}
                value={form.addresses.current.nirdeshak}
                masterCategory="NIRDESHAK"
                masterOptions={masters.NIRDESHAK || []}
                allowMasterCreate={!isPublicMode}
                onMasterAdded={(item) => appendMaster("NIRDESHAK", item)}
                onChange={(val) =>
                  setForm({
                    ...form,
                    addresses: {
                      ...form.addresses,
                      current: {
                        ...form.addresses.current,
                        nirdeshak: val,
                      },
                    },
                  })
                }
              />
              <SearchableOptionSelect
                label="Mandir"
                placeholder="Select or add Mandir"
                options={[]}
                value={form.addresses.current.mandir}
                masterCategory="MANDIR"
                masterOptions={masters.MANDIR || []}
                allowMasterCreate={!isPublicMode}
                onMasterAdded={(item) => appendMaster("MANDIR", item)}
                onChange={(val) =>
                  setForm({
                    ...form,
                    addresses: {
                      ...form.addresses,
                      current: {
                        ...form.addresses.current,
                        mandir: val,
                      },
                    },
                  })
                }
              />
            </div>

            {/* Address Clone Checkboxes */}
            <div className="flex flex-wrap gap-6 pt-2">
              <label className="inline-flex items-center gap-2 text-xs font-normal text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.addresses.isPermanentSameAsCurrent}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      addresses: {
                        ...form.addresses,
                        isPermanentSameAsCurrent: e.target.checked,
                      },
                    })
                  }
                  className="rounded border-slate-300 text-blue-600 cursor-pointer"
                />
                Is PERMANENT ADDRESS same as CURRENT ADDRESS
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-normal text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.addresses.isTalimSameAsCurrent}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      addresses: {
                        ...form.addresses,
                        isTalimSameAsCurrent: e.target.checked,
                      },
                    })
                  }
                  className="rounded border-slate-300 text-blue-600 cursor-pointer"
                />
                Is TALIM ADDRESS same as CURRENT ADDRESS
              </label>
            </div>

            {/* Talim Kshetra & Submitted From Kshetra */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-2 border-t border-slate-100">
              <SmartDropdown
                allowCreate={!isPublicMode}
                label="Talim Kshetra"
                category="KSHETRA"
                options={masters.KSHETRA || []}
                value={form.addresses.talimKshetra}
                onChange={(val) => {
                  clearError("addresses.talimKshetra");
                  handleKshetraSelect(val, "talim");
                }}
                onOptionAdded={(item) => appendMaster("KSHETRA", item)}
                required
                dataField="addresses.talimKshetra"
                error={errors["addresses.talimKshetra"]}
              />
              <SearchableOptionSelect
                label="Sant Nirdeshak"
                placeholder="Select or add Sant Nirdeshak"
                options={[]}
                value={form.addresses.talimSantNirdeshak}
                masterCategory="SANT_NIRDESHAK"
                masterOptions={masters.SANT_NIRDESHAK || []}
                allowMasterCreate={!isPublicMode}
                onMasterAdded={(item) => appendMaster("SANT_NIRDESHAK", item)}
                onChange={(val) =>
                  setForm({
                    ...form,
                    addresses: { ...form.addresses, talimSantNirdeshak: val },
                  })
                }
              />
              <SearchableOptionSelect
                label="Nirdeshak"
                placeholder="Select or add Nirdeshak"
                options={[]}
                value={form.addresses.talimNirdeshak}
                masterCategory="NIRDESHAK"
                masterOptions={masters.NIRDESHAK || []}
                allowMasterCreate={!isPublicMode}
                onMasterAdded={(item) => appendMaster("NIRDESHAK", item)}
                onChange={(val) =>
                  setForm({
                    ...form,
                    addresses: { ...form.addresses, talimNirdeshak: val },
                  })
                }
              />
              <SearchableOptionSelect
                label="Mandir"
                placeholder="Select or add Mandir"
                options={[]}
                value={form.addresses.talimMandir}
                masterCategory="MANDIR"
                masterOptions={masters.MANDIR || []}
                allowMasterCreate={!isPublicMode}
                onMasterAdded={(item) => appendMaster("MANDIR", item)}
                onChange={(val) =>
                  setForm({
                    ...form,
                    addresses: { ...form.addresses, talimMandir: val },
                  })
                }
              />

              <SmartDropdown
                allowCreate={!isPublicMode}
                label="Form Submitted from (Kshetra)"
                category="KSHETRA"
                options={masters.KSHETRA || []}
                value={form.addresses.submittedFromKshetra}
                onChange={(val) => {
                  clearError("addresses.submittedFromKshetra");
                  handleKshetraSelect(val, "submitted");
                }}
                onOptionAdded={(item) => appendMaster("KSHETRA", item)}
                required
                dataField="addresses.submittedFromKshetra"
                error={errors["addresses.submittedFromKshetra"]}
              />
              <SearchableOptionSelect
                label="Sant Nirdeshak"
                placeholder="Select or add Sant Nirdeshak"
                options={[]}
                value={form.addresses.submittedSantNirdeshak}
                masterCategory="SANT_NIRDESHAK"
                masterOptions={masters.SANT_NIRDESHAK || []}
                allowMasterCreate={!isPublicMode}
                onMasterAdded={(item) => appendMaster("SANT_NIRDESHAK", item)}
                onChange={(val) =>
                  setForm({
                    ...form,
                    addresses: { ...form.addresses, submittedSantNirdeshak: val },
                  })
                }
              />
              <SearchableOptionSelect
                label="Nirdeshak"
                placeholder="Select or add Nirdeshak"
                options={[]}
                value={form.addresses.submittedNirdeshak}
                masterCategory="NIRDESHAK"
                masterOptions={masters.NIRDESHAK || []}
                allowMasterCreate={!isPublicMode}
                onMasterAdded={(item) => appendMaster("NIRDESHAK", item)}
                onChange={(val) =>
                  setForm({
                    ...form,
                    addresses: { ...form.addresses, submittedNirdeshak: val },
                  })
                }
              />
              <SearchableOptionSelect
                label="Mandir"
                placeholder="Select or add Mandir"
                options={[]}
                value={form.addresses.submittedMandir}
                masterCategory="MANDIR"
                masterOptions={masters.MANDIR || []}
                allowMasterCreate={!isPublicMode}
                onMasterAdded={(item) => appendMaster("MANDIR", item)}
                onChange={(val) =>
                  setForm({
                    ...form,
                    addresses: { ...form.addresses, submittedMandir: val },
                  })
                }
              />
            </div>
          </div>

          {/* Satsangi Referee & Inspired By */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-5">
            <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">
              Satsangi Referee & Inspired By
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700">
                  Referee Name
                </label>
                <input
                  type="text"
                  value={form.referee.name}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      referee: {
                        ...form.referee,
                        name: sanitizeName(e.target.value),
                      },
                    })
                  }
                  className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>

              <SearchableOptionSelect
                label="Referee City / Village"
                placeholder="Select City"
                options={apiCities}
                value={form.referee.cityVillage}
                loading={citiesLoading}
                onChange={(val) =>
                  setForm({
                    ...form,
                    referee: { ...form.referee, cityVillage: val },
                  })
                }
              />

              <div className="min-w-0">
                <PhoneInput
                  label="Referee Mobile No."
                  countryCode={form.referee.countryCode}
                  mobileNo={form.referee.mobileNo}
                  dataField="referee.mobileNo"
                  error={errors["referee.mobileNo"]}
                  onCountryChange={(c) => {
                    clearError("referee.mobileNo");
                    setForm({
                      ...form,
                      referee: { ...form.referee, countryCode: c },
                    });
                  }}
                  onNumberChange={(n) => {
                    clearError("referee.mobileNo");
                    setForm({
                      ...form,
                      referee: { ...form.referee, mobileNo: n },
                    });
                  }}
                />
              </div>
            </div>

            {/* Inspired By 4 Checkboxes */}
            <div className="space-y-4 pt-3 border-t border-slate-100">
              <p className="text-xs font-semibold text-slate-700">Inspired By</p>
              <div className="flex flex-wrap gap-6">
                {[
                  { key: "ytkSevak", label: "YTK Sevak" },
                  { key: "sant", label: "Sant" },
                  { key: "bapa", label: "Bapa" },
                  { key: "yuvaSabha", label: "Yuva Sabha" },
                  { key: "other", label: "Other" },
                ].map((opt) => (
                  <label
                    key={opt.key}
                    className="inline-flex items-center gap-2 text-xs font-normal text-slate-800 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={form.inspiredBy[opt.key].selected}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          inspiredBy: {
                            ...form.inspiredBy,
                            [opt.key]: {
                              ...form.inspiredBy[opt.key],
                              selected: e.target.checked,
                            },
                          },
                        })
                      }
                      className="rounded border-slate-300 text-blue-600 cursor-pointer"
                    />
                    {opt.label}
                  </label>
                ))}
              </div>

              {/* 1. YTK Sevak Lookup (portal only; hidden for public applicants to protect directory PII) */}
              {form.inspiredBy.ytkSevak.selected && (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                  {!isPublicMode ? (
                  <div className="flex flex-wrap items-end gap-3">
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-slate-600">
                        Search By
                      </label>
                      <select
                        value={form.inspiredBy.ytkSevak.lookupMode}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            inspiredBy: {
                              ...form.inspiredBy,
                              ytkSevak: {
                                ...form.inspiredBy.ytkSevak,
                                lookupMode: e.target.value,
                              },
                            },
                          })
                        }
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs cursor-pointer"
                      >
                        <option value="YTK ID">YTK ID</option>
                        <option value="Mobile Number">Mobile Number</option>
                      </select>
                    </div>
                    <div className="flex-1 min-w-0 w-full sm:min-w-[200px] space-y-1">
                      <label className="text-[11px] font-medium text-slate-600">
                        Enter {form.inspiredBy.ytkSevak.lookupMode}
                      </label>
                      <input
                        type="text"
                        value={lookupQuery}
                        onChange={(e) => setLookupQuery(e.target.value)}
                        placeholder="e.g. YTK2026F001 or 9876543210"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={lookupLoading}
                      onClick={handleLookupSevak}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                    >
                      {lookupLoading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Search className="w-3.5 h-3.5" />
                      )}
                      {lookupLoading ? "Searching..." : "Fetch Details"}
                    </button>
                  </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <input
                        type="text"
                        placeholder="Inspiring YTK Sevak Name"
                        value={form.inspiredBy.ytkSevak.name || ""}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            inspiredBy: {
                              ...form.inspiredBy,
                              ytkSevak: { ...form.inspiredBy.ytkSevak, name: e.target.value },
                            },
                          })
                        }
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="YTK ID (Optional)"
                        value={form.inspiredBy.ytkSevak.ytkId || ""}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            inspiredBy: {
                              ...form.inspiredBy,
                              ytkSevak: { ...form.inspiredBy.ytkSevak, ytkId: e.target.value },
                            },
                          })
                        }
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="City / Village (Optional)"
                        value={form.inspiredBy.ytkSevak.city || ""}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            inspiredBy: {
                              ...form.inspiredBy,
                              ytkSevak: { ...form.inspiredBy.ytkSevak, city: e.target.value },
                            },
                          })
                        }
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                      />
                    </div>
                  )}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                    <div>
                      <span className="text-slate-400 block">YTK ID</span>
                      <span className="font-medium">
                        {form.inspiredBy.ytkSevak.ytkId || "—"}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Name</span>
                      <span className="font-medium">
                        {form.inspiredBy.ytkSevak.name || "—"}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">City</span>
                      <span className="font-medium">
                        {form.inspiredBy.ytkSevak.city || "—"}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Mobile Number</span>
                      <span className="font-medium">
                        {form.inspiredBy.ytkSevak.mobileNo || "—"}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* 2. Sant */}
              {form.inspiredBy.sant.selected && (
                <div className="max-w-md">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Sant Name
                  </label>
                  <input
                    type="text"
                    value={form.inspiredBy.sant.santName}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        inspiredBy: {
                          ...form.inspiredBy,
                          sant: { selected: true, santName: e.target.value },
                        },
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              )}

              {/* 3. Bapa Multi-Select */}
              {form.inspiredBy.bapa.selected && (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex flex-wrap gap-4">
                    {["In-Person", "Patra", "Voice Note", "Other"].map(
                      (bType) => {
                        const active =
                          form.inspiredBy.bapa.interactions.some(
                            (i: any) => i.type === bType
                          );
                        return (
                          <label
                            key={bType}
                            className="inline-flex items-center gap-2 text-xs font-normal cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={active}
                              onChange={() => toggleBapaInteraction(bType)}
                              className="rounded border-slate-300 text-blue-600 cursor-pointer"
                            />
                            {bType}
                          </label>
                        );
                      }
                    )}
                  </div>

                  {form.inspiredBy.bapa.interactions.map(
                    (inter: any, idx: number) => (
                      <div
                        key={inter.type}
                        className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-200"
                      >
                        <FileUploader
                          label={`${inter.type} - ${
                            inter.type === "Voice Note"
                              ? "Voice Note / Audio"
                              : "Document"
                          } Upload`}
                          accept={
                            inter.type === "Voice Note"
                              ? "audio/*"
                              : ".pdf,image/*"
                          }
                          folder="ytk/bapa_interactions"
                          value={inter.fileUrl}
                          onChange={(fileOrUrl) => {
                            const next = [
                              ...form.inspiredBy.bapa.interactions,
                            ];
                            next[idx].fileUrl = fileOrUrl;
                            setForm({
                              ...form,
                              inspiredBy: {
                                ...form.inspiredBy,
                                bapa: {
                                  ...form.inspiredBy.bapa,
                                  interactions: next,
                                },
                              },
                            });
                          }}
                        />
                        {inter.type === "Other" && (
                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1">
                              Other Note
                            </label>
                            <textarea
                              rows={2}
                              value={inter.note}
                              onChange={(e) => {
                                const next = [
                                  ...form.inspiredBy.bapa.interactions,
                                ];
                                next[idx].note = e.target.value;
                                setForm({
                                  ...form,
                                  inspiredBy: {
                                    ...form.inspiredBy,
                                    bapa: {
                                      ...form.inspiredBy.bapa,
                                      interactions: next,
                                    },
                                  },
                                });
                              }}
                              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                            />
                          </div>
                        )}
                      </div>
                    )
                  )}
                </div>
              )}

              {/* 4. Yuva Sabha */}
              {form.inspiredBy.yuvaSabha.selected && (
                <div className="max-w-lg">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Yuva Sabha Note (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={form.inspiredBy.yuvaSabha.note}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        inspiredBy: {
                          ...form.inspiredBy,
                          yuvaSabha: { selected: true, note: e.target.value },
                        },
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              )}

              {/* 5. Other */}
              {form.inspiredBy.other.selected && (
                <div className="max-w-lg">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Other Inspiration Note
                  </label>
                  <textarea
                    rows={2}
                    value={form.inspiredBy.other.note}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        inspiredBy: {
                          ...form.inspiredBy,
                          other: { selected: true, note: e.target.value },
                        },
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* STEP 2: EDUCATION & EMPLOYMENT */}
      {step === 1 && (
        <div className="space-y-6">
          {/* 2.1 Education Details */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">
                2.1 Education Details
              </h2>
              <button
                type="button"
                onClick={() =>
                  setForm({
                    ...form,
                    educations: [
                      ...form.educations,
                      {
                        degree: "",
                        specialization: "",
                        passoutYear: "",
                        remark: "",
                      },
                    ],
                  })
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add new Education
              </button>
            </div>

            {form.educations.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-4 text-center text-xs text-slate-500">
                No education details added yet. Click &ldquo;+ Add new Education&rdquo; to add one.
              </div>
            ) : (
              form.educations.map((edu: any, idx: number) => (
                <div
                  key={idx}
                  data-field={`educations.${idx}`}
                  className={`p-4 rounded-xl border space-y-3 ${
                    errors[`educations.${idx}`]
                      ? "bg-rose-50/40 border-rose-400 ring-2 ring-rose-500/15"
                      : "bg-slate-50 border-slate-200"
                  }`}
                >
                  <div className="flex items-center justify-between border-b border-slate-200/70 pb-2">
                    <span className="text-[11px] font-medium text-slate-500">
                      Education #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        clearError(`educations.${idx}`);
                        const next = form.educations.filter(
                          (_: any, i: number) => i !== idx
                        );
                        setForm({ ...form, educations: next });
                      }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-700 hover:bg-rose-50 px-2 py-1 rounded-lg transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Remove
                    </button>
                  </div>
                  {errors[`educations.${idx}`] && (
                    <p className="text-[11px] font-medium text-rose-600">
                      {errors[`educations.${idx}`]}
                    </p>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    <SearchableOptionSelect
                      label="Degree"
                      placeholder="Select Degree"
                      options={apiDegrees}
                      value={edu.degree}
                      loading={degreesLoading}
                      masterCategory="DEGREE"
                      masterOptions={masters.DEGREE || []}
                      allowMasterCreate={!isPublicMode}
                      onMasterAdded={(item) => appendMaster("DEGREE", item)}
                      onChange={(val) => handleDegreeSelect(idx, val)}
                    />

                    <SearchableOptionSelect
                      label="Specialization"
                      placeholder="Select Specialization"
                      options={
                        apiSpecializations[edu.degree] ||
                        DEFAULT_SPECIALIZATIONS[edu.degree] ||
                        []
                      }
                      value={edu.specialization}
                      masterCategory="SPECIALIZATION"
                      masterOptions={masters.SPECIALIZATION || []}
                      masterParentId={
                        (masters.DEGREE || []).find(
                          (d: any) =>
                            String(d?.name || "").toLowerCase() ===
                            String(edu.degree || "").toLowerCase()
                        )?._id || null
                      }
                      allowMasterCreate={!isPublicMode}
                      onMasterAdded={(item) => appendMaster("SPECIALIZATION", item)}
                      onChange={(val) => {
                        const next = form.educations.map((item: any, i: number) =>
                          i === idx ? { ...item, specialization: val } : item
                        );
                        setForm({ ...form, educations: next });
                      }}
                    />

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-slate-700">
                      Passout Year
                    </label>
                    <TypeableSelect
                      placeholder="Select Year"
                      value={String(edu.passoutYear || "")}
                      options={EXP_YEARS.map((yr) => ({ value: yr, label: yr }))}
                      onChange={(val) => {
                        const next = form.educations.map((item: any, i: number) =>
                          i === idx ? { ...item, passoutYear: val } : item
                        );
                        setForm({ ...form, educations: next });
                      }}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-slate-700">
                      Remark
                    </label>
                    <input
                      type="text"
                      value={edu.remark}
                      onChange={(e) => {
                        const next = [...form.educations];
                        next[idx].remark = e.target.value;
                        setForm({ ...form, educations: next });
                      }}
                      className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
                    />
                  </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* 2.2 Employment / Experience Details */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">
                2.2 Employment / Experience Details
              </h2>
              <button
                type="button"
                onClick={() =>
                  setForm({
                    ...form,
                    employments: [...form.employments, emptyEmployment()],
                  })
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add new Employment
              </button>
            </div>

            {form.employments.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-4 text-center text-xs text-slate-500">
                No employment / experience added yet. Click &ldquo;+ Add new Employment&rdquo; to add one.
              </div>
            ) : (
              form.employments.map((emp: any, idx: number) => {
                const durationYears =
                  emp.fromYear && emp.toYear && Number(emp.toYear) >= Number(emp.fromYear)
                    ? Number(emp.toYear) - Number(emp.fromYear)
                    : null;

                return (
                  <div
                    key={idx}
                    data-field={`employments.${idx}`}
                    className={`p-4 rounded-xl border space-y-3 ${
                      errors[`employments.${idx}`]
                        ? "bg-rose-50/40 border-rose-400 ring-2 ring-rose-500/15"
                        : "bg-slate-50 border-slate-200"
                    }`}
                  >
                    <div className="flex items-center justify-between border-b border-slate-200/70 pb-2">
                      <span className="text-[11px] font-medium text-slate-500">
                        Experience #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          clearError(`employments.${idx}`);
                          const next = form.employments.filter(
                            (_: any, i: number) => i !== idx
                          );
                          setForm({ ...form, employments: next });
                        }}
                        className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-700 hover:bg-rose-50 px-2 py-1 rounded-lg transition cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Remove
                      </button>
                    </div>
                    {errors[`employments.${idx}`] && (
                      <p className="text-[11px] font-medium text-rose-600">
                        {errors[`employments.${idx}`]}
                      </p>
                    )}

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-slate-700">
                        Company Name
                      </label>
                      <input
                        type="text"
                        value={emp.companyName}
                        onChange={(e) => {
                          const next = [...form.employments];
                          next[idx].companyName = e.target.value;
                          setForm({ ...form, employments: next });
                        }}
                        className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
                      />
                    </div>
                    <SearchableOptionSelect
                      label="Job / Work Role"
                      placeholder="Select or add Job Role"
                      options={apiJobRoles}
                      value={emp.jobRole}
                      masterCategory="JOB_ROLE"
                      masterOptions={masters.JOB_ROLE || []}
                      allowMasterCreate={!isPublicMode}
                      onMasterAdded={(item) => appendMaster("JOB_ROLE", item)}
                      onChange={(val) => {
                        const next = [...form.employments];
                        next[idx].jobRole = val;
                        setForm({ ...form, employments: next });
                      }}
                    />
                    <SearchableOptionSelect
                      label="Specialization"
                      placeholder="Select or add Specialization"
                      options={apiEmploymentSpecs}
                      value={resolveMasterDisplay("EMPLOYMENT_SPECIALIZATION", emp.specialization)}
                      masterCategory="EMPLOYMENT_SPECIALIZATION"
                      masterOptions={masters.EMPLOYMENT_SPECIALIZATION || []}
                      allowMasterCreate={!isPublicMode}
                      onMasterAdded={(item) =>
                        appendMaster("EMPLOYMENT_SPECIALIZATION", item)
                      }
                      onChange={(val) => {
                        const next = [...form.employments];
                        next[idx].specialization = val;
                        setForm({ ...form, employments: next });
                      }}
                    />
                    <SearchableOptionSelect
                      label="Industry Type"
                      placeholder="Select or add Industry Type"
                      options={apiIndustryTypes}
                      value={emp.industryType || ""}
                      masterCategory="INDUSTRY_TYPE"
                      masterOptions={masters.INDUSTRY_TYPE || []}
                      allowMasterCreate={!isPublicMode}
                      onMasterAdded={(item) => appendMaster("INDUSTRY_TYPE", item)}
                      onChange={(val) => {
                        const next = [...form.employments];
                        next[idx].industryType = val;
                        setForm({ ...form, employments: next });
                      }}
                    />

                    {/* Shadcn Year Range Picker (From Year -> To Year) */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-medium text-slate-700">
                          Experience Year Range (From – To)
                        </label>
                        {durationYears !== null && (
                          <span className="text-[11px] font-medium text-blue-600">
                            {durationYears === 0
                              ? "< 1 yr"
                              : `${durationYears} yr${durationYears > 1 ? "s" : ""}`}
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <TypeableSelect
                          placeholder="From Year"
                          value={String(emp.fromYear || "")}
                          options={EXP_YEARS.map((yr) => ({ value: yr, label: yr }))}
                          onChange={(val) => {
                            const next = form.employments.map((item: any, i: number) => {
                              if (i !== idx) return item;
                              const nextTo =
                                item.toYear && Number(item.toYear) < Number(val)
                                  ? val
                                  : item.toYear;
                              return { ...item, fromYear: val, toYear: nextTo };
                            });
                            setForm({ ...form, employments: next });
                          }}
                        />

                        <TypeableSelect
                          placeholder="To Year"
                          value={String(emp.toYear || "")}
                          options={EXP_YEARS.filter(
                            (yr) =>
                              !emp.fromYear || Number(yr) >= Number(emp.fromYear)
                          ).map((yr) => ({ value: yr, label: yr }))}
                          onChange={(val) => {
                            const next = form.employments.map((item: any, i: number) =>
                              i === idx ? { ...item, toYear: val } : item
                            );
                            setForm({ ...form, employments: next });
                          }}
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5 md:col-span-2">
                      <label className="block text-xs font-medium text-slate-700">
                        Remark
                      </label>
                      <input
                        type="text"
                        value={emp.remark}
                        onChange={(e) => {
                          const next = [...form.employments];
                          next[idx].remark = e.target.value;
                          setForm({ ...form, employments: next });
                        }}
                        className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
                      />
                    </div>
                  </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* STEP 3: FAMILY TAB */}
      {step === 2 && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">
              Family Contact & Occupation Details
            </h2>
            <button
              type="button"
              onClick={() =>
                setForm({
                  ...form,
                  familyMembers: [
                    ...form.familyMembers,
                    {
                      satsangStatus: "Satsangi",
                      relationship: "",
                      name: "",
                      countryCode: "+91",
                      mobileNo: "",
                      email: "",
                      birthDate: "",
                      occupation: "Job",
                      industryType: "",
                      companyName: "",
                      businessType: "",
                      details: "",
                    },
                  ],
                })
              }
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Family Member
            </button>
          </div>

          {form.familyMembers.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-4 text-center text-xs text-slate-500">
              No family members added yet. Click &ldquo;+ Add Family Member&rdquo; to add one.
            </div>
          ) : (
            form.familyMembers.map((fam: any, idx: number) => (
              <div
                key={idx}
                data-field={`familyMembers.${idx}`}
                className={`p-4 rounded-xl border space-y-3 ${
                  errors[`familyMembers.${idx}`]
                    ? "bg-rose-50/40 border-rose-400 ring-2 ring-rose-500/15"
                    : "bg-slate-50 border-slate-200"
                }`}
              >
                <div className="flex items-center justify-between border-b border-slate-200/70 pb-2">
                  <span className="text-[11px] font-medium text-slate-500">
                    Family Member #{idx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      clearError(`familyMembers.${idx}`);
                      const next = form.familyMembers.filter(
                        (_: any, i: number) => i !== idx
                      );
                      setForm({ ...form, familyMembers: next });
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-700 hover:bg-rose-50 px-2 py-1 rounded-lg transition cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Remove
                  </button>
                </div>
                {errors[`familyMembers.${idx}`] && (
                  <p className="text-[11px] font-medium text-rose-600">
                    {errors[`familyMembers.${idx}`]}
                  </p>
                )}

              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <SearchableOptionSelect
                  label="Satsangi / Gunbhavi / Bin Satsangi"
                  placeholder="Select Satsang Status"
                  options={["Satsangi", "Gunbhavi", "Bin Satsangi"]}
                  value={fam.satsangStatus}
                  masterCategory="SATSANG_STATUS"
                  masterOptions={masters.SATSANG_STATUS || []}
                  allowMasterCreate={!isPublicMode}
                  onMasterAdded={(item) => appendMaster("SATSANG_STATUS", item)}
                  onChange={(val) => {
                    const next = form.familyMembers.map((item: any, i: number) =>
                      i === idx ? { ...item, satsangStatus: val } : item
                    );
                    setForm({ ...form, familyMembers: next });
                  }}
                />

                <SearchableOptionSelect
                  label="Relationship"
                  placeholder="Select Relationship"
                  options={relationshipOptions}
                  value={fam.relationship}
                  masterCategory="RELATIONSHIP"
                  masterOptions={masters.RELATIONSHIP || []}
                  allowMasterCreate={!isPublicMode}
                  onMasterAdded={(item) => appendMaster("RELATIONSHIP", item)}
                  onChange={(val) => {
                    const next = [...form.familyMembers];
                    next[idx].relationship = val;
                    setForm({ ...form, familyMembers: next });
                  }}
                />

                <div className="space-y-1.5 min-w-0">
                  <label className="block text-xs font-medium text-slate-700">
                    Full Name
                  </label>
                  <input
                    type="text"
                    value={fam.name}
                    onChange={(e) => {
                      const next = [...form.familyMembers];
                      next[idx].name = sanitizeName(e.target.value);
                      setForm({ ...form, familyMembers: next });
                    }}
                    className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
                  />
                </div>

                {/* Constrained wrapper prevents Mobile Number input from overflowing grid */}
                <div className="min-w-0">
                  <PhoneInput
                    label="Mobile Number"
                    countryCode={fam.countryCode}
                    mobileNo={fam.mobileNo}
                    dataField={`familyMembers.${idx}.mobileNo`}
                    error={errors[`familyMembers.${idx}.mobileNo`]}
                    onCountryChange={(c) => {
                      clearError(`familyMembers.${idx}.mobileNo`);
                      const next = form.familyMembers.map((item: any, i: number) =>
                        i === idx ? { ...item, countryCode: c } : item
                      );
                      setForm({ ...form, familyMembers: next });
                    }}
                    onNumberChange={(n) => {
                      clearError(`familyMembers.${idx}.mobileNo`);
                      const next = form.familyMembers.map((item: any, i: number) =>
                        i === idx ? { ...item, mobileNo: n } : item
                      );
                      setForm({ ...form, familyMembers: next });
                    }}
                  />
                </div>

                <div data-field={`familyMembers.${idx}.email`} className="space-y-1.5 min-w-0">
                  <label className="block text-xs font-medium text-slate-700">
                    Email
                  </label>
                  <input
                    type="email"
                    value={fam.email}
                    onChange={(e) => {
                      clearError(`familyMembers.${idx}.email`);
                      const next = form.familyMembers.map((item: any, i: number) =>
                        i === idx ? { ...item, email: e.target.value } : item
                      );
                      setForm({ ...form, familyMembers: next });
                    }}
                    className={inputClass(`familyMembers.${idx}.email`, "bg-white")}
                  />
                  {errors[`familyMembers.${idx}.email`] && (
                    <p className="text-[11px] font-medium text-rose-600">
                      {errors[`familyMembers.${idx}.email`]}
                    </p>
                  )}
                </div>

                {/* Simplified 3-dropdown Birth Date for Family Member */}
                <FastDobPicker
                  label="Birth Date (Optional)"
                  colSpanClass="md:col-span-2"
                  value={fam.birthDate}
                  onChange={(iso) => {
                    const next = [...form.familyMembers];
                    next[idx].birthDate = iso;
                    setForm({ ...form, familyMembers: next });
                  }}
                />

                <SearchableOptionSelect
                  label="Occupation"
                  placeholder="Select Occupation"
                  options={["Retired", "Job", "Business / Farming", "Other"]}
                  value={fam.occupation}
                  masterCategory="OCCUPATION"
                  masterOptions={masters.OCCUPATION || []}
                  allowMasterCreate={!isPublicMode}
                  onMasterAdded={(item) => appendMaster("OCCUPATION", item)}
                  onChange={(val) => {
                    const next = form.familyMembers.map((item: any, i: number) =>
                      i === idx ? { ...item, occupation: val } : item
                    );
                    setForm({ ...form, familyMembers: next });
                  }}
                />

                {fam.occupation === "Job" && (
                  <>
                    <SearchableOptionSelect
                      label="Industry Type"
                      placeholder="Select or add Industry Type"
                      options={apiIndustryTypes}
                      value={fam.industryType}
                      masterCategory="INDUSTRY_TYPE"
                      masterOptions={masters.INDUSTRY_TYPE || []}
                      allowMasterCreate={!isPublicMode}
                      onMasterAdded={(item) => appendMaster("INDUSTRY_TYPE", item)}
                      onChange={(val) => {
                        const next = [...form.familyMembers];
                        next[idx].industryType = val;
                        setForm({ ...form, familyMembers: next });
                      }}
                    />
                    <div className="space-y-1.5 min-w-0">
                      <label className="block text-xs font-medium text-slate-700">
                        Company Name
                      </label>
                      <input
                        type="text"
                        value={fam.companyName}
                        onChange={(e) => {
                          const next = [...form.familyMembers];
                          next[idx].companyName = e.target.value;
                          setForm({ ...form, familyMembers: next });
                        }}
                        className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
                      />
                    </div>
                  </>
                )}

                {fam.occupation === "Business / Farming" && (
                  <SearchableOptionSelect
                    label="If Business, then which?"
                    placeholder="Select or add Business Type"
                    options={[]}
                    value={fam.businessType}
                    masterCategory="BUSINESS_TYPE"
                    masterOptions={masters.BUSINESS_TYPE || []}
                    allowMasterCreate={!isPublicMode}
                    onMasterAdded={(item) => appendMaster("BUSINESS_TYPE", item)}
                    onChange={(val) => {
                      const next = [...form.familyMembers];
                      next[idx].businessType = val;
                      setForm({ ...form, familyMembers: next });
                    }}
                  />
                )}

                <div className="space-y-1.5 md:col-span-2 min-w-0">
                  <label className="block text-xs font-medium text-slate-700">
                    Additional Details
                  </label>
                  <input
                    type="text"
                    value={fam.details}
                    onChange={(e) => {
                      const next = [...form.familyMembers];
                      next[idx].details = e.target.value;
                      setForm({ ...form, familyMembers: next });
                    }}
                    className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
                  />
                </div>
              </div>
            </div>
            ))
          )}
        </div>
      )}

      {/* STEP 4: CONTACT SECTION */}
      {step === 3 && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-6">
          {(["primary", "secondary"] as const).map((slot, i) => (
            <div key={slot} className="space-y-4">
              <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2">
                Mobile Number {i + 1} {i === 0 && "(Primary)"}
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="min-w-0">
                  <PhoneInput
                    label="Mobile Number"
                    required={i === 0}
                    countryCode={form.contact[slot].countryCode}
                    mobileNo={form.contact[slot].mobileNo}
                    dataField={`contact.${slot}.mobileNo`}
                    error={errors[`contact.${slot}.mobileNo`]}
                    onCountryChange={(c) => {
                      clearError(`contact.${slot}.mobileNo`);
                      setForm({
                        ...form,
                        contact: {
                          ...form.contact,
                          [slot]: { ...form.contact[slot], countryCode: c },
                        },
                      });
                    }}
                    onNumberChange={(n) => {
                      clearError(`contact.${slot}.mobileNo`);
                      setForm({
                        ...form,
                        contact: {
                          ...form.contact,
                          [slot]: { ...form.contact[slot], mobileNo: n },
                        },
                      });
                    }}
                  />
                </div>
                <div data-field={`contact.${slot}.email`} className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-700">
                    Email ID
                  </label>
                  <input
                    type="email"
                    value={form.contact[slot].email}
                    onChange={(e) => {
                      clearError(`contact.${slot}.email`);
                      setForm({
                        ...form,
                        contact: {
                          ...form.contact,
                          [slot]: {
                            ...form.contact[slot],
                            email: e.target.value,
                          },
                        },
                      });
                    }}
                    className={inputClass(`contact.${slot}.email`)}
                  />
                  {errors[`contact.${slot}.email`] && (
                    <p className="text-[11px] font-medium text-rose-600">
                      {errors[`contact.${slot}.email`]}
                    </p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-700">
                    WhatsApp Number
                  </label>
                  <input
                    type="text"
                    value={form.contact[slot].whatsapp}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        contact: {
                          ...form.contact,
                          [slot]: {
                            ...form.contact[slot],
                            whatsapp: e.target.value.replace(/\D/g, ""),
                          },
                        },
                      })
                    }
                    className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* STEP 5: SATSANG NETWORK & SEVA */}
      {step === 4 && (
        <div className="space-y-6">
          <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-5">
            <h2 className="text-sm font-bold text-slate-900">
              5.1 Satsang Network
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700">
                  BAPS ID
                </label>
                <input
                  type="text"
                  value={form.satsang.bapsId}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      satsang: { ...form.satsang, bapsId: e.target.value },
                    })
                  }
                  className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700">
                  Satsangi Since (Year)
                </label>
                <input
                  type="number"
                  placeholder="2015"
                  value={form.satsang.satsangiSince}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      satsang: {
                        ...form.satsang,
                        satsangiSince: e.target.value,
                      },
                    })
                  }
                  className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
            </div>

            {/* Chhatralaya Radio + Fields */}
         {/* Chhatralaya Radio + Multiple Year-Range Records */}
            <div className="space-y-3 pt-3 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-6">
                  <span className="text-xs font-medium text-slate-700">
                    Chhatralaya Student?
                  </span>
                  {[true, false].map((val) => (
                    <label
                      key={String(val)}
                      className="inline-flex items-center gap-1.5 text-xs cursor-pointer"
                    >
                      <input
                        type="radio"
                        checked={form.satsang.hasChhatralaya === val}
                        onChange={() => {
                          clearError("satsang.chhatralayas.0");
                          setForm({
                            ...form,
                            satsang: {
                              ...form.satsang,
                              hasChhatralaya: val,
                              chhatralayas:
                                val && form.satsang.chhatralayas.length === 0
                                  ? [emptyChhatralaya()]
                                  : form.satsang.chhatralayas,
                            },
                          });
                        }}
                        className="cursor-pointer"
                      />
                      {val ? "Yes" : "No"}
                    </label>
                  ))}
                </div>

                {form.satsang.hasChhatralaya && (
                  <button
                    type="button"
                    onClick={() =>
                      setForm({
                        ...form,
                        satsang: {
                          ...form.satsang,
                          chhatralayas: [
                            ...form.satsang.chhatralayas,
                            { name: "", from: "", to: "" },
                          ],
                        },
                      })
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add New Chhatralaya
                  </button>
                )}
              </div>

              {form.satsang.hasChhatralaya &&
                (form.satsang.chhatralayas.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-4 text-center text-xs text-slate-500">
                    No Chhatralaya added yet. Click &ldquo;+ Add New Chhatralaya&rdquo; to add one.
                  </div>
                ) : (
                  form.satsang.chhatralayas.map((ch: any, idx: number) => (
                    <div
                      key={idx}
                      data-field={`satsang.chhatralayas.${idx}`}
                      className={`p-3.5 rounded-xl border space-y-3 ${
                        errors[`satsang.chhatralayas.${idx}`]
                          ? "bg-rose-50/40 border-rose-400 ring-2 ring-rose-500/15"
                          : "bg-slate-50 border-slate-200"
                      }`}
                    >
                      <div className="flex items-center justify-between border-b border-slate-200/70 pb-2">
                        <span className="text-[11px] font-medium text-slate-500">
                          Chhatralaya #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            clearError(`satsang.chhatralayas.${idx}`);
                            const next = form.satsang.chhatralayas.filter(
                              (_: any, i: number) => i !== idx
                            );
                            setForm({
                              ...form,
                              satsang: {
                                ...form.satsang,
                                chhatralayas: next,
                              },
                            });
                          }}
                          className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-700 hover:bg-rose-50 px-2 py-1 rounded-lg transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Remove
                        </button>
                      </div>
                      {errors[`satsang.chhatralayas.${idx}`] && (
                        <p className="text-[11px] font-medium text-rose-600">
                          {errors[`satsang.chhatralayas.${idx}`]}
                        </p>
                      )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <SmartDropdown
                allowCreate={!isPublicMode}
                        label="Chhatralaya Name"
                        category="CHHATRALAYA"
                        options={masters.CHHATRALAYA || []}
                        value={ch.name}
                        onChange={(val) => {
                          const next = [...form.satsang.chhatralayas];
                          next[idx].name = val;
                          setForm({
                            ...form,
                            satsang: { ...form.satsang, chhatralayas: next },
                          });
                        }}
                        onOptionAdded={(item) =>
                          appendMaster("CHHATRALAYA", item)
                        }
                      />

                      <div className="space-y-1.5">
                        <label className="block text-xs font-medium text-slate-700">
                          Duration Year Range (From – To)
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          <TypeableSelect
                            placeholder="From Year"
                            value={String(ch.from || "")}
                            options={EXP_YEARS.map((yr) => ({ value: yr, label: yr }))}
                            onChange={(val) => {
                              const next = form.satsang.chhatralayas.map(
                                (item: any, i: number) => {
                                  if (i !== idx) return item;
                                  const nextTo =
                                    item.to && Number(item.to) < Number(val)
                                      ? val
                                      : item.to;
                                  return { ...item, from: val, to: nextTo };
                                }
                              );
                              setForm({
                                ...form,
                                satsang: {
                                  ...form.satsang,
                                  chhatralayas: next,
                                },
                              });
                            }}
                          />

                          <TypeableSelect
                            placeholder="To Year"
                            value={String(ch.to || "")}
                            options={EXP_YEARS.filter(
                              (yr) =>
                                !ch.from || Number(yr) >= Number(ch.from)
                            ).map((yr) => ({ value: yr, label: yr }))}
                            onChange={(val) => {
                              const next = form.satsang.chhatralayas.map(
                                (item: any, i: number) =>
                                  i === idx ? { ...item, to: val } : item
                              );
                              setForm({
                                ...form,
                                satsang: {
                                  ...form.satsang,
                                  chhatralayas: next,
                                },
                              });
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                  ))
                ))}
            </div>

            {/* Vidyamandir Radio + Multiple Year-Range Records */}
            <div className="space-y-3 pt-3 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-6">
                  <span className="text-xs font-medium text-slate-700">
                    Vidyamandir Student?
                  </span>
                  {[true, false].map((val) => (
                    <label
                      key={String(val)}
                      className="inline-flex items-center gap-1.5 text-xs cursor-pointer"
                    >
                      <input
                        type="radio"
                        checked={form.satsang.hasVidyamandir === val}
                        onChange={() => {
                          clearError("satsang.vidyamandirs.0");
                          setForm({
                            ...form,
                            satsang: {
                              ...form.satsang,
                              hasVidyamandir: val,
                              vidyamandirs:
                                val && form.satsang.vidyamandirs.length === 0
                                  ? [emptyVidyamandir()]
                                  : form.satsang.vidyamandirs,
                            },
                          });
                        }}
                        className="cursor-pointer"
                      />
                      {val ? "Yes" : "No"}
                    </label>
                  ))}
                </div>
                {form.satsang.hasVidyamandir && (
                  <button
                    type="button"
                    onClick={() =>
                      setForm({
                        ...form,
                        satsang: {
                          ...form.satsang,
                          vidyamandirs: [
                            ...form.satsang.vidyamandirs,
                            { name: "", from: "", to: "" },
                          ],
                        },
                      })
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add New Vidyamandir
                  </button>
                )}
              </div>

              {form.satsang.hasVidyamandir &&
                (form.satsang.vidyamandirs.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-4 text-center text-xs text-slate-500">
                    No Vidyamandir added yet. Click &ldquo;+ Add New Vidyamandir&rdquo; to add one.
                  </div>
                ) : (
                  form.satsang.vidyamandirs.map((vm: any, idx: number) => (
                    <div
                      key={idx}
                      data-field={`satsang.vidyamandirs.${idx}`}
                      className={`p-3.5 rounded-xl border space-y-3 ${
                        errors[`satsang.vidyamandirs.${idx}`]
                          ? "bg-rose-50/40 border-rose-400 ring-2 ring-rose-500/15"
                          : "bg-slate-50 border-slate-200"
                      }`}
                    >
                      <div className="flex items-center justify-between border-b border-slate-200/70 pb-2">
                        <span className="text-[11px] font-medium text-slate-500">
                          Vidyamandir #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            clearError(`satsang.vidyamandirs.${idx}`);
                            const next = form.satsang.vidyamandirs.filter(
                              (_: any, i: number) => i !== idx
                            );
                            setForm({
                              ...form,
                              satsang: {
                                ...form.satsang,
                                vidyamandirs: next,
                              },
                            });
                          }}
                          className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-700 hover:bg-rose-50 px-2 py-1 rounded-lg transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Remove
                        </button>
                      </div>
                      {errors[`satsang.vidyamandirs.${idx}`] && (
                        <p className="text-[11px] font-medium text-rose-600">
                          {errors[`satsang.vidyamandirs.${idx}`]}
                        </p>
                      )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <SmartDropdown
                allowCreate={!isPublicMode}
                        label="Vidyamandir Name"
                        category="VIDYAMANDIR"
                        options={masters.VIDYAMANDIR || []}
                        value={vm.name}
                        onChange={(val) => {
                          const next = [...form.satsang.vidyamandirs];
                          next[idx].name = val;
                          setForm({
                            ...form,
                            satsang: { ...form.satsang, vidyamandirs: next },
                          });
                        }}
                        onOptionAdded={(item) =>
                          appendMaster("VIDYAMANDIR", item)
                        }
                      />

                      <div className="space-y-1.5">
                        <label className="block text-xs font-medium text-slate-700">
                          Duration Year Range (From – To)
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          <TypeableSelect
                            placeholder="From Year"
                            value={String(vm.from || "")}
                            options={EXP_YEARS.map((yr) => ({ value: yr, label: yr }))}
                            onChange={(val) => {
                              const next = form.satsang.vidyamandirs.map(
                                (item: any, i: number) => {
                                  if (i !== idx) return item;
                                  const nextTo =
                                    item.to && Number(item.to) < Number(val)
                                      ? val
                                      : item.to;
                                  return { ...item, from: val, to: nextTo };
                                }
                              );
                              setForm({
                                ...form,
                                satsang: {
                                  ...form.satsang,
                                  vidyamandirs: next,
                                },
                              });
                            }}
                          />

                          <TypeableSelect
                            placeholder="To Year"
                            value={String(vm.to || "")}
                            options={EXP_YEARS.filter(
                              (yr) =>
                                !vm.from || Number(yr) >= Number(vm.from)
                            ).map((yr) => ({ value: yr, label: yr }))}
                            onChange={(val) => {
                              const next = form.satsang.vidyamandirs.map(
                                (item: any, i: number) =>
                                  i === idx ? { ...item, to: val } : item
                              );
                              setForm({
                                ...form,
                                satsang: {
                                  ...form.satsang,
                                  vidyamandirs: next,
                                },
                              });
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                  ))
                ))}
            </div>
          </div>

          {/* 5.2 Registered Karyakar Seva & 5.4 Utsav Samaiya Seva */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">
                5.2 Registered Karyakar Seva
              </h2>
              <button
                type="button"
                onClick={() =>
                  setForm({
                    ...form,
                    satsang: {
                      ...form.satsang,
                      registeredKaryakar: [
                        ...form.satsang.registeredKaryakar,
                        { activity: "", designation: "", details: "" },
                      ],
                    },
                  })
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add New Satsang Seva
              </button>
            </div>
            {form.satsang.registeredKaryakar.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-4 text-center text-xs text-slate-500">
                No registered karyakar seva added yet. Click &ldquo;+ Add New Satsang Seva&rdquo; to add one.
              </div>
            ) : (
              form.satsang.registeredKaryakar.map((rk: any, idx: number) => (
                <div
                  key={idx}
                  data-field={`satsang.registeredKaryakar.${idx}`}
                  className={`p-3 rounded-xl border space-y-2 ${
                    errors[`satsang.registeredKaryakar.${idx}`]
                      ? "bg-rose-50/40 border-rose-400 ring-2 ring-rose-500/15"
                      : "bg-slate-50 border-slate-200"
                  }`}
                >
                  {errors[`satsang.registeredKaryakar.${idx}`] && (
                    <p className="text-[11px] font-medium text-rose-600">
                      {errors[`satsang.registeredKaryakar.${idx}`]}
                    </p>
                  )}
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
                  <SmartDropdown
                allowCreate={!isPublicMode}
                    label="Activity"
                    category="KARYAKAR_ACTIVITY"
                    options={masters.KARYAKAR_ACTIVITY || []}
                    value={rk.activity}
                    onChange={(val) => {
                      clearError(`satsang.registeredKaryakar.${idx}`);
                      const next = form.satsang.registeredKaryakar.map((item: any, i: number) =>
                        i === idx ? { ...item, activity: val } : item
                      );
                      setForm({
                        ...form,
                        satsang: { ...form.satsang, registeredKaryakar: next },
                      });
                    }}
                    onOptionAdded={(item) =>
                      appendMaster("KARYAKAR_ACTIVITY", item)
                    }
                  />
                  <SmartDropdown
                allowCreate={!isPublicMode}
                    label="Designation"
                    category="DESIGNATION"
                    options={masters.DESIGNATION || []}
                    value={rk.designation}
                    onChange={(val) => {
                      clearError(`satsang.registeredKaryakar.${idx}`);
                      const next = form.satsang.registeredKaryakar.map((item: any, i: number) =>
                        i === idx ? { ...item, designation: val } : item
                      );
                      setForm({
                        ...form,
                        satsang: { ...form.satsang, registeredKaryakar: next },
                      });
                    }}
                    onOptionAdded={(item) => appendMaster("DESIGNATION", item)}
                  />
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-slate-700">
                      Details
                    </label>
                    <input
                      type="text"
                      value={rk.details}
                      onChange={(e) => {
                        clearError(`satsang.registeredKaryakar.${idx}`);
                        const next = form.satsang.registeredKaryakar.map((item: any, i: number) =>
                          i === idx ? { ...item, details: e.target.value } : item
                        );
                        setForm({
                          ...form,
                          satsang: { ...form.satsang, registeredKaryakar: next },
                        });
                      }}
                      className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      clearError(`satsang.registeredKaryakar.${idx}`);
                      const next = form.satsang.registeredKaryakar.filter(
                        (_: any, i: number) => i !== idx
                      );
                      setForm({
                        ...form,
                        satsang: { ...form.satsang, registeredKaryakar: next },
                      });
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-700 hover:bg-rose-50 px-2.5 py-2 rounded-lg w-fit transition cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Remove
                  </button>
                  </div>
                </div>
              ))
            )}

            {/* 5.4 Utsav - Samaiya Seva */}
            <div className="flex items-center justify-between pt-4 border-t border-slate-100">
              <h2 className="text-sm font-bold text-slate-900">
                5.4 Utsav - Samaiya Seva
              </h2>
              <button
                type="button"
                onClick={() =>
                  setForm({
                    ...form,
                    satsang: {
                      ...form.satsang,
                      utsavSeva: [
                        ...form.satsang.utsavSeva,
                        {
                          utsavName: "",
                          department: "",
                          roleType: "Swayam Sevak",
                          skillDetails: "",
                          santName: "",
                          days: "",
                        },
                      ],
                    },
                  })
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add New Utsav Seva
              </button>
            </div>
            {form.satsang.utsavSeva.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-4 text-center text-xs text-slate-500">
                No utsav seva added yet. Click &ldquo;+ Add New Utsav Seva&rdquo; to add one.
              </div>
            ) : (
              form.satsang.utsavSeva.map((ut: any, idx: number) => (
                <div
                  key={idx}
                  data-field={`satsang.utsavSeva.${idx}`}
                  className={`p-4 rounded-xl border space-y-3 ${
                    errors[`satsang.utsavSeva.${idx}`]
                      ? "bg-rose-50/40 border-rose-400 ring-2 ring-rose-500/15"
                      : "bg-slate-50 border-slate-200"
                  }`}
                >
                  <div className="flex items-center justify-between border-b border-slate-200/70 pb-2">
                    <span className="text-[11px] font-medium text-slate-500">
                      Utsav Seva #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        clearError(`satsang.utsavSeva.${idx}`);
                        const next = form.satsang.utsavSeva.filter(
                          (_: any, i: number) => i !== idx
                        );
                        setForm({
                          ...form,
                          satsang: { ...form.satsang, utsavSeva: next },
                        });
                      }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-700 hover:bg-rose-50 px-2 py-1 rounded-lg transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Remove
                    </button>
                  </div>
                  {errors[`satsang.utsavSeva.${idx}`] && (
                    <p className="text-[11px] font-medium text-rose-600">
                      {errors[`satsang.utsavSeva.${idx}`]}
                    </p>
                  )}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <SearchableOptionSelect
                      label="Utsav Name"
                      placeholder="Select or add Utsav Name"
                      options={[]}
                      value={ut.utsavName}
                      masterCategory="UTSAV"
                      masterOptions={masters.UTSAV || []}
                      allowMasterCreate={!isPublicMode}
                      onMasterAdded={(item) => appendMaster("UTSAV", item)}
                      onChange={(val) => {
                        const next = form.satsang.utsavSeva.map((item: any, i: number) =>
                          i === idx ? { ...item, utsavName: val } : item
                        );
                        setForm({
                          ...form,
                          satsang: { ...form.satsang, utsavSeva: next },
                        });
                      }}
                    />
                    <SearchableOptionSelect
                      label="Department"
                      placeholder="Select or add Department"
                      options={[]}
                      value={ut.department}
                      masterCategory="SEVA_DEPARTMENT"
                      masterOptions={masters.SEVA_DEPARTMENT || []}
                      allowMasterCreate={!isPublicMode}
                      onMasterAdded={(item) => appendMaster("SEVA_DEPARTMENT", item)}
                      onChange={(val) => {
                        const next = form.satsang.utsavSeva.map((item: any, i: number) =>
                          i === idx ? { ...item, department: val } : item
                        );
                        setForm({
                          ...form,
                          satsang: { ...form.satsang, utsavSeva: next },
                        });
                      }}
                    />
                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-slate-700">
                        Seva Role
                      </label>
                      <div className="flex gap-4 pt-2">
                        {["Skilled", "Swayam Sevak"].map((roleOpt) => (
                          <label
                            key={roleOpt}
                            className="inline-flex items-center gap-1.5 text-xs font-normal cursor-pointer"
                          >
                            <input
                              type="radio"
                              checked={ut.roleType === roleOpt}
                              onChange={() => {
                                const next = form.satsang.utsavSeva.map((item: any, i: number) =>
                                  i === idx
                                    ? {
                                        ...item,
                                        roleType: roleOpt,
                                        skillDetails:
                                          roleOpt === "Swayam Sevak" ? "" : item.skillDetails,
                                      }
                                    : item
                                );
                                setForm({
                                  ...form,
                                  satsang: { ...form.satsang, utsavSeva: next },
                                });
                              }}
                              className="cursor-pointer"
                            />
                            {roleOpt}
                          </label>
                        ))}
                      </div>
                    </div>
                    {ut.roleType === "Skilled" && (
                      <div className="md:col-span-3">
                        <GujaratiInput
                          label="Skill Details (Required) *"
                          dataField={`satsang.utsavSeva.${idx}.skillDetails`}
                          error={errors[`satsang.utsavSeva.${idx}.skillDetails`]}
                          value={ut.skillDetails}
                          onChange={(val) => {
                            clearError(`satsang.utsavSeva.${idx}.skillDetails`);
                            const next = form.satsang.utsavSeva.map((item: any, i: number) =>
                              i === idx ? { ...item, skillDetails: val } : item
                            );
                            setForm({
                              ...form,
                              satsang: { ...form.satsang, utsavSeva: next },
                            });
                          }}
                        />
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* STEP 6: OTHER (TALENT, ACHIEVEMENT, LANGUAGE PROFICIENCY & SEVAK STATUS) */}
      {step === 5 && (
        <div className="space-y-6">
          {/* 6.1 Talent & 6.2 Achievement */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">
                6.1 Talent
              </h2>
              <button
                type="button"
                onClick={() =>
                  setForm({
                    ...form,
                    other: {
                      ...form.other,
                      talents: [
                        ...form.other.talents,
                        { talent: "", grade: "", detail: "", experience: "" },
                      ],
                    },
                  })
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add New Talent
              </button>
            </div>

            {form.other.talents.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-4 text-center text-xs text-slate-500">
                No talents added yet. Click &ldquo;+ Add New Talent&rdquo; to add one.
              </div>
            ) : (
              form.other.talents.map((tal: any, idx: number) => (
                <div
                  key={idx}
                  data-field={`other.talents.${idx}`}
                  className={`p-3.5 rounded-xl border space-y-3 ${
                    errors[`other.talents.${idx}`]
                      ? "bg-rose-50/40 border-rose-400 ring-2 ring-rose-500/15"
                      : "bg-slate-50 border-slate-200"
                  }`}
                >
                  <div className="flex items-center justify-between border-b border-slate-200/70 pb-2">
                    <span className="text-[11px] font-medium text-slate-500">
                      Talent #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        clearError(`other.talents.${idx}`);
                        const next = form.other.talents.filter(
                          (_: any, i: number) => i !== idx
                        );
                        setForm({ ...form, other: { ...form.other, talents: next } });
                      }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-700 hover:bg-rose-50 px-2 py-1 rounded-lg transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Remove
                    </button>
                  </div>
                  {errors[`other.talents.${idx}`] && (
                    <p className="text-[11px] font-medium text-rose-600">
                      {errors[`other.talents.${idx}`]}
                    </p>
                  )}
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                    <SearchableOptionSelect
                      label="Talent"
                      placeholder="Select or add Talent"
                      options={[]}
                      value={tal.talent}
                      masterCategory="TALENT"
                      masterOptions={masters.TALENT || []}
                      allowMasterCreate={!isPublicMode}
                      onMasterAdded={(item) => appendMaster("TALENT", item)}
                      onChange={(val) => {
                        const next = form.other.talents.map((item: any, i: number) =>
                          i === idx ? { ...item, talent: val } : item
                        );
                        setForm({ ...form, other: { ...form.other, talents: next } });
                      }}
                    />
                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-slate-700">
                        Grade
                      </label>
                      <select
                        value={tal.grade}
                        onChange={(e) => {
                          const next = form.other.talents.map((item: any, i: number) =>
                            i === idx ? { ...item, grade: e.target.value } : item
                          );
                          setForm({ ...form, other: { ...form.other, talents: next } });
                        }}
                        className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm cursor-pointer"
                      >
                        <option value="">Select Grade</option>
                        {TALENT_GRADE_OPTIONS.map((g) => (
                          <option key={g} value={g}>
                            {g}
                          </option>
                        ))}
                        {tal.grade && !TALENT_GRADE_OPTIONS.includes(tal.grade) && (
                          <option value={tal.grade}>{tal.grade}</option>
                        )}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-slate-700">
                        Detail
                      </label>
                      <input
                        placeholder="Detail"
                        value={tal.detail}
                        onChange={(e) => {
                          const next = form.other.talents.map((item: any, i: number) =>
                            i === idx ? { ...item, detail: e.target.value } : item
                          );
                          setForm({ ...form, other: { ...form.other, talents: next } });
                        }}
                        className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-slate-700">
                        Years / Months of Experience
                      </label>
                      <input
                        placeholder="Years / Months of Experience"
                        value={tal.experience}
                        onChange={(e) => {
                          const next = form.other.talents.map((item: any, i: number) =>
                            i === idx ? { ...item, experience: e.target.value } : item
                          );
                          setForm({ ...form, other: { ...form.other, talents: next } });
                        }}
                        className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
                      />
                    </div>
                  </div>
                </div>
              ))
            )}

            <div className="space-y-4 pt-3 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900">
                  6.2 Achievement
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    setForm({
                      ...form,
                      other: {
                        ...form.other,
                        achievements: [
                          ...form.other.achievements,
                          { category: "", otherAchievement: "", remarks: "" },
                        ],
                      },
                    })
                  }
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add New Achievement
                </button>
              </div>

              {form.other.achievements.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-4 text-center text-xs text-slate-500">
                  No achievements added yet. Click &ldquo;+ Add New Achievement&rdquo; to add one.
                </div>
              ) : (
                form.other.achievements.map((ach: any, idx: number) => (
                  <div
                    key={idx}
                    data-field={`other.achievements.${idx}`}
                    className={`p-3.5 rounded-xl border space-y-3 ${
                      errors[`other.achievements.${idx}`]
                        ? "bg-rose-50/40 border-rose-400 ring-2 ring-rose-500/15"
                        : "bg-slate-50 border-slate-200"
                    }`}
                  >
                    <div className="flex items-center justify-between border-b border-slate-200/70 pb-2">
                      <span className="text-[11px] font-medium text-slate-500">
                        Achievement #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          clearError(`other.achievements.${idx}`);
                          const next = form.other.achievements.filter(
                            (_: any, i: number) => i !== idx
                          );
                          setForm({
                            ...form,
                            other: { ...form.other, achievements: next },
                          });
                        }}
                        className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-700 hover:bg-rose-50 px-2 py-1 rounded-lg transition cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Remove
                      </button>
                    </div>
                    {errors[`other.achievements.${idx}`] && (
                      <p className="text-[11px] font-medium text-rose-600">
                        {errors[`other.achievements.${idx}`]}
                      </p>
                    )}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <SmartDropdown
                allowCreate={!isPublicMode}
                        label="Achievement Category"
                        category="ACHIEVEMENT"
                        options={masters.ACHIEVEMENT || []}
                        value={ach.category}
                        onChange={(val) => {
                          const next = form.other.achievements.map((item: any, i: number) =>
                            i === idx ? { ...item, category: val } : item
                          );
                          setForm({
                            ...form,
                            other: { ...form.other, achievements: next },
                          });
                        }}
                        onOptionAdded={(item) => appendMaster("ACHIEVEMENT", item)}
                      />
                      <div className="space-y-1.5">
                        <label className="block text-xs font-medium text-slate-700">
                          Other Achievement
                        </label>
                        <input
                          type="text"
                          value={ach.otherAchievement}
                          onChange={(e) => {
                            const next = form.other.achievements.map((item: any, i: number) =>
                              i === idx ? { ...item, otherAchievement: e.target.value } : item
                            );
                            setForm({
                              ...form,
                              other: { ...form.other, achievements: next },
                            });
                          }}
                          className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="block text-xs font-medium text-slate-700">
                          Remarks
                        </label>
                        <input
                          type="text"
                          value={ach.remarks}
                          onChange={(e) => {
                            const next = form.other.achievements.map((item: any, i: number) =>
                              i === idx ? { ...item, remarks: e.target.value } : item
                            );
                            setForm({
                              ...form,
                              other: { ...form.other, achievements: next },
                            });
                          }}
                          className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
                        />
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* 6.3 Language Proficiency & 6.4 Sevak Status */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-5">
            <h2 className="text-sm font-bold text-slate-900">
              6.3 Language Proficiency & 6.4 Sevak Status
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
              <SmartDropdown
                allowCreate={!isPublicMode}
                label="Preferred Language for Communication"
                category="PREFERRED_LANGUAGE"
                options={masters.PREFERRED_LANGUAGE || []}
                value={form.other.preferredLanguage}
                onChange={(val) =>
                  setForm({
                    ...form,
                    other: { ...form.other, preferredLanguage: val },
                  })
                }
                onOptionAdded={(item) =>
                  appendMaster("PREFERRED_LANGUAGE", item)
                }
              />
              <div className="flex justify-start md:justify-end pb-1">
                <button
                  type="button"
                  onClick={() =>
                    setForm({
                      ...form,
                      other: {
                        ...form.other,
                        languageProficiency: [
                          ...form.other.languageProficiency,
                          {
                            language: "",
                            listening: "Good",
                            reading: "Good",
                            speaking: "Good",
                            writing: "Good",
                          },
                        ],
                      },
                    })
                  }
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Language Proficiency
                </button>
              </div>
            </div>

            {form.other.languageProficiency.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-4 text-center text-xs text-slate-500">
                No language proficiency added yet. Click &ldquo;+ Add Language Proficiency&rdquo; to add one.
              </div>
            ) : (
              form.other.languageProficiency.map((langItem: any, idx: number) => (
                <div
                  key={idx}
                  data-field={`other.languageProficiency.${idx}`}
                  className={`p-4 rounded-xl border space-y-4 ${
                    errors[`other.languageProficiency.${idx}`]
                      ? "bg-rose-50/40 border-rose-400 ring-2 ring-rose-500/15"
                      : "bg-slate-50 border-slate-200"
                  }`}
                >
                  <div className="flex items-center justify-between border-b border-slate-200/70 pb-2">
                    <span className="text-[11px] font-medium text-slate-500">
                      Language #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        clearError(`other.languageProficiency.${idx}`);
                        const next = form.other.languageProficiency.filter(
                          (_: any, i: number) => i !== idx
                        );
                        setForm({
                          ...form,
                          other: { ...form.other, languageProficiency: next },
                        });
                      }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-700 hover:bg-rose-50 px-2 py-1 rounded-lg transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Remove
                    </button>
                  </div>
                  {errors[`other.languageProficiency.${idx}`] && (
                    <p className="text-[11px] font-medium text-rose-600">
                      {errors[`other.languageProficiency.${idx}`]}
                    </p>
                  )}

                  <div className="max-w-md">
                    <SmartDropdown
                allowCreate={!isPublicMode}
                      label="Language Name"
                      category="LANGUAGE"
                      options={masters.LANGUAGE || []}
                      value={langItem.language}
                      onChange={(val) => {
                        const next = form.other.languageProficiency.map((item: any, i: number) =>
                          i === idx ? { ...item, language: val } : item
                        );
                        setForm({
                          ...form,
                          other: { ...form.other, languageProficiency: next },
                        });
                      }}
                      onOptionAdded={(item) => appendMaster("LANGUAGE", item)}
                    />
                  </div>

                  {/* 4x4 Radio Matrix */}
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 p-4 rounded-xl bg-white border border-slate-200">
                    {(["listening", "reading", "speaking", "writing"] as const).map(
                      (skill) => (
                        <div key={skill} className="space-y-2">
                          <p className="text-xs font-semibold capitalize text-slate-800">
                            {skill}
                          </p>
                          {["Very Good", "Good", "Poor", "Very Poor"].map((level) => (
                            <label
                              key={level}
                              className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer"
                            >
                              <input
                                type="radio"
                                name={`lang_${idx}_${skill}`}
                                checked={langItem[skill] === level}
                                onChange={() => {
                                  const next = form.other.languageProficiency.map(
                                    (item: any, i: number) =>
                                      i === idx ? { ...item, [skill]: level } : item
                                  );
                                  setForm({
                                    ...form,
                                    other: {
                                      ...form.other,
                                      languageProficiency: next,
                                    },
                                  });
                                }}
                                className="cursor-pointer"
                              />
                              {level}
                            </label>
                          ))}
                        </div>
                      )
                    )}
                  </div>
                </div>
              ))
            )}

            {/* 6.4 Sevak Status & Availability */}
            <div className="pt-4 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-800">
                  6.4 Sevak Arrival Status
                </p>
                <div className="flex flex-wrap gap-6">
                  {["Not Arrived", "Arrived", "Not Complete"].map((st) => (
                    <label
                      key={st}
                      className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={form.status === st}
                        onChange={() => handleStatusChange(st)}
                        className="rounded border-slate-300 text-blue-600 cursor-pointer"
                      />
                      {st}
                    </label>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-800">
                  Availability Status (Training)
                </p>
                <div className="flex flex-wrap gap-6">
                  {(["Available", "Sick", "Unavailable"] as const).map((avail) => (
                    <label
                      key={avail}
                      className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={(form.availabilityStatus || "Available") === avail}
                        onChange={() =>
                          setForm((prev: any) => ({
                            ...prev,
                            availabilityStatus: avail,
                          }))
                        }
                        className="rounded border-slate-300 text-blue-600 cursor-pointer"
                      />
                      {avail}
                    </label>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Wizard Footer Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2">
        <button
          type="button"
          disabled={step === 0 || submitting}
          onClick={() => setStep(step - 1)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Previous
        </button>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          {step < STEPS.length - 1 && (
            <button
              type="button"
              onClick={handleNextStep}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 transition cursor-pointer"
            >
              Next Step
              <ArrowRight className="w-4 h-4" />
            </button>
          )}

          {isEditMode ? (
            <button
              type="button"
              disabled={!hasChanges || submitting}
              onClick={requestEditSave}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              {submitting ? submitStatus || "Saving..." : "Save Changes"}
            </button>
          ) : (
            step === STEPS.length - 1 && (
              <button
                type="button"
                disabled={submitting}
                onClick={handleFinalSubmit}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 transition cursor-pointer"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                {submitting
                  ? submitStatus || "Saving..."
                  : "Complete & Save Registration"}
              </button>
            )
          )}
        </div>
      </div>

      {/* Edit Confirmation Popup */}
      <Dialog open={showEditConfirm} onOpenChange={setShowEditConfirm}>
        <DialogContent showCloseButton={false} className="sm:max-w-md rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-slate-900">
              Confirm Sevak Update
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-600">
              Are you sure you want to edit and save changes for this Sevak?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-2 bg-transparent border-0 p-0 m-0 flex-row justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowEditConfirm(false)}
              className="rounded-xl text-xs cursor-pointer"
            >
              No
            </Button>
            <Button
              type="button"
              onClick={() => {
                setShowEditConfirm(false);
                handleFinalSubmit();
              }}
              className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs cursor-pointer"
            >
              Yes, Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}