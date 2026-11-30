"use strict";

/* =========================================================
   SJR CROWNIA
   PRODUCT SPECIFICATION CONTROLLER

   FILE:
   src/controllers/seller/product/productSpecificationController.js

   RESPONSIBILITY
   ---------------------------------------------------------
   • Replace all product specifications
   • List product specifications
   • Delete a single specification
   • Validate seller authentication
   • Validate product/specification UUID v4
   • Validate required (*) fields
   • Validate min/max limits
   • Validate strict data types
   • Reject unknown/client-controlled fields
   • Normalize safe string fields
   • Validate every specification
   • Prevent duplicate specifications
   • Prevent oversized payloads
   • Verify seller owns product
   • Handle Sequelize errors safely
   ========================================================= */

const { isUUID } = require("validator");

const Product = require("../../../models/seller/product/Product");
const ProductSpecification = require("../../../models/seller/product/ProductSpecification");

const {
  replaceMany,
  deleteChild,
} = require("../../../services/seller/product/productChildService");

const {
  validateSpecificationPayload,
} = require("../../../validators/seller/product/productSpecificationValidator");

/* =========================================================
   CONSTANTS
   ========================================================= */

/*
 * Maximum number of specifications per product.
 */
const MAX_SPECIFICATIONS = 100;

/*
 * Specification group:
 * optional
 */
const GROUP_MIN_LENGTH = 2;
const GROUP_MAX_LENGTH = 100;

/*
 * Specification key:
 * required (*)
 */
const KEY_MIN_LENGTH = 2;
const KEY_MAX_LENGTH = 120;

/*
 * Specification value:
 * required (*)
 */
const VALUE_MIN_LENGTH = 1;
const VALUE_MAX_LENGTH = 5000;

/*
 * Sort order:
 * required (*)
 */
const SORT_ORDER_MIN = 0;
const SORT_ORDER_MAX = 1000;

/*
 * Only these fields are accepted from the client.
 *
 * Required:
 *   key*
 *   value*
 *   sortOrder*
 *
 * Optional:
 *   group
 */
const ALLOWED_FIELDS = new Set([
  "group",
  "key",
  "value",
  "sortOrder",
]);

/*
 * These fields must NEVER be supplied by the client.
 */
const PROTECTED_FIELDS = new Set([
  "id",
  "specificationId",
  "productId",
  "sellerId",
  "seller",
  "sellerInfo",
  "createdBy",
  "updatedBy",
  "createdAt",
  "updatedAt",
  "deletedAt",
]);

/* =========================================================
   SELLER ID
   ---------------------------------------------------------
   Seller ID MUST come from authenticated server-side
   authentication data.

   NEVER trust sellerId from req.body.
   ========================================================= */

const getSellerId = (req) =>
  req.seller?.id ||
  req.seller?.sellerId ||
  req.user?.id ||
  req.user?.sellerId ||
  req.auth?.id ||
  req.auth?.sellerId ||
  null;

/* =========================================================
   PLAIN OBJECT CHECK
   ========================================================= */

const isPlainObject = (value) =>
  value !== null &&
  typeof value === "object" &&
  !Array.isArray(value);

/* =========================================================
   PRODUCT ID VALIDATION
   ========================================================= */

const validateProductId = (productId) => {
  if (
    productId === undefined ||
    productId === null ||
    productId === ""
  ) {
    return {
      valid: false,
      message: "Product ID is required.",
      code: "PRODUCT_ID_REQUIRED",
    };
  }

  if (
    typeof productId !== "string" ||
    !isUUID(productId, 4)
  ) {
    return {
      valid: false,
      message: "Invalid product ID. A UUID v4 is required.",
      code: "INVALID_PRODUCT_ID",
    };
  }

  return {
    valid: true,
  };
};

/* =========================================================
   SPECIFICATION ID VALIDATION
   ========================================================= */

const validateSpecificationId = (id) => {
  if (
    id === undefined ||
    id === null ||
    id === ""
  ) {
    return {
      valid: false,
      message: "Specification ID is required.",
      code: "SPECIFICATION_ID_REQUIRED",
    };
  }

  if (
    typeof id !== "string" ||
    !isUUID(id, 4)
  ) {
    return {
      valid: false,
      message:
        "Invalid specification ID. A UUID v4 is required.",
      code: "INVALID_SPECIFICATION_ID",
    };
  }

  return {
    valid: true,
  };
};

/* =========================================================
   STRING NORMALIZER
   ========================================================= */

const normalizeString = (value) => {
  if (value === undefined || value === null) {
    return value;
  }

  if (typeof value !== "string") {
    return value;
  }

  return value
    .trim()
    .replace(/\s+/g, " ");
};

/* =========================================================
   EMPTY STRING CHECK
   ========================================================= */

const isBlankString = (value) =>
  typeof value === "string" &&
  value.trim().length === 0;

/* =========================================================
   VALIDATE OBJECT FIELDS
   ---------------------------------------------------------
   Reject:
   • protected fields
   • unknown fields
   ========================================================= */

const validateSpecificationFields = (item) => {
  if (!isPlainObject(item)) {
    return {
      valid: false,
      errors: [
        "Each specification must be a valid object.",
      ],
    };
  }

  const errors = [];

  for (const field of Object.keys(item)) {
    if (PROTECTED_FIELDS.has(field)) {
      errors.push(
        `Field "${field}" is protected and cannot be supplied by the client.`
      );
      continue;
    }

    if (!ALLOWED_FIELDS.has(field)) {
      errors.push(
        `Unknown specification field "${field}".`
      );
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
};

/* =========================================================
   REQUIRED FIELD VALIDATION
   ---------------------------------------------------------
   Required:
   • key*
   • value*
   • sortOrder*
   ========================================================= */

const validateRequiredFields = (item) => {
  const errors = [];

  /*
   * key*
   */
  if (
    item.key === undefined ||
    item.key === null ||
    item.key === "" ||
    isBlankString(item.key)
  ) {
    errors.push({
      field: "key",
      rule: "required",
      message: "Specification key is required.",
      code: "SPECIFICATION_KEY_REQUIRED",
    });
  }

  /*
   * value*
   */
  if (
    item.value === undefined ||
    item.value === null ||
    item.value === "" ||
    isBlankString(item.value)
  ) {
    errors.push({
      field: "value",
      rule: "required",
      message: "Specification value is required.",
      code: "SPECIFICATION_VALUE_REQUIRED",
    });
  }

  /*
   * sortOrder*
   *
   * IMPORTANT:
   * 0 is valid.
   */
  if (
    item.sortOrder === undefined ||
    item.sortOrder === null ||
    item.sortOrder === ""
  ) {
    errors.push({
      field: "sortOrder",
      rule: "required",
      message: "Specification sortOrder is required.",
      code: "SPECIFICATION_SORT_ORDER_REQUIRED",
    });
  }

  return errors;
};

/* =========================================================
   STRING FIELD TYPE VALIDATION
   ========================================================= */

const validateStringField = (
  value,
  field,
  options = {}
) => {
  const {
    required = false,
    min = null,
    max = null,
  } = options;

  const errors = [];

  if (
    value === undefined ||
    value === null
  ) {
    if (required) {
      errors.push({
        field,
        rule: "required",
        message: `${field} is required.`,
        code: `${field.toUpperCase()}_REQUIRED`,
      });
    }

    return errors;
  }

  if (typeof value !== "string") {
    errors.push({
      field,
      rule: "type",
      expected: "string",
      actual: typeof value,
      message: `${field} must be a string.`,
      code: `${field.toUpperCase()}_INVALID_TYPE`,
    });

    return errors;
  }

  const normalized = value.trim();

  if (required && normalized.length === 0) {
    errors.push({
      field,
      rule: "required",
      message: `${field} cannot be empty.`,
      code: `${field.toUpperCase()}_REQUIRED`,
    });

    return errors;
  }

  if (
    min !== null &&
    normalized.length < min
  ) {
    errors.push({
      field,
      rule: "minLength",
      min,
      actual: normalized.length,
      message:
        `${field} must contain at least ${min} characters.`,
      code: `${field.toUpperCase()}_MIN_LENGTH`,
    });
  }

  if (
    max !== null &&
    normalized.length > max
  ) {
    errors.push({
      field,
      rule: "maxLength",
      max,
      actual: normalized.length,
      message:
        `${field} must not exceed ${max} characters.`,
      code: `${field.toUpperCase()}_MAX_LENGTH`,
    });
  }

  return errors;
};

/* =========================================================
   SORT ORDER VALIDATION
   ---------------------------------------------------------
   Required (*)
   Strict integer
   No numeric strings
   Min 0
   Max 1000
   ========================================================= */

const validateSortOrder = (value) => {
  const errors = [];

  if (
    value === undefined ||
    value === null ||
    value === ""
  ) {
    return [
      {
        field: "sortOrder",
        rule: "required",
        message:
          "Specification sortOrder is required.",
        code:
          "SPECIFICATION_SORT_ORDER_REQUIRED",
      },
    ];
  }

  /*
   * STRICT TYPE
   *
   * Reject:
   * "1"
   * "0"
   * 1.5
   * NaN
   * Infinity
   */
  if (
    typeof value !== "number"
  ) {
    return [
      {
        field: "sortOrder",
        rule: "type",
        expected: "integer",
        actual: typeof value,
        message:
          "Specification sortOrder must be an integer number.",
        code:
          "SPECIFICATION_SORT_ORDER_INVALID_TYPE",
      },
    ];
  }

  if (!Number.isFinite(value)) {
    errors.push({
      field: "sortOrder",
      rule: "finite",
      message:
        "Specification sortOrder must be a finite number.",
      code:
        "SPECIFICATION_SORT_ORDER_NOT_FINITE",
    });

    return errors;
  }

  if (!Number.isInteger(value)) {
    errors.push({
      field: "sortOrder",
      rule: "integer",
      message:
        "Specification sortOrder must be an integer.",
      code:
        "SPECIFICATION_SORT_ORDER_NOT_INTEGER",
    });

    return errors;
  }

  if (value < SORT_ORDER_MIN) {
    errors.push({
      field: "sortOrder",
      rule: "min",
      min: SORT_ORDER_MIN,
      actual: value,
      message:
        `Specification sortOrder cannot be less than ${SORT_ORDER_MIN}.`,
      code:
        "SPECIFICATION_SORT_ORDER_TOO_SMALL",
    });
  }

  if (value > SORT_ORDER_MAX) {
    errors.push({
      field: "sortOrder",
      rule: "max",
      max: SORT_ORDER_MAX,
      actual: value,
      message:
        `Specification sortOrder cannot exceed ${SORT_ORDER_MAX}.`,
      code:
        "SPECIFICATION_SORT_ORDER_TOO_LARGE",
    });
  }

  return errors;
};

/* =========================================================
   SPECIFICATION NORMALIZER
   ---------------------------------------------------------
   ONLY accepted fields:
   • group
   • key
   • value
   • sortOrder

   Do NOT silently remove protected fields.
   They are rejected separately.
   ========================================================= */

const normalizeSpecification = (item) => {
  if (!isPlainObject(item)) {
    return item;
  }

  const specification = {};

  /*
   * Optional group
   */
  if (
    Object.prototype.hasOwnProperty.call(
      item,
      "group"
    )
  ) {
    specification.group =
      normalizeString(item.group);
  }

  /*
   * Required key*
   */
  if (
    Object.prototype.hasOwnProperty.call(
      item,
      "key"
    )
  ) {
    specification.key =
      normalizeString(item.key);
  }

  /*
   * Required value*
   */
  if (
    Object.prototype.hasOwnProperty.call(
      item,
      "value"
    )
  ) {
    specification.value =
      normalizeString(item.value);
  }

  /*
   * Required sortOrder*
   *
   * IMPORTANT:
   * Do NOT convert with Number().
   *
   * This prevents:
   * "1" -> 1
   *
   * because the API contract requires a
   * real integer.
   */
  if (
    Object.prototype.hasOwnProperty.call(
      item,
      "sortOrder"
    )
  ) {
    specification.sortOrder =
      item.sortOrder;
  }

  return specification;
};

/* =========================================================
   NORMALIZE SPECIFICATION ARRAY
   ========================================================= */

const normalizeSpecifications = (
  specifications
) =>
  specifications.map((item) =>
    normalizeSpecification(item)
  );

/* =========================================================
   DUPLICATE SPECIFICATION CHECK
   ---------------------------------------------------------
   Duplicate key inside the same product is not allowed.

   If group exists, uniqueness is checked as:

       group + key

   This allows:

       Dimensions -> Width
       Technical -> Width

   but prevents:

       Dimensions -> Width
       Dimensions -> Width
   ========================================================= */

const findDuplicateSpecifications = (
  specifications
) => {
  const seen = new Map();
  const duplicates = [];

  specifications.forEach((item, index) => {
    if (!isPlainObject(item)) {
      return;
    }

    if (
      typeof item.key !== "string" ||
      item.key.trim() === ""
    ) {
      return;
    }

    const group =
      typeof item.group === "string"
        ? item.group.trim().toLowerCase()
        : "";

    const key =
      item.key.trim().toLowerCase();

    const duplicateKey =
      `${group}::${key}`;

    if (seen.has(duplicateKey)) {
      const previous =
        seen.get(duplicateKey);

      duplicates.push({
        index,
        duplicateOf: previous.index,
        field: "key",
        value: item.key.trim(),
        group:
          typeof item.group === "string"
            ? item.group.trim()
            : null,
        message:
          "Duplicate specification key is not allowed within the same group.",
      });
    } else {
      seen.set(duplicateKey, {
        index,
        field: "key",
      });
    }
  });

  return duplicates;
};

/* =========================================================
   REQUEST SPECIFICATION EXTRACTION
   ---------------------------------------------------------
   Supports:

   1. req.body = [...]

   OR

   2. req.body = {
        specifications: [...]
      }

   If wrapper object is used, no additional top-level
   fields are allowed.
   ========================================================= */

const getSpecificationsFromRequest = (
  req
) => {
  if (Array.isArray(req.body)) {
    return {
      valid: true,
      specifications: req.body,
    };
  }

  if (isPlainObject(req.body)) {
    if (
      !Object.prototype.hasOwnProperty.call(
        req.body,
        "specifications"
      )
    ) {
      return {
        valid: false,
        message:
          "Request body must contain a specifications array.",
        code:
          "SPECIFICATIONS_REQUIRED",
      };
    }

    /*
     * Reject:
     *
     * {
     *   specifications: [],
     *   sellerId: 123
     * }
     */
    const topLevelFields =
      Object.keys(req.body);

    const invalidTopLevelFields =
      topLevelFields.filter(
        (field) =>
          field !== "specifications"
      );

    if (
      invalidTopLevelFields.length > 0
    ) {
      return {
        valid: false,
        message:
          "Only the specifications field is allowed in the request wrapper.",
        code:
          "INVALID_SPECIFICATION_REQUEST_FIELDS",
        details:
          invalidTopLevelFields.map(
            (field) => ({
              field,
              message:
                `Unknown request field "${field}".`,
            })
          ),
      };
    }

    if (
      !Array.isArray(
        req.body.specifications
      )
    ) {
      return {
        valid: false,
        message:
          "specifications must be an array.",
        code:
          "INVALID_SPECIFICATIONS_ARRAY",
      };
    }

    return {
      valid: true,
      specifications:
        req.body.specifications,
    };
  }

  return {
    valid: false,
    message:
      "Request body must be an array or an object containing specifications.",
    code:
      "INVALID_SPECIFICATIONS_REQUEST",
  };
};

/* =========================================================
   VALIDATE ONE SPECIFICATION
   ========================================================= */

const validateOneSpecification = (
  item,
  index
) => {
  const errors = [];

  /*
   * Object validation
   */
  if (!isPlainObject(item)) {
    return [
      {
        index,
        field: null,
        rule: "type",
        message:
          "Each specification must be a valid object.",
        code:
          "INVALID_SPECIFICATION_OBJECT",
      },
    ];
  }

  /*
   * Unknown/protected fields
   */
  const fieldValidation =
    validateSpecificationFields(item);

  if (!fieldValidation.valid) {
    fieldValidation.errors.forEach(
      (message) => {
        errors.push({
          index,
          field: null,
          rule: "field",
          message,
          code:
            "INVALID_SPECIFICATION_FIELD",
        });
      }
    );
  }

  /*
   * Required fields
   */
  errors.push(
    ...validateRequiredFields(item).map(
      (error) => ({
        index,
        ...error,
      })
    )
  );

  /*
   * group - OPTIONAL
   */
  if (
    item.group !== undefined &&
    item.group !== null
  ) {
    errors.push(
      ...validateStringField(
        item.group,
        "group",
        {
          required: false,
          min: GROUP_MIN_LENGTH,
          max: GROUP_MAX_LENGTH,
        }
      ).map((error) => ({
        index,
        ...error,
      }))
    );
  }

  /*
   * key*
   */
  errors.push(
    ...validateStringField(
      item.key,
      "key",
      {
        required: true,
        min: KEY_MIN_LENGTH,
        max: KEY_MAX_LENGTH,
      }
    ).map((error) => ({
      index,
      ...error,
    }))
  );

  /*
   * value*
   */
  errors.push(
    ...validateStringField(
      item.value,
      "value",
      {
        required: true,
        min: VALUE_MIN_LENGTH,
        max: VALUE_MAX_LENGTH,
      }
    ).map((error) => ({
      index,
      ...error,
    }))
  );

  /*
   * sortOrder*
   */
  errors.push(
    ...validateSortOrder(
      item.sortOrder
    ).map((error) => ({
      index,
      ...error,
    }))
  );

  /*
   * CENTRAL VALIDATOR
   *
   * Run only after controller-level structural checks.
   *
   * The central validator remains the final business
   * validation source.
   */
  if (errors.length === 0) {
    const validation =
      validateSpecificationPayload(
        item
      );

    if (!validation?.valid) {
      const centralErrors =
        Array.isArray(validation?.errors)
          ? validation.errors
          : [
              validation?.message ||
                "Invalid specification.",
            ];

      centralErrors.forEach(
        (error) => {
          if (
            typeof error === "string"
          ) {
            errors.push({
              index,
              field: null,
              rule: "central",
              message: error,
              code:
                "SPECIFICATION_VALIDATION_ERROR",
            });
          } else {
            errors.push({
              index,
              ...error,
            });
          }
        }
      );
    }
  }

  return errors;
};

/* =========================================================
   VALIDATE SPECIFICATION ARRAY
   ========================================================= */

const validateSpecifications = (
  specifications
) => {
  const errors = [];

  if (
    !Array.isArray(
      specifications
    )
  ) {
    return [
      {
        field: "specifications",
        rule: "type",
        message:
          "Specifications must be an array.",
        code:
          "INVALID_SPECIFICATIONS_ARRAY",
      },
    ];
  }

  /*
   * Maximum 100
   */
  if (
    specifications.length >
    MAX_SPECIFICATIONS
  ) {
    return [
      {
        field: "specifications",
        rule: "max",
        max: MAX_SPECIFICATIONS,
        actual:
          specifications.length,
        message:
          `A maximum of ${MAX_SPECIFICATIONS} specifications is allowed per product.`,
        code:
          "SPECIFICATION_LIMIT_EXCEEDED",
      },
    ];
  }

  /*
   * Validate each item
   */
  specifications.forEach(
    (item, index) => {
      errors.push(
        ...validateOneSpecification(
          item,
          index
        )
      );
    }
  );

  return errors;
};

/* =========================================================
   PRODUCT OWNERSHIP
   ---------------------------------------------------------
   Seller can access only their own product.
   ========================================================= */

const verifyProductOwnership = async (
  productId,
  sellerId
) => {
  const product =
    await Product.findOne({
      where: {
        id: productId,
        sellerId,
      },
      attributes: ["id"],
    });

  if (!product) {
    const error = new Error(
      "Product not found or you do not have permission to access this product."
    );

    error.statusCode = 404;
    error.code =
      "PRODUCT_NOT_FOUND_OR_FORBIDDEN";

    throw error;
  }

  return product;
};

/* =========================================================
   ERROR HANDLER
   ========================================================= */

const handleError = (
  res,
  error
) => {
  console.error(
    "[SJR CROWNIA] Product Specification Controller Error:",
    error
  );

  /* ---------------------------------------------
     Custom application error
     --------------------------------------------- */

  if (
    error?.statusCode &&
    Number.isInteger(
      error.statusCode
    )
  ) {
    return res
      .status(error.statusCode)
      .json({
        success: false,
        message:
          error.message ||
          "Unable to process product specifications.",
        code:
          error.code ||
          "PRODUCT_SPECIFICATION_ERROR",
      });
  }

  /* ---------------------------------------------
     Sequelize validation error
     --------------------------------------------- */

  if (
    error?.name ===
    "SequelizeValidationError"
  ) {
    return res
      .status(422)
      .json({
        success: false,
        message:
          "Product specification validation failed.",
        code:
          "SPECIFICATION_VALIDATION_ERROR",
        details:
          Array.isArray(
            error.errors
          )
            ? error.errors.map(
                (item) => ({
                  field:
                    item.path,
                  message:
                    item.message,
                  value:
                    item.value,
                })
              )
            : [],
      });
  }

  /* ---------------------------------------------
     Sequelize unique constraint
     --------------------------------------------- */

  if (
    error?.name ===
    "SequelizeUniqueConstraintError"
  ) {
    return res
      .status(409)
      .json({
        success: false,
        message:
          "A duplicate product specification already exists.",
        code:
          "SPECIFICATION_DUPLICATE",
        details:
          Array.isArray(
            error.errors
          )
            ? error.errors.map(
                (item) => ({
                  field:
                    item.path,
                  message:
                    item.message,
                })
              )
            : [],
      });
  }

  /* ---------------------------------------------
     Sequelize foreign key error
     --------------------------------------------- */

  if (
    error?.name ===
    "SequelizeForeignKeyConstraintError"
  ) {
    return res
      .status(409)
      .json({
        success: false,
        message:
          "The specification references invalid product data.",
        code:
          "SPECIFICATION_FOREIGN_KEY_ERROR",
      });
  }

  /* ---------------------------------------------
     Sequelize database error
     --------------------------------------------- */

  if (
    error?.name ===
    "SequelizeDatabaseError"
  ) {
    return res
      .status(500)
      .json({
        success: false,
        message:
          "A database error occurred while processing product specifications.",
        code:
          "SPECIFICATION_DATABASE_ERROR",
      });
  }

  /* ---------------------------------------------
     Sequelize empty result
     --------------------------------------------- */

  if (
    error?.name ===
    "SequelizeEmptyResultError"
  ) {
    return res
      .status(404)
      .json({
        success: false,
        message:
          "The requested specification was not found.",
        code:
          "SPECIFICATION_NOT_FOUND",
      });
  }

  /* ---------------------------------------------
     Generic error
     --------------------------------------------- */

  return res
    .status(500)
    .json({
      success: false,
      message:
        error?.message ||
        "Unable to process product specifications.",
      code:
        error?.code ||
        "PRODUCT_SPECIFICATION_ERROR",
    });
};

/* =========================================================
   REPLACE ALL PRODUCT SPECIFICATIONS
   ========================================================= */

exports.replaceSpecifications =
  async (req, res) => {
    try {
      /* ---------------------------------------------
         1. SELLER AUTHENTICATION
         --------------------------------------------- */

      const sellerId =
        getSellerId(req);

      if (
        sellerId === undefined ||
        sellerId === null ||
        sellerId === ""
      ) {
        return res
          .status(401)
          .json({
            success: false,
            message:
              "Seller authentication required.",
            code:
              "SELLER_AUTH_REQUIRED",
          });
      }

      /* ---------------------------------------------
         2. PRODUCT ID
         --------------------------------------------- */

      const productIdValidation =
        validateProductId(
          req.params?.productId
        );

      if (
        !productIdValidation.valid
      ) {
        return res
          .status(422)
          .json({
            success: false,
            message:
              productIdValidation.message,
            code:
              productIdValidation.code,
          });
      }

      const productId =
        req.params.productId;

      /* ---------------------------------------------
         3. REQUEST BODY
         --------------------------------------------- */

      const extraction =
        getSpecificationsFromRequest(
          req
        );

      if (!extraction.valid) {
        return res
          .status(422)
          .json({
            success: false,
            message:
              extraction.message,
            code:
              extraction.code,
            ...(extraction.details
              ? {
                  details:
                    extraction.details,
                }
              : {}),
          });
      }

      const specifications =
        extraction.specifications;

      /* ---------------------------------------------
         4. MAX ARRAY SIZE
         --------------------------------------------- */

      if (
        specifications.length >
        MAX_SPECIFICATIONS
      ) {
        return res
          .status(422)
          .json({
            success: false,
            message:
              `A maximum of ${MAX_SPECIFICATIONS} specifications is allowed per product.`,
            code:
              "SPECIFICATION_LIMIT_EXCEEDED",
            limit:
              MAX_SPECIFICATIONS,
            actual:
              specifications.length,
          });
      }

      /*
       * Empty array is intentionally allowed.
       *
       * PUT/replace semantics:
       *
       * []
       *
       * means remove all specifications.
       */

      /* ---------------------------------------------
         5. NORMALIZE
         --------------------------------------------- */

      const normalizedSpecifications =
        normalizeSpecifications(
          specifications
        );

      /* ---------------------------------------------
         6. VALIDATE
         --------------------------------------------- */

      const validationErrors =
        validateSpecifications(
          normalizedSpecifications
        );

      if (
        validationErrors.length >
        0
      ) {
        return res
          .status(422)
          .json({
            success: false,
            message:
              "Specification validation failed.",
            code:
              "SPECIFICATION_VALIDATION_ERROR",
            details:
              validationErrors,
          });
      }

      /* ---------------------------------------------
         7. DUPLICATE CHECK
         --------------------------------------------- */

      const duplicateErrors =
        findDuplicateSpecifications(
          normalizedSpecifications
        );

      if (
        duplicateErrors.length >
        0
      ) {
        return res
          .status(422)
          .json({
            success: false,
            message:
              "Duplicate specifications are not allowed.",
            code:
              "DUPLICATE_SPECIFICATIONS",
            details:
              duplicateErrors,
          });
      }

      /* ---------------------------------------------
         8. PRODUCT OWNERSHIP
         --------------------------------------------- */

      await verifyProductOwnership(
        productId,
        sellerId
      );

      /* ---------------------------------------------
         9. REPLACE ALL
         ---------------------------------------------
         replaceMany() should execute its database
         operations transactionally.
         --------------------------------------------- */

      const savedSpecifications =
        await replaceMany(
          ProductSpecification,
          productId,
          sellerId,
          normalizedSpecifications
        );

      /* ---------------------------------------------
         10. SUCCESS
         --------------------------------------------- */

      const result =
        Array.isArray(
          savedSpecifications
        )
          ? savedSpecifications
          : [];

      return res
        .status(200)
        .json({
          success: true,
          message:
            "Product specifications saved successfully.",
          code:
            "PRODUCT_SPECIFICATIONS_SAVED",
          data: {
            productId,
            specifications:
              result,
            count:
              result.length,
          },
        });
    } catch (error) {
      return handleError(
        res,
        error
      );
    }
  };

/* =========================================================
   BACKWARD COMPATIBILITY
   ========================================================= */

exports.saveSpecifications =
  exports.replaceSpecifications;

/* =========================================================
   LIST SPECIFICATIONS
   ---------------------------------------------------------
   GET:
   /api/seller/products/:productId/specifications

   Seller ownership is checked before reading.
   ========================================================= */

exports.listSpecifications =
  async (req, res) => {
    try {
      /* ---------------------------------------------
         1. SELLER AUTHENTICATION
         --------------------------------------------- */

      const sellerId =
        getSellerId(req);

      if (
        sellerId === undefined ||
        sellerId === null ||
        sellerId === ""
      ) {
        return res
          .status(401)
          .json({
            success: false,
            message:
              "Seller authentication required.",
            code:
              "SELLER_AUTH_REQUIRED",
          });
      }

      /* ---------------------------------------------
         2. PRODUCT ID
         --------------------------------------------- */

      const productIdValidation =
        validateProductId(
          req.params?.productId
        );

      if (
        !productIdValidation.valid
      ) {
        return res
          .status(422)
          .json({
            success: false,
            message:
              productIdValidation.message,
            code:
              productIdValidation.code,
          });
      }

      const productId =
        req.params.productId;

      /* ---------------------------------------------
         3. PRODUCT OWNERSHIP
         --------------------------------------------- */

      await verifyProductOwnership(
        productId,
        sellerId
      );

      /* ---------------------------------------------
         4. FETCH
         --------------------------------------------- */

      const specifications =
        await ProductSpecification.findAll(
          {
            where: {
              productId,
            },
            order: [
              [
                "sortOrder",
                "ASC",
              ],
              [
                "createdAt",
                "ASC",
              ],
            ],
          }
        );

      /* ---------------------------------------------
         5. SUCCESS
         --------------------------------------------- */

      return res
        .status(200)
        .json({
          success: true,
          message:
            "Product specifications fetched successfully.",
          code:
            "PRODUCT_SPECIFICATIONS_FETCHED",
          data: {
            productId,
            specifications,
            count:
              specifications.length,
          },
        });
    } catch (error) {
      return handleError(
        res,
        error
      );
    }
  };

/* =========================================================
   DELETE SINGLE SPECIFICATION
   ---------------------------------------------------------
   DELETE:
   /api/seller/products/:productId/specifications/:id
   ========================================================= */

exports.deleteSpecification =
  async (req, res) => {
    try {
      /* ---------------------------------------------
         1. SELLER AUTHENTICATION
         --------------------------------------------- */

      const sellerId =
        getSellerId(req);

      if (
        sellerId === undefined ||
        sellerId === null ||
        sellerId === ""
      ) {
        return res
          .status(401)
          .json({
            success: false,
            message:
              "Seller authentication required.",
            code:
              "SELLER_AUTH_REQUIRED",
          });
      }

      /* ---------------------------------------------
         2. PRODUCT ID
         --------------------------------------------- */

      const productIdValidation =
        validateProductId(
          req.params?.productId
        );

      if (
        !productIdValidation.valid
      ) {
        return res
          .status(422)
          .json({
            success: false,
            message:
              productIdValidation.message,
            code:
              productIdValidation.code,
          });
      }

      /* ---------------------------------------------
         3. SPECIFICATION ID
         --------------------------------------------- */

      const specificationIdValidation =
        validateSpecificationId(
          req.params?.id
        );

      if (
        !specificationIdValidation.valid
      ) {
        return res
          .status(422)
          .json({
            success: false,
            message:
              specificationIdValidation.message,
            code:
              specificationIdValidation.code,
          });
      }

      const productId =
        req.params.productId;

      const specificationId =
        req.params.id;

      /* ---------------------------------------------
         4. PRODUCT OWNERSHIP
         --------------------------------------------- */

      await verifyProductOwnership(
        productId,
        sellerId
      );

      /* ---------------------------------------------
         5. DELETE
         ---------------------------------------------
         deleteChild() should additionally verify that
         the specification belongs to this product and
         seller.
         --------------------------------------------- */

      await deleteChild(
        ProductSpecification,
        specificationId,
        productId,
        sellerId
      );

      /* ---------------------------------------------
         6. SUCCESS
         --------------------------------------------- */

      return res
        .status(200)
        .json({
          success: true,
          message:
            "Specification deleted successfully.",
          code:
            "PRODUCT_SPECIFICATION_DELETED",
          data: {
            productId,
            specificationId,
          },
        });
    } catch (error) {
      return handleError(
        res,
        error
      );
    }
  };

/* =========================================================
   OPTIONAL TEST EXPORTS
   ========================================================= */

exports.getSellerId =
  getSellerId;

exports.validateProductId =
  validateProductId;

exports.validateSpecificationId =
  validateSpecificationId;

exports.normalizeSpecification =
  normalizeSpecification;

exports.normalizeSpecifications =
  normalizeSpecifications;

exports.validateSpecificationFields =
  validateSpecificationFields;

exports.validateRequiredFields =
  validateRequiredFields;

exports.validateSortOrder =
  validateSortOrder;

exports.validateOneSpecification =
  validateOneSpecification;

exports.validateSpecifications =
  validateSpecifications;

exports.findDuplicateSpecifications =
  findDuplicateSpecifications;

exports.verifyProductOwnership =
  verifyProductOwnership;