"use strict";

/* =========================================================
   SJR CROWNIA
   SHARED STORAGE — SUPER-ADMIN TOKEN LIFECYCLE

   FILE: src/api/super_admin/sharedStorage.js

   FIXES IN THIS REVISION (round 3)
   ---------------------------------------------------------
   • 🔴 FIX: `isUsableToken` previously required exactly 3
     dot-separated segments (JWT shape). That returns `false`
     for perfectly valid OPAQUE tokens (refresh tokens,
     mfa_pending tokens, JWE, etc.), so `getStoredAuthStatus`
     misreported healthy sessions as unusable. The predicate
     now means "non-empty, non-sentinel, length ≥ 20" and no
     longer assumes a JWT format. A separate JWT-shape helper
     is exported for callers that genuinely need it.

   • 🔴 FIX: `setStoredSuperAdminRefreshToken` and
     `setStoredSuperAdminMfaToken` did NOT purge their
     corresponding LEGACY_*_STORAGE_KEYS before writing.
     A stale legacy key (e.g. `superAdminRefreshToken`) left
     over from a previous release lingered forever and could
     leak into diagnostics. Both writers now purge legacy
     keys from BOTH storages before writing the primary, the
     same way `setStoredSuperAdminToken` already did.

   • 🔴 FIX: `getSuperAdminToken`'s profile-blob fallback
     only scanned localStorage. Sessions persisted with
     `{ persist: false }` write the blob to sessionStorage,
     so the token fallback missed it. The fallback now scans
     both storages.

   • 🔴 FIX: `getSuperAdminToken`'s fallback skipped raw
     string values stored at profile keys (only JSON.parse
     was attempted). A raw token stored at e.g.
     `sjr_crownia_super_admin_auth` was silently ignored.
     Now: parse failure falls back to `normalizeToken(raw)`.

   • 🔴 FIX: `pickSafeSuperAdmin` only unwrapped
     `source.superAdmin`, not `source.user`. Callers that
     pass a login response wrapper (`{ user: {...} }`) got
     `null` back, so the profile blob was never written.
     `source.user` is now unwrapped too.

   • ✅ `setStoredSuperAdminMfaToken` now accepts an
     `options` argument for API symmetry (behavior unchanged
     — MFA tokens are always session-only).

   • ✅ `getStoredAuthStatus` now reports `hasProfile`.

   • ✅ `clearStoredSuperAdmin` and
     `clearStoredSuperAdminToken` remain exported as aliases
     of `purgeStoredAuth` for backward compatibility.
========================================================= */

/* =========================================================
   STORAGE KEYS
========================================================= */

export const PRIMARY_TOKEN_STORAGE_KEY =
  "sjr_crownia_super_admin_token";

export const PRIMARY_REFRESH_TOKEN_STORAGE_KEY =
  "sjr_crownia_super_admin_refresh_token";

export const PRIMARY_MFA_TOKEN_STORAGE_KEY =
  "sjr_crownia_super_admin_mfa_token";

export const PRIMARY_SUPER_ADMIN_STORAGE_KEY =
  "sjr_crownia_super_admin";

const LEGACY_TOKEN_STORAGE_KEYS = Object.freeze([
  "superAdminToken",
  "super_admin_token",
  "superAdminAccessToken",
  "super_admin_access_token",
  "superAdminJwt",
  "super_admin_jwt",
  "sjr_crownia_super_admin_access_token",
]);

const LEGACY_REFRESH_TOKEN_STORAGE_KEYS = Object.freeze([
  "superAdminRefreshToken",
  "super_admin_refresh_token",
  "sjr_crownia_super_admin_refresh",
]);

const LEGACY_MFA_TOKEN_STORAGE_KEYS = Object.freeze([
  "superAdminMfaToken",
  "super_admin_mfa_token",
  "sjr_crownia_super_admin_mfa",
]);

const LEGACY_SUPER_ADMIN_STORAGE_KEYS = Object.freeze([
  "superAdminAuth",
  "super_admin_auth",
  "superAdminUser",
  "super_admin_user",
  "currentSuperAdmin",
  "current_super_admin",
  "sjr_crownia_super_admin_auth",
]);

export const TOKEN_STORAGE_KEYS = Object.freeze([
  PRIMARY_TOKEN_STORAGE_KEY,
  ...LEGACY_TOKEN_STORAGE_KEYS,
]);

export const REFRESH_TOKEN_STORAGE_KEYS = Object.freeze([
  PRIMARY_REFRESH_TOKEN_STORAGE_KEY,
  ...LEGACY_REFRESH_TOKEN_STORAGE_KEYS,
]);

export const MFA_TOKEN_STORAGE_KEYS = Object.freeze([
  PRIMARY_MFA_TOKEN_STORAGE_KEY,
  ...LEGACY_MFA_TOKEN_STORAGE_KEYS,
]);

export const AUTH_OBJECT_STORAGE_KEYS = Object.freeze([
  PRIMARY_SUPER_ADMIN_STORAGE_KEY,
  ...LEGACY_SUPER_ADMIN_STORAGE_KEYS,
]);

export const SAFE_SUPER_ADMIN_OBJECT_KEYS = Object.freeze([
  "id",
  "uuid",
  "superAdminId",
  "super_admin_id",
  "userId",
  "user_id",
  "name",
  "fullName",
  "full_name",
  "email",
  "phone",
  "role",
  "isActive",
  "is_active",
  "mfaEnabled",
  "mfa_enabled",
  "canManageSuperAdmins",
  "can_manage_super_admins",
  "ipAllowlist",
  "ip_allowlist",
  "lastLoginAt",
  "last_login_at",
  "lastPrivilegeEscalationAt",
  "last_privilege_escalation_at",
  "createdAt",
  "created_at",
]);

/* =========================================================
   SAFE STORAGE ACCESS
========================================================= */

function hasWindow() {
  return typeof window !== "undefined";
}

export function safeLocalStorage() {
  try {
    if (hasWindow() && window.localStorage) return window.localStorage;
  } catch {
    /* ignore */
  }
  return null;
}

export function safeSessionStorage() {
  try {
    if (hasWindow() && window.sessionStorage) return window.sessionStorage;
  } catch {
    /* ignore */
  }
  return null;
}

function getBothStorages() {
  return [safeLocalStorage(), safeSessionStorage()].filter(Boolean);
}

function getStorageValue(storage, key) {
  try {
    if (!storage) return null;
    const v = storage.getItem(key);
    if (v === null || v === undefined) return null;
    const s = String(v).trim();
    return s || null;
  } catch {
    return null;
  }
}

function removeStorageValue(storage, key) {
  try {
    if (!storage) return;
    storage.removeItem(key);
  } catch {
    /* ignore */
  }
}

function removeKeysEverywhere(keys) {
  for (const storage of getBothStorages()) {
    for (const key of keys) {
      removeStorageValue(storage, key);
    }
  }
}

/* =========================================================
   TOKEN NORMALIZATION
========================================================= */

export function normalizeToken(value) {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") return null;

  let token = value.trim();
  if (!token) return null;

  if (token.toLowerCase().startsWith("bearer ")) {
    token = token.slice(7).trim();
  }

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
   PROFILE OBJECT TOKEN EXTRACTION
========================================================= */

function extractTokenFromObject(value, depth = 0) {
  if (!value || depth > 4) return null;
  if (typeof value === "string") return normalizeToken(value);
  if (typeof value !== "object" || Array.isArray(value)) return null;

  const keys = [
    "token",
    "accessToken",
    "access_token",
    "superAdminToken",
    "super_admin_token",
    "superAdminAccessToken",
    "super_admin_access_token",
    "jwt",
    "idToken",
    "id_token",
  ];

  for (const key of keys) {
    const t = normalizeToken(value[key]);
    if (t) return t;
  }

  for (const nested of [
    value.data,
    value.auth,
    value.authentication,
    value.superAdmin,
    value.user,
  ]) {
    const t = extractTokenFromObject(nested, depth + 1);
    if (t) return t;
  }

  return null;
}

/* =========================================================
   FIRST-TOKEN READER
========================================================= */

function readFirstToken(storage, keyList) {
  if (!storage) return null;
  for (const key of keyList) {
    const t = normalizeToken(getStorageValue(storage, key));
    if (t) return t;
  }
  return null;
}

/* =========================================================
   TOKEN GETTERS
========================================================= */

export function getSuperAdminToken() {
  if (!hasWindow()) return null;
  const local = safeLocalStorage();
  const session = safeSessionStorage();

  const fromLocal = readFirstToken(local, TOKEN_STORAGE_KEYS);
  if (fromLocal) return fromLocal;

  const fromSession = readFirstToken(session, TOKEN_STORAGE_KEYS);
  if (fromSession) return fromSession;

  /* Fallback: extract a token embedded inside a profile blob.
     ✅ FIX: scan BOTH storages; also fall back to treating the
     raw string as a token if JSON parsing fails. */
  for (const storage of [local, session]) {
    if (!storage) continue;
    for (const key of AUTH_OBJECT_STORAGE_KEYS) {
      const raw = getStorageValue(storage, key);
      if (!raw) continue;
      try {
        const t = extractTokenFromObject(JSON.parse(raw));
        if (t) return t;
      } catch {
        /* Not JSON — treat the raw string itself as a token. */
        const t = normalizeToken(raw);
        if (t) return t;
      }
    }
  }

  return null;
}

export function getSuperAdminRefreshToken() {
  if (!hasWindow()) return null;
  const local = safeLocalStorage();
  const session = safeSessionStorage();

  return (
    readFirstToken(local, REFRESH_TOKEN_STORAGE_KEYS) ||
    readFirstToken(session, REFRESH_TOKEN_STORAGE_KEYS)
  );
}

export function getSuperAdminMfaToken() {
  if (!hasWindow()) return null;
  const local = safeLocalStorage();
  const session = safeSessionStorage();

  return (
    readFirstToken(local, MFA_TOKEN_STORAGE_KEYS) ||
    readFirstToken(session, MFA_TOKEN_STORAGE_KEYS)
  );
}

export const getStoredSuperAdminToken = getSuperAdminToken;
export const getStoredSuperAdminRefreshToken = getSuperAdminRefreshToken;
export const getStoredSuperAdminMfaToken = getSuperAdminMfaToken;

/* =========================================================
   TOKEN USABILITY PREDICATES
   ---------------------------------------------------------
   🔴 FIX: `isUsableToken` no longer assumes JWT shape. Opaque
   tokens (refresh tokens, mfa_pending tokens, JWE) are
   perfectly usable and must not be reported as unusable by
   diagnostics. A separate `isJwtShaped` helper is provided
   for callers that genuinely require a 3-segment JWT.
========================================================= */

const SENTINEL_STRINGS = Object.freeze(
  new Set(["null", "undefined", "nan"])
);

export function isUsableToken(token) {
  if (typeof token !== "string") return false;
  const t = token.trim();
  if (!t) return false;
  if (SENTINEL_STRINGS.has(t.toLowerCase())) return false;
  if (t.length < 20) return false;
  return true;
}

export function isJwtShaped(token) {
  if (!isUsableToken(token)) return false;
  return token.trim().split(".").length === 3;
}

/* =========================================================
   TOKEN WRITERS
========================================================= */

function resolveTargetStorage(options = {}) {
  const useSession =
    options.persist === false || options.sessionOnly === true;
  return useSession
    ? { primary: safeSessionStorage(), other: safeLocalStorage() }
    : { primary: safeLocalStorage(), other: safeSessionStorage() };
}

export function setStoredSuperAdminToken(token, options = {}) {
  if (!hasWindow()) return false;

  const normalized = normalizeToken(token);
  if (!normalized) {
    removeKeysEverywhere(TOKEN_STORAGE_KEYS);
    return false;
  }

  const { primary, other } = resolveTargetStorage(options);

  try {
    /* Purge legacy token keys from BOTH storages before writing. */
    removeKeysEverywhere(LEGACY_TOKEN_STORAGE_KEYS);

    if (primary) primary.setItem(PRIMARY_TOKEN_STORAGE_KEY, normalized);
    if (other) removeStorageValue(other, PRIMARY_TOKEN_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

export function setStoredSuperAdminRefreshToken(token, options = {}) {
  if (!hasWindow()) return false;

  const normalized = normalizeToken(token);

  if (!normalized) {
    removeKeysEverywhere(REFRESH_TOKEN_STORAGE_KEYS);
    return false;
  }

  const { primary, other } = resolveTargetStorage(options);

  try {
    /* 🔴 FIX: purge legacy refresh-token keys from BOTH
       storages before writing the primary. */
    removeKeysEverywhere(LEGACY_REFRESH_TOKEN_STORAGE_KEYS);

    if (primary)
      primary.setItem(PRIMARY_REFRESH_TOKEN_STORAGE_KEY, normalized);
    if (other)
      removeStorageValue(other, PRIMARY_REFRESH_TOKEN_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

/* MFA pending tokens are ALWAYS session-only — they are a
   short-lived bridge between password auth and TOTP and must
   not survive a tab close. `options` is accepted for API
   symmetry but ignored. */
export function setStoredSuperAdminMfaToken(token, _options = {}) {
  if (!hasWindow()) return false;

  const normalized = normalizeToken(token);

  if (!normalized) {
    removeKeysEverywhere(MFA_TOKEN_STORAGE_KEYS);
    return false;
  }

  const session = safeSessionStorage();
  const local = safeLocalStorage();

  try {
    /* 🔴 FIX: purge legacy MFA-token keys from BOTH storages
       before writing the primary. */
    removeKeysEverywhere(LEGACY_MFA_TOKEN_STORAGE_KEYS);

    if (session) session.setItem(PRIMARY_MFA_TOKEN_STORAGE_KEY, normalized);
    if (local) removeStorageValue(local, PRIMARY_MFA_TOKEN_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

/* =========================================================
   PROFILE (super-admin object) READER / WRITER
========================================================= */

function isPlainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function copySafeKeys(target, source) {
  for (const k of SAFE_SUPER_ADMIN_OBJECT_KEYS) {
    if (
      Object.prototype.hasOwnProperty.call(source, k) &&
      !Object.prototype.hasOwnProperty.call(target, k)
    ) {
      target[k] = source[k];
    }
  }
}

function pickSafeSuperAdmin(source) {
  if (!isPlainObject(source)) return null;

  const safe = {};
  copySafeKeys(safe, source);

  /* ✅ FIX: also unwrap `source.user` — callers sometimes pass
     a login-response wrapper like `{ user: {...} }`. */
  for (const nestedKey of ["superAdmin", "user"]) {
    if (isPlainObject(source[nestedKey])) {
      copySafeKeys(safe, source[nestedKey]);
    }
  }

  return Object.keys(safe).length ? safe : null;
}

export function getStoredSuperAdmin() {
  if (!hasWindow()) return null;

  const storages = getBothStorages();

  for (const storage of storages) {
    for (const key of AUTH_OBJECT_STORAGE_KEYS) {
      const raw = getStorageValue(storage, key);
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw);
        const safe = pickSafeSuperAdmin(parsed);
        if (safe) return safe;
      } catch {
        /* continue */
      }
    }
  }

  return null;
}

export function setStoredSuperAdmin(superAdmin, options = {}) {
  if (!hasWindow()) return false;

  if (!isPlainObject(superAdmin)) {
    removeKeysEverywhere(AUTH_OBJECT_STORAGE_KEYS);
    return false;
  }

  const safe = pickSafeSuperAdmin(superAdmin);
  if (!safe) return false;

  const { primary, other } = resolveTargetStorage(options);

  try {
    const serialized = JSON.stringify(safe);
    if (primary) primary.setItem(PRIMARY_SUPER_ADMIN_STORAGE_KEY, serialized);
    if (other) removeStorageValue(other, PRIMARY_SUPER_ADMIN_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

/* =========================================================
   PURGE
========================================================= */

const ALL_AUTH_STORAGE_KEYS = Object.freeze([
  ...TOKEN_STORAGE_KEYS,
  ...REFRESH_TOKEN_STORAGE_KEYS,
  ...MFA_TOKEN_STORAGE_KEYS,
  ...AUTH_OBJECT_STORAGE_KEYS,
]);

export function purgeStoredAuth() {
  if (!hasWindow()) return;
  removeKeysEverywhere(ALL_AUTH_STORAGE_KEYS);
}

/* =========================================================
   BACKWARD-COMPAT ALIASES
   ---------------------------------------------------------
   The auth API imports both names; both clear the profile
   blob AND every token key (identical to `purgeStoredAuth`).
========================================================= */

export const clearStoredSuperAdmin = purgeStoredAuth;
export const clearStoredSuperAdminToken = purgeStoredAuth;

/* =========================================================
   DIAGNOSTICS
========================================================= */

export function getStoredAuthStatus() {
  const token = getSuperAdminToken();
  const refreshToken = getSuperAdminRefreshToken();
  const mfaToken = getSuperAdminMfaToken();
  const profile = getStoredSuperAdmin();

  return {
    authenticated: Boolean(token),
    hasRefreshToken: Boolean(refreshToken),
    hasPendingMfaToken: Boolean(mfaToken),
    hasProfile: Boolean(profile),
    tokenLength: token ? token.length : 0,
    tokenUsable: isUsableToken(token),
    tokenIsJwt: isJwtShaped(token),
    refreshTokenLength: refreshToken ? refreshToken.length : 0,
    refreshTokenUsable: isUsableToken(refreshToken),
    mfaTokenLength: mfaToken ? mfaToken.length : 0,
    primaryStorageKey: PRIMARY_TOKEN_STORAGE_KEY,
    primaryRefreshStorageKey: PRIMARY_REFRESH_TOKEN_STORAGE_KEY,
    primaryMfaStorageKey: PRIMARY_MFA_TOKEN_STORAGE_KEY,
    primarySuperAdminStorageKey: PRIMARY_SUPER_ADMIN_STORAGE_KEY,
    hasLocalStorage: Boolean(safeLocalStorage()),
    hasSessionStorage: Boolean(safeSessionStorage()),
  };
}

/* =========================================================
   DEFAULT EXPORT
========================================================= */

const sharedStorage = {
  /* Keys */
  PRIMARY_TOKEN_STORAGE_KEY,
  PRIMARY_REFRESH_TOKEN_STORAGE_KEY,
  PRIMARY_MFA_TOKEN_STORAGE_KEY,
  PRIMARY_SUPER_ADMIN_STORAGE_KEY,
  TOKEN_STORAGE_KEYS,
  REFRESH_TOKEN_STORAGE_KEYS,
  MFA_TOKEN_STORAGE_KEYS,
  AUTH_OBJECT_STORAGE_KEYS,
  SAFE_SUPER_ADMIN_OBJECT_KEYS,

  /* Safe access */
  safeLocalStorage,
  safeSessionStorage,

  /* Getters */
  getSuperAdminToken,
  getSuperAdminRefreshToken,
  getSuperAdminMfaToken,
  getStoredSuperAdmin,
  getStoredSuperAdminToken,
  getStoredSuperAdminRefreshToken,
  getStoredSuperAdminMfaToken,

  /* Setters */
  setStoredSuperAdminToken,
  setStoredSuperAdminRefreshToken,
  setStoredSuperAdminMfaToken,
  setStoredSuperAdmin,

  /* Predicates */
  isUsableToken,
  isJwtShaped,
  normalizeToken,

  /* Purge + diagnostics */
  purgeStoredAuth,
  clearStoredSuperAdmin,
  clearStoredSuperAdminToken,
  getStoredAuthStatus,
};

export default sharedStorage;