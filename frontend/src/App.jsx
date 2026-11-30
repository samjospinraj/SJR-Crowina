"use strict";

/* =========================================================
   SJR CROWNIA
   APPLICATION ROOT

   FILE: src/App.jsx
========================================================= */

import React, {
  Suspense,
  lazy,
  useMemo,
  useEffect,
  useRef,
  useCallback,
  Component,
} from "react";

import {
  Route,
  Routes,
  Navigate,
  useLocation,
  useNavigate,
} from "react-router-dom";

import { useDispatch } from "react-redux";

/* =========================================================
   GLOBAL CONTEXTS
========================================================= */

import { AuthProvider } from "./contexts/AuthContext";
import { CartProvider } from "./contexts/CartContext";
import { OrderProvider } from "./contexts/OrderContext";
import { WalletProvider } from "./contexts/WalletContext";
/* ✅ FIX: Added WishlistProvider import */
import { WishlistProvider } from "./contexts/WishlistContext";
import { CoinProvider } from "./contexts/CoinContext";
import { GiftCardProvider } from "./contexts/GiftCardContext";
import { NotificationProvider } from "./contexts/NotificationContext";

/* =========================================================
   SELLER + ADMIN CONTEXTS
========================================================= */

import { SellerProvider } from "./contexts/seller/SellerContext";
import { SocketProvider } from "./contexts/socket/SocketProvider";
import AdminProviderGate from "./contexts/admin/AdminProviderGate";

/* =========================================================
   REDUX ACTIONS
========================================================= */

import { logout as logoutSellerAuth } from "./redux/seller/slices/sellerAuthSlice";

/* =========================================================
   UI — TOAST HOST
========================================================= */

import ToastHost from "./components/ui/ToastHost";

/* =========================================================
   ROUTER (lazy — everything under it is code-split)
========================================================= */

const AppRouter = lazy(() => import("./routes/AppRouter"));
const AdminRoutes = lazy(() => import("./routes/AdminRoutes"));

/* Moderator + super-admin route trees */
const ModeratorRoutes = lazy(() => import("./routes/ModeratorRoutes"));
const SuperAdminRoutes = lazy(() => import("./routes/SuperAdminRoutes"));
const DeliveryRoutes = lazy(() => import("./routes/DeliveryRoutes"));
const SupportRoutes = lazy(() => import("./routes/SupportRoutes"));
const WarehouseRoutes = lazy(() => import("./routes/WarehouseRoutes"));
const FinanceRoutes = lazy(() => import("./routes/FinanceRoutes"));
const MarketingRoutes = lazy(() => import("./routes/MarketingRoutes"));

/* =========================================================
   ENVIRONMENT
========================================================= */

function isDev() {
  try {
    if (typeof import.meta !== "undefined" && import.meta && import.meta.env) {
      if (typeof import.meta.env.DEV === "boolean") return import.meta.env.DEV;
      if (typeof import.meta.env.MODE === "string") return import.meta.env.MODE !== "production";
    }
  } catch {}
  try {
    if (typeof process !== "undefined" && process && process.env && typeof process.env.NODE_ENV === "string") {
      return process.env.NODE_ENV !== "production";
    }
  } catch {}
  return false;
}

const IS_DEV = isDev();

/* =========================================================
   DEV-ONLY NAVIGATION TRIPWIRE
========================================================= */

if (IS_DEV && typeof window !== "undefined" && window.history) {
  try {
    const wrapHistory = (method) => {
      const original = window.history[method];
      if (typeof original !== "function") return;

      window.history[method] = function patched(state, title, url) {
        try {
          if (typeof url === "string") {
            const parsed = new URL(url, window.location.origin);
            if (parsed.pathname.startsWith("/api/")) {
              console.error(
                "[App] Navigation to an /api/* path detected!",
                `\n  target:     ${url}`,
                `\n  pathname:   ${parsed.pathname}`,
                `\n  This URL belongs to an Axios request, not the router.`,
                `\n  You almost certainly passed adminApiClient.BASE_URL`,
                `\n  to navigate() / <Navigate to={...}>.`,
                `\n  Correct usage:  navigate("/admin/login?next=...")`
              );
            }
          }
        } catch {}
        return original.apply(this, arguments);
      };
    };

    wrapHistory("pushState");
    wrapHistory("replaceState");
  } catch {}
}

/* =========================================================
   COMPOSE PROVIDERS
========================================================= */

function buildProviderTree(providers, children) {
  return providers.reduceRight(
    (child, [Provider, props = {}]) => <Provider {...props}>{child}</Provider>,
    children
  );
}

/* =========================================================
   PROVIDER ORDER ASSERTION (dev only)
========================================================= */

const __validatedProviderArrays = new WeakSet();

function assertProviderOrder(providers) {
  if (!IS_DEV) return;
  if (!Array.isArray(providers)) return;
  if (__validatedProviderArrays.has(providers)) return;
  __validatedProviderArrays.add(providers);

  const names = providers.map(([Provider]) => Provider?.displayName || Provider?.name || "(anonymous)");
  const violations = [];

  const expect = (a, b) => {
    const ai = names.indexOf(a);
    const bi = names.indexOf(b);
    if (ai === -1 || bi === -1) return;
    if (ai > bi) violations.push(`"${a}" must come BEFORE "${b}"`);
  };

  expect("AuthProvider", "CartProvider");
  expect("AuthProvider", "OrderProvider");
  expect("AuthProvider", "WalletProvider");
  expect("SellerProvider", "SocketProvider");
  expect("NotificationProvider", "SellerProvider");
  expect("AuthProvider", "SellerProvider");

  if (violations.length > 0) {
    console.warn(
      "[App] Provider order violations:\n  - " +
        violations.join("\n  - ") +
        `\nCurrent order: ${names.join(" → ")}`
    );
  }
}

/* =========================================================
   AUTH-BOOTSTRAP ENDPOINT GUARD
========================================================= */

const AUTH_BOOTSTRAP_PREFIXES = Object.freeze([
  "/auth/login",
  "/auth/refresh",
  "/auth/logout",
]);

function isAuthBootstrapEndpoint(endpoint) {
  if (!endpoint) return false;
  const p = String(endpoint);
  return AUTH_BOOTSTRAP_PREFIXES.some(
    (bp) => p === bp || p.startsWith(`${bp}/`) || p.startsWith(`${bp}?`)
  );
}

/* =========================================================
   ROUTE LOADING SKELETON
========================================================= */

function RouteLoadingFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading application"
      className="min-h-screen w-full bg-slate-50 px-4 py-6 sm:px-6 lg:px-8"
    >
      <div aria-hidden="true" className="fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden bg-transparent">
        <div className="h-full w-1/3 origin-left animate-[loading-bar_1.4s_ease-in-out_infinite] bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500 motion-reduce:animate-none" />
      </div>

      <div className="mx-auto max-w-7xl">
        <div className="mb-8 flex items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="h-7 w-48 animate-pulse rounded-lg bg-slate-200 motion-reduce:animate-none" />
            <div className="h-4 w-64 animate-pulse rounded-md bg-slate-200/70 motion-reduce:animate-none" />
          </div>
          <div className="h-10 w-10 animate-pulse rounded-full bg-slate-200 motion-reduce:animate-none" />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-3 h-4 w-24 animate-pulse rounded bg-slate-200 motion-reduce:animate-none" />
              <div className="mb-2 h-8 w-32 animate-pulse rounded bg-slate-200 motion-reduce:animate-none" />
              <div className="h-3 w-20 animate-pulse rounded bg-slate-200/70 motion-reduce:animate-none" />
            </div>
          ))}
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
            <div className="mb-4 h-5 w-40 animate-pulse rounded bg-slate-200 motion-reduce:animate-none" />
            <div className="flex h-56 items-end gap-2">
              {[40, 65, 30, 80, 55, 70, 45, 60, 75, 50].map((h, i) => (
                <div
                  key={i}
                  className="flex-1 animate-pulse rounded-t-md bg-gradient-to-t from-indigo-200 to-indigo-100 motion-reduce:animate-none"
                  style={{ height: `${h}%` }}
                />
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 h-5 w-32 animate-pulse rounded bg-slate-200 motion-reduce:animate-none" />
            <ul className="space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <li key={i} className="flex items-center gap-3">
                  <div className="h-9 w-9 animate-pulse rounded-full bg-slate-200 motion-reduce:animate-none" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3 w-3/4 animate-pulse rounded bg-slate-200 motion-reduce:animate-none" />
                    <div className="h-2.5 w-1/2 animate-pulse rounded bg-slate-200/70 motion-reduce:animate-none" />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <span className="sr-only">Loading, please wait…</span>
    </div>
  );
}

/* =========================================================
   ROUTER ERROR BOUNDARY
========================================================= */

class RouterErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null, resetKey: 0 };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    this.report(error, info);
  }

  report(error, info) {
    if (IS_DEV) console.error("[RouterErrorBoundary]", error, info);
    try {
      if (typeof window !== "undefined" && typeof window.__SJR_REPORT_ERROR__ === "function") {
        window.__SJR_REPORT_ERROR__({
          source: "RouterErrorBoundary",
          error: { name: error?.name, message: error?.message, stack: error?.stack },
          componentStack: info?.componentStack,
          url: typeof window !== "undefined" ? window.location.href : undefined,
        });
      }
    } catch {}
  }

  handleReset = () => {
    this.setState((s) => ({ error: null, resetKey: s.resetKey + 1 }));
  };

  handleReload = () => {
    if (typeof window !== "undefined") window.location.reload();
  };

  render() {
    if (this.state.error) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
            <div className="mb-5 flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-rose-100 text-rose-600">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-5 w-5"
                  aria-hidden="true"
                >
                  <path d="M12 9v4" />
                  <path d="M12 17h.01" />
                  <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                </svg>
              </span>
              <div>
                <h1 className="text-lg font-semibold text-slate-900">Something went wrong</h1>
                <p className="text-sm text-slate-500">This screen hit an unexpected error.</p>
              </div>
            </div>

            <div className="mb-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={this.handleReset}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition-all duration-200 hover:bg-indigo-700 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 active:scale-[0.98]"
              >
                Try again
              </button>
              <button
                type="button"
                onClick={this.handleReload}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm transition-all duration-200 hover:bg-slate-50 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 focus-visible:ring-offset-2 active:scale-[0.98]"
              >
                Reload page
              </button>
            </div>

            {IS_DEV && (
              <pre className="max-h-64 overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700">
                {this.state.error?.stack || this.state.error?.message || String(this.state.error)}
              </pre>
            )}
          </div>
        </div>
      );
    }

    return <React.Fragment key={this.state.resetKey}>{this.props.children}</React.Fragment>;
  }
}

/* =========================================================
   SELLER SESSION WATCHER
========================================================= */

function SellerSessionWatcher() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const pathRef = useRef(typeof window !== "undefined" ? window.location.pathname : "/");

  useEffect(() => {
    if (typeof window === "undefined") return undefined;

    const handler = (event) => {
      const detail = event?.detail || {};
      const endpoint = String(detail.endpoint || "");

      if (isAuthBootstrapEndpoint(endpoint)) {
        if (IS_DEV) console.warn("[SellerSessionWatcher] ignored bootstrap 401:", endpoint, detail.code);
        return;
      }

      try {
        dispatch(logoutSellerAuth());
      } catch {}

      const current = pathRef.current || "/";
      if (!current.startsWith("/seller/login")) {
        try {
          navigate("/seller/login", { replace: true });
        } catch {}
      }

      if (IS_DEV) console.warn("[SellerSessionWatcher] session expired:", endpoint, detail.code);
    };

    window.addEventListener("sjr:seller-session-expired", handler);
    return () => window.removeEventListener("sjr:seller-session-expired", handler);
  }, [navigate, dispatch]);

  return null;
}

/* =========================================================
   ADMIN SESSION WATCHER
========================================================= */

function AdminSessionWatcher() {
  const navigate = useNavigate();
  const location = useLocation();

  const pathRef = useRef(location.pathname + location.search);
  useEffect(() => {
    pathRef.current = location.pathname + location.search;
  }, [location.pathname, location.search]);

  const handlingRef = useRef(false);

  const goToLogin = useCallback(
    (from) => {
      try {
        navigate(`/admin/login?next=${encodeURIComponent(from || "/admin/dashboard")}`, { replace: true });
      } catch {}
    },
    [navigate]
  );

  useEffect(() => {
    if (typeof window === "undefined") return undefined;

    const handler = (event) => {
      const detail = event?.detail || {};
      const endpoint = String(detail.endpoint || "");

      if (!endpoint) return;

      if (isAuthBootstrapEndpoint(endpoint)) {
        if (IS_DEV) console.warn("[AdminSessionWatcher] ignored bootstrap 401:", endpoint, detail.code);
        return;
      }

      if (pathRef.current.startsWith("/admin/login")) return;

      if (handlingRef.current) return;
      handlingRef.current = true;

      const from = pathRef.current || "/admin/dashboard";
      goToLogin(from);

      window.setTimeout(() => {
        handlingRef.current = false;
      }, 1000);

      if (IS_DEV) console.warn("[AdminSessionWatcher] session expired:", endpoint, detail.code);
    };

    window.addEventListener("sjr:admin-session-expired", handler);
    return () => window.removeEventListener("sjr:admin-session-expired", handler);
  }, [goToLogin]);

  return null;
}

/* =========================================================
   PROVIDER LIST
========================================================= */

function useGlobalProviders() {
  return useMemo(
    () => [
      [AuthProvider, {}],
      [CartProvider, {}],
      [OrderProvider, {}],
      [WalletProvider, {}],
      /* ✅ FIX: Added WishlistProvider to the stack */
      [WishlistProvider, {}],
      [CoinProvider, {}],
      [GiftCardProvider, {}],
      [NotificationProvider, {}],
      [SellerProvider, {}],
      [SocketProvider, {}],
    ],
    []
  );
}

/* =========================================================
   APP ROUTES
========================================================= */

function AppRoutes() {
  return (
    <Routes>
      <Route
        path="/admin/*"
        element={
          <AdminProviderGate>
            <Suspense fallback={<RouteLoadingFallback />}>
              <AdminRoutes />
            </Suspense>
          </AdminProviderGate>
        }
      />

      <Route
        path="/moderator/*"
        element={
          <SocketProvider role="moderator">
            <Suspense fallback={<RouteLoadingFallback />}>
              <ModeratorRoutes />
            </Suspense>
          </SocketProvider>
        }
      />

      <Route
        path="/super-admin/*"
        element={
          <SocketProvider role="super_admin">
            <Suspense fallback={<RouteLoadingFallback />}>
              <SuperAdminRoutes />
            </Suspense>
          </SocketProvider>
        }
      />

      <Route
        path="/delivery/*"
        element={
          <Suspense fallback={<RouteLoadingFallback />}>
            <DeliveryRoutes />
          </Suspense>
        }
      />

      <Route
        path="/support/*"
        element={
          <Suspense fallback={<RouteLoadingFallback />}>
            <SupportRoutes />
          </Suspense>
        }
      />

      <Route
        path="/warehouse/*"
        element={
          <Suspense fallback={<RouteLoadingFallback />}>
            <WarehouseRoutes />
          </Suspense>
        }
      />

      <Route
        path="/inventory/*"
        element={<Navigate to="/warehouse/inventory" replace />}
      />

      <Route
        path="/finance/*"
        element={
          <Suspense fallback={<RouteLoadingFallback />}>
            <FinanceRoutes />
          </Suspense>
        }
      />

      <Route
        path="/marketing/*"
        element={
          <Suspense fallback={<RouteLoadingFallback />}>
            <MarketingRoutes />
          </Suspense>
        }
      />

      <Route
        path="/market/*"
        element={<Navigate to="/marketing" replace />}
      />

      <Route
        path="/*"
        element={
          <Suspense fallback={<RouteLoadingFallback />}>
            <AppRouter />
          </Suspense>
        }
      />
    </Routes>
  );
}

/* =========================================================
   APPLICATION ROOT
========================================================= */

const App = () => {
  const providers = useGlobalProviders();

  if (IS_DEV) {
    assertProviderOrder(providers);
  }

  const withProviders = useMemo(
    () =>
      buildProviderTree(
        providers,
        <RouterErrorBoundary>
          <SellerSessionWatcher />
          <AdminSessionWatcher />
          <AppRoutes />
          <ToastHost />
        </RouterErrorBoundary>
      ),
    [providers]
  );

  return withProviders;
};

export default App;