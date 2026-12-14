import { useMemo, type CSSProperties } from "react";
import {
  Wheat,
  MapPin,
  Thermometer,
  Droplets,
  Wind,
  CloudRain,
  Tractor,
  AlertTriangle,
  Sprout,
  ShieldCheck,
  CheckCircle,
  Ban,
  Bell,
  CloudSun,
  Sun,
  FlaskConical,
} from "lucide-react";
import { PageHeader, PanelHeader, FarmTabBar, MetricCard } from "../components/CommonUI";
import type { Farm, Field, Crop } from "../api";
import type { FarmerProfile } from "../auth/types";
import { useLanguage } from "../i18n";
import type { Page } from "../types";
import { renderWeatherIcon } from "./weatherTelemetry";
import { useFarmWeather } from "./useFarmWeather";
import { localizeText } from "../utils/format";

export { getWmoDetails, renderWeatherIcon } from "./weatherTelemetry";

export interface WeatherPageProps {
  t: ReturnType<typeof useLanguage>["t"];
  farmer: FarmerProfile;
  farms?: Farm[];
  fields?: Field[];
  crops?: Crop[];
  selectedFarmId?: string;
  onSelectFarm?: (id: string) => void;
  onToast?: (msg: string) => void;
  onNavigate?: (page: Page, query?: string) => void;
}

const BANNER_CHIP_STYLE: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: "5px",
  background: "rgba(255,255,255,0.15)",
  padding: "4px 10px",
  borderRadius: "8px",
  fontSize: "12px",
  color: "#ffffff",
};

function WeatherPage({
  t,
  farmer,
  farms = [],
  fields = [],
  crops = [],
  selectedFarmId = "",
  onSelectFarm,
  onNavigate,
}: WeatherPageProps) {
  const { language } = useLanguage();
  const isHindi = language === "hi";

  const currentFarm = useMemo(
    () => (selectedFarmId ? farms.find((f) => f.id === selectedFarmId) : farms[0]),
    [farms, selectedFarmId]
  );

  const currentCrop = useMemo(() => {
    if (!crops.length || !currentFarm) return undefined;
    const farmFieldIds = new Set(fields.filter((f) => f.farmId === currentFarm.id).map((f) => f.id));
    return crops.find((c) => c.farmId === currentFarm.id || farmFieldIds.has(c.fieldId));
  }, [crops, fields, currentFarm]);

  const {
    currentCoords,
    hasWeatherData,
    currentWeather,
    currentWmo,
    hourlyList,
    weeklyList,
    isSpraySafeNow,
    sprayStatus,
    maxTemp,
    minTemp,
    evapotranspiration,
  } = useFarmWeather(currentFarm, farmer, isHindi);

  const activeCropName = currentCrop
    ? `${currentCrop.name}${currentCrop.variety ? ` (${currentCrop.variety})` : ""}`
    : isHindi
      ? "इस फार्म के लिए कोई डेटा नहीं"
      : "No data for this farm";

  const overviewCards = [
    {
      variant: "emerald" as const,
      icon: <Wind size={20} />,
      label: isHindi ? "हवा" : "Wind",
      value: hasWeatherData ? `${currentWeather.windSpeed} km/h` : "—",
      subtext: isHindi ? "15 km/h से कम हवा सही है" : "Under 15 km/h is good",
    },
    {
      variant: "mint" as const,
      icon: <Droplets size={20} />,
      label: isHindi ? "नमी" : "Humidity",
      value: hasWeatherData ? `${currentWeather.humidity}%` : "—",
      subtext: isHindi ? "zyादा नमी में फफूंद का खतरा" : "High moisture can bring fungus",
    },
    {
      variant: "blue" as const,
      icon: <CloudRain size={20} />,
      label: isHindi ? "बारिश" : "Rain",
      value: hasWeatherData ? `${currentWeather.rainMm} mm` : "—",
      subtext: isHindi ? "बारिश से दवा धुल सकती है" : "Rain can wash off spray",
    },
    {
      variant: "amber" as const,
      icon: <Thermometer size={20} />,
      label: isHindi ? "फसल पानी उपयोग" : "Crop water use",
      value: `${evapotranspiration} mm/d`,
      subtext: isHindi ? "रोज़ पानी की ज़रूरत" : "Water needed per day",
    },
  ];

  const sprayFactors = [
    {
      label: isHindi ? "हवा (15 km/h से कम सही)" : "Wind (under 15 km/h is good)",
      val: `${currentWeather.windSpeed} km/h`,
      level: currentWeather.windSpeed <= 15 ? "safe" : currentWeather.windSpeed <= 22 ? "warning" : "danger",
      pct: Math.min(100, (currentWeather.windSpeed / 30) * 100),
    },
    {
      label: isHindi ? "बारिश से दवा धुलने का खतरा" : "Rain can wash off spray",
      val: currentWeather.rainMm > 0 ? `${currentWeather.rainMm} mm` : isHindi ? "शून्य वर्षा" : "0 mm Expected",
      level: currentWeather.rainMm === 0 ? "safe" : currentWeather.rainMm < 3 ? "warning" : "danger",
      pct: currentWeather.rainMm === 0 ? 15 : Math.min(100, currentWeather.rainMm * 20),
    },
    {
      label: isHindi ? "नमी (70% से ऊपर खतरा)" : "Humidity (over 70% is a risk)",
      val: `${currentWeather.humidity}%`,
      level: currentWeather.humidity < 60 ? "safe" : currentWeather.humidity < 75 ? "warning" : "danger",
      pct: currentWeather.humidity,
    },
  ];

  const microTiles = [
    {
      icon: <Droplets size={18} style={{ color: "#0284c7" }} />,
      tagClass: currentWeather.humidity >= 70 ? "caution" : "optimal",
      tag: currentWeather.humidity >= 70 ? (isHindi ? "फफूंद का खतरा" : "Fungus risk") : isHindi ? "संतुलित" : "OK",
      value: `${currentWeather.humidity}%`,
      label: t.humidity || "Humidity",
      hint: currentWeather.humidity >= 70 ? (isHindi ? "रतुआ रोग देखें" : "Watch for rust") : isHindi ? "पौधे के लिए ठीक है" : "Good for plants",
    },
    {
      icon: <Wind size={18} style={{ color: "#0d9488" }} />,
      tagClass: currentWeather.windSpeed <= 15 ? "optimal" : "caution",
      tag: currentWeather.windSpeed <= 15 ? (isHindi ? "शांत वायु" : "Calm") : isHindi ? "मध्यम तेज" : "Breezy",
      value: `${currentWeather.windSpeed} km/h`,
      label: t.wind || "Wind",
      hint: currentWeather.windSpeed <= 15 ? (isHindi ? "स्प्रे ड्रिफ्ट नहीं होगा" : "Safe for tractor boom spraying") : isHindi ? "पर्णीय दवा बहाव का खतरा" : "High drift risk for fine mists",
    },
    {
      icon: <CloudRain size={18} style={{ color: "#2563eb" }} />,
      tagClass: "mild",
      tag: currentWeather.rainMm > 0 ? (isHindi ? "वर्षा दर्ज" : "Rainfall") : isHindi ? "शुष्क" : "Dry",
      value: `${currentWeather.rainMm} mm`,
      label: t.rain || "Rain (24 Hours)",
      hint: currentWeather.rainMm > 0 ? (isHindi ? "सिंचाई स्थगित रखें" : "Pause tubewell irrigation") : isHindi ? "मिट्टी नमी अनुसार सींचें" : "Irrigate as per root moisture",
    },
    {
      icon: <Thermometer size={18} style={{ color: "#e11d48" }} />,
      tagClass: "optimal",
      tag: isHindi ? "थर्मल कम्फर्ट" : "Apparent",
      value: `${currentWeather.feelsLike}°C`,
      label: isHindi ? "अनुभव तापमान" : "Feels Like Temp",
      hint: isHindi ? `वास्तविक: ${currentWeather.temp}°C` : `Actual ambient: ${currentWeather.temp}°C`,
    },
    {
      icon: <Sun size={18} style={{ color: "#d97706" }} />,
      tagClass: "mild",
      tag: isHindi ? "सक्रिय प्रकाश" : "UV 5 · Moderate",
      value: "4.8 kWh",
      label: isHindi ? "सौर विकिरण (Solar Flux)" : "Solar Insolation",
      hint: isHindi ? "प्रकाश संश्लेषण दर उच्च" : "Photosynthetic active radiation",
    },
    {
      icon: <Sprout size={18} style={{ color: "#059669" }} />,
      tagClass: "optimal",
      tag: isHindi ? "वाष्पोत्सर्जन" : "Water Loss",
      value: `${evapotranspiration} mm`,
      label: isHindi ? "वाष्पीकरण दर (ET₀/दिन)" : "Reference ET₀ / Day",
      hint: isHindi ? "प्रति एकड़ दैनिक जल खपत दर" : "Daily soil moisture consumption",
    },
  ];

  const adviceTiles = [
    {
      icon: <Droplets size={16} style={{ color: "#0284c7" }} />,
      title: isHindi ? "सिंचाई प्रबंधन" : "Irrigation Strategy",
      text:
        currentWeather.rainMm > 2
          ? isHindi
            ? `24 घंटों में ${currentWeather.rainMm} मिमी वर्षा दर्ज की गई है। खेत में जलभराव न होने दें एवं आगामी 3 दिन नलकूप सिंचाई स्थगित रखें।`
            : `${currentWeather.rainMm} mm rainfall recorded. Ensure proper drainage and defer tube-well irrigation for the next 3 days.`
          : isHindi
            ? `दैनिक वाष्पीकरण (${evapotranspiration} mm) के अनुसार फसल की कल्ले निकलने / विकास अवस्था पर हल्की व नियमित सिंचाई करें।`
            : `With daily ET₀ at ${evapotranspiration} mm, maintain steady moisture using light furrow or drip irrigation during early vegetative phases.`,
    },
    {
      icon: <FlaskConical size={16} style={{ color: "#059669" }} />,
      title: isHindi ? "उर्वरक व यूरिया टॉप-ड्रेसिंग" : "Fertilizer Top-Dressing",
      text: isHindi
        ? "यदि अगले 24 घंटे में भारी वर्षा का अनुमान नहीं है, तो मिट्टी में उचित नमी देखकर ही यूरिया का छिड़काव करें ताकि पोषक तत्वों का निक्षालन (leaching) न हो।"
        : "Top-dress urea only when topsoil is moist and no heavy downpour (>10 mm) is predicted within 24 hours to prevent nitrogen leaching.",
    },
    {
      icon: <ShieldCheck size={16} style={{ color: "#d97706" }} />,
      title: isHindi ? "रोग व कीट रोकथाम" : "Proactive Pest & Blight Shield",
      text:
        currentWeather.humidity >= 70
          ? isHindi
            ? "उच्च नमी (>70%) के कारण पत्तियों पर फफूंद (झुलसा, रतुआ या पाउडरी मिल्ड्यू) फैलने की संभावना है। शांत हवा की दशा में अनुशंसित फफूंदनाशी का छिड़काव करें।"
            : "Elevated relative humidity (>70%) increases fungal spore proliferation. Scout field borders for foliar blight or rust spots."
          : isHindi
            ? "वर्तमान शुष्क व साफ मौसम में रस चूसक कीटों (माहू/थ्रिप्स) की निगरानी करें। नीम तेल (1500 ppm) का छिड़काव लाभदायक रहेगा।"
            : "Moderate humidity keeps fungal pressure low. Monitor for sucking pests (aphids/thrips) and deploy yellow sticky traps.",
    },
  ];

  const sprayLabel =
    sprayStatus === "safe"
      ? isHindi
        ? "सुरक्षित स्प्रे विंडो"
        : "Optimal to Spray"
      : sprayStatus === "warning"
        ? isHindi
          ? "सावधानी बरतें"
          : "Moderate Drift Risk"
        : isHindi
          ? "छिड़काव न करें"
          : "Spraying Prohibited";

  return (
    <div className="weather-page-container universal-page-layout">
      <PageHeader
        title={t.weather || "Weather Forecast"}
        subtitle={currentCoords ? currentCoords.locationStr : (isHindi ? "स्थान दर्ज नहीं है" : "Location not set")}
        icon={<CloudSun size={22} />}
        
      />

      {farms.length > 1 && onSelectFarm && (
        <FarmTabBar farms={farms} selectedFarmId={selectedFarmId || currentFarm?.id} onSelectFarm={onSelectFarm} isHindi={isHindi} />
      )}

      <section className="farm-banner-modern">
        <div className="farm-banner-meta">
          <span style={{ fontSize: "13px", color: "#6ee7b7" }}>{isHindi ? "आपके खेत का मौसम" : "Weather at your farm"}</span>
          <h2>{localizeText(currentFarm?.name, language) || localizeText(farmer.district, language) || (isHindi ? "मौसम केंद्र" : "Weather Station")}</h2>
          <p style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <MapPin size={13} />
            <span>
              {currentCoords ? currentCoords.locationStr : (isHindi ? "स्थान दर्ज करें" : "Set a location")}
            </span>
          </p>
          <div style={{ marginTop: "12px", display: "flex", gap: "10px", flexWrap: "wrap" }}>
            <span style={BANNER_CHIP_STYLE}>
              <Thermometer size={13} /> {hasWeatherData ? `${currentWeather.temp}°C (${currentWmo.condition})` : (isHindi ? "डेटा उपलब्ध नहीं" : "No weather data")}
            </span>
            <span style={BANNER_CHIP_STYLE}>
              <Droplets size={13} /> {t.humidity || "Humidity"}: {hasWeatherData ? `${currentWeather.humidity}%` : "—"}
            </span>
            <span style={BANNER_CHIP_STYLE}>
              <Wind size={13} /> {t.wind || "Wind"}: {hasWeatherData ? `${currentWeather.windSpeed} km/h` : "—"}
            </span>
            <span style={BANNER_CHIP_STYLE}>
              <ShieldCheck size={13} /> {isSpraySafeNow ? (isHindi ? "स्प्रे अनुकूल" : "Spray Safe") : isHindi ? "स्प्रे स्थगित रखें" : "Spray Caution"}
            </span>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "16px", flexWrap: "wrap" }}>
          <div className="farm-banner-stat-box">
            <div>
              <small style={{ display: "block", color: "#a7f3d0", fontSize: "11px", fontWeight: 600 }}>
                {isHindi ? "तापमान" : "Temperature"}
              </small>
              <div className="farm-banner-big-num">{hasWeatherData ? `${currentWeather.temp}°C` : "—"}</div>
            </div>
          </div>

          <button type="button" className="btn-sm hero-banner-btn-white" onClick={() => onNavigate?.("alerts")}>
            <Bell size={14} />
            <span>{isHindi ? "स्प्रे अलर्ट देखें" : "View Spray Alerts"}</span>
          </button>
        </div>
      </section>

      <div className="universal-metric-grid">
        {overviewCards.map((c, idx) => (
          <MetricCard key={idx} variant={c.variant} icon={c.icon} label={c.label} value={c.value} subtext={c.subtext} />
        ))}
      </div>

      <div className="weather-hero-grid">
        <div className="weather-current-station-card">
          <div className="weather-station-header">
            <div className="weather-station-badge">
              <span className="weather-radar-dot" />
              <span>{isHindi ? "आपका मौसम केंद्र" : "Your weather station"}</span>
            </div>
            <span style={{ fontSize: "12px", color: "#a7f3d0", fontWeight: 600 }}>{isHindi ? "अपडेट: अभी-अभी" : "Updated: Just now"}</span>
          </div>

          <div className="weather-station-body">
            <div className="weather-station-temp-group">
              <span className="weather-station-temp">{hasWeatherData ? `${currentWeather.temp}°C` : "—"}</span>
              <span className="weather-station-condition">{currentWmo.condition}</span>
              <span className="weather-station-feels">
                {isHindi ? `अनुभव तापमान ${currentWeather.feelsLike}°C` : `Feels like ${currentWeather.feelsLike}°C`}
              </span>
            </div>
            <div className="weather-station-icon-wrap">{renderWeatherIcon(currentWmo.iconName, 44)}</div>
          </div>

          <div className="weather-station-footer-stats">
            <div className="weather-stat-chip">
              <Thermometer size={14} />
              <span>
                {isHindi ? "आज" : "Today"}: <strong>{hasWeatherData ? `${maxTemp}° / ${minTemp}°` : "—"}</strong>
              </span>
            </div>
            <div className="weather-stat-chip">
              <Droplets size={14} />
              <span>
                {isHindi ? "नमी" : "Humidity"}: <strong>{currentWeather.humidity}%</strong>
              </span>
            </div>
            <div className="weather-stat-chip">
              <Wind size={14} />
              <span>
                {isHindi ? "हवा" : "Wind"}: <strong>{currentWeather.windSpeed} km/h</strong>
              </span>
            </div>
            <div className="weather-stat-chip">
              <CloudRain size={14} />
              <span>
                {isHindi ? "वर्षा" : "Rain"}: <strong>{currentWeather.rainMm} mm</strong>
              </span>
            </div>
          </div>
        </div>

        <div className="weather-spray-decision-card">
          <div className="weather-spray-card-header">
            <div className="weather-spray-title-wrap">
              <div className="weather-spray-title-icon">
                <Tractor size={18} />
              </div>
              <div>
                <h4 className="weather-spray-title">{isHindi ? "छिड़काव व स्प्रे विंडो निर्णय" : "Can I spray today?"}</h4>
                <p className="weather-spray-subtitle">
                  {isHindi ? "कीटनाशक व पर्णीय खाद सुरक्षा मूल्यांकन" : "Foliar nutrient & pesticide drift assessment"}
                </p>
              </div>
            </div>

            <span className={`weather-spray-badge ${sprayStatus}`} style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              {sprayStatus === "safe" ? <CheckCircle size={14} /> : sprayStatus === "warning" ? <AlertTriangle size={14} /> : <Ban size={14} />}
              <span>{sprayLabel}</span>
            </span>
          </div>

          <div className="weather-spray-factors">
            {sprayFactors.map((factor, idx) => (
              <div key={idx} className="weather-factor-item">
                <div className="weather-factor-label-row">
                  <span>{factor.label}</span>
                  <span className="weather-factor-metric-val">{factor.val}</span>
                </div>
                <div className="weather-factor-bar-track">
                  <div className={`weather-factor-bar-fill ${factor.level}`} style={{ width: `${factor.pct}%` }} />
                </div>
              </div>
            ))}
          </div>

          <div className="weather-spray-advice-box">
            {isSpraySafeNow ? (
              <span>
                <strong>{isHindi ? "सर्वोत्तम समय:" : "Optimal Timing:"}</strong>{" "}
                {isHindi
                  ? "सुबह 6:00 से 9:30 बजे या शाम 4:30 से 6:30 बजे स्प्रे करें। हवा शांत होने से दवा पत्तों पर समान रूप से टिकेगी।"
                  : "Spray between 6:00–9:30 AM or 4:30–6:30 PM. Calm wind ensures uniform foliar adhesion without droplet evaporation."}
              </span>
            ) : (
              <span>
                <AlertTriangle size={15} style={{ display: "inline", marginRight: 4, verticalAlign: "middle", color: "#d97706" }} />
                <strong>{isHindi ? "कार्रवाई स्थगित रखें:" : "Hold Spraying:"}</strong>{" "}
                {isHindi
                  ? "तेज हवा या वर्षा के कारण दवा का बहाव (Drift) अथवा धुल जाना निश्चित है। मौसम शांत होने तक छिड़काव टालें।"
                  : "Elevated wind velocity or impending rainfall causes droplet drift and chemical washout. Wait for calmer conditions."}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="weather-metrics-grid-modern">
        {microTiles.map((tile, idx) => (
          <div key={idx} className="weather-metric-tile-modern">
            <div className="weather-metric-top-row">
              <div className="weather-metric-icon-box">{tile.icon}</div>
              <span className={`weather-metric-status-tag ${tile.tagClass}`}>{tile.tag}</span>
            </div>
            <div className="weather-metric-value-modern">{tile.value}</div>
            <div className="weather-metric-label-modern">{tile.label}</div>
            <div className="weather-metric-hint-modern">{tile.hint}</div>
          </div>
        ))}
      </div>

      <section className="panel">
        <PanelHeader
          title={isHindi ? "आने वाले घंटों का मौसम" : "Next hours"}
          subtitle={isHindi ? "आगामी घंटों का तापमान, हवा की दिशा व वर्षा संभाव्यता" : "Next hours"}
        />
        <div className="weather-hourly-strip">
          {hourlyList.map((item, idx) => (
            <div className="weather-hourly-card" key={idx}>
              <span className="weather-hourly-time">{item.time}</span>
              <span className="weather-hourly-icon">{renderWeatherIcon(item.iconName, 22)}</span>
              <span className="weather-hourly-temp">{item.temp}</span>
              <span className="weather-hourly-rain-badge" style={{ display: "inline-flex", alignItems: "center", gap: "3px" }}>
                <Droplets size={10} /> {item.rain}
              </span>
              <span style={{ fontSize: "10.5px", color: "#64748b", marginTop: "2px" }}>{item.wind}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="panel">
        <PanelHeader
          title={isHindi ? "अगले 7 दिन" : "Next 7 days"}
          subtitle={isHindi ? "दैनिक वर्षा, तापमान परास व फसल स्प्रे सुरक्षा रेटिंग" : "Next 7 days"}
        />
        <div className="weather-weekly-matrix">
          {weeklyList.map((day, idx) => (
            <div className="weather-weekly-row" key={idx}>
              <div className="weather-weekly-left">
                <span className="weather-weekly-icon">{renderWeatherIcon(day.iconName, 22)}</span>
                <div>
                  <h4 className="weather-weekly-day-title">{day.day}</h4>
                  <p className="weather-weekly-date-sub">
                    {day.date} • {day.condition}
                  </p>
                </div>
              </div>

              <div className="weather-weekly-temp-track">
                <span className="weather-weekly-temp-max">{day.tempMax}°</span>
                <div className="weather-weekly-temp-bar" />
                <span className="weather-weekly-temp-min">{day.tempMin}°</span>
              </div>

              <div className="weather-weekly-right">
                <div className="weather-weekly-rain-cell" style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                  <Droplets size={13} style={{ color: "#0284c7" }} />
                  <span>{day.rainMm}</span>
                </div>
                <span className={`weather-weekly-spray-badge ${day.rainRisk ? "warning" : "safe"}`} style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                  {day.rainRisk ? <AlertTriangle size={12} /> : <CheckCircle size={12} />}
                  <span>{day.rainRisk ? (isHindi ? "वर्षा जोखिम" : "Rain Risk") : isHindi ? "सूखी खिड़की" : "Dry Window"}</span>
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="weather-crop-advisory-card">
        <div className="weather-crop-header">
          <div className="weather-crop-title-group">
            <div className="weather-crop-badge-icon">
              <Wheat size={18} />
            </div>
            <div>
              <h4 className="weather-crop-title">
                {isHindi ? `${activeCropName} हेतु विशेष मौसम आधारित कृषि परामर्श` : `Agro-Meteorological Advisory for ${activeCropName}`}
              </h4>
              <p className="weather-crop-subtitle">
                {isHindi
                  ? "वर्तमान तापमान व आर्द्रता के आधार पर सलाह"
                  : "Real-time crop protection and nutrient management rules based on atmospheric indices"}
              </p>
            </div>
          </div>
          <span style={{ fontSize: "11px", fontWeight: 700, padding: "4px 10px", borderRadius: "12px", background: "#ffffff", color: "#065f46", border: "1px solid #a7f3d0" }}>
            {isHindi ? "सक्रिय फसल आधारित" : "Contextualized to Farm"}
          </span>
        </div>

        <div className="weather-crop-advice-grid">
          {adviceTiles.map((tile, idx) => (
            <div key={idx} className="weather-crop-advice-tile">
              <h4 style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                {tile.icon}
                <span>{tile.title}</span>
              </h4>
              <p>{tile.text}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default WeatherPage;
