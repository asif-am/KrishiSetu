/*
 * The phone cannot use "localhost", because that means the phone itself.
 * So the app can learn the server address at run time and keep it on the
 * device. The address is saved under one key and read again after a restart.
 */

const STORAGE_KEY = "krishisetu.server";
const VOICE_KEY = "krishisetu.voice";

export interface ServerConfig {
  apiBase: string;
  voiceBase: string;
}

function stripSlash(value: string): string {
  return value.replace(/\/+$/, "");
}

/** Accepts "10.0.0.5:4000", "http://10.0.0.5:4000/" or a full API base. */
export function normalizeServerAddress(raw: string): string {
  let value = raw.trim();
  if (!value) return "";
  if (!/^https?:\/\//i.test(value)) value = `http://${value}`;
  value = stripSlash(value);
  // People usually type only the address of the server, not the API path.
  if (!/\/api\/v\d+$/i.test(value)) value = `${value}/api/v1`;
  return value;
}

/** The voice server runs next to the API on port 4109 by default. */
export function guessVoiceBase(apiBase: string): string {
  try {
    const url = new URL(apiBase);
    return `${url.protocol}//${url.hostname}:4109`;
  } catch {
    return "";
  }
}

export function readServerConfig(): ServerConfig {
  if (typeof window === "undefined") return { apiBase: "", voiceBase: "" };
  try {
    const apiBase = window.localStorage.getItem(STORAGE_KEY) || "";
    const voiceBase = window.localStorage.getItem(VOICE_KEY) || "";
    // A saved "localhost" or LAN address was for a test on that machine.
    // On the hosted web app it points at the user's own device, so every
    // request fails and the app shows Offline forever. Drop addresses
    // that are not reachable from another device, unless the app itself
    // is served from localhost (local dev).
    const here = window.location.hostname;
    const isLocalDevHost = here === "localhost" || here === "127.0.0.1";
    if (!isLocalDevHost && apiBase) {
      const unreachable = (value: string): boolean => {
        try {
          const host = new URL(value).hostname;
          return [
            "localhost",
            "127.0.0.1",
            "0.0.0.0",
          ].includes(host) || /^192\.168\./.test(host) || /^10\./.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host);
        } catch {
          return true;
        }
      };
      if (unreachable(apiBase)) {
        window.localStorage.removeItem(STORAGE_KEY);
        if (unreachable(voiceBase)) window.localStorage.removeItem(VOICE_KEY);
        return { apiBase: "", voiceBase: "" };
      }
    }
    return { apiBase, voiceBase };
  } catch {
    return { apiBase: "", voiceBase: "" };
  }
}

export function saveServerConfig(apiBase: string, voiceBase: string): void {
  if (typeof window === "undefined") return;
  try {
    if (apiBase) window.localStorage.setItem(STORAGE_KEY, apiBase);
    else window.localStorage.removeItem(STORAGE_KEY);
    if (voiceBase) window.localStorage.setItem(VOICE_KEY, voiceBase);
    else window.localStorage.removeItem(VOICE_KEY);
  } catch {
    // A full disk or private mode must not stop the app.
  }
}
