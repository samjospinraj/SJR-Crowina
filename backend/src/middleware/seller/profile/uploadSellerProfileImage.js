"use strict";

/**
 * =========================================================
 * SJR CROWNIA
 * UPLOAD SELLER PROFILE IMAGE
 *
 * FILE:
 * src/middleware/seller/profile/uploadSellerProfileImage.js
 *
 * RESPONSIBILITY
 * ---------------------------------------------------------
 * • Accept one image each for `profileImage` and `logo`
 * • Validate MIME type + extension
 * • Validate file size (max 5 MB)
 * • Process the image with Sharp:
 *     - strip metadata (EXIF / ICC / GPS)
 *     - rotate according to EXIF orientation
 *     - resize to fit within 1000×1000 (no upscaling)
 *     - convert to WebP @ 85% quality
 * • Persist to disk under a seller-scoped folder
 * • Return a relative URL that the SellerProfile model
 *   accepts via its isValidUrl validator
 * • Auto-cleanup the written file if the response is not
 *   a 2xx (see "AUTO-CLEANUP" below)
 * • Expose `deletePreviousImage()` for the caller to delete
 *   the OLD file after a successful DB update
 *
 * AUTO-CLEANUP
 * ---------------------------------------------------------
 * The middleware attaches listeners to the response object
 * so it can delete the newly-written file when the response
 * is not a 2xx. This means:
 *
 *   • On success (2xx) — file is KEPT.
 *   • On any error response — file is DELETED.
 *   • On connection abort — file is DELETED.
 *
 * You do NOT need a separate cleanup middleware anymore.
 * `cleanupUploadedProfileImage` is kept as a no-op for
 * backwards compatibility.
 *
 * SECURITY
 * ---------------------------------------------------------
 * • Memory-storage Multer → no partial files on disk if
 *   Sharp fails
 * • MIME + extension double check
 * • Rejects SVG (XSS risk) and animated GIF / WebP
 *   (decompression bomb risk)
 * • Image dimensions capped at 4000×4000
 * • Filename is fully server-generated — the client's
 *   original filename is NEVER used
 * • Path traversal impossible: sellerId is normalized to
 *   digits-only and the folder is built from those digits
 * • Seller folder is derived from sellerId → no cross-
 *   seller file writes
 * =========================================================
 */

const fsp = require("fs/promises");
const path = require("path");
const crypto = require("crypto");

const multer = require("multer");
const sharp = require("sharp");

/* =========================================================
   CONFIGURATION
========================================================= */

const CONFIG = Object.freeze({
  /* Where to store profile images (relative to project root) */
  UPLOAD_ROOT: path.resolve(process.cwd(), "uploads", "seller", "profile"),

  /* Public URL prefix served by the static middleware */
  PUBLIC_URL_PREFIX: "/uploads/seller/profile",

  /* Multer field name the client must use */
  FIELD_NAME: "profileImage",
  LOGO_FIELD_NAME: "logo",

  /* Maximum raw upload size before Sharp processing */
  MAX_FILE_SIZE_BYTES: 5 * 1024 * 1024, // 5 MB

  /* Image dimension bounds */
  MIN_IMAGE_WIDTH: 200,
  MIN_IMAGE_HEIGHT: 200,
  MAX_IMAGE_WIDTH: 4000,
  MAX_IMAGE_HEIGHT: 4000,

  /* Output settings */
  OUTPUT_WIDTH: 1000,
  OUTPUT_HEIGHT: 1000,
  OUTPUT_FORMAT: "webp",
  OUTPUT_EXTENSION: ".webp",
  OUTPUT_QUALITY: 85,

  /* Accepted input MIME types (extensions are validated too) */
  ALLOWED_MIME_TYPES: Object.freeze([
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
  ]),

  ALLOWED_EXTENSIONS: Object.freeze([".jpg", ".jpeg", ".png", ".webp"]),

  /* Rejected MIME types (XSS / decompression bomb) */
  REJECTED_MIME_TYPES: Object.freeze(["image/svg+xml", "image/gif"]),

  /* Seller ID length limit (BIGINT.UNSIGNED max is 20 digits) */
  MAX_SELLER_ID_LENGTH: 20,
});

/* =========================================================
   ERROR HELPER
========================================================= */

function createUploadError(
  message,
  statusCode = 400,
  code = "PROFILE_IMAGE_UPLOAD_ERROR"
) {
  const error = new Error(message);
  error.name = "SellerProfileImageUploadError";
  error.statusCode = statusCode;
  error.status = statusCode;
  error.code = code;
  return error;
}

/* =========================================================
   ENSURE UPLOAD ROOT EXISTS
========================================================= */

async function ensureUploadRoot() {
  await fsp.mkdir(CONFIG.UPLOAD_ROOT, { recursive: true });
}

/* =========================================================
   SELLER ID NORMALIZATION
   ---------------------------------------------------------
   Accepts 123, "123", 123n, "000123"
   Returns "123" (leading zeros stripped).

   Rejects everything else with a clear error.
========================================================= */

function normalizeSellerId(sellerId) {
  if (sellerId === undefined || sellerId === null || sellerId === "") {
    throw createUploadError("Seller is required.", 401, "SELLER_AUTH_REQUIRED");
  }

  let stringValue;

  if (typeof sellerId === "bigint") {
    stringValue = sellerId.toString();
  } else if (typeof sellerId === "number") {
    if (!Number.isFinite(sellerId) || !Number.isInteger(sellerId)) {
      throw createUploadError("Invalid seller ID.", 401, "INVALID_SELLER_ID");
    }
    stringValue = String(sellerId);
  } else if (typeof sellerId === "string") {
    stringValue = sellerId.trim();
  } else {
    throw createUploadError("Invalid seller ID.", 401, "INVALID_SELLER_ID");
  }

  if (!/^\d+$/.test(stringValue)) {
    throw createUploadError("Invalid seller ID.", 401, "INVALID_SELLER_ID");
  }

  if (stringValue.length > CONFIG.MAX_SELLER_ID_LENGTH) {
    throw createUploadError("Invalid seller ID.", 401, "INVALID_SELLER_ID");
  }

  /* Strip leading zeros via BigInt so "000123" → "123" */
  let bigValue;
  try {
    bigValue = BigInt(stringValue);
  } catch {
    throw createUploadError("Invalid seller ID.", 401, "INVALID_SELLER_ID");
  }

  if (bigValue < 1n) {
    throw createUploadError("Invalid seller ID.", 401, "INVALID_SELLER_ID");
  }

  return bigValue.toString();
}

/* =========================================================
   SELLER-SCOPED FOLDER
========================================================= */

function getSellerFolder(sellerId) {
  const folder = path.join(CONFIG.UPLOAD_ROOT, sellerId);

  /* Defensive: ensure the resolved path is inside UPLOAD_ROOT */
  const resolved = path.resolve(folder);
  const root = path.resolve(CONFIG.UPLOAD_ROOT);

  if (resolved !== root && !resolved.startsWith(root + path.sep)) {
    throw createUploadError(
      "Invalid seller folder path.",
      500,
      "INVALID_SELLER_FOLDER"
    );
  }

  return resolved;
}

async function ensureSellerFolder(sellerId) {
  await ensureUploadRoot();
  const folder = getSellerFolder(sellerId);
  await fsp.mkdir(folder, { recursive: true });
  return folder;
}

/* =========================================================
   MULTER (memory storage)
========================================================= */

const storage = multer.memoryStorage();

function fileFilter(_req, file, cb) {
  const mimetype = String(file.mimetype || "").toLowerCase();

  /* ✅ Reject SVG / GIF FIRST so the user gets a specific error */
  if (CONFIG.REJECTED_MIME_TYPES.includes(mimetype)) {
    return cb(
      createUploadError(
        "SVG and animated GIF uploads are not allowed.",
        422,
        "UNSUPPORTED_PROFILE_IMAGE_FORMAT"
      )
    );
  }

  /* MIME type allow-list */
  if (!CONFIG.ALLOWED_MIME_TYPES.includes(mimetype)) {
    return cb(
      createUploadError(
        "Only JPEG, PNG, or WebP images are allowed.",
        422,
        "INVALID_PROFILE_IMAGE_TYPE"
      )
    );
  }

  /* Extension check (defense in depth — client can lie about MIME) */
  const ext = path.extname(file.originalname || "").toLowerCase();

  if (!CONFIG.ALLOWED_EXTENSIONS.includes(ext)) {
    return cb(
      createUploadError(
        "Profile image must have a .jpg, .jpeg, .png, or .webp extension.",
        422,
        "INVALID_PROFILE_IMAGE_EXTENSION"
      )
    );
  }

  return cb(null, true);
}

const multerUpload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: CONFIG.MAX_FILE_SIZE_BYTES,
    files: 2,
  },
}).fields([
  { name: CONFIG.FIELD_NAME, maxCount: 1 },
  { name: CONFIG.LOGO_FIELD_NAME, maxCount: 1 },
]);

/* =========================================================
   MULTER WRAPPER
========================================================= */

function runMulter(req, res) {
  return new Promise((resolve, reject) => {
    multerUpload(req, res, (error) => {
      if (error) {
        if (error instanceof multer.MulterError) {
          if (error.code === "LIMIT_FILE_SIZE") {
            return reject(
              createUploadError(
                `Profile image cannot exceed ${Math.floor(
                  CONFIG.MAX_FILE_SIZE_BYTES / (1024 * 1024)
                )} MB.`,
                413,
                "PROFILE_IMAGE_TOO_LARGE"
              )
            );
          }

          if (error.code === "LIMIT_FILE_COUNT") {
            return reject(
              createUploadError(
                "Upload no more than one profile image and one store logo.",
                422,
                "TOO_MANY_FILES"
              )
            );
          }

          if (error.code === "LIMIT_UNEXPECTED_FILE") {
            return reject(
              createUploadError(
                `Unexpected file field. Use "${CONFIG.FIELD_NAME}" or "${CONFIG.LOGO_FIELD_NAME}".`,
                422,
                "UNEXPECTED_FILE_FIELD"
              )
            );
          }

          return reject(createUploadError(error.message, 400, "MULTER_ERROR"));
        }

        return reject(error);
      }

      return resolve();
    });
  });
}

/* =========================================================
   SHARP PROCESSING
========================================================= */

async function processWithSharp(buffer) {
  if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw createUploadError("Empty image buffer.", 422, "EMPTY_IMAGE");
  }

  let metadata;

  try {
    /* Rotate first so the metadata dimensions reflect the
       visual orientation (EXIF can rotate 90° / 270°). */
    metadata = await sharp(buffer).rotate().metadata();
  } catch {
    throw createUploadError(
      "Uploaded file is not a valid image.",
      422,
      "INVALID_PROFILE_IMAGE"
    );
  }

  if (!metadata.format) {
    throw createUploadError(
      "Uploaded file is not a valid image.",
      422,
      "INVALID_PROFILE_IMAGE"
    );
  }

  /* Reject formats Sharp can decode but we don't want */
  const format = String(metadata.format).toLowerCase();

  if (!["jpeg", "jpg", "png", "webp"].includes(format)) {
    throw createUploadError(
      "Only JPEG, PNG, or WebP images are supported.",
      422,
      "UNSUPPORTED_IMAGE_FORMAT"
    );
  }

  /* Reject animated images (multi-frame) */
  if (Number.isFinite(metadata.pages) && metadata.pages > 1) {
    throw createUploadError(
      "Animated images are not allowed. Please upload a single-frame image.",
      422,
      "ANIMATED_IMAGE_NOT_ALLOWED"
    );
  }

  const width = metadata.width || 0;
  const height = metadata.height || 0;

  if (width < CONFIG.MIN_IMAGE_WIDTH || height < CONFIG.MIN_IMAGE_HEIGHT) {
    throw createUploadError(
      `Profile image must be at least ${CONFIG.MIN_IMAGE_WIDTH}×${CONFIG.MIN_IMAGE_HEIGHT} pixels.`,
      422,
      "IMAGE_TOO_SMALL"
    );
  }

  if (width > CONFIG.MAX_IMAGE_WIDTH || height > CONFIG.MAX_IMAGE_HEIGHT) {
    throw createUploadError(
      `Profile image cannot exceed ${CONFIG.MAX_IMAGE_WIDTH}×${CONFIG.MAX_IMAGE_HEIGHT} pixels.`,
      422,
      "IMAGE_TOO_LARGE"
    );
  }

  try {
    const output = await sharp(buffer, { failOnError: true })
      /* Honour EXIF orientation, then strip metadata */
      .rotate()
      .resize({
        width: CONFIG.OUTPUT_WIDTH,
        height: CONFIG.OUTPUT_HEIGHT,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({
        quality: CONFIG.OUTPUT_QUALITY,
        effort: 4,
      })
      .toBuffer();

    /* Recompute final dimensions after resize */
    const finalMetadata = await sharp(output).metadata();

    return {
      buffer: output,
      format: CONFIG.OUTPUT_FORMAT,
      extension: CONFIG.OUTPUT_EXTENSION,
      width: finalMetadata.width || Math.min(width, CONFIG.OUTPUT_WIDTH),
      height:
        finalMetadata.height || Math.min(height, CONFIG.OUTPUT_HEIGHT),
      size: output.length,
      originalWidth: width,
      originalHeight: height,
      originalFormat: metadata.format,
    };
  } catch (error) {
    if (error.statusCode) throw error;
    throw createUploadError(
      "Failed to process the profile image.",
      422,
      "IMAGE_PROCESSING_FAILED"
    );
  }
}

/* =========================================================
   FILENAME GENERATION
   ---------------------------------------------------------
   The filename is entirely server-generated. The client's
   original name is NEVER used.
========================================================= */

function generateFilename(sellerId, fieldName = CONFIG.FIELD_NAME) {
  const random = crypto.randomBytes(8).toString("hex");
  const timestamp = Date.now();
  const label = fieldName === CONFIG.LOGO_FIELD_NAME ? "logo" : "profile";
  return `seller-${sellerId}-${label}-${timestamp}-${random}${CONFIG.OUTPUT_EXTENSION}`;
}

/* =========================================================
   SAVE BUFFER TO DISK
========================================================= */

async function saveBufferToDisk(sellerId, buffer, fieldName = CONFIG.FIELD_NAME) {
  const folder = await ensureSellerFolder(sellerId);
  const filename = generateFilename(sellerId, fieldName);
  const absolutePath = path.join(folder, filename);

  await fsp.writeFile(absolutePath, buffer, { mode: 0o644 });

  const relativeUrl = `${CONFIG.PUBLIC_URL_PREFIX}/${sellerId}/${filename}`;

  return {
    filename,
    absolutePath,
    relativeUrl,
  };
}

/* =========================================================
   DELETE A FILE (best effort)
========================================================= */

async function safeUnlink(absolutePath) {
  if (!absolutePath) return;
  try {
    await fsp.unlink(absolutePath);
  } catch (error) {
    if (error.code !== "ENOENT") {
      console.warn(
        "[uploadSellerProfileImage] Failed to unlink:",
        absolutePath,
        error.message
      );
    }
  }
}

/* =========================================================
   RESOLVE PREVIOUS PROFILE IMAGE
   ---------------------------------------------------------
   Accepts a relative URL like
     /uploads/seller/profile/123/abc.webp
   Returns the absolute path inside UPLOAD_ROOT, or null.

   Absolute URLs (https://cdn.example.com/x.webp) are
   ignored because they belong to a CDN.
========================================================= */

function resolveStoredFilePath(profileImageUrl) {
  if (typeof profileImageUrl !== "string" || !profileImageUrl.trim()) {
    return null;
  }

  const url = profileImageUrl.trim();

  /* ✅ Match ONLY the exact prefix or prefix followed by "/" */
  const prefix = CONFIG.PUBLIC_URL_PREFIX;
  const isExact = url === prefix;
  const isPrefixed = url.startsWith(prefix + "/");

  if (!isExact && !isPrefixed) {
    return null;
  }

  if (isExact) return null; // nothing to delete

  const relative = url.slice(prefix.length); // "/123/abc.webp"
  const absolute = path.join(CONFIG.UPLOAD_ROOT, relative.replace(/^\/+/, ""));

  const resolved = path.resolve(absolute);
  const root = path.resolve(CONFIG.UPLOAD_ROOT);

  /* Prevent path traversal just in case */
  if (!resolved.startsWith(root + path.sep)) {
    return null;
  }

  return resolved;
}

async function deletePreviousImage(previousUrl) {
  const absolutePath = resolveStoredFilePath(previousUrl);
  if (!absolutePath) return;
  await safeUnlink(absolutePath);
}

/* =========================================================
   AUTO-CLEANUP HELPERS
   ---------------------------------------------------------
   Attaches listeners to the response so that if the
   response status is NOT 2xx, the newly-written file is
   deleted.
========================================================= */

function attachAutoCleanup(req, res) {
  const uploads = [req.profileImage, req.profileLogo].filter(
    (uploaded) => uploaded?.absolutePath
  );
  if (uploads.length === 0) return;

  let cleaned = false;

  const cleanup = async () => {
    if (cleaned) return;
    cleaned = true;

    try {
      await Promise.all(uploads.map((uploaded) => safeUnlink(uploaded.absolutePath)));
    } catch {
      /* swallow — cleanup must never throw */
    }
  };

  /* On successful response — keep the file */
  res.on("finish", () => {
    if (res.statusCode >= 200 && res.statusCode < 300) {
      return; // keep the file
    }
    void cleanup();
  });

  /* On connection abort / destroy — delete the file */
  res.on("close", () => {
    if (res.writableEnded) return; // finish already handled it
    void cleanup();
  });
}

/* =========================================================
   MIDDLEWARE
   ---------------------------------------------------------
   Usage (Express):

     const { uploadSellerProfileImage } = require("./uploadSellerProfileImage");

     router.patch(
       "/profile",
       uploadSellerProfileImage,
       sellerProfileController.updateProfile
     );

   `req.profileImage` and `req.profileLogo` will each be:
     {
       url: "/uploads/seller/profile/<sellerId>/<file>.webp",
       absolutePath: "/abs/path/...",
       filename: "...",
       width, height, size,
       originalWidth, originalHeight, originalFormat
     }
   or `null` if that file field was not uploaded.
========================================================= */

async function uploadSellerProfileImage(req, res, next) {
  try {
    /* Run Multer */
    await runMulter(req, res);

    const profileFile = req.files?.[CONFIG.FIELD_NAME]?.[0] || null;
    const logoFile = req.files?.[CONFIG.LOGO_FIELD_NAME]?.[0] || null;

    /* No files — nothing to do */
    if (!profileFile && !logoFile) {
      req.profileImage = null;
      req.profileLogo = null;
      return next();
    }

    /* Resolve sellerId from JWT (must be set by auth middleware) */
    const rawSellerId =
      req.seller?.id ??
      req.seller?.sellerId ??
      req.user?.id ??
      req.user?.sellerId ??
      req.auth?.id ??
      req.auth?.sellerId ??
      null;

    const sellerId = normalizeSellerId(rawSellerId);

    const saveImage = async (file, fieldName) => {
      if (!file) return null;
      const processed = await processWithSharp(file.buffer);
      const stored = await saveBufferToDisk(sellerId, processed.buffer, fieldName);
      return {
        url: stored.relativeUrl,
        absolutePath: stored.absolutePath,
        filename: stored.filename,
        width: processed.width,
        height: processed.height,
        size: processed.size,
        originalWidth: processed.originalWidth,
        originalHeight: processed.originalHeight,
        originalFormat: processed.originalFormat,
      };
    };

    try {
      req.profileImage = await saveImage(profileFile, CONFIG.FIELD_NAME);
      req.profileLogo = await saveImage(logoFile, CONFIG.LOGO_FIELD_NAME);
    } catch (error) {
      await Promise.all(
        [req.profileImage, req.profileLogo]
          .filter((uploaded) => uploaded?.absolutePath)
          .map((uploaded) => safeUnlink(uploaded.absolutePath))
      );
      throw error;
    }

    /* Expose the URL through req.body for convenience */
    if (!req.body || typeof req.body !== "object") {
      req.body = {};
    }
    if (req.profileImage) req.body.profileImage = req.profileImage.url;
    if (req.profileLogo) req.body.logo = req.profileLogo.url;

    /* Attach auto-cleanup listeners */
    attachAutoCleanup(req, res);

    return next();
  } catch (error) {
    return next(error);
  }
}

/* =========================================================
   CLEANUP MIDDLEWARE (BACKWARDS-COMPAT SHIM)
   ---------------------------------------------------------
   This middleware is a no-op now. Cleanup is handled
   automatically by `attachAutoCleanup` inside
   `uploadSellerProfileImage`. Kept so existing routes that
   still reference it do not break.
========================================================= */

function cleanupUploadedProfileImage(_req, _res, next) {
  return next();
}

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
  /* Middleware */
  uploadSellerProfileImage,
  cleanupUploadedProfileImage,

  /* Direct helpers (used by controllers / services) */
  processWithSharp,
  saveBufferToDisk,
  deletePreviousImage,
  resolveStoredFilePath,
  safeUnlink,
  normalizeSellerId,

  /* Constants */
  CONFIG,
  createUploadError,
};