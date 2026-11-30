import { jsPDF } from "jspdf";

export type RoomPdfColumnKey =
  | "roomNumber"
  | "srNo"
  | "floor"
  | "side"
  | "roomConfiguration"
  | "bedCount"
  | "beddingCount"
  | "totalSleepingCapacity"
  | "occupiedCount"
  | "roomOccupancy"
  | "activeLeader";

export type SevakPdfColumnKey =
  | "vyavasthaNumber"
  | "rollNumber"
  | "ytkId"
  | "sevakName"
  | "sleepingType"
  | "allocationType";

export interface PdfRoomOccupant {
  sleepingType: string;
  vyavasthaNumber?: number | null;
  allocationType: string;
  sevakId: {
    _id: string;
    ytkId: string;
    rollNumber?: number;
    personal?: {
      firstName?: string;
      lastName?: string;
    };
  } | null;
}

export interface PdfRoomRow {
  _id: string;
  floor: string;
  roomNumber: string;
  side?: string;
  roomConfiguration?: string;
  roomOccupancy: number;
  bedCount: number;
  beddingCount: number;
  totalSleepingCapacity: number;
  availableBeds: number;
  availableBedding: number;
  occupants?: PdfRoomOccupant[];
  activeLeader?: {
    sevakId?: string;
    sevakName?: string;
    sevakYtkId?: string;
  } | null;
}

// Room No placed first so it always appears as the first column when selected
export const ROOM_PDF_COLUMN_DEFS: {
  key: RoomPdfColumnKey;
  label: string;
  weight: number;
}[] = [
  { key: "roomNumber", label: "Room No", weight: 13 },
  { key: "srNo", label: "Sr. No", weight: 8 },
  { key: "floor", label: "Floor", weight: 15 },
  { key: "side", label: "Wing / Side", weight: 15 },
  { key: "roomConfiguration", label: "Config", weight: 18 },
  { key: "bedCount", label: "Beds", weight: 13 },
  { key: "beddingCount", label: "Bedding", weight: 14 },
  { key: "totalSleepingCapacity", label: "Cap", weight: 10 },
  { key: "occupiedCount", label: "Occupied", weight: 13 },
  { key: "roomOccupancy", label: "Max Occ", weight: 12 },
  { key: "activeLeader", label: "Room Leader", weight: 22 },
];

export const SEVAK_PDF_COLUMN_DEFS: {
  key: SevakPdfColumnKey;
  label: string;
  weight: number;
}[] = [
  { key: "vyavasthaNumber", label: "Vyavastha", weight: 13 },
  { key: "rollNumber", label: "Roll No", weight: 11 },
  { key: "ytkId", label: "YTK ID", weight: 18 },
  { key: "sevakName", label: "Sevak Name", weight: 32 },
  { key: "sleepingType", label: "Type", weight: 14 },
  { key: "allocationType", label: "Mode", weight: 14 },
];

function fitText(doc: jsPDF, text: string, maxWidthMm: number): string {
  const safe = String(text || "");
  if (doc.getTextWidth(safe) <= maxWidthMm) return safe;
  let clipped = safe;
  while (clipped.length > 1 && doc.getTextWidth(`${clipped}...`) > maxWidthMm) {
    clipped = clipped.slice(0, -1);
  }
  return `${clipped}...`;
}

function getRoomCellValue(
  room: PdfRoomRow,
  index: number,
  key: RoomPdfColumnKey
): string {
  const occCount = (room.occupants || []).filter((o) => Boolean(o.sevakId)).length;
  switch (key) {
    case "srNo":
      return String(index + 1);
    case "floor":
      return room.floor || "—";
    case "roomNumber":
      return room.roomNumber || "—";
    case "side":
      return room.side || "—";
    case "roomConfiguration":
      return room.roomConfiguration || "—";
    case "bedCount":
      return `${room.availableBeds}/${room.bedCount}`;
    case "beddingCount":
      return `${room.availableBedding}/${room.beddingCount}`;
    case "totalSleepingCapacity":
      return String(room.totalSleepingCapacity);
    case "occupiedCount":
      return `${occCount}/${room.roomOccupancy}`;
    case "roomOccupancy":
      return String(room.roomOccupancy);
    case "activeLeader":
      return room.activeLeader?.sevakName
        ? `${room.activeLeader.sevakName}${
            room.activeLeader.sevakYtkId ? ` (${room.activeLeader.sevakYtkId})` : ""
          }`
        : "—";
  }
}

interface UnifiedColumn {
  kind: "room" | "sevak";
  key: RoomPdfColumnKey | SevakPdfColumnKey;
  label: string;
  weight: number;
}

export function downloadRoomListPdf(params: {
  title: string;
  batchLabel: string;
  filterSummary?: string;
  orientation: "portrait" | "landscape";
  rooms: PdfRoomRow[];
  roomColumns: RoomPdfColumnKey[];
  includeSevaks: boolean;
  sevakColumns: SevakPdfColumnKey[];
}) {
  const {
    title,
    batchLabel,
    filterSummary,
    orientation,
    rooms,
    roomColumns,
    includeSevaks,
    sevakColumns,
  } = params;

  const doc = new jsPDF({
    orientation,
    unit: "mm",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 10;
  const usableW = pageWidth - marginX * 2;
  const topY = 10;
  const bottomLimit = pageHeight - 12;

  const totalSevaks = rooms.reduce(
    (sum, r) => sum + (r.occupants || []).filter((o) => Boolean(o.sevakId)).length,
    0
  );

  // Build unified columns with Room No always first (followed by remaining room cols, then sevak cols)
  const selectedRoomCols = ROOM_PDF_COLUMN_DEFS.filter((c) =>
    roomColumns.includes(c.key)
  );
  const selectedSevakCols = includeSevaks
    ? SEVAK_PDF_COLUMN_DEFS.filter((c) => sevakColumns.includes(c.key))
    : [];

  const columns: UnifiedColumn[] = [
    ...selectedRoomCols.map((c) => ({
      kind: "room" as const,
      key: c.key,
      label: c.label,
      weight: c.weight,
    })),
    ...selectedSevakCols.map((c) => ({
      kind: "sevak" as const,
      key: c.key,
      label: c.label,
      weight: c.weight,
    })),
  ];

  const totalWeight = columns.reduce((s, c) => s + c.weight, 0) || 1;
  const colWidths = columns.map((c) => (c.weight / totalWeight) * usableW);

  const drawPageHeader = () => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text("YUVA TALIM KENDRA", marginX, topY);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text(title || "Room List", marginX, topY + 5);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.8);
    doc.setTextColor(100, 116, 139);
    const meta = [
      `Batch: ${batchLabel}`,
      `Rooms: ${rooms.length}`,
      ...(includeSevaks ? [`Sevaks: ${totalSevaks}`] : []),
      ...(filterSummary ? [filterSummary] : []),
    ].join("  ·  ");
    doc.text(fitText(doc, meta, usableW), marginX, topY + 9.5);

    return topY + 12.5;
  };

  const drawTableHeader = (y: number) => {
    const h = 7;
    doc.setDrawColor(140, 140, 140);
    doc.setLineWidth(0.25);
    doc.line(marginX, y, pageWidth - marginX, y);
    doc.line(marginX, y + h, pageWidth - marginX, y + h);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.8);
    doc.setTextColor(20, 20, 20);

    let x = marginX;
    columns.forEach((col, idx) => {
      doc.text(fitText(doc, col.label, colWidths[idx] - 2), x + 1, y + 4.8);
      x += colWidths[idx];
    });
    return y + h;
  };

  let curY = drawPageHeader();
  curY = drawTableHeader(curY);
  const rowH = 6.5;

  if (!includeSevaks) {
    rooms.forEach((room, rIdx) => {
      if (curY + rowH > bottomLimit) {
        doc.addPage();
        curY = drawPageHeader();
        curY = drawTableHeader(curY);
      }

      doc.setDrawColor(215, 215, 215);
      doc.setLineWidth(0.15);
      doc.line(marginX, curY + rowH, pageWidth - marginX, curY + rowH);

      doc.setFontSize(7.8);
      doc.setTextColor(20, 20, 20);

      let x = marginX;
      columns.forEach((col, idx) => {
        const val = getRoomCellValue(room, rIdx, col.key as RoomPdfColumnKey);
        doc.setFont("helvetica", col.key === "roomNumber" ? "bold" : "normal");
        doc.text(fitText(doc, val, colWidths[idx] - 2), x + 1, curY + 4.5);
        x += colWidths[idx];
      });

      curY += rowH;
    });
  } else {
    rooms.forEach((room, rIdx) => {
      const occupants = (room.occupants || [])
        .filter((o): o is PdfRoomOccupant & { sevakId: NonNullable<PdfRoomOccupant["sevakId"]> } =>
          Boolean(o.sevakId)
        )
        .sort((a, b) => {
          const av = typeof a.vyavasthaNumber === "number" ? a.vyavasthaNumber : Number.MAX_SAFE_INTEGER;
          const bv = typeof b.vyavasthaNumber === "number" ? b.vyavasthaNumber : Number.MAX_SAFE_INTEGER;
          if (av !== bv) return av - bv;
          return (a.sevakId.rollNumber || 0) - (b.sevakId.rollNumber || 0);
        });

      const rowsToPrint: (typeof occupants[number] | null)[] =
        occupants.length > 0 ? occupants : [null];

      rowsToPrint.forEach((occ, occIdx) => {
        let isNewPageRow = false;
        if (curY + rowH > bottomLimit) {
          doc.addPage();
          curY = drawPageHeader();
          curY = drawTableHeader(curY);
          isNewPageRow = true;
        }

        const isFirstRowOfRoom = occIdx === 0 || isNewPageRow;
        const isLastRowOfRoom = occIdx === rowsToPrint.length - 1;

        doc.setDrawColor(isLastRowOfRoom ? 170 : 225, isLastRowOfRoom ? 170 : 225, isLastRowOfRoom ? 170 : 225);
        doc.setLineWidth(isLastRowOfRoom ? 0.25 : 0.12);
        doc.line(marginX, curY + rowH, pageWidth - marginX, curY + rowH);

        doc.setFontSize(7.6);
        doc.setTextColor(20, 20, 20);

        let x = marginX;
        columns.forEach((col, idx) => {
          let val = "";
          if (col.kind === "room") {
            if (isFirstRowOfRoom) {
              val = getRoomCellValue(room, rIdx, col.key as RoomPdfColumnKey);
            }
            doc.setFont("helvetica", col.key === "roomNumber" ? "bold" : "normal");
          } else {
            doc.setFont("helvetica", "normal");
            if (!occ) {
              val = col.key === "sevakName" ? "(Empty)" : "—";
            } else {
              const s = occ.sevakId;
              const isLeader = room.activeLeader?.sevakId === s._id;
              const fullName =
                `${s.personal?.firstName || ""} ${s.personal?.lastName || ""}`.trim() +
                (isLeader ? " (Leader)" : "");
              if (col.key === "vyavasthaNumber") {
                val = typeof occ.vyavasthaNumber === "number" ? String(occ.vyavasthaNumber) : "—";
              } else if (col.key === "rollNumber") {
                val = s.rollNumber !== undefined ? String(s.rollNumber) : "—";
              } else if (col.key === "ytkId") {
                val = s.ytkId || "—";
              } else if (col.key === "sevakName") {
                val = fullName || "—";
              } else if (col.key === "sleepingType") {
                val = occ.sleepingType || "—";
              } else if (col.key === "allocationType") {
                val = occ.allocationType || "—";
              }
            }
          }

          if (val) {
            doc.text(fitText(doc, val, colWidths[idx] - 2), x + 1, curY + 4.5);
          }
          x += colWidths[idx];
        });

        curY += rowH;
      });
    });
  }

  // Page numbers & footer
  const pageCount = doc.getNumberOfPages();
  const generatedStr = `Generated on ${new Date().toLocaleDateString("en-IN")}`;
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 100, 100);
    doc.text(generatedStr, marginX, pageHeight - 6);
    doc.text(`Page ${p} of ${pageCount}`, pageWidth - marginX, pageHeight - 6, {
      align: "right",
    });
  }

  const safeBatch = (batchLabel || "All").replace(/[^a-zA-Z0-9_-]+/g, "_");
  doc.save(`Room_List_${safeBatch}.pdf`);
}
