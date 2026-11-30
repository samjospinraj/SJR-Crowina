"use strict";

/* =========================================================
   SJR CROWNIA
   SHARED RATE LIMITER + MEMORY STORE

   FILE:
   src/middleware/admin/rateLimiter.js

   USED BY
   ---------------------------------------------------------
   • src/middleware/admin/validateAdminAuthInput.js
   • src/middleware/admin/validateAdminCategoryInput.js
   • src/middleware/moderator/validateModeratorAuthInput.js
   • src/middleware/super_admin/validateSuperAdminAuthInput.js

   EXPORTS
   ---------------------------------------------------------
   makeRateLimiter(options)  → Express middleware with .stop()
   makeMemoryStore(options)  → bounded in-memory store

   OPTIONS — makeRateLimiter
   ---------------------------------------------------------
   windowMs      Window length in ms (default 60_000).
   max           Max requests per window (default 60).
   key           Legacy namespace; used when keyPrefix is
                 not provided (default "default").
   keyPrefix     Preferred namespace. Falls back to `key`.
   store         External store (from makeMemoryStore()).
                 Defaults to a private makeMemoryStore().
   keyGenerator  Function(req) → string. Defaults to IP-based.
                 If it throws or returns a non-string, the
                 default IP-based key is used.
   maxBuckets    Upper bound on store entries (default
                 50_000, FIFO eviction).
   onUnknownIp   "throttle" (default) | "allow" | "reject".
                 Controls behavior when no client IP is
                 resolvable.

   MIDDLEWARE CONTRACT
   ---------------------------------------------------------
   • Sets X-RateLimit-Limit / -Remaining / -Reset
   • On 429: Retry-After (>= 1 second) + no-store
   • Exposes .stop() to clear the sweep timer
   • Exposes .config = Object.freeze({...}) for tests
========================================================= */

const SWEEP_INTERVAL_MS = 60 * 1000;

const DEFAULT_WINDOW_MS = 60 * 1000;
const DEFAULT_MAX = 60;
const DEFAULT_MAX_BUCKETS = 50000;
const DEFAULT_NAMESPACE = "default";

const ALLOWED_ON_UNKNOWN_IP = Object.freeze([
    "throttle",
    "reject",
    "allow",
]);

/* =========================================================
   MEMORY STORE
   ---------------------------------------------------------
   Bounded insertion-ordered Map. The store does not
   interpret entries; the rate limiter stores
   { count, resetAt, createdAt } per bucket.

   API:
     get(key), set(key, entry), delete(key), reset(),
     keys(), size(), stop()
========================================================= */

function makeMemoryStore(options = {}) {
    const maxEntries =
        Number.isFinite(options.maxEntries) && options.maxEntries > 0
            ? Math.trunc(options.maxEntries)
            : DEFAULT_MAX_BUCKETS;

    const sweepIntervalMs =
        Number.isFinite(options.sweepIntervalMs) &&
        options.sweepIntervalMs > 0
            ? Math.trunc(options.sweepIntervalMs)
            : SWEEP_INTERVAL_MS;

    const map = new Map();

    function get(key) {
        return map.get(key);
    }

    function set(key, entry) {
        if (map.size >= maxEntries && !map.has(key)) {
            const oldest = map.keys().next().value;
            if (oldest !== undefined) map.delete(oldest);
        }
        map.set(key, entry);
    }

    function del(key) {
        map.delete(key);
    }

    function reset() {
        map.clear();
    }

    function keys() {
        return map.keys();
    }

    function size() {
        return map.size;
    }

    const sweep = setInterval(() => {
        const now = Date.now();
        for (const [key, entry] of map) {
            if (!entry || typeof entry.resetAt !== "number") {
                map.delete(key);
                continue;
            }
            if (entry.resetAt <= now) map.delete(key);
        }
    }, sweepIntervalMs);

    if (typeof sweep.unref === "function") sweep.unref();

    function stop() {
        clearInterval(sweep);
        map.clear();
    }

    return { get, set, delete: del, reset, keys, size, stop };
}

/* =========================================================
   HELPERS
========================================================= */

function normalizeIp(value) {
    if (value === null || value === undefined) return null;
    const raw = String(value).trim();
    if (!raw) return null;
    const first = raw.split(",")[0].trim();
    if (!first) return null;
    const unbracketed =
        first.startsWith("[") && first.endsWith("]")
            ? first.slice(1, -1)
            : first;
    return unbracketed.startsWith("::ffff:")
        ? unbracketed.slice(7)
        : unbracketed;
}

function resolveClientIp(req) {
    if (!req) return "unknown";

    const fromReqIp = normalizeIp(req.ip);
    if (fromReqIp) return fromReqIp;

    const fromSocket = normalizeIp(req.socket?.remoteAddress);
    if (fromSocket) return fromSocket;

    const trustProxy =
        typeof req.app?.get === "function"
            ? req.app.get("trust proxy")
            : false;

    if (trustProxy) {
        const xff = req.headers?.["x-forwarded-for"];
        const fromXff = normalizeIp(xff);
        if (fromXff) return fromXff;
    }

    return "unknown";
}

function setNoStore(res) {
    if (typeof res?.set !== "function") return;
    res.set(
        "Cache-Control",
        "no-store, no-cache, must-revalidate, private"
    );
    res.set("Pragma", "no-cache");
}

/* =========================================================
   RATE LIMITER
   =========================================================
   Signature:
     makeRateLimiter(options) → function (req, res, next)
   ========================================================= */

function makeRateLimiter(options = {}) {
    const windowMs =
        Number.isFinite(options.windowMs) && options.windowMs > 0
            ? Math.trunc(options.windowMs)
            : DEFAULT_WINDOW_MS;

    const max =
        Number.isFinite(options.max) && options.max > 0
            ? Math.trunc(options.max)
            : DEFAULT_MAX;

    /* Prefer keyPrefix; fall back to legacy `key`. */
    const namespace =
        typeof options.keyPrefix === "string" && options.keyPrefix
            ? options.keyPrefix
            : typeof options.key === "string" && options.key
            ? options.key
            : DEFAULT_NAMESPACE;

    const maxBuckets =
        Number.isFinite(options.maxBuckets) && options.maxBuckets > 0
            ? Math.trunc(options.maxBuckets)
            : DEFAULT_MAX_BUCKETS;

    const onUnknownIp = ALLOWED_ON_UNKNOWN_IP.includes(
        options.onUnknownIp
    )
        ? options.onUnknownIp
        : "throttle";

    /* Prefer an external store; otherwise allocate one. */
    const ownStore =
        options.store && typeof options.store.get === "function"
            ? options.store
            : makeMemoryStore({ maxEntries: maxBuckets });

    const customKeyGenerator =
        typeof options.keyGenerator === "function"
            ? options.keyGenerator
            : null;

    function defaultKeyGenerator(req) {
        return `${namespace}:${resolveClientIp(req)}`;
    }

    function buildKey(req) {
        if (customKeyGenerator) {
            try {
                const custom = customKeyGenerator(req);
                if (typeof custom === "string" && custom) {
                    /* Ensure the configured namespace is always
                       applied, even when the caller returns a
                       bare value. This avoids accidental
                       cross-namespace collisions. */
                    return custom.startsWith(`${namespace}:`)
                        ? custom
                        : `${namespace}:${custom}`;
                }
            } catch {
                /* Fall through to the IP-based default. */
            }
        }
        return defaultKeyGenerator(req);
    }

    function middleware(req, res, next) {
        const now = Date.now();
        const key = buildKey(req);

        /* Unknown-client-IP short-circuits. */
        const isUnknownIpKey =
            key === `${namespace}:unknown` ||
            key === `${namespace}:ip:unknown`;

        if (isUnknownIpKey && onUnknownIp === "allow") {
            return next();
        }

        if (isUnknownIpKey && onUnknownIp === "reject") {
            if (typeof res?.status === "function") {
                setNoStore(res);
                return res.status(400).json({
                    success: false,
                    code: "UNKNOWN_CLIENT_IDENTITY",
                    message:
                        "Unable to determine client identity for rate limiting.",
                });
            }
        }

        let bucket = ownStore.get(key);
        if (!bucket || bucket.resetAt <= now) {
            bucket = { count: 0, resetAt: now + windowMs };
            ownStore.set(key, bucket);
        }

        bucket.count += 1;

        const remaining = Math.max(0, max - bucket.count);
        const resetSec = Math.max(
            1,
            Math.ceil((bucket.resetAt - now) / 1000)
        );

        if (typeof res?.set === "function") {
            res.set("X-RateLimit-Limit", String(max));
            res.set("X-RateLimit-Remaining", String(remaining));
            res.set("X-RateLimit-Reset", String(resetSec));
        }

        if (bucket.count > max) {
            if (typeof res?.set === "function") {
                res.set("Retry-After", String(resetSec));
            }
            setNoStore(res);
            return res.status(429).json({
                success: false,
                code: "RATE_LIMITED",
                message:
                    "Too many requests. Please wait and try again.",
                retry_after_seconds: resetSec,
            });
        }

        return next();
    }

    middleware.stop = function stop() {
        if (typeof ownStore.stop === "function") ownStore.stop();
    };

    middleware.config = Object.freeze({
        windowMs,
        max,
        namespace,
        maxBuckets,
        onUnknownIp,
        hasCustomStore: ownStore !== null && typeof ownStore.get === "function",
    });

    return middleware;
}

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
    makeRateLimiter,
    makeMemoryStore,
    /* Helpers exported for reuse / tests. */
    normalizeIp,
    resolveClientIp,
    setNoStore,
    /* Constants. */
    SWEEP_INTERVAL_MS,
    DEFAULT_WINDOW_MS,
    DEFAULT_MAX,
    DEFAULT_MAX_BUCKETS,
    DEFAULT_NAMESPACE,
    ALLOWED_ON_UNKNOWN_IP,
};