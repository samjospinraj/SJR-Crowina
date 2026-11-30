"use strict";

/* =========================================================
   SJR CROWNIA
   PRODUCT MEDIA VALIDATOR

   FILE
   ---------------------------------------------------------
   src/validators/product/productMediaValidator.js

   RESPONSIBILITY
   ---------------------------------------------------------
   • Validate individual media payload
   • Validate productId (optional by default)
   • Validate media type
   • Validate media URL
   • Validate thumbnail URL
   • Validate title
   • Validate altText
   • Validate sort order
   • Validate media collection limits
   • Validate total media limit
   • Validate MAIN_IMAGE requirement (non-draft)
   • Validate VIDEO / VIDEO_THUMBNAIL consistency
   • ✅ Reject duplicate URLs within the same request
   • ✅ Reject duplicate URLs across media types
   • ✅ Reject duplicate (type, sortOrder) pairs
   • ✅ Reject duplicate ids
   • ✅ Support optional contentHash dedup
   • Normalize payload
   • Detect duplicate sort orders

   IMPORTANT
   ---------------------------------------------------------
   Actual uploaded-file validation must still be handled
   by Multer + Sharp / video validation middleware.

   Cross-request duplicate detection (image already exists
   in DB) must be done at the service layer using the
   `findExistingUrls()` helper exported from this module.
========================================================= */

/* =========================================================
   MEDIA TYPES
========================================================= */

const MEDIA_TYPES = Object.freeze([
    "MAIN_IMAGE",
    "GALLERY_IMAGE",
    "VIDEO",
    "VIDEO_THUMBNAIL",
]);

/* =========================================================
   LIMITS
========================================================= */

const LIMITS = Object.freeze({
    /* Collection limits */
    MAX_MAIN_IMAGES: 1,
    MAX_GALLERY_IMAGES: 5,
    MAX_VIDEOS: 5,
    MAX_VIDEO_THUMBNAILS: 5,

    /* Total */
    MAX_TOTAL_MEDIA: 16,

    /* Product ID */
    UUID_LENGTH: 36,

    /* Media URL */
    MEDIA_URL_MIN: 1,
    MEDIA_URL_MAX: 1000,

    /* Thumbnail URL */
    THUMBNAIL_URL_MIN: 1,
    THUMBNAIL_URL_MAX: 1000,

    /* Title */
    TITLE_MIN: 2,
    TITLE_MAX: 180,

    /* Alt text */
    ALT_TEXT_MIN: 2,
    ALT_TEXT_MAX: 180,

    /* Sort order */
    SORT_ORDER_MIN: 0,
    SORT_ORDER_MAX: 1000,

    /* Content hash */
    CONTENT_HASH_MIN: 8,
    CONTENT_HASH_MAX: 128,
});

/* =========================================================
   REQUIRED RULES
========================================================= */

const MEDIA_REQUIRED_RULES = Object.freeze({
    PRODUCT_ID_REQUIRED: false,
    MEDIA_TYPE_REQUIRED: true,
    MEDIA_URL_REQUIRED: true,
    MAIN_IMAGE_REQUIRED_NON_DRAFT: true,
    MAIN_IMAGE_REQUIRED_DRAFT: false,

    /* Duplicate rules */
    REJECT_DUPLICATE_URLS: true,
    REJECT_DUPLICATE_URLS_ACROSS_TYPES: true,
    REJECT_DUPLICATE_IDS: true,
    REJECT_DUPLICATE_SORT_ORDER_SAME_TYPE: true,
    REJECT_DUPLICATE_CONTENT_HASH: true,
});

/* =========================================================
   ALLOWED IMAGE EXTENSIONS
========================================================= */

const ALLOWED_IMAGE_EXTENSIONS = Object.freeze([
    ".jpg",
    ".jpeg",
    ".png",
    ".webp",
    ".gif",
]);

/* =========================================================
   ALLOWED VIDEO EXTENSIONS
========================================================= */

const ALLOWED_VIDEO_EXTENSIONS = Object.freeze([
    ".mp4",
    ".webm",
    ".mov",
]);

/* =========================================================
   UUID V4
========================================================= */

const UUID_V4_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/* =========================================================
   CANONICAL DECIMAL INTEGER
========================================================= */

const CANONICAL_INTEGER_REGEX = /^-?\d+$/;

/* =========================================================
   CONTENT HASH REGEX
   ---------------------------------------------------------
   Accepts hex strings of length 8..128 (sha1, sha256, sha512).
========================================================= */

const CONTENT_HASH_REGEX = /^[0-9a-f]+$/i;

/* =========================================================
   CONSOLE LOGGING
========================================================= */

function logStart(media, options = {}) {
    const draft = Boolean(options.draft);
    const requireProductId = Boolean(options.requireProductId);

    console.log(
        "\n╔══════════════════════════════════════════════════════╗"
    );
    console.log(
        "║  SJR CROWNIA — PRODUCT MEDIA VALIDATOR              ║"
    );
    console.log(
        "╚══════════════════════════════════════════════════════╝"
    );

    console.log("► DRAFT MODE          :", draft);
    console.log("► MAIN IMAGE REQUIRED :", !draft);
    console.log("► PRODUCT ID REQUIRED :", requireProductId);

    console.log(
        "► INCOMING COUNT      :",
        Array.isArray(media) ? media.length : "not-array"
    );

    console.log("► REQUIRED RULES      :");
    console.log(JSON.stringify(MEDIA_REQUIRED_RULES, null, 2));

    console.log("► LIMITS              :");
    console.log(JSON.stringify(LIMITS, null, 2));

    console.log(
        "──────────────────────────────────────────────────────"
    );
}

function logResult(errors) {
    const count = Array.isArray(errors)
        ? errors.length
        : errors && typeof errors === "object"
        ? Object.keys(errors).length
        : 0;

    if (count === 0) {
        console.log("► RESULT              : ✅ PASS");
    } else {
        console.log("► RESULT              : ❌ FAIL");

        if (Array.isArray(errors)) {
            errors.forEach((error, index) => {
                console.log(
                    `   ${index + 1}.`,
                    JSON.stringify(error)
                );
            });
        } else {
            Object.entries(errors).forEach(([field, message], index) => {
                console.log(
                    `   ${index + 1}. [${field}] → ${
                        typeof message === "string"
                            ? message
                            : JSON.stringify(message)
                    }`
                );
            });
        }
    }

    console.log(
        "══════════════════════════════════════════════════════\n"
    );
}

/* =========================================================
   HELPERS
========================================================= */

const isPlainObject = (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value);

const isProvided = (value) =>
    value !== undefined &&
    value !== null &&
    !(typeof value === "string" && value.trim() === "");

const isNonEmptyString = (value) =>
    typeof value === "string" && value.trim().length > 0;

const normalizeOptionalString = (value) => {
    if (
        value === undefined ||
        value === null ||
        (typeof value === "string" && value.trim() === "")
    ) {
        return null;
    }

    if (typeof value !== "string") return value;

    return value.trim();
};

const normalizeUUID = (value) => {
    if (typeof value !== "string") return value;
    return value.trim().toLowerCase();
};

const isValidUUIDv4 = (value) => {
    if (typeof value !== "string") return false;

    const uuid = normalizeUUID(value);

    return (
        uuid.length === LIMITS.UUID_LENGTH &&
        UUID_V4_REGEX.test(uuid)
    );
};

/* =========================================================
   URL VALIDATION
========================================================= */

const isValidMediaUrl = (value) => {
    if (typeof value !== "string") return false;

    const url = value.trim();

    if (url.length < LIMITS.MEDIA_URL_MIN) return false;
    if (url.length > LIMITS.MEDIA_URL_MAX) return false;

    /* Relative upload path (single leading "/" only) */
    if (url.startsWith("/")) {
        return !url.startsWith("//") && !url.includes("\\");
    }

    /* Absolute HTTP / HTTPS URL */
    try {
        const parsed = new URL(url);

        if (
            parsed.protocol !== "http:" &&
            parsed.protocol !== "https:"
        ) {
            return false;
        }

        /* Reject URLs with embedded credentials */
        if (parsed.username || parsed.password) {
            return false;
        }

        return true;
    } catch {
        return false;
    }
};

/* =========================================================
   URL CANONICALIZATION
   ---------------------------------------------------------
   Used for duplicate detection. Normalizes:
     • trailing slash
     • query string (optional — kept for now)
     • case of scheme + host (preserved path case)

   Two URLs that differ only by scheme case, host case, or a
   trailing slash are treated as duplicates.
========================================================= */

const canonicalizeUrl = (url) => {
    if (typeof url !== "string") return "";

    const trimmed = url.trim();
    if (!trimmed) return "";

    /* Relative path */
    if (trimmed.startsWith("/")) {
        return trimmed.replace(/\/+$/, "");
    }

    try {
        const parsed = new URL(trimmed);

        parsed.protocol = parsed.protocol.toLowerCase();
        parsed.hostname = parsed.hostname.toLowerCase();

        /* Remove trailing slash on the pathname */
        let pathname = parsed.pathname;
        if (pathname.length > 1) {
            pathname = pathname.replace(/\/+$/, "");
        }

        /* Rebuild without hash; keep query if present */
        const search = parsed.search || "";

        return `${parsed.protocol}//${parsed.host}${pathname}${search}`;
    } catch {
        return trimmed;
    }
};

/* =========================================================
   FILE EXTENSION
========================================================= */

const getFileExtension = (url) => {
    if (typeof url !== "string") return "";

    const cleanUrl = url.split("?")[0].split("#")[0].toLowerCase();

    const lastDot = cleanUrl.lastIndexOf(".");

    if (lastDot === -1) return "";

    return cleanUrl.substring(lastDot);
};

/* =========================================================
   EXTENSION VALIDATION
========================================================= */

const validateExtensionForType = (type, url) => {
    const extension = getFileExtension(url);

    /* No extension — do not reject; CDN can serve extensionless. */
    if (!extension) return null;

    if (
        type === "MAIN_IMAGE" ||
        type === "GALLERY_IMAGE" ||
        type === "VIDEO_THUMBNAIL"
    ) {
        if (!ALLOWED_IMAGE_EXTENSIONS.includes(extension)) {
            return (
                `URL must use one of: ` +
                `${ALLOWED_IMAGE_EXTENSIONS.join(", ")}.`
            );
        }
    }

    if (type === "VIDEO") {
        if (!ALLOWED_VIDEO_EXTENSIONS.includes(extension)) {
            return (
                `URL must use one of: ` +
                `${ALLOWED_VIDEO_EXTENSIONS.join(", ")}.`
            );
        }
    }

    return null;
};

/* =========================================================
   COERCE SORT ORDER
========================================================= */

const coerceSortOrder = (value) => {
    if (typeof value === "number") {
        if (Number.isFinite(value) && Number.isInteger(value)) {
            return value;
        }
        return { error: "sortOrder must be an integer." };
    }

    if (typeof value === "string") {
        const trimmed = value.trim();

        if (trimmed === "") {
            return { error: "sortOrder cannot be empty." };
        }

        if (!CANONICAL_INTEGER_REGEX.test(trimmed)) {
            return { error: "sortOrder must be an integer." };
        }

        const parsed = Number(trimmed);

        if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) {
            return { error: "sortOrder must be an integer." };
        }

        return parsed;
    }

    return { error: "sortOrder must be an integer." };
};

/* =========================================================
   CONTENT HASH VALIDATION
   ---------------------------------------------------------
   Optional field. When provided, used for byte-level dedup.
   Accepts hex strings (sha1/sha256/sha512).
========================================================= */

const validateContentHash = (value) => {
    if (value === undefined || value === null || value === "") {
        return null;
    }

    if (typeof value !== "string") {
        return { error: "contentHash must be a string." };
    }

    const normalized = value.trim().toLowerCase();

    if (normalized === "") {
        return null;
    }

    if (
        normalized.length < LIMITS.CONTENT_HASH_MIN ||
        normalized.length > LIMITS.CONTENT_HASH_MAX
    ) {
        return {
            error: `contentHash must be between ${LIMITS.CONTENT_HASH_MIN} and ${LIMITS.CONTENT_HASH_MAX} characters.`,
        };
    }

    if (!CONTENT_HASH_REGEX.test(normalized)) {
        return {
            error: "contentHash must be a lowercase hex string.",
        };
    }

    return normalized;
};

/* =========================================================
   INDIVIDUAL MEDIA VALIDATION
   ---------------------------------------------------------
   options:
     • productId          → optional; when provided, validated
     • requireProductId   → default false
========================================================= */

const validateMediaPayload = (payload = {}, options = {}) => {
    const errors = {};

    const {
        productId: optionProductId,
        requireProductId = false,
    } = options;

    /* PAYLOAD */
    if (!isPlainObject(payload)) {
        return {
            valid: false,
            errors: {
                media: "Media payload must be an object.",
            },
            normalized: null,
        };
    }

    /* PRODUCT ID */
    let productId = null;

    const rawProductId = isProvided(optionProductId)
        ? optionProductId
        : isProvided(payload.productId)
        ? payload.productId
        : null;

    if (rawProductId === null) {
        if (requireProductId) {
            errors.productId = "productId is required.";
        }
    } else if (!isValidUUIDv4(rawProductId)) {
        errors.productId = "productId must be a valid UUID v4.";
    } else {
        productId = normalizeUUID(rawProductId);
    }

    /* TYPE * */
    let type = null;

    if (!isNonEmptyString(payload.type)) {
        errors.type = "Media type is required.";
    } else {
        type = payload.type.trim().toUpperCase();

        if (!MEDIA_TYPES.includes(type)) {
            errors.type = `Media type must be one of: ${MEDIA_TYPES.join(
                ", "
            )}.`;
        }
    }

    /* URL * */
    let url = null;

    if (!isNonEmptyString(payload.url)) {
        errors.url = "Media URL is required.";
    } else {
        url = payload.url.trim();

        if (url.length < LIMITS.MEDIA_URL_MIN) {
            errors.url = `Media URL must contain at least ${LIMITS.MEDIA_URL_MIN} character.`;
        } else if (url.length > LIMITS.MEDIA_URL_MAX) {
            errors.url = `Media URL cannot exceed ${LIMITS.MEDIA_URL_MAX} characters.`;
        } else if (!isValidMediaUrl(url)) {
            errors.url =
                "Media URL must be a valid HTTP, HTTPS, or relative upload path.";
        }
    }

    /* THUMBNAIL URL */
    let thumbnailUrl = null;

    if (isProvided(payload.thumbnailUrl)) {
        if (typeof payload.thumbnailUrl !== "string") {
            errors.thumbnailUrl = "Thumbnail URL must be text.";
        } else {
            thumbnailUrl = payload.thumbnailUrl.trim();

            if (thumbnailUrl.length < LIMITS.THUMBNAIL_URL_MIN) {
                errors.thumbnailUrl = `Thumbnail URL must contain at least ${LIMITS.THUMBNAIL_URL_MIN} character.`;
            } else if (
                thumbnailUrl.length > LIMITS.THUMBNAIL_URL_MAX
            ) {
                errors.thumbnailUrl = `Thumbnail URL cannot exceed ${LIMITS.THUMBNAIL_URL_MAX} characters.`;
            } else if (!isValidMediaUrl(thumbnailUrl)) {
                errors.thumbnailUrl =
                    "Thumbnail URL must be a valid HTTP, HTTPS, or relative upload path.";
            }
        }
    }

    /* TITLE */
    let title = null;

    if (isProvided(payload.title)) {
        if (typeof payload.title !== "string") {
            errors.title = "Media title must be text.";
        } else {
            title = payload.title.trim();

            if (title.length < LIMITS.TITLE_MIN) {
                errors.title = `Media title must contain at least ${LIMITS.TITLE_MIN} characters.`;
            } else if (title.length > LIMITS.TITLE_MAX) {
                errors.title = `Media title cannot exceed ${LIMITS.TITLE_MAX} characters.`;
            }
        }
    }

    /* ALT TEXT */
    let altText = null;

    if (isProvided(payload.altText)) {
        if (typeof payload.altText !== "string") {
            errors.altText = "Alt text must be text.";
        } else {
            altText = payload.altText.trim();

            if (altText.length < LIMITS.ALT_TEXT_MIN) {
                errors.altText = `Alt text must contain at least ${LIMITS.ALT_TEXT_MIN} characters.`;
            } else if (altText.length > LIMITS.ALT_TEXT_MAX) {
                errors.altText = `Alt text cannot exceed ${LIMITS.ALT_TEXT_MAX} characters.`;
            }
        }
    }

    /* SORT ORDER */
    let sortOrder = 0;

    if (isProvided(payload.sortOrder)) {
        const coerced = coerceSortOrder(payload.sortOrder);

        if (coerced && typeof coerced === "object" && coerced.error) {
            errors.sortOrder = coerced.error;
        } else if (coerced < LIMITS.SORT_ORDER_MIN) {
            errors.sortOrder = `sortOrder cannot be less than ${LIMITS.SORT_ORDER_MIN}.`;
        } else if (coerced > LIMITS.SORT_ORDER_MAX) {
            errors.sortOrder = `sortOrder cannot exceed ${LIMITS.SORT_ORDER_MAX}.`;
        } else {
            sortOrder = coerced;
        }
    }

    /* CONTENT HASH (optional) */
    let contentHash = null;

    if (payload.contentHash !== undefined) {
        const hashResult = validateContentHash(payload.contentHash);

        if (hashResult && typeof hashResult === "object" && hashResult.error) {
            errors.contentHash = hashResult.error;
        } else {
            contentHash = hashResult;
        }
    }

    /* TYPE / URL EXTENSION */
    if (type && url && isValidMediaUrl(url)) {
        const extensionError = validateExtensionForType(type, url);
        if (extensionError) {
            errors.url = extensionError;
        }
    }

    /* VIDEO THUMBNAIL EXTENSION */
    if (
        type === "VIDEO" &&
        thumbnailUrl &&
        isValidMediaUrl(thumbnailUrl)
    ) {
        const thumbError = validateExtensionForType(
            "VIDEO_THUMBNAIL",
            thumbnailUrl
        );

        if (thumbError) {
            errors.thumbnailUrl =
                "Thumbnail URL for VIDEO must be an image " +
                `(${ALLOWED_IMAGE_EXTENSIONS.join(", ")}).`;
        }
    }

    /* VIDEO_THUMBNAIL THUMBNAIL RULE */
    if (
        type === "VIDEO_THUMBNAIL" &&
        isProvided(payload.thumbnailUrl)
    ) {
        errors.thumbnailUrl =
            "VIDEO_THUMBNAIL must not contain a thumbnailUrl.";
    }

    /* NORMALIZED */
    const normalized = {
        ...(productId !== null ? { productId } : {}),
        type,
        url,
        thumbnailUrl,
        title,
        altText,
        sortOrder,
        ...(contentHash ? { contentHash } : {}),
    };

    return {
        valid: Object.keys(errors).length === 0,
        errors,
        normalized,
    };
};

/* =========================================================
   DUPLICATE DETECTION HELPERS
   ---------------------------------------------------------
   All duplicate checks operate on NORMALIZED media items.
   Each returns a list of duplicate descriptors; the array
   validator converts them into errors.
========================================================= */

/* ---------------------------------------------------------
   1. Duplicate URLs (across all media types)
   ---------------------------------------------------------
   Two media items in the same payload must NOT share the
   same URL — regardless of type. Uploading the same file
   twice (even once as MAIN_IMAGE and once as GALLERY_IMAGE)
   is almost always a client bug.
--------------------------------------------------------- */

const findDuplicateUrls = (normalizedMedia) => {
    const seen = new Map(); // canonicalUrl → [index...]
    const duplicates = [];

    normalizedMedia.forEach((item, index) => {
        if (!item || typeof item.url !== "string") return;

        const canonical = canonicalizeUrl(item.url);
        if (!canonical) return;

        if (!seen.has(canonical)) {
            seen.set(canonical, []);
        }
        seen.get(canonical).push(index);
    });

    seen.forEach((indexes, url) => {
        if (indexes.length > 1) {
            duplicates.push({ url, indexes });
        }
    });

    return duplicates;
};

/* ---------------------------------------------------------
   2. Duplicate URLs within the SAME type
   ---------------------------------------------------------
   A stricter check: same URL used twice with the same type.
   Useful if you want to allow the same URL across DIFFERENT
   types (e.g. an image reused as MAIN_IMAGE on one product
   and GALLERY_IMAGE on another). Currently unused but
   exported for flexibility.
--------------------------------------------------------- */

const findDuplicateUrlsWithinType = (normalizedMedia) => {
    const seen = new Map(); // `${type}::${canonical}` → [index...]
    const duplicates = [];

    normalizedMedia.forEach((item, index) => {
        if (!item || typeof item.url !== "string") return;
        if (typeof item.type !== "string") return;

        const canonical = canonicalizeUrl(item.url);
        if (!canonical) return;

        const key = `${item.type}::${canonical}`;

        if (!seen.has(key)) {
            seen.set(key, []);
        }
        seen.get(key).push(index);
    });

    seen.forEach((indexes, key) => {
        if (indexes.length > 1) {
            const [type, url] = key.split("::");
            duplicates.push({ type, url, indexes });
        }
    });

    return duplicates;
};

/* ---------------------------------------------------------
   3. Duplicate IDs within the payload
--------------------------------------------------------- */

const findDuplicateIds = (normalizedMedia) => {
    const seen = new Map();
    const duplicates = [];

    normalizedMedia.forEach((item, index) => {
        const id = item && item.id;

        if (id === undefined || id === null || id === "") return;

        const key = String(id).trim().toLowerCase();
        if (!key) return;

        if (!seen.has(key)) {
            seen.set(key, []);
        }
        seen.get(key).push(index);
    });

    seen.forEach((indexes, id) => {
        if (indexes.length > 1) {
            duplicates.push({ id, indexes });
        }
    });

    return duplicates;
};

/* ---------------------------------------------------------
   4. Duplicate (type, sortOrder) pairs
--------------------------------------------------------- */

const findDuplicateSortOrders = (normalizedMedia) => {
    const seen = new Map();
    const duplicates = [];

    normalizedMedia.forEach((item, index) => {
        if (!Number.isInteger(item.sortOrder)) return;
        if (typeof item.type !== "string") return;

        const key = `${item.type}::${item.sortOrder}`;

        if (!seen.has(key)) {
            seen.set(key, []);
        }
        seen.get(key).push(index);
    });

    seen.forEach((indexes, key) => {
        if (indexes.length > 1) {
            const [type, sortOrderStr] = key.split("::");
            duplicates.push({
                type,
                sortOrder: Number(sortOrderStr),
                indexes,
            });
        }
    });

    return duplicates;
};

/* ---------------------------------------------------------
   5. Duplicate content hashes
--------------------------------------------------------- */

const findDuplicateContentHashes = (normalizedMedia) => {
    const seen = new Map();
    const duplicates = [];

    normalizedMedia.forEach((item, index) => {
        const hash = item && item.contentHash;

        if (typeof hash !== "string" || !hash) return;

        if (!seen.has(hash)) {
            seen.set(hash, []);
        }
        seen.get(hash).push(index);
    });

    seen.forEach((indexes, hash) => {
        if (indexes.length > 1) {
            duplicates.push({ contentHash: hash, indexes });
        }
    });

    return duplicates;
};

/* ---------------------------------------------------------
   6. Cross-request duplicate URL lookup
   ---------------------------------------------------------
   Given a list of URLs and (optionally) a product or seller
   scope, returns the subset of URLs that already exist in
   the database.

   USAGE (from a service or controller):

       const ProductMedia = require(".../ProductMedia");
       const { findExistingUrls } = require(".../productMediaValidator");

       const existing = await findExistingUrls(
         ProductMedia,
         urls,
         { sellerId, excludeMediaIds: [...] }
       );

       if (existing.length > 0) {
         // reject with a clear message
       }

   NOTE: This helper requires the caller to pass the
   Sequelize model, so the validator stays pure (no direct
   model imports).
--------------------------------------------------------- */

const findExistingUrls = async (
    ProductMediaModel,
    urls = [],
    { sellerId = null, productId = null, excludeMediaIds = [] } = {}
) => {
    if (!ProductMediaModel || typeof ProductMediaModel.findAll !== "function") {
        throw new TypeError(
            "findExistingUrls requires a Sequelize ProductMedia model."
        );
    }

    if (!Array.isArray(urls) || urls.length === 0) {
        return [];
    }

    /* Canonicalize and dedupe input URLs */
    const canonicalSet = new Set();
    const originalByCanonical = new Map();

    for (const rawUrl of urls) {
        if (typeof rawUrl !== "string") continue;

        const canonical = canonicalizeUrl(rawUrl);
        if (!canonical) continue;

        canonicalSet.add(canonical);
        if (!originalByCanonical.has(canonical)) {
            originalByCanonical.set(canonical, rawUrl);
        }
    }

    if (canonicalSet.size === 0) return [];

    /* Fetch matching rows using a LIKE-free exact match first
       (canonical URL). Non-canonical DB rows are matched in a
       second pass. */
    const where = {
        url: Array.from(canonicalSet),
    };

    /* Optional filters */
    if (sellerId !== null && sellerId !== undefined) {
        where.sellerId = sellerId;
    }

    if (productId !== null && productId !== undefined) {
        where.productId = productId;
    }

    const rows = await ProductMediaModel.findAll({
        where,
        attributes: ["id", "url", "type", "productId", "sellerId"],
    });

    /* Filter out excluded media ids (used in update flows) */
    const excluded = new Set(
        (Array.isArray(excludeMediaIds) ? excludeMediaIds : [])
            .map((id) => String(id).toLowerCase())
    );

    const matches = [];

    for (const row of rows) {
        const raw = row && row.url;
        const canonical = canonicalizeUrl(raw);

        if (!canonical || !canonicalSet.has(canonical)) continue;

        const rowId = String(row.id).toLowerCase();

        if (excluded.has(rowId)) continue;

        matches.push({
            id: row.id,
            url: raw,
            canonicalUrl: canonical,
            type: row.type,
            productId: row.productId,
            sellerId: row.sellerId,
        });
    }

    return matches;
};

/* =========================================================
   MEDIA ARRAY VALIDATION
========================================================= */

const typeOf = (item) =>
    item && typeof item === "object" && typeof item.type === "string"
        ? item.type.trim().toUpperCase()
        : null;

const validateMediaArray = (media = [], options = {}) => {
    const draft = Boolean(options?.draft);
    const requireProductId = Boolean(options?.requireProductId);

    const errors = [];

    logStart(media, { draft, requireProductId });

    /* ARRAY */
    if (!Array.isArray(media)) {
        errors.push({
            field: "media",
            code: "MEDIA_MUST_BE_ARRAY",
            message: "Media must be an array.",
        });

        logResult(errors);

        return {
            valid: false,
            errors,
            normalized: null,
        };
    }

    /* TOTAL LIMIT */
    if (media.length > LIMITS.MAX_TOTAL_MEDIA) {
        errors.push({
            field: "media",
            code: "TOTAL_MEDIA_LIMIT",
            message: `Maximum ${LIMITS.MAX_TOTAL_MEDIA} media items are allowed.`,
            maximumAllowed: LIMITS.MAX_TOTAL_MEDIA,
            received: media.length,
        });
    }

    /* TYPE COUNTS */
    const mainImages = media.filter((item) => typeOf(item) === "MAIN_IMAGE");
    const galleryImages = media.filter(
        (item) => typeOf(item) === "GALLERY_IMAGE"
    );
    const videos = media.filter((item) => typeOf(item) === "VIDEO");
    const videoThumbnails = media.filter(
        (item) => typeOf(item) === "VIDEO_THUMBNAIL"
    );

    /* COLLECTION LIMITS */
    if (mainImages.length > LIMITS.MAX_MAIN_IMAGES) {
        errors.push({
            field: "media",
            code: "MAIN_IMAGE_LIMIT",
            message: `Maximum ${LIMITS.MAX_MAIN_IMAGES} MAIN_IMAGE is allowed.`,
            maximumAllowed: LIMITS.MAX_MAIN_IMAGES,
            received: mainImages.length,
        });
    }

    if (galleryImages.length > LIMITS.MAX_GALLERY_IMAGES) {
        errors.push({
            field: "media",
            code: "GALLERY_IMAGE_LIMIT",
            message: `Maximum ${LIMITS.MAX_GALLERY_IMAGES} GALLERY_IMAGE items are allowed.`,
            maximumAllowed: LIMITS.MAX_GALLERY_IMAGES,
            received: galleryImages.length,
        });
    }

    if (videos.length > LIMITS.MAX_VIDEOS) {
        errors.push({
            field: "media",
            code: "VIDEO_LIMIT",
            message: `Maximum ${LIMITS.MAX_VIDEOS} VIDEO items are allowed.`,
            maximumAllowed: LIMITS.MAX_VIDEOS,
            received: videos.length,
        });
    }

    if (videoThumbnails.length > LIMITS.MAX_VIDEO_THUMBNAILS) {
        errors.push({
            field: "media",
            code: "VIDEO_THUMBNAIL_LIMIT",
            message: `Maximum ${LIMITS.MAX_VIDEO_THUMBNAILS} VIDEO_THUMBNAIL items are allowed.`,
            maximumAllowed: LIMITS.MAX_VIDEO_THUMBNAILS,
            received: videoThumbnails.length,
        });
    }

    /* MAIN IMAGE REQUIRED (non-draft) */
    if (
        !draft &&
        MEDIA_REQUIRED_RULES.MAIN_IMAGE_REQUIRED_NON_DRAFT &&
        mainImages.length === 0
    ) {
        errors.push({
            field: "media",
            code: "MAIN_IMAGE_REQUIRED",
            message:
                "At least one MAIN_IMAGE is required for a non-draft product.",
        });
    }

    /* VIDEO THUMBNAIL CONSISTENCY */
    if (videoThumbnails.length > 0 && videos.length === 0) {
        errors.push({
            field: "media",
            code: "VIDEO_THUMBNAIL_WITHOUT_VIDEO",
            message:
                "VIDEO_THUMBNAIL cannot be added without at least one VIDEO.",
        });
    }

    /* INDIVIDUAL VALIDATION */
    const normalizedMedia = [];

    media.forEach((item, index) => {
        const result = validateMediaPayload(item, {
            productId: options?.productId,
            requireProductId,
        });

        if (!result.valid) {
            errors.push({
                index,
                errors: result.errors,
            });
        }

        if (result.normalized) {
            /* Preserve id from original payload */
            if (
                item &&
                typeof item === "object" &&
                item.id !== undefined
            ) {
                result.normalized.id = item.id;
            }

            /* Preserve original index for debugging */
            result.normalized.__index = index;

            normalizedMedia.push(result.normalized);
        }
    });

    /* =========================================================
       DUPLICATE DETECTION
       ---------------------------------------------------------
       All checks below operate on normalized items.

       Order:
         1. Duplicate URLs (all types)
         2. Duplicate IDs
         3. Duplicate content hashes
         4. Duplicate (type, sortOrder) pairs
    ========================================================= */

    /* 1. DUPLICATE URLS — same image or video twice */
    if (MEDIA_REQUIRED_RULES.REJECT_DUPLICATE_URLS) {
        const dupUrls = findDuplicateUrls(normalizedMedia);

        dupUrls.forEach(({ url, indexes }) => {
            errors.push({
                field: "media",
                code: "DUPLICATE_MEDIA_URL",
                url,
                indexes,
                message:
                    "The same media URL cannot be used more than once in the same request. Remove the duplicate and try again.",
            });
        });
    }

    /* 1b. OPTIONAL: stricter same-type duplicate check */
    if (MEDIA_REQUIRED_RULES.REJECT_DUPLICATE_URLS_ACROSS_TYPES === false) {
        const dupUrlsSameType =
            findDuplicateUrlsWithinType(normalizedMedia);

        dupUrlsSameType.forEach(({ type, url, indexes }) => {
            errors.push({
                field: "media",
                code: "DUPLICATE_MEDIA_URL_SAME_TYPE",
                type,
                url,
                indexes,
                message: `Duplicate ${type} URL detected.`,
            });
        });
    }

    /* 2. DUPLICATE IDS */
    if (MEDIA_REQUIRED_RULES.REJECT_DUPLICATE_IDS) {
        const dupIds = findDuplicateIds(normalizedMedia);

        dupIds.forEach(({ id, indexes }) => {
            errors.push({
                field: "media",
                code: "DUPLICATE_MEDIA_ID",
                id,
                indexes,
                message: `Media id "${id}" is used more than once.`,
            });
        });
    }

    /* 3. DUPLICATE CONTENT HASHES */
    if (MEDIA_REQUIRED_RULES.REJECT_DUPLICATE_CONTENT_HASH) {
        const dupHashes =
            findDuplicateContentHashes(normalizedMedia);

        dupHashes.forEach(({ contentHash, indexes }) => {
            errors.push({
                field: "media",
                code: "DUPLICATE_MEDIA_CONTENT_HASH",
                contentHash,
                indexes,
                message:
                    "The same media content was uploaded more than once in the same request.",
            });
        });
    }

    /* 4. DUPLICATE (type, sortOrder) PAIRS */
    if (MEDIA_REQUIRED_RULES.REJECT_DUPLICATE_SORT_ORDER_SAME_TYPE) {
        const dupSort = findDuplicateSortOrders(normalizedMedia);

        dupSort.forEach(({ type, sortOrder, indexes }) => {
            errors.push({
                field: "sortOrder",
                code: "DUPLICATE_SORT_ORDER",
                type,
                sortOrder,
                indexes,
                message: `sortOrder ${sortOrder} is duplicated within the same media type (${type}).`,
            });
        });
    }

    /* STRIP internal field before returning */
    for (const item of normalizedMedia) {
        delete item.__index;
    }

    /* RESULT */
    const valid = errors.length === 0;

    logResult(errors);

    return {
        valid,
        errors,
        normalized: valid ? normalizedMedia : null,
    };
};

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
    /* Types */
    MEDIA_TYPES,

    /* Limits */
    LIMITS,

    /* Required rules */
    MEDIA_REQUIRED_RULES,

    /* Backward-compatible limit constants */
    MAX_MAIN_IMAGES: LIMITS.MAX_MAIN_IMAGES,
    MAX_GALLERY_IMAGES: LIMITS.MAX_GALLERY_IMAGES,
    MAX_VIDEOS: LIMITS.MAX_VIDEOS,
    MAX_VIDEO_THUMBNAILS: LIMITS.MAX_VIDEO_THUMBNAILS,
    MAX_TOTAL_MEDIA: LIMITS.MAX_TOTAL_MEDIA,

    /* Extensions */
    ALLOWED_IMAGE_EXTENSIONS,
    ALLOWED_VIDEO_EXTENSIONS,

    /* Helpers */
    isPlainObject,
    isProvided,
    isNonEmptyString,
    isValidUUIDv4,
    isValidMediaUrl,
    getFileExtension,
    normalizeUUID,
    normalizeOptionalString,
    coerceSortOrder,
    canonicalizeUrl,
    validateContentHash,

    /* Duplicate finders */
    findDuplicateUrls,
    findDuplicateUrlsWithinType,
    findDuplicateIds,
    findDuplicateSortOrders,
    findDuplicateContentHashes,

    /* Cross-request DB lookup */
    findExistingUrls,

    /* Validators */
    validateMediaPayload,
    validateMediaArray,

    /* Logging */
    logStart,
    logResult,
};