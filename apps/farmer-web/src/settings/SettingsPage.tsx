import { useState, type CSSProperties } from "react";
import {
  User,
  ShieldCheck,
  Globe,
  RefreshCw,
  Edit,
  MapPin,
  Wheat,
  Phone,
  LogOut,
  PhoneCall,
  Check,
  X,
  ChevronRight,
  Settings2,
  Info,
  Bell,
  BellOff,
  Trash2,
} from "lucide-react";
import { UserButton } from "@clerk/clerk-react";
import { PageHeader } from "../components/CommonUI";
import { isClerkEnabled } from "../auth/authContext";
import type { FarmerProfile } from "../auth/types";
import { languageNames, type LanguageCode, useLanguage } from "../i18n";
import type { Page } from "../types";
import { getSafeAreaReport, useSafeInsets } from "../native/safeArea";
import { formatLocationParts, toTitleCase } from "../utils/format";
import { API_URL, SPEECH_URL, api, setServerAddress } from "../api";
import { normalizeServerAddress } from "../services/serverConfig";
import { subscribeWebPush } from "../services/pushService";

/** The push hook and this switch both read this key. */
export const NOTIFY_KEY = "krishisetu.notifications";

function readNotifyPref(): boolean {
  try {
    return localStorage.getItem(NOTIFY_KEY) !== "off";
  } catch {
    return true;
  }
}

export interface SettingsPageProps {
  farmer: FarmerProfile;
  onOpenAuthModal: () => void;
  onLogout: () => void;
  onNavigate?: (page: Page) => void;
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  aiOnline: boolean;
  apiOnline: boolean;
  speechOnline: boolean;
  t: ReturnType<typeof useLanguage>["t"];
}

const BADGE_STYLE: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: "6px",
  background: "rgba(255,255,255,0.15)",
  padding: "4px 10px",
  borderRadius: "8px",
  fontSize: "12px",
  color: "#ffffff",
};

const APP_VERSION = (import.meta.env.VITE_APP_VERSION as string | undefined) || "1.0.0";

// Taps the farmer must give the version row to open the service tools.
const DEV_TAPS = 7;

export function SettingsPage({
  farmer,
  onOpenAuthModal,
  onLogout,
  onNavigate,
  language,
  setLanguage,
  aiOnline,
  apiOnline,
  speechOnline,
  t,
}: SettingsPageProps) {
  const isHindi = language === "hi";
  // Shows what the phone measures for the status bar and the gesture bar.
  useSafeInsets();
  const safeReport = getSafeAreaReport();

  // The server address is a service tool, not a farmer setting. It stays
  // hidden until a helper taps the app version row a few times.
  const [devTaps, setDevTaps] = useState(0);
  const [showTools, setShowTools] = useState(false);
  const [serverInput, setServerInput] = useState(API_URL);
  const [voiceInput, setVoiceInput] = useState(SPEECH_URL);
  const [serverNote, setServerNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [testingServer, setTestingServer] = useState(false);

  // Alert notifications: the farmer can turn the phone alerts off here.
  const [notifyOn, setNotifyOn] = useState(readNotifyPref);
  const [notifyBusy, setNotifyBusy] = useState(false);
  const [notifyNote, setNotifyNote] = useState<string | null>(null);
  // Delete-my-data: the request opens in place, it does not delete by itself.
  const [showDeleteHelp, setShowDeleteHelp] = useState(false);

  const toggleNotifications = async () => {
    if (notifyBusy) return;
    setNotifyBusy(true);
    setNotifyNote(null);
    const next = !notifyOn;
    try {
      const native = Boolean((window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.());
      if (next && !native) {
        const ok = await subscribeWebPush(api);
        setNotifyNote(
          ok
            ? isHindi
              ? "सूचनाएं चालू हैं।"
              : "Alerts are on."
            : isHindi
              ? "ब्राउज़र ने सूचना की अनुमति नहीं दी।"
              : "The browser did not allow notifications."
        );
      } else if (next && native) {
        setNotifyNote(isHindi ? "फोन की सेटिंग में भी सूचना चालू रखें।" : "Also keep alerts on for this app in phone settings.");
      } else if (!native) {
        const reg = await navigator.serviceWorker?.ready;
        const sub = await reg?.pushManager.getSubscription();
        await sub?.unsubscribe();
        setNotifyNote(isHindi ? "सूचनाएं बंद कर दी गईं।" : "Alerts are off.");
      } else {
        setNotifyNote(isHindi ? "सूचनाएं बंद कर दी गईं।" : "Alerts are off.");
      }
      try {
        localStorage.setItem(NOTIFY_KEY, next ? "on" : "off");
      } catch {
        // A full disk must not stop the switch.
      }
      setNotifyOn(next);
    } catch (err) {
      setNotifyNote((err as Error).message);
    } finally {
      setNotifyBusy(false);
    }
  };

  const tapVersion = () => {
    if (showTools) return;
    const next = devTaps + 1;
    setDevTaps(next);
    if (next >= DEV_TAPS) setShowTools(true);
  };

  const testServer = async () => {
    setTestingServer(true);
    setServerNote(null);
    const base = normalizeServerAddress(serverInput);
    const healthUrl = `${base.replace(/\/api\/v\d+$/i, "")}/health`;
    const started = Date.now();
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const res = await fetch(healthUrl, { cache: "no-store", signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setServerNote({ ok: true, text: `Server answered in ${Date.now() - started} ms` });
    } catch (err) {
      setServerNote({ ok: false, text: `Cannot reach the server: ${(err as Error).message}` });
    } finally {
      setTestingServer(false);
    }
  };

  const saveServer = () => {
    const saved = setServerAddress(serverInput, voiceInput);
    setServerInput(saved);
    setServerNote({ ok: true, text: "Server address saved. Reloading the app…" });
    window.setTimeout(() => window.location.reload(), 600);
  };

  const tools = [
    { label: isHindi ? "डेटा सेव" : "Data save", online: apiOnline },
    { label: isHindi ? "फसल सलाह" : "Crop advice", online: aiOnline },
    { label: isHindi ? "ध्वनि सहायक" : "Voice", online: speechOnline },
  ];

  return (
    <div className="ref-profile-page universal-page-layout">
      <PageHeader
        title={t.settings || "Settings"}
        subtitle={t.settingsSubtitle || "Your account and language"}
        icon={<User size={22} />}
      />

      {/* One card holds the account facts. Every value below appears once. */}
      <section className="farm-banner-modern">
        <div className="farm-banner-meta">
          <h2>{farmer.name || (isHindi ? "किसान साथी" : "Farmer")}</h2>
          <p style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
            <MapPin size={13} />
            <span>{formatLocationParts([farmer.village, farmer.state]) || (isHindi ? "भारत" : "India")}</span>
            <span>·</span>
            <Wheat size={13} />
            <span>{farmer.primaryCrop || (isHindi ? "फसल दर्ज नहीं" : "No crop added")}</span>
          </p>
          <div style={{ marginTop: "12px", display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
            {isClerkEnabled && <UserButton />}
            <span style={BADGE_STYLE}>
              <Phone size={13} /> {farmer.phone || (isHindi ? "फोन जुड़ा है" : "Phone linked")}
            </span>
            <span style={BADGE_STYLE}>
              <ShieldCheck size={13} /> {isHindi ? "पिन से सुरक्षित" : "PIN protected"}
            </span>
          </div>
        </div>

        <div className="farm-banner-stat-box">
          <small style={{ color: "#a7f3d0", fontSize: "12px", fontWeight: 600 }}>
            {isHindi ? "कुल भूमि" : "Total land"}
          </small>
          <div style={{ fontSize: "28px", fontWeight: 800, color: "#ffffff", marginTop: "4px", fontVariantNumeric: "tabular-nums" }}>
            {farmer.landAreaAcres || 0} <span style={{ fontSize: "15px", fontWeight: 600 }}>{t.acresUnit || "Acres"}</span>
          </div>
          <button
            type="button"
            className="btn-sm hero-banner-btn-white"
            style={{ marginTop: "12px", width: "100%", maxWidth: "100%", justifyContent: "center" }}
            onClick={onOpenAuthModal}
          >
            <Edit size={14} />
            <span>{t.editProfile || "Edit profile"}</span>
          </button>
        </div>
      </section>

      <section className="panel ref-settings-menu" aria-label={t.settings || "Settings"}>
        <button type="button" className="ref-menu-item ref-menu-item-action" onClick={() => onNavigate?.("farm")}>
          <span className="ref-menu-left">
            <span className="ref-menu-icon">
              <Wheat size={18} />
            </span>
            <span>
              <strong>{t.myFarm || "My farm"}</strong>
              <small>{isHindi ? "खेत का नक्शा और रिकॉर्ड" : "Farm map, crops and records"}</small>
            </span>
          </span>
          <ChevronRight size={18} className="ref-chevron" />
        </button>

        <div className="ref-menu-item ref-menu-item-select" style={{ cursor: "default" }}>
          <div className="ref-menu-left">
            <span className="ref-menu-icon">
              <Globe size={18} />
            </span>
            <div>
              <strong>{t.language || "Language"}</strong>
              <small>{isHindi ? "ऐप इस भाषा में चलेगा" : "The app uses this language"}</small>
            </div>
          </div>
          <select className="ref-lang-select" value={language} onChange={(e) => setLanguage(e.target.value as LanguageCode)}>
            {Object.entries(languageNames).map(([code, name]) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </select>
        </div>

        <div className="ref-menu-item" style={{ cursor: "default" }}>
          <div className="ref-menu-left">
            <span className="ref-menu-icon">{notifyOn ? <Bell size={18} /> : <BellOff size={18} />}</span>
            <div>
              <strong>{isHindi ? "मौसम व फसल सूचनाएं" : "Weather and crop alerts"}</strong>
              <small>{isHindi ? "इस फोन पर सूचना भेजें" : "Send alerts to this phone"}</small>
              {notifyNote && <small style={{ marginTop: "2px", color: "#065f46", fontWeight: 600 }}>{notifyNote}</small>}
            </div>
          </div>
          <button
            type="button"
            role="switch"
            className="ref-switch"
            aria-checked={notifyOn}
            aria-label={isHindi ? "मौसम व फसल सूचनाएं" : "Weather and crop alerts"}
            onClick={() => void toggleNotifications()}
            disabled={notifyBusy}
          >
            <span className="ref-switch-knob" />
          </button>
        </div>

        <button type="button" className="ref-menu-item ref-menu-item-action" onClick={() => window.open("tel:18001801551")}>
          <span className="ref-menu-left">
            <span className="ref-menu-icon">
              <PhoneCall size={18} />
            </span>
            <span>
              <strong>{isHindi ? "किसान कॉल सेंटर" : "Kisan Call Centre"}</strong>
              <small>1800-180-1551 · {isHindi ? "सुबह 6 से रात 10" : "6 AM to 10 PM"}</small>
            </span>
          </span>
          <ChevronRight size={18} className="ref-chevron" />
        </button>

        <div className="ref-menu-item" style={{ cursor: "default", alignItems: "flex-start" }}>
          <div className="ref-menu-left" style={{ alignItems: "flex-start" }}>
            <span className="ref-menu-icon ref-menu-icon-danger">
              <Trash2 size={18} />
            </span>
            <div style={{ flex: 1 }}>
              <button
                type="button"
                className="ref-row-toggle"
                aria-expanded={showDeleteHelp}
                onClick={() => setShowDeleteHelp((v) => !v)}
              >
                <strong>{isHindi ? "मेरा डेटा मिटाएं" : "Delete my data"}</strong>
                <ChevronRight size={16} style={{ transform: showDeleteHelp ? "rotate(90deg)" : "none" }} />
              </button>
              <small>{isHindi ? "खाता और खेत का सारा रिकॉर्ड हटवाएं" : "Remove your account and all farm records"}</small>
              {showDeleteHelp && (
                <div style={{ marginTop: "8px", fontSize: "12.5px", color: "#475569", lineHeight: 1.5 }}>
                  <p style={{ margin: "0 0 8px" }}>
                    {isHindi
                      ? "कोई किसान अपना डेटा गलती से न मिटाए, इसलिए यह काम हमारी टीम करती है। नीचे दिए नंबर पर कॉल करें। 7 दिन में सारा डेटा हट जाएगा।"
                      : "To stop accidental loss, our team removes data for you. Call the number below. All your data is removed within 7 days."}
                  </p>
                  <button type="button" className="btn-sm btn-danger" onClick={() => window.open("tel:18001801551")}>
                    <PhoneCall size={14} /> {isHindi ? "1800-180-1551 पर कॉल करें" : "Call 1800-180-1551"}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="ref-menu-item" style={{ cursor: "default" }} onClick={tapVersion}>
          <div className="ref-menu-left">
            <span className="ref-menu-icon">
              <Info size={18} />
            </span>
            <div>
              <strong>{t.appName || "KrishiSetu"}</strong>
              <small>
                {isHindi ? "संस्करण" : "Version"} {APP_VERSION}
                {!showTools && devTaps >= 4 ? ` · ${DEV_TAPS - devTaps} ${isHindi ? "टैप और" : "more taps"}` : ""}
              </small>
            </div>
          </div>
        </div>

        {showTools && (
          <div style={{ display: "flex", flexDirection: "column", gap: "12px", borderTop: "1px dashed var(--color-border-subtle, #DCE2D8)", paddingTop: "12px" }}>
            <div className="ref-menu-item" style={{ cursor: "default", alignItems: "flex-start" }}>
              <div className="ref-menu-left" style={{ alignItems: "flex-start" }}>
                <span className="ref-menu-icon">
                  <Settings2 size={18} />
                </span>
                <div style={{ flex: 1 }}>
                  <strong>{isHindi ? "सर्वर पता (सेवा टूल)" : "Server address (service tool)"}</strong>
                  <small style={{ marginBottom: "8px" }}>
                    {isHindi
                      ? "केवल सहायक के लिए। किसान को इसे बदलने की जरूरत नहीं है।"
                      : "For a helper only. A farmer does not need to change this."}
                  </small>
                  <input
                    type="text"
                    inputMode="url"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    aria-label={isHindi ? "सर्वर पता" : "Server address"}
                    value={serverInput}
                    onChange={(e) => setServerInput(e.target.value)}
                    placeholder="http://192.168.1.5:4000/api/v1"
                    style={{
                      width: "100%",
                      boxSizing: "border-box",
                      padding: "9px 11px",
                      borderRadius: "10px",
                      border: "1px solid var(--color-border-subtle, #DCE2D8)",
                      fontSize: "13px",
                    }}
                  />
                  <input
                    type="text"
                    inputMode="url"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    aria-label={isHindi ? "आवाज़ सेवा पता" : "Voice server address"}
                    value={voiceInput}
                    onChange={(e) => setVoiceInput(e.target.value)}
                    placeholder="http://192.168.1.5:4109"
                    style={{
                      width: "100%",
                      boxSizing: "border-box",
                      padding: "9px 11px",
                      borderRadius: "10px",
                      border: "1px solid var(--color-border-subtle, #DCE2D8)",
                      fontSize: "13px",
                      marginTop: "6px",
                    }}
                  />
                  <small style={{ marginTop: "4px" }}>{isHindi ? "आवाज़ सेवा (जरूरी नहीं)" : "Voice server (optional)"}</small>
                  <div style={{ display: "flex", gap: "8px", marginTop: "10px", flexWrap: "wrap" }}>
                    <button type="button" className="btn-sm btn-success" onClick={saveServer}>
                      <Check size={14} /> {isHindi ? "सहेजें" : "Save"}
                    </button>
                    <button type="button" className="btn-sm btn-outline-secondary" onClick={() => void testServer()} disabled={testingServer}>
                      <RefreshCw size={14} /> {testingServer ? "Testing…" : isHindi ? "जाँचें" : "Test"}
                    </button>
                    {serverInput !== API_URL && (
                      <button
                        type="button"
                        className="btn-sm btn-outline-secondary"
                        onClick={() => {
                          setServerInput(API_URL);
                          setVoiceInput(SPEECH_URL);
                          setServerNote(null);
                        }}
                      >
                        {isHindi ? "पुराना" : "Undo"}
                      </button>
                    )}
                  </div>
                  {serverNote && (
                    <small style={{ marginTop: "8px", color: serverNote.ok ? "#15803d" : "#b91c1c", fontWeight: 600 }}>
                      {serverNote.text}
                    </small>
                  )}
                </div>
              </div>
            </div>

            <div className="ref-menu-item" style={{ cursor: "default" }}>
              <div className="ref-menu-left">
                <span className="ref-menu-icon">
                  <Check size={18} />
                </span>
                <div>
                  <strong>{isHindi ? "सेवाएं चालू हैं?" : "Services online?"}</strong>
                  <div style={{ display: "flex", gap: "8px", marginTop: "4px", flexWrap: "wrap" }}>
                    {tools.map((svc, idx) => (
                      <span
                        key={idx}
                        style={{
                          fontSize: "12px",
                          padding: "2px 8px",
                          borderRadius: "6px",
                          background: svc.online ? "#dcfce7" : "#fee2e2",
                          color: svc.online ? "#15803d" : "#b91c1c",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "4px",
                          fontWeight: 600,
                        }}
                      >
                        {svc.label} {svc.online ? <Check size={12} /> : <X size={12} />}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="ref-menu-item" style={{ cursor: "default", alignItems: "flex-start" }}>
              <div className="ref-menu-left" style={{ alignItems: "flex-start" }}>
                <span className="ref-menu-icon">
                  <Settings2 size={18} />
                </span>
                <div>
                  <strong>{isHindi ? "स्क्रीन माप" : "Screen measurement"}</strong>
                  <small style={{ lineHeight: 1.6 }}>
                    {isHindi ? "ऊपर" : "Top"} {safeReport.top}px · {isHindi ? "दायाँ" : "Right"} {safeReport.right}px ·{" "}
                    {isHindi ? "नीचे" : "Bottom"} {safeReport.bottom}px · {isHindi ? "बायाँ" : "Left"} {safeReport.left}px
                    <br />
                    {isHindi ? "स्रोत" : "Source"}: {safeReport.source} · {safeReport.viewportWidth}×{safeReport.viewportHeight} ·{" "}
                    {safeReport.devicePixelRatio}x · {safeReport.measuredAt}
                  </small>
                </div>
              </div>
            </div>
          </div>
        )}

        <button type="button" className="ref-menu-item ref-menu-item-action ref-menu-item-danger" onClick={onLogout}>
          <span className="ref-menu-left">
            <span className="ref-menu-icon ref-menu-icon-danger">
              <LogOut size={18} />
            </span>
            <span>
              <strong>{t.logoutConfirm || "Log out"}</strong>
              <small>{isHindi ? "इस फोन से बाहर निकलें" : "Sign out of this phone"}</small>
            </span>
          </span>
        </button>
      </section>
    </div>
  );
}

export default SettingsPage;
