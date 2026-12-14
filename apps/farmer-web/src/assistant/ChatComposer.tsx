import type { ChangeEvent, FormEvent, RefObject } from "react";
import { Camera, Mic, Send, Sparkles, X } from "lucide-react";
import type { AttachedImage } from "./types";

interface ChatComposerProps {
  input: string;
  onInputChange: (value: string) => void;
  image: AttachedImage | null;
  onRemoveImage: () => void;
  onImageSelect: (event: ChangeEvent<HTMLInputElement>) => void;
  loading: boolean;
  isDictating: boolean;
  isLiveVoiceActive: boolean;
  isHindi: boolean;
  fileRef: RefObject<HTMLInputElement | null>;
  onSend: (event?: FormEvent) => void;
  onToggleDictation: () => void;
  onToggleLiveVoice: () => void;
}

export default function ChatComposer({
  input,
  onInputChange,
  image,
  onRemoveImage,
  onImageSelect,
  loading,
  isDictating,
  isLiveVoiceActive,
  isHindi,
  fileRef,
  onSend,
  onToggleDictation,
  onToggleLiveVoice,
}: ChatComposerProps) {
  const showVoiceTrigger = !input.trim() && !image;

  return (
    <>
      {image && (
        <div className="composer-image-preview">
          <div className="preview-thumbnail">
            <img src={image.preview} alt="Selected crop" />
            <button
              type="button"
              className="remove-img-btn"
              onClick={onRemoveImage}
              title="Remove image"
            >
              <X size={14} />
            </button>
          </div>
          <div className="preview-info">
            <strong>Crop photo ready for vision diagnosis</strong>
            <small>Attached to your question</small>
          </div>
        </div>
      )}

      <div className="gemini-composer-wrapper">
        <form className="gemini-pill-bar" onSubmit={onSend}>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={onImageSelect} />

          <button
            type="button"
            className={`gemini-upload-btn ${image ? "has-image" : ""}`}
            onClick={() => fileRef.current?.click()}
            title={image ? "Crop photo attached" : "Attach crop or leaf photo"}
          >
            <Camera size={18} />
          </button>

          <textarea
            className="gemini-textarea"
            value={input}
            onChange={(e) => onInputChange(e.target.value)}
            placeholder={isHindi ? "फसल या मौसम पूछें..." : "Ask KrishiSetu AI..."}
            rows={1}
            disabled={loading}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                onSend();
              }
            }}
          />

          <button
            type="button"
            className={`gemini-dictate-btn ${isDictating ? "is-listening" : ""}`}
            onClick={onToggleDictation}
            title={isDictating ? "Stop voice dictation" : "Dictate with microphone"}
          >
            <Mic size={18} />
          </button>

          {showVoiceTrigger ? (
            <button
              type="button"
              className={`gemini-action-btn wake-up-mode ${isLiveVoiceActive ? "is-active" : ""}`}
              onClick={onToggleLiveVoice}
              title={isLiveVoiceActive ? "Stop Voice Assistant" : "Wake up Farm AI Voice Assistant"}
            >
              <Sparkles size={16} className="sparkle" />
              <span className="btn-label">
                {isLiveVoiceActive
                  ? isHindi
                    ? "आवाज बंद करें"
                    : "End Voice"
                  : isHindi
                    ? "बोलकर पूछें"
                    : "Live Voice"}
              </span>
            </button>
          ) : (
            <button
              type="submit"
              className="gemini-action-btn send-mode"
              disabled={loading}
              title="Send question"
            >
              {loading ? <span className="spinner" /> : <Send size={16} className="send-icon" />}
            </button>
          )}
        </form>

        <div className="composer-subhint">
          <span>Enter to send</span>
          <span>Shift+Enter for new line</span>
          <span>Mic for dictation</span>
          <span>Live Voice for full conversation</span>
        </div>
      </div>
    </>
  );
}
