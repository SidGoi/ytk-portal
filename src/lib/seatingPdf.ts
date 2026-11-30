import { jsPDF } from "jspdf";
import type { RowConfig, SeatSlot } from "@/lib/engines/seatingAllocator";

export interface PdfSevakInfo {
  rollNo: number;
  ytkId?: string;
  fullName: string;
}

export interface PdfClassroomLayout {
  name: string;
  talimBatch: string;
  notes?: string;
  sectionsCount: number;
  rows: RowConfig[];
  seats: SeatSlot[];
}

export function downloadSeatingBlueprintPdf(params: {
  layout: PdfClassroomLayout;
  sevakByRoll: Map<number, PdfSevakInfo>;
  showNames?: boolean;
}) {
  const { layout, sevakByRoll, showNames = true } = params;
  const doc = new jsPDF({
    orientation: "landscape",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 297mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 210mm
  const marginX = 10;
  const topY = 10;
  const bottomLimit = pageHeight - 13;
  const rowLabelW = 9;
  const usableW = pageWidth - marginX * 2 - rowLabelW;

  // Compute exact widest row so all boxes + aisles ALWAYS fit horizontally without clipping
  const maxCols = Math.max(
    1,
    ...layout.rows.map((r) =>
      r.sectionCounts.reduce((acc, c) => acc + Math.max(1, Number(c) || 1), 0)
    )
  );
  const aislesCount = Math.max(0, (layout.sectionsCount || 1) - 1);
  const seatGap = maxCols > 16 ? 1.0 : 1.4;
  const aisleGap = maxCols > 16 ? 3.5 : 5.0;

  const totalGapsW =
    Math.max(0, maxCols - 1 - aislesCount) * seatGap + aislesCount * aisleGap;
  const rawBoxW = (usableW - totalGapsW) / maxCols;
  const boxW = Math.max(7.5, Math.min(20, rawBoxW));
  const boxH = showNames && boxW >= 12 ? 12.8 : 10;
  const rowStepY = boxH + 2.0;

  const totalSeats = layout.seats.length;
  const occupied = layout.seats.filter((s) => s.assignedRollNo !== null).length;
  const pinned = layout.seats.filter((s) => s.isPinned && s.status === "Available").length;
  const blocked = layout.seats.filter((s) => s.status !== "Available").length;
  const vacant = totalSeats - occupied - blocked;

  const drawBlueprintHeader = () => {
    doc.setFillColor(15, 23, 42);
    doc.roundedRect(marginX, topY - 2, pageWidth - marginX * 2, 13, 1.8, 1.8, "F");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(11.5);
    doc.setTextColor(255, 255, 255);
    doc.text(
      `Yuva Talim Kendra — Classroom Seating Notice: ${layout.name}`,
      marginX + 4,
      topY + 3.5
    );

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.8);
    doc.setTextColor(203, 213, 225);
    const metaParts = [
      `Batch: ${layout.talimBatch || "All"}`,
      ...(layout.notes ? [layout.notes] : []),
      `Total Seats: ${totalSeats}`,
      `Assigned: ${occupied}`,
      `Empty: ${vacant}`,
      `Pinned: ${pinned}`,
      `Blocked/Reserved: ${blocked}`,
    ];
    doc.text(metaParts.join("   |   "), marginX + 4, topY + 8.5);

    // Front / Stage banner
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(marginX, topY + 13, pageWidth - marginX * 2, 6, 1.2, 1.2, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(51, 65, 85);
    doc.text("FRONT OF CLASSROOM / STAGE / PODIUM", pageWidth / 2, topY + 17, {
      align: "center",
    });

    return topY + 22;
  };

  let curY = drawBlueprintHeader();

  layout.rows.forEach((row, rIdx) => {
    if (curY + boxH > bottomLimit) {
      doc.addPage();
      curY = drawBlueprintHeader();
    }

    const rowCols = row.sectionCounts.reduce(
      (acc, c) => acc + Math.max(1, Number(c) || 1),
      0
    );
    const rowAisles = Math.max(0, (layout.sectionsCount || 1) - 1);
    const actualRowW =
      rowCols * boxW +
      Math.max(0, rowCols - 1 - rowAisles) * seatGap +
      rowAisles * aisleGap;
    let curX = marginX + rowLabelW + Math.max(0, (usableW - actualRowW) / 2);

    // Row label
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(row.rowLabel, marginX + 2, curY + boxH / 2 + 1.2);

    for (let secIdx = 0; secIdx < layout.sectionsCount; secIdx++) {
      if (secIdx > 0) curX += aisleGap;

      const blockSeats = layout.seats
        .filter((s) => s.rowIndex === rIdx && s.sectionIndex === secIdx)
        .sort((a, b) => a.seatIndexInRow - b.seatIndexInRow);

      blockSeats.forEach((seat, sIdx) => {
        if (sIdx > 0) curX += seatGap;

        if (seat.status !== "Available") {
          doc.setFillColor(254, 242, 242);
          doc.setDrawColor(252, 165, 165);
        } else if (seat.isPinned) {
          doc.setFillColor(255, 251, 235);
          doc.setDrawColor(245, 158, 11);
        } else if (seat.assignedRollNo !== null) {
          doc.setFillColor(239, 246, 255);
          doc.setDrawColor(147, 197, 253);
        } else {
          doc.setFillColor(255, 255, 255);
          doc.setDrawColor(203, 213, 225);
        }

        doc.roundedRect(curX, curY, boxW, boxH, 1, 1, "FD");

        // Seat ID top-left tiny text
        doc.setFont("helvetica", "bold");
        doc.setFontSize(boxW < 11 ? 4.8 : 5.5);
        doc.setTextColor(100, 116, 139);
        const pinTag = seat.isPinned ? "*" : "";
        doc.text(`${seat.seatId}${pinTag}`, curX + 1, curY + 2.8);

        if (seat.status !== "Available") {
          doc.setFont("helvetica", "bold");
          doc.setFontSize(boxW < 11 ? 5.2 : 6);
          doc.setTextColor(185, 28, 28);
          doc.text(
            seat.status === "Reserved" ? "RSV" : "BLK",
            curX + boxW / 2,
            curY + boxH / 2 + 1.8,
            { align: "center" }
          );
        } else if (seat.assignedRollNo !== null) {
          doc.setFont("helvetica", "bold");
          doc.setFontSize(boxW < 11 ? 7 : 8.5);
          doc.setTextColor(15, 23, 42);
          const rollY = showNames && boxW >= 12 ? curY + 7.2 : curY + boxH / 2 + 2.1;
          doc.text(String(seat.assignedRollNo), curX + boxW / 2, rollY, {
            align: "center",
          });

          if (showNames && boxW >= 12) {
            const sv = sevakByRoll.get(seat.assignedRollNo);
            if (sv?.fullName) {
              const firstWord = sv.fullName.split(" ")[0] || "";
              const maxChars = Math.max(4, Math.floor(boxW / 1.7));
              const shortName =
                firstWord.length > maxChars
                  ? `${firstWord.slice(0, maxChars - 1)}.`
                  : firstWord;
              doc.setFont("helvetica", "normal");
              doc.setFontSize(5);
              doc.setTextColor(71, 85, 105);
              doc.text(shortName, curX + boxW / 2, curY + 10.9, {
                align: "center",
              });
            }
          }
        } else {
          doc.setFont("helvetica", "normal");
          doc.setFontSize(5.5);
          doc.setTextColor(148, 163, 184);
          doc.text("Empty", curX + boxW / 2, curY + boxH / 2 + 1.8, {
            align: "center",
          });
        }

        curX += boxW;
      });
    }

    curY += rowStepY;
  });

  // Page 2+: Notice-Board Student Seat Lookup Sorted Numerically by Roll Number
  const assignedList = layout.seats
    .filter((s) => s.status === "Available" && s.assignedRollNo !== null)
    .sort((a, b) => (a.assignedRollNo || 0) - (b.assignedRollNo || 0));

  if (assignedList.length > 0) {
    const colHeaders = ["Roll No", "YTK ID", "Student Name", "Seat No", "Row", "Block"];
    const tableUsableW = pageWidth - marginX * 2;
    const colWidths = [22, 38, tableUsableW - 126, 26, 20, 20];

    const drawLookupHeader = () => {
      doc.setFillColor(15, 23, 42);
      doc.roundedRect(marginX, 8, tableUsableW, 13, 1.8, 1.8, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.setTextColor(255, 255, 255);
      doc.text(
        `${layout.name} — Student Notice Board Seat Index`,
        marginX + 4,
        13.5
      );
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(203, 213, 225);
      doc.text(
        `Batch: ${layout.talimBatch || "All"}   |   Assigned Students: ${assignedList.length}   |   Sorted by Roll Number`,
        marginX + 4,
        18.5
      );

      doc.setFillColor(241, 245, 249);
      doc.setDrawColor(203, 213, 225);
      doc.rect(marginX, 24, tableUsableW, 7.5, "FD");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(30, 41, 59);

      let cx = marginX;
      colHeaders.forEach((h, i) => {
        doc.text(h, cx + 2, 29);
        cx += colWidths[i];
      });
      return 31.5;
    };

    doc.addPage();
    let tableY = drawLookupHeader();

    assignedList.forEach((seat, idx) => {
      const sv = seat.assignedRollNo !== null ? sevakByRoll.get(seat.assignedRollNo) : undefined;
      const rowH = 6.5;
      if (tableY + rowH > bottomLimit) {
        doc.addPage();
        tableY = drawLookupHeader();
      }
      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(marginX, tableY, tableUsableW, rowH, "F");
      }
      doc.setDrawColor(226, 232, 240);
      doc.rect(marginX, tableY, tableUsableW, rowH, "S");

      const vals = [
        String(seat.assignedRollNo ?? ""),
        sv?.ytkId || "—",
        sv?.fullName || "Assigned Student",
        seat.seatId,
        `Row ${seat.rowLabel}`,
        `Block ${seat.sectionIndex + 1}`,
      ];
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      let cx = marginX;
      vals.forEach((v, i) => {
        if (i === 0 || i === 3) doc.setFont("helvetica", "bold");
        else doc.setFont("helvetica", "normal");
        doc.text(String(v), cx + 2, tableY + 4.5);
        if (i > 0) doc.line(cx, tableY, cx, tableY + rowH);
        cx += colWidths[i];
      });

      tableY += rowH;
    });
  }

  // Page numbers & legend on all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(
      "Legend: Blue = Assigned | Amber (*) = Pinned | White = Empty | Red = Reserved / Blocked",
      marginX,
      pageHeight - 6
    );
    doc.text(
      `Generated ${new Date().toLocaleDateString("en-IN")}  ·  Page ${p} of ${totalPages}`,
      pageWidth - marginX,
      pageHeight - 6,
      { align: "right" }
    );
  }

  const slug = layout.name.replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_|_$/g, "");
  doc.save(`${slug || "Classroom"}_Blueprint_${layout.talimBatch || "All"}.pdf`);
}
