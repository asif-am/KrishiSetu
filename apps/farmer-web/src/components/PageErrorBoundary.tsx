import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
  /** Shown above the error, e.g. the page name. */
  label?: string;
  /** Called when the user asks to try again. */
  onReset?: () => void;
}

interface State {
  error: Error | null;
}

/*
 * One broken page must not leave the whole screen white. This boundary keeps
 * the header and menu, and shows the reason with a way to recover.
 */
export class PageErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[PageError]", this.props.label || "page", error, info.componentStack);
  }

  private reset = () => {
    this.setState({ error: null });
    this.props.onReset?.();
  };

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <div style={{ padding: "24px 16px", maxWidth: "640px", margin: "0 auto" }}>
        <div
          style={{
            background: "#fff7ed",
            border: "1px solid #fed7aa",
            borderRadius: "14px",
            padding: "18px 20px",
          }}
        >
          <strong style={{ display: "block", fontSize: "15px", color: "#9a3412" }}>
            This page stopped working
          </strong>
          <p style={{ margin: "8px 0 12px", fontSize: "13.5px", color: "#7c2d12", lineHeight: 1.5 }}>
            {this.props.label ? `${this.props.label}: ` : ""}
            {error.message || "Unknown error"}
          </p>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <button type="button" className="btn-sm btn-success" onClick={this.reset}>
              Try again
            </button>
            <button
              type="button"
              className="btn-sm btn-outline-secondary"
              onClick={() => window.location.reload()}
            >
              Reload app
            </button>
          </div>
        </div>
      </div>
    );
  }
}

export default PageErrorBoundary;
