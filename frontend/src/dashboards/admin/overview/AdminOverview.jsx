"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN OVERVIEW

   FILE:
   src/dashboards/admin/overview/AdminOverview.jsx

   BACKEND CONTRACT (adminDashboardController.summary)
   ---------------------------------------------------------
   data: {
     sellers:  { total, pending, approved, rejected, suspended },
     products: { total, pending, approved, rejected, featured  },
     orders:   { total, today,   pending, completed            },
     revenue:  { total, today,   currency                      },
     is_placeholder: boolean,
     generated_at:   ISO-8601
   }

   data: (audit-logs)
   ---------------------------------------------------------
   { items: [...], total, page, limit }

   The slice normalizes list responses to `{ items, meta }`,
   so `selectAuditLogsMeta` returns `{ total, page, limit }`.
========================================================= */

import React, { useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";

import {
  selectDashboardSummary,
  selectSummaryStatus,
  selectAuditLogs,
  selectAuditLogsMeta,
  selectAuditLogsStatus,
} from "../../../redux/admin/slices/adminDashboardSlice";

/* =========================================================
   SAFE HELPERS
========================================================= */

const safeNum = (value, fallback = 0) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

const safeStr = (value, fallback = "") => {
  if (value === null || value === undefined) return fallback;
  const s = String(value).trim();
  return s || fallback;
};

const formatINR = (value) => {
  const n = safeNum(value, 0);
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(n);
  } catch {
    return `₹${n.toLocaleString("en-IN")}`;
  }
};

const formatCompactINR = (value) => {
  const n = safeNum(value, 0);
  if (n >= 10000000) return `₹${(n / 10000000).toFixed(2)} Cr`;
  if (n >= 100000) return `₹${(n / 100000).toFixed(2)} L`;
  if (n >= 1000) return `₹${(n / 1000).toFixed(1)}K`;
  return formatINR(n);
};

const formatRelativeTime = (value) => {
  if (!value) return "just now";
  const t = new Date(value).getTime();
  if (!Number.isFinite(t)) return "recently";
  const diffMin = Math.max(1, Math.round((Date.now() - t) / 60000));
  if (diffMin < 60) return `${diffMin} min`;
  const hr = Math.round(diffMin / 60);
  if (hr < 24) return `${hr} hour${hr === 1 ? "" : "s"}`;
  const days = Math.round(hr / 24);
  return `${days} day${days === 1 ? "" : "s"}`;
};

/* =========================================================
   STATUS CONFIG
========================================================= */

const getStatusConfig = (status) => {
  const s = String(status || "").toLowerCase();
  if (s.includes("deliver"))
    return {
      icon: "bi-check-circle-fill",
      className: "border-emerald-200 bg-emerald-50 text-emerald-700",
    };
  if (s.includes("process"))
    return {
      icon: "bi-arrow-repeat",
      className:
        "border-seller-gold/30 bg-seller-gold/10 text-seller-gold-deep",
    };
  if (s.includes("ship"))
    return {
      icon: "bi-truck",
      className: "border-seller-navy/10 bg-seller-navy/5 text-seller-navy",
    };
  if (s.includes("pend"))
    return {
      icon: "bi-clock-fill",
      className: "border-amber-200 bg-amber-50 text-amber-700",
    };
  if (s.includes("cancel") || s.includes("refund"))
    return {
      icon: "bi-x-circle-fill",
      className: "border-rose-200 bg-rose-50 text-rose-600",
    };
  return {
    icon: "bi-circle",
    className: "border-seller-border bg-seller-cream text-seller-muted",
  };
};

/* =========================================================
   CARD CLASS
========================================================= */

const cardClass = [
  "relative",
  "min-w-0",
  "overflow-hidden",
  "rounded-2xl",
  "border",
  "border-seller-border",
  "bg-white",
  "shadow-seller",
  "transition-all",
  "duration-300",
  "motion-reduce:transition-none",
].join(" ");

/* =========================================================
   ADMIN OVERVIEW
========================================================= */

const AdminOverview = () => {
  const navigate = useNavigate();

  /* ---------- redux selectors ---------- */

  const summary = useSelector(selectDashboardSummary) || {};
  const summaryStatus = useSelector(selectSummaryStatus);

  const auditLogs = useSelector(selectAuditLogs) || [];
  const auditLogsMeta = useSelector(selectAuditLogsMeta) || {};
  const auditLogsStatus = useSelector(selectAuditLogsStatus);

  /* ---------- derived counters ---------- */

  const sellers = summary.sellers || {};
  const products = summary.products || {};
  const orders = summary.orders || {};
  const revenue = summary.revenue || {};

  const totalRevenue = safeNum(revenue.total, 0);
  const totalOrders = safeNum(orders.total, 0);
  const activeSellers = safeNum(sellers.approved, 0);
  const pendingApprovals =
    safeNum(sellers.pending, 0) + safeNum(products.pending, 0);

  const isPlaceholder = summary.is_placeholder === true;

  /* =======================================================
     STAT CARDS
  ======================================================= */

  const stats = useMemo(
    () => [
      {
        title: "Total Revenue",
        value: formatCompactINR(totalRevenue),
        change: "+0%",
        icon: "bi-currency-rupee",
        description: "this period",
        route: "/admin/payments",
        iconStyle: "bg-seller-gold/10 text-seller-gold-deep",
      },
      {
        title: "Total Orders",
        value: String(totalOrders),
        change: "+0%",
        icon: "bi-bag-check",
        description: "this period",
        route: "/admin/orders",
        iconStyle: "bg-seller-navy/5 text-seller-navy",
      },
      {
        title: "Active Sellers",
        value: String(activeSellers),
        change: "+0%",
        icon: "bi-shop",
        description: "on the platform",
        route: "/admin/sellers",
        iconStyle: "bg-seller-gold/10 text-seller-gold-deep",
      },
      {
        title: "Pending Approvals",
        value: String(pendingApprovals),
        change: pendingApprovals > 0 ? "action" : "clear",
        icon: "bi-clipboard-check",
        description: "awaiting review",
        route: "/admin/sellers",
        iconStyle:
          pendingApprovals > 0
            ? "bg-amber-100 text-amber-700"
            : "bg-emerald-100 text-emerald-700",
        urgent: pendingApprovals > 0,
      },
    ],
    [totalRevenue, totalOrders, activeSellers, pendingApprovals]
  );

  /* =======================================================
     ACTIVITY FEED (from audit logs)
  ======================================================= */

  const activities = useMemo(() => {
    if (!Array.isArray(auditLogs)) return [];

    return auditLogs.slice(0, 6).map((item, index) => {
      const rawType = safeStr(item.type || item.action, "").toLowerCase();
      const icon = rawType.includes("seller")
        ? "bi-shop"
        : rawType.includes("product")
        ? "bi-box-seam"
        : rawType.includes("order")
        ? "bi-bag-check"
        : rawType.includes("category")
        ? "bi-diagram-3"
        : "bi-activity";

      const style = rawType.includes("delete")
        ? "bg-rose-50 text-rose-600"
        : rawType.includes("approve")
        ? "bg-emerald-50 text-emerald-600"
        : rawType.includes("reject") || rawType.includes("suspend")
        ? "bg-amber-50 text-amber-700"
        : "bg-seller-gold/10 text-seller-gold-deep";

      return {
        key: item.id || `${item.action || "activity"}-${index}`,
        title: safeStr(item.title || item.action, "Activity"),
        detail: safeStr(item.message || item.detail, ""),
        actor: safeStr(item.actorName || item.actor, "System"),
        time: formatRelativeTime(item.createdAt || item.timestamp),
        icon,
        style,
      };
    });
  }, [auditLogs]);

  const auditLogsTotal = safeNum(auditLogsMeta.total, 0);

  /* =======================================================
     NAVIGATION
  ======================================================= */

  const openOrder = useCallback(
    (orderId) => {
      const cleanId = String(orderId || "").replace(/^#/, "").trim();
      if (!cleanId) return;
      navigate(`/admin/orders/${cleanId}`);
    },
    [navigate]
  );

  const handleOrderKeyDown = useCallback(
    (event, orderId) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openOrder(orderId);
      }
    },
    [openOrder]
  );

  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <section
      aria-label="Admin overview"
      className="relative min-h-full w-full min-w-0 overflow-x-clip bg-seller-cream text-seller-text"
    >
      {/* AMBIENT BACKGROUND */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-0 h-[420px] overflow-hidden sm:h-[500px] lg:h-[560px] 2xl:h-[640px]"
      >
        <div className="absolute -right-32 -top-40 h-80 w-80 rounded-full bg-seller-gold/8 blur-3xl sm:h-96 sm:w-96 lg:h-[28rem] lg:w-[28rem] 2xl:h-[34rem] 2xl:w-[34rem] motion-safe:animate-seller-bg-one motion-reduce:animate-none" />
        <div className="absolute -left-40 top-56 h-64 w-64 rounded-full bg-seller-navy/4 blur-3xl sm:h-80 sm:w-80 lg:h-96 lg:w-96 motion-safe:animate-seller-bg-two motion-reduce:animate-none" />
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-seller-gold/40 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-seller-cream" />
      </div>

      {/* MAIN CONTENT */}
      <div className="relative z-10 mx-auto w-full min-w-0 max-w-[2200px] px-3 py-4 min-[360px]:px-4 min-[360px]:py-5 min-[375px]:px-4 sm:px-5 sm:py-6 md:px-6 md:py-7 lg:px-8 lg:py-8 xl:px-10 2xl:px-12 2xl:py-10 3xl:px-14 4xl:px-20 4xl:py-14 5xl:px-24 5xl:py-16">
        {/* PLACEHOLDER NOTICE */}
        {isPlaceholder && summaryStatus === "succeeded" && (
          <div
            role="status"
            className="mb-5 flex items-start gap-3 rounded-2xl border border-seller-navy/15 bg-seller-navy/5 px-4 py-3 text-seller-navy shadow-sm sm:mb-6"
          >
            <span
              aria-hidden="true"
              className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-seller-navy/10"
            >
              <i className="bi bi-info-circle text-sm" />
            </span>
            <p className="m-0 text-xs leading-5 sm:text-sm">
              Dashboard metrics are using{" "}
              <strong>placeholder data</strong>. Register a{" "}
              <code className="rounded bg-white/60 px-1.5 py-0.5 text-[11px] font-mono">
                statsProvider
              </code>{" "}
              on the backend to populate live counters.
            </p>
          </div>
        )}

        {/* PENDING MODERATION STRIP */}
        {pendingApprovals > 0 && (
          <div
            role="status"
            aria-live="polite"
            className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-800 shadow-sm motion-safe:animate-seller-fade-up motion-reduce:animate-none sm:mb-6"
          >
            <span
              aria-hidden="true"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-600"
            >
              <i className="bi bi-hourglass-split" />
            </span>

            <p className="m-0 min-w-0 flex-1 text-xs font-semibold sm:text-sm">
              {pendingApprovals} item
              {pendingApprovals === 1 ? "" : "s"} awaiting moderation.
              Review seller applications and product submissions to keep
              the marketplace moving.
            </p>

            <button
              type="button"
              onClick={() => navigate("/admin/sellers")}
              className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white transition-all duration-200 hover:-translate-y-px hover:bg-amber-700 active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-offset-2 motion-reduce:transition-none"
            >
              Review now
              <i aria-hidden="true" className="bi bi-arrow-right" />
            </button>
          </div>
        )}

        {/* STATISTICS */}
        <section
          aria-label="Platform statistics"
          className="mb-5 grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 sm:gap-4 xl:grid-cols-4 lg:mb-8"
        >
          {stats.map((stat, index) => (
            <button
              key={stat.title}
              type="button"
              onClick={() => navigate(stat.route)}
              aria-label={`${stat.title}: ${stat.value}`}
              className="group relative min-w-0 overflow-hidden rounded-2xl border border-seller-border bg-white p-4 text-left shadow-seller transition-all duration-300 hover:-translate-y-1 hover:border-seller-gold/50 hover:shadow-seller-lg focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-seller-gold/20 motion-safe:animate-seller-fade-up motion-reduce:transition-none motion-reduce:animate-none sm:p-5 2xl:p-6"
              style={{ animationDelay: `${120 + index * 70}ms` }}
            >
              <span
                aria-hidden="true"
                className="absolute left-0 right-0 top-0 h-0.5 origin-left scale-x-0 bg-gradient-to-r from-seller-gold to-transparent transition-transform duration-500 group-hover:scale-x-100 motion-reduce:transition-none"
              />

              <div className="flex items-start justify-between gap-3">
                <div
                  className={[
                    "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl",
                    stat.iconStyle,
                    "transition-transform duration-300",
                    "group-hover:scale-105",
                    "motion-reduce:transition-none",
                    "sm:h-12 sm:w-12",
                  ].join(" ")}
                >
                  <i aria-hidden="true" className={`bi ${stat.icon} text-lg`} />
                </div>

                <span
                  className={[
                    "inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-1 text-[10px] font-black",
                    stat.urgent
                      ? "border-amber-200 bg-amber-50 text-amber-700"
                      : "border-emerald-200 bg-emerald-50 text-emerald-700",
                  ].join(" ")}
                >
                  <i
                    aria-hidden="true"
                    className={
                      stat.urgent
                        ? "bi bi-exclamation-circle text-xs"
                        : "bi bi-arrow-up-short text-xs"
                    }
                  />
                  {stat.change}
                </span>
              </div>

              <div className="mt-4 min-w-0">
                <p className="truncate text-[11px] font-bold text-seller-muted sm:text-xs">
                  {stat.title}
                </p>

                <div className="mt-1 flex items-baseline justify-between gap-2">
                  <p className="min-w-0 truncate text-xl font-black tracking-tight text-seller-navy sm:text-2xl">
                    {stat.value}
                  </p>
                  <i
                    aria-hidden="true"
                    className="bi bi-arrow-up-right shrink-0 text-xs text-seller-muted/50 transition-all duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-seller-gold-deep motion-reduce:transition-none"
                  />
                </div>

                <p className="mt-1 text-[10px] text-seller-muted sm:text-[11px]">
                  {stat.description}
                </p>
              </div>
            </button>
          ))}
        </section>

        {/* PERFORMANCE + ACTIVITY */}
        <section className="mb-5 grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(300px,0.85fr)] lg:mb-8">
          {/* PLATFORM SALES OVERVIEW */}
          <div
            className={[
              cardClass,
              "p-4 sm:p-5 lg:p-6 2xl:p-7",
              "motion-safe:animate-seller-fade-up motion-reduce:animate-none",
            ].join(" ")}
            style={{ animationDelay: "260ms" }}
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.14em] text-seller-gold-deep sm:text-[11px]">
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-seller-gold"
                  />
                  Performance
                </div>

                <h3 className="mt-1.5 text-lg font-extrabold text-seller-navy sm:text-xl">
                  Platform Sales
                </h3>

                <p className="mt-1 text-[11px] text-seller-muted sm:text-xs">
                  Marketplace-wide sales activity for this week
                </p>
              </div>

              <label className="relative block w-full shrink-0 sm:w-auto">
                <span className="sr-only">Select sales period</span>
                <select
                  aria-label="Sales period"
                  defaultValue="week"
                  className="min-h-10 w-full appearance-none rounded-xl border border-seller-border bg-seller-cream px-3 pr-9 text-xs font-bold text-seller-navy outline-none transition-colors duration-200 focus:border-seller-gold focus:ring-4 focus:ring-seller-gold/10 sm:w-auto"
                >
                  <option value="week">This week</option>
                  <option value="month">This month</option>
                  <option value="year">This year</option>
                </select>
                <i
                  aria-hidden="true"
                  className="bi bi-chevron-down pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-seller-muted"
                />
              </label>
            </div>

            <div className="mt-5 flex flex-wrap items-end gap-x-4 gap-y-2">
              <div>
                <p className="text-2xl font-black tracking-tight text-seller-navy sm:text-3xl">
                  {formatINR(totalRevenue)}
                </p>
                <p className="mt-1 text-[10px] text-seller-muted sm:text-xs">
                  Total revenue
                </p>
              </div>

              <span className="mb-1 inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">
                <i aria-hidden="true" className="bi bi-arrow-up-short" />
                live
              </span>
            </div>

            {/* SALES CHART — flat baseline until backend provides series */}
            <div className="mt-6 overflow-x-auto overscroll-x-contain pb-2 scrollbar-thin">
              <div className="grid h-52 min-w-[440px] grid-cols-7 gap-2 sm:h-60 sm:min-w-0 sm:gap-3 lg:h-64 xl:gap-4">
                {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(
                  (day, index) => (
                    <div
                      key={day}
                      className="group flex min-w-0 flex-col justify-end"
                    >
                      <div className="relative flex min-h-0 flex-1 items-end justify-center rounded-t-xl border-b border-seller-border/70 bg-gradient-to-t from-seller-gold/10 to-transparent">
                        <div
                          role="tooltip"
                          className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 -translate-x-1/2 translate-y-1 scale-95 whitespace-nowrap rounded-lg bg-seller-navy px-2.5 py-1.5 text-[10px] font-bold text-white opacity-0 shadow-seller-button transition-all duration-200 group-hover:translate-y-0 group-hover:scale-100 group-hover:opacity-100 motion-reduce:transition-none"
                        >
                          ₹0
                          <span
                            aria-hidden="true"
                            className="absolute left-1/2 top-full -translate-x-1/2 border-[4px] border-transparent border-t-seller-navy"
                          />
                        </div>

                        <div
                          className="relative w-full max-w-7 overflow-hidden rounded-t-lg bg-gradient-to-t from-seller-navy via-seller-navy-light to-seller-gold shadow-sm transition-all duration-500 group-hover:scale-x-110 group-hover:shadow-seller-gold motion-reduce:transition-none sm:max-w-8"
                          style={{ height: "4%" }}
                        >
                          <span
                            aria-hidden="true"
                            className="absolute inset-x-0 top-0 h-1 bg-seller-gold"
                          />
                        </div>
                      </div>

                      <div className="pt-2 text-center text-[9px] font-bold text-seller-muted sm:text-[10px]">
                        {day}
                      </div>
                    </div>
                  )
                )}
              </div>
            </div>
          </div>

          {/* RECENT ACTIVITY */}
          <div
            className={[
              cardClass,
              "p-4 sm:p-5 lg:p-6 2xl:p-7",
              "motion-safe:animate-seller-fade-up motion-reduce:animate-none",
            ].join(" ")}
            style={{ animationDelay: "330ms" }}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.14em] text-seller-gold-deep sm:text-[11px]">
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-seller-gold"
                  />
                  Audit trail
                </div>

                <h3 className="mt-1.5 text-lg font-extrabold text-seller-navy sm:text-xl">
                  Recent Activity
                </h3>
              </div>

              <button
                type="button"
                onClick={() => navigate("/admin/audit-logs")}
                className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-bold text-seller-gold-deep transition-colors duration-200 hover:bg-seller-gold/10 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-seller-gold/15 motion-reduce:transition-none"
              >
                View all
                <i aria-hidden="true" className="bi bi-arrow-right" />
              </button>
            </div>

            <div className="mt-5">
              {auditLogsStatus === "loading" && activities.length === 0 ? (
                <div className="space-y-3">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <div key={i} className="flex gap-3">
                      <div className="h-10 w-10 shrink-0 animate-pulse rounded-xl bg-seller-surface-muted motion-reduce:animate-none" />
                      <div className="flex-1 space-y-2">
                        <div className="h-3 w-3/4 animate-pulse rounded bg-seller-surface-muted motion-reduce:animate-none" />
                        <div className="h-2.5 w-1/2 animate-pulse rounded bg-seller-surface-muted motion-reduce:animate-none" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : activities.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 py-8 text-center">
                  <span
                    aria-hidden="true"
                    className="flex h-12 w-12 items-center justify-center rounded-full bg-seller-cream text-seller-muted"
                  >
                    <i className="bi bi-inbox text-xl" />
                  </span>
                  <p className="m-0 text-xs text-seller-muted">
                    No activity recorded yet.
                  </p>
                  <p className="m-0 text-[10px] text-seller-muted/70">
                    Actions performed by admins will appear here.
                  </p>
                </div>
              ) : (
                activities.map((activity, index) => (
                  <div
                    key={activity.key}
                    className="group relative flex gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    {index !== activities.length - 1 && (
                      <span
                        aria-hidden="true"
                        className="absolute left-[19px] top-11 bottom-0 w-px bg-seller-border"
                      />
                    )}

                    <div
                      className={[
                        "relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
                        activity.style,
                        "transition-transform duration-300",
                        "group-hover:scale-105",
                        "motion-reduce:transition-none",
                      ].join(" ")}
                    >
                      <i aria-hidden="true" className={`bi ${activity.icon}`} />
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-seller-navy">
                        {activity.title}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-seller-muted">
                        {activity.detail}
                      </p>
                      <p className="mt-0.5 truncate text-[10px] font-semibold text-seller-text-faint">
                        by {activity.actor}
                      </p>
                    </div>

                    <time className="shrink-0 pt-0.5 text-[10px] font-semibold text-seller-muted">
                      {activity.time}
                    </time>
                  </div>
                ))
              )}

              {auditLogsTotal > 0 && activities.length > 0 && (
                <p className="mt-3 text-center text-[10px] text-seller-muted">
                  Showing {activities.length} of {auditLogsTotal} events
                </p>
              )}
            </div>
          </div>
        </section>

        {/* BOTTOM SPACE */}
        <div aria-hidden="true" className="h-3 sm:h-5 lg:h-8 2xl:h-10" />
      </div>
    </section>
  );
};

export default AdminOverview;