"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER PRODUCT MEDIA ROUTES

   FILE:
   src/routes/seller/product/productMediaRoutes.js

   ENDPOINTS
   ---------------------------------------------------------
   POST
   /api/seller/products/:productId/media

   POST
   /api/seller/products/:productId/media/video

   GET
   /api/seller/products/:productId/media

   PUT
   /api/seller/products/:productId/media/:mediaId

   DELETE
   /api/seller/products/:productId/media/:mediaId

   RESPONSIBILITY
   ---------------------------------------------------------
   • Validate productId
   • Validate mediaId
   • Validate media payload
   • Validate media type
   • Validate media URL
   • Validate title / altText / sortOrder
   • Validate upload presence
   • Protect sellerId
   • Delegate media business rules to central validator
   • Delegate ownership/database operations to controller

   SECURITY
   ---------------------------------------------------------
   • Authentication is handled by parent product router.
   • sellerId is NEVER trusted from req.body.
   • Product ownership is checked by controller/service.
   • productId must be UUID v4.
   • mediaId must be UUID v4.

   MULTIPART COERCION
   ---------------------------------------------------------
   multipart/form-data delivers every text field as a
   string. This route layer coerces numeric strings
   ("0", "5") into numbers BEFORE the strict integer
   validators run. JSON callers are unaffected.

   FIELD NAME REFERENCE (IMPORTANT)
   ---------------------------------------------------------
   POST /:productId/media            → field: images  (repeatable)
   POST /:productId/media/video      → field: video   (or videos)
   PUT  /:productId/media/:mediaId   → field: image   (single)
========================================================= */

const express = require("express");

const router = express.Router({
    mergeParams: true,
});

/* =========================================================
   CONTROLLER
========================================================= */

const productMediaController = require(
    "../../../controllers/seller/product/productMediaController"
);

if (!productMediaController) {
    throw new TypeError(
        "productMediaController could not be loaded."
    );
}

const {
    addMedia,
    addVideo,
    listMedia,
    updateMedia,
    deleteMedia,
} = productMediaController;

/* =========================================================
   CONTROLLER SAFETY CHECKS
========================================================= */

if (typeof addMedia !== "function") {
    throw new TypeError(
        "productMediaController.addMedia must be a function."
    );
}
if (typeof addVideo !== "function") {
    throw new TypeError(
        "productMediaController.addVideo must be a function."
    );
}
if (typeof listMedia !== "function") {
    throw new TypeError(
        "productMediaController.listMedia must be a function."
    );
}
if (typeof updateMedia !== "function") {
    throw new TypeError(
        "productMediaController.updateMedia must be a function."
    );
}
if (typeof deleteMedia !== "function") {
    throw new TypeError(
        "productMediaController.deleteMedia must be a function."
    );
}

/* =========================================================
   UPLOAD MIDDLEWARE
========================================================= */

const uploadProductImage = require(
    "../../../middleware/seller/product/uploadProductImage"
);

if (!uploadProductImage) {
    throw new TypeError(
        "uploadProductImage middleware could not be loaded."
    );
}

const uploadProductVideo = require(
    "../../../middleware/seller/product/uploadProductVideo"
);

if (typeof uploadProductVideo !== "function") {
    throw new TypeError(
        "uploadProductVideo must be a function."
    );
}

/* =========================================================
   VALIDATION MIDDLEWARE
========================================================= */

const validatePayload = require(
    "../../../middleware/seller/validatePayload"
);

if (typeof validatePayload !== "function") {
    throw new TypeError(
        "middleware/seller/validatePayload must export a function."
    );
}

/* =========================================================
   CENTRAL MEDIA VALIDATOR
========================================================= */

const mediaValidatorModule = require(
    "../../../validators/seller/product/productMediaValidator"
);

if (
    !mediaValidatorModule ||
    typeof mediaValidatorModule.validateMediaPayload !== "function"
) {
    throw new TypeError(
        "productMediaValidator.validateMediaPayload must be a function."
    );
}

const {
    validateMediaPayload,
} = mediaValidatorModule;

/* =========================================================
   LIMITS
========================================================= */

const LIMITS = Object.freeze({
    UUID_LENGTH: 36,

    URL_MIN: 1,
    URL_MAX: 1000,

    TITLE_MIN: 2,
    TITLE_MAX: 180,

    ALT_TEXT_MIN: 2,
    ALT_TEXT_MAX: 180,

    SORT_ORDER_MIN: 0,
    SORT_ORDER_MAX: 1000,

    MAX_MEDIA_ITEMS: 16,

    MAX_MAIN_IMAGES: 1,
    MAX_GALLERY_IMAGES: 5,
    MAX_VIDEOS: 5,
    MAX_VIDEO_THUMBNAILS: 5,

    MAX_IMAGE_UPLOADS: 5,
});

/* =========================================================
   UUID v4
========================================================= */

const UUID_V4_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/* =========================================================
   MEDIA TYPES
========================================================= */

const MEDIA_TYPES = Object.freeze([
    "MAIN_IMAGE",
    "GALLERY_IMAGE",
    "VIDEO",
    "VIDEO_THUMBNAIL",
]);

const MEDIA_TYPE_SET = new Set(MEDIA_TYPES);

/*
 * Types the IMAGE upload endpoint is allowed to serve.
 * Prevents wasting Sharp I/O on a video payload sent to the
 * wrong endpoint. The controller also enforces this, but only
 * after the file has already been processed.
 */
const IMAGE_ENDPOINT_TYPES = Object.freeze([
    "MAIN_IMAGE",
    "GALLERY_IMAGE",
    "VIDEO_THUMBNAIL",
]);

const IMAGE_ENDPOINT_TYPE_SET = new Set(IMAGE_ENDPOINT_TYPES);

/* =========================================================
   HELPERS
========================================================= */

function isPlainObject(value) {
    if (
        value === null ||
        typeof value !== "object" ||
        Array.isArray(value)
    ) {
        return false;
    }

    const prototype = Object.getPrototypeOf(value);

    return (
        prototype === Object.prototype ||
        prototype === null
    );
}

function hasOwn(object, property) {
    return Object.prototype.hasOwnProperty.call(
        object,
        property
    );
}

function isStrictInteger(value) {
    return (
        typeof value === "number" &&
        Number.isInteger(value) &&
        Number.isFinite(value)
    );
}

function validationError(
    res,
    {
        field,
        message,
        code = "PRODUCT_MEDIA_VALIDATION_ERROR",
        statusCode = 400,
        extra = {},
    }
) {
    return res.status(statusCode).json({
        success: false,
        code,
        field,
        message,
        ...extra,
    });
}

/* =========================================================
   COERCE MULTIPART NUMERIC STRING
   ---------------------------------------------------------
   Accepts:
     • number  (JSON callers)
     • canonical integer strings ("0", "5", "-3")

   Rejects:
     • "", "1.5", "1e3", "0x10", "abc", "+5"

   Returns:
     • { ok: true,  value: <number> }
     • { ok: false, reason: "<message>" }
========================================================= */

const CANONICAL_INTEGER_REGEX = /^-?\d+$/;

function coerceMultipartInteger(value) {
    if (typeof value === "number") {
        if (Number.isFinite(value) && Number.isInteger(value)) {
            return { ok: true, value };
        }

        return {
            ok: false,
            reason: "must be a finite integer.",
        };
    }

    if (typeof value === "string") {
        const trimmed = value.trim();

        if (trimmed === "") {
            return {
                ok: false,
                reason: "cannot be empty.",
            };
        }

        if (!CANONICAL_INTEGER_REGEX.test(trimmed)) {
            return {
                ok: false,
                reason:
                    'must be a canonical integer (e.g. "0", "5").',
            };
        }

        const parsed = Number(trimmed);

        if (!Number.isInteger(parsed)) {
            return {
                ok: false,
                reason: "must be a finite integer.",
            };
        }

        return { ok: true, value: parsed };
    }

    return {
        ok: false,
        reason: "must be an integer.",
    };
}

/* =========================================================
   PRODUCT ID VALIDATION
========================================================= */

function validateProductId(req, res, next) {
    const { productId } = req.params;

    if (!productId) {
        return validationError(res, {
            field: "params.productId",
            message: "Product ID is required.",
            code: "PRODUCT_ID_REQUIRED",
        });
    }

    if (typeof productId !== "string") {
        return validationError(res, {
            field: "params.productId",
            message: "Product ID must be a string.",
            code: "INVALID_PRODUCT_ID_TYPE",
        });
    }

    if (productId.length !== LIMITS.UUID_LENGTH) {
        return validationError(res, {
            field: "params.productId",
            message:
                "Product ID must contain exactly 36 characters.",
            code: "INVALID_PRODUCT_ID_LENGTH",
            extra: {
                min: LIMITS.UUID_LENGTH,
                max: LIMITS.UUID_LENGTH,
                actualLength: productId.length,
            },
        });
    }

    if (!UUID_V4_REGEX.test(productId)) {
        return validationError(res, {
            field: "params.productId",
            message:
                "Product ID must be a valid UUID v4.",
            code: "INVALID_PRODUCT_ID",
        });
    }

    return next();
}

/* =========================================================
   MEDIA ID VALIDATION
========================================================= */

function validateMediaId(req, res, next) {
    const { mediaId } = req.params;

    if (!mediaId) {
        return validationError(res, {
            field: "params.mediaId",
            message: "Media ID is required.",
            code: "MEDIA_ID_REQUIRED",
        });
    }

    if (typeof mediaId !== "string") {
        return validationError(res, {
            field: "params.mediaId",
            message: "Media ID must be a string.",
            code: "INVALID_MEDIA_ID_TYPE",
        });
    }

    if (mediaId.length !== LIMITS.UUID_LENGTH) {
        return validationError(res, {
            field: "params.mediaId",
            message:
                "Media ID must contain exactly 36 characters.",
            code: "INVALID_MEDIA_ID_LENGTH",
            extra: {
                min: LIMITS.UUID_LENGTH,
                max: LIMITS.UUID_LENGTH,
                actualLength: mediaId.length,
            },
        });
    }

    if (!UUID_V4_REGEX.test(mediaId)) {
        return validationError(res, {
            field: "params.mediaId",
            message:
                "Media ID must be a valid UUID v4.",
            code: "INVALID_MEDIA_ID",
        });
    }

    return next();
}

/* =========================================================
   UPLOAD PRESENCE HELPERS
   ---------------------------------------------------------
   Detects uploads across all middleware shapes:
     • req.file              (single)
     • req.files[]           (array)
     • req.files{field:[..]} (fields)
     • req.productImage(s)   (image middleware output)
     • req.productVideo(s)   (video middleware output)
========================================================= */

function hasUploadedFiles(req) {
    if (!req || typeof req !== "object") return false;

    if (req.file) return true;

    if (req.files) {
        if (Array.isArray(req.files)) {
            if (req.files.length > 0) return true;
        } else if (typeof req.files === "object") {
            const hasAny = Object.keys(req.files).some((key) => {
                const value = req.files[key];
                if (Array.isArray(value)) return value.length > 0;
                return Boolean(value);
            });

            if (hasAny) return true;
        }
    }

    if (req.productImage && typeof req.productImage === "object") {
        return true;
    }

    if (
        Array.isArray(req.productImages) &&
        req.productImages.length > 0
    ) {
        return true;
    }

    if (req.productVideo && typeof req.productVideo === "object") {
        return true;
    }

    if (
        Array.isArray(req.productVideos) &&
        req.productVideos.length > 0
    ) {
        return true;
    }

    return false;
}

/* =========================================================
   BODY STRUCTURE
   ---------------------------------------------------------
   Empty body is ALLOWED when the request carries uploaded
   files (multipart uploads often have only files, no fields).
========================================================= */

function validateMediaBody(req, res, next) {
    if (req.body === undefined || req.body === null) {
        req.body = {};
    }

    if (!isPlainObject(req.body)) {
        return validationError(res, {
            field: "body",
            message:
                "Media request body must be a JSON object.",
            code: "INVALID_MEDIA_BODY",
        });
    }

    const bodyEmpty = Object.keys(req.body).length === 0;
    const filesPresent = hasUploadedFiles(req);

    if (bodyEmpty && !filesPresent) {
        return validationError(res, {
            field: "body",
            message:
                "Media request body cannot be empty.",
            code: "EMPTY_MEDIA_BODY",
        });
    }

    return next();
}

/* =========================================================
   SELLER ID PROTECTION
========================================================= */

function rejectClientSellerId(req, res, next) {
    if (
        isPlainObject(req.body) &&
        hasOwn(req.body, "sellerId")
    ) {
        return validationError(res, {
            field: "body.sellerId",
            message:
                "sellerId must not be provided by the client. Seller identity comes from the authenticated JWT.",
            code: "CLIENT_SELLER_ID_NOT_ALLOWED",
        });
    }

    return next();
}

/* =========================================================
   IMAGE ENDPOINT TYPE GUARD
   ---------------------------------------------------------
   Runs BEFORE validateMediaType so a client that sends a
   video payload to the image endpoint is rejected with the
   clearest possible error.

   VIDEO_THUMBNAIL is allowed on the image endpoint because
   it is an image by nature (the accompanying video row is
   created via /media/video).
========================================================= */

function validateImageEndpointType(req, res, next) {
    if (!isPlainObject(req.body)) return next();
    if (!hasOwn(req.body, "type")) return next();

    const type =
        typeof req.body.type === "string"
            ? req.body.type.trim().toUpperCase()
            : "";

    if (!type) return next();

    if (!MEDIA_TYPE_SET.has(type)) {
        /* Let validateMediaType produce the canonical enum error */
        return next();
    }

    if (!IMAGE_ENDPOINT_TYPE_SET.has(type)) {
        return validationError(res, {
            field: "body.type",
            message:
                "The /media endpoint only accepts image media. Use /media/video for videos.",
            code: "INVALID_UPLOAD_TYPE",
            extra: {
                allowed: IMAGE_ENDPOINT_TYPES,
                received: type,
            },
        });
    }

    return next();
}

/* =========================================================
   MEDIA TYPE VALIDATION
   ---------------------------------------------------------
   type* — required for both file and URL uploads.
========================================================= */

function validateMediaType(req, res, next) {
    const body = req.body;

    if (!hasOwn(body, "type")) {
        return validationError(res, {
            field: "body.type",
            message: "Media type is required.",
            code: "MEDIA_TYPE_REQUIRED",
            extra: { required: true },
        });
    }

    if (typeof body.type !== "string") {
        return validationError(res, {
            field: "body.type",
            message: "Media type must be a string.",
            code: "INVALID_MEDIA_TYPE",
        });
    }

    const normalizedType = body.type.trim().toUpperCase();

    if (!MEDIA_TYPE_SET.has(normalizedType)) {
        return validationError(res, {
            field: "body.type",
            message: "Invalid media type.",
            code: "INVALID_MEDIA_TYPE",
            extra: { allowed: MEDIA_TYPES },
        });
    }

    req.body.type = normalizedType;

    return next();
}

/* =========================================================
   URL VALIDATION
   ---------------------------------------------------------
   URL is required when no uploaded file is being used.
========================================================= */

function validateMediaUrl(req, res, next) {
    const body = req.body;

    const hasUrl = hasOwn(body, "url");
    const hasFile = hasUploadedFiles(req);

    if (!hasUrl && !hasFile) {
        return validationError(res, {
            field: "body.url",
            message:
                "Media URL or uploaded media file is required.",
            code: "MEDIA_SOURCE_REQUIRED",
            extra: {
                required: true,
                alternatives: ["url", "uploaded file"],
            },
        });
    }

    if (hasUrl) {
        if (typeof body.url !== "string") {
            return validationError(res, {
                field: "body.url",
                message: "Media URL must be a string.",
                code: "INVALID_MEDIA_URL_TYPE",
            });
        }

        const url = body.url.trim();

        if (url.length < LIMITS.URL_MIN) {
            return validationError(res, {
                field: "body.url",
                message: `Media URL must contain at least ${LIMITS.URL_MIN} character.`,
                code: "MEDIA_URL_MIN_LENGTH",
                extra: { min: LIMITS.URL_MIN },
            });
        }

        if (url.length > LIMITS.URL_MAX) {
            return validationError(res, {
                field: "body.url",
                message: `Media URL must not exceed ${LIMITS.URL_MAX} characters.`,
                code: "MEDIA_URL_MAX_LENGTH",
                extra: { max: LIMITS.URL_MAX },
            });
        }

        req.body.url = url;
    }

    return next();
}

/* =========================================================
   TITLE VALIDATION
   ---------------------------------------------------------
   Optional. MIN: 2, MAX: 180
========================================================= */

function validateMediaTitle(req, res, next) {
    const body = req.body;

    if (!hasOwn(body, "title")) {
        return next();
    }

    if (typeof body.title !== "string") {
        return validationError(res, {
            field: "body.title",
            message: "Media title must be a string.",
            code: "INVALID_MEDIA_TITLE_TYPE",
        });
    }

    const title = body.title.trim();

    if (title.length < LIMITS.TITLE_MIN) {
        return validationError(res, {
            field: "body.title",
            message: `Media title must contain at least ${LIMITS.TITLE_MIN} characters.`,
            code: "MEDIA_TITLE_MIN_LENGTH",
            extra: { min: LIMITS.TITLE_MIN },
        });
    }

    if (title.length > LIMITS.TITLE_MAX) {
        return validationError(res, {
            field: "body.title",
            message: `Media title must not exceed ${LIMITS.TITLE_MAX} characters.`,
            code: "MEDIA_TITLE_MAX_LENGTH",
            extra: { max: LIMITS.TITLE_MAX },
        });
    }

    req.body.title = title;

    return next();
}

/* =========================================================
   ALT TEXT VALIDATION
   ---------------------------------------------------------
   Optional. MIN: 2, MAX: 180
========================================================= */

function validateMediaAltText(req, res, next) {
    const body = req.body;

    if (!hasOwn(body, "altText")) {
        return next();
    }

    if (typeof body.altText !== "string") {
        return validationError(res, {
            field: "body.altText",
            message: "Alt text must be a string.",
            code: "INVALID_MEDIA_ALT_TEXT_TYPE",
        });
    }

    const altText = body.altText.trim();

    if (altText.length < LIMITS.ALT_TEXT_MIN) {
        return validationError(res, {
            field: "body.altText",
            message: `Alt text must contain at least ${LIMITS.ALT_TEXT_MIN} characters.`,
            code: "MEDIA_ALT_TEXT_MIN_LENGTH",
            extra: { min: LIMITS.ALT_TEXT_MIN },
        });
    }

    if (altText.length > LIMITS.ALT_TEXT_MAX) {
        return validationError(res, {
            field: "body.altText",
            message: `Alt text must not exceed ${LIMITS.ALT_TEXT_MAX} characters.`,
            code: "MEDIA_ALT_TEXT_MAX_LENGTH",
            extra: { max: LIMITS.ALT_TEXT_MAX },
        });
    }

    req.body.altText = altText;

    return next();
}

/* =========================================================
   SORT ORDER VALIDATION
   ---------------------------------------------------------
   Optional. MIN: 0, MAX: 1000

   Coerces canonical integer strings from multipart into
   numbers BEFORE strict integer validation.
========================================================= */

function validateSortOrder(req, res, next) {
    const body = req.body;

    if (!hasOwn(body, "sortOrder")) {
        return next();
    }

    const rawValue = body.sortOrder;

    const coerced = coerceMultipartInteger(rawValue);

    if (!coerced.ok) {
        return validationError(res, {
            field: "body.sortOrder",
            message: `sortOrder ${coerced.reason}`,
            code: "INVALID_MEDIA_SORT_ORDER",
            extra: {
                expected: "integer",
                actual: typeof rawValue,
                received: rawValue,
            },
        });
    }

    const value = coerced.value;

    if (!isStrictInteger(value)) {
        return validationError(res, {
            field: "body.sortOrder",
            message: "sortOrder must be a finite integer.",
            code: "INVALID_MEDIA_SORT_ORDER",
            extra: {
                expected: "integer",
                actual: typeof value,
            },
        });
    }

    if (value < LIMITS.SORT_ORDER_MIN) {
        return validationError(res, {
            field: "body.sortOrder",
            message: `sortOrder must be at least ${LIMITS.SORT_ORDER_MIN}.`,
            code: "MEDIA_SORT_ORDER_MIN",
            extra: { min: LIMITS.SORT_ORDER_MIN },
        });
    }

    if (value > LIMITS.SORT_ORDER_MAX) {
        return validationError(res, {
            field: "body.sortOrder",
            message: `sortOrder must not exceed ${LIMITS.SORT_ORDER_MAX}.`,
            code: "MEDIA_SORT_ORDER_MAX",
            extra: { max: LIMITS.SORT_ORDER_MAX },
        });
    }

    req.body.sortOrder = value;

    return next();
}

/* =========================================================
   MEDIA TYPE-SPECIFIC VALIDATION
========================================================= */

function validateMediaTypeSpecificRules(req, res, next) {
    const body = req.body;

    if (!body.type) {
        return next();
    }

    if (!MEDIA_TYPE_SET.has(body.type)) {
        return validationError(res, {
            field: "body.type",
            message: "Invalid media type.",
            code: "INVALID_MEDIA_TYPE",
        });
    }

    /*
     * VIDEO_THUMBNAIL may optionally carry a parent video
     * reference. If supplied, it must be a UUID v4.
     */
    if (
        body.type === "VIDEO_THUMBNAIL" &&
        hasOwn(body, "videoId")
    ) {
        if (
            typeof body.videoId !== "string" ||
            body.videoId.length !== LIMITS.UUID_LENGTH ||
            !UUID_V4_REGEX.test(body.videoId)
        ) {
            return validationError(res, {
                field: "body.videoId",
                message: "videoId must be a valid UUID v4.",
                code: "INVALID_VIDEO_ID",
            });
        }
    }

    return next();
}

/* =========================================================
   UPLOAD PRESENCE VALIDATION
========================================================= */

function validateImageUploadPresence(req, res, next) {
    const hasFiles = hasUploadedFiles(req);

    const hasBodyUrl =
        isPlainObject(req.body) &&
        typeof req.body.url === "string" &&
        req.body.url.trim().length > 0;

    if (!hasFiles && !hasBodyUrl) {
        return validationError(res, {
            field: "media",
            message:
                "At least one media file or media URL is required.",
            code: "MEDIA_UPLOAD_REQUIRED",
        });
    }

    return next();
}

/* =========================================================
   MEDIA ARRAY COUNT
========================================================= */

function validateMediaArrayCount(req, res, next) {
    const body = req.body;

    if (
        Array.isArray(body.media) &&
        body.media.length > LIMITS.MAX_MEDIA_ITEMS
    ) {
        return validationError(res, {
            field: "body.media",
            message: `Media array must not contain more than ${LIMITS.MAX_MEDIA_ITEMS} items.`,
            code: "MEDIA_ARRAY_MAX",
            extra: {
                max: LIMITS.MAX_MEDIA_ITEMS,
                actual: body.media.length,
            },
        });
    }

    return next();
}

/* =========================================================
   JSON MEDIA PAYLOAD VALIDATION (per-item array shape)
   ---------------------------------------------------------
   Runs ONLY when no file was uploaded. Validates
   req.body.media[] (or req.body itself when it looks like a
   single media object).

   When files ARE uploaded, the controller validates the
   final built media array — the body at this stage only
   carries metadata fields (type/title/...), no url.
========================================================= */

function validateJsonMediaPayload(req, res, next) {
    const body = req.body;

    if (!isPlainObject(body)) {
        return next();
    }

    if (hasUploadedFiles(req)) {
        return next();
    }

    if (Array.isArray(body.media)) {
        for (let i = 0; i < body.media.length; i += 1) {
            const item = body.media[i];

            const result = validateMediaPayload(item, {
                productId: req.params?.productId,
                requireProductId: false,
            });

            if (!result.valid) {
                return validationError(res, {
                    field: `body.media[${i}]`,
                    message:
                        Object.values(result.errors || {})[0] ||
                        "Media validation failed.",
                    code: "PRODUCT_MEDIA_VALIDATION_ERROR",
                    statusCode: 422,
                    extra: { errors: result.errors },
                });
            }
        }

        return next();
    }

    if (hasOwn(body, "type") || hasOwn(body, "url")) {
        const result = validateMediaPayload(body, {
            productId: req.params?.productId,
            requireProductId: false,
        });

        if (!result.valid) {
            return validationError(res, {
                field: "body",
                message: "Media validation failed.",
                code: "PRODUCT_MEDIA_VALIDATION_ERROR",
                statusCode: 422,
                extra: { errors: result.errors },
            });
        }
    }

    return next();
}

/* =========================================================
   UPDATE MEDIA PAYLOAD VALIDATION
   ---------------------------------------------------------
   Deliberately a no-op.

   For PUT, a partial body may only contain `title` or
   `sortOrder` with no `url`. The controller merges the body
   with the stored row and validates the merged record, so
   validating the raw partial body here would reject valid
   partial updates.
========================================================= */

function validateJsonMediaUpdatePayload(req, res, next) {
    return next();
}

/* =========================================================
   POST — ADD MEDIA (images only)
   ---------------------------------------------------------
   /api/seller/products/:productId/media

   Field name: images (repeatable up to 5)
========================================================= */

router.post(
    "/:productId/media",

    validateProductId,

    uploadProductImage.multiple,

    validateMediaBody,

    rejectClientSellerId,

    /* ✅ Wrong-endpoint guard runs BEFORE validateMediaType
       so type=VIDEO fails fast with a clear message. */
    validateImageEndpointType,

    validateMediaType,

    validateMediaUrl,

    validateMediaTitle,

    validateMediaAltText,

    validateSortOrder,

    validateMediaTypeSpecificRules,

    validateMediaArrayCount,

    validateImageUploadPresence,

    validateJsonMediaPayload,

    addMedia
);

/* =========================================================
   POST — ADD VIDEO
   ---------------------------------------------------------
   /api/seller/products/:productId/media/video

   Field name: video (or videos, up to 5)
========================================================= */

router.post(
    "/:productId/media/video",

    validateProductId,

    uploadProductVideo,

    (req, res, next) => {
        if (
            !Array.isArray(req.productVideos) ||
            req.productVideos.length === 0
        ) {
            return validationError(res, {
                field: "file",
                message: "Video file is required.",
                code: "VIDEO_FILE_REQUIRED",
            });
        }

        return next();
    },

    /* Normalize body for optional title/sortOrder */
    (req, res, next) => {
        if (req.body === undefined || req.body === null) {
            req.body = {};
        }
        return next();
    },

    rejectClientSellerId,

    (req, res, next) => {
        if (!isPlainObject(req.body)) {
            return next();
        }
        return validateMediaTitle(req, res, next);
    },

    (req, res, next) => {
        if (!isPlainObject(req.body)) {
            return next();
        }
        return validateSortOrder(req, res, next);
    },

    addVideo
);

/* =========================================================
   GET — LIST MEDIA
   ---------------------------------------------------------
   /api/seller/products/:productId/media
========================================================= */

router.get(
    "/:productId/media",

    validateProductId,

    listMedia
);

/* =========================================================
   PUT — UPDATE MEDIA
   ---------------------------------------------------------
   /api/seller/products/:productId/media/:mediaId

   Field name: image (single)
   type and url are OPTIONAL (partial update).
========================================================= */

router.put(
    "/:productId/media/:mediaId",

    validateProductId,

    validateMediaId,

    uploadProductImage.single,

    validateMediaBody,

    rejectClientSellerId,

    (req, res, next) => {
        if (!hasOwn(req.body, "type")) {
            return next();
        }
        return validateMediaType(req, res, next);
    },

    (req, res, next) => {
        if (!hasOwn(req.body, "url")) {
            return next();
        }
        return validateMediaUrl(req, res, next);
    },

    validateMediaTitle,

    validateMediaAltText,

    validateSortOrder,

    validateMediaTypeSpecificRules,

    validateJsonMediaUpdatePayload,

    updateMedia
);

/* =========================================================
   DELETE — DELETE MEDIA
   ---------------------------------------------------------
   /api/seller/products/:productId/media/:mediaId
========================================================= */

router.delete(
    "/:productId/media/:mediaId",

    validateProductId,

    validateMediaId,

    deleteMedia
);

/* =========================================================
   EXPORT
========================================================= */

module.exports = router;

/* =========================================================
   OPTIONAL HELPER EXPORTS (tests / other routers)
========================================================= */

module.exports.coerceMultipartInteger = coerceMultipartInteger;
module.exports.hasUploadedFiles = hasUploadedFiles;
module.exports.MEDIA_TYPES = MEDIA_TYPES;
module.exports.IMAGE_ENDPOINT_TYPES = IMAGE_ENDPOINT_TYPES;
module.exports.LIMITS = LIMITS;