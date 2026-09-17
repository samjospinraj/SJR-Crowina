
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

       uploads/categories/

   • Only one image allowed
========================================================= */

const multer = require("multer");
const path = require("path");
const fs = require("fs");
const sharp = require("sharp");

/* =========================================================
   UPLOAD DIRECTORY
========================================================= */

const uploadDirectory = path.resolve(
  __dirname,
  "../../../uploads/categories"
);

/*
   Create directory if it does not exist.
*/

if (!fs.existsSync(uploadDirectory)) {
  fs.mkdirSync(uploadDirectory, {
    recursive: true,
  });
}

/* =========================================================
   CONSTANTS
========================================================= */

/*
   Maximum ORIGINAL upload size.

   5 MB
*/

const MAX_FILE_SIZE =
  5 * 1024 * 1024;

/*
   Maximum image dimensions after processing.
*/

const MAX_WIDTH = 1200;

const MAX_HEIGHT = 1200;

/*
   Maximum input pixels.

   Protects Sharp/server from extremely large images.
*/

const MAX_INPUT_PIXELS =
  25_000_000;

/*
   WebP quality.

   80 = good quality + compression balance.
*/

const WEBP_QUALITY = 80;

/*
   Sharp compression effort.

   Range:
   0 - 6
*/

const WEBP_EFFORT = 4;

/* =========================================================
   ALLOWED MIME TYPES
========================================================= */

const allowedMimeTypes = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
];

/* =========================================================
   ALLOWED ACTUAL IMAGE FORMATS
========================================================= */

/*
   IMPORTANT:

   This is the REAL validation.

   Sharp checks the actual file contents.
*/

const supportedFormats = [
  "jpeg",
  "png",
  "webp",
  "gif",
];

/* =========================================================
   MULTER MEMORY STORAGE
========================================================= */

/*
   The original image is temporarily stored in memory.

   Sharp processes req.file.buffer.

   No original file is permanently saved.
*/

const storage =
  multer.memoryStorage();

/* =========================================================
   FILE FILTER
========================================================= */

/*
   IMPORTANT:

   Do not completely trust MIME type.

   Browsers/clients can sometimes send:

       application/octet-stream

   Sharp will perform the final validation.

*/

const fileFilter = function (
  req,
  file,
  cb
) {
  try {
    const mimeType =
      String(file.mimetype || "")
        .trim()
        .toLowerCase();

    /*
       Normal supported image MIME type.
    */

    if (
      allowedMimeTypes.includes(
        mimeType
      )
    ) {
      return cb(null, true);
    }

    /*
       Some clients send generic binary MIME.

       Allow it temporarily.

       Sharp will reject it later if
       the actual file is not an image.
    */

    if (
      mimeType ===
      "application/octet-stream"
    ) {
      return cb(null, true);
    }

    /*
       Reject unsupported MIME types.
    */

    const error = new Error(
      "Only JPG, JPEG, PNG, WEBP and GIF images are allowed."
    );

    error.code =
      "INVALID_IMAGE_TYPE";

    error.statusCode = 400;

    return cb(error, false);
  } catch (error) {
    return cb(error, false);
  }
};

/* =========================================================
   MULTER CONFIGURATION
========================================================= */

const uploadCategoryImage =
  multer({
    storage,

    fileFilter,

    limits: {
      /*
         Maximum original file size.
      */

      fileSize:
        MAX_FILE_SIZE,

      /*
         Only one uploaded file.
      */

      files: 1,

      /*
         Maximum normal form fields.
      */

      fields: 20,
    },
  });

/* =========================================================
   SHARP IMAGE PROCESSOR
========================================================= */

/*
   IMPORTANT ROUTE ORDER:

   uploadCategoryImage.single("image")
                         ↓
   processCategoryImage
                         ↓
   controller
*/

const processCategoryImage =
  async function (
    req,
    res,
    next
  ) {
    /*
       Keep track of generated final file.

       This is safer than depending on req.file.path.
    */

    let finalPath = null;

    try {
      /* =====================================================
         NO IMAGE
      ===================================================== */

      /*
         Image is optional.

         If no image was uploaded,
         continue normally.
      */

      if (!req.file) {
        return next();
      }

      /* =====================================================
         VALIDATE BUFFER
      ===================================================== */

      if (
        !req.file.buffer ||
        !Buffer.isBuffer(
          req.file.buffer
        ) ||
        req.file.buffer.length === 0
      ) {
        const error = new Error(
          "Uploaded image data is invalid."
        );

        error.code =
          "INVALID_IMAGE_DATA";

        error.statusCode = 400;

        return next(error);
      }

      /* =====================================================
         READ ACTUAL IMAGE METADATA
      ===================================================== */

      let metadata;

      try {
        metadata =
          await sharp(
            req.file.buffer
          ).metadata();
      } catch (sharpError) {
        console.error(
          "❌ Sharp metadata validation failed:",
          sharpError
        );

        const error = new Error(
          "The uploaded file is not a valid image."
        );

        error.code =
          "INVALID_IMAGE";

        error.statusCode = 400;

        return next(error);
      }

      /* =====================================================
         VALIDATE ACTUAL FORMAT
      ===================================================== */

      if (
        !metadata.format ||
        !supportedFormats.includes(
          metadata.format
        )
      ) {
        const error = new Error(
          "Only JPG, JPEG, PNG, WEBP and GIF images are allowed."
        );

        error.code =
          "INVALID_IMAGE_FORMAT";

        error.statusCode = 400;

        return next(error);
      }

      /* =====================================================
         VALIDATE WIDTH
      ===================================================== */

      if (
        !metadata.width ||
        !Number.isInteger(
          metadata.width
        ) ||
        metadata.width <= 0
      ) {
        const error = new Error(
          "Invalid image width."
        );

        error.code =
          "INVALID_IMAGE_DIMENSIONS";

        error.statusCode = 400;

        return next(error);
      }

      /* =====================================================
         VALIDATE HEIGHT
      ===================================================== */

      if (
        !metadata.height ||
        !Number.isInteger(
          metadata.height
        ) ||
        metadata.height <= 0
      ) {
        const error = new Error(
          "Invalid image height."
        );

        error.code =
          "INVALID_IMAGE_DIMENSIONS";

        error.statusCode = 400;

        return next(error);
      }

      /* =====================================================
         MAXIMUM INPUT PIXELS
      ===================================================== */

      const totalPixels =
        metadata.width *
        metadata.height;

      if (
        totalPixels >
        MAX_INPUT_PIXELS
      ) {
        const error = new Error(
          "Image dimensions are too large. Maximum supported image size is 25 million pixels."
        );

        error.code =
          "IMAGE_DIMENSIONS_TOO_LARGE";

        error.statusCode = 400;

        return next(error);
      }

      /* =====================================================
         ORIGINAL FILE NAME
      ===================================================== */

      const originalFilename =
        String(
          req.file.originalname ||
            "category"
        );

      const extension =
        path.extname(
          originalFilename
        );

      const originalName =
        path.basename(
          originalFilename,
          extension
        );

      /* =====================================================
         SAFE FILE NAME
      ===================================================== */

      const safeName =
        originalName
          .replace(
            /[^a-zA-Z0-9-_]/g,
            "-"
          )
          .replace(
            /-+/g,
            "-"
          )
          .replace(
            /^-|-$/g,
            ""
          )
          .substring(
            0,
            50
          );

      const finalSafeName =
        safeName ||
        "category";

      /* =====================================================
         UNIQUE SUFFIX
      ===================================================== */

      const uniqueSuffix =
        `${Date.now()}-${Math.round(
          Math.random() * 1e9
        )}`;

      /* =====================================================
         FINAL FILE NAME
      ===================================================== */

      const finalFilename =
        `category-${finalSafeName}-${uniqueSuffix}.webp`;

      /* =====================================================
         FINAL FILE PATH
      ===================================================== */

      finalPath =
        path.join(
          uploadDirectory,
          finalFilename
        );

      /* =====================================================
         PROCESS IMAGE WITH SHARP
      ===================================================== */

      await sharp(
        req.file.buffer,
        {
          /*
             Limit Sharp input pixels too.
          */

          limitInputPixels:
            MAX_INPUT_PIXELS,
        }
      )
        /*
           Auto rotate using EXIF.
        */

        .rotate()

        /*
           Resize image.

           Aspect ratio preserved.
        */

        .resize({
          width: MAX_WIDTH,
          height: MAX_HEIGHT,
          fit: "inside",
          withoutEnlargement: true,
          fastShrinkOnLoad: true,
        })

        /*
           Convert everything to WebP.
        */

        .webp({
          quality: WEBP_QUALITY,
          effort: WEBP_EFFORT,
        })

        /*
           Save optimized image.
        */

        .toFile(
          finalPath
        );

      /* =====================================================
         VERIFY FINAL FILE
      ===================================================== */

      if (
        !fs.existsSync(
          finalPath
        )
      ) {
        const error = new Error(
          "Failed to save processed category image."
        );

        error.code =
          "IMAGE_SAVE_FAILED";

        error.statusCode = 500;

        return next(error);
      }

      /* =====================================================
         FINAL METADATA
      ===================================================== */

      const finalMetadata =
        await sharp(
          finalPath
        ).metadata();

      /* =====================================================
         FINAL FILE SIZE
      ===================================================== */

      const finalStats =
        fs.statSync(
          finalPath
        );

      /* =====================================================
         UPDATE REQ.FILE
      ===================================================== */

      req.file.filename =
        finalFilename;

      req.file.path =
        finalPath;

      req.file.destination =
        uploadDirectory;

      req.file.originalExtension =
        extension.toLowerCase();

      req.file.finalExtension =
        ".webp";

      req.file.mimetype =
        "image/webp";

      req.file.optimized =
        true;

      req.file.width =
        finalMetadata.width;

      req.file.height =
        finalMetadata.height;

      req.file.format =
        finalMetadata.format;

      req.file.size =
        finalStats.size;

      /* =====================================================
         IMAGE URL
      ===================================================== */

      req.file.url =
        `/uploads/categories/${finalFilename}`;

      /* =====================================================
         LOG
      ===================================================== */

      console.log(
        "✅ Category image processed successfully:",
        {
          originalName:
            req.file.originalname,

          originalMimeType:
            req.file.mimetype,

          originalFormat:
            metadata.format,

          originalWidth:
            metadata.width,

          originalHeight:
            metadata.height,

          finalFilename:
            finalFilename,

          finalFormat:
            finalMetadata.format,

          finalWidth:
            finalMetadata.width,

          finalHeight:
            finalMetadata.height,

          finalSize:
            finalStats.size,
        }
      );

      /* =====================================================
         REMOVE ORIGINAL BUFFER
      ===================================================== */

      /*
         Original image is no longer needed.
      */

      delete req.file.buffer;

      /* =====================================================
         CONTINUE
      ===================================================== */

      return next();
    } catch (error) {
      /* =====================================================
         LOG ERROR
      ===================================================== */

      console.error(
        "❌ Category image processing failed:",
        error
      );

      /* =====================================================
         DELETE GENERATED FILE
      ===================================================== */

      if (
        finalPath &&
        fs.existsSync(
          finalPath
        )
      ) {
        try {
          fs.unlinkSync(
            finalPath
          );

          console.log(
            "🗑️ Incomplete category image removed:",
            finalPath
          );
        } catch (deleteError) {
          console.error(
            "❌ Failed to remove incomplete category image:",
            deleteError
          );
        }
      }

      /* =====================================================
         NORMALIZE SHARP ERRORS
      ===================================================== */

      const errorMessage =
        String(
          error?.message || ""
        ).toLowerCase();

      if (
        errorMessage.includes(
          "unsupported image"
        ) ||
        errorMessage.includes(
          "input file"
        ) ||
        errorMessage.includes(
          "corrupt"
        ) ||
        errorMessage.includes(
          "invalid"
        )
      ) {
        error.code =
          "INVALID_IMAGE";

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

/*
   IMPORTANT:

   This middleware should be placed AFTER
   uploadCategoryImage.single("image").

   Example:

   router.post(
     "/categories",
     uploadCategoryImage.single("image"),
     handleCategoryImageUploadError,
     processCategoryImage,
     categoryController.createCategory
   );
*/

const handleCategoryImageUploadError =
  function (
    error,
    req,
    res,
    next
  ) {
    /* =====================================================
       MULTER ERROR
    ===================================================== */

    if (
      error instanceof
      multer.MulterError
    ) {
      /* ===================================================
         FILE TOO LARGE
      =================================================== */

      if (
        error.code ===
        "LIMIT_FILE_SIZE"
      ) {
        error.statusCode = 400;

        error.code =
          "IMAGE_TOO_LARGE";

        error.message =
          "Category image must not exceed 5 MB.";

        return next(error);
      }

      /* ===================================================
         TOO MANY FILES
      =================================================== */

      if (
        error.code ===
        "LIMIT_FILE_COUNT"
      ) {
        error.statusCode = 400;

        error.code =
          "TOO_MANY_IMAGES";

        error.message =
          "Only one category image is allowed.";

        return next(error);
      }

      /* ===================================================
         UNEXPECTED FIELD
      =================================================== */

      if (
        error.code ===
        "LIMIT_UNEXPECTED_FILE"
      ) {
        error.statusCode = 400;

        error.code =
          "UNEXPECTED_IMAGE_FIELD";

        error.message =
          "Unexpected image field. Use 'image' as the upload field name.";

        return next(error);
      }

      /* ===================================================
         TOO MANY FIELDS
      =================================================== */

      if (
        error.code ===
        "LIMIT_FIELD_COUNT"
      ) {
        error.statusCode = 400;

        error.code =
          "TOO_MANY_FIELDS";

        error.message =
          "Too many form fields were submitted.";

        return next(error);
      }

      /* ===================================================
         OTHER MULTER ERROR
      =================================================== */

      error.statusCode =
        error.statusCode || 400;

      return next(error);
    }

    /* =====================================================
       CUSTOM INVALID MIME TYPE
    ===================================================== */

    if (
      error.code ===
      "INVALID_IMAGE_TYPE"
    ) {
      error.statusCode = 400;

      return next(error);
    }

    /* =====================================================
       OTHER ERROR
    ===================================================== */

    return next(error);
  };

/* =========================================================
   EXPORT
========================================================= */

module.exports = {
  uploadCategoryImage,
  processCategoryImage,
  handleCategoryImageUploadError,
};
