import type { AIResponse, ModelMode } from "../api";
import type { LanguageCode } from "../i18n";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  result?: AIResponse;
  image?: string;
}

export interface AttachedImage {
  base64: string;
  mime: string;
  preview: string;
}

const REFRESH_MARKERS = ["✅", "रिकॉर्ड दर्ज", "हटा दिया गया", "Recorded", "Deleted"];

export function shouldRefreshFromAnswer(answer: string, actionExecuted?: unknown): boolean {
  return Boolean(actionExecuted) || REFRESH_MARKERS.some((marker) => answer.includes(marker));
}

export function buildConversationHistory(messages: ChatMessage[], nonEmptyOnly = false) {
  return messages
    .filter((m) => !m.text.startsWith("⚠") && (!nonEmptyOnly || m.text.trim().length > 0))
    .map((m) => ({
      role: m.role,
      content: nonEmptyOnly ? m.text.trim() : m.text,
    }));
}

export function getModeLabel(mode: ModelMode, isHindi: boolean, compact = false): string {
  if (mode === "hybrid") return isHindi ? (compact ? "हाइब्रिड" : "स्मार्ट हाइब्रिड") : compact ? "Fast" : "Answer fast";
  if (mode === "cloud") return isHindi ? (compact ? "क्लाउड" : "उच्च सटीकता") : compact ? "Full" : "Best answer";
  return isHindi ? (compact ? "ऑफलाइन" : "ऑफलाइन मोड") : compact ? "Offline" : "Without internet";
}

export function getWelcomeGreeting(
  language: LanguageCode,
  farmer: { name?: string; district?: string; primaryCrop?: string; landAreaAcres?: number },
  primaryCropName?: string
): string {
  const cropName = primaryCropName || farmer.primaryCrop;
  const firstName = farmer.name ? farmer.name.split(" ")[0] : null;
  const acresHi = farmer.landAreaAcres ? `${farmer.landAreaAcres} एकड़` : "";
  const acresEn = farmer.landAreaAcres ? `${farmer.landAreaAcres} Acres` : "";

  if (language === "hi") {
    return firstName
      ? `नमस्ते ${firstName} जी! मैं Farm AI हूं। आपके ${farmer.district || "खेत"} में ${cropName ? `${cropName} (${acresHi})` : "फसलों"} की वास्तविक निगरानी सक्रिय है। सिंचाई, रोग प्रबंधन, खाद मात्रा या मंडी भाव के बारे में कोई भी प्रश्न पूछें!`
      : "नमस्ते! मैं Farm AI हूं। आपकी मिट्टी, फसल, मौसम और खाद के बारे में कोई भी प्रश्न पूछें।";
  }

  return firstName
    ? `Namaste ${firstName}! I'm Farm AI. I am seeing your farm in ${farmer.district || "your region"}${cropName ? ` with ${cropName} (${acresEn})` : ""}. Ask me about crop disease, fertilizer amount, or mandi prices.`
    : "Namaste! Ask me about your crops, soil, weather or fertilizer.";
}
