"use strict";

/*
=========================================================
SJR CROWNIA — SELLER PRODUCT MEDIA CONTROLLER
FILE: src/controllers/seller/product/productMediaController.js

DUPLICATE POLICY (SOURCE OF TRUTH = DB, PER PRODUCT)
---------------------------------------------------------
• Same image / video on the SAME product         → rejected
• Same image / video on a DIFFERENT product      → allowed
• Same bytes are stored ONCE on disk: two
  products share the same physical file via the
  manifest's refCount.

Layers:
  1. Middleware in-request hash check   (same request, same file twice)
  2. validateNoDuplicateUrlsInBatch     (in-request URL collision)
  3. validateNoDuplicateUrlsAgainstExisting
                                        (cross-request, per product)
  4. DB unique index (productId, url)   (race-condition backstop)

saveBuffer calls in this controller use:
    rejectDuplicates:    false   → never throw from the manifest
    skipDuplicateCheck:  false   → consult the manifest and REUSE
                                    the same physical file for
                                    the same hash (refCount++)
=========================================================
*/

const { isUUID } = require("validator");
const { Op } = require("sequelize");

const ProductMedia = require("../../../models/seller/product/ProductMedia");
const Product = require("../../../models/seller/product/Product");
const mediaStorage = require("../../../services/seller/product/mediaStorage");

const {
  validateMediaPayload: centralValidateMediaPayload,
} = require("../../../validators/seller/product/productMediaValidator");

/* =========================================================
   CONSTANTS
========================================================= */
const MEDIA_TYPES = Object.freeze([
  "MAIN_IMAGE",
  "GALLERY_IMAGE",
  "VIDEO",
  "VIDEO_THUMBNAIL",
]);

const IMAGE_UPLOAD_TYPES = Object.freeze([
  "MAIN_IMAGE",
  "GALLERY_IMAGE",
  "VIDEO_THUMBNAIL",
]);

const MEDIA_LIMITS = Object.freeze({
  MAIN_IMAGE: 1,
  GALLERY_IMAGE: 5,
  VIDEO: 5,
  VIDEO_THUMBNAIL: 5,
});

const MAX_MEDIA_ITEMS = 16;

const LIMITS = Object.freeze({
  URL_MIN: 1,
  URL_MAX: 1000,
  TITLE_MIN: 2,
  TITLE_MAX: 180,
  ALT_TEXT_MIN: 2,
  ALT_TEXT_MAX: 180,
  THUMBNAIL_URL_MIN: 1,
  THUMBNAIL_URL_MAX: 1000,
  SORT_ORDER_MIN: 0,
  SORT_ORDER_MAX: 1000,
  MEDIA_ID_LENGTH: 36,
  MAX_BODY_KEYS: 20,
});

const ALLOWED_MEDIA_FIELDS = new Set([
  "id",
  "type",
  "url",
  "thumbnailUrl",
  "title",
  "altText",
  "sortOrder",
]);

const PROTECTED_FIELDS = new Set([
  "productId",
  "sellerId",
  "createdBy",
  "updatedBy",
  "createdAt",
  "updatedAt",
  "deletedAt",
  "seller",
  "sellerInfo",
  "product",
]);

/* =========================================================
   BASIC HELPERS
========================================================= */
const isPlainObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const getSellerId = (req) =>
  req.seller?.id ||
  req.seller?.sellerId ||
  req.user?.id ||
  req.user?.sellerId ||
  req.auth?.id ||
  req.auth?.sellerId ||
  null;

const requireSeller = (req, res) => {
  const sellerId = getSellerId(req);

  if (sellerId === undefined || sellerId === null || sellerId === "") {
    res.status(401).json({
      success: false,
      message: "Seller authentication required.",
      code: "SELLER_AUTH_REQUIRED",
    });
    return null;
  }

  return sellerId;
};

const createValidationError = (
  message,
  code = "PRODUCT_MEDIA_VALIDATION_ERROR",
  statusCode = 422,
  details
) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.status = statusCode;
  error.code = code;

  if (details !== undefined) {
    error.details = details;
  }

  return error;
};

const createDuplicateError = (message, details = {}) =>
  createValidationError(
    message ||
      "This image or video is already attached to this product. Duplicates are not allowed.",
    "DUPLICATE_MEDIA_CONTENT",
    409,
    details
  );

const isDraftProduct = (product) =>
  String(product?.status || "").toUpperCase() === "DRAFT";

/* =========================================================
   URL CANONICALIZATION
========================================================= */
const canonicalizeUrl = (url) => {
  if (typeof url !== "string") return "";

  const trimmed = url.trim();
  if (!trimmed) return "";

  if (trimmed.startsWith("/")) {
    return trimmed.replace(/\/+$/, "");
  }

  try {
    const parsed = new URL(trimmed);

    parsed.protocol = parsed.protocol.toLowerCase();
    parsed.hostname = parsed.hostname.toLowerCase();

    let pathname = parsed.pathname;
    if (pathname.length > 1) {
      pathname = pathname.replace(/\/+$/, "");
    }

    return `${parsed.protocol}//${parsed.host}${pathname}${parsed.search || ""}`;
  } catch {
    return trimmed;
  }
};

/* =========================================================
   FIELD VALIDATORS
========================================================= */
const validateString = (
  value,
  field,
  { required = false, min, max, allowEmpty = false } = {}
) => {
  if (value === undefined || value === null) {
    if (required) {
      throw createValidationError(
        `${field} is required.`,
        `${field.toUpperCase()}_REQUIRED`
      );
    }
    return undefined;
  }

  if (typeof value !== "string") {
    throw createValidationError(
      `${field} must be a string.`,
      `INVALID_${field.toUpperCase()}`
    );
  }

  const trimmed = value.trim();

  if (trimmed.length === 0 && !allowEmpty) {
    if (required) {
      throw createValidationError(
        `${field} is required.`,
        `${field.toUpperCase()}_REQUIRED`
      );
    }
    return null;
  }

  if (min !== undefined && trimmed.length < min) {
    throw createValidationError(
      `${field} must contain at least ${min} characters.`,
      `${field.toUpperCase()}_MIN_LENGTH`
    );
  }

  if (max !== undefined && trimmed.length > max) {
    throw createValidationError(
      `${field} must not exceed ${max} characters.`,
      `${field.toUpperCase()}_MAX_LENGTH`
    );
  }

  if (/[\u0000-\u001F\u007F]/.test(trimmed)) {
    throw createValidationError(
      `${field} contains invalid control characters.`,
      `${field.toUpperCase()}_INVALID_CHARACTERS`
    );
  }

  return trimmed;
};

const CANONICAL_INTEGER_REGEX = /^-?\d+$/;

const coerceInteger = (value) => {
  if (typeof value === "number") return value;

  if (typeof value === "string") {
    const trimmed = value.trim();
    return CANONICAL_INTEGER_REGEX.test(trimmed) ? Number(trimmed) : value;
  }

  return value;
};

const validateInteger = (value, field, { required = false, min, max } = {}) => {
  if (value === undefined || value === null) {
    if (required) {
      throw createValidationError(
        `${field} is required.`,
        `${field.toUpperCase()}_REQUIRED`
      );
    }
    return undefined;
  }

  const coerced = coerceInteger(value);

  if (typeof coerced !== "number" || !Number.isFinite(coerced)) {
    throw createValidationError(
      `${field} must be a valid number.`,
      `INVALID_${field.toUpperCase()}`
    );
  }

  if (!Number.isInteger(coerced)) {
    throw createValidationError(
      `${field} must be an integer.`,
      `${field.toUpperCase()}_MUST_BE_INTEGER`
    );
  }

  if (min !== undefined && coerced < min) {
    throw createValidationError(
      `${field} must be at least ${min}.`,
      `${field.toUpperCase()}_MIN_VALUE`
    );
  }

  if (max !== undefined && coerced > max) {
    throw createValidationError(
      `${field} must not exceed ${max}.`,
      `${field.toUpperCase()}_MAX_VALUE`
    );
  }

  return coerced;
};

const validateUUID = (value, field, { required = false } = {}) => {
  if (value === undefined || value === null || value === "") {
    if (required) {
      throw createValidationError(
        `${field} is required.`,
        `${field.toUpperCase()}_REQUIRED`
      );
    }
    return undefined;
  }

  if (typeof value !== "string" || !isUUID(value, 4)) {
    throw createValidationError(
      `${field} must be a valid UUID v4.`,
      `INVALID_${field.toUpperCase()}`
    );
  }

  return value;
};

/* =========================================================
   PARAM HELPERS
========================================================= */
const requireProductId = (req, res) => {
  const productId = req.params?.productId;

  if (productId === undefined || productId === null || productId === "") {
    res.status(400).json({
      success: false,
      message: "Product ID is required.",
      code: "PRODUCT_ID_REQUIRED",
    });
    return null;
  }

  if (typeof productId !== "string" || !isUUID(productId, 4)) {
    res.status(400).json({
      success: false,
      message: "Invalid product ID. UUID v4 is required.",
      code: "INVALID_PRODUCT_ID",
    });
    return null;
  }

  return productId;
};

const requireMediaId = (req, res) => {
  const mediaId = req.params?.mediaId;

  if (mediaId === undefined || mediaId === null || mediaId === "") {
    res.status(400).json({
      success: false,
      message: "Media ID is required.",
      code: "MEDIA_ID_REQUIRED",
    });
    return null;
  }

  if (
    typeof mediaId !== "string" ||
    mediaId.length !== LIMITS.MEDIA_ID_LENGTH ||
    !isUUID(mediaId, 4)
  ) {
    res.status(400).json({
      success: false,
      message: "Invalid media ID. UUID v4 is required.",
      code: "INVALID_MEDIA_ID",
    });
    return null;
  }

  return mediaId;
};

/* =========================================================
   REQUEST BODY VALIDATION
========================================================= */
const validateRequestBody = (body, { allowEmpty = false } = {}) => {
  if (body === undefined || body === null) {
    if (allowEmpty) return {};

    throw createValidationError(
      "Request body is required.",
      "REQUEST_BODY_REQUIRED"
    );
  }

  if (Array.isArray(body)) {
    throw createValidationError(
      'Request body must be a JSON object. Send an array of media inside "media".',
      "INVALID_REQUEST_BODY"
    );
  }

  if (!isPlainObject(body)) {
    throw createValidationError(
      "Request body must be a JSON object.",
      "INVALID_REQUEST_BODY"
    );
  }

  const keys = Object.keys(body);

  if (keys.length > LIMITS.MAX_BODY_KEYS) {
    throw createValidationError(
      `Request body contains too many fields. Maximum allowed is ${LIMITS.MAX_BODY_KEYS}.`,
      "TOO_MANY_REQUEST_FIELDS"
    );
  }

  if (!allowEmpty && keys.length === 0) {
    throw createValidationError(
      "Request body cannot be empty.",
      "EMPTY_REQUEST_BODY"
    );
  }

  return body;
};

const rejectProtectedFields = (item, index) => {
  if (!isPlainObject(item)) return;

  const found = Object.keys(item).filter((field) =>
    PROTECTED_FIELDS.has(field)
  );

  if (found.length > 0) {
    throw createValidationError(
      `media[${index}] contains server-controlled field(s): ${found.join(", ")}.`,
      "PROTECTED_MEDIA_FIELDS",
      422,
      { index, fields: found }
    );
  }
};

const validateAllowedFields = (item, index) => {
  if (!isPlainObject(item)) return;

  const unknownFields = Object.keys(item).filter(
    (field) => !ALLOWED_MEDIA_FIELDS.has(field)
  );

  if (unknownFields.length > 0) {
    throw createValidationError(
      `media[${index}] contains unsupported field(s): ${unknownFields.join(", ")}.`,
      "UNKNOWN_MEDIA_FIELDS",
      422,
      { index, fields: unknownFields }
    );
  }
};

/* =========================================================
   MEDIA ITEM VALIDATION
========================================================= */
const validateMediaType = (value, index) => {
  if (typeof value !== "string") {
    throw createValidationError(
      `media[${index}].type is required and must be a string.`,
      "MEDIA_TYPE_REQUIRED",
      422,
      { index }
    );
  }

  const type = value.trim().toUpperCase();

  if (!MEDIA_TYPES.includes(type)) {
    throw createValidationError(
      `media[${index}].type must be one of: ${MEDIA_TYPES.join(", ")}.`,
      "INVALID_MEDIA_TYPE",
      422,
      { index, allowedTypes: MEDIA_TYPES, received: type }
    );
  }

  return type;
};

const optionalString = (value, index, name, min, max) => {
  if (value === undefined || value === null) return undefined;

  return validateString(value, `media[${index}].${name}`, {
    required: false,
    min,
    max,
  });
};

const validateMediaItem = (item, index) => {
  if (!isPlainObject(item)) {
    throw createValidationError(
      `media[${index}] must be an object.`,
      "INVALID_MEDIA_ITEM",
      422,
      { index }
    );
  }

  rejectProtectedFields(item, index);
  validateAllowedFields(item, index);

  if (item.id !== undefined && item.id !== null) {
    validateUUID(item.id, `media[${index}].id`);
  }

  const type = validateMediaType(item.type, index);

  const url = validateString(item.url, `media[${index}].url`, {
    required: true,
    min: LIMITS.URL_MIN,
    max: LIMITS.URL_MAX,
  });

  const title = optionalString(
    item.title,
    index,
    "title",
    LIMITS.TITLE_MIN,
    LIMITS.TITLE_MAX
  );

  const altText = optionalString(
    item.altText,
    index,
    "altText",
    LIMITS.ALT_TEXT_MIN,
    LIMITS.ALT_TEXT_MAX
  );

  const thumbnailUrl = optionalString(
    item.thumbnailUrl,
    index,
    "thumbnailUrl",
    LIMITS.THUMBNAIL_URL_MIN,
    LIMITS.THUMBNAIL_URL_MAX
  );

  const sortOrder =
    item.sortOrder === undefined || item.sortOrder === null
      ? undefined
      : validateInteger(item.sortOrder, `media[${index}].sortOrder`, {
          min: LIMITS.SORT_ORDER_MIN,
          max: LIMITS.SORT_ORDER_MAX,
        });

  if (type === "VIDEO_THUMBNAIL" && thumbnailUrl) {
    throw createValidationError(
      `media[${index}].thumbnailUrl is not allowed on VIDEO_THUMBNAIL.`,
      "INVALID_VIDEO_THUMBNAIL"
    );
  }

  const normalized = { type, url };

  if (item.id !== undefined && item.id !== null) normalized.id = item.id;
  if (title !== undefined) normalized.title = title;
  if (altText !== undefined) normalized.altText = altText;
  if (thumbnailUrl !== undefined) normalized.thumbnailUrl = thumbnailUrl;
  if (sortOrder !== undefined) normalized.sortOrder = sortOrder;

  const central = centralValidateMediaPayload(
    { ...normalized, sortOrder: normalized.sortOrder ?? 0 },
    { requireProductId: false }
  );

  if (!central.valid) {
    throw createValidationError(
      `media[${index}] validation failed.`,
      "MEDIA_VALIDATION_FAILED",
      422,
      central.errors
    );
  }

  return normalized;
};

const validateDuplicateMediaIds = (media) => {
  const seen = new Set();
  const duplicates = [];

  media.forEach((item, index) => {
    if (!isPlainObject(item) || item.id === undefined || item.id === null) {
      return;
    }

    const id = String(item.id).trim();
    if (!id) return;

    if (seen.has(id)) {
      duplicates.push({ index, id });
      return;
    }

    seen.add(id);
  });

  if (duplicates.length > 0) {
    throw createValidationError(
      "Duplicate media IDs are not allowed.",
      "DUPLICATE_MEDIA_IDS",
      422,
      { duplicates }
    );
  }
};

/* =========================================================
   IN-REQUEST DUPLICATE URL DETECTION
========================================================= */
const validateNoDuplicateUrlsInBatch = (incoming) => {
  const urlSeen = new Map();
  const thumbSeen = new Map();
  const duplicateUrls = [];
  const duplicateThumbs = [];

  incoming.forEach((item, index) => {
    if (!item || typeof item !== "object") return;

    if (typeof item.url === "string" && item.url.trim()) {
      const key = canonicalizeUrl(item.url);
      if (key) {
        if (!urlSeen.has(key)) urlSeen.set(key, []);
        urlSeen.get(key).push(index);
      }
    }

    if (
      typeof item.thumbnailUrl === "string" &&
      item.thumbnailUrl.trim()
    ) {
      const key = canonicalizeUrl(item.thumbnailUrl);
      if (key) {
        if (!thumbSeen.has(key)) thumbSeen.set(key, []);
        thumbSeen.get(key).push(index);
      }
    }
  });

  urlSeen.forEach((indexes, url) => {
    if (indexes.length > 1) duplicateUrls.push({ url, indexes });
  });

  thumbSeen.forEach((indexes, url) => {
    if (indexes.length > 1) duplicateThumbs.push({ url, indexes });
  });

  if (duplicateUrls.length > 0) {
    throw createDuplicateError(
      "The same media URL cannot be used more than once in the same request.",
      { urls: duplicateUrls }
    );
  }

  if (duplicateThumbs.length > 0) {
    throw createDuplicateError(
      "The same thumbnail URL cannot be used more than once in the same request.",
      { thumbnails: duplicateThumbs }
    );
  }
};

/* =========================================================
   CROSS-REQUEST DUPLICATE URL DETECTION
   ---------------------------------------------------------
   SCOPED PER PRODUCT. Two different products may use the
   same URL (they share the same physical file). The same
   product may not.
========================================================= */
const validateNoDuplicateUrlsAgainstExisting = ({
  existing,
  incoming,
  excludeIds = [],
}) => {
  const excluded = new Set(
    (Array.isArray(excludeIds) ? excludeIds : []).map((id) =>
      String(id).toLowerCase()
    )
  );

  const existingUrls = new Map();
  const existingThumbs = new Map();

  for (const row of existing) {
    if (!row) continue;

    const rowId = String(row.id).toLowerCase();
    if (excluded.has(rowId)) continue;

    if (typeof row.url === "string" && row.url.trim()) {
      const key = canonicalizeUrl(row.url);
      if (key && !existingUrls.has(key)) {
        existingUrls.set(key, {
          id: row.id,
          url: row.url,
          type: row.type,
        });
      }
    }

    if (typeof row.thumbnailUrl === "string" && row.thumbnailUrl.trim()) {
      const key = canonicalizeUrl(row.thumbnailUrl);
      if (key && !existingThumbs.has(key)) {
        existingThumbs.set(key, {
          id: row.id,
          url: row.thumbnailUrl,
          type: row.type,
        });
      }
    }
  }

  const duplicateUrls = [];
  const duplicateThumbs = [];

  incoming.forEach((item, index) => {
    if (!item || typeof item !== "object") return;

    if (typeof item.url === "string" && item.url.trim()) {
      const key = canonicalizeUrl(item.url);
      const match = key ? existingUrls.get(key) : null;

      if (match) {
        duplicateUrls.push({
          index,
          url: item.url,
          existingMediaId: match.id,
          existingType: match.type,
        });
      }
    }

    if (
      typeof item.thumbnailUrl === "string" &&
      item.thumbnailUrl.trim()
    ) {
      const key = canonicalizeUrl(item.thumbnailUrl);
      const match = key ? existingThumbs.get(key) : null;

      if (match) {
        duplicateThumbs.push({
          index,
          url: item.thumbnailUrl,
          existingMediaId: match.id,
          existingType: match.type,
        });
      }
    }
  });

  if (duplicateUrls.length > 0) {
    throw createDuplicateError(
      "This image or video is already attached to this product. Duplicate media URLs are not allowed.",
      { duplicates: duplicateUrls }
    );
  }

  if (duplicateThumbs.length > 0) {
    throw createDuplicateError(
      "This thumbnail is already attached to this product. Duplicate thumbnails are not allowed.",
      { duplicates: duplicateThumbs }
    );
  }
};

/* =========================================================
   LIMIT / SORT HELPERS
========================================================= */
const emptyCounts = () => ({
  MAIN_IMAGE: 0,
  GALLERY_IMAGE: 0,
  VIDEO: 0,
  VIDEO_THUMBNAIL: 0,
});

const validateMediaLimits = (media) => {
  const counts = emptyCounts();

  media.forEach((item) => {
    counts[item.type] += 1;
  });

  for (const type of MEDIA_TYPES) {
    if (counts[type] > MEDIA_LIMITS[type]) {
      throw createValidationError(
        `${type} maximum limit is ${MEDIA_LIMITS[type]}.`,
        `${type}_LIMIT`,
        422,
        {
          type,
          maximumAllowed: MEDIA_LIMITS[type],
          received: counts[type],
        }
      );
    }
  }

  return counts;
};

const validateMediaArray = (media) => {
  if (!Array.isArray(media)) {
    throw createValidationError(
      "media must be an array.",
      "MEDIA_MUST_BE_ARRAY"
    );
  }

  if (media.length === 0) {
    throw createValidationError(
      "At least one media item is required.",
      "MEDIA_REQUIRED"
    );
  }

  if (media.length > MAX_MEDIA_ITEMS) {
    throw createValidationError(
      `Maximum ${MAX_MEDIA_ITEMS} media items are allowed.`,
      "TOTAL_MEDIA_LIMIT",
      422,
      { maximumAllowed: MAX_MEDIA_ITEMS, received: media.length }
    );
  }

  const normalized = media.map((item, index) =>
    validateMediaItem(item, index)
  );

  validateDuplicateMediaIds(normalized);
  validateMediaLimits(normalized);
  validateNoDuplicateUrlsInBatch(normalized);

  return normalized;
};

const applyCombinedRules = ({ existing, incoming, replaceMainImage }) => {
  const counts = emptyCounts();

  existing.forEach((item) => {
    counts[item.type] += 1;
  });

  if (replaceMainImage) {
    counts.MAIN_IMAGE = 0;
  }

  incoming.forEach((item) => {
    counts[item.type] += 1;
  });

  for (const type of MEDIA_TYPES) {
    if (counts[type] > MEDIA_LIMITS[type]) {
      throw createValidationError(
        `Maximum ${MEDIA_LIMITS[type]} ${type
          .replace(/_/g, " ")
          .toLowerCase()}(s) allowed per product.`,
        `${type}_LIMIT`,
        422,
        {
          type,
          maximumAllowed: MEDIA_LIMITS[type],
          resulting: counts[type],
        }
      );
    }
  }

  const total = MEDIA_TYPES.reduce((sum, type) => sum + counts[type], 0);

  if (total > MAX_MEDIA_ITEMS) {
    throw createValidationError(
      `Maximum ${MAX_MEDIA_ITEMS} media items are allowed per product.`,
      "TOTAL_MEDIA_LIMIT",
      422,
      { maximumAllowed: MAX_MEDIA_ITEMS, resulting: total }
    );
  }

  if (counts.VIDEO_THUMBNAIL > 0 && counts.VIDEO === 0) {
    throw createValidationError(
      "VIDEO_THUMBNAIL cannot exist without at least one VIDEO.",
      "VIDEO_THUMBNAIL_WITHOUT_VIDEO",
      422
    );
  }

  return counts;
};

const assignSortOrders = (existingRemaining, incoming) => {
  const highest = {};

  existingRemaining.forEach((item) => {
    highest[item.type] = Math.max(
      highest[item.type] ?? -1,
      Number(item.sortOrder) || 0
    );
  });

  return incoming.map((item) => {
    if (item.sortOrder !== undefined) {
      highest[item.type] = Math.max(highest[item.type] ?? -1, item.sortOrder);
      return item;
    }

    highest[item.type] = (highest[item.type] ?? -1) + 1;

    return { ...item, sortOrder: highest[item.type] };
  });
};

/* =========================================================
   COLLECT ITEMS FROM THE REQUEST
========================================================= */
const bodyOf = (req) => (isPlainObject(req.body) ? req.body : {});

const cleanBodyString = (value) =>
  typeof value === "string" && value.trim() ? value.trim() : undefined;

const bodySortOrder = (body) => {
  if (
    body.sortOrder === undefined ||
    body.sortOrder === null ||
    body.sortOrder === ""
  ) {
    return undefined;
  }

  return validateInteger(body.sortOrder, "sortOrder", {
    min: LIMITS.SORT_ORDER_MIN,
    max: LIMITS.SORT_ORDER_MAX,
  });
};

const bodyImageType = (body, fallback) => {
  if (body.type === undefined || body.type === null || body.type === "") {
    return fallback;
  }

  const type = validateMediaType(body.type, 0);

  if (!IMAGE_UPLOAD_TYPES.includes(type)) {
    throw createValidationError(
      `Image uploads must use one of: ${IMAGE_UPLOAD_TYPES.join(", ")}. Use the /media/video endpoint for videos.`,
      "INVALID_UPLOAD_TYPE"
    );
  }

  return type;
};

const collectUploads = (req, { videoOnly = false } = {}) => {
  const body = bodyOf(req);
  const uploads = [];
  const title = cleanBodyString(body.title);
  const altText = cleanBodyString(body.altText);
  const baseSort = bodySortOrder(body);

  if (videoOnly) {
    const containers =
      Array.isArray(req.productVideos) && req.productVideos.length > 0
        ? req.productVideos
        : req.productVideo && typeof req.productVideo === "object"
        ? [req.productVideo]
        : [];

    containers.forEach((container, index) => {
      if (!container || typeof container !== "object") return;

      const video = container.video || container;

      uploads.push({
        kind: "video",
        type: "VIDEO",
        file: video,
        thumbnail:
          container.thumbnail && typeof container.thumbnail === "object"
            ? container.thumbnail
            : null,
        title:
          (containers.length === 1 ? title : undefined) ||
          (typeof video.originalname === "string" && video.originalname.trim()
            ? video.originalname.trim().slice(0, LIMITS.TITLE_MAX)
            : `Product video ${index + 1}`),
        altText,
        sortOrder: baseSort === undefined ? undefined : baseSort + index,
      });
    });

    return uploads;
  }

  const describeImage = (file, type, offset) => ({
    kind: "image",
    type,
    file,
    title:
      title ||
      (typeof file.originalName === "string" && file.originalName.trim()
        ? file.originalName.trim().slice(0, LIMITS.TITLE_MAX)
        : undefined),
    altText,
    sortOrder: baseSort === undefined ? undefined : baseSort + offset,
  });

  if (Array.isArray(req.productImages)) {
    const type = bodyImageType(body, "GALLERY_IMAGE");

    req.productImages.forEach((file, index) => {
      if (file && typeof file === "object") {
        uploads.push(describeImage(file, type, index));
      }
    });
  }

  if (req.productImage && typeof req.productImage === "object") {
    uploads.push(
      describeImage(
        req.productImage,
        bodyImageType(body, "MAIN_IMAGE"),
        uploads.length
      )
    );
  }

  return uploads;
};

const collectJsonItems = (req, hasUploads) => {
  const body = bodyOf(req);

  if (Array.isArray(body.media)) {
    return body.media.map((item) => {
      if (!isPlainObject(item)) return item;
      const { id, ...rest } = item;
      return rest;
    });
  }

  if (!hasUploads && (body.type !== undefined || body.url !== undefined)) {
    const { id, ...rest } = body;
    return [rest];
  }

  return [];
};

/* =========================================================
   PERSIST UPLOADS
   ---------------------------------------------------------
   ✅ FIX:
   Both saveBuffer calls use:
       rejectDuplicates:   false → never throw from the manifest
       skipDuplicateCheck: false → consult the manifest and
                                   REUSE the same physical file
                                   for the same hash
                                   (refCount++)

   The DB decides duplicate rejection per product.
========================================================= */
const persistUploads = async (productId, uploads, savedUrls) => {
  const items = [];

  for (const upload of uploads) {
    const folder = `products/${productId}/${
      upload.kind === "video" ? "videos" : "images"
    }`;

    /* ---------------------------------------------
       MAIN FILE (image or video)
    --------------------------------------------- */
    const stored = await mediaStorage.saveBuffer({
      buffer: upload.file.buffer,
      extension: upload.file.extension,
      folder,
      mimetype: upload.file.mimetype,

      /* ✅ Share the physical file when bytes match.
         The DB decides per-product duplicates. */
      rejectDuplicates: false,
      skipDuplicateCheck: false,
    });

    const url = stored.url;
    savedUrls.push(url);

    const item = { type: upload.type, url };

    if (upload.title) item.title = upload.title;
    if (upload.altText) item.altText = upload.altText;
    if (upload.sortOrder !== undefined) item.sortOrder = upload.sortOrder;

    /* ---------------------------------------------
       OPTIONAL THUMBNAIL (video only)
       ✅ Same treatment.
    --------------------------------------------- */
    if (upload.thumbnail && Buffer.isBuffer(upload.thumbnail.buffer)) {
      try {
        const thumbStored = await mediaStorage.saveBuffer({
          buffer: upload.thumbnail.buffer,
          extension: upload.thumbnail.extension,
          folder: `products/${productId}/thumbnails`,
          mimetype: upload.thumbnail.mimetype,

          /* ✅ Share the physical file when bytes match. */
          rejectDuplicates: false,
          skipDuplicateCheck: false,
        });

        savedUrls.push(thumbStored.url);
        item.thumbnailUrl = thumbStored.url;
      } catch (error) {
        /*
         * A video is still valid without its generated
         * thumbnail. The DB decides duplicates — not the
         * manifest.
         */
        console.error(
          "[SJR CROWNIA] Thumbnail could not be stored:",
          error
        );
      }
    }

    items.push(item);
  }

  return items;
};

const cleanupFiles = async (urls) => {
  await Promise.all(
    urls.filter(Boolean).map((url) => mediaStorage.removeByUrl(url))
  );
};

/* =========================================================
   OWNERSHIP
========================================================= */
const verifyProductOwnership = async (
  productId,
  sellerId,
  transaction = undefined
) => {
  const product = await Product.findOne({
    where: { id: productId, sellerId },
    attributes: ["id", "sellerId", "status"],
    ...(transaction
      ? { transaction, lock: transaction.LOCK.UPDATE }
      : {}),
  });

  if (!product) {
    throw createValidationError(
      "Product not found or does not belong to the authenticated seller.",
      "PRODUCT_NOT_FOUND",
      404
    );
  }

  return product;
};

/* =========================================================
   ERROR HANDLER
========================================================= */
const handleError = (res, error) => {
  console.error("[SJR CROWNIA] Product Media Controller Error:", error);

  if (Number.isInteger(error?.statusCode)) {
    return res.status(error.statusCode).json({
      success: false,
      message: error.message || "Unable to process product media.",
      code: error.code || "PRODUCT_MEDIA_ERROR",
      ...(error.details !== undefined ? { details: error.details } : {}),
    });
  }

  if (error?.name === "SequelizeValidationError") {
    return res.status(422).json({
      success: false,
      message: "Product media validation failed.",
      code: "PRODUCT_MEDIA_VALIDATION_ERROR",
      errors:
        error.errors?.map((item) => ({
          field: item.path,
          message: item.message,
          value: item.value,
          validator: item.validatorKey || undefined,
        })) || [],
    });
  }

  if (error?.name === "SequelizeUniqueConstraintError") {
    /* DB unique index on (productId, url) or
       (productId, thumbnailUrl) rejected a duplicate. */
    return res.status(409).json({
      success: false,
      message:
        "This image or video is already attached to this product. Duplicates are not allowed.",
      code: "DUPLICATE_MEDIA_CONTENT",
      details: {
        fields: Object.keys(error.fields || {}),
      },
    });
  }

  if (error?.name === "SequelizeForeignKeyConstraintError") {
    return res.status(409).json({
      success: false,
      message: "The referenced product or media record does not exist.",
      code: "PRODUCT_MEDIA_FOREIGN_KEY_ERROR",
    });
  }

  if (error?.name === "SequelizeDatabaseError") {
    return res.status(500).json({
      success: false,
      message: "Database error while processing product media.",
      code: "PRODUCT_MEDIA_DATABASE_ERROR",
    });
  }

  if (error?.name === "SequelizeOptimisticLockError") {
    return res.status(409).json({
      success: false,
      message: "Product media was modified by another request.",
      code: "PRODUCT_MEDIA_CONFLICT",
    });
  }

  if (
    error instanceof Error &&
    /^Maximum \d+ .* allowed per product\.$|^MAIN_IMAGE is required|^Only one MAIN_IMAGE/.test(
      error.message
    )
  ) {
    return res.status(422).json({
      success: false,
      message: error.message,
      code: "PRODUCT_MEDIA_LIMIT",
    });
  }

  return res.status(500).json({
    success: false,
    message: error?.message || "Unable to process product media.",
    code: error?.code || "PRODUCT_MEDIA_ERROR",
  });
};

/* =========================================================
   SHARED APPEND LOGIC (addMedia + addVideo)
========================================================= */
const appendMedia = async (req, res, { videoOnly }) => {
  const savedUrls = [];
  let committed = false;

  try {
    const sellerId = requireSeller(req, res);
    if (!sellerId) return;

    const productId = requireProductId(req, res);
    if (!productId) return;

    validateRequestBody(req.body, { allowEmpty: true });

    await verifyProductOwnership(productId, sellerId);

    const uploads = collectUploads(req, { videoOnly });

    if (videoOnly && uploads.length === 0) {
      throw createValidationError(
        "Video file is required.",
        "PRODUCT_VIDEO_REQUIRED"
      );
    }

    const uploadedItems = await persistUploads(productId, uploads, savedUrls);

    const jsonItems = videoOnly
      ? []
      : collectJsonItems(req, uploads.length > 0);

    const incoming = validateMediaArray([...uploadedItems, ...jsonItems]);

    const created = await ProductMedia.sequelize.transaction(async (t) => {
      await verifyProductOwnership(productId, sellerId, t);

      const existing = await ProductMedia.findAll({
        where: { productId },
        transaction: t,
      });

      const replacesMain = incoming.some((i) => i.type === "MAIN_IMAGE");

      const toCompare = replacesMain
        ? existing.filter((m) => m.type !== "MAIN_IMAGE")
        : existing;

      validateNoDuplicateUrlsAgainstExisting({
        existing: toCompare,
        incoming,
      });

      applyCombinedRules({
        existing,
        incoming,
        replaceMainImage: replacesMain,
      });

      const replaced = replacesMain
        ? existing.filter((m) => m.type === "MAIN_IMAGE")
        : [];

      const remaining = existing.filter((m) => !replaced.includes(m));

      if (replaced.length > 0) {
        await ProductMedia.destroy({
          where: { id: replaced.map((m) => m.id) },
          transaction: t,
        });
      }

      const rows = assignSortOrders(remaining, incoming).map(
        ({ id, ...row }) => ({ ...row, productId })
      );

      const records = await ProductMedia.bulkCreate(rows, {
        transaction: t,
        validate: true,
      });

      return { records, replaced };
    });

    committed = true;

    await cleanupFiles(created.replaced.map((m) => m.url));

    return res.status(201).json({
      success: true,
      message: videoOnly
        ? "Product video saved successfully."
        : "Product media saved successfully.",
      code: videoOnly ? "PRODUCT_VIDEO_SAVED" : "PRODUCT_MEDIA_SAVED",
      data: {
        media: created.records,
        count: created.records.length,
      },
    });
  } catch (error) {
    if (!committed) {
      await cleanupFiles(savedUrls);
    }

    return handleError(res, error);
  }
};

/* =========================================================
   ADD MEDIA
========================================================= */
const addMedia = (req, res) => appendMedia(req, res, { videoOnly: false });

/* =========================================================
   ADD VIDEO
========================================================= */
const addVideo = (req, res) => appendMedia(req, res, { videoOnly: true });

/* =========================================================
   LIST MEDIA
========================================================= */
const listMedia = async (req, res) => {
  try {
    const sellerId = requireSeller(req, res);
    if (!sellerId) return;

    const productId = requireProductId(req, res);
    if (!productId) return;

    await verifyProductOwnership(productId, sellerId);

    const media = await ProductMedia.findAll({
      where: { productId },
      order: [
        ["type", "ASC"],
        ["sortOrder", "ASC"],
      ],
    });

    return res.status(200).json({
      success: true,
      message: "Product media fetched successfully.",
      code: "PRODUCT_MEDIA_FETCHED",
      data: { media, count: media.length },
    });
  } catch (error) {
    return handleError(res, error);
  }
};

/* =========================================================
   UPDATE MEDIA
   ---------------------------------------------------------
   ✅ File replacement also uses skipDuplicateCheck: false
   so the same bytes share the same physical file.
========================================================= */
const updateMedia = async (req, res) => {
  const savedUrls = [];
  let committed = false;

  try {
    const sellerId = requireSeller(req, res);
    if (!sellerId) return;

    const productId = requireProductId(req, res);
    if (!productId) return;

    const mediaId = requireMediaId(req, res);
    if (!mediaId) return;

    const hasFile = Boolean(
      req.productImage && typeof req.productImage === "object"
    );

    const body = validateRequestBody(req.body, { allowEmpty: hasFile });

    rejectProtectedFields(body, 0);
    validateAllowedFields(body, 0);

    await verifyProductOwnership(productId, sellerId);

    let newFileUrl;

    if (hasFile) {
      const stored = await mediaStorage.saveBuffer({
        buffer: req.productImage.buffer,
        extension: req.productImage.extension,
        folder: `products/${productId}/images`,
        mimetype: req.productImage.mimetype,

        /* ✅ Share the physical file when bytes match. */
        rejectDuplicates: false,
        skipDuplicateCheck: false,
      });

      newFileUrl = stored.url;
      savedUrls.push(newFileUrl);
    }

    const result = await ProductMedia.sequelize.transaction(async (t) => {
      const product = await verifyProductOwnership(productId, sellerId, t);

      const existing = await ProductMedia.findOne({
        where: { id: mediaId, productId },
        transaction: t,
      });

      if (!existing) {
        throw createValidationError(
          "Product media not found.",
          "PRODUCT_MEDIA_NOT_FOUND",
          404
        );
      }

      const siblings = await ProductMedia.findAll({
        where: { productId, id: { [Op.ne]: existing.id } },
        transaction: t,
      });

      const pick = (key) =>
        body[key] !== undefined ? body[key] : existing[key];

      const merged = {
        type: pick("type"),
        url: newFileUrl || pick("url"),
        thumbnailUrl: pick("thumbnailUrl"),
        title: pick("title"),
        altText: pick("altText"),
        sortOrder: pick("sortOrder"),
      };

      const mergedType =
        typeof merged.type === "string"
          ? merged.type.trim().toUpperCase()
          : merged.type;

      if (mergedType === "VIDEO_THUMBNAIL") {
        merged.thumbnailUrl = null;
      }

      if (hasFile && mergedType === "VIDEO") {
        throw createValidationError(
          "An image file cannot be uploaded for a VIDEO item.",
          "INVALID_UPLOAD_TYPE"
        );
      }

      const validated = validateMediaItem(merged, 0);

      if (
        existing.type === "MAIN_IMAGE" &&
        validated.type !== "MAIN_IMAGE" &&
        !isDraftProduct(product)
      ) {
        throw createValidationError(
          "A non-draft product must keep its MAIN_IMAGE. Upload a new MAIN_IMAGE instead.",
          "MAIN_IMAGE_REQUIRED",
          409
        );
      }

      validateNoDuplicateUrlsAgainstExisting({
        existing: siblings,
        incoming: [validated],
      });

      applyCombinedRules({
        existing: siblings,
        incoming: [validated],
        replaceMainImage: false,
      });

      const previousUrl = existing.url;
      const previousThumbnailUrl = existing.thumbnailUrl;

      await existing.update(
        {
          type: validated.type,
          url: validated.url,
          sortOrder: validated.sortOrder ?? existing.sortOrder,
          title: validated.title ?? null,
          altText: validated.altText ?? null,
          thumbnailUrl: validated.thumbnailUrl ?? null,
        },
        { transaction: t, validate: true }
      );

      return {
        media: existing,
        previousUrl,
        previousThumbnailUrl,
      };
    });

    committed = true;

    const toClean = [];

    if (
      newFileUrl &&
      result.previousUrl &&
      result.previousUrl !== newFileUrl
    ) {
      toClean.push(result.previousUrl);
    }

    if (
      result.previousThumbnailUrl &&
      result.previousThumbnailUrl !== result.media.thumbnailUrl
    ) {
      toClean.push(result.previousThumbnailUrl);
    }

    await cleanupFiles(toClean);

    return res.status(200).json({
      success: true,
      message: "Product media updated successfully.",
      code: "PRODUCT_MEDIA_UPDATED",
      data: { media: result.media },
    });
  } catch (error) {
    if (!committed) {
      await cleanupFiles(savedUrls);
    }

    return handleError(res, error);
  }
};

/* =========================================================
   DELETE MEDIA
========================================================= */
const deleteMedia = async (req, res) => {
  try {
    const sellerId = requireSeller(req, res);
    if (!sellerId) return;

    const productId = requireProductId(req, res);
    if (!productId) return;

    const mediaId = requireMediaId(req, res);
    if (!mediaId) return;

    const filesToRemove = await ProductMedia.sequelize.transaction(
      async (t) => {
        const product = await verifyProductOwnership(productId, sellerId, t);

        const media = await ProductMedia.findOne({
          where: { id: mediaId, productId },
          transaction: t,
        });

        if (!media) {
          throw createValidationError(
            "Product media not found.",
            "PRODUCT_MEDIA_NOT_FOUND",
            404
          );
        }

        if (media.type === "MAIN_IMAGE" && !isDraftProduct(product)) {
          throw createValidationError(
            "The MAIN_IMAGE of a non-draft product cannot be deleted. Upload a new MAIN_IMAGE to replace it.",
            "MAIN_IMAGE_REQUIRED",
            409
          );
        }

        const urls = [media.url, media.thumbnailUrl];

        await media.destroy({ transaction: t });

        if (media.type === "VIDEO") {
          const videosLeft = await ProductMedia.count({
            where: { productId, type: "VIDEO" },
            transaction: t,
          });

          if (videosLeft === 0) {
            const orphans = await ProductMedia.findAll({
              where: { productId, type: "VIDEO_THUMBNAIL" },
              transaction: t,
            });

            orphans.forEach((o) => urls.push(o.url));

            if (orphans.length > 0) {
              await ProductMedia.destroy({
                where: { id: orphans.map((o) => o.id) },
                transaction: t,
              });
            }
          }
        }

        return urls;
      }
    );

    await cleanupFiles(filesToRemove);

    return res.status(200).json({
      success: true,
      message: "Product media deleted successfully.",
      code: "PRODUCT_MEDIA_DELETED",
      data: { productId, mediaId },
    });
  } catch (error) {
    return handleError(res, error);
  }
};

/* =========================================================
   BACKWARD COMPATIBILITY
========================================================= */
const replaceMedia = addMedia;
const saveMedia = addMedia;

/* =========================================================
   EXPORTS
========================================================= */
module.exports = {
  addMedia,
  addVideo,
  listMedia,
  updateMedia,
  deleteMedia,
  replaceMedia,
  saveMedia,
  getSellerId,
  validateMediaArray,
  validateMediaItem,
  validateMediaLimits,
  validateDuplicateMediaIds,
  validateNoDuplicateUrlsInBatch,
  validateNoDuplicateUrlsAgainstExisting,
  canonicalizeUrl,
  requireProductId,
  requireMediaId,
};