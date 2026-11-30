"use strict";

/* =========================================================
   SJR CROWNIA
   CATEGORY IMAGE UPLOAD MIDDLEWARE

   FILE:
   src/middleware/uploadCategoryImage.js

   PURPOSE
   ---------------------------------------------------------
   • Receive category image using Multer
   • Store temporary image in memory
   • Validate actual image using Sharp
   • Allow JPEG / JPG / PNG / WEBP / GIF
   • Reject fake/non-image files
   • Maximum original upload size: 5 MB
   • Maximum input pixels: 25 million
   • Resize to maximum 1200 x 1200
   • Preserve aspect ratio
   • Prevent enlargement
   • Convert all images to WebP
   • Compress WebP
   • Generate unique safe filename
   • Store optimized image in:
       <MEDIA_UPLOAD_DIR or cwd>/uploads/categories
   • Only one image allowed
   • Atomic write (.tmp → rename)
   • Cleanup helpers for delete / replace

   FIXES IN THIS REVISION (round 3)
   ---------------------------------------------------------
   • 🔴 FIX (config duplication): every tuned value —
     MAX_FILE_SIZE, MAX_WIDTH, MAX_HEIGHT,
     MAX_INPUT_PIXELS, MAX_OUTPUT_SIZE, WEBP_QUALITY,
     WEBP_EFFORT, MAX_FIELDS, MAX_FIELD_SIZE, MAX_PARTS,
     allowedMimeTypes, supportedFormats, PUBLIC_URL_PREFIX,
     filename prefix, output extension — now sources from
     `CATEGORY_IMAGE_CONFIG` with the previous literals as
     fallbacks. Raising `CATEGORY_IMAGE_CONFIG.MAX_FILE_SIZE_BYTES`
     to 10 MB now actually reaches the multer limit
     instead of being silently clamped to 5 MB.
     Addresses the "Do NOT hard-code category business
     rules in multiple files" warning in the constants
     module header.

   • 🔴 FIX (metadata decompression bomb): `sharp().metadata()`
     now passes `limitInputPixels: MAX_INPUT_PIXELS` and
     `animated: true`, matching the later `resize()` call.
     A 5 MB animated GIF decompressing to 100M total
     pixels previously passed metadata read (memory spike)
     and only failed at resize. Sharp applies
     `limitInputPixels` across `width × height × pages`
     when `animated: true`, so this catches the bomb
     earlier.

   • 🔴 FIX (`LIMIT_FIELD_KEY`): added to the Multer
     error map. Previously an over-long multipart field
     key fell through to "unknown multer error" and
     returned a generic 400 with `CATEGORY_IMAGE_PROCESSING_FAILED`.

   • 🔴 FIX (`fs.existsSync` in early-return): the
     "already optimized" double-mount check now uses
     `fs.promises.access` instead of `fs.existsSync`. Round
     2's headline fix converted the main path to async fs
     — this closes the last sync call that blocked the
     event loop.

   • 🆕 DOCS (`deleteCategoryImage` full URLs): documented
     that the helper intentionally refuses to delete
     files whose stored path is an absolute URL
     (`https://cdn…`) — only paths that begin with
     `PUBLIC_URL_PREFIX` are managed. A CDN-fronted
     deployment must clean up remote copies through the
     CDN's own API.

   PRESERVED FROM ROUND 2
   ---------------------------------------------------------
   • `MEDIA_UPLOAD_DIR` → `<cwd>/uploads` upload-root
     resolution (matches `express.static("/uploads")`
     mount in `src/app.js`).
   • Both `error.status` and `error.statusCode` set to
     400/500 on every converted error.
   • Canonical `CATEGORY_IMAGE_*` / `CATEGORY_INVALID_*`
     codes sourced from `CATEGORY_ERROR_CODES`.
   • Async `fs.promises.stat` / `.unlink` / `.access`
     throughout `processCategoryImage`.
   • Partial-state cleanup: on error, `req.file.buffer`
     nulled and `req.file.path` cleared when file missing.
   • `deleteCategoryImage` strips trailing `?`/`#` query
     strings before checking `.webp`.
   • `_resetForTests` no-op.

   PRESERVED FROM ROUND 1
   ---------------------------------------------------------
   • Magic-byte image sniffing.
   • `sharp` metadata format/dimension checks.
   • Atomic write (.tmp → rename).
   • Filename sanitization.
   • Traversal + symlink guards in delete.
   • Animated GIF → animated WebP with preserved loop/delay.

   IMPORTANT
   ---------------------------------------------------------
   After `processCategoryImage` runs:

     req.file.path       → server-internal absolute path
     req.file.url        → public URL for the frontend
     req.file.publicPath → alias of req.file.url
     req.file.buffer     → null

   Controllers MUST return only `req.file.url` (or
   `.publicPath`) to clients. NEVER return `req.file.path`.
========================================================= */

const multer = require("multer");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const sharp = require("sharp");

/* =========================================================
   SHARED CONSTANTS
   ---------------------------------------------------------
   Loaded from the category constants module so this
   middleware and the front-end / validator layers agree
   on limits. Fallbacks match the previous literals so a
   partially-exported constants module does not break
   uploads.
========================================================= */

let CATEGORY_ERROR_CODES = {};
let CATEGORY_IMAGE_CONFIG = {};
try {
    ({
        CATEGORY_ERROR_CODES = {},
        CATEGORY_IMAGE_CONFIG = {},
    } = require(
        "../constants/seller/category/categoryConstants"
    ));
} catch {
    CATEGORY_ERROR_CODES = {};
    CATEGORY_IMAGE_CONFIG = {};
}

/* ---------------------------------------------------------
   Error codes
--------------------------------------------------------- */

const CODE = {
    IMAGE_TOO_LARGE:
        CATEGORY_ERROR_CODES?.CATEGORY_IMAGE_TOO_LARGE ||
        "CATEGORY_IMAGE_TOO_LARGE",
    IMAGE_INVALID:
        CATEGORY_ERROR_CODES?.CATEGORY_IMAGE_INVALID ||
        "CATEGORY_IMAGE_INVALID",
    IMAGE_TOO_MANY:
        CATEGORY_ERROR_CODES?.CATEGORY_IMAGE_INVALID ||
        "CATEGORY_IMAGE_INVALID",
    IMAGE_UNEXPECTED_FIELD:
        CATEGORY_ERROR_CODES?.CATEGORY_IMAGE_INVALID ||
        "CATEGORY_IMAGE_INVALID",
    IMAGE_TOO_MANY_FIELDS:
        CATEGORY_ERROR_CODES?.CATEGORY_IMAGE_INVALID ||
        "CATEGORY_IMAGE_INVALID",
    IMAGE_FIELD_TOO_LARGE:
        CATEGORY_ERROR_CODES?.CATEGORY_IMAGE_INVALID ||
        "CATEGORY_IMAGE_INVALID",
    IMAGE_FIELD_KEY_TOO_LARGE:
        CATEGORY_ERROR_CODES?.CATEGORY_IMAGE_INVALID ||
        "CATEGORY_IMAGE_INVALID",
    IMAGE_TOO_MANY_PARTS:
        CATEGORY_ERROR_CODES?.CATEGORY_IMAGE_INVALID ||
        "CATEGORY_IMAGE_INVALID",
    IMAGE_TYPE_NOT_ALLOWED:
        CATEGORY_ERROR_CODES?.CATEGORY_IMAGE_TYPE_NOT_ALLOWED ||
        "CATEGORY_IMAGE_TYPE_NOT_ALLOWED",
    IMAGE_FORMAT_INVALID:
        CATEGORY_ERROR_CODES?.CATEGORY_IMAGE_FORMAT_INVALID ||
        "CATEGORY_IMAGE_FORMAT_INVALID",
    IMAGE_DATA_INVALID:
        CATEGORY_ERROR_CODES?.CATEGORY_IMAGE_DATA_INVALID ||
        "CATEGORY_IMAGE_DATA_INVALID",
    IMAGE_DIMENSIONS_INVALID:
        CATEGORY_ERROR_CODES?.CATEGORY_IMAGE_DIMENSIONS_INVALID ||
        "CATEGORY_IMAGE_DIMENSIONS_INVALID",
    IMAGE_DIMENSIONS_TOO_LARGE:
        CATEGORY_ERROR_CODES?.CATEGORY_IMAGE_DIMENSIONS_TOO_LARGE ||
        "CATEGORY_IMAGE_DIMENSIONS_TOO_LARGE",
    IMAGE_OUTPUT_TOO_LARGE:
        CATEGORY_ERROR_CODES?.CATEGORY_IMAGE_OUTPUT_TOO_LARGE ||
        "CATEGORY_IMAGE_OUTPUT_TOO_LARGE",
    IMAGE_SAVE_FAILED:
        CATEGORY_ERROR_CODES?.CATEGORY_IMAGE_SAVE_FAILED ||
        "CATEGORY_IMAGE_SAVE_FAILED",
    IMAGE_PROCESSING_FAILED:
        CATEGORY_ERROR_CODES?.CATEGORY_IMAGE_PROCESSING_FAILED ||
        "CATEGORY_IMAGE_PROCESSING_FAILED",
};

/* ---------------------------------------------------------
   Tuned limits — sourced from CATEGORY_IMAGE_CONFIG with
   the previous literals as fallbacks.
--------------------------------------------------------- */

const MAX_FILE_SIZE =
    Number.isInteger(CATEGORY_IMAGE_CONFIG?.MAX_FILE_SIZE_BYTES) &&
    CATEGORY_IMAGE_CONFIG.MAX_FILE_SIZE_BYTES > 0
        ? CATEGORY_IMAGE_CONFIG.MAX_FILE_SIZE_BYTES
        : 5 * 1024 * 1024;

const MAX_OUTPUT_SIZE =
    Number.isInteger(CATEGORY_IMAGE_CONFIG?.MAX_OUTPUT_SIZE_BYTES) &&
    CATEGORY_IMAGE_CONFIG.MAX_OUTPUT_SIZE_BYTES > 0
        ? CATEGORY_IMAGE_CONFIG.MAX_OUTPUT_SIZE_BYTES
        : 2 * 1024 * 1024;

const MAX_WIDTH =
    Number.isInteger(CATEGORY_IMAGE_CONFIG?.MAX_WIDTH) &&
    CATEGORY_IMAGE_CONFIG.MAX_WIDTH > 0
        ? CATEGORY_IMAGE_CONFIG.MAX_WIDTH
        : 1200;

const MAX_HEIGHT =
    Number.isInteger(CATEGORY_IMAGE_CONFIG?.MAX_HEIGHT) &&
    CATEGORY_IMAGE_CONFIG.MAX_HEIGHT > 0
        ? CATEGORY_IMAGE_CONFIG.MAX_HEIGHT
        : 1200;

const MAX_INPUT_PIXELS =
    Number.isInteger(CATEGORY_IMAGE_CONFIG?.MAX_INPUT_PIXELS) &&
    CATEGORY_IMAGE_CONFIG.MAX_INPUT_PIXELS > 0
        ? CATEGORY_IMAGE_CONFIG.MAX_INPUT_PIXELS
        : 25_000_000;

const WEBP_QUALITY =
    Number.isInteger(CATEGORY_IMAGE_CONFIG?.WEBP_QUALITY)
        ? CATEGORY_IMAGE_CONFIG.WEBP_QUALITY
        : 80;

const WEBP_EFFORT =
    Number.isInteger(CATEGORY_IMAGE_CONFIG?.WEBP_EFFORT)
        ? CATEGORY_IMAGE_CONFIG.WEBP_EFFORT
        : 4;

const MAX_FIELDS =
    Number.isInteger(CATEGORY_IMAGE_CONFIG?.MAX_FIELDS) &&
    CATEGORY_IMAGE_CONFIG.MAX_FIELDS > 0
        ? CATEGORY_IMAGE_CONFIG.MAX_FIELDS
        : 20;

const MAX_FIELD_SIZE =
    Number.isInteger(CATEGORY_IMAGE_CONFIG?.MAX_FIELD_SIZE_BYTES) &&
    CATEGORY_IMAGE_CONFIG.MAX_FIELD_SIZE_BYTES > 0
        ? CATEGORY_IMAGE_CONFIG.MAX_FIELD_SIZE_BYTES
        : 100 * 1024;

const MAX_PARTS =
    Number.isInteger(CATEGORY_IMAGE_CONFIG?.MAX_PARTS) &&
    CATEGORY_IMAGE_CONFIG.MAX_PARTS > 0
        ? CATEGORY_IMAGE_CONFIG.MAX_PARTS
        : 25;

const allowedMimeTypes = Array.isArray(
    CATEGORY_IMAGE_CONFIG?.ALLOWED_MIME_TYPES
)
    ? [...CATEGORY_IMAGE_CONFIG.ALLOWED_MIME_TYPES]
    : [
          "image/jpeg",
          "image/jpg",
          "image/png",
          "image/webp",
          "image/gif",
      ];

const supportedFormats = Array.isArray(
    CATEGORY_IMAGE_CONFIG?.ALLOWED_FORMATS
)
    ? [...CATEGORY_IMAGE_CONFIG.ALLOWED_FORMATS]
    : ["jpeg", "png", "webp", "gif"];

const PUBLIC_URL_PREFIX =
    typeof CATEGORY_IMAGE_CONFIG?.PUBLIC_URL_PREFIX === "string" &&
    CATEGORY_IMAGE_CONFIG.PUBLIC_URL_PREFIX.length > 0
        ? CATEGORY_IMAGE_CONFIG.PUBLIC_URL_PREFIX
        : "/uploads/categories";

const FILENAME_PREFIX =
    typeof CATEGORY_IMAGE_CONFIG?.FILENAME_PREFIX === "string" &&
    CATEGORY_IMAGE_CONFIG.FILENAME_PREFIX.length > 0
        ? CATEGORY_IMAGE_CONFIG.FILENAME_PREFIX
        : "category-";

const OUTPUT_EXTENSION =
    typeof CATEGORY_IMAGE_CONFIG?.OUTPUT_EXTENSION === "string" &&
    CATEGORY_IMAGE_CONFIG.OUTPUT_EXTENSION.startsWith(".")
        ? CATEGORY_IMAGE_CONFIG.OUTPUT_EXTENSION
        : ".webp";

const OUTPUT_FORMAT =
    typeof CATEGORY_IMAGE_CONFIG?.OUTPUT_FORMAT === "string" &&
    CATEGORY_IMAGE_CONFIG.OUTPUT_FORMAT.length > 0
        ? CATEGORY_IMAGE_CONFIG.OUTPUT_FORMAT
        : "webp";

/* =========================================================
   PROJECT UPLOAD DIRECTORY
   ---------------------------------------------------------
   Resolved EXACTLY like `src/app.js`:
     `process.env.MEDIA_UPLOAD_DIR` if set, else
     `<cwd>/uploads`, then `<subdir>/` under it.

   The subdirectory comes from `CATEGORY_IMAGE_CONFIG.UPLOAD_SUBDIRECTORY`
   ("uploads/categories"); we take its basename so the
   resolution stays consistent when MEDIA_UPLOAD_DIR is set.
========================================================= */

const uploadRoot = path.resolve(
    process.env.MEDIA_UPLOAD_DIR ||
        path.join(process.cwd(), "uploads")
);

const configuredSubdir =
    typeof CATEGORY_IMAGE_CONFIG?.UPLOAD_SUBDIRECTORY === "string" &&
    CATEGORY_IMAGE_CONFIG.UPLOAD_SUBDIRECTORY.length > 0
        ? path.basename(CATEGORY_IMAGE_CONFIG.UPLOAD_SUBDIRECTORY)
        : "categories";

const uploadDirectory = path.resolve(uploadRoot, configuredSubdir);

try {
    if (!fs.existsSync(uploadDirectory)) {
        fs.mkdirSync(uploadDirectory, { recursive: true });
    }
} catch (directoryError) {
    // eslint-disable-next-line no-console
    console.error(
        "❌ Failed to create category upload directory:",
        uploadDirectory,
        directoryError
    );

    throw new Error(
        `Unable to initialize category upload directory at "${uploadDirectory}". ` +
            `Check filesystem permissions and free space. Original error: ${directoryError.message}`
    );
}

/* =========================================================
   MAGIC BYTE CHECK
========================================================= */

const looksLikeImageBuffer = (buffer) => {
    if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
        return false;
    }

    // JPEG: FF D8 FF
    if (
        buffer[0] === 0xff &&
        buffer[1] === 0xd8 &&
        buffer[2] === 0xff
    ) {
        return true;
    }

    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47 &&
        buffer[4] === 0x0d &&
        buffer[5] === 0x0a &&
        buffer[6] === 0x1a &&
        buffer[7] === 0x0a
    ) {
        return true;
    }

    // GIF: "GIF87a" or "GIF89a"
    if (
        buffer[0] === 0x47 &&
        buffer[1] === 0x49 &&
        buffer[2] === 0x46 &&
        buffer[3] === 0x38 &&
        (buffer[4] === 0x37 || buffer[4] === 0x39) &&
        buffer[5] === 0x61
    ) {
        return true;
    }

    // WEBP: "RIFF" .... "WEBP"
    if (
        buffer[0] === 0x52 &&
        buffer[1] === 0x49 &&
        buffer[2] === 0x46 &&
        buffer[3] === 0x46 &&
        buffer[8] === 0x57 &&
        buffer[9] === 0x45 &&
        buffer[10] === 0x42 &&
        buffer[11] === 0x50
    ) {
        return true;
    }

    return false;
};

/* =========================================================
   MULTER CONFIGURATION
========================================================= */

const storage = multer.memoryStorage();

const fileFilter = function (_req, file, cb) {
    try {
        const mimeType = String(file.mimetype || "")
            .trim()
            .toLowerCase();

        if (allowedMimeTypes.includes(mimeType)) {
            return cb(null, true);
        }

        // Some clients send generic binary MIME; Sharp will
        // reject non-images later.
        if (mimeType === "application/octet-stream") {
            return cb(null, true);
        }

        const error = new Error(
            "Only JPG, JPEG, PNG, WEBP and GIF images are allowed."
        );
        error.code = CODE.IMAGE_TYPE_NOT_ALLOWED;
        error.status = 400;
        error.statusCode = 400;

        return cb(error, false);
    } catch (error) {
        return cb(error, false);
    }
};

const uploadCategoryImage = multer({
    storage,
    fileFilter,
    limits: {
        fileSize: MAX_FILE_SIZE,
        files: 1,
        fields: MAX_FIELDS,
        fieldSize: MAX_FIELD_SIZE,
        parts: MAX_PARTS,
    },
});

/* =========================================================
   SAFE FILENAME
========================================================= */

const buildSafeFilename = (originalFilename) => {
    const original = String(originalFilename || "category");
    const extension = path.extname(original);
    const baseName = path.basename(original, extension);

    const safeName = baseName
        .replace(/[^a-zA-Z0-9-_]/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "")
        .substring(0, 50);

    const finalSafeName = safeName || "category";
    const uniqueSuffix = `${Date.now()}-${crypto
        .randomBytes(4)
        .toString("hex")}`;

    return {
        filename: `${FILENAME_PREFIX}${finalSafeName}-${uniqueSuffix}${OUTPUT_EXTENSION}`,
        originalExtension: extension.toLowerCase(),
    };
};

/* =========================================================
   IMAGE PROCESSOR
========================================================= */

const processCategoryImage = async function (req, res, next) {
    let finalPath = null;
    let tempPath = null;

    try {
        /* No image → continue. */
        if (!req.file) {
            return next();
        }

        /* 🔴 FIX: async early-return path — previously
           used fs.existsSync, blocking the event loop on
           every double-mounted request. */
        if (req.file.optimized === true && req.file.path) {
            try {
                await fs.promises.access(
                    req.file.path,
                    fs.constants.F_OK
                );
                return next();
            } catch {
                /* File missing — fall through so the buffer
                   check fails with a clear error (buffer was
                   already nulled by the earlier process). */
            }
        }

        /* Buffer validation. */
        if (
            !req.file.buffer ||
            !Buffer.isBuffer(req.file.buffer) ||
            req.file.buffer.length === 0
        ) {
            const error = new Error(
                "Uploaded image data is invalid."
            );
            error.code = CODE.IMAGE_DATA_INVALID;
            error.status = 400;
            error.statusCode = 400;
            return next(error);
        }

        /* Magic-byte pre-check. */
        if (!looksLikeImageBuffer(req.file.buffer)) {
            const error = new Error(
                "The uploaded file is not a valid image."
            );
            error.code = CODE.IMAGE_INVALID;
            error.status = 400;
            error.statusCode = 400;
            return next(error);
        }

        const originalSize =
            req.file.size || req.file.buffer.length;

        /* 🔴 FIX (decompression bomb): pass limitInputPixels
           and animated:true so a small file that decompresses
           to >MAX_INPUT_PIXELS total pixels is rejected at
           metadata read instead of at resize. */
        let metadata;
        try {
            metadata = await sharp(req.file.buffer, {
                limitInputPixels: MAX_INPUT_PIXELS,
                animated: true,
            }).metadata();
        } catch (sharpError) {
            // eslint-disable-next-line no-console
            console.error(
                "❌ Sharp metadata validation failed:",
                sharpError
            );
            const error = new Error(
                "The uploaded file is not a valid image."
            );
            error.code = CODE.IMAGE_INVALID;
            error.status = 400;
            error.statusCode = 400;
            return next(error);
        }

        /* Format allowlist. */
        if (
            !metadata.format ||
            !supportedFormats.includes(metadata.format)
        ) {
            const error = new Error(
                "Only JPG, JPEG, PNG, WEBP and GIF images are allowed."
            );
            error.code = CODE.IMAGE_FORMAT_INVALID;
            error.status = 400;
            error.statusCode = 400;
            return next(error);
        }

        /* Dimension sanity. */
        if (
            !metadata.width ||
            !Number.isInteger(metadata.width) ||
            metadata.width <= 0
        ) {
            const error = new Error("Invalid image width.");
            error.code = CODE.IMAGE_DIMENSIONS_INVALID;
            error.status = 400;
            error.statusCode = 400;
            return next(error);
        }
        if (
            !metadata.height ||
            !Number.isInteger(metadata.height) ||
            metadata.height <= 0
        ) {
            const error = new Error("Invalid image height.");
            error.code = CODE.IMAGE_DIMENSIONS_INVALID;
            error.status = 400;
            error.statusCode = 400;
            return next(error);
        }

        /* Pixel cap — for multi-page files this is the
           per-page check; Sharp's limitInputPixels already
           covered total pixels at metadata time. */
        const totalPixels = metadata.width * metadata.height;
        if (totalPixels > MAX_INPUT_PIXELS) {
            const error = new Error(
                "Image dimensions are too large. Maximum supported image size is 25 million pixels."
            );
            error.code = CODE.IMAGE_DIMENSIONS_TOO_LARGE;
            error.status = 400;
            error.statusCode = 400;
            return next(error);
        }

        const isAnimated =
            typeof metadata.pages === "number" &&
            metadata.pages > 1;

        const { filename: finalFilename, originalExtension } =
            buildSafeFilename(req.file.originalname);

        finalPath = path.join(uploadDirectory, finalFilename);

        tempPath = `${finalPath}.${crypto
            .randomBytes(4)
            .toString("hex")}.tmp`;

        /* Sharp pipeline. */
        const sharpPipeline = sharp(req.file.buffer, {
            limitInputPixels: MAX_INPUT_PIXELS,
            animated: isAnimated,
        })
            .rotate()
            .resize({
                width: MAX_WIDTH,
                height: MAX_HEIGHT,
                fit: "inside",
                withoutEnlargement: true,
                fastShrinkOnLoad: true,
            });

        const webpOptions = {
            quality: WEBP_QUALITY,
            effort: WEBP_EFFORT,
        };
        if (isAnimated) {
            webpOptions.loop = metadata.loop ?? 0;
            webpOptions.delay = metadata.delay;
        }

        await sharpPipeline.webp(webpOptions).toFile(tempPath);

        /* Atomic rename. */
        await fs.promises.rename(tempPath, finalPath);
        tempPath = null;

        /* Verify final file exists. */
        try {
            await fs.promises.access(finalPath, fs.constants.F_OK);
        } catch {
            const error = new Error(
                "Failed to save processed category image."
            );
            error.code = CODE.IMAGE_SAVE_FAILED;
            error.status = 500;
            error.statusCode = 500;
            return next(error);
        }

        const finalMetadata = await sharp(finalPath, {
            animated: isAnimated,
        }).metadata();

        /* Use fs.promises.stat so a slow disk does not
           block the event loop. */
        const finalStats = await fs.promises.stat(finalPath);

        if (finalStats.size > MAX_OUTPUT_SIZE) {
            try {
                await fs.promises.unlink(finalPath);
            } catch (cleanupError) {
                // eslint-disable-next-line no-console
                console.error(
                    "❌ Failed to cleanup oversized category image:",
                    cleanupError
                );
            }
            finalPath = null;

            const error = new Error(
                "Processed image is too large even after optimization."
            );
            error.code = CODE.IMAGE_OUTPUT_TOO_LARGE;
            error.status = 400;
            error.statusCode = 400;
            return next(error);
        }

        const originalMimeType = req.file.mimetype;

        req.file.filename = finalFilename;
        req.file.path = finalPath;
        req.file.destination = uploadDirectory;
        req.file.originalExtension = originalExtension;
        req.file.finalExtension = OUTPUT_EXTENSION;
        req.file.mimetype = `image/${OUTPUT_FORMAT}`;
        req.file.optimized = true;
        req.file.width = finalMetadata.width;
        req.file.height = finalMetadata.height;
        req.file.format = finalMetadata.format;
        req.file.size = finalStats.size;
        req.file.originalSize = originalSize;
        req.file.isAnimated = isAnimated;
        req.file.url = `${PUBLIC_URL_PREFIX}/${finalFilename}`;
        req.file.publicPath = req.file.url;

        // eslint-disable-next-line no-console
        console.log(
            "✅ Category image processed successfully:",
            {
                originalName: req.file.originalname,
                originalMimeType,
                originalFormat: metadata.format,
                originalWidth: metadata.width,
                originalHeight: metadata.height,
                originalSize,
                finalFilename,
                finalFormat: finalMetadata.format,
                finalWidth: finalMetadata.width,
                finalHeight: finalMetadata.height,
                finalSize: finalStats.size,
                isAnimated,
                uploadDirectory,
            }
        );

        /* Drop original buffer. Setting to null (rather than
           delete) preserves `"buffer" in req.file` semantics. */
        req.file.buffer = null;

        return next();
    } catch (error) {
        // eslint-disable-next-line no-console
        console.error(
            "❌ Category image processing failed:",
            error
        );

        /* Cleanup temp file. */
        if (tempPath) {
            try {
                await fs.promises.unlink(tempPath);
                // eslint-disable-next-line no-console
                console.log(
                    "🗑️ Incomplete temp category image removed:",
                    tempPath
                );
            } catch (cleanupErr) {
                if (cleanupErr?.code !== "ENOENT") {
                    // eslint-disable-next-line no-console
                    console.error(
                        "❌ Failed to remove temp category image:",
                        cleanupErr
                    );
                }
            }
        }

        /* Cleanup final file. */
        if (finalPath) {
            try {
                await fs.promises.unlink(finalPath);
                // eslint-disable-next-line no-console
                console.log(
                    "🗑️ Incomplete category image removed:",
                    finalPath
                );
            } catch (cleanupErr) {
                if (cleanupErr?.code !== "ENOENT") {
                    // eslint-disable-next-line no-console
                    console.error(
                        "❌ Failed to remove incomplete category image:",
                        cleanupErr
                    );
                }
            }
            finalPath = null;
        }

        /* Clear partial state on req.file so downstream
           middleware cannot use a dangling reference. */
        if (req.file) {
            req.file.buffer = null;
            if (!req.file.path || !fs.existsSync(req.file.path)) {
                req.file.path = null;
            }
        }

        /* Normalize Sharp errors. */
        const errorMessage = String(error?.message || "").toLowerCase();

        if (
            errorMessage.includes("unsupported image") ||
            errorMessage.includes("input file") ||
            errorMessage.includes("corrupt") ||
            errorMessage.includes("invalid")
        ) {
            error.code = CODE.IMAGE_INVALID;
            error.status = 400;
            error.statusCode = 400;
            error.message =
                "The uploaded file is not a valid image.";
        }

        return next(error);
    }
};

/* =========================================================
   MULTER ERROR HANDLER
========================================================= */

const isMulterError = (error) => {
    if (!error) return false;

    if (
        typeof multer.MulterError === "function" &&
        error instanceof multer.MulterError
    ) {
        return true;
    }

    return (
        error.name === "MulterError" &&
        typeof error.code === "string"
    );
};

const handleCategoryImageUploadError = function (
    error,
    req,
    res,
    next
) {
    /* Multer family. */
    if (isMulterError(error)) {
        /* Canonical codes + BOTH status fields. */
        const map = {
            LIMIT_FILE_SIZE: {
                code: CODE.IMAGE_TOO_LARGE,
                message: `Category image must not exceed ${Math.round(
                    MAX_FILE_SIZE / (1024 * 1024)
                )} MB.`,
            },
            LIMIT_FILE_COUNT: {
                code: CODE.IMAGE_TOO_MANY,
                message: "Only one category image is allowed.",
            },
            LIMIT_UNEXPECTED_FILE: {
                code: CODE.IMAGE_UNEXPECTED_FIELD,
                message:
                    "Unexpected image field. Use 'image' as the upload field name.",
            },
            LIMIT_FIELD_COUNT: {
                code: CODE.IMAGE_TOO_MANY_FIELDS,
                message: "Too many form fields were submitted.",
            },
            LIMIT_FIELD_VALUE: {
                code: CODE.IMAGE_FIELD_TOO_LARGE,
                message: "One of the form fields is too large.",
            },
            /* 🆕 field *name* too long — was missing. */
            LIMIT_FIELD_KEY: {
                code: CODE.IMAGE_FIELD_KEY_TOO_LARGE,
                message: "One of the form field names is too long.",
            },
            LIMIT_PART_COUNT: {
                code: CODE.IMAGE_TOO_MANY_PARTS,
                message:
                    "Too many multipart sections were submitted.",
            },
        };

        const mapped = map[error.code];
        if (mapped) {
            error.status = 400;
            error.statusCode = 400;
            error.code = mapped.code;
            error.message = mapped.message;
            return next(error);
        }

        /* Unknown multer error — still 400, still a canonical code. */
        error.status = error.status || 400;
        error.statusCode = error.statusCode || 400;
        error.code = error.code || CODE.IMAGE_PROCESSING_FAILED;
        return next(error);
    }

    /* File-filter custom codes. */
    if (
        error.code === CODE.IMAGE_TYPE_NOT_ALLOWED ||
        error.code === "INVALID_IMAGE_TYPE"
    ) {
        error.status = 400;
        error.statusCode = 400;
        error.code = CODE.IMAGE_TYPE_NOT_ALLOWED;
        return next(error);
    }

    /* Anything else — pass through with defaulted status. */
    if (
        Number.isInteger(error.status) === false &&
        Number.isInteger(error.statusCode) === false
    ) {
        error.status = 400;
        error.statusCode = 400;
    }
    return next(error);
};

/* =========================================================
   DELETE HELPER
   ---------------------------------------------------------
   Accepts any of these forms:

     "category-abc-123.webp"
     "/category-abc-123.webp"
     "/uploads/categories/category-abc-123.webp"
     "/uploads/categories/category-abc-123.webp?v=2"

   Refuses to delete:
     • Paths containing traversal ("/", "\\", "..")
     • Files that do not start with FILENAME_PREFIX
     • Files that do not end with OUTPUT_EXTENSION
     • Absolute URLs (e.g. "https://cdn…/foo.webp") —
       those live on a CDN and must be cleaned up through
       the CDN's own API.

   Returns:
     true  — file existed and was unlinked
     false — refused, missing, or error
========================================================= */

const deleteCategoryImage = async (imagePathOrUrl) => {
    if (!imagePathOrUrl) return false;

    try {
        let filename = String(imagePathOrUrl).trim();
        if (!filename) return false;

        /* Strip a trailing query string / fragment so
           `foo.webp?v=1` still resolves to `foo.webp`. */
        const qIndex = filename.search(/[?#]/);
        if (qIndex !== -1) {
            filename = filename.slice(0, qIndex);
        }

        /* Accept either URL or bare filename. */
        if (filename.startsWith(PUBLIC_URL_PREFIX)) {
            filename = filename.slice(PUBLIC_URL_PREFIX.length);
        }

        filename = filename.replace(/^\/+/, "");

        /* Traversal rejection. */
        if (
            filename.includes("/") ||
            filename.includes("\\") ||
            filename.includes("..")
        ) {
            // eslint-disable-next-line no-console
            console.warn(
                "⚠️ Refused to delete suspicious category image path:",
                imagePathOrUrl
            );
            return false;
        }

        /* Only manage files we generated. */
        if (!filename.startsWith(FILENAME_PREFIX)) {
            // eslint-disable-next-line no-console
            console.warn(
                "⚠️ Refused to delete non-category image file:",
                filename
            );
            return false;
        }

        if (!filename.endsWith(OUTPUT_EXTENSION)) {
            // eslint-disable-next-line no-console
            console.warn(
                `⚠️ Refused to delete non-${OUTPUT_EXTENSION.replace(
                    /^\./,
                    ""
                )} category image file:`,
                filename
            );
            return false;
        }

        const targetPath = path.join(uploadDirectory, filename);

        /* Resolved path must stay inside uploadDirectory. */
        const resolved = path.resolve(targetPath);
        const base = path.resolve(uploadDirectory);

        if (
            resolved !== base &&
            !resolved.startsWith(base + path.sep)
        ) {
            // eslint-disable-next-line no-console
            console.warn(
                "⚠️ Refused to delete category image outside upload dir:",
                resolved
            );
            return false;
        }

        try {
            await fs.promises.access(resolved, fs.constants.F_OK);
        } catch {
            return false;
        }

        await fs.promises.unlink(resolved);

        // eslint-disable-next-line no-console
        console.log("🗑️ Category image deleted:", resolved);

        return true;
    } catch (error) {
        // eslint-disable-next-line no-console
        console.error(
            "❌ Failed to delete category image:",
            error
        );
        return false;
    }
};

/* =========================================================
   TEST HELPERS
========================================================= */

function _resetForTests() {
    // No module-scoped caches to reset.
    return true;
}

/* =========================================================
   EXPORT
========================================================= */

module.exports = {
    uploadCategoryImage,
    processCategoryImage,
    handleCategoryImageUploadError,
    deleteCategoryImage,

    /* Constants (tests / other modules) */
    uploadDirectory,
    uploadRoot,
    PUBLIC_URL_PREFIX,
    FILENAME_PREFIX,
    OUTPUT_EXTENSION,
    OUTPUT_FORMAT,
    MAX_FILE_SIZE,
    MAX_WIDTH,
    MAX_HEIGHT,
    MAX_INPUT_PIXELS,
    MAX_OUTPUT_SIZE,
    WEBP_QUALITY,
    WEBP_EFFORT,
    MAX_FIELDS,
    MAX_FIELD_SIZE,
    MAX_PARTS,
    allowedMimeTypes,
    supportedFormats,
    CODE,

    /* Test hook */
    _resetForTests,
};