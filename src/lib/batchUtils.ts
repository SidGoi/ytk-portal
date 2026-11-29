export interface SortableBatch {
  code?: string;
  year?: number;
  term?: string;
}

/**
 * Sorts batches by latest year descending, then latest term ("S" > "F").
 * Example: 2027S > 2027F > 2026S > 2026F regardless of creation order.
 */
export function sortBatchesLatestFirst<T extends SortableBatch>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const codeA = String(a.code || "").trim().toUpperCase();
    const codeB = String(b.code || "").trim().toUpperCase();

    const yearA =
      Number(a.year) || parseInt(codeA.slice(0, 4), 10) || 0;
    const yearB =
      Number(b.year) || parseInt(codeB.slice(0, 4), 10) || 0;
    if (yearB !== yearA) return yearB - yearA;

    const termStrA = String(a.term || codeA.slice(4) || "").toUpperCase();
    const termStrB = String(b.term || codeB.slice(4) || "").toUpperCase();
    const rankA = termStrA === "S" ? 2 : termStrA === "F" ? 1 : 0;
    const rankB = termStrB === "S" ? 2 : termStrB === "F" ? 1 : 0;
    if (rankB !== rankA) return rankB - rankA;

    return codeB.localeCompare(codeA);
  });
}
