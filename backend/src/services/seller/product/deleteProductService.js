"use strict";

/**
 * =========================================================
 * SJR CROWNIA
 * DELETE PRODUCT SERVICE
 * =========================================================
 *
 * FILE:
 * services/seller/product/deleteProductService.js
 *
 * RESPONSIBILITY
 * ---------------------------------------------------------
 * • Validate delete input
 * • Validate seller ID
 * • Validate product ID
 * • Verify seller owns product
 * • Validate product status
 * • Prevent deletion of ACTIVE products
 * • Delete every product child record
 * • Delete parent product
 * • Use one database transaction
 * • Rollback everything if any operation fails
 *
 * REQUIRED (*)
 * ---------------------------------------------------------
 * sellerId*  → authenticated seller ID
 * productId* → product UUID v4
 *
 * LIMITS
 * ---------------------------------------------------------
 * sellerId:
 *   MIN = 1
 *   MAX = Number.MAX_SAFE_INTEGER
 *
 * productId:
 *   MIN_LENGTH = 36
 *   MAX_LENGTH = 36
 *   FORMAT = UUID v4
 *
 * SECURITY
 * ---------------------------------------------------------
 * • sellerId MUST come from authenticated seller/JWT
 * • sellerId is NEVER taken from product body
 * • productId is validated before database access
 * • ownership is checked using sellerId + productId
 * • ACTIVE products cannot be permanently deleted
 * • child records are deleted inside the same transaction
 * • parent product is deleted only after children succeed
 * =========================================================
 */


/* =========================================================
   DATABASE
========================================================= */

const {
  sequelize,
} = require("../../../models");


/* =========================================================
   MODELS
========================================================= */

const Product = require(
  "../../../models/seller/product/Product"
);

const ProductMedia = require(
  "../../../models/seller/product/ProductMedia"
);

const ProductVariant = require(
  "../../../models/seller/product/ProductVariant"
);

const ProductSpecification = require(
  "../../../models/seller/product/ProductSpecification"
);

const ProductDetail = require(
  "../../../models/seller/product/ProductDetail"
);

const ProductUsageStep = require(
  "../../../models/seller/product/ProductUsageStep"
);

const ProductNutrition = require(
  "../../../models/seller/product/ProductNutrition"
);

const ProductShipping = require(
  "../../../models/seller/product/ProductShipping"
);

const ProductOffer = require(
  "../../../models/seller/product/ProductOffer"
);

const ProductCoupon = require(
  "../../../models/seller/product/ProductCoupon"
);

const ProductReward = require(
  "../../../models/seller/product/ProductReward"
);

const ProductReturnPolicy = require(
  "../../../models/seller/product/ProductReturnPolicy"
);

const ProductWarranty = require(
  "../../../models/seller/product/ProductWarranty"
);

const ProductCompliance = require(
  "../../../models/seller/product/ProductCompliance"
);


/* =========================================================
   VALIDATION SERVICE
========================================================= */

const {
  validateSellerId,
  getOwnedProduct,
  createError,
} = require("./productValidationService");


/* =========================================================
   PRODUCT STATUSES
========================================================= */

const PRODUCT_STATUSES = Object.freeze([
  "DRAFT",
  "PENDING",
  "ACTIVE",
  "INACTIVE",
  "REJECTED",
]);


/**
 * Product statuses that seller cannot permanently delete.
 *
 * Currently:
 * ACTIVE
 */
const PROTECTED_PRODUCT_STATUSES = Object.freeze([
  "ACTIVE",
]);


/* =========================================================
   VALIDATION LIMITS
========================================================= */

const LIMITS = Object.freeze({

  /* -------------------------------------------------------
     SELLER ID
  ------------------------------------------------------- */

  SELLER_ID_MIN:
    1,

  SELLER_ID_MAX:
    Number.MAX_SAFE_INTEGER,


  /* -------------------------------------------------------
     PRODUCT ID
  ------------------------------------------------------- */

  PRODUCT_ID_MIN_LENGTH:
    36,

  PRODUCT_ID_MAX_LENGTH:
    36,

});


/* =========================================================
   UUID V4
========================================================= */

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;


/* =========================================================
   BASIC HELPERS
========================================================= */

/**
 * Plain object validation.
 */
function isPlainObject(value) {

  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value)
  );

}


/**
 * Value supplied validation.
 *
 * false and 0 are valid supplied values.
 */
function isProvided(value) {

  if (
    value === undefined ||
    value === null
  ) {

    return false;

  }


  if (
    typeof value === "string"
  ) {

    return value.trim().length > 0;

  }


  return true;

}


/* =========================================================
   LOGGING
========================================================= */

function logDeleteStart(
  productId,
  sellerId
) {

  console.log(
    "\n╔══════════════════════════════════════════════════════╗"
  );

  console.log(
    "║  SJR CROWNIA — DELETE PRODUCT SERVICE               ║"
  );

  console.log(
    "╚══════════════════════════════════════════════════════╝"
  );

  console.log(
    "► PRODUCT ID :",
    productId
  );

  console.log(
    "► SELLER ID  :",
    sellerId
  );

  console.log(
    "► ACTION     : PERMANENT DELETE"
  );

  console.log(
    "════════════════════════════════════════════════════════\n"
  );

}


/* =========================================================
   MODEL VALIDATION
========================================================= */

/**
 * Make sure a Sequelize model is correctly configured
 * before attempting database operations.
 */
function validateModel(
  Model,
  requiredMethods = []
) {

  if (
    !Model
  ) {

    throw createError(
      "Product model is not configured.",
      500,
      "PRODUCT_MODEL_MISSING"
    );

  }


  if (
    typeof Model !== "object" &&
    typeof Model !== "function"
  ) {

    throw createError(
      "Invalid Sequelize model.",
      500,
      "INVALID_SEQUELIZE_MODEL"
    );

  }


  if (
    !Array.isArray(requiredMethods)
  ) {

    throw createError(
      "Model method configuration is invalid.",
      500,
      "INVALID_MODEL_METHOD_CONFIGURATION"
    );

  }


  for (
    const method of requiredMethods
  ) {

    if (
      typeof Model[method] !== "function"
    ) {

      throw createError(
        `Sequelize model is missing required method: ${method}.`,
        500,
        "INVALID_SEQUELIZE_MODEL"
      );

    }

  }


  return true;

}


/* =========================================================
   SELLER ID VALIDATION
========================================================= */

/**
 * sellerId*
 *
 * Required:
 *   sellerId
 *
 * Source:
 *   Authenticated seller/JWT
 *
 * Accepted:
 *   1
 *   25
 *   "25"
 *   "00125"
 *
 * Rejected:
 *   0
 *   -1
 *   1.5
 *   "1.5"
 *   "1e5"
 *   "abc"
 *   true
 *   null
 *   undefined
 *   unsafe integers
 */
function validateAndNormalizeSellerId(
  sellerId
) {

  /* -------------------------------------------------------
     REQUIRED *
  ------------------------------------------------------- */

  if (
    sellerId === undefined ||
    sellerId === null
  ) {

    throw createError(
      "Seller ID is required.",
      401,
      "SELLER_ID_REQUIRED"
    );

  }


  let normalizedSellerId;


  /* -------------------------------------------------------
     NUMBER
  ------------------------------------------------------- */

  if (
    typeof sellerId === "number"
  ) {

    normalizedSellerId =
      sellerId;

  }


  /* -------------------------------------------------------
     STRING
  ------------------------------------------------------- */

  else if (
    typeof sellerId === "string"
  ) {

    const value =
      sellerId.trim();


    if (
      value.length === 0
    ) {

      throw createError(
        "Seller ID is required.",
        401,
        "SELLER_ID_REQUIRED"
      );

    }


    /**
     * Only decimal integer strings.
     *
     * No:
     *   decimals
     *   scientific notation
     *   signs
     *   spaces inside value
     */
    if (
      !/^\d+$/.test(value)
    ) {

      throw createError(
        "Seller ID must be a positive integer.",
        400,
        "INVALID_SELLER_ID"
      );

    }


    /**
     * Convert only after format validation.
     */
    normalizedSellerId =
      Number(value);

  }


  /* -------------------------------------------------------
     OTHER TYPES
  ------------------------------------------------------- */

  else {

    throw createError(
      "Seller ID must be a positive integer.",
      400,
      "INVALID_SELLER_ID"
    );

  }


  /* -------------------------------------------------------
     FINITE NUMBER
  ------------------------------------------------------- */

  if (
    !Number.isFinite(
      normalizedSellerId
    )
  ) {

    throw createError(
      "Seller ID must be a valid finite number.",
      400,
      "INVALID_SELLER_ID"
    );

  }


  /* -------------------------------------------------------
     INTEGER
  ------------------------------------------------------- */

  if (
    !Number.isInteger(
      normalizedSellerId
    )
  ) {

    throw createError(
      "Seller ID must be an integer.",
      400,
      "INVALID_SELLER_ID"
    );

  }


  /* -------------------------------------------------------
     SAFE INTEGER
  ------------------------------------------------------- */

  if (
    !Number.isSafeInteger(
      normalizedSellerId
    )
  ) {

    throw createError(
      `Seller ID cannot exceed ${LIMITS.SELLER_ID_MAX}.`,
      400,
      "SELLER_ID_OUT_OF_RANGE"
    );

  }


  /* -------------------------------------------------------
     MIN
  ------------------------------------------------------- */

  if (
    normalizedSellerId <
    LIMITS.SELLER_ID_MIN
  ) {

    throw createError(
      `Seller ID must be at least ${LIMITS.SELLER_ID_MIN}.`,
      400,
      "SELLER_ID_OUT_OF_RANGE"
    );

  }


  /* -------------------------------------------------------
     MAX
  ------------------------------------------------------- */

  if (
    normalizedSellerId >
    LIMITS.SELLER_ID_MAX
  ) {

    throw createError(
      `Seller ID cannot exceed ${LIMITS.SELLER_ID_MAX}.`,
      400,
      "SELLER_ID_OUT_OF_RANGE"
    );

  }


  /* -------------------------------------------------------
     EXISTING PROJECT VALIDATOR
  ------------------------------------------------------- */

  validateSellerId(
    normalizedSellerId
  );


  return normalizedSellerId;

}


/* =========================================================
   PRODUCT ID VALIDATION
========================================================= */

/**
 * productId*
 *
 * Required:
 *   productId
 *
 * Requirements:
 *   • string
 *   • exactly 36 characters
 *   • UUID v4
 */
function validateProductId(
  productId
) {

  /* -------------------------------------------------------
     REQUIRED *
  ------------------------------------------------------- */

  if (
    productId === undefined ||
    productId === null
  ) {

    throw createError(
      "Product ID is required.",
      400,
      "PRODUCT_ID_REQUIRED"
    );

  }


  /* -------------------------------------------------------
     TYPE
  ------------------------------------------------------- */

  if (
    typeof productId !== "string"
  ) {

    throw createError(
      "Product ID must be a string.",
      400,
      "INVALID_PRODUCT_ID"
    );

  }


  const normalizedProductId =
    productId.trim();


  /* -------------------------------------------------------
     EMPTY
  ------------------------------------------------------- */

  if (
    normalizedProductId.length === 0
  ) {

    throw createError(
      "Product ID is required.",
      400,
      "PRODUCT_ID_REQUIRED"
    );

  }


  /* -------------------------------------------------------
     MIN LENGTH
  ------------------------------------------------------- */

  if (
    normalizedProductId.length <
    LIMITS.PRODUCT_ID_MIN_LENGTH
  ) {

    throw createError(
      `Product ID must contain at least ${LIMITS.PRODUCT_ID_MIN_LENGTH} characters.`,
      400,
      "PRODUCT_ID_TOO_SHORT"
    );

  }


  /* -------------------------------------------------------
     MAX LENGTH
  ------------------------------------------------------- */

  if (
    normalizedProductId.length >
    LIMITS.PRODUCT_ID_MAX_LENGTH
  ) {

    throw createError(
      `Product ID cannot exceed ${LIMITS.PRODUCT_ID_MAX_LENGTH} characters.`,
      400,
      "PRODUCT_ID_TOO_LONG"
    );

  }


  /* -------------------------------------------------------
     UUID V4
  ------------------------------------------------------- */

  if (
    !UUID_V4_REGEX.test(
      normalizedProductId
    )
  ) {

    throw createError(
      "Invalid product ID. Product ID must be a valid UUID v4.",
      400,
      "INVALID_PRODUCT_ID"
    );

  }


  /* -------------------------------------------------------
     NORMALIZE
  ------------------------------------------------------- */

  return normalizedProductId.toLowerCase();

}


/* =========================================================
   PRODUCT STATUS VALIDATION
========================================================= */

/**
 * Product status comes from the database.
 *
 * Therefore invalid DB status is treated as a server/data
 * integrity error rather than a client validation error.
 */
function validateProductStatus(
  status
) {

  /* -------------------------------------------------------
     REQUIRED
  ------------------------------------------------------- */

  if (
    status === undefined ||
    status === null
  ) {

    throw createError(
      "Product status is missing.",
      500,
      "PRODUCT_STATUS_MISSING"
    );

  }


  /* -------------------------------------------------------
     TYPE
  ------------------------------------------------------- */

  if (
    typeof status !== "string"
  ) {

    throw createError(
      "Product contains an invalid status.",
      500,
      "INVALID_PRODUCT_STATUS"
    );

  }


  const normalizedStatus =
    status.trim().toUpperCase();


  /* -------------------------------------------------------
     EMPTY
  ------------------------------------------------------- */

  if (
    normalizedStatus.length === 0
  ) {

    throw createError(
      "Product contains an invalid status.",
      500,
      "INVALID_PRODUCT_STATUS"
    );

  }


  /* -------------------------------------------------------
     ENUM
  ------------------------------------------------------- */

  if (
    !PRODUCT_STATUSES.includes(
      normalizedStatus
    )
  ) {

    throw createError(
      "Product contains an invalid status.",
      500,
      "INVALID_PRODUCT_STATUS"
    );

  }


  return normalizedStatus;

}


/* =========================================================
   TRANSACTION VALIDATION
========================================================= */

function validateTransaction(
  transaction
) {

  if (
    !transaction
  ) {

    throw createError(
      "A database transaction is required.",
      500,
      "DELETE_TRANSACTION_REQUIRED"
    );

  }


  /**
   * Sequelize transaction object normally contains
   * commit / rollback / finished.
   */
  if (
    typeof transaction.commit !== "function" ||
    typeof transaction.rollback !== "function"
  ) {

    throw createError(
      "Invalid database transaction.",
      500,
      "INVALID_TRANSACTION"
    );

  }


  return transaction;

}


/* =========================================================
   DELETE CHILD RECORDS
========================================================= */

/**
 * Deletes all product child records.
 *
 * IMPORTANT:
 * ---------------------------------------------------------
 * Every DELETE uses the SAME transaction.
 *
 * Order:
 *
 *   Media
 *   Variants
 *   Specifications
 *   Details
 *   Usage Steps
 *   Nutrition
 *   Shipping
 *   Offer
 *   Coupon
 *   Reward
 *   Return Policy
 *   Warranty
 *   Compliance
 *
 * Then parent Product is deleted by deleteProduct().
 */
async function deleteChildRecords(
  productId,
  transaction
) {

  /* -------------------------------------------------------
     PRODUCT ID
  ------------------------------------------------------- */

  const normalizedProductId =
    validateProductId(
      productId
    );


  /* -------------------------------------------------------
     TRANSACTION
  ------------------------------------------------------- */

  validateTransaction(
    transaction
  );


  /* -------------------------------------------------------
     VALIDATE MODELS
  ------------------------------------------------------- */

  validateModel(
    ProductMedia,
    ["destroy"]
  );

  validateModel(
    ProductVariant,
    ["destroy"]
  );

  validateModel(
    ProductSpecification,
    ["destroy"]
  );

  validateModel(
    ProductDetail,
    ["destroy"]
  );

  validateModel(
    ProductUsageStep,
    ["destroy"]
  );

  validateModel(
    ProductNutrition,
    ["destroy"]
  );

  validateModel(
    ProductShipping,
    ["destroy"]
  );

  validateModel(
    ProductOffer,
    ["destroy"]
  );

  validateModel(
    ProductCoupon,
    ["destroy"]
  );

  validateModel(
    ProductReward,
    ["destroy"]
  );

  validateModel(
    ProductReturnPolicy,
    ["destroy"]
  );

  validateModel(
    ProductWarranty,
    ["destroy"]
  );

  validateModel(
    ProductCompliance,
    ["destroy"]
  );


  /* -------------------------------------------------------
     RESULT
  ------------------------------------------------------- */

  const deleted = {};


  /* -------------------------------------------------------
     MEDIA
  ------------------------------------------------------- */

  deleted.media =
    Number(
      await ProductMedia.destroy({

        where: {
          productId:
            normalizedProductId,
        },

        transaction,

      })
    );


  /* -------------------------------------------------------
     VARIANTS
  ------------------------------------------------------- */

  deleted.variants =
    Number(
      await ProductVariant.destroy({

        where: {
          productId:
            normalizedProductId,
        },

        transaction,

      })
    );


  /* -------------------------------------------------------
     SPECIFICATIONS
  ------------------------------------------------------- */

  deleted.specifications =
    Number(
      await ProductSpecification.destroy({

        where: {
          productId:
            normalizedProductId,
        },

        transaction,

      })
    );


  /* -------------------------------------------------------
     DETAILS
  ------------------------------------------------------- */

  deleted.details =
    Number(
      await ProductDetail.destroy({

        where: {
          productId:
            normalizedProductId,
        },

        transaction,

      })
    );


  /* -------------------------------------------------------
     USAGE STEPS
  ------------------------------------------------------- */

  deleted.usageSteps =
    Number(
      await ProductUsageStep.destroy({

        where: {
          productId:
            normalizedProductId,
        },

        transaction,

      })
    );


  /* -------------------------------------------------------
     NUTRITION
  ------------------------------------------------------- */

  deleted.nutrition =
    Number(
      await ProductNutrition.destroy({

        where: {
          productId:
            normalizedProductId,
        },

        transaction,

      })
    );


  /* -------------------------------------------------------
     SHIPPING
  ------------------------------------------------------- */

  deleted.shipping =
    Number(
      await ProductShipping.destroy({

        where: {
          productId:
            normalizedProductId,
        },

        transaction,

      })
    );


  /* -------------------------------------------------------
     OFFER
  ------------------------------------------------------- */

  deleted.offer =
    Number(
      await ProductOffer.destroy({

        where: {
          productId:
            normalizedProductId,
        },

        transaction,

      })
    );


  /* -------------------------------------------------------
     COUPON
  ------------------------------------------------------- */

  deleted.coupon =
    Number(
      await ProductCoupon.destroy({

        where: {
          productId:
            normalizedProductId,
        },

        transaction,

      })
    );


  /* -------------------------------------------------------
     REWARD
  ------------------------------------------------------- */

  deleted.reward =
    Number(
      await ProductReward.destroy({

        where: {
          productId:
            normalizedProductId,
        },

        transaction,

      })
    );


  /* -------------------------------------------------------
     RETURN POLICY
  ------------------------------------------------------- */

  deleted.returnPolicy =
    Number(
      await ProductReturnPolicy.destroy({

        where: {
          productId:
            normalizedProductId,
        },

        transaction,

      })
    );


  /* -------------------------------------------------------
     WARRANTY
  ------------------------------------------------------- */

  deleted.warranty =
    Number(
      await ProductWarranty.destroy({

        where: {
          productId:
            normalizedProductId,
        },

        transaction,

      })
    );


  /* -------------------------------------------------------
     COMPLIANCE
  ------------------------------------------------------- */

  deleted.compliance =
    Number(
      await ProductCompliance.destroy({

        where: {
          productId:
            normalizedProductId,
        },

        transaction,

      })
    );


  /* -------------------------------------------------------
     TOTAL
  ------------------------------------------------------- */

  deleted.total =
    Object.entries(
      deleted
    ).reduce(
      (
        total,
        [key, value]
      ) => {

        if (
          key === "total"
        ) {

          return total;

        }

        return total + value;

      },
      0
    );


  /* -------------------------------------------------------
     LOG
  ------------------------------------------------------- */

  console.log(
    "[SJR CROWNIA] CHILD RECORDS DELETED:",
    deleted
  );


  return deleted;

}


/* =========================================================
   DELETE PRODUCT
========================================================= */

/**
 * Permanently deletes one seller-owned product.
 *
 * REQUIRED (*)
 * ---------------------------------------------------------
 * productId*
 * sellerId*
 */
async function deleteProduct({
  productId,
  sellerId,
}) {

  /* =======================================================
     INPUT OBJECT
  ======================================================= */

  /**
   * The service itself requires an object.
   */
  if (
    !isPlainObject(arguments[0])
  ) {

    throw createError(
      "Delete product input must be an object.",
      400,
      "INVALID_DELETE_PRODUCT_INPUT"
    );

  }


  /* =======================================================
     REQUIRED *
  ======================================================= */

  if (
    !isProvided(productId)
  ) {

    throw createError(
      "Product ID is required.",
      400,
      "PRODUCT_ID_REQUIRED"
    );

  }


  if (
    !isProvided(sellerId)
  ) {

    throw createError(
      "Seller ID is required.",
      401,
      "SELLER_ID_REQUIRED"
    );

  }


  /* =======================================================
     SELLER VALIDATION
  ======================================================= */

  const normalizedSellerId =
    validateAndNormalizeSellerId(
      sellerId
    );


  /* =======================================================
     PRODUCT ID VALIDATION
  ======================================================= */

  const normalizedProductId =
    validateProductId(
      productId
    );


  /* =======================================================
     LOG
  ======================================================= */

  logDeleteStart(
    normalizedProductId,
    normalizedSellerId
  );


  /* =======================================================
     PRODUCT MODEL VALIDATION
  ======================================================= */

  validateModel(
    Product,
    [
      "destroy",
    ]
  );


  /* =======================================================
     START TRANSACTION
  ======================================================= */

  const transaction =
    await sequelize.transaction();


  try {

    /* =====================================================
       FIND OWNED PRODUCT
    ===================================================== */

    const product =
      await getOwnedProduct(
        normalizedProductId,
        normalizedSellerId,
        {
          transaction,
        }
      );


    /* =====================================================
       PRODUCT EXISTENCE
    ===================================================== */

    if (
      !product
    ) {

      throw createError(
        "Product not found or you do not have permission to delete it.",
        404,
        "PRODUCT_NOT_FOUND"
      );

    }


    /* =====================================================
       STATUS VALIDATION
    ===================================================== */

    const normalizedStatus =
      validateProductStatus(
        product.status
      );


    /* =====================================================
       ACTIVE PRODUCT PROTECTION
    ===================================================== */

    if (
      PROTECTED_PRODUCT_STATUSES.includes(
        normalizedStatus
      )
    ) {

      throw createError(
        "Active products cannot be permanently deleted. Deactivate the product instead.",
        400,
        "ACTIVE_PRODUCT_DELETE_BLOCKED"
      );

    }


    /* =====================================================
       DELETE CHILDREN
    ===================================================== */

    const deletedChildren =
      await deleteChildRecords(
        normalizedProductId,
        transaction
      );


    /* =====================================================
       DELETE PARENT PRODUCT
    ===================================================== */

    const deletedProductCount =
      Number(
        await Product.destroy({

          where: {

            id:
              normalizedProductId,

            sellerId:
              normalizedSellerId,

          },

          transaction,

        })
      );


    /* =====================================================
       DELETE SAFETY
    ===================================================== */

    if (
      deletedProductCount !== 1
    ) {

      throw createError(
        "Product could not be deleted.",
        409,
        "PRODUCT_DELETE_FAILED"
      );

    }


    /* =====================================================
       COMMIT
    ===================================================== */

    await transaction.commit();


    /* =====================================================
       SUCCESS LOG
    ===================================================== */

    console.log(
      "\n[SJR CROWNIA] PRODUCT DELETE SUCCESS"
    );

    console.log(
      "► Product ID:",
      normalizedProductId
    );

    console.log(
      "► Seller ID:",
      normalizedSellerId
    );

    console.log(
      "► Previous Status:",
      normalizedStatus
    );

    console.log(
      "► Child Records:",
      deletedChildren
    );

    console.log(
      "► Product Deleted:",
      deletedProductCount
    );

    console.log(
      "════════════════════════════════════════════════════════\n"
    );


    /* =====================================================
       RESPONSE
    ===================================================== */

    return {

      productId:
        normalizedProductId,

      sellerId:
        normalizedSellerId,

      status:
        normalizedStatus,

      deleted:
        true,

      deletedProductCount:
        deletedProductCount,

      deletedChildren,

    };

  } catch (error) {

    /* =====================================================
       ROLLBACK
    ===================================================== */

    try {

      if (
        transaction &&
        !transaction.finished
      ) {

        await transaction.rollback();

      }

    } catch (rollbackError) {

      console.error(
        "[SJR CROWNIA] PRODUCT DELETE ROLLBACK FAILED:",
        rollbackError
      );

    }


    /* =====================================================
       ERROR LOG
    ===================================================== */

    console.error(
      "[SJR CROWNIA] PRODUCT DELETE FAILED:",
      {

        productId:
          normalizedProductId,

        sellerId:
          normalizedSellerId,

        code:
          error?.code,

        message:
          error?.message,

      }
    );


    throw error;

  }

}


/* =========================================================
   EXPORTS
========================================================= */

module.exports = {

  /* -------------------------------------------------------
     Main service
  ------------------------------------------------------- */

  deleteProduct,


  /* -------------------------------------------------------
     Child deletion
  ------------------------------------------------------- */

  deleteChildRecords,


  /* -------------------------------------------------------
     Validators
  ------------------------------------------------------- */

  validateProductId,

  validateAndNormalizeSellerId,

  validateProductStatus,


  /* -------------------------------------------------------
     Constants
  ------------------------------------------------------- */

  PRODUCT_STATUSES,

  PROTECTED_PRODUCT_STATUSES,

  LIMITS,

};