"use strict";

/* =========================================================
   SJR CROWNIA
   MODERATOR CATEGORY VALIDATOR

   FILE:
   src/validators/moderator/category/categoryValidator.js

   FIXES IN THIS REVISION (round 3)
   ---------------------------------------------------------
   • 🔴 FIX (admin-only actions enforced): `validateModeratorAdminAction`
     now rejects non-admin moderators that try to trigger
     `ADMIN_ONLY_MODERATOR_ACTIONS`. Previously the set was
     defined and exported but never checked, so a plain
     MODERATOR could call `restore` and reach the model
     layer, which threw `CATEGORY_OWNER_FORBIDDEN` (403) —
     correct status, wrong layer, opaque message.

   • 🔴 FIX (lock/unlock are admin-only): per the state
     diagram, only admin/superAdmin can manage lock state.
     Model rev 3's `isAdminActor` does not recognize
     `MODERATOR`, and `unlockCategory` / `unlockCategoryHierarchy`
     in service rev 3 require `isAdmin === true`. Adding
     `lock` and `unlock` to `ADMIN_ONLY_MODERATOR_ACTIONS`
     so a plain moderator gets a clean 403 here instead of
     an opaque model-layer rejection.

   • 🔴 FIX (auth context exposure): `requireAuthenticatedModerator`,
     `requireModeratorOrAdmin`, and `requireAdminCategory`
     now set `req.isAdmin`, `req.isModerator`,
     `req.isSuperAdmin`, and `req.authRole` from the
     resolved principal. Controllers can forward
     `{ isAdmin: req.isAdmin, role: req.authRole }` directly
     to service rev-3 functions without re-deriving.

   • 🔴 FIX (req.admin recognized): `resolveCurrentUser` now
     also considers `req.admin`, matching the seller
     validator. Admin-token flows that use `req.admin`
     previously failed all three auth gates with 403/401.

   • 🔴 FIX (prior gate honored): each auth gate now
     short-circuits when `req.isAdmin` / `req.isModerator`
     was set by a prior gate, so chained gates
     (`requireAdminCategory` → `requireModeratorOrAdmin`)
     no longer re-derive from a possibly-absent
     `req.user` / `req.moderator`.

   • 🔴 FIX (unknown fields): create and update now reject
     fields not in `MODERATOR_ALLOWED_CREATE_FIELDS` /
     `MODERATOR_ALLOWED_UPDATE_FIELDS` (parity with the
     seller validator's round-2 fix). Unknown keys were
     previously silently dropped.

   • 🔴 FIX (search wildcards): `validateModeratorCategoryQuery`
     no longer rejects `%` and `_` in `search`. The service
     escapes them via `escapeLikeWildcards()`, so
     `"50%"` and `"foo_bar"` must be searchable literally.
     This matches the seller validator (round 3).

   • 🔴 FIX (isActive type): `validateModeratorCategoryQuery`
     now writes a boolean to `req.query.isActive`, not the
     string `"true"` / `"false"`. The service's
     `getCategories` does `Boolean(isActive)`, so the
     string `"false"` was previously coerced to `true`.

   • 🔴 FIX (parentId normalization): `validateModeratorCreateCategory`
     lowercases `body.parentId` in `moderatorCategoryData`
     and `validateModeratorCategoryQuery` lowercases
     `req.query.parentId` in place. On case-sensitive DBs
     (SQLite, MySQL `utf8_bin`) uppercase UUIDs failed to
     match stored rows.

   • 🔴 FIX (boolean query parity): `parseBooleanQuery`
     now accepts `"1"` / `"0"` (string) — matches the
     seller validator. `coerceBooleanValue` also accepts
     `"1"` / `"0"`.

   PRESERVED FROM ROUND 2
   ---------------------------------------------------------
   • v4-only category ID pattern (UUID_V4_PATTERN).
   • `req.params.id` lowercased in place.
   • Protocol-relative URL rejection in `validateImage`.
   • Case-insensitive boolean coercion (`"TRUE"`, `"False"`).
   • `cascade` stripped from `req.query` on non-deactivate
     actions (dev-mode warning).
   • `isActive=all` passthrough (strips `req.query.isActive`).
   • `SAFE_MAX_LEVEL + 1` in the max-depth message.
   • `moderatorActionHint` route-supplied action name.

   IMPORTANT
   ---------------------------------------------------------
   This validator DOES NOT decide:

     • whether parentId exists
     • whether the parent level permits the child
     • whether the category is locked by a product
     • whether the category has children
     • whether the moderator owns the category
     • who the moderator is (auth middleware owns that)

   Those rules live in categoryService.js / moderator
   service layer.

   AUTHENTICATED USER
   ---------------------------------------------------------
   The authenticated moderator user ID is read by the
   controller from:

     req.authUserId        ← set by requireAuthenticatedModerator
     req.user.id
     req.moderator.id
     req.admin.id

   Never from req.body.

   NOTE ON `MODERATOR_ROLES` vs `ADMIN_ROLES`
   ---------------------------------------------------------
   `MODERATOR_ROLES` includes `ADMIN` and `SUPERADMIN`. As a
   result, `isModerator(admin)` returns `true`, so
   `requireAuthenticatedModerator` and `requireModeratorOrAdmin`
   behave identically today. They exist as two functions so
   that tightening `MODERATOR_ROLES` later (e.g. to just
   `["MODERATOR"]`) does not break `requireModeratorOrAdmin`
   silently — the two would then diverge as intended.

   OUTPUT CONTRACTS
   ---------------------------------------------------------
   On success:

     req.moderatorCategoryData = { ...sanitized fields }
     req.moderatorAction       = { type, cascade }
     req.authUserId            = <integer>           (auth gate)
     req.authRole              = <UPPERCASE|null>    (auth gate)
     req.isAdmin               = <boolean>           (auth gate)
     req.isModerator           = <boolean>           (auth gate)
     req.isSuperAdmin          = <boolean>           (auth gate)

   On failure:

     res.status(4xx).json({
       success: false,
       code,
       message,
       errors: [ { field, code, message } ]
     })
========================================================= */

const {
  CATEGORY_LEVELS,
  CATEGORY_MAX_LEVEL,
  CATEGORY_NAME_MIN_LENGTH,
  CATEGORY_NAME_MAX_LENGTH,
  CATEGORY_DESCRIPTION_MAX_LENGTH,
  CATEGORY_IMAGE_MAX_LENGTH,
  CATEGORY_NAME_REGEX,
} = require(
  "../../../constants/seller/category/categoryConstants"
);

/* =========================================================
   SAFE CONSTANT FALLBACKS
========================================================= */

const SAFE_MIN_NAME =
  Number.isInteger(CATEGORY_NAME_MIN_LENGTH)
    ? CATEGORY_NAME_MIN_LENGTH
    : 2;

const SAFE_MAX_NAME =
  Number.isInteger(CATEGORY_NAME_MAX_LENGTH)
    ? CATEGORY_NAME_MAX_LENGTH
    : 150;

const SAFE_MAX_DESCRIPTION =
  Number.isInteger(CATEGORY_DESCRIPTION_MAX_LENGTH)
    ? CATEGORY_DESCRIPTION_MAX_LENGTH
    : 2000;

const SAFE_MAX_IMAGE =
  Number.isInteger(CATEGORY_IMAGE_MAX_LENGTH)
    ? CATEGORY_IMAGE_MAX_LENGTH
    : 500;

const SAFE_MAX_LEVEL =
  Number.isInteger(CATEGORY_MAX_LEVEL)
    ? CATEGORY_MAX_LEVEL
    : 2;

const SAFE_MIN_LEVEL =
  Number.isInteger(CATEGORY_LEVELS?.CATEGORY)
    ? CATEGORY_LEVELS.CATEGORY
    : 0;

const SAFE_NAME_REGEX =
  CATEGORY_NAME_REGEX instanceof RegExp
    ? CATEGORY_NAME_REGEX
    : /^[A-Za-z0-9À-ÿ\u0100-\uFFFF][A-Za-z0-9À-ÿ\u0100-\uFFFF\s&'().,\-/]*$/;

/* v4-only pattern for category IDs. Kept separate from
   `isUUID` so general-purpose UUID checks stay v1-v5. */
const UUID_V4_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/* =========================================================
   COMMON HELPERS
========================================================= */

const isPlainObject = (value) => {
  if (
    value === null ||
    typeof value !== "object" ||
    Array.isArray(value)
  ) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
};

const isUUID = (value) => {
  if (typeof value !== "string") {
    return false;
  }
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value
  );
};

const isUUIDv4 = (value) => {
  if (typeof value !== "string") {
    return false;
  }
  return UUID_V4_PATTERN.test(value);
};

const cleanString = (value) => {
  if (typeof value !== "string") {
    return value;
  }
  return value.trim();
};

/* Coerce booleans consistently (case-insensitive strings,
   plus "1"/"0" for parity with the seller validator). */
const coerceBooleanValue = (value) => {
  if (value === true || value === false) return value;
  if (value === 1) return true;
  if (value === 0) return false;
  if (typeof value === "string") {
    const lower = value.trim().toLowerCase();
    if (lower === "true" || lower === "1") return true;
    if (lower === "false" || lower === "0") return false;
  }
  return null;
};

/* Case-insensitive string parsing; accepts "1"/"0" for
   parity with the seller validator. */
const parseBooleanQuery = (value) => {
  if (value === undefined || value === null || value === "") {
    return undefined;
  }
  if (value === true || value === 1) return true;
  if (value === false || value === 0) return false;
  if (typeof value === "string") {
    const lower = value.trim().toLowerCase();
    if (lower === "true" || lower === "1") return true;
    if (lower === "false" || lower === "0") return false;
  }
  return null;
};

const parseStrictInteger = (value) => {
  if (typeof value === "number") {
    return Number.isSafeInteger(value) ? value : null;
  }
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  if (!/^[+-]?\d+$/.test(trimmed)) {
    return null;
  }
  const numeric = Number(trimmed);
  return Number.isSafeInteger(numeric) ? numeric : null;
};

const normalizeUserId = (value) => {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  const numeric = parseStrictInteger(value);
  if (numeric === null || numeric <= 0) {
    return null;
  }
  return numeric;
};

const resolveAuthUserId = (req) => {
  if (!req) {
    return null;
  }

  if (req.authUserId !== undefined && req.authUserId !== null) {
    const fromAuth = normalizeUserId(req.authUserId);
    if (fromAuth !== null) {
      return fromAuth;
    }
  }

  if (req.user && req.user.id !== undefined && req.user.id !== null) {
    const fromUser = normalizeUserId(req.user.id);
    if (fromUser !== null) {
      return fromUser;
    }
  }

  if (req.admin && req.admin.id !== undefined && req.admin.id !== null) {
    const fromAdmin = normalizeUserId(req.admin.id);
    if (fromAdmin !== null) {
      return fromAdmin;
    }
  }

  if (
    req.moderator &&
    req.moderator.id !== undefined &&
    req.moderator.id !== null
  ) {
    const fromModerator = normalizeUserId(req.moderator.id);
    if (fromModerator !== null) {
      return fromModerator;
    }
  }

  return null;
};

/* 🔴 FIX: also considers `req.admin`, matching the seller
   validator. */
const resolveCurrentUser = (req) => {
  if (!req) {
    return null;
  }
  return req.user || req.admin || req.moderator || null;
};

const normalizeRole = (role) => {
  if (role === undefined || role === null) {
    return null;
  }
  const normalized = String(role).trim().toUpperCase();
  return normalized || null;
};

const containsLikeWildcard = (value) => {
  if (typeof value !== "string") {
    return false;
  }
  return /[%_]/.test(value);
};

const MODERATOR_ROLES = new Set([
  "MODERATOR",
  "ADMIN",
  "SUPERADMIN",
  "SUPER_ADMIN",
  "SUPER-ADMIN",
  "OWNER",
]);

const ADMIN_ROLES = new Set([
  "ADMIN",
  "SUPERADMIN",
  "SUPER_ADMIN",
  "SUPER-ADMIN",
  "OWNER",
]);

const isModerator = (user) => {
  if (!user) {
    return false;
  }
  if (user.isModerator === true || user.isModerator === "true") {
    return true;
  }
  const role = normalizeRole(user.role);
  return role !== null && MODERATOR_ROLES.has(role);
};

const isAdmin = (user) => {
  if (!user) {
    return false;
  }
  if (user.isAdmin === true || user.isAdmin === "true") {
    return true;
  }
  if (user.isSuperAdmin === true) {
    return true;
  }
  const role = normalizeRole(user.role);
  return role !== null && ADMIN_ROLES.has(role);
};

const isSuperAdmin = (user) => {
  if (!user) return false;
  if (user.isSuperAdmin === true) return true;
  const role = normalizeRole(user.role);
  return (
    role === "SUPERADMIN" ||
    role === "SUPER_ADMIN" ||
    role === "SUPER-ADMIN" ||
    role === "OWNER"
  );
};

/* 🔴 FIX: expose resolved role flags on req so controllers
   can forward to service rev 3 without re-deriving. */
const exposeAuthContext = (req, principal) => {
  const role = normalizeRole(principal?.role);
  const admin = isAdmin(principal);
  const moderator = isModerator(principal);
  const superAdmin = isSuperAdmin(principal);

  req.authRole = role;
  req.isAdmin = admin;
  req.isModerator = moderator;
  req.isSuperAdmin = superAdmin;
};

/* =========================================================
   FIELD-LEVEL VALIDATORS
========================================================= */

const validateCategoryName = (name) => {
  const errors = [];

  if (
    name === undefined ||
    name === null ||
    (typeof name === "string" && name.trim() === "")
  ) {
    errors.push({
      field: "name",
      code: "CATEGORY_NAME_REQUIRED",
      message: "Category name is required.",
    });
    return errors;
  }

  if (typeof name !== "string") {
    errors.push({
      field: "name",
      code: "CATEGORY_NAME_INVALID",
      message: "Category name must be text.",
    });
    return errors;
  }

  const cleaned = name.trim();

  if (cleaned.length < SAFE_MIN_NAME) {
    errors.push({
      field: "name",
      code: "CATEGORY_NAME_TOO_SHORT",
      message: `Category name must contain at least ${SAFE_MIN_NAME} characters.`,
    });
  }

  if (cleaned.length > SAFE_MAX_NAME) {
    errors.push({
      field: "name",
      code: "CATEGORY_NAME_TOO_LONG",
      message: `Category name cannot exceed ${SAFE_MAX_NAME} characters.`,
    });
  }

  if (cleaned.length > 0 && !SAFE_NAME_REGEX.test(cleaned)) {
    errors.push({
      field: "name",
      code: "CATEGORY_NAME_INVALID",
      message: "Category name contains unsupported characters.",
    });
  }

  return errors;
};

const validateDescription = (description) => {
  const errors = [];

  if (
    description === undefined ||
    description === null ||
    description === ""
  ) {
    return errors;
  }

  if (typeof description !== "string") {
    errors.push({
      field: "description",
      code: "CATEGORY_DESCRIPTION_INVALID",
      message: "Category description must be text.",
    });
    return errors;
  }

  if (description.trim().length > SAFE_MAX_DESCRIPTION) {
    errors.push({
      field: "description",
      code: "CATEGORY_DESCRIPTION_TOO_LONG",
      message: `Category description cannot exceed ${SAFE_MAX_DESCRIPTION} characters.`,
    });
  }

  return errors;
};

/* Reject protocol-relative URLs (`//host/path`).
   A browser interprets `//evil.com/x` as an absolute URL to
   `evil.com`, so allowing it in a stored image field is a
   content-injection vector. */
const validateImage = (image) => {
  const errors = [];

  if (image === undefined || image === null || image === "") {
    return errors;
  }

  if (typeof image !== "string") {
    errors.push({
      field: "image",
      code: "CATEGORY_IMAGE_INVALID",
      message: "Category image must be text.",
    });
    return errors;
  }

  const cleaned = image.trim();

  if (cleaned.length > SAFE_MAX_IMAGE) {
    errors.push({
      field: "image",
      code: "CATEGORY_IMAGE_TOO_LONG",
      message: `Category image path cannot exceed ${SAFE_MAX_IMAGE} characters.`,
    });
  }

  if (cleaned.length > 0) {
    const pattern =
      /^(?:https?:\/\/[^\s]+|\/(?!\/)[^\s\\]+)$/i;
    if (!pattern.test(cleaned)) {
      errors.push({
        field: "image",
        code: "CATEGORY_IMAGE_INVALID",
        message:
          "Category image must be an absolute HTTP(S) URL or a root-relative path (not `//host`).",
      });
    }
  }

  return errors;
};

const validateParentId = (parentId) => {
  const errors = [];

  if (
    parentId === undefined ||
    parentId === null ||
    parentId === ""
  ) {
    return errors;
  }

  if (typeof parentId !== "string") {
    errors.push({
      field: "parentId",
      code: "CATEGORY_PARENT_ID_INVALID",
      message: "Parent category ID must be a valid UUID v4.",
    });
    return errors;
  }

  const cleaned = parentId.trim();

  if (cleaned === "") {
    return errors;
  }

  if (!isUUIDv4(cleaned)) {
    errors.push({
      field: "parentId",
      code: "CATEGORY_PARENT_ID_INVALID",
      message: "Parent category ID must be a valid UUID v4.",
    });
  }

  return errors;
};

const validateLevel = (level) => {
  const errors = [];

  if (level === undefined || level === null || level === "") {
    return errors;
  }

  if (typeof level !== "number" || !Number.isInteger(level)) {
    errors.push({
      field: "level",
      code: "CATEGORY_INVALID_LEVEL",
      message: "Category level must be an integer.",
    });
    return errors;
  }

  if (level < SAFE_MIN_LEVEL) {
    errors.push({
      field: "level",
      code: "CATEGORY_INVALID_LEVEL",
      message: "Category level cannot be negative.",
    });
  }

  if (level > SAFE_MAX_LEVEL) {
    errors.push({
      field: "level",
      code: "CATEGORY_MAX_DEPTH_EXCEEDED",
      message: `Category hierarchy cannot exceed ${SAFE_MAX_LEVEL + 1} levels.`,
    });
  }

  return errors;
};

const validateIsActive = (value) => {
  const errors = [];

  if (value === undefined || value === null) {
    return errors;
  }

  const coerced = coerceBooleanValue(value);
  if (coerced !== null) {
    return errors;
  }

  errors.push({
    field: "isActive",
    code: "CATEGORY_INVALID_ACTIVE_STATUS",
    message: "isActive must be true or false.",
  });

  return errors;
};

const validateIsLocked = (value) => {
  const errors = [];

  if (value === undefined || value === null) {
    return errors;
  }

  const coerced = coerceBooleanValue(value);
  if (coerced !== null) {
    return errors;
  }

  errors.push({
    field: "isLocked",
    code: "CATEGORY_INVALID_LOCKED_STATUS",
    message: "isLocked must be true or false.",
  });

  return errors;
};

const validateCascade = (value) => {
  const errors = [];

  if (value === undefined || value === null || value === "") {
    return errors;
  }

  const parsed = parseBooleanQuery(value);
  if (parsed === null) {
    errors.push({
      field: "cascade",
      code: "CATEGORY_INVALID_CASCADE_FLAG",
      message: "cascade must be true or false.",
    });
  }

  return errors;
};

/* =========================================================
   FORBIDDEN / ALLOWLIST
========================================================= */

const MODERATOR_FORBIDDEN_CREATE_FIELDS = [
  "id",
  "createdBy",
  "updatedBy",
  "creatorId",
  "userId",
  "sellerId",
  "moderatorId",
  "level",
  "order",
  "isLocked",
  "lockedBy",
  "lockedAt",
  "deletedAt",
  "role",
  "isAdmin",
  "isModerator",
  "__allowInactiveCreate",
];

const MODERATOR_FORBIDDEN_UPDATE_FIELDS = [
  "id",
  "parentId",
  "level",
  "order",
  "createdBy",
  "updatedBy",
  "creatorId",
  "userId",
  "sellerId",
  "moderatorId",
  "isLocked",
  "lockedBy",
  "lockedAt",
  "deletedAt",
  "role",
  "isAdmin",
  "isModerator",
  "__allowInactiveCreate",
];

/* 🆕 allowlist for unknown-field rejection (parity with
   the seller validator's round-2 fix). */
const MODERATOR_ALLOWED_CREATE_FIELDS = new Set([
  "name",
  "description",
  "image",
  "parentId",
  "isActive",
]);

const MODERATOR_ALLOWED_UPDATE_FIELDS = new Set([
  "name",
  "description",
  "image",
]);

/* =========================================================
   AUTH GATES
   ---------------------------------------------------------
   Each gate:
     • honors pre-set req.isAdmin / req.isModerator from
       a prior gate (chained gates work)
     • falls back to req.user / req.admin / req.moderator
     • sets req.authUserId + req.authRole + role flags
========================================================= */

const requireAuthenticatedModerator = (req, res, next) => {
  const numeric = resolveAuthUserId(req);

  if (numeric === null) {
    return res.status(401).json({
      success: false,
      code: "AUTHENTICATION_REQUIRED",
      message: "Authenticated moderator is required.",
      errors: [],
    });
  }

  /* honor prior gate — but re-check moderator status unless
     already granted */
  if (req.isModerator !== true) {
    const user = resolveCurrentUser(req);

    if (!isModerator(user) && req.isAdmin !== true) {
      return res.status(403).json({
        success: false,
        code: "MODERATOR_REQUIRED",
        message:
          "Moderator or administrator privileges are required for this operation.",
        errors: [],
      });
    }

    exposeAuthContext(req, user);
  }

  req.authUserId = numeric;
  next();
};

const requireModeratorOrAdmin = (req, res, next) => {
  const user = resolveCurrentUser(req);

  const admin = req.isAdmin === true || isAdmin(user);
  const moderator = req.isModerator === true || isModerator(user);

  if (!admin && !moderator) {
    return res.status(403).json({
      success: false,
      code: "MODERATOR_REQUIRED",
      message:
        "Moderator or administrator privileges are required for this operation.",
      errors: [],
    });
  }

  const numeric = resolveAuthUserId(req);

  if (numeric === null) {
    return res.status(401).json({
      success: false,
      code: "AUTHENTICATION_REQUIRED",
      message: "Authenticated moderator is required.",
      errors: [],
    });
  }

  exposeAuthContext(req, user);
  req.authUserId = numeric;
  next();
};

const requireAdminCategory = (req, res, next) => {
  const user = resolveCurrentUser(req);

  const admin = req.isAdmin === true || isAdmin(user);

  if (!admin) {
    return res.status(403).json({
      success: false,
      code: "ADMIN_REQUIRED",
      message:
        "Administrator privileges are required for this operation.",
      errors: [],
    });
  }

  const numeric = resolveAuthUserId(req);

  if (numeric === null) {
    return res.status(401).json({
      success: false,
      code: "AUTHENTICATION_REQUIRED",
      message: "Authenticated user is required.",
      errors: [],
    });
  }

  exposeAuthContext(req, user);
  req.isAdmin = true;
  req.authUserId = numeric;
  next();
};

/* =========================================================
   PARAM VALIDATOR
========================================================= */

const validateModeratorCategoryId = (req, res, next) => {
  const id = req.params ? req.params.id : undefined;

  const trimmed =
    id === undefined || id === null
      ? ""
      : String(id).trim().toLowerCase();

  if (!trimmed || !isUUIDv4(trimmed)) {
    return res.status(400).json({
      success: false,
      code: "CATEGORY_ID_INVALID",
      message: "Category ID must be a valid UUID v4.",
      errors: [
        {
          field: "id",
          code: "CATEGORY_ID_INVALID",
          message: "Category ID must be a valid UUID v4.",
        },
      ],
    });
  }

  req.params.id = trimmed;
  next();
};

/* =========================================================
   NO-BODY VALIDATOR
========================================================= */

const validateNoBody = (req, res, next) => {
  const body = req.body;

  const isEmptyBody =
    body === undefined ||
    body === null ||
    (typeof body === "string" && body.trim() === "") ||
    (Array.isArray(body) && body.length === 0) ||
    (isPlainObject(body) && Object.keys(body).length === 0);

  if (!isEmptyBody) {
    return res.status(400).json({
      success: false,
      code: "UNEXPECTED_REQUEST_BODY",
      message: "This endpoint does not accept a request body.",
      errors: [
        {
          field: "body",
          code: "UNEXPECTED_REQUEST_BODY",
          message: "Request body must be empty.",
        },
      ],
    });
  }

  next();
};

/* =========================================================
   CREATE VALIDATOR
========================================================= */

const validateModeratorCreateCategory = (req, res, next) => {
  const errors = [];
  const body = req.body;

  if (!isPlainObject(body)) {
    return res.status(400).json({
      success: false,
      code: "INVALID_REQUEST_BODY",
      message: "Request body must be a valid object.",
      errors: [],
    });
  }

  errors.push(...validateCategoryName(body.name));
  errors.push(...validateDescription(body.description));

  if (
    body.image !== undefined &&
    body.image !== null &&
    body.image !== ""
  ) {
    errors.push(...validateImage(body.image));
  }

  errors.push(...validateParentId(body.parentId));

  if (body.isActive !== undefined) {
    const user = resolveCurrentUser(req);

    if (!isAdmin(user) && req.isAdmin !== true) {
      errors.push({
        field: "isActive",
        code: "FORBIDDEN_FIELDS",
        message:
          "Only administrators may set isActive during creation.",
      });
    } else {
      errors.push(...validateIsActive(body.isActive));
    }
  }

  const receivedForbidden = MODERATOR_FORBIDDEN_CREATE_FIELDS.filter(
    (field) => Object.prototype.hasOwnProperty.call(body, field)
  );

  if (receivedForbidden.length > 0) {
    errors.push({
      field: "body",
      code: "FORBIDDEN_FIELDS",
      message: `The following fields cannot be provided by the client: ${receivedForbidden.join(
        ", "
      )}.`,
    });
  }

  /* 🆕 unknown fields — parity with the seller validator. */
  const unknownFields = Object.keys(body).filter(
    (k) =>
      !MODERATOR_ALLOWED_CREATE_FIELDS.has(k) &&
      !MODERATOR_FORBIDDEN_CREATE_FIELDS.includes(k)
  );
  if (unknownFields.length > 0) {
    errors.push({
      field: "body",
      code: "CATEGORY_INVALID_INPUT",
      message: `Unexpected fields: ${unknownFields.join(", ")}.`,
    });
  }

  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      code: "CATEGORY_VALIDATION_FAILED",
      message: "Category validation failed.",
      errors,
    });
  }

  const data = {
    name: cleanString(body.name),
    description:
      body.description !== undefined && body.description !== null
        ? cleanString(body.description) || null
        : null,
    image:
      body.image !== undefined && body.image !== null
        ? cleanString(body.image) || null
        : null,
    parentId:
      body.parentId !== undefined &&
      body.parentId !== null &&
      body.parentId !== ""
        ? cleanString(body.parentId).toLowerCase()
        : null,
  };

  let allowInactive = false;

  if (body.isActive !== undefined) {
    const user = resolveCurrentUser(req);

    if (isAdmin(user) || req.isAdmin === true) {
      const normalized = coerceBooleanValue(body.isActive);
      if (normalized !== null) {
        data.isActive = normalized;
        if (normalized === false) {
          allowInactive = true;
        }
      }
    }
  }

  req.moderatorCategoryData = data;
  req.moderatorCreateFlags = { allowInactive };

  next();
};

/* =========================================================
   UPDATE VALIDATOR
========================================================= */

const validateModeratorUpdateCategory = (req, res, next) => {
  const errors = [];
  const body = req.body;

  if (!isPlainObject(body)) {
    return res.status(400).json({
      success: false,
      code: "INVALID_REQUEST_BODY",
      message: "Request body must be a valid object.",
      errors: [],
    });
  }

  const hasUpdateField = Array.from(MODERATOR_ALLOWED_UPDATE_FIELDS).some(
    (field) => Object.prototype.hasOwnProperty.call(body, field)
  );

  if (!hasUpdateField) {
    errors.push({
      field: "body",
      code: "NO_UPDATE_FIELDS",
      message: "At least one category field must be provided for update.",
    });
  }

  if (Object.prototype.hasOwnProperty.call(body, "name")) {
    errors.push(...validateCategoryName(body.name));
  }

  if (Object.prototype.hasOwnProperty.call(body, "description")) {
    errors.push(...validateDescription(body.description));
  }

  if (Object.prototype.hasOwnProperty.call(body, "image")) {
    errors.push(...validateImage(body.image));
  }

  const receivedForbidden = MODERATOR_FORBIDDEN_UPDATE_FIELDS.filter(
    (field) => Object.prototype.hasOwnProperty.call(body, field)
  );

  if (receivedForbidden.length > 0) {
    errors.push({
      field: "body",
      code: "FORBIDDEN_FIELDS",
      message: `The following fields cannot be changed through this endpoint: ${receivedForbidden.join(
        ", "
      )}.`,
    });
  }

  /* 🆕 unknown fields. */
  const unknownFields = Object.keys(body).filter(
    (k) =>
      !MODERATOR_ALLOWED_UPDATE_FIELDS.has(k) &&
      !MODERATOR_FORBIDDEN_UPDATE_FIELDS.includes(k)
  );
  if (unknownFields.length > 0) {
    errors.push({
      field: "body",
      code: "CATEGORY_INVALID_INPUT",
      message: `Unexpected fields: ${unknownFields.join(", ")}.`,
    });
  }

  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      code: "CATEGORY_VALIDATION_FAILED",
      message: "Category validation failed.",
      errors,
    });
  }

  const data = {};

  if (Object.prototype.hasOwnProperty.call(body, "name")) {
    data.name = cleanString(body.name);
  }

  if (Object.prototype.hasOwnProperty.call(body, "description")) {
    data.description =
      body.description === null
        ? null
        : cleanString(body.description) || null;
  }

  if (Object.prototype.hasOwnProperty.call(body, "image")) {
    data.image =
      body.image === null
        ? null
        : cleanString(body.image) || null;
  }

  req.moderatorCategoryData = data;
  next();
};

/* =========================================================
   ADMIN ACTION VALIDATOR
========================================================= */

const VALID_MODERATOR_ACTIONS = new Set([
  "lock",
  "unlock",
  "restore",
  "activate",
  "deactivate",
]);

/* 🔴 FIX: expanded to include lock/unlock (previously only
   restore). Per state diagram only admin/superAdmin can
   manage lock state. Model rev 3's `isAdminActor` doesn't
   recognize MODERATOR, and service rev-3 `unlockCategory`
   requires `isAdmin === true`. So a plain MODERATOR calling
   lock/unlock/restore must be rejected here. */
const ADMIN_ONLY_MODERATOR_ACTIONS = new Set([
  "lock",
  "unlock",
  "restore",
]);

const validateModeratorAdminAction = (req, res, next) => {
  const rawAction =
    req.moderatorActionHint ??
    req.params?.action ??
    req.params?.adminAction ??
    req.query?.action ??
    null;

  const action =
    rawAction === null || rawAction === undefined
      ? null
      : String(rawAction).trim().toLowerCase();

  if (!action || !VALID_MODERATOR_ACTIONS.has(action)) {
    return res.status(400).json({
      success: false,
      code: "CATEGORY_INVALID_ACTION",
      message: `Invalid moderator category action. Allowed actions: ${[
        ...VALID_MODERATOR_ACTIONS,
      ].join(", ")}.`,
      errors: [
        {
          field: "action",
          code: "CATEGORY_INVALID_ACTION",
          message: "Unsupported category action.",
        },
      ],
    });
  }

  /* 🔴 FIX: enforce admin-only actions. */
  if (ADMIN_ONLY_MODERATOR_ACTIONS.has(action)) {
    const user = resolveCurrentUser(req);
    const admin = req.isAdmin === true || isAdmin(user);

    if (!admin) {
      return res.status(403).json({
        success: false,
        code: "ADMIN_REQUIRED",
        message: `The "${action}" action requires administrator privileges.`,
        errors: [
          {
            field: "action",
            code: "ADMIN_REQUIRED",
            message: "Administrator privileges are required for this action.",
          },
        ],
      });
    }
  }

  let cascade = false;

  if (action === "deactivate") {
    const cascadeErrors = validateCascade(req.query?.cascade);

    if (cascadeErrors.length > 0) {
      return res.status(400).json({
        success: false,
        code: "CATEGORY_VALIDATION_FAILED",
        message: "Category validation failed.",
        errors: cascadeErrors,
      });
    }

    cascade = parseBooleanQuery(req.query?.cascade) === true;
  } else if (req.query && req.query.cascade !== undefined) {
    if (process.env.NODE_ENV !== "production") {
      // eslint-disable-next-line no-console
      console.warn(
        "[moderatorCategoryValidator] `cascade` query flag ignored for action=%s",
        action
      );
    }
    delete req.query.cascade;
  }

  req.moderatorAction = { type: action, cascade };
  next();
};

/* =========================================================
   QUERY VALIDATOR
========================================================= */

const validateModeratorCategoryQuery = (req, res, next) => {
  const query = req.query || {};

  const {
    parentId,
    level,
    search,
    isActive,
    isLocked,
    includeDeleted,
    page,
    limit,
  } = query;

  const errors = [];

  /* 🔴 FIX: lowercase `parentId` in req.query so case-
     sensitive DBs match. */
  if (parentId !== undefined && parentId !== null && parentId !== "") {
    const cleaned = String(parentId).trim().toLowerCase();

    if (!isUUIDv4(cleaned)) {
      errors.push({
        field: "parentId",
        code: "CATEGORY_PARENT_ID_INVALID",
        message: "parentId must be a valid UUID v4.",
      });
    } else {
      req.query.parentId = cleaned;
    }
  }

  if (level !== undefined && level !== null && level !== "") {
    const numeric = parseStrictInteger(level);

    if (numeric === null) {
      errors.push({
        field: "level",
        code: "CATEGORY_INVALID_LEVEL",
        message: "Level must be an integer.",
      });
    } else if (numeric < SAFE_MIN_LEVEL || numeric > SAFE_MAX_LEVEL) {
      errors.push({
        field: "level",
        code: "CATEGORY_MAX_DEPTH_EXCEEDED",
        message: `Level must be between ${SAFE_MIN_LEVEL} and ${SAFE_MAX_LEVEL}.`,
      });
    } else {
      req.query.level = numeric;
    }
  }

  /* 🔴 FIX: `%` and `_` are allowed — service escapes them
     via escapeLikeWildcards(), so `"50%"` and `"foo_bar"`
     must be searchable literally. */
  if (search !== undefined && search !== null) {
    if (typeof search !== "string") {
      errors.push({
        field: "search",
        code: "SEARCH_INVALID",
        message: "Search value must be text.",
      });
    } else if (search.trim().length > SAFE_MAX_NAME) {
      errors.push({
        field: "search",
        code: "SEARCH_TOO_LONG",
        message: `Search value cannot exceed ${SAFE_MAX_NAME} characters.`,
      });
    } else if (search.trim().length > 0) {
      req.query.search = search.trim();
    }
  }

  /* `isActive=all` is stripped from req.query once accepted,
     so downstream services cannot accidentally filter on the
     literal string "all". */
  if (isActive !== undefined) {
    const normalized = String(isActive).trim().toLowerCase();

    if (normalized === "all") {
      delete req.query.isActive;
    } else {
      const parsed = coerceBooleanValue(isActive);
      if (parsed === null) {
        errors.push({
          field: "isActive",
          code: "CATEGORY_INVALID_ACTIVE_STATUS",
          message: "isActive must be true, false, or all.",
        });
      } else {
        /* 🔴 FIX: boolean, not string. `getCategories` does
           `Boolean(isActive)`, so `"false"` was coerced to
           `true`. */
        req.query.isActive = parsed;
      }
    }
  }

  if (isLocked !== undefined) {
    const parsed = parseBooleanQuery(isLocked);

    if (parsed === null) {
      errors.push({
        field: "isLocked",
        code: "CATEGORY_INVALID_LOCKED_STATUS",
        message: "isLocked must be true or false.",
      });
    } else if (parsed !== undefined) {
      req.query.isLocked = parsed;
    }
  }

  if (includeDeleted !== undefined) {
    const parsed = parseBooleanQuery(includeDeleted);

    if (parsed === null) {
      errors.push({
        field: "includeDeleted",
        code: "CATEGORY_INVALID_INCLUDE_DELETED",
        message: "includeDeleted must be true or false.",
      });
    } else if (parsed === true) {
      const user = resolveCurrentUser(req);
      const admin = req.isAdmin === true || isAdmin(user);

      if (!admin) {
        errors.push({
          field: "includeDeleted",
          code: "CATEGORY_PERMISSION_DENIED",
          message: "includeDeleted is administrator-only.",
        });
      } else {
        req.query.includeDeleted = true;
      }
    } else if (parsed === false) {
      req.query.includeDeleted = false;
    }
  }

  if (page !== undefined && page !== null && page !== "") {
    const numeric = parseStrictInteger(page);

    if (numeric === null || numeric < 1) {
      errors.push({
        field: "page",
        code: "CATEGORY_INVALID_PAGE",
        message: "page must be a positive integer.",
      });
    } else {
      req.query.page = numeric;
    }
  }

  if (limit !== undefined && limit !== null && limit !== "") {
    const numeric = parseStrictInteger(limit);

    if (numeric === null || numeric < 1 || numeric > 100) {
      errors.push({
        field: "limit",
        code: "CATEGORY_INVALID_LIMIT",
        message: "limit must be an integer between 1 and 100.",
      });
    } else {
      req.query.limit = numeric;
    }
  }

  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      code: "CATEGORY_QUERY_VALIDATION_FAILED",
      message: "Category query validation failed.",
      errors,
    });
  }

  next();
};

/* =========================================================
   TEST HELPERS
========================================================= */

function _resetForTests() {
  // Reserved for parity with the rest of the validator suite.
  // This module has no module-scoped caches to clear.
  return true;
}

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
  /* -----------------------------------------------------
     AUTH GATES
  ----------------------------------------------------- */
  requireAuthenticatedModerator,
  requireModeratorOrAdmin,
  requireAdminCategory,

  /* -----------------------------------------------------
     PARAM / BODY VALIDATORS
  ----------------------------------------------------- */
  validateModeratorCategoryId,
  validateNoBody,

  validateModeratorCreateCategory,
  validateModeratorUpdateCategory,
  validateModeratorAdminAction,
  validateModeratorCategoryQuery,

  /* -----------------------------------------------------
     FIELD VALIDATORS (REUSABLE)
  ----------------------------------------------------- */
  validateCategoryName,
  validateDescription,
  validateImage,
  validateParentId,
  validateLevel,
  validateIsActive,
  validateIsLocked,
  validateCascade,

  /* -----------------------------------------------------
     HELPERS
  ----------------------------------------------------- */
  isUUID,
  isUUIDv4,
  isPlainObject,
  cleanString,
  coerceBooleanValue,
  parseBooleanQuery,
  parseStrictInteger,
  normalizeUserId,
  normalizeRole,
  containsLikeWildcard,
  isModerator,
  isAdmin,
  isSuperAdmin,
  resolveAuthUserId,
  resolveCurrentUser,
  exposeAuthContext,

  /* -----------------------------------------------------
     CONSTANTS
  ----------------------------------------------------- */
  VALID_MODERATOR_ACTIONS,
  ADMIN_ONLY_MODERATOR_ACTIONS,
  MODERATOR_ROLES,
  ADMIN_ROLES,
  MODERATOR_FORBIDDEN_CREATE_FIELDS,
  MODERATOR_FORBIDDEN_UPDATE_FIELDS,
  MODERATOR_ALLOWED_CREATE_FIELDS,
  MODERATOR_ALLOWED_UPDATE_FIELDS,
  UUID_V4_PATTERN,

  /* -----------------------------------------------------
     TEST HOOKS
  ----------------------------------------------------- */
  _resetForTests,
};