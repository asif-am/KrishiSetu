import { useEffect } from "react";

type CapacitorWindow = Window & {
  Capacitor?: { isNativePlatform?: () => boolean };
};

/**
 * Makes the Android back gesture go to the previous screen instead of closing
 * the app. `handleBack` returns true when it consumed the press.
 */
export function useAndroidBackButton(handleBack: () => boolean, deps: unknown[]): void {
  useEffect(() => {
    const isNative = Boolean((window as CapacitorWindow).Capacitor?.isNativePlatform?.());
    if (!isNative) return;

    let remove: (() => void) | undefined;
    let cancelled = false;

    void import("@capacitor/app")
      .then(({ App }) =>
        App.addListener("backButton", () => {
          const handled = handleBack();
          if (handled) return;
          if (window.history.length > 1) {
            window.history.back();
            return;
          }
          // Already on the first screen: send the app to the background, keep it open.
          void App.minimizeApp().catch(() => App.exitApp());
        }),
      )
      .then((listener) => {
        if (cancelled) {
          void listener.remove();
          return;
        }
        remove = () => {
          void listener.remove();
        };
      })
      .catch((error) => {
        console.warn("[Back] Android back listener not available:", error);
      });

    return () => {
      cancelled = true;
      remove?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
