import { jsPDF } from "jspdf";
import type { FullSevakProfile } from "@/types/sevakProfile";
import { sanitizeExportCell } from "@/lib/exportUtils";

function safeVal(val: unknown, fallback = "—"): string {
  const s = sanitizeExportCell(val);
  if (s === "" || s === null || s === undefined) return fallback;
  return String(s);
}

function formatDateDisplay(val?: string | null): string {
  if (!val) return "—";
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
  const marginX = 12;
  const usableW = pageWidth - marginX * 2;
  const bottomLimit = pageHeight - 14;

  const fullName =
    [sevak.personal?.firstName, sevak.personal?.middleName, sevak.personal?.lastName]
      .filter(Boolean)
      .join(" ") || "Sevak Profile";
  const roll = sevak.rollNumber ?? sevak.rollNo ?? "—";
  const batch = sevak.talimBatch || "—";
  const ytkId = sevak.ytkId || "—";

  const photoUrl = sevak.personal?.latestPhotoUrl || sevak.personal?.sevakPhotoUrl;
  const photoDataUrl = await loadImageDataUrl(photoUrl);

  // Header Banner
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(marginX, 10, usableW, 30, 2.5, 2.5, "F");

  const textMaxW = photoDataUrl ? usableW - 32 : usableW - 8;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  doc.text("YUVA TALIM KENDRA  ·  OFFICIAL SEVAK PROFILE DOSSIER", marginX + 5, 16.5);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.setTextColor(255, 255, 255);
  const nameLine = doc.splitTextToSize(fullName, textMaxW)[0] || fullName;
  doc.text(nameLine, marginX + 5, 24);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `YTK ID: ${ytkId}   |   Roll No: ${roll}   |   Batch: ${batch}   |   Status: ${sevak.status || "—"}`,
    marginX + 5,
    31.5
  );

  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  const mob = sevak.contact?.primary?.mobileNo
    ? `${sevak.contact.primary.countryCode || "+91"} ${sevak.contact.primary.mobileNo}`
    : "—";
  doc.text(
    `Primary Mobile: ${mob}   |   Generated: ${new Date().toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    })}`,
    marginX + 5,
    36.8
  );

  if (photoDataUrl) {
    const px = marginX + usableW - 26;
    const py = 12.5;
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(px - 0.8, py - 0.8, 23.6, 25.6, 1.5, 1.5, "F");
    doc.addImage(photoDataUrl, "JPEG", px, py, 22, 24);
  }

  let curY = 45;

  const ensureSpace = (neededH: number) => {
    if (curY + neededH <= bottomLimit) return;
    doc.addPage();
    doc.setFillColor(241, 245, 249);
    doc.rect(marginX, 10, usableW, 7, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    doc.text(`${fullName}  (${ytkId} · Roll #${roll} · Batch ${batch})`, marginX + 3, 14.8);
    curY = 21;
  };

  const drawSectionHeader = (title: string) => {
    ensureSpace(14);
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(marginX, curY, usableW, 7, 1.2, 1.2, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text(title.toUpperCase(), marginX + 3, curY + 4.9);
    curY += 9;
  };

  const drawKeyValueGrid = (pairs: Array<[string, string]>) => {
    const colW = (usableW - 4) / 2;
    for (let i = 0; i < pairs.length; i += 2) {
      const left = pairs[i];
      const right = pairs[i + 1];

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      const lValLines = doc.splitTextToSize(left[1] || "—", colW - 36) as string[];
      const rValLines = right
        ? (doc.splitTextToSize(right[1] || "—", colW - 36) as string[])
        : [];
      const maxLines = Math.max(1, lValLines.length, rValLines.length);
      const rowH = Math.max(5.5, maxLines * 3.7 + 2);

      ensureSpace(rowH + 1);

      // Left cell
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(left[0], marginX + 2, curY + 3.8);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      lValLines.forEach((ln, idx) => {
        doc.text(ln, marginX + 36, curY + 3.8 + idx * 3.7);
      });

      // Right cell
      if (right) {
        const rx = marginX + colW + 4;
        doc.setFont("helvetica", "bold");
        doc.setFontSize(7.5);
        doc.setTextColor(100, 116, 139);
        doc.text(right[0], rx + 2, curY + 3.8);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(15, 23, 42);
        rValLines.forEach((ln, idx) => {
          doc.text(ln, rx + 36, curY + 3.8 + idx * 3.7);
        });
      }

      doc.setDrawColor(241, 245, 249);
      doc.line(marginX, curY + rowH, marginX + usableW, curY + rowH);
      curY += rowH + 0.5;
    }
    curY += 2.5;
  };

  const drawSimpleTable = (
    headers: string[],
    rows: string[][],
    weights?: number[]
  ) => {
    if (rows.length === 0) {
      ensureSpace(7);
      doc.setFont("helvetica", "italic");
      doc.setFontSize(7.8);
      doc.setTextColor(100, 116, 139);
      doc.text("No records added.", marginX + 3, curY + 4);
      curY += 7;
      return;
    }

    const rawW = weights || headers.map(() => 1);
    const totalW = rawW.reduce((a, b) => a + b, 0) || 1;
    const colWidths = rawW.map((w) => (w / totalW) * usableW);

    const drawHeaderRow = () => {
      ensureSpace(12);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
      doc.rect(marginX, curY, usableW, 6.5, "FD");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.3);
      doc.setTextColor(51, 65, 85);
      let cx = marginX;
      headers.forEach((h, idx) => {
        const clipped = doc.splitTextToSize(h, Math.max(8, colWidths[idx] - 3))[0] || h;
        doc.text(clipped, cx + 2, curY + 4.5);
        cx += colWidths[idx];
      });
      curY += 6.5;
    };

    drawHeaderRow();

    rows.forEach((row, rIdx) => {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      const wrapped = row.map((cell, idx) =>
        doc.splitTextToSize(cell || "—", Math.max(8, colWidths[idx] - 3)) as string[]
      );
      const maxLines = Math.max(1, ...wrapped.map((w) => w.length));
      const rowH = Math.max(5.5, maxLines * 3.4 + 2.2);

      if (curY + rowH > bottomLimit) {
        ensureSpace(rowH + 8);
        drawHeaderRow();
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7.5);
      }

      if (rIdx % 2 === 1) {
        doc.setFillColor(249, 250, 251);
        doc.rect(marginX, curY, usableW, rowH, "F");
      }
      doc.setDrawColor(226, 232, 240);
      doc.rect(marginX, curY, usableW, rowH, "S");

      doc.setTextColor(15, 23, 42);
      let cx = marginX;
      wrapped.forEach((lines, idx) => {
        lines.forEach((ln, lIdx) => {
          doc.text(ln, cx + 2, curY + 3.8 + lIdx * 3.4);
        });
        if (idx > 0) doc.line(cx, curY, cx, curY + rowH);
        cx += colWidths[idx];
      });
      curY += rowH;
    });

    curY += 3;
  };

  const resolved = sevak.resolvedProfile || {};
  const p = sevak.personal || {};
  const curAddr = sevak.addresses?.current || {};
  const age = calculateAge(p.birthDate);

  // 1. Personal & Identity
  drawSectionHeader("1. Personal & Identity Details");
  drawKeyValueGrid([
    ["Full Name", fullName],
    ["YTK ID / Roll No", `${ytkId} (Roll #${roll})`],
    ["Talim Batch", batch],
    ["Arrival Status", safeVal(sevak.status)],
    ["Birth Date", `${formatDateDisplay(p.birthDate)}${age ? ` (${age})` : ""}`],
    ["Gender", safeVal(p.gender)],
    ["Marital Status", safeVal(p.maritalStatus)],
    ["Blood Group", safeVal(resolved.bloodGroup || p.bloodGroup)],
    ["Caste", safeVal(resolved.caste || p.caste)],
    ["Category", safeVal(resolved.category || p.category)],
    ["Height", p.height ? `${p.height} ft` : "—"],
    [
      "Goggles / Lens",
      p.hasGoggles
        ? `Yes${p.lensNumber !== undefined && p.lensNumber !== "" ? ` (Lens: ${p.lensNumber})` : ""}`
        : "No",
    ],
  ]);

  // 2. Contact Details
  drawSectionHeader("2. Contact & Communication");
  const c1 = sevak.contact?.primary;
  const c2 = sevak.contact?.secondary;
  drawKeyValueGrid([
    [
      "Primary Mobile",
      c1?.mobileNo ? `${c1.countryCode || "+91"} ${c1.mobileNo}` : "—",
    ],
    ["Primary WhatsApp", safeVal(c1?.whatsapp)],
    ["Primary Email", safeVal(c1?.email)],
    [
      "Secondary Mobile",
      c2?.mobileNo ? `${c2.countryCode || "+91"} ${c2.mobileNo}` : "—",
    ],
    ["Secondary WhatsApp", safeVal(c2?.whatsapp)],
    ["Secondary Email", safeVal(c2?.email)],
  ]);

  // 3. Address & Kshetra Details
  drawSectionHeader("3. Address & Kshetra Details");
  drawKeyValueGrid([
    ["Address Line", safeVal(curAddr.address)],
    ["City / Village", safeVal(resolved.cityVillage || curAddr.cityVillage)],
    ["City Area", safeVal(resolved.cityArea || curAddr.cityArea)],
    ["Taluka", safeVal(curAddr.taluka)],
    ["District", safeVal(curAddr.district)],
    ["State / Country", `${safeVal(curAddr.state)}, ${safeVal(curAddr.country)}`],
    ["Pincode", safeVal(curAddr.pincode)],
    ["Current Kshetra", safeVal(resolved.currentKshetra || curAddr.kshetra)],
    ["Current Mandir", safeVal(curAddr.mandir)],
    ["Current Nirdeshak", safeVal(curAddr.nirdeshak)],
    ["Curr. Sant Nirdeshak", safeVal(curAddr.santNirdeshak)],
    ["Talim Kshetra", safeVal(resolved.talimKshetra || sevak.addresses?.talimKshetra)],
    ["Talim Mandir", safeVal(sevak.addresses?.talimMandir)],
    ["Talim Nirdeshak", safeVal(sevak.addresses?.talimNirdeshak)],
    ["Submitted Kshetra", safeVal(resolved.submittedFromKshetra || sevak.addresses?.submittedFromKshetra)],
    ["Submitted Mandir", safeVal(sevak.addresses?.submittedMandir)],
  ]);

  // 4. Referee & Inspiration
  drawSectionHeader("4. Referee & Inspiration");
  const ib = sevak.inspiredBy;
  const bapaTypes = (ib?.bapa?.interactions || [])
    .map((x) => x.type || x.note || "")
    .filter(Boolean)
    .join(", ");
  drawKeyValueGrid([
    ["Referee Name", safeVal(sevak.referee?.name)],
    ["Referee City", safeVal(sevak.referee?.cityVillage)],
    [
      "Referee Mobile",
      sevak.referee?.mobileNo
        ? `${sevak.referee.countryCode || "+91"} ${sevak.referee.mobileNo}`
        : "—",
    ],
    [
      "Inspired (YTK Sevak)",
      ib?.ytkSevak?.selected
        ? [ib.ytkSevak.name, ib.ytkSevak.ytkId, ib.ytkSevak.city].filter(Boolean).join(" · ") || "Yes"
        : "No",
    ],
    ["Inspired (Sant)", ib?.sant?.selected ? safeVal(ib.sant.santName, "Yes") : "No"],
    ["Inspired (Bapa)", ib?.bapa?.selected ? bapaTypes || "Yes" : "No"],
    ["Inspired (Other)", ib?.other?.selected ? safeVal(ib.other.note, "Yes") : "No"],
  ]);

  // 5. Education & Employment History
  drawSectionHeader("5. Education & Employment History");
  const eduRows = (sevak.educations || []).map((e) => [
    safeVal(e.degree),
    safeVal(e.specialization),
    safeVal(e.passoutYear),
    safeVal(e.remark),
  ]);
  drawSimpleTable(["Degree", "Specialization", "Passout Year", "Remark"], eduRows, [2.2, 2.4, 1.2, 2.2]);

  const empList = resolved.employments || sevak.employments || [];
  const empRows = empList.map((e) => [
    safeVal(e.companyName),
    safeVal(e.jobRole),
    safeVal(e.specializationName || e.specialization),
    `${safeVal(e.fromYear, "?")} – ${safeVal(e.toYear, "Present")}`,
    safeVal(e.remark),
  ]);
  drawSimpleTable(["Company", "Job Role", "Specialization", "Period", "Remark"], empRows, [2, 1.8, 1.8, 1.3, 1.6]);

  // 6. Family Members
  drawSectionHeader("6. Family Members");
  const famRows = (sevak.familyMembers || []).map((f) => [
    safeVal(f.relationship),
    safeVal(f.name),
    safeVal(f.satsangStatus),
    f.mobileNo ? `${f.countryCode || "+91"} ${f.mobileNo}` : "—",
    safeVal(f.occupation),
    safeVal(f.companyName || f.businessType || f.industryType || f.details),
  ]);
  drawSimpleTable(
    ["Relationship", "Full Name", "Satsang", "Mobile", "Occupation", "Work / Details"],
    famRows,
    [1.3, 2, 1.2, 1.5, 1.2, 2]
  );

  // 7. Satsang & Seva Background
  drawSectionHeader("7. Satsang & Seva Background");
  const sat = sevak.satsang || {};
  const chhatralayaList = (resolved.chhatralayas || sat.chhatralayas || [])
    .map((c) => `${safeVal(c.resolvedName || c.name, "")} (${safeVal(c.from, "?")}–${safeVal(c.to, "?")})`)
    .filter((x) => !x.startsWith(" ("))
    .join(", ");
  const vidyamandirList = (resolved.vidyamandirs || sat.vidyamandirs || [])
    .map((v) => `${safeVal(v.resolvedName || v.name, "")} (${safeVal(v.from, "?")}–${safeVal(v.to, "?")})`)
    .filter((x) => !x.startsWith(" ("))
    .join(", ");
  const swayam = Array.isArray(sat.swayamsevak) ? sat.swayamsevak.filter(Boolean).join(", ") : "";

  drawKeyValueGrid([
    ["BAPS ID", safeVal(sat.bapsId)],
    ["Satsangi Since", safeVal(sat.satsangiSince)],
    ["Chhatralaya Stay", chhatralayaList || (sat.hasChhatralaya ? "Yes" : "No")],
    ["Vidyamandir Stay", vidyamandirList || (sat.hasVidyamandir ? "Yes" : "No")],
    ["Swayamsevak Seva", swayam || "—"],
  ]);

  const rkList = (resolved.registeredKaryakar || sat.registeredKaryakar || []).map((rk) => [
    safeVal(rk.activityName || rk.activity),
    safeVal(rk.designationName || rk.designation),
    safeVal(rk.details),
  ]);
  if (rkList.length > 0) {
    drawSimpleTable(["Karyakar Activity", "Designation", "Details"], rkList, [2, 2, 3]);
  }

  const utsavList = (sat.utsavSeva || []).map((u) => [
    safeVal(u.utsavName),
    safeVal(u.department),
    safeVal(u.roleType),
    safeVal(u.santName),
    safeVal(u.days),
  ]);
  if (utsavList.length > 0) {
    drawSimpleTable(["Utsav", "Department", "Role", "Sant Name", "Days"], utsavList, [2, 2, 1.5, 1.8, 0.8]);
  }

  // 8. Talents, Achievements & Languages
  drawSectionHeader("8. Talents, Achievements & Languages");
  drawKeyValueGrid([
    ["Preferred Language", safeVal(resolved.preferredLanguage || sevak.other?.preferredLanguage)],
    [
      "Achievements",
      (resolved.achievements || sevak.other?.achievements || [])
        .map((a) =>
          [a.categoryName || safeVal(a.category, ""), a.otherAchievement, a.remarks]
            .filter(Boolean)
            .join(" - ")
        )
        .filter(Boolean)
        .join(" | ") || "—",
    ],
  ]);

  const talentRows = (sevak.other?.talents || [])
    .filter((t) => t.talent || t.grade || t.detail)
    .map((t) => [safeVal(t.talent), safeVal(t.grade), safeVal(t.experience), safeVal(t.detail)]);
  if (talentRows.length > 0) {
    drawSimpleTable(["Talent", "Grade", "Experience", "Detail"], talentRows, [2, 1.2, 1.4, 2.8]);
  }

  const langRows = (resolved.languageProficiency || sevak.other?.languageProficiency || [])
    .filter((l) => l.languageName || l.language)
    .map((l) => [
      safeVal(l.languageName || l.language),
      safeVal(l.listening),
      safeVal(l.reading),
      safeVal(l.speaking),
      safeVal(l.writing),
    ]);
  if (langRows.length > 0) {
    drawSimpleTable(
      ["Language", "Listening", "Reading", "Speaking", "Writing"],
      langRows,
      [2, 1.2, 1.2, 1.2, 1.2]
    );
  }

  // 9. Portal Allocations & Exam Results
  drawSectionHeader("9. Portal Allocations & Exam Summary");
  const room = sevak.allocations?.room;
  const seats = (sevak.allocations?.seats || [])
    .map((s) => `${s.classroomName} · Seat ${s.seatId}`)
    .join(", ");
  const groups = (sevak.allocations?.groups || [])
    .map((g) => `${g.sessionName}: ${g.groupTitle}`)
    .join(", ");

  drawKeyValueGrid([
    [
      "Room Allocation",
      room
        ? `Room ${room.roomNumber} (${room.floor || ""}${room.side ? `, ${room.side}` : ""}) · ${room.sleepingType}`
        : "Not Allocated",
    ],
    ["Classroom Seat(s)", seats || "Not Assigned"],
    ["Group Allocation(s)", groups || "Not Assigned"],
  ]);

  const examRows = (sevak.examResults || []).map((ex) => [
    safeVal(ex.examName),
    formatDateDisplay(ex.examDate),
    ex.status === "Absent" ? "Absent" : `${ex.marksObtained} / ${ex.maxMarks}`,
    `${ex.percentage}%`,
    safeVal(ex.grade),
    safeVal(ex.result),
  ]);
  if (examRows.length > 0) {
    drawSimpleTable(
      ["Exam Name", "Date", "Marks", "Percentage", "Grade", "Result"],
      examRows,
      [2.5, 1.4, 1.3, 1.1, 0.9, 1.1]
    );
  }

  // Footers
  const pageCount = doc.getNumberOfPages();
  for (let pNum = 1; pNum <= pageCount; pNum++) {
    doc.setPage(pNum);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Yuva Talim Kendra Official Sevak Dossier · ${ytkId}`,
      marginX,
      pageHeight - 6
    );
    doc.text(`Page ${pNum} of ${pageCount}`, pageWidth - marginX, pageHeight - 6, {
      align: "right",
    });
  }

  const cleanFileName = `${ytkId !== "—" ? ytkId : "Sevak"}_${fullName.replace(/[^A-Za-z0-9]+/g, "_")}_Profile.pdf`;
  doc.save(cleanFileName);
}
