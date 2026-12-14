import type { RefObject } from "react";
import {
  Sprout,
  FlaskConical,
  Calendar,
  Volume2,
  Square,
  Target,
  Zap,
  Shield,
  User,
  BookOpen,
  FileText,
} from "lucide-react";
import type { LanguageCode } from "../i18n";
import type { Page } from "../types";
import { FormattedAssistantResponse, parseAssistantAdvice } from "./assistantFormatting";
import type { SuggestedPrompt } from "./suggestedPrompts";
import type { ChatMessage } from "./types";

interface ChatMessageListProps {
  chatScrollRef: RefObject<HTMLDivElement | null>;
  messagesEndRef: RefObject<HTMLDivElement | null>;
  messages: ChatMessage[];
  loading: boolean;
  language: LanguageCode;
  isHindi: boolean;
  suggestions: SuggestedPrompt[];
  speakingMessageId: string | null;
  onSelectSuggestion: (text: string) => void;
  onReadAloud: (messageId: string, text: string) => void;
  onNavigate?: (page: Page) => void;
  onToast?: (msg: string) => void;
  onConfirmAction?: (messageId: string) => void;
  /** Turns an answer into a dated reminder. */
  onRemind?: (text: string) => void;
}

export default function ChatMessageList({
  chatScrollRef,
  messagesEndRef,
  messages,
  loading,
  language,
  isHindi,
  suggestions,
  speakingMessageId,
  onSelectSuggestion,
  onReadAloud,
  onNavigate,
  onToast,
  onConfirmAction,
  onRemind,
}: ChatMessageListProps) {
  return (
    <div ref={chatScrollRef} className="chat-messages-container">
      {messages.length <= 1 && (
        <div className="assistant-welcome-card">
          <div className="welcome-hero">
            <div className="welcome-avatar">
              <Sprout size={32} color="#059669" />
            </div>
            <h3>How can I help your farm today?</h3>
            <p>
              Ask in your own language. You can also send a photo of a sick leaf,
              or speak instead of typing.
            </p>
          </div>

          <div className="suggestions-grid">
            {suggestions.map((s, idx) => (
              <button
                key={idx}
                type="button"
                className="suggestion-chip"
                onClick={() => onSelectSuggestion(s.text)}
              >
                <span className="chip-icon">
                  <Sprout size={14} color="#059669" />
                </span>
                <span className="chip-text">{s.text}</span>
                <span className="chip-arrow">→</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="messages-list">
        {messages.map((message) => {
          const isAssistant = message.role === "assistant";
          const isSpeaking = speakingMessageId === message.id;
          const parsed = isAssistant ? parseAssistantAdvice(message.text, language) : null;

          return (
            <div key={message.id} className={`chat-row-item ${message.role}`}>
              {isAssistant && (
                <div className="message-avatar assistant-avatar">
                  <Sprout size={18} color="#059669" />
                </div>
              )}

              <div className="message-bubble-wrapper">
                {message.image && (
                  <div className="message-image-frame">
                    <img src={message.image} alt="Crop sample" />
                  </div>
                )}

                <div className="message-bubble-content">
                  <div className="message-text-body">
                    {parsed ? (
                      <>
                        <FormattedAssistantResponse text={parsed.mainText} />
                        {parsed.adviceText && (
                          <div className="assistant-advice-box">
                            <div className="advice-box-header">
                              <Sprout size={16} color="#059669" className="advice-leaf-icon" />
                              <strong>{isHindi ? "मेरी सलाह (My Advice)" : "My advice"}</strong>
                            </div>
                            <div className="advice-box-text">
                              <FormattedAssistantResponse text={parsed.adviceText} />
                            </div>
                          </div>
                        )}
                      </>
                    ) : (
                      message.text
                    )}
                  </div>

                  {isAssistant && (message.result as any)?.proposedAction && (
                    <div style={{ marginTop: "10px", padding: "10px", border: "1px solid #f59e0b", borderRadius: "8px", background: "#fffbeb" }}>
                      <div style={{ fontSize: "13px", fontWeight: 600, marginBottom: "6px" }}>
                        {isHindi ? "यह बदलाव सहेजें?" : "Save this change?"}{" "}
                        {(message.result as any).proposedAction.label}
                      </div>
                      <button
                        type="button"
                        className="quick-action-pill"
                        onClick={() => onConfirmAction?.(message.id)}
                      >
                        {isHindi ? "हाँ, सहेजें" : "Yes, save it"}
                      </button>
                    </div>
                  )}

                  {isAssistant && (
                    <div className="assistant-quick-actions-row">
                      <button
                        type="button"
                        className="quick-action-pill"
                        onClick={() => onNavigate?.("fertilizer")}
                        title="Open Fertilizer Dosage Guide"
                      >
                        <FlaskConical size={14} /> {isHindi ? "खाद गाइड" : "Fertilizer Guide"}
                      </button>
                      <button
                        type="button"
                        className="quick-action-pill"
                        onClick={() => onRemind?.(message.text)}
                        title="Save this advice as a dated reminder"
                      >
                        <Calendar size={14} /> {isHindi ? "रिमाइंडर" : "Set Reminder"}
                      </button>
                      <button
                        type="button"
                        className={`quick-action-pill read-aloud-pill ${isSpeaking ? "speaking" : ""}`}
                        onClick={() => onReadAloud(message.id, message.text)}
                        title={isSpeaking ? "Stop voice playback" : "Read answer aloud"}
                      >
                        <span>{isSpeaking ? <Square size={13} /> : <Volume2 size={13} />}</span>
                        <span>{isSpeaking ? (isHindi ? "रोकें" : "Stop") : isHindi ? "सुनें" : "Listen"}</span>
                      </button>
                    </div>
                  )}

                  {message.result && (
                    <div className="message-meta-footer">
                      <div className="meta-tags">
                        {message.result.intent && (
                          <span className="meta-badge intent-badge">
                            <Target size={12} style={{ display: "inline", verticalAlign: "middle", marginRight: "3px" }} />
                            {message.result.intent.replace(/_/g, " ")}
                          </span>
                        )}
                        {message.result.safety && (
                          <span className={`meta-badge safety-badge ${message.result.safety.level || "verified"}`}>
                            <Shield size={12} style={{ display: "inline", verticalAlign: "middle", marginRight: "3px" }} />
                            {message.result.safety.level || (isHindi ? "सुरक्षित" : "Verified")}
                          </span>
                        )}
                      </div>

                      {message.result.sources && message.result.sources.length > 0 && (
                        <div className="sources-drawer" style={{ marginTop: "6px", paddingTop: "6px", borderTop: "1px solid #e2e8f0" }}>
                          <div style={{ fontSize: "11px", color: "#64748b", display: "flex", alignItems: "center", gap: "4px", marginBottom: "4px" }}>
                            <BookOpen size={11} color="#059669" />
                            <span>{isHindi ? "स्रोत:" : "Source:"}</span>
                          </div>
                          <div style={{ display: "flex", flexWrap: "wrap", gap: "4px" }}>
                            {message.result.sources.slice(0, 3).map((src, sIdx) => {
                              const srcObj = typeof src === "string" ? null : (src as Record<string, string>);
                              const title = typeof src === "string" ? src : srcObj?.title || srcObj?.crop || "Crop guide";
                              const inst = srcObj?.institution || srcObj?.source || "";
                              return (
                                <span
                                  key={sIdx}
                                  style={{
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: "4px",
                                    fontSize: "11px",
                                    backgroundColor: "#f8fafc",
                                    border: "1px solid #cbd5e1",
                                    borderRadius: "4px",
                                    padding: "2px 6px",
                                    color: "#334155",
                                  }}
                                  title={srcObj?.snippet || srcObj?.content || title}
                                >
                                  <FileText size={11} />
                                  <span>{title} ({inst})</span>
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {!isAssistant && (
                <div className="message-avatar user-avatar">
                  <User size={18} />
                </div>
              )}
            </div>
          );
        })}

        {loading && (
          <div className="chat-row-item assistant thinking-row">
            <div className="message-avatar assistant-avatar">
              <Sprout size={18} color="#059669" />
            </div>
            <div className="thinking-bubble">
              <div className="thinking-dots">
                <span className="dot" />
                <span className="dot" />
                <span className="dot" />
              </div>
              <span className="thinking-label">Farm AI is analyzing your crop context...</span>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>
    </div>
  );
}
