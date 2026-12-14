export interface PrescriptionShareOptions {
  crop: string;
  disease: string;
  scientificName?: string;
  confidence: number;
  severity: string;
  activeIngredient: string;
  dosagePerLitre: string;
  totalChemical?: string;
  dosagePerAcre: string;
  totalWaterLiters?: number;
  waterPerAcreLiters: number;
  sprayTanks16L: number;
  organicTreatment: string[];
  phiDays?: number;
  acreage: number;
  farmerName?: string;
  farmerLocation?: string;
  isHindi: boolean;
}

export function buildWhatsAppPrescription(opts: PrescriptionShareOptions): string {
  const isHi = opts.isHindi;
  const farmerStr = opts.farmerName
    ? isHi
      ? `\n👨‍🌾 *किसान:* ${opts.farmerName}${opts.farmerLocation ? ` (${opts.farmerLocation})` : ""}`
      : `\n👨‍🌾 *Farmer:* ${opts.farmerName}${opts.farmerLocation ? ` (${opts.farmerLocation})` : ""}`
    : "";
  const now = new Date().toLocaleDateString(isHi ? "hi-IN" : "en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  if (isHi) {
    return `🌾 *फसल स्वास्थ्य पर्ची*
📅 दिनांक: ${now}${farmerStr}
🌱 *फसल:* ${opts.crop} | रकबा: ${opts.acreage} एकड़
🦠 *रोग पहचान:* ${opts.disease} ${opts.scientificName ? `(_${opts.scientificName}_)` : ""}
📊 *सटीकता:* ${opts.confidence}% (गंभीरता: ${opts.severity})
━━━━━━━━━━━━━━━━━━
💊 *अनुशंसित रासायनिक उपचार:*
• सक्रिय दवा: ${opts.activeIngredient} (@ ${opts.dosagePerLitre})
• कुल दवा मात्रा: ${opts.totalChemical || opts.dosagePerAcre}
• कुल पानी: ${opts.totalWaterLiters || opts.waterPerAcreLiters} लीटर
• 16L नैपसैक स्प्रे पंप: ${opts.sprayTanks16L} टंकियां

🌿 *जैविक विकल्प:*
${opts.organicTreatment.slice(0, 2).map((t) => `• ${t}`).join("\n") || "• नीम तेल 10,000 ppm @ 2-3 मिली/लीटर"}

⚠️ *सुरक्षा प्रतीक्षा अवधि (PHI):* ${opts.phiDays || 14} दिन
🛡️ *सावधानी:* छिड़काव के समय मास्क व दस्ताने अनिवार्य हैं।
━━━━━━━━━━━━━━━━━━
🏛️ _स्रोत: फसल रोग मार्गदर्शन_
📱 _Farm AI Assistant द्वारा सत्यापित_`;
  }

  return `🌾 *Plant Health Prescription Slip*
📅 Date: ${now}${farmerStr}
🌱 *Crop:* ${opts.crop} | Area: ${opts.acreage} Acres
🦠 *Diagnosis:* ${opts.disease} ${opts.scientificName ? `(_${opts.scientificName}_)` : ""}
📊 *Confidence:* ${opts.confidence}% (Severity: ${opts.severity})
━━━━━━━━━━━━━━━━━━
💊 *Prescribed Chemical Treatment:*
• Active Formulation: ${opts.activeIngredient} (@ ${opts.dosagePerLitre})
• Total Chemical: ${opts.totalChemical || opts.dosagePerAcre}
• Total Spray Water: ${opts.totalWaterLiters || opts.waterPerAcreLiters} Liters
• 16L Knapsack Sprayer: ${opts.sprayTanks16L} Tanks

🌿 *Organic Alternative:*
${opts.organicTreatment.slice(0, 2).map((t) => `• ${t}`).join("\n") || "• Neem Oil 10,000 ppm @ 2-3 ml/L"}

⚠️ *Pre-Harvest Interval (PHI):* ${opts.phiDays || 14} Days
🛡️ *Safety Notice:* Wear respirator mask, eye goggles & rubber gloves.
━━━━━━━━━━━━━━━━━━
🏛️ _Source: Plant disease guidance_
📱 _Verified by Farm AI Assistant_`;
}

export function sharePrescriptionWhatsApp(opts: PrescriptionShareOptions): void {
  const msg = buildWhatsAppPrescription(opts);
  window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`, "_blank");
}
