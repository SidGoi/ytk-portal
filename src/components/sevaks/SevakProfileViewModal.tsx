"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  ArrowUpRight,
  BedDouble,
  FileDown,
  Loader2,
  Pencil,
  Sparkles,
} from "lucide-react";
import type { FullSevakProfile } from "@/types/sevakProfile";
import { downloadSevakProfilePdf } from "@/lib/sevakProfilePdf";
import { sanitizeExportCell } from "@/lib/exportUtils";
import { Button } from "@/components/ui/button";
import { SevakProfileModalSkeleton } from "@/components/ui/PageSkeletons";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type ProfileTab = "overview" | "academics" | "satsang" | "portal" | "groth";

function displayVal(val: unknown): string {
  const s = sanitizeExportCell(val);
  if (s === "" || s === null || s === undefined) return "";
  return String(s).trim();
}

function formatDate(val?: string | null): string {
  if (!val) return "";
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

function DetailItem({ label, value }: { label: string; value?: string }) {
  if (!value) return null;
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-medium text-slate-400 dark:text-zinc-500">
        {label}
      </dt>
      <dd className="text-xs font-medium text-slate-900 dark:text-zinc-100 mt-0.5 break-words">
        {value}
      </dd>
    </div>
  );
}

function SectionBlock({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="py-4 first:pt-0 last:pb-0">
      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-3">
        {title}
      </h3>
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
  const [tab, setTab] = useState<ProfileTab>("overview");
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
        if (active) {
          setTab("overview");
          setFetchState({ id: sevakId, data, error: null });
        }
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
      toast.success("Sevak Profile PDF downloaded.");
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

  const avail = profile?.availabilityStatus || "Available";
  const statusPill =
    profile?.status === "Arrived"
      ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900"
      : profile?.status === "Not Complete"
      ? "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900"
      : "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900";

  const availPill =
    avail === "Sick"
      ? "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900"
      : avail === "Unavailable"
      ? "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900"
      : "bg-slate-100 text-slate-700 border-slate-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700";

  const eduList = (profile?.educations || []).filter(
    (e) => e.degree || e.specialization || e.passoutYear
  );
  const empList = (resolved.employments || profile?.employments || []).filter(
    (e) => e.companyName || e.jobRole || e.specialization || e.specializationName
  );
  const famList = (profile?.familyMembers || []).filter((f) => f.name || f.relationship);
  const chhatralayaList = (resolved.chhatralayas || profile?.satsang?.chhatralayas || []).filter(
    (c) => c.resolvedName || displayVal(c.name)
  );
  const vidyamandirList = (resolved.vidyamandirs || profile?.satsang?.vidyamandirs || []).filter(
    (v) => v.resolvedName || displayVal(v.name)
  );
  const karyakarList = (resolved.registeredKaryakar || profile?.satsang?.registeredKaryakar || []).filter(
    (rk) => rk.activityName || displayVal(rk.activity) || rk.designationName
  );
  const utsavList = (profile?.satsang?.utsavSeva || []).filter(
    (u) => u.utsavName || u.department
  );
  const talentList = (profile?.other?.talents || []).filter(
    (t) => t.talent || t.grade || t.detail
  );
  const achList = (resolved.achievements || profile?.other?.achievements || []).filter(
    (a) => a.categoryName || a.otherAchievement || a.remarks || displayVal(a.category)
  );
  const langList = (resolved.languageProficiency || profile?.other?.languageProficiency || []).filter(
    (l) => l.languageName || displayVal(l.language)
  );

  const dobText = formatDate(p.birthDate);
  const dobWithAge = dobText ? `${dobText}${age ? ` (${age})` : ""}` : "";

  return (
    <Dialog open={Boolean(sevakId)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="!max-w-[96vw] sm:!max-w-3xl rounded-3xl p-0 overflow-hidden bg-white dark:bg-[#111216] border border-slate-200/80 dark:border-zinc-800 shadow-2xl">
        <DialogHeader className="sr-only">
          <DialogTitle>{fullName}</DialogTitle>
          <DialogDescription>Sevak Profile Summary</DialogDescription>
        </DialogHeader>

        {loading ? (
          <SevakProfileModalSkeleton />
        ) : error || !profile ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm font-medium text-rose-600">{error || "Profile not found."}</p>
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Close
            </Button>
          </div>
        ) : (
          <div className="flex flex-col max-h-[86dvh]">
            {/* Minimal Clean Header */}
            <div className="px-4 sm:px-6 pt-4 sm:pt-5 pb-3.5 pr-11 border-b border-slate-100 dark:border-zinc-800 shrink-0">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  {primaryPhoto ? (
                    <img
                      src={primaryPhoto}
                      alt={fullName}
                      className="w-14 h-14 rounded-full object-cover border border-slate-200 dark:border-zinc-700 shrink-0"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-full bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 flex items-center justify-center text-lg font-semibold shrink-0">
                      {p.firstName?.[0] || "S"}
                    </div>
                  )}

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-zinc-100 truncate">
                        {fullName}
                      </h2>
                      <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${statusPill}`}>
                        {profile.status || "—"}
                      </span>
                      <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${availPill}`}>
                        {avail}
                      </span>
                      {profile.isPermanentlyInactive && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full border bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900">
                          Permanently Inactive
                        </span>
                      )}
                    </div>
                    {profile.isPermanentlyInactive && profile.inactiveReason && (
                      <p className="text-[11px] text-rose-600 dark:text-rose-400 mt-0.5">
                        Left Program: {profile.inactiveReason}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-500 dark:text-zinc-400 mt-1">
                      <span className="font-mono font-medium text-blue-600 dark:text-blue-400">
                        {profile.ytkId || "—"}
                      </span>
                      <span>·</span>
                      <span>Roll #{profile.rollNumber ?? profile.rollNo ?? "—"}</span>
                      <span>·</span>
                      <span>Batch {profile.talimBatch || "—"}</span>
                      {profile.allocations?.room && (
                        <>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1 text-slate-700 dark:text-zinc-300 font-medium">
                            <BedDouble className="w-3.5 h-3.5 text-slate-400" />
                            Rm {profile.allocations.room.roomNumber} ({profile.allocations.room.sleepingType})
                          </span>
                        </>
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
                    className="h-8 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200 text-white text-xs font-medium cursor-pointer"
                  >
                    {downloadingPdf ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
                    ) : (
                      <FileDown className="w-3.5 h-3.5 mr-1.5" />
                    )}
                    Download PDF
                  </Button>
                  <Link
                    href={`/sevaks/${profile._id}`}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 text-xs font-medium text-slate-700 dark:text-zinc-200 transition"
                  >
                    <Pencil className="w-3 h-3" />
                    Edit
                  </Link>
                </div>
              </div>

              {/* Minimal Underline Tabs */}
              <div className="flex items-center gap-4 sm:gap-5 mt-4 -mb-3.5 border-t border-slate-100 dark:border-zinc-800/80 pt-2.5 overflow-x-auto">
                {[
                  { id: "overview" as const, label: "Overview" },
                  { id: "academics" as const, label: "Education, Work & Family" },
                  { id: "satsang" as const, label: "Satsang & Talents" },
                  { id: "portal" as const, label: "Allocations & Exams" },
                  {
                    id: "groth" as const,
                    label: `Groth${
                      profile.growthEntries?.length
                        ? ` (${profile.growthEntries.length})`
                        : ""
                    }`,
                  },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id)}
                    className={`pb-2.5 text-xs font-medium whitespace-nowrap border-b-2 transition cursor-pointer ${
                      tab === t.id
                        ? "border-blue-600 text-blue-600 dark:text-blue-400"
                        : "border-transparent text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Clean Scrollable Content */}
            <div className="overflow-y-auto px-4 sm:px-6 py-4 divide-y divide-slate-100 dark:divide-zinc-800">
              {tab === "overview" && (
                <>
                  {secondaryPhoto && (
                    <SectionBlock title="Photos">
                      <div className="flex items-center gap-5">
                        <div className="flex items-center gap-2.5">
                          <img
                            src={primaryPhoto}
                            alt="Latest Photo"
                            className="w-12 h-12 rounded-lg object-cover border border-slate-200"
                          />
                          <span className="text-xs text-slate-600 dark:text-zinc-400">Latest</span>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <img
                            src={secondaryPhoto}
                            alt="Registration Photo"
                            className="w-12 h-12 rounded-lg object-cover border border-slate-200"
                          />
                          <span className="text-xs text-slate-600 dark:text-zinc-400">Registration</span>
                        </div>
                      </div>
                    </SectionBlock>
                  )}

                  <SectionBlock title="Personal Identity">
                    <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-3">
                      <DetailItem label="Birth Date" value={dobWithAge} />
                      <DetailItem label="Gender" value={displayVal(p.gender)} />
                      <DetailItem label="Marital Status" value={displayVal(p.maritalStatus)} />
                      <DetailItem
                        label="Blood Group"
                        value={displayVal(resolved.bloodGroup || p.bloodGroup)}
                      />
                      <DetailItem label="Caste" value={displayVal(resolved.caste || p.caste)} />
                      <DetailItem label="Category" value={displayVal(resolved.category || p.category)} />
                      <DetailItem label="Height" value={p.height ? `${p.height} ft` : ""} />
                      <DetailItem
                        label="Goggles / Specs"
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
                      <DetailItem
                        label="Preferred Language"
                        value={displayVal(resolved.preferredLanguage || profile.other?.preferredLanguage)}
                      />
                    </dl>
                  </SectionBlock>

                  <SectionBlock title="Contact Details">
                    <dl className="grid grid-cols-1 sm:grid-cols-3 gap-x-6 gap-y-3">
                      <DetailItem
                        label="Primary Mobile"
                        value={
                          profile.contact?.primary?.mobileNo
                            ? `${profile.contact.primary.countryCode || "+91"} ${profile.contact.primary.mobileNo}`
                            : ""
                        }
                      />
                      <DetailItem
                        label="Primary WhatsApp"
                        value={
                          profile.contact?.primary?.whatsapp
                            ? `${profile.contact.primary.whatsappCountryCode || profile.contact.primary.countryCode || "+91"} ${profile.contact.primary.whatsapp}`
                            : ""
                        }
                      />
                      <DetailItem
                        label="Primary Email"
                        value={displayVal(profile.contact?.primary?.email)}
                      />
                      <DetailItem
                        label="Secondary Mobile"
                        value={
                          profile.contact?.secondary?.mobileNo
                            ? `${profile.contact.secondary.countryCode || "+91"} ${profile.contact.secondary.mobileNo}`
                            : ""
                        }
                      />
                      <DetailItem
                        label="Secondary WhatsApp"
                        value={
                          profile.contact?.secondary?.whatsapp
                            ? `${profile.contact.secondary.whatsappCountryCode || profile.contact.secondary.countryCode || "+91"} ${profile.contact.secondary.whatsapp}`
                            : ""
                        }
                      />
                      <DetailItem
                        label="Secondary Email"
                        value={displayVal(profile.contact?.secondary?.email)}
                      />
                    </dl>
                  </SectionBlock>

                  <SectionBlock title="Address & Kshetra">
                    <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-3">
                      {displayVal(curAddr.address) && (
                        <div className="col-span-2 sm:col-span-3">
                          <DetailItem label="Address" value={displayVal(curAddr.address)} />
                        </div>
                      )}
                      <DetailItem
                        label="City / Village"
                        value={displayVal(resolved.cityVillage || curAddr.cityVillage)}
                      />
                      <DetailItem
                        label="City Area"
                        value={displayVal(resolved.cityArea || curAddr.cityArea)}
                      />
                      <DetailItem label="Taluka" value={displayVal(curAddr.taluka)} />
                      <DetailItem label="District" value={displayVal(curAddr.district)} />
                      <DetailItem
                        label="State / Country"
                        value={[displayVal(curAddr.state), displayVal(curAddr.country)].filter(Boolean).join(", ")}
                      />
                      <DetailItem label="Pincode" value={displayVal(curAddr.pincode)} />
                      <DetailItem
                        label="Current Kshetra"
                        value={displayVal(resolved.currentKshetra || curAddr.kshetra)}
                      />
                      <DetailItem label="Current Mandir" value={displayVal(curAddr.mandir)} />
                      <DetailItem label="Current Nirdeshak" value={displayVal(curAddr.nirdeshak)} />
                      <DetailItem
                        label="Curr. Sant Nirdeshak"
                        value={displayVal(curAddr.santNirdeshak)}
                      />
                      <DetailItem
                        label="Talim Kshetra"
                        value={displayVal(resolved.talimKshetra || profile.addresses?.talimKshetra)}
                      />
                      <DetailItem
                        label="Talim Mandir"
                        value={displayVal(profile.addresses?.talimMandir)}
                      />
                      <DetailItem
                        label="Talim Nirdeshak"
                        value={displayVal(profile.addresses?.talimNirdeshak)}
                      />
                      <DetailItem
                        label="Talim Sant Nirdeshak"
                        value={displayVal(profile.addresses?.talimSantNirdeshak)}
                      />
                      <DetailItem
                        label="Submitted Kshetra"
                        value={displayVal(
                          resolved.submittedFromKshetra || profile.addresses?.submittedFromKshetra
                        )}
                      />
                      <DetailItem
                        label="Submitted Mandir"
                        value={displayVal(profile.addresses?.submittedMandir)}
                      />
                      <DetailItem
                        label="Submitted Nirdeshak"
                        value={displayVal(profile.addresses?.submittedNirdeshak)}
                      />
                      <DetailItem
                        label="Submitted Sant Nirdeshak"
                        value={displayVal(profile.addresses?.submittedSantNirdeshak)}
                      />
                    </dl>
                  </SectionBlock>

                  {(profile.referee?.name ||
                    profile.inspiredBy?.ytkSevak?.selected ||
                    profile.inspiredBy?.sant?.selected ||
                    profile.inspiredBy?.bapa?.selected ||
                    profile.inspiredBy?.yuvaSabha?.selected ||
                    profile.inspiredBy?.other?.selected) && (
                    <SectionBlock title="Referee & Inspiration">
                      <dl className="grid grid-cols-1 sm:grid-cols-3 gap-x-6 gap-y-3">
                        <DetailItem label="Referee Name" value={displayVal(profile.referee?.name)} />
                        <DetailItem label="Referee City" value={displayVal(profile.referee?.cityVillage)} />
                        <DetailItem
                          label="Referee Mobile"
                          value={
                            profile.referee?.mobileNo
                              ? `${profile.referee.countryCode || "+91"} ${profile.referee.mobileNo}`
                              : ""
                          }
                        />
                        {profile.inspiredBy?.ytkSevak?.selected && (
                          <DetailItem
                            label="Inspired By (YTK Sevak)"
                            value={
                              [
                                profile.inspiredBy.ytkSevak.name,
                                profile.inspiredBy.ytkSevak.ytkId,
                                profile.inspiredBy.ytkSevak.city,
                              ]
                                .filter(Boolean)
                                .join(" · ") || "Yes"
                            }
                          />
                        )}
                        {profile.inspiredBy?.sant?.selected && (
                          <DetailItem
                            label="Inspired By (Sant)"
                            value={displayVal(profile.inspiredBy.sant.santName) || "Yes"}
                          />
                        )}
                        {profile.inspiredBy?.bapa?.selected && (
                          <DetailItem
                            label="Inspired By (Bapa)"
                            value={
                              (profile.inspiredBy.bapa.interactions || [])
                                .map((i) => i.type || i.note)
                                .filter(Boolean)
                                .join(", ") || "Yes"
                            }
                          />
                        )}
                        {profile.inspiredBy?.yuvaSabha?.selected && (
                          <DetailItem
                            label="Inspired By (Yuva Sabha)"
                            value={displayVal(profile.inspiredBy.yuvaSabha.note) || "Yes"}
                          />
                        )}
                        {profile.inspiredBy?.other?.selected && (
                          <DetailItem
                            label="Inspired By (Other)"
                            value={displayVal(profile.inspiredBy.other.note) || "Yes"}
                          />
                        )}
                      </dl>
                    </SectionBlock>
                  )}
                </>
              )}

              {tab === "academics" && (
                <>
                  <SectionBlock title="Education">
                    {eduList.length === 0 ? (
                      <p className="text-xs text-slate-400">No education details recorded.</p>
                    ) : (
                      <div className="overflow-x-auto -mx-1 px-1">
                        <table className="w-full min-w-[420px] text-xs text-left">
                          <thead className="border-b border-slate-200 dark:border-zinc-800 text-[11px] text-slate-500">
                            <tr>
                              <th className="py-2 pr-3 font-medium">Degree</th>
                              <th className="py-2 pr-3 font-medium">Specialization</th>
                              <th className="py-2 pr-3 font-medium">Year</th>
                              <th className="py-2 font-medium">Remark</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                            {eduList.map((e, i) => (
                              <tr key={i}>
                                <td className="py-2 pr-3 font-medium">{displayVal(e.degree) || "—"}</td>
                                <td className="py-2 pr-3">{displayVal(e.specialization) || "—"}</td>
                                <td className="py-2 pr-3">{displayVal(e.passoutYear) || "—"}</td>
                                <td className="py-2 text-slate-500">{displayVal(e.remark) || "—"}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </SectionBlock>

                  <SectionBlock title="Employment / Work">
                    {empList.length === 0 ? (
                      <p className="text-xs text-slate-400">No employment history recorded.</p>
                    ) : (
                      <div className="overflow-x-auto -mx-1 px-1">
                        <table className="w-full min-w-[460px] text-xs text-left">
                          <thead className="border-b border-slate-200 dark:border-zinc-800 text-[11px] text-slate-500">
                            <tr>
                              <th className="py-2 pr-3 font-medium">Company</th>
                              <th className="py-2 pr-3 font-medium">Role</th>
                              <th className="py-2 pr-3 font-medium">Specialization</th>
                              <th className="py-2 pr-3 font-medium">Industry</th>
                              <th className="py-2 font-medium">Period</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                            {empList.map((e, i) => (
                              <tr key={i}>
                                <td className="py-2 pr-3 font-medium">{displayVal(e.companyName) || "—"}</td>
                                <td className="py-2 pr-3">{displayVal(e.jobRole) || "—"}</td>
                                <td className="py-2 pr-3">
                                  {displayVal(e.specializationName || e.specialization) || "—"}
                                </td>
                                <td className="py-2 pr-3">{displayVal(e.industryType) || "—"}</td>
                                <td className="py-2 whitespace-nowrap text-slate-500">
                                  {displayVal(e.fromYear) || "?"} – {displayVal(e.toYear) || "Present"}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </SectionBlock>

                  <SectionBlock title="Family Members">
                    {famList.length === 0 ? (
                      <p className="text-xs text-slate-400">No family members recorded.</p>
                    ) : (
                      <div className="overflow-x-auto -mx-1 px-1">
                        <table className="w-full min-w-[440px] text-xs text-left">
                          <thead className="border-b border-slate-200 dark:border-zinc-800 text-[11px] text-slate-500">
                            <tr>
                              <th className="py-2 pr-3 font-medium">Relation</th>
                              <th className="py-2 pr-3 font-medium">Name</th>
                              <th className="py-2 pr-3 font-medium">Satsang</th>
                              <th className="py-2 pr-3 font-medium">Mobile</th>
                              <th className="py-2 font-medium">Occupation / Work</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                            {famList.map((f, i) => (
                              <tr key={i}>
                                <td className="py-2 pr-3 font-medium">{displayVal(f.relationship) || "—"}</td>
                                <td className="py-2 pr-3">{displayVal(f.name) || "—"}</td>
                                <td className="py-2 pr-3">{displayVal(f.satsangStatus) || "—"}</td>
                                <td className="py-2 pr-3 whitespace-nowrap">
                                  {f.mobileNo ? `${f.countryCode || "+91"} ${f.mobileNo}` : "—"}
                                </td>
                                <td className="py-2 text-slate-600 dark:text-zinc-300">
                                  {[f.occupation, f.companyName || f.businessType || f.industryType]
                                    .filter(Boolean)
                                    .join(" · ") || "—"}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </SectionBlock>
                </>
              )}

              {tab === "satsang" && (
                <>
                  <SectionBlock title="Satsang Background">
                    <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-3">
                      <DetailItem label="BAPS ID" value={displayVal(profile.satsang?.bapsId)} />
                      <DetailItem
                        label="Satsangi Since"
                        value={displayVal(profile.satsang?.satsangiSince)}
                      />
                      <DetailItem
                        label="Swayamsevak Seva"
                        value={
                          Array.isArray(profile.satsang?.swayamsevak) &&
                          profile.satsang.swayamsevak.length > 0
                            ? profile.satsang.swayamsevak.join(", ")
                            : ""
                        }
                      />
                      <DetailItem
                        label="Chhatralaya Stay"
                        value={
                          chhatralayaList.length > 0
                            ? chhatralayaList
                                .map(
                                  (c) =>
                                    `${displayVal(c.resolvedName || c.name)} (${displayVal(c.from) || "?"}–${displayVal(c.to) || "?"})`
                                )
                                .join(", ")
                            : ""
                        }
                      />
                      <DetailItem
                        label="Vidyamandir Stay"
                        value={
                          vidyamandirList.length > 0
                            ? vidyamandirList
                                .map(
                                  (v) =>
                                    `${displayVal(v.resolvedName || v.name)} (${displayVal(v.from) || "?"}–${displayVal(v.to) || "?"})`
                                )
                                .join(", ")
                            : ""
                        }
                      />
                    </dl>
                  </SectionBlock>

                  {karyakarList.length > 0 && (
                    <SectionBlock title="Registered Karyakar">
                      <div className="overflow-x-auto -mx-1 px-1">
                        <table className="w-full min-w-[380px] text-xs text-left">
                          <thead className="border-b border-slate-200 dark:border-zinc-800 text-[11px] text-slate-500">
                            <tr>
                              <th className="py-2 pr-3 font-medium">Activity</th>
                              <th className="py-2 pr-3 font-medium">Designation</th>
                              <th className="py-2 font-medium">Details</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                            {karyakarList.map((rk, i) => (
                              <tr key={i}>
                                <td className="py-2 pr-3 font-medium">
                                  {displayVal(rk.activityName || rk.activity) || "—"}
                                </td>
                                <td className="py-2 pr-3">
                                  {displayVal(rk.designationName || rk.designation) || "—"}
                                </td>
                                <td className="py-2 text-slate-500">{displayVal(rk.details) || "—"}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </SectionBlock>
                  )}

                  {utsavList.length > 0 && (
                    <SectionBlock title="Utsav Seva">
                      <div className="overflow-x-auto -mx-1 px-1">
                        <table className="w-full min-w-[400px] text-xs text-left">
                          <thead className="border-b border-slate-200 dark:border-zinc-800 text-[11px] text-slate-500">
                            <tr>
                              <th className="py-2 pr-3 font-medium">Utsav</th>
                              <th className="py-2 pr-3 font-medium">Department</th>
                              <th className="py-2 pr-3 font-medium">Role</th>
                              <th className="py-2 font-medium">Days</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                            {utsavList.map((u, i) => (
                              <tr key={i}>
                                <td className="py-2 pr-3 font-medium">{displayVal(u.utsavName) || "—"}</td>
                                <td className="py-2 pr-3">{displayVal(u.department) || "—"}</td>
                                <td className="py-2 pr-3">{displayVal(u.roleType) || "—"}</td>
                                <td className="py-2">{displayVal(u.days) || "—"}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </SectionBlock>
                  )}

                  {(talentList.length > 0 || achList.length > 0 || langList.length > 0) && (
                    <SectionBlock title="Talents, Achievements & Languages">
                      <div className="space-y-4">
                        {talentList.length > 0 && (
                          <div className="overflow-x-auto -mx-1 px-1">
                            <table className="w-full min-w-[400px] text-xs text-left">
                              <thead className="border-b border-slate-200 dark:border-zinc-800 text-[11px] text-slate-500">
                                <tr>
                                  <th className="py-2 pr-3 font-medium">Talent</th>
                                  <th className="py-2 pr-3 font-medium">Grade</th>
                                  <th className="py-2 pr-3 font-medium">Experience</th>
                                  <th className="py-2 font-medium">Detail</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                                {talentList.map((t, i) => (
                                  <tr key={i}>
                                    <td className="py-2 pr-3 font-medium">{displayVal(t.talent) || "—"}</td>
                                    <td className="py-2 pr-3">{displayVal(t.grade) || "—"}</td>
                                    <td className="py-2 pr-3">{displayVal(t.experience) || "—"}</td>
                                    <td className="py-2 text-slate-500">{displayVal(t.detail) || "—"}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}

                        {achList.length > 0 && (
                          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
                            {achList.map((a, i) => (
                              <DetailItem
                                key={i}
                                label={displayVal(a.categoryName || a.category) || `Achievement #${i + 1}`}
                                value={[a.otherAchievement, a.remarks].filter(Boolean).join(" — ") || "Recorded"}
                              />
                            ))}
                          </dl>
                        )}

                        {langList.length > 0 && (
                          <div className="overflow-x-auto -mx-1 px-1">
                            <table className="w-full min-w-[400px] text-xs text-left">
                              <thead className="border-b border-slate-200 dark:border-zinc-800 text-[11px] text-slate-500">
                                <tr>
                                  <th className="py-2 pr-3 font-medium">Language</th>
                                  <th className="py-2 pr-3 font-medium">Listening</th>
                                  <th className="py-2 pr-3 font-medium">Reading</th>
                                  <th className="py-2 pr-3 font-medium">Speaking</th>
                                  <th className="py-2 font-medium">Writing</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                                {langList.map((l, i) => (
                                  <tr key={i}>
                                    <td className="py-2 pr-3 font-medium">
                                      {displayVal(l.languageName || l.language) || "—"}
                                    </td>
                                    <td className="py-2 pr-3">{displayVal(l.listening) || "—"}</td>
                                    <td className="py-2 pr-3">{displayVal(l.reading) || "—"}</td>
                                    <td className="py-2 pr-3">{displayVal(l.speaking) || "—"}</td>
                                    <td className="py-2">{displayVal(l.writing) || "—"}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    </SectionBlock>
                  )}
                </>
              )}

              {tab === "portal" && (
                <>
                  <SectionBlock title="Portal Allocations">
                    <dl className="grid grid-cols-1 sm:grid-cols-3 gap-x-6 gap-y-3">
                      <DetailItem
                        label="Room"
                        value={
                          profile.allocations?.room
                            ? `Room ${profile.allocations.room.roomNumber}${
                                profile.allocations.room.floor
                                  ? ` (${profile.allocations.room.floor})`
                                  : ""
                              } · ${profile.allocations.room.sleepingType}`
                            : "Not Allocated"
                        }
                      />
                      <DetailItem
                        label="Classroom Seat(s)"
                        value={
                          profile.allocations?.seats?.length
                            ? profile.allocations.seats
                                .map((s) => `${s.classroomName} (${s.seatId})`)
                                .join(", ")
                            : "Not Assigned"
                        }
                      />
                      <DetailItem
                        label="Group(s)"
                        value={
                          profile.allocations?.groups?.length
                            ? profile.allocations.groups
                                .map((g) => `${g.sessionName}: ${g.groupTitle}`)
                                .join(", ")
                            : "Not Assigned"
                        }
                      />
                    </dl>
                  </SectionBlock>

                  <SectionBlock title="Exam Results">
                    {!profile.examResults?.length ? (
                      <p className="text-xs text-slate-400">No exam marks recorded yet.</p>
                    ) : (
                      <div className="overflow-x-auto -mx-1 px-1">
                        <table className="w-full min-w-[440px] text-xs text-left">
                          <thead className="border-b border-slate-200 dark:border-zinc-800 text-[11px] text-slate-500">
                            <tr>
                              <th className="py-2 pr-3 font-medium">Exam</th>
                              <th className="py-2 pr-3 font-medium">Date</th>
                              <th className="py-2 pr-3 font-medium">Marks</th>
                              <th className="py-2 pr-3 font-medium">%</th>
                              <th className="py-2 pr-3 font-medium">Grade</th>
                              <th className="py-2 font-medium">Result</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                            {profile.examResults.map((ex, i) => (
                              <tr key={i}>
                                <td className="py-2 pr-3 font-medium">{ex.examName}</td>
                                <td className="py-2 pr-3 text-slate-500">{formatDate(ex.examDate) || "—"}</td>
                                <td className="py-2 pr-3">
                                  {ex.status === "Absent"
                                    ? "Absent"
                                    : `${ex.marksObtained} / ${ex.maxMarks}`}
                                </td>
                                <td className="py-2 pr-3">{ex.percentage}%</td>
                                <td className="py-2 pr-3">{ex.grade}</td>
                                <td className="py-2 font-semibold">{ex.result}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </SectionBlock>
                </>
              )}

              {tab === "groth" && (
                <SectionBlock title="Groth — Prasang, Gun, Skill & Vishesh Seva">
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-slate-500 dark:text-zinc-400">
                        Holistic growth evaluations recorded for this Sevak.
                      </p>
                      <Link
                        href={`/groth?sevakId=${profile._id}`}
                        className="inline-flex items-center gap-1 rounded-full bg-blue-50 dark:bg-blue-950/60 border border-blue-200/70 dark:border-blue-800/60 px-3 py-1 text-[11px] font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-100 transition"
                      >
                        <Sparkles className="w-3 h-3" />
                        Open in Groth
                        <ArrowUpRight className="w-3 h-3" />
                      </Link>
                    </div>

                    {!profile.growthEntries?.length ? (
                      <p className="text-xs text-slate-400 py-2">
                        No Groth entries recorded yet.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {profile.growthEntries.map((g) => (
                          <div
                            key={String(g._id)}
                            className="rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-slate-50/70 dark:bg-[#171920] p-3.5 space-y-1.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="rounded-full bg-blue-50 dark:bg-blue-950/60 border border-blue-200/70 dark:border-blue-800/60 px-2 py-0.5 text-[10px] font-semibold text-blue-700 dark:text-blue-300">
                                  {g.category}
                                </span>
                                {g.level && (
                                  <span className="rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/70 dark:border-emerald-800/60 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                                    {g.level}
                                  </span>
                                )}
                              </div>
                              <span className="text-[11px] text-slate-400">
                                {g.eventDate
                                  ? formatDate(String(g.eventDate).slice(0, 10))
                                  : "—"}
                              </span>
                            </div>
                            <p className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                              {g.title}
                            </p>
                            <p className="text-xs text-slate-600 dark:text-zinc-300 whitespace-pre-line">
                              {g.description}
                            </p>
                            {g.recordedByName && (
                              <p className="text-[10px] text-slate-400">
                                Recorded by {g.recordedByName}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </SectionBlock>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
