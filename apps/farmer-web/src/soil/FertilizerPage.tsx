import { useState, useEffect, useMemo, type CSSProperties } from "react";
import {
  FlaskConical,
  Sprout,
  Wheat,
  Clock,
  Bell,
  CheckCircle,
  FileText,
  Target,
  Calendar,
  AlertTriangle,
  ArrowRight,
} from "lucide-react";
import { api, type FertilizerPrescriptionResult, type Crop, type SoilTest, type Farm, type Field } from "../api";
import { useLanguage } from "../i18n";
import type { FarmerProfile } from "../auth/types";
import { PageHeader, SegmentedControl, FarmTabBar, MetricCard } from "../components/CommonUI";
import { formatLocationParts, localizeText } from "../utils/format";
import { useDebounce } from "../utils/useDebounce";

import {
  DEFAULT_CROPS,
  detectCropKey,
  computeCommercialBagMetrics,
  buildChemicalDoses,
  buildOrganicDoses,
  buildDefaultSchedule,
} from "./fertilizerFormulas";

export interface FertilizerPageProps {
  farmer: FarmerProfile;
  farm?: Farm;
  farms?: Farm[];
  fields?: Field[];
  selectedFarmId?: string;
  onSelectFarm?: (farmId: string) => void;
  crops: Crop[];
  soilTests: SoilTest[];
  t: ReturnType<typeof useLanguage>["t"];
  onToast: (msg: string) => void;
  onNavigate?: (page: string) => void;
}

const STEPPER_BTN_STYLE: CSSProperties = {
  border: "none",
  background: "#ffffff",
  width: "36px",
  height: "36px",
  minWidth: "36px",
  minHeight: "36px",
  borderRadius: "8px",
  fontSize: "16px",
  fontWeight: 600,
  cursor: "pointer",
  color: "#0f172a",
  boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
};

const BANNER_BADGE_STYLE: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: "5px",
  background: "rgba(255,255,255,0.15)",
  padding: "4px 10px",
  borderRadius: "8px",
  fontSize: "12px",
  color: "#ffffff",
};

export default function FertilizerPage({
  farmer,
  farm,
  farms = [],
  fields = [],
  selectedFarmId,
  onSelectFarm,
  crops,
  soilTests,
  t,
  onToast,
  onNavigate,
}: FertilizerPageProps) {
  const { language } = useLanguage();
  const isHindi = language === "hi";
  const acresLabel = t.acresUnit || "Acres";
  const acreUnit = t.acresUnit || "Acre";

  const [tab, setTab] = useState<"chemical" | "organic">("chemical");

  const activeFarm =
    (selectedFarmId ? farms.find((f) => f.id === selectedFarmId) : undefined) || farm || farms[0];
  const activeFarmId = activeFarm?.id || selectedFarmId || "";
  const activeDistrict = activeFarm?.district || farmer.district;
  const activeState = activeFarm?.state || farmer.state;

  const farmFieldIds = useMemo(
    () => new Set(fields.filter((f) => f.farmId === activeFarmId).map((f) => f.id)),
    [fields, activeFarmId]
  );

  const farmCrops = useMemo(
    () => (activeFarmId ? crops.filter((c) => c.farmId === activeFarmId || farmFieldIds.has(c.fieldId)) : crops),
    [crops, activeFarmId, farmFieldIds]
  );

  const farmSoilTests = useMemo(
    () => (activeFarmId ? soilTests.filter((s) => s.farmId === activeFarmId || farmFieldIds.has(s.fieldId)) : soilTests),
    [soilTests, activeFarmId, farmFieldIds]
  );

  const initialCropKey = useMemo(
    () => detectCropKey(farmCrops[0]?.name || farmer.primaryCrop),
    [farmer.primaryCrop, farmCrops]
  );
  const [selectedCrop, setSelectedCrop] = useState<string>(initialCropKey);
  const [acreage, setAcreage] = useState<number>(
    activeFarm?.totalAreaAcres && activeFarm.totalAreaAcres > 0
      ? activeFarm.totalAreaAcres
      : farmer.landAreaAcres && farmer.landAreaAcres > 0
        ? farmer.landAreaAcres
        : 1.0
  );
  const debouncedAcreage = useDebounce(acreage, 300);

  useEffect(() => {
    if (activeFarm?.totalAreaAcres && activeFarm.totalAreaAcres > 0) {
      setAcreage(activeFarm.totalAreaAcres);
    }
  }, [activeFarm?.id, activeFarm?.totalAreaAcres]);

  const latestSoil = farmSoilTests[0];
  const [prescription, setPrescription] = useState<FertilizerPrescriptionResult | null>(null);
  const [reminderScheduled, setReminderScheduled] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const soilPayload = latestSoil
      ? {
          ph: latestSoil.ph,
          n: latestSoil.n,
          p: latestSoil.p,
          k: latestSoil.k,
          organicCarbon: latestSoil.organicCarbon,
          ec: latestSoil.ec,
          moisture: latestSoil.moisture,
        }
      : undefined;

    api.soil
      .fertilizerPrescription({ crop: selectedCrop, acreage: debouncedAcreage, soilTest: soilPayload })
      .then((res) => {
        if (!cancelled && res.ok && res.prescription) setPrescription(res.prescription);
      })
      .catch((err) => {
        console.warn("Failed to fetch server fertilizer prescription, falling back to local formula:", err);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedCrop, debouncedAcreage, latestSoil]);

  const metrics = computeCommercialBagMetrics(prescription, latestSoil, acreage, selectedCrop);
  const {
    isLowNitrogen,
    safeAcres,
    ureaPerAcre,
    totalUreaKg,
    totalUreaBags,
    totalDapKg,
    totalDapBags,
    totalMopKg,
    totalMopBags,
    totalZincKg,
    totalSulfurKg,
  } = metrics;

  const chemicalDoses = buildChemicalDoses(metrics, prescription, isHindi, acreUnit);
  const organicDoses = buildOrganicDoses(safeAcres, isHindi, acreUnit);
  const schedule = prescription?.applicationSchedule || buildDefaultSchedule(metrics, isHindi);
  const cropMeta = DEFAULT_CROPS.find((c) => c.key === selectedCrop);

  const tabOptions = [
    { id: "chemical", label: isHindi ? "रासायनिक" : "Chemical", icon: <FlaskConical size={14} /> },
    { id: "organic", label: isHindi ? "जैविक" : "Organic", icon: <Sprout size={14} /> },
  ];

  const bagSuffix = <small style={{ fontSize: "13px", fontWeight: 600 }}>{isHindi ? "बोरी" : "Bags"}</small>;
  const unitSuffix = (unit: string) => <small style={{ fontSize: "13px", fontWeight: 600 }}>{unit}</small>;

  const summaryCards =
    tab === "chemical"
      ? [
          {
            variant: "emerald" as const,
            icon: <FlaskConical size={20} />,
            label: isHindi ? "यूरिया (UREA 46% N)" : "Urea (46% N)",
            value: <>{totalUreaBags} {bagSuffix}</>,
            subtext: `${totalUreaKg} kg ${isHindi ? "कुल" : "total"} (${prescription?.commercialBags.urea.perAcreKg ?? ureaPerAcre} kg/ac)`,
          },
          {
            variant: "mint" as const,
            icon: <Sprout size={20} />,
            label: isHindi ? "डीएपी (DAP 18:46)" : "DAP (18:46)",
            value: <>{totalDapBags} {bagSuffix}</>,
            subtext: `${totalDapKg} kg ${isHindi ? "कुल" : "total"} (50 kg/ac)`,
          },
          {
            variant: "amber" as const,
            icon: <Clock size={20} />,
            label: isHindi ? "पोटाश (MOP 60% K)" : "Potash (MOP)",
            value: <>{totalMopBags} {bagSuffix}</>,
            subtext: `${totalMopKg} kg ${isHindi ? "कुल" : "total"} (30 kg/ac)`,
          },
          {
            variant: "blue" as const,
            icon: <Target size={20} />,
            label: isHindi ? "सूक्ष्म पोषक तत्व" : "Micronutrients",
            value: totalZincKg > 0 ? `${totalZincKg} kg` : totalSulfurKg > 0 ? `${totalSulfurKg} kg` : isHindi ? "संतुलित" : "Balanced",
            subtext:
              totalZincKg > 0
                ? isHindi
                  ? "जिंक सल्फेट 21% (संस्तुत)"
                  : "Zinc Sulphate 21%"
                : isHindi
                  ? "संतुलित सूक्ष्म पोषक तत्व"
                  : "Balanced",
          },
        ]
      : [
          {
            variant: "emerald" as const,
            icon: <Sprout size={20} />,
            label: isHindi ? "वर्मीकम्पोस्ट (केंचुआ खाद)" : "Vermicompost",
            value: <>{Math.round(500 * safeAcres).toLocaleString()} {unitSuffix("kg")}</>,
            subtext: `500 kg / ${acreUnit}`,
          },
          {
            variant: "mint" as const,
            icon: <Sprout size={20} />,
            label: isHindi ? "नीम खली" : "Neem cake",
            value: <>{Math.round(100 * safeAcres)} {unitSuffix("kg")}</>,
            subtext: `100 kg / ${acreUnit}`,
          },
          {
            variant: "blue" as const,
            icon: <Clock size={20} />,
            label: isHindi ? "जीवामृत (JEEVAMRUT)" : "JEEVAMRUT BIO-CULTURE",
            value: <>{Math.round(200 * safeAcres)} {unitSuffix("L")}</>,
            subtext: `200 L / ${acreUnit}`,
          },
          {
            variant: "amber" as const,
            icon: <Target size={20} />,
            label: isHindi ? "रॉक फास्फेट / PROM" : "ROCK PHOSPHATE / PROM",
            value: <>{Math.round(40 * safeAcres)} {unitSuffix("kg")}</>,
            subtext: `40 kg / ${acreUnit}`,
          },
        ];

  const handleSetReminder = () => {
    setReminderScheduled(true);
    onToast(
      isHindi
        ? "खाद अलर्ट सेट किया गया! अगली सिंचाई से पूर्व स्वचालित सूचना प्राप्त होगी।"
        : "Fertilizer reminder scheduled! You will receive notification before next irrigation."
    );
  };

  const calibrationHeadline =
    tab === "organic"
      ? isHindi
        ? `${safeAcres} एकड़ भूमि के लिए पूर्ण जैविक पोषण पैकेज (शून्य रासायनिक उर्वरक)`
        : `100% Organic Nutrient Plan for ${safeAcres} Acres (Zero Chemical Inputs)`
      : latestSoil
        ? isHindi
          ? `आपकी ${safeAcres} एकड़ भूमि व मृदा जांच (pH ${latestSoil.ph ?? "N/A"}, N ${latestSoil.n ? latestSoil.n + " kg/ha" : "N/A"}) अनुसार कैलिब्रेटेड`
          : `Customized for your ${safeAcres} Acres & Soil Test (pH ${latestSoil.ph ?? "N/A"}, N ${latestSoil.n ? latestSoil.n + " kg/ha" : "N/A"})`
        : isHindi
          ? `इस फार्म के लिए कोई मृदा डेटा नहीं — ${safeAcres} एकड़ भूमि हेतु मानक उर्वरक पैकेज`
          : `No data for this farm — Standard fertilizer package for ${safeAcres} Acres (Soil Test Pending)`;

  const calibrationSubtext = isLowNitrogen
    ? isHindi
      ? "मृदा जांच के अनुसार नाइट्रोजन निम्न स्तर पर है: यूरिया खुराक में +25% समायोजन लागू।"
      : "Your soil test shows low nitrogen. So add 25% more urea than usual."
    : latestSoil
      ? isHindi
        ? "संतुलित पोषक तत्व अनुपात 4:2:1 (N:P:K) का पालन करें।"
        : "Give N, P and K in the right balance — 4:2:1."
      : isHindi
        ? "सटीक सूक्ष्म पोषक तत्व खुराक हेतु मृदा स्वास्थ्य कार्ड स्कैन करें।"
        : "Scan your soil card for the right amount.";

  return (
    <div className="ref-fertilizer-page universal-page-layout">
      <PageHeader
        title={t.fertilizerRecommendation || (isHindi ? "उर्वरक गाइड" : "Fertilizer Guide")}
        subtitle={`${cropMeta?.nameEn || selectedCrop} · ${activeDistrict ? `${activeDistrict}, ` : ""}${activeState || (isHindi ? "भारत" : "India")} · ${safeAcres} ${acresLabel}`}
        icon={<FlaskConical size={22} />}
        
        action={<SegmentedControl activeId={tab} onChange={(v) => setTab(v as "chemical" | "organic")} options={tabOptions} />}
      />

      {farms.length > 1 && (
        <FarmTabBar
          farms={farms}
          selectedFarmId={activeFarm?.id}
          onSelectFarm={(id) => {
            onSelectFarm?.(id);
            const targetFarm = farms.find((f) => f.id === id);
            if (targetFarm?.totalAreaAcres) setAcreage(targetFarm.totalAreaAcres);
          }}
          isHindi={isHindi}
        />
      )}

      <div className="d-flex d-md-none justify-content-between align-items-center" style={{ gap: "8px" }}>
        <SegmentedControl activeId={tab} onChange={(v) => setTab(v as "chemical" | "organic")} options={tabOptions} />
      </div>

      <section className="farm-banner-modern">
        <div className="farm-banner-meta">
          <span style={{ fontSize: "13px", color: "#6ee7b7" }}>{isHindi ? "खाद की मात्रा" : "How much fertilizer"}</span>
          <h2>
            {cropMeta?.[isHindi ? "nameHi" : "nameEn"] || selectedCrop} {isHindi ? "उर्वरक परामर्श" : "Fertilizer Plan"}
          </h2>
          <p>
            {formatLocationParts([activeFarm?.village, activeDistrict, activeState]) || (isHindi ? "खेत विवरण" : "Farm Holding")} ·{" "}
            {safeAcres} {acresLabel}
          </p>
          <div style={{ marginTop: "12px", display: "flex", gap: "10px", flexWrap: "wrap" }}>
            <span style={BANNER_BADGE_STYLE}>
              <Wheat size={13} /> {localizeText(activeFarm?.name, language) || (isHindi ? "मेरा फार्म" : "My Farm")}
            </span>
            <span style={BANNER_BADGE_STYLE}>
              <FlaskConical size={13} />{" "}
              {isLowNitrogen ? (isHindi ? "नाइट्रोजन न्यून (+25% यूरिया)" : "Low nitrogen: more urea") : isHindi ? "संतुलित NPK RDF" : "Balanced NPK"}
            </span>
            <span style={BANNER_BADGE_STYLE}>
              <Clock size={13} /> {isHindi ? "3-चरणीय विभाजन (3 Splits)" : "Give in 3 parts"}
            </span>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "16px", flexWrap: "wrap" }}>
          <div className="farm-banner-stat-box">
            <div>
              {tab === "chemical" ? (
                <>
                  <small style={{ display: "block", color: "#a7f3d0", fontSize: "11px", fontWeight: 600 }}>
                    {isHindi ? "कुल व्यावसायिक बोरियां" : "Total bags"}
                  </small>
                  <div className="farm-banner-big-num">
                    {totalUreaBags + totalDapBags + totalMopBags}
                    <small> {isHindi ? "बोरी" : "Bags"}</small>
                  </div>
                </>
              ) : (
                <>
                  <small style={{ display: "block", color: "#a7f3d0", fontSize: "11px", fontWeight: 600 }}>
                    {isHindi ? "जैविक खाद मात्रा" : "Organic fertilizer"}
                  </small>
                  <div className="farm-banner-big-num">
                    {Math.round(500 * safeAcres).toLocaleString()}
                    <small> kg</small>
                  </div>
                </>
              )}
            </div>
          </div>

          <button type="button" className="btn-sm hero-banner-btn-white" onClick={handleSetReminder}>
            {reminderScheduled ? <CheckCircle size={15} /> : <Bell size={15} />}
            <span>{reminderScheduled ? (isHindi ? "अलर्ट सक्रिय" : "Reminder Set") : isHindi ? "खाद अलर्ट सेट करें" : "Set Fertilizer Alert"}</span>
          </button>
        </div>
      </section>

      <div className="universal-metric-grid">
        {summaryCards.map((card, i) => (
          <MetricCard key={i} variant={card.variant} icon={card.icon} label={card.label} value={card.value} subtext={card.subtext} />
        ))}
      </div>

      <div
        style={{
          background: "#ffffff",
          borderRadius: "16px",
          border: "1px solid #e2e8f0",
          padding: "14px 18px",
          boxShadow: "0 2px 8px rgba(0,0,0,0.04)",
          display: "flex",
          flexDirection: "column",
          gap: "12px",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
          <span style={{ fontSize: "12.5px", fontWeight: 600, color: "#475569", display: "flex", alignItems: "center", gap: "5px" }}>
            <Wheat size={14} />
            <span>{isHindi ? "फसल चुनें" : "Select Crop"}</span>
          </span>

          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <span style={{ fontSize: "12px", fontWeight: 600, color: "#64748b" }}>{isHindi ? "खेत का क्षेत्रफल:" : "Farm Acreage:"}</span>
            <div style={{ display: "inline-flex", alignItems: "center", background: "#f8fafc", border: "1px solid #cbd5e1", borderRadius: "10px", padding: "2px" }}>
              <button
                type="button"
                onClick={() => setAcreage((prev) => Math.max(0.5, Number((prev - 0.5).toFixed(1))))}
                style={STEPPER_BTN_STYLE}
              >
                −
              </button>
              <input
                type="number"
                className="acreage-stepper-input"
                step="0.5"
                min="0.1"
                max="500"
                value={acreage}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  if (!isNaN(val) && val > 0) setAcreage(val);
                }}
                style={{ width: "66px", textAlign: "center", border: "none", background: "transparent", fontWeight: 600, fontSize: "14px", color: "#0f172a" }}
              />
              <button
                type="button"
                onClick={() => setAcreage((prev) => Number((prev + 0.5).toFixed(1)))}
                style={STEPPER_BTN_STYLE}
              >
                +
              </button>
            </div>
            <span style={{ fontSize: "12px", fontWeight: 600, color: "#166534" }}>{acresLabel}</span>
          </div>
        </div>

        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", maxWidth: "100%", paddingBottom: "2px" }}>
          {DEFAULT_CROPS.map((c) => {
            const isSelected = selectedCrop === c.key;
            return (
              <button
                key={c.key}
                type="button"
                onClick={() => setSelectedCrop(c.key)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "6px 14px",
                  borderRadius: "10px",
                  border: isSelected ? "1.5px solid #059669" : "1px solid #e2e8f0",
                  background: isSelected ? "#ecfdf5" : "#ffffff",
                  color: isSelected ? "#065f46" : "#334155",
                  fontWeight: isSelected ? 750 : 600,
                  fontSize: "12.5px",
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  transition: "all 0.15s ease",
                }}
              >
                <Sprout size={14} style={{ color: isSelected ? "#059669" : "#64748b" }} />
                <span>{isHindi ? c.nameHi : c.nameEn}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div
        style={{
          background: isLowNitrogen ? "#fffbeb" : "#f0fdf4",
          border: `1.5px solid ${isLowNitrogen ? "#fde68a" : "#86efac"}`,
          borderRadius: "14px",
          padding: "12px 16px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: "10px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px", flex: 1 }}>
          <FileText size={22} style={{ color: isLowNitrogen ? "#d97706" : "#16a34a" }} />
          <div>
            <strong style={{ fontSize: "13.5px", color: isLowNitrogen ? "#92400e" : "#166534", display: "block" }}>
              {calibrationHeadline}
            </strong>
            <small style={{ color: isLowNitrogen ? "#b45309" : "#15803d", fontSize: "12px" }}>{calibrationSubtext}</small>
          </div>
        </div>

        {onNavigate && (
          <button
            type="button"
            onClick={() => onNavigate("soil")}
            style={{
              padding: "6px 12px",
              borderRadius: "8px",
              border: "1px solid #16a34a",
              background: "#ffffff",
              fontSize: "11.5px",
              fontWeight: 600,
              color: "#166534",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: "4px",
            }}
          >
            <span>{isHindi ? "मृदा कार्ड देखें" : "View Soil Card"}</span>
            <ArrowRight size={13} />
          </button>
        )}
      </div>

      <div className="ref-fertilizer-grid">
        {(tab === "chemical" ? chemicalDoses : organicDoses).map((fert, idx) => (
          <div key={idx} className="ref-fert-item">
            <span className="ref-fert-icon">
              {tab === "chemical" ? <FlaskConical size={24} style={{ color: "#059669" }} /> : <Sprout size={24} style={{ color: "#16a34a" }} />}
            </span>
            <div className="ref-fert-info" style={{ flex: 1 }}>
              <div className="fert-head-row">
                <strong style={{ fontSize: "14px", color: "#0f172a" }}>{fert.name}</strong>
                <span className="ref-fert-tag">{fert.dose}</span>
              </div>
              <div style={{ fontSize: "13px", fontWeight: 600, color: "#059669", margin: "4px 0", display: "flex", alignItems: "center", gap: "5px" }}>
                <Target size={13} />
                <span>{fert.farmTotal}</span>
              </div>
              <p style={{ fontSize: "12.5px", color: "#475569", margin: "4px 0 6px" }}>{fert.purpose}</p>
              <small className="fert-timing" style={{ fontSize: "11.5px", color: "#0d9488", fontWeight: 600, display: "flex", alignItems: "center", gap: "4px" }}>
                <Clock size={12} />
                <span>{fert.timing}</span>
              </small>
            </div>
          </div>
        ))}
      </div>

      <div className="ref-timeline-card">
        <h4 style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span>{isHindi ? "उर्वरक प्रयोग समय-सारणी" : "Application Timeline"}</span>
          <span style={{ fontSize: "11.5px", color: "#059669", fontWeight: 600 }}>
            {prescription?.citation || "Recommended practice"}
          </span>
        </h4>

        <div className="timeline-steps">
          {schedule.map((step, sIdx) => (
            <div key={sIdx} style={{ display: "contents" }}>
              <div className={`timeline-step ${sIdx === 0 ? "active" : ""}`}>
                <span className="step-number">{sIdx + 1}</span>
                <div className="step-body">
                  <strong>{step.stage}</strong>
                  <span style={{ fontSize: "11px", color: "#059669", fontWeight: 600, display: "flex", alignItems: "center", gap: "4px" }}>
                    <Calendar size={12} />
                    <span>{step.daysAfterSowing}</span>
                  </span>
                  <small style={{ color: "#334155", display: "block", marginTop: "2px" }}>{step.fertilizers.join(" · ")}</small>
                  <p style={{ fontSize: "11.5px", color: "#64748b", margin: "4px 0 0", fontStyle: "italic" }}>
                    {isHindi ? step.instructionsHi : step.instructionsEn}
                  </p>
                </div>
              </div>
              {sIdx < schedule.length - 1 && (
                <div className="timeline-arrow">
                  <ArrowRight size={14} />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      <div
        style={{
          background: "#fffbeb",
          border: "1px solid #fef3c7",
          borderRadius: "12px",
          padding: "10px 14px",
          fontSize: "12px",
          color: "#92400e",
          display: "flex",
          alignItems: "center",
          gap: "8px",
        }}
      >
        <AlertTriangle size={16} style={{ color: "#d97706", flexShrink: 0 }} />
        <span>
          {isHindi
            ? "वैधानिक कृषि सलाह: जलभराव या तीव्र दोपहर की धूप में यूरिया का छिड़काव न करें। यूरिया छिड़कते समय खेत में पर्याप्त नमी बनाए रखें।"
            : prescription?.statutoryWarning ||
              "Do not spread urea in a water-filled field or in hot midday sun. Spread it when the soil has some wetness."}
        </span>
      </div>

      <div style={{ marginTop: "8px" }}>
        <button
          className="ref-primary-action-btn"
          onClick={handleSetReminder}
          type="button"
          disabled={reminderScheduled}
          style={{
            width: "100%",
            background: reminderScheduled ? "#059669" : "#1b4d3e",
            cursor: reminderScheduled ? "default" : "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "8px",
            fontSize: "14px",
            fontWeight: 600,
            padding: "12px 20px",
            borderRadius: "12px",
            color: "#ffffff",
            border: "none",
            transition: "all 0.2s ease",
          }}
        >
          {reminderScheduled ? <CheckCircle size={16} /> : <Bell size={16} />}
          <span>
            {reminderScheduled
              ? isHindi
                ? "खाद रिमांडर सक्रिय है"
                : "Fertilizer Reminder Active"
              : isHindi
                ? "खाद रिमांडर सेट करें"
                : "Set Fertilizer Reminder"}
          </span>
        </button>
      </div>
    </div>
  );
}
