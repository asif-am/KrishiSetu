import type { CSSProperties } from "react";
import { AlertCircle, Globe, Sprout } from "lucide-react";
import { languageNames, type LanguageCode } from "../i18n";

export interface SelectOption {
  value: string;
  label: string;
}

export function AuthCardTopbar({
  tagline,
  language,
  onLanguageChange,
}: {
  tagline: string;
  language: LanguageCode;
  onLanguageChange: (code: LanguageCode) => void;
}) {
  return (
    <div className="auth-card-topbar">
      <div className="auth-brand">
        <span className="auth-brand-icon">
          <Sprout size={22} style={{ color: "#059669" }} />
        </span>
        <div>
          <strong className="auth-brand-name">Farm AI</strong>
          <small className="auth-brand-tagline">{tagline}</small>
        </div>
      </div>

      <label className="auth-lang-select-pill">
        <Globe size={14} />
        <select
          value={language}
          onChange={(e) => onLanguageChange(e.target.value as LanguageCode)}
        >
          {Object.entries(languageNames).map(([code, name]) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

export function AuthErrorBanner({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div className="auth-error-banner" style={{ display: "flex", alignItems: "center", gap: "6px" }}>
      <AlertCircle size={14} />
      <span>{message}</span>
    </div>
  );
}

export function PhoneInputField({
  label,
  value,
  onChange,
  autoFocus = false,
}: {
  label: string;
  value: string;
  onChange: (cleanDigits: string) => void;
  autoFocus?: boolean;
}) {
  return (
    <label>
      <span>{label} *</span>
      <div className="auth-input-prefix-box">
        <span className="auth-prefix">+91</span>
        <input
          type="tel"
          maxLength={10}
          required
          autoFocus={autoFocus}
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, ""))}
          placeholder="98765 43210"
          className="auth-input"
          autoComplete="tel-national"
        />
      </div>
    </label>
  );
}

export function PinInputField({
  label,
  value,
  onChange,
  hint,
  autoComplete,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  hint: string;
  autoComplete: string;
}) {
  return (
    <label>
      <span>{label} *</span>
      <input
        type="password"
        inputMode="numeric"
        pattern="[0-9]*"
        minLength={4}
        maxLength={8}
        required
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, ""))}
        placeholder="••••"
        className="auth-input"
        autoComplete={autoComplete}
      />
      <small style={{ color: "#6b7280", fontSize: "11px", marginTop: "2px" }}>{hint}</small>
    </label>
  );
}

export function AuthSelectField({
  label,
  value,
  onChange,
  options,
  placeholderOption,
  fontSize,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  options: SelectOption[];
  placeholderOption?: string;
  fontSize?: string;
}) {
  return (
    <label>
      <span>{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="auth-input"
        style={{ background: "#ffffff", ...(fontSize ? { fontSize } : {}) }}
      >
        {placeholderOption && <option value="">{placeholderOption}</option>}
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function AuthFooterSwitch({
  prompt,
  actionLabel,
  onAction,
  marginTop,
  linkStyle,
}: {
  prompt: string;
  actionLabel: string;
  onAction: () => void;
  marginTop: string;
  linkStyle: CSSProperties;
}) {
  return (
    <div className="auth-footer-switch" style={{ marginTop, textAlign: "center" }}>
      <span style={{ color: "#64748b", fontSize: "13px" }}>{prompt}</span>{" "}
      <button type="button" className="auth-switch-link" onClick={onAction} style={linkStyle}>
        {actionLabel}
      </button>
    </div>
  );
}

export function RegistrationStepBar({ step }: { step: 1 | 2 }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "16px" }}>
      {[1, 2].map((idx) => (
        <div
          key={idx}
          style={{
            flex: 1,
            height: "4px",
            borderRadius: "2px",
            background: step >= idx ? "#16a34a" : "#e2e8f0",
          }}
        />
      ))}
    </div>
  );
}

export function GoogleAuthButton({
  label,
  disabled = false,
  onClick,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      style={{
        width: "100%",
        height: "44px",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: "10px",
        background: "#ffffff",
        color: "#0f172a",
        border: "1px solid #cbd5e1",
        borderRadius: "10px",
        fontSize: "14px",
        fontWeight: 600,
        cursor: disabled ? "not-allowed" : "pointer",
      }}
    >
      <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
        <path fill="#FFC107" d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z" />
        <path fill="#FF3D00" d="M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z" />
        <path fill="#4CAF50" d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238A11.91 11.91 0 0 1 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z" />
        <path fill="#1976D2" d="M43.611 20.083H42V20H24v8h11.303a12.04 12.04 0 0 1-4.087 5.571l.003-.002 6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z" />
      </svg>
      <span>{label}</span>
    </button>
  );
}

export function AuthDivider({ label }: { label: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "10px", margin: "14px 0" }}>
      <div style={{ flex: 1, height: "1px", background: "#e2e8f0" }} />
      <span style={{ fontSize: "12px", fontWeight: 600, color: "#64748b", }}>{label}</span>
      <div style={{ flex: 1, height: "1px", background: "#e2e8f0" }} />
    </div>
  );
}
