import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { AuthenticateWithRedirectCallback } from "@clerk/clerk-react";
import toast, { Toaster } from "react-hot-toast";
import type { Farm } from "./api";
import { LoginPage, RegisterPage } from "./auth/AuthPages";
import { isClerkEnabled, useFarmerAuth } from "./auth/authContext";
import AppLayout from "./components/AppLayout";
import { PageErrorBoundary } from "./components/PageErrorBoundary";
import { useFarmData } from "./context/FarmDataContext";

import { useLanguage } from "./i18n";
import { useAndroidBackButton } from "./native/useAndroidBackButton";
import { usePushNotifications } from "./native/usePushNotifications";
import type { Page } from "./types";

// Code-split secondary routes & modals (loaded on demand)
const ModernDashboard = lazy(() => import("./dashboard/ModernDashboard"));
const Assistant = lazy(() => import("./assistant/AssistantPage"));
const CommunityPage = lazy(() => import("./community/CommunityPage"));
const FarmPage = lazy(() => import("./farm/FarmPage"));
const CropsPage = lazy(() => import("./crops/CropsPage"));
const SoilPage = lazy(() => import("./soil/SoilPage"));
const FertilizerPage = lazy(() => import("./soil/FertilizerPage"));
const WeatherPage = lazy(() => import("./weather/WeatherPage"));
const MarketPage = lazy(() => import("./market/MarketPage"));
const AlertsPage = lazy(() => import("./alerts/AlertsPage"));
const SettingsPage = lazy(() => import("./settings/SettingsPage"));
const SchemesPage = lazy(() => import("./schemes/SchemesPage"));
const MarketplacePage = lazy(() => import("./marketplace/MarketplacePage"));
const AdminPage = lazy(() => import("./admin/AdminPage"));
const CropHealthScannerModal = lazy(() => import("./scanner/CropHealthScannerModal"));
const FarmMapModal = lazy(() => import("./components/FarmMapModal"));
const GlobalAddFarmModal = lazy(() => import("./farm/GlobalAddFarmModal"));
const AuthModal = lazy(() => import("./auth/AuthModal"));

const ViewLoadingSkeleton = () => (
  <div style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: "320px" }}>
    <div className="spinner-border text-success" role="status" style={{ width: "2.5rem", height: "2.5rem" }}>
      <span className="visually-hidden">Loading...</span>
    </div>
  </div>
);

const notifyToast = (msg: string) => {
  toast(msg);
};

function App() {
  const { language, setLanguage, t } = useLanguage();
  const { farmer, isAuthenticated, authLoading, onboardingPending, logout } = useFarmerAuth();
  const routerNavigate = useNavigate();
  const location = useLocation();
  const {
    farms, fields, crops, soilTests, selectedFarmId, selectedFarm, selectedField,
    apiOnline, aiOnline, speechOnline, isOnline, loading, lastSyncedAt,
    activeAlerts, readAlertIds, loadData, handleSelectFarm, handleSelectField,
    registerCreatedFarm, markAlertAsRead, dismissAlert, clearAllAlerts,
    openReminders, createReminder, completeReminder,
  } = useFarmData();

  const [authView, setAuthView] = useState<"login" | "register">("login");
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isGlobalAddFarmOpen, setIsGlobalAddFarmOpen] = useState(false);
  const [dashboardViewingMapFarm, setDashboardViewingMapFarm] = useState<Farm | null>(null);
  const [initialAssistantQuery, setInitialAssistantQuery] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const runWarmup = () => {
      void import("./voice/speechSynthesizer").then((m) => m.warmupVoices()).catch(() => {});
    };
    const win = window as Window & typeof globalThis;
    if ("requestIdleCallback" in win) {
      const idleId = win.requestIdleCallback(runWarmup, { timeout: 2000 });
      return () => win.cancelIdleCallback(idleId);
    }
    const timerId = setTimeout(runWarmup, 800);
    return () => clearTimeout(timerId);
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      setInitialAssistantQuery(undefined);
      setDashboardViewingMapFarm(null);
    }
  }, [isAuthenticated]);

  // Android back: close the top layer, else go back one screen, else keep the
  // app open in the background. The app must never close on a back press.
  const handleAndroidBack = useCallback(() => {
    if (isScannerOpen) {
      setIsScannerOpen(false);
      return true;
    }
    if (isGlobalAddFarmOpen) {
      setIsGlobalAddFarmOpen(false);
      return true;
    }
    if (isAuthModalOpen) {
      setIsAuthModalOpen(false);
      return true;
    }
    if (dashboardViewingMapFarm) {
      setDashboardViewingMapFarm(null);
      return true;
    }
    return false;
  }, [isScannerOpen, isGlobalAddFarmOpen, isAuthModalOpen, dashboardViewingMapFarm]);

  useAndroidBackButton(handleAndroidBack, [handleAndroidBack]);
  usePushNotifications(isAuthenticated);

  const navigateToPage = useCallback((next: Page, query?: string) => {
    if (query) setInitialAssistantQuery(query);
    routerNavigate(`/${next}`);
  }, [routerNavigate]);

  const defaultScannerCrop = useMemo(() => {
    if (!selectedFarmId) return crops[0]?.name || farmer.primaryCrop || undefined;
    const farmFieldIds = new Set(fields.filter((f) => f.farmId === selectedFarmId).map((f) => f.id));
    const match = crops.find((c) => c.farmId === selectedFarmId || farmFieldIds.has(c.fieldId));
    return match?.name || farmer.primaryCrop || undefined;
  }, [crops, fields, selectedFarmId, farmer.primaryCrop]);

  if (isClerkEnabled && location.pathname === "/sso-callback") {
    return <AuthenticateWithRedirectCallback />;
  }

  if (authLoading) {
    return <ViewLoadingSkeleton />;
  }

  // The shop admin is not a farmer: a password opens this page, and it needs
  // no farm, no login and no app shell.
  if (location.pathname === "/admin" || location.pathname.startsWith("/admin/")) {
    return (
      <Suspense fallback={<ViewLoadingSkeleton />}>
        <AdminPage />
      </Suspense>
    );
  }

  if (!isAuthenticated || onboardingPending) {
    return (
      <>
        <Toaster position="top-center" toastOptions={{ duration: 3000 }} />
        {onboardingPending || authView === "register" ? (
          <RegisterPage onSwitchToLogin={() => setAuthView("login")} />
        ) : (
          <LoginPage onSwitchToRegister={() => setAuthView("register")} />
        )}
      </>
    );
  }

  const farmSelection = { farms, selectedFarmId, onSelectFarm: handleSelectFarm };
  const sharedPageProps = { t, onToast: notifyToast, onNavigate: navigateToPage };

  return (
    <>
      <Toaster position="top-center" toastOptions={{ duration: 3000 }} />
      <AppLayout
        onOpenScanner={() => setIsScannerOpen(true)}
        onOpenAuthModal={() => setIsAuthModalOpen(true)}
        onOpenAddFarm={() => setIsGlobalAddFarmOpen(true)}
      >
        <Suspense fallback={<ViewLoadingSkeleton />}>
          <PageErrorBoundary label={location.pathname.replace("/", "") || "dashboard"}>
          <Routes>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={
              <ModernDashboard
                t={t} farmer={farmer} farm={selectedFarm} farms={farms} field={selectedField} fields={fields}
                crops={crops} soilTests={soilTests} alerts={activeAlerts} loading={loading}
                onNavigate={navigateToPage} onRefresh={loadData} lastSyncedAt={lastSyncedAt}
                onOpenVoiceAssistant={() => navigateToPage("assistant")} onOpenSoilOcr={() => navigateToPage("soil")}
                onOpenCropScanner={() => setIsScannerOpen(true)} onOpenProfileModal={() => setIsAuthModalOpen(true)}
                onOpenAddFarm={() => setIsGlobalAddFarmOpen(true)} onSelectFarm={handleSelectFarm}
                onViewFarmMap={setDashboardViewingMapFarm}
              />
            } />
            <Route path="/assistant" element={
              <Assistant
                language={language} onLanguageChange={setLanguage} farmer={farmer} crops={crops} soilTests={soilTests}
                farm={selectedFarm} field={selectedField} fields={fields} onSelectField={handleSelectField}
                aiOnline={aiOnline} isOnline={isOnline} initialQuery={initialAssistantQuery}
                onClearInitialQuery={() => setInitialAssistantQuery(undefined)} onRefresh={loadData}
                onCreateReminder={createReminder}
                {...farmSelection} {...sharedPageProps}
              />
            } />
            <Route path="/community" element={<CommunityPage />} />
            <Route path="/farm" element={<FarmPage farm={selectedFarm} fields={fields} crops={crops} soilTests={soilTests} onRefresh={loadData} isOnline={isOnline} lastSyncedAt={lastSyncedAt} reminders={openReminders} onCompleteReminder={completeReminder} {...farmSelection} {...sharedPageProps} />} />
            <Route path="/crops" element={<CropsPage crops={crops} fields={fields} onRefresh={loadData} onOpenCropScanner={() => setIsScannerOpen(true)} {...farmSelection} {...sharedPageProps} />} />
            <Route path="/soil" element={<SoilPage tests={soilTests} fields={fields} crops={crops} farmer={farmer} t={t} onRefresh={loadData} onToast={notifyToast} {...farmSelection} />} />
            <Route path="/fertilizer" element={<FertilizerPage farmer={farmer} farm={selectedFarm} fields={fields} crops={crops} soilTests={soilTests} {...farmSelection} {...sharedPageProps} />} />
            <Route path="/weather" element={<WeatherPage farmer={farmer} fields={fields} crops={crops} {...farmSelection} {...sharedPageProps} />} />
            <Route path="/market" element={<MarketPage farmer={farmer} farm={selectedFarm} lastSyncedAt={lastSyncedAt} farms={farms} selectedFarmId={selectedFarmId} onNavigate={(p, q) => navigateToPage(p as Page, q)} />} />
            <Route path="/schemes" element={<SchemesPage />} />
            <Route path="/marketplace" element={<MarketplacePage />} />
            <Route path="/alerts" element={
              <AlertsPage
                t={t} aiOnline={aiOnline} apiOnline={apiOnline} alerts={activeAlerts} readAlertIds={readAlertIds}
                onMarkAsRead={markAlertAsRead} onDismiss={dismissAlert} onClearAll={clearAllAlerts}
                onNavigate={(p, q) => navigateToPage(p as Page, q)} onToast={notifyToast} farm={selectedFarm} farmer={farmer}
                reminders={openReminders} onCompleteReminder={completeReminder}
                {...farmSelection}
              />
            } />
            <Route path="/settings" element={
              <SettingsPage
                farmer={farmer} onOpenAuthModal={() => setIsAuthModalOpen(true)}
                onLogout={() => { logout(); routerNavigate("/dashboard", { replace: true }); }}
                onNavigate={navigateToPage} language={language} setLanguage={setLanguage}
                aiOnline={aiOnline} apiOnline={apiOnline} speechOnline={speechOnline} t={t}
              />
            } />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
          </PageErrorBoundary>
        </Suspense>
      </AppLayout>

      <Suspense fallback={null}>
        {isAuthModalOpen && <AuthModal isOpen={isAuthModalOpen} onClose={() => setIsAuthModalOpen(false)} initialTab="edit" />}
        {isScannerOpen && (
          <CropHealthScannerModal
            isOpen={isScannerOpen} onClose={() => setIsScannerOpen(false)}
            onAskAI={(query) => navigateToPage("assistant", query)}
            initialAcreage={selectedFarm?.totalAreaAcres || 1.0} defaultCrop={defaultScannerCrop}
            farmId={selectedFarmId || undefined} fieldId={selectedField?.id || undefined}
            cropId={crops.find((c) => c.name === defaultScannerCrop)?.id}
            onScanSaved={() => void loadData()}
            farmerName={farmer.name} farmerLocation={[farmer.village, farmer.district, farmer.state].filter(Boolean).join(", ")}
          />
        )}
        {dashboardViewingMapFarm && <FarmMapModal farm={dashboardViewingMapFarm} onClose={() => setDashboardViewingMapFarm(null)} language={language} onRefresh={loadData} />}
        {isGlobalAddFarmOpen && (
          <GlobalAddFarmModal
            onClose={() => setIsGlobalAddFarmOpen(false)}
            onSuccess={async (newFarm) => { setIsGlobalAddFarmOpen(false); await registerCreatedFarm(newFarm); }}
            farmer={farmer} t={t} language={language}
          />
        )}
      </Suspense>
    </>
  );
}

export default App;
