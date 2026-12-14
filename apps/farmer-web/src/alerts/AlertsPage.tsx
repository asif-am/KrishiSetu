import { useState, useEffect } from "react";
import {
  Bell,
  CheckCircle,
  Volume2,
  Square,
  Wind,
  CloudRain,
  Thermometer,
  Trash2,
  ArrowRight,
  MapPin,
  ShieldCheck,
} from "lucide-react";
import { api, type AIFarmAlert, type SprayDecisionResult, type SpraySafetyStatus, type Farm, type FarmReminder } from "../api";
import type { FarmerProfile } from "../auth/types";
import { useLanguage } from "../i18n";
import { speakNatural, stopNaturalSpeech } from "../voice/speechSynthesizer";
import { PageHeader, SegmentedControl, Button, Badge, FarmTabBar, MetricCard, EmptyState } from "../components/CommonUI";
import { localizeText } from "../utils/format";
import SprayWindowCard from "./SprayWindowCard";
import { resolveFarmCoordinates } from "../weather/weatherTelemetry";

export interface AlertsPageProps {
  t: ReturnType<typeof useLanguage>["t"];
  aiOnline: boolean;
  apiOnline: boolean;
  alerts: AIFarmAlert[];
  readAlertIds: Set<string>;
  onMarkAsRead: (id: string) => void;
  onDismiss: (id: string) => void;
  onClearAll?: () => void;
  onNavigate?: (p: string, query?: string) => void;
  onToast?: (msg: string) => void;
  farm?: Farm;
  farmer: FarmerProfile;
  farms?: Farm[];
  selectedFarmId?: string;
  onSelectFarm?: (id: string) => void;
  /** Dated advice saved from the assistant. */
  reminders?: FarmReminder[];
  onCompleteReminder?: (id: string) => void | Promise<void>;
}

type AlertFilter = "all" | "reminders" | "alerts";

const SPRAY_HERO_THEMES: Record<
  SpraySafetyStatus,
  { gradient: string; eyebrowColor: string; dotColor: string }
> = {
  SAFE: {
    gradient: "linear-gradient(135deg, #064E3B 0%, #065F46 60%, #15803D 100%)",
    eyebrowColor: "#6ee7b7",
    dotColor: "#10b981",
  },
  CAUTION: {
    gradient: "linear-gradient(135deg, #78350F 0%, #92400E 60%, #D97706 100%)",
    eyebrowColor: "#fde68a",
    dotColor: "#f59e0b",
  },
  UNSAFE: {
    gradient: "linear-gradient(135deg, #7F1D1D 0%, #991B1B 60%, #DC2626 100%)",
    eyebrowColor: "#fecaca",
    dotColor: "#ef4444",
  },
};

const ACTION_ROUTES: Record<
  Exclude<NonNullable<AIFarmAlert["action"]>["type"], "ask_ai">,
  string
> = {
  open_fertilizer: "fertilizer",
  open_market: "market",
  open_soil: "soil",
  open_weather: "weather",
};

const HERO_CHIP_STYLE = {
  display: "inline-flex",
  alignItems: "center",
  gap: "5px",
  background: "rgba(255,255,255,0.15)",
  padding: "4px 10px",
  borderRadius: "8px",
  fontSize: "12px",
  color: "#ffffff",
} as const;

interface AlertCardProps {
  item: AIFarmAlert;
  isRead: boolean;
  isSpeaking: boolean;
  isHindi: boolean;
  onListen: () => void;
  onAction: () => void;
  onMarkRead: () => void;
  onDismiss: () => void;
}

function AlertCard({
  item,
  isRead,
  isSpeaking,
  isHindi,
  onListen,
  onAction,
  onMarkRead,
  onDismiss,
}: AlertCardProps) {
  const bi = (hi: string, en: string) => (isHindi ? hi : en);

  return (
    <div
      className={`ref-alert-card ${isRead ? "read" : "unread"}`}
      style={{
        borderLeft: `5px solid ${item.color}`,
        background: isRead ? "#f8fafc" : "#ffffff",
        borderRadius: "14px",
        padding: "16px 18px",
        boxShadow: isRead ? "none" : "0 2px 8px rgba(0,0,0,0.04)",
        border: "1px solid #e2e8f0",
        display: "flex",
        gap: "14px",
      }}
    >
      <div
        className="ref-alert-icon-box"
        style={{
          background: `${item.color}15`,
          width: "42px",
          height: "42px",
          borderRadius: "12px",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: "20px",
          color: item.color,
          flexShrink: 0,
        }}
      >
        <Bell size={20} />
      </div>

      <div className="ref-alert-content" style={{ flex: 1 }}>
        <div
          className="ref-alert-head"
          style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "8px" }}
        >
          <strong style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "14.5px", color: "#0f172a" }}>
            {!isRead && (
              <span
                style={{
                  width: "8px",
                  height: "8px",
                  borderRadius: "50%",
                  background: item.color,
                  display: "inline-block",
                }}
              />
            )}
            {item.title}
          </strong>
          <small style={{ fontSize: "11px", color: "#94a3b8", whiteSpace: "nowrap" }}>{item.timestamp}</small>
        </div>

        <p style={{ fontSize: "13px", color: "#475569", margin: "6px 0 10px", lineHeight: "1.5" }}>{item.desc}</p>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "8px" }}>
          <span
            style={{
              fontSize: "11px",
              fontWeight: 750,
              padding: "3px 10px",
              borderRadius: "999px",
              background: `${item.color}18`,
              color: item.color,
            }}
          >
            {item.badge}
          </span>

          <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "6px" }}>
            <button
              type="button"
              onClick={onListen}
              style={{
                background: isSpeaking ? "#ef4444" : "#f1f5f9",
                color: isSpeaking ? "#ffffff" : "#334155",
                border: "1px solid #cbd5e1",
                borderRadius: "8px",
                padding: "4px 10px",
                fontSize: "11.5px",
                fontWeight: 600,
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: "4px",
                whiteSpace: "nowrap",
              }}
              title={bi("अलर्ट सुनें", "Listen to alert")}
            >
              {isSpeaking ? <Square size={12} /> : <Volume2 size={12} />}
              <span>{isSpeaking ? bi("रोकें", "Stop") : bi("सुनें", "Listen")}</span>
            </button>

            {item.action && (
              <button
                type="button"
                className="ref-alert-action-btn"
                onClick={onAction}
                style={{
                  background: item.color,
                  color: "#ffffff",
                  border: "none",
                  borderRadius: "8px",
                  padding: "4px 12px",
                  fontSize: "11.5px",
                  fontWeight: 600,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px",
                }}
              >
                <ArrowRight size={12} />
                <span>{item.action.label}</span>
              </button>
            )}

            {!isRead && (
              <button
                type="button"
                className="ref-alert-dismiss-btn"
                onClick={onMarkRead}
                style={{
                  background: "#ffffff",
                  border: "1px solid #cbd5e1",
                  borderRadius: "8px",
                  padding: "4px 8px",
                  fontSize: "11.5px",
                  cursor: "pointer",
                  color: "#475569",
                  display: "inline-flex",
                  alignItems: "center",
                }}
                title={bi("पढ़ा हुआ चिह्नित करें", "Mark as read")}
              >
                <CheckCircle size={12} />
              </button>
            )}

            <button
              type="button"
              className="ref-alert-dismiss-btn"
              onClick={onDismiss}
              style={{
                background: "#ffffff",
                border: "1px solid #fecaca",
                borderRadius: "8px",
                padding: "4px 8px",
                fontSize: "11.5px",
                cursor: "pointer",
                color: "#dc2626",
                display: "inline-flex",
                alignItems: "center",
              }}
              title={bi("अलर्ट हटाएं", "Delete alert")}
            >
              <Trash2 size={12} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AlertsPage({
  t: _t,
  alerts,
  readAlertIds,
  onMarkAsRead,
  onDismiss,
  onClearAll,
  onNavigate,
  onToast,
  farm,
  farmer,
  farms = [],
  selectedFarmId,
  onSelectFarm,
  reminders = [],
  onCompleteReminder,
}: AlertsPageProps) {
  const { language } = useLanguage();
  const isHindi = language === "hi";
  const bi = (hi: string, en: string) => (isHindi ? hi : en);

  const activeFarm = farms.find((f) => f.id === selectedFarmId) || farm || farms[0];
  const [filter, setFilter] = useState<AlertFilter>("all");
  const [speakingAlertId, setSpeakingAlertId] = useState<string | null>(null);
  const [sprayDecision, setSprayDecision] = useState<SprayDecisionResult | null>(null);
  const [pushStatus, setPushStatus] = useState<NotificationPermission>(() =>
    typeof window !== "undefined" && "Notification" in window ? Notification.permission : "default"
  );

  // Read weather and the spray decision from the one shared snapshot endpoint.
  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      let coords = resolveFarmCoordinates(activeFarm, farmer);
      if (!coords) {
        const place = [activeFarm?.village, activeFarm?.district, activeFarm?.state, farmer.village, farmer.district, farmer.state]
          .map((v) => (typeof v === "string" ? v.trim() : ""))
          .filter(Boolean)
          .join(", ");
        if (!place) return;
        try {
          const found = await api.weather.geocode(place);
          const lat = Number(found?.latitude);
          const lon = Number(found?.longitude);
          if (Number.isFinite(lat) && Number.isFinite(lon) && (lat !== 0 || lon !== 0)) {
            coords = { lat, lon, name: activeFarm?.name || found.name || "Farm Location", locationStr: place, state: activeFarm?.state || farmer.state || "India" };
          } else {
            return;
          }
        } catch {
          return;
        }
      }
      if (!coords) return;
      return api.weather.get(coords.lat, coords.lon, isHindi ? "hi" : "en");
    };
    run()
      .then((res) => {
        if (!cancelled && res?.spray) {
          setSprayDecision(res.spray);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      stopNaturalSpeech();
    };
  }, [activeFarm?.id, activeFarm?.latitude, activeFarm?.longitude, activeFarm?.village, activeFarm?.district, activeFarm?.state, farmer.village, farmer.district, farmer.state, isHindi]);

  const effectiveAlerts = (alerts || []).filter((a) => !a.dismissed);
  const remindersCount = effectiveAlerts.filter((a) => a.type === "reminder").length;
  const alertsCount = effectiveAlerts.filter((a) => a.type === "alert").length;
  const visibleItems = effectiveAlerts.filter(
    (item) => filter === "all" || (filter === "reminders" ? item.type === "reminder" : item.type === "alert")
  );

  const isAlertRead = (id: string) =>
    readAlertIds.has(id) || effectiveAlerts.find((a) => a.id === id)?.read === true;

  const handlePersistMarkAsRead = (id: string) => {
    onMarkAsRead(id);
  };

  const handlePersistMarkAllAsRead = () => {
    effectiveAlerts.forEach((a) => {
      if (!isAlertRead(a.id)) onMarkAsRead(a.id);
    });
    onToast?.(bi("सभी अलर्ट पढ़े हुए चिह्नित किए गए", "All alerts marked as read"));
  };

  const handlePersistDismiss = (id: string) => {
    onDismiss(id);
  };

  const handlePersistClearAll = () => {
    onClearAll?.();
  };

  const handleAction = (item: AIFarmAlert) => {
    handlePersistMarkAsRead(item.id);
    if (!item.action) return;
    if (item.action.type === "ask_ai") {
      onNavigate?.("assistant", item.action.query);
      return;
    }
    const route = ACTION_ROUTES[item.action.type];
    if (route) onNavigate?.(route);
  };

  const handleListenAlert = async (id: string, textToSpeak: string) => {
    if (speakingAlertId === id) {
      stopNaturalSpeech();
      setSpeakingAlertId(null);
      return;
    }

    stopNaturalSpeech();
    setSpeakingAlertId(id);
    try {
      await speakNatural({
        text: textToSpeak,
        language: isHindi ? "hi" : "en",
        isOnline: typeof navigator !== "undefined" ? navigator.onLine : true,
        onStart: () => setSpeakingAlertId(id),
        onEnd: () => setSpeakingAlertId(null),
        onError: () => setSpeakingAlertId(null),
      });
    } catch {
      setSpeakingAlertId(null);
    }
  };

  const handleRequestPush = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      onToast?.(bi("यह ब्राउज़र पुश नोटिफिकेशन का समर्थन नहीं करता", "Browser does not support notifications"));
      return;
    }

    try {
      const permission = await Notification.requestPermission();
      setPushStatus(permission);
      if (permission === "granted") {
        onToast?.(bi(
          "पुश नोटिफिकेशन सक्रिय! आपको मौसम व छिड़काव अलर्ट प्राप्त होंगे।",
          "Push notifications enabled! You will receive weather & spray alerts."
        ));
        try {
          new Notification(bi("किसान साथी अलर्ट सक्रिय", "Farm AI Alerts Active"), {
            body: bi(
              "मौसम व कीटनाशक छिड़काव के लिए अनुकूल समय की सूचना प्राप्त होगी।",
              "You will receive real-time micro-weather & spray window advisories."
            ),
            icon: "/favicon.ico",
          });
        } catch {
          // Silent fallback for notification constructor
        }
      } else {
        onToast?.(bi("नोटिफिकेशन अनुमति अस्वीकृत की गई", "Notification permission denied"));
      }
    } catch (e) {
      console.warn("Notification permission error:", e);
    }
  };

  const heroTheme = sprayDecision ? SPRAY_HERO_THEMES[sprayDecision.overallStatus] : null;
  const sprayChips = sprayDecision
    ? [
        {
          icon: <Wind size={13} />,
          text: `${bi("हवा", "Wind")}: ${sprayDecision.windFactor.value} ${sprayDecision.windFactor.unit} (${
            sprayDecision.windFactor.status === "optimal" ? bi("शांत", "Safe") : bi("ड्रिफ्ट खतरा", "Drift Risk")
          })`,
        },
        {
          icon: <CloudRain size={13} />,
          text: `${bi("वर्षा", "Rain")}: ${sprayDecision.rainFactor.value} ${sprayDecision.rainFactor.unit} (${
            sprayDecision.rainFactor.status === "optimal" ? bi("शुष्क", "Dry") : bi("धुलन खतरा", "Washout")
          })`,
        },
        {
          icon: <Thermometer size={13} />,
          text: `${bi("तापमान", "Temp")}: ${sprayDecision.tempFactor.value}°C (${
            sprayDecision.tempFactor.status === "optimal" ? bi("अनुकूल", "Optimal") : bi("झुलसन", "Scorch")
          })`,
        },
      ]
    : [];

  return (
    <div className="ref-alerts-container universal-page-layout">
      <PageHeader
        title={bi("अलर्ट", "Alerts")}
        subtitle={bi(
          "आपके खेत के लिए चेतावनी",
          "Warnings for your farm"
        )}
        icon={<Bell size={22} />}
        
        action={
          pushStatus !== "granted" ? (
            <Button variant="outline" size="sm" onClick={handleRequestPush} icon={<Bell size={14} />}>
              {bi("पुश अलर्ट चालू करें", "Enable Push Alerts")}
            </Button>
          ) : (
            <Badge variant="success" icon={<CheckCircle size={13} />}>
              {bi("पुश नोटिफिकेशन सक्रिय", "Push Active")}
            </Badge>
          )
        }
      />

      {farms.length > 1 && onSelectFarm && (
        <FarmTabBar
          farms={farms}
          selectedFarmId={activeFarm?.id}
          onSelectFarm={onSelectFarm}
          isHindi={isHindi}
        />
      )}

      {(reminders || []).length > 0 && (
        <section className="panel" style={{ marginBottom: "14px" }}>
          <div className="card-header-row" style={{ marginBottom: "10px" }}>
            <h3 style={{ margin: 0, fontSize: "16px", color: "#11181C", display: "flex", alignItems: "center", gap: "8px" }}>
              <CheckCircle size={18} color="#0F5132" />
              <span>{bi("याद रखने वाले काम", "Reminders")}</span>
            </h3>
            <small style={{ color: "#64748B", fontSize: "12px" }}>
              {bi("सलाह से बने, तारीख के साथ", "Made from advice, with a date")}
            </small>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {(reminders || []).slice(0, 6).map((reminder) => {
              const today = new Date().toISOString().slice(0, 10);
              const overdue = String(reminder.dueOn) < today;
              return (
                <div
                  key={reminder.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "10px",
                    padding: "10px 12px",
                    borderRadius: "12px",
                    background: overdue ? "#FEF2F2" : "#F8FAFC",
                    border: `1px solid ${overdue ? "#FECACA" : "#E2E8F0"}`,
                  }}
                >
                  <div>
                    <strong style={{ fontSize: "13.5px", color: "#11181C", display: "block" }}>{reminder.title}</strong>
                    <small style={{ fontSize: "12px", color: overdue ? "#B91C1C" : "#64748B", fontWeight: overdue ? 700 : 400 }}>
                      {new Date(`${reminder.dueOn}T00:00:00`).toLocaleDateString()}
                      {overdue ? bi(" · देर हो गई", " · overdue") : ""}
                    </small>
                  </div>
                  <button
                    type="button"
                    className="quick-action-pill"
                    onClick={() => void onCompleteReminder?.(reminder.id)}
                  >
                    <CheckCircle size={13} /> {bi("हो गया", "Done")}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {sprayDecision && heroTheme && (
        <section className="farm-banner-modern" style={{ background: heroTheme.gradient }}>
          <div className="farm-banner-meta">
            <span
              style={{
                fontSize: "11px",
                fontWeight: 600,
                letterSpacing: "1px",
                color: heroTheme.eyebrowColor,
                textTransform: "none",
              }}
            >
              {bi("आईसीआर रसायन छिड़काव निर्णय विंडो", "Can I spray today?")}
            </span>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginTop: "4px" }}>
              <span
                style={{
                  width: 14,
                  height: 14,
                  borderRadius: "50%",
                  background: heroTheme.dotColor,
                  display: "inline-block",
                  boxShadow: "0 0 10px rgba(255,255,255,0.4)",
                }}
              />
              <h2 style={{ margin: 0 }}>{bi(sprayDecision.badgeHi, sprayDecision.badgeEn)}</h2>
            </div>
            <p style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <MapPin size={13} />
              <span>
                {localizeText(activeFarm?.name, language) || bi("सभी खेत", "All farms")} ·{" "}
                {bi("मौसम आधारित सुरक्षा विश्लेषण", "Checked with today wind and rain")}
              </span>
            </p>
            <div style={{ marginTop: "12px", display: "flex", gap: "10px", flexWrap: "wrap" }}>
              {sprayChips.map((chip, idx) => (
                <span key={idx} style={HERO_CHIP_STYLE}>
                  {chip.icon} {chip.text}
                </span>
              ))}
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "16px", flexWrap: "wrap" }}>
            <div className="farm-banner-stat-box">
              <div>
                <small style={{ display: "block", color: "#a7f3d0", fontSize: "11px", fontWeight: 600 }}>
                  {bi("छिड़काव अनुकूलता", "Spray score")}
                </small>
                <div className="farm-banner-big-num">{sprayDecision.feasibilityScore}%</div>
              </div>
            </div>

            <button
              type="button"
              className={speakingAlertId === "spray-decision" ? "btn-sm btn-danger" : "btn-sm hero-banner-btn-white"}
              onClick={() =>
                void handleListenAlert(
                  "spray-decision",
                  isHindi
                    ? `${sprayDecision.badgeHi}। ${sprayDecision.advisoryHi}`
                    : `${sprayDecision.badgeEn}. ${sprayDecision.advisoryEn}`
                )
              }
            >
              {speakingAlertId === "spray-decision" ? <Square size={14} /> : <Volume2 size={14} />}
              <span>
                {speakingAlertId === "spray-decision"
                  ? bi("रोकें", "Stop Audio")
                  : bi("छिड़काव सलाह सुनें", "Listen Advice")}
              </span>
            </button>
          </div>
        </section>
      )}

      {sprayDecision && (
        <div className="universal-metric-grid">
          <MetricCard
            variant="emerald"
            icon={<ShieldCheck size={20} />}
            label={bi("स्प्रे", "Can I spray?")}
            value={`${sprayDecision.feasibilityScore}%`}
            subtext={bi(sprayDecision.badgeHi, sprayDecision.badgeEn)}
          />
          <MetricCard
            variant="mint"
            icon={<Wind size={20} />}
            label={bi("हवा", "Wind")}
            value={`${sprayDecision.windFactor.value} ${sprayDecision.windFactor.unit}`}
            subtext={
              sprayDecision.windFactor.status === "optimal"
                ? bi("शांत (ड्रिफ्ट मुक्त)", "Good — spray will not drift away")
                : bi("ड्रिफ्ट जोखिम सावधानी", "Wind is high — spray can drift")
            }
          />
          <MetricCard
            variant="blue"
            icon={<CloudRain size={20} />}
            label={bi("बारिश", "Rain")}
            value={`${sprayDecision.rainFactor.value} ${sprayDecision.rainFactor.unit}`}
            subtext={
              sprayDecision.rainFactor.status === "optimal"
                ? bi("शुष्क (>6h सुरक्षा)", "No rain — spray will stay on leaves")
                : bi("धुलने का जोखिम", "Rain can wash off the spray")
            }
          />
          <MetricCard
            variant="amber"
            icon={<Bell size={20} />}
            label={bi("अलर्ट", "Alerts")}
            value={`${effectiveAlerts.length} ${bi("अलर्ट्स", "Alerts")}`}
            subtext={`${alertsCount} ${bi("अत्यावश्यक", "Urgent")} · ${remindersCount} ${bi("रिमांडर", "Reminders")}`}
          />
        </div>
      )}

      {sprayDecision && <SprayWindowCard sprayDecision={sprayDecision} isHindi={isHindi} />}

      <div
        className="ref-ai-banner-pill"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: "8px",
          background: "#ffffff",
          border: "1px solid #e2e8f0",
          borderRadius: "14px",
          padding: "10px 16px",
        }}
      >
        <SegmentedControl
          activeId={filter}
          onChange={(f) => setFilter(f as AlertFilter)}
          options={[
            { id: "all", label: bi("सभी", "All"), count: effectiveAlerts.length },
            { id: "reminders", label: bi("रिमांडर", "Reminders"), count: remindersCount },
            { id: "alerts", label: bi("अलर्ट", "Alerts"), count: alertsCount },
          ]}
        />

        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          {effectiveAlerts.some((a) => !isAlertRead(a.id)) && (
            <button
              type="button"
              className="ref-mark-all-btn"
              onClick={handlePersistMarkAllAsRead}
              style={{
                background: "#ecfdf5",
                color: "#059669",
                border: "1px solid #a7f3d0",
                borderRadius: "8px",
                padding: "5px 12px",
                fontSize: "12px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              {bi("सभी पढ़े", "Mark all read")}
            </button>
          )}
          {effectiveAlerts.length > 0 && onClearAll && (
            <button
              type="button"
              onClick={handlePersistClearAll}
              style={{
                background: "#fee2e2",
                color: "#b91c1c",
                border: "1px solid #fecaca",
                borderRadius: "8px",
                padding: "5px 12px",
                fontSize: "12px",
                fontWeight: 600,
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: "4px",
              }}
              title={bi("सभी अलर्ट हटाएं", "Clear all alerts")}
            >
              <Trash2 size={13} />
              <span>{bi("सभी हटाएं", "Clear All")}</span>
            </button>
          )}
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
        {visibleItems.length === 0 ? (
          <EmptyState
            icon={<CheckCircle size={36} color="#10b981" />}
            title={bi("इस श्रेणी में कोई सक्रिय अलर्ट नहीं है", "No active alerts in this category")}
            message={bi(
              "आपकी फसलें और कृषि टेलीमेट्री सामान्य व सुरक्षित स्थिति में हैं।",
              "Your crops and farm telemetry are in optimal condition."
            )}
          />
        ) : (
          visibleItems.map((it) => (
            <AlertCard
              key={it.id}
              item={it}
              isRead={isAlertRead(it.id)}
              isSpeaking={speakingAlertId === it.id}
              isHindi={isHindi}
              onListen={() => void handleListenAlert(it.id, `${it.title}। ${it.desc}`)}
              onAction={() => handleAction(it)}
              onMarkRead={() => handlePersistMarkAsRead(it.id)}
              onDismiss={() => handlePersistDismiss(it.id)}
            />
          ))
        )}
      </div>
    </div>
  );
}
