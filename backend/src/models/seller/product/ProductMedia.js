"use strict";

const { DataTypes, Op } = require("sequelize");
const { sequelize } = require("../../../config/db");

/*
=========================================================
SJR CROWNIA — PRODUCT MEDIA MODEL
FILE: src/models/seller/product/ProductMedia.js

REQUIRED (*)
---------------------------------------------------------
productId *
type *
url *
sortOrder *

MAIN_IMAGE POLICY
---------------------------------------------------------
• At most ONE MAIN_IMAGE per product.
• A non-draft product MUST have exactly one MAIN_IMAGE
  before it can be submitted / published.
• The "at most 1" rule is enforced at the model layer.
• ⚠️  RACE CONDITION WARNING:
    The count-then-insert pattern used in beforeCreate /
    beforeBulkCreate is NOT race-safe. Two concurrent
    create requests for the same product can both pass
    the count check and both insert a MAIN_IMAGE. To
    make this bullet-proof, add a DB-level partial
    unique index in the migration, e.g.:

        CREATE UNIQUE INDEX uq_product_media_main_image
        ON ProductMedia (productId)
        WHERE type = 'MAIN_IMAGE';   -- Postgres only

    MySQL does not support partial indexes; the common
    workarounds are (a) a separate `products.main_image_id`
    FK, or (b) wrapping the create in a transaction
    that does `SELECT … FOR UPDATE` on the product row
    first. Neither is expressible in this model file.

MEDIA LIMITS PER PRODUCT
---------------------------------------------------------
MAIN_IMAGE       = 1
GALLERY_IMAGE    = 5
VIDEO            = 5
VIDEO_THUMBNAIL  = 5

CROSS-PRODUCT DUPLICATE POLICY
---------------------------------------------------------
• Same image / video URL on DIFFERENT products → ALLOWED.
  Two products can share the same physical file.
• Same image / video URL on the SAME product    → REJECTED.
• Same thumbnailUrl on the SAME product         → REJECTED.
• Enforced by:
    a) unique DB indexes on (productId, url) and
       (productId, thumbnailUrl)
    b) beforeValidate / beforeCreate / beforeBulkCreate /
       beforeUpdate hooks that throw a clean error
       before the DB index fires

REVISION NOTES
---------------------------------------------------------
* FIXED: `findDuplicateUrlInBatch` no longer runs
  `canonicalizeUrl()` on `contentHash` values. A hex
  hash is not a URL; canonicalizeUrl preserves case on
  path-like strings, so "ABC" and "abc" produced
  different keys in step 1 of `beforeBulkCreate`, while
  step 3 lowercased them and detected the duplicate.
  The two checks now agree.
* REMOVED: dead `validateOptionalString` helper (was
  never called).
* REMOVED: dead `notEmpty` validator on `sortOrder`.
  `notEmpty` is a *string* validator; depending on
  Sequelize/validator version it may reject the
  legitimate default value `0`.
* IMPROVED: `productId`, `type`, `url` setters no
  longer coerce non-strings via `String(value)` — they
  pass non-strings through unchanged so the type
  validator (`isUUID` / `isIn` / `isValidUrl`) produces
  a clear, correct error message.
* DOCUMENTED: race-condition limitation on the
  MAIN_IMAGE uniqueness rule (see warning above).
* DOCUMENTED: `options.validateMainImage` is a CUSTOM
  option honoured ONLY by `beforeBulkCreate`. It is
  not applied by `create()` — callers using single
  creates must call `ProductMedia.hasMainImage()`
  themselves if they need the same policy.
=========================================================
*/

const MEDIA_TYPES = Object.freeze([
  "MAIN_IMAGE",
  "GALLERY_IMAGE",
  "VIDEO",
  "VIDEO_THUMBNAIL",
]);

const MAX_MEDIA_PER_TYPE = Object.freeze({
  MAIN_IMAGE: 1,
  GALLERY_IMAGE: 5,
  VIDEO: 5,
  VIDEO_THUMBNAIL: 5,
});

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const HTTP_URL_REGEX = /^https?:\/\/[^\s]+$/i;

/* Relative path: must start with a single "/" (rejects "//host" and backslashes). */
const RELATIVE_PATH_REGEX = /^\/(?!\/)[^\s\\]+$/;

/* SHA-1 / SHA-256 / SHA-512 hex digests */
const CONTENT_HASH_REGEX = /^[0-9a-f]{8,128}$/i;

/* =============================================================
   URL HELPERS
============================================================= */

function isValidMediaUrl(value) {
  if (typeof value !== "string" || !value.trim()) {
    return false;
  }

  const url = value.trim();

  return HTTP_URL_REGEX.test(url) || RELATIVE_PATH_REGEX.test(url);
}

/*
 * Canonical form for duplicate detection.
 *
 *   • Trims
 *   • Lowercases scheme + host
 *   • Removes trailing slash (except root "/")
 *   • Preserves path case and query string
 *
 * NOTE: This function is only meaningful for URLs and
 * relative paths. Do NOT call it on hex hashes — use
 * `.toLowerCase()` directly.
 */
function canonicalizeUrl(value) {
  if (typeof value !== "string") return value;

  const trimmed = value.trim();
  if (!trimmed) return trimmed;

  /* Relative path */
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed.length > 1
      ? trimmed.replace(/\/+$/, "")
      : trimmed;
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
}

/* =============================================================
   MODEL
============================================================= */

const ProductMedia = sequelize.define(
  "ProductMedia",
  {
    /* =========================================================
       ID
    ========================================================= */
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,

      validate: {
        notNull: { msg: "Media ID is required." },
        notEmpty: { msg: "Media ID is required." },
        isUUID: {
          args: 4,
          msg: "Media ID must be a valid UUID.",
        },
      },
    },

    /* =========================================================
       PRODUCT ID *
       REQUIRED
       UUID V4
    ========================================================= */
    productId: {
      type: DataTypes.UUID,
      allowNull: false,

      validate: {
        notNull: { msg: "Product ID is required." },
        notEmpty: { msg: "Product ID cannot be empty." },
        isUUID: {
          args: 4,
          msg: "Product ID must be a valid UUID.",
        },
      },

      set(value) {
        if (typeof value !== "string") {
          /*
           * Pass non-strings through unchanged so the
           * isUUID / notNull validators produce a clear,
           * correct error message rather than seeing a
           * silently coerced String(123) === "123".
           */
          this.setDataValue("productId", value);
          return;
        }

        const cleanValue = value.trim().toLowerCase();
        this.setDataValue("productId", cleanValue);
      },
    },

    /* =========================================================
       MEDIA TYPE *
    ========================================================= */
    type: {
      type: DataTypes.ENUM(...MEDIA_TYPES),
      allowNull: false,

      validate: {
        notNull: { msg: "Media type is required." },
        notEmpty: { msg: "Media type cannot be empty." },
        isIn: {
          args: [MEDIA_TYPES],
          msg:
            "Invalid media type. Allowed values: " +
            MEDIA_TYPES.join(", ") +
            ".",
        },
      },

      set(value) {
        if (typeof value !== "string") {
          this.setDataValue("type", value);
          return;
        }

        this.setDataValue("type", value.trim().toUpperCase());
      },
    },

    /* =========================================================
       URL *
       REQUIRED
       MIN: 1
       MAX: 1000

       Canonical form is stored so duplicate detection works
       reliably: scheme/host case and trailing slash are
       normalized before persisting.
    ========================================================= */
    url: {
      type: DataTypes.STRING(1000),
      allowNull: false,

      set(value) {
        if (typeof value !== "string") {
          this.setDataValue("url", value);
          return;
        }

        const trimmed = value.trim();

        if (trimmed === "") {
          this.setDataValue("url", "");
          return;
        }

        this.setDataValue("url", canonicalizeUrl(trimmed));
      },

      validate: {
        notNull: { msg: "Media URL is required." },
        notEmpty: { msg: "Media URL cannot be empty." },
        len: {
          args: [1, 1000],
          msg: "Media URL must be between 1 and 1000 characters.",
        },
        isValidUrl(value) {
          if (value == null) return;
          if (!isValidMediaUrl(value)) {
            throw new Error(
              "Media URL must be a valid HTTP/HTTPS URL or relative path."
            );
          }
        },
      },
    },

    /* =========================================================
       THUMBNAIL URL
       OPTIONAL
       MIN: 1
       MAX: 1000

       Canonicalized on set for consistency.
    ========================================================= */
    thumbnailUrl: {
      type: DataTypes.STRING(1000),
      allowNull: true,
      defaultValue: null,

      set(value) {
        if (value === null || value === undefined) {
          this.setDataValue("thumbnailUrl", null);
          return;
        }

        if (typeof value !== "string") {
          this.setDataValue("thumbnailUrl", value);
          return;
        }

        const cleanValue = value.trim();

        if (cleanValue === "") {
          this.setDataValue("thumbnailUrl", null);
          return;
        }

        this.setDataValue("thumbnailUrl", canonicalizeUrl(cleanValue));
      },

      validate: {
        len: {
          args: [1, 1000],
          msg: "Thumbnail URL must be between 1 and 1000 characters.",
        },
        isValidUrl(value) {
          if (value == null || value === "") return;
          if (!isValidMediaUrl(value)) {
            throw new Error(
              "Thumbnail URL must be a valid HTTP/HTTPS URL or relative path."
            );
          }
        },
      },
    },

    /* =========================================================
       TITLE
       OPTIONAL
       MIN: 2
       MAX: 180
    ========================================================= */
    title: {
      type: DataTypes.STRING(180),
      allowNull: true,
      defaultValue: null,

      set(value) {
        if (value === null || value === undefined) {
          this.setDataValue("title", null);
          return;
        }

        const cleanValue =
          typeof value === "string" ? value.trim() : value;

        this.setDataValue("title", cleanValue === "" ? null : cleanValue);
      },

      validate: {
        len: {
          args: [2, 180],
          msg: "Media title must be between 2 and 180 characters.",
        },
      },
    },

    /* =========================================================
       ALT TEXT
       OPTIONAL
       MIN: 2
       MAX: 180
    ========================================================= */
    altText: {
      type: DataTypes.STRING(180),
      allowNull: true,
      defaultValue: null,

      set(value) {
        if (value === null || value === undefined) {
          this.setDataValue("altText", null);
          return;
        }

        const cleanValue =
          typeof value === "string" ? value.trim() : value;

        this.setDataValue(
          "altText",
          cleanValue === "" ? null : cleanValue
        );
      },

      validate: {
        len: {
          args: [2, 180],
          msg: "Alt text must be between 2 and 180 characters.",
        },
      },
    },

    /* =========================================================
       CONTENT HASH
       OPTIONAL
       SHA-1/256/512 hex digest of the file bytes.
       Enables optional byte-level dedupe scoped per product.
    ========================================================= */
    contentHash: {
      type: DataTypes.STRING(128),
      allowNull: true,
      defaultValue: null,

      set(value) {
        if (value === null || value === undefined) {
          this.setDataValue("contentHash", null);
          return;
        }

        const cleanValue =
          typeof value === "string" ? value.trim().toLowerCase() : value;

        this.setDataValue(
          "contentHash",
          cleanValue === "" ? null : cleanValue
        );
      },

      validate: {
        len: {
          args: [8, 128],
          msg: "contentHash must be between 8 and 128 characters.",
        },
        isValidHash(value) {
          if (value == null || value === "") return;
          if (!CONTENT_HASH_REGEX.test(value)) {
            throw new Error(
              "contentHash must be a hex-encoded hash (8 to 128 characters)."
            );
          }
        },
      },
    },

    /* =========================================================
       SORT ORDER *
       REQUIRED
       DEFAULT: 0
       MIN: 0
       MAX: 1000

       NOTE: `notEmpty` is intentionally NOT used here.
       `notEmpty` is a string validator and depending on
       Sequelize/validator version rejects the legitimate
       default value 0. `notNull` + `isInt` + `min` fully
       cover the numeric contract.
    ========================================================= */
    sortOrder: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,

      validate: {
        notNull: { msg: "Sort order is required." },
        isInt: { msg: "Sort order must be a whole number." },
        min: {
          args: [0],
          msg: "Sort order cannot be negative.",
        },
        max: {
          args: [1000],
          msg: "Sort order cannot exceed 1000.",
        },
      },

      set(value) {
        if (typeof value === "string") {
          const trimmed = value.trim();

          if (/^\d+$/.test(trimmed)) {
            this.setDataValue("sortOrder", Number(trimmed));
            return;
          }
        }

        this.setDataValue("sortOrder", value);
      },
    },
  },

  {
    tableName: "ProductMedia",

    timestamps: true,

    indexes: [
      {
        name: "idx_product_media_product_id",
        fields: ["productId"],
      },
      {
        name: "idx_product_media_product_type",
        fields: ["productId", "type"],
      },
      {
        name: "idx_product_media_sort_order",
        fields: ["productId", "sortOrder"],
      },
      {
        name: "idx_product_media_content_hash",
        fields: ["productId", "contentHash"],
      },

      /*
       * ✅ Per-product URL uniqueness.
       *
       * Same URL on DIFFERENT products → allowed
       * (productId differs → index allows it).
       *
       * Same URL on SAME product → rejected
       * (productId + url collide).
       *
       * Prefix length 191 is required for MySQL/utf8mb4
       * InnoDB (max 767-byte key). If you use Postgres,
       * drop `length` — you get the full guarantee.
       */
      {
        name: "uq_product_media_product_url",
        unique: true,
        fields: [
          { name: "productId" },
          { name: "url", length: 191 },
        ],
      },
      {
        name: "uq_product_media_product_thumbnail",
        unique: true,
        fields: [
          { name: "productId" },
          { name: "thumbnailUrl", length: 191 },
        ],
      },
    ],

    hooks: {
      /* =========================================================
         BEFORE VALIDATE
      ========================================================= */
      beforeValidate(media) {
        /* PRODUCT ID */
        if (typeof media.productId === "string") {
          media.productId = media.productId.trim().toLowerCase();
        }

        /* MEDIA TYPE */
        if (typeof media.type === "string") {
          media.type = media.type.trim().toUpperCase();
        }

        /* URL — canonicalize */
        if (typeof media.url === "string") {
          media.url = canonicalizeUrl(media.url);
        }

        /* THUMBNAIL URL — canonicalize */
        if (typeof media.thumbnailUrl === "string") {
          media.thumbnailUrl = canonicalizeUrl(media.thumbnailUrl);

          if (media.thumbnailUrl === "") {
            media.thumbnailUrl = null;
          }
        }

        /* TITLE */
        if (typeof media.title === "string") {
          media.title = media.title.trim();

          if (media.title === "") {
            media.title = null;
          }
        }

        /* ALT TEXT */
        if (typeof media.altText === "string") {
          media.altText = media.altText.trim();

          if (media.altText === "") {
            media.altText = null;
          }
        }

        /* CONTENT HASH */
        if (typeof media.contentHash === "string") {
          media.contentHash = media.contentHash.trim().toLowerCase();

          if (media.contentHash === "") {
            media.contentHash = null;
          }
        }

        /* SORT ORDER */
        if (media.sortOrder === null || media.sortOrder === undefined) {
          media.sortOrder = 0;
        }

        /* VIDEO_THUMBNAIL must NOT carry a thumbnailUrl */
        if (media.type === "VIDEO_THUMBNAIL" && media.thumbnailUrl) {
          throw new Error(
            "VIDEO_THUMBNAIL must not contain a thumbnailUrl."
          );
        }

        /* url === thumbnailUrl on the same row is meaningless */
        if (
          media.url &&
          media.thumbnailUrl &&
          media.url === media.thumbnailUrl
        ) {
          throw new Error(
            "url and thumbnailUrl cannot be identical on the same media record."
          );
        }
      },
    },
  }
);

/* =============================================================
   MEDIA LIMIT ERROR
============================================================= */
function getMediaLimitMessage(type, limit) {
  const readableType = String(type || "")
    .replace(/_/g, " ")
    .toLowerCase();

  return `Maximum ${limit} ${readableType}(s) allowed per product.`;
}

/* =============================================================
   MAIN IMAGE ERROR
============================================================= */
function getMainImageRequiredMessage() {
  return (
    "MAIN_IMAGE is required for this product. " +
    "Add a MAIN_IMAGE before saving other media types or submitting the product."
  );
}

/* =============================================================
   DUPLICATE URL ERROR
============================================================= */
function getDuplicateUrlMessage(kind, url) {
  if (kind === "thumbnail") {
    return (
      `The thumbnail URL "${url}" is already used on this product. ` +
      "Duplicate thumbnails are not allowed."
    );
  }

  return (
    `The media URL "${url}" is already used on this product. ` +
    "Duplicate images or videos are not allowed on the same product."
  );
}

function getDuplicateHashMessage(hash) {
  return (
    `A media file with content hash "${hash}" already exists on this product. ` +
    "Duplicate images or videos are not allowed."
  );
}

/* =============================================================
   DUPLICATE CHECK HELPERS
============================================================= */

/*
 * Returns the first duplicate value found in a batch of
 * records, or null if none. Scoped by productId + field.
 *
 * FIX: `contentHash` is NOT a URL. Passing a hex hash through
 * `canonicalizeUrl()` preserves case (scheme/host lowercasing
 * does not apply to a hash), so "ABC" and "abc" would produce
 * different keys and duplicates would be missed. We therefore
 * lowercase hashes directly and only call `canonicalizeUrl()`
 * for actual URL fields.
 */
function findDuplicateInBatch(records, field = "url") {
  const seen = new Map();

  for (const record of records) {
    if (!record) continue;

    const productId = record.productId;
    const raw = record[field];

    if (!productId || typeof raw !== "string" || !raw) continue;

    const normalized =
      field === "contentHash" ? raw.toLowerCase() : canonicalizeUrl(raw);

    const key = `${productId}::${field}::${normalized}`;

    if (seen.has(key)) {
      return {
        field,
        productId,
        value: raw,
      };
    }

    seen.set(key, seen.size);
  }

  return null;
}

/*
 * Backward-compatible alias for `findDuplicateInBatch`.
 * The old name was misleading once it started being used
 * for hashes too.
 */
const findDuplicateUrlInBatch = findDuplicateInBatch;

/*
 * Returns the existing row (or null) whose url /
 * thumbnailUrl / contentHash collides with the given record,
 * scoped to the same product.
 */
async function findExistingDuplicate(record, { transaction, excludeId } = {}) {
  const productId = record?.productId;
  if (!productId) return null;

  const or = [];

  if (typeof record.url === "string" && record.url) {
    or.push({ url: canonicalizeUrl(record.url) });
  }

  if (typeof record.thumbnailUrl === "string" && record.thumbnailUrl) {
    or.push({
      thumbnailUrl: canonicalizeUrl(record.thumbnailUrl),
    });
  }

  if (typeof record.contentHash === "string" && record.contentHash) {
    or.push({ contentHash: record.contentHash.toLowerCase() });
  }

  if (or.length === 0) return null;

  const where = {
    productId,
    [Op.or]: or,
  };

  if (excludeId) {
    where.id = { [Op.ne]: excludeId };
  }

  const existing = await ProductMedia.findOne({
    where,
    transaction,
  });

  if (!existing) return null;

  const existingUrl =
    typeof existing.url === "string"
      ? canonicalizeUrl(existing.url)
      : null;
  const existingThumb =
    typeof existing.thumbnailUrl === "string"
      ? canonicalizeUrl(existing.thumbnailUrl)
      : null;
  const existingHash =
    typeof existing.contentHash === "string"
      ? existing.contentHash.toLowerCase()
      : null;

  if (
    existingUrl &&
    typeof record.url === "string" &&
    canonicalizeUrl(record.url) === existingUrl
  ) {
    return {
      kind: "url",
      existingId: existing.id,
      existingUrl: existing.url,
      incomingUrl: record.url,
    };
  }

  if (
    existingThumb &&
    typeof record.thumbnailUrl === "string" &&
    canonicalizeUrl(record.thumbnailUrl) === existingThumb
  ) {
    return {
      kind: "thumbnail",
      existingId: existing.id,
      existingUrl: existing.thumbnailUrl,
      incomingUrl: record.thumbnailUrl,
    };
  }

  if (
    existingHash &&
    typeof record.contentHash === "string" &&
    record.contentHash.toLowerCase() === existingHash
  ) {
    return {
      kind: "contentHash",
      existingId: existing.id,
      existingHash: existing.contentHash,
      incomingHash: record.contentHash,
    };
  }

  return null;
}

/* =============================================================
   BEFORE CREATE
   Prevent exceeding media limit + duplicate URL on the SAME
   product. Same URL on a DIFFERENT product is fine.

   ⚠️  Not race-safe. Two concurrent creates can both pass
       the count check. See the RACE CONDITION WARNING at
       the top of this file for the DB-level fix.
============================================================= */
ProductMedia.addHook(
  "beforeCreate",
  async (media, options) => {
    if (!media.productId || !media.type) {
      return;
    }

    /* Media limit */
    const limit = MAX_MEDIA_PER_TYPE[media.type];

    if (limit) {
      const existingCount = await ProductMedia.count({
        where: {
          productId: media.productId,
          type: media.type,
        },
        transaction: options?.transaction,
      });

      if (existingCount >= limit) {
        throw new Error(getMediaLimitMessage(media.type, limit));
      }
    }

    /* Duplicate URL / thumbnail / hash on the SAME product */
    const duplicate = await findExistingDuplicate(media, {
      transaction: options?.transaction,
    });

    if (duplicate) {
      if (duplicate.kind === "url") {
        throw new Error(
          getDuplicateUrlMessage("url", duplicate.existingUrl)
        );
      }

      if (duplicate.kind === "thumbnail") {
        throw new Error(
          getDuplicateUrlMessage("thumbnail", duplicate.existingUrl)
        );
      }

      if (duplicate.kind === "contentHash") {
        throw new Error(
          getDuplicateHashMessage(duplicate.existingHash)
        );
      }
    }
  }
);

/* =============================================================
   BEFORE BULK CREATE
   ---------------------------------------------------------
   Custom option:
     options.validateMainImage (boolean)
       When true, every product represented in the batch
       MUST end up with a MAIN_IMAGE (either from the
       batch itself or already in the DB). Throws if a
       product in the batch has neither.
       NOTE: This option is honoured ONLY by bulkCreate.
       `create()` does not honour it — call
       `ProductMedia.hasMainImage()` yourself if you
       need the same policy for single creates.
============================================================= */
ProductMedia.addHook(
  "beforeBulkCreate",
  async (records, options) => {
    if (!Array.isArray(records) || records.length === 0) {
      return;
    }

    /* 1. IN-BATCH DUPLICATES (fail-fast, no DB queries) */
    const dupUrl = findDuplicateInBatch(records, "url");
    if (dupUrl) {
      throw new Error(getDuplicateUrlMessage("url", dupUrl.value));
    }

    const dupThumb = findDuplicateInBatch(records, "thumbnailUrl");
    if (dupThumb) {
      throw new Error(
        getDuplicateUrlMessage("thumbnail", dupThumb.value)
      );
    }

    const dupHash = findDuplicateInBatch(records, "contentHash");
    if (dupHash) {
      throw new Error(getDuplicateHashMessage(dupHash.value));
    }

    /* 2. MEDIA LIMITS (existing DB count + batch increments) */
    const counters = {};

    for (const media of records) {
      if (!media.productId || !media.type) continue;

      const limit = MAX_MEDIA_PER_TYPE[media.type];
      if (!limit) continue;

      const key = `${media.productId}:${media.type}`;

      if (counters[key] === undefined) {
        counters[key] = await ProductMedia.count({
          where: {
            productId: media.productId,
            type: media.type,
          },
          transaction: options?.transaction,
        });
      }

      counters[key] += 1;

      if (counters[key] > limit) {
        throw new Error(getMediaLimitMessage(media.type, limit));
      }
    }

    /* 3. CROSS-ROW DUPLICATE CHECK (DB), per product */
    const batchUrls = new Set();
    const batchThumbs = new Set();
    const batchHashes = new Set();

    for (const media of records) {
      if (!media.productId) continue;

      const url =
        typeof media.url === "string"
          ? canonicalizeUrl(media.url)
          : null;
      const thumb =
        typeof media.thumbnailUrl === "string"
          ? canonicalizeUrl(media.thumbnailUrl)
          : null;
      const hash =
        typeof media.contentHash === "string"
          ? media.contentHash.toLowerCase()
          : null;

      const urlKey = url ? `${media.productId}::${url}` : null;
      const thumbKey = thumb
        ? `${media.productId}::${thumb}`
        : null;
      const hashKey = hash
        ? `${media.productId}::${hash}`
        : null;

      if (urlKey) {
        if (batchUrls.has(urlKey)) {
          throw new Error(
            getDuplicateUrlMessage("url", media.url)
          );
        }

        const exists = await ProductMedia.findOne({
          where: {
            productId: media.productId,
            url,
          },
          attributes: ["id"],
          transaction: options?.transaction,
        });

        if (exists) {
          throw new Error(
            getDuplicateUrlMessage("url", media.url)
          );
        }

        batchUrls.add(urlKey);
      }

      if (thumbKey) {
        if (batchThumbs.has(thumbKey)) {
          throw new Error(
            getDuplicateUrlMessage("thumbnail", media.thumbnailUrl)
          );
        }

        const exists = await ProductMedia.findOne({
          where: {
            productId: media.productId,
            thumbnailUrl: thumb,
          },
          attributes: ["id"],
          transaction: options?.transaction,
        });

        if (exists) {
          throw new Error(
            getDuplicateUrlMessage("thumbnail", media.thumbnailUrl)
          );
        }

        batchThumbs.add(thumbKey);
      }

      if (hashKey) {
        if (batchHashes.has(hashKey)) {
          throw new Error(
            getDuplicateHashMessage(media.contentHash)
          );
        }

        const exists = await ProductMedia.findOne({
          where: {
            productId: media.productId,
            contentHash: hash,
          },
          attributes: ["id"],
          transaction: options?.transaction,
        });

        if (exists) {
          throw new Error(
            getDuplicateHashMessage(media.contentHash)
          );
        }

        batchHashes.add(hashKey);
      }
    }

    /* 4. OPTIONAL MAIN_IMAGE ENFORCEMENT */
    if (options && options.validateMainImage === true) {
      const productsInBatch = new Set();

      for (const media of records) {
        if (media && media.productId) {
          productsInBatch.add(media.productId);
        }
      }

      for (const productId of productsInBatch) {
        const batchHasMainImage = records.some(
          (media) =>
            media &&
            media.productId === productId &&
            media.type === "MAIN_IMAGE"
        );

        if (batchHasMainImage) continue;

        const existingMainImage = await ProductMedia.count({
          where: {
            productId,
            type: "MAIN_IMAGE",
          },
          transaction: options?.transaction,
        });

        if (existingMainImage === 0) {
          throw new Error(getMainImageRequiredMessage());
        }
      }
    }
  }
);

/* =============================================================
   BEFORE UPDATE
============================================================= */
ProductMedia.addHook(
  "beforeUpdate",
  async (media, options) => {
    const changedProduct = media.changed("productId");
    const changedType = media.changed("type");
    const changedUrl = media.changed("url");
    const changedThumb = media.changed("thumbnailUrl");
    const changedHash = media.changed("contentHash");

    if (!media.productId || !media.type) {
      return;
    }

    /* Media type / product change → recheck limit */
    if (changedProduct || changedType) {
      const limit = MAX_MEDIA_PER_TYPE[media.type];

      if (limit) {
        const existingCount = await ProductMedia.count({
          where: {
            productId: media.productId,
            type: media.type,
            id: { [Op.ne]: media.id },
          },
          transaction: options?.transaction,
        });

        if (existingCount >= limit) {
          throw new Error(getMediaLimitMessage(media.type, limit));
        }
      }
    }

    /* URL / thumbnail / hash change → recheck duplicates */
    if (changedUrl || changedThumb || changedHash) {
      const duplicate = await findExistingDuplicate(media, {
        transaction: options?.transaction,
        excludeId: media.id,
      });

      if (duplicate) {
        if (duplicate.kind === "url") {
          throw new Error(
            getDuplicateUrlMessage("url", duplicate.existingUrl)
          );
        }

        if (duplicate.kind === "thumbnail") {
          throw new Error(
            getDuplicateUrlMessage("thumbnail", duplicate.existingUrl)
          );
        }

        if (duplicate.kind === "contentHash") {
          throw new Error(
            getDuplicateHashMessage(duplicate.existingHash)
          );
        }
      }
    }
  }
);

/* =============================================================
   STATIC HELPER — REQUIRE MAIN_IMAGE FOR PRODUCT
============================================================= */
ProductMedia.requireMainImageForProduct =
  async function requireMainImageForProduct(
    productId,
    { transaction } = {}
  ) {
    if (!productId) {
      throw new Error("productId is required.");
    }

    const count = await ProductMedia.count({
      where: {
        productId,
        type: "MAIN_IMAGE",
      },
      transaction,
    });

    if (count === 0) {
      throw new Error(getMainImageRequiredMessage());
    }

    if (count > 1) {
      throw new Error("Only one MAIN_IMAGE is allowed per product.");
    }

    return true;
  };

/* =============================================================
   STATIC HELPER — HAS MAIN_IMAGE
============================================================= */
ProductMedia.hasMainImage = async function hasMainImage(
  productId,
  { transaction } = {}
) {
  if (!productId) return false;

  const count = await ProductMedia.count({
    where: {
      productId,
      type: "MAIN_IMAGE",
    },
    transaction,
  });

  return count > 0;
};

/* =============================================================
   STATIC HELPER — COUNT BY TYPE
============================================================= */
ProductMedia.countByType = async function countByType(
  productId,
  { transaction } = {}
) {
  if (!productId) {
    return {
      MAIN_IMAGE: 0,
      GALLERY_IMAGE: 0,
      VIDEO: 0,
      VIDEO_THUMBNAIL: 0,
    };
  }

  const rows = await ProductMedia.findAll({
    attributes: [
      "type",
      [sequelize.fn("COUNT", sequelize.col("type")), "count"],
    ],
    where: { productId },
    group: ["type"],
    raw: true,
    transaction,
  });

  const result = {
    MAIN_IMAGE: 0,
    GALLERY_IMAGE: 0,
    VIDEO: 0,
    VIDEO_THUMBNAIL: 0,
  };

  for (const row of rows) {
    if (row && row.type in result) {
      result[row.type] = Number(row.count) || 0;
    }
  }

  return result;
};

/* =============================================================
   STATIC HELPER — FIND DUPLICATE URL ON PRODUCT
   ---------------------------------------------------------
   Returns the existing row (or null) whose url or
   thumbnailUrl matches the given value, scoped to this product.
============================================================= */
ProductMedia.findDuplicateUrl = async function findDuplicateUrl(
  productId,
  { url, thumbnailUrl, excludeId, transaction } = {}
) {
  if (!productId) return null;

  const or = [];

  if (typeof url === "string" && url.trim()) {
    or.push({ url: canonicalizeUrl(url) });
  }

  if (typeof thumbnailUrl === "string" && thumbnailUrl.trim()) {
    or.push({ thumbnailUrl: canonicalizeUrl(thumbnailUrl) });
  }

  if (or.length === 0) return null;

  const where = { productId, [Op.or]: or };

  if (excludeId) {
    where.id = { [Op.ne]: excludeId };
  }

  return ProductMedia.findOne({ where, transaction });
};

/* =============================================================
   STATIC HELPER — HAS DUPLICATE URL
============================================================= */
ProductMedia.hasDuplicateUrl = async function hasDuplicateUrl(
  productId,
  options = {}
) {
  const found = await ProductMedia.findDuplicateUrl(
    productId,
    options
  );

  return Boolean(found);
};

/* =============================================================
   STATIC HELPER — FIND DUPLICATE CONTENT HASH
============================================================= */
ProductMedia.findDuplicateContentHash =
  async function findDuplicateContentHash(
    productId,
    { contentHash, excludeId, transaction } = {}
  ) {
    if (!productId || !contentHash) return null;

    const where = {
      productId,
      contentHash: String(contentHash).trim().toLowerCase(),
    };

    if (excludeId) {
      where.id = { [Op.ne]: excludeId };
    }

    return ProductMedia.findOne({ where, transaction });
  };

/* =============================================================
   EXPORT
============================================================= */
module.exports = ProductMedia;

/* =============================================================
   CONSTANT / HELPER EXPORTS
============================================================= */
module.exports.MEDIA_TYPES = MEDIA_TYPES;
module.exports.MAX_MEDIA_PER_TYPE = MAX_MEDIA_PER_TYPE;
module.exports.getMediaLimitMessage = getMediaLimitMessage;
module.exports.getMainImageRequiredMessage =
  getMainImageRequiredMessage;
module.exports.getDuplicateUrlMessage = getDuplicateUrlMessage;
module.exports.getDuplicateHashMessage = getDuplicateHashMessage;
module.exports.canonicalizeUrl = canonicalizeUrl;
module.exports.isValidMediaUrl = isValidMediaUrl;
module.exports.findDuplicateInBatch = findDuplicateInBatch;
module.exports.findDuplicateUrlInBatch = findDuplicateUrlInBatch;
module.exports.findExistingDuplicate = findExistingDuplicate;