"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN PROVIDER GATE

   FILE:
   src/contexts/admin/AdminProviderGate.jsx

   See the original doc block — unchanged.
========================================================= */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { AdminProvider, useAdmin } from "./AdminContext";
import { SocketProvider } from "../socket/SocketProvider";

/* =========================================================
   CONSTANTS
========================================================= */

const BOOTSTRAP_TIMEOUT_MS = 10_000;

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
  return false;
})();

/* =========================================================
   LOADING SHELL
========================================================= */

function BootstrapLoading({ label = "Restoring admin session…" }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      className="flex min-h-screen items-center justify-center bg-slate-50"
    >
      <div className="flex flex-col items-center gap-3">
        <div
          className="h-8 w-8 animate-spin rounded-full border-2 border-slate-200 border-t-slate-700 motion-reduce:animate-none"
          aria-hidden="true"
        />
        <p className="text-sm text-slate-500">{label}</p>
      </div>
    </div>
  );
}

/* =========================================================
   ERROR SHELL
========================================================= */

function BootstrapError({ message, onRetry, retrying }) {
  return (
    <div
      role="alert"
      className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-50 px-4 text-center"
    >
      <h2 className="text-lg font-semibold text-slate-800">
        Could not restore admin session
      </h2>
      <p className="max-w-md text-sm text-slate-500">
        {message || "The server did not respond. Please try again."}
      </p>
      <button
        type="button"
        onClick={onRetry}
        disabled={retrying}
        className="inline-flex items-center rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-all duration-200 hover:bg-slate-900 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {retrying ? "Retrying…" : "Try again"}
      </button>
    </div>
  );
}

/* =========================================================
   BOOTSTRAP
========================================================= */

function AdminBootstrap({ children }) {
  const {
    token,
    admin,
    authStatus,
    loading,
    fetchMe,
    clearAdminSession,
  } = useAdmin();

  const [phase, setPhase] = useState("idle");
  const [error, setError] = useState(null);
  const [retrying, setRetrying] = useState(false);

  const bootstrappedForTokenRef = useRef(null);
  const lastSeenTokenRef = useRef(null);
  const mountedRef = useRef(true);
  const inFlightRef = useRef(false);

  /* -------------------------------------------------------
     MOUNT LIFECYCLE
  ------------------------------------------------------- */

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      inFlightRef.current = false;
    };
  }, []);

  /* -------------------------------------------------------
     RESET WHEN TOKEN CHANGES
  ------------------------------------------------------- */

  useEffect(() => {
    if (lastSeenTokenRef.current !== token) {
      lastSeenTokenRef.current = token;
      /* New token → allow bootstrap again. */
      bootstrappedForTokenRef.current = null;
      if (phase === "error") {
        setPhase("idle");
        setError(null);
      }
    }
  }, [token, phase]);

  /* -------------------------------------------------------
     RUN BOOTSTRAP (idempotent)
  ------------------------------------------------------- */

  const runBootstrap = useCallback(
    async ({ reason } = {}) => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;

      setError(null);
      setPhase("booting");

      let timeoutHandle = null;

      const timeoutPromise = new Promise((_, reject) => {
        timeoutHandle = setTimeout(() => {
          reject(
            Object.assign(new Error("Bootstrap timed out."), {
              code: "ADMIN_BOOTSTRAP_TIMEOUT",
              status: 408,
            })
          );
        }, BOOTSTRAP_TIMEOUT_MS);
      });

      try {
        const result = await Promise.race([fetchMe(), timeoutPromise]);

        if (!mountedRef.current) return;

        if (!result) {
          clearAdminSession();
          setPhase("ready");
          return;
        }

        setPhase("ready");
      } catch (err) {
        if (!mountedRef.current) return;

        const status = Number.isInteger(err?.status) ? err.status : 500;
        const code = err?.code || "ADMIN_BOOTSTRAP_FAILED";

        if (
          status === 401 ||
          status === 403 ||
          code === "ADMIN_REFRESH_TOKEN_MISSING" ||
          code === "ADMIN_NOT_AUTHENTICATED" ||
          code === "ADMIN_TOKEN_EXPIRED" ||
          code === "ADMIN_INVALID_CREDENTIALS"
        ) {
          clearAdminSession();
          setPhase("ready");
          return;
        }

        setError(err?.message || "Failed to restore admin session.");
        setPhase("error");
      } finally {
        if (timeoutHandle) clearTimeout(timeoutHandle);
        inFlightRef.current = false;

        if (IS_DEV) {
          // eslint-disable-next-line no-console
          console.debug("[AdminProviderGate] bootstrap finished:", {
            reason,
          });
        }
      }
    },
    [fetchMe, clearAdminSession]
  );

  /* -------------------------------------------------------
     BOOTSTRAP TRIGGER
  ------------------------------------------------------- */

  useEffect(() => {
    if (loading) return;
    if (authStatus === "idle" || authStatus === "pending") return;

    if (!token) {
      bootstrappedForTokenRef.current = null;
      setPhase("ready");
      return;
    }

    if (admin) {
      bootstrappedForTokenRef.current = token;
      setPhase("ready");
      return;
    }

    if (bootstrappedForTokenRef.current === token) {
      if (phase === "idle" || phase === "booting") setPhase("ready");
      return;
    }

    bootstrappedForTokenRef.current = token;
    runBootstrap({ reason: "token-without-admin" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, admin, loading, authStatus]);

  /* -------------------------------------------------------
     MANUAL RETRY
  ------------------------------------------------------- */

  const handleRetry = useCallback(async () => {
    if (!token) {
      setPhase("ready");
      return;
    }
    setRetrying(true);
    try {
      bootstrappedForTokenRef.current = null;
      await runBootstrap({ reason: "manual-retry" });
    } finally {
      if (mountedRef.current) setRetrying(false);
    }
  }, [token, runBootstrap]);

  /* -------------------------------------------------------
     RENDER
  ------------------------------------------------------- */

  if (loading || phase === "booting") {
    return <BootstrapLoading />;
  }

  if (phase === "error") {
    return (
      <BootstrapError
        message={error}
        onRetry={handleRetry}
        retrying={retrying}
      />
    );
  }

  return children;
}

/* =========================================================
   PROVIDER GATE
========================================================= */

export default function AdminProviderGate({ children }) {
  const content = useMemo(
    () => <AdminBootstrap>{children}</AdminBootstrap>,
    [children]
  );

  return (
    <AdminProvider>
      <SocketProvider role="admin">{content}</SocketProvider>
    </AdminProvider>
  );
}

AdminProviderGate.displayName = "AdminProviderGate";