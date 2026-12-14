import { useEffect, useState } from "react";

/**
 * Screen edge padding for phones.
 *
 * Why this file exists: the app must stay clear of the status bar (top) and the
 * gesture bar (bottom) even when the Capacitor CSS variables are missing.
 *
 * Order of sources:
 *   1. `--safe-area-inset-*` CSS variables from the Capacitor Android shell.
 *      When the shell pads the WebView itself, these are present but 0px, so a
 *      present-but-zero value still counts as a real answer.
 *   2. `env(safe-area-inset-*)`, read from a probe element.
 *   3. The Android activity measures the window insets and calls
 *      `window.__krishisetuSetInsets(top, right, bottom, left)`.
 *
 * The measured numbers are written to the document as CSS variables and are
 * also applied element by element by the layout, so a missing variable can
 * never leave the top bar or the dock under the system bars.
 */

export interface SafeInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export type SafeAreaSource = "shell-css" | "env" | "android" | "none";

export interface SafeAreaReport extends SafeInsets {
  source: SafeAreaSource;
  viewportWidth: number;
  viewportHeight: number;
  devicePixelRatio: number;
  measuredAt: string;
}

const ZERO: SafeInsets = { top: 0, right: 0, bottom: 0, left: 0 };

let current: SafeInsets = ZERO;
let source: SafeAreaSource = "none";
let started = false;

const listeners = new Set<(insets: SafeInsets) => void>();

function clean(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.round(value * 10) / 10;
}

function publish(next: SafeInsets, from: SafeAreaSource) {
  const cleanInsets: SafeInsets = {
    top: clean(next.top),
    right: clean(next.right),
    bottom: clean(next.bottom),
    left: clean(next.left),
  };
  current = cleanInsets;
  source = from;

  if (typeof document !== "undefined") {
    const root = document.documentElement;
    root.style.setProperty("--safe-area-inset-top", `${cleanInsets.top}px`);
    root.style.setProperty("--safe-area-inset-right", `${cleanInsets.right}px`);
    root.style.setProperty("--safe-area-inset-bottom", `${cleanInsets.bottom}px`);
    root.style.setProperty("--safe-area-inset-left", `${cleanInsets.left}px`);
    root.style.setProperty("--safe-top", `${cleanInsets.top}px`);
    root.style.setProperty("--safe-right", `${cleanInsets.right}px`);
    root.style.setProperty("--safe-bottom", `${cleanInsets.bottom}px`);
    root.style.setProperty("--safe-left", `${cleanInsets.left}px`);
  }

  listeners.forEach((listener) => listener(cleanInsets));
}

/** Reads one `--safe-area-inset-*` variable. Returns null when it is not set. */
function readShellInset(name: string): number | null {
  if (typeof window === "undefined") return null;
  const raw = window.getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  if (!raw) return null;
  const value = Number.parseFloat(raw);
  if (!Number.isFinite(value)) return null;
  return clean(value);
}

function readShellInsets(): SafeInsets | null {
  const top = readShellInset("--safe-area-inset-top");
  const right = readShellInset("--safe-area-inset-right");
  const bottom = readShellInset("--safe-area-inset-bottom");
  const left = readShellInset("--safe-area-inset-left");
  if (top === null && right === null && bottom === null && left === null) return null;
  return { top: top ?? 0, right: right ?? 0, bottom: bottom ?? 0, left: left ?? 0 };
}

function readEnvInsets(): SafeInsets {
  if (typeof document === "undefined" || !document.body) return ZERO;
  const probe = document.createElement("div");
  probe.setAttribute("aria-hidden", "true");
  probe.style.cssText = [
    "position:fixed",
    "top:0",
    "left:0",
    "width:0",
    "height:0",
    "visibility:hidden",
    "pointer-events:none",
    "padding-top:env(safe-area-inset-top, 0px)",
    "padding-right:env(safe-area-inset-right, 0px)",
    "padding-bottom:env(safe-area-inset-bottom, 0px)",
    "padding-left:env(safe-area-inset-left, 0px)",
  ].join(";");
  document.body.appendChild(probe);
  const style = window.getComputedStyle(probe);
  const insets = {
    top: Number.parseFloat(style.paddingTop) || 0,
    right: Number.parseFloat(style.paddingRight) || 0,
    bottom: Number.parseFloat(style.paddingBottom) || 0,
    left: Number.parseFloat(style.paddingLeft) || 0,
  };
  probe.remove();
  return insets;
}

function refreshFromWebView() {
  // A value written by the Android activity is the most direct measurement.
  // It is used only when the shell CSS variables are not present, because a
  // padded WebView already clears the bars by itself.
  const shell = readShellInsets();
  if (shell) {
    publish(shell, "shell-css");
    return;
  }
  const env = readEnvInsets();
  if (env.top || env.right || env.bottom || env.left) {
    publish(env, "env");
    return;
  }
  if (source !== "android") publish(ZERO, "none");
}

export function initSafeArea(): void {
  if (started || typeof window === "undefined") return;
  started = true;

  const appWindow = window as Window & {
    __krishisetuSetInsets?: (top: number, right: number, bottom: number, left: number) => void;
  };

  appWindow.__krishisetuSetInsets = (top, right, bottom, left) => {
    const shell = readShellInsets();
    if (shell) {
      publish(shell, "shell-css");
      return;
    }
    publish({ top, right, bottom, left }, "android");
  };

  refreshFromWebView();

  // The shell may write its variables a little after the first paint.
  [120, 400, 900, 1800].forEach((delay) => {
    window.setTimeout(() => {
      if (source === "android") return;
      refreshFromWebView();
    }, delay);
  });

  window.addEventListener("resize", () => {
    if (source === "android") return;
    refreshFromWebView();
  });
  window.addEventListener("orientationchange", () => {
    if (source === "android") return;
    refreshFromWebView();
  });
}

export function getSafeInsets(): SafeInsets {
  return current;
}

export function getSafeAreaReport(): SafeAreaReport {
  if (typeof window === "undefined") {
    return { ...current, source, viewportWidth: 0, viewportHeight: 0, devicePixelRatio: 1, measuredAt: "" };
  }
  return {
    ...current,
    source,
    viewportWidth: Math.round(window.innerWidth),
    viewportHeight: Math.round(window.innerHeight),
    devicePixelRatio: window.devicePixelRatio || 1,
    measuredAt: new Date().toLocaleTimeString(),
  };
}

export function useSafeInsets(): SafeInsets {
  const [insets, setInsets] = useState<SafeInsets>(current);
  useEffect(() => {
    listeners.add(setInsets);
    setInsets(current);
    return () => {
      listeners.delete(setInsets);
    };
  }, []);
  return insets;
}
