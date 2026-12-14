import { useMemo } from "react";
import type { SoilTest, Field, Crop, Farm } from "../api";
import type { FarmerProfile } from "../auth/types";
import { soilLevelLabel, soilPhLabel } from "./soilStatusLabels";

export interface SoilHealthIndicators {
  latestTest: SoilTest | null;
  phVal: number;
  nVal: number;
  pVal: number;
  kVal: number;
  score: number;
  scoreStatus: "poor" | "fair" | "good" | "excellent" | null;
  nRating: string;
  pRating: string;
  kRating: string;
  phRating: string;
  ocRating: string;
  conditionSummary: string;
  currentFarm: Farm | undefined;
  acreage: number;
  activeCrop: Crop | undefined;
  activeCropName: string;
}

/**
 * Reads the canonical soil analysis that the API attaches to every soil test.
 * No scoring or rating is computed here, so the Soil page cannot drift from
 * the dashboard or the fertilizer guide.
 */
export function useSoilHealthEvaluation(
  tests: SoilTest[],
  fields: Field[],
  crops: Crop[],
  activeFarmId: string,
  farms: Farm[],
  farmer: FarmerProfile,
  isHindi: boolean
): SoilHealthIndicators {
  return useMemo(() => {
    const farmFields = activeFarmId ? fields.filter((f) => f.farmId === activeFarmId) : fields;
    const farmFieldIds = new Set(farmFields.map((f) => f.id));
    const farmTests = activeFarmId
      ? tests.filter((t) => t.farmId === activeFarmId || farmFieldIds.has(t.fieldId))
      : tests;
    const latestTest = farmTests.length > 0 ? farmTests[0] : null;

    const analysis = latestTest?.analysis ?? null;

    const phVal = latestTest?.ph ?? 7.0;
    const nVal = latestTest?.n ?? 200;
    const pVal = latestTest?.p ?? 20;
    const kVal = latestTest?.k ?? 200;

    const nRating = soilLevelLabel(analysis?.parameters.nitrogen.status, isHindi);
    const pRating = soilLevelLabel(analysis?.parameters.phosphorus.status, isHindi);
    const kRating = soilLevelLabel(analysis?.parameters.potassium.status, isHindi);
    const ocRating = soilLevelLabel(analysis?.parameters.organicCarbon.status, isHindi);
    const phRating = soilPhLabel(analysis?.parameters.ph.status, isHindi);

    const score = analysis?.score ?? 0;
    const scoreStatus = analysis?.status ?? null;

    const conditionSummary = isHindi
      ? `मृदा स्वास्थ्य स्कोर ${score}/100 है। pH ${phVal} (${phRating}) व नाइट्रोजन ${nVal} kg/ha (${nRating}) दर्ज है।`
      : `Soil health score is ${score}/100. pH is ${phVal} (${phRating}) with available Nitrogen at ${nVal} kg/ha (${nRating}).`;

    const currentFarm = activeFarmId ? farms.find((f) => f.id === activeFarmId) : farms[0];
    const acreage = currentFarm?.totalAreaAcres || farmer.landAreaAcres || 1;
    const farmCrops = activeFarmId
      ? crops.filter((c) => c.farmId === activeFarmId || farmFieldIds.has(c.fieldId))
      : crops;
    const activeCrop = farmCrops[0];
    const activeCropName = activeCrop?.name
      ? `${activeCrop.name} (${activeCrop.stage || (isHindi ? "सक्रिय चरण" : "Active Stage")})`
      : farmer.primaryCrop
        ? `${farmer.primaryCrop}`
        : isHindi
          ? "फसल आधारित"
          : "Farm Crop";

    return {
      latestTest,
      phVal,
      nVal,
      pVal,
      kVal,
      score,
      scoreStatus,
      nRating,
      pRating,
      kRating,
      phRating,
      ocRating,
      conditionSummary,
      currentFarm,
      acreage,
      activeCrop,
      activeCropName,
    };
  }, [tests, fields, crops, activeFarmId, farms, farmer, isHindi]);
}
