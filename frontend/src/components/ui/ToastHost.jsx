"use strict";

/* =========================================================
   SJR CROWNIA
   TOAST HOST

   FILE:
   src/components/ui/ToastHost.jsx

   RESPONSIBILITIES
   ---------------------------------------------------------
   • Render the global toast stack.
   • Accept toasts from ANY of these context shapes:
       - <NotificationContext.Provider>  (raw context)
       - a `useNotifications()` hook
       - a `useNotification()` hook
       - a Redux slice via useSelector (opt-in)
   • Auto-dismiss toasts with a `duration` field.
   • Cap the stack to avoid overwhelming the screen.
   • Full keyboard + screen-reader accessibility.
   • Respect prefers-reduced-motion.

   WHY THIS FILE IS DEFENSIVE
   ---------------------------------------------------------
   The rest of the app may evolve the notification API
   (hook → context → Redux) without breaking this host.
   Each shape is tried in order; the first one that works
   is used. If NONE work, the host renders nothing and
   logs a single warning in dev.
========================================================= */

import React, { useContext, useEffect, useMemo, useState } from "react";

/* =========================================================
   LAZY CONTEXT RESOLUTION
   ---------------------------------------------------------
   Import both the raw context and any known hooks. Each is
   optional — if the module doesn't export one, we skip it.
   Using namespace import so a missing named export doesn't
   blow up module evaluation.
========================================================= */

import * as NotificationModule from "../../contexts/NotificationContext";

/* ---------------------------------------------------------
   Discover the exports we can use.
--------------------------------------------------------- */

const RawNotificationContext =
  NotificationModule?.NotificationContext ||
  NotificationModule?.default?.NotificationContext ||
  null;

const useNotificationsHook =
  typeof NotificationModule?.useNotifications === "function"
    ? NotificationModule.useNotifications
    : null;

const useNotificationHook =
  typeof NotificationModule?.useNotification === "function"
    ? NotificationModule.useNotification
    : null;

/* =========================================================
   CONSTANTS
========================================================= */

const MAX_VISIBLE_TOASTS = 5;
const DEFAULT_DURATION_MS = 4500;

const TONE_CLASSES = {
  success:
    "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/70 dark:text-emerald-100",
  error:
    "border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/70 dark:text-rose-100",
  info:
    "border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-900/60 dark:bg-sky-950/70 dark:text-sky-100",
  warning:
    "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/70 dark:text-amber-100",
};

const TONE_ICON_PATHS = {
  success: "M20 6 9 17l-5-5",
  error: "M18 6 6 18M6 6l12 12",
  info: "M12 16v-4M12 8h.01",
  warning: "M12 9v4M12 17h.01M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z",
};

/* =========================================================
   HOOKS — CONTEXT SHAPE RESOLUTION
========================================================= */

/**
 * Try every supported notification source and return the
 * first one that yields a usable { toasts, dismiss } pair.
 */
function useNotificationSource() {
  /* 1. Hook: useNotifications() */
  if (useNotificationsHook) {
    try {
      const value = useNotificationsHook();
      const normalized = normalizeSource(value);
      if (normalized) return normalized;
    } catch {
      /* hook called outside provider — fall through */
    }
  }

  /* 2. Hook: useNotification() */
  if (useNotificationHook) {
    try {
      const value = useNotificationHook();
      const normalized = normalizeSource(value);
      if (normalized) return normalized;
    } catch {
      /* fall through */
    }
  }

  /* 3. Raw context: useContext(NotificationContext) */
  if (RawNotificationContext) {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    const value = useContext(RawNotificationContext);
    const normalized = normalizeSource(value);
    if (normalized) return normalized;
  }

  return null;
}

/**
 * Accepts any of these shapes and returns
 *   { toasts, dismiss }
 * or null if nothing usable is found.
 */
function normalizeSource(value) {
  if (!value || typeof value !== "object") return null;

  const toasts = Array.isArray(value.toasts)
    ? value.toasts
    : Array.isArray(value.notifications)
    ? value.notifications
    : Array.isArray(value.items)
    ? value.items
    : null;

  if (!toasts) return null;

  const dismiss =
    typeof value.dismiss === "function"
      ? value.dismiss
      : typeof value.remove === "function"
      ? value.remove
      : typeof value.removeToast === "function"
      ? value.removeToast
      : typeof value.dismissToast === "function"
      ? value.dismissToast
      : null;

  return { toasts, dismiss };
}

/* =========================================================
   AUTO-DISMISS HOOK
   ---------------------------------------------------------
   Schedules dismissal for each toast that has a `duration`
   or falls back to DEFAULT_DURATION_MS. Skips toasts with
   `sticky: true`.
========================================================= */

function useAutoDismiss(toasts, dismiss) {
  useEffect(() => {
    if (!dismiss || !Array.isArray(toasts) || toasts.length === 0) return;

    const timers = [];

    for (const toast of toasts) {
      if (!toast || toast.sticky) continue;
      if (toast.id === undefined || toast.id === null) continue;

      const duration =
        Number.isFinite(toast.duration) && toast.duration >= 0
          ? toast.duration
          : DEFAULT_DURATION_MS;

      if (duration === 0) continue; // 0 = sticky

      const timer = setTimeout(() => {
        try {
          dismiss(toast.id);
        } catch {
          /* ignore */
        }
      }, duration);

      timers.push(timer);
    }

    return () => {
      for (const t of timers) clearTimeout(t);
    };
  }, [toasts, dismiss]);
}

/* =========================================================
   SUBCOMPONENTS
========================================================= */

function ToneIcon({ tone }) {
  const path = TONE_ICON_PATHS[tone] || TONE_ICON_PATHS.info;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4 shrink-0"
      aria-hidden="true"
    >
      <path d={path} />
    </svg>
  );
}

function ToastItem({ toast, onDismiss }) {
  const tone = toast.tone || toast.type || "info";
  const toneClass = TONE_CLASSES[tone] || TONE_CLASSES.info;
  const title = toast.title || null;
  const message = toast.message || toast.text || null;
  const description = toast.description || null;

  const handleDismiss = () => {
    try {
      onDismiss?.(toast.id);
    } catch {
      /* ignore */
    }
  };

  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      aria-live={tone === "error" ? "assertive" : "polite"}
      className={[
        "pointer-events-auto w-full max-w-sm overflow-hidden rounded-xl border px-4 py-3 shadow-lg backdrop-blur-sm",
        "animate-[toast-in_220ms_cubic-bezier(0.16,1,0.3,1)] motion-reduce:animate-none",
        toneClass,
      ].join(" ")}
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5">
          <ToneIcon tone={tone} />
        </span>

        <div className="flex-1 min-w-0 text-sm">
          {title ? <p className="font-semibold leading-5">{title}</p> : null}
          {message ? (
            <p className={title ? "mt-0.5 opacity-90 leading-5" : "leading-5"}>
              {message}
            </p>
          ) : null}
          {description ? (
            <p className="mt-1 text-xs opacity-75 leading-5">{description}</p>
          ) : null}
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss notification"
          className="shrink-0 rounded-md p-1 opacity-60 transition-all duration-150 hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-current focus-visible:ring-offset-2 focus-visible:ring-offset-transparent"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-4 w-4"
            aria-hidden="true"
          >
            <path d="M18 6 6 18" />
            <path d="m6 6 12 12" />
          </svg>
        </button>
      </div>
    </div>
  );
}

/* =========================================================
   MAIN COMPONENT
========================================================= */

export default function ToastHost() {
  const [hasWarned, setHasWarned] = useState(false);

  const source = useNotificationSource();

  const toasts = source?.toasts || [];
  const dismiss = source?.dismiss || null;

  useAutoDismiss(toasts, dismiss);

  /* One-time dev warning if nothing was wired up. */
  useEffect(() => {
    if (
      !source &&
      !hasWarned &&
      typeof process !== "undefined" &&
      process?.env?.NODE_ENV !== "production"
    ) {
      // eslint-disable-next-line no-console
      console.warn(
        "[ToastHost] No notification source found. " +
          "Expected one of: `useNotifications()`, `useNotification()`, " +
          "or a `NotificationContext` export in " +
          "src/contexts/NotificationContext.jsx."
      );
      setHasWarned(true);
    }
  }, [source, hasWarned]);

  /* Memoize the visible slice so we don't re-render for
     toasts beyond the cap. */
  const visibleToasts = useMemo(() => {
    if (!Array.isArray(toasts) || toasts.length === 0) return [];
    /* Show the most recent N, oldest first so they stack
       chronologically. */
    const start = Math.max(0, toasts.length - MAX_VISIBLE_TOASTS);
    return toasts.slice(start);
  }, [toasts]);

  if (visibleToasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      aria-relevant="additions removals"
      className="pointer-events-none fixed inset-x-0 top-4 z-[100] flex flex-col items-center gap-2 px-4 sm:inset-x-auto sm:right-6 sm:items-end sm:px-0"
    >
      {visibleToasts.map((toast, index) => {
        if (!toast) return null;

        /* Stable key: prefer id, fall back to index + content. */
        const key =
          toast.id !== undefined && toast.id !== null
            ? String(toast.id)
            : `toast-${index}-${toast.title || ""}-${toast.message || ""}`;

        return <ToastItem key={key} toast={toast} onDismiss={dismiss} />;
      })}
    </div>
  );
}