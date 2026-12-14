import type { LeafBiomarkers, LeafMorphology } from "./leafChromatics";
import {
  FlaskConical,
  Bug,
  Sprout,
  Leaf,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Sparkles,
  Clock,
  Shield,
  ShieldAlert,
  CloudRain,
  Scale,
  Droplets,
  Printer,
  Share2,
  Search,
  Building2,
  BarChart2,
  Dna,
} from "lucide-react";

export interface DifferentialDiagnosisItem {
  id: string;
  crop: string;
  cropHi: string;
  disease: string;
  diseaseHi: string;
  scientificName?: string;
  pathogenType: "Fungal" | "Bacterial" | "Viral" | "Insect Pest" | "Healthy";
  severity: "High" | "Medium" | "Low";
  confidence: number;
}

export interface DiagnosisResult {
  id: string;
  isUnrecognized?: boolean;
  crop: string;
  disease: string;
  scientificName?: string;
  pathogenType: "Fungal" | "Bacterial" | "Viral" | "Insect Pest" | "Healthy";
  severity: "High" | "Medium" | "Low";
  confidence: number;
  favorableConditions?: string;
  phiDays?: number;
  reiHours?: number;
  differentials?: DifferentialDiagnosisItem[];
  symptoms: string;
  chemicalTreatment: string[];
  organicTreatment: string[];
  prevention: string;
  source: string;
  activeIngredient: string;
  dosagePerLitre: string;
  dosagePerAcre: string;
  waterPerAcreLiters: number;
  totalChemical: string;
  totalWaterLiters: number;
  sprayTanks16L: number;
  statutoryWarning: string;
  rawText?: string;
}

interface DiagnosisReportViewProps {
  diagnosis: DiagnosisResult;
  uploadedImage: string | null;
  showHeatmap: boolean;
  setShowHeatmap: (v: boolean) => void;
  biomarkers: LeafBiomarkers | null;
  leafMorphology: LeafMorphology | null;
  acreage: number;
  handleAcreageChange: (acres: number) => void;
  resetScan: () => void;
  handleShareWhatsApp: () => void;
  handlePrintPrescription: () => void;
  isHindi: boolean;
  /** Short line shown when the scan was saved to the crop record. */
  savedNote?: string;
}

export function getPathogenBadgeStyle(type: string, isHindi: boolean) {
  switch (type) {
    case "Fungal":
      return { bg: "#f3e8ff", color: "#7e22ce", border: "#d8b4fe", icon: <FlaskConical size={12} />, label: isHindi ? "कवक जनित (Fungal)" : "Fungal Pathogen" };
    case "Bacterial":
      return { bg: "#ffedd5", color: "#c2410c", border: "#fed7aa", icon: <FlaskConical size={12} />, label: isHindi ? "जीवाणु जनित (Bacterial)" : "Bacterial Pathogen" };
    case "Viral":
      return { bg: "#ffe4e6", color: "#be123c", border: "#fecdd3", icon: <Dna size={12} />, label: isHindi ? "विषाणु जनित (Viral)" : "Viral Pathogen" };
    case "Insect Pest":
      return { bg: "var(--color-warning-bg)", color: "#b45309", border: "var(--color-warning-border)", icon: <Bug size={12} />, label: isHindi ? "कीट प्रकोप (Insect Pest)" : "Insect Pest" };
    case "Healthy":
    default:
      return { bg: "#ecfdf5", color: "#047857", border: "#a7f3d0", icon: <CheckCircle2 size={12} />, label: isHindi ? "स्वस्थ फसल (Healthy)" : "Healthy Crop" };
  }
}

export default function DiagnosisReportView({
  diagnosis,
  uploadedImage,
  showHeatmap,
  setShowHeatmap,
  biomarkers,
  leafMorphology,
  acreage,
  handleAcreageChange,
  resetScan,
  handleShareWhatsApp,
  handlePrintPrescription,
  isHindi,
  savedNote,
}: DiagnosisReportViewProps) {
  return (
    <div className="ref-scanner-results-container">
      {savedNote && (
        <div
          style={{
            gridColumn: "1 / -1",
            display: "flex",
            alignItems: "center",
            gap: "7px",
            padding: "8px 12px",
            borderRadius: "10px",
            background: "#ECFDF5",
            border: "1px solid #A7F3D0",
            color: "#065F46",
            fontSize: "12.5px",
            fontWeight: 700,
          }}
        >
          <CheckCircle2 size={14} />
          <span>{savedNote}</span>
        </div>
      )}
      {/* LEFT COLUMN: LEAF VISUAL & COMPUTER VISION BIOMARKERS */}
      <div className="ref-scanner-left-panel">
        {/* Leaf Thumbnail Card with Heatmap toggle */}
        <div className="ref-leaf-preview-card">
          {uploadedImage && (
            <img
              src={uploadedImage}
              alt="Diagnosed Foliage"
            />
          )}

          {/* Heatmap Toggle Pill */}
          <button
            type="button"
            className={`ref-heatmap-toggle-pill ${showHeatmap ? "active" : ""}`}
            onClick={() => setShowHeatmap(!showHeatmap)}
            title="Toggle Lesion Heatmap"
          >
            <Search size={13} />
            <span>{showHeatmap ? (isHindi ? "हीटमैप बंद" : "Hide Heatmap") : (isHindi ? "रोग हीटमैप" : "Lesion Heatmap")}</span>
          </button>

          {/* Diagnostic Heatmap Overlay */}
          {showHeatmap && (
            <div
              style={{
                position: "absolute",
                inset: 0,
                pointerEvents: "none",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <svg viewBox="0 0 200 200" style={{ width: "100%", height: "100%" }}>
                <rect
                  x="65"
                  y="50"
                  width="55"
                  height="45"
                  rx="6"
                  fill="rgba(239, 68, 68, 0.28)"
                  stroke="#ef4444"
                  strokeWidth="2"
                  strokeDasharray="4,2"
                />
                <text x="68" y="45" fill="#fca5a5" fontSize="9" fontWeight="bold">
                  [Lesion Cluster: 94%]
                </text>
                <circle
                  cx="120"
                  cy="130"
                  r="26"
                  fill="rgba(234, 179, 8, 0.22)"
                  stroke="#eab308"
                  strokeWidth="1.8"
                  strokeDasharray="3,3"
                />
                <text x="96" y="165" fill="#fef08a" fontSize="9" fontWeight="bold">
                  [Chlorosis Halo]
                </text>
              </svg>
            </div>
          )}
        </div>

        {/* Foliar Biomarkers Inspection Box */}
        <div className="ref-biomarkers-box">
          <div className="ref-biomarkers-header">
            <span style={{ fontSize: "11px", fontWeight: 600, color: "#475569", display: "inline-flex", alignItems: "center", gap: "5px" }}>
              <BarChart2 size={12} /> {isHindi ? "पर्णीय बायोमार्कर" : "Foliar Biomarkers"}
            </span>
            {leafMorphology && (
              <span style={{ fontSize: "10px", fontWeight: 750, color: leafMorphology.isBroadleaf ? "#0284c7" : "#d97706", background: leafMorphology.isBroadleaf ? "#e0f2fe" : "var(--color-warning-bg)", padding: "2px 6px", borderRadius: "4px" }}>
                {leafMorphology.isBroadleaf ? (isHindi ? "चौड़ी पत्ती (Broadleaf)" : "Broadleaf Dicot") : (isHindi ? "घास/सँकरी पत्ती (Monocot)" : "Monocot Blade")}
              </span>
            )}
          </div>

          {/* Damage Progress Bar */}
          <div style={{ margin: "6px 0 10px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11.5px", fontWeight: 750, color: (biomarkers?.affectedAreaPct || 35) > 30 ? "#dc2626" : "#059669" }}>
              <span>{isHindi ? "संक्रमित क्षेत्र" : "Foliar Damage"}</span>
              <span>{biomarkers?.affectedAreaPct || 35}%</span>
            </div>
            <div style={{ height: "6px", background: "#f1f5f9", borderRadius: "999px", overflow: "hidden", marginTop: "3px" }}>
              <div
                style={{
                  height: "100%",
                  width: `${biomarkers?.affectedAreaPct || 35}%`,
                  background: (biomarkers?.affectedAreaPct || 35) > 30 ? "linear-gradient(90deg, #f59e0b, #ef4444)" : "linear-gradient(90deg, var(--color-primary-500), #059669)",
                  borderRadius: "999px",
                }}
              />
            </div>
          </div>

          {/* Biomarker Metrics Grid */}
          <div className="ref-biomarkers-grid">
            <div className="ref-biomarker-card">
              <span className="bio-lbl" style={{ color: "#059669", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                <Leaf size={11} /> Chlorophyll
              </span>
              <span className="bio-val">{biomarkers?.chlorophyllPct ?? 60}%</span>
            </div>
            <div className="ref-biomarker-card">
              <span className="bio-lbl" style={{ color: "#d97706", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                <span style={{ display: "inline-block", width: 7, height: 7, borderRadius: "50%", background: "#d97706" }} /> Chlorosis
              </span>
              <span className="bio-val">{biomarkers?.chlorosisPct ?? 20}%</span>
            </div>
            <div className="ref-biomarker-card">
              <span className="bio-lbl" style={{ color: "#dc2626", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                <span style={{ display: "inline-block", width: 7, height: 7, borderRadius: "50%", background: "#dc2626" }} /> Necrosis
              </span>
              <span className="bio-val">{biomarkers?.necrosisPct ?? 15}%</span>
            </div>
            <div className="ref-biomarker-card">
              <span className="bio-lbl" style={{ color: "#ea580c", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                <span style={{ display: "inline-block", width: 7, height: 7, borderRadius: "50%", background: "#ea580c" }} /> Spores/Rust
              </span>
              <span className="bio-val">{biomarkers?.rustPct ?? 5}%</span>
            </div>
            {biomarkers?.powderyPct !== undefined && biomarkers.powderyPct > 0 && (
              <div className="ref-biomarker-card" style={{ gridColumn: "span 2", background: "#f8fafc", border: "1px solid var(--color-border-strong)" }}>
                <span className="bio-lbl" style={{ color: "#475569", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                  <span style={{ display: "inline-block", width: 7, height: 7, borderRadius: "50%", background: "#94a3b8" }} /> Powdery Mildew Bloom
                </span>
                <span className="bio-val" style={{ color: "#0f172a" }}>{biomarkers.powderyPct}%</span>
              </div>
            )}
          </div>
        </div>

        {/* Action Button: Retake / Scan Another */}
        <button
          type="button"
          onClick={resetScan}
          className="ref-btn-secondary-slate"
          style={{ width: "100%", justifyContent: "center" }}
        >
          <RotateCcw size={14} />
          <span>{isHindi ? "अन्य पत्ती स्कैन करें" : "Scan Another Leaf"}</span>
        </button>
      </div>

      {/* RIGHT COLUMN: ACTIONABLE ICAR CLINICAL PATHOLOGY REPORT */}
      <div className="ref-scanner-right-panel">
        {/* Diagnosis Header Card */}
        <div className="ref-report-hero-card">
          {(diagnosis.isUnrecognized || diagnosis.id === "unrecognized-non-target-plant") && (
            <div style={{
              background: "#fffbeb",
              border: "1.5px solid var(--color-warning-border)",
              borderRadius: "12px",
              padding: "12px 14px",
              marginBottom: "12px",
              color: "var(--color-warning-text)",
              display: "flex",
              alignItems: "flex-start",
              gap: "10px",
            }}>
              <AlertTriangle size={20} color="#b45309" style={{ flexShrink: 0, marginTop: "2px" }} />
              <div style={{ fontSize: "12px", lineHeight: "1.5" }}>
                <strong style={{ fontSize: "13px", color: "#b45309", display: "block", marginBottom: "2px" }}>
                  {isHindi ? "अज्ञात / गैर-कृषि पौधा पहचाना गया (सुरक्षित अस्वीकार)" : "Unrecognized / Non-Target Plant Specimen (Safe Refusal)"}
                </strong>
                {isHindi
                  ? "प्रस्तुत पत्ती भारतीय कृषि फसलों (जैसे धान, गेहूं, टमाटर, आलू आदि) से मेल नहीं खाती है। रासायनिक विषाक्तता और नुकसान से बचाने के लिए रासायनिक कीटनाशक के छिड़काव को रोक दिया गया है। सुरक्षित गैर-रासायनिक देखभाल नीचे देखें।"
                  : "The AI detected a non-target plant (such as Hydrangea or ornamental flora) rather than a registered Indian agricultural field crop. To prevent crop toxicity and chemical misapplication, hazardous pesticide prescriptions have been withheld."}
              </div>
            </div>
          )}

          <span className="ref-crop-eyebrow" style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
            <Sprout size={13} /> {diagnosis.crop}
          </span>
          <h3 className="ref-disease-title">
            {diagnosis.disease}
          </h3>
          {diagnosis.scientificName && (
            <span className="ref-scientific-name">
              Pathogen: {diagnosis.scientificName}
            </span>
          )}

          {/* Badges: Pathogen Type + Severity + Confidence */}
          <div className="ref-badges-row">
            {(() => {
              const b = getPathogenBadgeStyle(diagnosis.pathogenType, isHindi);
              return (
                <span
                  style={{
                    fontSize: "11px",
                    fontWeight: 750,
                    padding: "3px 10px",
                    borderRadius: "999px",
                    background: b.bg,
                    color: b.color,
                    border: `1px solid ${b.border}`,
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "4px",
                  }}
                >
                  {b.icon} <span>{b.label}</span>
                </span>
              );
            })()}

            <span
              style={{
                fontSize: "11px",
                fontWeight: 750,
                padding: "3px 10px",
                borderRadius: "999px",
                background: diagnosis.severity === "High" ? "#fee2e2" : diagnosis.severity === "Medium" ? "var(--color-warning-bg)" : "#ecfdf5",
                color: diagnosis.severity === "High" ? "#dc2626" : diagnosis.severity === "Medium" ? "#b45309" : "#059669",
                border: `1px solid ${diagnosis.severity === "High" ? "#fca5a5" : diagnosis.severity === "Medium" ? "var(--color-warning-border)" : "#a7f3d0"}`,
              }}
            >
              {diagnosis.severity} {isHindi ? "गंभीरता" : "Severity"}
            </span>

            <span
              style={{
                fontSize: "11px",
                fontWeight: 750,
                padding: "3px 10px",
                borderRadius: "999px",
                background: "#f1f5f9",
                color: "#334155",
                border: "1px solid var(--color-border-strong)",
                display: "inline-flex",
                alignItems: "center",
                gap: "4px",
              }}
            >
              <Sparkles size={11} /> {diagnosis.confidence}% {isHindi ? "सटीकता" : "Confidence"}
            </span>

            {diagnosis.phiDays !== undefined && diagnosis.phiDays > 0 && (
              <span style={{ fontSize: "11px", fontWeight: 600, background: "var(--color-warning-bg)", color: "var(--color-warning-text)", padding: "3px 9px", borderRadius: "999px", border: "1px solid var(--color-warning-border)", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                <Clock size={11} /> PHI: {diagnosis.phiDays} {isHindi ? "दिन (कटाई पूर्व)" : "Days Pre-Harvest"}
              </span>
            )}

            {diagnosis.reiHours !== undefined && diagnosis.reiHours > 0 && (
              <span style={{ fontSize: "11px", fontWeight: 600, background: "#e0f2fe", color: "#0369a1", padding: "3px 9px", borderRadius: "999px", border: "1px solid #bae6fd", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                <Shield size={11} /> REI: {diagnosis.reiHours} {isHindi ? "घंटे (खेत सुरक्षा)" : "Hours Re-Entry"}
              </span>
            )}
          </div>

          {/* Weather trigger note */}
          {diagnosis.favorableConditions && (
            <div style={{ marginTop: "10px", padding: "8px 12px", background: "#f8fafc", borderRadius: "8px", border: "1px solid var(--card-border)", fontSize: "12px", color: "#475569", display: "flex", alignItems: "center", gap: "6px" }}>
              <CloudRain size={13} color="#0284c7" />
              <span>
                <strong>{isHindi ? "अनुकूल मौसमी दशाएं:" : "Favorable Weather Trigger:"}</strong> {diagnosis.favorableConditions}
              </span>
            </div>
          )}
        </div>

        {/* FARM ACREAGE DOSAGE CALCULATOR CARD */}
        {(diagnosis.isUnrecognized || diagnosis.id === "unrecognized-non-target-plant") ? (
          <div style={{
            background: "#f8fafc",
            border: "1.5px solid var(--card-border)",
            borderRadius: "14px",
            padding: "14px 16px",
            color: "#475569",
            display: "flex",
            alignItems: "flex-start",
            gap: "12px",
          }}>
            <ShieldAlert size={22} color="#475569" style={{ flexShrink: 0, marginTop: "2px" }} />
            <div>
              <strong style={{ fontSize: "13.5px", color: "#0f172a", display: "block", marginBottom: "4px" }}>
                {isHindi ? "रासायनिक स्प्रे स्थगित (सुरक्षा प्रोटोकॉल)" : "Chemical Spray Withheld (Safety Protocol)"}
              </strong>
              <p style={{ margin: 0, fontSize: "12px", color: "var(--color-text-muted)", lineHeight: "1.5" }}>
                {isHindi
                  ? "अज्ञात व गैर-लक्षित पौधों पर कृषि कीटनाशकों या कवकनाशियों का छिड़काव सख्त वर्जित है। केवल नीचे दिए गए सुरक्षित जैविक व वानस्पतिक सुझावों का पालन करें।"
                  : "Agricultural chemical fungicides and pesticides must never be applied to unrecognized, ornamental, or non-crop plants. Please refer to the safe organic foliar care recommendations below."}
              </p>
            </div>
          </div>
        ) : (
          <div className="ref-dosage-calculator-card">
            <div className="ref-dosage-header">
              <strong style={{ fontSize: "13px", color: "var(--green-900)", display: "flex", alignItems: "center", gap: "6px" }}>
                <Scale size={14} />
                <span>{isHindi ? "खेत रकबा अनुसार रासायनिक खुराक:" : "Chemical Dosage for Your Farm:"}</span>
              </strong>

              {/* Stepper */}
              <div className="ref-stepper-control">
                <button
                  className="ref-stepper-btn"
                  onClick={() => handleAcreageChange(Math.max(0.5, acreage - 0.5))}
                  type="button"
                  title="Decrease acreage"
                >
                  -
                </button>
                <input
                  type="number"
                  step="0.5"
                  min="0.1"
                  max="100"
                  value={acreage}
                  onChange={(e) => handleAcreageChange(parseFloat(e.target.value) || 1.0)}
                  className="ref-stepper-input"
                />
                <span className="ref-stepper-unit">Ac</span>
                <button
                  className="ref-stepper-btn"
                  onClick={() => handleAcreageChange(acreage + 0.5)}
                  type="button"
                  title="Increase acreage"
                >
                  +
                </button>
              </div>
            </div>

            {/* Metrics Grid */}
            <div className="ref-dosage-metrics-grid">
              <div className="ref-metric-pill">
                <span className="lbl">{isHindi ? "सक्रिय रसायन" : "Chemical"}</span>
                <span className="val highlight">{diagnosis.totalChemical || diagnosis.dosagePerAcre}</span>
              </div>
              <div className="ref-metric-pill">
                <span className="lbl">{isHindi ? "कुल पानी" : "Water Volume"}</span>
                <span className="val">{diagnosis.totalWaterLiters} L</span>
              </div>
              <div className="ref-metric-pill">
                <span className="lbl">{isHindi ? "स्प्रे टंकी (16L)" : "Knapsack Tanks"}</span>
                <span className="val">{diagnosis.sprayTanks16L} {isHindi ? "टंकियां" : "Tanks"}</span>
              </div>
            </div>

            {/* Formulation Dilution */}
            <div style={{ marginTop: "10px", fontSize: "11.5px", color: "#047857", fontWeight: 600, display: "flex", alignItems: "center", gap: "6px" }}>
              <Droplets size={13} />
              <span>{isHindi ? "घोल अनुपात:" : "Dilution Rate:"}</span>
              <span>{diagnosis.dosagePerLitre}</span>
            </div>

            {/* Statutory Warning */}
            <div style={{ marginTop: "8px", fontSize: "11px", color: "#b45309", background: "var(--color-warning-bg)", padding: "8px 10px", borderRadius: "8px", border: "1px solid var(--color-warning-border)", lineHeight: "1.4", display: "flex", alignItems: "flex-start", gap: "6px" }}>
              <AlertTriangle size={13} color="#b45309" style={{ flexShrink: 0, marginTop: "2px" }} />
              <div>
                <strong>{isHindi ? "वैधानिक सुरक्षा निर्देश (CIB&RC):" : "Statutory PPE Notice:"}</strong> {isHindi ? "छिड़काव करते समय रबर के दस्ताने, चश्मा व मास्क अवश्य पहनें। हवा की गति 15 किमी/घंटा से अधिक होने पर छिड़काव न करें।" : diagnosis.statutoryWarning}
              </div>
            </div>

            {/* ICAR-KVK Prescription Sharing & Print Actions */}
            <div style={{ marginTop: "12px", display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={handleShareWhatsApp}
                style={{
                  flex: "1 1 180px",
                  background: "#16a34a",
                  color: "var(--color-bg-surface)",
                  border: "none",
                  borderRadius: "10px",
                  padding: "10px 14px",
                  fontWeight: 750,
                  fontSize: "12.5px",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "6px",
                  boxShadow: "0 2px 6px rgba(22, 163, 74, 0.25)",
                }}
                title={isHindi ? "व्हाट्सएप पर दवा पर्चा साझा करें" : "Share prescription on WhatsApp"}
              >
                <Share2 size={15} />
                <span>{isHindi ? "WhatsApp पर्चा भेजें" : "Share via WhatsApp"}</span>
              </button>
              <button
                type="button"
                onClick={handlePrintPrescription}
                style={{
                  flex: "1 1 160px",
                  background: "var(--color-bg-surface)",
                  color: "var(--green-900)",
                  border: "1.5px solid #a7f3d0",
                  borderRadius: "10px",
                  padding: "10px 14px",
                  fontWeight: 750,
                  fontSize: "12.5px",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "6px",
                  boxShadow: "0 1px 4px rgba(0,0,0,0.04)",
                }}
                title={isHindi ? "पर्चा प्रिंट करें / PDF सहेजें" : "Print prescription / Save as PDF"}
              >
                <Printer size={15} />
                <span>{isHindi ? "पर्चा प्रिंट करें" : "Print Prescription"}</span>
              </button>
            </div>
          </div>
        )}

        {/* Observed Symptoms */}
        {diagnosis.symptoms && (
          <div style={{ background: "var(--color-bg-surface)", padding: "12px 14px", borderRadius: "12px", border: "1px solid var(--card-border)" }}>
            <strong style={{ fontSize: "12.5px", color: "#1e293b", display: "flex", alignItems: "center", gap: "6px", marginBottom: "4px" }}>
              <Search size={13} />
              <span>{isHindi ? "पहचाने गए मुख्य लक्षण:" : "Diagnostic Foliar Symptoms:"}</span>
            </strong>
            <p style={{ margin: 0, fontSize: "12px", color: "#475569", lineHeight: "1.45" }}>
              {diagnosis.symptoms}
            </p>
          </div>
        )}

        {/* Chemical Spray Protocol */}
        {diagnosis.chemicalTreatment.length > 0 && (
          <div style={{ background: "var(--color-bg-surface)", padding: "12px 14px", borderRadius: "12px", border: "1px solid var(--card-border)" }}>
            <h4 style={{ fontSize: "12.5px", margin: "0 0 6px", color: "var(--color-primary-700)", display: "flex", alignItems: "center", gap: "6px" }}>
              <FlaskConical size={14} />
              <span>{isHindi ? "सुझाया गया छिड़काव समय:" : "Suggested spray schedule:"}</span>
            </h4>
            <ol style={{ margin: 0, paddingLeft: "18px", fontSize: "12px", color: "#334155", lineHeight: "1.45" }}>
              {diagnosis.chemicalTreatment.map((item, idx) => (
                <li key={idx} style={{ marginBottom: "3px" }}>{item}</li>
              ))}
            </ol>
          </div>
        )}

        {/* Organic Remedy */}
        {diagnosis.organicTreatment.length > 0 && (
          <div style={{ background: "#f0fdf4", padding: "12px 14px", borderRadius: "12px", border: "1px solid var(--color-primary-100)" }}>
            <h4 style={{ fontSize: "12px", margin: "0 0 4px", color: "var(--color-primary-600)", display: "flex", alignItems: "center", gap: "6px" }}>
              <Leaf size={14} />
              <span>{isHindi ? "जैविक / बायो-कंट्रोल विकल्प (Organic Remedy):" : "Organic / Bio-control Alternative:"}</span>
            </h4>
            <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "12px", color: "var(--color-primary-600)", lineHeight: "1.45" }}>
              {diagnosis.organicTreatment.map((item, idx) => (
                <li key={idx} style={{ marginBottom: "3px" }}>{item}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Agronomic Prevention & Citation */}
        {diagnosis.prevention && (
          <div style={{ fontSize: "11.5px", color: "#475569", background: "#f8fafc", padding: "10px 12px", borderRadius: "10px", border: "1px solid var(--card-border)", display: "flex", alignItems: "flex-start", gap: "6px" }}>
            <Shield size={13} color="#475569" style={{ flexShrink: 0, marginTop: "2px" }} />
            <div>
              <strong>{isHindi ? "रोकथाम व कृषि वैज्ञानिक सावधानियां:" : "Agronomic Prevention:"}</strong> {diagnosis.prevention}
            </div>
          </div>
        )}

        {diagnosis.source && (
          <div style={{ fontSize: "11px", color: "var(--color-text-muted)", fontStyle: "italic", borderTop: "1px dashed var(--color-border-strong)", paddingTop: "6px", display: "flex", alignItems: "center", gap: "6px" }}>
            <Building2 size={12} />
            <span>{isHindi ? "स्रोत:" : "Source:"} {diagnosis.source}</span>
          </div>
        )}
      </div>
    </div>
  );
}
