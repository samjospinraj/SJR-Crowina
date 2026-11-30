"use strict";

/* =========================================================
   SJR CROWNIA
   ROOT ERROR BOUNDARY

   FILE:
   src/components/errors/RootErrorBoundary.jsx

   RESPONSIBILITY
   ---------------------------------------------------------
   • Last-resort boundary above <App />.
   • Catches anything the router-level boundary misses.
   • Renders a readable fallback instead of a blank page.
   • Forwards structured payloads to
     window.__SJR_REPORT_ERROR__ when available (installed by
     src/lib/telemetry.js from main.jsx).
   • Assigns a short error id so users can quote a reference.
   • Remounts children on retry via resetKey.

   CONTRACT WITH main.jsx
   ---------------------------------------------------------
   main.jsx calls installErrorReporter() BEFORE rendering
   <RootErrorBoundary>. This boundary therefore assumes
   window.__SJR_REPORT_ERROR__ is present. If it is not, the
   boundary falls back to console.error in dev and stays
   silent in production.

   DO NOT
   ---------------------------------------------------------
   • Import router hooks here. This boundary sits ABOVE the
     router and must not depend on it.
   • Import Redux or context. The provider tree may have
     failed to mount — this is the boundary of last resort.
========================================================= */

import React from "react";

/* =========================================================
   ENVIRONMENT
========================================================= */

const IS_DEV = (() => {
  try {
    if (
      typeof import.meta !== "undefined" &&
      import.meta &&
      import.meta.env
    ) {
      if (typeof import.meta.env.DEV === "boolean") {
        return import.meta.env.DEV;
      }
      if (typeof import.meta.env.MODE === "string") {
        return import.meta.env.MODE !== "production";
      }
    }
  } catch {
    /* ignore */
  }
  try {
    if (
      typeof process !== "undefined" &&
      process &&
      process.env &&
      typeof process.env.NODE_ENV === "string"
    ) {
      return process.env.NODE_ENV !== "production";
    }
  } catch {
    /* ignore */
  }
  return false;
})();

/* =========================================================
   ERROR ID
   ---------------------------------------------------------
   Short, human-readable reference. Deterministic enough to
   be useful, random enough to be unique per session.
========================================================= */

let __errorCounter = 0;

function makeErrorId() {
  __errorCounter = (__errorCounter + 1) % 1000;
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 7);
  return `ERR-${ts}-${__errorCounter}-${rand}`.toUpperCase();
}

/* =========================================================
   PAYLOAD NORMALIZER
   ---------------------------------------------------------
   Kept in sync with src/lib/telemetry.js.
========================================================= */

function buildErrorPayload(error, info) {
  return {
    source: "RootErrorBoundary",
    error: error
      ? {
          name: error.name || "Error",
          message: error.message || String(error),
          stack: error.stack || undefined,
        }
      : { message: "Unknown error" },
    componentStack: info?.componentStack || undefined,
    url:
      typeof window !== "undefined"
        ? window.location.href
        : undefined,
    userAgent:
      typeof navigator !== "undefined" ? navigator.userAgent : undefined,
    ts: new Date().toISOString(),
  };
}

/* =========================================================
   BOUNDARY
========================================================= */

export default class RootErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      error: null,
      info: null,
      errorId: null,
      resetKey: 0,
    };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    const payload = buildErrorPayload(error, info);
    const errorId = makeErrorId();

    this.setState({ info, errorId });

    /* ------------------- Telemetry ------------------- */
    let forwarded = false;
    try {
      if (
        typeof window !== "undefined" &&
        typeof window.__SJR_REPORT_ERROR__ === "function"
      ) {
        window.__SJR_REPORT_ERROR__({
          ...payload,
          errorId,
          extra: { errorId },
        });
        forwarded = true;
      }
    } catch {
      /* reporter must never break the boundary */
    }

    /* ------------------- Dev console ------------------- */
    if (IS_DEV && !forwarded) {
      // eslint-disable-next-line no-console
      console.error(
        `[RootErrorBoundary] ${errorId}`,
        error,
        info
      );
    }
  }

  handleReset = () => {
    this.setState((s) => ({
      error: null,
      info: null,
      errorId: null,
      resetKey: s.resetKey + 1,
    }));
  };

  handleReload = () => {
    if (typeof window !== "undefined") {
      window.location.reload();
    }
  };

  render() {
    const { error, errorId } = this.state;

    if (!error) {
      return (
        <React.Fragment key={this.state.resetKey}>
          {this.props.children}
        </React.Fragment>
      );
    }

    return (
      <div
        role="alert"
        style={{
          fontFamily: "system-ui, sans-serif",
          padding: "2rem",
          maxWidth: 720,
          margin: "0 auto",
          color: "#111",
        }}
      >
        <h1
          style={{
            fontSize: "1.5rem",
            marginBottom: ".5rem",
          }}
        >
          SJR Crownia hit an unexpected error
        </h1>

        <p
          style={{
            color: "#4b5563",
            marginBottom: "1.5rem",
          }}
        >
          The app can&apos;t continue from here. Try again, or
          reload the page.
        </p>

        {errorId && (
          <p
            style={{
              color: "#6b7280",
              fontSize: ".8rem",
              marginBottom: "1.5rem",
              fontFamily: "ui-monospace, SFMono-Regular, monospace",
            }}
          >
            Reference: {errorId}
          </p>
        )}

        <div
          style={{
            display: "flex",
            gap: ".75rem",
            flexWrap: "wrap",
          }}
        >
          <button
            type="button"
            onClick={this.handleReset}
            style={{
              padding: ".5rem 1rem",
              borderRadius: 6,
              border: "1px solid #111",
              background: "#111",
              color: "#fff",
              cursor: "pointer",
              fontSize: ".9rem",
              fontWeight: 600,
            }}
          >
            Try again
          </button>

          <button
            type="button"
            onClick={this.handleReload}
            style={{
              padding: ".5rem 1rem",
              borderRadius: 6,
              border: "1px solid #d1d5db",
              background: "#fff",
              color: "#111",
              cursor: "pointer",
              fontSize: ".9rem",
              fontWeight: 600,
            }}
          >
            Reload page
          </button>
        </div>

        {IS_DEV && (
          <pre
            style={{
              marginTop: "1.5rem",
              padding: "1rem",
              background: "#f9fafb",
              border: "1px solid #e5e7eb",
              borderRadius: 6,
              overflowX: "auto",
              fontSize: ".8rem",
              whiteSpace: "pre-wrap",
            }}
          >
            {error?.stack || error?.message || String(error)}
            {this.state.info?.componentStack
              ? `\n\n--- Component stack ---${this.state.info.componentStack}`
              : ""}
          </pre>
        )}
      </div>
    );
  }
}