"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Award,
  BedDouble,
  BookOpen,
  Briefcase,
  Building2,
  FileDown,
  GraduationCap,
  HeartHandshake,
  Languages,
  Loader2,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Sparkles,
  User,
  Users,
} from "lucide-react";
import type { FullSevakProfile } from "@/types/sevakProfile";
import { downloadSevakProfilePdf } from "@/lib/sevakProfilePdf";
import { sanitizeExportCell } from "@/lib/exportUtils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

function displayVal(val: unknown, fallback = "—"): string {
  const s = sanitizeExportCell(val);
  if (s === "" || s === null || s === undefined) return fallback;
  return String(s);
}

function formatDate(val?: string | null): string {
  if (!val) return "—";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function calcAge(birthDate?: string): string {
  if (!birthDate) return "";
  const dob = new Date(birthDate);
  if (Number.isNaN(dob.getTime())) return "";
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  const m = now.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) age--;
  return age >= 0 && age < 120 ? `${age} yrs` : "";
}

function InfoCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-slate-100 dark:border-zinc-800/80 bg-slate-50/70 dark:bg-zinc-900/40 px-3 py-2 min-w-0">
      <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400 dark:text-zinc-500">
        {label}
      </p>
      <p className="text-xs font-medium text-slate-800 dark:text-zinc-200 mt-0.5 break-words">
        {value || "—"}
      </p>
    </div>
  );
}

function SectionCard({
  icon,
  title,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#141414] p-4 space-y-3">
      <div className="flex items-center gap-2 border-b border-slate-100 dark:border-zinc-800 pb-2">
        <span className="text-blue-600 dark:text-blue-400">{icon}</span>
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-zinc-100">
          {title}
        </h3>
      </div>
      {children}
    </section>
  );
}

export function SevakProfileViewModal({
  sevakId,
  onClose,
}: {
  sevakId: string | null;
  onClose: () => void;
}) {
  const [fetchState, setFetchState] = useState<{
    id: string | null;
    data: FullSevakProfile | null;
    error: string | null;
  }>({ id: null, data: null, error: null });
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  useEffect(() => {
    if (!sevakId) return;
    let active = true;
    fetch(`/api/sevaks/${sevakId}?mode=profile`)
      .then(async (r) => {
        const data = (await r.json()) as FullSevakProfile & { error?: string };
        if (!r.ok || !data?._id) {
          throw new Error(data?.error || "Failed to load Sevak profile");
        }
        return data;
      })
      .then((data) => {
        if (active) setFetchState({ id: sevakId, data, error: null });
      })
      .catch((err: unknown) => {
        if (active) {
          setFetchState({
            id: sevakId,
            data: null,
            error: err instanceof Error ? err.message : "Failed to load profile",
          });
        }
      });

    return () => {
      active = false;
    };
  }, [sevakId]);

  const loading = Boolean(sevakId) && fetchState.id !== sevakId;
  const profile = sevakId && fetchState.id === sevakId ? fetchState.data : null;
  const error = sevakId && fetchState.id === sevakId ? fetchState.error : null;

  const handleDownloadPdf = async () => {
    if (!profile || downloadingPdf) return;
    setDownloadingPdf(true);
    try {
      await downloadSevakProfilePdf(profile);
      toast.success("Sevak Profile PDF downloaded!");
    } catch {
      toast.error("Failed to generate Sevak Profile PDF.");
    } finally {
      setDownloadingPdf(false);
    }
  };

  const fullName = profile
    ? [
        profile.personal?.firstName,
        profile.personal?.middleName,
        profile.personal?.lastName,
      ]
        .filter(Boolean)
        .join(" ") || "Sevak Profile"
    : "Sevak Profile";

  const resolved = profile?.resolvedProfile || {};
  const p = profile?.personal || {};
  const curAddr = profile?.addresses?.current || {};
  const age = calcAge(p.birthDate);
  const primaryPhoto = p.latestPhotoUrl || p.sevakPhotoUrl;
  const secondaryPhoto =
    p.latestPhotoUrl && p.sevakPhotoUrl && p.latestPhotoUrl !== p.sevakPhotoUrl
      ? p.sevakPhotoUrl
      : "";

  const statusTone =
    profile?.status === "Arrived"
      ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20"
      : profile?.status === "Not Complete"
      ? "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20"
      : "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20";

  const empList = resolved.employments || profile?.employments || [];
  const chhatralayaList = resolved.chhatralayas || profile?.satsang?.chhatralayas || [];
  const vidyamandirList = resolved.vidyamandirs || profile?.satsang?.vidyamandirs || [];
  const karyakarList = resolved.registeredKaryakar || profile?.satsang?.registeredKaryakar || [];
  const utsavList = profile?.satsang?.utsavSeva || [];
  const talentList = (profile?.other?.talents || []).filter(
    (t) => t.talent || t.grade || t.detail
  );
  const achList = (resolved.achievements || profile?.other?.achievements || []).filter(
    (a) => a.categoryName || a.otherAchievement || a.remarks || displayVal(a.category, "")
  );
  const langList = (resolved.languageProficiency || profile?.other?.languageProficiency || []).filter(
    (l) => l.languageName || displayVal(l.language, "")
  );

  return (
    <Dialog open={Boolean(sevakId)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="!max-w-[96vw] sm:!max-w-3xl lg:!max-w-4xl rounded-2xl p-0 overflow-hidden bg-slate-50 dark:bg-[#0c0c0c]">
        <DialogHeader className="sr-only">
          <DialogTitle>{fullName}</DialogTitle>
          <DialogDescription>Read-only Sevak Profile View and PDF Export</DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
            Loading full Sevak profile...
          </div>
        ) : error || !profile ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm font-medium text-rose-600">{error || "Profile not found."}</p>
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Close
            </Button>
          </div>
        ) : (
          <div className="flex flex-col max-h-[88dvh]">
            {/* Sticky Header Hero */}
            <div className="bg-slate-900 text-white p-4 sm:p-5 pr-12 border-b border-slate-800 shrink-0">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  {primaryPhoto ? (
                    <img
                      src={primaryPhoto}
                      alt={fullName}
                      className="w-16 h-16 rounded-2xl object-cover border-2 border-slate-700 shrink-0 bg-slate-800"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-2xl bg-slate-800 border border-slate-700 flex items-center justify-center text-xl font-bold text-slate-300 shrink-0">
                      {p.firstName?.[0] || "S"}
                    </div>
                  )}
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base sm:text-lg font-bold text-white truncate">
                        {fullName}
                      </h2>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${statusTone}`}
                      >
                        {profile.status || "—"}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-300">
                      <span className="font-mono font-semibold text-blue-400">
                        {profile.ytkId || "—"}
                      </span>
                      <span>Roll #{profile.rollNumber ?? profile.rollNo ?? "—"}</span>
                      <span>Batch {profile.talimBatch || "—"}</span>
                      {profile.allocations?.room && (
                        <span className="inline-flex items-center gap-1 text-emerald-300 font-medium">
                          <BedDouble className="w-3.5 h-3.5" />
                          Rm {profile.allocations.room.roomNumber} (
                          {profile.allocations.room.sleepingType})
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    size="sm"
                    disabled={downloadingPdf}
                    onClick={() => void handleDownloadPdf()}
                    className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    {downloadingPdf ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
                    ) : (
                      <FileDown className="w-3.5 h-3.5 mr-1.5" />
                    )}
                    Download Full PDF
                  </Button>
                  <Link
                    href={`/sevaks/${profile._id}`}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 transition"
                  >
                    <Pencil className="w-3 h-3" />
                    Edit
                  </Link>
                </div>
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="overflow-y-auto p-4 sm:p-5 space-y-4">
              {/* Dual Photo Strip if second photo exists */}
              {secondaryPhoto && (
                <div className="flex items-center gap-4 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#141414] p-3">
                  <div className="flex items-center gap-2.5">
                    <img
                      src={primaryPhoto}
                      alt="Latest Photo"
                      className="w-14 h-14 rounded-xl object-cover border border-slate-200"
                    />
                    <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-400">
                      Latest Photo
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <img
                      src={secondaryPhoto}
                      alt="Sevak Photo"
                      className="w-14 h-14 rounded-xl object-cover border border-slate-200"
                    />
                    <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-400">
                      Registration Photo
                    </span>
                  </div>
                </div>
              )}

              {/* 1. Personal & Identity */}
              <SectionCard icon={<User className="w-4 h-4" />} title="1. Personal & Identity Details">
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                  <InfoCell label="First Name" value={displayVal(p.firstName)} />
                  <InfoCell label="Middle Name" value={displayVal(p.middleName)} />
                  <InfoCell label="Last Name" value={displayVal(p.lastName)} />
                  <InfoCell
                    label="Birth Date"
                    value={`${formatDate(p.birthDate)}${age ? ` (${age})` : ""}`}
                  />
                  <InfoCell label="Gender" value={displayVal(p.gender)} />
                  <InfoCell label="Marital Status" value={displayVal(p.maritalStatus)} />
                  <InfoCell
                    label="Blood Group"
                    value={displayVal(resolved.bloodGroup || p.bloodGroup)}
                  />
                  <InfoCell label="Caste" value={displayVal(resolved.caste || p.caste)} />
                  <InfoCell label="Category" value={displayVal(resolved.category || p.category)} />
                  <InfoCell label="Height" value={p.height ? `${p.height} ft` : "—"} />
                  <InfoCell
                    label="Goggles / Lens"
                    value={
                      p.hasGoggles
                        ? `Yes${
                            p.lensNumber !== undefined && p.lensNumber !== ""
                              ? ` (${p.lensNumber})`
                              : ""
                          }`
                        : "No"
                    }
                  />
                  <InfoCell
                    label="Preferred Language"
                    value={displayVal(resolved.preferredLanguage || profile.other?.preferredLanguage)}
                  />
                </div>
              </SectionCard>

              {/* 2. Contact Details */}
              <SectionCard icon={<Phone className="w-4 h-4" />} title="2. Contact & Communication">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  <InfoCell
                    label="Primary Mobile"
                    value={
                      profile.contact?.primary?.mobileNo
                        ? `${profile.contact.primary.countryCode || "+91"} ${profile.contact.primary.mobileNo}`
                        : "—"
                    }
                  />
                  <InfoCell
                    label="Primary WhatsApp"
                    value={displayVal(profile.contact?.primary?.whatsapp)}
                  />
                  <InfoCell
                    label="Primary Email"
                    value={displayVal(profile.contact?.primary?.email)}
                  />
                  <InfoCell
                    label="Secondary Mobile"
                    value={
                      profile.contact?.secondary?.mobileNo
                        ? `${profile.contact.secondary.countryCode || "+91"} ${profile.contact.secondary.mobileNo}`
                        : "—"
                    }
                  />
                  <InfoCell
                    label="Secondary WhatsApp"
                    value={displayVal(profile.contact?.secondary?.whatsapp)}
                  />
                  <InfoCell
                    label="Secondary Email"
                    value={displayVal(profile.contact?.secondary?.email)}
                  />
                </div>
              </SectionCard>

              {/* 3. Address & Kshetra */}
              <SectionCard icon={<MapPin className="w-4 h-4" />} title="3. Address & Kshetra Details">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  <div className="sm:col-span-2 lg:col-span-3">
                    <InfoCell label="Current Address" value={displayVal(curAddr.address)} />
                  </div>
                  <InfoCell
                    label="City / Village"
                    value={displayVal(resolved.cityVillage || curAddr.cityVillage)}
                  />
                  <InfoCell
                    label="City Area"
                    value={displayVal(resolved.cityArea || curAddr.cityArea)}
                  />
                  <InfoCell label="Taluka" value={displayVal(curAddr.taluka)} />
                  <InfoCell label="District" value={displayVal(curAddr.district)} />
                  <InfoCell label="State" value={displayVal(curAddr.state)} />
                  <InfoCell label="Country / Pincode" value={`${displayVal(curAddr.country)} · ${displayVal(curAddr.pincode)}`} />
                  <InfoCell
                    label="Current Kshetra"
                    value={displayVal(resolved.currentKshetra || curAddr.kshetra)}
                  />
                  <InfoCell label="Current Mandir" value={displayVal(curAddr.mandir)} />
                  <InfoCell label="Current Nirdeshak" value={displayVal(curAddr.nirdeshak)} />
                  <InfoCell
                    label="Current Sant Nirdeshak"
                    value={displayVal(curAddr.santNirdeshak)}
                  />
                  <InfoCell
                    label="Talim Kshetra"
                    value={displayVal(resolved.talimKshetra || profile.addresses?.talimKshetra)}
                  />
                  <InfoCell
                    label="Talim Mandir / Nirdeshak"
                    value={`${displayVal(profile.addresses?.talimMandir)} · ${displayVal(profile.addresses?.talimNirdeshak)}`}
                  />
                  <InfoCell
                    label="Submitted-From Kshetra"
                    value={displayVal(
                      resolved.submittedFromKshetra || profile.addresses?.submittedFromKshetra
                    )}
                  />
                  <InfoCell
                    label="Submitted Mandir"
                    value={displayVal(profile.addresses?.submittedMandir)}
                  />
                  <InfoCell
                    label="Submitted Nirdeshak"
                    value={displayVal(profile.addresses?.submittedNirdeshak)}
                  />
                </div>
              </SectionCard>

              {/* 4. Referee & Inspiration */}
              <SectionCard icon={<HeartHandshake className="w-4 h-4" />} title="4. Referee & Inspiration">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  <InfoCell label="Referee Name" value={displayVal(profile.referee?.name)} />
                  <InfoCell
                    label="Referee City"
                    value={displayVal(profile.referee?.cityVillage)}
                  />
                  <InfoCell
                    label="Referee Mobile"
                    value={
                      profile.referee?.mobileNo
                        ? `${profile.referee.countryCode || "+91"} ${profile.referee.mobileNo}`
                        : "—"
                    }
                  />
                  <InfoCell
                    label="Inspired By (YTK Sevak)"
                    value={
                      profile.inspiredBy?.ytkSevak?.selected
                        ? [
                            profile.inspiredBy.ytkSevak.name,
                            profile.inspiredBy.ytkSevak.ytkId,
                            profile.inspiredBy.ytkSevak.city,
                          ]
                            .filter(Boolean)
                            .join(" · ") || "Yes"
                        : "No"
                    }
                  />
                  <InfoCell
                    label="Inspired By (Sant)"
                    value={
                      profile.inspiredBy?.sant?.selected
                        ? displayVal(profile.inspiredBy.sant.santName, "Yes")
                        : "No"
                    }
                  />
                  <InfoCell
                    label="Inspired By (Bapa / Other)"
                    value={
                      profile.inspiredBy?.bapa?.selected
                        ? (profile.inspiredBy.bapa.interactions || [])
                            .map((i) => i.type || i.note)
                            .filter(Boolean)
                            .join(", ") || "Bapa Interaction"
                        : profile.inspiredBy?.other?.selected
                        ? displayVal(profile.inspiredBy.other.note, "Yes")
                        : "No"
                    }
                  />
                </div>
              </SectionCard>

              {/* 5. Education & Employment */}
              <SectionCard
                icon={<GraduationCap className="w-4 h-4" />}
                title="5. Education & Employment History"
              >
                <div className="space-y-3">
                  <div>
                    <p className="text-[11px] font-semibold text-slate-600 dark:text-zinc-400 mb-1.5 flex items-center gap-1">
                      <BookOpen className="w-3.5 h-3.5" /> Education
                    </p>
                    {!profile.educations?.length ? (
                      <p className="text-xs text-slate-400">No education entries.</p>
                    ) : (
                      <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-zinc-800">
                        <table className="w-full text-xs text-left">
                          <thead className="bg-slate-50 dark:bg-zinc-900 text-[11px] text-slate-500">
                            <tr>
                              <th className="py-2 px-3">Degree</th>
                              <th className="py-2 px-3">Specialization</th>
                              <th className="py-2 px-3">Passout</th>
                              <th className="py-2 px-3">Remark</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                            {profile.educations.map((e, i) => (
                              <tr key={i}>
                                <td className="py-2 px-3 font-medium">{displayVal(e.degree)}</td>
                                <td className="py-2 px-3">{displayVal(e.specialization)}</td>
                                <td className="py-2 px-3">{displayVal(e.passoutYear)}</td>
                                <td className="py-2 px-3">{displayVal(e.remark)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  <div>
                    <p className="text-[11px] font-semibold text-slate-600 dark:text-zinc-400 mb-1.5 flex items-center gap-1">
                      <Briefcase className="w-3.5 h-3.5" /> Employment / Work
                    </p>
                    {!empList.length ? (
                      <p className="text-xs text-slate-400">No employment entries.</p>
                    ) : (
                      <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-zinc-800">
                        <table className="w-full text-xs text-left">
                          <thead className="bg-slate-50 dark:bg-zinc-900 text-[11px] text-slate-500">
                            <tr>
                              <th className="py-2 px-3">Company</th>
                              <th className="py-2 px-3">Role</th>
                              <th className="py-2 px-3">Specialization</th>
                              <th className="py-2 px-3">Period</th>
                              <th className="py-2 px-3">Remark</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                            {empList.map((e, i) => (
                              <tr key={i}>
                                <td className="py-2 px-3 font-medium">{displayVal(e.companyName)}</td>
                                <td className="py-2 px-3">{displayVal(e.jobRole)}</td>
                                <td className="py-2 px-3">
                                  {displayVal(e.specializationName || e.specialization)}
                                </td>
                                <td className="py-2 px-3 whitespace-nowrap">
                                  {displayVal(e.fromYear, "?")} – {displayVal(e.toYear, "Present")}
                                </td>
                                <td className="py-2 px-3">{displayVal(e.remark)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              </SectionCard>

              {/* 6. Family Members */}
              <SectionCard icon={<Users className="w-4 h-4" />} title="6. Family Members">
                {!profile.familyMembers?.length ? (
                  <p className="text-xs text-slate-400">No family members added.</p>
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-zinc-800">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 dark:bg-zinc-900 text-[11px] text-slate-500">
                        <tr>
                          <th className="py-2 px-3">Relationship</th>
                          <th className="py-2 px-3">Name</th>
                          <th className="py-2 px-3">Satsang</th>
                          <th className="py-2 px-3">Mobile</th>
                          <th className="py-2 px-3">Occupation</th>
                          <th className="py-2 px-3">Company / Business</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                        {profile.familyMembers.map((f, i) => (
                          <tr key={i}>
                            <td className="py-2 px-3 font-medium">{displayVal(f.relationship)}</td>
                            <td className="py-2 px-3">
                              <div>{displayVal(f.name)}</div>
                              {f.email && (
                                <div className="text-[10px] text-slate-400 flex items-center gap-1">
                                  <Mail className="w-2.5 h-2.5" />
                                  {f.email}
                                </div>
                              )}
                            </td>
                            <td className="py-2 px-3">{displayVal(f.satsangStatus)}</td>
                            <td className="py-2 px-3 whitespace-nowrap">
                              {f.mobileNo ? `${f.countryCode || "+91"} ${f.mobileNo}` : "—"}
                            </td>
                            <td className="py-2 px-3">{displayVal(f.occupation)}</td>
                            <td className="py-2 px-3">
                              {displayVal(
                                f.companyName || f.businessType || f.industryType || f.details
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </SectionCard>

              {/* 7. Satsang & Seva */}
              <SectionCard icon={<Sparkles className="w-4 h-4" />} title="7. Satsang & Seva Background">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  <InfoCell label="BAPS ID" value={displayVal(profile.satsang?.bapsId)} />
                  <InfoCell
                    label="Satsangi Since"
                    value={displayVal(profile.satsang?.satsangiSince)}
                  />
                  <InfoCell
                    label="Swayamsevak Seva"
                    value={
                      Array.isArray(profile.satsang?.swayamsevak) &&
                      profile.satsang.swayamsevak.length > 0
                        ? profile.satsang.swayamsevak.join(", ")
                        : "—"
                    }
                  />
                  <InfoCell
                    label="Chhatralaya Stay"
                    value={
                      chhatralayaList.length > 0
                        ? chhatralayaList
                            .map(
                              (c) =>
                                `${displayVal(c.resolvedName || c.name)} (${displayVal(c.from, "?")}–${displayVal(c.to, "?")})`
                            )
                            .join(", ")
                        : "No"
                    }
                  />
                  <InfoCell
                    label="Vidyamandir Stay"
                    value={
                      vidyamandirList.length > 0
                        ? vidyamandirList
                            .map(
                              (v) =>
                                `${displayVal(v.resolvedName || v.name)} (${displayVal(v.from, "?")}–${displayVal(v.to, "?")})`
                            )
                            .join(", ")
                        : "No"
                    }
                  />
                </div>

                {karyakarList.length > 0 && (
                  <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-zinc-800">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 dark:bg-zinc-900 text-[11px] text-slate-500">
                        <tr>
                          <th className="py-2 px-3">Karyakar Activity</th>
                          <th className="py-2 px-3">Designation</th>
                          <th className="py-2 px-3">Details</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                        {karyakarList.map((rk, i) => (
                          <tr key={i}>
                            <td className="py-2 px-3 font-medium">
                              {displayVal(rk.activityName || rk.activity)}
                            </td>
                            <td className="py-2 px-3">
                              {displayVal(rk.designationName || rk.designation)}
                            </td>
                            <td className="py-2 px-3">{displayVal(rk.details)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {utsavList.length > 0 && (
                  <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-zinc-800">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 dark:bg-zinc-900 text-[11px] text-slate-500">
                        <tr>
                          <th className="py-2 px-3">Utsav Name</th>
                          <th className="py-2 px-3">Department</th>
                          <th className="py-2 px-3">Role</th>
                          <th className="py-2 px-3">Sant</th>
                          <th className="py-2 px-3">Days</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                        {utsavList.map((u, i) => (
                          <tr key={i}>
                            <td className="py-2 px-3 font-medium">{displayVal(u.utsavName)}</td>
                            <td className="py-2 px-3">{displayVal(u.department)}</td>
                            <td className="py-2 px-3">{displayVal(u.roleType)}</td>
                            <td className="py-2 px-3">{displayVal(u.santName)}</td>
                            <td className="py-2 px-3">{displayVal(u.days)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </SectionCard>

              {/* 8. Talents, Achievements & Languages */}
              <SectionCard
                icon={<Award className="w-4 h-4" />}
                title="8. Talents, Achievements & Languages"
              >
                {talentList.length > 0 && (
                  <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-zinc-800">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 dark:bg-zinc-900 text-[11px] text-slate-500">
                        <tr>
                          <th className="py-2 px-3">Talent</th>
                          <th className="py-2 px-3">Grade</th>
                          <th className="py-2 px-3">Experience</th>
                          <th className="py-2 px-3">Detail</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                        {talentList.map((t, i) => (
                          <tr key={i}>
                            <td className="py-2 px-3 font-medium">{displayVal(t.talent)}</td>
                            <td className="py-2 px-3">{displayVal(t.grade)}</td>
                            <td className="py-2 px-3">{displayVal(t.experience)}</td>
                            <td className="py-2 px-3">{displayVal(t.detail)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {achList.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {achList.map((a, i) => (
                      <InfoCell
                        key={i}
                        label={displayVal(a.categoryName || a.category, `Achievement #${i + 1}`)}
                        value={[a.otherAchievement, a.remarks].filter(Boolean).join(" — ") || "—"}
                      />
                    ))}
                  </div>
                )}

                {langList.length > 0 && (
                  <div>
                    <p className="text-[11px] font-semibold text-slate-600 dark:text-zinc-400 mb-1.5 flex items-center gap-1">
                      <Languages className="w-3.5 h-3.5" /> Language Proficiency
                    </p>
                    <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-zinc-800">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 dark:bg-zinc-900 text-[11px] text-slate-500">
                          <tr>
                            <th className="py-2 px-3">Language</th>
                            <th className="py-2 px-3">Listening</th>
                            <th className="py-2 px-3">Reading</th>
                            <th className="py-2 px-3">Speaking</th>
                            <th className="py-2 px-3">Writing</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                          {langList.map((l, i) => (
                            <tr key={i}>
                              <td className="py-2 px-3 font-medium">
                                {displayVal(l.languageName || l.language)}
                              </td>
                              <td className="py-2 px-3">{displayVal(l.listening)}</td>
                              <td className="py-2 px-3">{displayVal(l.reading)}</td>
                              <td className="py-2 px-3">{displayVal(l.speaking)}</td>
                              <td className="py-2 px-3">{displayVal(l.writing)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {talentList.length === 0 && achList.length === 0 && langList.length === 0 && (
                  <p className="text-xs text-slate-400">
                    No talents, achievements, or language proficiencies recorded.
                  </p>
                )}
              </SectionCard>

              {/* 9. Portal Allocations & Exams */}
              <SectionCard
                icon={<Building2 className="w-4 h-4" />}
                title="9. Portal Allocations & Exam Summary"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <InfoCell
                    label="Room Allocation"
                    value={
                      profile.allocations?.room
                        ? `Room ${profile.allocations.room.roomNumber} (${profile.allocations.room.floor || ""}${
                            profile.allocations.room.side ? `, ${profile.allocations.room.side}` : ""
                          }) · ${profile.allocations.room.sleepingType}`
                        : "Not Allocated"
                    }
                  />
                  <InfoCell
                    label="Classroom Seat(s)"
                    value={
                      profile.allocations?.seats?.length
                        ? profile.allocations.seats
                            .map((s) => `${s.classroomName} (${s.seatId})`)
                            .join(", ")
                        : "Not Assigned"
                    }
                  />
                  <InfoCell
                    label="Group(s)"
                    value={
                      profile.allocations?.groups?.length
                        ? profile.allocations.groups
                            .map((g) => `${g.sessionName}: ${g.groupTitle}`)
                            .join(", ")
                        : "Not Assigned"
                    }
                  />
                </div>

                {profile.examResults && profile.examResults.length > 0 && (
                  <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-zinc-800">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 dark:bg-zinc-900 text-[11px] text-slate-500">
                        <tr>
                          <th className="py-2 px-3">Exam</th>
                          <th className="py-2 px-3">Date</th>
                          <th className="py-2 px-3">Marks</th>
                          <th className="py-2 px-3">%</th>
                          <th className="py-2 px-3">Grade</th>
                          <th className="py-2 px-3">Result</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                        {profile.examResults.map((ex, i) => (
                          <tr key={i}>
                            <td className="py-2 px-3 font-medium">{ex.examName}</td>
                            <td className="py-2 px-3">{formatDate(ex.examDate)}</td>
                            <td className="py-2 px-3">
                              {ex.status === "Absent"
                                ? "Absent"
                                : `${ex.marksObtained} / ${ex.maxMarks}`}
                            </td>
                            <td className="py-2 px-3">{ex.percentage}%</td>
                            <td className="py-2 px-3">{ex.grade}</td>
                            <td className="py-2 px-3 font-semibold">{ex.result}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </SectionCard>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
