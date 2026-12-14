import { type ReactNode } from "react";

export const SPEECH_LANG_MAP: Record<string, string> = {
  hi: "hi-IN",
  en: "en-IN",
};

function sanitizeMarkdownUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  // Strip control chars and whitespace before checking scheme to block obfuscated javascript: URLs
  const normalized = trimmed.replace(/[\u0000-\u0020]+/g, '');
  if (/^(https?:\/\/|mailto:|\/(?!\/))/i.test(normalized)) {
    return trimmed;
  }
  return null;
}

export function InlineFormattedText({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^\)]+\))/g);
  return (
    <>
      {parts.map((part, i) => {
        if (/^\*\*[^*]+\*\*$/.test(part)) return <strong key={i}>{part.slice(2, -2)}</strong>;
        if (/^`[^`]+`$/.test(part)) return <code key={i}>{part.slice(1, -1)}</code>;
        const link = part.match(/^\[([^\]]+)\]\(([^\)]+)\)$/);
        if (link) {
          const safeHref = sanitizeMarkdownUrl(link[2]);
          if (!safeHref) return <span key={i}>{link[1]}</span>;
          return <a key={i} href={safeHref} target="_blank" rel="noreferrer">{link[1]}</a>;
        }
        return <span key={i}>{part.replace(/[*_~]/g, "")}</span>;
      })}
    </>
  );
}

export function FormattedAssistantResponse({ text }: { text: string }) {
  const lines = text.replace(/\r\n/g, "\n").trim().split("\n");
  const blocks: ReactNode[] = [];
  let list: string[] = [];

  const flush = () => {
    if (!list.length) return;
    blocks.push(
      <ul className="assistant-rich-list" key={`list-${blocks.length}`}>
        {list.map((item, i) => (
          <li key={i}><InlineFormattedText text={item} /></li>
        ))}
      </ul>
    );
    list = [];
  };

  lines.forEach((raw, i) => {
    const line = raw.trim();
    if (!line) { flush(); return; }
    const bullet = line.match(/^[-*•]\s+(.*)$/);
    const numbered = line.match(/^\d+[.)]\s+(.*)$/);
    if (bullet || numbered) { list.push((bullet || numbered)![1]); return; }
    flush();
    const heading = line.match(/^#{1,6}\s+(.*)$/);
    if (heading) {
      blocks.push(<div className="assistant-rich-heading" key={i}><InlineFormattedText text={heading[1]} /></div>);
      return;
    }
    blocks.push(<p className="assistant-rich-paragraph" key={i}><InlineFormattedText text={line} /></p>);
  });
  flush();

  return <div className="assistant-rich-text">{blocks}</div>;
}

export function parseAssistantAdvice(text: string, _language?: string) {
  const markerRegex = /(?:मेरी सलाह|सलाह|मुख्य सलाह|Agronomist Advice|Advice|Key Recommendation|Recommendation|Takeaway)[\s:—–-]+([\s\S]+)/i;
  const match = text.match(markerRegex);
  if (match && match[1]?.trim()) {
    return {
      mainText: text.slice(0, match.index).trim(),
      adviceText: match[1].trim(),
    };
  }

  const paragraphs = text.split(/\n\n+/).map((p) => p.trim()).filter(Boolean);
  if (paragraphs.length > 1) {
    const lastP = paragraphs[paragraphs.length - 1];
    const isActionable = /kg|लीटर|छिड़काव|सिंचाई|यूरिया|खाद|drip|spray|dose|days|acre|प्रति/i.test(lastP);
    if (isActionable) {
      return {
        mainText: paragraphs.slice(0, -1).join("\n\n"),
        adviceText: lastP,
      };
    }
  }

  return { mainText: text, adviceText: null };
}
