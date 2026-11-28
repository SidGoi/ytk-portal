export const SEATING_CRITERIA = [
  "Height",
  "Lens Number (Spectacles / Vision)",
  "Seva Department",
  "Preferred Language",
  "Area / Kshetra",
  "Education & Specialization",
  "Exam Marks / Academic Ranking",
] as const;

export function runAutoSeatingAllocation({
  seats,
  sevaks,
  negativeRestrictions,
  selectedCriteria,
  marksAverageMap,
}: {
  seats: any[];
  sevaks: any[];
  negativeRestrictions: number[][];
  selectedCriteria: string[];
  marksAverageMap: Record<string, number>;
}) {
  const criteriaSet = new Set(selectedCriteria);
  const workingSeats = seats.map((s) => ({ ...s }));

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
    workingSeats.filter((s) => s.isPinned && s.assignedRollNo).map((s) => s.assignedRollNo)
  );

  // Clear non-pinned assignments before regenerating
  for (const s of workingSeats) {
    if (!s.isPinned) {
      s.assignedRollNo = null;
      s.assignedSevakId = null;
    }
  }

  // Unassigned Sevaks sorted by front-row priority (High optical lens power -> front, Taller -> rear)
  const pool = sevaks
    .filter((sv) => !pinnedRolls.has(sv.rollNo))
    .sort((a, b) => {
      if (criteriaSet.has("Lens Number (Spectacles / Vision)")) {
        const lensDiff = Math.abs(b.personal?.lensNumber || 0) - Math.abs(a.personal?.lensNumber || 0);
        if (lensDiff !== 0) return lensDiff;
      }
      if (criteriaSet.has("Height")) {
        return (a.personal?.height || 5.5) - (b.personal?.height || 5.5); // Shorter first (front rows)
      }
      return a.rollNo - b.rollNo;
    });

  const maxRow = Math.max(0, ...workingSeats.map((s) => s.rowIndex));
  const sevakByRoll = new Map<number, any>(sevaks.map((sv) => [sv.rollNo, sv]));

  const getAdjacentSeats = (target: any) =>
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
    .sort((a, b) => a.rowIndex - b.rowIndex || a.sectionIndex - b.sectionIndex || a.seatIndexInRow - b.seatIndexInRow);

  for (const sevak of pool) {
    let bestSeat: any = null;
    let bestScore = -Infinity;

    for (const seat of openSeats) {
      if (seat.assignedRollNo !== null) continue;

      const neighbors = getAdjacentSeats(seat);
      const restrictedSet = forbiddenNeighbors.get(sevak.rollNo);

      // Hard negative constraint check: "Members Not Come Together"
      if (restrictedSet && neighbors.some((n) => restrictedSet.has(n.assignedRollNo))) {
        continue;
      }

      let score = 0;

      // Row preference for Lens Number (front rows) & Height (rear rows)
      if (criteriaSet.has("Lens Number (Spectacles / Vision)") && Math.abs(sevak.personal?.lensNumber || 0) > 0) {
        score += (maxRow - seat.rowIndex) * 15;
      }
      if (criteriaSet.has("Height") && sevak.personal?.height) {
        const isTall = sevak.personal.height >= 5.8;
        score += isTall ? seat.rowIndex * 12 : (maxRow - seat.rowIndex) * 12;
      }

      // Dispersion penalties against adjacent seats
      for (const n of neighbors) {
        const nSevak = sevakByRoll.get(n.assignedRollNo);
        if (!nSevak) continue;

        if (
          criteriaSet.has("Preferred Language") &&
          sevak.other?.preferredLanguage &&
          String(sevak.other.preferredLanguage) === String(nSevak.other?.preferredLanguage)
        ) {
          score -= 20;
        }
        if (
          criteriaSet.has("Area / Kshetra") &&
          sevak.addresses?.talimKshetra &&
          String(sevak.addresses.talimKshetra) === String(nSevak.addresses?.talimKshetra)
        ) {
          score -= 20;
        }
        if (
          criteriaSet.has("Education & Specialization") &&
          sevak.educations?.[0]?.degree &&
          String(sevak.educations[0].degree) === String(nSevak.educations?.[0]?.degree)
        ) {
          score -= 15;
        }
        if (
          criteriaSet.has("Seva Department") &&
          sevak.satsang?.swayamsevak?.[0]?.department &&
          sevak.satsang.swayamsevak[0].department === nSevak.satsang?.swayamsevak?.[0]?.department
        ) {
          score -= 15;
        }
        if (criteriaSet.has("Exam Marks / Academic Ranking")) {
          const m1 = marksAverageMap[sevak._id.toString()] ?? 50;
          const m2 = marksAverageMap[nSevak._id.toString()] ?? 50;
          score += Math.abs(m1 - m2) * 0.2; // Mix high, medium, and low scorers
        }
      }

      if (score > bestScore) {
        bestScore = score;
        bestSeat = seat;
      }
    }

    // Fallback to first open seat if all seats hit soft/hard conflicts
    if (!bestSeat) {
      bestSeat = openSeats.find((s) => s.assignedRollNo === null) || null;
    }

    if (bestSeat) {
      bestSeat.assignedRollNo = sevak.rollNo;
      bestSeat.assignedSevakId = sevak._id;
    }
  }

  return workingSeats;
}