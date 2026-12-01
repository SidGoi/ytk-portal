/**
 * Validates Master Data names entered directly from forms.
 * Disallows special characters while permitting category-appropriate punctuation
 * (e.g. '+'/'-' for BLOOD_GROUP, and '.'/'/'/'&'/'()' for DEGREE/SPECIALIZATION/INDUSTRY).
 */
const EDUCATION_AND_INDUSTRY_CATS = new Set([
  "DEGREE",
  "SPECIALIZATION",
  "EMPLOYMENT_SPECIALIZATION",
  "INDUSTRY_TYPE",
  "OCCUPATION",
  "BUSINESS_TYPE",
  "TASK_DESCRIPTION",
  "EVENT",
]);

export function validateMasterValueName(
  raw: string,
  category?: string
): { valid: boolean; cleaned: string; error?: string } {
  const cleaned = String(raw || "").trim().replace(/\s+/g, " ");
  if (!cleaned) {
    return { valid: false, cleaned, error: "Please enter a value." };
  }
  if (cleaned.length > 120) {
    return {
      valid: false,
      cleaned,
      error: "Value must be 120 characters or fewer.",
    };
  }
  if (!/^[\p{L}\p{N}]/u.test(cleaned)) {
    return {
      valid: false,
      cleaned,
      error: "Value must start with a letter or number (no special characters).",
    };
  }

  const cat = String(category || "").trim().toUpperCase();
  if (cat === "BLOOD_GROUP") {
    if (/[^\p{L}\p{N}\s+-]/u.test(cleaned)) {
      return {
        valid: false,
        cleaned,
        error: "Special characters are not allowed in Blood Group (e.g. A+, O-).",
      };
    }
    return { valid: true, cleaned };
  }

  if (EDUCATION_AND_INDUSTRY_CATS.has(cat)) {
    if (/[^\p{L}\p{N}\s.&/()-]/u.test(cleaned)) {
      return {
        valid: false,
        cleaned,
        error: "Special characters (such as @ # $ % * ! ?) are not allowed.",
      };
    }
    return { valid: true, cleaned };
  }

  if (/[^\p{L}\p{N}\s.-]/u.test(cleaned)) {
    return {
      valid: false,
      cleaned,
      error: "Special characters are not allowed. Use only letters, numbers, and spaces.",
    };
  }

  return { valid: true, cleaned };
}
