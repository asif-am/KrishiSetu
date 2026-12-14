import { Sparkles } from "lucide-react";
import { useLanguage } from "../i18n";

interface AssistantFabProps {
  /** Opens the AI assistant page. */
  onOpenAssistant: () => void;
}

/**
 * Round AI button at the bottom right, like the Meta AI button in WhatsApp.
 * Sits above the mobile bottom bar and stays clear of the phone gesture bar.
 * Rendered in AppLayout only when the user is not already on the AI page.
 */
export default function AssistantFab({ onOpenAssistant }: AssistantFabProps) {
  const { t } = useLanguage();
  const label = t.assistant || "Assistant";

  return (
    <button
      type="button"
      className="assistant-fab"
      onClick={onOpenAssistant}
      aria-label={label}
      title={label}
      style={{ right: `calc(16px + var(--safe-right, 0px))` }}
    >
      <span className="assistant-fab-icon" aria-hidden="true">
        <Sparkles size={26} strokeWidth={2.2} />
      </span>
      <span className="visually-hidden">{label}</span>
    </button>
  );
}
