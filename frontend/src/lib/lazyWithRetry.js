"use strict";

/* =========================================================
   SJR CROWNIA
   LAZY WITH RETRY

   FILE:
   src/lib/lazyWithRetry.js

   RESPONSIBILITY
   ---------------------------------------------------------
   • Wrap React.lazy so a failed chunk download is retried
     a configurable number of times with exponential backoff.
   • Fixes the classic "ChunkLoadError after deploy" symptom
     where a user with a stale HTML shell tries to fetch a
     chunk hash that no longer exists.

   USAGE
   ---------------------------------------------------------
       import lazyWithRetry from "../lib/lazyWithRetry";

       const AdminDashboard = lazyWithRetry(
         () => import("../dashboards/admin/pages/AdminDashboard")
       );

   On the FINAL failure, the error propagates to the nearest
   error boundary, which can offer "Reload page" as a fix.
========================================================= */

import React from "react";

const DEFAULT_RETRIES = 2;
const DEFAULT_BASE_DELAY_MS = 800;

function isChunkLoadError(err) {
  if (!err) return false;
  const name = String(err.name || "");
  const message = String(err.message || "");
  return (
    name === "ChunkLoadError" ||
    /loading chunk .* failed/i.test(message) ||
    /failed to fetch dynamically imported module/i.test(message) ||
    /importing a module script failed/i.test(message)
  );
}

export default function lazyWithRetry(
  factory,
  {
    retries = DEFAULT_RETRIES,
    baseDelayMs = DEFAULT_BASE_DELAY_MS,
    onRetry = null,
  } = {}
) {
  if (typeof factory !== "function") {
    throw new TypeError(
      "lazyWithRetry(factory) requires a function returning a dynamic import."
    );
  }

  return React.lazy(async () => {
    let attempt = 0;
    let lastError = null;

    while (attempt <= retries) {
      try {
        return await factory();
      } catch (err) {
        lastError = err;

        /* Only retry on chunk-load failures. A syntax error
           in the chunk will never succeed on retry. */
        if (!isChunkLoadError(err)) throw err;
        if (attempt === retries) break;

        const delay = baseDelayMs * Math.pow(2, attempt);

        if (typeof onRetry === "function") {
          try {
            onRetry({ attempt: attempt + 1, retries, delay, error: err });
          } catch {
            /* ignore */
          }
        }

        await new Promise((resolve) => setTimeout(resolve, delay));
        attempt += 1;
      }
    }

    throw lastError;
  });
}