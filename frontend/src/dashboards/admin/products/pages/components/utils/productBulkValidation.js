/* =========================================================
   src/pages/seller/product/utils/productBulkValidation.js
   Aggregates validateProduct() across N rows.
   ---------------------------------------------------------
   FIXES IN THIS REVISION
   ---------------------------------------------------------
   • firstMessage includes the row number: "Row 3: ...".
   • flatList entries carry rowIndex, rowNumber, and the
     original error entry (spread) so downstream consumers
     can read any extra fields validateProduct adds.
   • result.list is coerced to an array (never trusts shape).
   • Non-plain-object forms produce a specific INVALID_ROW
     error instead of a generic missing-field error.
   • Crash-recovery branch includes the underlying error
     message for diagnostics.
   • Hard cap at MAX_BULK_PRODUCTS (matches the backend).
   • Adds aggregates: invalidRowCount, validRowCount,
     errorCount, sectionCounts.
   • Adds getRowByIndex helper.
   • scopeRowErrors documented as returning row-scoped paths
     (e.g. "basic.name", not "rows.3.basic.name").
========================================================= */

import { validateProduct } from "./productValidation";

/* =========================================================
   CONSTANTS
========================================================= */

/* Must match MAX_BULK_PRODUCTS in productController.js and
   MAX_BULK_PRODUCTS in productBulkPayload.js. */
const MAX_BULK_PRODUCTS = 50;

/* =========================================================
   SAFE HELPERS
========================================================= */

const safeArray = (v) => (Array.isArray(v) ? v : []);

const isPlainObject = (v) =>
  v !== null && typeof v === "object" && !Array.isArray(v);

/* =========================================================
   ROW BUILDER
   ---------------------------------------------------------
   Produces a single row report. Never throws.
========================================================= */

const buildRowReport = (form, media, index) => {
  /* ---- Shape guard ---- */
  if (!isPlainObject(form)) {
    const message = `Row ${index + 1} is not a valid product form.`;
    return {
      index,
      rowNumber: index + 1,
      isValid: false,
      errors: { _row: message },
      list: [
        {
          path: "_row",
          section: "row",
          label: `Row ${index + 1}`,
          message,
          code: "INVALID_ROW",
        },
      ],
    };
  }

  /* ---- Validate ---- */
  let result;

  try {
    result = validateProduct({ form, media });
  } catch (err) {
    const detail =
      (err && typeof err.message === "string" && err.message) ||
      "Unknown error";

    const message = `Row ${index + 1} validation crashed: ${detail}`;

    return {
      index,
      rowNumber: index + 1,
      isValid: false,
      errors: { _row: message },
      list: [
        {
          path: "_row",
          section: "row",
          label: `Row ${index + 1}`,
          message,
          code: "ROW_VALIDATION_CRASH",
        },
      ],
    };
  }

  const isValid = Boolean(result?.isValid);
  const errors = isPlainObject(result?.errors) ? result.errors : {};
  const list = safeArray(result?.list);

  return {
    index,
    rowNumber: index + 1,
    isValid,
    errors,
    list,
  };
};

/* =========================================================
   PUBLIC VALIDATOR
========================================================= */

/**
 * @param {object} opts
 * @param {Array<object>} opts.forms
 * @param {Array<object>} [opts.mediaList]
 * @param {boolean} [opts.skipValidation]  When true, returns "all valid".
 * @returns {{
 *   isValid: boolean,
 *   rows: Array<{
 *     index: number,
 *     rowNumber: number,
 *     isValid: boolean,
 *     errors: object,
 *     list: Array<object>
 *   }>,
 *   flatList: Array<{
 *     rowIndex: number,
 *     rowNumber: number,
 *     path: string,
 *     section: string,
 *     label: string,
 *     message: string,
 *     [key: string]: any
 *   }>,
 *   firstMessage: string | null,
 *   invalidRowCount: number,
 *   validRowCount: number,
 *   errorCount: number,
 *   sectionCounts: Record<string, number>
 * }}
 */
export function validateBulkProducts({
  forms,
  mediaList = [],
  skipValidation = false,
} = {}) {
  const safeForms = safeArray(forms);
  const safeMedia = safeArray(mediaList);

  /* ---- Hard cap ---- */
  if (safeForms.length > MAX_BULK_PRODUCTS) {
    const message = `A maximum of ${MAX_BULK_PRODUCTS} products can be validated at once.`;
    return {
      isValid: false,
      rows: [],
      flatList: [
        {
          rowIndex: -1,
          rowNumber: 0,
          path: "forms",
          section: "batch",
          label: "Batch",
          message,
          code: "BULK_LIMIT_EXCEEDED",
        },
      ],
      firstMessage: message,
      invalidRowCount: 0,
      validRowCount: 0,
      errorCount: 1,
      sectionCounts: { batch: 1 },
    };
  }

  /* ---- Fast-exit: caller explicitly disabled validation ---- */
  if (skipValidation) {
    const rows = safeForms.map((_, i) => ({
      index: i,
      rowNumber: i + 1,
      isValid: true,
      errors: {},
      list: [],
    }));

    return {
      isValid: true,
      rows,
      flatList: [],
      firstMessage: null,
      invalidRowCount: 0,
      validRowCount: rows.length,
      errorCount: 0,
      sectionCounts: {},
    };
  }

  /* ---- Empty batch ---- */
  if (safeForms.length === 0) {
    return {
      isValid: true,
      rows: [],
      flatList: [],
      firstMessage: null,
      invalidRowCount: 0,
      validRowCount: 0,
      errorCount: 0,
      sectionCounts: {},
    };
  }

  /* ---- Validate each row ---- */
  const rows = [];
  const flatList = [];
  const sectionCounts = {};
  let invalidRowCount = 0;

  for (let i = 0; i < safeForms.length; i += 1) {
    const rawForm = safeForms[i];

    /* Prefer a parallel mediaList entry; otherwise fall
       back to the media embedded inside the form. */
    const media = isPlainObject(safeMedia[i])
      ? safeMedia[i]
      : isPlainObject(rawForm?.media)
      ? rawForm.media
      : {};

    const report = buildRowReport(rawForm, media, i);
    rows.push(report);

    if (!report.isValid) {
      invalidRowCount += 1;

      for (const entry of report.list) {
        const section =
          typeof entry?.section === "string" && entry.section.length > 0
            ? entry.section
            : "unknown";

        sectionCounts[section] = (sectionCounts[section] || 0) + 1;

        /* Spread the original entry first so any extra fields
           survive, then override the row-scoped ones. */
        flatList.push({
          ...entry,
          rowIndex: i,
          rowNumber: i + 1,
          section,
          path:
            typeof entry?.path === "string" && entry.path.length > 0
              ? entry.path
              : "_row",
          label:
            typeof entry?.label === "string" && entry.label.length > 0
              ? entry.label
              : `Row ${i + 1}`,
          message:
            typeof entry?.message === "string" && entry.message.length > 0
              ? entry.message
              : "Validation failed.",
        });
      }
    }
  }

  const isValid = flatList.length === 0;

  /* ---- First message — prefixed with the row number ---- */
  const first = flatList[0] || null;

  const firstMessage = first
    ? first.rowNumber > 0
      ? `Row ${first.rowNumber}: ${first.message}`
      : first.message
    : null;

  return {
    isValid,
    rows,
    flatList,
    firstMessage,
    invalidRowCount,
    validRowCount: rows.length - invalidRowCount,
    errorCount: flatList.length,
    sectionCounts,
  };
}

/* =========================================================
   SCOPED HELPERS
========================================================= */

/**
 * Returns the raw error map for a single row, keyed by the
 * same paths the single-product validator uses (e.g.
 * "basic.name", "variants.0.sku"). NOT prefixed with the row
 * index — the caller already knows which row they asked for.
 */
export function scopeRowErrors(rows, rowIndex) {
  const row = safeArray(rows).find((r) => r.index === rowIndex);
  return isPlainObject(row?.errors) ? row.errors : {};
}

/**
 * Returns the full row report object, or null when not found.
 */
export function getRowByIndex(rows, rowIndex) {
  return safeArray(rows).find((r) => r.index === rowIndex) || null;
}

/**
 * Groups flat errors by their section name.
 * Useful for rendering a per-section badge count.
 */
export function groupFlatErrorsBySection(flatList) {
  const out = {};
  for (const entry of safeArray(flatList)) {
    const section =
      typeof entry?.section === "string" && entry.section.length > 0
        ? entry.section
        : "unknown";
    if (!out[section]) out[section] = [];
    out[section].push(entry);
  }
  return out;
}

/**
 * Groups flat errors by row index.
 * Useful for rendering a per-row error count badge.
 */
export function groupFlatErrorsByRow(flatList) {
  const out = {};
  for (const entry of safeArray(flatList)) {
    const row = Number.isInteger(entry?.rowIndex) ? entry.rowIndex : -1;
    if (!out[row]) out[row] = [];
    out[row].push(entry);
  }
  return out;
}

/* =========================================================
   EXPORTS
========================================================= */

export { MAX_BULK_PRODUCTS };
export default validateBulkProducts;