"use strict";

/* =========================================================
   SJR CROWNIA
   ERROR FALLBACK

   FILE:
   src/components/errors/ErrorFallback.jsx

   RESPONSIBILITY
   ---------------------------------------------------------
   • Shared fallback UI for both RootErrorBoundary and
     RouterErrorBoundary.
   • No external dependencies — works even if the theme
     failed to load.
========================================================= */

import React from "react";

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export default function ErrorFallback({
  title = "Something went wrong",
  message = "The app can't continue from here. Try again, or reload the page.",
  errorId = null,
  detail = null,
  showDetail = false,
  onReset = null,
  onReload = null,
}) {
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
      <h1 style={{ fontSize: "1.5rem", marginBottom: ".5rem" }}>{title}</h1>
      <p style={{ color: "#4b5563", marginBottom: "1.5rem" }}>{message}</p>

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

      <div style={{ display: "flex", gap: ".75rem", flexWrap: "wrap" }}>
        {onReset && (
          <button
            type="button"
            onClick={onReset}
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
        )}
        {onReload && (
          <button
            type="button"
            onClick={onReload}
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
        )}
      </div>

      {showDetail && detail && (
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
          {escapeHtml(detail)}
        </pre>
      )}
    </div>
  );
}