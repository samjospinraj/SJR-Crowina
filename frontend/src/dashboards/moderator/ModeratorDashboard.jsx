"use strict";

/* =========================================================
   SJR CROWNIA
   MODERATOR DASHBOARD (2026 Edition)

   FILE:
   src/pages/moderator/ModeratorDashboard.jsx

   DESIGN SYSTEM
   ---------------------------------------------------------
   • Floating glass architecture (matches Header/Sidebar).
   • Soft gradient mesh background (gold + sapphire).
   • Fluid, staggered entrance animations (theme tokens).
   • Interactive hover states and animated progress bars.
========================================================= */

import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { useModerator } from "../../contexts/moderator/ModeratorContext";

/* =========================================================
   INLINE ICONS (Refined Line Style)
   ========================================================= */

function IconSellers({ className = "h-5 w-5" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
      <circle cx="17.5" cy="9.5" r="2.5" />
      <path d="M15 20a5 5 0 0 1 6.5-4.7" />
    </svg>
  );
}

function IconProducts({ className = "h-5 w-5" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M3 7.5 12 3l9 4.5-9 4.5-9-4.5Z" />
      <path d="M3 7.5V17l9 4.5V12" />
      <path d="M21 7.5V17l-9 4.5" />
    </svg>
  );
}

function IconOrders({ className = "h-5 w-5" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M6 4h12l1.5 3H4.5L6 4Z" />
      <path d="M4.5 7v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7" />
      <path d="M9 11h6" />
    </svg>
  );
}

function IconFlag({ className = "h-5 w-5" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M5 21V4" />
      <path d="M5 4h11l-1.5 4L16 12H5" />
    </svg>
  );
}

function IconAudit({ className = "h-5 w-5" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M6 3h9l5 5v13H6z" />
      <path d="M15 3v5h5" />
      <path d="M9 13h6M9 17h6" />
    </svg>
  );
}

function IconArrow({ className = "h-4 w-4" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M5 12h14" />
      <path d="m13 6 6 6-6 6" />
    </svg>
  );
}

function IconCheck({ className = "h-4 w-4" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="m5 13 4 4L19 7" />
    </svg>
  );
}

function IconClock({ className = "h-4 w-4" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

/* =========================================================
   HELPERS
   ========================================================= */

function greetingFor(date = new Date()) {
  const h = date.getHours();
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

function formatRelative(input) {
  if (!input) return "—";
  const then = new Date(input).getTime();
  if (!Number.isFinite(then)) return "—";
  const diff = Date.now() - then;
  if (diff < 0) return "just now";

  const sec = Math.floor(diff / 1000);
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const days = Math.floor(hr / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(input).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

function formatNumber(n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return "0";
  return num.toLocaleString("en-IN");
}

/* =========================================================
   MOCK DATA (Ready to wire to Redux/API)
   ========================================================= */

function useModeratorDashboard() {
  return useMemo(() => {
    const now = Date.now();
    return {
      kpis: {
        pendingSellers: 12,
        pendingProducts: 34,
        openOrders: 8,
        flaggedReviews: 5,
        auditEventsToday: 47,
        pendingSellersDelta: +3,
        pendingProductsDelta: -2,
        openOrdersDelta: 0,
        flaggedReviewsDelta: +1,
      },
      queue: [
        {
          id: "seller-1024",
          type: "seller",
          title: "Aurora Organics",
          subtitle: "GST pending · submitted 2h ago",
          href: "/moderator/sellers/1024",
          priority: "high",
          createdAt: now - 2 * 60 * 60 * 1000,
        },
        {
          id: "product-8891",
          type: "product",
          title: "Organic Cold-Pressed Coconut Oil 500ml",
          subtitle: "Aurora Organics · FSSAI pending",
          href: "/moderator/products/8891",
          priority: "high",
          createdAt: now - 45 * 60 * 1000,
        },
        {
          id: "product-8887",
          type: "product",
          title: "Handcrafted Walnut Serving Board",
          subtitle: "Maple & Oak · images pending",
          href: "/moderator/products/8887",
          priority: "medium",
          createdAt: now - 4 * 60 * 60 * 1000,
        },
        {
          id: "review-3310",
          type: "review",
          title: "Suspected spam review on order #4471",
          subtitle: "Reported by seller · flagged",
          href: "/moderator/reviews/3310",
          priority: "low",
          createdAt: now - 18 * 60 * 60 * 1000,
        },
      ],
      activity: [
        {
          id: "a1",
          actor: "You",
          verb: "approved",
          target: "seller Aurora Organics",
          at: now - 6 * 60 * 1000,
          tone: "success",
        },
        {
          id: "a2",
          actor: "You",
          verb: "rejected",
          target: "product #8877 (missing FSSAI)",
          at: now - 32 * 60 * 1000,
          tone: "danger",
        },
        {
          id: "a3",
          actor: "Kavya (moderator)",
          verb: "suspended",
          target: "seller Sundar & Sons",
          at: now - 90 * 60 * 1000,
          tone: "warning",
        },
        {
          id: "a4",
          actor: "System",
          verb: "flagged",
          target: "5 reviews for spam",
          at: now - 5 * 60 * 60 * 1000,
          tone: "info",
        },
      ],
      categories: [
        { id: 1, name: "Food & Dairy", pending: 18 },
        { id: 2, name: "Grocery", pending: 7 },
        { id: 3, name: "Electronics", pending: 4 },
        { id: 4, name: "Fashion", pending: 3 },
        { id: 5, name: "Home & Furniture", pending: 2 },
      ],
      quickActions: [
        { label: "Review sellers", to: "/moderator/sellers", icon: IconSellers },
        { label: "Review products", to: "/moderator/products", icon: IconProducts },
        { label: "Open orders", to: "/moderator/orders", icon: IconOrders },
        { label: "Moderate reviews", to: "/moderator/reviews", icon: IconFlag },
        { label: "Audit log", to: "/moderator/audit", icon: IconAudit },
      ],
    };
  }, []);
}

/* =========================================================
   SUB-COMPONENTS
   ========================================================= */

/* Priority → seller-token styling */
const PRIORITY_STYLE = {
  high: "bg-seller-burgundy-50 text-seller-burgundy-700 ring-1 ring-seller-burgundy-500/25",
  medium: "bg-seller-warning-50 text-seller-warning-700 ring-1 ring-seller-warning-500/25",
  low: "bg-seller-gray-100 text-seller-text-secondary ring-1 ring-seller-border-medium/40",
};

const PRIORITY_LABEL = {
  high: "Urgent",
  medium: "Normal",
  low: "Low",
};

/* Accent map — reads from brand tokens so KPI cards match the shell. */
const ACCENT = {
  gold: {
    iconWrap: "bg-seller-gold-50 text-seller-gold-deep",
    arrow: "text-seller-gold-deep",
    ring: "focus-visible:ring-seller-gold",
  },
  navy: {
    iconWrap: "bg-seller-navy-soft text-seller-navy",
    arrow: "text-seller-navy",
    ring: "focus-visible:ring-seller-navy",
  },
  emerald: {
    iconWrap: "bg-seller-emerald-50 text-seller-emerald-700",
    arrow: "text-seller-emerald-700",
    ring: "focus-visible:ring-seller-emerald-500",
  },
  burgundy: {
    iconWrap: "bg-seller-burgundy-50 text-seller-burgundy-600",
    arrow: "text-seller-burgundy-600",
    ring: "focus-visible:ring-seller-burgundy-500",
  },
};

function KpiCard({ icon: IconComp, label, value, delta, accent = "navy", href }) {
  const palette = ACCENT[accent] || ACCENT.navy;

  const deltaTone =
    delta > 0
      ? "text-seller-emerald-700 bg-seller-emerald-50"
      : delta < 0
      ? "text-seller-burgundy-700 bg-seller-burgundy-50"
      : "text-seller-text-light bg-seller-surface-muted";

  const content = (
    <>
      <div className="flex items-start justify-between gap-2">
        <span
          aria-hidden="true"
          className={[
            "flex h-9 w-9 items-center justify-center rounded-xl transition-transform duration-300 group-hover:scale-110",
            palette.iconWrap,
          ].join(" ")}
        >
          <IconComp className="h-4 w-4 smd:h-[18px] smd:w-[18px]" />
        </span>

        {typeof delta === "number" && delta !== 0 && (
          <span
            className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${deltaTone}`}
          >
            {delta > 0 ? "+" : ""}
            {delta}
          </span>
        )}
      </div>

      <div className="mt-3">
        <p className="text-xl font-black tracking-tight text-seller-text smd:text-2xl">
          {formatNumber(value)}
        </p>
        <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-seller-text-light smd:text-[11px]">
          {label}
        </p>
      </div>
    </>
  );

  const baseClass = [
    "group relative flex flex-col rounded-2xl border border-white/60 bg-white/70 p-4 smd:p-5",
    "backdrop-blur-xl shadow-seller-xs ring-1 ring-black/5",
    "transition-all duration-300",
    href
      ? "hover:-translate-y-1 hover:shadow-seller-sm hover:bg-white"
      : "",
  ].join(" ");

  if (href) {
    return (
      <Link
        to={href}
        className={`${baseClass} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${palette.ring}`}
      >
        {content}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-3 top-3 opacity-0 transition-all duration-300 group-hover:opacity-100 group-hover:translate-x-0.5"
        >
          <IconArrow className={`h-3.5 w-3.5 ${palette.arrow}`} />
        </span>
      </Link>
    );
  }

  return <div className={baseClass}>{content}</div>;
}

const QUEUE_ICON = { seller: IconSellers, product: IconProducts, review: IconFlag };

function QueueRow({ item }) {
  const IconComp = QUEUE_ICON[item.type] || IconProducts;

  return (
    <li className="border-b border-seller-border-light last:border-b-0">
      <Link
        to={item.href}
        className="
          group flex items-start gap-3 rounded-lg px-3 py-3 smd:px-4
          transition-colors duration-200 hover:bg-seller-surface-hover
          focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold
          focus-visible:ring-inset
        "
      >
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-seller-surface-muted text-seller-text-light transition-colors group-hover:bg-seller-gold-50 group-hover:text-seller-gold-deep">
          <IconComp className="h-4 w-4" />
        </span>

        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-bold text-seller-text transition-colors group-hover:text-seller-navy">
            {item.title}
          </p>
          <p className="truncate text-[11px] font-medium text-seller-text-light">
            {item.subtitle}
          </p>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <span
            className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider smd:text-[10px] ${
              PRIORITY_STYLE[item.priority] || PRIORITY_STYLE.low
            }`}
          >
            {PRIORITY_LABEL[item.priority] || "Normal"}
          </span>
          <span className="text-[10px] font-medium text-seller-text-faint">
            {formatRelative(item.createdAt)}
          </span>
        </div>
      </Link>
    </li>
  );
}

/* Activity tones from brand tokens */
const ACTIVITY_TONE = {
  success: "bg-seller-emerald-500 shadow-[0_0_8px_rgba(32,173,121,0.5)]",
  danger: "bg-seller-burgundy-500 shadow-[0_0_8px_rgba(199,67,86,0.5)]",
  warning: "bg-seller-warning-500 shadow-[0_0_8px_rgba(245,158,11,0.5)]",
  info: "bg-seller-sapphire-500 shadow-[0_0_8px_rgba(52,120,212,0.5)]",
};

function ActivityRow({ entry }) {
  return (
    <li className="flex items-start gap-3 border-b border-seller-border-light px-4 py-3 last:border-b-0 smd:px-5">
      <span
        aria-hidden="true"
        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
          ACTIVITY_TONE[entry.tone] || ACTIVITY_TONE.info
        }`}
      />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-seller-text-light">
          <span className="font-bold text-seller-text">{entry.actor}</span>{" "}
          {entry.verb}{" "}
          <span className="text-seller-text-secondary">{entry.target}</span>
        </p>
        <p className="mt-1 text-[10px] font-medium text-seller-text-faint">
          {formatRelative(entry.at)}
        </p>
      </div>
    </li>
  );
}

/* Progress bar — animates from 0 to target on mount. */
function CategoryBar({ category, max }) {
  const [mounted, setMounted] = useState(false);
  const pct = Math.round((category.pending / max) * 100);

  useEffect(() => {
    // Defer one frame so the initial 0% paint registers, then animate.
    const raf = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <li>
      <div className="flex items-center justify-between text-xs font-semibold">
        <span className="truncate text-seller-text-secondary">{category.name}</span>
        <span className="ml-2 shrink-0 text-seller-text">{category.pending}</span>
      </div>
      <div
        className="mt-2 h-2 overflow-hidden rounded-full bg-seller-surface-muted"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={category.pending}
        aria-label={`${category.name}: ${category.pending} pending`}
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-seller-navy to-seller-sapphire-500 transition-[width] duration-700 ease-out"
          style={{ width: mounted ? `${pct}%` : "0%" }}
        />
      </div>
    </li>
  );
}

/* =========================================================
   MAIN DASHBOARD
   ========================================================= */

export default function ModeratorDashboard() {
  const { displayName, lastLoginAt } = useModerator();
  const data = useModeratorDashboard();

  const greeting = useMemo(() => greetingFor(), []);
  const maxPending = useMemo(
    () => Math.max(...data.categories.map((c) => c.pending), 1),
    [data.categories]
  );

  return (
    <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-5 smd:gap-6 animate-seller-fade-in">
      {/* =================================================== */}
      {/* HERO SECTION                                        */}
      {/* =================================================== */}
      <section
        aria-labelledby="dashboard-greeting"
        className="
          relative overflow-hidden rounded-2xl smd:rounded-3xl
          bg-seller-navy-deep
          px-5 py-6 smd:px-6 smd:py-8 md:px-7 md:py-9 lg:px-8 lg:py-10
          shadow-seller-lg
          animate-seller-fade-up
        "
      >
        {/* Royal gold + sapphire mesh */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <div className="absolute -left-24 -top-24 h-64 w-64 rounded-full bg-seller-gold/25 blur-[90px]" />
          <div className="absolute -right-10 -bottom-16 h-56 w-56 rounded-full bg-seller-sapphire-500/25 blur-[90px]" />
        </div>

        <div className="relative z-10 flex flex-col gap-5 smd:gap-6 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-seller-gold-light smd:text-[11px]">
              {greeting}
            </p>
            <h1
              id="dashboard-greeting"
              className="mt-2 truncate text-2xl font-black tracking-tight text-white smd:text-3xl md:text-4xl"
            >
              {displayName || "Moderator"}
            </h1>
            <p className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-slate-300 smd:text-xs">
              <IconClock className="h-3.5 w-3.5 text-seller-gold-light smd:h-4 smd:w-4" />
              <span>
                Last login{" "}
                {lastLoginAt ? formatRelative(lastLoginAt) : "just now"}
              </span>
            </p>
          </div>

          <div className="flex flex-col gap-2 smd:flex-row smd:flex-wrap smd:items-center smd:gap-3">
            <Link
              to="/moderator/sellers"
              className="
                group inline-flex items-center justify-center gap-2 rounded-xl
                bg-white px-4 py-2.5 text-[13px] font-bold text-seller-navy
                transition-all duration-300
                hover:-translate-y-0.5 hover:bg-seller-gold-50 hover:shadow-seller-gold
                focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold
                focus-visible:ring-offset-2 focus-visible:ring-offset-seller-navy-deep
              "
            >
              Review sellers
              <IconArrow className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Link>
            <Link
              to="/moderator/products"
              className="
                inline-flex items-center justify-center gap-2 rounded-xl
                border border-white/15 bg-white/[0.06] px-4 py-2.5
                text-[13px] font-bold text-white
                backdrop-blur-sm transition-colors duration-200
                hover:bg-white/[0.12]
                focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold
                focus-visible:ring-offset-2 focus-visible:ring-offset-seller-navy-deep
              "
            >
              Review products
            </Link>
          </div>
        </div>
      </section>

      {/* =================================================== */}
      {/* KPI GRID                                            */}
      {/* =================================================== */}
      <section
        aria-label="Key metrics"
        className="
          grid grid-cols-2 gap-3
          smd:gap-4
          lg:grid-cols-3
          xl:grid-cols-4
          2xl:grid-cols-5
        "
      >
        <div className="animate-seller-fade-up [animation-delay:80ms]">
          <KpiCard icon={IconSellers} label="Pending sellers" value={data.kpis.pendingSellers} delta={data.kpis.pendingSellersDelta} accent="gold" href="/moderator/sellers?status=pending" />
        </div>
        <div className="animate-seller-fade-up [animation-delay:140ms]">
          <KpiCard icon={IconProducts} label="Pending products" value={data.kpis.pendingProducts} delta={data.kpis.pendingProductsDelta} accent="navy" href="/moderator/products?status=pending" />
        </div>
        <div className="animate-seller-fade-up [animation-delay:200ms]">
          <KpiCard icon={IconOrders} label="Open orders" value={data.kpis.openOrders} delta={data.kpis.openOrdersDelta} accent="emerald" href="/moderator/orders?status=open" />
        </div>
        <div className="animate-seller-fade-up [animation-delay:260ms]">
          <KpiCard icon={IconFlag} label="Flagged reviews" value={data.kpis.flaggedReviews} delta={data.kpis.flaggedReviewsDelta} accent="burgundy" href="/moderator/reviews?flagged=true" />
        </div>
        <div className="animate-seller-fade-up [animation-delay:320ms]">
          <KpiCard icon={IconAudit} label="Audit events" value={data.kpis.auditEventsToday} accent="navy" href="/moderator/audit" />
        </div>
      </section>

      {/* =================================================== */}
      {/* MAIN + SIDE GRID                                    */}
      {/* =================================================== */}
      <div className="grid grid-cols-1 gap-5 smd:gap-6 xl:grid-cols-3">
        {/* LEFT COLUMN: Queue + Activity */}
        <div className="flex flex-col gap-5 smd:gap-6 xl:col-span-2">
          {/* Queue */}
          <section
            aria-labelledby="queue-heading"
            className="overflow-hidden rounded-2xl border border-white/60 bg-white/70 backdrop-blur-xl shadow-seller-xs ring-1 ring-black/5"
          >
            <header className="flex items-center justify-between gap-3 border-b border-seller-border-light px-4 py-3.5 smd:px-5 smd:py-4">
              <div className="min-w-0">
                <h2 id="queue-heading" className="truncate text-sm font-bold text-seller-text">
                  Pending approvals
                </h2>
                <p className="truncate text-[11px] font-medium text-seller-text-light">
                  Items waiting for your review
                </p>
              </div>
              {/* NOTE: currently links to sellers pending; broaden to /moderator/queue when that route exists */}
              <Link
                to="/moderator/sellers?status=pending"
                className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[11px] font-bold text-seller-sapphire-600 hover:text-seller-navy hover:bg-seller-navy-soft/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold"
              >
                View all <IconArrow className="h-3 w-3" />
              </Link>
            </header>

            {data.queue.length === 0 ? (
              <div
                role="status"
                className="flex flex-col items-center gap-3 px-4 py-10 text-center smd:py-12"
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-seller-emerald-50 text-seller-emerald-600 animate-seller-check-bounce">
                  <IconCheck className="h-6 w-6" />
                </span>
                <div>
                  <p className="text-sm font-bold text-seller-text">All caught up</p>
                  <p className="text-xs font-medium text-seller-text-light">
                    No pending approvals right now.
                  </p>
                </div>
              </div>
            ) : (
              <ul className="py-1">
                {data.queue.map((item) => (
                  <QueueRow key={item.id} item={item} />
                ))}
              </ul>
            )}
          </section>

          {/* Activity */}
          <section
            aria-labelledby="activity-heading"
            className="overflow-hidden rounded-2xl border border-white/60 bg-white/70 backdrop-blur-xl shadow-seller-xs ring-1 ring-black/5"
          >
            <header className="flex items-center justify-between gap-3 border-b border-seller-border-light px-4 py-3.5 smd:px-5 smd:py-4">
              <div className="min-w-0">
                <h2 id="activity-heading" className="truncate text-sm font-bold text-seller-text">
                  Recent activity
                </h2>
                <p className="truncate text-[11px] font-medium text-seller-text-light">
                  What's happened across your scope
                </p>
              </div>
              <Link
                to="/moderator/audit"
                className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[11px] font-bold text-seller-sapphire-600 hover:text-seller-navy hover:bg-seller-navy-soft/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold"
              >
                Open audit log <IconArrow className="h-3 w-3" />
              </Link>
            </header>

            {data.activity.length === 0 ? (
              <p
                role="status"
                className="px-5 py-10 text-center text-xs font-medium text-seller-text-light"
              >
                No activity yet.
              </p>
            ) : (
              <ul>
                {data.activity.map((entry) => (
                  <ActivityRow key={entry.id} entry={entry} />
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* RIGHT COLUMN: Categories + Actions */}
        <div className="flex flex-col gap-5 smd:gap-6">
          {/* Categories */}
          <section
            aria-labelledby="categories-heading"
            className="rounded-2xl border border-white/60 bg-white/70 backdrop-blur-xl shadow-seller-xs ring-1 ring-black/5"
          >
            <header className="border-b border-seller-border-light px-4 py-3.5 smd:px-5 smd:py-4">
              <h2 id="categories-heading" className="text-sm font-bold text-seller-text">
                Category workload
              </h2>
              <p className="text-[11px] font-medium text-seller-text-light">
                Pending items per category
              </p>
            </header>
            <ul className="space-y-3.5 px-4 py-4 smd:space-y-4 smd:px-5 smd:py-5">
              {data.categories.map((cat) => (
                <CategoryBar key={cat.id} category={cat} max={maxPending} />
              ))}
            </ul>
          </section>

          {/* Quick Actions */}
          <section
            aria-labelledby="quick-heading"
            className="rounded-2xl border border-white/60 bg-white/70 backdrop-blur-xl shadow-seller-xs ring-1 ring-black/5"
          >
            <header className="border-b border-seller-border-light px-4 py-3.5 smd:px-5 smd:py-4">
              <h2 id="quick-heading" className="text-sm font-bold text-seller-text">
                Quick actions
              </h2>
            </header>
            <nav className="grid grid-cols-2 gap-2.5 p-3 smd:gap-3 smd:p-4">
              {data.quickActions.map((action) => {
                const IconComp = action.icon;
                return (
                  <Link
                    key={action.to}
                    to={action.to}
                    className="
                      group flex flex-col items-start gap-2.5 rounded-xl border border-seller-border-light bg-white p-3
                      transition-all duration-300
                      hover:border-seller-gold/50 hover:bg-seller-gold-50/40 hover:shadow-seller-xs
                      focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold
                      smd:gap-3
                    "
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-seller-navy-soft text-seller-navy transition-all duration-300 group-hover:bg-seller-navy group-hover:text-seller-gold smd:h-9 smd:w-9">
                      <IconComp className="h-4 w-4" />
                    </span>
                    <span className="text-[11px] font-bold leading-tight text-seller-text-secondary group-hover:text-seller-navy smd:text-xs">
                      {action.label}
                    </span>
                  </Link>
                );
              })}
            </nav>
          </section>
        </div>
      </div>
    </div>
  );
}