import { useState, useEffect, useMemo } from "react";
import { TrendingUp, RefreshCw, Wheat, Building2, Sparkles, MapPin, Search, Package, ArrowUp, ArrowDown, Info, CheckCircle2, Bell, BellRing } from "lucide-react";
import { api, type MandiRate, type MarketFeedStatus, type Farm } from "../api";
import { useLanguage } from "../i18n";
import type { FarmerProfile } from "../auth/types";
import { PageHeader, Badge, FarmTabBar, MetricCard } from "../components/CommonUI";
import { formatUpdatedAgo, localizeText, toTitleCase } from "../utils/format";
import { useDebounce } from "../utils/useDebounce";
import type { PriceAlert } from "../types";

export interface MarketPageProps {
  farmer: FarmerProfile;
  farm?: Farm;
  farms?: Farm[];
  selectedFarmId?: string;
  lastSyncedAt?: number;
  onNavigate?: (page: string, query?: string) => void;
}

const STATE_DISTRICTS_MAP: Record<string, string[]> = {
  "Uttar Pradesh": ["Meerut", "Agra", "Varanasi", "Kanpur", "Bareilly", "Aligarh"],
  Maharashtra: ["Nashik", "Pune", "Nagpur", "Solapur", "Ahmednagar"],
  Rajasthan: ["Alwar", "Kota", "Jaipur", "Sri Ganganagar"],
  "Madhya Pradesh": ["Indore", "Mandsaur", "Ujjain", "Bhopal"],
  Gujarat: ["Rajkot", "Unjha", "Gondal", "Ahmedabad"],
  Haryana: ["Karnal", "Sirsa", "Hisar", "Ambala"],
  Punjab: ["Ludhiana", "Bathinda", "Amritsar", "Patiala"],
  "Andhra Pradesh": ["Guntur", "Kurnool", "Krishna"],
  Karnataka: ["Kolar", "Belagavi", "Bengaluru Rural"],
  Bihar: ["Patna", "Muzaffarpur", "Bhagalpur"],
  Jharkhand: ["Ranchi", "Hazaribagh", "Dhanbad", "East Singhbhum", "Bokaro", "Deoghar"],
  "West Bengal": ["Hooghly", "Burdwan", "Nadia"],
};

const MSP_BADGE_CONFIG: Record<string, { bg: string; color: string; hi: string; en: string }> = {
  BELOW_MSP: { bg: "#FEF2F2", color: "#991B1B", hi: "MSP से नीचे", en: "Below MSP" },
  NEAR_MSP: { bg: "#FEF3C7", color: "#92400E", hi: "MSP के निकट", en: "Near MSP" },
  ABOVE_MSP: { bg: "#ECFDF5", color: "#0F5132", hi: "MSP से ऊपर", en: "Above MSP" },
};

function getCommodityDisplayName(rate: MandiRate, isHindi: boolean): string {
  return isHindi ? rate.hindiName || localizeText(rate.commodity, "hi") : localizeText(rate.commodity, "en");
}

function formatRateDate(rate: MandiRate, isHindi: boolean): string {
  const raw = (rate.arrivalDate || "").trim();
  if (!raw) return isHindi ? "तारीख़ नहीं" : "No date";
  const d = new Date(`${raw.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString(isHindi ? "hi-IN" : "en-IN", { day: "2-digit", month: "short", year: "numeric" });
}
export default function MarketPage({
  farmer,
  farm,
  farms,
  selectedFarmId,
  lastSyncedAt,
  onNavigate,
}: MarketPageProps) {
  const { language } = useLanguage();
  const isHindi = language === "hi";

  const activeFarm = farms?.find((f) => f.id === selectedFarmId) || farm;
  const [selectedState, setSelectedState] = useState<string>(activeFarm?.state || farmer.state || "All India");
  const [selectedDistrict, setSelectedDistrict] = useState<string>(activeFarm?.district || farmer.district || "All Districts");

  useEffect(() => {
    if (activeFarm?.state && activeFarm.state !== selectedState) setSelectedState(activeFarm.state);
    if (activeFarm?.district && activeFarm.district !== selectedDistrict) setSelectedDistrict(activeFarm.district);
  }, [activeFarm?.id, activeFarm?.state, activeFarm?.district]);

  const [category, setCategory] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const debouncedSearchQuery = useDebounce(searchQuery, 300);
  const [rates, setRates] = useState<MandiRate[]>([]);
  const [feed, setFeed] = useState<MarketFeedStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [showVariationGuide, setShowVariationGuide] = useState(false);
  const [priceAlerts, setPriceAlerts] = useState<PriceAlert[]>([]);
  const [alertCommodity, setAlertCommodity] = useState("");
  const [alertDirection, setAlertDirection] = useState<"above" | "below">("above");
  const [alertTarget, setAlertTarget] = useState("");
  const [alertMandi, setAlertMandi] = useState("");
  const [savingAlert, setSavingAlert] = useState(false);
  const [alertNote, setAlertNote] = useState("");

  const availableDistricts = selectedState !== "All India" ? STATE_DISTRICTS_MAP[selectedState] || [] : [];

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    api.market
      .list(
        {
          state: selectedState !== "All India" ? selectedState : undefined,
          district: selectedDistrict !== "All Districts" ? selectedDistrict : undefined,
          category: category !== "all" ? category : undefined,
          q: debouncedSearchQuery.trim() || undefined,
        },
        { signal: controller.signal }
      )
      .then((res) => {
        if (controller.signal.aborted) return;
        if (res?.rates) setRates(res.rates);
        if (res?.feed) setFeed(res.feed);
      })
      .catch((err) => {
        if (!controller.signal.aborted) console.warn("[MarketPage] Fetch rates error:", err);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [category, debouncedSearchQuery, selectedState, selectedDistrict]);

  useEffect(() => {
    let live = true;
    api.market.priceAlerts
      .list()
      .then((r) => { if (live && r?.alerts) setPriceAlerts(r.alerts); })
      .catch(() => {});
    return () => { live = false; };
  }, []);

  const createPriceAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = Number(alertTarget);
    if (!alertCommodity.trim() || !Number.isFinite(target) || target <= 0) {
      setAlertNote(isHindi ? "फसल और सही भाव भरें।" : "Enter the crop and a valid price.");
      return;
    }
    setSavingAlert(true);
    try {
      const res = await api.market.priceAlerts.create({
        commodity: alertCommodity.trim(),
        mandi: alertMandi.trim() || undefined,
        district: selectedDistrict !== "All Districts" ? selectedDistrict : undefined,
        state: selectedState !== "All India" ? selectedState : undefined,
        direction: alertDirection,
        targetPricePerQtl: target,
        language: isHindi ? "hi" : "en",
      });
      if (res?.alert) setPriceAlerts((rows) => [res.alert, ...rows]);
      setAlertCommodity("");
      setAlertTarget("");
      setAlertMandi("");
      setAlertNote(isHindi ? "अलर्ट लगाया गया। भाव पार होने पर फोन पर सूचना आएगी।" : "Alert set. You will get a phone message when the price is crossed.");
    } catch {
      setAlertNote(isHindi ? "अलर्ट नहीं लगा। साइन इन है या नहीं जांचें।" : "Could not set the alert. Check that you are signed in.");
    } finally {
      setSavingAlert(false);
    }
  };

  const stopPriceAlert = async (id: string) => {
    try {
      const res = await api.market.priceAlerts.setStatus(id, "off");
      if (res?.alert) setPriceAlerts((rows) => rows.map((r) => (r.id === id ? res.alert : r)));
    } catch {}
  };

  const { filteredTopGainer, filteredBelowMspAlerts } = useMemo(() => {
    let topGainer: MandiRate | undefined;
    const belowMsp: MandiRate[] = [];
    for (const r of rates) {
      // With no yesterday price every trend is 0. Do not call that "top".
      if (r.trendPct !== 0 && (!topGainer || r.trendPct > topGainer.trendPct)) topGainer = r;
      if (r.mspStatus === "BELOW_MSP") belowMsp.push(r);
    }
    return { filteredTopGainer: topGainer, filteredBelowMspAlerts: belowMsp };
  }, [rates]);

  const categories = [
    { id: "all", label: isHindi ? "सभी जिंस" : "All Crops" },
    { id: "cereals", label: isHindi ? "अनाज" : "Cereals" },
    { id: "vegetables", label: isHindi ? "सब्जियां" : "Vegetables" },
    { id: "oilseeds", label: isHindi ? "तिलहन" : "Oilseeds" },
    { id: "spices", label: isHindi ? "मसाले" : "Spices" },
    { id: "cash", label: isHindi ? "नकदी फसलें" : "Cash Crops" },
  ];

  const regionTitle = toTitleCase(localizeText(selectedDistrict !== "All Districts" ? selectedDistrict : selectedState, language));
  const feedTime = feed?.fetchedAt ? Date.parse(feed.fetchedAt) : lastSyncedAt;
  const updatedLabel = formatUpdatedAgo(feedTime, isHindi);
  const isLiveFeed = feed?.mode === "live";
  // The feed can return hundreds of rows. Show the first 60 and say so.
  const visibleRates = rates.slice(0, 60);
  const hasBelowMsp = filteredBelowMspAlerts.length > 0;

  // The server never widens the search any more. When the place the
  // farmer picked has no prices today, it returns no rows with a note
  // naming the place. Show that honestly: no data for Ranchi, Jharkhand.
  const placeTitle =
    selectedDistrict !== "All Districts" && selectedState !== "All India"
      ? `${toTitleCase(localizeText(selectedDistrict, language))}, ${toTitleCase(localizeText(selectedState, language))}`
      : regionTitle;
  const isNoDataPlace = isLiveFeed && !!feed?.note && /No mandi prices were reported/i.test(feed.note);
  const todayLabel = new Date().toLocaleDateString(isHindi ? "hi-IN" : "en-IN", { day: "2-digit", month: "short", year: "numeric" });
  const heroTitle = isNoDataPlace
    ? isHindi
      ? "आज कोई मंडी भाव नहीं"
      : "No Mandi Prices Today"
    : `${regionTitle} ${isHindi ? "मंडी भाव" : "Mandi Prices"}`;

  const metricCards = [
    {
      variant: "emerald" as const,
      icon: <TrendingUp size={20} />,
      label: isHindi ? "सर्वाधिक तेजी" : "Top gainer",
      value: filteredTopGainer ? getCommodityDisplayName(filteredTopGainer, isHindi) : isHindi ? "कोई डेटा नहीं" : "No Rates",
      subtext: filteredTopGainer
        ? `${filteredTopGainer.trendPct >= 0 ? "+" : ""}${filteredTopGainer.trendPct}% (₹${filteredTopGainer.modalPricePerKg}/kg)`
        : isHindi
          ? "फ़िल्टर क्षेत्र में डेटा नहीं"
          : "No commodities in filter",
    },
    {
      variant: (hasBelowMsp ? "amber" : "mint") as "amber" | "mint",
      icon: <Building2 size={20} />,
      label: isHindi ? "सरकारी एमएसपी सुरक्षा" : "Govt MSP benchmark",
      value: rates.length === 0 && isNoDataPlace
        ? isHindi
          ? "आज कोई डेटा नहीं"
          : "No data today"
        : hasBelowMsp
        ? `${filteredBelowMspAlerts.length} ${
            isHindi
              ? filteredBelowMspAlerts.length === 1
                ? "फसल MSP से नीचे"
                : "फसलें MSP से नीचे"
              : filteredBelowMspAlerts.length === 1
                ? "Crop Below MSP"
                : "Crops Below MSP"
          }`
        : isHindi
          ? "सभी फसलें MSP से ऊपर"
          : "Above MSP Favorable",
      subtext: rates.length === 0 && isNoDataPlace
        ? isHindi
          ? "इस जगह के लिए आज कोई भाव दर्ज नहीं हुआ"
          : "No prices were reported for this place today"
        : hasBelowMsp
        ? isHindi
          ? "FCI / NAFED खरीद केंद्र"
          : "Sell at FCI/NAFED centers"
        : isHindi
          ? "मंडी में अनुकूल खुली कीमतें"
          : "Favorable Open Market Rates",
    },
    {
      variant: "mint" as const,
      icon: <Sparkles size={20} />,
      label: isHindi ? "भाव बदलाव" : "Price change",
      value: isHindi ? "मंडी भाव विश्लेषण" : "Why Rates Vary?",
      subtext: showVariationGuide ? (isHindi ? "गाइड बंद करें ▲" : "Close Guide ▲") : isHindi ? "4 प्रमुख कारक देखें →" : "View 4 Key Factors →",
      onClick: () => setShowVariationGuide((prev) => !prev),
    },
  ];

  return (
    <div className="market-page-container universal-page-layout">
      <PageHeader
        title={isHindi ? "मंडी भाव व न्यूनतम समर्थन मूल्य" : "Mandi Benchmarks & MSP"}
        subtitle={regionTitle}
        icon={<TrendingUp size={22} />}
        
        action={
          <div className="d-flex align-items-center gap-2">
            <Badge variant={isLiveFeed ? "success" : "warning"}>
              {isLiveFeed ? (isHindi ? "● लाइव मंडी भाव" : "● Live mandi feed") : isHindi ? "● नमूना भाव" : "● Sample prices"}
            </Badge>
            <span className="dash-updated-meta">{updatedLabel}</span>
          </div>
        }
      />

      {farms && farms.length > 1 && (
        <FarmTabBar
          farms={farms}
          selectedFarmId={activeFarm?.id}
          onSelectFarm={(id) => {
            const targetFarm = farms.find((f) => f.id === id);
            if (targetFarm?.district) setSelectedDistrict(targetFarm.district);
            if (targetFarm?.state) setSelectedState(targetFarm.state);
          }}
          isHindi={isHindi}
        />
      )}

      {!loading && !isNoDataPlace && (
        <div
          style={{
            display: "flex",
            gap: "10px",
            alignItems: "flex-start",
            padding: "12px 14px",
            marginBottom: "12px",
            borderRadius: "12px",
            border: isLiveFeed ? "1px solid #a7f3d0" : "1px solid #fde68a",
            background: isLiveFeed ? "#ecfdf5" : "#fffbeb",
            color: isLiveFeed ? "#065f46" : "#92400e",
            fontSize: "12.5px",
            lineHeight: 1.45,
          }}
        >
          {isLiveFeed ? <CheckCircle2 size={16} style={{ flexShrink: 0, marginTop: 1 }} /> : <Info size={16} style={{ flexShrink: 0, marginTop: 1 }} />}
          <div>
            <strong style={{ display: "block", fontSize: "13px" }}>
              {isNoDataPlace
                ? isHindi
                  ? `${placeTitle} के लिए आज कोई भाव उपलब्ध नहीं`
                  : `No data available for ${placeTitle} today`
                : isLiveFeed
                ? isHindi
                  ? "सरकारी AGMARKNET फ़ीड से आज के भाव"
                  : "Today's prices from the official AGMARKNET feed"
                : isHindi
                  ? "ये भाव अभी असली नहीं हैं"
                  : "These prices are not live yet"}
            </strong>
            <span>
              {isNoDataPlace
                ? isHindi
                  ? `AGMARKNET ने आज (${todayLabel}) ${placeTitle} के लिए कोई भाव दर्ज नहीं किया। कोई दूसरी जगह के भाव नहीं दिखाए जा रहे। कल फिर देखें।`
                  : `AGMARKNET reported no prices for ${placeTitle} today (${todayLabel}). Prices from other places are not shown here. Please check again tomorrow.`
                : isLiveFeed
                ? feed?.note
                  ? feed.note
                  : isHindi
                    ? "हर मंडी का आज का भाव। नीचे की तारीख़ देखें।"
                    : "Each row is today's rate for that mandi. Check the date on the row."
                : isHindi
                  ? "सहायक को सर्वर पर सरकारी मंडी फ़ीड जोड़नी होगी। तब तक ये सिर्फ उदाहरण भाव हैं।"
                  : "Your helper must connect the official mandi feed on the server. Until then these are example prices."}
              {!isLiveFeed && feed?.note ? ` (${feed.note})` : ""}
            </span>
          </div>
        </div>
      )}

      <div style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "14px", padding: "14px 16px", marginBottom: "14px", boxShadow: "0 1px 4px rgba(0,0,0,0.03)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px", flexWrap: "wrap", gap: "8px" }}>
          <strong style={{ fontSize: "13px", color: "#065f46", display: "flex", alignItems: "center", gap: "6px" }}>
            <Building2 size={15} />
            <span>{isHindi ? "राज्य व ज़िला मंडी चुनें" : "Select State & District APMC"}</span>
          </strong>
          <button
            type="button"
            onClick={() => {
              setSelectedState(farmer.state || "All India");
              setSelectedDistrict(farmer.district || "All Districts");
            }}
            style={{
              padding: "4px 10px",
              borderRadius: "6px",
              border: "1px solid #a7f3d0",
              background: "#ecfdf5",
              color: "#065f46",
              fontSize: "11.5px",
              fontWeight: 700,
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: "4px",
            }}
          >
            <MapPin size={12} />
            <span>{isHindi ? "मेरा ज़िला" : "My District"}</span>
          </button>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "10px", marginBottom: "10px" }}>
          <div>
            <label style={{ fontSize: "11px", fontWeight: 600, color: "#475569", display: "block", marginBottom: "3px" }}>
              {isHindi ? "राज्य (State)" : "State"}
            </label>
            <select
              value={selectedState}
              onChange={(e) => {
                const s = e.target.value;
                setSelectedState(s);
                const dists = STATE_DISTRICTS_MAP[s];
                setSelectedDistrict("All Districts");
              }}
              style={{ width: "100%", height: "36px", padding: "0 8px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "12px", background: "#f8fafc" }}
            >
              <option value="All India">{isHindi ? "अखिल भारतीय (All India)" : "All India"}</option>
              {Object.keys(STATE_DISTRICTS_MAP).map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label style={{ fontSize: "11px", fontWeight: 600, color: "#475569", display: "block", marginBottom: "3px" }}>
              {isHindi ? "ज़िला (District)" : "District"}
            </label>
            <select
              value={selectedDistrict}
              onChange={(e) => setSelectedDistrict(e.target.value)}
              disabled={selectedState === "All India"}
              style={{
                width: "100%",
                height: "36px",
                padding: "0 8px",
                borderRadius: "8px",
                border: "1px solid #cbd5e1",
                fontSize: "12px",
                background: selectedState === "All India" ? "#f1f5f9" : "#f8fafc",
              }}
            >
              <option value="All Districts">{isHindi ? "सभी ज़िले (All Districts)" : "All Districts"}</option>
              {availableDistricts.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label style={{ fontSize: "11px", fontWeight: 600, color: "#475569", display: "block", marginBottom: "3px" }}>
              {isHindi ? "खोजें (Search Crop)" : "Search Commodity"}
            </label>
            <input
              type="text"
              placeholder={isHindi ? "उदा. गेहूं, सरसों, Tomato..." : "e.g. Wheat, Mustard, Tomato..."}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ width: "100%", height: "36px", padding: "0 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "12px", background: "#ffffff" }}
            />
          </div>
        </div>

        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", maxWidth: "100%", paddingBottom: "2px" }}>
          {categories.map((c) => (
            <button
              key={c.id}
              onClick={() => setCategory(c.id)}
              style={{
                padding: "4px 12px",
                borderRadius: "999px",
                fontSize: "11.5px",
                fontWeight: 650,
                whiteSpace: "nowrap",
                cursor: "pointer",
                border: category === c.id ? "1.5px solid #059669" : "1px solid #e2e8f0",
                background: category === c.id ? "#ecfdf5" : "#f8fafc",
                color: category === c.id ? "#065f46" : "#475569",
              }}
              type="button"
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      <section className="farm-hero-clean">
        <div className="hero-top-row">
          <span className="hero-location-label">{placeTitle}</span>
        </div>

        <h2 className="hero-farm-title">{heroTitle}</h2>

        <div className="hero-stat-row">
          <div className="hero-stat-cell">
            <span className="hero-stat-value tabular-nums">{rates.length}</span>
            <span className="hero-stat-label">{isHindi ? "जिंस दरें" : "Rates Today"}</span>
          </div>
          <div className="hero-stat-cell">
            <span className="hero-stat-value tabular-nums">{filteredBelowMspAlerts.length}</span>
            <span className="hero-stat-label">{isHindi ? "MSP से नीचे" : "Below MSP"}</span>
          </div>
          <div className="hero-stat-cell">
            <span className="hero-stat-value" style={{ fontSize: "16px", lineHeight: 1.35 }}>
              {filteredTopGainer ? getCommodityDisplayName(filteredTopGainer, isHindi) : "—"}
            </span>
            <span className="hero-stat-label">{isHindi ? "शीर्ष तेजी" : "Top Gainer"}</span>
          </div>
        </div>
      </section>

      <div className="universal-metric-grid">
        {metricCards.map((c, idx) => (
          <MetricCard key={idx} variant={c.variant} icon={c.icon} label={c.label} value={c.value} subtext={c.subtext} onClick={c.onClick} />
        ))}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 280px), 1fr))", gap: "12px" }}>
        {loading ? (
          <div style={{ gridColumn: "1 / -1", textAlign: "center", padding: "40px", color: "#64748b" }}>
            <div style={{ display: "flex", justifyContent: "center", marginBottom: "8px" }}>
              <RefreshCw size={24} className="animate-spin text-emerald-600" />
            </div>
            {isHindi ? "दैनिक मंडी भाव लोड हो रहे हैं..." : "Loading live APMC mandi rates..."}
          </div>
        ) : rates.length === 0 ? (
          <div style={{ gridColumn: "1 / -1", textAlign: "center", padding: "40px", background: "#f8fafc", borderRadius: "12px", border: "1px dashed #cbd5e1", color: "#64748b" }}>
            <div style={{ display: "flex", justifyContent: "center", marginBottom: "8px" }}>
              <Search size={28} className="text-slate-400" />
            </div>
            {isNoDataPlace ? (
              <>
                <strong>
                  {isHindi
                    ? `${placeTitle} के लिए आज कोई डेटा उपलब्ध नहीं`
                    : `No data available for ${placeTitle} today`}
                </strong>
                <p style={{ margin: "4px 0 0", fontSize: "12px" }}>
                  {isHindi
                    ? `आज (${todayLabel}) AGMARKNET में इस जगह का कोई भाव दर्ज नहीं हुआ। आप दूसरी ज़िला या राज्य चुन सकते हैं, या कल फिर देखें।`
                    : `AGMARKNET has no price for ${placeTitle} today (${todayLabel}). You can pick another district or state, or check again tomorrow.`}
                </p>
              </>
            ) : (
              <>
                <strong>{isHindi ? "कोई दर उपलब्ध नहीं" : "No Mandi Rates Found"}</strong>
                <p style={{ margin: "4px 0 0", fontSize: "12px" }}>
                  {isHindi ? "कृपया ज़िला या फसल खोज बदल कर देखें।" : "Try adjusting your state, district, or search filter."}
                </p>
              </>
            )}
          </div>
        ) : (
          visibleRates.map((m) => {
            const mspTheme = MSP_BADGE_CONFIG[m.mspStatus || "ABOVE_MSP"] || MSP_BADGE_CONFIG.ABOVE_MSP;
            return (
              <div
                key={m.id}
                style={{
                  background: "#FFFFFF",
                  border: "1px solid #DCE2D8",
                  borderRadius: "16px",
                  padding: "16px",
                  boxShadow: "0 1px 2px rgba(0,0,0,0.03)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "12px",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "8px" }}>
                  <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                    <div style={{ width: 38, height: 38, borderRadius: "9999px", background: "#ECFDF5", display: "flex", alignItems: "center", justifyContent: "center", color: "#0F5132" }}>
                      <Wheat size={20} />
                    </div>
                    <div>
                      <strong style={{ fontSize: "15px", color: "#11181C", display: "block" }}>
                        {getCommodityDisplayName(m, isHindi)}{" "}
                        <small style={{ fontSize: "12.5px", color: "#64748B", fontWeight: 400 }}>({localizeText(m.variety, language)})</small>
                      </strong>
                      <span style={{ fontSize: "12px", color: "#64748B", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                        <Building2 size={12} /> {toTitleCase(localizeText(m.mandi, language))}
                      </span>
                      <span style={{ fontSize: "11.5px", color: "#047857", fontWeight: 600, display: "block", marginTop: "1px" }}>
                        {isHindi ? `आज का भाव: ${formatRateDate(m, isHindi)}` : `Today: ${formatRateDate(m, isHindi)}`}
                      </span>
                    </div>
                  </div>

                  <div className="tabular-nums" style={{ textAlign: "right", flexShrink: 0 }}>
                    <strong style={{ fontSize: "16px", color: "#11181C", display: "block", whiteSpace: "nowrap" }}>₹{m.modalPricePerKg} / kg</strong>
                    <small style={{ fontSize: "12px", color: "#64748B", whiteSpace: "nowrap" }}>₹{m.modalPricePerQtl.toLocaleString()} / Qtl</small>
                  </div>
                </div>

                <div className="tabular-nums" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "12px", color: "#435049", borderTop: "1px solid #EEF2ED", paddingTop: "10px", flexWrap: "wrap", gap: "6px" }}>
                  <span>
                    {isHindi ? "सीमा:" : "Range:"} ₹{m.minPricePerQtl} - ₹{m.maxPricePerQtl}/Qtl
                  </span>
                  {m.arrivalQtl > 0 && (
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "3px" }}>
                      <Package size={12} /> {isHindi ? `आवक: ${m.arrivalQtl} Qtl` : `${m.arrivalQtl} Qtl`}
                    </span>
                  )}
                  {m.trendPct === 0 ? (
                    <span style={{ color: "#64748B" }}>{isHindi ? "कल का भाव नहीं" : "No yesterday price"}</span>
                  ) : (
                    <span style={{ fontWeight: 700, color: m.isUp ? "#15803D" : "#DC2626", display: "inline-flex", alignItems: "center", gap: "2px" }}>
                      {m.isUp ? <ArrowUp size={12} /> : <ArrowDown size={12} />}
                      <span>{m.isUp ? `+${m.trendPct}%` : `${m.trendPct}%`}</span>
                    </span>
                  )}
                </div>

                {m.msp && (
                  <div
                    className="tabular-nums"
                    style={{
                      padding: "8px 10px",
                      borderRadius: "12px",
                      fontSize: "12.5px",
                      background: mspTheme.bg,
                      color: mspTheme.color,
                      lineHeight: "1.4",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, marginBottom: "2px", gap: "6px", flexWrap: "wrap" }}>
                      <span>{isHindi ? `MSP: ₹${m.msp}/Qtl` : `Govt MSP: ₹${m.msp}/Qtl`}</span>
                      <span>{isHindi ? mspTheme.hi : mspTheme.en}</span>
                    </div>
                    <div>{m.procurementAdvisory}</div>
                  </div>
                )}

                <div style={{ borderTop: "1px solid #f1f5f9", paddingTop: "8px", marginTop: "auto", display: "flex", justifyContent: "flex-end" }}>
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate?.(
                        "assistant",
                        `${m.commodity} का वर्तमान भाव ₹${m.modalPricePerKg}/kg (₹${m.modalPricePerQtl}/क्विंटल) ${m.mandi} में है। सरकारी MSP ₹${m.msp || 0} है। क्या मुझे अभी मंडी में बेचना चाहिए या कुछ दिन रुकना चाहिए?`
                      )
                    }
                    style={{
                      background: "none",
                      border: "none",
                      color: "#059669",
                      fontSize: "11.5px",
                      fontWeight: 700,
                      cursor: "pointer",
                      padding: 0,
                      display: "flex",
                      alignItems: "center",
                      gap: "4px",
                    }}
                  >
                    <Sparkles size={13} />
                    <span>{isHindi ? "एआई से बिक्री रणनीति पूछें →" : "Ask AI: Optimal Selling Window →"}</span>
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      <section className="section-card" style={{ marginTop: "20px" }}>
        <div className="section-head">
          <div>
            <h3 className="section-title">{isHindi ? "भाव अलर्ट" : "Price alert"}</h3>
            <p className="section-sub">
              {isHindi ? "भाव पार होने पर फोन पर संदेश आएगा" : "You get a phone message when the price is crossed"}
            </p>
          </div>
        </div>

        <form onSubmit={createPriceAlert} className="alert-form">
          <label>
            <span>{isHindi ? "फसल" : "Crop"}</span>
            <input value={alertCommodity} onChange={(e) => setAlertCommodity(e.target.value)} required placeholder={isHindi ? "जैसे गेहूं" : "e.g. Wheat"} />
          </label>
          <label>
            <span>{isHindi ? "भाव ₹/क्विंटल" : "Price ₹/quintal"}</span>
            <input type="number" min="1" inputMode="decimal" value={alertTarget} onChange={(e) => setAlertTarget(e.target.value)} required placeholder="2200" />
          </label>
          <label>
            <span>{isHindi ? "दिशा" : "Direction"}</span>
            <select value={alertDirection} onChange={(e) => setAlertDirection(e.target.value as "above" | "below")}>
              <option value="above">{isHindi ? "इस भाव या ऊपर" : "At or above"}</option>
              <option value="below">{isHindi ? "इस भाव या नीचे" : "At or below"}</option>
            </select>
          </label>
          <label>
            <span>{isHindi ? "मंडी (खाली = मेरा जिला)" : "Mandi (blank = my district)"}</span>
            <input value={alertMandi} onChange={(e) => setAlertMandi(e.target.value)} placeholder={isHindi ? "खाली छोड़ें" : "Leave blank"} />
          </label>

          <div className="alert-form-actions">
            <button type="submit" className="primary-button" disabled={savingAlert}>
              <BellRing size={14} /> {savingAlert ? (isHindi ? "लगाया जा रहा है..." : "Setting...") : isHindi ? "अलर्ट लगाएं" : "Set alert"}
            </button>
          </div>
        </form>

        {alertNote && <p className="section-sub">{alertNote}</p>}

        {priceAlerts.length > 0 && (
          <div className="row-list">
            {priceAlerts.slice(0, 5).map((a) => (
              <div className="row-item" key={a.id}>
                <div className="row-main">
                  <div className="row-title">
                    {a.commodity} {a.direction === "below" ? (isHindi ? "≤" : "<=") : isHindi ? "≥" : ">="} ₹{Number(a.targetPricePerQtl).toLocaleString("en-IN")}
                  </div>
                  <div className="row-meta">
                    {a.mandi ? a.mandi : a.district ? a.district : isHindi ? "मेरा जिला" : "My district"} · {a.status}
                  </div>
                </div>
                <div className="row-actions">
                  {a.status === "open" && (
                    <button type="button" className="btn-quiet" onClick={() => stopPriceAlert(a.id)}>
                      {isHindi ? "बंद करें" : "Stop"}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {rates.length > visibleRates.length && (
        <div style={{ marginTop: "12px", textAlign: "center", fontSize: "12px", color: "#475569" }}>
          {isHindi
            ? `${visibleRates.length} में से ${rates.length} दरें दिख रही हैं। ज़िला या फसल चुनकर सूची छोटी करें।`
            : `Showing ${visibleRates.length} of ${rates.length} rates. Pick a district or crop to shorten the list.`}
        </div>
      )}

      <div style={{ marginTop: "20px", textAlign: "center", fontSize: "11.5px", color: "#64748b" }}>
        {isLiveFeed
          ? isHindi
            ? "स्रोत: AGMARKNET, कृषि एवं किसान कल्याण मंत्रालय, भारत सरकार (data.gov.in)।"
            : "Source: AGMARKNET, Ministry of Agriculture & Farmers Welfare, Govt. of India (data.gov.in)."
          : isHindi
            ? "ये नमूना भाव हैं, असली मंडी भाव नहीं। असली स्रोत: AGMARKNET (data.gov.in)।"
            : "These are sample prices, not real mandi rates. Real source: AGMARKNET (data.gov.in)."}
      </div>
    </div>
  );
}
