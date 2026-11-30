// src/layouts/super_admin/SuperAdminLayout.jsx
import React, {
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import "bootstrap-icons/font/bootstrap-icons.css";

import SuperAdminSidebar from "../SuperAdminSidebar";
import SuperAdminHeader from "../SuperAdminHeader";

import {
  selectSuperAdminHydrated,
  selectIsSuperAdminReady,
} from "../../../redux/super_admin/slices/superAdminAuthSlice";

const LayoutLoading = () => (
  <div
    role="status"
    aria-live="polite"
    aria-label="Loading session"
    className="flex min-h-dvh w-full items-center justify-center bg-seller-cream"
  >
    <div className="flex flex-col items-center gap-4 text-seller-navy">
      <span
        aria-hidden="true"
        className="inline-block h-8 w-8 animate-spin rounded-full border-2 border-current border-t-transparent"
      />
      <p className="text-sm font-medium">Loading session…</p>
    </div>
  </div>
);

const InlineLoading = () => (
  <div
    role="status"
    aria-live="polite"
    aria-label="Loading page"
    className="flex min-h-[40vh] w-full items-center justify-center"
  >
    <span
      aria-hidden="true"
      className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-seller-navy/40 border-t-seller-navy"
    />
  </div>
);

class LayoutErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("[SuperAdminLayout] route error", error, info);
  }

  handleReset = () => {
    this.setState({ error: null });
  };

  render() {
    if (this.state.error) {
      return (
        <div
          role="alert"
          className="flex min-h-[60vh] w-full flex-col items-center justify-center gap-3 px-4 py-10 text-center animate-seller-fade-in"
        >
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-seller-danger-100 text-seller-danger-700">
            <i
              aria-hidden="true"
              className="bi bi-exclamation-triangle text-2xl"
            />
          </div>
          <h1 className="text-base font-black text-seller-navy">
            Something went wrong
          </h1>
          <p className="max-w-sm text-xs text-seller-text-faint">
            The page you tried to open hit an unexpected error. You can
            retry, or go back to the dashboard.
          </p>
          <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={this.handleReset}
              className="inline-flex items-center gap-1.5 rounded-lg border border-seller-border bg-white px-3 py-1.5 text-[11px] font-semibold text-seller-navy shadow-sm transition-all hover:border-seller-gold-400/60 hover:bg-seller-surface-soft active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-300/60"
            >
              <i aria-hidden="true" className="bi bi-arrow-clockwise" />
              Try again
            </button>
            <Link
              to="/super-admin/dashboard"
              className="inline-flex items-center gap-1.5 rounded-lg border border-seller-navy bg-seller-navy px-3 py-1.5 text-[11px] font-semibold text-white shadow-sm transition-all hover:bg-seller-navy-light active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-300/60"
            >
              <i aria-hidden="true" className="bi bi-house-door" />
              Back to dashboard
            </Link>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const SuperAdminLayout = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const navigate = useNavigate();
  const location = useLocation();

  const hydrated = useSelector(selectSuperAdminHydrated);
  const isReady = useSelector(selectIsSuperAdminReady);

  const mainRef = useRef(null);

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const main = mainRef.current;
    if (!main) return;
    try {
      main.focus({ preventScroll: true });
    } catch {
      main.focus();
    }
  }, [location.pathname]);

  const handleOpenSidebar = useCallback(() => {
    setSidebarOpen(true);
  }, []);

  const handleCloseSidebar = useCallback(() => {
    setSidebarOpen(false);
  }, []);

  const handleSearch = useCallback(
    (term) => {
      const q = String(term || "").trim();
      const onSellers = location.pathname === "/super-admin/sellers";

      if (onSellers) {
        const params = new URLSearchParams(location.search);
        const had = params.get("q") || "";
        if (q) params.set("q", q);
        else params.delete("q");
        if (had === q) return;
        
        const next = params.toString();
        const target = `/super-admin/sellers${next ? `?${next}` : ""}`;
        if (`${location.pathname}${location.search}` === target) return;
        
        navigate(target, { replace: true });
        return;
      }

      if (!q) return;
      navigate(
        `/super-admin/sellers?q=${encodeURIComponent(q)}`,
        { replace: true }
      );
    },
    [navigate, location.pathname, location.search]
  );

  const handleNotificationsClick = useCallback(() => {
    if (import.meta.env?.DEV) {
      console.debug("[SuperAdminLayout] notifications click (reserved)");
    }
  }, []);

  if (!hydrated || !isReady) {
    return <LayoutLoading />;
  }

  return (
    /* ✅ FIX: Standard flex shell layout */
    <div className="flex h-dvh w-full overflow-hidden bg-seller-cream">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[200] focus:inline-flex focus:items-center focus:gap-1.5 focus:rounded-lg focus:bg-seller-navy focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-white focus:shadow-seller-lg"
      >
        <i aria-hidden="true" className="bi bi-arrow-down-circle" />
        Skip to content
      </a>

      {/* Sidebar sits on the left and is relative to the flex shell */}
      <SuperAdminSidebar
        open={sidebarOpen}
        onClose={handleCloseSidebar}
      />

      {/* Main Content Column - scrolls independently */}
      <div className="flex w-full min-w-0 flex-1 flex-col overflow-hidden">
        <SuperAdminHeader
          onOpenSidebar={handleOpenSidebar}
          notificationsCount={0}
          onNotificationsClick={handleNotificationsClick}
          onSearch={handleSearch}
        />

        <main
          id="main-content"
          ref={mainRef}
          tabIndex={-1}
          className="w-full min-w-0 flex-1 overflow-y-auto scroll-mt-16 p-4 sm:p-6 lg:p-8 focus:outline-none"
        >
          <div className="mx-auto w-full max-w-[1600px]">
            <LayoutErrorBoundary key={location.pathname}>
              <Suspense fallback={<InlineLoading />}>
                <div
                  key={location.pathname}
                  className="w-full animate-seller-fade-in motion-reduce:animate-none"
                >
                  <Outlet />
                </div>
              </Suspense>
            </LayoutErrorBoundary>
          </div>
        </main>
      </div>
    </div>
  );
};

export default SuperAdminLayout;