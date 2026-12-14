import { useState, useEffect, type FormEvent, type CSSProperties } from "react";
import {
  FlaskConical,
  Camera,
  Plus,
  Wheat,
  Layers,
  Sprout,
  Download,
  Bell,
  CheckCircle,
  Package,
  Droplets,
  Settings,
} from "lucide-react";
import { PageHeader, PanelHeader, Modal, Button, EmptyState, FarmTabBar, MetricCard } from "../components/CommonUI";
import { api, type SoilTest, type Farm, type Field, type Crop, type FertilizerPrescriptionResult } from "../api";
import type { FarmerProfile } from "../auth/types";
import { useLanguage } from "../i18n";
import SoilOcrScanner from "./SoilOcrScanner";
import { useSoilHealthEvaluation } from "./useSoilHealthEvaluation";
import { localizeText } from "../utils/format";
import { useDebounce } from "../utils/useDebounce";

export interface SoilPageProps {
  tests: SoilTest[];
  fields: Field[];
  crops: Crop[];
  farmer: FarmerProfile;
  farms?: Farm[];
  selectedFarmId?: string;
  onSelectFarm?: (farmId: string) => void;
  t: ReturnType<typeof useLanguage>["t"];
  onRefresh: () => Promise<void>;
  onToast: (s: string) => void;
}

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

export function SoilPage({
  tests,
  fields,
  crops,
  farmer,
  farms = [],
  selectedFarmId = "",
  onSelectFarm,
  t,
  onRefresh,
  onToast,
}: SoilPageProps) {
  const { language } = useLanguage();
  const isHindi = language === "hi";
  const [open, setOpen] = useState(false);
  const [ocrOpen, setOcrOpen] = useState(false);
  const [soilFertTab, setSoilFertTab] = useState<"chemical" | "organic">("chemical");
  const [activeFarmId, setActiveFarmId] = useState(selectedFarmId || farms[0]?.id || "");
  const [selectedFieldId, setSelectedFieldId] = useState("");
  const [prescription, setPrescription] = useState<FertilizerPrescriptionResult | null>(null);
  const [ph, setPh] = useState("");
  const [n, setN] = useState("");
  const [p, setP] = useState("");
  const [k, setK] = useState("");

  const modalFields = fields.filter((f) => f.farmId === activeFarmId);
  const acreageForPrescription = (fieldList: Field[], farmId: string) => {
    const field = fieldList.find((f) => f.id === selectedFieldId);
    if (field?.areaAcres) return field.areaAcres;
    return farms.find((f) => f.id === farmId)?.totalAreaAcres || 1;
  };
  useEffect(() => {
    if (modalFields.length === 1) setSelectedFieldId(modalFields[0].id);
    else if (!modalFields.some((f) => f.id === selectedFieldId)) setSelectedFieldId("");
  }, [activeFarmId, fields]);

  const debouncedSoilParams = useDebounce(`${selectedFieldId}|${ph}|${n}|${p}|${k}|${acreageForPrescription(fields, activeFarmId)}`, 300);

  useEffect(() => {
    if (!open) return;
    const [dFieldId, dPh, dN, dP, dK, dAcres] = debouncedSoilParams.split("|");
    if (!dFieldId || (!dPh && !dN && !dP && !dK)) return;
    void api.soil
      .fertilizerPrescription({
        fieldId: dFieldId,
        acreage: Number(dAcres) || 1,
        soilTest: {
          ph: dPh ? Number(dPh) : undefined,
          n: dN ? Number(dN) : undefined,
          p: dP ? Number(dP) : undefined,
          k: dK ? Number(dK) : undefined,
        },
      })
      .then((result) => setPrescription(result.prescription || null))
      .catch(() => setPrescription(null));
  }, [open, debouncedSoilParams]);

  useEffect(() => {
    if (selectedFarmId) setActiveFarmId(selectedFarmId);
    else if (farms[0]?.id) setActiveFarmId(farms[0].id);
  }, [selectedFarmId, farms]);

  const create = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedFieldId) {
      onToast(isHindi ? "कृपया भूखंड (Parcel) चुनें।" : "Please select a parcel.");
      return;
    }
    if (!ph && !n && !p && !k) {
      onToast(isHindi ? "कम से कम एक मृदा मान दर्ज करें।" : "Enter at least one soil value.");
      return;
    }
    try {
      await api.soil.create({
        fieldId: selectedFieldId,
        ph: ph ? Number(ph) : undefined,
        n: n ? Number(n) : undefined,
        p: p ? Number(p) : undefined,
        k: k ? Number(k) : undefined,
        source: "web",
      });
      setOpen(false);
      setPh("");
      setN("");
      setP("");
      setK("");
      onToast(isHindi ? "मृदा परीक्षण सुरक्षित किया गया।" : "Soil test saved.");
      await onRefresh();
    } catch (error) {
      onToast(error instanceof Error ? error.message : "Unable to save soil test.");
    }
  };

  const {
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
    activeCropName,
  } = useSoilHealthEvaluation(tests, fields, crops, activeFarmId, farms, farmer, isHindi);

  const isLowOc = ocRating.includes("Low") || ocRating.includes("कम");
  // Show a number only when the test actually stored one; the analysis says "Unknown" otherwise.
  const ocValue = latestTest?.analysis?.parameters.organicCarbon.value ?? null;
  const ocText = ocValue === null ? ocRating : `${ocRating} (${ocValue}%)`;
  const npkRows = [
    { label: isHindi ? "नाइट्रोजन (N)" : "Nitrogen (N)", valueText: `${nRating} (${nVal} kg/ha)`, fillClass: "n-fill", pct: Math.min(100, (nVal / 350) * 100) },
    { label: isHindi ? "फास्फोरस (P)" : "Phosphorus (P)", valueText: `${pRating} (${pVal} kg/ha)`, fillClass: "p-fill", pct: Math.min(100, (pVal / 35) * 100) },
    { label: isHindi ? "पोटेशियम (K)" : "Potassium (K)", valueText: `${kRating} (${kVal} kg/ha)`, fillClass: "k-fill", pct: Math.min(100, (kVal / 350) * 100) },
    { label: isHindi ? "पीएच स्तर (pH Level)" : "pH Level", valueText: `${phVal} (${phRating})`, fillClass: "ph-fill", pct: Math.min(100, (phVal / 14) * 100) },
    {
      label: isHindi ? "जैविक कार्बन (Organic Carbon)" : "Organic Carbon",
      valueText: ocText,
      fillClass: "",
      pct: ocValue === null ? 0 : Math.min(100, (ocValue / 1.5) * 100),
      color: isLowOc ? "#d97706" : "#16a34a",
      barBg: isLowOc ? "#f59e0b" : "#16a34a",
    },
  ];

  const serverChemicalItems = prescription
    ? [
        {
          icon: <FlaskConical size={20} style={{ color: "#059669" }} />,
          title: isHindi ? "यूरिया (46% N)" : "Urea (46% N)",
          desc: `${Math.round(prescription.commercialBags.urea.totalKg)} kg · ${prescription.commercialBags.urea.totalBags} ${isHindi ? "बैग" : "bags"}`,
          tag: prescription.commercialBags.urea.timing,
        },
        {
          icon: <Package size={20} style={{ color: "#0284c7" }} />,
          title: isHindi ? "डीएपी (18-46-0)" : "DAP (18-46-0)",
          desc: `${Math.round(prescription.commercialBags.dap.totalKg)} kg · ${prescription.commercialBags.dap.totalBags} ${isHindi ? "बैग" : "bags"}`,
          tag: prescription.commercialBags.dap.timing,
        },
        {
          icon: <Sprout size={20} style={{ color: "#d97706" }} />,
          title: isHindi ? "एमओपी (60% K2O)" : "MOP (60% K2O)",
          desc: `${Math.round(prescription.commercialBags.mop.totalKg)} kg · ${prescription.commercialBags.mop.totalBags} ${isHindi ? "बैग" : "bags"}`,
          tag: prescription.commercialBags.mop.timing,
        },
        ...(prescription.commercialBags.zincSulphate
          ? [{
              icon: <Settings size={20} style={{ color: "#64748b" }} />,
              title: isHindi ? "जिंक सल्फेट (21%)" : "Zinc Sulphate (21%)",
              desc: `${Math.round(prescription.commercialBags.zincSulphate.totalKg)} kg`,
              tag: prescription.commercialBags.zincSulphate.timing,
            }]
          : []),
      ]
    : [];
  const fertItems =
    soilFertTab === "chemical"
      ? serverChemicalItems
      : [
          {
            icon: <Layers size={20} style={{ color: "#78350f" }} />,
            title: "Vermicompost (केंचुआ खाद)",
            desc: `${Math.round(500 * acreage)} kg total · ${isHindi ? "मृदा जैविक स्वास्थ्य व नमी सुधार" : "Improves soil microbial health & humus"}`,
            tag: "Organic",
          },
          {
            icon: <Sprout size={20} style={{ color: "#059669" }} />,
            title: "Neem Cake (नीम खली)",
            desc: `${Math.round(100 * acreage)} kg total · ${isHindi ? "दीमक व नेमाटोड नियंत्रण, नाइट्रोजन धीमा निक्षालन" : "Nematode control & slow-release nitrogen"}`,
            tag: "Bio-protection",
          },
          {
            icon: <Droplets size={20} style={{ color: "#0284c7" }} />,
            title: "Jeevamrut (जीवामृत)",
            desc: `${Math.round(200 * acreage)} Litres · ${isHindi ? "मित्र जीवाणुओं की वृद्धि हेतु हर 15 दिन में" : "Multiplies beneficial soil microbes"}`,
            tag: "Liquid Bio",
          },
          {
            icon: <Layers size={20} style={{ color: "#64748b" }} />,
            title: "Rock Phosphate / Bone Meal",
            desc: `${Math.round(40 * acreage)} kg total · ${isHindi ? "प्राकृतिक जैविक फास्फोरस आपूर्ति" : "Natural slow-release phosphorus"}`,
            tag: "Organic P",
          },
        ];

  return (
    <div className="ref-soil-page universal-page-layout">
      <PageHeader
        title={t.soil || "Soil Health"}
        subtitle="Soil test and fertilizer advice"
        icon={<FlaskConical size={22} />}
        
        action={
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <Button variant="primary" size="sm" onClick={() => setOcrOpen(true)} icon={<Camera size={14} />}>
              {t.scanCard || "Scan Soil Card Photo"}
            </Button>
            <Button variant="outline" size="sm" onClick={() => setOpen(true)} icon={<Plus size={14} />}>
              {t.addSoilTest || "Add Soil Test"}
            </Button>
          </div>
        }
      />

      {farms.length > 1 && (
        <FarmTabBar
          farms={farms}
          selectedFarmId={activeFarmId}
          onSelectFarm={(id) => {
            setActiveFarmId(id);
            onSelectFarm?.(id);
          }}
          isHindi={isHindi}
        />
      )}

      {!latestTest ? (
        <EmptyState
          icon={<FlaskConical size={40} />}
          title={
            activeFarmId
              ? isHindi
                ? "इस फार्म के लिए कोई डेटा नहीं है"
                : "No data for this farm"
              : isHindi
                ? "कोई मृदा स्वास्थ्य रिपोर्ट दर्ज नहीं है"
                : "No Soil Health Test on File"
          }
          message={
            isHindi
              ? "संतुलित यूरिया, डीएपी और सूक्ष्म पोषक तत्वों की सटीक गणना के लिए अपना सरकारी मृदा स्वास्थ्य कार्ड (SHC) स्कैन करें या लैब मान दर्ज करें।"
              : "Upload your Soil Health Card or enter laboratory test values to get fertilizer advice for your land."
          }
          action={
            <div style={{ display: "flex", gap: "8px", justifyContent: "center", flexWrap: "wrap" }}>
              <Button variant="primary" onClick={() => setOcrOpen(true)} icon={<Camera size={14} />}>
                {t.scanCard || "Scan Soil Health Card (OCR)"}
              </Button>
              <Button variant="secondary" onClick={() => setOpen(true)} icon={<Plus size={14} />}>
                {t.addSoilTest || "Manual Entry"}
              </Button>
            </div>
          }
        />
      ) : (
        <>
          <section className="farm-banner-modern">
            <div className="farm-banner-meta">
              <span style={{ fontSize: "13px", color: "#6ee7b7" }}>{isHindi ? "मिट्टी की जांच" : "Soil test"}</span>
              <h2>
                {scoreStatus === "excellent"
                  ? isHindi
                    ? "उत्कृष्ट मृदा उर्वरता"
                    : "Optimal Soil Fertility"
                  : scoreStatus === "good"
                    ? isHindi
                      ? "संतुलित मृदा स्वास्थ्य"
                      : "Good Soil Condition"
                    : isHindi
                      ? "मृदा सुधार आवश्यक"
                      : "Soil Amendment Prescribed"}
              </h2>
              <p>{conditionSummary}</p>
              <div style={{ marginTop: "12px", display: "flex", gap: "10px", flexWrap: "wrap" }}>
                <span style={{ ...BANNER_BADGE_STYLE, borderRadius: "9999px" }}>
                  <Wheat size={13} /> {localizeText(currentFarm?.name, language) || (isHindi ? "मेरा फार्म" : "My Farm")}
                </span>
                <span style={BANNER_BADGE_STYLE}>
                  <Layers size={13} /> {acreage} {t.acresUnit || "Acres"}
                </span>
                <span style={BANNER_BADGE_STYLE}>
                  <Sprout size={13} /> {activeCropName}
                </span>
                <span style={BANNER_BADGE_STYLE}>
                  <FlaskConical size={13} /> pH {phVal} · {phRating}
                </span>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "16px", flexWrap: "wrap" }}>
              <div className="farm-banner-stat-box">
                <div>
                  <small style={{ display: "block", color: "#a7f3d0", fontSize: "11px", fontWeight: 600 }}>
                    {isHindi ? "स्वास्थ्य स्कोर" : "Health score"}
                  </small>
                  <div className="farm-banner-big-num">
                    {score}
                    <small>/100</small>
                  </div>
                </div>
              </div>

            </div>
          </section>

          <section className="panel ref-npk-panel">
            <PanelHeader title={isHindi ? "एनपीके एवं मृदा सूचकांक" : "NPK & Soil Indicators"} />
            <div className="ref-npk-stack">
              {npkRows.map((row, idx) => (
                <div key={idx} className="ref-npk-row">
                  <div className="ref-npk-meta">
                    <span>{row.label}</span>
                    <strong style={row.color ? { color: row.color } : undefined}>{row.valueText}</strong>
                  </div>
                  <div className="ref-npk-bar">
                    <div
                      className={`ref-npk-fill ${row.fillClass}`}
                      style={{ width: `${row.pct}%`, ...(row.barBg ? { background: row.barBg } : {}) }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div style={{ display: "flex", gap: "10px", marginTop: "16px", flexWrap: "wrap" }}>
              <button
                className="secondary-button"
                onClick={() => {
                  const report = {
                    farm: currentFarm?.name || "",
                    testedAt: latestTest.testedAt || "",
                    values: { ph: phVal, n: nVal, p: pVal, k: kVal },
                    score,
                    conditionSummary,
                    prescription,
                  };
                  const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
                  const url = URL.createObjectURL(blob);
                  const link = document.createElement("a");
                  link.href = url;
                  link.download = "soil-health-report.json";
                  link.click();
                  URL.revokeObjectURL(url);
                }}
                type="button"
                style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
              >
                <Download size={14} />
                <span>{isHindi ? "रिपोर्ट डाउनलोड करें" : "Download report"}</span>
              </button>
            </div>
          </section>
        </>
      )}

      <section className="panel ref-fertilizer-panel">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px", flexWrap: "wrap", gap: "8px" }}>
          <div>
            <h3 style={{ margin: 0, fontSize: "15px" }}>{isHindi ? "संतुलित खाद गाइड" : "Fertilizer Guide"}</h3>
            <small style={{ color: "#6b7280" }}>
              {activeCropName} · {acreage} {t.acresUnit || "Acres"}
            </small>
          </div>
          <div className="ref-tabs-segmented">
            {(["chemical", "organic"] as const).map((tabId) => (
              <button
                key={tabId}
                className={`ref-tab-btn ${soilFertTab === tabId ? "active" : ""}`}
                onClick={() => setSoilFertTab(tabId)}
                type="button"
              >
                {tabId === "chemical" ? (isHindi ? "रासायनिक" : "Chemical") : isHindi ? "जैविक" : "Organic"}
              </button>
            ))}
          </div>
        </div>

        <div className="ref-fertilizer-grid">
          {fertItems.map((item, idx) => (
            <div key={idx} className="ref-fert-item">
              <span className="ref-fert-icon">{item.icon}</span>
              <div className="ref-fert-info">
                <strong>{item.title}</strong>
                <p>{item.desc}</p>
              </div>
              <span className="ref-fert-tag">{item.tag}</span>
            </div>
          ))}
        </div>

        <div style={{ marginTop: "16px", padding: "12px", background: "#f9fafb", borderRadius: "14px", border: "1px solid #e5e7eb" }}>
          <small style={{ fontWeight: 600, color: "#6b7280", fontSize: "10.5px" }}>
            {isHindi ? "प्रयोग समय-सारणी" : "Application Timeline"}
          </small>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: "8px", gap: "6px" }}>
            <span style={{ fontSize: "11px", fontWeight: 600, background: "#dcfce7", color: "#15803d", padding: "4px 8px", borderRadius: "8px", display: "inline-flex", alignItems: "center", gap: "4px" }}>
              <CheckCircle size={11} />
              <span>{isHindi ? "इस सप्ताह" : "This Week"}</span>
            </span>
            <span style={{ color: "#9ca3af" }}>→</span>
            <span style={{ fontSize: "11px", fontWeight: 600, background: "#e0f2fe", color: "#0369a1", padding: "4px 8px", borderRadius: "8px" }}>
              {isHindi ? "अगले 2 सप्ताह" : "Next 2 Weeks"}
            </span>
            <span style={{ color: "#9ca3af" }}>→</span>
            <span style={{ fontSize: "11px", fontWeight: 600, background: "#f3f4f6", color: "#4b5563", padding: "4px 8px", borderRadius: "8px" }}>
              {isHindi ? "पुष्पण अवस्था" : "Flowering Stage"}
            </span>
          </div>
        </div>

        <button
          className="ref-primary-action-btn"
          onClick={() =>
            onToast(
              isHindi
                ? "रिमांडर समर्थित नहीं है। खाद योजना नीचे दिए समय पर लागू करें।"
                : "Reminders are not supported yet. Apply the plan on the schedule above."
            )
          }
          type="button"
          style={{ marginTop: "14px", background: "#1b4d3e", color: "#ffffff", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: "6px" }}
        >
          <Bell size={15} />
          <span>{isHindi ? "रिमांडर सेट करें" : "Set Reminder"}</span>
        </button>
      </section>

      <SoilOcrScanner
        isOpen={ocrOpen}
        onClose={() => setOcrOpen(false)}
        onApplyExtracted={(data) => {
          if (data.ph != null) setPh(String(data.ph));
          if (data.n != null) setN(String(data.n));
          if (data.p != null) setP(String(data.p));
          if (data.k != null) setK(String(data.k));
          setOpen(true);
          setOcrOpen(false);
          onToast(t.autoFillSuccess || "Soil Health Card data auto-filled.");
        }}
      />

      {open && (
        <Modal title={t.addSoilTest || "Soil Health Test"} onClose={() => setOpen(false)}>
          <form className="form-grid" onSubmit={create}>
            {farms.length > 1 && (
              <label>
                <span>{t.myFarm || (isHindi ? "फार्म चुनें" : "Select Farm")} *</span>
                <select value={activeFarmId} onChange={(e) => setActiveFarmId(e.target.value)}>
                  {farms.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.totalAreaAcres ? `${f.totalAreaAcres} Ac` : "Farm"})
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              <span>{isHindi ? "भूखंड (Parcel) *" : "Parcel *"}</span>
              <select required value={selectedFieldId} onChange={(e) => setSelectedFieldId(e.target.value)}>
                <option value="">{isHindi ? "भूखंड चुनें" : "Select parcel"}</option>
                {modalFields.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}{f.areaAcres ? ` · ${f.areaAcres} ${isHindi ? "एकड़" : "Ac"}` : ""}
                  </option>
                ))}
              </select>
            </label>
            {!ph && !n && !p && !k && (
              <small style={{ color: "var(--color-text-muted)", fontSize: "12px" }}>
                {isHindi ? "कम से कम एक मान दर्ज करें: pH, N, P या K।" : "Enter at least one value: pH, N, P or K."}
              </small>
            )}
            {prescription && (
              <small style={{ color: "var(--color-text-muted)", fontSize: "12px" }}>
                {isHindi
                  ? `अनुमान: यूरिया ${Math.round(prescription.commercialBags.urea.totalKg)} kg, DAP ${Math.round(prescription.commercialBags.dap.totalKg)} kg, MOP ${Math.round(prescription.commercialBags.mop.totalKg)} kg`
                  : `Estimate: Urea ${Math.round(prescription.commercialBags.urea.totalKg)} kg, DAP ${Math.round(prescription.commercialBags.dap.totalKg)} kg, MOP ${Math.round(prescription.commercialBags.mop.totalKg)} kg`}
              </small>
            )}
            <div className="form-four">
              <label>
                <span>{t.phLevel || "pH"}</span>
                <input type="number" step="0.1" value={ph} onChange={(e) => setPh(e.target.value)} placeholder="6.8" />
              </label>
              <label>
                <span>{t.nitrogen || "N"}</span>
                <input type="number" value={n} onChange={(e) => setN(e.target.value)} placeholder="195" />
              </label>
              <label>
                <span>{t.phosphorus || "P"}</span>
                <input type="number" value={p} onChange={(e) => setP(e.target.value)} placeholder="18" />
              </label>
              <label>
                <span>{t.potassium || "K"}</span>
                <input type="number" value={k} onChange={(e) => setK(e.target.value)} placeholder="220" />
              </label>
            </div>
            <button className="primary-button full-button" type="submit" style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: "6px" }}>
              <Plus size={15} />
              <span>{t.saveSoilTestBtn || t.addSoilTest}</span>
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}

export default SoilPage;
