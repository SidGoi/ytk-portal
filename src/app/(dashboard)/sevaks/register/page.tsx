"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useBatch } from "@/context/BatchContext";
import { SmartDropdown } from "@/components/ui/SmartDropdown";
import { GujaratiInput } from "@/components/ui/GujaratiInput";
import { FileUploader } from "@/components/ui/FileUploader";
import { PhoneInput, COUNTRY_RULES } from "@/components/ui/PhoneInput";
import { CalendarPicker } from "@/components/ui/CalendarPicker";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Plus,
  Trash2,
  Check,
  ArrowRight,
  ArrowLeft,
  Search,
  Loader2,
  ChevronDown,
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

const CURRENT_YEAR = new Date().getFullYear();
const DOB_YEARS = Array.from({ length: 65 }, (_, i) => String(CURRENT_YEAR - 12 - i));

const sanitizeName = (val: string) => val.replace(/[0-9]/g, "");

interface ApiAreaOption {
  name: string;
  pincode: string;
  taluka: string;
  district: string;
  state: string;
  country: string;
}

// Fast 3-dropdown Date of Birth picker (Day / Month / Year)
function FastDobPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (isoDate: string) => void;
}) {
  const [initY = "", initM = "", initD = ""] = (value || "").split("-");
  const [year, setYear] = useState(initY);
  const [month, setMonth] = useState(initM);
  const [day, setDay] = useState(initD);

  useEffect(() => {
    if (value) {
      const [y = "", m = "", d = ""] = value.split("-");
      setYear(y);
      setMonth(m);
      setDay(d);
    }
  }, [value]);

  const daysInMonth = useMemo(() => {
    if (!year || !month) return 31;
    return new Date(Number(year), Number(month), 0).getDate();
  }, [year, month]);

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
    if (!year || !month || !day) return null;
    const dob = new Date(`${year}-${month}-${day}`);
    if (isNaN(dob.getTime())) return null;
    const diff = Date.now() - dob.getTime();
    return Math.floor(diff / (365.25 * 24 * 60 * 60 * 1000));
  }, [year, month, day]);

  return (
    <div className="space-y-1.5 md:col-span-2">
      <div className="flex items-center justify-between">
        <label className="block text-xs font-semibold text-slate-700">
          Birth Date *
        </label>
        {age !== null && age >= 0 && (
          <span className="text-[11px] font-medium text-blue-600">
            Age: {age} yrs
          </span>
        )}
      </div>
      <div className="grid grid-cols-3 gap-2">
        <select
          value={day}
          onChange={(e) => updateParts(e.target.value, month, year)}
          className="h-10 rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-800 cursor-pointer"
        >
          <option value="">Day</option>
          {Array.from({ length: daysInMonth }, (_, i) => {
            const dStr = String(i + 1).padStart(2, "0");
            return (
              <option key={dStr} value={dStr}>
                {i + 1}
              </option>
            );
          })}
        </select>

        <select
          value={month}
          onChange={(e) => updateParts(day, e.target.value, year)}
          className="h-10 rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-800 cursor-pointer"
        >
          <option value="">Month</option>
          {MONTHS.map((m) => (
            <option key={m.val} value={m.val}>
              {m.label}
            </option>
          ))}
        </select>

        <select
          value={year}
          onChange={(e) => updateParts(day, month, e.target.value)}
          className="h-10 rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-800 cursor-pointer"
        >
          <option value="">Year</option>
          {DOB_YEARS.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

// Searchable Dropdown powered directly by 3rd-party API responses
function SearchableLocationSelect({
  label,
  placeholder,
  options,
  value,
  loading = false,
  disabled = false,
  onChange,
}: {
  label: string;
  placeholder: string;
  options: string[];
  value: string;
  loading?: boolean;
  disabled?: boolean;
  onChange: (val: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options.slice(0, 100);
    return options.filter((o) => o.toLowerCase().includes(q)).slice(0, 100);
  }, [options, query]);

  return (
    <div className="space-y-1.5 relative">
      <label className="flex items-center justify-between text-xs font-semibold text-slate-700">
        <span>{label}</span>
        {loading && (
          <span className="text-[10px] text-blue-600 font-medium">Loading...</span>
        )}
      </label>

      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-left text-sm flex items-center justify-between gap-2 cursor-pointer disabled:bg-slate-100 disabled:cursor-not-allowed"
      >
        <span className={value ? "text-slate-900 truncate" : "text-slate-400 truncate"}>
          {value || placeholder}
        </span>
        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
      </button>

      {open && !disabled && (
        <div className="absolute z-50 mt-1 w-full rounded-xl border border-slate-200 bg-white shadow-xl p-2 space-y-1.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search ${label}...`}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-2.5 py-1.5 text-xs focus:bg-white focus:border-blue-500 outline-none"
            />
          </div>

          <div className="max-h-48 overflow-y-auto divide-y divide-slate-50">
            {filtered.length === 0 ? (
              <div className="p-2 text-xs text-slate-500 space-y-1.5">
                <p>No match found.</p>
                {query.trim() && (
                  <button
                    type="button"
                    onClick={() => {
                      onChange(query.trim());
                      setOpen(false);
                      setQuery("");
                    }}
                    className="w-full text-left font-semibold text-blue-600 hover:underline cursor-pointer"
                  >
                    + Use “{query.trim()}”
                  </button>
                )}
              </div>
            ) : (
              filtered.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    onChange(opt);
                    setOpen(false);
                    setQuery("");
                  }}
                  className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs hover:bg-blue-50 cursor-pointer flex items-center justify-between ${
                    value === opt
                      ? "bg-blue-50/70 font-semibold text-blue-700"
                      : "text-slate-700"
                  }`}
                >
                  <span className="truncate">{opt}</span>
                  {value === opt && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function SevakRegistrationPage() {
  const router = useRouter();
  const { batches, selectedBatch } = useBatch();
  const [batchOptions, setBatchOptions] = useState<string[]>(() =>
    batches.map((b) => b.code)
  );

  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<string>("");
  const [savedSevakId, setSavedSevakId] = useState<string | null>(null);

  // 3rd-Party API Location State (CountriesNow Cities -> India Post Areas & Pincodes)
  const [apiCities, setApiCities] = useState<string[]>([]);
  const [citiesLoading, setCitiesLoading] = useState(false);
  const [apiAreas, setApiAreas] = useState<ApiAreaOption[]>([]);
  const [areasLoading, setAreasLoading] = useState(false);
  const [pincodeLoading, setPincodeLoading] = useState(false);

  // Master data cache
  const [masters, setMasters] = useState<Record<string, any[]>>({});
  const [specializations, setSpecializations] = useState<Record<number, any[]>>({});
  const [lookupQuery, setLookupQuery] = useState("");

  // Complete 6-Step Form State
  const [form, setForm] = useState<any>({
    talimBatch: batches[0]?.code || selectedBatch || "",
    rollNumber: "",
    status: "Not Arrived",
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
        state: "",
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
      other: { selected: false, note: "" },
    },
    educations: [{ degree: "", specialization: "", passoutYear: "", remark: "" }],
    employments: [
      {
        companyName: "",
        jobRole: "",
        fromYear: "",
        toYear: "",
        specialization: "",
        remark: "",
      },
    ],
    familyMembers: [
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
    contact: {
      primary: { countryCode: "+91", mobileNo: "", email: "", whatsapp: "" },
      secondary: { countryCode: "+91", mobileNo: "", email: "", whatsapp: "" },
    },
    satsang: {
      bapsId: "",
      satsangiSince: "",
      hasChhatralaya: false,
      chhatralayas: [{ name: "", from: "", to: "" }],
      hasVidyamandir: false,
      vidyamandirs: [{ name: "", from: "", to: "" }],
      registeredKaryakar: [{ activity: "", designation: "", details: "" }],
      swayamsevak: [
        { mandir: "", department: "", from: "", to: "", santNirdeshak: "", remark: "" },
      ],
      utsavSeva: [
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
    other: {
      talents: [{ talent: "", grade: "", detail: "", experience: "" }],
      achievements: [{ category: "", otherAchievement: "", remarks: "" }],
      preferredLanguage: "",
      languageProficiency: [
        {
          language: "",
          listening: "Good",
          reading: "Good",
          speaking: "Good",
          writing: "Good",
        },
      ],
    },
  });

  // Always default to Latest Batch from BatchStore (/api/batches)
  useEffect(() => {
    if (batches.length > 0) {
      const codes = batches.map((b) => b.code);
      setBatchOptions(codes);
      const latestCode = codes[0];
      setForm((prev: any) => ({
        ...prev,
        talimBatch: prev.talimBatch || latestCode || selectedBatch || "",
      }));
    } else {
      fetch("/api/batches")
        .then((r) => r.json())
        .then((data) => {
          const codes = Array.isArray(data?.items)
            ? data.items.map((b: any) => String(b.code))
            : [];
          setBatchOptions(codes);
          const latestCode = data?.latestBatch || codes[0] || "";
          if (latestCode) {
            setForm((prev: any) => ({
              ...prev,
              talimBatch: prev.talimBatch || latestCode,
            }));
          }
        })
        .catch(() => {});
    }
  }, [batches, selectedBatch]);

  // Fetch all Indian Cities directly from 3rd-party CountriesNow API
  useEffect(() => {
    setCitiesLoading(true);
    fetch("https://countriesnow.space/api/v0.1/countries/cities", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ country: "India" }),
    })
      .then((r) => r.json())
      .then((json) => {
        if (!json?.error && Array.isArray(json?.data)) {
          const uniqueSorted = Array.from(new Set<string>(json.data)).sort();
          setApiCities(uniqueSorted);
        }
      })
      .catch(() => toast.error("Could not load cities list from external API."))
      .finally(() => setCitiesLoading(false));
  }, []);

  // Load initial master lists
  useEffect(() => {
    const categories = [
      "CASTE",
      "CATEGORY",
      "BLOOD_GROUP",
      "KSHETRA",
      "DEGREE",
      "EMPLOYMENT_SPECIALIZATION",
      "RELATIONSHIP",
      "CHHATRALAYA",
      "VIDYAMANDIR",
      "KARYAKAR_ACTIVITY",
      "DESIGNATION",
      "ACHIEVEMENT",
      "PREFERRED_LANGUAGE",
      "LANGUAGE",
    ];
    Promise.all(
      categories.map((cat) =>
        fetch(`/api/masters/${cat}`)
          .then((r) => r.json())
          .then((data) => [cat, Array.isArray(data) ? data : []])
      )
    ).then((entries) => setMasters(Object.fromEntries(entries)));
  }, []);

  const appendMaster = (cat: string, item: any) => {
    setMasters((prev) => ({ ...prev, [cat]: [...(prev[cat] || []), item] }));
  };

  // Dependency Step 1: Select City -> Fetch Areas, Pincodes, Taluka, District, State from India Post API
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
          state: "",
        },
      },
    }));

    if (!cityName) {
      setApiAreas([]);
      return;
    }

    setAreasLoading(true);
    try {
      const res = await fetch(
        `https://api.postalpincode.in/postoffice/${encodeURIComponent(cityName)}`
      );
      const json = await res.json();
      const postOffices = json?.[0]?.PostOffice;

      if (json?.[0]?.Status === "Success" && Array.isArray(postOffices) && postOffices.length > 0) {
        const areas: ApiAreaOption[] = postOffices.map((po: any) => ({
          name: po.Name,
          pincode: po.Pincode,
          taluka:
            po.Block && po.Block !== "NA" ? po.Block : po.Division || cityName,
          district: po.District || cityName,
          state: po.State || "",
          country: po.Country || "India",
        }));
        setApiAreas(areas);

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
              state: first.state,
              country: first.country,
              pincode: first.pincode,
            },
          },
        }));
      } else {
        setApiAreas([]);
      }
    } catch {
      setApiAreas([]);
    } finally {
      setAreasLoading(false);
    }
  };

  // Dependency Step 2: Select City Area -> Auto-fill exact Pincode, Taluka, District, State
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
          country: matched?.country || prev.addresses.current.country,
        },
      },
    }));
  };

  // Reverse Dependency: Typing a 6-digit Pincode calls India Post API directly
  const handlePincodeChange = async (rawVal: string) => {
    const pin = rawVal.replace(/\D/g, "").slice(0, 6);
    setForm((prev: any) => ({
      ...prev,
      addresses: {
        ...prev.addresses,
        current: { ...prev.addresses.current, pincode: pin },
      },
    }));

    if (pin.length === 6) {
      setPincodeLoading(true);
      try {
        const res = await fetch(`https://api.postalpincode.in/pincode/${pin}`);
        const data = await res.json();
        const postOffices = data?.[0]?.PostOffice;
        if (data?.[0]?.Status === "Success" && Array.isArray(postOffices) && postOffices.length > 0) {
          const po = postOffices[0];
          const mappedAreas: ApiAreaOption[] = postOffices.map((item: any) => ({
            name: item.Name,
            pincode: item.Pincode,
            taluka:
              item.Block && item.Block !== "NA"
                ? item.Block
                : item.Division || item.District,
            district: item.District || "",
            state: item.State || "",
            country: item.Country || "India",
          }));
          setApiAreas(mappedAreas);

          setForm((prev: any) => ({
            ...prev,
            addresses: {
              ...prev.addresses,
              current: {
                ...prev.addresses.current,
                pincode: pin,
                cityVillage: prev.addresses.current.cityVillage || po.District || "",
                cityArea: prev.addresses.current.cityArea || po.Name || "",
                taluka:
                  po.Block && po.Block !== "NA"
                    ? po.Block
                    : po.Division || prev.addresses.current.taluka,
                district: po.District || prev.addresses.current.district,
                state: po.State || prev.addresses.current.state,
                country: po.Country || "India",
              },
            },
          }));
        }
      } catch {
        // Allow manual entry if offline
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
              santNirdeshak: meta.santNirdeshak || prev.addresses.current.santNirdeshak,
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
            talimSantNirdeshak: meta.santNirdeshak || prev.addresses.talimSantNirdeshak,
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
          submittedSantNirdeshak: meta.santNirdeshak || prev.addresses.submittedSantNirdeshak,
          submittedNirdeshak: meta.nirdeshak || prev.addresses.submittedNirdeshak,
          submittedMandir: meta.mandir || prev.addresses.submittedMandir,
        },
      };
    });
  };

  // Lookup Inspired-By YTK Sevak
  const handleLookupSevak = async () => {
    if (!lookupQuery.trim()) return;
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
        toast.info("No existing Sevak found with that YTK ID or Mobile Number.");
      }
    } catch {
      toast.error("Failed to look up Sevak details.");
    }
  };

  // Dependent Degree -> Specialization fetch
  const handleDegreeChange = async (idx: number, degreeId: string) => {
    const updated = [...form.educations];
    updated[idx] = { ...updated[idx], degree: degreeId, specialization: "" };
    setForm({ ...form, educations: updated });

    if (degreeId) {
      const specs = await fetch(
        `/api/masters/SPECIALIZATION?parentId=${degreeId}`
      ).then((r) => r.json());
      setSpecializations((prev) => ({
        ...prev,
        [idx]: Array.isArray(specs) ? specs : [],
      }));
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

  // Instant Backend Status Save
  const handleStatusChange = async (newStatus: string) => {
    setForm((prev: any) => ({ ...prev, status: newStatus }));
    if (savedSevakId) {
      await fetch(`/api/sevaks/${savedSevakId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
    }
  };

  // Step Validation
  const isStepValid = () => {
    if (step === 0) {
      const p = form.personal;
      return Boolean(
        form.talimBatch &&
          String(form.rollNumber || "").trim() &&
          p.firstName.trim() &&
          p.middleName.trim() &&
          p.lastName.trim() &&
          p.birthDate &&
          form.addresses.talimKshetra &&
          form.addresses.submittedFromKshetra
      );
    }
    if (step === 3) {
      const c1 = form.contact.primary;
      const expectedDigits = COUNTRY_RULES[c1.countryCode]?.digits || 10;
      return c1.mobileNo.length === expectedDigits;
    }
    return true;
  };

  // Deferred Cloudinary Upload Helper (runs only on final form submit)
  const uploadSingleFile = async (
    fileOrUrl: File | string | null,
    folder: string
  ): Promise<string> => {
    if (!fileOrUrl) return "";
    if (typeof fileOrUrl === "string") return fileOrUrl;

    const fd = new FormData();
    fd.append("file", fileOrUrl);
    fd.append("folder", folder);

    const res = await fetch("/api/upload", {
      method: "POST",
      body: fd,
    });
    const data = await res.json();

    if (!res.ok || !data?.url) {
      throw new Error(data?.error || `Failed to upload ${fileOrUrl.name}`);
    }
    return data.url;
  };

  const handleFinalSubmit = async () => {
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

      const payload = {
        ...form,
        rollNumber: Number(form.rollNumber),
        personal: {
          ...form.personal,
          sevakPhotoUrl,
          latestPhotoUrl,
          height: form.personal.height
            ? parseFloat(form.personal.height)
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
      };

      const res = await fetch("/api/sevaks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const created = await res.json();

      if (!res.ok || !created?._id) {
        toast.error(created?.error || "Failed to save Sevak record.");
        return;
      }

      setSavedSevakId(created._id);
      toast.success(
        `Sevak (Roll #${created.rollNumber || form.rollNumber}) registered successfully!`,
        { duration: 2500 }
      );
      router.push("/sevaks");
    } catch (err: any) {
      toast.error(err?.message || "Error uploading files or saving registration.");
    } finally {
      setSubmitting(false);
      setSubmitStatus("");
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Page Title */}
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-slate-900">New registration</h1>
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
                onClick={() => idx <= step && setStep(idx)}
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
                    className={`text-xs font-semibold truncate ${
                      isCurrent
                        ? "text-blue-700"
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
              {/* Talim Batch fetched from BatchStore and defaulted to Latest Batch */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Talim Batch *
                </label>
                <Select
                  value={form.talimBatch}
                  onValueChange={(val) => val && setForm({ ...form, talimBatch: val })}
                >
                  <SelectTrigger className="h-10 w-full rounded-lg border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 cursor-pointer">
                    <SelectValue placeholder="Select Talim Batch">
                      {form.talimBatch ? `Batch ${form.talimBatch}` : "Select Talim Batch"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent
                    sideOffset={4}
                    className="z-50 rounded-xl border-slate-200 bg-white shadow-xl"
                  >
                    {batchOptions.length === 0 ? (
                      <SelectItem value="NO_BATCH" disabled className="text-xs text-slate-400">
                        No batches found — create one in top menu
                      </SelectItem>
                    ) : (
                      batchOptions.map((code, idx) => (
                        <SelectItem
                          key={code}
                          value={code}
                          className="text-sm font-medium cursor-pointer"
                        >
                          Batch {code} {idx === 0 ? "(Latest)" : ""}
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
              </div>

              {/* Roll Number */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Roll Number *
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  placeholder="e.g. 101"
                  value={form.rollNumber}
                  onChange={(e) =>
                    setForm({ ...form, rollNumber: e.target.value })
                  }
                  className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  First Name *
                </label>
                <input
                  type="text"
                  required
                  value={form.personal.firstName}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      personal: {
                        ...form.personal,
                        firstName: sanitizeName(e.target.value),
                      },
                    })
                  }
                  className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Middle Name *
                </label>
                <input
                  type="text"
                  required
                  value={form.personal.middleName}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      personal: {
                        ...form.personal,
                        middleName: sanitizeName(e.target.value),
                      },
                    })
                  }
                  className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Last Name *
                </label>
                <input
                  type="text"
                  required
                  value={form.personal.lastName}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      personal: {
                        ...form.personal,
                        lastName: sanitizeName(e.target.value),
                      },
                    })
                  }
                  className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>

              {/* Simplified 3-Dropdown DOB Picker (Day / Month / Year) */}
              <FastDobPicker
                value={form.personal.birthDate}
                onChange={(iso) =>
                  setForm({
                    ...form,
                    personal: { ...form.personal, birthDate: iso },
                  })
                }
              />

              <SmartDropdown
                label="Caste"
                category="CASTE"
                options={masters.CASTE || []}
                value={form.personal.caste}
                onChange={(val) =>
                  setForm({ ...form, personal: { ...form.personal, caste: val } })
                }
                onOptionAdded={(item) => appendMaster("CASTE", item)}
              />
              <SmartDropdown
                label="Category"
                category="CATEGORY"
                options={masters.CATEGORY || []}
                value={form.personal.category}
                onChange={(val) =>
                  setForm({ ...form, personal: { ...form.personal, category: val } })
                }
                onOptionAdded={(item) => appendMaster("CATEGORY", item)}
              />
              <SmartDropdown
                label="Blood Group"
                category="BLOOD_GROUP"
                options={masters.BLOOD_GROUP || []}
                value={form.personal.bloodGroup}
                onChange={(val) =>
                  setForm({ ...form, personal: { ...form.personal, bloodGroup: val } })
                }
                onOptionAdded={(item) => appendMaster("BLOOD_GROUP", item)}
              />
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Gender
                </label>
                <select
                  value={form.personal.gender}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      personal: { ...form.personal, gender: e.target.value },
                    })
                  }
                  className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm cursor-pointer"
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Marital Status
                </label>
                <select
                  value={form.personal.maritalStatus}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      personal: { ...form.personal, maritalStatus: e.target.value },
                    })
                  }
                  className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm cursor-pointer"
                >
                  <option value="SINGLE">SINGLE</option>
                  <option value="MARRIED">MARRIED</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Height (ft, e.g., 5.8)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={form.personal.height}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      personal: { ...form.personal, height: e.target.value },
                    })
                  }
                  placeholder="5.8"
                  className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>

              {/* Goggles / Vision Checkbox */}
              <div className="space-y-1.5 flex flex-col justify-end">
                <label className="inline-flex items-center gap-2.5 h-10 rounded-lg border border-slate-300 bg-slate-50/70 px-3.5 text-xs font-semibold text-slate-800 cursor-pointer hover:bg-slate-100/80 transition">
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

          {/* Current Address & 3rd-Party API City -> Area -> Pincode Dependency Cycle */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-5">
            <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">
              Address & Kshetra Mapping
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              {/* English Current Address */}
              <div className="md:col-span-2 space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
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

              {/* 1. City / Village from 3rd-party CountriesNow API */}
              <SearchableLocationSelect
                label="City / Village"
                placeholder="Select City"
                options={apiCities}
                value={form.addresses.current.cityVillage}
                loading={citiesLoading}
                onChange={handleApiCitySelect}
              />

              {/* 2. City Area dependent on City via India Post API */}
              <SearchableLocationSelect
                label="City Area"
                placeholder={
                  form.addresses.current.cityVillage
                    ? "Select Area / Post Office"
                    : "Select City first"
                }
                options={Array.from(new Set(apiAreas.map((a) => a.name)))}
                value={form.addresses.current.cityArea}
                loading={areasLoading}
                disabled={!form.addresses.current.cityVillage}
                onChange={handleApiAreaSelect}
              />

              {/* 3. Pincode auto-filled by Area (or type 6 digits for reverse lookup) */}
              <div className="space-y-1.5">
                <label className="flex items-center justify-between text-xs font-semibold text-slate-700">
                  <span>Pincode</span>
                  {pincodeLoading && (
                    <span className="text-[10px] text-blue-600 font-medium">
                      Looking up...
                    </span>
                  )}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="Auto or enter 6-digit PIN"
                  value={form.addresses.current.pincode}
                  onChange={(e) => handlePincodeChange(e.target.value)}
                  className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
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
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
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
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  State
                </label>
                <input
                  type="text"
                  value={form.addresses.current.state}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      addresses: {
                        ...form.addresses,
                        current: {
                          ...form.addresses.current,
                          state: e.target.value,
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
                label="Current Kshetra"
                category="KSHETRA"
                options={masters.KSHETRA || []}
                value={form.addresses.current.kshetra}
                onChange={(val) => handleKshetraSelect(val, "current")}
                onOptionAdded={(item) => appendMaster("KSHETRA", item)}
              />
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Sant Nirdeshak
                </label>
                <input
                  type="text"
                  value={form.addresses.current.santNirdeshak}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      addresses: {
                        ...form.addresses,
                        current: {
                          ...form.addresses.current,
                          santNirdeshak: e.target.value,
                        },
                      },
                    })
                  }
                  className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Nirdeshak
                </label>
                <input
                  type="text"
                  value={form.addresses.current.nirdeshak}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      addresses: {
                        ...form.addresses,
                        current: {
                          ...form.addresses.current,
                          nirdeshak: e.target.value,
                        },
                      },
                    })
                  }
                  className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Mandir
                </label>
                <input
                  type="text"
                  value={form.addresses.current.mandir}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      addresses: {
                        ...form.addresses,
                        current: {
                          ...form.addresses.current,
                          mandir: e.target.value,
                        },
                      },
                    })
                  }
                  className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
            </div>

            {/* Address Clone Checkboxes */}
            <div className="flex flex-wrap gap-6 pt-2">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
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
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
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
                label="Talim Kshetra"
                category="KSHETRA"
                options={masters.KSHETRA || []}
                value={form.addresses.talimKshetra}
                onChange={(val) => handleKshetraSelect(val, "talim")}
                onOptionAdded={(item) => appendMaster("KSHETRA", item)}
                required
              />
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Sant Nirdeshak
                </label>
                <input
                  type="text"
                  value={form.addresses.talimSantNirdeshak}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      addresses: {
                        ...form.addresses,
                        talimSantNirdeshak: e.target.value,
                      },
                    })
                  }
                  className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Nirdeshak
                </label>
                <input
                  type="text"
                  value={form.addresses.talimNirdeshak}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      addresses: {
                        ...form.addresses,
                        talimNirdeshak: e.target.value,
                      },
                    })
                  }
                  className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Mandir
                </label>
                <input
                  type="text"
                  value={form.addresses.talimMandir}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      addresses: {
                        ...form.addresses,
                        talimMandir: e.target.value,
                      },
                    })
                  }
                  className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>

              <SmartDropdown
                label="Form Submitted from (Kshetra)"
                category="KSHETRA"
                options={masters.KSHETRA || []}
                value={form.addresses.submittedFromKshetra}
                onChange={(val) => handleKshetraSelect(val, "submitted")}
                onOptionAdded={(item) => appendMaster("KSHETRA", item)}
                required
              />
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Sant Nirdeshak
                </label>
                <input
                  type="text"
                  value={form.addresses.submittedSantNirdeshak}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      addresses: {
                        ...form.addresses,
                        submittedSantNirdeshak: e.target.value,
                      },
                    })
                  }
                  className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Nirdeshak
                </label>
                <input
                  type="text"
                  value={form.addresses.submittedNirdeshak}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      addresses: {
                        ...form.addresses,
                        submittedNirdeshak: e.target.value,
                      },
                    })
                  }
                  className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Mandir
                </label>
                <input
                  type="text"
                  value={form.addresses.submittedMandir}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      addresses: {
                        ...form.addresses,
                        submittedMandir: e.target.value,
                      },
                    })
                  }
                  className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
            </div>
          </div>

          {/* Satsangi Referee & Inspired By */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-5">
            <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">
              Satsangi Referee & Inspired By
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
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

              <SearchableLocationSelect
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

              <PhoneInput
                label="Referee Mobile No."
                countryCode={form.referee.countryCode}
                mobileNo={form.referee.mobileNo}
                onCountryChange={(c) =>
                  setForm({
                    ...form,
                    referee: { ...form.referee, countryCode: c },
                  })
                }
                onNumberChange={(n) =>
                  setForm({
                    ...form,
                    referee: { ...form.referee, mobileNo: n },
                  })
                }
              />
            </div>

            {/* Inspired By 4 Checkboxes */}
            <div className="space-y-4 pt-3 border-t border-slate-100">
              <p className="text-xs font-bold text-slate-700">Inspired By</p>
              <div className="flex flex-wrap gap-6">
                {[
                  { key: "ytkSevak", label: "YTK Sevak" },
                  { key: "sant", label: "Sant" },
                  { key: "bapa", label: "Bapa" },
                  { key: "other", label: "Other" },
                ].map((opt) => (
                  <label
                    key={opt.key}
                    className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer"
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

              {/* 1. YTK Sevak Lookup */}
              {form.inspiredBy.ytkSevak.selected && (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex flex-wrap items-end gap-3">
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-600">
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
                    <div className="flex-1 min-w-[200px] space-y-1">
                      <label className="text-[11px] font-semibold text-slate-600">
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
                      onClick={handleLookupSevak}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
                    >
                      <Search className="w-3.5 h-3.5" />
                      Fetch Details
                    </button>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                    <div>
                      <span className="text-slate-400 block">YTK ID</span>
                      <span className="font-semibold">
                        {form.inspiredBy.ytkSevak.ytkId || "—"}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Name</span>
                      <span className="font-semibold">
                        {form.inspiredBy.ytkSevak.name || "—"}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">City</span>
                      <span className="font-semibold">
                        {form.inspiredBy.ytkSevak.city || "—"}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Mobile Number</span>
                      <span className="font-semibold">
                        {form.inspiredBy.ytkSevak.mobileNo || "—"}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* 2. Sant */}
              {form.inspiredBy.sant.selected && (
                <div className="max-w-md">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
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
                            className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer"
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
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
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

              {/* 4. Other */}
              {form.inspiredBy.other.selected && (
                <div className="max-w-lg">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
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

            {form.educations.map((edu: any, idx: number) => (
              <div
                key={idx}
                className="grid grid-cols-1 md:grid-cols-4 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200"
              >
                <SmartDropdown
                  label="Degree"
                  category="DEGREE"
                  options={masters.DEGREE || []}
                  value={edu.degree}
                  onChange={(val) => handleDegreeChange(idx, val)}
                  onOptionAdded={(item) => appendMaster("DEGREE", item)}
                />
                <SmartDropdown
                  label="Specialization"
                  category="SPECIALIZATION"
                  parentId={edu.degree}
                  options={specializations[idx] || []}
                  value={edu.specialization}
                  onChange={(val) => {
                    const next = [...form.educations];
                    next[idx].specialization = val;
                    setForm({ ...form, educations: next });
                  }}
                  onOptionAdded={(item) =>
                    setSpecializations((prev) => ({
                      ...prev,
                      [idx]: [...(prev[idx] || []), item],
                    }))
                  }
                />
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Passout Year
                  </label>
                  <input
                    type="number"
                    placeholder="2026"
                    value={edu.passoutYear}
                    onChange={(e) => {
                      const next = [...form.educations];
                      next[idx].passoutYear = e.target.value;
                      setForm({ ...form, educations: next });
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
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
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
              </div>
            ))}
          </div>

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
                    employments: [
                      ...form.employments,
                      {
                        companyName: "",
                        jobRole: "",
                        fromYear: "",
                        toYear: "",
                        specialization: "",
                        remark: "",
                      },
                    ],
                  })
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add new Employment
              </button>
            </div>

            {form.employments.map((emp: any, idx: number) => (
              <div
                key={idx}
                className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200"
              >
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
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
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Job / Work Role
                  </label>
                  <input
                    type="text"
                    value={emp.jobRole}
                    onChange={(e) => {
                      const next = [...form.employments];
                      next[idx].jobRole = e.target.value;
                      setForm({ ...form, employments: next });
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <SmartDropdown
                  label="Specialization"
                  category="EMPLOYMENT_SPECIALIZATION"
                  options={masters.EMPLOYMENT_SPECIALIZATION || []}
                  value={emp.specialization}
                  onChange={(val) => {
                    const next = [...form.employments];
                    next[idx].specialization = val;
                    setForm({ ...form, employments: next });
                  }}
                  onOptionAdded={(item) =>
                    appendMaster("EMPLOYMENT_SPECIALIZATION", item)
                  }
                />
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Experience From (Year)
                  </label>
                  <input
                    type="number"
                    placeholder="2023"
                    value={emp.fromYear}
                    onChange={(e) => {
                      const next = [...form.employments];
                      next[idx].fromYear = e.target.value;
                      setForm({ ...form, employments: next });
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Experience To (Year)
                  </label>
                  <input
                    type="number"
                    placeholder="2025"
                    value={emp.toYear}
                    onChange={(e) => {
                      const next = [...form.employments];
                      next[idx].toYear = e.target.value;
                      setForm({ ...form, employments: next });
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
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
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
              </div>
            ))}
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
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Family Member
            </button>
          </div>

          {form.familyMembers.map((fam: any, idx: number) => (
            <div
              key={idx}
              className="grid grid-cols-1 md:grid-cols-4 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200"
            >
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Satsangi / Gunbhavi
                </label>
                <select
                  value={fam.satsangStatus}
                  onChange={(e) => {
                    const next = [...form.familyMembers];
                    next[idx].satsangStatus = e.target.value;
                    setForm({ ...form, familyMembers: next });
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm cursor-pointer"
                >
                  <option value="Satsangi">Satsangi</option>
                  <option value="Gunbhavi">Gunbhavi</option>
                </select>
              </div>
              <SmartDropdown
                label="Relationship"
                category="RELATIONSHIP"
                options={masters.RELATIONSHIP || []}
                value={fam.relationship}
                onChange={(val) => {
                  const next = [...form.familyMembers];
                  next[idx].relationship = val;
                  setForm({ ...form, familyMembers: next });
                }}
                onOptionAdded={(item) => appendMaster("RELATIONSHIP", item)}
              />
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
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
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <PhoneInput
                label="Mobile Number"
                countryCode={fam.countryCode}
                mobileNo={fam.mobileNo}
                onCountryChange={(c) => {
                  const next = [...form.familyMembers];
                  next[idx].countryCode = c;
                  setForm({ ...form, familyMembers: next });
                }}
                onNumberChange={(n) => {
                  const next = [...form.familyMembers];
                  next[idx].mobileNo = n;
                  setForm({ ...form, familyMembers: next });
                }}
              />
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Email
                </label>
                <input
                  type="email"
                  value={fam.email}
                  onChange={(e) => {
                    const next = [...form.familyMembers];
                    next[idx].email = e.target.value;
                    setForm({ ...form, familyMembers: next });
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <CalendarPicker
                label="Birth Date (Optional)"
                value={fam.birthDate}
                onChangeSingle={(iso) => {
                  const next = [...form.familyMembers];
                  next[idx].birthDate = iso;
                  setForm({ ...form, familyMembers: next });
                }}
              />
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Occupation
                </label>
                <select
                  value={fam.occupation}
                  onChange={(e) => {
                    const next = [...form.familyMembers];
                    next[idx].occupation = e.target.value;
                    setForm({ ...form, familyMembers: next });
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm cursor-pointer"
                >
                  <option value="Retired">Retired</option>
                  <option value="Job">Job</option>
                  <option value="Business / Farming">Business / Farming</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              {fam.occupation === "Job" && (
                <>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700">
                      Industry Type
                    </label>
                    <input
                      type="text"
                      value={fam.industryType}
                      onChange={(e) => {
                        const next = [...form.familyMembers];
                        next[idx].industryType = e.target.value;
                        setForm({ ...form, familyMembers: next });
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700">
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
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                </>
              )}
              {fam.occupation === "Business / Farming" && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    If Business, then which?
                  </label>
                  <input
                    type="text"
                    value={fam.businessType}
                    onChange={(e) => {
                      const next = [...form.familyMembers];
                      next[idx].businessType = e.target.value;
                      setForm({ ...form, familyMembers: next });
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
              )}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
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
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
            </div>
          ))}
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
                <PhoneInput
                  label="Mobile Number"
                  required={i === 0}
                  countryCode={form.contact[slot].countryCode}
                  mobileNo={form.contact[slot].mobileNo}
                  onCountryChange={(c) =>
                    setForm({
                      ...form,
                      contact: {
                        ...form.contact,
                        [slot]: { ...form.contact[slot], countryCode: c },
                      },
                    })
                  }
                  onNumberChange={(n) =>
                    setForm({
                      ...form,
                      contact: {
                        ...form.contact,
                        [slot]: { ...form.contact[slot], mobileNo: n },
                      },
                    })
                  }
                />
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Email ID
                  </label>
                  <input
                    type="email"
                    value={form.contact[slot].email}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        contact: {
                          ...form.contact,
                          [slot]: {
                            ...form.contact[slot],
                            email: e.target.value,
                          },
                        },
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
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
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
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
                <label className="block text-xs font-semibold text-slate-700">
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
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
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
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            {/* Chhatralaya Radio + Fields */}
            <div className="space-y-3 pt-3 border-t border-slate-100">
              <div className="flex items-center gap-6">
                <span className="text-xs font-bold text-slate-700">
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
                      onChange={() =>
                        setForm({
                          ...form,
                          satsang: { ...form.satsang, hasChhatralaya: val },
                        })
                      }
                      className="cursor-pointer"
                    />
                    {val ? "Yes" : "No"}
                  </label>
                ))}
              </div>
              {form.satsang.hasChhatralaya &&
                form.satsang.chhatralayas.map((ch: any, idx: number) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 md:grid-cols-2 gap-4 p-3 rounded-xl bg-slate-50"
                  >
                    <SmartDropdown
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
                      onOptionAdded={(item) => appendMaster("CHHATRALAYA", item)}
                    />
                    <CalendarPicker
                      label="Duration (From - To)"
                      mode="range"
                      fromValue={ch.from}
                      toValue={ch.to}
                      onChangeRange={(f, t) => {
                        const next = [...form.satsang.chhatralayas];
                        next[idx].from = f;
                        next[idx].to = t;
                        setForm({
                          ...form,
                          satsang: { ...form.satsang, chhatralayas: next },
                        });
                      }}
                    />
                  </div>
                ))}
            </div>

            {/* Vidyamandir Radio + Multiple Records */}
            <div className="space-y-3 pt-3 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-6">
                  <span className="text-xs font-bold text-slate-700">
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
                        onChange={() =>
                          setForm({
                            ...form,
                            satsang: { ...form.satsang, hasVidyamandir: val },
                          })
                        }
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
                    className="text-xs font-semibold text-blue-600 cursor-pointer"
                  >
                    + Add New Vidyamandir
                  </button>
                )}
              </div>
              {form.satsang.hasVidyamandir &&
                form.satsang.vidyamandirs.map((vm: any, idx: number) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 md:grid-cols-2 gap-4 p-3 rounded-xl bg-slate-50"
                  >
                    <SmartDropdown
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
                      onOptionAdded={(item) => appendMaster("VIDYAMANDIR", item)}
                    />
                    <CalendarPicker
                      label="Duration (From - To)"
                      mode="range"
                      fromValue={vm.from}
                      toValue={vm.to}
                      onChangeRange={(f, t) => {
                        const next = [...form.satsang.vidyamandirs];
                        next[idx].from = f;
                        next[idx].to = t;
                        setForm({
                          ...form,
                          satsang: { ...form.satsang, vidyamandirs: next },
                        });
                      }}
                    />
                  </div>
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
                className="text-xs font-semibold text-blue-600 cursor-pointer"
              >
                + Add New Satsang Seva
              </button>
            </div>
            {form.satsang.registeredKaryakar.map((rk: any, idx: number) => (
              <div
                key={idx}
                className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end p-3 rounded-xl bg-slate-50"
              >
                <SmartDropdown
                  label="Activity"
                  category="KARYAKAR_ACTIVITY"
                  options={masters.KARYAKAR_ACTIVITY || []}
                  value={rk.activity}
                  onChange={(val) => {
                    const next = [...form.satsang.registeredKaryakar];
                    next[idx].activity = val;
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
                  label="Designation"
                  category="DESIGNATION"
                  options={masters.DESIGNATION || []}
                  value={rk.designation}
                  onChange={(val) => {
                    const next = [...form.satsang.registeredKaryakar];
                    next[idx].designation = val;
                    setForm({
                      ...form,
                      satsang: { ...form.satsang, registeredKaryakar: next },
                    });
                  }}
                  onOptionAdded={(item) => appendMaster("DESIGNATION", item)}
                />
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Details
                  </label>
                  <input
                    type="text"
                    value={rk.details}
                    onChange={(e) => {
                      const next = [...form.satsang.registeredKaryakar];
                      next[idx].details = e.target.value;
                      setForm({
                        ...form,
                        satsang: { ...form.satsang, registeredKaryakar: next },
                      });
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const next = form.satsang.registeredKaryakar.filter(
                      (_: any, i: number) => i !== idx
                    );
                    setForm({
                      ...form,
                      satsang: { ...form.satsang, registeredKaryakar: next },
                    });
                  }}
                  className="p-2 text-rose-500 hover:bg-rose-50 rounded-lg w-fit cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}

            {/* 5.4 Utsav - Samaiya Seva */}
            <h2 className="text-sm font-bold text-slate-900 pt-4 border-t border-slate-100">
              5.4 Utsav - Samaiya Seva
            </h2>
            {form.satsang.utsavSeva.map((ut: any, idx: number) => (
              <div
                key={idx}
                className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 rounded-xl bg-slate-50"
              >
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Utsav Name
                  </label>
                  <input
                    type="text"
                    value={ut.utsavName}
                    onChange={(e) => {
                      const next = [...form.satsang.utsavSeva];
                      next[idx].utsavName = e.target.value;
                      setForm({
                        ...form,
                        satsang: { ...form.satsang, utsavSeva: next },
                      });
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Department
                  </label>
                  <input
                    type="text"
                    value={ut.department}
                    onChange={(e) => {
                      const next = [...form.satsang.utsavSeva];
                      next[idx].department = e.target.value;
                      setForm({
                        ...form,
                        satsang: { ...form.satsang, utsavSeva: next },
                      });
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Seva Role
                  </label>
                  <div className="flex gap-4 pt-2">
                    {["Skilled", "Swayam Sevak"].map((roleOpt) => (
                      <label
                        key={roleOpt}
                        className="inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer"
                      >
                        <input
                          type="radio"
                          checked={ut.roleType === roleOpt}
                          onChange={() => {
                            const next = [...form.satsang.utsavSeva];
                            next[idx].roleType = roleOpt;
                            if (roleOpt === "Swayam Sevak")
                              next[idx].skillDetails = "";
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
                      value={ut.skillDetails}
                      onChange={(val) => {
                        const next = [...form.satsang.utsavSeva];
                        next[idx].skillDetails = val;
                        setForm({
                          ...form,
                          satsang: { ...form.satsang, utsavSeva: next },
                        });
                      }}
                    />
                  </div>
                )}
              </div>
            ))}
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
                6.1 Talent & 6.2 Achievement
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
                className="text-xs font-semibold text-blue-600 cursor-pointer"
              >
                + Add New Talent
              </button>
            </div>

            {form.other.talents.map((tal: any, idx: number) => (
              <div
                key={idx}
                className="grid grid-cols-1 md:grid-cols-4 gap-3 p-3 rounded-xl bg-slate-50"
              >
                <input
                  placeholder="Talent (e.g. Tabla)"
                  value={tal.talent}
                  onChange={(e) => {
                    const next = [...form.other.talents];
                    next[idx].talent = e.target.value;
                    setForm({ ...form, other: { ...form.other, talents: next } });
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <input
                  placeholder="Grade"
                  value={tal.grade}
                  onChange={(e) => {
                    const next = [...form.other.talents];
                    next[idx].grade = e.target.value;
                    setForm({ ...form, other: { ...form.other, talents: next } });
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <input
                  placeholder="Detail"
                  value={tal.detail}
                  onChange={(e) => {
                    const next = [...form.other.talents];
                    next[idx].detail = e.target.value;
                    setForm({ ...form, other: { ...form.other, talents: next } });
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <input
                  placeholder="Years / Months of Experience"
                  value={tal.experience}
                  onChange={(e) => {
                    const next = [...form.other.talents];
                    next[idx].experience = e.target.value;
                    setForm({ ...form, other: { ...form.other, talents: next } });
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                />
              </div>
            ))}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-slate-100">
              <SmartDropdown
                label="Achievement Category"
                category="ACHIEVEMENT"
                options={masters.ACHIEVEMENT || []}
                value={form.other.achievements[0]?.category || ""}
                onChange={(val) => {
                  const next = [...form.other.achievements];
                  next[0].category = val;
                  setForm({
                    ...form,
                    other: { ...form.other, achievements: next },
                  });
                }}
                onOptionAdded={(item) => appendMaster("ACHIEVEMENT", item)}
              />
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Other Achievement
                </label>
                <input
                  type="text"
                  value={form.other.achievements[0]?.otherAchievement || ""}
                  onChange={(e) => {
                    const next = [...form.other.achievements];
                    next[0].otherAchievement = e.target.value;
                    setForm({
                      ...form,
                      other: { ...form.other, achievements: next },
                    });
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Remarks
                </label>
                <input
                  type="text"
                  value={form.other.achievements[0]?.remarks || ""}
                  onChange={(e) => {
                    const next = [...form.other.achievements];
                    next[0].remarks = e.target.value;
                    setForm({
                      ...form,
                      other: { ...form.other, achievements: next },
                    });
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
          </div>

          {/* 6.3 Language Proficiency & 6.4 Sevak Status */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-5">
            <h2 className="text-sm font-bold text-slate-900">
              6.3 Language Proficiency & 6.4 Sevak Status
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <SmartDropdown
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
              <SmartDropdown
                label="Language Name"
                category="LANGUAGE"
                options={masters.LANGUAGE || []}
                value={form.other.languageProficiency[0]?.language || ""}
                onChange={(val) => {
                  const next = [...form.other.languageProficiency];
                  next[0].language = val;
                  setForm({
                    ...form,
                    other: { ...form.other, languageProficiency: next },
                  });
                }}
                onOptionAdded={(item) => appendMaster("LANGUAGE", item)}
              />
            </div>

            {/* 4x4 Radio Matrix */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
              {(["listening", "reading", "speaking", "writing"] as const).map(
                (skill) => (
                  <div key={skill} className="space-y-2">
                    <p className="text-xs font-bold capitalize text-slate-800">
                      {skill}
                    </p>
                    {["Very Good", "Good", "Poor", "Very Poor"].map((level) => (
                      <label
                        key={level}
                        className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer"
                      >
                        <input
                          type="radio"
                          name={`lang_${skill}`}
                          checked={
                            form.other.languageProficiency[0]?.[skill] === level
                          }
                          onChange={() => {
                            const next = [...form.other.languageProficiency];
                            next[0][skill] = level;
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

            {/* 6.4 Sevak Status */}
            <div className="pt-4 border-t border-slate-100 space-y-2">
              <p className="text-xs font-bold text-slate-800">
                6.4 Sevak Status (Auto-syncs active status)
              </p>
              <div className="flex flex-wrap gap-6">
                {["Not Arrived", "Arrived", "Not Complete"].map((st) => (
                  <label
                    key={st}
                    className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer"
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
          </div>
        </div>
      )}

      {/* Wizard Footer Controls */}
      <div className="flex items-center justify-between pt-2">
        <button
          type="button"
          disabled={step === 0 || submitting}
          onClick={() => setStep(step - 1)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Previous
        </button>

        {step < STEPS.length - 1 ? (
          <button
            type="button"
            disabled={!isStepValid()}
            onClick={() => setStep(step + 1)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
          >
            Next Step
            <ArrowRight className="w-4 h-4" />
          </button>
        ) : (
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
        )}
      </div>
    </div>
  );
}