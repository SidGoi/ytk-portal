import { jsPDF } from "jspdf";
import type { RowConfig, SeatSlot } from "@/lib/engines/seatingAllocator";

export interface PdfSevakInfo {
  rollNo: number;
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
  const bottomLimit = pageHeight - 12;
  const rowLabelW = 8;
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
  const boxH = showNames && boxW >= 12 ? 12.5 : 9.8;
  const rowStepY = boxH + 2.0;

  const totalSeats = layout.seats.length;
  const occupied = layout.seats.filter((s) => s.assignedRollNo !== null).length;
  const pinned = layout.seats.filter((s) => s.isPinned && s.status === "Available").length;
  const blocked = layout.seats.filter((s) => s.status !== "Available").length;
  const vacant = totalSeats - occupied - blocked;

  const drawHeader = (pageNo: number) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text(
      `Yuva Talim Kendra — Classroom Seating Blueprint: ${layout.name}`,
      marginX,
      topY + 4
    );

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    const metaParts = [
      `Batch: ${layout.talimBatch || "All"}`,
      ...(layout.notes ? [layout.notes] : []),
      `Total: ${totalSeats}`,
      `Occupied: ${occupied}`,
      `Vacant: ${vacant}`,
      `Pinned: ${pinned}`,
      `Reserved/Blocked: ${blocked}`,
      `Page ${pageNo}`,
    ];
    doc.text(metaParts.join("  |  "), marginX, topY + 9);

    // Stage / Front banner
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(marginX, topY + 12, pageWidth - marginX * 2, 6, 1.2, 1.2, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text("FRONT OF CLASSROOM / STAGE / PODIUM", pageWidth / 2, topY + 16, {
      align: "center",
    });

    return topY + 21;
  };

  const drawFooterLegend = () => {
    const y = pageHeight - 6;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(
      "Legend:  Blue = Assigned   |   Amber (*) = Pinned   |   White = Empty   |   Red = Reserved / Blocked",
      marginX,
      y
    );
    doc.text(
      `Generated on ${new Date().toLocaleDateString("en-IN")}`,
      pageWidth - marginX,
      y,
      { align: "right" }
    );
  };

  let pageNo = 1;
  let curY = drawHeader(pageNo);

  layout.rows.forEach((row, rIdx) => {
    if (curY + boxH > bottomLimit) {
      drawFooterLegend();
      doc.addPage();
      pageNo += 1;
      curY = drawHeader(pageNo);
    }

    // Center row nicely inside usable width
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

        // Compact box colors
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

        // Center content: Status or Roll No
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
              doc.text(shortName, curX + boxW / 2, curY + 10.7, {
                align: "center",
              });
            }
          }
        } else {
          doc.setFont("helvetica", "normal");
          doc.setFontSize(5.5);
          doc.setTextColor(148, 163, 184);
          doc.text("—", curX + boxW / 2, curY + boxH / 2 + 1.8, {
            align: "center",
          });
        }

        curX += boxW;
      });
    }

    curY += rowStepY;
  });

  drawFooterLegend();

  const slug = layout.name.replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_|_$/g, "");
  doc.save(`${slug || "Classroom"}_Blueprint_${layout.talimBatch || "All"}.pdf`);
}
