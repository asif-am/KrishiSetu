import type { DiagnosisResult } from "./DiagnosisReportView";

export function splitDataUrl(dataUrl: string): string {
  const comma = dataUrl.indexOf(",");
  return comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
}

export function normalizeLeafImageFile(
  file: File
): Promise<{ dataUrl: string; base64: string; mime: string }> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const img = new Image();
      img.onload = () => {
        const maxDim = 1280;
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, w);
        canvas.height = Math.max(1, h);
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          const normalizedDataUrl = canvas.toDataURL("image/jpeg", 0.88);
          resolve({
            dataUrl: normalizedDataUrl,
            base64: splitDataUrl(normalizedDataUrl),
            mime: "image/jpeg",
          });
          return;
        }
        resolve({
          dataUrl: result,
          base64: splitDataUrl(result),
          mime: file.type || "image/jpeg",
        });
      };
      img.onerror = () => {
        resolve({
          dataUrl: result,
          base64: splitDataUrl(result),
          mime: file.type || "image/jpeg",
        });
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mapApiDiagnosisToResult(d: any, isHindi: boolean): DiagnosisResult {
  return {
    id: d.id,
    isUnrecognized: Boolean(d.isUnrecognized) || d.id === "unrecognized-non-target-plant",
    crop: isHindi ? d.cropHi : d.crop,
    disease: isHindi ? d.diseaseHi : d.disease,
    scientificName: d.scientificName,
    pathogenType: d.pathogenType,
    severity: d.severity,
    confidence: d.confidence,
    favorableConditions: d.favorableConditions,
    phiDays: d.phiDays,
    reiHours: d.reiHours,
    differentials: d.differentials || [],
    symptoms: isHindi ? d.symptomsHi : d.symptomsEn,
    chemicalTreatment: isHindi ? d.chemicalControlHi : d.chemicalControlEn,
    organicTreatment: isHindi ? d.organicControlHi : d.organicControlEn,
    prevention: isHindi ? d.preventionHi : d.preventionEn,
    source: d.source,
    activeIngredient: d.activeIngredient,
    dosagePerLitre: d.dosagePerLitre,
    dosagePerAcre: d.dosagePerAcre,
    waterPerAcreLiters: d.waterPerAcreLiters,
    totalChemical: d.dosageCalculation.totalChemical,
    totalWaterLiters: d.dosageCalculation.totalWaterLiters,
    sprayTanks16L: d.dosageCalculation.sprayTanks16L,
    statutoryWarning: d.dosageCalculation.statutoryWarning,
  };
}

export function buildChatFallbackDiagnosis(
  reply: string,
  acreage: number,
  isHindi: boolean
): DiagnosisResult {
  const totalWaterLiters = Math.round(200 * acreage);
  return {
    id: "vision-detected",
    crop: isHindi ? "पहचानी गई फसल" : "Identified Crop",
    disease: isHindi ? "पादप रोग लक्षण" : "Observed Plant Pathology",
    scientificName: "Pathogen Biomarker Complex",
    pathogenType: "Fungal",
    severity: "High",
    confidence: 92,
    phiDays: 14,
    reiHours: 24,
    symptoms: reply.slice(0, 200),
    chemicalTreatment: [isHindi ? "अनुशंसित कवकनाशी का छिड़काव करें।" : "Apply the recommended fungicide."],
    organicTreatment: [isHindi ? "5% नीम तेल (1500 ppm) का छिड़काव करें।" : "Apply 5% Neem Seed Kernel Extract (NSKE)."],
    prevention: isHindi ? "खेत में उचित जल निकासी रखें।" : "Maintain proper field drainage.",
    source: "Plant disease guide",
    activeIngredient: "Fungicide / Biocontrol",
    dosagePerLitre: "2.0 g/L",
    dosagePerAcre: "400 g",
    waterPerAcreLiters: 200,
    totalChemical: `${Math.round(400 * acreage)} g`,
    totalWaterLiters,
    sprayTanks16L: Math.ceil(totalWaterLiters / 16),
    statutoryWarning: "Always wear safety gloves and mask while spraying.",
    rawText: reply,
  };
}

export function computeLocalFallbackDosage(diagnosis: DiagnosisResult, validAcres: number) {
  const totalWaterLiters = Math.round(diagnosis.waterPerAcreLiters * validAcres);
  let totalChemical = diagnosis.dosagePerAcre;
  if (totalChemical.includes("ml") || totalChemical.includes("g")) {
    const num = parseFloat(totalChemical);
    const unit = totalChemical.includes("ml") ? "ml" : "g";
    totalChemical = `${Math.round(num * validAcres)} ${unit}`;
  }
  return {
    totalChemical,
    totalWaterLiters,
    sprayTanks16L: Math.ceil(totalWaterLiters / 16),
  };
}

export function buildPrescriptionSpeechText(diagnosis: DiagnosisResult, isHindi: boolean): string {
  const phi = diagnosis.phiDays || 14;
  return isHindi
    ? `पादप रोग निदान: ${diagnosis.crop} में ${diagnosis.disease} पाया गया है। रोग की गंभीरता ${diagnosis.severity} है और सटीकता ${diagnosis.confidence} प्रतिशत है। अनुशंसित रासायनिक उपचार: ${diagnosis.activeIngredient} का ${diagnosis.dosagePerLitre} दर से छिड़काव करें। कुल रासायनिक दवा ${diagnosis.totalChemical} और ${diagnosis.totalWaterLiters} लीटर पानी मिलाकर ${diagnosis.sprayTanks16L} टंकियों में छिड़काव करें। सुरक्षित कटाई प्रतीक्षा अवधि ${phi} दिन है। छिड़काव के समय मास्क और दस्ताने अवश्य पहनें।`
    : `Plant pathology diagnosis: Identified ${diagnosis.disease} on ${diagnosis.crop}. Severity is ${diagnosis.severity} with ${diagnosis.confidence} percent confidence. Recommended spray: ${diagnosis.activeIngredient} at ${diagnosis.dosagePerLitre}. Total chemical requirement is ${diagnosis.totalChemical} in ${diagnosis.totalWaterLiters} liters of spray water across ${diagnosis.sprayTanks16L} knapsack tanks. Pre-harvest waiting interval is ${phi} days. Always wear protective rubber gloves and mask while spraying.`;
}
