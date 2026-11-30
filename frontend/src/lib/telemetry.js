"use strict";

/* =========================================================
   SJR CROWNIA
   TELEMETRY

   FILE:
   src/lib/telemetry.js

   RESPONSIBILITY
   ---------------------------------------------------------
   • Install `window.__SJR_REPORT_ERROR__` so any error
     boundary can forward structured payloads.
   • Provide `reportError(payload)` for non-React callers
     (API clients, services, workers).
   • Default sink: `console.error` in dev, silent in prod
     unless a real sink is registered.

   WIRING A REAL SINK
   ---------------------------------------------------------
       import { configureTelemetry } from "./lib/telemetry";

       configureTelemetry({
         sink: (payload) => {
           Sentry.captureException(payload.error, {
             extra: payload,
           });
         },
       });

   Call `configureTelemetry()` from main.jsx before render.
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
   STATE
========================================================= */

let sink = IS_DEV
  ? (payload) => {
      // eslint-disable-next-line no-console
      console.error("[telemetry]", payload);
    }
  : () => {
      /* silent in production until a real sink is wired */
    };

/* =========================================================
   PUBLIC API
========================================================= */

export function configureTelemetry({ sink: nextSink } = {}) {
  if (typeof nextSink === "function") {
    sink = nextSink;
  }
}

function safeReport(payload) {
  try {
    sink(payload);
  } catch {
    /* a broken sink must never break the app */
  }
}

export function reportError(input) {
  const payload = normalizePayload(input);
  safeReport(payload);
  return payload;
}

export function installErrorReporter() {
  if (typeof window === "undefined") return;

  try {
    window.__SJR_REPORT_ERROR__ = (payload) => {
      safeReport(normalizePayload(payload));
    };
  } catch {
    /* ignore */
  }
}

/* =========================================================
   NORMALIZER
========================================================= */

function normalizePayload(input) {
  if (!input || typeof input !== "object") {
    return {
      source: "unknown",
      error: { message: String(input ?? "Unknown error") },
      ts: new Date().toISOString(),
    };
  }

  const err = input.error;

  const normalizedError =
    err && typeof err === "object"
      ? {
          name: err.name || "Error",
          message: err.message || String(err),
          stack: err.stack || undefined,
        }
      : { message: String(err ?? "Unknown error") };

  return {
    source: input.source || "unknown",
    error: normalizedError,
    componentStack: input.componentStack || undefined,
    errorId: input.errorId || undefined,
    url:
      input.url ||
      (typeof window !== "undefined" ? window.location.href : undefined),
    userAgent:
      typeof navigator !== "undefined" ? navigator.userAgent : undefined,
    ts: new Date().toISOString(),
    ...(input.extra && typeof input.extra === "object"
      ? { extra: input.extra }
      : {}),
  };
}

/* =========================================================
   EXPORT DEFAULT
========================================================= */

export default {
  configureTelemetry,
  reportError,
  installErrorReporter,
};