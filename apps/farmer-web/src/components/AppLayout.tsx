import { useEffect, useState, type ReactNode } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Bell,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  CloudSun,
  FlaskConical,
  Globe,
  Home,
  Layers,
  MapPin,
  Menu,
  Plus,
  Settings,
  Sparkles,
  Sprout,
  Store,
  Tractor,
  TrendingUp,
  User,
  Users,
  Wheat,
  X,
} from "lucide-react";
import { useFarmerAuth } from "../auth/authContext";
import { useFarmData } from "../context/FarmDataContext";
import { usePullToRefresh } from "../hooks/usePullToRefresh";
import { useSafeInsets } from "../native/safeArea";
import { languageNames, useLanguage, type LanguageCode } from "../i18n";
import type { Page } from "../types";
import { localizeText } from "../utils/format";
import AssistantFab from "./AssistantFab";

const NAV_ITEMS: { id: Page; icon: ReactNode; key: keyof ReturnType<typeof useLanguage>["t"] }[] = [
  { id: "dashboard", icon: <Home size={18} />, key: "dashboard" },
  { id: "farm", icon: <Tractor size={18} />, key: "myFarm" },
  { id: "crops", icon: <Wheat size={18} />, key: "crops" },
  { id: "assistant", icon: <Sparkles size={18} />, key: "assistant" },
  { id: "community", icon: <Users size={18} />, key: "community" },
  { id: "soil", icon: <Layers size={18} />, key: "soil" },
  { id: "fertilizer", icon: <FlaskConical size={18} />, key: "fertilizerRecommendation" as any },
  { id: "weather", icon: <CloudSun size={18} />, key: "weather" },
  { id: "market", icon: <TrendingUp size={18} />, key: "market" },
  { id: "marketplace", icon: <Store size={18} />, key: "marketplace" as any },
  { id: "alerts", icon: <Bell size={18} />, key: "alerts" },
  { id: "settings", icon: <Settings size={18} />, key: "settings" },
];

export interface AppLayoutProps {
  children: ReactNode;
  onOpenScanner: () => void;
  onOpenAuthModal: () => void;
  onOpenAddFarm: () => void;
}

export default function AppLayout({
  children,
  onOpenScanner,
  onOpenAuthModal,
  onOpenAddFarm,
}: AppLayoutProps) {
  const { language, setLanguage, t } = useLanguage();
  const { farmer } = useFarmerAuth();
  const { farms, selectedFarm, apiOnline, isOnline, unreadAlertCount, loadData, handleSelectFarm } =
    useFarmData();
  const location = useLocation();
  const navigate = useNavigate();

  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [isFarmMenuOpen, setIsFarmMenuOpen] = useState(false);
  const { scrollContainerRef, pullDistance, isPullRefreshing, touchHandlers } = usePullToRefresh(loadData);
  const safeInsets = useSafeInsets();
  const [isPageEntering, setIsPageEntering] = useState(false);

  const page = (location.pathname.replace(/^\/+/, "").split("/")[0] || "dashboard") as Page;

  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
    window.scrollTo({ top: 0, behavior: "auto" });

    // Soft fade for the new screen, so pages do not pop in.
    setIsPageEntering(true);
    const timer = window.setTimeout(() => setIsPageEntering(false), 280);
    return () => window.clearTimeout(timer);
  }, [location.pathname, scrollContainerRef]);

  const routeTitles: Record<Page, string> = {
    dashboard: t.dashboard || "KrishiSetu",
    farm: t.myFarm || "My Farm",
    crops: t.crops || "Crops",
    assistant: language === "hi" ? "AI सलाह" : t.assistant || "Advisory",
    community: t.community || "Community",
    soil: language === "hi" ? "मृदा कार्ड" : t.soil || "Soil Card",
    fertilizer: language === "hi" ? "उर्वरक गाइड" : t.fertilizerRecommendation || "Fertilizer",
    weather: t.weather || "Weather",
    market: t.market || "Market",
    marketplace: "Marketplace",
    alerts: t.alerts || "Alerts",
    settings: t.settings || "Settings",
    schemes: language === "hi" ? "सरकारी योजनाएं" : "Govt Schemes",
    admin: "Shop admin",
  };

  const mobileTopbarTitle = page === "dashboard" ? "KrishiSetu" : routeTitles[page] || "KrishiSetu";

  const dockItems = [
    { id: "dashboard" as const, icon: Home, label: t.dashboard || "Home" },
    { id: "farm" as const, icon: Tractor, label: t.myFarm || "Farm" },
    { id: "scan" as const, icon: Camera, label: t.scanCrop || t.scanCard || "Scan", special: true },
    { id: "crops" as const, icon: Wheat, label: t.crops || "Crops" },
    { id: "market" as const, icon: TrendingUp, label: t.market || "Market" },
  ];

  return (
    <div
      className="app-shell"
      style={{
        paddingTop: `${safeInsets.top}px`,
        paddingLeft: `${safeInsets.left}px`,
        paddingRight: `${safeInsets.right}px`,
      }}
    >
      {/* 1. Desktop Left Sidebar (>= 992px) & Mobile Drawer (< 992px) */}
      <aside className={`app-sidebar ${isMobileNavOpen ? "mobile-open" : ""}`}>
        <div className="sidebar-brand-header">
          <div
            className="sidebar-brand-click"
            onClick={() => {
              navigate("/dashboard");
              setIsMobileNavOpen(false);
            }}
          >
            <div className="brand-icon-box"><Sprout size={20} /></div>
            <div className="brand-title-group">
              <span className="brand-main-title">KrishiSetu</span>
              <span className="brand-subtitle">{language === "hi" ? "आपका खेत साथी" : "Your farm assistant"}</span>
            </div>
          </div>
          <button
            type="button"
            className="sidebar-close-btn d-lg-none"
            onClick={() => setIsMobileNavOpen(false)}
            aria-label="Close menu"
          >
            <X size={18} />
          </button>
        </div>

        {/* Relocated Secondary Controls for Mobile Drawer (< 768px) */}
        <div className="drawer-mobile-controls d-md-none">
          <div className="drawer-control-row">
            <div className="drawer-lang-segmented" role="group" aria-label={language === "hi" ? "भाषा चुनें" : "Select Language"}>
              <button
                type="button"
                className={`drawer-lang-btn ${language === "en" ? "active" : ""}`}
                onClick={() => setLanguage("en")}
              >
                EN
              </button>
              <button
                type="button"
                className={`drawer-lang-btn ${language === "hi" ? "active" : ""}`}
                onClick={() => setLanguage("hi")}
              >
                हिं
              </button>
            </div>
            <span className={`drawer-status-pill ${isOnline ? "online" : "offline"}`}>
              <span className="status-dot" />
              <span>{isOnline ? (language === "hi" ? "ऑनलाइन" : "Online") : (language === "hi" ? "ऑफलाइन" : "Offline")}</span>
            </span>
          </div>

          <div className="drawer-farm-row">
            {farms.length > 0 ? (
              <select
                className="drawer-farm-select"
                aria-label={language === "hi" ? "सक्रिय फार्म बदलें" : "Switch active farm"}
                value={selectedFarm?.id || ""}
                onChange={(e) => {
                  handleSelectFarm(e.target.value);
                  setIsMobileNavOpen(false);
                }}
              >
                {farms.map((f) => (
                  <option key={f.id} value={f.id}>
                    {localizeText(f.name, language)}{f.totalAreaAcres ? ` · ${f.totalAreaAcres} Ac` : ""}
                  </option>
                ))}
              </select>
            ) : (
              <button
                type="button"
                className="drawer-add-farm-btn"
                onClick={() => {
                  setIsMobileNavOpen(false);
                  onOpenAddFarm();
                }}
              >
                <Plus size={14} />
                <span>{language === "hi" ? "नया फार्म जोड़ें" : "Add Farm"}</span>
              </button>
            )}
          </div>
        </div>

        <div className="sidebar-scroll-menu">
          <div className="sidebar-group-label">{language === "hi" ? "मेनू" : "Menu"}</div>
          <nav className="sidebar-nav">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.id}
                to={`/${item.id}`}
                className={({ isActive }) => `sidebar-nav-item ${isActive ? "active" : ""}`}
                style={{ textDecoration: "none" }}
                onClick={() => setIsMobileNavOpen(false)}
              >
                {({ isActive }) => (
                  <>
                    <span className="nav-item-icon">{item.icon}</span>
                    <span className="nav-item-text">
                      {item.id === "fertilizer" && language === "en" ? "Fertilizer Guide" : t[item.key] || item.key}
                    </span>
                    {isActive && <span className="nav-active-indicator" />}
                  </>
                )}
              </NavLink>
            ))}
          </nav>

          <div className="sidebar-scanner-card">
            <div className="scanner-card-icon"><Camera size={20} /></div>
            <div className="scanner-card-text">
              <strong>{t.cropScanner || "Crop Scanner"}</strong>
              <small>{t.instantLeafScan || "On-device leaf analysis"}</small>
            </div>
            <button
              className="scanner-card-action"
              onClick={() => {
                onOpenScanner();
                setIsMobileNavOpen(false);
              }}
              type="button"
            >
              {t.scanLeafNow || "Scan Leaf Now"}
            </button>
          </div>
        </div>

        <div className="sidebar-footer-box">
          <div className="system-health-mini">
            <span className={`status-indicator-dot ${apiOnline ? "live" : "offline"}`} />
            <div>
              <strong>{apiOnline ? (language === "hi" ? "ऑनलाइन" : "Online") : (language === "hi" ? "ऑफलाइन" : "Offline")}</strong>
              <small>{apiOnline ? (language === "hi" ? "खेत का डेटा लाइव है" : "Your farm data is live") : (language === "hi" ? "डेटा बाद में सिंक होगा" : "Data will sync later")}</small>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer Backdrop */}
      {isMobileNavOpen && (
        <div className="sidebar-backdrop d-lg-none" onClick={() => setIsMobileNavOpen(false)} />
      )}

      {/* 2. Main Body Area */}
      <div className="app-body-area">
        {/* Global Topbar (3-anchor clean bar on mobile < 768px; full telemetry bar on desktop >= 768px) */}
        <header className="app-topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="topbar-hamburger-btn d-lg-none"
              onClick={() => setIsMobileNavOpen((prev) => !prev)}
              aria-label="Toggle navigation"
            >
              <Menu size={20} />
            </button>
            {page !== "dashboard" ? (
              <button
                className="topbar-back-btn d-none d-md-inline-flex"
                onClick={() => navigate("/dashboard")}
                title={t.backToDashboard || "Back to Dashboard"}
                type="button"
              >
                <ChevronLeft size={18} className="back-chevron" />
                <div className="back-meta-box">
                  <span className="back-label">{routeTitles[page] || t.dashboard}</span>
                </div>
              </button>
            ) : (
              <div
                className="topbar-farmer-profile d-none d-md-flex"
                onClick={onOpenAuthModal}
                title={t.editProfile || "Profile & Settings"}
                style={{ cursor: "pointer" }}
              >
                <div className="topbar-avatar"><User size={18} /></div>
                <div className="topbar-user-meta">
                  <span className="topbar-greeting">
                    {t.welcome || "Namaste"}, {farmer.name ? farmer.name.split(" ")[0] : language === "hi" ? "किसान" : "Farmer"}
                  </span>
                  <span className="topbar-location">
                    <MapPin size={12} style={{ display: "inline", verticalAlign: "middle", marginRight: "3px" }} />
                    {farmer.district ? `${farmer.district}, ${farmer.state || "India"}` : language === "hi" ? "भारत" : "India"}
                  </span>
                </div>
              </div>
            )}

            {/* Farm Switcher / Add Farm Quick Pill (Desktop >= 768px only) */}
            <div className="d-none d-md-block" style={{ position: "relative" }}>
              {farms.length > 0 ? (
                <button
                  type="button"
                  className="topbar-farm-pill"
                  onClick={() => setIsFarmMenuOpen((prev) => !prev)}
                  title={language === "hi" ? "फार्म बदलें या नया बनाएं" : "Switch or Add Farm"}
                >
                  <Tractor size={14} />
                  <span>{localizeText(selectedFarm?.name, language) || (language === "hi" ? "फार्म चुनें" : "Select Farm")}</span>
                  {selectedFarm?.totalAreaAcres && (
                    <span style={{ opacity: 0.85, fontWeight: 500 }}>· {selectedFarm.totalAreaAcres} Ac</span>
                  )}
                  <ChevronDown size={14} className="pill-caret" />
                </button>
              ) : (
                <button
                  type="button"
                  className="topbar-farm-pill"
                  onClick={onOpenAddFarm}
                  style={{ background: "#ecfdf5", borderColor: "#10b981", color: "#065f46" }}
                  title={language === "hi" ? "नया फार्म पंजीकृत करें" : "Register a new farm"}
                >
                  <Tractor size={14} />
                  <span>+ {language === "hi" ? "फार्म जोड़ें" : "Add Farm"}</span>
                </button>
              )}

              {isFarmMenuOpen && (
                <div className="topbar-farm-dropdown">
                  <div className="topbar-farm-dropdown-header">
                    {language === "hi" ? "फार्म चुनें" : "Your Farms"}
                  </div>
                  {farms.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      className={`topbar-farm-dropdown-item ${f.id === selectedFarm?.id ? "active" : ""}`}
                      onClick={() => {
                        handleSelectFarm(f.id);
                        setIsFarmMenuOpen(false);
                      }}
                    >
                      <div>
                        <div>{localizeText(f.name, language)}</div>
                        <small style={{ color: "#64748b", fontSize: "11px", display: "block" }}>
                          {[f.village, f.district].filter(Boolean).join(", ") || (language === "hi" ? "स्थान सेट नहीं" : "No location")}
                        </small>
                      </div>
                      <div style={{ textAlign: "right" }}>
                        <span style={{ fontSize: "11px", fontWeight: 700, color: "#047857" }}>
                          {f.totalAreaAcres ? `${f.totalAreaAcres} Ac` : ""}
                        </span>
                        {f.id === selectedFarm?.id && <Check size={14} style={{ marginLeft: "4px", color: "var(--color-primary-600)" }} />}
                      </div>
                    </button>
                  ))}
                  <div className="topbar-farm-dropdown-footer">
                    <button
                      type="button"
                      className="topbar-farm-dropdown-action"
                      onClick={() => {
                        setIsFarmMenuOpen(false);
                        onOpenAddFarm();
                      }}
                    >
                      + {language === "hi" ? "नया फार्म जोड़ें" : "Add New Farm"}
                    </button>
                    <button
                      type="button"
                      className="topbar-farm-dropdown-action"
                      onClick={() => {
                        setIsFarmMenuOpen(false);
                        navigate("/farm");
                      }}
                      style={{ color: "#2563eb" }}
                    >
                      <Settings size={13} style={{ display: "inline", verticalAlign: "middle", marginRight: "4px" }} />
                      {language === "hi" ? "सभी फार्म प्रबंधित करें →" : "Manage Farms →"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Mobile Center Anchor (< 768px): Brand Wordmark or Concise Route Title */}
          <div className="topbar-mobile-center d-md-none">
            <span className={`topbar-mobile-title ${page === "dashboard" ? "is-brand" : ""}`}>
              {mobileTopbarTitle}
            </span>
          </div>

          <div className="topbar-right">
            <div
              className={`topbar-status-badge d-none d-md-inline-flex ${isOnline ? "online" : "offline"}`}
              title={isOnline ? (language === "hi" ? "ऑनलाइन" : "Online") : (language === "hi" ? "ऑफलाइन" : "Offline")}
            >
              <span className="status-dot" />
              <span className="status-label">{isOnline ? (language === "hi" ? "ऑनलाइन" : "Online") : (language === "hi" ? "ऑफलाइन" : "Offline")}</span>
            </div>

            <label className="topbar-lang-pill d-none d-md-inline-flex" title="Select Language / भाषा चुनें">
              <Globe size={14} className="lang-icon" />
              <select value={language} onChange={(e) => setLanguage(e.target.value as LanguageCode)}>
                {Object.entries(languageNames).map(([code, name]) => {
                  const isAvailable = isOnline || code === "en" || code === "hi";
                  return (
                    <option key={code} value={code} disabled={!isAvailable}>
                      {name} {!isAvailable ? "(Online)" : ""}
                    </option>
                  );
                })}
              </select>
            </label>

            <button
              className="topbar-bell-btn"
              onClick={() => navigate("/alerts")}
              title={language === "hi" ? "अलर्ट" : "Alerts"}
              type="button"
            >
              <Bell size={18} className="bell-icon" />
              {unreadAlertCount > 0 && (
                <>
                  <span className="bell-badge d-none d-md-flex">{unreadAlertCount}</span>
                  <span className="bell-unread-dot d-md-none" aria-label={`${unreadAlertCount} unread alerts`} />
                </>
              )}
            </button>
          </div>
        </header>

        {/* Scrollable Content Viewport + Pull-to-Refresh */}
        <main
          ref={scrollContainerRef}
          className="app-main-content"
          style={{ paddingBottom: `calc(var(--bottom-dock-h, 64px) + var(--safe-bottom, 0px) + 32px)` }}
          {...touchHandlers}
        >
          {(pullDistance > 14 || isPullRefreshing) && (
            <div className="pull-refresh-pill" style={{ height: `${Math.max(32, pullDistance)}px` }}>
              <span>
                {isPullRefreshing
                  ? language === "hi"
                    ? "डेटा अपडेट हो रहा है..."
                    : "Updating farm data..."
                  : language === "hi"
                    ? "ताज़ा करने के लिए छोड़ें"
                    : "Release to refresh"}
              </span>
            </div>
          )}
          <div className={`page-content-wrapper${isPageEntering ? " page-transition-in" : ""}`}>{children}</div>
        </main>

        {page !== "assistant" && (
          <nav
            className="mobile-bottom-dock"
            aria-label="Bottom Navigation"
            style={{ bottom: 0 }}
          >
            {dockItems.map((item) => {
              const Icon = item.icon;
              if (item.special) {
                return (
                  <button
                    key={item.id}
                    className="dock-btn dock-special-btn"
                    onClick={onOpenScanner}
                    type="button"
                  >
                    <span className="dock-icon"><Icon size={22} strokeWidth={2.2} /></span>
                    <span className="dock-label">{item.label}</span>
                  </button>
                );
              }
              return (
                <NavLink
                  key={item.id}
                  to={`/${item.id}`}
                  className={({ isActive }) => `dock-btn ${isActive ? "active" : ""}`}
                  style={{ textDecoration: "none" }}
                >
                  {({ isActive }) => (
                    <>
                      <span className="dock-icon"><Icon size={20} strokeWidth={isActive ? 2.5 : 1.9} /></span>
                      <span className="dock-label">{item.label}</span>
                    </>
                  )}
                </NavLink>
              );
            })}
          </nav>
        )}

        {page !== "assistant" && (
          <AssistantFab onOpenAssistant={() => navigate("/assistant")} />
        )}
      </div>
    </div>
  );
}
