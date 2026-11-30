export const ROOM_ALLOCATION_CRITERIA = [
  "Different from Previous Roommates",
  "Different from Previous Floor",
  "Different from Previous Side",
  "Kshetra",
  "City/Village",
  "Education",
  "Exam Marks / Average Ranking",
  "Satsangi Status (Since)",
  "Preferred Language",
  "Chhatralaya Student / Vidyamandir Student",
  "Ravi Sabha",
  "Seva Department",
  "Seating Arrangement",
  "Exam Marks",
  "Room Vyavastha (Bed / Bedding)",
  "Satsangi Seva (e.g., Ex-Bal Karyakar, etc.)",
] as const;

export interface AllocatableSevak {
  _id: { toString(): string };
  ytkId: string;
  personal?: {
    firstName?: string;
    lastName?: string;
  };
  addresses?: {
    talimKshetra?: unknown;
    current?: {
      cityVillage?: unknown;
    };
  };
  other?: {
    preferredLanguage?: unknown;
  };
}

export interface AllocatableRoom {
  _id: { toString(): string };
  roomNumber: string;
  floor: string;
  side?: string;
  bedCount: number;
  beddingCount: number;
  roomOccupancy: number;
  isActive: boolean;
}

export interface ExistingAllocationRecord {
  roomId?: { toString(): string } | null;
  sleepingType: "Bed" | "Bedding" | string;
  vyavasthaNumber?: number | null;
  sevak?: AllocatableSevak | null;
}

export interface PreviousHistoryEntry {
  lastRoom?: string;
  lastFloor?: string;
  lastSide?: string;
  lastSleepingType?: "Bed" | "Bedding" | string;
  pastRoommates: Set<string>;
}

interface RoomSlotState {
  room: AllocatableRoom;
  availableBeds: number;
  availableBedding: number;
  usedVyavastha: Set<number>;
  assignedSevaks: AllocatableSevak[];
}

function normVal(v: unknown): string {
  if (!v) return "";
  if (typeof v === "object") {
    const rec = v as { _id?: unknown; name?: unknown };
    return String(rec._id || rec.name || "").trim();
  }
  return String(v).trim();
}

export function pickNextVyavasthaNumber(
  room: Pick<AllocatableRoom, "bedCount" | "beddingCount" | "roomOccupancy">,
  sleepingType: "Bed" | "Bedding",
  usedSet: Set<number>
): number {
  const totalSlots = Math.max(room.roomOccupancy, room.bedCount + room.beddingCount);
  if (sleepingType === "Bed") {
    for (let n = 1; n <= room.bedCount; n++) {
      if (!usedSet.has(n)) return n;
    }
  } else {
    for (let n = room.bedCount + 1; n <= room.bedCount + room.beddingCount; n++) {
      if (!usedSet.has(n)) return n;
    }
  }
  for (let n = 1; n <= totalSlots; n++) {
    if (!usedSet.has(n)) return n;
  }
  return totalSlots + 1;
}

export function runAutoRoomAllocation({
  sevaks,
  rooms,
  existingAllocations,
  previousHistoryMap,
  selectedCriteria,
}: {
  sevaks: AllocatableSevak[];
  rooms: AllocatableRoom[];
  existingAllocations: ExistingAllocationRecord[];
  previousHistoryMap: Record<string, PreviousHistoryEntry>;
  selectedCriteria: string[];
}) {
  const criteriaSet = new Set(selectedCriteria);

  // Build live capacity state per active room
  const roomStates: RoomSlotState[] = rooms
    .filter((r) => r.isActive)
    .map((room) => {
      const occupants = existingAllocations.filter(
        (a) => a.roomId && a.roomId.toString() === room._id.toString()
      );
      const usedBeds = occupants.filter((o) => o.sleepingType === "Bed").length;
      const usedBedding = occupants.filter((o) => o.sleepingType === "Bedding").length;
      const usedVyavastha = new Set<number>();
      for (const o of occupants) {
        if (typeof o.vyavasthaNumber === "number" && o.vyavasthaNumber >= 1) {
          usedVyavastha.add(o.vyavasthaNumber);
        }
      }
      return {
        room,
        availableBeds: Math.max(0, room.bedCount - usedBeds),
        availableBedding: Math.max(0, room.beddingCount - usedBedding),
        usedVyavastha,
        assignedSevaks: occupants
          .map((o) => o.sevak)
          .filter((s): s is AllocatableSevak => Boolean(s)),
      };
    });

  const plannedAllocations: {
    sevak: AllocatableSevak;
    room: AllocatableRoom;
    sleepingType: "Bed" | "Bedding";
    vyavasthaNumber: number;
  }[] = [];

  for (const sevak of sevaks) {
    const history = previousHistoryMap[sevak._id.toString()] || {
      pastRoommates: new Set<string>(),
    };

    // Filter rooms that have at least 1 total sleeping spot + occupancy left
    const candidateRooms = roomStates.filter(
      (rs) =>
        rs.availableBeds + rs.availableBedding > 0 &&
        rs.assignedSevaks.length < rs.room.roomOccupancy
    );

    if (candidateRooms.length === 0) continue;

    // Score each candidate room strictly based on selectedCriteria
    let bestState = candidateRooms[0];
    let bestScore = -Infinity;

    for (const candidate of candidateRooms) {
      let score = 0;

      if (
        criteriaSet.has("Different from Previous Floor") &&
        history.lastFloor !== candidate.room.floor
      ) {
        score += 15;
      }
      if (
        criteriaSet.has("Different from Previous Side") &&
        history.lastSide !== candidate.room.side
      ) {
        score += 15;
      }
      if (criteriaSet.has("Different from Previous Roommates")) {
        const hasOldRoommate = candidate.assignedSevaks.some(
          (occ) => occ?._id && history.pastRoommates.has(occ._id.toString())
        );
        if (!hasOldRoommate) score += 25;
      }
      if (criteriaSet.has("Kshetra")) {
        const myKshetra = normVal(sevak.addresses?.talimKshetra);
        const sameKshetra =
          Boolean(myKshetra) &&
          candidate.assignedSevaks.some(
            (occ) => normVal(occ?.addresses?.talimKshetra) === myKshetra
          );
        if (!sameKshetra) score += 10; // Disperse same Kshetra
      }
      if (criteriaSet.has("City/Village")) {
        const myCity = normVal(sevak.addresses?.current?.cityVillage);
        const sameCity =
          Boolean(myCity) &&
          candidate.assignedSevaks.some(
            (occ) => normVal(occ?.addresses?.current?.cityVillage) === myCity
          );
        if (!sameCity) score += 10;
      }
      if (criteriaSet.has("Preferred Language")) {
        const myLang = normVal(sevak.other?.preferredLanguage);
        const sameLang =
          Boolean(myLang) &&
          candidate.assignedSevaks.some(
            (occ) => normVal(occ?.other?.preferredLanguage) === myLang
          );
        if (!sameLang) score += 10;
      }
      if (criteriaSet.has("Room Vyavastha (Bed / Bedding)") && history.lastSleepingType) {
        if (history.lastSleepingType === "Bed" && candidate.availableBeds > 0) score += 30;
        if (history.lastSleepingType === "Bedding" && candidate.availableBedding > 0) score += 30;
      }

      if (score > bestScore) {
        bestScore = score;
        bestState = candidate;
      }
    }

    // Determine Sleeping Type (Bed vs Bedding)
    let chosenSleeping: "Bed" | "Bedding" = bestState.availableBeds > 0 ? "Bed" : "Bedding";
    if (criteriaSet.has("Room Vyavastha (Bed / Bedding)") && history.lastSleepingType) {
      if (history.lastSleepingType === "Bed" && bestState.availableBeds > 0) {
        chosenSleeping = "Bed";
      } else if (
        history.lastSleepingType === "Bedding" &&
        bestState.availableBedding > 0
      ) {
        chosenSleeping = "Bedding";
      }
    }

    const vyavasthaNumber = pickNextVyavasthaNumber(
      bestState.room,
      chosenSleeping,
      bestState.usedVyavastha
    );
    bestState.usedVyavastha.add(vyavasthaNumber);

    if (chosenSleeping === "Bed") bestState.availableBeds -= 1;
    else bestState.availableBedding -= 1;

    bestState.assignedSevaks.push(sevak);
    plannedAllocations.push({
      sevak,
      room: bestState.room,
      sleepingType: chosenSleeping,
      vyavasthaNumber,
    });
  }

  return plannedAllocations;
}
