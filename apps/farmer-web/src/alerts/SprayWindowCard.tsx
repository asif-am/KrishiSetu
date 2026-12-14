import { useState } from "react";
import { Calendar, AlertTriangle, ChevronUp, ChevronDown } from "lucide-react";
import type { SprayDecisionResult, SpraySafetyStatus } from "../api";

export interface SprayWindowCardProps {
  sprayDecision: SprayDecisionResult;
  isHindi: boolean;
}

const HOURLY_STATUS_STYLES: Record<
  SpraySafetyStatus,
  { border: string; background: string; color: string }
> = {
  SAFE: { border: "1px solid #86efac", background: "#dcfce7", color: "#15803d" },
  CAUTION: { border: "1px solid #fde68a", background: "#fef3c7", color: "#b45309" },
  UNSAFE: { border: "1px solid #fca5a5", background: "#fee2e2", color: "#b91c1c" },
};

/**
 * 24-hour spray feasibility roadmap, recommended nozzle, and CIB&RC statutory checklist.
 */
export default function SprayWindowCard({ sprayDecision, isHindi }: SprayWindowCardProps) {
  const [showStatutoryChecklist, setShowStatutoryChecklist] = useState(false);
  const bi = (hi: string, en: string) => (isHindi ? hi : en);

  return (
    <div
      style={{
        background: "#ffffff",
        border: "1px solid #e2e8f0",
        borderRadius: "14px",
        padding: "16px 20px",
        display: "flex",
        flexDirection: "column",
        gap: "14px",
        boxShadow: "0 1px 4px rgba(0,0,0,0.04)",
      }}
    >
      <p style={{ margin: 0, fontSize: "13.5px", lineHeight: "1.5", color: "#334155", fontWeight: 500 }}>
        {bi(sprayDecision.advisoryHi, sprayDecision.advisoryEn)}
      </p>

      {sprayDecision.hourlyWindows.length > 0 && (
        <div>
          <span
            style={{
              fontSize: "12px",
              fontWeight: 700,
              color: "#0f172a",
              display: "flex",
              alignItems: "center",
              gap: "5px",
              marginBottom: "8px",
            }}
          >
            <Calendar size={14} style={{ color: "#059669" }} />
            <span>
              {bi("आगामी घंटों की छिड़काव समय-सारणी (24h Forecast)", "Best spray time, hour by hour")}
            </span>
          </span>
          <div style={{ display: "flex", gap: "8px", overflowX: "auto", paddingBottom: "4px" }}>
            {sprayDecision.hourlyWindows.map((hw, idx) => {
              const styleTokens = HOURLY_STATUS_STYLES[hw.status];
              return (
                <div
                  key={idx}
                  style={{
                    background: "#f8fafc",
                    borderRadius: "10px",
                    padding: "8px 12px",
                    minWidth: "90px",
                    textAlign: "center",
                    border: styleTokens.border,
                  }}
                >
                  <span style={{ fontSize: "11px", fontWeight: 700, color: "#64748b", display: "block" }}>
                    {hw.timeStr}
                  </span>
                  <span style={{ fontSize: "13px", fontWeight: 800, color: "#0f172a", display: "block", margin: "2px 0" }}>
                    {hw.temp}°C
                  </span>
                  <span
                    style={{
                      fontSize: "10px",
                      fontWeight: 800,
                      padding: "2px 6px",
                      borderRadius: "4px",
                      background: styleTokens.background,
                      color: styleTokens.color,
                      display: "inline-block",
                    }}
                  >
                    {bi(hw.labelHi, hw.labelEn)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "8px",
          borderTop: "1px solid #f1f5f9",
          paddingTop: "10px",
        }}
      >
        <span style={{ fontSize: "12px", color: "#64748b" }}>
          {bi("अनुशंसित नोजल:", "Nozzle:")}{" "}
          <strong style={{ color: "#0f172a" }}>{sprayDecision.recommendedNozzle}</strong>
        </span>
        <button
          type="button"
          onClick={() => setShowStatutoryChecklist(!showStatutoryChecklist)}
          style={{
            background: "transparent",
            border: "none",
            padding: 0,
            color: "#059669",
            fontSize: "12px",
            fontWeight: 700,
            cursor: "pointer",
            display: "inline-flex",
            alignItems: "center",
            gap: "4px",
            whiteSpace: "nowrap",
          }}
        >
          <span>
            {showStatutoryChecklist
              ? bi("सुरक्षा नियम छिपाएं", "Hide Safety Rules")
              : bi("CIB&RC सुरक्षा नियम देखें", "Safety rules")}
          </span>
          {showStatutoryChecklist ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </button>
      </div>

      {showStatutoryChecklist && (
        <div style={{ background: "#f8fafc", padding: "12px 14px", borderRadius: "10px", fontSize: "12px", border: "1px solid #e2e8f0" }}>
          <strong style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "6px", color: "#0f172a" }}>
            <AlertTriangle size={14} style={{ color: "#d97706" }} />
            <span>{bi("वैधानिक सुरक्षा चेकलिस्ट (CIB&RC Section 26):", "Safety checklist:")}</span>
          </strong>
          <ul style={{ margin: 0, paddingLeft: "18px", color: "#475569", lineHeight: "1.6" }}>
            {sprayDecision.statutoryChecklist.map((rule, rIdx) => (
              <li key={rIdx}>{rule}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
