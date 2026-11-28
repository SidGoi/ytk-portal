export interface GroupCriteriaConfig {
  sequentialOverride: boolean;
  avoidSequentialRolls: boolean;
  diversifyRoom: boolean;
  diversifySeating: boolean;
  diversifyArea: boolean;
  diversifyExamMarks: boolean;
  diversifyRaviSabha: boolean;
  diversifyChhatralaya: boolean;
  historyMode: "NONE" | "STRICT" | "FLEXIBLE";
  flexibleOverlapLimit: number;
  matchPreferredLanguage: boolean;
}

export function runGroupAllocationEngine({
  sevaks,
  groupBaseName,
  maxMembersPerGroup,
  negativeConstraints,
  criteria,
  pastGroupmatesMap,
}: {
  sevaks: any[];
  groupBaseName: string;
  maxMembersPerGroup: number;
  negativeConstraints: number[][];
  criteria: GroupCriteriaConfig;
  pastGroupmatesMap: Map<number, Set<number>>;
}) {
  const totalGroups = Math.max(1, Math.ceil(sevaks.length / maxMembersPerGroup));
  const groups = Array.from({ length: totalGroups }, (_, idx) => ({
    groupNumber: idx + 1,
    groupTitle: `${groupBaseName} - Group ${idx + 1}`,
    capacity: maxMembersPerGroup,
    isActive: true,
    members: [] as any[],
  }));

  // Mode 1: Sequential ID / Serial Number Override
  if (criteria.sequentialOverride) {
    const sorted = [...sevaks].sort((a, b) => a.rollNo - b.rollNo);
    sorted.forEach((sv, idx) => {
      const gIdx = Math.floor(idx / maxMembersPerGroup);
      if (groups[gIdx]) groups[gIdx].members.push(sv);
    });
    return groups;
  }

  // Build forbidden roll pairs lookup
  const forbiddenMap = new Map<number, Set<number>>();
  for (const pair of negativeConstraints) {
    for (const r1 of pair) {
      if (!forbiddenMap.has(r1)) forbiddenMap.set(r1, new Set());
      for (const r2 of pair) {
        if (r1 !== r2) forbiddenMap.get(r1)!.add(r2);
      }
    }
  }

  // Shuffle pool randomly first, then group by Preferred Language if homogeneous mode is enabled
  const pool = [...sevaks].sort(() => Math.random() - 0.5);
  if (criteria.matchPreferredLanguage) {
    pool.sort((a, b) => (a.preferredLanguage || "").localeCompare(b.preferredLanguage || ""));
  }

  for (const candidate of pool) {
    let bestGroup = groups[0];
    let bestScore = -Infinity;

    for (const grp of groups) {
      if (grp.members.length >= grp.capacity) continue;

      let score = 0;

      // Hard Negative Constraint ("Members Not Come Together")
      const restricted = forbiddenMap.get(candidate.rollNo);
      if (restricted && grp.members.some((m) => restricted.has(m.rollNo))) {
        score -= 10000;
      }

      // Avoid Sequential Roll Numbers (e.g. 101, 102)
      if (criteria.avoidSequentialRolls) {
        const hasAdjacentRoll = grp.members.some((m) => Math.abs(m.rollNo - candidate.rollNo) === 1);
        if (hasAdjacentRoll) score -= 500;
      }

      // Historical Shuffling Rules
      const pastSet = pastGroupmatesMap.get(candidate.rollNo) || new Set<number>();
      const commonPastCount = grp.members.filter((m) => pastSet.has(m.rollNo)).length;
      if (criteria.historyMode === "STRICT" && commonPastCount > 0) {
        score -= 5000;
      } else if (criteria.historyMode === "FLEXIBLE" && commonPastCount >= criteria.flexibleOverlapLimit) {
        score -= 2000;
      }

      // Homogeneous Preferred Language Cohort
      if (criteria.matchPreferredLanguage && candidate.preferredLanguage) {
        const sameLangCount = grp.members.filter(
          (m) => m.preferredLanguage === candidate.preferredLanguage
        ).length;
        score += sameLangCount * 35;
      }

      // Diversification Rules (Penalize matching attributes)
      if (criteria.diversifyRoom && candidate.roomNumber) {
        if (grp.members.some((m) => m.roomNumber === candidate.roomNumber)) score -= 40;
      }
      if (criteria.diversifySeating && candidate.seatId) {
        if (grp.members.some((m) => m.seatRow === candidate.seatRow)) score -= 25;
      }
      if (criteria.diversifyArea && candidate.kshetra) {
        if (grp.members.some((m) => m.kshetra === candidate.kshetra)) score -= 35;
      }
      if (criteria.diversifyRaviSabha && candidate.raviSabha) {
        if (grp.members.some((m) => m.raviSabha === candidate.raviSabha)) score -= 35;
      }
      if (criteria.diversifyChhatralaya && candidate.chhatralaya) {
        if (grp.members.some((m) => m.chhatralaya === candidate.chhatralaya)) score -= 35;
      }
      if (criteria.diversifyExamMarks) {
        const avgDiff =
          grp.members.reduce((acc, m) => acc + Math.abs((m.avgMarks || 50) - (candidate.avgMarks || 50)), 0) /
          Math.max(1, grp.members.length);
        score += avgDiff * 0.3;
      }

      // Slight balance bonus toward less-full groups
      score -= grp.members.length * 2;

      if (score > bestScore) {
        bestScore = score;
        bestGroup = grp;
      }
    }

    bestGroup.members.push(candidate);
  }

  return groups;
}