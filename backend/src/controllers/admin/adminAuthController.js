// "use strict";

// /* =========================================================
//    SJR CROWNIA
//    ADMIN AUTH CONTROLLER

//    FILE:
//    src/controllers/admin/adminAuthController.js

//    RESPONSIBILITY
//    ---------------------------------------------------------
//    • POST /auth/login    — authenticate + issue tokens
//    • POST /auth/refresh  — exchange refresh token for access token
//    • POST /auth/logout   — stateless, discard tokens client-side
//    • GET  /auth/me       — return the authenticated admin

//    DESIGN NOTES
//    ---------------------------------------------------------
//    • This controller is defensive: even if the route-level
//      validators are bypassed (unit tests, scripts, admin CLI),
//      the controller still validates inputs before calling
//      the service.
//    • Every error path returns the SAME envelope:
//        { success: false, code, message, [locked_until] }
//    • Success paths never leak passwordHash, failedLoginAttempts,
//      or any internal field.
//    • All limits are declared once at the top so the controller,
//      the route validators, and the service stay in sync.
//    • Structured console logging is emitted for every request
//      outcome. Set LOG_LEVEL=error|warn|info|debug to control
//      verbosity (default: info). Set ADMIN_AUTH_LOG_SILENT=1
//      to disable all logs (useful in tests).

//    IDENTITY MODEL
//    ---------------------------------------------------------
//    `authenticateAdminJWT` sets:
//      req.admin.id     — numeric id AS A STRING (e.g. "3")
//      req.admin.userId — numeric id AS AN INTEGER
//      req.admin.uuid   — the Admin UUID v4

//    `adminAuthService.me()` expects a UUID. So `requireAdminId`
//    returns the UUID (falling back to `id` when it is a UUID)
//    for use by the service.
// ========================================================= */

// const adminAuthService = require(
//     "../../services/admin/adminAuthService"
// );

// /* =========================================================
//    LOGGER
//    ---------------------------------------------------------
//    Tiny dependency-free structured logger. Writes JSON lines
//    to console with a stable prefix so logs are greppable.
// ========================================================= */

// const LOG_SILENT =
//     String(process.env.ADMIN_AUTH_LOG_SILENT || "false").toLowerCase() ===
//     "true";

// const LOG_LEVELS = Object.freeze({
//     error: 0,
//     warn: 1,
//     info: 2,
//     debug: 3,
// });

// const LOG_LEVEL = (() => {
//     const raw = String(process.env.LOG_LEVEL || "info").toLowerCase();
//     return LOG_LEVELS[raw] !== undefined ? LOG_LEVELS[raw] : LOG_LEVELS.info;
// })();

// const LOGGER_PREFIX = "[ADMIN_AUTH]";

// function logAt(level, event, payload) {
//     if (LOG_SILENT) return;
//     if (LOG_LEVELS[level] > LOG_LEVEL) return;

//     const line = {
//         ts: new Date().toISOString(),
//         level,
//         event,
//         ...(payload && typeof payload === "object" ? payload : {}),
//     };

//     /* Route to the matching console method. */
//     const method =
//         level === "error"
//             ? "error"
//             : level === "warn"
//             ? "warn"
//             : "log";

//     // eslint-disable-next-line no-console
//     console[method](LOGGER_PREFIX, JSON.stringify(line));
// }

// const logger = {
//     error: (event, payload) => logAt("error", event, payload),
//     warn: (event, payload) => logAt("warn", event, payload),
//     info: (event, payload) => logAt("info", event, payload),
//     debug: (event, payload) => logAt("debug", event, payload),
// };

// /* =========================================================
//    REQUEST CONTEXT
//    ---------------------------------------------------------
//    Minimal, PII-safe request descriptor for logs. Never
//    includes passwords or refresh tokens.
// ========================================================= */

// function requestContext(req) {
//     if (!req) return {};
//     return {
//         request_id: req.id || req.requestId || null,
//         method: req.method || null,
//         path: req.originalUrl || req.url || null,
//         ip: req.ip || req.socket?.remoteAddress || null,
//         user_agent: req.headers?.["user-agent"] || null,
//     };
// }

// /* =========================================================
//    INPUT LIMITS
//    ---------------------------------------------------------
//    Mirrors validateAdminAuthInput.js and adminAuthService.js.
//    If you change a limit anywhere, change it in all three.
// ========================================================= */

// const LIMITS = Object.freeze({
//     email:        { min: 5,  max: 180  },
//     password:     { min: 1,  max: 128  },
//     refreshToken: { min: 20, max: 2048 },
//     adminId:      { min: 36, max: 36   },
// });

// const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// const UUID_V4_PATTERN =
//     /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
// const NUMERIC_ID_PATTERN = /^\d+$/;

// /* =========================================================
//    INTERNAL HELPERS
// ========================================================= */

// /**
//  * Build a validation error with the same shape as the
//  * service's errors: { status, code, message }.
//  */
// function validationError(code, message) {
//     const err = new Error(message);
//     err.status = 400;
//     err.code = code;
//     return err;
// }

// /**
//  * Ensure req.body is a plain object. Returns the object or
//  * throws a 400.
//  */
// function requireBodyObject(req) {
//     const body = req.body;

//     if (!body || typeof body !== "object" || Array.isArray(body)) {
//         throw validationError(
//             "ADMIN_INVALID_INPUT",
//             "Request body must be a JSON object."
//         );
//     }

//     return body;
// }

// /**
//  * Ensure req.body is absent, null, `{}`, or throws a 400.
//  * Used by /auth/logout which takes no fields.
//  */
// function requireEmptyBodyObject(req) {
//     const body = req.body;

//     if (body === undefined || body === null) return {};

//     if (typeof body !== "object" || Array.isArray(body)) {
//         throw validationError(
//             "ADMIN_INVALID_INPUT",
//             "Request body must be a JSON object."
//         );
//     }

//     const keys = Object.keys(body);
//     if (keys.length > 0) {
//         throw validationError(
//             "ADMIN_INVALID_INPUT",
//             `Unexpected fields: ${keys.join(", ")}.`
//         );
//     }

//     return body;
// }

// /**
//  * Validate + normalize an email field.
//  * Returns the cleaned, lowercased email or throws.
//  */
// function requireEmail(value) {
//     if (typeof value !== "string") {
//         throw validationError(
//             "ADMIN_INVALID_INPUT",
//             "email must be a string."
//         );
//     }

//     const clean = value.trim();

//     if (clean.length < LIMITS.email.min) {
//         throw validationError(
//             "ADMIN_INVALID_INPUT",
//             `email must be at least ${LIMITS.email.min} characters.`
//         );
//     }

//     if (clean.length > LIMITS.email.max) {
//         throw validationError(
//             "ADMIN_INVALID_INPUT",
//             `email must be at most ${LIMITS.email.max} characters.`
//         );
//     }

//     if (!EMAIL_PATTERN.test(clean)) {
//         throw validationError(
//             "ADMIN_INVALID_INPUT",
//             "email must be a valid address."
//         );
//     }

//     return clean.toLowerCase();
// }

// /**
//  * Validate a password field. Passwords are never trimmed.
//  * Returns the raw string or throws.
//  */
// function requirePassword(value) {
//     if (typeof value !== "string") {
//         throw validationError(
//             "ADMIN_INVALID_INPUT",
//             "password must be a string."
//         );
//     }

//     if (value.length === 0) {
//         throw validationError(
//             "ADMIN_INVALID_INPUT",
//             "password is required."
//         );
//     }

//     if (value.length > LIMITS.password.max) {
//         throw validationError(
//             "ADMIN_INVALID_INPUT",
//             `password must be at most ${LIMITS.password.max} characters.`
//         );
//     }

//     return value;
// }

// /**
//  * Validate a refresh token field.
//  * Returns the trimmed token or throws.
//  */
// function requireRefreshToken(value) {
//     if (typeof value !== "string") {
//         throw validationError(
//             "ADMIN_REFRESH_TOKEN_MISSING",
//             "refresh_token is required."
//         );
//     }

//     const clean = value.trim();

//     if (clean.length < LIMITS.refreshToken.min) {
//         throw validationError(
//             "ADMIN_REFRESH_TOKEN_INVALID",
//             "refresh_token is malformed."
//         );
//     }

//     if (clean.length > LIMITS.refreshToken.max) {
//         throw validationError(
//             "ADMIN_REFRESH_TOKEN_INVALID",
//             "refresh_token is too long."
//         );
//     }

//     /* JWT shape: three dot-separated parts. */
//     if (clean.split(".").length !== 3) {
//         throw validationError(
//             "ADMIN_REFRESH_TOKEN_INVALID",
//             "refresh_token is malformed."
//         );
//     }

//     return clean;
// }

// /**
//  * Validate req.admin and return the UUID (the value that
//  * `adminAuthService.me()` expects).
//  *
//  * `authenticateAdminJWT` sets:
//  *   req.admin.id   — numeric string (e.g. "3")
//  *   req.admin.uuid — UUID v4
//  *
//  * Falls back to req.admin.id when it looks like a UUID
//  * (some deployments use the UUID as `id`).
//  *
//  * Throws 401 when authentication is missing or malformed.
//  */
// function requireAdminId(req) {
//     const admin = req.admin;

//     if (!admin || typeof admin !== "object") {
//         const err = new Error(
//             "Admin authentication is required."
//         );
//         err.status = 401;
//         err.code = "ADMIN_NOT_AUTHENTICATED";
//         throw err;
//     }

//     /* Prefer the UUID field. */
//     if (typeof admin.uuid === "string" && UUID_V4_PATTERN.test(admin.uuid)) {
//         return admin.uuid;
//     }

//     /* Fall back to `id` if it happens to be a UUID. */
//     if (typeof admin.id === "string" && UUID_V4_PATTERN.test(admin.id)) {
//         return admin.id;
//     }

//     /* Nothing UUID-shaped — auth is malformed for our service. */
//     const err = new Error(
//         "Admin authentication is malformed."
//     );
//     err.status = 401;
//     err.code = "ADMIN_NOT_AUTHENTICATED";
//     throw err;
// }

// /**
//  * Normalize a locked-until value to an ISO string, or null.
//  * Accepts Date, ISO string, or numeric epoch.
//  */
// function normalizeLockedUntil(value) {
//     if (value === null || value === undefined) return null;

//     const d = value instanceof Date ? value : new Date(value);
//     if (!Number.isFinite(d.getTime())) return null;

//     return d.toISOString();
// }

// /**
//  * Pick the RFC 6750 `error` code that matches an auth failure.
//  */
// function wwwAuthenticateErrorFor(code) {
//     switch (code) {
//         case "ADMIN_TOKEN_MISSING":
//         case "ADMIN_NOT_AUTHENTICATED":
//             return "invalid_request";
//         case "ADMIN_TOKEN_EXPIRED":
//             return "invalid_token";
//         default:
//             return "invalid_token";
//     }
// }

// /**
//  * Send a normalized error response.
//  * Uses err.status / err.code if present, otherwise defaults.
//  * Adds WWW-Authenticate for 401 and Retry-After for 429/423.
//  */
// function sendError(res, error, defaults = {}, req = null) {
//     const rawStatus =
//         Number.isInteger(error?.status) && error.status >= 400
//             ? error.status
//             : defaults.status || 500;

//     /* Clamp to a valid HTTP status. */
//     const status = Math.min(Math.max(rawStatus, 400), 599);

//     const code =
//         typeof error?.code === "string" && error.code
//             ? error.code
//             : defaults.code || "ADMIN_UNKNOWN_ERROR";

//     /* In production, only pass through messages for known
//        codes; anything else uses the safe default. */
//     const isProduction = process.env.NODE_ENV === "production";
//     const knownError =
//         typeof error?.code === "string" && error.code.startsWith("ADMIN_");

//     const message =
//         !isProduction || knownError
//             ? typeof error?.message === "string" && error.message
//                 ? error.message
//                 : defaults.message || "An unexpected error occurred."
//             : defaults.message || "An unexpected error occurred.";

//     const body = { success: false, code, message };

//     /* Pass through locked_until for lock-out responses. */
//     if (error?.locked_until) {
//         const iso = normalizeLockedUntil(error.locked_until);
//         if (iso) body.locked_until = iso;
//     }

//     /* Pass through retry_after for rate-limited responses. */
//     if (Number.isFinite(error?.retry_after)) {
//         body.retry_after_seconds = Math.trunc(error.retry_after);
//         if (typeof res.set === "function") {
//             res.set("Retry-After", String(Math.trunc(error.retry_after)));
//         }
//     }

//     /* RFC 6750: 401 responses should advertise the scheme. */
//     if (status === 401 && typeof res.set === "function") {
//         const wwwError = wwwAuthenticateErrorFor(code);
//         res.set(
//             "WWW-Authenticate",
//             `Bearer realm="sjr-crownia-admin", error="${wwwError}"`
//         );
//     }

//     /* Auth responses must never be cached. */
//     if (typeof res.set === "function") {
//         res.set(
//             "Cache-Control",
//             "no-store, no-cache, must-revalidate, private"
//         );
//         res.set("Pragma", "no-cache");
//     }

//     /* Log the failure. Never log tokens or passwords. */
//     logger.warn("auth.error", {
//         ...requestContext(req),
//         status,
//         code,
//         message,
//     });

//     return res.status(status).json(body);
// }

// /**
//  * Ensure a service result has the expected shape before
//  * sending it to the client. Throws a 500 on malformed data.
//  * Rejects undefined, null, and empty strings for required
//  * fields.
//  */
// function requireResult(result, fields) {
//     if (!result || typeof result !== "object") {
//         const err = new Error(
//             "Internal admin auth response is malformed."
//         );
//         err.status = 500;
//         err.code = "ADMIN_RESPONSE_MALFORMED";
//         throw err;
//     }

//     for (const field of fields) {
//         const value = result[field];
//         if (value === undefined || value === null || value === "") {
//             const err = new Error(
//                 `Internal admin auth response is missing "${field}".`
//             );
//             err.status = 500;
//             err.code = "ADMIN_RESPONSE_MALFORMED";
//             throw err;
//         }
//     }

//     return result;
// }

// /**
//  * Validate the token-bearing portion of a login/refresh
//  * response: access_token must be a non-empty string; at
//  * least one of expires_in / expires_in_seconds must be
//  * present.
//  *
//  * @param {object} result
//  * @param {{ requireRefresh?: boolean }} [opts]
//  */
// function requireTokenResponse(result, opts = {}) {
//     const { requireRefresh = false } = opts;

//     requireResult(result, ["admin", "access_token", "token_type"]);

//     if (typeof result.access_token !== "string") {
//         const err = new Error(
//             "Internal admin auth response has a non-string access_token."
//         );
//         err.status = 500;
//         err.code = "ADMIN_RESPONSE_MALFORMED";
//         throw err;
//     }

//     const hasExpires =
//         result.expires_in !== undefined ||
//         result.expires_in_seconds !== undefined;

//     if (!hasExpires) {
//         const err = new Error(
//             "Internal admin auth response is missing expires_in / expires_in_seconds."
//         );
//         err.status = 500;
//         err.code = "ADMIN_RESPONSE_MALFORMED";
//         throw err;
//     }

//     if (requireRefresh) {
//         if (
//             typeof result.refresh_token !== "string" ||
//             result.refresh_token.length === 0
//         ) {
//             const err = new Error(
//                 "Internal admin auth response is missing refresh_token."
//             );
//             err.status = 500;
//             err.code = "ADMIN_RESPONSE_MALFORMED";
//             throw err;
//         }
//     }

//     requireResult(result.admin, ["id"]);

//     if (typeof result.admin.id !== "string") {
//         const err = new Error(
//             "Internal admin auth response has a non-string admin.id."
//         );
//         err.status = 500;
//         err.code = "ADMIN_RESPONSE_MALFORMED";
//         throw err;
//     }

//     return result;
// }

// /**
//  * Attach no-store headers to any outgoing auth response.
//  */
// function setNoStore(res) {
//     if (typeof res?.set !== "function") return;
//     res.set(
//         "Cache-Control",
//         "no-store, no-cache, must-revalidate, private"
//     );
//     res.set("Pragma", "no-cache");
// }

// /**
//  * Best-effort scrub of sensitive values from req.body after
//  * they've been consumed. Reduces the window in which plaintext
//  * secrets sit in memory.
//  */
// function scrubBody(req, keys = []) {
//     if (!req || !req.body || typeof req.body !== "object") return;
//     for (const key of keys) {
//         if (key in req.body) {
//             try {
//                 req.body[key] = "";
//             } catch (_) {
//                 /* frozen body — ignore */
//             }
//         }
//     }
// }

// /* =========================================================
//    CONTROLLER
// ========================================================= */

// const adminAuthController = {
//     /* -----------------------------------------
//        POST /auth/login
//     ----------------------------------------- */
//     async login(req, res, next) {
//         const ctx = requestContext(req);
//         const started = Date.now();

//         let attemptedEmail = null;

//         try {
//             const body = requireBodyObject(req);

//             const email = requireEmail(body.email);
//             attemptedEmail = email;

//             const password = requirePassword(body.password);

//             /* Scrub the plaintext password ASAP. */
//             scrubBody(req, ["password"]);

//             logger.info("login.attempt", {
//                 ...ctx,
//                 email,
//             });

//             const result = await adminAuthService.login({
//                 email,
//                 password,
//             });

//             requireTokenResponse(result, { requireRefresh: true });

//             setNoStore(res);

//             logger.info("login.success", {
//                 ...ctx,
//                 email,
//                 admin_id: result.admin?.id || null,
//                 admin_user_id: result.admin?.userId || null,
//                 admin_role: result.admin?.role || null,
//                 duration_ms: Date.now() - started,
//             });

//             return res.status(200).json({
//                 success: true,
//                 message: "Admin login successful.",
//                 data: result,
//             });
//         } catch (error) {
//             if (error && error.status) {
//                 logger.warn("login.failure", {
//                     ...ctx,
//                     email: attemptedEmail,
//                     code: error.code || null,
//                     status: error.status,
//                     duration_ms: Date.now() - started,
//                 });

//                 return sendError(
//                     res,
//                     error,
//                     {
//                         status: 401,
//                         code: "ADMIN_LOGIN_FAILED",
//                         message: "Admin login failed.",
//                     },
//                     req
//                 );
//             }

//             logger.error("login.unexpected_error", {
//                 ...ctx,
//                 email: attemptedEmail,
//                 error_message: error?.message || String(error),
//                 duration_ms: Date.now() - started,
//             });

//             setNoStore(res);
//             return next(error);
//         }
//     },

//     /* -----------------------------------------
//        POST /auth/refresh
//     ----------------------------------------- */
//     async refresh(req, res, next) {
//         const ctx = requestContext(req);
//         const started = Date.now();

//         try {
//             const body = requireBodyObject(req);

//             const refresh_token = requireRefreshToken(
//                 body.refresh_token
//             );

//             /* Scrub the token after extraction. */
//             scrubBody(req, ["refresh_token"]);

//             logger.info("refresh.attempt", ctx);

//             const result = await adminAuthService.refresh({
//                 refresh_token,
//             });

//             requireTokenResponse(result, {
//                 /* Rotation may be disabled, so refresh_token is
//                    only required when the service returns it. */
//                 requireRefresh: false,
//             });

//             setNoStore(res);

//             logger.info("refresh.success", {
//                 ...ctx,
//                 admin_id: result.admin?.id || null,
//                 rotated: typeof result.refresh_token === "string",
//                 duration_ms: Date.now() - started,
//             });

//             return res.status(200).json({
//                 success: true,
//                 message: "Admin token refreshed.",
//                 data: result,
//             });
//         } catch (error) {
//             if (error && error.status) {
//                 logger.warn("refresh.failure", {
//                     ...ctx,
//                     code: error.code || null,
//                     status: error.status,
//                     duration_ms: Date.now() - started,
//                 });

//                 return sendError(
//                     res,
//                     error,
//                     {
//                         status: 401,
//                         code: "ADMIN_REFRESH_FAILED",
//                         message: "Admin token refresh failed.",
//                     },
//                     req
//                 );
//             }

//             logger.error("refresh.unexpected_error", {
//                 ...ctx,
//                 error_message: error?.message || String(error),
//                 duration_ms: Date.now() - started,
//             });

//             setNoStore(res);
//             return next(error);
//         }
//     },

//     /* -----------------------------------------
//        POST /auth/logout
//        Stateless — client discards tokens.
//        Body must be empty or {}.
//     ----------------------------------------- */
//     async logout(req, res, next) {
//         const ctx = requestContext(req);
//         const started = Date.now();

//         try {
//             /* Reject any body content. */
//             requireEmptyBodyObject(req);

//             /* Let the service have a say (currently a no-op,
//                but reserved for future jti denylist). */
//             const serviceResult = await adminAuthService.logout({
//                 req,
//             });

//             setNoStore(res);

//             const payload = {
//                 success: true,
//                 message: "Admin logged out.",
//             };

//             if (serviceResult && typeof serviceResult === "object") {
//                 if (serviceResult.message) {
//                     payload.message = serviceResult.message;
//                 }
//                 if (serviceResult.data !== undefined) {
//                     payload.data = serviceResult.data;
//                 }
//             }

//             logger.info("logout.success", {
//                 ...ctx,
//                 admin_id: req.admin?.id || null,
//                 admin_uuid: req.admin?.uuid || null,
//                 duration_ms: Date.now() - started,
//             });

//             return res.status(200).json(payload);
//         } catch (error) {
//             if (error && error.status) {
//                 logger.warn("logout.failure", {
//                     ...ctx,
//                     code: error.code || null,
//                     status: error.status,
//                     duration_ms: Date.now() - started,
//                 });

//                 return sendError(
//                     res,
//                     error,
//                     {
//                         status: 400,
//                         code: "ADMIN_LOGOUT_FAILED",
//                         message: "Admin logout failed.",
//                     },
//                     req
//                 );
//             }

//             logger.error("logout.unexpected_error", {
//                 ...ctx,
//                 error_message: error?.message || String(error),
//                 duration_ms: Date.now() - started,
//             });

//             setNoStore(res);
//             return next(error);
//         }
//     },

//     /* -----------------------------------------
//        GET /auth/me
//     ----------------------------------------- */
//     async me(req, res, next) {
//         const ctx = requestContext(req);
//         const started = Date.now();

//         try {
//             const adminUuid = requireAdminId(req);

//             logger.info("me.attempt", {
//                 ...ctx,
//                 admin_uuid: adminUuid,
//             });

//             const admin = await adminAuthService.me(adminUuid);

//             requireResult(admin, ["id", "email", "role"]);

//             setNoStore(res);

//             logger.info("me.success", {
//                 ...ctx,
//                 admin_uuid: adminUuid,
//                 admin_id: admin.id,
//                 admin_user_id: admin.userId || null,
//                 admin_role: admin.role,
//                 duration_ms: Date.now() - started,
//             });

//             return res.status(200).json({
//                 success: true,
//                 message: "Admin profile loaded.",
//                 data: admin,
//             });
//         } catch (error) {
//             if (error && error.status) {
//                 logger.warn("me.failure", {
//                     ...ctx,
//                     code: error.code || null,
//                     status: error.status,
//                     duration_ms: Date.now() - started,
//                 });

//                 return sendError(
//                     res,
//                     error,
//                     {
//                         status: 500,
//                         code: "ADMIN_ME_FAILED",
//                         message: "Failed to load admin profile.",
//                     },
//                     req
//                 );
//             }

//             logger.error("me.unexpected_error", {
//                 ...ctx,
//                 error_message: error?.message || String(error),
//                 duration_ms: Date.now() - started,
//             });

//             setNoStore(res);
//             return next(error);
//         }
//     },
// };

// /* =========================================================
//    EXPORTS
// ========================================================= */

// module.exports = adminAuthController;
// module.exports.LIMITS = LIMITS;
// module.exports.EMAIL_PATTERN = EMAIL_PATTERN;
// module.exports.UUID_V4_PATTERN = UUID_V4_PATTERN;
// module.exports.NUMERIC_ID_PATTERN = NUMERIC_ID_PATTERN;
// module.exports.logger = logger;


"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN AUTH CONTROLLER

   FILE:
   src/controllers/admin/adminAuthController.js

   RESPONSIBILITY
   ---------------------------------------------------------
   • POST /auth/login    — authenticate + issue tokens
   • POST /auth/refresh  — exchange refresh token for access token
   • POST /auth/logout   — stateless, discard tokens client-side
   • GET  /auth/me       — return the authenticated admin

   DESIGN NOTES
   ---------------------------------------------------------
   • This controller is defensive: even if the route-level
     validators are bypassed (unit tests, scripts, admin CLI),
     the controller still validates inputs before calling
     the service.
   • Every error path returns the SAME envelope:
       { success: false, code, message, [locked_until] }
   • Success paths never leak passwordHash, failedLoginAttempts,
     or any internal field.
   • All limits are declared once at the top so the controller,
     the route validators, and the service stay in sync.
   • No logging is performed here. Unexpected errors are
     forwarded to the global error handler via next(error).

   IDENTITY MODEL
   ---------------------------------------------------------
   `authenticateAdminJWT` sets:
     req.admin.id     — numeric id AS A STRING (e.g. "3")
     req.admin.userId — numeric id AS AN INTEGER
     req.admin.uuid   — the Admin UUID v4

   `adminAuthService.me()` expects a UUID. So `requireAdminId`
   returns the UUID (falling back to `id` when it is a UUID)
   for use by the service.
========================================================= */

const adminAuthService = require(
    "../../services/admin/adminAuthService"
);

/* =========================================================
   INPUT LIMITS
   ---------------------------------------------------------
   Mirrors validateAdminAuthInput.js and adminAuthService.js.
   If you change a limit anywhere, change it in all three.
========================================================= */

const LIMITS = Object.freeze({
    email:        { min: 5,  max: 180  },
    password:     { min: 1,  max: 128  },
    refreshToken: { min: 20, max: 2048 },
    adminId:      { min: 36, max: 36   },
});

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_V4_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const NUMERIC_ID_PATTERN = /^\d+$/;

/* =========================================================
   INTERNAL HELPERS
========================================================= */

/**
 * Build a validation error with the same shape as the
 * service's errors: { status, code, message }.
 */
function validationError(code, message) {
    const err = new Error(message);
    err.status = 400;
    err.code = code;
    return err;
}

/**
 * Ensure req.body is a plain object. Returns the object or
 * throws a 400.
 */
function requireBodyObject(req) {
    const body = req.body;

    if (!body || typeof body !== "object" || Array.isArray(body)) {
        throw validationError(
            "ADMIN_INVALID_INPUT",
            "Request body must be a JSON object."
        );
    }

    return body;
}

/**
 * Ensure req.body is absent, null, `{}`, or throws a 400.
 * Used by /auth/logout which takes no fields.
 */
function requireEmptyBodyObject(req) {
    const body = req.body;

    if (body === undefined || body === null) return {};

    if (typeof body !== "object" || Array.isArray(body)) {
        throw validationError(
            "ADMIN_INVALID_INPUT",
            "Request body must be a JSON object."
        );
    }

    const keys = Object.keys(body);
    if (keys.length > 0) {
        throw validationError(
            "ADMIN_INVALID_INPUT",
            `Unexpected fields: ${keys.join(", ")}.`
        );
    }

    return body;
}

/**
 * Validate + normalize an email field.
 * Returns the cleaned, lowercased email or throws.
 */
function requireEmail(value) {
    if (typeof value !== "string") {
        throw validationError(
            "ADMIN_INVALID_INPUT",
            "email must be a string."
        );
    }

    const clean = value.trim();

    if (clean.length < LIMITS.email.min) {
        throw validationError(
            "ADMIN_INVALID_INPUT",
            `email must be at least ${LIMITS.email.min} characters.`
        );
    }

    if (clean.length > LIMITS.email.max) {
        throw validationError(
            "ADMIN_INVALID_INPUT",
            `email must be at most ${LIMITS.email.max} characters.`
        );
    }

    if (!EMAIL_PATTERN.test(clean)) {
        throw validationError(
            "ADMIN_INVALID_INPUT",
            "email must be a valid address."
        );
    }

    return clean.toLowerCase();
}

/**
 * Validate a password field. Passwords are never trimmed.
 * Returns the raw string or throws.
 */
function requirePassword(value) {
    if (typeof value !== "string") {
        throw validationError(
            "ADMIN_INVALID_INPUT",
            "password must be a string."
        );
    }

    if (value.length === 0) {
        throw validationError(
            "ADMIN_INVALID_INPUT",
            "password is required."
        );
    }

    if (value.length > LIMITS.password.max) {
        throw validationError(
            "ADMIN_INVALID_INPUT",
            `password must be at most ${LIMITS.password.max} characters.`
        );
    }

    return value;
}

/**
 * Validate a refresh token field.
 * Returns the trimmed token or throws.
 */
function requireRefreshToken(value) {
    if (typeof value !== "string") {
        throw validationError(
            "ADMIN_REFRESH_TOKEN_MISSING",
            "refresh_token is required."
        );
    }

    const clean = value.trim();

    if (clean.length < LIMITS.refreshToken.min) {
        throw validationError(
            "ADMIN_REFRESH_TOKEN_INVALID",
            "refresh_token is malformed."
        );
    }

    if (clean.length > LIMITS.refreshToken.max) {
        throw validationError(
            "ADMIN_REFRESH_TOKEN_INVALID",
            "refresh_token is too long."
        );
    }

    /* JWT shape: three dot-separated parts. */
    if (clean.split(".").length !== 3) {
        throw validationError(
            "ADMIN_REFRESH_TOKEN_INVALID",
            "refresh_token is malformed."
        );
    }

    return clean;
}

/**
 * Validate req.admin and return the UUID (the value that
 * `adminAuthService.me()` expects).
 *
 * `authenticateAdminJWT` sets:
 *   req.admin.id   — numeric string (e.g. "3")
 *   req.admin.uuid — UUID v4
 *
 * Falls back to req.admin.id when it looks like a UUID
 * (some deployments use the UUID as `id`).
 *
 * Throws 401 when authentication is missing or malformed.
 */
function requireAdminId(req) {
    const admin = req.admin;

    if (!admin || typeof admin !== "object") {
        const err = new Error(
            "Admin authentication is required."
        );
        err.status = 401;
        err.code = "ADMIN_NOT_AUTHENTICATED";
        throw err;
    }

    /* Prefer the UUID field. */
    if (typeof admin.uuid === "string" && UUID_V4_PATTERN.test(admin.uuid)) {
        return admin.uuid;
    }

    /* Fall back to `id` if it happens to be a UUID. */
    if (typeof admin.id === "string" && UUID_V4_PATTERN.test(admin.id)) {
        return admin.id;
    }

    /* Nothing UUID-shaped — auth is malformed for our service. */
    const err = new Error(
        "Admin authentication is malformed."
    );
    err.status = 401;
    err.code = "ADMIN_NOT_AUTHENTICATED";
    throw err;
}

/**
 * Normalize a locked-until value to an ISO string, or null.
 * Accepts Date, ISO string, or numeric epoch.
 */
function normalizeLockedUntil(value) {
    if (value === null || value === undefined) return null;

    const d = value instanceof Date ? value : new Date(value);
    if (!Number.isFinite(d.getTime())) return null;

    return d.toISOString();
}

/**
 * Pick the RFC 6750 `error` code that matches an auth failure.
 */
function wwwAuthenticateErrorFor(code) {
    switch (code) {
        case "ADMIN_TOKEN_MISSING":
        case "ADMIN_NOT_AUTHENTICATED":
            return "invalid_request";
        case "ADMIN_TOKEN_EXPIRED":
            return "invalid_token";
        default:
            return "invalid_token";
    }
}

/**
 * Send a normalized error response.
 * Uses err.status / err.code if present, otherwise defaults.
 * Adds WWW-Authenticate for 401 and Retry-After for 429/423.
 */
function sendError(res, error, defaults = {}) {
    const rawStatus =
        Number.isInteger(error?.status) && error.status >= 400
            ? error.status
            : defaults.status || 500;

    /* Clamp to a valid HTTP status. */
    const status = Math.min(Math.max(rawStatus, 400), 599);

    const code =
        typeof error?.code === "string" && error.code
            ? error.code
            : defaults.code || "ADMIN_UNKNOWN_ERROR";

    /* In production, only pass through messages for known
       codes; anything else uses the safe default. */
    const isProduction = process.env.NODE_ENV === "production";
    const knownError =
        typeof error?.code === "string" && error.code.startsWith("ADMIN_");

    const message =
        !isProduction || knownError
            ? typeof error?.message === "string" && error.message
                ? error.message
                : defaults.message || "An unexpected error occurred."
            : defaults.message || "An unexpected error occurred.";

    const body = { success: false, code, message };

    /* Pass through locked_until for lock-out responses. */
    if (error?.locked_until) {
        const iso = normalizeLockedUntil(error.locked_until);
        if (iso) body.locked_until = iso;
    }

    /* Pass through retry_after for rate-limited responses. */
    if (Number.isFinite(error?.retry_after)) {
        body.retry_after_seconds = Math.trunc(error.retry_after);
        if (typeof res.set === "function") {
            res.set("Retry-After", String(Math.trunc(error.retry_after)));
        }
    }

    /* RFC 6750: 401 responses should advertise the scheme. */
    if (status === 401 && typeof res.set === "function") {
        const wwwError = wwwAuthenticateErrorFor(code);
        res.set(
            "WWW-Authenticate",
            `Bearer realm="sjr-crownia-admin", error="${wwwError}"`
        );
    }

    /* Auth responses must never be cached. */
    if (typeof res.set === "function") {
        res.set(
            "Cache-Control",
            "no-store, no-cache, must-revalidate, private"
        );
        res.set("Pragma", "no-cache");
    }

    return res.status(status).json(body);
}

/**
 * Ensure a service result has the expected shape before
 * sending it to the client. Throws a 500 on malformed data.
 * Rejects undefined, null, and empty strings for required
 * fields.
 */
function requireResult(result, fields) {
    if (!result || typeof result !== "object") {
        const err = new Error(
            "Internal admin auth response is malformed."
        );
        err.status = 500;
        err.code = "ADMIN_RESPONSE_MALFORMED";
        throw err;
    }

    for (const field of fields) {
        const value = result[field];
        if (value === undefined || value === null || value === "") {
            const err = new Error(
                `Internal admin auth response is missing "${field}".`
            );
            err.status = 500;
            err.code = "ADMIN_RESPONSE_MALFORMED";
            throw err;
        }
    }

    return result;
}

/**
 * Validate the token-bearing portion of a login/refresh
 * response: access_token must be a non-empty string; at
 * least one of expires_in / expires_in_seconds must be
 * present.
 *
 * @param {object} result
 * @param {{ requireRefresh?: boolean }} [opts]
 */
function requireTokenResponse(result, opts = {}) {
    const { requireRefresh = false } = opts;

    requireResult(result, ["admin", "access_token", "token_type"]);

    if (typeof result.access_token !== "string") {
        const err = new Error(
            "Internal admin auth response has a non-string access_token."
        );
        err.status = 500;
        err.code = "ADMIN_RESPONSE_MALFORMED";
        throw err;
    }

    const hasExpires =
        result.expires_in !== undefined ||
        result.expires_in_seconds !== undefined;

    if (!hasExpires) {
        const err = new Error(
            "Internal admin auth response is missing expires_in / expires_in_seconds."
        );
        err.status = 500;
        err.code = "ADMIN_RESPONSE_MALFORMED";
        throw err;
    }

    if (requireRefresh) {
        if (
            typeof result.refresh_token !== "string" ||
            result.refresh_token.length === 0
        ) {
            const err = new Error(
                "Internal admin auth response is missing refresh_token."
            );
            err.status = 500;
            err.code = "ADMIN_RESPONSE_MALFORMED";
            throw err;
        }
    }

    requireResult(result.admin, ["id"]);

    if (typeof result.admin.id !== "string") {
        const err = new Error(
            "Internal admin auth response has a non-string admin.id."
        );
        err.status = 500;
        err.code = "ADMIN_RESPONSE_MALFORMED";
        throw err;
    }

    return result;
}

/**
 * Attach no-store headers to any outgoing auth response.
 */
function setNoStore(res) {
    if (typeof res?.set !== "function") return;
    res.set(
        "Cache-Control",
        "no-store, no-cache, must-revalidate, private"
    );
    res.set("Pragma", "no-cache");
}

/**
 * Best-effort scrub of sensitive values from req.body after
 * they've been consumed. Reduces the window in which plaintext
 * secrets sit in memory.
 */
function scrubBody(req, keys = []) {
    if (!req || !req.body || typeof req.body !== "object") return;
    for (const key of keys) {
        if (key in req.body) {
            try {
                req.body[key] = "";
            } catch (_) {
                /* frozen body — ignore */
            }
        }
    }
}

/* =========================================================
   CONTROLLER
========================================================= */

const adminAuthController = {
    /* -----------------------------------------
       POST /auth/login
    ----------------------------------------- */
    async login(req, res, next) {
        try {
            const body = requireBodyObject(req);

            const email = requireEmail(body.email);
            const password = requirePassword(body.password);

            /* Scrub the plaintext password ASAP. */
            scrubBody(req, ["password"]);

            const result = await adminAuthService.login({
                email,
                password,
            });

            requireTokenResponse(result, { requireRefresh: true });

            setNoStore(res);

            return res.status(200).json({
                success: true,
                message: "Admin login successful.",
                data: result,
            });
        } catch (error) {
            if (error && error.status) {
                return sendError(res, error, {
                    status: 401,
                    code: "ADMIN_LOGIN_FAILED",
                    message: "Admin login failed.",
                });
            }

            setNoStore(res);
            return next(error);
        }
    },

    /* -----------------------------------------
       POST /auth/refresh
    ----------------------------------------- */
    async refresh(req, res, next) {
        try {
            const body = requireBodyObject(req);

            const refresh_token = requireRefreshToken(
                body.refresh_token
            );

            /* Scrub the token after extraction. */
            scrubBody(req, ["refresh_token"]);

            const result = await adminAuthService.refresh({
                refresh_token,
            });

            requireTokenResponse(result, {
                /* Rotation may be disabled, so refresh_token is
                   only required when the service returns it. */
                requireRefresh: false,
            });

            setNoStore(res);

            return res.status(200).json({
                success: true,
                message: "Admin token refreshed.",
                data: result,
            });
        } catch (error) {
            if (error && error.status) {
                return sendError(res, error, {
                    status: 401,
                    code: "ADMIN_REFRESH_FAILED",
                    message: "Admin token refresh failed.",
                });
            }

            setNoStore(res);
            return next(error);
        }
    },

    /* -----------------------------------------
       POST /auth/logout
       Stateless — client discards tokens.
       Body must be empty or {}.
    ----------------------------------------- */
    async logout(req, res, next) {
        try {
            /* Reject any body content. */
            requireEmptyBodyObject(req);

            /* Let the service have a say (currently a no-op,
               but reserved for future jti denylist). */
            const serviceResult = await adminAuthService.logout({
                req,
            });

            setNoStore(res);

            const payload = {
                success: true,
                message: "Admin logged out.",
            };

            if (serviceResult && typeof serviceResult === "object") {
                if (serviceResult.message) {
                    payload.message = serviceResult.message;
                }
                if (serviceResult.data !== undefined) {
                    payload.data = serviceResult.data;
                }
            }

            return res.status(200).json(payload);
        } catch (error) {
            if (error && error.status) {
                return sendError(res, error, {
                    status: 400,
                    code: "ADMIN_LOGOUT_FAILED",
                    message: "Admin logout failed.",
                });
            }

            setNoStore(res);
            return next(error);
        }
    },

    /* -----------------------------------------
       GET /auth/me
    ----------------------------------------- */
    async me(req, res, next) {
        try {
            const adminUuid = requireAdminId(req);

            const admin = await adminAuthService.me(adminUuid);

            requireResult(admin, ["id", "email", "role"]);

            setNoStore(res);

            return res.status(200).json({
                success: true,
                message: "Admin profile loaded.",
                data: admin,
            });
        } catch (error) {
            if (error && error.status) {
                return sendError(res, error, {
                    status: 500,
                    code: "ADMIN_ME_FAILED",
                    message: "Failed to load admin profile.",
                });
            }

            setNoStore(res);
            return next(error);
        }
    },
};

/* =========================================================
   EXPORTS
========================================================= */

module.exports = adminAuthController;
module.exports.LIMITS = LIMITS;
module.exports.EMAIL_PATTERN = EMAIL_PATTERN;
module.exports.UUID_V4_PATTERN = UUID_V4_PATTERN;
module.exports.NUMERIC_ID_PATTERN = NUMERIC_ID_PATTERN;