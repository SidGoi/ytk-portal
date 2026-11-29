export const SEATING_CRITERIA = [
  "Height",
  "Lens Number (Spectacles / Vision)",
  "Seva Department",
  "Preferred Language",
  "Area / Kshetra",
  "Education & Specialization",
  "Exam Marks / Academic Ranking",
] as const;

export type SeatStatus = "Available" | "Reserved" | "Blocked";

export interface RowConfig {
  rowLabel: string;
  sectionCounts: number[];
}

export interface SeatSlot {
  seatId: string;
  rowLabel: string;
  rowIndex: number;
  sectionIndex: number;
  seatIndexInRow: number;
  status: SeatStatus;
  isPinned: boolean;
  assignedRollNo: number | null;
  assignedSevakId: string | null;
}

export interface AllocatableSevak {
  _id: string;
  rollNo: number;
  ytkId?: string;
  personal?: {
    firstName?: string;
    lastName?: string;
    height?: number;
    hasGoggles?: boolean;
    lensNumber?: number;
  };
  addresses?: {
    talimKshetra?: unknown;
  };
  other?: {
    preferredLanguage?: unknown;
  };
  educations?: Array<{ degree?: unknown }>;
  satsang?: {
    swayamsevak?: Array<{ department?: unknown }>;
  };
}

function extractComparable(val: unknown): string {
  if (!val) return "";
  if (typeof val === "object") {
    const rec = val as { _id?: unknown; name?: unknown };
    return String(rec._id || rec.name || "").trim();
  }
  return String(val).trim();
}

export function buildSeatsFromRows(
  rows: RowConfig[],
  existingSeats: SeatSlot[] = []
): SeatSlot[] {
  const existingMap = new Map<string, SeatSlot>();
  for (const s of existingSeats) {
    existingMap.set(s.seatId, s);
  }

  const seats: SeatSlot[] = [];
  rows.forEach((row, rowIndex) => {
    let counter = 1;
    row.sectionCounts.forEach((count, sectionIndex) => {
      const safeCount = Math.max(1, Math.min(20, Number(count) || 1));
      for (let i = 0; i < safeCount; i++) {
        const seatId = `${row.rowLabel}${counter}`;
        const prev = existingMap.get(seatId);
        seats.push({
          seatId,
          rowLabel: row.rowLabel,
          rowIndex,
          sectionIndex,
          seatIndexInRow: i,
          status: prev?.status || "Available",
          isPinned: prev?.isPinned || false,
          assignedRollNo: prev?.status === "Available" ? prev.assignedRollNo ?? null : null,
          assignedSevakId: prev?.status === "Available" ? prev.assignedSevakId ?? null : null,
        });
        counter += 1;
      }
    });
  });
  return seats;
}

export function runAutoSeatingAllocation({
  seats,
  sevaks,
  negativeRestrictions,
  selectedCriteria,
  marksAverageMap,
}: {
  seats: SeatSlot[];
  sevaks: AllocatableSevak[];
  negativeRestrictions: number[][];
  selectedCriteria: string[];
  marksAverageMap: Record<string, number>;
}): SeatSlot[] {
  const criteriaSet = new Set(selectedCriteria);
  const workingSeats: SeatSlot[] = seats.map((s) => ({ ...s }));

  // Build quick lookup of restricted roll numbers per student
  const forbiddenNeighbors = new Map<number, Set<number>>();
  for (const group of negativeRestrictions) {
    for (const r1 of group) {
      if (!forbiddenNeighbors.has(r1)) forbiddenNeighbors.set(r1, new Set());
      for (const r2 of group) {
        if (r1 !== r2) forbiddenNeighbors.get(r1)!.add(r2);
      }
    }
  }

  // Track already-pinned roll numbers
  const pinnedRolls = new Set<number>(
    workingSeats
      .filter((s) => s.isPinned && s.assignedRollNo !== null)
      .map((s) => Number(s.assignedRollNo))
  );

  // Clear non-pinned assignments before regenerating
  for (const s of workingSeats) {
    if (!s.isPinned) {
      s.assignedRollNo = null;
      s.assignedSevakId = null;
    }
  }

  const getLensScore = (sv: AllocatableSevak): number => {
    const numericLens = Math.abs(Number(sv.personal?.lensNumber || 0));
    if (numericLens > 0) return numericLens;
    return sv.personal?.hasGoggles ? 1 : 0;
  };

  // Front-row priority: spectacles/high lens power -> front, shorter -> front, taller -> rear
  const pool = sevaks
    .filter((sv) => sv.rollNo > 0 && !pinnedRolls.has(sv.rollNo))
    .sort((a, b) => {
      if (criteriaSet.has("Lens Number (Spectacles / Vision)")) {
        const lensDiff = getLensScore(b) - getLensScore(a);
        if (lensDiff !== 0) return lensDiff;
      }
      if (criteriaSet.has("Height")) {
        return Number(a.personal?.height || 5.5) - Number(b.personal?.height || 5.5);
      }
      return a.rollNo - b.rollNo;
    });

  const sevakByRoll = new Map<number, AllocatableSevak>(
    sevaks.map((sv) => [sv.rollNo, sv])
  );

  const getAdjacentSeats = (target: SeatSlot) =>
    workingSeats.filter(
      (other) =>
        other.seatId !== target.seatId &&
        other.assignedRollNo !== null &&
        ((other.rowIndex === target.rowIndex &&
          other.sectionIndex === target.sectionIndex &&
          Math.abs(other.seatIndexInRow - target.seatIndexInRow) === 1) ||
          (Math.abs(other.rowIndex - target.rowIndex) === 1 &&
            other.sectionIndex === target.sectionIndex &&
            other.seatIndexInRow === target.seatIndexInRow))
    );

  const openSeats = workingSeats
    .filter((s) => s.status === "Available" && !s.isPinned)
    .sort(
      (a, b) =>
        a.rowIndex - b.rowIndex ||
        a.sectionIndex - b.sectionIndex ||
        a.seatIndexInRow - b.seatIndexInRow
    );

  // Fill strictly from front-most open seats so all leftover empty seats stay in the last row(s)
  const targetSeats = openSeats.slice(0, pool.length);
  const maxTargetRow =
    targetSeats.length > 0 ? Math.max(...targetSeats.map((s) => s.rowIndex)) : 0;

  for (const sevak of pool) {
    let bestSeat: SeatSlot | null = null;
    let bestScore = -Infinity;

    for (const seat of targetSeats) {
      if (seat.assignedRollNo !== null) continue;

      const neighbors = getAdjacentSeats(seat);
      const restrictedSet = forbiddenNeighbors.get(sevak.rollNo);

      // Hard negative constraint check: "Members Not Come Together"
      if (
        restrictedSet &&
        neighbors.some((n) => n.assignedRollNo !== null && restrictedSet.has(n.assignedRollNo))
      ) {
        continue;
      }

      let score = 0;

      // Row preference within occupied rows: Lens/Goggles -> front; Tall -> rear of occupied rows
      if (criteriaSet.has("Lens Number (Spectacles / Vision)") && getLensScore(sevak) > 0) {
        score += (maxTargetRow - seat.rowIndex) * 15;
      }
      if (criteriaSet.has("Height") && sevak.personal?.height) {
        const isTall = sevak.personal.height >= 5.8;
        score += isTall ? seat.rowIndex * 12 : (maxTargetRow - seat.rowIndex) * 12;
      }

      // Dispersion penalties against adjacent seats
      for (const n of neighbors) {
        if (n.assignedRollNo === null) continue;
        const nSevak = sevakByRoll.get(n.assignedRollNo);
        if (!nSevak) continue;

        const langA = extractComparable(sevak.other?.preferredLanguage);
        const langB = extractComparable(nSevak.other?.preferredLanguage);
        if (criteriaSet.has("Preferred Language") && langA && langA === langB) {
          score -= 20;
        }

        const kshA = extractComparable(sevak.addresses?.talimKshetra);
        const kshB = extractComparable(nSevak.addresses?.talimKshetra);
        if (criteriaSet.has("Area / Kshetra") && kshA && kshA === kshB) {
          score -= 20;
        }

        const degA = extractComparable(sevak.educations?.[0]?.degree);
        const degB = extractComparable(nSevak.educations?.[0]?.degree);
        if (criteriaSet.has("Education & Specialization") && degA && degA === degB) {
          score -= 15;
        }

        const deptA = extractComparable(sevak.satsang?.swayamsevak?.[0]?.department);
        const deptB = extractComparable(nSevak.satsang?.swayamsevak?.[0]?.department);
        if (criteriaSet.has("Seva Department") && deptA && deptA === deptB) {
          score -= 15;
        }

        if (criteriaSet.has("Exam Marks / Academic Ranking")) {
          const m1 = marksAverageMap[String(sevak._id)] ?? 50;
          const m2 = marksAverageMap[String(nSevak._id)] ?? 50;
          score += Math.abs(m1 - m2) * 0.2;
        }
      }

      if (score > bestScore) {
        bestScore = score;
        bestSeat = seat;
      }
    }

    // Fallback to first open seat in front-packed target slice if all seats hit soft/hard conflicts
    if (!bestSeat) {
      bestSeat = targetSeats.find((s) => s.assignedRollNo === null) || null;
    }

    if (bestSeat) {
      bestSeat.assignedRollNo = sevak.rollNo;
      bestSeat.assignedSevakId = String(sevak._id);
    }
  }

  return workingSeats;
}
