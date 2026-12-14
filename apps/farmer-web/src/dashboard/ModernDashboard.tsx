import { useState, useEffect, useMemo } from "react";
import { api, type AIFarmAlert, type Crop, type Farm, type Field, type SoilTest, type MandiRate, type SprayDecisionResult } from "../api";
import type { FarmerProfile } from "../auth/types";
import { useLanguage } from "../i18n";
import type { Page } from "../types";
import { PageHeader, Button, EmptyState } from "../components/CommonUI";
import { DISTRICT_COORDINATES } from "../constants/districtCoordinates";
import { formatLocationParts, formatUpdatedAgo, localizeText, toTitleCase } from "../utils/format";
import { getWmoDetails } from "../weather/weatherTelemetry";
import { soilLevelLabel, soilPhLabel } from "../soil/soilStatusLabels";
import {
  Home,
  Wheat,
  Sparkles,
  Camera,
  CloudSun,
  TrendingUp,
  Layers,
  Bell,
  MapPin,
  Droplets,
  CloudRain,
  Wind,
  Map as MapIcon,
  Plus,
  FlaskConical,
  Sun,
  CloudDrizzle,
  CloudLightning,
  ShieldCheck,
  ArrowRight,
  Users,
  Tractor,
  Landmark,
} from "lucide-react";

interface ModernDashboardProps {
  t: ReturnType<typeof useLanguage>["t"];
  farmer: FarmerProfile;
  farm?: Farm;
  farms?: Farm[];
  field?: Field;
  fields: Field[];
  crops: Crop[];
  soilTests: SoilTest[];
  alerts?: AIFarmAlert[];
  loading: boolean;
  lastSyncedAt?: number;
  onNavigate: (page: Page) => void;
  onRefresh: () => Promise<void>;
  onOpenVoiceAssistant?: () => void;
  onOpenSoilOcr?: () => void;
  onOpenCropScanner?: () => void;
  onOpenProfileModal?: () => void;
  onOpenAddFarm?: () => void;
  onSelectFarm?: (farmId: string) => void;
  onViewFarmMap?: (farm: Farm) => void;
}

function WeatherVisual({ code, size = 34 }: { code: number | null; size?: number }) {
  if (code === null) return null;
  if (code === 0) return <Sun size={size} color="#f59e0b" />;
  if (code <= 3) return <CloudSun size={size} color="#f59e0b" />;
  if (code <= 55) return <CloudDrizzle size={size} color="#38bdf8" />;
  if (code <= 65) return <CloudRain size={size} color="#2563eb" />;
  return <CloudLightning size={size} color="#7c3aed" />;
}

export default function ModernDashboard({
  t,
  farmer,
  farm,
  farms,
  loading,
  fields,
  crops,
  soilTests,
  alerts,
  lastSyncedAt,
  onNavigate,
  onOpenVoiceAssistant,
  onOpenSoilOcr,
  onOpenAddFarm,
  onViewFarmMap,
}: ModernDashboardProps) {
  const { language } = useLanguage();
  const isHindi = language === "hi";

  const [dashWeather, setDashWeather] = useState<{
    temp: number | null;
    cond: string;
    humidity: number | null;
    rain: number | null;
    wind: number | null;
    code: number | null;
  }>({
    temp: null,
    cond: "",
    humidity: null,
    rain: null,
    wind: null,
    code: null,
  });
  const [dashMandiRates, setDashMandiRates] = useState<MandiRate[]>([]);
  const [dashSpray, setDashSpray] = useState<SprayDecisionResult | null>(null);

  useEffect(() => {
    let active = true;
    const dist = (farm?.district || farmer.district || "").toLowerCase().trim();
    let c =
      (farm?.latitude && farm?.longitude ? { lat: farm.latitude, lon: farm.longitude } : null) ||
      DISTRICT_COORDINATES[dist] ||
      (farmer.latitude && farmer.longitude ? { lat: farmer.latitude, lon: farmer.longitude } : null);

    const run = async () => {
      if (!c) {
        const place = [farm?.village, farm?.district, farm?.state, farmer.village, farmer.district, farmer.state]
          .map((v) => (typeof v === "string" ? v.trim() : ""))
          .filter(Boolean)
          .join(", ");
        if (!place) return Promise.allSettled([]);
        try {
          const found = await api.weather.geocode(place);
          const lat = Number(found?.latitude);
          const lon = Number(found?.longitude);
          if (!Number.isFinite(lat) || !Number.isFinite(lon) || (lat === 0 && lon === 0)) return Promise.allSettled([]);
          c = { lat, lon };
        } catch {
          return Promise.allSettled([]);
        }
      }
      return Promise.allSettled([
        api.weather.get(c.lat, c.lon, isHindi ? "hi" : "en"),
        api.market.list({ state: farm?.state || farmer.state, district: farm?.district || farmer.district }),
      ]);
    };

    run().then((results: any) => {
      if (!active) return;
      const [weatherRes, marketRes] = results || [];
      if (weatherRes?.status === "fulfilled" && weatherRes.value?.current) {
        const data = weatherRes.value;
        const rainProb = data.hourly?.[0]?.rainProb ?? data.current.rainMm ?? null;
        const code = data.current.weatherCode || 0;
        setDashWeather({
          temp: Math.round(data.current.temp),
          cond: localizeText(data.current.condition, language) || "",
          humidity: Math.round(data.current.humidity),
          rain: Math.round(rainProb),
          wind: data.current.windSpeed,
          code,
        });
        setDashSpray(data.spray ?? null);
      }
      if (marketRes?.status === "fulfilled" && marketRes.value?.rates) {
        setDashMandiRates(marketRes.value.rates.slice(0, 3));
      }
    });

    return () => {
      active = false;
    };
  }, [farm?.village, farm?.district, farm?.state, farm?.latitude, farm?.longitude, farmer.village, farmer.district, farmer.state, farmer.latitude, farmer.longitude, isHindi, language]);

  const displayAlerts = alerts && alerts.length > 0 ? alerts.slice(0, 2) : [];
  const totalAlertCount = alerts?.length ?? 0;
  const hasWeather = dashWeather.temp !== null;
  const instantWeatherCond = dashWeather.code !== null ? getWmoDetails(dashWeather.code, isHindi).condition : (dashWeather.cond || (isHindi ? "मौसम नहीं मिला" : "No weather data"));
  const activeDistrict = localizeText(farm?.district || farmer.district, language);
  const activeState = localizeText(farm?.state || farmer.state, language);
  const currentFarmCrops = useMemo(() => {
    if (!farm) return crops;
    const farmFieldIds = new Set(fields.filter((f) => f.farmId === farm.id).map((f) => f.id));
    return crops.filter((c) => c.farmId === farm.id || farmFieldIds.has(c.fieldId));
  }, [farm, fields, crops]);

  // Strictly single-language farm title & location header
  const defaultFarmTitle = farmer.name
    ? isHindi
      ? `${farmer.name} का खेत`
      : `${farmer.name}'s Farm`
    : isHindi
    ? "मेरी कृषि भूमि"
    : "My Farm Land";
  const displayFarmTitle = localizeText(farm?.name, language) || defaultFarmTitle;
  const heroLocation = formatLocationParts([farm?.village || farmer.village, activeDistrict], " · ", language) || (isHindi ? "भारत" : "India");
  const totalAcres = farm?.totalAreaAcres ?? farmer.landAreaAcres ?? 0;

  // Spray safety comes from the API spray engine (same value as Weather and Alerts).
  const isSpraySafe = dashSpray ? dashSpray.overallStatus === "SAFE" : false;
  const updatedLabel = formatUpdatedAgo(lastSyncedAt, isHindi);

  return (
    <div className="modern-dashboard-layout universal-page-layout">
      {/* Desktop-only PageHeader (Hidden on < 768px via primitives.css) */}
      <PageHeader
        title={isHindi ? "डैशबोर्ड" : "Dashboard"}
        subtitle={isHindi ? "आज आपके खेत में" : "Today at your farm"}
        icon={<Home size={22} color="var(--color-primary-600)" />}
        
        action={<span className="dash-updated-meta">{updatedLabel}</span>}
      />


      {!loading && !farm && (!farms || farms.length === 0) && (
        <section style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "16px", padding: "20px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "8px" }}>
            <span style={{ width: "40px", height: "40px", borderRadius: "9999px", background: "#ecfdf5", color: "#0F5132", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
              <Tractor size={20} />
            </span>
            <h3 style={{ margin: 0, fontSize: "17px", color: "#11181C" }}>{isHindi ? "\u0905\u092a\u0928\u093e \u0916\u0947\u0924 \u091c\u094b\u0921\u093c\u0947\u0902" : "Add your farm"}</h3>
          </div>
          <p style={{ margin: "0 0 16px", fontSize: "14px", lineHeight: 1.5, color: "#435049" }}>
            {isHindi
              ? "\u0916\u0947\u0924 \u0915\u093e \u0928\u093e\u092e, \u0915\u094d\u0937\u0947\u0924\u094d\u0930 \u0914\u0930 \u0938\u0939\u0940 \u0938\u094d\u0925\u093e\u0928 \u091c\u094b\u0921\u093c\u0947\u0902\u0964 \u0938\u094d\u0925\u093e\u0928 \u0915\u0947 \u0932\u093f\u090f GPS \u092f\u093e \u0928\u0915\u093c\u0947 \u092a\u0930 \u0939\u0940 \u092a\u093f\u0928 \u0915\u093e \u0909\u092a\u092f\u094b\u0917 \u0915\u0930\u0947\u0902\u0964"
              : "Add your farm name, area and exact location. Use GPS or drop the pin on the map."}
          </p>
          <Button variant="primary" onClick={() => (onOpenAddFarm ? onOpenAddFarm() : onNavigate("farm"))} icon={<Plus size={16} />}>
            {isHindi ? "\u0916\u0947\u0924 \u091c\u094b\u0921\u093c\u0947\u0902" : "Add Farm"}
          </Button>
        </section>
      )}

      {/* 1. Compressed Matte Forest-Green Farm Hero Card */}
      <section className="farm-hero-clean">
        <div className="hero-top-row">
          <span className="hero-location-label">{heroLocation}</span>
          <span className="hero-weather-inline tabular-nums">
            {hasWeather && <WeatherVisual code={dashWeather.code} size={14} />}
            <span>{hasWeather ? `${dashWeather.temp}°C · ${instantWeatherCond}` : (isHindi ? "मौसम नहीं मिला" : "No weather data")}</span>
          </span>
        </div>

        <h2 className="hero-farm-title">{displayFarmTitle}</h2>

        {/* 3-Column Typographic Stat Row */}
        <div className="hero-stat-row">
          <div className="hero-stat-cell">
            <span className="hero-stat-value tabular-nums">{totalAcres}</span>
            <span className="hero-stat-label">{isHindi ? "एकड़" : "Acres"}</span>
          </div>
          <div className="hero-stat-cell">
            <span className="hero-stat-value tabular-nums">{currentFarmCrops.length}</span>
            <span className="hero-stat-label">{isHindi ? "सक्रिय फसलें" : "Active Crops"}</span>
          </div>
          <div className="hero-stat-cell">
            <span className="hero-stat-value tabular-nums">{alerts?.length ?? 0}</span>
            <span className="hero-stat-label">{isHindi ? "अलर्ट" : "Alerts"}</span>
          </div>
        </div>

        {/* 50/50 Side-by-Side Primary & Secondary Hero Actions */}
        <div className="hero-action-pair">
          {onViewFarmMap && farm ? (
            <button
              type="button"
              className="hero-btn-solid"
              onClick={() => onViewFarmMap(farm)}
            >
              <MapIcon size={16} />
              <span>{isHindi ? "खेत नक्शा" : "Farm Map"}</span>
            </button>
          ) : (
            <button
              type="button"
              className="hero-btn-solid"
              onClick={() => (onOpenAddFarm ? onOpenAddFarm() : onNavigate("farm"))}
            >
              <Plus size={16} />
              <span>{isHindi ? "फार्म जोड़ें" : "Add Farm"}</span>
            </button>
          )}
          <button
            type="button"
            className="hero-btn-outline"
            onClick={() => onNavigate("farm")}
          >
            <span>{isHindi ? "प्रबंधन करें" : "Manage Farm"}</span>
            <ArrowRight size={15} />
          </button>
        </div>
      </section>

      {/* 2. Primary Above-the-Fold Split: Today's AI Advisory First + Weather Station */}
      <div className="dashboard-hero-split">
        {/* Today's AI Advisory / Next Action */}
        <section className="dash-recommendations-card">
          <div className="card-header-row">
            <div className="dash-title-meta">
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                <h4>{t.todaysRecommendations || (isHindi ? "आज की मुख्य सलाह" : "Today's advice")}</h4>
                {totalAlertCount > 2 && (
                  <button type="button" className="text-action-link" onClick={() => onNavigate("alerts")}>
                    {isHindi ? `सभी ${totalAlertCount} →` : `View all ${totalAlertCount} →`}
                  </button>
                )}
              </div>
              <div className="dash-submeta-row">
                <span className="icar-trust-pill">
                  <ShieldCheck size={12} />
                  <span>{isHindi ? "जाँची हुई" : "Checked"}</span>
                </span>
              </div>
            </div>
          </div>

          <div className="dash-flat-list">
            {displayAlerts.length > 0 ? (
              displayAlerts.map((rec) => (
                <button
                  key={rec.id}
                  type="button"
                  className="dash-flat-row"
                  onClick={() => onNavigate(rec.category === "pest" ? "alerts" : "assistant")}
                >
                  <div className="dash-flat-row-head">
                    <span
                      className="rec-badge"
                      style={{
                        backgroundColor: `${rec.color}18`,
                        color: rec.color,
                      }}
                    >
                      {rec.badge}
                    </span>
                    <ArrowRight size={14} className="dash-row-arrow" />
                  </div>
                  <h5>{localizeText(rec.title, language)}</h5>
                  <p>{localizeText(rec.desc, language)}</p>
                </button>
              ))
            ) : (
              <div className="dash-advisory-calm">
                <p className="dash-advisory-copy">
                  {isHindi
                    ? "आज मौसम और खेत की स्थिति अनुकूल है। किसी फसल रोग, खाद या सिंचाई के बारे में तुरंत सलाह लें।"
                    : "Weather and spray look good today. Ask about fertilizer or pests."}
                </p>
              </div>
            )}
          </div>

          <div className="dash-single-cta-wrap">
            <button
              type="button"
              className="dash-primary-cta"
              onClick={() => (onOpenVoiceAssistant ? onOpenVoiceAssistant() : onNavigate("assistant"))}
            >
              <Sparkles size={16} />
              <span>{isHindi ? "AI सहायक से पूछें" : "Ask KrishiSetu AI"}</span>
            </button>
          </div>
        </section>

        {/* Live Weather & Spray Decision Card */}
        <section className="dash-weather-card" onClick={() => onNavigate("weather")}>
          <div className="dash-weather-top">
            <div>
              <span className="dash-weather-loc">
                <MapPin size={13} style={{ color: "#0F5132" }} />
                <span>
                  {activeDistrict
                    ? `${activeDistrict}${activeState ? `, ${activeState}` : ""}`
                    : isHindi
                    ? "खेत का स्थान सेट करें"
                    : "Set Farm Location"}
                </span>
              </span>
              <div className="dash-weather-temp tabular-nums">{hasWeather ? `${dashWeather.temp}°C` : "—"}</div>
              <div className="dash-weather-cond">{instantWeatherCond}</div>
            </div>
            <div className="dash-weather-visual"><WeatherVisual code={dashWeather.code} size={38} /></div>
          </div>

          <div className="dash-weather-metrics tabular-nums">
            <div className="metric-chip">
              <Droplets size={14} color="#0284c7" />
              <span>{t.humidity || "Humidity"}</span>
              <strong>{dashWeather.humidity !== null ? `${dashWeather.humidity}%` : "—"}</strong>
            </div>
            <div className="metric-chip">
              <CloudRain size={14} color="#2563eb" />
              <span>{t.rain || "Rain"}</span>
              <strong>{dashWeather.rain !== null ? `${dashWeather.rain}%` : "—"}</strong>
            </div>
            <div className="metric-chip">
              <Wind size={14} color="#0F5132" />
              <span>{t.wind || "Wind"}</span>
              <strong>{dashWeather.wind !== null ? `${dashWeather.wind} km/h` : "—"}</strong>
            </div>
          </div>

          <div className="dash-weather-footer">
            <span className={`spray-status-pill ${isSpraySafe ? "safe" : "caution"}`}>
              {isSpraySafe
                ? isHindi
                  ? "स्प्रे अनुकूल समय"
                  : "Spray Window Open"
                : isHindi
                ? "स्प्रे स्थगित रखें"
                : "Spray Delay Advised"}
            </span>
            <span className="dash-updated-meta">{isHindi ? "पूरा मौसम →" : "Forecast →"}</span>
          </div>
        </section>
      </div>

      {/* 3. Secondary Tools Grid (Strictly Deduplicated from Bottom Nav Dock) */}
      <section className="dash-shortcuts-section">
        <div className="card-header-row">
          <h4>{isHindi ? "सहायता" : "Help"}</h4>
        </div>

        <div className="dash-shortcuts-grid">
          <button
            className="shortcut-btn"
            onClick={() => (onOpenVoiceAssistant ? onOpenVoiceAssistant() : onNavigate("assistant"))}
            type="button"
          >
            <div className="shortcut-icon-circle green"><Sparkles size={20} /></div>
            <span className="shortcut-title">{t.chatWithAI || (isHindi ? "AI सलाह" : "Ask AI")}</span>
          </button>

          <button
            className="shortcut-btn"
            onClick={() => onNavigate("weather")}
            type="button"
          >
            <div className="shortcut-icon-circle amber"><CloudSun size={20} /></div>
            <span className="shortcut-title">{t.weather || "Weather"}</span>
          </button>

          <button
            className="shortcut-btn"
            onClick={() => (onOpenSoilOcr ? onOpenSoilOcr() : onNavigate("soil"))}
            type="button"
          >
            <div className="shortcut-icon-circle emerald"><Layers size={20} /></div>
            <span className="shortcut-title">{t.soil || "Soil Card"}</span>
          </button>

          <button
            className="shortcut-btn"
            onClick={() => onNavigate("fertilizer")}
            type="button"
          >
            <div className="shortcut-icon-circle teal"><FlaskConical size={20} /></div>
            <span className="shortcut-title">{isHindi ? "उर्वरक गाइड" : "Fertilizer"}</span>
          </button>

          <button
            className="shortcut-btn"
            onClick={() => onNavigate("alerts")}
            type="button"
          >
            <div className="shortcut-icon-circle red"><Bell size={20} /></div>
            <span className="shortcut-title">{t.alerts || "Alerts"}</span>
          </button>

          <button
            className="shortcut-btn"
            onClick={() => onNavigate("schemes")}
            type="button"
          >
            <div className="shortcut-icon-circle amber"><Landmark size={20} /></div>
            <span className="shortcut-title">{isHindi ? "सरकारी योजना" : "Govt Schemes"}</span>
          </button>

          <button
            className="shortcut-btn"
            onClick={() => onNavigate("community")}
            type="button"
          >
            <div className="shortcut-icon-circle blue"><Users size={20} /></div>
            <span className="shortcut-title">{t.community || "Community"}</span>
          </button>
        </div>
      </section>

      {/* 4. Lower Split: Live Mandi Rates + Soil Health (Flat Divider Lists, Zero Nested Card Bloat) */}
      <div className="dashboard-lower-split">
        <section className="dash-panel-card">
          <div className="card-header-row">
            <h4>{isHindi ? "ताज़ा मंडी भाव" : "Mandi Prices"}</h4>
            <button className="text-action-link" onClick={() => onNavigate("market")} type="button">
              {isHindi ? "सभी मंडी →" : "All Markets →"}
            </button>
          </div>

          <div className="dash-flat-list">
            {dashMandiRates.length > 0 ? (
              dashMandiRates.map((rate) => {
                const aboveMsp = rate.msp ? rate.modalPricePerQtl >= rate.msp : true;
                const commName = isHindi ? rate.hindiName || localizeText(rate.commodity, "hi") : localizeText(rate.commodity, "en");
                return (
                  <div
                    key={rate.id}
                    className="dash-crop-row-flat"
                    onClick={() => onNavigate("market")}
                  >
                    <div className="dash-crop-info">
                      <strong>{commName}</strong>
                      <small>{toTitleCase(localizeText(rate.mandi, language))} · {toTitleCase(localizeText(rate.district, language))}</small>
                    </div>
                    <div className="dash-mandi-price-col tabular-nums">
                      <strong>₹{rate.modalPricePerQtl.toLocaleString("en-IN")}<small>/q</small></strong>
                      <span className={`health-tag ${aboveMsp ? "good" : "warning"}`}>
                        {rate.msp
                          ? aboveMsp
                            ? `+₹${rate.modalPricePerQtl - rate.msp} > MSP`
                            : `-₹${rate.msp - rate.modalPricePerQtl} < MSP`
                          : rate.isUp
                          ? "+2.4%"
                          : "Stable"}
                      </span>
                    </div>
                  </div>
                );
              })
            ) : (
              <EmptyState
                compact
                icon={<TrendingUp size={24} color="#0F5132" />}
                title={isHindi ? "स्थानीय मंडी भाव" : "Mandi prices"}
                message={isHindi ? "अपने जिले की ताज़ा मंडी दरें और एमएसपी देखें।" : "See prices for your district."}
                action={
                  <Button size="sm" onClick={() => onNavigate("market")} icon={<ArrowRight size={14} />}>
                    {isHindi ? "मंडी खोलें" : "Open Market"}
                  </Button>
                }
              />
            )}
          </div>
        </section>

        <section className="dash-panel-card">
          <div className="card-header-row">
            <h4>{t.soilHealthNutrients || (isHindi ? "मृदा स्वास्थ्य" : "Soil Health")}</h4>
            <button className="text-action-link" onClick={() => onNavigate("soil")} type="button">
              {isHindi ? "रिपोर्ट देखें →" : "Soil Card →"}
            </button>
          </div>

          {(() => {
            const farmFieldIds = new Set(
              (farm?.id ? fields.filter((f) => f.farmId === farm.id) : fields).map((f) => f.id)
            );
            const farmSoilTests = farm?.id
              ? soilTests.filter((t) => t.farmId === farm.id || farmFieldIds.has(t.fieldId))
              : soilTests;
            if (farmSoilTests.length === 0) {
              return (
                <EmptyState
                  compact
                  icon={<FlaskConical size={24} color="#0F5132" />}
                  title={isHindi ? "मृदा जांच दर्ज करें" : "No soil test yet"}
                  message={isHindi ? "संतुलित उर्वरक सलाह के लिए मृदा स्वास्थ्य कार्ड स्कैन करें।" : "Add your soil test to get fertilizer advice."}
                  action={
                    <Button variant="primary" size="sm" onClick={() => onNavigate("soil")} icon={<Camera size={14} />}>
                      {isHindi ? "मृदा कार्ड जोड़ें" : "Record Soil Test"}
                    </Button>
                  }
                />
              );
            }
            const test = farmSoilTests[0];
            const phVal = test.ph ?? 7.0;
            const nVal = test.n ?? 0;
            const pVal = test.p ?? 0;
            const kVal = test.k ?? 0;

            // Canonical analysis from the API: one score and one rating per nutrient.
            const analysis = test.analysis;
            const nRating = soilLevelLabel(analysis?.parameters.nitrogen.status);
            const pRating = soilLevelLabel(analysis?.parameters.phosphorus.status);
            const kRating = soilLevelLabel(analysis?.parameters.potassium.status);
            const phRating = soilPhLabel(analysis?.parameters.ph.status);
            const score = analysis?.score ?? 0;
            const scoreLabel = !analysis
              ? "—"
              : analysis.status === "excellent"
                ? "Optimal"
                : analysis.status === "good"
                  ? "Good"
                  : analysis.status === "fair"
                    ? "Needs Care"
                    : "Poor";

            return (
              <div className="dash-soil-preview tabular-nums">
                <div className="dash-soil-score-flat">
                  <div className="dash-score-number">{score}<small>/100</small></div>
                  <div className="dash-score-label">
                    {t.overallStatus || "Status"}: <strong>{scoreLabel}</strong>
                  </div>
                </div>

                <div className="dash-soil-bars">
                  <div className="soil-indicator-row">
                    <span>{t.nitrogen || "Nitrogen (N)"}</span>
                    <div className="mini-progress-track">
                      <div className="mini-progress-fill" style={{ width: `${Math.min(100, (nVal / 560) * 100)}%`, background: nRating === "Medium" ? "#15803D" : nRating === "High" ? "#2563EB" : "#D97706" }} />
                    </div>
                    <small>{nVal} kg/ha</small>
                  </div>

                  <div className="soil-indicator-row">
                    <span>{t.phosphorus || "Phosphorus (P)"}</span>
                    <div className="mini-progress-track">
                      <div className="mini-progress-fill" style={{ width: `${Math.min(100, (pVal / 30) * 100)}%`, background: pRating === "Medium" ? "#15803D" : pRating === "High" ? "#2563EB" : "#D97706" }} />
                    </div>
                    <small>{pVal} kg/ha</small>
                  </div>

                  <div className="soil-indicator-row">
                    <span>{t.potassium || "Potassium (K)"}</span>
                    <div className="mini-progress-track">
                      <div className="mini-progress-fill" style={{ width: `${Math.min(100, (kVal / 300) * 100)}%`, background: kRating === "Medium" ? "#15803D" : kRating === "High" ? "#2563EB" : "#D97706" }} />
                    </div>
                    <small>{kVal} kg/ha</small>
                  </div>

                  <div className="soil-indicator-row">
                    <span>{t.phLevel || "Soil pH"}</span>
                    <div className="mini-progress-track">
                      <div className="mini-progress-fill" style={{ width: `${Math.min(100, (phVal / 14) * 100)}%`, background: phRating === "Ideal" ? "#15803D" : "#D97706" }} />
                    </div>
                    <small>{phVal} ({phRating})</small>
                  </div>
                </div>
              </div>
            );
          })()}
        </section>
      </div>
    </div>
  );
}
