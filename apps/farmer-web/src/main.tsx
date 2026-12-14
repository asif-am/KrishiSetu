import React from "react";
import ReactDOM from "react-dom/client";
import { HashRouter } from "react-router-dom";
import { ClerkProvider } from "@clerk/clerk-react";
import "bootstrap/dist/css/bootstrap.min.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/primitives.css";
import "./styles/layout.css";
import "./styles/views.css";
import App from "./App";
import { LanguageProvider } from "./i18n";
import { AuthProvider, isClerkEnabled } from "./auth/authContext";
import ClerkAuthBridge from "./auth/ClerkAuthBridge";
import { FarmDataProvider } from "./context/FarmDataContext";
import { initSafeArea } from "./native/safeArea";

const clerkPublishableKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY?.trim() || "";

initSafeArea();

const root = document.getElementById("root");

if (!root) {
  throw new Error("Root element #root was not found.");
}

const appTree = (
  <HashRouter>
    <LanguageProvider>
      <AuthProvider>
        {isClerkEnabled && <ClerkAuthBridge />}
        <FarmDataProvider>
          <App />
        </FarmDataProvider>
      </AuthProvider>
    </LanguageProvider>
  </HashRouter>
);

ReactDOM.createRoot(root).render(
  <React.StrictMode>
    {clerkPublishableKey ? (
      <ClerkProvider publishableKey={clerkPublishableKey} afterSignOutUrl="#/dashboard">
        {appTree}
      </ClerkProvider>
    ) : (
      appTree
    )}
  </React.StrictMode>,
);

const isNativeApp = Boolean((window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.());

if ("serviceWorker" in navigator && !isNativeApp) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch((err) => {
      console.warn("[SW] Registration failed:", err);
    });
  });
}
