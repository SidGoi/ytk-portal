import * as XLSX from "xlsx";
import { jsPDF } from "jspdf";

const OBJECT_ID_REGEX = /^[a-f0-9]{24}$/i;

/**
 * Strips raw MongoDB 24-hex ObjectIds from exported spreadsheet / PDF cells
 * so reports remain clean and human-readable.
 */
export function sanitizeExportCell(val: unknown): string | number {
  if (val === null || val === undefined) return "";
  if (typeof val === "number") return Number.isFinite(val) ? val : "";
  if (typeof val === "boolean") return val ? "Yes" : "No";
  if (typeof val === "object") {
    const obj = val as { name?: unknown; label?: unknown; title?: unknown };
    if (obj.name) return sanitizeExportCell(obj.name);
    if (obj.label) return sanitizeExportCell(obj.label);
    if (obj.title) return sanitizeExportCell(obj.title);
    return "";
  }
  const str = String(val).trim();
  if (!str || OBJECT_ID_REGEX.test(str)) return "";
  return str;
}

export function buildAutoColWidths(
  headers: string[],
  rows: Array<Array<string | number>>,
  minW = 10,
  maxW = 42
): Array<{ wch: number }> {
  return headers.map((h, colIdx) => {
    let maxLen = h.length;
    for (const row of rows) {
      const cellStr = String(row[colIdx] ?? "");
      if (cellStr.length > maxLen) maxLen = cellStr.length;
    }
    return { wch: Math.max(minW, Math.min(maxW, maxLen + 3)) };
  });
}

export function downloadFormattedExcel(params: {
  fileName: string;
  sheetName: string;
  title: string;
  subtitle?: string;
  headers: string[];
  rows: Array<Array<unknown>>;
  extraSheets?: Array<{
    sheetName: string;
    headers: string[];
    rows: Array<Array<unknown>>;
  }>;
}) {
  const cleanRows = params.rows.map((r) => r.map(sanitizeExportCell));
  const generatedStamp = `Generated on ${new Date().toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  })} · Total Records: ${cleanRows.length}`;

  const aoa: Array<Array<string | number>> = [
    [`Yuva Talim Kendra — ${params.title}`],
    [params.subtitle ? `${params.subtitle} · ${generatedStamp}` : generatedStamp],
    [],
    params.headers,
    ...cleanRows,
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws["!cols"] = buildAutoColWidths(params.headers, cleanRows);
  XLSX.utils.book_append_sheet(wb, ws, params.sheetName.slice(0, 31));

  if (params.extraSheets) {
    for (const extra of params.extraSheets) {
      const extraClean = extra.rows.map((r) => r.map(sanitizeExportCell));
      const extraWs = XLSX.utils.aoa_to_sheet([extra.headers, ...extraClean]);
      extraWs["!cols"] = buildAutoColWidths(extra.headers, extraClean);
      XLSX.utils.book_append_sheet(
        wb,
        extraWs,
        extra.sheetName.slice(0, 31)
      );
    }
  }

  const safeName = params.fileName.endsWith(".xlsx")
    ? params.fileName
    : `${params.fileName}.xlsx`;
  XLSX.writeFile(wb, safeName);
}

export function downloadFormattedPdfTable(params: {
  fileName: string;
  title: string;
  subtitle?: string;
  headers: string[];
  rows: Array<Array<unknown>>;
  orientation?: "portrait" | "landscape";
  columnWeights?: number[];
  summaryPills?: string[];
}) {
  const cleanRows = params.rows.map((r) =>
    r.map((cell) => {
      const sanitized = sanitizeExportCell(cell);
      return sanitized === "" ? "—" : String(sanitized);
    })
  );

  const orientation =
    params.orientation || (params.headers.length > 6 ? "landscape" : "portrait");
  const doc = new jsPDF({
    orientation,
    unit: "mm",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 10;
  const usableW = pageWidth - marginX * 2;
  const bottomLimit = pageHeight - 13;

  // Compute proportional column widths from header + content lengths
  const rawWeights = params.headers.map((h, colIdx) => {
    if (params.columnWeights?.[colIdx]) return params.columnWeights[colIdx];
    let sampleMax = Math.max(5, h.length);
    for (const row of cleanRows.slice(0, 80)) {
      sampleMax = Math.max(sampleMax, Math.min(28, (row[colIdx] || "").length));
    }
    return sampleMax;
  });
  const totalWeight = rawWeights.reduce((a, b) => a + b, 0) || 1;
  const colWidths = rawWeights.map((w) => (w / totalWeight) * usableW);

  const drawPageHeader = () => {
    doc.setFillColor(15, 23, 42);
    doc.roundedRect(marginX, 8, usableW, 14, 1.8, 1.8, "F");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(255, 255, 255);
    doc.text(`Yuva Talim Kendra — ${params.title}`, marginX + 4, 14.5);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(203, 213, 225);
    const meta = [
      ...(params.subtitle ? [params.subtitle] : []),
      `Records: ${cleanRows.length}`,
      `Date: ${new Date().toLocaleDateString("en-IN")}`,
    ].join("   |   ");
    doc.text(meta, marginX + 4, 19.5);

    let y = 25;
    if (params.summaryPills && params.summaryPills.length > 0) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.2);
      doc.setTextColor(51, 65, 85);
      doc.text(params.summaryPills.join("   •   "), marginX, y + 2);
      y += 6;
    }

    // Table Header
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.rect(marginX, y, usableW, 7.5, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(30, 41, 59);

    let cx = marginX;
    params.headers.forEach((h, idx) => {
      const cw = colWidths[idx];
      const clipped = doc.splitTextToSize(h, Math.max(6, cw - 3))[0] || h;
      doc.text(clipped, cx + 1.5, y + 5);
      cx += cw;
    });

    return y + 7.5;
  };

  let curY = drawPageHeader();
  const baseFontSize = params.headers.length > 8 ? 6.8 : 7.5;

  cleanRows.forEach((row, rIdx) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(baseFontSize);

    const wrappedCells = row.map((text, colIdx) =>
      doc.splitTextToSize(text, Math.max(6, colWidths[colIdx] - 3)) as string[]
    );
    const maxLines = Math.max(1, ...wrappedCells.map((lines) => lines.length));
    const rowH = Math.max(6.2, maxLines * 3.4 + 2.6);

    if (curY + rowH > bottomLimit) {
      doc.addPage();
      curY = drawPageHeader();
      doc.setFont("helvetica", "normal");
      doc.setFontSize(baseFontSize);
    }

    if (rIdx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(marginX, curY, usableW, rowH, "F");
    }
    doc.setDrawColor(226, 232, 240);
    doc.rect(marginX, curY, usableW, rowH, "S");

    doc.setTextColor(30, 41, 59);
    let cx = marginX;
    wrappedCells.forEach((lines, colIdx) => {
      const cw = colWidths[colIdx];
      lines.forEach((line, lIdx) => {
        doc.text(line, cx + 1.5, curY + 4 + lIdx * 3.4);
      });
      if (colIdx > 0) {
        doc.line(cx, curY, cx, curY + rowH);
      }
      cx += cw;
    });

    curY += rowH;
  });

  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Yuva Talim Kendra Official Report`,
      marginX,
      pageHeight - 6
    );
    doc.text(`Page ${p} of ${pageCount}`, pageWidth - marginX, pageHeight - 6, {
      align: "right",
    });
  }

  const safeName = params.fileName.endsWith(".pdf")
    ? params.fileName
    : `${params.fileName}.pdf`;
  doc.save(safeName);
}
