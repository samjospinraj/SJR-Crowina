"use strict";

/* =========================================================
   SJR CROWNIA
   PRODUCT VIDEO UPLOAD + AUTOMATIC THUMBNAIL MIDDLEWARE

   FILE:
   src/middleware/seller/product/uploadProductVideo.js

   DUPLICATE POLICY
   ---------------------------------------------------------
   • Same video WITHIN the same request  → rejected here.
   • Same video on the SAME product       → rejected by the
                                            controller / DB.
   • Same video on a DIFFERENT product    → ALLOWED. The
                                            same physical
                                            file is reused
                                            via the manifest
                                            (refCount++).

   The middleware NEVER rejects cross-request duplicates.
   It persists the file (or reuses the existing one for the
   same hash) and attaches { video, thumbnail, metadata }
   to req.productVideo(s).
========================================================= */

const multer = require("multer");
const sharp = require("sharp");
const ffmpeg = require("fluent-ffmpeg");
const ffmpegPath = require("ffmpeg-static");
const ffprobeStatic = require("ffprobe-static");

const path = require("path");
const fs = require("fs");
const fsp = fs.promises;
const os = require("os");

/* =========================================================
   STORAGE LAYER
========================================================= */

const {
  saveBuffer: saveBufferToStorage,
  hashBuffer,
} = require("../../../services/seller/product/mediaStorage");

/* =========================================================
   FFmpeg CONFIGURATION
========================================================= */

if (!ffmpegPath) {
  throw new Error("FFmpeg binary was not found. Install ffmpeg-static.");
}

if (!ffprobeStatic || !ffprobeStatic.path) {
  throw new Error("FFprobe binary was not found. Install ffprobe-static.");
}

ffmpeg.setFfmpegPath(ffmpegPath);
ffmpeg.setFfprobePath(ffprobeStatic.path);

/* =========================================================
   CONFIGURATION
========================================================= */

const VIDEO_FIELD_NAME = "video";
const VIDEOS_FIELD_NAME = "videos";

const MIN_FILES_PER_REQUEST = 1;
const MAX_FILES_PER_REQUEST = 5;

/* =========================================================
   STORAGE FOLDERS
========================================================= */

const VIDEO_STORAGE_FOLDER = "sjr-crownia/products/videos";
const THUMBNAIL_STORAGE_FOLDER = "sjr-crownia/products/thumbnails";

/* =========================================================
   FILE SIZE LIMITS
========================================================= */

const MIN_FILE_SIZE = 1 * 1024;
const MAX_FILE_SIZE = 500 * 1024 * 1024; // 500 MB

/* =========================================================
   FILENAME / MIME / EXTENSION LIMITS
========================================================= */

const MIN_FILENAME_LENGTH = 1;
const MAX_FILENAME_LENGTH = 255;

const MIN_MIME_TYPE_LENGTH = 1;
const MAX_MIME_TYPE_LENGTH = 100;

const MIN_EXTENSION_LENGTH = 4;
const MAX_EXTENSION_LENGTH = 5;

/* =========================================================
   VIDEO DURATION LIMITS
========================================================= */

const MIN_VIDEO_DURATION = 0.1;
const MAX_VIDEO_DURATION = 30 * 60; // 30 minutes

/* =========================================================
   VIDEO DIMENSION LIMITS
========================================================= */

const MIN_VIDEO_WIDTH = 120;
const MIN_VIDEO_HEIGHT = 120;

const MAX_VIDEO_WIDTH = 7680;
const MAX_VIDEO_HEIGHT = 4320;

const MAX_VIDEO_PIXELS = 40_000_000;

/* =========================================================
   ASPECT RATIO LIMITS
========================================================= */

const MIN_VIDEO_ASPECT_RATIO = 0.05;
const MAX_VIDEO_ASPECT_RATIO = 20;

/* =========================================================
   FRAME RATE LIMITS
========================================================= */

const MIN_FRAME_RATE = 1;
const MAX_FRAME_RATE = 120;

/* =========================================================
   THUMBNAIL LIMITS
========================================================= */

const THUMBNAIL_WIDTH = 1280;
const THUMBNAIL_HEIGHT = 720;

const THUMBNAIL_MIN_WIDTH = 120;
const THUMBNAIL_MIN_HEIGHT = 120;

const THUMBNAIL_MAX_PIXELS = THUMBNAIL_WIDTH * THUMBNAIL_HEIGHT;

const MAX_THUMBNAIL_FILE_SIZE = 5 * 1024 * 1024;

const MIN_THUMBNAIL_ASPECT_RATIO = 0.05;
const MAX_THUMBNAIL_ASPECT_RATIO = 20;

/* =========================================================
   THUMBNAIL OUTPUT
========================================================= */

const THUMBNAIL_QUALITY = 82;
const THUMBNAIL_EFFORT = 4;

const THUMBNAIL_FORMAT = "webp";
const THUMBNAIL_MIME = "image/webp";
const THUMBNAIL_EXTENSION = ".webp";

/* =========================================================
   PROCESSING TIMEOUT
========================================================= */

const FFPROBE_TIMEOUT_MS = 60 * 1000;
const FFMPEG_TIMEOUT_SECONDS = 180;

/* =========================================================
   MULTIPART LIMITS
========================================================= */

const MAX_MULTIPART_FIELDS = 20;
const MAX_FIELD_NAME_LENGTH = 100;
const MAX_FIELD_SIZE = 1 * 1024 * 1024;
const MAX_MULTIPART_PARTS = 21;

/* =========================================================
   TEMP DIRECTORY
========================================================= */

const TEMP_ROOT = path.join(os.tmpdir(), "sjr-crownia-product-video");

/* =========================================================
   ALLOWED EXTENSIONS / MIME TYPES
========================================================= */

const ALLOWED_EXTENSIONS = Object.freeze([".mp4", ".webm", ".mov"]);
const ALLOWED_EXTENSION_SET = new Set(ALLOWED_EXTENSIONS);

const ALLOWED_MIME_TYPES = Object.freeze([
  "video/mp4",
  "video/webm",
  "video/quicktime",
]);
const ALLOWED_MIME_TYPE_SET = new Set(ALLOWED_MIME_TYPES);

const MIME_TO_FORMAT = Object.freeze({
  "video/mp4": "MP4",
  "video/webm": "WEBM",
  "video/quicktime": "MOV",
});

const EXTENSION_TO_FORMAT = Object.freeze({
  ".mp4": "MP4",
  ".webm": "WEBM",
  ".mov": "MOV",
});

/* =========================================================
   ALLOWED VIDEO CODECS
========================================================= */

const ALLOWED_VIDEO_CODECS = Object.freeze([
  "h264",
  "hevc",
  "vp8",
  "vp9",
  "av1",
  "mpeg4",
  "prores",
  "dnxhd",
  "theora",
]);

const ALLOWED_VIDEO_CODEC_SET = new Set(ALLOWED_VIDEO_CODECS);

const CODEC_ALLOWED_FORMATS = Object.freeze({
  h264: new Set(["MP4", "MOV"]),
  hevc: new Set(["MP4", "MOV"]),
  av1: new Set(["MP4", "WEBM"]),
  mpeg4: new Set(["MP4", "MOV"]),
  prores: new Set(["MOV"]),
  dnxhd: new Set(["MOV"]),
  vp8: new Set(["WEBM"]),
  vp9: new Set(["WEBM"]),
  theora: new Set(["WEBM"]),
});

/* =========================================================
   ERROR FACTORY
========================================================= */

const createUploadError = (
  message,
  statusCode = 400,
  code = "PRODUCT_VIDEO_UPLOAD_ERROR"
) => {
  const error = new Error(String(message || "Product video upload failed."));

  const normalizedStatusCode =
    Number.isInteger(statusCode) && statusCode >= 400 && statusCode <= 599
      ? statusCode
      : 400;

  error.name = "ProductVideoUploadError";
  error.statusCode = normalizedStatusCode;
  error.status = normalizedStatusCode;
  error.code = String(code || "PRODUCT_VIDEO_UPLOAD_ERROR");
  error.isProductVideoError = true;

  return error;
};

const isUploadError = (error) =>
  Boolean(error && error.isProductVideoError === true);

const isDuplicateError = (error) =>
  Boolean(
    error &&
      error.isProductVideoError === true &&
      error.code === "DUPLICATE_MEDIA_CONTENT"
  );

/* =========================================================
   SAFE STRING
========================================================= */

const normalizeString = (value) =>
  typeof value === "string" ? value.trim() : "";

/* =========================================================
   FRAME RATE PARSER
========================================================= */

const parseFrameRate = (value) => {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (typeof value !== "string") return 0;

  const normalized = value.trim();
  if (!normalized) return 0;

  if (normalized.includes("/")) {
    const parts = normalized.split("/");
    if (parts.length !== 2) return 0;

    const numerator = Number(parts[0]);
    const denominator = Number(parts[1]);

    if (
      !Number.isFinite(numerator) ||
      !Number.isFinite(denominator) ||
      denominator <= 0
    ) {
      return 0;
    }

    return numerator / denominator;
  }

  const numericValue = Number(normalized);
  return Number.isFinite(numericValue) ? numericValue : 0;
};

/* =========================================================
   NORMALIZE PROBE FORMATS
========================================================= */

const normalizeProbeFormats = (formatName) => {
  const value = normalizeString(formatName).toLowerCase();
  const formats = new Set();

  if (!value) return formats;

  if (value.includes("webm") || value.includes("matroska")) formats.add("WEBM");

  if (
    value.includes("mp4") ||
    value.includes("m4a") ||
    value.includes("3gp") ||
    value.includes("3g2") ||
    value.includes("mj2")
  ) {
    formats.add("MP4");
  }

  if (value.includes("mov") || value.includes("quicktime")) formats.add("MOV");

  return formats;
};

/* =========================================================
   FILENAME VALIDATION
========================================================= */

const validateVideoFilename = (originalName) => {
  let value = normalizeString(originalName);

  if (!value) {
    throw createUploadError(
      "Product video filename is required.",
      400,
      "VIDEO_FILENAME_REQUIRED"
    );
  }

  value = value.replace(/[\u0000-\u001F\u007F]/g, "").trim();

  if (!value) {
    throw createUploadError(
      "Product video filename is invalid.",
      400,
      "INVALID_VIDEO_FILENAME"
    );
  }

  if (value.length < MIN_FILENAME_LENGTH) {
    throw createUploadError(
      "Product video filename is required.",
      400,
      "VIDEO_FILENAME_REQUIRED"
    );
  }

  if (value.length > MAX_FILENAME_LENGTH) {
    throw createUploadError(
      `Product video filename cannot exceed ${MAX_FILENAME_LENGTH} characters.`,
      400,
      "VIDEO_FILENAME_TOO_LONG"
    );
  }

  if (value.includes("/") || value.includes("\\")) {
    throw createUploadError(
      "Product video filename must not contain path separators.",
      400,
      "INVALID_VIDEO_FILENAME"
    );
  }

  if (value === "." || value === "..") {
    throw createUploadError(
      "Invalid product video filename.",
      400,
      "INVALID_VIDEO_FILENAME"
    );
  }

  return value;
};

/* =========================================================
   EXTENSION VALIDATION
========================================================= */

const validateVideoExtension = (originalName) => {
  const filename = validateVideoFilename(originalName);
  const extension = path.extname(filename).toLowerCase();

  if (!extension) {
    throw createUploadError(
      "Product video file extension is required.",
      400,
      "VIDEO_EXTENSION_REQUIRED"
    );
  }

  if (extension.length < MIN_EXTENSION_LENGTH) {
    throw createUploadError(
      "Product video file extension is invalid.",
      400,
      "INVALID_VIDEO_EXTENSION"
    );
  }

  if (extension.length > MAX_EXTENSION_LENGTH) {
    throw createUploadError(
      `Product video file extension cannot exceed ${MAX_EXTENSION_LENGTH} characters.`,
      400,
      "VIDEO_EXTENSION_TOO_LONG"
    );
  }

  if (!ALLOWED_EXTENSION_SET.has(extension)) {
    throw createUploadError(
      "Only MP4, WEBM and MOV product videos are allowed.",
      400,
      "INVALID_VIDEO_EXTENSION"
    );
  }

  return extension;
};

/* =========================================================
   MIME VALIDATION
========================================================= */

const validateVideoMimeType = (mimeType) => {
  const value = normalizeString(mimeType).toLowerCase();

  if (!value) {
    throw createUploadError(
      "Product video MIME type is required.",
      400,
      "VIDEO_MIME_TYPE_REQUIRED"
    );
  }

  if (value.length > MAX_MIME_TYPE_LENGTH) {
    throw createUploadError(
      `Product video MIME type cannot exceed ${MAX_MIME_TYPE_LENGTH} characters.`,
      400,
      "VIDEO_MIME_TYPE_TOO_LONG"
    );
  }

  if (!ALLOWED_MIME_TYPE_SET.has(value)) {
    throw createUploadError(
      "Only video/mp4, video/webm and video/quicktime product videos are allowed.",
      400,
      "INVALID_VIDEO_MIME_TYPE"
    );
  }

  return value;
};

/* =========================================================
   MIME + EXTENSION VALIDATION
========================================================= */

const validateVideoMimeAndExtension = (originalName, mimeType) => {
  const extension = validateVideoExtension(originalName);
  const normalizedMime = validateVideoMimeType(mimeType);

  const extensionFormat = EXTENSION_TO_FORMAT[extension];
  const mimeFormat = MIME_TO_FORMAT[normalizedMime];

  if (!extensionFormat || !mimeFormat) {
    throw createUploadError(
      "Unsupported product video format.",
      400,
      "UNSUPPORTED_VIDEO_FORMAT"
    );
  }

  if (extensionFormat !== mimeFormat) {
    throw createUploadError(
      "Product video extension does not match its MIME type.",
      400,
      "VIDEO_EXTENSION_MIME_MISMATCH"
    );
  }

  return { extension, mimeType: normalizedMime, format: extensionFormat };
};

/* =========================================================
   FILE SIZE VALIDATION
========================================================= */

const validateVideoFileSize = (file) => {
  if (!file) {
    throw createUploadError(
      "Product video is required.",
      400,
      "PRODUCT_VIDEO_REQUIRED"
    );
  }

  if (file.truncated === true) {
    throw createUploadError(
      `Product video cannot exceed ${MAX_FILE_SIZE / (1024 * 1024)} MB.`,
      413,
      "VIDEO_FILE_TOO_LARGE"
    );
  }

  if (!Buffer.isBuffer(file.buffer)) {
    throw createUploadError(
      "Product video data is invalid.",
      400,
      "INVALID_VIDEO_BUFFER"
    );
  }

  const actualSize = file.buffer.length;

  if (!Number.isSafeInteger(actualSize) || actualSize <= 0) {
    throw createUploadError(
      "Product video file size is invalid.",
      400,
      "INVALID_VIDEO_FILE_SIZE"
    );
  }

  if (actualSize < MIN_FILE_SIZE) {
    throw createUploadError(
      `Product video must be at least ${MIN_FILE_SIZE} bytes.`,
      400,
      "VIDEO_FILE_TOO_SMALL"
    );
  }

  if (actualSize > MAX_FILE_SIZE) {
    throw createUploadError(
      `Product video cannot exceed ${MAX_FILE_SIZE / (1024 * 1024)} MB.`,
      413,
      "VIDEO_FILE_TOO_LARGE"
    );
  }

  return actualSize;
};

/* =========================================================
   BINARY SIGNATURE HELPERS
========================================================= */

const isIsoBaseMediaVideo = (buffer) => {
  if (!Buffer.isBuffer(buffer)) return false;
  if (buffer.length < 20) return false;

  if (buffer.toString("ascii", 4, 8) !== "ftyp") return false;

  const boxSize = buffer.readUInt32BE(0);
  if (boxSize !== 0 && boxSize < 20) return false;

  const majorBrand = buffer.toString("ascii", 8, 12);

  const allowedBrands = new Set([
    "isom",
    "iso2",
    "iso3",
    "iso4",
    "iso5",
    "iso6",
    "mp41",
    "mp42",
    "avc1",
    "hev1",
    "hvc1",
    "M4V ",
    "M4A ",
    "qt  ",
  ]);

  if (allowedBrands.has(majorBrand)) return true;

  const searchEnd = Math.min(buffer.length, boxSize > 0 ? boxSize : 256);

  for (let offset = 16; offset + 4 <= searchEnd; offset += 4) {
    if (allowedBrands.has(buffer.toString("ascii", offset, offset + 4))) {
      return true;
    }
  }

  return false;
};

const isWebm = (buffer) => {
  if (!Buffer.isBuffer(buffer)) return false;
  if (buffer.length < 4) return false;

  if (
    buffer[0] !== 0x1a ||
    buffer[1] !== 0x45 ||
    buffer[2] !== 0xdf ||
    buffer[3] !== 0xa3
  ) {
    return false;
  }

  const scanLimit = Math.min(buffer.length, 8192);
  return buffer.toString("ascii", 0, scanLimit).includes("webm");
};

const validateVideoContent = (buffer, extension, mimeType) => {
  const normalizedExtension = normalizeString(extension).toLowerCase();
  const normalizedMimeType = normalizeString(mimeType).toLowerCase();

  if (normalizedExtension === ".mp4" && normalizedMimeType === "video/mp4") {
    if (!isIsoBaseMediaVideo(buffer)) {
      throw createUploadError(
        "The uploaded MP4 file does not contain a valid MP4 container signature.",
        400,
        "INVALID_MP4_VIDEO"
      );
    }
    return "MP4";
  }

  if (
    normalizedExtension === ".mov" &&
    normalizedMimeType === "video/quicktime"
  ) {
    if (!isIsoBaseMediaVideo(buffer)) {
      throw createUploadError(
        "The uploaded MOV file does not contain a valid QuickTime container signature.",
        400,
        "INVALID_MOV_VIDEO"
      );
    }
    return "MOV";
  }

  if (
    normalizedExtension === ".webm" &&
    normalizedMimeType === "video/webm"
  ) {
    if (!isWebm(buffer)) {
      throw createUploadError(
        "The uploaded WEBM file does not contain a valid WebM container signature.",
        400,
        "INVALID_WEBM_VIDEO"
      );
    }
    return "WEBM";
  }

  throw createUploadError(
    "Unsupported product video format.",
    400,
    "UNSUPPORTED_VIDEO_FORMAT"
  );
};

/* =========================================================
   COMPLETE BASIC VALIDATION
========================================================= */

const validateProductVideo = (file) => {
  if (!file) {
    throw createUploadError(
      "Product video is required.",
      400,
      "PRODUCT_VIDEO_REQUIRED"
    );
  }

  const size = validateVideoFileSize(file);
  const originalName = validateVideoFilename(file.originalname);

  const { extension, mimeType, format } = validateVideoMimeAndExtension(
    originalName,
    file.mimetype
  );

  const contentFormat = validateVideoContent(file.buffer, extension, mimeType);

  if (contentFormat !== format) {
    throw createUploadError(
      "Product video container format validation failed.",
      400,
      "VIDEO_FORMAT_MISMATCH"
    );
  }

  return { format, extension, mimeType, size, originalName };
};

/* =========================================================
   MULTER
========================================================= */

const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  try {
    if (!file) {
      return cb(
        createUploadError(
          "Product video is required.",
          400,
          "PRODUCT_VIDEO_REQUIRED"
        ),
        false
      );
    }

    validateVideoFilename(file.originalname);
    validateVideoMimeAndExtension(file.originalname, file.mimetype);

    return cb(null, true);
  } catch (error) {
    return cb(
      isUploadError(error)
        ? error
        : createUploadError(
            error?.message || "Invalid product video.",
            400,
            "INVALID_PRODUCT_VIDEO"
          ),
      false
    );
  }
};

const upload = multer({
  storage,
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: MAX_FILES_PER_REQUEST,
    fields: MAX_MULTIPART_FIELDS,
    fieldNameSize: MAX_FIELD_NAME_LENGTH,
    fieldSize: MAX_FIELD_SIZE,
    parts: MAX_MULTIPART_PARTS,
  },
  fileFilter,
});

/* =========================================================
   TEMP DIRECTORY HELPERS
========================================================= */

const createTempDirectory = async () => {
  try {
    await fsp.mkdir(TEMP_ROOT, { recursive: true });
    return await fsp.mkdtemp(path.join(TEMP_ROOT, "video-"));
  } catch {
    throw createUploadError(
      "Unable to create temporary video processing directory.",
      500,
      "TEMP_DIRECTORY_CREATE_FAILED"
    );
  }
};

const createTempFilePath = (directory, filename) => {
  if (typeof directory !== "string" || !directory.trim()) {
    throw createUploadError(
      "Invalid temporary directory.",
      500,
      "INVALID_TEMP_DIRECTORY"
    );
  }

  const safeFilename = path.basename(String(filename || ""));

  if (!safeFilename || safeFilename === "." || safeFilename === "..") {
    throw createUploadError(
      "Invalid temporary filename.",
      500,
      "INVALID_TEMP_FILENAME"
    );
  }

  const resolvedDirectory = path.resolve(directory);
  const resolvedFile = path.resolve(directory, safeFilename);

  if (!resolvedFile.startsWith(`${resolvedDirectory}${path.sep}`)) {
    throw createUploadError(
      "Invalid temporary file path.",
      500,
      "INVALID_TEMP_FILE_PATH"
    );
  }

  return resolvedFile;
};

const removeDirectory = async (directory) => {
  if (!directory) return;
  try {
    await fsp.rm(directory, { recursive: true, force: true });
  } catch {
    /* Ignore cleanup failures. */
  }
};

const writeTemporaryVideo = async (directory, file) => {
  const extension = file.extension;

  if (!ALLOWED_EXTENSION_SET.has(extension)) {
    throw createUploadError(
      "Invalid temporary video extension.",
      500,
      "INVALID_TEMP_VIDEO_EXTENSION"
    );
  }

  const videoPath = createTempFilePath(directory, `source${extension}`);

  try {
    await fsp.writeFile(videoPath, file.buffer, {
      flag: "wx",
      mode: 0o600,
    });
  } catch {
    throw createUploadError(
      "Unable to write temporary product video.",
      500,
      "TEMP_VIDEO_WRITE_FAILED"
    );
  }

  return videoPath;
};

/* =========================================================
   FFPROBE
========================================================= */

const probeVideo = (videoPath) =>
  new Promise((resolve, reject) => {
    let completed = false;
    let probeProcess = null;

    const cleanup = () => {
      if (probeProcess && typeof probeProcess.kill === "function") {
        try {
          probeProcess.kill("SIGKILL");
        } catch {
          /* Ignore */
        }
      }
    };

    const finish = (fn) => {
      if (completed) return;
      completed = true;
      clearTimeout(timeout);
      fn();
    };

    const timeout = setTimeout(() => {
      finish(() => {
        cleanup();
        reject(
          createUploadError(
            "Product video inspection timed out.",
            408,
            "VIDEO_PROBE_TIMEOUT"
          )
        );
      });
    }, FFPROBE_TIMEOUT_MS);

    try {
      probeProcess = ffmpeg.ffprobe(videoPath, (error, metadata) => {
        if (completed) return;

        if (error) {
          return finish(() =>
            reject(
              createUploadError(
                "Unable to inspect the uploaded product video.",
                400,
                "VIDEO_PROBE_FAILED"
              )
            )
          );
        }

        if (
          !metadata ||
          !Array.isArray(metadata.streams) ||
          !metadata.format
        ) {
          return finish(() =>
            reject(
              createUploadError(
                "FFprobe returned invalid product video metadata.",
                400,
                "INVALID_VIDEO_METADATA"
              )
            )
          );
        }

        return finish(() => resolve(metadata));
      });
    } catch {
      finish(() =>
        reject(
          createUploadError(
            "Unable to inspect the uploaded product video.",
            400,
            "VIDEO_PROBE_FAILED"
          )
        )
      );
    }
  });

/* =========================================================
   VIDEO STREAM HELPERS
========================================================= */

const getVideoStreams = (metadata) => {
  if (!metadata || !Array.isArray(metadata.streams)) return [];
  return metadata.streams.filter(
    (stream) => stream && stream.codec_type === "video"
  );
};

/* =========================================================
   CODEC VALIDATION
========================================================= */

const validateVideoCodec = (codec, normalizedFormat) => {
  const normalizedCodec = normalizeString(codec).toLowerCase();

  if (!normalizedCodec) {
    throw createUploadError(
      "Product video codec information is missing.",
      400,
      "VIDEO_CODEC_MISSING"
    );
  }

  if (!ALLOWED_VIDEO_CODEC_SET.has(normalizedCodec)) {
    throw createUploadError(
      `Product video codec "${normalizedCodec}" is not supported. Allowed codecs: ${ALLOWED_VIDEO_CODECS.join(", ")}.`,
      400,
      "UNSUPPORTED_VIDEO_CODEC"
    );
  }

  const allowedFormats = CODEC_ALLOWED_FORMATS[normalizedCodec];

  if (!allowedFormats || !allowedFormats.has(normalizedFormat)) {
    throw createUploadError(
      `Video codec "${normalizedCodec}" is not supported inside the ${normalizedFormat} container.`,
      400,
      "VIDEO_CODEC_CONTAINER_MISMATCH"
    );
  }

  return normalizedCodec;
};

/* =========================================================
   METADATA VALIDATION
========================================================= */

const validateVideoMetadata = (metadata, expectedFormat = null) => {
  if (!metadata || !Array.isArray(metadata.streams) || !metadata.format) {
    throw createUploadError(
      "Product video metadata is invalid.",
      400,
      "INVALID_VIDEO_METADATA"
    );
  }

  const videoStreams = getVideoStreams(metadata);

  if (videoStreams.length === 0) {
    throw createUploadError(
      "The uploaded file does not contain a valid video stream.",
      400,
      "VIDEO_STREAM_NOT_FOUND"
    );
  }

  if (videoStreams.length > 1) {
    throw createUploadError(
      "Product video must contain only one video stream.",
      400,
      "MULTIPLE_VIDEO_STREAMS"
    );
  }

  const videoStream = videoStreams[0];

  if (
    videoStream.disposition &&
    Number(videoStream.disposition.attached_pic) === 1
  ) {
    throw createUploadError(
      "The uploaded file does not contain a normal product video stream.",
      400,
      "INVALID_VIDEO_STREAM"
    );
  }

  /* DURATION */
  const duration = Number(
    videoStream.duration ?? metadata.format?.duration ?? 0
  );

  if (!Number.isFinite(duration)) {
    throw createUploadError(
      "Product video duration is invalid.",
      400,
      "INVALID_VIDEO_DURATION"
    );
  }

  if (duration < MIN_VIDEO_DURATION) {
    throw createUploadError(
      `Product video duration must be at least ${MIN_VIDEO_DURATION} seconds.`,
      400,
      "VIDEO_DURATION_TOO_SHORT"
    );
  }

  if (
    Number.isFinite(MAX_VIDEO_DURATION) &&
    duration > MAX_VIDEO_DURATION
  ) {
    throw createUploadError(
      `Product video cannot exceed ${Math.round(MAX_VIDEO_DURATION / 60)} minutes.`,
      400,
      "VIDEO_DURATION_TOO_LONG"
    );
  }

  /* WIDTH */
  const width = Number(videoStream.width);

  if (!Number.isSafeInteger(width) || width <= 0) {
    throw createUploadError(
      "Product video width is invalid.",
      400,
      "INVALID_VIDEO_WIDTH"
    );
  }

  if (width < MIN_VIDEO_WIDTH) {
    throw createUploadError(
      `Product video width must be at least ${MIN_VIDEO_WIDTH}px.`,
      400,
      "VIDEO_WIDTH_TOO_SMALL"
    );
  }

  if (width > MAX_VIDEO_WIDTH) {
    throw createUploadError(
      `Product video width cannot exceed ${MAX_VIDEO_WIDTH}px.`,
      400,
      "VIDEO_WIDTH_TOO_LARGE"
    );
  }

  /* HEIGHT */
  const height = Number(videoStream.height);

  if (!Number.isSafeInteger(height) || height <= 0) {
    throw createUploadError(
      "Product video height is invalid.",
      400,
      "INVALID_VIDEO_HEIGHT"
    );
  }

  if (height < MIN_VIDEO_HEIGHT) {
    throw createUploadError(
      `Product video height must be at least ${MIN_VIDEO_HEIGHT}px.`,
      400,
      "VIDEO_HEIGHT_TOO_SMALL"
    );
  }

  if (height > MAX_VIDEO_HEIGHT) {
    throw createUploadError(
      `Product video height cannot exceed ${MAX_VIDEO_HEIGHT}px.`,
      400,
      "VIDEO_HEIGHT_TOO_LARGE"
    );
  }

  /* PIXELS */
  const pixels = width * height;

  if (!Number.isSafeInteger(pixels) || pixels > MAX_VIDEO_PIXELS) {
    throw createUploadError(
      `Product video cannot exceed ${MAX_VIDEO_PIXELS.toLocaleString()} pixels.`,
      400,
      "VIDEO_PIXEL_LIMIT_EXCEEDED"
    );
  }

  /* ASPECT RATIO */
  const aspectRatio = width / height;

  if (
    !Number.isFinite(aspectRatio) ||
    aspectRatio < MIN_VIDEO_ASPECT_RATIO ||
    aspectRatio > MAX_VIDEO_ASPECT_RATIO
  ) {
    throw createUploadError(
      `Product video aspect ratio must be between ${MIN_VIDEO_ASPECT_RATIO} and ${MAX_VIDEO_ASPECT_RATIO}.`,
      400,
      "INVALID_VIDEO_ASPECT_RATIO"
    );
  }

  /* FRAME RATE */
  const frameRate = parseFrameRate(
    videoStream.r_frame_rate || videoStream.avg_frame_rate
  );

  if (!Number.isFinite(frameRate) || frameRate <= 0) {
    throw createUploadError(
      "Product video frame rate is invalid.",
      400,
      "INVALID_VIDEO_FRAME_RATE"
    );
  }

  if (frameRate < MIN_FRAME_RATE) {
    throw createUploadError(
      `Product video frame rate must be at least ${MIN_FRAME_RATE} FPS.`,
      400,
      "VIDEO_FRAME_RATE_TOO_LOW"
    );
  }

  if (frameRate > MAX_FRAME_RATE) {
    throw createUploadError(
      `Product video frame rate cannot exceed ${MAX_FRAME_RATE} FPS.`,
      400,
      "VIDEO_FRAME_RATE_TOO_HIGH"
    );
  }

  /* CODEC */
  const codec = normalizeString(videoStream.codec_name);

  if (!codec) {
    throw createUploadError(
      "Product video codec information is missing.",
      400,
      "VIDEO_CODEC_MISSING"
    );
  }

  /* CONTAINER */
  const rawContainerFormat = normalizeString(
    metadata.format?.format_name
  ).toLowerCase();

  if (!rawContainerFormat) {
    throw createUploadError(
      "Product video container information is missing.",
      400,
      "VIDEO_CONTAINER_MISSING"
    );
  }

  const probeFormats = normalizeProbeFormats(rawContainerFormat);

  if (probeFormats.size === 0) {
    throw createUploadError(
      "The uploaded product video uses an unsupported container.",
      400,
      "UNSUPPORTED_VIDEO_CONTAINER"
    );
  }

  if (expectedFormat && !probeFormats.has(expectedFormat)) {
    const isIsoFamily = probeFormats.has("MP4") && probeFormats.has("MOV");

    if (!isIsoFamily) {
      throw createUploadError(
        `Uploaded video container does not match the expected ${expectedFormat} format.`,
        400,
        "VIDEO_CONTAINER_FORMAT_MISMATCH"
      );
    }
  }

  const normalizedFormat = expectedFormat || [...probeFormats][0];
  const normalizedCodec = validateVideoCodec(codec, normalizedFormat);

  const rotation = Number(
    videoStream.tags?.rotate ??
      videoStream.side_data_list?.find(
        (item) => item && item.rotation !== undefined
      )?.rotation ??
      0
  );

  return {
    duration: Number(duration.toFixed(3)),
    width,
    height,
    pixels,
    aspectRatio: Number(aspectRatio.toFixed(4)),
    frameRate: Number(frameRate.toFixed(4)),
    codec: normalizedCodec,
    format: normalizedFormat,
    rawFormat: rawContainerFormat,
    probeFormats: Object.freeze([...probeFormats]),
    rotation: Number.isFinite(rotation) ? rotation : 0,
  };
};

/* =========================================================
   THUMBNAIL TIMESTAMP
========================================================= */

const getThumbnailTimestamp = (duration) => {
  if (!Number.isFinite(duration) || duration <= 0) return 0;
  if (duration <= 0.2) return duration / 2;
  if (duration <= 2) {
    return Math.min(Math.max(duration * 0.4, 0.05), duration - 0.05);
  }
  return Math.min(1, duration - 0.05);
};

/* =========================================================
   GENERATE THUMBNAIL
========================================================= */

const generateThumbnail = (videoPath, thumbnailPath, duration) =>
  new Promise((resolve, reject) => {
    const timestamp = getThumbnailTimestamp(duration);

    let settled = false;
    let command = null;

    const fail = (error) => {
      if (settled) return;
      settled = true;

      if (command && typeof command.kill === "function") {
        try {
          command.kill("SIGKILL");
        } catch {
          /* Ignore */
        }
      }

      reject(
        isUploadError(error)
          ? error
          : createUploadError(
              error?.message || "Unable to generate product video thumbnail.",
              500,
              "VIDEO_THUMBNAIL_GENERATION_FAILED"
            )
      );
    };

    const succeed = () => {
      if (settled) return;
      settled = true;
      resolve();
    };

    try {
      command = ffmpeg(videoPath, { timeout: FFMPEG_TIMEOUT_SECONDS })
        .seekInput(timestamp)
        .frames(1)
        .videoFilters([
          `scale=${THUMBNAIL_WIDTH}:${THUMBNAIL_HEIGHT}:force_original_aspect_ratio=decrease`,
        ])
        .outputOptions(["-frames:v 1", "-q:v 2", "-an"])
        .output(thumbnailPath)
        .on("error", fail)
        .on("end", succeed);

      command.run();
    } catch (error) {
      fail(error);
    }
  });

/* =========================================================
   THUMBNAIL METADATA
========================================================= */

const validateThumbnailMetadata = (metadata) => {
  if (
    !metadata ||
    !Number.isSafeInteger(metadata.width) ||
    !Number.isSafeInteger(metadata.height)
  ) {
    throw createUploadError(
      "Generated video thumbnail dimensions are invalid.",
      500,
      "INVALID_THUMBNAIL_DIMENSIONS"
    );
  }

  const { width, height } = metadata;

  if (width < THUMBNAIL_MIN_WIDTH) {
    throw createUploadError(
      `Generated thumbnail width must be at least ${THUMBNAIL_MIN_WIDTH}px.`,
      500,
      "THUMBNAIL_WIDTH_TOO_SMALL"
    );
  }

  if (height < THUMBNAIL_MIN_HEIGHT) {
    throw createUploadError(
      `Generated thumbnail height must be at least ${THUMBNAIL_MIN_HEIGHT}px.`,
      500,
      "THUMBNAIL_HEIGHT_TOO_SMALL"
    );
  }

  if (width > THUMBNAIL_WIDTH) {
    throw createUploadError(
      `Generated thumbnail width cannot exceed ${THUMBNAIL_WIDTH}px.`,
      500,
      "THUMBNAIL_WIDTH_TOO_LARGE"
    );
  }

  if (height > THUMBNAIL_HEIGHT) {
    throw createUploadError(
      `Generated thumbnail height cannot exceed ${THUMBNAIL_HEIGHT}px.`,
      500,
      "THUMBNAIL_HEIGHT_TOO_LARGE"
    );
  }

  const pixels = width * height;

  if (!Number.isSafeInteger(pixels) || pixels > THUMBNAIL_MAX_PIXELS) {
    throw createUploadError(
      "Generated thumbnail exceeds the maximum pixel limit.",
      500,
      "THUMBNAIL_PIXEL_LIMIT_EXCEEDED"
    );
  }

  const aspectRatio = width / height;

  if (
    !Number.isFinite(aspectRatio) ||
    aspectRatio < MIN_THUMBNAIL_ASPECT_RATIO ||
    aspectRatio > MAX_THUMBNAIL_ASPECT_RATIO
  ) {
    throw createUploadError(
      `Generated thumbnail aspect ratio must be between ${MIN_THUMBNAIL_ASPECT_RATIO} and ${MAX_THUMBNAIL_ASPECT_RATIO}.`,
      500,
      "INVALID_THUMBNAIL_ASPECT_RATIO"
    );
  }

  return {
    width,
    height,
    pixels,
    aspectRatio: Number(aspectRatio.toFixed(4)),
  };
};

/* =========================================================
   PROCESS THUMBNAIL
========================================================= */

const processThumbnail = async (thumbnailPath) => {
  let inputBuffer;

  try {
    inputBuffer = await fsp.readFile(thumbnailPath);
  } catch {
    throw createUploadError(
      "Generated video thumbnail could not be read.",
      500,
      "VIDEO_THUMBNAIL_READ_FAILED"
    );
  }

  if (!Buffer.isBuffer(inputBuffer) || inputBuffer.length === 0) {
    throw createUploadError(
      "Generated video thumbnail is empty.",
      500,
      "EMPTY_VIDEO_THUMBNAIL"
    );
  }

  if (inputBuffer.length > MAX_THUMBNAIL_FILE_SIZE) {
    throw createUploadError(
      "Generated video thumbnail is too large.",
      500,
      "THUMBNAIL_FILE_TOO_LARGE"
    );
  }

  try {
    const sourceImage = sharp(inputBuffer, {
      failOn: "error",
      limitInputPixels: THUMBNAIL_MAX_PIXELS,
    });

    const sourceMetadata = await sourceImage.metadata();

    if (
      !sourceMetadata ||
      !Number.isSafeInteger(sourceMetadata.width) ||
      !Number.isSafeInteger(sourceMetadata.height) ||
      sourceMetadata.format !== "jpeg"
    ) {
      throw createUploadError(
        "FFmpeg generated an invalid thumbnail.",
        500,
        "INVALID_THUMBNAIL_SOURCE"
      );
    }

    validateThumbnailMetadata(sourceMetadata);

    const processed = await sourceImage
      .rotate()
      .resize({
        width: THUMBNAIL_WIDTH,
        height: THUMBNAIL_HEIGHT,
        fit: "inside",
        withoutEnlargement: true,
        fastShrinkOnLoad: true,
      })
      .webp({
        quality: THUMBNAIL_QUALITY,
        effort: THUMBNAIL_EFFORT,
        smartSubsample: true,
      })
      .toBuffer({ resolveWithObject: true });

    if (
      !processed ||
      !Buffer.isBuffer(processed.data) ||
      processed.data.length === 0
    ) {
      throw createUploadError(
        "Failed to process video thumbnail.",
        500,
        "THUMBNAIL_PROCESSING_FAILED"
      );
    }

    if (processed.data.length > MAX_THUMBNAIL_FILE_SIZE) {
      throw createUploadError(
        `Generated thumbnail cannot exceed ${MAX_THUMBNAIL_FILE_SIZE / (1024 * 1024)} MB.`,
        500,
        "THUMBNAIL_FILE_TOO_LARGE"
      );
    }

    const finalMetadata = await sharp(processed.data, {
      failOn: "error",
      limitInputPixels: THUMBNAIL_MAX_PIXELS,
    }).metadata();

    if (!finalMetadata || finalMetadata.format !== "webp") {
      throw createUploadError(
        "Generated thumbnail is not a valid WebP image.",
        500,
        "INVALID_WEBP_THUMBNAIL"
      );
    }

    const finalDimensions = validateThumbnailMetadata(finalMetadata);

    return {
      buffer: processed.data,
      mimetype: THUMBNAIL_MIME,
      extension: THUMBNAIL_EXTENSION,
      format: THUMBNAIL_FORMAT,
      width: finalDimensions.width,
      height: finalDimensions.height,
      pixels: finalDimensions.pixels,
      aspectRatio: finalDimensions.aspectRatio,
      size: processed.data.length,
    };
  } catch (error) {
    if (isUploadError(error)) throw error;

    throw createUploadError(
      error?.message || "Unable to process video thumbnail.",
      500,
      "THUMBNAIL_PROCESSING_FAILED"
    );
  }
};

/* =========================================================
   PERSIST VIDEO + THUMBNAIL
   ---------------------------------------------------------
   ✅ FIX:
   Both saveBuffer calls now use:
     rejectDuplicates:   false → never throw
     skipDuplicateCheck: false → consult the manifest and
                                  REUSE the same physical
                                  file when bytes match;
                                  increment refCount

   Same video → same URL across products.
   Same video twice on the same product → 409 from controller/DB.
========================================================= */

const persistVideoAndThumbnail = async ({
  file,
  basicValidation,
  thumbnail,
}) => {
  /* VIDEO — reuse the same physical file for the same hash */
  const storedVideo = await saveBufferToStorage({
    buffer: file.buffer,
    extension: basicValidation.extension,
    folder: VIDEO_STORAGE_FOLDER,
    mimetype: basicValidation.mimeType,

    rejectDuplicates: false,
    skipDuplicateCheck: false,
  });

  /* THUMBNAIL — same treatment */
  let storedThumbnail = null;

  if (thumbnail && Buffer.isBuffer(thumbnail.buffer)) {
    storedThumbnail = await saveBufferToStorage({
      buffer: thumbnail.buffer,
      extension: THUMBNAIL_EXTENSION,
      folder: THUMBNAIL_STORAGE_FOLDER,
      mimetype: THUMBNAIL_MIME,

      rejectDuplicates: false,
      skipDuplicateCheck: false,
    });
  }

  return {
    videoUrl: storedVideo.url,
    videoContentHash: storedVideo.hash,
    videoRefCount: storedVideo.refCount,
    videoDeduplicated: Boolean(storedVideo.deduplicated),

    thumbnailUrl: storedThumbnail ? storedThumbnail.url : null,
    thumbnailContentHash: storedThumbnail
      ? storedThumbnail.hash
      : null,
    thumbnailRefCount: storedThumbnail
      ? storedThumbnail.refCount
      : null,
    thumbnailDeduplicated: storedThumbnail
      ? Boolean(storedThumbnail.deduplicated)
      : false,
  };
};

/* =========================================================
   COMPLETE VIDEO PROCESSING
========================================================= */

const processProductVideo = async (file) => {
  const basicValidation = validateProductVideo(file);

  const tempDirectory = await createTempDirectory();

  try {
    const normalizedFile = {
      ...file,
      extension: basicValidation.extension,
      mimeType: basicValidation.mimeType,
      size: basicValidation.size,
      format: basicValidation.format,
      originalName: basicValidation.originalName,
    };

    const videoPath = await writeTemporaryVideo(tempDirectory, normalizedFile);
    const thumbnailPath = createTempFilePath(tempDirectory, "thumbnail.jpg");

    const metadata = await probeVideo(videoPath);

    const videoMetadata = validateVideoMetadata(
      metadata,
      basicValidation.format
    );

    await generateThumbnail(videoPath, thumbnailPath, videoMetadata.duration);

    const thumbnail = await processThumbnail(thumbnailPath);

    const stored = await persistVideoAndThumbnail({
      file,
      basicValidation,
      thumbnail,
    });

    return {
      video: {
        buffer: file.buffer,
        url: stored.videoUrl,
        secure_url: stored.videoUrl,
        contentHash: stored.videoContentHash,
        refCount: stored.videoRefCount,
        deduplicated: stored.videoDeduplicated,
        originalname: basicValidation.originalName,
        mimetype: basicValidation.mimeType,
        size: basicValidation.size,
        extension: basicValidation.extension,
        format: basicValidation.format,
      },

      metadata: {
        duration: videoMetadata.duration,
        width: videoMetadata.width,
        height: videoMetadata.height,
        pixels: videoMetadata.pixels,
        aspectRatio: videoMetadata.aspectRatio,
        frameRate: videoMetadata.frameRate,
        codec: videoMetadata.codec,
        format: videoMetadata.format,
        rawFormat: videoMetadata.rawFormat,
        probeFormats: videoMetadata.probeFormats,
        rotation: videoMetadata.rotation,
      },

      thumbnail: {
        ...thumbnail,
        url: stored.thumbnailUrl,
        secure_url: stored.thumbnailUrl,
        contentHash: stored.thumbnailContentHash,
        refCount: stored.thumbnailRefCount,
        deduplicated: stored.thumbnailDeduplicated,
      },
    };
  } finally {
    await removeDirectory(tempDirectory);
  }
};

/* =========================================================
   MULTER ERROR HANDLER
========================================================= */

const handleMulterError = (error, req, res, next) => {
  if (!error) return next();

  if (error instanceof multer.MulterError) {
    switch (error.code) {
      case "LIMIT_FILE_SIZE":
        return res.status(413).json({
          success: false,
          message: `Product video cannot exceed ${MAX_FILE_SIZE / (1024 * 1024)} MB.`,
          code: "VIDEO_FILE_TOO_LARGE",
        });

      case "LIMIT_FILE_COUNT":
        return res.status(400).json({
          success: false,
          message: `Maximum ${MAX_FILES_PER_REQUEST} product videos can be uploaded per request.`,
          code: "TOO_MANY_PRODUCT_VIDEOS",
        });

      case "LIMIT_UNEXPECTED_FILE":
        return res.status(400).json({
          success: false,
          message: `Invalid upload field. Use "${VIDEOS_FIELD_NAME}" (up to ${MAX_FILES_PER_REQUEST} files) or "${VIDEO_FIELD_NAME}".`,
          code: "INVALID_VIDEO_FIELD",
          ...(error.field ? { field: error.field } : {}),
        });

      default:
        return res.status(400).json({
          success: false,
          message: error.message || "Product video upload failed.",
          code: error.code || "MULTER_PRODUCT_VIDEO_ERROR",
        });
    }
  }

  if (isDuplicateError(error)) {
    return res.status(409).json({
      success: false,
      message: error.message || "Duplicate video is not allowed.",
      code: error.code || "DUPLICATE_MEDIA_CONTENT",
      ...(error.details ? { details: error.details } : {}),
    });
  }

  if (isUploadError(error)) {
    return res.status(error.statusCode || 400).json({
      success: false,
      message: error.message || "Product video upload failed.",
      code: error.code || "PRODUCT_VIDEO_UPLOAD_ERROR",
      ...(error.details ? { details: error.details } : {}),
    });
  }

  return next(
    createUploadError(
      error?.message || "Product video upload failed.",
      400,
      "PRODUCT_VIDEO_UPLOAD_ERROR"
    )
  );
};

/* =========================================================
   EXPRESS MIDDLEWARE
========================================================= */

const uploadProductVideo = (req, res, next) => {
  if (!req || typeof req !== "object") {
    return next(
      createUploadError(
        "Invalid request object.",
        500,
        "INVALID_REQUEST_OBJECT"
      )
    );
  }

  const receive = upload.fields([
    { name: VIDEOS_FIELD_NAME, maxCount: MAX_FILES_PER_REQUEST },
    { name: VIDEO_FIELD_NAME, maxCount: MAX_FILES_PER_REQUEST },
  ]);

  receive(req, res, async (multerError) => {
    if (multerError) {
      return handleMulterError(multerError, req, res, next);
    }

    const files = [
      ...(req.files?.[VIDEOS_FIELD_NAME] || []),
      ...(req.files?.[VIDEO_FIELD_NAME] || []),
    ];

    if (files.length < MIN_FILES_PER_REQUEST) {
      return handleMulterError(
        createUploadError(
          `Product video "${VIDEOS_FIELD_NAME}" (or "${VIDEO_FIELD_NAME}") is required.`,
          400,
          "PRODUCT_VIDEO_REQUIRED"
        ),
        req,
        res,
        next
      );
    }

    if (files.length > MAX_FILES_PER_REQUEST) {
      return handleMulterError(
        createUploadError(
          `Maximum ${MAX_FILES_PER_REQUEST} product videos can be uploaded per request.`,
          400,
          "TOO_MANY_PRODUCT_VIDEOS"
        ),
        req,
        res,
        next
      );
    }

    try {
      /* In-request duplicate check */
      const seen = new Map();

      for (let index = 0; index < files.length; index += 1) {
        const file = files[index];
        if (!file || !Buffer.isBuffer(file.buffer)) continue;

        const originalHash = hashBuffer(file.buffer);
        file.__contentHash = originalHash;

        if (seen.has(originalHash)) {
          const firstIndex = seen.get(originalHash);
          const duplicateError = createUploadError(
            `Videos at index ${firstIndex} and ${index} are identical. The same video cannot be uploaded twice in the same request.`,
            409,
            "DUPLICATE_MEDIA_CONTENT"
          );
          duplicateError.details = {
            kind: "video",
            firstIndex,
            duplicateIndex: index,
            contentHash: originalHash,
            originalName: file.originalname || null,
          };
          throw duplicateError;
        }

        seen.set(originalHash, index);
      }

      const results = [];

      for (const file of files) {
        results.push(await processProductVideo(file));
      }

      req.productVideos = results;
      req.productVideo = results[0];

      delete req.files;
      delete req.file;

      return next();
    } catch (error) {
      delete req.files;
      delete req.file;

      /* Duplicate → 409 directly, no Express error handler */
      if (isDuplicateError(error)) {
        return res.status(409).json({
          success: false,
          message:
            error.message ||
            "Duplicate video is not allowed.",
          code: error.code || "DUPLICATE_MEDIA_CONTENT",
          ...(error.details ? { details: error.details } : {}),
        });
      }

      /* Other upload errors → 400/413/408 directly */
      if (isUploadError(error)) {
        return res.status(error.statusCode || 400).json({
          success: false,
          message:
            error.message || "Product video upload failed.",
          code: error.code || "PRODUCT_VIDEO_UPLOAD_ERROR",
          ...(error.details ? { details: error.details } : {}),
        });
      }

      return next(
        createUploadError(
          error?.message || "Product video processing failed.",
          500,
          "PRODUCT_VIDEO_PROCESSING_FAILED"
        )
      );
    }
  });
};

/* =========================================================
   PUBLIC CONSTANTS / HELPERS
========================================================= */

uploadProductVideo.VIDEO_FIELD_NAME = VIDEO_FIELD_NAME;
uploadProductVideo.VIDEOS_FIELD_NAME = VIDEOS_FIELD_NAME;
uploadProductVideo.MIN_FILES_PER_REQUEST = MIN_FILES_PER_REQUEST;
uploadProductVideo.MAX_FILES_PER_REQUEST = MAX_FILES_PER_REQUEST;
uploadProductVideo.MIN_FILE_SIZE = MIN_FILE_SIZE;
uploadProductVideo.MAX_FILE_SIZE = MAX_FILE_SIZE;
uploadProductVideo.MIN_VIDEO_DURATION = MIN_VIDEO_DURATION;
uploadProductVideo.MAX_VIDEO_DURATION = MAX_VIDEO_DURATION;
uploadProductVideo.MAX_VIDEO_WIDTH = MAX_VIDEO_WIDTH;
uploadProductVideo.MAX_VIDEO_HEIGHT = MAX_VIDEO_HEIGHT;
uploadProductVideo.MAX_VIDEO_PIXELS = MAX_VIDEO_PIXELS;
uploadProductVideo.MIN_FRAME_RATE = MIN_FRAME_RATE;
uploadProductVideo.MAX_FRAME_RATE = MAX_FRAME_RATE;
uploadProductVideo.THUMBNAIL_WIDTH = THUMBNAIL_WIDTH;
uploadProductVideo.THUMBNAIL_HEIGHT = THUMBNAIL_HEIGHT;
uploadProductVideo.THUMBNAIL_MIME = THUMBNAIL_MIME;
uploadProductVideo.THUMBNAIL_EXTENSION = THUMBNAIL_EXTENSION;
uploadProductVideo.VIDEO_STORAGE_FOLDER = VIDEO_STORAGE_FOLDER;
uploadProductVideo.THUMBNAIL_STORAGE_FOLDER = THUMBNAIL_STORAGE_FOLDER;
uploadProductVideo.ALLOWED_EXTENSIONS = Object.freeze([...ALLOWED_EXTENSIONS]);
uploadProductVideo.ALLOWED_MIME_TYPES = Object.freeze([...ALLOWED_MIME_TYPES]);
uploadProductVideo.ALLOWED_VIDEO_CODECS = Object.freeze([
  ...ALLOWED_VIDEO_CODECS,
]);

uploadProductVideo.createUploadError = createUploadError;
uploadProductVideo.isUploadError = isUploadError;
uploadProductVideo.isDuplicateError = isDuplicateError;
uploadProductVideo.parseFrameRate = parseFrameRate;
uploadProductVideo.normalizeProbeFormats = normalizeProbeFormats;
uploadProductVideo.validateVideoFilename = validateVideoFilename;
uploadProductVideo.validateVideoExtension = validateVideoExtension;
uploadProductVideo.validateVideoMimeType = validateVideoMimeType;
uploadProductVideo.validateVideoMimeAndExtension =
  validateVideoMimeAndExtension;
uploadProductVideo.validateVideoFileSize = validateVideoFileSize;
uploadProductVideo.isIsoBaseMediaVideo = isIsoBaseMediaVideo;
uploadProductVideo.isWebm = isWebm;
uploadProductVideo.validateVideoContent = validateVideoContent;
uploadProductVideo.validateProductVideo = validateProductVideo;
uploadProductVideo.probeVideo = probeVideo;
uploadProductVideo.getVideoStreams = getVideoStreams;
uploadProductVideo.validateVideoCodec = validateVideoCodec;
uploadProductVideo.validateVideoMetadata = validateVideoMetadata;
uploadProductVideo.getThumbnailTimestamp = getThumbnailTimestamp;
uploadProductVideo.generateThumbnail = generateThumbnail;
uploadProductVideo.validateThumbnailMetadata = validateThumbnailMetadata;
uploadProductVideo.processThumbnail = processThumbnail;
uploadProductVideo.persistVideoAndThumbnail = persistVideoAndThumbnail;
uploadProductVideo.processProductVideo = processProductVideo;
uploadProductVideo.createTempDirectory = createTempDirectory;
uploadProductVideo.createTempFilePath = createTempFilePath;
uploadProductVideo.removeDirectory = removeDirectory;
uploadProductVideo.handleMulterError = handleMulterError;

module.exports = uploadProductVideo;