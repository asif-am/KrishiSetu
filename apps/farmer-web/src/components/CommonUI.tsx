import React from "react";
import { createPortal } from "react-dom";
import { Sprout, Tractor, Plus, X } from "lucide-react";
import { localizeText } from "../utils/format";

export interface PageHeaderProps {
  title: string;
  subtitle: string;
  icon?: React.ReactNode;
  eyebrow?: React.ReactNode;
  action?: React.ReactNode;
}

export function PageHeader({
  title,
  subtitle,
  icon,
  action,
  eyebrow,
}: PageHeaderProps) {
  void eyebrow;
  return (
    <div className="page-header-modern mb-3 d-flex flex-wrap justify-content-between align-items-center gap-3">
      <div className="page-title-wrap d-flex align-items-center gap-3">
        {icon && <div className="page-icon-badge shadow-sm d-flex align-items-center justify-content-center">{icon}</div>}
        <div>
          <h1 className="modern-page-title m-0">{title}</h1>
          {subtitle && <p className="modern-page-subtitle m-0">{subtitle}</p>}
        </div>
      </div>
      {action && <div className="page-header-actions d-flex align-items-center gap-2">{action}</div>}
    </div>
  );
}

export function PanelHeader({
  title,
  subtitle,
  icon,
  action,
}: {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="panel-header d-flex justify-content-between align-items-center mb-3">
      <div>
        <h3 className="m-0 fs-5 text-dark">{title}</h3>
        {subtitle && (
          <small className="text-muted d-block mt-1" style={{ fontSize: "12px" }}>
            {subtitle}
          </small>
        )}
      </div>
      <div className="d-flex align-items-center gap-2">
        {action}
        {icon && <span className="fs-5 d-flex align-items-center">{icon}</span>}
      </div>
    </div>
  );
}

export interface FarmTabBarProps {
  farms: Array<{ id: string; name: string }>;
  selectedFarmId?: string;
  onSelectFarm: (farmId: string) => void;
  onAddFarm?: () => void;
  isHindi?: boolean;
  className?: string;
}

export function FarmTabBar({
  farms,
  selectedFarmId,
  onSelectFarm,
  onAddFarm,
  isHindi = false,
  className = "",
}: FarmTabBarProps) {
  if (!farms || farms.length <= 1) return null;

  return (
    <div className={`farm-tabs-bar ${className}`} role="tablist" aria-label="Farm Selector">
      {farms.map((f) => {
        const isActive = selectedFarmId === f.id;
        return (
          <button
            key={f.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            className={`farm-tab-pill ${isActive ? "active" : ""}`}
            onClick={() => onSelectFarm(f.id)}
          >
            <Tractor size={14} />
            <span>{localizeText(f.name, isHindi ? "hi" : "en")}</span>
          </button>
        );
      })}
      {onAddFarm && (
        <button
          type="button"
          className="farm-tab-pill add-farm-pill"
          onClick={onAddFarm}
          style={{ borderStyle: "dashed" }}
        >
          <Plus size={14} />
          <span>{isHindi ? "खेत जोड़ें" : "Add Farm"}</span>
        </button>
      )}
    </div>
  );
}

export interface CardProps {
  children: React.ReactNode;
  className?: string;
  title?: string;
  subtitle?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  footer?: React.ReactNode;
  onClick?: () => void;
  style?: React.CSSProperties;
}

export function Card({
  children,
  className = "",
  title,
  subtitle,
  icon,
  action,
  footer,
  onClick,
  style,
}: CardProps) {
  return (
    <div
      className={`card shadow-sm border-0 universal-card ${onClick ? "cursor-pointer universal-card-hover" : ""} ${className}`}
      onClick={onClick}
      style={{
        borderRadius: "var(--radius-lg, 16px)",
        background: "var(--card-bg, #ffffff)",
        border: "1px solid #DCE2D8",
        ...style,
      }}
    >
      {(title || action) && (
        <div className="card-header bg-transparent border-bottom-0 pb-0 pt-3 px-3 d-flex justify-content-between align-items-center">
          <div className="d-flex align-items-center gap-2">
            {icon && <span className="fs-5">{icon}</span>}
            <div>
              {title && <h5 className="card-title m-0 fs-6 text-dark">{title}</h5>}
              {subtitle && <small className="text-muted d-block" style={{ fontSize: "11.5px" }}>{subtitle}</small>}
            </div>
          </div>
          {action && <div>{action}</div>}
        </div>
      )}
      <div className="card-body p-3">{children}</div>
      {footer && <div className="card-footer bg-transparent border-top p-3">{footer}</div>}
    </div>
  );
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "success" | "outline" | "danger" | "ghost" | "soft";
  size?: "sm" | "md" | "lg";
  icon?: React.ReactNode;
  loading?: boolean;
  loadingText?: string;
  fullWidth?: boolean;
}

const BUTTON_VARIANTS: Record<NonNullable<ButtonProps["variant"]>, string> = {
  primary: "btn-primary",
  success: "btn-primary",
  secondary: "btn-secondary",
  outline: "btn-outline",
  danger: "btn-danger",
  ghost: "btn-ghost",
  soft: "btn-soft",
};

export function Button({
  children,
  variant = "primary",
  size = "md",
  icon,
  loading = false,
  loadingText,
  fullWidth = false,
  disabled,
  className = "",
  ...props
}: ButtonProps) {
  return (
    <button
      className={`universal-btn ${BUTTON_VARIANTS[variant]} btn-${size} ${fullWidth ? "w-100" : ""} ${className}`}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? (
        <span className="d-inline-flex align-items-center gap-2">
          <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true" />
          <span>{loadingText || "प्रक्रिया जारी है..."}</span>
        </span>
      ) : (
        <span className="d-inline-flex align-items-center gap-2">
          {icon && <span>{icon}</span>}
          <span>{children}</span>
        </span>
      )}
    </button>
  );
}

export interface BadgeProps {
  children: React.ReactNode;
  variant?: "success" | "warning" | "danger" | "info" | "neutral" | "emerald";
  icon?: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}

const BADGE_STYLES: Record<NonNullable<BadgeProps["variant"]>, React.CSSProperties> = {
  success: { background: "var(--color-primary-50)", color: "var(--color-primary-700)", border: "1px solid var(--color-primary-100)" },
  emerald: { background: "var(--color-primary-50)", color: "var(--color-primary-700)", border: "1px solid var(--color-primary-100)" },
  warning: { background: "var(--color-warning-bg)", color: "var(--color-warning-text)", border: "1px solid var(--color-warning-border)" },
  danger: { background: "var(--color-danger-bg)", color: "var(--color-danger-text)", border: "1px solid var(--color-danger-border)" },
  info: { background: "var(--color-info-bg)", color: "var(--color-info-text)", border: "1px solid var(--color-info-border)" },
  neutral: { background: "var(--color-bg-subtle)", color: "var(--color-text-secondary)", border: "1px solid var(--color-border-subtle)" },
};

export function Badge({ children, variant = "emerald", icon, className = "", style }: BadgeProps) {
  return (
    <span
      className={`badge rounded-pill d-inline-flex align-items-center gap-1 ${className}`}
      style={{ padding: "4px 10px", fontSize: "11.5px", ...BADGE_STYLES[variant], ...style }}
    >
      {icon && <span>{icon}</span>}
      <span>{children}</span>
    </span>
  );
}

export interface StatCardProps {
  icon: React.ReactNode;
  label: string;
  value: string | number;
  subtext?: string;
  trend?: string;
  variant?: "default" | "success" | "warning";
  onClick?: () => void;
}

const STAT_VARIANTS: Record<NonNullable<StatCardProps["variant"]>, React.CSSProperties> = {
  default: { background: "#ffffff", border: "1px solid #f1f5f9" },
  success: { background: "#ecfdf5", border: "1px solid #a7f3d0" },
  warning: { background: "#fffbeb", border: "1px solid #fde68a" },
};

export function StatCard({ icon, label, value, subtext, trend, variant = "default", onClick }: StatCardProps) {
  return (
    <div
      className={`card shadow-sm border-0 stat-card p-3 ${onClick ? "cursor-pointer" : ""}`}
      onClick={onClick}
      style={{ borderRadius: "var(--radius-lg, 16px)", ...STAT_VARIANTS[variant] }}
    >
      <div className="d-flex justify-content-between align-items-start mb-2">
        <span className="stat-icon-wrap p-2 rounded-3 bg-light fs-4">{icon}</span>
        {trend && <span className="badge bg-success-subtle text-success border border-success-subtle">{trend}</span>}
      </div>
      <div className="stat-value fs-4 text-dark">{value}</div>
      <div className="stat-label text-muted fs-7">{label}</div>
      {subtext && <small className="text-muted mt-1 d-block" style={{ fontSize: "11px" }}>{subtext}</small>}
    </div>
  );
}

export interface MetricCardProps {
  icon?: React.ReactNode;
  value: React.ReactNode;
  label: React.ReactNode;
  subtext?: React.ReactNode;
  variant?: "emerald" | "mint" | "amber" | "blue";
  onClick?: () => void;
  className?: string;
}

export function MetricCard({
  icon,
  value,
  label,
  subtext,
  variant = "emerald",
  onClick,
  className = "",
}: MetricCardProps) {
  return (
    <div
      className={`universal-metric-card accent-${variant} ${onClick ? "cursor-pointer" : ""} ${className}`}
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
    >
      {icon && <div className="metric-icon-wrap">{icon}</div>}
      <div className="flex-grow-1" style={{ minWidth: 0 }}>
        <div className="metric-lbl" style={{ fontSize: "13px", fontWeight: 600, lineHeight: 1.3 }}>
          {label}
        </div>
        <div className="metric-val tabular-nums" style={{ marginTop: "3px", lineHeight: 1.25, wordBreak: "break-word" }}>
          {value}
        </div>
        {subtext && (
          <div className="metric-subtext mt-1" style={{ fontSize: "12px", opacity: 0.85, lineHeight: 1.35, wordBreak: "break-word" }}>
            {subtext}
          </div>
        )}
      </div>
    </div>
  );
}

export interface SegmentedControlProps<T extends string> {
  options: { id: T; label: string; icon?: React.ReactNode; count?: number }[];
  activeId: T;
  onChange: (id: T) => void;
  className?: string;
}

export function SegmentedControl<T extends string>({
  options,
  activeId,
  onChange,
  className = "",
}: SegmentedControlProps<T>) {
  return (
    <div className={`ref-tabs-segmented d-inline-flex p-1 bg-light rounded-3 ${className}`} role="tablist">
      {options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          role="tab"
          aria-selected={activeId === opt.id}
          className={`ref-tab-btn border-0 py-1 px-3 rounded-2 d-inline-flex align-items-center gap-1 ${
            activeId === opt.id ? "active bg-white text-emerald shadow-sm" : "text-muted bg-transparent"
          }`}
          onClick={() => onChange(opt.id)}
          style={{ fontSize: "14px" }}
        >
          {opt.icon && <span>{opt.icon}</span>}
          <span>{opt.label}</span>
          {typeof opt.count === "number" && (
            <span className="badge rounded-pill bg-light text-muted ms-1" style={{ fontSize: "10px" }}>
              {opt.count}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

export interface ModalProps {
  title: React.ReactNode;
  children: React.ReactNode;
  onClose: () => void;
  maxWidth?: string;
  /** Widths stay inside the 540px modal limit (DESIGN.md). */
  size?: "sm" | "md";
  footer?: React.ReactNode;
  className?: string;
}

const MODAL_SIZES: Record<NonNullable<ModalProps["size"]>, string> = {
  sm: "var(--modal-max-w-sm, 420px)",
  md: "var(--modal-max-w-md, 540px)",
};

export function Modal({ title, children, onClose, maxWidth, size = "md", footer, className = "" }: ModalProps) {
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const modalTree = (
    <div className="modal-backdrop d-flex justify-content-center align-items-center p-2 p-sm-3" onMouseDown={onClose}>
      <div
        className={`modal-card bg-white shadow-lg border-0 d-flex flex-column ${className}`}
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === "string" ? title : "Dialog"}
        onMouseDown={(e) => e.stopPropagation()}
        style={{
          maxWidth: maxWidth || MODAL_SIZES[size],
          width: "100%",
          borderRadius: "var(--radius-lg, 18px)",
          maxHeight: "90vh",
          overflow: "hidden",
        }}
      >
        <div className="modal-header d-flex justify-content-between align-items-center border-bottom" style={{ flexShrink: 0 }}>
          <h2 className="m-0 fs-5 text-dark">{title}</h2>
          <button
            className="close-btn border-0 bg-transparent text-muted cursor-pointer d-flex align-items-center justify-content-center rounded-2"
            style={{ width: "38px", height: "38px", minWidth: "38px", minHeight: "38px" }}
            onClick={onClose}
            type="button"
            aria-label="Close modal"
          >
            <X size={20} />
          </button>
        </div>
        <div className="modal-body" style={{ overflowY: "auto", flex: "1 1 auto" }}>{children}</div>
        {footer && <div className="modal-footer d-flex justify-content-end gap-2 border-top" style={{ flexShrink: 0 }}>{footer}</div>}
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalTree, document.body) : modalTree;
}

const makeFieldId = (prefix: string, id?: string, label?: string) =>
  id || (label ? `${prefix}-${label.toLowerCase().replace(/[^a-z0-9]/g, "-")}` : undefined);

function FormField({
  fieldId,
  label,
  error,
  hint,
  wrapperClassName = "",
  children,
}: {
  fieldId?: string;
  label?: string;
  error?: string;
  hint?: string;
  wrapperClassName?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`form-group ${wrapperClassName}`}>
      {label && (
        <label htmlFor={fieldId} className="form-label">
          {label}
        </label>
      )}
      {children}
      {error && <div className="form-error">{error}</div>}
      {hint && !error && <div className="form-hint">{hint}</div>}
    </div>
  );
}

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
  icon?: React.ReactNode;
  wrapperClassName?: string;
}

export function Input({ label, error, hint, icon, className = "", wrapperClassName = "", id, ...props }: InputProps) {
  const inputId = makeFieldId("input", id, label);
  return (
    <FormField fieldId={inputId} label={label} error={error} hint={hint} wrapperClassName={wrapperClassName}>
      <div style={{ position: "relative", display: "flex", alignItems: "center", width: "100%" }}>
        {icon && (
          <span
            style={{
              position: "absolute",
              left: "12px",
              display: "flex",
              alignItems: "center",
              color: "#94a3b8",
              pointerEvents: "none",
            }}
          >
            {icon}
          </span>
        )}
        <input
          id={inputId}
          className={`universal-input ${error ? "is-invalid border-danger" : ""} ${className}`}
          style={{ paddingLeft: icon ? "38px" : undefined }}
          {...props}
        />
      </div>
    </FormField>
  );
}

export interface SelectOption {
  value: string | number;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  hint?: string;
  options?: SelectOption[];
  wrapperClassName?: string;
}

export function Select({
  label,
  error,
  hint,
  options,
  children,
  className = "",
  wrapperClassName = "",
  id,
  ...props
}: SelectProps) {
  const selectId = makeFieldId("select", id, label);
  return (
    <FormField fieldId={selectId} label={label} error={error} hint={hint} wrapperClassName={wrapperClassName}>
      <select id={selectId} className={`universal-input select ${error ? "is-invalid border-danger" : ""} ${className}`} {...props}>
        {options
          ? options.map((opt) => (
              <option key={opt.value} value={opt.value} disabled={opt.disabled}>
                {opt.label}
              </option>
            ))
          : children}
      </select>
    </FormField>
  );
}

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  hint?: string;
  wrapperClassName?: string;
}

export function Textarea({ label, error, hint, className = "", wrapperClassName = "", id, ...props }: TextareaProps) {
  const textareaId = makeFieldId("textarea", id, label);
  return (
    <FormField fieldId={textareaId} label={label} error={error} hint={hint} wrapperClassName={wrapperClassName}>
      <textarea
        id={textareaId}
        className={`universal-input textarea ${error ? "is-invalid border-danger" : ""} ${className}`}
        {...props}
      />
    </FormField>
  );
}

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  message?: string;
  action?: React.ReactNode;
  compact?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

export function EmptyState({ icon, title, message, action, compact = false, className = "", style }: EmptyStateProps) {
  return (
    <div
      className={`empty-state text-center ${compact ? "py-3 px-2" : "py-5 px-3"} bg-light rounded-4 border ${className}`}
      style={{
        backgroundColor: "var(--color-bg-subtle, #f8fafc)",
        borderColor: "var(--color-border-subtle, #e2e8f0)",
        ...style,
      }}
    >
      <div className={`empty-state-icon ${compact ? "mb-1" : "mb-2"}`}>
        {icon || <Sprout size={compact ? 24 : 36} color="var(--color-primary-600, #059669)" />}
      </div>
      <h4 className={`empty-state-title text-dark mb-1 ${compact ? "fs-6" : "fs-5"}`}>{title}</h4>
      {message && (
        <p className="empty-state-msg text-muted fs-7 mb-3" style={{ maxWidth: "420px", margin: "0 auto" }}>
          {message}
        </p>
      )}
      {action && <div>{action}</div>}
    </div>
  );
}
