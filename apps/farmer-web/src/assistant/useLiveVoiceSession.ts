import { useCallback, useEffect, useRef, useState, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import { api, type ModelMode } from "../api";
import type { LanguageCode } from "../i18n";
import { RealtimeVoiceAssistant } from "../voice/realtimeVoice";
import { detectLanguageFromQuery, speakNatural } from "../voice/speechSynthesizer";
import type { VoiceAssistantState } from "../voice/types";
import { buildConversationHistory, shouldRefreshFromAnswer, type ChatMessage } from "./types";

interface UseLiveVoiceSessionParams {
  language: LanguageCode;
  mode: ModelMode;
  isOnline: boolean;
  farmId?: string;
  fieldId?: string;
  cropId?: string;
  farmContext: Record<string, unknown>;
  messagesRef: MutableRefObject<ChatMessage[]>;
  setMessages: Dispatch<SetStateAction<ChatMessage[]>>;
  isDictating: boolean;
  stopDictation: () => void;
  onToast?: (msg: string) => void;
  onRefresh?: () => Promise<void> | void;
}

export function useLiveVoiceSession({
  language,
  mode,
  isOnline,
  farmId,
  fieldId,
  cropId,
  farmContext,
  messagesRef,
  setMessages,
  isDictating,
  stopDictation,
  onToast,
  onRefresh,
}: UseLiveVoiceSessionParams) {
  const [isLiveVoiceActive, setIsLiveVoiceActive] = useState(false);
  const [liveVoiceState, setLiveVoiceState] = useState<VoiceAssistantState>("idle");
  const [liveAudioLevel, setLiveAudioLevel] = useState(0);
  const [liveUserTranscript, setLiveUserTranscript] = useState("");
  const [liveAiSpeechText, setLiveAiSpeechText] = useState("");
  const currentAiVoiceMsgIdRef = useRef<string | null>(null);
  const liveAssistantRef = useRef<RealtimeVoiceAssistant | null>(null);

  const stopLiveVoice = useCallback(() => {
    try {
      liveAssistantRef.current?.stop?.();
    } catch {}
    liveAssistantRef.current = null;
    setIsLiveVoiceActive(false);
    setLiveVoiceState("idle");
    setLiveAudioLevel(0);
    setLiveUserTranscript("");
    setLiveAiSpeechText("");
    currentAiVoiceMsgIdRef.current = null;
  }, []);

  useEffect(() => stopLiveVoice, [stopLiveVoice]);

  useEffect(() => {
    liveAssistantRef.current?.updateOptions({ language, mode, isOnline });
  }, [language, mode, isOnline]);

  const prepareVoicePayload = (text: string, voiceLanguage: string, voiceMode: ModelMode) => {
    const detectedLang = detectLanguageFromQuery(text);
    const targetLang: LanguageCode = (detectedLang as LanguageCode) || (voiceLanguage as LanguageCode) || language;
    const effectiveMode: ModelMode = !isOnline ? "local" : voiceMode;
    return {
      targetLang,
      payload: {
        text,
        language: targetLang,
        farmId,
        fieldId,
        cropId,
        hasImage: false,
        preferredModelMode: effectiveMode,
        conversation: buildConversationHistory(messagesRef.current, true),
        farmContext,
      },
    };
  };

  const getFallbackReply = (text: string, targetLang: LanguageCode) => {
    const isHi = targetLang === "hi" || /[\u0900-\u097F]/.test(text);
    return isHi
      ? "माफ़ कीजिए, सर्वर से संपर्क नहीं हो पाया। कृपया अपना प्रश्न दोबारा पूछें।"
      : "Sorry, I had trouble reaching the farm advisory service. Please ask again.";
  };

  const voiceApi = {
    transcribe: async (audioBase64: string, mimeType: string, voiceLanguage: string) => {
      try {
        return await api.speech.stt(audioBase64, mimeType, voiceLanguage, isOnline ? "online" : "offline");
      } catch (err) {
        console.warn("Backend STT offline or unreachable:", err);
        return { text: "" };
      }
    },
    chat: async (text: string, voiceLanguage: string, voiceMode: ModelMode) => {
      const { targetLang, payload } = prepareVoicePayload(text, voiceLanguage, voiceMode);
      try {
        const result = await api.ai.chat(payload);
        return { answer: result.answer };
      } catch (chatErr) {
        console.warn("[VoiceApi] Chat request failed, returning graceful spoken fallback:", chatErr);
        return { answer: getFallbackReply(text, targetLang) };
      }
    },
    chatStream: async (
      text: string,
      voiceLanguage: string,
      voiceMode: ModelMode,
      onToken: (token: string) => void,
      signal?: AbortSignal
    ) => {
      const { targetLang, payload } = prepareVoicePayload(text, voiceLanguage, voiceMode);
      try {
        const result = await api.ai.chatStream(payload, onToken, signal);
        if (shouldRefreshFromAnswer(result.answer)) {
          void onRefresh?.();
        }
        return { answer: result.answer };
      } catch (chatErr) {
        console.warn("[VoiceApi] Chat stream failed, using fallback:", chatErr);
        const fallbackText = getFallbackReply(text, targetLang);
        onToken(fallbackText);
        return { answer: fallbackText };
      }
    },
    speak: async (text: string, voiceLanguage: string, onlineOverride?: boolean) => {
      const detectedLang = detectLanguageFromQuery(text) || voiceLanguage;
      await speakNatural({
        text,
        language: detectedLang,
        isOnline: onlineOverride !== undefined ? onlineOverride : isOnline,
      });
    },
  };

  const toggleLiveVoice = async () => {
    if (isLiveVoiceActive) {
      stopLiveVoice();
      return;
    }
    if (isDictating) {
      stopDictation();
    }

    try {
      setLiveVoiceState("listening");
      setLiveAudioLevel(0);
      setLiveUserTranscript("");
      setLiveAiSpeechText("");
      currentAiVoiceMsgIdRef.current = null;

      const assistant = new RealtimeVoiceAssistant(
        voiceApi,
        {
          language,
          mode,
          isOnline,
          bargeInEnabled: true,
          bargeInThresholdRms: 0.015,
          silenceMs: 700,
          minSpeechMs: 250,
          silenceThresholdRms: 0.006,
          maxTurnMs: 18000,
        },
        {
          onStateChange: (newState) => {
            setLiveVoiceState(newState);
            if (newState === "listening") setLiveAiSpeechText("");
            else if (newState === "idle" || newState === "error") setLiveAudioLevel(0);
          },
          onAudioLevel: setLiveAudioLevel,
          onLiveTranscript: setLiveUserTranscript,
          onUserTranscript: (userText) => {
            setLiveUserTranscript("");
            currentAiVoiceMsgIdRef.current = null;
            const trimmed = userText?.trim();
            if (trimmed) {
              setMessages((curr) => [...curr, { id: crypto.randomUUID(), role: "user", text: trimmed }]);
            }
          },
          onAssistantResponse: (respText) => {
            const trimmed = respText?.trim();
            if (!trimmed) return;
            setLiveAiSpeechText(trimmed);
            setMessages((curr) => {
              const msgId = currentAiVoiceMsgIdRef.current;
              if (msgId && curr.some((m) => m.id === msgId)) {
                return curr.map((m) => (m.id === msgId ? { ...m, text: trimmed } : m));
              }
              const newId = crypto.randomUUID();
              currentAiVoiceMsgIdRef.current = newId;
              return [...curr, { id: newId, role: "assistant", text: trimmed }];
            });
          },
          onBargeIn: () => {
            setLiveAiSpeechText("");
            currentAiVoiceMsgIdRef.current = null;
          },
          onError: (err) => console.warn("Live voice error:", err),
        }
      );

      liveAssistantRef.current = assistant;
      setIsLiveVoiceActive(true);
      await assistant.start();
    } catch (err) {
      console.warn("Failed to start Live Voice Assistant:", err);
      setIsLiveVoiceActive(false);
      setLiveVoiceState("error");
      setLiveAudioLevel(0);
      onToast?.(
        language === "hi"
          ? "माइक्रोफ़ोन एक्सेस विफल रहा। कृपया अनुमति जांचें।"
          : "Microphone access failed. Please check permissions."
      );
    }
  };

  return {
    isLiveVoiceActive,
    liveVoiceState,
    liveAudioLevel,
    liveUserTranscript,
    liveAiSpeechText,
    stopLiveVoice,
    toggleLiveVoice,
  };
}
