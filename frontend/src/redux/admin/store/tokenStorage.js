"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN TOKEN STORAGE

   FILE:
   src/redux/store/admin/tokenStorage.js

   MODULE SYSTEM
   ---------------------------------------------------------
   ESM ONLY. Vite serves this to the browser as a module:

       ✅  import tokenStorage from "./tokenStorage";
       ✅  export default tokenStorage;
       ✅  export { ACCESS_TOKEN_KEY, REFRESH_TOKEN_KEY };

       ❌  const x = require("...");
       ❌  module.exports = ...

   RESPONSIBILITY
   ---------------------------------------------------------
   • Single source of truth for admin tokens + cached admin.
   • Backed by localStorage, with a safe in-memory fallback
     for SSR, private-mode Safari, disabled storage, or
     quota-exceeded writes.
   • Emits `sjr:admin-tokens-changed` on every mutation so
     Redux slices and <AdminSessionWatcher /> can react.
   • Never throws — every operation degrades gracefully.
   • Bridges legacy key namespaces (`sjr_crownia_admin_token`
     etc.) so `AdminContext.jsx` and `adminApiClient.js`
     always agree on the current session.

   KEYS
   ---------------------------------------------------------
   Canonical (primary, written first, read first):
     sjr.admin.accessToken
     sjr.admin.refreshToken
     sjr.admin.admin          (JSON-serialized admin record)

   Compatibility (written through, read as fallback):
     sjr_crownia_admin_token
     sjr_crownia_admin

   USAGE
   ---------------------------------------------------------
   import tokenStorage from "./tokenStorage";

   tokenStorage.setAccessToken("...");
   tokenStorage.getAccessToken();      // string | null
   tokenStorage.setRefreshToken("...");
   tokenStorage.getRefreshToken();     // string | null
   tokenStorage.setAdmin({ id, role });
   tokenStorage.getAdmin();            // object | null
   tokenStorage.clear();               // wipes everything
   tokenStorage.isAuthenticated();     // boolean

   // React to changes:
   const off = tokenStorage.subscribe(({ type }) => { ... });
========================================================= */

/* =========================================================
   CONSTANTS
========================================================= */

export const ACCESS_TOKEN_KEY = "sjr.admin.accessToken";
export const REFRESH_TOKEN_KEY = "sjr.admin.refreshToken";
export const ADMIN_KEY = "sjr.admin.admin";

/* Legacy / context-owned keys — same session, different
   namespace. Written through on every mutation so both the
   context and the API client see the same token. */
export const LEGACY_ACCESS_TOKEN_KEY = "sjr_crownia_admin_token";
export const LEGACY_ADMIN_KEY = "sjr_crownia_admin";

/* Other admin-token keys floating around older builds.
   Read-only — never written, only cleared. */
const STALE_TOKEN_KEYS = Object.freeze([
    "adminToken",
    "admin_token",
    "adminAccessToken",
    "admin_access_token",
    "adminJwt",
    "admin_jwt",
]);

const STALE_ADMIN_KEYS = Object.freeze([
    "adminUser",
    "admin_user",
    "currentAdmin",
    "current_admin",
    "sjr_crownia_admin_user",
]);

const TOKENS_CHANGED_EVENT = "sjr:admin-tokens-changed";

/* =========================================================
   STORAGE BACKEND
   ---------------------------------------------------------
   Prefer window.localStorage. Fall back to an in-memory Map
   when:
     • running in SSR (no window)
     • localStorage access throws (Safari private mode)
     • a write throws QuotaExceededError

   The fallback is intentionally not persisted — it only
   keeps the app alive for the current page lifetime.
========================================================= */

const memoryStore = new Map();

/* Cache the localStorage probe result once per page load.
   `undefined` = not probed yet; `null` = not available;
   otherwise the localStorage object. */
let lsCache;

function safeLocalStorage() {
    if (lsCache !== undefined) return lsCache;

    try {
        if (typeof window === "undefined") {
            lsCache = null;
            return null;
        }
        const ls = window.localStorage;
        if (!ls) {
            lsCache = null;
            return null;
        }

        /* Probe — Safari private mode throws on setItem. */
        const probeKey = "__sjr_probe__";
        ls.setItem(probeKey, "1");
        ls.removeItem(probeKey);

        lsCache = ls;
        return ls;
    } catch {
        lsCache = null;
        return null;
    }
}

/* Re-probe after a write failure — storage may have been
   disabled at runtime (user clicked "block storage"). */
function invalidateLsCache() {
    lsCache = undefined;
}

const backend = {
    get(key) {
        const ls = safeLocalStorage();
        if (ls) {
            try {
                const value = ls.getItem(key);
                if (value !== null && value !== undefined) return value;
            } catch {
                invalidateLsCache();
            }
        }
        return memoryStore.has(key) ? memoryStore.get(key) : null;
    },

    set(key, value) {
        const ls = safeLocalStorage();
        if (ls) {
            try {
                ls.setItem(key, value);
                return;
            } catch {
                invalidateLsCache();
            }
        }
        memoryStore.set(key, value);
    },

    remove(key) {
        const ls = safeLocalStorage();
        if (ls) {
            try {
                ls.removeItem(key);
            } catch {
                invalidateLsCache();
            }
        }
        memoryStore.delete(key);
    },

    clearAll() {
        const ls = safeLocalStorage();
        if (ls) {
            try {
                const keys = [
                    ACCESS_TOKEN_KEY,
                    REFRESH_TOKEN_KEY,
                    ADMIN_KEY,
                    LEGACY_ACCESS_TOKEN_KEY,
                    LEGACY_ADMIN_KEY,
                    ...STALE_TOKEN_KEYS,
                    ...STALE_ADMIN_KEYS,
                ];
                for (const key of keys) {
                    try {
                        ls.removeItem(key);
                    } catch {
                        /* ignore individual key */
                    }
                }
            } catch {
                invalidateLsCache();
            }
        }
        memoryStore.clear();
    },
};

/* =========================================================
   CHANGE EVENT BUS
   ---------------------------------------------------------
   Subscribers are notified on every token/admin mutation.
   Also dispatches a DOM CustomEvent so non-Redux listeners
   (e.g. an <AdminSessionWatcher />) can react.
========================================================= */

const listeners = new Set();

function emitChange(payload) {
    for (const fn of listeners) {
        try {
            fn(payload);
        } catch {
            /* Never let a listener break the store. */
        }
    }

    try {
        if (
            typeof window !== "undefined" &&
            typeof window.dispatchEvent === "function"
        ) {
            window.dispatchEvent(
                new CustomEvent(TOKENS_CHANGED_EVENT, { detail: payload })
            );
        }
    } catch {
        /* ignore */
    }
}

/* =========================================================
   JSON HELPERS
========================================================= */

function safeParseJson(raw) {
    if (!raw) return null;
    try {
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === "object" ? parsed : null;
    } catch {
        return null;
    }
}

function safeStringifyJson(value) {
    try {
        return JSON.stringify(value);
    } catch {
        return null;
    }
}

/* =========================================================
   ADMIN RECORD SANITIZATION
   ---------------------------------------------------------
   Mirrors the SAFE_ADMIN_FIELDS filter used in AdminContext
   so both sides of the app agree on what "the admin record"
   looks like, and we never persist anything bigger than
   needed (e.g. cached API responses, base64 blobs).
========================================================= */

const SAFE_ADMIN_FIELDS = Object.freeze([
    "id",
    "adminId",
    "admin_id",
    "userId",
    "user_id",
    "name",
    "fullName",
    "full_name",
    "firstName",
    "first_name",
    "lastName",
    "last_name",
    "adminName",
    "admin_name",
    "email",
    "phone",
    "role",
    "roles",
    "permissions",
    "avatar",
    "profileImage",
    "profile_image",
    "image",
    "status",
    "isActive",
    "is_active",
    "verified",
    "isVerified",
    "is_verified",
    "lastLoginAt",
    "last_login_at",
    "createdAt",
    "created_at",
]);

function pickSafeAdmin(source) {
    if (!source || typeof source !== "object" || Array.isArray(source)) {
        return null;
    }

    const safe = {};
    for (const key of SAFE_ADMIN_FIELDS) {
        if (Object.prototype.hasOwnProperty.call(source, key)) {
            safe[key] = source[key];
        }
    }

    /* Flatten a nested `.admin` sub-object, if present. */
    if (
        source.admin &&
        typeof source.admin === "object" &&
        !Array.isArray(source.admin)
    ) {
        for (const key of SAFE_ADMIN_FIELDS) {
            if (
                Object.prototype.hasOwnProperty.call(source.admin, key) &&
                !Object.prototype.hasOwnProperty.call(safe, key)
            ) {
                safe[key] = source.admin[key];
            }
        }
    }

    return Object.keys(safe).length ? safe : null;
}

/* =========================================================
   TOKEN NORMALIZATION
========================================================= */

function normalizeToken(value) {
    if (typeof value !== "string") return null;
    let token = value.trim();
    if (!token) return null;

    /* Strip an accidental "Bearer " prefix. */
    if (token.toLowerCase().startsWith("bearer ")) {
        token = token.slice(7).trim();
    }

    /* Strip JSON-string quotes: '"eyJ..."' → 'eyJ...' */
    if (token.startsWith('"') && token.endsWith('"')) {
        try {
            const parsed = JSON.parse(token);
            if (typeof parsed === "string") token = parsed.trim();
        } catch {
            /* keep as-is */
        }
    }

    return token || null;
}

/* =========================================================
   PUBLIC API
========================================================= */

const tokenStorage = {
    /* ---------------------------------------------------
       ACCESS TOKEN
    --------------------------------------------------- */

    getAccessToken() {
        const primary = normalizeToken(backend.get(ACCESS_TOKEN_KEY));
        if (primary) return primary;

        /* Fallback to the legacy namespace so AdminContext
           and this module always agree. */
        const legacy = normalizeToken(backend.get(LEGACY_ACCESS_TOKEN_KEY));
        if (legacy) return legacy;

        /* Last resort: scan the stale keys that older builds
           may have left behind. */
        for (const key of STALE_TOKEN_KEYS) {
            const t = normalizeToken(backend.get(key));
            if (t) return t;
        }

        return null;
    },

    setAccessToken(token) {
        const normalized = normalizeToken(token);

        if (!normalized) {
            this.removeAccessToken();
            return;
        }

        /* Write to both namespaces so all consumers see it. */
        backend.set(ACCESS_TOKEN_KEY, normalized);
        backend.set(LEGACY_ACCESS_TOKEN_KEY, normalized);

        emitChange({ type: "accessToken", value: normalized });
    },

    removeAccessToken() {
        backend.remove(ACCESS_TOKEN_KEY);
        backend.remove(LEGACY_ACCESS_TOKEN_KEY);
        for (const key of STALE_TOKEN_KEYS) backend.remove(key);
        emitChange({ type: "accessToken", value: null });
    },

    /** Alias used by AdminContext. */
    clearAccessToken() {
        this.removeAccessToken();
    },

    hasAccessToken() {
        return this.getAccessToken() !== null;
    },

    /* ---------------------------------------------------
       REFRESH TOKEN
    --------------------------------------------------- */

    getRefreshToken() {
        const value = backend.get(REFRESH_TOKEN_KEY);
        return normalizeToken(value);
    },

    setRefreshToken(token) {
        const normalized = normalizeToken(token);

        if (!normalized) {
            this.removeRefreshToken();
            return;
        }

        backend.set(REFRESH_TOKEN_KEY, normalized);
        emitChange({ type: "refreshToken", value: normalized });
    },

    removeRefreshToken() {
        backend.remove(REFRESH_TOKEN_KEY);
        emitChange({ type: "refreshToken", value: null });
    },

    hasRefreshToken() {
        return this.getRefreshToken() !== null;
    },

    /* ---------------------------------------------------
       CACHED ADMIN RECORD
    --------------------------------------------------- */

    getAdmin() {
        const primary = safeParseJson(backend.get(ADMIN_KEY));
        if (primary) return primary;

        /* Fallback to the legacy namespace. */
        const legacy = safeParseJson(backend.get(LEGACY_ADMIN_KEY));
        if (legacy) return legacy;

        /* Last resort: stale keys. */
        for (const key of STALE_ADMIN_KEYS) {
            const parsed = safeParseJson(backend.get(key));
            if (parsed) return parsed;
        }

        return null;
    },

    setAdmin(admin) {
        const safe = pickSafeAdmin(admin);

        if (!safe) {
            this.removeAdmin();
            return;
        }

        const serialized = safeStringifyJson(safe);
        if (serialized === null) {
            /* Circular / unserializable — store nothing. */
            return;
        }

        backend.set(ADMIN_KEY, serialized);
        backend.set(LEGACY_ADMIN_KEY, serialized);

        emitChange({ type: "admin", value: safe });
    },

    removeAdmin() {
        backend.remove(ADMIN_KEY);
        backend.remove(LEGACY_ADMIN_KEY);
        for (const key of STALE_ADMIN_KEYS) backend.remove(key);
        emitChange({ type: "admin", value: null });
    },

    /* ---------------------------------------------------
       COMBINED HELPERS
    --------------------------------------------------- */

    /**
     * Convenience: store both tokens at once.
     * Missing fields are left untouched (undefined) or removed
     * (null / "").
     */
    setTokens({ accessToken, refreshToken } = {}) {
        if (accessToken !== undefined) this.setAccessToken(accessToken);
        if (refreshToken !== undefined) this.setRefreshToken(refreshToken);
    },

    /**
     * Alias used by some call sites: `setSession(data)`.
     * Accepts { accessToken|access_token|token,
     *           refreshToken|refresh_token,
     *           admin|user }.
     */
    setSession(data = {}) {
        const access =
            data.accessToken ?? data.access_token ?? data.token ?? undefined;
        const refresh =
            data.refreshToken ?? data.refresh_token ?? undefined;
        const admin = data.admin ?? data.user ?? undefined;

        if (access !== undefined) this.setAccessToken(access);
        if (refresh !== undefined) this.setRefreshToken(refresh);
        if (admin !== undefined) this.setAdmin(admin);
    },

    /**
     * Wipe tokens + cached admin across every known
     * namespace. Safe to call at any time.
     */
    clear() {
        backend.clearAll();
        emitChange({ type: "clear" });
    },

    /** Alias used by AdminContext. */
    clearAll() {
        this.clear();
    },

    /**
     * True iff an access token exists. Does NOT validate
     * expiry — that is the API client's job.
     */
    isAuthenticated() {
        return this.hasAccessToken();
    },

    /* ---------------------------------------------------
       SUBSCRIPTIONS
    --------------------------------------------------- */

    /**
     * @param {(event: { type: string, value?: any }) => void} listener
     * @returns {() => void} unsubscribe
     */
    subscribe(listener) {
        if (typeof listener !== "function") return () => {};
        listeners.add(listener);
        return () => listeners.delete(listener);
    },

    /* ---------------------------------------------------
       DIAGNOSTICS
    --------------------------------------------------- */

    /**
     * Whether localStorage is actually usable right now.
     * Useful for showing a "your browser is blocking storage"
     * banner without breaking the app.
     */
    isPersistent() {
        return safeLocalStorage() !== null;
    },

    /**
     * Re-probe localStorage. Call this after a user re-enables
     * storage from a permission dialog.
     */
    refreshStorageProbe() {
        invalidateLsCache();
        return this.isPersistent();
    },
};

/* =========================================================
   EXPORTS
========================================================= */

export { TOKENS_CHANGED_EVENT };
export default tokenStorage;