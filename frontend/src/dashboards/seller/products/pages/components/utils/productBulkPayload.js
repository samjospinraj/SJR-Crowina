/* =========================================================
   src/pages/seller/product/utils/productBulkPayload.js
   Builds the array payload for POST /api/seller/products/bulk
   ---------------------------------------------------------
   FIXES IN THIS REVISION
   ---------------------------------------------------------
   • mapBulkResponse unwraps `data.data.results` when the
     server double-wraps the response.
   • normaliseFailedEntry unwraps `entry.error.message`.
========================================================= */

import { buildProductPayload } from "./productPayload";

const MAX_BULK_PRODUCTS = 50;

const isPlainObject = (v) =>
  v !== null && typeof v === "object" && !Array.isArray(v);

const safeArray = (v) => (Array.isArray(v) ? v : []);
const safeObject = (v) => (isPlainObject(v) ? v : {});

const coerceStringOrNull = (v) => {
  if (v === null || v === undefined) return null;
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (isPlainObject(v) && typeof v.message === "string") return v.message;
  return null;
};

export function buildBulkProductPayload({
  forms,
  mediaList = [],
  isDraft = false,
} = {}) {
  const safeForms = safeArray(forms);
  const safeMedia = safeArray(mediaList);

  if (safeForms.length === 0) {
    return { items: [], products: [], indexMap: [], count: 0 };
  }

  if (safeForms.length > MAX_BULK_PRODUCTS) {
    const err = new Error(
      `A maximum of ${MAX_BULK_PRODUCTS} products can be bulk-created in one request.`
    );
    err.code = "BULK_LIMIT_EXCEEDED";
    err.max = MAX_BULK_PRODUCTS;
    err.actual = safeForms.length;
    throw err;
  }

  const items = [];
  const products = [];
  const indexMap = [];

  for (let i = 0; i < safeForms.length; i += 1) {
    const raw = safeForms[i];

    if (!isPlainObject(raw)) {
      const err = new Error(`Row ${i + 1} is not a valid product form.`);
      err.code = "INVALID_BULK_ROW";
      err.index = i;
      throw err;
    }

    const media = isPlainObject(safeMedia[i])
      ? safeMedia[i]
      : isPlainObject(raw.media)
      ? raw.media
      : {};

    const fullPayload = buildProductPayload({ form: raw, media, isDraft });
    const product = isPlainObject(fullPayload?.product) ? fullPayload.product : {};

    items.push({ ...fullPayload, product });
    products.push(product);
    indexMap.push(i);
  }

  return { items, products, indexMap, count: items.length };
}

const ID_PRECEDENCE_KEYS = ["id", "_id"];

const pickId = (obj) => {
  if (!isPlainObject(obj)) return null;
  for (const key of ID_PRECEDENCE_KEYS) {
    const v = obj[key];
    if (typeof v === "string" && v.length > 0) return v;
    if (typeof v === "number") return v;
  }
  return null;
};

const extractId = (entry) => {
  if (!isPlainObject(entry)) return null;
  if (isPlainObject(entry.product)) {
    const id = pickId(entry.product);
    if (id !== null) return id;
  }
  if (isPlainObject(entry.data)) {
    const id = pickId(entry.data);
    if (id !== null) return id;
  }
  return pickId(entry);
};

const resolveProduct = (entry) => {
  if (!isPlainObject(entry)) return null;
  if (isPlainObject(entry.product)) return entry.product;
  if (isPlainObject(entry.data)) return entry.data;
  return entry;
};

const pickIndex = (entry, fallback) => {
  if (!isPlainObject(entry)) return fallback;
  if (typeof entry.index === "number") return entry.index;
  if (typeof entry.originalIndex === "number") return entry.originalIndex;
  if (isPlainObject(entry.product) && typeof entry.product.index === "number") {
    return entry.product.index;
  }
  return fallback;
};

const normaliseCreatedEntry = (entry, fallbackIndex) => {
  if (!isPlainObject(entry)) {
    return {
      raw: entry,
      index: fallbackIndex,
      product: null,
      id: null,
      success: false,
    };
  }

  const product = resolveProduct(entry);
  const index = pickIndex(entry, fallbackIndex);
  const id = extractId(entry);

  return {
    ...entry,
    raw: entry,
    index,
    product,
    id,
    success: entry.success !== false,
  };
};

/* ✅ FIX: unwrap `entry.error.message` */
const normaliseFailedEntry = (entry, fallbackIndex) => {
  if (!isPlainObject(entry)) {
    return {
      index: fallbackIndex,
      message: coerceStringOrNull(entry) || "Failed to create product.",
      code: "BULK_ROW_FAILED",
    };
  }

  const message =
    coerceStringOrNull(entry.message) ||
    coerceStringOrNull(entry.error) ||
    (isPlainObject(entry.error)
      ? coerceStringOrNull(entry.error.message)
      : null) ||
    coerceStringOrNull(entry.reason) ||
    "Failed to create product.";

  return {
    ...entry,
    index: pickIndex(entry, fallbackIndex),
    message,
    code:
      typeof entry.code === "string" && entry.code.length > 0
        ? entry.code
        : "BULK_ROW_FAILED",
  };
};

const partitionResults = (results) => {
  const created = [];
  const failed = [];

  safeArray(results).forEach((entry, i) => {
    if (!isPlainObject(entry)) {
      failed.push({ index: i, message: "Invalid bulk result entry." });
      return;
    }

    if (entry.success === false) {
      failed.push(entry);
    } else if (isPlainObject(entry.product) || entry.success === true) {
      created.push(entry);
    } else {
      failed.push(entry);
    }
  });

  return { created, failed };
};

export function mapBulkResponse(payload) {
  /* ✅ FIX: handle double-wrapped response */
  let root = safeObject(payload?.data ?? payload ?? {});
  if (isPlainObject(root.data) && !root.results && !root.created && !root.items && !root.products) {
    root = safeObject(root.data);
  }

  let rawCreated = safeArray(
    root.created ?? root.items ?? root.products ?? null
  );
  let rawFailed = safeArray(root.failed ?? root.errors ?? null);

  if (rawCreated.length === 0 && rawFailed.length === 0) {
    const results = safeArray(root.results);
    if (results.length > 0) {
      const partitioned = partitionResults(results);
      rawCreated = partitioned.created;
      rawFailed = partitioned.failed;
    }
  }

  const created = rawCreated.map((entry, i) => normaliseCreatedEntry(entry, i));
  const failed = rawFailed.map((entry, i) => normaliseFailedEntry(entry, i));

  const createdCount =
    Number.isFinite(root.createdCount) && root.createdCount >= 0
      ? Number(root.createdCount)
      : created.length;

  const failedCount =
    Number.isFinite(root.failedCount) && root.failedCount >= 0
      ? Number(root.failedCount)
      : failed.length;

  const total =
    Number.isFinite(root.total) && root.total >= 0
      ? Number(root.total)
      : createdCount + failedCount;

  return {
    created,
    failed,
    createdCount,
    failedCount,
    total,
    allSucceeded: failedCount === 0 && createdCount > 0,
    anySucceeded: createdCount > 0,
    message:
      coerceStringOrNull(root.message) ||
      coerceStringOrNull(payload?.message) ||
      null,
    raw: root,
  };
}

export { MAX_BULK_PRODUCTS };