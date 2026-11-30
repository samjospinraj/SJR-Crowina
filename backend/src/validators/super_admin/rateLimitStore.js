"use strict";

/* =========================================================
   src/validators/super_admin/rateLimitStore.js
   ---------------------------------------------------------
   Canonical in-memory store used by makeRateLimiter().

   API:
     const store = makeMemoryStore();
     store.get(key)                → entry | undefined
     store.has(key)                → boolean
     store.set(key, entry)         → void
     store.delete(key)             → void
     store.reset()                 → void   (alias: clear())
     store.keys()                  → IterableIterator<string>
     store.entries()               → IterableIterator<[string, entry]>
     store.size()                  → number
     store.stats()                 → { size, maxEntries, sweepIntervalMs, oldestKey }
     store.stop()                  → void   (clears interval + map)
     store.stopSweep()             → void   (clears interval only)

     for (const [key, entry] of store) { ... }   // iterable

   Entry shape (enforced loosely):
     { count: number, resetAt: number, createdAt: number }
   The store does not interpret entries; it only provides
   bounded storage with LRU-on-access eviction and periodic
   cleanup of expired entries (based on `resetAt`).

   CHANGES IN THIS REVISION (round 2)
   ---------------------------------------------------------
   • 🔴 FIX (options guard): `makeMemoryStore(null)` no longer
     throws. `options` is coerced to `{}` when it is not a
     non-null object, so the default destructuring path is
     always safe regardless of caller input.

   • 🔴 FIX (undefined key eviction): `set()` previously used
     `map.keys().next().value` and skipped deletion when the
     value was `undefined`. A caller who ever stored a literal
     `undefined` key would prevent eviction and let the map
     grow past `maxEntries`. Now the iterator's `.done` flag
     is used, so any first-insertion key — including
     `undefined` — is evicted when capacity is reached.

   • 🔴 FIX (NaN resetAt sweep): the sweep previously tested
     `typeof entry.resetAt !== "number"` and then
     `entry.resetAt <= now`. `NaN` passes the type check and
     `NaN <= now` is `false`, so a `NaN`-`resetAt` entry
     would never be swept — an unbounded-memory leak if any
     caller wrote `NaN`. The condition is now
     `!(entry.resetAt > now)`, which deletes `NaN`, past
     values, and non-numeric resetAt in one pass while still
     keeping finite-future values and `Infinity` (an
     intentional "never expires" sentinel).

   CHANGES IN THIS REVISION (round 1)
   ---------------------------------------------------------
   • 🆕 ADDED: `has()`, `entries()`, `stats()`, `stopSweep()`,
     `clear()` alias, and `Symbol.iterator` for Map-like
     ergonomics.
   • 🆕 ADDED: LRU eviction. On `get`, the key is re-inserted
     at the tail of the insertion order so a burst of new
     keys cannot evict a legitimately active bucket.
   • 🆕 ADDED: `options.sweepIntervalMs` so tests can shrink
     the sweep window without monkey-patching globals.
   • 🆕 ADDED: `set()` ignores non-object entries in
     non-production with a warning, and silently ignores
     them in production.
   • 🆕 ADDED: `SWEEP_INTERVAL_MS` and `DEFAULT_MAX_ENTRIES`
     exports for test assertions.
   • ✅ NOTE: `stop()` is now idempotent and additionally
     uses `stopSweep()` internally so the two paths share
     the same code.

   IMPORTANT — THIS IS THE ONLY DEFINITION OF
   `makeMemoryStore` IN THE CODEBASE.
   `src/middleware/super_admin/validateSuperAdminAuthInput.js`
   used to carry a local copy because the admin module did
   not export it; that copy has been removed and replaced
   with `require("../../validators/super_admin/rateLimitStore")`.
   Do not re-introduce a local copy — keep this file
   canonical so all rate-limit buckets share one
   implementation and one sweep semantics.
========================================================= */

const SWEEP_INTERVAL_MS = 60 * 1000;
const DEFAULT_MAX_ENTRIES = 100000;

function isProduction() {
    return process.env.NODE_ENV === "production";
}

function isPlainObject(value) {
    return (
        value !== null &&
        typeof value === "object" &&
        !Array.isArray(value)
    );
}

function makeMemoryStore(options = {}) {
    /* 🔴 FIX (round 2): guard against `null` / non-object
       callers so `options.maxEntries` is always a safe read. */
    if (!isPlainObject(options)) {
        options = {};
    }

    const maxEntries =
        Number.isFinite(options.maxEntries) && options.maxEntries > 0
            ? Math.trunc(options.maxEntries)
            : DEFAULT_MAX_ENTRIES;

    const sweepIntervalMs =
        Number.isFinite(options.sweepIntervalMs) &&
        options.sweepIntervalMs > 0
            ? Math.trunc(options.sweepIntervalMs)
            : SWEEP_INTERVAL_MS;

    /* Insertion-ordered Map → cheap eviction. Reads move the
       key to the tail (LRU-on-access), so a long-lived
       bucket cannot be evicted just because a burst of new
       keys arrived. */
    const map = new Map();

    function touch(key) {
        if (!map.has(key)) return;
        const value = map.get(key);
        map.delete(key);
        map.set(key, value);
    }

    function get(key) {
        if (!map.has(key)) return undefined;
        touch(key);
        return map.get(key);
    }

    function has(key) {
        return map.has(key);
    }

    function set(key, entry) {
        if (!isPlainObject(entry)) {
            if (!isProduction()) {
                // eslint-disable-next-line no-console
                console.warn(
                    "[rateLimitStore] set() ignored a non-object entry; entries must be { count, resetAt, createdAt }.",
                    { key: String(key) }
                );
            }
            return;
        }
        if (map.size >= maxEntries && !map.has(key)) {
            /* 🔴 FIX (round 2): use the iterator's `.done`
               flag rather than `.value`, so a literal
               `undefined` key can still be evicted. */
            const oldest = map.keys().next();
            if (!oldest.done) {
                map.delete(oldest.value);
            }
        }
        if (map.has(key)) {
            /* Explicit set must move the key to the tail
               (delete + set) so its LRU position reflects
               the most recent write. */
            map.delete(key);
        }
        map.set(key, entry);
    }

    function del(key) {
        map.delete(key);
    }

    function reset() {
        map.clear();
    }

    const clear = reset;

    function keys() {
        return map.keys();
    }

    function entries() {
        return map.entries();
    }

    function size() {
        return map.size;
    }

    function stats() {
        const firstKey = map.keys().next();
        return {
            size: map.size,
            maxEntries,
            sweepIntervalMs,
            oldestKey: !firstKey.done
                ? String(firstKey.value)
                : null,
        };
    }

    const sweep = setInterval(() => {
        const now = Date.now();
        for (const [key, entry] of map) {
            /* 🔴 FIX (round 2): `!(entry.resetAt > now)`
               deletes NaN, past, and non-numeric resetAt in
               a single pass, while still keeping
               finite-future values and `Infinity` (an
               intentional "never expires" sentinel). */
            if (
                !entry ||
                typeof entry.resetAt !== "number" ||
                !(entry.resetAt > now)
            ) {
                map.delete(key);
            }
        }
    }, sweepIntervalMs);

    if (typeof sweep.unref === "function") sweep.unref();

    let stopped = false;

    function stopSweep() {
        if (stopped) return;
        stopped = true;
        clearInterval(sweep);
    }

    function stop() {
        stopSweep();
        map.clear();
    }

    return {
        get,
        has,
        set,
        delete: del,
        reset,
        clear,
        keys,
        entries,
        size,
        stats,
        stop,
        stopSweep,
        [Symbol.iterator]: entries,
    };
}

module.exports = {
    makeMemoryStore,
    SWEEP_INTERVAL_MS,
    DEFAULT_MAX_ENTRIES,
};