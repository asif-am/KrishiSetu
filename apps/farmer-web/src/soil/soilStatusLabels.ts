/**
 * One label per soil status, so the dashboard, soil page and fertilizer guide
 * print the same word for the same rating.
 */
export function soilLevelLabel(status: string | undefined, isHindi = false): string {
  if (status === "low" || status === "very_low") return isHindi ? "कम" : "Low";
  if (status === "high" || status === "very_high") return isHindi ? "उच्च" : "High";
  if (status === "optimal") return isHindi ? "मध्यम" : "Medium";
  return isHindi ? "अज्ञात" : "Unknown";
}

export function soilPhLabel(status: string | undefined, isHindi = false): string {
  if (status === "optimal") return isHindi ? "आदर्श" : "Ideal";
  if (status === "high" || status === "very_high") return isHindi ? "क्षारीय" : "Alkaline";
  if (status === "low" || status === "very_low") return isHindi ? "अम्लीय" : "Acidic";
  return isHindi ? "अज्ञात" : "Unknown";
}
