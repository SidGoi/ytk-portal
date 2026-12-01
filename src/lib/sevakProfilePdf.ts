import { jsPDF } from "jspdf";
import type { FullSevakProfile } from "@/types/sevakProfile";
import { sanitizeExportCell } from "@/lib/exportUtils";

function safeVal(val: unknown): string {
  const s = sanitizeExportCell(val);
  if (s === "" || s === null || s === undefined) return "";
  return String(s).trim();
}

function formatDateDisplay(val?: string | null): string {
  if (!val) return "";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function calculateAge(birthDate?: string): string {
  if (!birthDate) return "";
  const dob = new Date(birthDate);
  if (Number.isNaN(dob.getTime())) return "";
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  const m = now.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) age--;
  return age >= 0 && age < 120 ? `${age} yrs` : "";
}

async function loadImageDataUrl(url?: string): Promise<string | null> {
  if (!url || typeof window === "undefined") return null;
  return new Promise((resolve) => {
    let settled = false;
    const finish = (res: string | null) => {
      if (settled) return;
      settled = true;
      resolve(res);
    };
    const timer = setTimeout(() => finish(null), 2500);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      clearTimeout(timer);
      try {
        const size = 240;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) return finish(null);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, size, size);
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        finish(canvas.toDataURL("image/jpeg", 0.85));
      } catch {
        finish(null);
      }
    };
    img.onerror = () => {
      clearTimeout(timer);
      finish(null);
    };
    img.src = url;
  });
}

export async function downloadSevakProfilePdf(sevak: FullSevakProfile): Promise<void> {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const usableW = pageWidth - marginX * 2;
  const bottomLimit = pageHeight - 14;

  const fullName =
    [sevak.personal?.firstName, sevak.personal?.middleName, sevak.personal?.lastName]
      .filter(Boolean)
      .join(" ") || "Sevak Profile";
  const roll = sevak.rollNumber ?? sevak.rollNo ?? "—";
  const batch = sevak.talimBatch || "—";
  const ytkId = sevak.ytkId || "—";
  const availability = sevak.availabilityStatus || "Available";

  const photoUrl = sevak.personal?.latestPhotoUrl || sevak.personal?.sevakPhotoUrl;
  const photoDataUrl = await loadImageDataUrl(photoUrl);

  // Minimal Executive White Header
  const textMaxW = photoDataUrl ? usableW - 28 : usableW;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text("YUVA TALIM KENDRA  ·  SEVAK PROFILE", marginX, 13);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.setTextColor(15, 23, 42);
  const nameLine = doc.splitTextToSize(fullName, textMaxW)[0] || fullName;
  doc.text(nameLine, marginX, 20);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `${ytkId}   ·   Roll #${roll}   ·   Batch ${batch}   ·   ${sevak.status || "—"}   ·   ${availability}`,
    marginX,
    25.8
  );

  const mob = sevak.contact?.primary?.mobileNo
    ? `${sevak.contact.primary.countryCode || "+91"} ${sevak.contact.primary.mobileNo}`
    : "";
  const subMeta = [
    ...(mob ? [`Mobile: ${mob}`] : []),
    `Generated: ${new Date().toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    })}`,
  ].join("   ·   ");
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(subMeta, marginX, 30.8);

  if (photoDataUrl) {
    const px = marginX + usableW - 21;
    const py = 11.5;
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.rect(px - 0.5, py - 0.5, 21, 21, "S");
    doc.addImage(photoDataUrl, "JPEG", px, py, 20, 20);
  }

  doc.setDrawColor(30, 41, 59);
  doc.setLineWidth(0.45);
  doc.line(marginX, 35.5, pageWidth - marginX, 35.5);

  let curY = 41.5;

  const ensureSpace = (neededH: number) => {
    if (curY + neededH <= bottomLimit) return;
    doc.addPage();
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(`${fullName}  (${ytkId} · Roll #${roll} · Batch ${batch})`, marginX, 13);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.line(marginX, 15.5, pageWidth - marginX, 15.5);
    curY = 20.5;
  };

  const drawSectionHeader = (title: string) => {
    ensureSpace(13);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    doc.text(title.toUpperCase(), marginX, curY + 3.5);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.line(marginX, curY + 5, pageWidth - marginX, curY + 5);
    curY += 8.2;
  };

  // Shows ONLY non-empty useful fields in a crisp 2-column grid
  const drawKeyValueGrid = (rawPairs: Array<[string, string]>) => {
    const pairs = rawPairs.filter(([, val]) => Boolean(val && val.trim()));
    if (pairs.length === 0) return;

    const colW = (usableW - 6) / 2;
    for (let i = 0; i < pairs.length; i += 2) {
      const left = pairs[i];
      const right = pairs[i + 1];

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      const lValLines = doc.splitTextToSize(left[1], colW - 34) as string[];
      const rValLines = right
        ? (doc.splitTextToSize(right[1], colW - 34) as string[])
        : [];
      const maxLines = Math.max(1, lValLines.length, rValLines.length);
      const rowH = Math.max(5.2, maxLines * 3.6 + 1.8);

      ensureSpace(rowH + 1);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.4);
      doc.setTextColor(100, 116, 139);
      doc.text(left[0], marginX, curY + 3.5);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      lValLines.forEach((ln, idx) => {
        doc.text(ln, marginX + 34, curY + 3.5 + idx * 3.6);
      });

      if (right) {
        const rx = marginX + colW + 6;
        doc.setFont("helvetica", "bold");
        doc.setFontSize(7.4);
        doc.setTextColor(100, 116, 139);
        doc.text(right[0], rx, curY + 3.5);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(15, 23, 42);
        rValLines.forEach((ln, idx) => {
          doc.text(ln, rx + 34, curY + 3.5 + idx * 3.6);
        });
      }

      doc.setDrawColor(241, 245, 249);
      doc.setLineWidth(0.15);
      doc.line(marginX, curY + rowH, pageWidth - marginX, curY + rowH);
      curY += rowH + 0.5;
    }
    curY += 3;
  };

  const drawSimpleTable = (
    headers: string[],
    rows: string[][],
    weights?: number[]
  ) => {
    if (rows.length === 0) return;

    const rawW = weights || headers.map(() => 1);
    const totalW = rawW.reduce((a, b) => a + b, 0) || 1;
    const colWidths = rawW.map((w) => (w / totalW) * usableW);

    const drawHeaderRow = () => {
      ensureSpace(11);
      doc.setDrawColor(148, 163, 184);
      doc.setLineWidth(0.25);
      doc.line(marginX, curY, pageWidth - marginX, curY);
      doc.line(marginX, curY + 6, pageWidth - marginX, curY + 6);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.3);
      doc.setTextColor(51, 65, 85);
      let cx = marginX;
      headers.forEach((h, idx) => {
        const clipped = doc.splitTextToSize(h, Math.max(8, colWidths[idx] - 2))[0] || h;
        doc.text(clipped, cx + 1, curY + 4.2);
        cx += colWidths[idx];
      });
      curY += 6;
    };

    drawHeaderRow();

    rows.forEach((row) => {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      const wrapped = row.map((cell, idx) =>
        doc.splitTextToSize(cell || "—", Math.max(8, colWidths[idx] - 2)) as string[]
      );
      const maxLines = Math.max(1, ...wrapped.map((w) => w.length));
      const rowH = Math.max(5.2, maxLines * 3.4 + 2);

      if (curY + rowH > bottomLimit) {
        ensureSpace(rowH + 8);
        drawHeaderRow();
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7.5);
      }

      doc.setDrawColor(232, 236, 241);
      doc.setLineWidth(0.15);
      doc.line(marginX, curY + rowH, pageWidth - marginX, curY + rowH);

      doc.setTextColor(15, 23, 42);
      let cx = marginX;
      wrapped.forEach((lines, idx) => {
        lines.forEach((ln, lIdx) => {
          doc.text(ln, cx + 1, curY + 3.7 + lIdx * 3.4);
        });
        cx += colWidths[idx];
      });
      curY += rowH;
    });

    curY += 3.5;
  };

  const resolved = sevak.resolvedProfile || {};
  const p = sevak.personal || {};
  const curAddr = sevak.addresses?.current || {};
  const age = calculateAge(p.birthDate);
  const dobDisplay = formatDateDisplay(p.birthDate);

  // 1. Personal & Identity
  drawSectionHeader("Personal & Identity");
  drawKeyValueGrid([
    ["Full Name", fullName],
    ["YTK ID / Roll", `${ytkId} (Roll #${roll})`],
    ["Batch / Status", `${batch} · ${sevak.status || "—"}`],
    ["Availability", availability],
    ["Birth Date", dobDisplay ? `${dobDisplay}${age ? ` (${age})` : ""}` : ""],
    ["Gender", safeVal(p.gender)],
    ["Marital Status", safeVal(p.maritalStatus)],
    ["Blood Group", safeVal(resolved.bloodGroup || p.bloodGroup)],
    ["Caste", safeVal(resolved.caste || p.caste)],
    ["Category", safeVal(resolved.category || p.category)],
    ["Height", p.height ? `${p.height} ft` : ""],
    [
      "Goggles / Lens",
      p.hasGoggles
        ? `Yes${p.lensNumber !== undefined && p.lensNumber !== "" ? ` (${p.lensNumber})` : ""}`
        : "",
    ],
    ["Preferred Lang.", safeVal(resolved.preferredLanguage || sevak.other?.preferredLanguage)],
  ]);

  // 2. Contact Details
  const c1 = sevak.contact?.primary;
  const c2 = sevak.contact?.secondary;
  const contactPairs: Array<[string, string]> = [
    ["Primary Mobile", c1?.mobileNo ? `${c1.countryCode || "+91"} ${c1.mobileNo}` : ""],
    ["Primary WhatsApp", c1?.whatsapp ? `${c1.whatsappCountryCode || c1.countryCode || "+91"} ${c1.whatsapp}` : ""],
    ["Primary Email", safeVal(c1?.email)],
    ["Secondary Mobile", c2?.mobileNo ? `${c2.countryCode || "+91"} ${c2.mobileNo}` : ""],
    ["Secondary WhatsApp", c2?.whatsapp ? `${c2.whatsappCountryCode || c2.countryCode || "+91"} ${c2.whatsapp}` : ""],
    ["Secondary Email", safeVal(c2?.email)],
  ];
  if (contactPairs.some(([, v]) => Boolean(v))) {
    drawSectionHeader("Contact");
    drawKeyValueGrid(contactPairs);
  }

  // 3. Address & Kshetra
  const addrPairs: Array<[string, string]> = [
    ["Address", safeVal(curAddr.address)],
    ["City / Village", safeVal(resolved.cityVillage || curAddr.cityVillage)],
    ["City Area", safeVal(resolved.cityArea || curAddr.cityArea)],
    ["Taluka", safeVal(curAddr.taluka)],
    ["District", safeVal(curAddr.district)],
    ["State / Country", [safeVal(curAddr.state), safeVal(curAddr.country)].filter(Boolean).join(", ")],
    ["Pincode", safeVal(curAddr.pincode)],
    ["Current Kshetra", safeVal(resolved.currentKshetra || curAddr.kshetra)],
    ["Current Mandir", safeVal(curAddr.mandir)],
    ["Curr. Nirdeshak", safeVal(curAddr.nirdeshak)],
    ["Curr. Sant Nird.", safeVal(curAddr.santNirdeshak)],
    ["Talim Kshetra", safeVal(resolved.talimKshetra || sevak.addresses?.talimKshetra)],
    ["Talim Mandir", safeVal(sevak.addresses?.talimMandir)],
    ["Talim Nirdeshak", safeVal(sevak.addresses?.talimNirdeshak)],
    ["Submitted Kshetra", safeVal(resolved.submittedFromKshetra || sevak.addresses?.submittedFromKshetra)],
    ["Submitted Mandir", safeVal(sevak.addresses?.submittedMandir)],
  ];
  if (addrPairs.some(([, v]) => Boolean(v))) {
    drawSectionHeader("Address & Kshetra");
    drawKeyValueGrid(addrPairs);
  }

  // 4. Referee & Inspiration
  const ib = sevak.inspiredBy;
  const bapaTypes = (ib?.bapa?.interactions || [])
    .map((x) => x.type || x.note || "")
    .filter(Boolean)
    .join(", ");
  const refPairs: Array<[string, string]> = [
    ["Referee Name", safeVal(sevak.referee?.name)],
    ["Referee City", safeVal(sevak.referee?.cityVillage)],
    [
      "Referee Mobile",
      sevak.referee?.mobileNo ? `${sevak.referee.countryCode || "+91"} ${sevak.referee.mobileNo}` : "",
    ],
    [
      "YTK Sevak",
      ib?.ytkSevak?.selected
        ? [ib.ytkSevak.name, ib.ytkSevak.ytkId, ib.ytkSevak.city].filter(Boolean).join(" · ") || "Yes"
        : "",
    ],
    ["Sant", ib?.sant?.selected ? safeVal(ib.sant.santName) || "Yes" : ""],
    ["Bapa", ib?.bapa?.selected ? bapaTypes || "Yes" : ""],
    ["Yuva Sabha", ib?.yuvaSabha?.selected ? safeVal(ib.yuvaSabha.note) || "Yes" : ""],
    ["Other", ib?.other?.selected ? safeVal(ib.other.note) || "Yes" : ""],
  ];
  if (refPairs.some(([, v]) => Boolean(v))) {
    drawSectionHeader("Referee & Inspiration");
    drawKeyValueGrid(refPairs);
  }

  // 5. Education & Employment History
  const eduRows = (sevak.educations || [])
    .filter((e) => e.degree || e.specialization || e.passoutYear)
    .map((e) => [
      safeVal(e.degree) || "—",
      safeVal(e.specialization) || "—",
      safeVal(e.passoutYear) || "—",
      safeVal(e.remark) || "—",
    ]);
  const empList = (resolved.employments || sevak.employments || []).filter(
    (e) => e.companyName || e.jobRole || e.specializationName || e.specialization
  );
  const empRows = empList.map((e) => [
    safeVal(e.companyName) || "—",
    safeVal(e.jobRole) || "—",
    safeVal(e.specializationName || e.specialization) || "—",
    safeVal(e.industryType) || "—",
    `${safeVal(e.fromYear) || "?"} – ${safeVal(e.toYear) || "Present"}`,
  ]);
  if (eduRows.length > 0 || empRows.length > 0) {
    drawSectionHeader("Education & Employment");
    drawSimpleTable(["Degree", "Specialization", "Year", "Remark"], eduRows, [2.2, 2.4, 1.1, 2.2]);
    drawSimpleTable(["Company", "Job Role", "Specialization", "Industry", "Period"], empRows, [2, 1.7, 1.7, 1.6, 1.2]);
  }

  // 6. Family Members
  const famRows = (sevak.familyMembers || [])
    .filter((f) => f.name || f.relationship)
    .map((f) => [
      safeVal(f.relationship) || "—",
      safeVal(f.name) || "—",
      safeVal(f.satsangStatus) || "—",
      f.mobileNo ? `${f.countryCode || "+91"} ${f.mobileNo}` : "—",
      safeVal(f.occupation) || "—",
      safeVal(f.companyName || f.businessType || f.industryType || f.details) || "—",
    ]);
  if (famRows.length > 0) {
    drawSectionHeader("Family Members");
    drawSimpleTable(
      ["Relationship", "Full Name", "Satsang", "Mobile", "Occupation", "Work / Details"],
      famRows,
      [1.3, 2, 1.1, 1.5, 1.2, 2]
    );
  }

  // 7. Satsang & Seva Background
  const sat = sevak.satsang || {};
  const chhatralayaList = (resolved.chhatralayas || sat.chhatralayas || [])
    .filter((c) => c.resolvedName || safeVal(c.name))
    .map((c) => `${safeVal(c.resolvedName || c.name)} (${safeVal(c.from) || "?"}–${safeVal(c.to) || "?"})`)
    .join(", ");
  const vidyamandirList = (resolved.vidyamandirs || sat.vidyamandirs || [])
    .filter((v) => v.resolvedName || safeVal(v.name))
    .map((v) => `${safeVal(v.resolvedName || v.name)} (${safeVal(v.from) || "?"}–${safeVal(v.to) || "?"})`)
    .join(", ");
  const swayam = Array.isArray(sat.swayamsevak) ? sat.swayamsevak.filter(Boolean).join(", ") : "";
  const rkList = (resolved.registeredKaryakar || sat.registeredKaryakar || [])
    .filter((rk) => rk.activityName || safeVal(rk.activity) || rk.designationName)
    .map((rk) => [
      safeVal(rk.activityName || rk.activity) || "—",
      safeVal(rk.designationName || rk.designation) || "—",
      safeVal(rk.details) || "—",
    ]);
  const utsavList = (sat.utsavSeva || [])
    .filter((u) => u.utsavName || u.department)
    .map((u) => [
      safeVal(u.utsavName) || "—",
      safeVal(u.department) || "—",
      safeVal(u.roleType) || "—",
      safeVal(u.days) || "—",
    ]);
  const satPairs: Array<[string, string]> = [
    ["BAPS ID", safeVal(sat.bapsId)],
    ["Satsangi Since", safeVal(sat.satsangiSince)],
    ["Chhatralaya", chhatralayaList],
    ["Vidyamandir", vidyamandirList],
    ["Swayamsevak", swayam],
  ];
  if (satPairs.some(([, v]) => Boolean(v)) || rkList.length > 0 || utsavList.length > 0) {
    drawSectionHeader("Satsang & Seva");
    drawKeyValueGrid(satPairs);
    drawSimpleTable(["Karyakar Activity", "Designation", "Details"], rkList, [2, 2, 3]);
    drawSimpleTable(["Utsav", "Department", "Role", "Days"], utsavList, [2.2, 2.2, 1.6, 1]);
  }

  // 8. Talents, Achievements & Languages
  const achText = (resolved.achievements || sevak.other?.achievements || [])
    .map((a) =>
      [a.categoryName || safeVal(a.category), a.otherAchievement, a.remarks]
        .filter(Boolean)
        .join(" - ")
    )
    .filter(Boolean)
    .join(" | ");
  const talentRows = (sevak.other?.talents || [])
    .filter((t) => t.talent || t.grade || t.detail)
    .map((t) => [
      safeVal(t.talent) || "—",
      safeVal(t.grade) || "—",
      safeVal(t.experience) || "—",
      safeVal(t.detail) || "—",
    ]);
  const langRows = (resolved.languageProficiency || sevak.other?.languageProficiency || [])
    .filter((l) => l.languageName || safeVal(l.language))
    .map((l) => [
      safeVal(l.languageName || l.language) || "—",
      safeVal(l.listening) || "—",
      safeVal(l.reading) || "—",
      safeVal(l.speaking) || "—",
      safeVal(l.writing) || "—",
    ]);
  if (achText || talentRows.length > 0 || langRows.length > 0) {
    drawSectionHeader("Talents, Achievements & Languages");
    if (achText) drawKeyValueGrid([["Achievements", achText]]);
    drawSimpleTable(["Talent", "Grade", "Experience", "Detail"], talentRows, [2, 1.1, 1.4, 2.8]);
    drawSimpleTable(
      ["Language", "Listening", "Reading", "Speaking", "Writing"],
      langRows,
      [2, 1.2, 1.2, 1.2, 1.2]
    );
  }

  // 9. Portal Allocations & Exams
  const room = sevak.allocations?.room;
  const seats = (sevak.allocations?.seats || [])
    .map((s) => `${s.classroomName} (${s.seatId})`)
    .join(", ");
  const groups = (sevak.allocations?.groups || [])
    .map((g) => `${g.sessionName}: ${g.groupTitle}`)
    .join(", ");
  const examRows = (sevak.examResults || []).map((ex) => [
    safeVal(ex.examName) || "—",
    formatDateDisplay(ex.examDate) || "—",
    ex.status === "Absent" ? "Absent" : `${ex.marksObtained} / ${ex.maxMarks}`,
    `${ex.percentage}%`,
    safeVal(ex.grade) || "—",
    safeVal(ex.result) || "—",
  ]);
  const portalPairs: Array<[string, string]> = [
    [
      "Room",
      room
        ? `Room ${room.roomNumber}${room.floor ? ` (${room.floor})` : ""} · ${room.sleepingType}`
        : "",
    ],
    ["Classroom Seat(s)", seats],
    ["Group(s)", groups],
  ];
  if (portalPairs.some(([, v]) => Boolean(v)) || examRows.length > 0) {
    drawSectionHeader("Portal Allocations & Exam Results");
    drawKeyValueGrid(portalPairs);
    drawSimpleTable(
      ["Exam Name", "Date", "Marks", "%", "Grade", "Result"],
      examRows,
      [2.6, 1.4, 1.3, 1.0, 0.9, 1.1]
    );
  }

  // Minimal Page Footers
  const pageCount = doc.getNumberOfPages();
  for (let pNum = 1; pNum <= pageCount; pNum++) {
    doc.setPage(pNum);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.2);
    doc.setTextColor(148, 163, 184);
    doc.text(`Yuva Talim Kendra · ${ytkId}`, marginX, pageHeight - 6);
    doc.text(`Page ${pNum} of ${pageCount}`, pageWidth - marginX, pageHeight - 6, {
      align: "right",
    });
  }

  const cleanFileName = `${ytkId !== "—" ? ytkId : "Sevak"}_${fullName.replace(/[^A-Za-z0-9]+/g, "_")}_Profile.pdf`;
  doc.save(cleanFileName);
}
