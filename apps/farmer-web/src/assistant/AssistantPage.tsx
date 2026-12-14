import { useState, useEffect, useRef, useMemo, type ChangeEvent, type FormEvent } from "react";
import { PageHeader, FarmTabBar } from "../components/CommonUI";
import { api, type Crop, type Farm, type Field, type ModelMode, type SoilTest } from "../api";
import type { FarmerProfile } from "../auth/types";
import { languageNames, useLanguage, type LanguageCode } from "../i18n";
import { syncOfflineKnowledge } from "../services/offlineKnowledgeStore";
import { speakNatural, stopNaturalSpeech, warmupVoices, detectLanguageFromQuery } from "../voice/speechSynthesizer";
import type { Page } from "../types";
import { localizeText } from "../utils/format";
import { ShieldCheck, Sprout, Wheat, Zap, RotateCcw, Sparkles, WifiOff } from "lucide-react";

import { getSuggestedPrompts } from "./suggestedPrompts";
import { useVoiceDictation } from "./useVoiceDictation";
import ChatMessageList from "./ChatMessageList";
import LiveVoiceOverlay from "./LiveVoiceOverlay";
import ChatComposer from "./ChatComposer";
import { useLiveVoiceSession } from "./useLiveVoiceSession";
import {
  buildConversationHistory,
  getModeLabel,
  getWelcomeGreeting,
  shouldRefreshFromAnswer,
  type AttachedImage,
  type ChatMessage,
} from "./types";

interface AssistantProps {
  language: LanguageCode;
  onLanguageChange?: (lang: LanguageCode) => void;
  farmer: FarmerProfile;
  crops: Crop[];
  soilTests: SoilTest[];
  farm?: Farm;
  field?: Field;
  farms: Farm[];
  fields: Field[];
  onSelectFarm: (id: string) => void;
  onSelectField?: (id: string) => void;
  t: ReturnType<typeof useLanguage>["t"];
  aiOnline: boolean;
  isOnline: boolean;
  initialQuery?: string;
  onClearInitialQuery?: () => void;
  onNavigate?: (p: Page) => void;
  onToast?: (msg: string) => void;
  onRefresh?: () => Promise<void> | void;
  /** Saves a dated reminder for the picked crop. */
  onCreateReminder?: (input: { title: string; dueOn: string; cropId?: string }) => Promise<unknown>;
}

const STORAGE_KEY = "farm_ai_assistant_messages";
const MODES: ModelMode[] = ["hybrid", "cloud", "local"];

function Assistant({
  language,
  farmer,
  crops,
  soilTests,
  farm,
  field,
  farms,
  fields,
  onSelectFarm,
  t,
  isOnline,
  initialQuery,
  onClearInitialQuery,
  onNavigate,
  onToast,
  onRefresh,
  onCreateReminder,
}: AssistantProps) {
  const isHindi = language === "hi";
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<ModelMode>("hybrid");
  // The crop the farmer picked. Empty means "all crops on this farm".
  const [cropId, setCropId] = useState("");
  const [image, setImage] = useState<AttachedImage | null>(null);
  // Text waiting for a reminder date.
  const [remindText, setRemindText] = useState<string | null>(null);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = sessionStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
      } catch {}
    }
    return [{ id: crypto.randomUUID(), role: "assistant", text: getWelcomeGreeting(language, farmer, crops[0]?.name) }];
  });

  const fileRef = useRef<HTMLInputElement>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const hasMountedChatRef = useRef(false);
  const messagesRef = useRef(messages);
  const liveStopRef = useRef<() => void>(() => {});

  useEffect(() => {
    messagesRef.current = messages;
    if (typeof window !== "undefined" && messages.length > 0) {
      try {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
      } catch {}
    }
  }, [messages]);

  useEffect(() => {
    if (crops.length > 0) {
      syncOfflineKnowledge(crops.map((c) => c.name), farm?.state).catch(() => {});
    }
  }, [crops, farm?.state]);

  useEffect(() => {
    warmupVoices();
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    if (!hasMountedChatRef.current) {
      hasMountedChatRef.current = true;
      return;
    }
    chatScrollRef.current?.scrollTo({ top: chatScrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, loading]);

  const farmCrops = useMemo(
    () =>
      crops.filter(
        (c) =>
          !farm ||
          c.farmId === farm.id ||
          fields.some((f) => f.id === c.fieldId && f.farmId === farm.id),
      ),
    [crops, farm, fields],
  );
  const selectedCrop = farmCrops.find((c) => c.id === cropId);

  // The picked crop is kept per farm, so a farmer does not pick it again on
  // every visit. A crop belongs to one farm, so the farm is the storage key.
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!farm?.id) {
      setCropId("");
      return;
    }
    try {
      const saved = window.localStorage.getItem(`assistant.crop.${farm.id}`);
      const stillThere = saved && farmCrops.some((c) => c.id === saved);
      setCropId(stillThere ? saved : "");
    } catch {
      setCropId("");
    }
  }, [farm?.id, farmCrops.length]);

  useEffect(() => {
    if (typeof window === "undefined" || !farm?.id) return;
    try {
      if (cropId) window.localStorage.setItem(`assistant.crop.${farm.id}`, cropId);
      else window.localStorage.removeItem(`assistant.crop.${farm.id}`);
    } catch {
      // Private mode: the pick works for this visit only.
    }
  }, [cropId, farm?.id]);

  const farmContext = useMemo(
    () => ({
      farmer: {
        name: farmer.name,
        village: farmer.village,
        district: farmer.district,
        state: farmer.state,
        preferredLanguage: farmer.preferredLanguage,
        landAreaAcres: farmer.landAreaAcres,
        soilType: farmer.soilType,
        irrigationSource: farmer.irrigationSource,
        primaryCrop: farmer.primaryCrop,
      },
      farm: {
        id: farm?.id || "primary",
        name: farm?.name || `${farmer.name || "Farmer"}'s Farm`,
        village: farm?.village || farmer.village,
        district: farm?.district || farmer.district,
        state: farm?.state || farmer.state,
        totalAreaAcres: farm?.totalAreaAcres || farmer.landAreaAcres,
        soilType: farmer.soilType,
        irrigationSource: farmer.irrigationSource,
        primaryCrop: farmer.primaryCrop,
        latitude: farm?.latitude,
        longitude: farm?.longitude,
      },
      fields: (fields || []).map((f) => ({
        id: f.id,
        name: f.name,
        areaAcres: f.areaAcres,
        soilType: f.soilType || farmer.soilType,
        irrigationType: f.irrigationType || farmer.irrigationSource,
      })),
      crops: farmCrops.map((c) => ({
        id: c.id,
        name: c.name,
        variety: c.variety,
        stage: c.stage,
        status: c.status,
        areaAcres: c.areaAcres,
        plantingDate: c.plantingDate,
      })),
      focusCrop: selectedCrop
        ? {
            id: selectedCrop.id,
            name: selectedCrop.name,
            variety: selectedCrop.variety,
            stage: selectedCrop.stage,
            areaAcres: selectedCrop.areaAcres,
            plantingDate: selectedCrop.plantingDate,
          }
        : undefined,
      soilTests: soilTests.map((s) => ({
        ph: s.ph,
        n: s.n,
        p: s.p,
        k: s.k,
        organicCarbon: s.organicCarbon,
        testedAt: s.testedAt,
      })),
      location: {
        district: farm?.district || farmer.district || "Not Specified",
        state: farm?.state || farmer.state || "",
        village: farm?.village || farmer.village || "",
        latitude: farm?.latitude ?? farmer.latitude,
        longitude: farm?.longitude ?? farmer.longitude,
      },
    }),
    [farmer, farm, fields, farmCrops, soilTests, selectedCrop]
  );

  const { isDictating, toggleDictation, stopDictation } = useVoiceDictation({
    input,
    setInput,
    language,
    isOnline,
    onToast,
    onBeforeStart: () => liveStopRef.current(),
  });

  const liveVoice = useLiveVoiceSession({
    language,
    mode,
    isOnline,
    farmId: farm?.id,
    fieldId: field?.id,
    cropId: cropId || undefined,
    farmContext,
    messagesRef,
    setMessages,
    isDictating,
    stopDictation,
    onToast,
    onRefresh,
  });
  liveStopRef.current = liveVoice.stopLiveVoice;


  const executeChat = async (questionText: string, customImage = image, forceCloud = false, confirmAction = false) => {
    const text = questionText.trim();
    if ((!text && !customImage) || loading) return;

    setMessages((curr) => [
      ...curr,
      { id: crypto.randomUUID(), role: "user", text: text || "Please analyze this crop image.", image: customImage?.preview },
    ]);
    setInput("");
    setImage(null);
    setLoading(true);

    const targetLang: LanguageCode = (detectLanguageFromQuery(text) as LanguageCode) || language;
    const effectiveMode: ModelMode = forceCloud ? "cloud" : !isOnline ? "local" : mode;
    const payload = {
      text,
      language: targetLang,
      farmId: farm?.id,
      fieldId: field?.id,
      cropId: cropId || undefined,
      hasImage: Boolean(customImage),
      imageBase64: customImage?.base64,
      imageMimeType: customImage?.mime,
      preferredModelMode: effectiveMode,
      confirmAction,
      conversation: buildConversationHistory(messagesRef.current),
      farmContext,
    };

    const assistantMsgId = crypto.randomUUID();
    let accumulatedText = "";

    try {
      if (isOnline && !customImage) {
        let hasStarted = false;
        const result = await api.ai.chatStream(payload, (token) => {
          if (!hasStarted) {
            hasStarted = true;
            setLoading(false);
            accumulatedText = token;
            setMessages((curr) => [...curr, { id: assistantMsgId, role: "assistant", text: token }]);
          } else {
            accumulatedText += token;
            setMessages((curr) => curr.map((m) => (m.id === assistantMsgId ? { ...m, text: accumulatedText } : m)));
          }
        });

        setLoading(false);
        setMessages((curr) =>
          hasStarted
            ? curr.map((m) => (m.id === assistantMsgId ? { ...m, text: result.answer || accumulatedText, result } : m))
            : [...curr, { id: assistantMsgId, role: "assistant", text: result.answer, result }]
        );

        if (shouldRefreshFromAnswer(result.answer, (result as { actionExecuted?: unknown }).actionExecuted)) {
          void onRefresh?.();
        }
      } else {
        const result = await api.ai.chat(payload);
        setMessages((curr) => [...curr, { id: assistantMsgId, role: "assistant", text: result.answer, result }]);
        if (shouldRefreshFromAnswer(result.answer, (result as { actionExecuted?: unknown }).actionExecuted)) {
          void onRefresh?.();
        }
      }
    } catch (error) {
      if (accumulatedText) {
        setMessages((curr) =>
          curr.map((m) => (m.id === assistantMsgId ? { ...m, text: `${accumulatedText}\n\n⚠ [Connection interrupted]` } : m))
        );
      } else {
        setMessages((curr) => [
          ...curr,
          {
            id: crypto.randomUUID(),
            role: "assistant",
            text: `⚠ ${error instanceof Error ? error.message : "Farm AI request failed. Please verify API server is active."}`,
          },
        ]);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialQuery) {
      void executeChat(initialQuery);
      onClearInitialQuery?.();
    }
  }, [initialQuery]);

  const onImage = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const comma = result.indexOf(",");
      setImage({ base64: comma >= 0 ? result.slice(comma + 1) : result, mime: file.type, preview: result });
    };
    reader.readAsDataURL(file);
    event.target.value = "";
  };

  const readAloud = async (messageId: string, text: string) => {
    if (speakingMessageId === messageId) {
      stopNaturalSpeech();
      setSpeakingMessageId(null);
      return;
    }
    stopNaturalSpeech();
    setSpeakingMessageId(messageId);
    try {
      await speakNatural({
        text,
        language: detectLanguageFromQuery(text) || language,
        isOnline,
        onEnd: () => setSpeakingMessageId(null),
        onError: (err) => console.warn("Natural speech notice:", err),
      });
    } catch (err) {
      console.warn("Read Aloud failed:", err);
    } finally {
      setSpeakingMessageId(null);
    }
  };

  const clearChat = () => {
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {}
    setMessages([
      {
        id: crypto.randomUUID(),
        role: "assistant",
        text: isHindi
          ? "बातचीत रीसेट हो गई है। अपने खेत, फसल या मिट्टी के बारे में कोई भी प्रश्न पूछें।"
          : "Conversation cleared. Ask anything about crop diseases, fertilizers, weather impact, or soil nutrients.",
      },
    ]);
  };

  const renderModeGroup = (compact = false) => (
    <div className="model-mode-group">
      {!compact && <span className="group-label">{isHindi ? "मोड:" : "Mode:"}</span>}
      {MODES.map((m) => {
        const isLocal = m === "local";
        const disabled = !isLocal && !isOnline;
        const selected = isLocal ? mode === "local" || !isOnline : mode === m && isOnline;
        const title = isLocal
          ? isHindi
            ? "ऑफलाइन मोड: बिना इंटरनेट काम करता है"
            : "Without internet: works offline"
          : !isOnline
            ? "Requires online connection"
            : m === "hybrid"
              ? isHindi
                ? "स्मार्ट हाइब्रिड: गति व उच्च सटीकता"
                : "Answer fast: quick reply"
              : isHindi
                ? "उच्च सटीकता क्लाउड मॉडल"
                : "Best answer: uses internet, slower but fuller";

        return (
          <button
            key={m}
            type="button"
            className={`mode-pill ${selected ? "selected" : ""} ${disabled ? "disabled" : ""}`}
            onClick={() => (!disabled ? setMode(m) : undefined)}
            disabled={disabled}
            title={compact ? undefined : title}
          >
            {isLocal && !compact && <Zap size={11} style={{ marginRight: 3, verticalAlign: "middle" }} />}
            {getModeLabel(m, isHindi, compact)}
            {isLocal && !compact && !isOnline ? ` (${isHindi ? "सक्रिय" : "Active"})` : ""}
          </button>
        );
      })}
    </div>
  );

  const suggestions = useMemo(() => getSuggestedPrompts(language), [language]);

  return (
    <div className="ai-assistant-page unified-assistant-active universal-page-layout">
      <PageHeader
        icon={<Sparkles size={22} />}
        title={t.assistant || "Farm AI Advisory"}
        subtitle={
          isHindi
            ? "अपनी फसल, मिट्टी या मौसम के बारे में पूछें"
            : "Ask about your crops, soil or weather"
        }
        
        action={
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            {renderModeGroup(false)}
            <button
              type="button"
              className="clear-chat-btn"
              onClick={clearChat}
              title={isHindi ? "बातचीत रीसेट करें" : "Reset conversation"}
            >
              <RotateCcw size={13} style={{ marginRight: 4, verticalAlign: "middle" }} /> {isHindi ? "नई चैट" : "New Chat"}
            </button>
          </div>
        }
      />

      {remindText && (
        <div
          role="dialog"
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15,23,42,0.45)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
            zIndex: 1200,
          }}
          onClick={() => setRemindText(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ background: "#fff", borderRadius: "16px", padding: "18px", width: "100%", maxWidth: "380px" }}
          >
            <strong style={{ display: "block", fontSize: "15px", color: "#11181C", marginBottom: "4px" }}>
              {isHindi ? "कब याद दिलाएं?" : "When should I remind you?"}
            </strong>
            <p style={{ margin: "0 0 12px", fontSize: "12.5px", color: "#64748B", lineHeight: 1.4 }}>
              {remindText.slice(0, 90)}
              {remindText.length > 90 ? "…" : ""}
            </p>
            <div style={{ display: "grid", gap: "8px" }}>
              {[
                { label: isHindi ? "कल" : "Tomorrow", days: 1 },
                { label: isHindi ? "3 दिन बाद" : "In 3 days", days: 3 },
                { label: isHindi ? "7 दिन बाद" : "In 7 days", days: 7 },
              ].map((opt) => (
                <button
                  key={opt.days}
                  type="button"
                  className="primary-button"
                  style={{ background: "#0F5132", justifyContent: "center" }}
                  onClick={async () => {
                    const due = new Date();
                    due.setDate(due.getDate() + opt.days);
                    const dueOn = due.toISOString().slice(0, 10);
                    const text = remindText;
                    setRemindText(null);
                    try {
                      await onCreateReminder?.({
                        title: text.replace(/\s+/g, " ").trim().slice(0, 200),
                        dueOn,
                        cropId: selectedCrop?.id,
                      });
                    } catch (err) {
                      onToast?.(err instanceof Error ? err.message : "Could not save the reminder.");
                    }
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setRemindText(null)}
              style={{ marginTop: "10px", width: "100%", background: "none", border: "none", color: "#64748B", fontSize: "12.5px", cursor: "pointer" }}
            >
              {isHindi ? "रद्द करें" : "Cancel"}
            </button>
          </div>
        </div>
      )}

      <FarmTabBar farms={farms} selectedFarmId={farm?.id} onSelectFarm={onSelectFarm} isHindi={isHindi} />

      {!isOnline && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "8px",
            padding: "10px 14px",
            marginBottom: "10px",
            borderRadius: "12px",
            border: "1px solid #fde68a",
            background: "#fffbeb",
            color: "#92400e",
            fontSize: "12.5px",
            fontWeight: 600,
          }}
        >
          <WifiOff size={15} />
          <span>
            {isHindi
              ? "इंटरनेट नहीं है। जवाब फोन में सहेजे ज्ञान से आएंगे।"
              : "No internet. Answers come from the guides saved on this phone."}
          </span>
        </div>
      )}

      <div className="d-flex d-md-none align-items-center justify-content-between gap-2 flex-wrap">
        {renderModeGroup(true)}
        <button type="button" className="clear-chat-btn" onClick={clearChat}>
          <RotateCcw size={13} />
          <span>{isHindi ? "नई चैट" : "New Chat"}</span>
        </button>
      </div>

      <div className="assistant-body-grid">
        <section className="chat-shell">
          <div className="chat-context-bar">
            <div className="context-left">
              {farms.length > 0 ? (
                <label className="active-tag-select-label">
                  <Sprout size={13} className="tag-icon" style={{ verticalAlign: "middle", marginRight: 4 }} />
                  <select value={farm?.id || ""} onChange={(e) => onSelectFarm(e.target.value)} className="chat-context-select">
                    <option value="">{isHindi ? "सभी खेत" : "All Farms"}</option>
                    {farms.map((f) => (
                      <option key={f.id} value={f.id}>
                        {localizeText(f.name, language)} ({f.totalAreaAcres || 0} ac)
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <span className="active-tag">
                  <Sprout size={13} className="tag-icon" style={{ verticalAlign: "middle", marginRight: 4 }} />
                  <strong>{localizeText(farm?.name, language) || (isHindi ? "सभी खेत" : "All Farms")}</strong>
                </span>
              )}
              {farmCrops.length > 0 && (
                <label className="active-tag-select-label" title={isHindi ? "किस फसल के लिए सलाह चाहिए?" : "Which crop do you need advice for?"}>
                  <Wheat size={13} className="tag-icon" style={{ verticalAlign: "middle", marginRight: 4 }} />
                  <select value={cropId} onChange={(e) => setCropId(e.target.value)} className="chat-context-select">
                    <option value="">{isHindi ? "सभी फसलें" : "All crops"}</option>
                    {farmCrops.map((c) => (
                      <option key={c.id} value={c.id}>
                        {localizeText(c.name, language)}
                        {Number(c.areaAcres) > 0 ? ` · ${c.areaAcres} ${isHindi ? "एकड़" : "ac"}` : ""}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <span className="active-tag lang">{languageNames[language]}</span>
            </div>
            <div className="context-right">
              <span className="secure-badge">
                <ShieldCheck size={13} style={{ display: "inline", verticalAlign: "middle", marginRight: "4px" }} />
                Checked advice
              </span>
            </div>
          </div>

          {selectedCrop && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                margin: "8px 0 0",
                padding: "7px 12px",
                borderRadius: "999px",
                background: "#ECFDF5",
                border: "1px solid #A7F3D0",
                color: "#065F46",
                fontSize: "12.5px",
                fontWeight: 700,
                alignSelf: "flex-start",
                width: "fit-content",
              }}
            >
              <Wheat size={13} />
              <span>
                {isHindi ? "सलाह इस फसल के लिए" : "Advising for"}: {localizeText(selectedCrop.name, language)}
                {selectedCrop.stage ? ` · ${selectedCrop.stage}` : ""}
                {Number(selectedCrop.areaAcres) > 0 ? ` · ${selectedCrop.areaAcres} ${isHindi ? "एकड़" : "ac"}` : ""}
              </span>
            </div>
          )}

          <ChatMessageList
            onRemind={(text) => setRemindText(text)}
            chatScrollRef={chatScrollRef}
            messagesEndRef={messagesEndRef}
            messages={messages}
            loading={loading}
            language={language}
            isHindi={isHindi}
            suggestions={suggestions}
            speakingMessageId={speakingMessageId}
            onSelectSuggestion={(text) => void executeChat(text, undefined, true)}
            onReadAloud={(id, text) => void readAloud(id, text)}
            onNavigate={onNavigate}
            onToast={onToast}
            onConfirmAction={(messageId) => {
              const list = messagesRef.current;
              const idx = list.findIndex((m) => m.id === messageId);
              const proposal: any = list[idx]?.result ? (list[idx].result as any).proposedAction : null;
              if (!proposal) return;
              let original = "";
              for (let i = idx - 1; i >= 0; i -= 1) {
                if (list[i].role === "user") { original = list[i].text; break; }
              }
              void executeChat(original || proposal.label || "Confirm", undefined, false, true);
            }}
          />

          {liveVoice.isLiveVoiceActive && (
            <LiveVoiceOverlay
              voiceState={liveVoice.liveVoiceState}
              audioLevel={liveVoice.liveAudioLevel}
              userTranscript={liveVoice.liveUserTranscript}
              aiSpeechText={liveVoice.liveAiSpeechText}
              isHindi={isHindi}
              onEndVoice={() => void liveVoice.toggleLiveVoice()}
            />
          )}

          <ChatComposer
            input={input}
            onInputChange={setInput}
            image={image}
            onRemoveImage={() => setImage(null)}
            onImageSelect={onImage}
            loading={loading}
            isDictating={isDictating}
            isLiveVoiceActive={liveVoice.isLiveVoiceActive}
            isHindi={isHindi}
            fileRef={fileRef}
            onSend={(e?: FormEvent) => {
              e?.preventDefault();
              if (isDictating) stopDictation();
              void executeChat(input);
            }}
            onToggleDictation={toggleDictation}
            onToggleLiveVoice={() => void liveVoice.toggleLiveVoice()}
          />
        </section>
      </div>

    </div>
  );
}

export default Assistant;
