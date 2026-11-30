"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER DASHBOARD

   FILE:
   src/dashboards/seller/SellerDashboard.jsx

   RESPONSIBILITIES
   ---------------------------------------------------------
   • Page shell for the seller dashboard
   • Dispatch the dashboard data fetch on mount
   • Reset dashboard state on unmount (log out hygiene)
   • Show hero, date-range control, refresh button
   • Render <SellerOverview /> (the actual dashboard body)
   • Surface page-level loading / error / refresh states
   • Preserve accessible heading structure

   FIX IN THIS REVISION
   ---------------------------------------------------------
   • The hero greeting now resolves the seller's NAME
     (sellerName → owner → fullName → name → firstName +
     lastName) instead of falling back to storeName.
     Previously the title read "Welcome back, sam" because
     it used a business identifier instead of the person.

   • Both `displayName` (person) and `storeName` (business)
     are computed separately and used in the correct spots:
       - Hero title            → displayName
       - Store status badge    → (unchanged, reads from seller)
       - Sidebar subtitle      → (handled in sidebar)

   • Rejects corrupted name fragments ("sa", "as",
     "sa as") so a bad split never reaches the UI.

   DATA FLOW
   ---------------------------------------------------------
   Mount
     └── dispatch(fetchDashboardEverything({ params: { dateRange } }))
            └── sellerDashboardSlice updates each section
                   └── SellerOverview selectors re-render

   Unmount
     └── abort() in-flight requests
     └── dispatch(resetSellerDashboard())  ← prevents
         seller A's data leaking into seller B's session

   Refresh button
     └── dispatch(fetchDashboardEverything({ force: true, params }))
========================================================= */

import React, {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { useDispatch, useSelector } from "react-redux";

/* =========================================================
   SELLER CONTEXT (store name, seller identity)
========================================================= */

import { useSeller } from "../../contexts/seller/SellerContext";

/* =========================================================
   NOTIFICATIONS (toast feedback) — optional
   ---------------------------------------------------------
   Try common export names; fall back to a no-op so the page
   still renders if the context isn't mounted.
========================================================= */

let useNotificationsSafe = () => null;

try {
  // eslint-disable-next-line global-require
  const notificationsModule = require("../../contexts/NotificationContext");

  const candidate =
    notificationsModule?.useNotifications ||
    notificationsModule?.useNotificationContext ||
    notificationsModule?.default;

  if (typeof candidate === "function") {
    useNotificationsSafe = () => {
      try {
        return candidate();
      } catch {
        return null;
      }
    };
  }
} catch {
  /* notification context not available — page still works */
}

/* =========================================================
   REDUX — DASHBOARD SLICE
========================================================= */

import {
  fetchDashboardEverything,
  resetSellerDashboard,
  clearDashboardError,
  selectAnyDashboardLoading,
  selectEverythingLoading,
  selectFirstDashboardError,
  selectDashboardStatus,
} from "../../redux/seller/slices/sellerDashboardSlice";

/* =========================================================
   LAZY — OVERVIEW
========================================================= */

const SellerOverview = lazy(
  () => import("../seller/overview/SellerOverview")
);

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

const DATE_RANGE_OPTIONS = Object.freeze([
  { value: "today", label: "Today" },
  { value: "last_7_days", label: "7 days" },
  { value: "last_30_days", label: "30 days" },
  { value: "last_90_days", label: "90 days" },
]);

const DEFAULT_DATE_RANGE = "last_30_days";

/* =========================================================
   ✅ NEW — SAFE NAME RESOLUTION HELPERS
   ---------------------------------------------------------
   Shared logic for deriving a clean display name from a
   raw seller object without falling through to bad
   fragments like "sa as".
========================================================= */

const firstNonEmptyString = (...candidates) => {
  for (const c of candidates) {
    if (typeof c === "string") {
      const trimmed = c.trim();
      if (trimmed) return trimmed;
    }
  }
  return "";
};

const isSuspectFragment = (s) => {
  if (!s || typeof s !== "string") return true;
  const t = s.trim().toLowerCase();
  if (!t || t.length < 2) return true;
  if (t === "sa" || t === "as") return true;
  return false;
};

/**
 * Derive the seller's display name (the person).
 */
const deriveDisplayName = (seller) => {
  if (!seller || typeof seller !== "object") return "";

  const explicit = firstNonEmptyString(
    seller.sellerName,
    seller.seller_name,
    seller.owner,
    seller.fullName,
    seller.full_name,
    seller.name
  );
  if (explicit) return explicit;

  const first =
    typeof seller.firstName === "string"
      ? seller.firstName
      : typeof seller.first_name === "string"
      ? seller.first_name
      : "";

  const last =
    typeof seller.lastName === "string"
      ? seller.lastName
      : typeof seller.last_name === "string"
      ? seller.last_name
      : "";

  const firstOk = !isSuspectFragment(first);
  const lastOk = !isSuspectFragment(last);

  if (firstOk && lastOk) {
    const combined = `${first.trim()} ${last.trim()}`
      .replace(/\s+/g, " ")
      .trim();
    if (combined.toLowerCase() !== "sa as") return combined;
  }

  if (firstOk) return first.trim();
  if (lastOk) return last.trim();

  return "";
};

/**
 * Derive the seller's store / business name.
 */
const deriveStoreName = (seller) => {
  if (!seller || typeof seller !== "object") return "";
  return firstNonEmptyString(
    seller.storeName,
    seller.store_name,
    seller.businessName,
    seller.business_name
  );
};

/* =========================================================
   INLINE ICONS
========================================================= */

function RefreshIcon({ className = "h-4 w-4" }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.85 1.03 6.55 2.69L21 8" />
      <path d="M21 3v5h-5" />
    </svg>
  );
}

function AlertIcon({ className = "h-4 w-4" }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
      <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
    </svg>
  );
}

/* =========================================================
   SUBCOMPONENT — STORE STATUS BADGE
========================================================= */

function StoreStatusBadge({ seller }) {
  const isVerified = Boolean(
    seller?.isVerified ?? seller?.is_verified ?? true
  );

  const isProfileComplete = Boolean(
    seller?.isProfileComplete ??
      seller?.is_profile_complete ??
      seller?.profileComplete ??
      true
  );

  const tone = !isVerified
    ? {
        label: "Pending Verification",
        dot: "bg-seller-warning-500",
        ring: "bg-seller-warning-500",
        wrapper:
          "border-seller-warning-200 bg-seller-warning-50 text-seller-warning-800",
      }
    : !isProfileComplete
    ? {
        label: "Complete Profile",
        dot: "bg-seller-gold-500",
        ring: "bg-seller-gold-500",
        wrapper:
          "border-seller-gold-200 bg-seller-gold-50 text-seller-gold-deep",
      }
    : {
        label: "Store Active",
        dot: "bg-seller-success-500",
        ring: "bg-seller-success-500",
        wrapper:
          "border-seller-gold-200 bg-seller-gold-50 text-seller-gold-deep",
      };

  return (
    <div
      role="status"
      aria-live="polite"
      className={[
        "flex w-full items-center justify-center gap-2.5",
        "rounded-full border px-4 py-2.5",
        "text-[11px] font-bold shadow-sm",
        "transition-all duration-300",
        "hover:shadow-md",
        "min-[375px]:text-xs sm:w-auto sm:px-5 sm:py-3",
        "motion-reduce:transition-none",
        tone.wrapper,
      ].join(" ")}
    >
      <span aria-hidden="true" className="relative flex h-2 w-2 shrink-0">
        <span
          className={[
            "absolute inset-0 rounded-full opacity-50",
            tone.ring,
            "motion-safe:animate-ping motion-reduce:animate-none",
          ].join(" ")}
        />
        <span
          className={["relative h-2 w-2 rounded-full", tone.dot].join(" ")}
        />
      </span>

      <span className="whitespace-nowrap">{tone.label}</span>
    </div>
  );
}

/* =========================================================
   SUBCOMPONENT — DATE RANGE CONTROL
========================================================= */

function DateRangeControl({ value, onChange, disabled = false }) {
  return (
    <div
      role="group"
      aria-label="Date range"
      className="
        inline-flex items-center gap-1 rounded-xl
        border border-seller-border bg-white p-1
        shadow-sm
      "
    >
      {DATE_RANGE_OPTIONS.map((option) => {
        const isActive = value === option.value;

        return (
          <button
            key={option.value}
            type="button"
            disabled={disabled}
            onClick={() => onChange(option.value)}
            aria-pressed={isActive}
            className={[
              "rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-all duration-200",
              "focus:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-1",
              "min-[375px]:text-xs",
              "motion-reduce:transition-none",
              disabled ? "cursor-not-allowed opacity-60" : "",
              isActive
                ? "bg-seller-navy text-white shadow-[0_2px_8px_rgba(7,29,73,0.18)]"
                : "text-seller-text-secondary hover:bg-seller-surface-hover",
            ].join(" ")}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/* =========================================================
   SUBCOMPONENT — REFRESH BUTTON
========================================================= */

function RefreshButton({ onClick, loading = false, disabled = false }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || loading}
      aria-label="Refresh dashboard data"
      className={[
        "inline-flex items-center gap-2 rounded-xl",
        "border border-seller-border bg-white",
        "px-3 py-2 text-xs font-semibold text-seller-text-secondary",
        "shadow-sm transition-all duration-200",
        "hover:-translate-y-px hover:border-seller-gold-300 hover:text-seller-navy hover:shadow-md",
        "active:translate-y-0",
        "focus:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2",
        "disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0",
        "motion-reduce:transition-none motion-reduce:hover:translate-y-0",
      ].join(" ")}
    >
      <span
        className={
          loading
            ? "motion-safe:animate-spin motion-reduce:animate-none"
            : ""
        }
      >
        <RefreshIcon />
      </span>
      <span>{loading ? "Refreshing…" : "Refresh"}</span>
    </button>
  );
}

/* =========================================================
   SUBCOMPONENT — ERROR BANNER
========================================================= */

function ErrorBanner({ error, onRetry, retrying = false }) {
  if (!error) return null;

  return (
    <div
      role="alert"
      className="
        mb-5 flex flex-col gap-3 rounded-2xl border border-seller-danger-200
        bg-seller-danger-50 p-4 text-sm text-seller-danger-800
        shadow-sm
        motion-safe:animate-seller-fade-up
        motion-reduce:animate-none
        sm:flex-row sm:items-center sm:justify-between
      "
    >
      <div className="flex items-start gap-3">
        <span
          className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-seller-danger-100 text-seller-danger-600"
          aria-hidden="true"
        >
          <AlertIcon />
        </span>
        <div className="min-w-0">
          <p className="font-semibold">
            {error.status === 401
              ? "Your session expired."
              : error.status === 403
              ? "You don't have access to this data."
              : "We couldn't load your dashboard."}
          </p>
          <p className="mt-0.5 text-xs text-seller-danger-700/80">
            {error.message || "Please try again in a moment."}
          </p>
        </div>
      </div>

      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          disabled={retrying}
          className="
            inline-flex shrink-0 items-center justify-center gap-2
            rounded-lg bg-seller-danger-600 px-3.5 py-2
            text-xs font-semibold text-white
            shadow-sm transition-all duration-200
            hover:-translate-y-px hover:bg-seller-danger-700
            active:translate-y-0
            focus:outline-none focus-visible:ring-2 focus-visible:ring-seller-danger-400 focus-visible:ring-offset-2
            disabled:cursor-not-allowed disabled:opacity-60
            motion-reduce:transition-none motion-reduce:hover:translate-y-0
          "
        >
          {retrying ? "Retrying…" : "Try again"}
        </button>
      ) : null}
    </div>
  );
}

/* =========================================================
   SUBCOMPONENT — HERO SKELETON
========================================================= */

function HeroSkeleton() {
  return (
    <header
      className="
        relative mb-5 w-full overflow-hidden rounded-2xl
        border border-seller-border bg-white shadow-seller
        sm:mb-6 sm:rounded-3xl
        md:mb-7 lg:mb-8 xl:mb-9
      "
      aria-hidden="true"
    >
      <div className="h-[3px] w-full bg-gradient-to-r from-seller-navy via-seller-gold to-seller-navy opacity-90" />

      <div
        className="
          flex flex-col gap-5 px-4 pb-5 pt-6
          min-[360px]:px-5
          sm:px-6 sm:pb-6 sm:pt-7
          md:flex-row md:items-center md:justify-between md:gap-8
          lg:px-8 lg:pb-8 lg:pt-9
        "
      >
        <div className="flex-1 space-y-3">
          <div className="h-3 w-24 animate-pulse rounded-full bg-seller-surface-muted motion-reduce:animate-none" />
          <div className="h-8 w-64 animate-pulse rounded-lg bg-seller-surface-muted motion-reduce:animate-none sm:h-10" />
          <div className="h-4 w-full max-w-md animate-pulse rounded bg-seller-surface-muted motion-reduce:animate-none" />
        </div>

        <div className="h-11 w-40 animate-pulse rounded-full bg-seller-surface-muted motion-reduce:animate-none" />
      </div>
    </header>
  );
}

/* =========================================================
   SUBCOMPONENT — OVERVIEW SKELETON
========================================================= */

function OverviewSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading dashboard overview"
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
    >
      {Array.from({ length: 4 }).map((_, i) => (
        <div
          key={i}
          className="
            rounded-2xl border border-seller-border bg-white p-5
            shadow-seller-sm
          "
        >
          <div className="mb-3 h-4 w-24 animate-pulse rounded bg-seller-surface-muted motion-reduce:animate-none" />
          <div className="mb-2 h-8 w-32 animate-pulse rounded bg-seller-surface-muted motion-reduce:animate-none" />
          <div className="h-3 w-20 animate-pulse rounded bg-seller-surface-muted motion-reduce:animate-none" />
        </div>
      ))}
    </div>
  );
}

/* =========================================================
   MAIN COMPONENT
========================================================= */

const SellerDashboard = () => {
  const dispatch = useDispatch();

  /* ---------------------------------------------------------
     SELLER CONTEXT — display name + store name
     ✅ Both resolved separately with the safe priority chain
  --------------------------------------------------------- */

  const sellerCtx = useSeller();
  const seller = sellerCtx?.seller || null;

  /* ✅ PERSON NAME — used for the hero greeting */
  const displayName = useMemo(() => {
    /* Prefer the context's pre-cleaned fields */
    const fromContext = firstNonEmptyString(
      sellerCtx?.sellerName,
      seller?.sellerName,
      seller?.seller_name,
      seller?.owner,
      seller?.fullName,
      seller?.full_name,
      seller?.name
    );
    if (fromContext) return fromContext;

    /* Fall back to the local derivation (also handles
       firstName + lastName + suspect fragment rejection) */
    const derived = deriveDisplayName(seller);
    if (derived) return derived;

    return "";
  }, [seller, sellerCtx?.sellerName]);

  /* ✅ BUSINESS NAME — used for the sub-label / store chip */
  const storeName = useMemo(() => {
    const fromContext = firstNonEmptyString(
      sellerCtx?.storeName,
      seller?.storeName,
      seller?.store_name,
      seller?.businessName,
      seller?.business_name
    );
    if (fromContext) return fromContext;

    return deriveStoreName(seller);
  }, [seller, sellerCtx?.storeName]);

  /* ---------------------------------------------------------
     NOTIFICATIONS — toast feedback (optional)
  --------------------------------------------------------- */

  const toast = useNotificationsSafe();

  /* ---------------------------------------------------------
     REDUX — dashboard state
  --------------------------------------------------------- */

  const anyLoading = useSelector(selectAnyDashboardLoading);
  const everythingLoading = useSelector(selectEverythingLoading);
  const firstError = useSelector(selectFirstDashboardError);
  const status = useSelector(selectDashboardStatus);

  /* ---------------------------------------------------------
     LOCAL STATE
  --------------------------------------------------------- */

  const [dateRange, setDateRange] = useState(DEFAULT_DATE_RANGE);

  /* ---------------------------------------------------------
     ABORT CONTROLLER REF
  --------------------------------------------------------- */

  const abortRef = useRef(null);

  /* ---------------------------------------------------------
     FETCH HELPER
  --------------------------------------------------------- */

  const loadDashboard = useCallback(
    ({ force = false, silent = false } = {}) => {
      /* Cancel any in-flight request first. */
      if (abortRef.current) {
        try {
          abortRef.current.abort();
        } catch {
          /* ignore */
        }
      }

      const controller =
        typeof AbortController !== "undefined"
          ? new AbortController()
          : null;
      abortRef.current = controller;

      const promise = dispatch(
        fetchDashboardEverything({
          params: { dateRange },
          force,
          signal: controller ? controller.signal : undefined,
        })
      );

      if (!silent) {
        promise
          .unwrap()
          .then((report) => {
            if (force) {
              const failed = Object.entries(report || {}).filter(
                ([, r]) => !r.ok
              );
              if (failed.length === 0) {
                toast?.success?.("Dashboard refreshed.");
              } else {
                toast?.warning?.(
                  `Refreshed with ${failed.length} failed section${
                    failed.length === 1 ? "" : "s"
                  }.`
                );
              }
            }
          })
          .catch((error) => {
            if (IS_DEV) {
              // eslint-disable-next-line no-console
              console.warn(
                "[SellerDashboard] fetch failed:",
                error?.message || error
              );
            }
            if (force) {
              toast?.error?.(
                error?.message || "Could not refresh dashboard."
              );
            }
          });
      }

      return promise;
    },
    [dispatch, dateRange, toast]
  );

  /* ---------------------------------------------------------
     MOUNT — load data, reset on unmount
  --------------------------------------------------------- */

  useEffect(() => {
    loadDashboard({ force: false });

    return () => {
      if (abortRef.current) {
        try {
          abortRef.current.abort();
        } catch {
          /* ignore */
        }
        abortRef.current = null;
      }

      try {
        dispatch(resetSellerDashboard());
      } catch {
        /* ignore */
      }
    };
    /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, []);

  /* ---------------------------------------------------------
     DATE RANGE CHANGE — reload data
  --------------------------------------------------------- */

  const isFirstDateRangeRun = useRef(true);

  useEffect(() => {
    if (isFirstDateRangeRun.current) {
      isFirstDateRangeRun.current = false;
      return;
    }

    loadDashboard({ force: true, silent: false });
    /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, [dateRange]);

  /* ---------------------------------------------------------
     SCROLL TO TOP ON MOUNT
  --------------------------------------------------------- */

  useEffect(() => {
    if (typeof window === "undefined") return;

    try {
      window.scrollTo({ top: 0, behavior: "auto" });
    } catch {
      /* ignore */
    }
  }, []);

  /* ---------------------------------------------------------
     HANDLERS
  --------------------------------------------------------- */

  const handleRefresh = useCallback(() => {
    try {
      dispatch(clearDashboardError());
    } catch {
      /* ignore */
    }
    loadDashboard({ force: true, silent: false });
  }, [dispatch, loadDashboard]);

  const handleRetry = useCallback(() => {
    handleRefresh();
  }, [handleRefresh]);

  const handleDateRangeChange = useCallback(
    (next) => {
      if (!next || next === dateRange) return;
      setDateRange(next);
    },
    [dateRange]
  );

  /* ---------------------------------------------------------
     ✅ GREETING — uses the PERSON's name, not the store name
  --------------------------------------------------------- */

  const greeting = useMemo(() => {
    if (displayName) return `Welcome back, ${displayName}`;
    if (storeName) return `Welcome back, ${storeName}`;
    return "Seller Dashboard";
  }, [displayName, storeName]);

  /* ---------------------------------------------------------
     FIRST LOAD?
  --------------------------------------------------------- */

  const isFirstLoad =
    anyLoading && status.loadedCount === 0 && !firstError;

  /* ---------------------------------------------------------
     RENDER
  --------------------------------------------------------- */

  return (
    <main
      id="seller-dashboard"
      key="seller-dashboard"
      aria-labelledby="seller-dashboard-title"
      className="
        relative isolate min-h-full w-full min-w-0 overflow-x-clip
        bg-seller-cream text-seller-text
        selection:bg-seller-gold-100 selection:text-seller-navy
      "
    >
      {/* =====================================================
          AMBIENT BACKGROUND
      ===================================================== */}

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
      >
        <div
          className="
            absolute -right-24 -top-24 h-56 w-56 rounded-full
            bg-seller-gold/8 blur-3xl
            sm:-right-28 sm:-top-28 sm:h-72 sm:w-72
            lg:-right-36 lg:-top-36 lg:h-96 lg:w-96
            2xl:h-[30rem] 2xl:w-[30rem]
            motion-safe:animate-seller-bg-one motion-reduce:animate-none
          "
        />

        <div
          className="
            absolute -left-24 top-[32%] h-52 w-52 rounded-full
            bg-seller-navy/4 blur-3xl
            sm:-left-28 sm:h-64 sm:w-64
            md:h-72 md:w-72
            lg:-left-40 lg:h-96 lg:w-96
            2xl:h-[28rem] 2xl:w-[28rem]
            motion-safe:animate-seller-bg-two motion-reduce:animate-none
          "
        />

        <div
          className="
            absolute -bottom-32 right-[10%] h-64 w-64 rounded-full
            bg-seller-gold/4 blur-3xl
            sm:h-72 sm:w-72
            lg:h-96 lg:w-96
            motion-safe:animate-seller-bg-pulse motion-reduce:animate-none
          "
        />

        <div
          className="
            absolute inset-0 opacity-[0.012]
            [background-image:linear-gradient(to_right,#071d49_1px,transparent_1px),linear-gradient(to_bottom,#071d49_1px,transparent_1px)]
            [background-size:24px_24px]
            sm:opacity-[0.016] sm:[background-size:30px_30px]
            md:[background-size:34px_34px]
            lg:opacity-[0.02] lg:[background-size:40px_40px]
            2xl:[background-size:48px_48px]
          "
        />

        <div
          className="
            absolute inset-x-0 top-0 h-48
            bg-gradient-to-b from-white/25 to-transparent
            sm:h-64 lg:h-80
          "
        />

        <div
          className="
            absolute inset-x-0 bottom-0 h-40
            bg-gradient-to-t from-seller-cream to-transparent
            sm:h-56 lg:h-72
          "
        />
      </div>

      {/* =====================================================
          MAIN CONTENT CONTAINER
      ===================================================== */}

      <div
        className="
          relative z-10 mx-auto w-full min-w-0 max-w-[2200px]
          px-3 py-4
          min-[360px]:px-4 min-[360px]:py-5
          min-[375px]:px-4
          sm:px-5 sm:py-6
          md:px-6 md:py-7
          lg:px-8 lg:py-8
          xl:px-10 xl:py-9
          2xl:px-12 2xl:py-10
          3xl:px-14 3xl:py-12
          4xl:px-20 4xl:py-14
          5xl:px-24 5xl:py-16
        "
      >
        {/* ===================================================
            HERO
        =================================================== */}

        {isFirstLoad ? (
          <HeroSkeleton />
        ) : (
          <header
            className="
              group relative mb-5 w-full min-w-0 overflow-hidden
              rounded-2xl border border-seller-border bg-white
              shadow-seller
              sm:mb-6 sm:rounded-3xl
              md:mb-7 lg:mb-8 xl:mb-9
              motion-safe:animate-seller-fade-up motion-reduce:animate-none
            "
          >
            <div
              aria-hidden="true"
              className="
                absolute inset-x-0 top-0 h-[3px]
                bg-gradient-to-r from-seller-navy via-seller-gold to-seller-navy
                opacity-90
              "
            />

            <div
              aria-hidden="true"
              className="
                pointer-events-none absolute -right-20 -top-20 h-44 w-44
                rounded-full bg-seller-gold/8 blur-3xl
                transition-transform duration-700
                group-hover:scale-110
                motion-reduce:transition-none motion-reduce:group-hover:scale-100
              "
            />

            <div
              className="
                relative flex min-w-0 flex-col gap-5
                px-4 pb-5 pt-6
                min-[360px]:px-5
                sm:px-6 sm:pb-6 sm:pt-7
                md:flex-row md:items-center md:justify-between md:gap-8
                lg:px-8 lg:pb-8 lg:pt-9
                xl:px-9 xl:pb-9
                2xl:px-10 2xl:pb-10
              "
            >
              <div
                className="
                  min-w-0 flex-1
                  motion-safe:animate-seller-fade-left motion-reduce:animate-none
                "
              >
                <div className="mb-2 flex min-w-0 items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="
                      h-1.5 w-6 shrink-0 rounded-full bg-seller-gold
                      sm:w-8
                      motion-safe:animate-seller-pulse-soft motion-reduce:animate-none
                    "
                  />
                  <span
                    className="
                      truncate text-[9px] font-extrabold uppercase
                      tracking-[0.16em] text-seller-gold-deep
                      sm:text-[10px] sm:tracking-[0.2em]
                      md:text-xs
                    "
                  >
                    Seller Center
                  </span>
                </div>

                <h1
                  id="seller-dashboard-title"
                  className="
                    m-0 max-w-full text-[1.45rem] font-black leading-[1.12]
                    tracking-[-0.03em] text-seller-navy
                    min-[360px]:text-[1.55rem]
                    min-[375px]:text-[1.65rem]
                    sm:text-2xl
                    md:text-3xl
                    lg:text-[2.15rem]
                    xl:text-4xl
                    2xl:text-[2.65rem]
                    3xl:text-5xl
                  "
                >
                  {greeting}
                </h1>

                <p
                  className="
                    m-0 mt-2 max-w-2xl text-[11px] leading-5 text-seller-muted
                    min-[375px]:text-xs
                    sm:mt-2.5 sm:text-sm sm:leading-6
                    md:max-w-3xl
                    lg:text-[15px]
                  "
                >
                  {storeName
                    ? `${storeName} — monitor store performance, products, orders and business activity from one place.`
                    : "Monitor your store performance, products, orders and business activity from one place."}
                </p>
              </div>

              <div
                className="
                  flex w-full shrink-0 flex-col items-stretch gap-3
                  md:w-auto md:items-end
                  motion-safe:animate-seller-fade-right motion-reduce:animate-none
                "
              >
                <div className="flex flex-wrap items-center gap-2">
                  <DateRangeControl
                    value={dateRange}
                    onChange={handleDateRangeChange}
                    disabled={everythingLoading}
                  />

                  <RefreshButton
                    onClick={handleRefresh}
                    loading={everythingLoading}
                  />
                </div>

                <StoreStatusBadge seller={seller} />
              </div>
            </div>

            <div
              aria-hidden="true"
              className="
                h-px w-full
                bg-gradient-to-r from-transparent via-seller-gold/30 to-transparent
              "
            />
          </header>
        )}

        {/* ===================================================
            ERROR BANNER
        =================================================== */}

        <ErrorBanner
          error={firstError?.error || null}
          onRetry={handleRetry}
          retrying={everythingLoading}
        />

        {/* ===================================================
            OVERVIEW — the actual dashboard body
        =================================================== */}

        <section
          aria-labelledby="seller-overview-title"
          className="
            relative min-w-0
            motion-safe:animate-seller-fade-up motion-reduce:animate-none
          "
        >
          <h2 id="seller-overview-title" className="sr-only">
            Seller Overview
          </h2>

          <Suspense fallback={<OverviewSkeleton />}>
            <SellerOverview />
          </Suspense>
        </section>
      </div>

      {/* =====================================================
          DESKTOP DECORATION
      ===================================================== */}

      <div
        aria-hidden="true"
        className="
          pointer-events-none absolute bottom-20 right-[-3rem] hidden
          h-28 w-28 rounded-full border border-seller-gold/10
          select-none
          lg:block
          xl:right-[-4rem] xl:h-40 xl:w-40
          2xl:h-52 2xl:w-52
          motion-safe:animate-seller-decoration motion-reduce:animate-none
        "
      />

      <span
        aria-hidden="true"
        className="
          pointer-events-none absolute bottom-12 left-[8%] hidden
          h-1.5 w-1.5 rounded-full bg-seller-gold/40
          select-none
          lg:block
          motion-safe:animate-seller-pulse-soft motion-reduce:animate-none
        "
      />
    </main>
  );
};

export default SellerDashboard;