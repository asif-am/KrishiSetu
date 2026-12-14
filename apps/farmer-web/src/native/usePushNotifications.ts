import { useEffect } from "react";
import { Capacitor } from "@capacitor/core";
import { api } from "../api";

/**
 * Android push setup.
 *
 * Safety rule: this hook must never crash the app. The native push code
 * throws on the main thread when the build has no Firebase setup (no
 * google-services.json). Capacitor turns that throw into a hard app crash,
 * and the JavaScript catch below cannot stop it. So this hook:
 *   1. runs only on a real Android/iOS device (never in a browser),
 *   2. checks that the native plugin is really registered before calling it,
 *   3. catches every failure and only logs it.
 * Push stays off until Firebase is added to the build. The app itself works
 * without push.
 */
export function usePushNotifications(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    // The farmer can turn alerts off in Settings. The preference lives in
    // localStorage under the same key the Settings page writes.
    try {
      if (localStorage.getItem("krishisetu.notifications") === "off") return;
    } catch {
      // Private mode: keep the default, which is on.
    }
    if (!Capacitor.isNativePlatform()) return;
    if (Capacitor.getPlatform() !== "android" && Capacitor.getPlatform() !== "ios") return;
    // Android push needs a Firebase setup file (google-services.json) in the
    // build. Without it the native push call closes the app, and no
    // JavaScript check can detect that from here. So push stays fully off
    // until the build sets VITE_ENABLE_ANDROID_PUSH=true (do that only when
    // google-services.json is in android/app/).
    if (import.meta.env.VITE_ENABLE_ANDROID_PUSH !== "true") return;

    let cancelled = false;
    (async () => {
      try {
        const { PushNotifications } = await import("@capacitor/push-notifications");

        // The plugin proxy always looks attached, even when the native side
        // is missing. Ask the bridge directly: is the plugin registered?
        // Capacitor 8 core does not type this helper, so read it off the
        // global object with a guard.
        const cap = Capacitor as unknown as {
          getPluginHeader?: (name: string) => unknown;
        };
        const pluginHeader =
          typeof cap.getPluginHeader === "function"
            ? cap.getPluginHeader("PushNotifications")
            : undefined;
        if (!pluginHeader) {
          console.warn("[Push] Native plugin not registered in this build. Push is off.");
          return;
        }

        const perm = await PushNotifications.checkPermissions();
        if (perm.receive !== "granted") {
          const asked = await PushNotifications.requestPermissions();
          if (asked.receive !== "granted") return;
        }

        await PushNotifications.addListener("registration", async (token) => {
          if (cancelled) return;
          try {
            await api.ai.push.subscribeAndroid({ token: token.value });
          } catch (err) {
            console.warn("[Push] save android token failed:", err);
          }
        });
        await PushNotifications.addListener("pushNotificationReceived", (notif) => {
          // The system already shows the notification; nothing extra needed.
          console.log("[Push] received:", notif.title);
        });
        await PushNotifications.addListener("pushNotificationActionPerformed", (action) => {
          const url = (action.notification.data as { url?: string } | undefined)?.url;
          if (url) window.location.hash = url.replace(/^#/, "");
        });

        await PushNotifications.register();
      } catch (err) {
        // Never crash the app for push. Log only.
        console.warn("[Push] setup skipped:", err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled]);
}
