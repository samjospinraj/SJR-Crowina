"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER PRODUCT ROUTE INDEX

   FILE:
   src/routes/seller/productRoutes.js

   MAIN MOUNT
   ---------------------------------------------------------
   app.use(
       "/api/seller",
       sellerProductRoutes
   );

   ROUTE FLOW
   ---------------------------------------------------------
   authenticateSellerJWT
          ↓
   client sellerId protection
          ↓
   route-level parameter validation
          ↓
   child router
          ↓
   child-route body validator
          ↓
   controller
          ↓
   service
          ↓
   database

   SECURITY
   ---------------------------------------------------------
   • sellerId MUST come from authenticated JWT
   • Never trust sellerId from req.body
   • Never trust sellerId from req.params
   • Never trust sellerId from req.query
   • Product ownership must be verified in service
   • All seller product routes require JWT
   • Common UUID parameters are validated here
   • Body/business validation remains in child routers
========================================================= */


/* =========================================================
   EXPRESS
========================================================= */

const express = require("express");

const router = express.Router();


/* =========================================================
   SELLER JWT AUTHENTICATION
========================================================= */

const authenticateSellerJWT = require(
  "../../middleware/seller/authenticateSellerJWT"
);


/* =========================================================
   PRODUCT CHILD ROUTES
========================================================= */

const productRoutes = require(
  "./product/productRoutes"
);

const productDraftRoutes = require(
  "./product/productDraftRoutes"
);

const productMediaRoutes = require(
  "./product/productMediaRoutes"
);

const productVariantRoutes = require(
  "./product/productVariantRoutes"
);

const productSpecificationRoutes = require(
  "./product/productSpecificationRoutes"
);

const productDetailRoutes = require(
  "./product/productDetailRoutes"
);

const productUsageStepRoutes = require(
  "./product/productUsageStepRoutes"
);

const productNutritionRoutes = require(
  "./product/productNutritionRoutes"
);

const productShippingRoutes = require(
  "./product/productShippingRoutes"
);

const productOfferRoutes = require(
  "./product/productOfferRoutes"
);

const productCouponRoutes = require(
  "./product/productCouponRoutes"
);

const productRewardRoutes = require(
  "./product/productRewardRoutes"
);

const productReturnPolicyRoutes = require(
  "./product/productReturnPolicyRoutes"
);

const productWarrantyRoutes = require(
  "./product/productWarrantyRoutes"
);

const productComplianceRoutes = require(
  "./product/productComplianceRoutes"
);

const productUnitRoutes = require(
  "./product/productUnitRoutes"
);

const sellerProfileRoutes = require(
  "./profile/sellerProfileRoutes"
);


/* =========================================================
   ROUTE CONFIGURATION
   ---------------------------------------------------------
   UUID v4:
   • required (*)
   • minimum length = 36
   • maximum length = 36
   • exact UUID v4 format
   • normalized to lowercase
========================================================= */

const ROUTE_CONFIG = Object.freeze({

  /* -------------------------------------------------------
     UUID
  ------------------------------------------------------- */

  UUID_VERSION: 4,

  UUID_MIN_LENGTH: 36,

  UUID_MAX_LENGTH: 36,

  UUID_REGEX:
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,


  /* -------------------------------------------------------
     Generic parameter limits
     -------------------------------------------------------
     UUID parameters do NOT use these values.
  ------------------------------------------------------- */

  MIN_PARAM_LENGTH: 1,

  MAX_PARAM_LENGTH: 100,


  /* -------------------------------------------------------
     HTTP status
  ------------------------------------------------------- */

  DEFAULT_ERROR_STATUS: 400,

});


/* =========================================================
   ROUTE MODULE REGISTRY
   ---------------------------------------------------------
   Used for startup validation.
========================================================= */

const routeModules = Object.freeze({

  productRoutes,

  productDraftRoutes,

  productMediaRoutes,

  productVariantRoutes,

  productSpecificationRoutes,

  productDetailRoutes,

  productUsageStepRoutes,

  productNutritionRoutes,

  productShippingRoutes,

  productOfferRoutes,

  productCouponRoutes,

  productRewardRoutes,

  productReturnPolicyRoutes,

  productWarrantyRoutes,

  productComplianceRoutes,

  productUnitRoutes,

  sellerProfileRoutes,

});


/* =========================================================
   HELPER — PLAIN OBJECT
========================================================= */

function isPlainObject(value) {
  if (
    value === null ||
    typeof value !== "object"
  ) {
    return false;
  }

  const prototype =
    Object.getPrototypeOf(value);

  return (
    prototype === Object.prototype ||
    prototype === null
  );
}


/* =========================================================
   HELPER — VALID STRING
   ---------------------------------------------------------
   A valid string:
   • must be a string
   • must not be empty after trim
========================================================= */

function isValidString(value) {

  if (
    typeof value !== "string"
  ) {
    return false;
  }

  return value.trim().length >=
    ROUTE_CONFIG.MIN_PARAM_LENGTH;
}


/* =========================================================
   HELPER — PARAMETER NAME
========================================================= */

function isValidParameterName(value) {

  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    value.trim().length <=
      ROUTE_CONFIG.MAX_PARAM_LENGTH
  );
}


/* =========================================================
   HELPER — UUID V4
   ---------------------------------------------------------
   Required (*)
   Min: 36
   Max: 36
   Format: UUID v4
========================================================= */

function isUUIDv4(value) {

  if (
    !isValidString(value)
  ) {
    return false;
  }

  const normalized =
    value.trim();

  /* -------------------------------------------------------
     MIN LENGTH
  ------------------------------------------------------- */

  if (
    normalized.length <
    ROUTE_CONFIG.UUID_MIN_LENGTH
  ) {
    return false;
  }

  /* -------------------------------------------------------
     MAX LENGTH
  ------------------------------------------------------- */

  if (
    normalized.length >
    ROUTE_CONFIG.UUID_MAX_LENGTH
  ) {
    return false;
  }

  /* -------------------------------------------------------
     UUID v4 FORMAT
  ------------------------------------------------------- */

  return ROUTE_CONFIG.UUID_REGEX.test(
    normalized
  );
}


/* =========================================================
   HELPER — NORMALIZE UUID
========================================================= */

function normalizeUUID(value) {

  if (
    typeof value !== "string"
  ) {
    return value;
  }

  return value.trim().toLowerCase();
}


/* =========================================================
   COMMON PARAMETER ERROR
========================================================= */

function createParameterError({
  parameter,
  message,
  code = "INVALID_ROUTE_PARAMETER",
  statusCode = ROUTE_CONFIG.DEFAULT_ERROR_STATUS,
}) {

  const safeParameter =
    isValidParameterName(parameter)
      ? parameter.trim()
      : "parameter";


  const safeMessage =
    typeof message === "string" &&
    message.trim().length > 0
      ? message.trim()
      : `${safeParameter} is invalid.`;


  const safeCode =
    typeof code === "string" &&
    code.trim().length > 0
      ? code.trim()
      : "INVALID_ROUTE_PARAMETER";


  const safeStatus =
    Number.isInteger(statusCode) &&
    statusCode >= 400 &&
    statusCode <= 599
      ? statusCode
      : ROUTE_CONFIG.DEFAULT_ERROR_STATUS;


  const error =
    new Error(safeMessage);


  error.name =
    "RouteParameterValidationError";

  error.code =
    safeCode;

  error.statusCode =
    safeStatus;

  error.parameter =
    safeParameter;


  return error;
}


/* =========================================================
   GENERIC UUID PARAMETER VALIDATOR FACTORY
   ---------------------------------------------------------
   Automatically validates:

       Required (*)
       ↓
       String
       ↓
       Trim
       ↓
       Minimum length = 36
       ↓
       Maximum length = 36
       ↓
       UUID v4
       ↓
       Normalize lowercase

   IMPORTANT
   ---------------------------------------------------------
   This validates FORMAT only.

   It does NOT verify:
       • database existence
       • seller ownership
       • product ownership

   Those checks belong in the service layer.
========================================================= */

function validateUUIDParam(parameterName) {

  /* -------------------------------------------------------
     FACTORY VALIDATION
  ------------------------------------------------------- */

  if (
    !isValidParameterName(
      parameterName
    )
  ) {
    throw new TypeError(
      "[SJR CROWNIA] validateUUIDParam requires a valid parameter name."
    );
  }


  const normalizedParameterName =
    parameterName.trim();


  /* -------------------------------------------------------
     MIDDLEWARE
  ------------------------------------------------------- */

  return function validateUUIDRouteParameter(
    req,
    res,
    next
  ) {

    try {

      /* ---------------------------------------------------
         REQUEST PARAMETER OBJECT
      --------------------------------------------------- */

      if (
        !req ||
        typeof req !== "object"
      ) {
        return next(
          createParameterError({
            parameter:
              normalizedParameterName,

            code:
              "INVALID_REQUEST",

            message:
              "Invalid request object.",
          })
        );
      }


      if (
        !req.params ||
        typeof req.params !== "object"
      ) {
        return next(
          createParameterError({
            parameter:
              normalizedParameterName,

            code:
              "INVALID_ROUTE_PARAMETERS",

            message:
              "Route parameters are invalid.",
          })
        );
      }


      /* ---------------------------------------------------
         READ VALUE
      --------------------------------------------------- */

      const value =
        req.params[
          normalizedParameterName
        ];


      /* ---------------------------------------------------
         REQUIRED (*)
      --------------------------------------------------- */

      if (
        value === undefined ||
        value === null
      ) {
        return next(
          createParameterError({
            parameter:
              normalizedParameterName,

            code:
              "REQUIRED_ROUTE_PARAMETER",

            message:
              `${normalizedParameterName} is required.`,
          })
        );
      }


      /* ---------------------------------------------------
         TYPE
      --------------------------------------------------- */

      if (
        typeof value !== "string"
      ) {
        return next(
          createParameterError({
            parameter:
              normalizedParameterName,

            code:
              "INVALID_ROUTE_PARAMETER_TYPE",

            message:
              `${normalizedParameterName} must be a string.`,
          })
        );
      }


      /* ---------------------------------------------------
         TRIM
      --------------------------------------------------- */

      const normalized =
        value.trim();


      /* ---------------------------------------------------
         REQUIRED AFTER TRIM
      --------------------------------------------------- */

      if (
        normalized.length === 0
      ) {
        return next(
          createParameterError({
            parameter:
              normalizedParameterName,

            code:
              "REQUIRED_ROUTE_PARAMETER",

            message:
              `${normalizedParameterName} is required.`,
          })
        );
      }


      /* ---------------------------------------------------
         MIN LENGTH
      --------------------------------------------------- */

      if (
        normalized.length <
        ROUTE_CONFIG.UUID_MIN_LENGTH
      ) {
        return next(
          createParameterError({
            parameter:
              normalizedParameterName,

            code:
              "ROUTE_PARAMETER_TOO_SHORT",

            message:
              `${normalizedParameterName} must contain exactly ${ROUTE_CONFIG.UUID_MIN_LENGTH} characters.`,
          })
        );
      }


      /* ---------------------------------------------------
         MAX LENGTH
      --------------------------------------------------- */

      if (
        normalized.length >
        ROUTE_CONFIG.UUID_MAX_LENGTH
      ) {
        return next(
          createParameterError({
            parameter:
              normalizedParameterName,

            code:
              "ROUTE_PARAMETER_TOO_LONG",

            message:
              `${normalizedParameterName} must contain exactly ${ROUTE_CONFIG.UUID_MAX_LENGTH} characters.`,
          })
        );
      }


      /* ---------------------------------------------------
         UUID V4
      --------------------------------------------------- */

      if (
        !isUUIDv4(normalized)
      ) {
        return next(
          createParameterError({
            parameter:
              normalizedParameterName,

            code:
              "INVALID_UUID_V4",

            message:
              `${normalizedParameterName} must be a valid UUID v4.`,
          })
        );
      }


      /* ---------------------------------------------------
         NORMALIZE
      --------------------------------------------------- */

      req.params[
        normalizedParameterName
      ] =
        normalizeUUID(normalized);


      /* ---------------------------------------------------
         SUCCESS
      --------------------------------------------------- */

      return next();

    } catch (error) {

      return next(error);

    }

  };
}


/* =========================================================
   ID VALIDATORS
   ---------------------------------------------------------
   All IDs are UUID v4.

   Required (*)
   Min = 36
   Max = 36
========================================================= */

const validateProductId =
  validateUUIDParam("productId");


const validateMediaId =
  validateUUIDParam("mediaId");


const validateVariantId =
  validateUUIDParam("variantId");


const validateSpecificationId =
  validateUUIDParam("specificationId");


const validateDetailId =
  validateUUIDParam("detailId");


const validateStepId =
  validateUUIDParam("stepId");


const validateNutritionId =
  validateUUIDParam("nutritionId");


const validateShippingId =
  validateUUIDParam("shippingId");


const validateOfferId =
  validateUUIDParam("offerId");


const validateCouponId =
  validateUUIDParam("couponId");


const validateRewardId =
  validateUUIDParam("rewardId");


const validateReturnPolicyId =
  validateUUIDParam("returnPolicyId");


const validateWarrantyId =
  validateUUIDParam("warrantyId");


const validateComplianceId =
  validateUUIDParam("complianceId");


const validateUnitId =
  validateUUIDParam("unitId");


/* =========================================================
   PRODUCT ROUTE PARAM VALIDATOR
   ---------------------------------------------------------
   Useful when a child route only has :productId.
========================================================= */

function validateProductRouteParams(
  req,
  res,
  next
) {

  return validateProductId(
    req,
    res,
    next
  );
}


/* =========================================================
   CLIENT SELLER ID PROTECTION
   ---------------------------------------------------------
   sellerId MUST NEVER come from:

       req.body
       req.params
       req.query

   Seller identity must come only from:

       authenticated JWT

   NOTE:
   ---------------------------------------------------------
   This intentionally checks the top-level sellerId field.
   Nested business objects are handled by their own
   validators and must not be treated as authentication data.
========================================================= */

function rejectClientSellerIdentity(
  req,
  res,
  next
) {

  try {

    const locations = [];


    /* -----------------------------------------------------
       BODY
    ----------------------------------------------------- */

    if (
      isPlainObject(req.body) &&
      Object.prototype.hasOwnProperty.call(
        req.body,
        "sellerId"
      )
    ) {
      locations.push("body");
    }


    /* -----------------------------------------------------
       PARAMS
    ----------------------------------------------------- */

    if (
      isPlainObject(req.params) &&
      Object.prototype.hasOwnProperty.call(
        req.params,
        "sellerId"
      )
    ) {
      locations.push("params");
    }


    /* -----------------------------------------------------
       QUERY
    ----------------------------------------------------- */

    if (
      req.query &&
      typeof req.query === "object" &&
      Object.prototype.hasOwnProperty.call(
        req.query,
        "sellerId"
      )
    ) {
      locations.push("query");
    }


    /* -----------------------------------------------------
       REJECT
    ----------------------------------------------------- */

    if (
      locations.length > 0
    ) {

      return next(
        createParameterError({

          parameter:
            "sellerId",

          code:
            "CLIENT_SELLER_ID_NOT_ALLOWED",

          message:
            `sellerId must not be provided by the client (received in: ${locations.join(", ")}). Seller identity is taken from the authenticated JWT.`,

          statusCode:
            400,

        })
      );

    }


    return next();

  } catch (error) {

    return next(error);

  }

}


/* =========================================================
   STARTUP VALIDATION
========================================================= */


/* ---------------------------------------------------------
   AUTHENTICATION MIDDLEWARE
--------------------------------------------------------- */

if (
  typeof authenticateSellerJWT !==
  "function"
) {
  throw new TypeError(
    "[SJR CROWNIA] authenticateSellerJWT must be a function."
  );
}


/* ---------------------------------------------------------
   CHILD ROUTES
--------------------------------------------------------- */

for (
  const [
    name,
    routeModule
  ]
  of Object.entries(routeModules)
) {

  const isFunction =
    typeof routeModule ===
    "function";


  const isExpressRouter =
    routeModule &&
    typeof routeModule.use ===
      "function" &&
    typeof routeModule.stack !==
      "undefined";


  if (
    !isFunction &&
    !isExpressRouter
  ) {

    throw new TypeError(
      `[SJR CROWNIA] ${name} must export an Express router/function.`
    );

  }

}


/* =========================================================
   GLOBAL SELLER JWT AUTHENTICATION
   ---------------------------------------------------------
   Every route below requires seller authentication.

   The authenticated JWT is the ONLY trusted source for
   seller identity.
========================================================= */

router.use(
  authenticateSellerJWT
);


/* =========================================================
   CLIENT SELLER ID PROTECTION
   ---------------------------------------------------------
   Must run before any child route.
========================================================= */

router.use(
  rejectClientSellerIdentity
);


/* =========================================================
   PRODUCT DRAFT ROUTES
   ---------------------------------------------------------
   POST
   /api/seller/products/drafts

   GET
   /api/seller/products/drafts

   GET
   /api/seller/products/drafts/:productId

   PUT
   /api/seller/products/drafts/:productId

   DELETE
   /api/seller/products/drafts/:productId

   Body validation:
   ---------------------------------------------------------
   productDraftRoutes.js

   UUID validation:
   ---------------------------------------------------------
   Applied inside child router.
========================================================= */

router.use(
  "/products/drafts",
  productDraftRoutes
);


/* =========================================================
   MAIN PRODUCT CRUD ROUTES
   ---------------------------------------------------------
   POST
   /api/seller/products

   GET
   /api/seller/products

   GET
   /api/seller/products/:productId

   PUT
   /api/seller/products/:productId

   PATCH
   /api/seller/products/:productId

   DELETE
   /api/seller/products/:productId
========================================================= */

router.use(
  "/products",
  productRoutes
);


/* =========================================================
   PRODUCT MEDIA ROUTES
========================================================= */

router.use(
  "/products",
  productMediaRoutes
);


/* =========================================================
   PRODUCT VARIANT ROUTES
========================================================= */

router.use(
  "/products",
  productVariantRoutes
);


/* =========================================================
   PRODUCT SPECIFICATION ROUTES
========================================================= */

router.use(
  "/products",
  productSpecificationRoutes
);


/* =========================================================
   PRODUCT DETAIL ROUTES
========================================================= */

router.use(
  "/products",
  productDetailRoutes
);


/* =========================================================
   PRODUCT USAGE STEP ROUTES
========================================================= */

router.use(
  "/products",
  productUsageStepRoutes
);


/* =========================================================
   PRODUCT NUTRITION ROUTES
========================================================= */

router.use(
  "/products",
  productNutritionRoutes
);


/* =========================================================
   PRODUCT SHIPPING ROUTES
========================================================= */

router.use(
  "/products",
  productShippingRoutes
);


/* =========================================================
   PRODUCT OFFER ROUTES
========================================================= */

router.use(
  "/products",
  productOfferRoutes
);


/* =========================================================
   PRODUCT COUPON ROUTES
========================================================= */

router.use(
  "/products",
  productCouponRoutes
);


/* =========================================================
   PRODUCT REWARD ROUTES
========================================================= */

router.use(
  "/products",
  productRewardRoutes
);


/* =========================================================
   PRODUCT RETURN POLICY ROUTES
========================================================= */

router.use(
  "/products",
  productReturnPolicyRoutes
);


/* =========================================================
   PRODUCT WARRANTY ROUTES
========================================================= */

router.use(
  "/products",
  productWarrantyRoutes
);


/* =========================================================
   PRODUCT COMPLIANCE ROUTES
========================================================= */

router.use(
  "/products",
  productComplianceRoutes
);


/* =========================================================
   PRODUCT UNIT ROUTES
   ---------------------------------------------------------
   GET
   /api/seller/product-units

   POST
   /api/seller/product-units

   PUT
   /api/seller/product-units/:unitId

   DELETE
   /api/seller/product-units/:unitId

   All routes are protected by the JWT middleware above.
========================================================= */

router.use(
  "/product-units",
  productUnitRoutes
);


/* =========================================================
   SELLER PROFILE ROUTES
   ---------------------------------------------------------
   GET
   /api/seller/profile

   PUT
   /api/seller/profile
========================================================= */

router.use(
  "/profile",
  sellerProfileRoutes
);


/* =========================================================
   ARCHITECTURE NOTE
   ---------------------------------------------------------
   DO NOT apply validateProductId globally.

   CORRECT:

       router.get(
         "/:productId",
         validateUUIDParam("productId"),
         controller
       );

   CORRECT:

       router.delete(
         "/:productId/media/:mediaId",
         validateUUIDParam("productId"),
         validateUUIDParam("mediaId"),
         controller
       );

   WRONG:

       router.use(
         validateProductId
       );

   Why?

       POST /api/seller/products

   does not contain :productId.

   Therefore productId must only be validated on routes
   where the parameter actually exists.
========================================================= */


/* =========================================================
   EXPORT — ROUTER
========================================================= */

module.exports = router;


/* =========================================================
   EXPORT — SHARED UUID VALIDATOR
========================================================= */

module.exports.validateUUIDParam =
  validateUUIDParam;


/* =========================================================
   EXPORT — PRODUCT ID
========================================================= */

module.exports.validateProductId =
  validateProductId;


/* =========================================================
   EXPORT — MEDIA ID
========================================================= */

module.exports.validateMediaId =
  validateMediaId;


/* =========================================================
   EXPORT — VARIANT ID
========================================================= */

module.exports.validateVariantId =
  validateVariantId;


/* =========================================================
   EXPORT — SPECIFICATION ID
========================================================= */

module.exports.validateSpecificationId =
  validateSpecificationId;


/* =========================================================
   EXPORT — DETAIL ID
========================================================= */

module.exports.validateDetailId =
  validateDetailId;


/* =========================================================
   EXPORT — USAGE STEP ID
========================================================= */

module.exports.validateStepId =
  validateStepId;


/* =========================================================
   EXPORT — NUTRITION ID
========================================================= */

module.exports.validateNutritionId =
  validateNutritionId;


/* =========================================================
   EXPORT — SHIPPING ID
========================================================= */

module.exports.validateShippingId =
  validateShippingId;


/* =========================================================
   EXPORT — OFFER ID
========================================================= */

module.exports.validateOfferId =
  validateOfferId;


/* =========================================================
   EXPORT — COUPON ID
========================================================= */

module.exports.validateCouponId =
  validateCouponId;


/* =========================================================
   EXPORT — REWARD ID
========================================================= */

module.exports.validateRewardId =
  validateRewardId;


/* =========================================================
   EXPORT — RETURN POLICY ID
========================================================= */

module.exports.validateReturnPolicyId =
  validateReturnPolicyId;


/* =========================================================
   EXPORT — WARRANTY ID
========================================================= */

module.exports.validateWarrantyId =
  validateWarrantyId;


/* =========================================================
   EXPORT — COMPLIANCE ID
========================================================= */

module.exports.validateComplianceId =
  validateComplianceId;


/* =========================================================
   EXPORT — PRODUCT UNIT ID
========================================================= */

module.exports.validateUnitId =
  validateUnitId;


/* =========================================================
   EXPORT — PRODUCT ROUTE PARAMS
========================================================= */

module.exports.validateProductRouteParams =
  validateProductRouteParams;


/* =========================================================
   EXPORT — SELLER ID PROTECTION
========================================================= */

module.exports.rejectClientSellerIdentity =
  rejectClientSellerIdentity;


/* =========================================================
   EXPORT — ERROR FACTORY
========================================================= */

module.exports.createParameterError =
  createParameterError;


/* =========================================================
   EXPORT — ROUTE CONFIG
========================================================= */

module.exports.ROUTE_CONFIG =
  ROUTE_CONFIG;


/* =========================================================
   EXPORT — HELPERS
   ---------------------------------------------------------
   Useful for child routers/tests if needed.
========================================================= */

module.exports.isUUIDv4 =
  isUUIDv4;

module.exports.isValidString =
  isValidString;

module.exports.normalizeUUID =
  normalizeUUID;