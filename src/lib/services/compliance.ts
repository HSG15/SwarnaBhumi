export interface PropertyComplianceInput {
  propertyType: string;
  reraApplicable: boolean;
  reraNumber: string | null;
  reraValidUntil: string | null;
  reraExemptionNote: string | null;
  documentReviewStatus: string;
  partnerApprovalStatus: string;
}

export interface ComplianceCheckResult {
  allowedToPublish: boolean;
  reasons: string[];
}

const RERA_TYPICALLY_REQUIRED_TYPES = new Set([
  "apartment",
  "villa",
  "commercial_property",
]);

/**
 * Enforces mandatory compliance checks before publishing a Bhumi listing.
 * Administrators cannot bypass missing mandatory RERA/partner checks.
 */
export function evaluatePropertyPublishCompliance(
  input: PropertyComplianceInput,
  asOfDate: Date = new Date()
): ComplianceCheckResult {
  const reasons: string[] = [];

  if (input.partnerApprovalStatus !== "approved") {
    reasons.push("Partner account must be approved before publishing properties.");
  }

  const requiresRera =
    input.reraApplicable || RERA_TYPICALLY_REQUIRED_TYPES.has(input.propertyType);

  if (requiresRera) {
    const hasExemption = Boolean(
      input.reraExemptionNote && input.reraExemptionNote.trim().length >= 10
    );
    if (!hasExemption) {
      if (!input.reraNumber || input.reraNumber.trim().length < 4) {
        reasons.push(
          "RERA registration number is mandatory for this property unless a valid statutory exemption note is documented."
        );
      }
      if (input.reraValidUntil) {
        const expiry = new Date(input.reraValidUntil);
        if (!Number.isNaN(expiry.getTime()) && expiry < asOfDate) {
          reasons.push("RERA registration validity date has expired.");
        }
      } else {
        reasons.push("RERA registration validity date is required.");
      }
    }
  }

  if (input.documentReviewStatus === "not_submitted") {
    reasons.push(
      "At least initial property documents must be submitted and logged before publication."
    );
  }

  return {
    allowedToPublish: reasons.length === 0,
    reasons,
  };
}
