import { Leaf, Mic, X } from "lucide-react";
import type { VoiceAssistantState } from "../voice/types";

interface LiveVoiceOverlayProps {
  voiceState: VoiceAssistantState;
  audioLevel: number;
  userTranscript: string;
  aiSpeechText: string;
  isHindi: boolean;
  onEndVoice: () => void;
}

const VOICE_STATE_LABELS: Record<string, { hi: string; en: string }> = {
  listening: { hi: "सुन रहा है...", en: "Listening..." },
  speaking: { hi: "बोल रहा है...", en: "Speaking..." },
  interrupted: { hi: "रुका...", en: "Interrupted..." },
};

const EQ_WEIGHTS = [0.5, 0.8, 1.0, 0.7, 0.4];

function computeBarHeight(state: VoiceAssistantState, audioLevel: number, weight: number, index: number): number {
  if (state === "listening") {
    return Math.max(8, Math.min(36, Math.round(10 + audioLevel * 28 * weight)));
  }
  if (state === "speaking") {
    return Math.max(10, Math.min(36, Math.round(14 + Math.sin(Date.now() / 140 + index) * 12)));
  }
  if (state === "processing") {
    return Math.max(6, Math.min(24, Math.round(8 + Math.sin(Date.now() / 200 + index) * 8)));
  }
  return 8;
}

export default function LiveVoiceOverlay({
  voiceState,
  audioLevel,
  userTranscript,
  aiSpeechText,
  isHindi,
  onEndVoice,
}: LiveVoiceOverlayProps) {
  const statusEntry = VOICE_STATE_LABELS[voiceState] || { hi: "सोच रहा है...", en: "Processing..." };
  const hint =
    voiceState === "speaking"
      ? isHindi
        ? "रोकने के लिए बोलें या क्लिक करें"
        : "Speak or click to interrupt"
      : isHindi
        ? "स्वाभाविक रूप से बोलें — Farm AI सुन रहा है"
        : "Speak naturally — Farm AI is listening";

  return (
    <div className={`gemini-live-stage state-${voiceState}`}>
      <div className="live-stage-header">
        <div className="live-status-pill">
          <span className={`live-status-dot dot-${voiceState}`} />
          <span className="live-status-text">{isHindi ? statusEntry.hi : statusEntry.en}</span>
        </div>
        <div className="live-stage-hint">{hint}</div>
        <button
          type="button"
          className="live-stage-close-btn"
          onClick={onEndVoice}
          title="End voice session"
        >
          <X size={13} style={{ marginRight: 4, verticalAlign: "middle" }} />
          {isHindi ? "समाप्त करें" : "End Voice"}
        </button>
      </div>

      <div className="live-stage-visualizer-area">
        <div
          className={`gemini-live-orb ${voiceState}`}
          style={{ transform: `scale(${1 + Math.min(0.4, audioLevel * 0.5)})` }}
        >
          <div className="orb-core" />
          <div className="orb-ring ring-1" />
          <div className="orb-ring ring-2" />
        </div>

        <div className="gemini-eq-bars">
          {EQ_WEIGHTS.map((weight, i) => (
            <span
              key={i}
              className={`eq-bar bar-${i + 1}`}
              style={{ height: `${computeBarHeight(voiceState, audioLevel, weight, i)}px` }}
            />
          ))}
        </div>
      </div>

      <div className="live-captions-box">
        {userTranscript ? (
          <p className="caption-user">
            <span className="caption-speaker">
              <Mic size={12} style={{ marginRight: 4, verticalAlign: "middle" }} />
              {isHindi ? "आप:" : "You:"}
            </span>{" "}
            <span className="caption-words">{userTranscript}</span>
          </p>
        ) : voiceState === "speaking" && aiSpeechText ? (
          <p className="caption-ai">
            <span className="caption-speaker">
              <Leaf size={12} style={{ marginRight: 4, verticalAlign: "middle" }} />
              Farm AI:
            </span>{" "}
            <span className="caption-words">{aiSpeechText}</span>
          </p>
        ) : voiceState === "processing" ? (
          <p className="caption-processing">
            <span className="spinner-border spinner-border-sm me-1" role="status" aria-hidden="true" />
            <span>{isHindi ? "कृषि सलाह तैयार की जा रही है..." : "Getting your answer..."}</span>
          </p>
        ) : (
          <p className="caption-idle">
            <span>
              {isHindi
                ? "अपनी फसल, मिट्टी, खाद या मौसम के बारे में कुछ भी पूछें..."
                : "Ask anything about crops, fertilizer, pests, or soil..."}
            </span>
          </p>
        )}
      </div>
    </div>
  );
}
