/**
 * Converts ALL-CAPS or inconsistent Latin strings (e.g., village/district/state names)
 * into readable Title Case while leaving non-Latin Indic scripts untouched.
 */
export function toTitleCase(value?: string | null): string {
  if (!value) return "";
  const trimmed = value.trim();
  if (!trimmed) return "";
  return trimmed.replace(/\S+/g, (word) => {
    if (!/[A-Za-z]/.test(word)) return word;
    return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
  });
}

const INDIC_CHAR_RE = /[\u0900-\u0DFF]/;

/**
 * Strips duplicate bilingual parenthetical pairs (e.g., "Ramesh Patel's Farm (Ramesh Patel का खेत)"
 * or "Tomato (टमाटर)") so headings and labels strictly render a single active locale.
 * Preserves non-bilingual technical annotations like "Urea (46% N)" or "Vegetative (21 DAS)".
 */
export function localizeText(value?: string | null, language = "en"): string {
  if (!value) return "";
  const trimmed = value.trim();
  if (!trimmed) return "";

  if (trimmed.includes(" — ")) {
    return trimmed
      .split(" — ")
      .map((segment) => localizeText(segment, language))
      .filter(Boolean)
      .join(" — ");
  }

  if (language === "en" && trimmed === "मुख्य पार्सल") {
    return "Main Parcel";
  }

  const match = trimmed.match(/^(.+?)\s*\(([^()]+)\)\s*$/);
  if (!match) return trimmed;

  const first = match[1].trim();
  const second = match[2].trim();
  const firstHasIndic = INDIC_CHAR_RE.test(first);
  const secondHasIndic = INDIC_CHAR_RE.test(second);

  if (firstHasIndic === secondHasIndic) {
    return trimmed;
  }

  const prefersIndic = language !== "en";
  if (prefersIndic) {
    return secondHasIndic ? second : first;
  }
  return firstHasIndic ? second : first;
}

/**
 * Formats non-empty location parts cleanly with title-casing, localization, and separator.
 */
export function formatLocationParts(
  parts: Array<string | null | undefined>,
  separator = " · ",
  language = "en"
): string {
  return parts
    .map((part) => toTitleCase(localizeText(part, language)))
    .filter(Boolean)
    .join(separator);
}

/**
 * Formats a compact relative timestamp (e.g., "Updated 2m ago") for inline freshness indicators.
 */
export function formatUpdatedAgo(timestampMs?: number | null, isHindi = false): string {
  if (!timestampMs) {
    return isHindi ? "अभी अपडेट हुआ" : "Updated just now";
  }
  const diffSec = Math.max(0, Math.floor((Date.now() - timestampMs) / 1000));
  if (diffSec < 60) {
    return isHindi ? "अभी अपडेट हुआ" : "Updated just now";
  }
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return isHindi ? `${diffMin} मिनट पहले अपडेट` : `Updated ${diffMin}m ago`;
  }
  const diffHrs = Math.floor(diffMin / 60);
  return isHindi ? `${diffHrs} घंटे पहले अपडेट` : `Updated ${diffHrs}h ago`;
}
