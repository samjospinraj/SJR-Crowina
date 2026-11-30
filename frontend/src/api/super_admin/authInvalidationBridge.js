"use strict";

/* =========================================================
   SJR CROWNIA
   AUTH INVALIDATION BRIDGE

   FILE: src/api/super_admin/authInvalidationBridge.js

   RESPONSIBILITY
   ---------------------------------------------------------
   A single, dependency-free rendezvous point that lets the
   two super-admin API modules (`superAdminAuthApi.js` and
   `superAdminSellerApi.js`) notify the Redux layer when a
   401 invalidates the current session — WITHOUT importing
   the store or the slice (which would create a circular
   dependency).

   THE PROBLEM THIS SOLVES
   ---------------------------------------------------------
   Both APIs run `parseResponse()`. When the server returns
   401, we need three things to happen:

     1. Purge every stale token/profile from storage.
     2. Clear the Redux auth slice (token, refreshToken,
        superAdmin, mfa flags, …).
     3. Let the layout/dashboard redirect to /super-admin/login
        without re-firing any fetches.

   Step 1 lives in `sharedStorage.js`. Step 2 needs the
   Redux `dispatch`, which the API layer must not import
   (the slice already imports the API — circular).

   This bridge is the seam: the Redux layer registers a
   handler at boot; the API layer invokes it on 401. No
   circular dependency, no `window.__store` hack.

   USAGE
   ---------------------------------------------------------
   At boot (usually `store.js` or `main.jsx`):

       import { setAuthInvalidationHandler } from
         "./api/super_admin/authInvalidationBridge";
       import { logout } from
         "./redux/slices/superAdminAuthSlice";

       setAuthInvalidationHandler(() => {
         store.dispatch(logout());
       });

   In either API module, on 401:

       import { notifyAuthInvalidated } from
         "./authInvalidationBridge";

       if (response.status === 401) {
         purgeStoredAuth();                // step 1
         notifyAuthInvalidated("401");     // step 2
       }

   DESIGN NOTES
   ---------------------------------------------------------
   • The bridge holds at most ONE handler. Registering a
     second replaces the first — the intent is "the app has
     exactly one way to react to an invalidated session".
     In development, replacement is logged so accidental
     double-registration is visible.

   • `notifyAuthInvalidated()` NEVER throws. A broken
     handler (e.g. a test that forgot to clean up) cannot
     crash a request pipeline.

   • `notifyAuthInvalidated()` is re-entrancy safe. If the
     handler itself triggers an authenticated request that
     401s, the inner `notifyAuthInvalidated()` call is a
     no-op — the outer invocation is already doing the
     cleanup. Without this guard the handler can recurse
     (dispatch(logout) → POST /logout → 401 → notify →
     dispatch(logout) → …).

   • `notifyAuthInvalidated(reason?)` optionally forwards a
     short reason string ("401", "token-missing", …) to the
     handler. Zero-argument handlers are unaffected.

   • `hasAuthInvalidationHandler()` is exposed for
     diagnostics / boot-order assertions, not for branching
     logic in the API layer.

   • `resetAuthInvalidationHandler()` is exposed for tests
     so a suite can clean up between cases.

   • The bridge intentionally does NOT return a value. It's
     a fire-and-forget notification — the handler owns
     whatever cleanup it needs.

   FIXES IN THIS REVISION (round 2)
   ---------------------------------------------------------
   • 🔴 FIX (re-entrancy): `notifyAuthInvalidated()` now
     guards against re-entry with a synchronous flag. A
     handler that causes another 401 (the classic
     dispatch(logout) → POST /logout → 401 loop) can no
     longer recurse.

   • 🔴 FIX (observability): handler exceptions are still
     swallowed so the request pipeline cannot be broken,
     but they are now logged via `console.error` in
     development. Previously a broken handler failed
     silently, leaving the app stuck in a 401 loop with no
     diagnostic signal.

   • 🟡 FIX (silent replacement): `setAuthInvalidationHandler`
     now warns in development when a handler replaces an
     existing one. Accidental double-registration (HMR,
     forgetting to reset between tests) was previously
     invisible.

   • 🟢 ENHANCEMENT: `notifyAuthInvalidated(reason?)` forwards
     an optional short reason string to the handler. Fully
     backward compatible with zero-argument handlers.

   • 🟢 DOC: corrected the comment that claimed
     `getAuthHeaders()` calls `notifyAuthInvalidated()`. It
     does not — it throws `SUPER_ADMIN_TOKEN_MISSING`. The
     bridge is only invoked from `parseResponse()`'s 401
     branch.
========================================================= */

/* =========================================================
   ENVIRONMENT DETECTION
   ---------------------------------------------------------
   Duplicated in miniature here (rather than imported from
   a shared module) so the bridge remains dependency-free —
   that is its entire purpose.
========================================================= */

function isDevMode() {
  try {
    if (typeof import.meta !== "undefined" && import.meta && import.meta.env) {
      const meta = import.meta.env;
      if (typeof meta.DEV === "boolean") return meta.DEV;
      if (typeof meta.MODE === "string") return meta.MODE !== "production";
    }
  } catch {
    /* ignore */
  }
  try {
    if (typeof process !== "undefined" && process && process.env) {
      return process.env.NODE_ENV !== "production";
    }
  } catch {
    /* ignore */
  }
  return false;
}

const IS_DEV = isDevMode();

/* =========================================================
   STATE
   ---------------------------------------------------------
   A single nullable function reference. No Set, no array —
   the contract is one handler, registered once.
========================================================= */

let _handler = null;

/* Re-entrancy guard. Set while the handler is running. */
let _notifying = false;

/* =========================================================
   REGISTRATION
   ---------------------------------------------------------
   The Redux layer calls this once, at boot, before any
   authenticated request can be made. Calling again
   replaces the previous handler.
========================================================= */

/**
 * Register the callback to run when a 401 invalidates the
 * current session.
 *
 * @param {Function|null|undefined} fn
 *   A function of the form `(reason?: string) => void`.
 *   Passing `null`/`undefined`/a non-function clears the
 *   handler.
 *
 * @returns {void}
 */
export function setAuthInvalidationHandler(fn) {
  const next = typeof fn === "function" ? fn : null;

  if (IS_DEV && _handler && next && _handler !== next) {
    try {
      // eslint-disable-next-line no-console
      console.warn(
        "[authInvalidationBridge] Replacing an already-registered " +
          "auth invalidation handler. If you did not intend to " +
          "re-register, your previous logout handler will no longer run."
      );
    } catch {
      /* ignore */
    }
  }

  _handler = next;
}

/* =========================================================
   NOTIFICATION
   ---------------------------------------------------------
   Called by `parseResponse()` in both API modules on 401.
   Always safe to call — never throws, never recurses.
========================================================= */

/**
 * Invoke the registered invalidation handler, if any.
 *
 * - Never throws.
 * - No-op if no handler is registered.
 * - No-op if a notification is already in flight
 *   (re-entrancy guard).
 * - Handler errors are logged (dev) and swallowed so a
 *   broken handler cannot break the request pipeline that
 *   called it.
 *
 * @param {string} [reason]  Optional short reason
 *                           ("401", "token-missing", …).
 * @returns {void}
 */
export function notifyAuthInvalidated(reason) {
  if (typeof _handler !== "function") return;

  if (_notifying) {
    /* 🔴 Re-entrancy guard: the handler itself caused
       another 401 (e.g. dispatch(logout) → POST /logout →
       401). Do not recurse. */
    return;
  }

  _notifying = true;
  try {
    try {
      _handler(reason);
    } catch (err) {
      if (IS_DEV) {
        try {
          // eslint-disable-next-line no-console
          console.error(
            "[authInvalidationBridge] auth invalidation handler threw:",
            err
          );
        } catch {
          /* ignore */
        }
      }
    }
  } finally {
    _notifying = false;
  }
}

/* =========================================================
   DIAGNOSTICS
========================================================= */

/**
 * Whether a handler is currently registered.
 * Useful for boot-order assertions and tests.
 *
 * @returns {boolean}
 */
export function hasAuthInvalidationHandler() {
  return typeof _handler === "function";
}

/**
 * Whether a notification is currently in flight.
 * Diagnostic only — not part of the request path contract.
 *
 * @returns {boolean}
 */
export function isNotifyingAuthInvalidation() {
  return _notifying;
}

/* =========================================================
   TEST HELPERS
   ---------------------------------------------------------
   A test suite that registers a handler must clean up so
   the next suite sees a fresh bridge.
========================================================= */

/**
 * Clear the registered handler and the re-entrancy flag.
 * Intended for tests.
 *
 * @returns {void}
 */
export function resetAuthInvalidationHandler() {
  _handler = null;
  _notifying = false;
}

/* =========================================================
   DEFAULT EXPORT
   ---------------------------------------------------------
   Convenience object for consumers that prefer a single
   namespace:
       import authBridge from "./authInvalidationBridge";
       authBridge.setAuthInvalidationHandler(fn);
========================================================= */

const authInvalidationBridge = {
  setAuthInvalidationHandler,
  notifyAuthInvalidated,
  hasAuthInvalidationHandler,
  isNotifyingAuthInvalidation,
  resetAuthInvalidationHandler,
};

export default authInvalidationBridge;