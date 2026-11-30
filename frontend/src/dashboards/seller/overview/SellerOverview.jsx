"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER OVERVIEW

   FILE:
   src/dashboards/seller/SellerOverview.jsx

   FIXES IN THIS REVISION
   ---------------------------------------------------------
   • REMOVED DUPLICATE WELCOME BANNER — the hero that shows
     "Welcome back, {name}" already lives in SellerDashboard.
     Rendering it here too made the greeting appear twice.
     This file now starts with the stats grid.

   • FIXED owner / storeName resolution — walks every possible
     field name in priority order, rejects corrupted
     fragments ("sa", "as", "sa as", single chars), and
     trims safely so we never render garbage.

   • Prefers the context's pre-cleaned sellerName/storeName
     when available (SellerContext now exposes them).

   • Selectors resolved dynamically from the slice namespace
     (no named imports → no "does not provide an export"
     runtime error).

   • All data access is defensive; missing fields fall back
     to safe empty states.

   • All styling, animations, and reduced-motion gating
     preserved.
========================================================= */

import React, { useMemo } from "react";

import { useNavigate } from "react-router-dom";

import { useSelector } from "react-redux";

import { useSeller } from "../../../contexts/seller/SellerContext";

/* =========================================================
   SLICE — import the whole namespace
========================================================= */

import * as sellerDashboardSlice from "../../../redux/seller/slices/sellerDashboardSlice";

/* ---------------------------------------------------------
   Resolve a selector by trying several possible names.
--------------------------------------------------------- */

const makeSafeSelector = (names, fallbackValue = null) => {
  for (const name of names) {
    const candidate = sellerDashboardSlice?.[name];
    if (typeof candidate === "function") {
      return candidate;
    }
  }
  return () => fallbackValue;
};

const selectProductCounts = makeSafeSelector(
  ["selectProductCounts", "selectProductSummary", "selectProducts"],
  {}
);

const selectOrderCounts = makeSafeSelector(
  ["selectOrderCounts", "selectOrderSummary", "selectOrders"],
  {}
);

const selectRevenue = makeSafeSelector(
  ["selectRevenue", "selectRevenueSummary", "selectSalesSummary"],
  {}
);

const selectRecentOrdersData = makeSafeSelector(
  ["selectRecentOrdersData", "selectRecentOrders", "selectOrders"],
  []
);

const selectTopProductsData = makeSafeSelector(
  ["selectTopProductsData", "selectTopProducts", "selectProductPerformance"],
  []
);

const selectAnalyticsData = makeSafeSelector(
  ["selectAnalyticsData", "selectAnalytics", "selectSalesAnalytics"],
  null
);

const selectLowStockData = makeSafeSelector(
  ["selectLowStockData", "selectLowStock", "selectLowStockAlerts"],
  null
);

const selectNotificationsData = makeSafeSelector(
  ["selectNotificationsData", "selectNotifications"],
  []
);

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

/**
 * Walks a list of candidate values and returns the first one
 * that is a non-empty string. Skips whitespace-only values.
 */
const firstNonEmpty = (...candidates) => {
  for (const c of candidates) {
    if (typeof c === "string" && c.trim() !== "") return c.trim();
  }
  return "";
};

/**
 * Rejects the specific corrupted fragments that arise from
 * a bad firstName/lastName split, plus any 1-char result.
 */
const isSuspectFragment = (s) => {
  if (!s || typeof s !== "string") return true;
  const t = s.trim().toLowerCase();
  if (!t || t.length < 2) return true;
  if (t === "sa" || t === "as") return true;
  return false;
};

/**
 * Derive the seller's display name from a raw seller object.
 *
 * Priority:
 *   1. sellerName / seller_name       ← profile source of truth
 *   2. owner / fullName / full_name
 *   3. name
 *   4. firstName + lastName (only when BOTH pass validation)
 *   5. firstName alone (if valid)
 *   6. lastName alone (if valid)
 *   7. storeName (business fallback)
 *   8. ""
 */
const deriveOwnerName = (seller) => {
  if (!seller || typeof seller !== "object") return "";

  const explicit = firstNonEmpty(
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

  const store = firstNonEmpty(
    seller.storeName,
    seller.store_name,
    seller.businessName,
    seller.business_name
  );
  if (store) return store;

  return "";
};

/**
 * Derive the seller's store / business name.
 */
const deriveStoreName = (seller) => {
  if (!seller || typeof seller !== "object") return "";
  return firstNonEmpty(
    seller.storeName,
    seller.store_name,
    seller.businessName,
    seller.business_name
  );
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

/* =========================================================
   SELLER OVERVIEW
========================================================= */

const SellerOverview = () => {
  const navigate = useNavigate();

  const sellerCtx = useSeller();
  const seller = sellerCtx?.seller || null;

  /* =======================================================
     SELLER INFORMATION
     ---------------------------------------------------------
     Prefer the context's pre-cleaned fields (SellerContext
     now exposes `sellerName` and `storeName`), then fall
     back to local derivation with fragment rejection.
  ======================================================= */

  const storeName = useMemo(() => {
    const fromContext = firstNonEmpty(
      sellerCtx?.storeName,
      seller?.storeName,
      seller?.store_name,
      seller?.businessName,
      seller?.business_name
    );
    if (fromContext) return fromContext;

    return deriveStoreName(seller) || "SJR Store";
  }, [seller, sellerCtx?.storeName]);

  const owner = useMemo(() => {
    const fromContext = firstNonEmpty(
      sellerCtx?.sellerName,
      seller?.sellerName,
      seller?.seller_name
    );
    if (fromContext) return fromContext;

    const derived = deriveOwnerName(seller);
    if (derived) return derived;

    return "Seller";
  }, [seller, sellerCtx?.sellerName]);

  /* =======================================================
     REDUX DATA
  ======================================================= */

  const productCounts = useSelector(selectProductCounts) || {};
  const orderCounts = useSelector(selectOrderCounts) || {};
  const revenue = useSelector(selectRevenue) || {};
  const recentOrdersRaw = useSelector(selectRecentOrdersData) || [];
  const topProductsRaw = useSelector(selectTopProductsData) || [];
  const analyticsRaw = useSelector(selectAnalyticsData) || null;
  const lowStockRaw = useSelector(selectLowStockData) || null;
  const notificationsRaw = useSelector(selectNotificationsData) || [];

  /* =======================================================
     DASHBOARD STATS
  ======================================================= */

  const stats = useMemo(() => {
    const totalSales =
      safeNum(revenue.rangeRevenue) ||
      safeNum(revenue.totalRevenue) ||
      0;

    const totalOrders =
      safeNum(orderCounts.total) ||
      safeNum(orderCounts.TOTAL) ||
      0;

    const totalProducts = safeNum(productCounts.total) || 0;

    const totalCustomers =
      safeNum(orderCounts.uniqueCustomers) ||
      safeNum(orderCounts.customers) ||
      0;

    return [
      {
        title: "Total Sales",
        value: formatCompactINR(totalSales),
        change: "+0%",
        icon: "bi-currency-rupee",
        description: "this period",
        route: "/seller/payments",
        iconStyle: "bg-seller-gold/10 text-seller-gold-deep",
      },
      {
        title: "Total Orders",
        value: String(totalOrders),
        change: "+0%",
        icon: "bi-bag-check",
        description: "this period",
        route: "/seller/orders",
        iconStyle: "bg-seller-navy/5 text-seller-navy",
      },
      {
        title: "Total Products",
        value: String(totalProducts),
        change: "+0%",
        icon: "bi-box-seam",
        description: "in catalog",
        route: "/seller/products",
        iconStyle: "bg-seller-gold/10 text-seller-gold-deep",
      },
      {
        title: "Customers",
        value: totalCustomers ? String(totalCustomers) : "—",
        change: "+0%",
        icon: "bi-people",
        description: "this period",
        route: "/seller/customers",
        iconStyle: "bg-seller-navy/5 text-seller-navy",
      },
    ];
  }, [revenue, orderCounts, productCounts]);

  /* =======================================================
     RECENT ORDERS
  ======================================================= */

  const recentOrders = useMemo(() => {
    if (!Array.isArray(recentOrdersRaw)) return [];

    return recentOrdersRaw.slice(0, 5).map((order) => {
      const rawId = safeStr(order.orderNumber || order.id, "—");
      const displayId = rawId.startsWith("#") ? rawId : `#${rawId}`;

      const statusRaw = safeStr(order.status, "Pending");
      const status =
        statusRaw.charAt(0).toUpperCase() +
        statusRaw.slice(1).toLowerCase().replace(/_/g, " ");

      return {
        id: displayId,
        rawId,
        customer: safeStr(
          order.customerName || order.customer,
          "Customer"
        ),
        date: (() => {
          const d = order.createdAt ? new Date(order.createdAt) : null;
          if (!d || Number.isNaN(d.getTime())) return "—";
          return d.toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric",
          });
        })(),
        amount: formatINR(order.totalAmount),
        status,
      };
    });
  }, [recentOrdersRaw]);

  /* =======================================================
     TOP PRODUCTS
  ======================================================= */

  const topProducts = useMemo(() => {
    if (!Array.isArray(topProductsRaw)) return [];

    return topProductsRaw.slice(0, 4).map((product, index) => ({
      rank: index + 1,
      name: safeStr(product.name, "Product"),
      category: safeStr(
        product.category || product.categoryName,
        "—"
      ),
      sold: safeNum(product.quantitySold, 0),
      revenue: formatCompactINR(product.revenue),
      stock: safeNum(product.stockQuantity ?? product.stock, 0),
      icon: "bi-box-seam",
    }));
  }, [topProductsRaw]);

  /* =======================================================
     ACTIVITIES
  ======================================================= */

  const activities = useMemo(() => {
    if (!Array.isArray(notificationsRaw)) return [];

    return notificationsRaw.slice(0, 4).map((item) => {
      const rawType = safeStr(item.type, "").toLowerCase();
      const icon = rawType.includes("order")
        ? "bi-bag-check"
        : rawType.includes("review")
        ? "bi-star-fill"
        : rawType.includes("stock")
        ? "bi-exclamation-triangle"
        : rawType.includes("payment")
        ? "bi-credit-card"
        : "bi-bell";

      const style = rawType.includes("stock")
        ? "bg-rose-50 text-rose-600"
        : rawType.includes("payment")
        ? "bg-emerald-50 text-emerald-600"
        : "bg-seller-gold/10 text-seller-gold-deep";

      return {
        title: safeStr(item.title, "Activity"),
        detail: safeStr(item.message || item.detail, ""),
        time: (() => {
          if (!item.createdAt) return "just now";
          const t = new Date(item.createdAt).getTime();
          if (!Number.isFinite(t)) return "recently";
          const diffMin = Math.max(
            1,
            Math.round((Date.now() - t) / 60000)
          );
          if (diffMin < 60) return `${diffMin} min`;
          const hr = Math.round(diffMin / 60);
          if (hr < 24) return `${hr} hour${hr === 1 ? "" : "s"}`;
          const days = Math.round(hr / 24);
          return `${days} day${days === 1 ? "" : "s"}`;
        })(),
        icon,
        style,
      };
    });
  }, [notificationsRaw]);

  /* =======================================================
     SALES DATA
  ======================================================= */

  const salesData = useMemo(() => {
    const series = analyticsRaw?.series;

    if (!Array.isArray(series) || series.length === 0) {
      return [
        { day: "Mon", value: 4, amount: "₹0" },
        { day: "Tue", value: 4, amount: "₹0" },
        { day: "Wed", value: 4, amount: "₹0" },
        { day: "Thu", value: 4, amount: "₹0" },
        { day: "Fri", value: 4, amount: "₹0" },
        { day: "Sat", value: 4, amount: "₹0" },
        { day: "Sun", value: 4, amount: "₹0" },
      ];
    }

    const revs = series.map((p) => safeNum(p.revenue, 0));
    const max = Math.max(...revs, 1);

    return series.slice(-7).map((point) => {
      const rev = safeNum(point.revenue, 0);
      const label =
        typeof point.period === "string"
          ? point.period.slice(0, 3)
          : "—";

      return {
        day: label,
        value: Math.max(4, Math.round((rev / max) * 100)),
        amount: formatCompactINR(rev),
      };
    });
  }, [analyticsRaw]);

  const totalSalesForChart = useMemo(() => {
    const total =
      safeNum(analyticsRaw?.totals?.revenue) ||
      safeNum(revenue.rangeRevenue) ||
      0;
    return formatINR(total);
  }, [analyticsRaw, revenue]);

  /* =======================================================
     CARD CLASS
  ======================================================= */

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

  /* =======================================================
     STATUS CONFIG
  ======================================================= */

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
        className:
          "border-seller-navy/10 bg-seller-navy/5 text-seller-navy",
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

  /* =======================================================
     ORDER NAVIGATION
  ======================================================= */

  const openOrder = (orderId) => {
    const cleanId = String(orderId).replace("#", "").trim();
    if (!cleanId) return;
    navigate(`/seller/orders/${cleanId}`);
  };

  const handleOrderKeyDown = (event, orderId) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openOrder(orderId);
    }
  };

  /* =======================================================
     LOW STOCK COUNT
  ======================================================= */

  const lowStockCount = useMemo(
    () => safeNum(lowStockRaw?.count, 0),
    [lowStockRaw]
  );

  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <section
      aria-label="Seller overview"
      className="
        relative
        min-h-full
        w-full
        min-w-0
        overflow-x-clip

        bg-seller-cream
        text-seller-text
      "
    >
      {/* AMBIENT BACKGROUND */}
      <div
        aria-hidden="true"
        className="
          pointer-events-none
          absolute
          inset-x-0
          top-0
          z-0
          h-[420px]
          overflow-hidden

          sm:h-[500px]

          lg:h-[560px]

          2xl:h-[640px]
        "
      >
        <div
          className="
            absolute
            -right-32
            -top-40

            h-80
            w-80

            rounded-full

            bg-seller-gold/8
            blur-3xl

            sm:h-96
            sm:w-96

            lg:h-[28rem]
            lg:w-[28rem]

            2xl:h-[34rem]
            2xl:w-[34rem]

            motion-safe:animate-seller-bg-one
            motion-reduce:animate-none
          "
        />

        <div
          className="
            absolute
            -left-40
            top-56

            h-64
            w-64

            rounded-full

            bg-seller-navy/4
            blur-3xl

            sm:h-80
            sm:w-80

            lg:h-96
            lg:w-96

            motion-safe:animate-seller-bg-two
            motion-reduce:animate-none
          "
        />

        <div
          className="
            absolute
            inset-x-0
            top-0
            h-px

            bg-gradient-to-r
            from-transparent
            via-seller-gold/40
            to-transparent
          "
        />

        <div
          className="
            absolute
            inset-x-0
            bottom-0
            h-40

            bg-gradient-to-b
            from-transparent
            to-seller-cream
          "
        />
      </div>

      {/* MAIN CONTENT */}
      <div
        className="
          relative
          z-10
          mx-auto

          w-full
          min-w-0
          max-w-[2200px]

          px-3
          py-4

          min-[360px]:px-4
          min-[360px]:py-5

          min-[375px]:px-4

          sm:px-5
          sm:py-6

          md:px-6
          md:py-7

          lg:px-8
          lg:py-8

          xl:px-10

          2xl:px-12
          2xl:py-10

          3xl:px-14

          4xl:px-20
          4xl:py-14

          5xl:px-24
          5xl:py-16
        "
      >
        {/* =================================================
            LOW STOCK ALERT STRIP
            -------------------------------------------------
            Small inline banner that replaces the old welcome
            block. Only shows when there is something to say.
            The full hero lives in SellerDashboard.jsx.
        ================================================= */}

        {lowStockCount > 0 && (
          <div
            role="status"
            aria-live="polite"
            className="
              mb-5
              flex
              flex-wrap
              items-center
              gap-3

              rounded-2xl

              border
              border-amber-200

              bg-amber-50

              px-4
              py-3

              text-amber-800

              shadow-sm

              motion-safe:animate-seller-fade-up
              motion-reduce:animate-none

              sm:mb-6
            "
          >
            <span
              aria-hidden="true"
              className="
                flex
                h-8
                w-8
                shrink-0
                items-center
                justify-center

                rounded-full
                bg-amber-100
                text-amber-600
              "
            >
              <i className="bi bi-exclamation-triangle-fill" />
            </span>

            <p className="m-0 min-w-0 flex-1 text-xs font-semibold sm:text-sm">
              {lowStockCount} product
              {lowStockCount === 1 ? "" : "s"} low on stock. Reorder to
              keep your storefront fully available.
            </p>

            <button
              type="button"
              onClick={() => navigate("/seller/products")}
              className="
                inline-flex
                min-h-9
                shrink-0
                items-center
                gap-1.5

                rounded-lg

                bg-amber-600

                px-3
                py-1.5

                text-xs
                font-bold

                text-white

                transition-all
                duration-200

                hover:-translate-y-px
                hover:bg-amber-700

                active:translate-y-0

                focus-visible:outline-none
                focus-visible:ring-2
                focus-visible:ring-amber-400
                focus-visible:ring-offset-2

                motion-reduce:transition-none
              "
            >
              View products
              <i aria-hidden="true" className="bi bi-arrow-right" />
            </button>
          </div>
        )}

        {/* =================================================
            STATISTICS
        ================================================= */}

        <section
          aria-label="Store statistics"
          className="
            mb-5

            grid
            grid-cols-1
            gap-3

            min-[420px]:grid-cols-2

            sm:gap-4

            xl:grid-cols-4

            lg:mb-8
          "
        >
          {stats.map((stat, index) => (
            <button
              key={stat.title}
              type="button"
              onClick={() => navigate(stat.route)}
              aria-label={`${stat.title}: ${stat.value}`}
              className="
                group
                relative
                min-w-0
                overflow-hidden

                rounded-2xl

                border
                border-seller-border

                bg-white

                p-4

                text-left

                shadow-seller

                transition-all
                duration-300

                hover:-translate-y-1
                hover:border-seller-gold/50
                hover:shadow-seller-lg

                focus-visible:outline-none
                focus-visible:ring-4
                focus-visible:ring-seller-gold/20

                motion-safe:animate-seller-fade-up
                motion-reduce:transition-none
                motion-reduce:animate-none

                sm:p-5

                2xl:p-6
              "
              style={{ animationDelay: `${120 + index * 70}ms` }}
            >
              <span
                aria-hidden="true"
                className="
                  absolute
                  left-0
                  right-0
                  top-0

                  h-0.5

                  origin-left
                  scale-x-0

                  bg-gradient-to-r
                  from-seller-gold
                  to-transparent

                  transition-transform
                  duration-500

                  group-hover:scale-x-100

                  motion-reduce:transition-none
                "
              />

              <div className="flex items-start justify-between gap-3">
                <div
                  className={[
                    "flex",
                    "h-11",
                    "w-11",
                    "shrink-0",
                    "items-center",
                    "justify-center",
                    "rounded-xl",
                    stat.iconStyle,
                    "transition-transform",
                    "duration-300",
                    "group-hover:scale-105",
                    "motion-reduce:transition-none",
                    "sm:h-12",
                    "sm:w-12",
                  ].join(" ")}
                >
                  <i
                    aria-hidden="true"
                    className={`bi ${stat.icon} text-lg`}
                  />
                </div>

                <span
                  className="
                    inline-flex
                    shrink-0
                    items-center
                    gap-1

                    rounded-full

                    border
                    border-emerald-200

                    bg-emerald-50

                    px-2
                    py-1

                    text-[10px]
                    font-black

                    text-emerald-700
                  "
                >
                  <i
                    aria-hidden="true"
                    className="bi bi-arrow-up-short text-xs"
                  />
                  {stat.change}
                </span>
              </div>

              <div className="mt-4 min-w-0">
                <p
                  className="
                    truncate

                    text-[11px]
                    font-bold

                    text-seller-muted

                    sm:text-xs
                  "
                >
                  {stat.title}
                </p>

                <div className="mt-1 flex items-baseline justify-between gap-2">
                  <p
                    className="
                      min-w-0
                      truncate

                      text-xl
                      font-black
                      tracking-tight

                      text-seller-navy

                      sm:text-2xl
                    "
                  >
                    {stat.value}
                  </p>

                  <i
                    aria-hidden="true"
                    className="
                      bi
                      bi-arrow-up-right

                      shrink-0

                      text-xs

                      text-seller-muted/50

                      transition-all
                      duration-300

                      group-hover:-translate-y-0.5
                      group-hover:translate-x-0.5
                      group-hover:text-seller-gold-deep

                      motion-reduce:transition-none
                    "
                  />
                </div>

                <p
                  className="
                    mt-1

                    text-[10px]

                    text-seller-muted

                    sm:text-[11px]
                  "
                >
                  {stat.description}
                </p>
              </div>
            </button>
          ))}
        </section>

        {/* =================================================
            PERFORMANCE + ACTIVITY
        ================================================= */}

        <section
          className="
            mb-5

            grid
            grid-cols-1
            gap-4

            xl:grid-cols-[minmax(0,1.55fr)_minmax(300px,0.85fr)]

            lg:mb-8
          "
        >
          {/* SALES OVERVIEW */}
          <div
            className={[
              cardClass,
              "p-4",
              "sm:p-5",
              "lg:p-6",
              "2xl:p-7",
              "motion-safe:animate-seller-fade-up",
              "motion-reduce:animate-none",
            ].join(" ")}
            style={{ animationDelay: "260ms" }}
          >
            <div
              className="
                flex
                flex-col
                gap-4

                sm:flex-row
                sm:items-start
                sm:justify-between
              "
            >
              <div className="min-w-0">
                <div
                  className="
                    flex
                    items-center
                    gap-2

                    text-[10px]
                    font-black
                    uppercase
                    tracking-[0.14em]

                    text-seller-gold-deep

                    sm:text-[11px]
                  "
                >
                  <span
                    aria-hidden="true"
                    className="
                      h-1.5
                      w-1.5
                      shrink-0
                      rounded-full
                      bg-seller-gold
                    "
                  />
                  Performance
                </div>

                <h3
                  className="
                    mt-1.5

                    text-lg
                    font-extrabold

                    text-seller-navy

                    sm:text-xl
                  "
                >
                  Sales Overview
                </h3>

                <p
                  className="
                    mt-1

                    text-[11px]

                    text-seller-muted

                    sm:text-xs
                  "
                >
                  Your sales activity for this week
                </p>
              </div>

              <label className="relative block w-full shrink-0 sm:w-auto">
                <span className="sr-only">Select sales period</span>
                <select
                  aria-label="Sales period"
                  defaultValue="week"
                  className="
                    min-h-10
                    w-full

                    appearance-none

                    rounded-xl

                    border
                    border-seller-border

                    bg-seller-cream

                    px-3
                    pr-9

                    text-xs
                    font-bold

                    text-seller-navy

                    outline-none

                    transition-colors
                    duration-200

                    focus:border-seller-gold
                    focus:ring-4
                    focus:ring-seller-gold/10

                    sm:w-auto
                  "
                >
                  <option value="week">This week</option>
                  <option value="month">This month</option>
                  <option value="year">This year</option>
                </select>
                <i
                  aria-hidden="true"
                  className="
                    bi
                    bi-chevron-down

                    pointer-events-none

                    absolute
                    right-3
                    top-1/2

                    -translate-y-1/2

                    text-[10px]
                    text-seller-muted
                  "
                />
              </label>
            </div>

            <div className="mt-5 flex flex-wrap items-end gap-x-4 gap-y-2">
              <div>
                <p
                  className="
                    text-2xl
                    font-black
                    tracking-tight

                    text-seller-navy

                    sm:text-3xl
                  "
                >
                  {totalSalesForChart}
                </p>
                <p
                  className="
                    mt-1

                    text-[10px]
                    text-seller-muted

                    sm:text-xs
                  "
                >
                  Total sales
                </p>
              </div>

              <span
                className="
                  mb-1

                  inline-flex
                  items-center
                  gap-1

                  rounded-full

                  border
                  border-emerald-200

                  bg-emerald-50

                  px-2.5
                  py-1

                  text-xs
                  font-bold

                  text-emerald-700
                "
              >
                <i aria-hidden="true" className="bi bi-arrow-up-short" />
                live
              </span>
            </div>

            {/* SALES CHART */}
            <div
              className="
                mt-6
                overflow-x-auto
                overscroll-x-contain
                pb-2

                scrollbar-thin
              "
            >
              <div
                className="
                  grid

                  h-52

                  min-w-[440px]

                  grid-cols-7
                  gap-2

                  sm:h-60
                  sm:min-w-0
                  sm:gap-3

                  lg:h-64

                  xl:gap-4
                "
              >
                {salesData.map((item, index) => (
                  <div
                    key={`${item.day}-${index}`}
                    className="
                      group

                      flex
                      min-w-0
                      flex-col
                      justify-end
                    "
                  >
                    <div
                      className="
                        relative

                        flex
                        min-h-0
                        flex-1

                        items-end
                        justify-center

                        rounded-t-xl

                        border-b
                        border-seller-border/70

                        bg-gradient-to-t
                        from-seller-gold/10
                        to-transparent
                      "
                    >
                      <div
                        role="tooltip"
                        className="
                          pointer-events-none

                          absolute
                          bottom-full
                          left-1/2

                          z-20

                          mb-2

                          -translate-x-1/2
                          translate-y-1

                          scale-95

                          whitespace-nowrap

                          rounded-lg

                          bg-seller-navy

                          px-2.5
                          py-1.5

                          text-[10px]
                          font-bold

                          text-white

                          opacity-0

                          shadow-seller-button

                          transition-all
                          duration-200

                          group-hover:translate-y-0
                          group-hover:scale-100
                          group-hover:opacity-100

                          motion-reduce:transition-none
                        "
                      >
                        {item.amount}
                        <span
                          aria-hidden="true"
                          className="
                            absolute
                            left-1/2
                            top-full

                            -translate-x-1/2

                            border-[4px]
                            border-transparent
                            border-t-seller-navy
                          "
                        />
                      </div>

                      <div
                        className="
                          relative

                          w-full
                          max-w-7

                          overflow-hidden

                          rounded-t-lg

                          bg-gradient-to-t
                          from-seller-navy
                          via-seller-navy-light
                          to-seller-gold

                          shadow-sm

                          transition-all
                          duration-500

                          group-hover:scale-x-110
                          group-hover:shadow-seller-gold

                          motion-reduce:transition-none

                          sm:max-w-8
                        "
                        style={{ height: `${item.value}%` }}
                      >
                        <span
                          aria-hidden="true"
                          className="
                            absolute
                            inset-x-0
                            top-0
                            h-1
                            bg-seller-gold
                          "
                        />
                      </div>
                    </div>

                    <div
                      className="
                        pt-2

                        text-center

                        text-[9px]
                        font-bold

                        text-seller-muted

                        sm:text-[10px]
                      "
                    >
                      {item.day}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* RECENT ACTIVITY */}
          <div
            className={[
              cardClass,
              "p-4",
              "sm:p-5",
              "lg:p-6",
              "2xl:p-7",
              "motion-safe:animate-seller-fade-up",
              "motion-reduce:animate-none",
            ].join(" ")}
            style={{ animationDelay: "330ms" }}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div
                  className="
                    flex
                    items-center
                    gap-2

                    text-[10px]
                    font-black
                    uppercase
                    tracking-[0.14em]

                    text-seller-gold-deep

                    sm:text-[11px]
                  "
                >
                  <span
                    aria-hidden="true"
                    className="
                      h-1.5
                      w-1.5
                      shrink-0
                      rounded-full
                      bg-seller-gold
                    "
                  />
                  Live updates
                </div>

                <h3
                  className="
                    mt-1.5

                    text-lg
                    font-extrabold

                    text-seller-navy

                    sm:text-xl
                  "
                >
                  Recent Activity
                </h3>
              </div>

              <button
                type="button"
                onClick={() => navigate("/seller/notifications")}
                className="
                  inline-flex
                  min-h-9
                  shrink-0
                  items-center
                  gap-1

                  rounded-lg

                  px-2

                  text-xs
                  font-bold

                  text-seller-gold-deep

                  transition-colors
                  duration-200

                  hover:bg-seller-gold/10

                  focus-visible:outline-none
                  focus-visible:ring-4
                  focus-visible:ring-seller-gold/15

                  motion-reduce:transition-none
                "
              >
                View all
                <i aria-hidden="true" className="bi bi-arrow-right" />
              </button>
            </div>

            <div className="mt-5">
              {activities.length === 0 ? (
                <p
                  className="
                    py-6
                    text-center
                    text-xs
                    text-seller-muted
                  "
                >
                  No recent activity.
                </p>
              ) : (
                activities.map((activity, index) => (
                  <div
                    key={`${activity.title}-${index}`}
                    className="
                      group
                      relative

                      flex
                      gap-3

                      py-3

                      first:pt-0
                      last:pb-0
                    "
                  >
                    {index !== activities.length - 1 && (
                      <span
                        aria-hidden="true"
                        className="
                          absolute

                          left-[19px]
                          top-11
                          bottom-0

                          w-px

                          bg-seller-border
                        "
                      />
                    )}

                    <div
                      className={[
                        "relative",
                        "z-10",
                        "flex",
                        "h-10",
                        "w-10",
                        "shrink-0",
                        "items-center",
                        "justify-center",
                        "rounded-xl",
                        activity.style,
                        "transition-transform",
                        "duration-300",
                        "group-hover:scale-105",
                        "motion-reduce:transition-none",
                      ].join(" ")}
                    >
                      <i
                        aria-hidden="true"
                        className={`bi ${activity.icon}`}
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <p
                        className="
                          truncate

                          text-sm
                          font-bold

                          text-seller-navy
                        "
                      >
                        {activity.title}
                      </p>

                      <p
                        className="
                          mt-0.5

                          truncate

                          text-xs

                          text-seller-muted
                        "
                      >
                        {activity.detail}
                      </p>
                    </div>

                    <time
                      className="
                        shrink-0
                        pt-0.5

                        text-[10px]
                        font-semibold

                        text-seller-muted
                      "
                    >
                      {activity.time}
                    </time>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>

        {/* =================================================
            RECENT ORDERS
        ================================================= */}

        <section
          className={[
            cardClass,
            "mb-5",
            "motion-safe:animate-seller-fade-up",
            "motion-reduce:animate-none",
            "lg:mb-8",
          ].join(" ")}
          style={{ animationDelay: "390ms" }}
          aria-label="Recent orders"
        >
          <div
            className="
              flex
              flex-col
              gap-3

              border-b
              border-seller-border

              p-4

              sm:flex-row
              sm:items-center
              sm:justify-between
              sm:p-5

              lg:p-6
            "
          >
            <div className="min-w-0">
              <div
                className="
                  flex
                  items-center
                  gap-2

                  text-[10px]
                  font-black
                  uppercase
                  tracking-[0.14em]

                  text-seller-gold-deep

                  sm:text-[11px]
                "
              >
                <span
                  aria-hidden="true"
                  className="
                    h-1.5
                    w-1.5
                    rounded-full
                    bg-seller-gold
                  "
                />
                Orders
              </div>

              <h3
                className="
                  mt-1.5

                  text-lg
                  font-extrabold

                  text-seller-navy

                  sm:text-xl
                "
              >
                Recent Orders
              </h3>
            </div>

            <button
              type="button"
              onClick={() => navigate("/seller/orders")}
              className="
                inline-flex
                min-h-10

                items-center
                justify-center
                gap-1.5

                rounded-xl

                border
                border-seller-border

                px-3.5

                text-xs
                font-bold

                text-seller-navy

                transition-all
                duration-200

                hover:border-seller-gold
                hover:bg-seller-gold/10

                focus-visible:outline-none
                focus-visible:ring-4
                focus-visible:ring-seller-gold/15

                motion-reduce:transition-none

                sm:w-auto
              "
            >
              View all
              <i aria-hidden="true" className="bi bi-arrow-right" />
            </button>
          </div>

          {recentOrders.length === 0 ? (
            <p
              className="
                p-8
                text-center
                text-xs
                text-seller-muted
              "
            >
              No recent orders yet.
            </p>
          ) : (
            <>
              {/* DESKTOP TABLE */}
              <div className="hidden md:block">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[700px]">
                    <thead>
                      <tr
                        className="
                          border-b
                          border-seller-border

                          bg-seller-cream/70
                        "
                      >
                        {[
                          "Order",
                          "Customer",
                          "Date",
                          "Amount",
                          "Status",
                        ].map((h) => (
                          <th
                            key={h}
                            scope="col"
                            className={[
                              "px-5 py-3 text-[10px] font-black uppercase tracking-wider text-seller-muted lg:px-6",
                              h === "Amount" || h === "Status"
                                ? "text-right"
                                : "text-left",
                            ].join(" ")}
                          >
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>

                    <tbody>
                      {recentOrders.map((order) => {
                        const status = getStatusConfig(order.status);

                        return (
                          <tr
                            key={order.id}
                            role="button"
                            tabIndex={0}
                            aria-label={`Open order ${order.id}`}
                            onClick={() => openOrder(order.rawId)}
                            onKeyDown={(event) =>
                              handleOrderKeyDown(event, order.rawId)
                            }
                            className="
                              group
                              cursor-pointer

                              border-b
                              border-seller-border/70

                              transition-colors
                              duration-200

                              last:border-b-0

                              hover:bg-seller-gold/5

                              focus-visible:bg-seller-gold/10
                              focus-visible:outline-none

                              motion-reduce:transition-none
                            "
                          >
                            <td className="px-5 py-4 lg:px-6">
                              <span className="text-sm font-extrabold text-seller-navy">
                                {order.id}
                              </span>
                            </td>

                            <td className="px-5 py-4">
                              <span className="text-sm font-semibold text-seller-text">
                                {order.customer}
                              </span>
                            </td>

                            <td className="px-5 py-4">
                              <span className="text-xs text-seller-muted">
                                {order.date}
                              </span>
                            </td>

                            <td className="px-5 py-4 text-right">
                              <span className="text-sm font-extrabold text-seller-navy">
                                {order.amount}
                              </span>
                            </td>

                            <td className="px-5 py-4 text-right">
                              <span
                                className={[
                                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold",
                                  status.className,
                                ].join(" ")}
                              >
                                <i
                                  aria-hidden="true"
                                  className={`bi ${status.icon}`}
                                />
                                {order.status}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* MOBILE CARDS */}
              <div className="space-y-2.5 p-3 sm:p-4 md:hidden">
                {recentOrders.map((order) => {
                  const status = getStatusConfig(order.status);

                  return (
                    <button
                      key={order.id}
                      type="button"
                      onClick={() => openOrder(order.rawId)}
                      aria-label={`Open order ${order.id} for ${order.customer}`}
                      className="
                        group

                        flex
                        w-full
                        min-h-[92px]

                        flex-col
                        gap-3

                        rounded-xl

                        border
                        border-seller-border

                        bg-seller-cream/50

                        p-3

                        text-left

                        transition-all
                        duration-200

                        hover:border-seller-gold/50
                        hover:bg-seller-gold/10

                        active:scale-[0.99]

                        focus-visible:outline-none
                        focus-visible:ring-4
                        focus-visible:ring-seller-gold/15

                        motion-reduce:transition-none
                      "
                    >
                      <div className="flex min-w-0 items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-extrabold text-seller-navy">
                            {order.id}
                          </p>
                          <p className="mt-0.5 truncate text-xs font-semibold text-seller-muted">
                            {order.customer}
                          </p>
                        </div>

                        <span
                          className={[
                            "inline-flex max-w-[120px] shrink-0 items-center gap-1.5 rounded-full border px-2 py-1 text-[9px] font-bold",
                            status.className,
                          ].join(" ")}
                        >
                          <i
                            aria-hidden="true"
                            className={`bi ${status.icon}`}
                          />
                          <span className="truncate">{order.status}</span>
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <span className="truncate text-[10px] text-seller-muted">
                          {order.date}
                        </span>
                        <span className="shrink-0 text-sm font-black text-seller-navy">
                          {order.amount}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </section>

        {/* =================================================
            TOP SELLING PRODUCTS
        ================================================= */}

        <section
          className={[
            cardClass,
            "motion-safe:animate-seller-fade-up",
            "motion-reduce:animate-none",
          ].join(" ")}
          style={{ animationDelay: "450ms" }}
          aria-label="Top selling products"
        >
          <div
            className="
              flex
              flex-col
              gap-3

              border-b
              border-seller-border

              p-4

              sm:flex-row
              sm:items-center
              sm:justify-between
              sm:p-5

              lg:p-6
            "
          >
            <div className="min-w-0">
              <div
                className="
                  flex
                  items-center
                  gap-2

                  text-[10px]
                  font-black
                  uppercase
                  tracking-[0.14em]

                  text-seller-gold-deep

                  sm:text-[11px]
                "
              >
                <span
                  aria-hidden="true"
                  className="
                    h-1.5
                    w-1.5
                    rounded-full
                    bg-seller-gold
                  "
                />
                Product performance
              </div>

              <h3
                className="
                  mt-1.5

                  text-lg
                  font-extrabold

                  text-seller-navy

                  sm:text-xl
                "
              >
                Top Selling Products
              </h3>
            </div>

            <button
              type="button"
              onClick={() => navigate("/seller/products")}
              className="
                inline-flex
                min-h-10

                items-center
                justify-center
                gap-1.5

                rounded-xl

                border
                border-seller-border

                px-3.5

                text-xs
                font-bold

                text-seller-navy

                transition-all
                duration-200

                hover:border-seller-gold
                hover:bg-seller-gold/10

                focus-visible:outline-none
                focus-visible:ring-4
                focus-visible:ring-seller-gold/15

                motion-reduce:transition-none
              "
            >
              View products
              <i aria-hidden="true" className="bi bi-arrow-right" />
            </button>
          </div>

          {topProducts.length === 0 ? (
            <p className="p-8 text-center text-xs text-seller-muted">
              No product sales data yet.
            </p>
          ) : (
            <div className="divide-y divide-seller-border">
              {topProducts.map((product) => {
                const lowStock = product.stock <= 8;

                return (
                  <div
                    key={product.name}
                    className="
                      group

                      grid

                      min-w-0

                      grid-cols-[auto_minmax(0,1fr)]

                      gap-3

                      p-4

                      transition-colors
                      duration-200

                      hover:bg-seller-gold/5

                      sm:grid-cols-[auto_minmax(0,1fr)_auto]
                      sm:items-center
                      sm:gap-4
                      sm:p-5

                      lg:grid-cols-[auto_minmax(220px,1.4fr)_minmax(90px,0.5fr)_minmax(100px,0.5fr)_auto]
                      lg:px-6

                      2xl:px-8

                      motion-reduce:transition-none
                    "
                  >
                    <div
                      className="
                        flex
                        h-8
                        w-8
                        shrink-0

                        items-center
                        justify-center

                        rounded-lg

                        bg-seller-navy

                        text-xs
                        font-black

                        text-seller-gold

                        shadow-sm

                        sm:h-9
                        sm:w-9
                      "
                    >
                      {product.rank}
                    </div>

                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className="
                          flex
                          h-10
                          w-10
                          shrink-0

                          items-center
                          justify-center

                          rounded-xl

                          border
                          border-seller-gold/20

                          bg-seller-gold/10

                          text-seller-gold-deep

                          transition-transform
                          duration-300

                          group-hover:scale-105

                          motion-reduce:transition-none

                          sm:h-11
                          sm:w-11
                        "
                      >
                        <i
                          aria-hidden="true"
                          className={`bi ${product.icon} text-lg`}
                        />
                      </div>

                      <div className="min-w-0">
                        <p
                          className="truncate text-sm font-extrabold text-seller-navy"
                          title={product.name}
                        >
                          {product.name}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-seller-muted">
                          {product.category}
                        </p>
                      </div>
                    </div>

                    <div className="hidden sm:block lg:text-center">
                      <p className="text-sm font-extrabold text-seller-navy">
                        {product.sold}
                      </p>
                      <p className="mt-0.5 text-[10px] text-seller-muted">
                        Sold
                      </p>
                    </div>

                    <div className="hidden sm:block lg:text-center">
                      <p className="text-sm font-extrabold text-seller-navy">
                        {product.revenue}
                      </p>
                      <p className="mt-0.5 text-[10px] text-seller-muted">
                        Revenue
                      </p>
                    </div>

                    <div className="col-span-2 flex items-center justify-between gap-3 sm:col-span-1">
                      <div className="min-w-0 sm:hidden">
                        <p className="truncate text-[10px] text-seller-muted">
                          {product.sold} sold · {product.revenue}
                        </p>
                      </div>

                      <div
                        className={[
                          "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[10px] font-bold",
                          lowStock
                            ? "border-rose-200 bg-rose-50 text-rose-600"
                            : "border-emerald-200 bg-emerald-50 text-emerald-700",
                        ].join(" ")}
                      >
                        <span
                          aria-hidden="true"
                          className={[
                            "h-1.5 w-1.5 rounded-full",
                            lowStock ? "bg-rose-500" : "bg-emerald-500",
                            lowStock
                              ? "motion-safe:animate-seller-pulse-soft"
                              : "",
                            "motion-reduce:animate-none",
                          ].join(" ")}
                        />
                        {product.stock} in stock
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* BOTTOM SPACE */}
        <div
          aria-hidden="true"
          className="
            h-3
            sm:h-5
            lg:h-8
            2xl:h-10
          "
        />
      </div>
    </section>
  );
};

export default SellerOverview;