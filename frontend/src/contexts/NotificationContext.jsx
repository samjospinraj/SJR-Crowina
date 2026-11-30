"use strict";

/* =========================================================
   SJR CROWNIA
   NOTIFICATION CONTEXT

   FILE:
   src/contexts/NotificationContext.jsx

   RESPONSIBILITIES
   ---------------------------------------------------------
   • Owns TWO related but distinct concepts:

       1. `notifications` — the persistent notification
          center list (bell icon, /notifications page).
          Persisted to localStorage, has read/unread state.

       2. `toasts` — ephemeral pop-up messages that appear
          briefly and vanish. NOT persisted.

   • Exposes the raw `NotificationContext` so other
     components (e.g. ToastHost) can subscribe without
     throwing if they mount outside the provider.

   EXPORTS
   ---------------------------------------------------------
   default                       → NotificationProvider
   named NotificationProvider    → same provider
   named NotificationContext     → the raw React context
   named useNotifications        → strict hook (throws outside provider)
   named useNotificationContext  → lenient hook (returns null)
   named useNotification         → alias of useNotifications

   SHAPE CONSUMED BY ToastHost
   ---------------------------------------------------------
     {
       toasts: Array<{
         id: string,
         tone: "success" | "error" | "info" | "warning",
         title?: string,
         message?: string,
         duration?: number,   // ms; 0 = sticky
         sticky?: boolean,
       }>,
       dismiss: (id) => void,
     }

   TOAST vs NOTIFICATION
   ---------------------------------------------------------
     Toast        → ephemeral, unread-agnostic, auto-dismissed
     Notification → persistent, has read/unread state, listed

     addToast({ tone: "success", message: "Saved." })
     addNotification({ type: "order", title: "New order", message: "…" })
========================================================= */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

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
   CONSTANTS
========================================================= */

const NOTIFICATION_STORAGE_KEY = "sjr_crownia_notifications";

const MAX_STORED_NOTIFICATIONS = 100;
const MAX_ACTIVE_TOASTS = 8;
const DEFAULT_TOAST_DURATION_MS = 4500;
const ERROR_TOAST_DURATION_MS = 6500;

/* =========================================================
   SAFE LOCALSTORAGE
========================================================= */

function getSafeLocalStorage() {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    /* ignore — Safari private mode, sandboxed iframe */
  }
  return null;
}

/* =========================================================
   ID GENERATOR
========================================================= */

let idCounter = 0;

function nextId(prefix = "id") {
  try {
    const c = globalThis.crypto;
    if (c && typeof c.randomUUID === "function") {
      return `${prefix}-${c.randomUUID()}`;
    }
  } catch {
    /* ignore */
  }
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter}-${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

/* =========================================================
   DEFAULT SEED (DEV ONLY)
   ---------------------------------------------------------
   In production, the notification center starts empty.
   The seed exists so the UI has something to render during
   development. It is NOT written to localStorage until a
   reducer touches it.
========================================================= */

function buildDefaultNotifications() {
  return [
    {
      id: "seed-1",
      type: "order",
      title: "Order Confirmed",
      message: "Your order #SJR1001 has been confirmed successfully.",
      date: "20 Aug 2026",
      time: "10:30 AM",
      read: false,
    },
    {
      id: "seed-2",
      type: "payment",
      title: "Payment Successful",
      message: "Your payment of ₹850.00 was completed successfully.",
      date: "20 Aug 2026",
      time: "10:15 AM",
      read: false,
    },
    {
      id: "seed-3",
      type: "coins",
      title: "SJR Coins Earned",
      message: "You earned 50 SJR Coins from your recent activity.",
      date: "19 Aug 2026",
      time: "06:20 PM",
      read: true,
    },
    {
      id: "seed-4",
      type: "wallet",
      title: "Wallet Updated",
      message: "₹500.00 has been added to your wallet.",
      date: "19 Aug 2026",
      time: "02:45 PM",
      read: true,
    },
    {
      id: "seed-5",
      type: "gift-card",
      title: "Gift Card Applied",
      message: "Your SJR gift card has been successfully added.",
      date: "18 Aug 2026",
      time: "11:20 AM",
      read: false,
    },
    {
      id: "seed-6",
      type: "offer",
      title: "New Offer Available",
      message: "A special offer is waiting for you. Check it out now.",
      date: "18 Aug 2026",
      time: "09:00 AM",
      read: true,
    },
  ];
}

/* =========================================================
   PERSISTENCE
========================================================= */

function loadNotificationsFromStorage() {
  const ls = getSafeLocalStorage();
  if (!ls) return IS_DEV ? buildDefaultNotifications() : [];

  try {
    const raw = ls.getItem(NOTIFICATION_STORAGE_KEY);
    if (!raw) return IS_DEV ? buildDefaultNotifications() : [];

    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return IS_DEV ? buildDefaultNotifications() : [];
    }

    return parsed.filter(
      (n) => n && typeof n === "object" && n.id !== undefined
    );
  } catch (error) {
    if (IS_DEV) {
      // eslint-disable-next-line no-console
      console.warn(
        "[NotificationContext] Failed to load from storage:",
        error?.message || error
      );
    }
    return IS_DEV ? buildDefaultNotifications() : [];
  }
}

function saveNotificationsToStorage(notifications) {
  const ls = getSafeLocalStorage();
  if (!ls) return;

  try {
    ls.setItem(NOTIFICATION_STORAGE_KEY, JSON.stringify(notifications));
  } catch (error) {
    if (IS_DEV) {
      // eslint-disable-next-line no-console
      console.warn(
        "[NotificationContext] Failed to save to storage:",
        error?.message || error
      );
    }
  }
}

/* =========================================================
   CONTEXT
========================================================= */

export const NotificationContext = createContext(null);

if (IS_DEV) {
  NotificationContext.displayName = "NotificationContext";
}

/* =========================================================
   PROVIDER
========================================================= */

export function NotificationProvider({ children }) {
  const [notifications, setNotifications] = useState(
    loadNotificationsFromStorage
  );

  const [toasts, setToasts] = useState([]);

  /* Track ids so we never duplicate a toast. */
  const toastIdsRef = useRef(new Set());

  /* -------------------------------------------------------
     PERSISTENCE
  ------------------------------------------------------- */

  useEffect(() => {
    saveNotificationsToStorage(notifications);
  }, [notifications]);

  /* -------------------------------------------------------
     CROSS-TAB SYNC
  ------------------------------------------------------- */

  useEffect(() => {
    if (typeof window === "undefined") return undefined;

    const onStorage = (event) => {
      if (event?.key !== NOTIFICATION_STORAGE_KEY) return;

      if (event.newValue === null) {
        setNotifications([]);
        return;
      }

      try {
        const parsed = JSON.parse(event.newValue);
        if (Array.isArray(parsed)) {
          setNotifications(
            parsed.filter((n) => n && typeof n === "object")
          );
        }
      } catch {
        /* ignore */
      }
    };

    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  /* =======================================================
     NOTIFICATION CENTER — LIST OPERATIONS
  ======================================================= */

  const markAsRead = useCallback((id) => {
    setNotifications((previous) =>
      previous.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
  }, []);

  const markAsUnread = useCallback((id) => {
    setNotifications((previous) =>
      previous.map((n) => (n.id === id ? { ...n, read: false } : n))
    );
  }, []);

  const toggleRead = useCallback((id) => {
    setNotifications((previous) =>
      previous.map((n) =>
        n.id === id ? { ...n, read: !n.read } : n
      )
    );
  }, []);

  const markAllAsRead = useCallback(() => {
    setNotifications((previous) =>
      previous.map((n) => (n.read ? n : { ...n, read: true }))
    );
  }, []);

  const deleteNotification = useCallback((id) => {
    setNotifications((previous) => previous.filter((n) => n.id !== id));
  }, []);

  const clearAllNotifications = useCallback(() => {
    setNotifications([]);
  }, []);

  const addNotification = useCallback((input) => {
    const base =
      typeof input === "string"
        ? { message: input }
        : input && typeof input === "object"
        ? input
        : { message: String(input ?? "") };

    const now = new Date();

    const entry = {
      id: base.id ?? nextId("notif"),
      type: base.type || "general",
      title: base.title || "New Notification",
      message: base.message || "",
      date:
        base.date ||
        now.toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        }),
      time:
        base.time ||
        now.toLocaleTimeString("en-IN", {
          hour: "2-digit",
          minute: "2-digit",
        }),
      read: Boolean(base.read),
    };

    setNotifications((previous) => {
      const next = [entry, ...previous];
      return next.length > MAX_STORED_NOTIFICATIONS
        ? next.slice(0, MAX_STORED_NOTIFICATIONS)
        : next;
    });

    return entry.id;
  }, []);

  /* =======================================================
     TOASTS — EPHEMERAL OPERATIONS
  ======================================================= */

  const removeToast = useCallback((id) => {
    setToasts((current) => current.filter((t) => t.id !== id));
    toastIdsRef.current.delete(id);
  }, []);

  const clearToasts = useCallback(() => {
    setToasts([]);
    toastIdsRef.current.clear();
  }, []);

  const addToast = useCallback((input) => {
    const base =
      typeof input === "string"
        ? { message: input }
        : input && typeof input === "object"
        ? input
        : { message: String(input ?? "") };

    const tone = base.tone || base.type || "info";
    const id = base.id ?? nextId("toast");

    if (toastIdsRef.current.has(id)) {
      return id;
    }
    toastIdsRef.current.add(id);

    const defaultDuration =
      tone === "error" ? ERROR_TOAST_DURATION_MS : DEFAULT_TOAST_DURATION_MS;

    const toast = {
      id,
      tone,
      title: base.title || null,
      message: base.message || null,
      description: base.description || null,
      duration:
        typeof base.duration === "number"
          ? base.duration
          : base.sticky
          ? 0
          : defaultDuration,
      sticky: Boolean(base.sticky),
    };

    setToasts((current) => {
      const next = [...current, toast];
      if (next.length > MAX_ACTIVE_TOASTS) {
        const dropped = next.shift();
        if (dropped) toastIdsRef.current.delete(dropped.id);
      }
      return next;
    });

    return id;
  }, []);

  /* Convenience wrappers */
  const notify = useCallback((input) => addToast(input), [addToast]);

  const toastSuccess = useCallback(
    (message, options = {}) =>
      addToast({ ...options, tone: "success", message }),
    [addToast]
  );

  const toastError = useCallback(
    (message, options = {}) =>
      addToast({
        ...options,
        tone: "error",
        message,
        duration: options.duration ?? ERROR_TOAST_DURATION_MS,
      }),
    [addToast]
  );

  const toastInfo = useCallback(
    (message, options = {}) =>
      addToast({ ...options, tone: "info", message }),
    [addToast]
  );

  const toastWarning = useCallback(
    (message, options = {}) =>
      addToast({ ...options, tone: "warning", message }),
    [addToast]
  );

  const dismiss = removeToast; // alias for ToastHost

  /* =======================================================
     DERIVED
  ======================================================= */

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const hasUnread = unreadCount > 0;

  /* =======================================================
     CONTEXT VALUE
  ======================================================= */

  const value = useMemo(
    () => ({
      /* Persistent notification center */
      notifications,
      unreadCount,
      hasUnread,
      markAsRead,
      markAsUnread,
      toggleRead,
      markAllAsRead,
      deleteNotification,
      clearAllNotifications,
      addNotification,

      /* Ephemeral toasts (consumed by ToastHost) */
      toasts,
      addToast,
      removeToast,
      clearToasts,
      dismiss,
      notify,
      success: toastSuccess,
      error: toastError,
      info: toastInfo,
      warning: toastWarning,
    }),
    [
      notifications,
      unreadCount,
      hasUnread,
      markAsRead,
      markAsUnread,
      toggleRead,
      markAllAsRead,
      deleteNotification,
      clearAllNotifications,
      addNotification,
      toasts,
      addToast,
      removeToast,
      clearToasts,
      dismiss,
      notify,
      toastSuccess,
      toastError,
      toastInfo,
      toastWarning,
    ]
  );

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
}

NotificationProvider.displayName = "NotificationProvider";

/* =========================================================
   HOOKS
========================================================= */

/**
 * Strict hook — throws when used outside <NotificationProvider>.
 * Use inside components that genuinely need the context.
 */
export function useNotifications() {
  const context = useContext(NotificationContext);

  if (!context) {
    throw new Error(
      "useNotifications must be used inside <NotificationProvider>."
    );
  }

  return context;
}

/**
 * Lenient hook — returns null when used outside the provider.
 * Used by components like ToastHost that must degrade
 * gracefully (tests, storybook, isolated previews).
 */
export function useNotificationContext() {
  return useContext(NotificationContext);
}

/* Alias kept for backward compatibility. */
export const useNotification = useNotifications;

/* =========================================================
   DEFAULT EXPORT
========================================================= */

export default NotificationProvider;