import type { BusinessVertical } from "@/lib/types/domain";

export interface AssignmentCandidate {
  repId: string;
  userId: string;
  supportedVertical: "swarna" | "bhumi" | "both";
  availabilityStatus: "available" | "busy" | "on_leave" | "offline";
  maxActiveLeads: number;
  currentActiveLeads: number;
  lastAssignedAt: string | null;
  territories: Array<{
    districtId: string | null;
    cityId: string | null;
  }>;
}

export interface AssignmentRuleConfig {
  id: string;
  ruleName: string;
  vertical: "swarna" | "bhumi" | "both" | null;
  districtId: string | null;
  cityId: string | null;
  mode: "auto_balanced" | "territory_first" | "manual_queue";
  allowBusyFallback: boolean;
  priority: number;
}

export interface AssignmentDecision {
  assignedRepId: string | null;
  ruleId: string | null;
  mode: "auto" | "unassigned_fallback";
  reason: string;
  score: number | null;
}

/**
 * Deterministic transparent lead assignment algorithm.
 * Evaluates territory match, vertical match, availability, workload capacity, and tie-breaks by least-recently-assigned.
 */
export function selectBestRepresentative(params: {
  vertical: BusinessVertical;
  districtId: string | null;
  cityId: string | null;
  rules: AssignmentRuleConfig[];
  candidates: AssignmentCandidate[];
}): AssignmentDecision {
  const matchingRules = [...params.rules]
    .filter((r) => {
      const verticalMatch = !r.vertical || r.vertical === "both" || r.vertical === params.vertical;
      const cityMatch = !r.cityId || r.cityId === params.cityId;
      const districtMatch = !r.districtId || r.districtId === params.districtId;
      return verticalMatch && cityMatch && districtMatch;
    })
    .sort((a, b) => a.priority - b.priority);

  const activeRule = matchingRules[0] ?? null;

  if (activeRule?.mode === "manual_queue") {
    return {
      assignedRepId: null,
      ruleId: activeRule.id,
      mode: "unassigned_fallback",
      reason: `Rule "${activeRule.ruleName}" routes leads to manual admin queue`,
      score: null,
    };
  }

  const allowBusy = activeRule?.allowBusyFallback ?? false;

  const eligible = params.candidates
    .map((c) => {
      if (c.currentActiveLeads >= c.maxActiveLeads) return null;
      if (c.availabilityStatus === "on_leave" || c.availabilityStatus === "offline") return null;
      if (c.availabilityStatus === "busy" && !allowBusy) return null;
      if (c.supportedVertical !== "both" && c.supportedVertical !== params.vertical) return null;

      const hasExactCity =
        params.cityId !== null && c.territories.some((t) => t.cityId === params.cityId);
      const hasDistrict =
        params.districtId !== null &&
        c.territories.some((t) => t.districtId === params.districtId);

      if (!hasExactCity && !hasDistrict) return null;

      const territoryScore = hasExactCity ? 100 : 50;
      const verticalScore = c.supportedVertical === params.vertical ? 20 : 10;
      const availabilityScore = c.availabilityStatus === "available" ? 20 : 0;
      const loadRatio = 1 - c.currentActiveLeads / Math.max(1, c.maxActiveLeads);
      const workloadScore = Math.round(loadRatio * 50 * 100) / 100;
      const totalScore = territoryScore + verticalScore + availabilityScore + workloadScore;

      return {
        candidate: c,
        hasExactCity,
        totalScore,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  if (eligible.length === 0) {
    return {
      assignedRepId: null,
      ruleId: activeRule?.id ?? null,
      mode: "unassigned_fallback",
      reason: "No eligible active sales representative matched territory, vertical, and capacity limits",
      score: null,
    };
  }

  eligible.sort((a, b) => {
    if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
    const aTime = a.candidate.lastAssignedAt ? new Date(a.candidate.lastAssignedAt).getTime() : 0;
    const bTime = b.candidate.lastAssignedAt ? new Date(b.candidate.lastAssignedAt).getTime() : 0;
    return aTime - bTime;
  });

  const winner = eligible[0]!;
  return {
    assignedRepId: winner.candidate.repId,
    ruleId: activeRule?.id ?? null,
    mode: "auto",
    reason: `Auto-assigned via ${activeRule ? activeRule.ruleName : "default territory balancing"} (${winner.hasExactCity ? "city match" : "district match"}, active leads ${winner.candidate.currentActiveLeads}/${winner.candidate.maxActiveLeads})`,
    score: winner.totalScore,
  };
}
