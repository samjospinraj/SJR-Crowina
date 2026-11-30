"use strict";

/* =========================================================
   SJR CROWNIA
   PRODUCT IMAGE UPLOAD MIDDLEWARE

   FILE:
   src/middleware/seller/product/uploadProductImage.js

   DUPLICATE POLICY
   ---------------------------------------------------------
   • Same image within the SAME request  → rejected here.
   • Same image on the SAME product       → rejected by the
                                            controller/DB.
   • Same image on a DIFFERENT product    → ALLOWED. The
                                            same physical
                                            file is reused
                                            via the manifest
                                            (refCount++).

   The middleware NEVER rejects cross-request duplicates.
   It persists the file (or reuses the existing one for the
   same hash) and attaches { url, contentHash, ... } to req.
========================================================= */

/* =========================================================
   DEPENDENCIES
========================================================= */

const multer = require("multer");
const sharp = require("sharp");

/* =========================================================
   STORAGE LAYER
========================================================= */

const {
    saveBuffer: saveBufferToStorage,
    hashBuffer,
} = require("../../../services/seller/product/mediaStorage");

/* =========================================================
   FILE SIZE LIMITS
========================================================= */

const MIN_FILE_SIZE = 1 * 1024;         // 1 KB
const MAX_FILE_SIZE = 5 * 1024 * 1024;  // 5 MB

const MIN_FILES = 1;
const MAX_FILES = 5;

/* =========================================================
   FILENAME LIMITS
========================================================= */

const MIN_FILENAME_LENGTH = 1;
const MAX_FILENAME_LENGTH = 255;

/* =========================================================
   DIMENSION LIMITS
========================================================= */

const MIN_WIDTH = 100;
const MIN_HEIGHT = 100;

const MAX_WIDTH = 8000;
const MAX_HEIGHT = 8000;

const MAX_PIXELS = 40_000_000;

/* =========================================================
   ASPECT RATIO LIMITS
========================================================= */

const MIN_ASPECT_RATIO = 0.05;
const MAX_ASPECT_RATIO = 20;

/* =========================================================
   PROCESSED OUTPUT LIMITS
========================================================= */

const MAX_PROCESSED_FILE_SIZE = 5 * 1024 * 1024;

const OUTPUT_FORMAT = "webp";
const OUTPUT_MIME_TYPE = "image/webp";
const OUTPUT_EXTENSION = ".webp";

const OUTPUT_QUALITY = 82;
const OUTPUT_EFFORT = 5;

/* =========================================================
   STORAGE FOLDER
========================================================= */

const STORAGE_FOLDER = "sjr-crownia/products/images";

/* =========================================================
   MIME / EXTENSION LIMITS
========================================================= */

const MAX_MIMETYPE_LENGTH = 100;
const MAX_EXTENSION_LENGTH = 10;

/* =========================================================
   GIF CONFIGURATION
========================================================= */

const ALLOW_ANIMATED_GIF = false;

/* =========================================================
   ALLOWED MIME TYPES
========================================================= */

const ALLOWED_MIME_TYPES = Object.freeze([
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
    "image/gif",
]);

const ALLOWED_MIME_TYPE_SET = new Set(ALLOWED_MIME_TYPES);

/* =========================================================
   MIME -> SHARP FORMAT
========================================================= */

const MIME_TO_SHARP_FORMAT = Object.freeze({
    "image/jpeg": "jpeg",
    "image/jpg": "jpeg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
});

/* =========================================================
   EXTENSION -> MIME
========================================================= */

const EXTENSION_TO_MIME = Object.freeze({
    ".jpg": ["image/jpeg", "image/jpg"],
    ".jpeg": ["image/jpeg", "image/jpg"],
    ".png": ["image/png"],
    ".webp": ["image/webp"],
    ".gif": ["image/gif"],
});

/* =========================================================
   ALLOWED EXTENSIONS
========================================================= */

const ALLOWED_EXTENSIONS = Object.freeze([
    ".jpg",
    ".jpeg",
    ".png",
    ".webp",
    ".gif",
]);

const ALLOWED_EXTENSION_SET = new Set(ALLOWED_EXTENSIONS);

/* =========================================================
   ALLOWED SHARP FORMATS
========================================================= */

const ALLOWED_SHARP_FORMATS = Object.freeze([
    "jpeg",
    "png",
    "webp",
    "gif",
]);

const ALLOWED_SHARP_FORMAT_SET = new Set(ALLOWED_SHARP_FORMATS);

/* =========================================================
   VALIDATION ERROR
========================================================= */

function createValidationError(message) {
    const error = new Error(
        message || "Product image validation failed."
    );

    error.name = "ProductImageValidationError";
    error.isValidationError = true;
    error.statusCode = 400;
    error.code = "PRODUCT_IMAGE_VALIDATION_ERROR";

    return error;
}

function isValidationError(error) {
    return Boolean(
        error && error.isValidationError === true
    );
}

/* =========================================================
   DUPLICATE ERROR (IN-REQUEST ONLY)
========================================================= */

function createDuplicateError(message, details = {}) {
    const error = new Error(
        message ||
            "This image has already been uploaded in the same request."
    );

    error.name = "ProductImageDuplicateError";
    error.isValidationError = true;
    error.isDuplicateError = true;
    error.statusCode = 409;
    error.code = "DUPLICATE_MEDIA_CONTENT";
    error.details = details;

    return error;
}

function isDuplicateError(error) {
    return Boolean(
        error && error.isDuplicateError === true
    );
}

/* =========================================================
   SAFE STRING
========================================================= */

const toSafeString = (value) => {
    if (
        typeof value !== "string" &&
        typeof value !== "number"
    ) {
        return "";
    }

    return String(value).trim();
};

/* =========================================================
   MIME TYPE VALIDATION
========================================================= */

const validateMimeType = (mimeType) => {
    const value = toSafeString(mimeType).toLowerCase();

    if (!value) {
        throw createValidationError(
            "Product image MIME type is required."
        );
    }

    if (value.length < 1) {
        throw createValidationError(
            "Product image MIME type is invalid."
        );
    }

    if (value.length > MAX_MIMETYPE_LENGTH) {
        throw createValidationError(
            `Product image MIME type cannot exceed ${MAX_MIMETYPE_LENGTH} characters.`
        );
    }

    if (!ALLOWED_MIME_TYPE_SET.has(value)) {
        throw createValidationError(
            "Only JPG, JPEG, PNG, WEBP and GIF images are allowed."
        );
    }

    return value;
};

/* =========================================================
   SANITIZE ORIGINAL FILE NAME
========================================================= */

const sanitizeOriginalFileName = (originalName) => {
    let value = toSafeString(originalName);

    if (!value) {
        throw createValidationError(
            "Product image filename is required."
        );
    }

    value =
        value
            .replace(/\\/g, "/")
            .split("/")
            .pop() || "";

    value = value.replace(
        /[\u0000-\u001F\u007F]/g,
        ""
    );

    value = value.trim();

    if (!value) {
        throw createValidationError(
            "Product image filename is invalid."
        );
    }

    if (value.length < MIN_FILENAME_LENGTH) {
        throw createValidationError(
            "Product image filename is invalid."
        );
    }

    if (value.length > MAX_FILENAME_LENGTH) {
        throw createValidationError(
            `Product image filename cannot exceed ${MAX_FILENAME_LENGTH} characters.`
        );
    }

    if (value === "." || value === "..") {
        throw createValidationError(
            "Product image filename is invalid."
        );
    }

    return value;
};

/* =========================================================
   GET FILE EXTENSION
========================================================= */

const getFileExtension = (originalName) => {
    const value = sanitizeOriginalFileName(originalName);

    const lastDot = value.lastIndexOf(".");

    if (lastDot <= 0 || lastDot === value.length - 1) {
        throw createValidationError(
            "Product image file extension is required."
        );
    }

    const extension = value.slice(lastDot).toLowerCase();

    if (extension.length < 2) {
        throw createValidationError(
            "Product image file extension is invalid."
        );
    }

    if (extension.length > MAX_EXTENSION_LENGTH) {
        throw createValidationError(
            `Product image file extension cannot exceed ${MAX_EXTENSION_LENGTH} characters.`
        );
    }

    if (!ALLOWED_EXTENSION_SET.has(extension)) {
        throw createValidationError(
            "Invalid product image file extension. Only JPG, JPEG, PNG, WEBP and GIF are allowed."
        );
    }

    return extension;
};

/* =========================================================
   MIME + EXTENSION VALIDATION
========================================================= */

const validateMimeAndExtension = (file) => {
    if (!file) {
        throw createValidationError(
            "Product image is required."
        );
    }

    const mimeType = validateMimeType(file.mimetype);
    const originalName = sanitizeOriginalFileName(
        file.originalname
    );
    const extension = getFileExtension(originalName);

    const expectedMimes = EXTENSION_TO_MIME[extension];

    if (
        !Array.isArray(expectedMimes) ||
        expectedMimes.length === 0
    ) {
        throw createValidationError(
            "Product image extension is not supported."
        );
    }

    if (!expectedMimes.includes(mimeType)) {
        throw createValidationError(
            "Product image MIME type does not match the file extension."
        );
    }

    return { mimeType, originalName, extension };
};

/* =========================================================
   FILE SIZE VALIDATION
========================================================= */

const validateFileSize = (file) => {
    if (!file) {
        throw createValidationError(
            "Product image is required."
        );
    }

    if (file.truncated === true) {
        throw createValidationError(
            `Each product image cannot exceed ${MAX_FILE_SIZE} bytes (5 MB).`
        );
    }

    if (!Number.isSafeInteger(file.size)) {
        throw createValidationError(
            "Product image file size is invalid."
        );
    }

    const size = file.size;

    if (size <= 0) {
        throw createValidationError(
            "Product image file size must be greater than 0 bytes."
        );
    }

    if (size < MIN_FILE_SIZE) {
        throw createValidationError(
            `Each product image must be at least ${MIN_FILE_SIZE} bytes.`
        );
    }

    if (size > MAX_FILE_SIZE) {
        throw createValidationError(
            `Each product image cannot exceed ${MAX_FILE_SIZE} bytes (5 MB).`
        );
    }

    if (!Buffer.isBuffer(file.buffer)) {
        throw createValidationError(
            "Uploaded product image buffer is invalid."
        );
    }

    if (file.buffer.length === 0) {
        throw createValidationError(
            "Uploaded product image buffer is empty."
        );
    }

    if (file.buffer.length !== size) {
        throw createValidationError(
            "Product image file size validation failed."
        );
    }

    return size;
};

/* =========================================================
   MULTER MEMORY STORAGE
========================================================= */

const storage = multer.memoryStorage();

/* =========================================================
   MULTER FILE FILTER
========================================================= */

const fileFilter = (req, file, cb) => {
    try {
        if (!file) {
            return cb(
                createValidationError(
                    "Product image is required."
                )
            );
        }

        validateMimeAndExtension(file);

        return cb(null, true);
    } catch (error) {
        return cb(
            createValidationError(
                error?.message || "Invalid product image."
            )
        );
    }
};

/* =========================================================
   MULTER INSTANCE
========================================================= */

const upload = multer({
    storage,
    limits: {
        fileSize: MAX_FILE_SIZE,
        files: MAX_FILES,
        fieldNameSize: 100,
        fieldSize: 1 * 1024 * 1024,
        fields: 30,
        parts: 40,
    },
    fileFilter,
});

/* =========================================================
   VALIDATE IMAGE DIMENSIONS
========================================================= */

const validateDimensions = (
    width,
    height,
    stage = "Original"
) => {
    if (!Number.isSafeInteger(width) || width <= 0) {
        throw createValidationError(
            `${stage} product image width is invalid.`
        );
    }

    if (!Number.isSafeInteger(height) || height <= 0) {
        throw createValidationError(
            `${stage} product image height is invalid.`
        );
    }

    if (width < MIN_WIDTH) {
        throw createValidationError(
            `${stage} product image width must be at least ${MIN_WIDTH}px.`
        );
    }

    if (height < MIN_HEIGHT) {
        throw createValidationError(
            `${stage} product image height must be at least ${MIN_HEIGHT}px.`
        );
    }

    if (width > MAX_WIDTH) {
        throw createValidationError(
            `${stage} product image width cannot exceed ${MAX_WIDTH}px.`
        );
    }

    if (height > MAX_HEIGHT) {
        throw createValidationError(
            `${stage} product image height cannot exceed ${MAX_HEIGHT}px.`
        );
    }

    const pixelCount = width * height;

    if (!Number.isSafeInteger(pixelCount)) {
        throw createValidationError(
            `${stage} product image pixel count is invalid.`
        );
    }

    if (pixelCount > MAX_PIXELS) {
        throw createValidationError(
            `${stage} product image dimensions are too large. Maximum ${MAX_PIXELS.toLocaleString()} pixels are allowed.`
        );
    }

    const aspectRatio = width / height;

    if (!Number.isFinite(aspectRatio)) {
        throw createValidationError(
            `${stage} product image aspect ratio is invalid.`
        );
    }

    if (
        aspectRatio < MIN_ASPECT_RATIO ||
        aspectRatio > MAX_ASPECT_RATIO
    ) {
        throw createValidationError(
            `${stage} product image aspect ratio must be between ${MIN_ASPECT_RATIO} and ${MAX_ASPECT_RATIO}.`
        );
    }

    return {
        width,
        height,
        pixelCount,
        aspectRatio: Number(aspectRatio.toFixed(4)),
    };
};

/* =========================================================
   CHECK ANIMATED GIF
========================================================= */

const validateAnimation = (metadata) => {
    if (!metadata || metadata.format !== "gif") {
        return;
    }

    const pages = Number.isSafeInteger(metadata.pages)
        ? metadata.pages
        : 1;

    if (pages < 1) {
        throw createValidationError(
            "Product image GIF metadata is invalid."
        );
    }

    if (pages > 1 && !ALLOW_ANIMATED_GIF) {
        throw createValidationError(
            "Animated GIF product images are not allowed."
        );
    }
};

/* =========================================================
   VALIDATE SHARP FORMAT
========================================================= */

const validateSharpFormat = (
    detectedFormat,
    expectedFormat
) => {
    const format = toSafeString(detectedFormat).toLowerCase();

    if (!format) {
        throw createValidationError(
            "Unable to detect the actual product image format."
        );
    }

    if (!ALLOWED_SHARP_FORMAT_SET.has(format)) {
        throw createValidationError(
            "Unsupported or invalid product image format."
        );
    }

    if (format !== expectedFormat) {
        throw createValidationError(
            "Product image MIME type does not match the actual image format."
        );
    }

    return format;
};

/* =========================================================
   VALIDATE SHARP METADATA
========================================================= */

const validateImageMetadata = (
    metadata,
    expectedFormat,
    stage = "Original"
) => {
    if (!metadata || typeof metadata !== "object") {
        throw createValidationError(
            `${stage} product image metadata is invalid.`
        );
    }

    const detectedFormat = validateSharpFormat(
        metadata.format,
        expectedFormat
    );

    validateAnimation(metadata);

    const dimensions = validateDimensions(
        metadata.width,
        metadata.height,
        stage
    );

    return {
        detectedFormat,
        ...dimensions,
    };
};

/* =========================================================
   PERSIST A SINGLE PROCESSED IMAGE
   ---------------------------------------------------------
   ✅ FIX:
   No more global duplicate check. We just persist (or reuse
   the existing physical file for the same hash). The DB is
   the source of truth for cross-request duplicate rejection,
   scoped per product.
========================================================= */

const persistProcessedImage = async ({
    processedBuffer,
    mimetype,
    extension,
}) => {
    const contentHash = hashBuffer(processedBuffer);

    /* ---------------------------------------------
       PERSIST / REUSE
       rejectDuplicates: false          → never throw
       skipDuplicateCheck: false        → reuse the same
                                          physical file for
                                          the same hash,
                                          increment refCount
    --------------------------------------------- */
    const stored = await saveBufferToStorage({
        buffer: processedBuffer,
        extension,
        folder: STORAGE_FOLDER,
        mimetype,
        rejectDuplicates: false,
        skipDuplicateCheck: false,
    });

    return {
        url: stored.url,
        secure_url: stored.url,
        contentHash: stored.hash || contentHash,
        storageKey: stored.url,
        deduplicated: Boolean(stored.deduplicated),
        refCount: stored.refCount,
    };
};

/* =========================================================
   VALIDATE + PROCESS ONE IMAGE
========================================================= */

const validateAndProcessImage = async (file) => {
    try {
        if (!file) {
            throw createValidationError(
                "Product image is required."
            );
        }

        if (!Buffer.isBuffer(file.buffer)) {
            throw createValidationError(
                "Invalid uploaded product image data."
            );
        }

        if (file.buffer.length === 0) {
            throw createValidationError(
                "Uploaded product image is empty."
            );
        }

        const { mimeType, originalName, extension } =
            validateMimeAndExtension(file);

        const originalSize = validateFileSize(file);

        const expectedFormat = MIME_TO_SHARP_FORMAT[mimeType];

        if (!expectedFormat) {
            throw createValidationError(
                "Unsupported product image MIME type."
            );
        }

        /* SHARP METADATA */
        let metadata;

        try {
            metadata = await sharp(file.buffer, {
                limitInputPixels: MAX_PIXELS,
                failOn: "warning",
            }).metadata();
        } catch {
            throw createValidationError(
                "The uploaded file is not a valid image or is corrupted."
            );
        }

        const originalMetadata = validateImageMetadata(
            metadata,
            expectedFormat,
            "Original"
        );

        /* PROCESS IMAGE */
        let processedBuffer;

        try {
            processedBuffer = await sharp(file.buffer, {
                limitInputPixels: MAX_PIXELS,
                failOn: "warning",
            })
                .rotate()
                .resize({
                    width: MAX_WIDTH,
                    height: MAX_HEIGHT,
                    fit: "inside",
                    withoutEnlargement: true,
                    fastShrinkOnLoad: true,
                })
                .webp({
                    quality: OUTPUT_QUALITY,
                    effort: OUTPUT_EFFORT,
                    smartSubsample: true,
                })
                .toBuffer();
        } catch {
            throw createValidationError(
                "Failed to process product image."
            );
        }

        if (!Buffer.isBuffer(processedBuffer)) {
            throw createValidationError(
                "Processed product image is invalid."
            );
        }

        if (processedBuffer.length === 0) {
            throw createValidationError(
                "Processed product image is empty."
            );
        }

        if (processedBuffer.length > MAX_PROCESSED_FILE_SIZE) {
            throw createValidationError(
                `Processed product image cannot exceed ${MAX_PROCESSED_FILE_SIZE} bytes (5 MB).`
            );
        }

        /* VALIDATE PROCESSED IMAGE AGAIN */
        let outputMetadata;

        try {
            outputMetadata = await sharp(processedBuffer, {
                limitInputPixels: MAX_PIXELS,
                failOn: "warning",
            }).metadata();
        } catch {
            throw createValidationError(
                "Processed product image is invalid."
            );
        }

        const outputFormat = toSafeString(
            outputMetadata?.format
        ).toLowerCase();

        if (outputFormat !== OUTPUT_FORMAT) {
            throw createValidationError(
                "Processed product image format is invalid."
            );
        }

        const outputDimensions = validateDimensions(
            outputMetadata.width,
            outputMetadata.height,
            "Processed"
        );

        /* ✅ PERSIST (or reuse) */
        const stored = await persistProcessedImage({
            processedBuffer,
            mimetype: OUTPUT_MIME_TYPE,
            extension: OUTPUT_EXTENSION,
        });

        return {
            buffer: processedBuffer,
            mimetype: OUTPUT_MIME_TYPE,
            format: OUTPUT_FORMAT,
            extension: OUTPUT_EXTENSION,

            url: stored.url,
            secure_url: stored.secure_url,
            contentHash: stored.contentHash,
            storageKey: stored.storageKey,
            deduplicated: stored.deduplicated,

            originalName,
            originalExtension: extension,
            originalMimeType: mimeType,
            originalSize,
            originalFormat: originalMetadata.detectedFormat,
            originalWidth: originalMetadata.width,
            originalHeight: originalMetadata.height,
            originalPixelCount: originalMetadata.pixelCount,
            originalAspectRatio: originalMetadata.aspectRatio,

            size: processedBuffer.length,
            width: outputDimensions.width,
            height: outputDimensions.height,
            pixelCount: outputDimensions.pixelCount,
            aspectRatio: outputDimensions.aspectRatio,
        };
    } catch (error) {
        if (
            isValidationError(error) ||
            isDuplicateError(error)
        ) {
            throw error;
        }

        throw createValidationError(
            error?.message || "Invalid product image."
        );
    }
};

/* =========================================================
   PROCESS SINGLE IMAGE
========================================================= */

const processSingleImage = async (req, res, next) => {
    try {
        if (!req || typeof req !== "object") {
            throw createValidationError(
                "Invalid request object."
            );
        }

        if (!req.file) {
            return next();
        }

        const processedImage = await validateAndProcessImage(
            req.file
        );

        req.productImage = processedImage;
        req.productImageFile = req.file;

        return next();
    } catch (error) {
        if (isDuplicateError(error)) {
            return res.status(409).json({
                success: false,
                message:
                    error.message ||
                    "Duplicate image is not allowed.",
                code:
                    error.code ||
                    "DUPLICATE_MEDIA_CONTENT",
                details: error.details || undefined,
            });
        }

        if (isValidationError(error)) {
            return res.status(400).json({
                success: false,
                message:
                    error.message || "Invalid product image.",
                code:
                    error.code ||
                    "PRODUCT_IMAGE_VALIDATION_ERROR",
            });
        }

        return next(error);
    }
};

/* =========================================================
   PROCESS MULTIPLE IMAGES
   ---------------------------------------------------------
   In-request duplicate detection ONLY.
   Cross-request duplicates are handled by the controller.
========================================================= */

const processMultipleImages = async (req, res, next) => {
    try {
        if (!req || typeof req !== "object") {
            throw createValidationError(
                "Invalid request object."
            );
        }

        if (
            !Array.isArray(req.files) ||
            req.files.length < MIN_FILES
        ) {
            return next();
        }

        if (req.files.length > MAX_FILES) {
            return res.status(400).json({
                success: false,
                message: `Maximum ${MAX_FILES} product images can be uploaded at once.`,
                code: "PRODUCT_IMAGES_LIMIT_EXCEEDED",
            });
        }

        /* IN-REQUEST DUPLICATE DETECTION */
        const seen = new Map();

        for (let index = 0; index < req.files.length; index += 1) {
            const file = req.files[index];

            if (!file || !Buffer.isBuffer(file.buffer)) {
                continue;
            }

            const originalHash = hashBuffer(file.buffer);
            file.__contentHash = originalHash;

            if (seen.has(originalHash)) {
                const firstIndex = seen.get(originalHash);

                throw createDuplicateError(
                    `media[${index}] is identical to media[${firstIndex}]. The same image cannot be uploaded twice in the same request.`,
                    {
                        firstIndex,
                        duplicateIndex: index,
                        contentHash: originalHash,
                        originalName: file.originalname || null,
                    }
                );
            }

            seen.set(originalHash, index);
        }

        /* PROCESS SEQUENTIALLY */
        const processedImages = [];

        for (let index = 0; index < req.files.length; index += 1) {
            const file = req.files[index];

            try {
                const processedImage =
                    await validateAndProcessImage(file);

                processedImages.push(processedImage);
            } catch (error) {
                if (isDuplicateError(error)) {
                    error.details = {
                        ...(error.details || {}),
                        index,
                        originalName:
                            file.originalname || null,
                    };
                }

                throw error;
            }
        }

        req.productImages = processedImages;
        req.productImageFiles = req.files;

        return next();
    } catch (error) {
        if (isDuplicateError(error)) {
            return res.status(409).json({
                success: false,
                message:
                    error.message ||
                    "Duplicate image is not allowed.",
                code:
                    error.code ||
                    "DUPLICATE_MEDIA_CONTENT",
                details: error.details || undefined,
            });
        }

        if (isValidationError(error)) {
            return res.status(400).json({
                success: false,
                message:
                    error.message ||
                    "One or more product images are invalid.",
                code:
                    error.code ||
                    "PRODUCT_IMAGE_VALIDATION_ERROR",
            });
        }

        return next(error);
    }
};

/* =========================================================
   MULTER ERROR HANDLER
========================================================= */

const handleMulterError = (error, req, res, next) => {
    if (!error) {
        return next();
    }

    if (error instanceof multer.MulterError) {
        switch (error.code) {
            case "LIMIT_FILE_SIZE":
                return res.status(400).json({
                    success: false,
                    message: `Each product image cannot exceed ${MAX_FILE_SIZE} bytes (5 MB).`,
                    code: "PRODUCT_IMAGE_FILE_TOO_LARGE",
                });

            case "LIMIT_FILE_COUNT":
                return res.status(400).json({
                    success: false,
                    message: `Maximum ${MAX_FILES} product images are allowed.`,
                    code: "PRODUCT_IMAGE_COUNT_EXCEEDED",
                });

            case "LIMIT_FIELD_COUNT":
                return res.status(400).json({
                    success: false,
                    message:
                        "Too many form fields were submitted.",
                    code: "MULTIPART_FIELD_COUNT_EXCEEDED",
                });

            case "LIMIT_FIELD_SIZE":
                return res.status(400).json({
                    success: false,
                    message:
                        "Uploaded form field is too large.",
                    code: "MULTIPART_FIELD_TOO_LARGE",
                });

            case "LIMIT_PART_COUNT":
                return res.status(400).json({
                    success: false,
                    message:
                        "Too many multipart form parts.",
                    code: "MULTIPART_PART_COUNT_EXCEEDED",
                });

            case "LIMIT_UNEXPECTED_FILE":
                return res.status(400).json({
                    success: false,
                    message: error.field
                        ? `Unexpected product image upload field: "${error.field}".`
                        : "Unexpected product image upload field.",
                    code: "UNEXPECTED_PRODUCT_IMAGE_FIELD",
                    ...(error.field
                        ? { field: error.field }
                        : {}),
                });

            case "LIMIT_FIELD_KEY":
                return res.status(400).json({
                    success: false,
                    message:
                        "Multipart field name is too long.",
                    code: "MULTIPART_FIELD_NAME_TOO_LONG",
                });

            default:
                return res.status(400).json({
                    success: false,
                    message: "Product image upload failed.",
                    code: "PRODUCT_IMAGE_UPLOAD_FAILED",
                });
        }
    }

    if (isDuplicateError(error)) {
        return res.status(409).json({
            success: false,
            message:
                error.message ||
                "Duplicate image is not allowed.",
            code:
                error.code ||
                "DUPLICATE_MEDIA_CONTENT",
            details: error.details || undefined,
        });
    }

    if (isValidationError(error)) {
        return res.status(400).json({
            success: false,
            message:
                error.message ||
                "Product image upload failed.",
            code:
                error.code ||
                "PRODUCT_IMAGE_VALIDATION_ERROR",
        });
    }

    return next(error);
};

/* =========================================================
   MULTER WRAPPER
========================================================= */

const wrapMulter = (multerHandler) => {
    if (typeof multerHandler !== "function") {
        throw new TypeError(
            "Multer handler must be a function."
        );
    }

    return (req, res, next) => {
        try {
            multerHandler(req, res, (error) => {
                if (error) {
                    return handleMulterError(
                        error,
                        req,
                        res,
                        next
                    );
                }

                return next();
            });
        } catch (error) {
            return handleMulterError(
                error,
                req,
                res,
                next
            );
        }
    };
};

/* =========================================================
   MIDDLEWARE EXPORTS
========================================================= */

const single = [
    wrapMulter(upload.single("image")),
    processSingleImage,
];

const multiple = [
    wrapMulter(upload.array("images", MAX_FILES)),
    processMultipleImages,
];

const multipleImageField = [
    wrapMulter(upload.array("image", MAX_FILES)),
    processMultipleImages,
];

/* =========================================================
   EXPORT MAIN OBJECT
========================================================= */

const uploadProductImage = {
    upload,
    single,
    multiple,
    multipleImageField,

    validateAndProcessImage,
    persistProcessedImage,

    validateMimeType,
    sanitizeOriginalFileName,
    getFileExtension,
    validateMimeAndExtension,
    validateFileSize,
    validateDimensions,
    validateAnimation,
    validateSharpFormat,
    validateImageMetadata,

    createValidationError,
    isValidationError,
    createDuplicateError,
    isDuplicateError,

    handleMulterError,
    wrapMulter,

    constants: Object.freeze({
        MIN_FILES,
        MAX_FILES,

        MIN_FILE_SIZE,
        MAX_FILE_SIZE,

        MIN_FILENAME_LENGTH,
        MAX_FILENAME_LENGTH,

        MIN_WIDTH,
        MIN_HEIGHT,
        MAX_WIDTH,
        MAX_HEIGHT,

        MAX_PIXELS,

        MIN_ASPECT_RATIO,
        MAX_ASPECT_RATIO,

        MAX_PROCESSED_FILE_SIZE,

        OUTPUT_FORMAT,
        OUTPUT_MIME_TYPE,
        OUTPUT_EXTENSION,

        OUTPUT_QUALITY,
        OUTPUT_EFFORT,

        STORAGE_FOLDER,

        MAX_MIMETYPE_LENGTH,
        MAX_EXTENSION_LENGTH,

        ALLOWED_MIME_TYPES,
        ALLOWED_EXTENSIONS,
        ALLOWED_SHARP_FORMATS,

        ALLOW_ANIMATED_GIF,
    }),
};

module.exports = uploadProductImage;