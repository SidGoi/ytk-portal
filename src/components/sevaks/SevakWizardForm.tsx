"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { SmartDropdown } from "@/components/ui/SmartDropdown";
import { GujaratiInput } from "@/components/ui/GujaratiInput";
import { FileUploader } from "@/components/ui/FileUploader";
import { PhoneInput, COUNTRY_RULES } from "@/components/ui/PhoneInput";
import { CalendarPicker } from "@/components/ui/CalendarPicker";
import { AppSelect } from "@/components/ui/AppSelect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Plus, Trash2, Check, ArrowRight, ArrowLeft, Search, Loader2 } from "lucide-react";

const STEPS = [
  "Personal",
  "Education / Employment",
  "Family",
  "Contact",
  "Satsang",
  "Other",
];

const sanitizeName = (val: string) => val.replace(/[0-9]/g, "");

const DEFAULT_FORM = {
  talimBatch: "",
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
    lensNumber: "",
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
    ytkSevak: { selected: false, lookupMode: "YTK ID", ytkId: "", name: "", city: "", mobileNo: "" },
    sant: { selected: false, santName: "" },
    bapa: { selected: false, interactions: [] as any[] },
    other: { selected: false, note: "" },
  },
  educations: [{ degree: "", specialization: "", passoutYear: "", remark: "" }],
  employments: [{ companyName: "", jobRole: "", fromYear: "", toYear: "", specialization: "", remark: "" }],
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
    swayamsevak: [{ mandir: "", department: "", from: "", to: "", santNirdeshak: "", remark: "" }],
    utsavSeva: [{ utsavName: "", department: "", roleType: "Swayam Sevak", skillDetails: "", santName: "", days: "" }],
  },
  other: {
    talents: [{ talent: "", grade: "", detail: "", experience: "" }],
    achievements: [{ category: "", otherAchievement: "", remarks: "" }],
    preferredLanguage: "",
    languageProficiency: [
      { language: "", listening: "Good", reading: "Good", speaking: "Good", writing: "Good" },
    ],
  },
};

export function SevakWizardForm({ initialData }: { initialData?: any }) {
  const router = useRouter();
  const isEditMode = Boolean(initialData?._id);

  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [savedSevakId, setSavedSevakId] = useState<string | null>(initialData?._id || null);
  const [generatedYtkId, setGeneratedYtkId] = useState<string>(
    initialData?.ytkId || "Auto-generated on Save"
  );

  const [masters, setMasters] = useState<Record<string, any[]>>({});
  const [cityAreas, setCityAreas] = useState<any[]>([]);
  const [filteredKshetras, setFilteredKshetras] = useState<any[]>([]);
  const [specializations, setSpecializations] = useState<Record<number, any[]>>({});
  const [lookupQuery, setLookupQuery] = useState("");

  const [form, setForm] = useState<any>(() =>
    initialData
      ? {
          ...DEFAULT_FORM,
          ...initialData,
          personal: {
            ...DEFAULT_FORM.personal,
            ...initialData.personal,
            height: initialData.personal?.height ?? "",
            lensNumber: initialData.personal?.lensNumber ?? "",
          },
          addresses: {
            ...DEFAULT_FORM.addresses,
            ...initialData.addresses,
            current: { ...DEFAULT_FORM.addresses.current, ...initialData.addresses?.current },
          },
          contact: {
            primary: { ...DEFAULT_FORM.contact.primary, ...initialData.contact?.primary },
            secondary: { ...DEFAULT_FORM.contact.secondary, ...initialData.contact?.secondary },
          },
        }
      : DEFAULT_FORM
  );

  useEffect(() => {
    const categories = [
      "TALIM_BATCH",
      "CASTE",
      "CATEGORY",
      "BLOOD_GROUP",
      "CITY_VILLAGE",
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

  const handleCityChange = async (cityId: string) => {
    const cityObj = (masters.CITY_VILLAGE || []).find((c) => c._id === cityId);
    setForm((prev: any) => ({
      ...prev,
      addresses: {
        ...prev.addresses,
        current: {
          ...prev.addresses.current,
          cityVillage: cityId,
          cityArea: "",
          kshetra: "",
          taluka: cityObj?.metadata?.talukaName || "",
          district: cityObj?.metadata?.districtName || "",
          state: cityObj?.metadata?.stateName || "",
          country: cityObj?.metadata?.countryName || "India",
        },
      },
    }));

    if (cityId) {
      const [areasRes, kshetraRes] = await Promise.all([
        fetch(`/api/masters/CITY_AREA?parentId=${cityId}`).then((r) => r.json()),
        fetch(`/api/masters/KSHETRA?parentId=${cityId}`).then((r) => r.json()),
      ]);
      setCityAreas(Array.isArray(areasRes) ? areasRes : []);
      setFilteredKshetras(
        Array.isArray(kshetraRes) && kshetraRes.length > 0 ? kshetraRes : masters.KSHETRA || []
      );
    }
  };

  const handleKshetraSelect = (kshetraId: string, target: "current" | "talim" | "submitted") => {
    const allKshetras = [...filteredKshetras, ...(masters.KSHETRA || [])];
    const kObj = allKshetras.find((k) => k._id === kshetraId);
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
              santNirdeshak: meta.santNirdeshak || "",
              nirdeshak: meta.nirdeshak || "",
              mandir: meta.mandir || "",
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
            talimSantNirdeshak: meta.santNirdeshak || "",
            talimNirdeshak: meta.nirdeshak || "",
            talimMandir: meta.mandir || "",
          },
        };
      }
      return {
        ...prev,
        addresses: {
          ...prev.addresses,
          submittedFromKshetra: kshetraId,
          submittedSantNirdeshak: meta.santNirdeshak || "",
          submittedNirdeshak: meta.nirdeshak || "",
          submittedMandir: meta.mandir || "",
        },
      };
    });
  };

  const handleLookupSevak = async () => {
    if (!lookupQuery.trim()) return;
    const res = await fetch(`/api/sevaks/lookup?q=${encodeURIComponent(lookupQuery.trim())}`);
    const data = await res.json();
    if (data) {
      setForm((prev: any) => ({
        ...prev,
        inspiredBy: {
          ...prev.inspiredBy,
          ytkSevak: { ...prev.inspiredBy.ytkSevak, ...data },
        },
      }));
    } else {
      toast.error("No existing Sevak found with that YTK ID or Mobile Number.");
    }
  };

  const handleDegreeChange = async (idx: number, degreeId: string) => {
    const updated = [...form.educations];
    updated[idx] = { ...updated[idx], degree: degreeId, specialization: "" };
    setForm({ ...form, educations: updated });

    if (degreeId) {
      const specs = await fetch(`/api/masters/SPECIALIZATION?parentId=${degreeId}`).then((r) => r.json());
      setSpecializations((prev) => ({ ...prev, [idx]: Array.isArray(specs) ? specs : [] }));
    }
  };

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

  // Strict Step Validation (Locks Next button until required fields are filled)
  const isStepValid = () => {
    if (step === 0) {
      const p = form.personal;
      return Boolean(
        form.talimBatch &&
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

  const handleFinalSubmit = async () => {
    setSubmitting(true);
    const payload = {
      ...form,
      personal: {
        ...form.personal,
        height: form.personal.height !== "" ? parseFloat(form.personal.height) : undefined,
        lensNumber: form.personal.lensNumber !== "" ? parseFloat(form.personal.lensNumber) : 0,
      },
    };

    const url = isEditMode ? `/api/sevaks/${savedSevakId}` : "/api/sevaks";
    const method = isEditMode ? "PATCH" : "POST";

    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const saved = await res.json();
    setSubmitting(false);

    if (saved?._id) {
      setSavedSevakId(saved._id);
      setGeneratedYtkId(saved.ytkId);
      router.push("/sevaks");
      router.refresh();
    } else {
      toast.error(saved?.error || "Failed to save Sevak record.");
    }
  };

  const selectClass =
    "w-full h-9 rounded-md px-3 text-sm shadow-2xs";

  return (
    <div className="space-y-6">
      {/* Top Heading */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-slate-900">
          {isEditMode ? `Edit Sevak Profile` : "New registration"}
        </h1>
        <div className="rounded-xl bg-slate-900 text-white px-4 py-2 text-xs font-mono">
          System ID: <span className="font-semibold text-blue-400">{generatedYtkId}</span>
        </div>
      </div>

      {/* Clean Numbered Stepper with Line Progress (No top subtitle or numeric percentage) */}
      <Card className="border-slate-200/80 shadow-xs rounded-2xl bg-white">
        <CardContent className="p-4">
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
            {STEPS.map((label, idx) => {
              const isCompleted = idx < step;
              const isCurrent = idx === step;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => (isEditMode || idx <= step) && setStep(idx)}
                  className="flex flex-col gap-2 text-left cursor-pointer group"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-semibold transition ${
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
                        isCurrent ? "text-blue-700" : isCompleted ? "text-slate-800" : "text-slate-400"
                      }`}
                    >
                      {label}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        isCompleted ? "w-full bg-emerald-500" : isCurrent ? "w-1/2 bg-blue-600" : "w-0"
                      }`}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* STEP 1: PERSONAL INFORMATION */}
      {step === 0 && (
        <div className="space-y-6">
          <Card className="border-slate-200/80 shadow-xs rounded-2xl bg-white">
            <CardHeader className="pb-3 border-b border-slate-100">
              <CardTitle className="text-sm font-semibold text-slate-900">
                Personal Details &amp; Photos
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-5 space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <SmartDropdown
                  label="Talim Batch"
                  category="TALIM_BATCH"
                  options={masters.TALIM_BATCH || []}
                  value={form.talimBatch}
                  onChange={(val) => setForm({ ...form, talimBatch: val })}
                  onOptionAdded={(item) => appendMaster("TALIM_BATCH", item)}
                  required
                />
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-slate-700">Sevak System ID</Label>
                  <Input
                    readOnly
                    value={generatedYtkId}
                    className="bg-slate-100 font-mono text-slate-600 cursor-not-allowed"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-slate-700">First Name *</Label>
                  <Input
                    required
                    value={form.personal.firstName}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        personal: { ...form.personal, firstName: sanitizeName(e.target.value) },
                      })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-slate-700">Middle Name *</Label>
                  <Input
                    required
                    value={form.personal.middleName}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        personal: { ...form.personal, middleName: sanitizeName(e.target.value) },
                      })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-slate-700">Last Name *</Label>
                  <Input
                    required
                    value={form.personal.lastName}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        personal: { ...form.personal, lastName: sanitizeName(e.target.value) },
                      })
                    }
                  />
                </div>
                <CalendarPicker
                  label="Birth Date"
                  required
                  value={form.personal.birthDate}
                  onChangeSingle={(iso) =>
                    setForm({ ...form, personal: { ...form.personal, birthDate: iso } })
                  }
                />
                <SmartDropdown
                  label="Caste"
                  category="CASTE"
                  options={masters.CASTE || []}
                  value={form.personal.caste}
                  onChange={(val) => setForm({ ...form, personal: { ...form.personal, caste: val } })}
                  onOptionAdded={(item) => appendMaster("CASTE", item)}
                />
                <SmartDropdown
                  label="Category"
                  category="CATEGORY"
                  options={masters.CATEGORY || []}
                  value={form.personal.category}
                  onChange={(val) => setForm({ ...form, personal: { ...form.personal, category: val } })}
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
                  <Label className="text-xs font-medium text-slate-700">Gender</Label>
                  <AppSelect
                    value={form.personal.gender}
                    onValueChange={(v) =>
                      setForm({ ...form, personal: { ...form.personal, gender: v } })
                    }
                    className={selectClass}
                    options={[
                      { value: "Male", label: "Male" },
                      { value: "Female", label: "Female" },
                    ]}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-slate-700">Marital Status</Label>
                  <AppSelect
                    value={form.personal.maritalStatus}
                    onValueChange={(v) =>
                      setForm({
                        ...form,
                        personal: { ...form.personal, maritalStatus: v },
                      })
                    }
                    className={selectClass}
                    options={[
                      { value: "SINGLE", label: "SINGLE" },
                      { value: "MARRIED", label: "MARRIED" },
                    ]}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-slate-700">Height (ft, e.g., 5.8)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={form.personal.height}
                    onChange={(e) =>
                      setForm({ ...form, personal: { ...form.personal, height: e.target.value } })
                    }
                    placeholder="5.8"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-slate-700">Lens Number (Vision)</Label>
                  <Input
                    type="number"
                    step="0.25"
                    value={form.personal.lensNumber}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        personal: { ...form.personal, lensNumber: e.target.value },
                      })
                    }
                    placeholder="-1.5"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                <FileUploader
                  label="Sevak Photo"
                  accept="image/*"
                  folder="ytk/sevak_photos"
                  value={form.personal.sevakPhotoUrl}
                  onChange={(url) =>
                    setForm({ ...form, personal: { ...form.personal, sevakPhotoUrl: url } })
                  }
                />
                <FileUploader
                  label="Latest Photo"
                  accept="image/*"
                  folder="ytk/latest_photos"
                  value={form.personal.latestPhotoUrl}
                  onChange={(url) =>
                    setForm({ ...form, personal: { ...form.personal, latestPhotoUrl: url } })
                  }
                />
              </div>
            </CardContent>
          </Card>

          {/* Address & Kshetra Mapping */}
          <Card className="border-slate-200/80 shadow-xs rounded-2xl bg-white">
            <CardHeader className="pb-3 border-b border-slate-100">
              <CardTitle className="text-sm font-semibold text-slate-900">
                Address &amp; Kshetra Mapping
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-5 space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="md:col-span-2">
                  <GujaratiInput
                    label="Current Address"
                    value={form.addresses.current.address}
                    onChange={(val) =>
                      setForm({
                        ...form,
                        addresses: {
                          ...form.addresses,
                          current: { ...form.addresses.current, address: val },
                        },
                      })
                    }
                  />
                </div>
                <SmartDropdown
                  label="City / Village"
                  category="CITY_VILLAGE"
                  options={masters.CITY_VILLAGE || []}
                  value={form.addresses.current.cityVillage}
                  onChange={handleCityChange}
                  onOptionAdded={(item) => appendMaster("CITY_VILLAGE", item)}
                />
                <SmartDropdown
                  label="City Area"
                  category="CITY_AREA"
                  parentId={form.addresses.current.cityVillage}
                  options={cityAreas}
                  value={form.addresses.current.cityArea}
                  onChange={(val) =>
                    setForm({
                      ...form,
                      addresses: {
                        ...form.addresses,
                        current: { ...form.addresses.current, cityArea: val },
                      },
                    })
                  }
                  onOptionAdded={(item) => setCityAreas((prev) => [...prev, item])}
                />
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-slate-700">Taluka</Label>
                  <Input readOnly value={form.addresses.current.taluka} className="bg-slate-50" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-slate-700">District</Label>
                  <Input readOnly value={form.addresses.current.district} className="bg-slate-50" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-slate-700">State</Label>
                  <Input readOnly value={form.addresses.current.state} className="bg-slate-50" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-slate-700">Pincode</Label>
                  <Input
                    value={form.addresses.current.pincode}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        addresses: {
                          ...form.addresses,
                          current: { ...form.addresses.current, pincode: e.target.value },
                        },
                      })
                    }
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-2 border-t border-slate-100">
                <SmartDropdown
                  label="Current Kshetra"
                  category="KSHETRA"
                  parentId={form.addresses.current.cityVillage}
                  options={filteredKshetras.length > 0 ? filteredKshetras : masters.KSHETRA || []}
                  value={form.addresses.current.kshetra}
                  onChange={(val) => handleKshetraSelect(val, "current")}
                  onOptionAdded={(item) => appendMaster("KSHETRA", item)}
                />
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-slate-700">Sant Nirdeshak</Label>
                  <Input
                    readOnly
                    value={form.addresses.current.santNirdeshak}
                    className="bg-slate-50"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-slate-700">Nirdeshak</Label>
                  <Input readOnly value={form.addresses.current.nirdeshak} className="bg-slate-50" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-slate-700">Mandir</Label>
                  <Input readOnly value={form.addresses.current.mandir} className="bg-slate-50" />
                </div>
              </div>

              <div className="flex flex-wrap gap-6 pt-2">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.addresses.isPermanentSameAsCurrent}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        addresses: { ...form.addresses, isPermanentSameAsCurrent: e.target.checked },
                      })
                    }
                    className="rounded border-slate-300 text-blue-600"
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
                        addresses: { ...form.addresses, isTalimSameAsCurrent: e.target.checked },
                      })
                    }
                    className="rounded border-slate-300 text-blue-600"
                  />
                  Is TALIM ADDRESS same as CURRENT ADDRESS
                </label>
              </div>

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
                  <Label className="text-xs font-medium text-slate-700">Sant Nirdeshak</Label>
                  <Input readOnly value={form.addresses.talimSantNirdeshak} className="bg-slate-50" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-slate-700">Nirdeshak</Label>
                  <Input readOnly value={form.addresses.talimNirdeshak} className="bg-slate-50" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-slate-700">Mandir</Label>
                  <Input readOnly value={form.addresses.talimMandir} className="bg-slate-50" />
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
                  <Label className="text-xs font-medium text-slate-700">Sant Nirdeshak</Label>
                  <Input
                    readOnly
                    value={form.addresses.submittedSantNirdeshak}
                    className="bg-slate-50"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-slate-700">Nirdeshak</Label>
                  <Input readOnly value={form.addresses.submittedNirdeshak} className="bg-slate-50" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-slate-700">Mandir</Label>
                  <Input readOnly value={form.addresses.submittedMandir} className="bg-slate-50" />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Referee & Inspired By */}
          <Card className="border-slate-200/80 shadow-xs rounded-2xl bg-white">
            <CardHeader className="pb-3 border-b border-slate-100">
              <CardTitle className="text-sm font-semibold text-slate-900">
                Satsangi Referee &amp; Inspired By
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-5 space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-slate-700">Referee Name</Label>
                  <Input
                    value={form.referee.name}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        referee: { ...form.referee, name: sanitizeName(e.target.value) },
                      })
                    }
                  />
                </div>
                <SmartDropdown
                  label="Referee City / Village"
                  category="CITY_VILLAGE"
                  options={masters.CITY_VILLAGE || []}
                  value={form.referee.cityVillage}
                  onChange={(val) =>
                    setForm({ ...form, referee: { ...form.referee, cityVillage: val } })
                  }
                  onOptionAdded={(item) => appendMaster("CITY_VILLAGE", item)}
                />
                <PhoneInput
                  label="Referee Mobile No."
                  countryCode={form.referee.countryCode}
                  mobileNo={form.referee.mobileNo}
                  onCountryChange={(c) =>
                    setForm({ ...form, referee: { ...form.referee, countryCode: c } })
                  }
                  onNumberChange={(n) =>
                    setForm({ ...form, referee: { ...form.referee, mobileNo: n } })
                  }
                />
              </div>

              <div className="space-y-4 pt-3 border-t border-slate-100">
                <p className="text-xs font-semibold text-slate-700">Inspired By</p>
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
                              [opt.key]: { ...form.inspiredBy[opt.key], selected: e.target.checked },
                            },
                          })
                        }
                        className="rounded border-slate-300 text-blue-600"
                      />
                      {opt.label}
                    </label>
                  ))}
                </div>

                {form.inspiredBy.ytkSevak.selected && (
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                    <div className="flex flex-wrap items-end gap-3">
                      <div className="space-y-1">
                        <Label className="text-[11px] font-medium text-slate-600">Search By</Label>
                        <AppSelect
                          value={form.inspiredBy.ytkSevak.lookupMode}
                          onValueChange={(v) =>
                            setForm({
                              ...form,
                              inspiredBy: {
                                ...form.inspiredBy,
                                ytkSevak: { ...form.inspiredBy.ytkSevak, lookupMode: v },
                              },
                            })
                          }
                          className={selectClass}
                          options={[
                            { value: "YTK ID", label: "YTK ID" },
                            { value: "Mobile Number", label: "Mobile Number" },
                          ]}
                        />
                      </div>
                      <div className="flex-1 min-w-[200px] space-y-1">
                        <Label className="text-[11px] font-medium text-slate-600">
                          Enter {form.inspiredBy.ytkSevak.lookupMode}
                        </Label>
                        <Input
                          value={lookupQuery}
                          onChange={(e) => setLookupQuery(e.target.value)}
                          placeholder="e.g. YTK2026S001 or 9876543210"
                          className="bg-white"
                        />
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        onClick={handleLookupSevak}
                        className="bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
                      >
                        <Search className="w-3.5 h-3.5 mr-1.5" />
                        Fetch Details
                      </Button>
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                      <div>
                        <span className="text-slate-400 block">YTK ID</span>
                        <span className="font-semibold">{form.inspiredBy.ytkSevak.ytkId || "—"}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Name</span>
                        <span className="font-semibold">{form.inspiredBy.ytkSevak.name || "—"}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">City</span>
                        <span className="font-semibold">{form.inspiredBy.ytkSevak.city || "—"}</span>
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

                {form.inspiredBy.sant.selected && (
                  <div className="max-w-md space-y-1.5">
                    <Label className="text-xs font-medium text-slate-700">Sant Name</Label>
                    <Input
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
                    />
                  </div>
                )}

                {form.inspiredBy.bapa.selected && (
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                    <div className="flex flex-wrap gap-4">
                      {["In-Person", "Patra", "Voice Note", "Other"].map((bType) => {
                        const active = form.inspiredBy.bapa.interactions.some(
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
                              className="rounded border-slate-300 text-blue-600"
                            />
                            {bType}
                          </label>
                        );
                      })}
                    </div>

                    {form.inspiredBy.bapa.interactions.map((inter: any, idx: number) => (
                      <div
                        key={inter.type}
                        className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-200"
                      >
                        <FileUploader
                          label={`${inter.type} - ${
                            inter.type === "Voice Note" ? "Voice Note / Audio" : "Document"
                          } Upload`}
                          accept={inter.type === "Voice Note" ? "audio/*" : ".pdf,image/*"}
                          folder="ytk/bapa_interactions"
                          value={inter.fileUrl}
                          onChange={(url) => {
                            const next = [...form.inspiredBy.bapa.interactions];
                            next[idx].fileUrl = url;
                            setForm({
                              ...form,
                              inspiredBy: {
                                ...form.inspiredBy,
                                bapa: { ...form.inspiredBy.bapa, interactions: next },
                              },
                            });
                          }}
                        />
                        {inter.type === "Other" && (
                          <div className="space-y-1.5">
                            <Label className="text-xs font-medium text-slate-700">Other Note</Label>
                            <textarea
                              rows={2}
                              value={inter.note}
                              onChange={(e) => {
                                const next = [...form.inspiredBy.bapa.interactions];
                                next[idx].note = e.target.value;
                                setForm({
                                  ...form,
                                  inspiredBy: {
                                    ...form.inspiredBy,
                                    bapa: { ...form.inspiredBy.bapa, interactions: next },
                                  },
                                });
                              }}
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                            />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {form.inspiredBy.other.selected && (
                  <div className="max-w-lg space-y-1.5">
                    <Label className="text-xs font-medium text-slate-700">
                      Other Inspiration Note
                    </Label>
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
            </CardContent>
          </Card>
        </div>
      )}

      {/* STEP 2: EDUCATION & EMPLOYMENT */}
      {step === 1 && (
        <div className="space-y-6">
          <Card className="border-slate-200/80 shadow-xs rounded-2xl bg-white">
            <CardHeader className="pb-3 border-b border-slate-100 flex flex-row items-center justify-between">
              <CardTitle className="text-sm font-semibold text-slate-900">
                2.1 Education Details
              </CardTitle>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  setForm({
                    ...form,
                    educations: [
                      ...form.educations,
                      { degree: "", specialization: "", passoutYear: "", remark: "" },
                    ],
                  })
                }
                className="text-xs text-blue-600 hover:text-blue-700 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 mr-1" /> Add new Education
              </Button>
            </CardHeader>
            <CardContent className="pt-5 space-y-4">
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
                    <Label className="text-xs font-medium text-slate-700">Passout Year</Label>
                    <Input
                      type="number"
                      placeholder="2026"
                      value={edu.passoutYear}
                      onChange={(e) => {
                        const next = [...form.educations];
                        next[idx].passoutYear = e.target.value;
                        setForm({ ...form, educations: next });
                      }}
                      className="bg-white"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-slate-700">Remark</Label>
                    <Input
                      value={edu.remark}
                      onChange={(e) => {
                        const next = [...form.educations];
                        next[idx].remark = e.target.value;
                        setForm({ ...form, educations: next });
                      }}
                      className="bg-white"
                    />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="border-slate-200/80 shadow-xs rounded-2xl bg-white">
            <CardHeader className="pb-3 border-b border-slate-100 flex flex-row items-center justify-between">
              <CardTitle className="text-sm font-semibold text-slate-900">
                2.2 Employment / Experience Details
              </CardTitle>
              <Button
                type="button"
                variant="ghost"
                size="sm"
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
                className="text-xs text-blue-600 hover:text-blue-700 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 mr-1" /> Add new Employment
              </Button>
            </CardHeader>
            <CardContent className="pt-5 space-y-4">
              {form.employments.map((emp: any, idx: number) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200"
                >
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-slate-700">Company Name</Label>
                    <Input
                      value={emp.companyName}
                      onChange={(e) => {
                        const next = [...form.employments];
                        next[idx].companyName = e.target.value;
                        setForm({ ...form, employments: next });
                      }}
                      className="bg-white"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-slate-700">Job / Work Role</Label>
                    <Input
                      value={emp.jobRole}
                      onChange={(e) => {
                        const next = [...form.employments];
                        next[idx].jobRole = e.target.value;
                        setForm({ ...form, employments: next });
                      }}
                      className="bg-white"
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
                    onOptionAdded={(item) => appendMaster("EMPLOYMENT_SPECIALIZATION", item)}
                  />
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-slate-700">Experience From (Year)</Label>
                    <Input
                      type="number"
                      placeholder="2023"
                      value={emp.fromYear}
                      onChange={(e) => {
                        const next = [...form.employments];
                        next[idx].fromYear = e.target.value;
                        setForm({ ...form, employments: next });
                      }}
                      className="bg-white"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-slate-700">Experience To (Year)</Label>
                    <Input
                      type="number"
                      placeholder="2025"
                      value={emp.toYear}
                      onChange={(e) => {
                        const next = [...form.employments];
                        next[idx].toYear = e.target.value;
                        setForm({ ...form, employments: next });
                      }}
                      className="bg-white"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-slate-700">Remark</Label>
                    <Input
                      value={emp.remark}
                      onChange={(e) => {
                        const next = [...form.employments];
                        next[idx].remark = e.target.value;
                        setForm({ ...form, employments: next });
                      }}
                      className="bg-white"
                    />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {/* STEP 3: FAMILY */}
      {step === 2 && (
        <Card className="border-slate-200/80 shadow-xs rounded-2xl bg-white">
          <CardHeader className="pb-3 border-b border-slate-100 flex flex-row items-center justify-between">
            <CardTitle className="text-sm font-semibold text-slate-900">
              Family Contact &amp; Occupation Details
            </CardTitle>
            <Button
              type="button"
              variant="ghost"
              size="sm"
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
              className="text-xs text-blue-600 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 mr-1" /> Add Family Member
            </Button>
          </CardHeader>
          <CardContent className="pt-5 space-y-4">
            {form.familyMembers.map((fam: any, idx: number) => (
              <div
                key={idx}
                className="grid grid-cols-1 md:grid-cols-4 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200"
              >
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-slate-700">Satsangi / Gunbhavi</Label>
                  <AppSelect
                    value={fam.satsangStatus}
                    onValueChange={(v) => {
                      const next = [...form.familyMembers];
                      next[idx].satsangStatus = v;
                      setForm({ ...form, familyMembers: next });
                    }}
                    className={selectClass}
                    options={[
                      { value: "Satsangi", label: "Satsangi" },
                      { value: "Gunbhavi", label: "Gunbhavi" },
                    ]}
                  />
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
                  <Label className="text-xs font-medium text-slate-700">Full Name</Label>
                  <Input
                    value={fam.name}
                    onChange={(e) => {
                      const next = [...form.familyMembers];
                      next[idx].name = sanitizeName(e.target.value);
                      setForm({ ...form, familyMembers: next });
                    }}
                    className="bg-white"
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
                  <Label className="text-xs font-medium text-slate-700">Email</Label>
                  <Input
                    type="email"
                    value={fam.email}
                    onChange={(e) => {
                      const next = [...form.familyMembers];
                      next[idx].email = e.target.value;
                      setForm({ ...form, familyMembers: next });
                    }}
                    className="bg-white"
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
                  <Label className="text-xs font-medium text-slate-700">Occupation</Label>
                  <AppSelect
                    value={fam.occupation}
                    onValueChange={(v) => {
                      const next = [...form.familyMembers];
                      next[idx].occupation = v;
                      setForm({ ...form, familyMembers: next });
                    }}
                    className={selectClass}
                    options={[
                      { value: "Retired", label: "Retired" },
                      { value: "Job", label: "Job" },
                      { value: "Business / Farming", label: "Business / Farming" },
                      { value: "Other", label: "Other" },
                    ]}
                  />
                </div>
                {fam.occupation === "Job" && (
                  <>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-medium text-slate-700">Industry Type</Label>
                      <Input
                        value={fam.industryType}
                        onChange={(e) => {
                          const next = [...form.familyMembers];
                          next[idx].industryType = e.target.value;
                          setForm({ ...form, familyMembers: next });
                        }}
                        className="bg-white"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-medium text-slate-700">Company Name</Label>
                      <Input
                        value={fam.companyName}
                        onChange={(e) => {
                          const next = [...form.familyMembers];
                          next[idx].companyName = e.target.value;
                          setForm({ ...form, familyMembers: next });
                        }}
                        className="bg-white"
                      />
                    </div>
                  </>
                )}
                {fam.occupation === "Business / Farming" && (
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-slate-700">
                      If Business, then which?
                    </Label>
                    <Input
                      value={fam.businessType}
                      onChange={(e) => {
                        const next = [...form.familyMembers];
                        next[idx].businessType = e.target.value;
                        setForm({ ...form, familyMembers: next });
                      }}
                      className="bg-white"
                    />
                  </div>
                )}
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-slate-700">Additional Details</Label>
                  <Input
                    value={fam.details}
                    onChange={(e) => {
                      const next = [...form.familyMembers];
                      next[idx].details = e.target.value;
                      setForm({ ...form, familyMembers: next });
                    }}
                    className="bg-white"
                  />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* STEP 4: CONTACT */}
      {step === 3 && (
        <Card className="border-slate-200/80 shadow-xs rounded-2xl bg-white">
          <CardContent className="pt-6 space-y-6">
            {(["primary", "secondary"] as const).map((slot, i) => (
              <div key={slot} className="space-y-4">
                <h2 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2">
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
                    <Label className="text-xs font-medium text-slate-700">Email ID</Label>
                    <Input
                      type="email"
                      value={form.contact[slot].email}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          contact: {
                            ...form.contact,
                            [slot]: { ...form.contact[slot], email: e.target.value },
                          },
                        })
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-slate-700">WhatsApp Number</Label>
                    <Input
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
                    />
                  </div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* STEP 5: SATSANG */}
      {step === 4 && (
        <div className="space-y-6">
          <Card className="border-slate-200/80 shadow-xs rounded-2xl bg-white">
            <CardHeader className="pb-3 border-b border-slate-100">
              <CardTitle className="text-sm font-semibold text-slate-900">
                5.1 Satsang Network
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-5 space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-slate-700">BAPS ID</Label>
                  <Input
                    value={form.satsang.bapsId}
                    onChange={(e) =>
                      setForm({ ...form, satsang: { ...form.satsang, bapsId: e.target.value } })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-slate-700">Satsangi Since (Year)</Label>
                  <Input
                    type="number"
                    placeholder="2015"
                    value={form.satsang.satsangiSince}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        satsang: { ...form.satsang, satsangiSince: e.target.value },
                      })
                    }
                  />
                </div>
              </div>

              <div className="space-y-3 pt-3 border-t border-slate-100">
                <div className="flex items-center gap-6">
                  <span className="text-xs font-semibold text-slate-700">Chhatralaya Student?</span>
                  {[true, false].map((val) => (
                    <label
                      key={String(val)}
                      className="inline-flex items-center gap-1.5 text-xs cursor-pointer"
                    >
                      <input
                        type="radio"
                        checked={form.satsang.hasChhatralaya === val}
                        onChange={() =>
                          setForm({ ...form, satsang: { ...form.satsang, hasChhatralaya: val } })
                        }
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
                          setForm({ ...form, satsang: { ...form.satsang, chhatralayas: next } });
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
                          setForm({ ...form, satsang: { ...form.satsang, chhatralayas: next } });
                        }}
                      />
                    </div>
                  ))}
              </div>

              <div className="space-y-3 pt-3 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-6">
                    <span className="text-xs font-semibold text-slate-700">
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
                        />
                        {val ? "Yes" : "No"}
                      </label>
                    ))}
                  </div>
                  {form.satsang.hasVidyamandir && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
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
                      className="text-xs text-blue-600 cursor-pointer"
                    >
                      + Add New Vidyamandir
                    </Button>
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
                          setForm({ ...form, satsang: { ...form.satsang, vidyamandirs: next } });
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
                          setForm({ ...form, satsang: { ...form.satsang, vidyamandirs: next } });
                        }}
                      />
                    </div>
                  ))}
              </div>
            </CardContent>
          </Card>

          <Card className="border-slate-200/80 shadow-xs rounded-2xl bg-white">
            <CardHeader className="pb-3 border-b border-slate-100 flex flex-row items-center justify-between">
              <CardTitle className="text-sm font-semibold text-slate-900">
                5.2 Registered Karyakar Seva &amp; 5.4 Utsav Seva
              </CardTitle>
              <Button
                type="button"
                variant="ghost"
                size="sm"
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
                className="text-xs text-blue-600 cursor-pointer"
              >
                + Add New Satsang Seva
              </Button>
            </CardHeader>
            <CardContent className="pt-5 space-y-5">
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
                      setForm({ ...form, satsang: { ...form.satsang, registeredKaryakar: next } });
                    }}
                    onOptionAdded={(item) => appendMaster("KARYAKAR_ACTIVITY", item)}
                  />
                  <SmartDropdown
                    label="Designation"
                    category="DESIGNATION"
                    options={masters.DESIGNATION || []}
                    value={rk.designation}
                    onChange={(val) => {
                      const next = [...form.satsang.registeredKaryakar];
                      next[idx].designation = val;
                      setForm({ ...form, satsang: { ...form.satsang, registeredKaryakar: next } });
                    }}
                    onOptionAdded={(item) => appendMaster("DESIGNATION", item)}
                  />
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-slate-700">Details</Label>
                    <Input
                      value={rk.details}
                      onChange={(e) => {
                        const next = [...form.satsang.registeredKaryakar];
                        next[idx].details = e.target.value;
                        setForm({ ...form, satsang: { ...form.satsang, registeredKaryakar: next } });
                      }}
                      className="bg-white"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = form.satsang.registeredKaryakar.filter(
                        (_: any, i: number) => i !== idx
                      );
                      setForm({ ...form, satsang: { ...form.satsang, registeredKaryakar: next } });
                    }}
                    className="p-2 text-rose-500 hover:bg-rose-50 rounded-lg w-fit cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}

              <h3 className="text-sm font-semibold text-slate-900 pt-4 border-t border-slate-100">
                5.4 Utsav - Samaiya Seva
              </h3>
              {form.satsang.utsavSeva.map((ut: any, idx: number) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 rounded-xl bg-slate-50"
                >
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-slate-700">Utsav Name</Label>
                    <Input
                      value={ut.utsavName}
                      onChange={(e) => {
                        const next = [...form.satsang.utsavSeva];
                        next[idx].utsavName = e.target.value;
                        setForm({ ...form, satsang: { ...form.satsang, utsavSeva: next } });
                      }}
                      className="bg-white"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-slate-700">Department</Label>
                    <Input
                      value={ut.department}
                      onChange={(e) => {
                        const next = [...form.satsang.utsavSeva];
                        next[idx].department = e.target.value;
                        setForm({ ...form, satsang: { ...form.satsang, utsavSeva: next } });
                      }}
                      className="bg-white"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-slate-700">Seva Role</Label>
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
                              if (roleOpt === "Swayam Sevak") next[idx].skillDetails = "";
                              setForm({ ...form, satsang: { ...form.satsang, utsavSeva: next } });
                            }}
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
                          setForm({ ...form, satsang: { ...form.satsang, utsavSeva: next } });
                        }}
                      />
                    </div>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {/* STEP 6: OTHER */}
      {step === 5 && (
        <div className="space-y-6">
          <Card className="border-slate-200/80 shadow-xs rounded-2xl bg-white">
            <CardHeader className="pb-3 border-b border-slate-100 flex flex-row items-center justify-between">
              <CardTitle className="text-sm font-semibold text-slate-900">
                6.1 Talent &amp; 6.2 Achievement
              </CardTitle>
              <Button
                type="button"
                variant="ghost"
                size="sm"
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
                className="text-xs text-blue-600 cursor-pointer"
              >
                + Add New Talent
              </Button>
            </CardHeader>
            <CardContent className="pt-5 space-y-5">
              {form.other.talents.map((tal: any, idx: number) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 md:grid-cols-4 gap-3 p-3 rounded-xl bg-slate-50"
                >
                  <Input
                    placeholder="Talent (e.g. Tabla)"
                    value={tal.talent}
                    onChange={(e) => {
                      const next = [...form.other.talents];
                      next[idx].talent = e.target.value;
                      setForm({ ...form, other: { ...form.other, talents: next } });
                    }}
                    className="bg-white"
                  />
                  <Input
                    placeholder="Grade"
                    value={tal.grade}
                    onChange={(e) => {
                      const next = [...form.other.talents];
                      next[idx].grade = e.target.value;
                      setForm({ ...form, other: { ...form.other, talents: next } });
                    }}
                    className="bg-white"
                  />
                  <Input
                    placeholder="Detail"
                    value={tal.detail}
                    onChange={(e) => {
                      const next = [...form.other.talents];
                      next[idx].detail = e.target.value;
                      setForm({ ...form, other: { ...form.other, talents: next } });
                    }}
                    className="bg-white"
                  />
                  <Input
                    placeholder="Years / Months of Experience"
                    value={tal.experience}
                    onChange={(e) => {
                      const next = [...form.other.talents];
                      next[idx].experience = e.target.value;
                      setForm({ ...form, other: { ...form.other, talents: next } });
                    }}
                    className="bg-white"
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
                    setForm({ ...form, other: { ...form.other, achievements: next } });
                  }}
                  onOptionAdded={(item) => appendMaster("ACHIEVEMENT", item)}
                />
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-slate-700">Other Achievement</Label>
                  <Input
                    value={form.other.achievements[0]?.otherAchievement || ""}
                    onChange={(e) => {
                      const next = [...form.other.achievements];
                      next[0].otherAchievement = e.target.value;
                      setForm({ ...form, other: { ...form.other, achievements: next } });
                    }}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-slate-700">Remarks</Label>
                  <Input
                    value={form.other.achievements[0]?.remarks || ""}
                    onChange={(e) => {
                      const next = [...form.other.achievements];
                      next[0].remarks = e.target.value;
                      setForm({ ...form, other: { ...form.other, achievements: next } });
                    }}
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-slate-200/80 shadow-xs rounded-2xl bg-white">
            <CardHeader className="pb-3 border-b border-slate-100">
              <CardTitle className="text-sm font-semibold text-slate-900">
                6.3 Language Proficiency &amp; 6.4 Sevak Status
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-5 space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <SmartDropdown
                  label="Preferred Language for Communication"
                  category="PREFERRED_LANGUAGE"
                  options={masters.PREFERRED_LANGUAGE || []}
                  value={form.other.preferredLanguage}
                  onChange={(val) =>
                    setForm({ ...form, other: { ...form.other, preferredLanguage: val } })
                  }
                  onOptionAdded={(item) => appendMaster("PREFERRED_LANGUAGE", item)}
                />
                <SmartDropdown
                  label="Language Name"
                  category="LANGUAGE"
                  options={masters.LANGUAGE || []}
                  value={form.other.languageProficiency[0]?.language || ""}
                  onChange={(val) => {
                    const next = [...form.other.languageProficiency];
                    next[0].language = val;
                    setForm({ ...form, other: { ...form.other, languageProficiency: next } });
                  }}
                  onOptionAdded={(item) => appendMaster("LANGUAGE", item)}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
                {(["listening", "reading", "speaking", "writing"] as const).map((skill) => (
                  <div key={skill} className="space-y-2">
                    <p className="text-xs font-semibold capitalize text-slate-800">{skill}</p>
                    {["Very Good", "Good", "Poor", "Very Poor"].map((level) => (
                      <label
                        key={level}
                        className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer"
                      >
                        <input
                          type="radio"
                          name={`lang_${skill}`}
                          checked={form.other.languageProficiency[0]?.[skill] === level}
                          onChange={() => {
                            const next = [...form.other.languageProficiency];
                            next[0][skill] = level;
                            setForm({
                              ...form,
                              other: { ...form.other, languageProficiency: next },
                            });
                          }}
                        />
                        {level}
                      </label>
                    ))}
                  </div>
                ))}
              </div>

              <div className="pt-4 border-t border-slate-100 space-y-2">
                <p className="text-xs font-semibold text-slate-800">
                  6.4 Sevak Status (Auto-syncs active status)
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
                        className="rounded border-slate-300 text-blue-600"
                      />
                      {st}
                    </label>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Wizard Footer Controls */}
      <div className="flex items-center justify-between pt-2">
        <Button
          type="button"
          variant="outline"
          disabled={step === 0}
          onClick={() => setStep(step - 1)}
          className="rounded-xl cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 mr-1.5" />
          Previous
        </Button>

        {step < STEPS.length - 1 ? (
          <Button
            type="button"
            disabled={!isStepValid()}
            onClick={() => setStep(step + 1)}
            className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
          >
            Next
            <ArrowRight className="w-4 h-4 ml-1.5" />
          </Button>
        ) : (
          <Button
            type="button"
            disabled={submitting}
            onClick={handleFinalSubmit}
            className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
          >
            {submitting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            {isEditMode ? "Update Sevak Profile" : "Complete & Save Registration"}
          </Button>
        )}
      </div>
    </div>
  );
}