"use strict";

/* =========================================================
   SJR CROWNIA
   PRODUCT VARIANT IMAGE UPLOAD MIDDLEWARE

   FILE:
   src/middlewares/seller/product/uploadProductVariantImage.js

   PURPOSE
   ---------------------------------------------------------
   • Accept multipart/form-data uploads for product variants
   • Validate MIME type, extension, and magic bytes
   • Reject oversized files and too many files
   • Process images with Sharp:
       – Auto-rotate (EXIF)
       – Resize to max dimensions (no upscale)
       – Convert to WebP (configurable)
       – Strip metadata (privacy + size)
   • Store processed files in memory (buffer) for
     downstream upload (S3, Cloudinary, local disk, etc.)
   • Attach a normalized `req.processedFiles` array
   • Support both `image` (single) and `images` (multiple)
========================================================= */

const multer = require("multer");
const sharp = require("sharp");
const path = require("path");

/* =========================================================
   CONFIGURATION
========================================================= */

const CONFIG = Object.freeze({
  /* -------------------------------------------------------
     Size limits
  ------------------------------------------------------- */
  MAX_FILE_SIZE_BYTES: 5 * 1024 * 1024,       // 5 MB per file
  MAX_FILES: 10,                              // max files per request
  MAX_TOTAL_SIZE_BYTES: 25 * 1024 * 1024,     // 25 MB total

  /* -------------------------------------------------------
     Image processing
  ------------------------------------------------------- */
  MAX_WIDTH: 2000,
  MAX_HEIGHT: 2000,
  MIN_WIDTH: 50,
  MIN_HEIGHT: 50,

  OUTPUT_FORMAT: "webp",                      // "webp" | "jpeg" | "png"
  WEBP_QUALITY: 82,
  JPEG_QUALITY: 85,
  PNG_COMPRESSION_LEVEL: 9,

  /* -------------------------------------------------------
     Allowed MIME types
  ------------------------------------------------------- */
  ALLOWED_MIME_TYPES: Object.freeze([
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
  ]),

  ALLOWED_EXTENSIONS: Object.freeze([
    ".jpg",
    ".jpeg",
    ".png",
    ".webp",
  ]),

  /* -------------------------------------------------------
     Allowed magic bytes (file signatures)
  ------------------------------------------------------- */
  MAGIC_BYTES: Object.freeze({
    jpeg: [0xff, 0xd8, 0xff],
    png: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    webp: {
      riff: [0x52, 0x49, 0x46, 0x46],         // "RIFF"
      webp: [0x57, 0x45, 0x42, 0x50],         // "WEBP" at offset 8
    },
  }),
});

/* =========================================================
   ERROR HELPER
========================================================= */

const createUploadError = (message, code = "VARIANT_IMAGE_ERROR", field = "image") => {
  const error = new Error(message);
  error.name = "ValidationError";
  error.statusCode = 400;
  error.status = 400;
  error.code = code;
  error.field = field;
  return error;
};

/* =========================================================
   MULTER STORAGE — memory only
========================================================= */

const storage = multer.memoryStorage();

/* =========================================================
   FILE FILTER
========================================================= */

const fileFilter = (req, file, cb) => {
  /* -------------------------------------------------------
     MIME type check
  ------------------------------------------------------- */
  if (!CONFIG.ALLOWED_MIME_TYPES.includes(file.mimetype)) {
    return cb(
      createUploadError(
        `Unsupported file type '${file.mimetype}'. Allowed: ${CONFIG.ALLOWED_MIME_TYPES.join(", ")}.`,
        "VARIANT_IMAGE_MIME_TYPE",
        file.fieldname
      )
    );
  }

  /* -------------------------------------------------------
     Extension check
  ------------------------------------------------------- */
  const ext = path.extname(file.originalname || "").toLowerCase();

  if (!CONFIG.ALLOWED_EXTENSIONS.includes(ext)) {
    return cb(
      createUploadError(
        `Unsupported file extension '${ext}'. Allowed: ${CONFIG.ALLOWED_EXTENSIONS.join(", ")}.`,
        "VARIANT_IMAGE_EXTENSION",
        file.fieldname
      )
    );
  }

  return cb(null, true);
};

/* =========================================================
   MULTER INSTANCE
========================================================= */

const multerInstance = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: CONFIG.MAX_FILE_SIZE_BYTES,
    files: CONFIG.MAX_FILES,
    fields: 100,
    fieldSize: 1024 * 1024,     // 1 MB per text field
  },
});

/* =========================================================
   MAGIC BYTE VALIDATION
========================================================= */

const matchesPrefix = (buffer, prefix, offset = 0) => {
  if (!Buffer.isBuffer(buffer) || buffer.length < offset + prefix.length) {
    return false;
  }

  for (let i = 0; i < prefix.length; i += 1) {
    if (buffer[offset + i] !== prefix[i]) return false;
  }

  return true;
};

const detectImageType = (buffer) => {
  if (!Buffer.isBuffer(buffer)) return null;

  /* JPEG */
  if (matchesPrefix(buffer, CONFIG.MAGIC_BYTES.jpeg)) {
    return "jpeg";
  }

  /* PNG */
  if (matchesPrefix(buffer, CONFIG.MAGIC_BYTES.png)) {
    return "png";
  }

  /* WebP */
  if (
    matchesPrefix(buffer, CONFIG.MAGIC_BYTES.webp.riff) &&
    matchesPrefix(buffer, CONFIG.MAGIC_BYTES.webp.webp, 8)
  ) {
    return "webp";
  }

  return null;
};

const validateMagicBytes = (file) => {
  const detected = detectImageType(file.buffer);

  if (!detected) {
    throw createUploadError(
      `File '${file.originalname}' is not a valid image (magic bytes check failed).`,
      "VARIANT_IMAGE_MAGIC_BYTES",
      file.fieldname
    );
  }

  return detected;
};

/* =========================================================
   SHARP PROCESSING
========================================================= */

const buildSharpPipeline = (buffer) => {
  let pipeline = sharp(buffer, {
    failOn: "error",               // reject corrupt images
    limitInputPixels: 268402689,   // ~16384 * 16384
    animated: false,
  }).rotate();                     // auto-rotate using EXIF

  return pipeline;
};

const processImage = async (file) => {
  /* -------------------------------------------------------
     Magic byte validation
  ------------------------------------------------------- */
  const detectedType = validateMagicBytes(file);

  /* -------------------------------------------------------
     Sharp pipeline
  ------------------------------------------------------- */
  let pipeline = buildSharpPipeline(file.buffer);

  /* -------------------------------------------------------
     Read metadata
  ------------------------------------------------------- */
  let metadata;
  try {
    metadata = await pipeline.metadata();
  } catch (err) {
    throw createUploadError(
      `Unable to read image '${file.originalname}': ${err.message}`,
      "VARIANT_IMAGE_UNREADABLE",
      file.fieldname
    );
  }

  if (!metadata || !metadata.width || !metadata.height) {
    throw createUploadError(
      `Image '${file.originalname}' has invalid dimensions.`,
      "VARIANT_IMAGE_DIMENSIONS",
      file.fieldname
    );
  }

  /* -------------------------------------------------------
     Minimum dimension check
  ------------------------------------------------------- */
  if (
    metadata.width < CONFIG.MIN_WIDTH ||
    metadata.height < CONFIG.MIN_HEIGHT
  ) {
    throw createUploadError(
      `Image '${file.originalname}' is too small (${metadata.width}x${metadata.height}). Minimum: ${CONFIG.MIN_WIDTH}x${CONFIG.MIN_HEIGHT}.`,
      "VARIANT_IMAGE_TOO_SMALL",
      file.fieldname
    );
  }

  /* -------------------------------------------------------
     Resize (no upscale)
  ------------------------------------------------------- */
  pipeline = pipeline.resize({
    width: CONFIG.MAX_WIDTH,
    height: CONFIG.MAX_HEIGHT,
    fit: "inside",
    withoutEnlargement: true,
  });

  /* -------------------------------------------------------
     Format-specific output
  ------------------------------------------------------- */
  switch (CONFIG.OUTPUT_FORMAT) {
    case "jpeg":
    case "jpg":
      pipeline = pipeline.jpeg({
        quality: CONFIG.JPEG_QUALITY,
        progressive: true,
        mozjpeg: true,
      });
      break;

    case "png":
      pipeline = pipeline.png({
        compressionLevel: CONFIG.PNG_COMPRESSION_LEVEL,
        adaptiveFiltering: true,
      });
      break;

    case "webp":
    default:
      pipeline = pipeline.webp({
        quality: CONFIG.WEBP_QUALITY,
        effort: 4,
      });
      break;
  }

  /* -------------------------------------------------------
     Strip metadata (privacy + smaller size)
  ------------------------------------------------------- */
  pipeline = pipeline.withMetadata({
    orientation: undefined,        // drops EXIF orientation after rotate()
  });

  /* -------------------------------------------------------
     Run pipeline
  ------------------------------------------------------- */
  let output;
  try {
    output = await pipeline.toBuffer({ resolveWithObject: true });
  } catch (err) {
    throw createUploadError(
      `Failed to process image '${file.originalname}': ${err.message}`,
      "VARIANT_IMAGE_PROCESSING_FAILED",
      file.fieldname
    );
  }

  return {
    field: file.fieldname,
    originalName: file.originalname,
    originalMimeType: file.mimetype,
    detectedType,
    outputFormat: CONFIG.OUTPUT_FORMAT,
    mimeType:
      CONFIG.OUTPUT_FORMAT === "jpeg" || CONFIG.OUTPUT_FORMAT === "jpg"
        ? "image/jpeg"
        : `image/${CONFIG.OUTPUT_FORMAT}`,
    extension: `.${CONFIG.OUTPUT_FORMAT === "jpeg" ? "jpg" : CONFIG.OUTPUT_FORMAT}`,
    size: output.data.length,
    width: output.info.width,
    height: output.info.height,
    buffer: output.data,
  };
};

/* =========================================================
   POST-PROCESSING MIDDLEWARE
   ---------------------------------------------------------
   Runs after multer. Processes each uploaded file via Sharp
   and attaches a normalized `req.processedFiles` array.
========================================================= */

const processUploadedImages = async (req, res, next) => {
  try {
    /* -----------------------------------------------------
       Normalize `req.files`
    ----------------------------------------------------- */
    const files = Array.isArray(req.files)
      ? req.files
      : req.files && typeof req.files === "object"
        ? Object.values(req.files).flat()
        : [];

    if (files.length === 0) {
      req.processedFiles = [];
      return next();
    }

    /* -----------------------------------------------------
       Total size check (belt-and-braces; multer already
       caps per-file size, but total matters for memory).
    ----------------------------------------------------- */
    const totalSize = files.reduce(
      (sum, f) => sum + (f.size || 0),
      0
    );

    if (totalSize > CONFIG.MAX_TOTAL_SIZE_BYTES) {
      return next(
        createUploadError(
          `Total upload size (${totalSize} bytes) exceeds limit of ${CONFIG.MAX_TOTAL_SIZE_BYTES} bytes.`,
          "VARIANT_IMAGE_TOTAL_SIZE"
        )
      );
    }

    /* -----------------------------------------------------
       Process in parallel
    ----------------------------------------------------- */
    const processedFiles = await Promise.all(files.map(processImage));

    req.processedFiles = processedFiles;

    /* Convenience accessors */
    const byField = {};
    for (const f of processedFiles) {
      if (!byField[f.field]) byField[f.field] = [];
      byField[f.field].push(f);
    }
    req.processedFilesByField = byField;

    return next();
  } catch (err) {
    return next(err);
  }
};

/* =========================================================
   MULTER ERROR HANDLER
   ---------------------------------------------------------
   Wraps Multer's errors into uniform ValidationError shape.
========================================================= */

const handleMulterError = (err, req, res, next) => {
  if (!err) return next();

  if (err instanceof multer.MulterError) {
    switch (err.code) {
      case "LIMIT_FILE_SIZE":
        return next(
          createUploadError(
            `File too large. Maximum size is ${CONFIG.MAX_FILE_SIZE_BYTES} bytes.`,
            "VARIANT_IMAGE_TOO_LARGE",
            err.field
          )
        );

      case "LIMIT_FILE_COUNT":
        return next(
          createUploadError(
            `Too many files. Maximum is ${CONFIG.MAX_FILES}.`,
            "VARIANT_IMAGE_TOO_MANY_FILES"
          )
        );

      case "LIMIT_UNEXPECTED_FILE":
        return next(
          createUploadError(
            `Unexpected file field '${err.field}'.`,
            "VARIANT_IMAGE_UNEXPECTED_FIELD",
            err.field
          )
        );

      case "LIMIT_FIELD_COUNT":
        return next(
          createUploadError(
            "Too many non-file fields in the request.",
            "VARIANT_IMAGE_TOO_MANY_FIELDS"
          )
        );

      case "LIMIT_FIELD_KEY":
        return next(
          createUploadError(
            "Field name is too long.",
            "VARIANT_IMAGE_FIELD_KEY_TOO_LONG"
          )
        );

      case "LIMIT_FIELD_VALUE":
        return next(
          createUploadError(
            "Field value is too large.",
            "VARIANT_IMAGE_FIELD_VALUE_TOO_LARGE"
          )
        );

      case "LIMIT_PART_COUNT":
        return next(
          createUploadError(
            "Too many parts in the multipart request.",
            "VARIANT_IMAGE_TOO_MANY_PARTS"
          )
        );

      default:
        return next(
          createUploadError(
            `Upload error: ${err.message}`,
            "VARIANT_IMAGE_UPLOAD_ERROR"
          )
        );
    }
  }

  return next(err);
};

/* =========================================================
   EXPORTED MIDDLEWARES
   ---------------------------------------------------------
   • uploadVariantImage      — single file (field name: image)
   • uploadVariantImages     — multiple files (field name: images)
   • uploadVariantMixed      — mixed fields (fields config)
   • processUploadedImages   — Sharp post-processing
   • handleMulterError       — error translator
========================================================= */

const uploadVariantImage = multerInstance.single("image");

const uploadVariantImages = multerInstance.array("images", CONFIG.MAX_FILES);

const uploadVariantMixed = multerInstance.fields([
  { name: "image", maxCount: 1 },
  { name: "images", maxCount: CONFIG.MAX_FILES },
  { name: "gallery", maxCount: CONFIG.MAX_FILES },
]);

/* =========================================================
   PACKAGED PIPELINE
   ---------------------------------------------------------
   Convenience array to drop directly into a route.
========================================================= */

const uploadPipeline = [
  uploadVariantMixed,
  handleMulterError,
  processUploadedImages,
];

/* =========================================================
   CONFIG EXPORT (for tests / introspection)
========================================================= */

const UPLOAD_CONFIG = CONFIG;

/* =========================================================
   EXPORTS
========================================================= */

module.exports = {
  /* Single-file upload */
  uploadVariantImage,

  /* Multiple-file upload */
  uploadVariantImages,

  /* Mixed fields */
  uploadVariantMixed,

  /* Post-processing */
  processUploadedImages,

  /* Error handling */
  handleMulterError,

  /* Composed pipeline */
  uploadPipeline,

  /* Raw multer instance (for advanced use) */
  multerInstance,

  /* Helpers */
  detectImageType,
  validateMagicBytes,
  processImage,

  /* Config */
  UPLOAD_CONFIG,
};