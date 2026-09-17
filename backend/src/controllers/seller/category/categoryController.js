"use strict";

/*
=========================================================
SJR CROWNIA
CATEGORY CONTROLLER
=========================================================

FILE:
src/controllers/seller/category/categoryController.js

RESPONSIBILITY
---------------------------------------------------------
Express request/response handling for Category Management.

CATEGORY LEVELS
---------------------------------------------------------
Level 0 → Category
Level 1 → Sub Category
Level 2 → Sub Sub Category

SOCKET EVENTS
---------------------------------------------------------

Generic:
- category:created
- category:updated
- category:deleted

Level-specific:
- subcategory:created
- subcategory:updated
- subcategory:deleted

- subsubcategory:created
- subsubcategory:updated
- subsubcategory:deleted

IMAGE FLOW
---------------------------------------------------------

multipart/form-data
        ↓
Multer
        ↓
Sharp
        ↓
req.file.url
        ↓
Controller
        ↓
CategoryService
        ↓
MySQL
        ↓
Socket.IO
        ↓
All seller clients
=========================================================
*/


/* =========================================================
   SERVICES
========================================================= */

const CategoryService = require(
  "../../../services/seller/category/categoryService"
);


/* =========================================================
   CONSTANTS
========================================================= */

const {
  CATEGORY_SUCCESS_CODES = {},
  CATEGORY_ERROR_CODES = {},
} = require(
  "../../../constants/seller/category/categoryConstants"
);


/* =========================================================
   GENERAL HELPERS
========================================================= */


/*
---------------------------------------------------------
CHECK PLAIN OBJECT
---------------------------------------------------------
*/

const isPlainObject = (value) => {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value)
  );
};


/*
---------------------------------------------------------
CONVERT SEQUELIZE INSTANCE TO PLAIN OBJECT
---------------------------------------------------------
*/

const toPlainCategory = (category) => {
  if (!category) {
    return null;
  }

  if (
    typeof category.toJSON === "function"
  ) {
    return category.toJSON();
  }

  if (
    isPlainObject(category)
  ) {
    return category;
  }

  return null;
};


/*
---------------------------------------------------------
NORMALIZE ID
---------------------------------------------------------
*/

const normalizeId = (value) => {
  if (
    value === null ||
    value === undefined
  ) {
    return null;
  }

  const normalized =
    String(value).trim();

  return normalized
    ? normalized
    : null;
};


/*
---------------------------------------------------------
NORMALIZE AUTHENTICATED USER ID
---------------------------------------------------------

Seller/Admin IDs are INTEGER values.
---------------------------------------------------------
*/

const normalizeAuthenticatedUserId = (
  value
) => {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return null;
  }

  const numericValue =
    Number(value);

  if (
    !Number.isSafeInteger(numericValue) ||
    numericValue <= 0
  ) {
    return null;
  }

  return numericValue;
};


/*
---------------------------------------------------------
NORMALIZE ROLE
---------------------------------------------------------
*/

const normalizeRole = (
  role
) => {
  if (
    role === null ||
    role === undefined
  ) {
    return null;
  }

  const normalized =
    String(role)
      .trim()
      .toUpperCase();

  return normalized || null;
};


/*
---------------------------------------------------------
NORMALIZE CATEGORY LEVEL
---------------------------------------------------------
*/

const normalizeCategoryLevel = (
  value
) => {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return null;
  }

  const numericLevel =
    Number(value);

  if (
    !Number.isInteger(numericLevel)
  ) {
    return null;
  }

  return numericLevel;
};


/* =========================================================
   CATEGORY LEVEL DETECTION
========================================================= */


/*
---------------------------------------------------------
GET CATEGORY LEVEL
---------------------------------------------------------

Priority:

1. level
2. categoryLevel
3. category_level
4. depth
5. parentSubcategoryId
6. parentCategoryId / parentId

This works with both Sequelize instances and
plain JavaScript objects.
---------------------------------------------------------
*/

const getCategoryLevel = (
  category
) => {

  if (!category) {
    return null;
  }

  const safeCategory =
    toPlainCategory(category);

  if (!safeCategory) {
    return null;
  }


  /*
  -------------------------------------------------------
  DIRECT LEVEL
  -------------------------------------------------------
  */

  const directLevel =
    normalizeCategoryLevel(
      safeCategory.level ??
      safeCategory.categoryLevel ??
      safeCategory.category_level ??
      safeCategory.depth
    );


  if (
    directLevel !== null
  ) {
    return directLevel;
  }


  /*
  -------------------------------------------------------
  SUB-SUBCATEGORY
  -------------------------------------------------------
  */

  const parentSubcategoryId =
    normalizeId(
      safeCategory.parentSubcategoryId ??
      safeCategory.parent_subcategory_id
    );


  if (
    parentSubcategoryId
  ) {
    return 2;
  }


  /*
  -------------------------------------------------------
  SUBCATEGORY
  -------------------------------------------------------
  */

  const parentCategoryId =
    normalizeId(
      safeCategory.parentCategoryId ??
      safeCategory.parent_category_id ??
      safeCategory.parentId ??
      safeCategory.parent_id
    );


  if (
    parentCategoryId
  ) {
    return 1;
  }


  /*
  -------------------------------------------------------
  ROOT CATEGORY
  -------------------------------------------------------
  */

  return 0;
};


/*
---------------------------------------------------------
GET SOCKET ENTITY
---------------------------------------------------------
*/

const getCategorySocketEntity = (
  category
) => {

  const level =
    getCategoryLevel(category);


  switch (level) {

    case 0:
      return "category";

    case 1:
      return "subcategory";

    case 2:
      return "subsubcategory";

    default:
      return "category";
  }
};


/*
---------------------------------------------------------
BUILD SOCKET EVENT
---------------------------------------------------------
*/

const buildCategorySocketEvent = (
  category,
  action
) => {

  const entity =
    getCategorySocketEntity(
      category
    );


  return `${entity}:${action}`;
};


/* =========================================================
   AUTHENTICATION HELPERS
========================================================= */


/*
---------------------------------------------------------
GET AUTHENTICATED USER ID
---------------------------------------------------------

Supported:

req.user.id
req.seller.id

Never read creator ID from request body.
---------------------------------------------------------
*/

const getAuthenticatedUserId = (
  req
) => {

  const rawUserId =
    req.user?.id ??
    req.seller?.id ??
    null;


  return normalizeAuthenticatedUserId(
    rawUserId
  );
};


/*
---------------------------------------------------------
GET AUTHENTICATED ROLE
---------------------------------------------------------
*/

const getAuthenticatedUserRole = (
  req
) => {

  const role =
    req.user?.role ??
    req.seller?.role ??
    null;


  return normalizeRole(role);
};


/*
---------------------------------------------------------
CHECK ADMIN
---------------------------------------------------------
*/

const isAuthenticatedAdmin = (
  req
) => {

  const role =
    getAuthenticatedUserRole(req);


  return (
    role === "ADMIN" ||
    role === "SUPERADMIN"
  );
};


/* =========================================================
   SOCKET.IO
========================================================= */


/*
---------------------------------------------------------
ALLOWED EVENTS
---------------------------------------------------------
*/

const ALLOWED_CATEGORY_SOCKET_EVENTS =
  new Set([
    "category:created",
    "category:updated",
    "category:deleted",

    "subcategory:created",
    "subcategory:updated",
    "subcategory:deleted",

    "subsubcategory:created",
    "subsubcategory:updated",
    "subsubcategory:deleted",
  ]);


/*
---------------------------------------------------------
EMIT CATEGORY EVENT
---------------------------------------------------------

Socket.IO instance:

req.app.get("io")

Room:

sellers

Socket failure must NEVER fail database operation.
---------------------------------------------------------
*/

const emitCategoryEvent = (
  req,
  event,
  payload
) => {

  try {

    const io =
      req.app?.get("io");


    /*
    -------------------------------------------------------
    SOCKET NOT AVAILABLE
    -------------------------------------------------------
    */

    if (!io) {

      console.warn(
        "[CATEGORY_SOCKET] Socket.IO instance not found."
      );

      return false;
    }


    /*
    -------------------------------------------------------
    EVENT VALIDATION
    -------------------------------------------------------
    */

    if (
      !ALLOWED_CATEGORY_SOCKET_EVENTS.has(
        event
      )
    ) {

      console.warn(
        "[CATEGORY_SOCKET] Unsupported event:",
        event
      );

      return false;
    }


    /*
    -------------------------------------------------------
    EMIT
    -------------------------------------------------------
    */

    io
      .to("sellers")
      .emit(
        event,
        payload
      );


    console.log(
      `[CATEGORY_SOCKET] ${event} emitted.`
    );


    return true;

  } catch (error) {

    console.error(
      "[CATEGORY_SOCKET_ERROR]",
      {
        event,
        message:
          error?.message,
      }
    );


    return false;
  }
};


/*
---------------------------------------------------------
EMIT GENERIC + LEVEL-SPECIFIC EVENT
---------------------------------------------------------
*/

const emitCategoryLevelEvent = (
  req,
  action,
  category,
  payload = {}
) => {

  try {

    const safeCategory =
      toPlainCategory(category);


    /*
    -------------------------------------------------------
    GENERIC EVENT
    -------------------------------------------------------
    */

    const genericEvent =
      `category:${action}`;


    const genericPayload = {
      ...payload,
    };


    if (
      safeCategory &&
      !genericPayload.category
    ) {

      genericPayload.category =
        safeCategory;
    }


    /*
    -------------------------------------------------------
    CATEGORY ID
    -------------------------------------------------------
    */

    if (
      !genericPayload.categoryId
    ) {

      const categoryId =
        normalizeId(
          safeCategory?.id ??
          safeCategory?.categoryId ??
          payload?.categoryId
        );


      if (categoryId) {

        genericPayload.categoryId =
          categoryId;
      }
    }


    emitCategoryEvent(
      req,
      genericEvent,
      genericPayload
    );


    /*
    -------------------------------------------------------
    LEVEL-SPECIFIC EVENT
    -------------------------------------------------------
    */

    const specificEvent =
      buildCategorySocketEvent(
        safeCategory,
        action
      );


    const specificPayload = {
      ...payload,
    };


    if (
      safeCategory &&
      !specificPayload.category
    ) {

      specificPayload.category =
        safeCategory;
    }


    if (
      !specificPayload.categoryId
    ) {

      const categoryId =
        normalizeId(
          safeCategory?.id ??
          safeCategory?.categoryId ??
          payload?.categoryId
        );


      if (categoryId) {

        specificPayload.categoryId =
          categoryId;
      }
    }


    emitCategoryEvent(
      req,
      specificEvent,
      specificPayload
    );


    return true;

  } catch (error) {

    console.error(
      "[CATEGORY_SOCKET_LEVEL_ERROR]",
      {
        action,
        message:
          error?.message,
      }
    );


    return false;
  }
};


/* =========================================================
   RESPONSE HELPERS
========================================================= */


/*
---------------------------------------------------------
SUCCESS RESPONSE
---------------------------------------------------------
*/

const sendSuccess = ({
  res,
  statusCode = 200,
  code = null,
  message = "Operation successful.",
  data = null,
}) => {

  const response = {
    success: true,
    message,
  };


  if (
    code !== null &&
    code !== undefined
  ) {

    response.code = code;
  }


  response.data = data;


  return res
    .status(statusCode)
    .json(response);
};


/*
---------------------------------------------------------
ERROR RESPONSE
---------------------------------------------------------
*/

const sendError = ({
  res,
  statusCode = 500,
  code = "CATEGORY_INTERNAL_ERROR",
  message = "An unexpected error occurred.",
  errors = null,
}) => {

  const response = {
    success: false,
    code,
    message,
  };


  if (
    errors !== null &&
    errors !== undefined
  ) {

    response.errors = errors;
  }


  return res
    .status(statusCode)
    .json(response);
};


/* =========================================================
   ERROR HANDLING
========================================================= */


/*
---------------------------------------------------------
CATEGORY SERVICE ERROR
---------------------------------------------------------
*/

const isCategoryServiceError = (
  error
) => {

  return (
    typeof CategoryService?.CategoryServiceError ===
      "function" &&
    error instanceof
      CategoryService.CategoryServiceError
  );
};


/*
---------------------------------------------------------
CONTROLLER ERROR HANDLER
---------------------------------------------------------
*/

const handleControllerError = (
  res,
  error
) => {

  console.error(
    "[CATEGORY_CONTROLLER_ERROR]",
    {
      name:
        error?.name,

      code:
        error?.code,

      message:
        error?.message,
    }
  );


  /*
  =======================================================
  CATEGORY SERVICE ERROR
  =======================================================
  */

  if (
    isCategoryServiceError(error)
  ) {

    return sendError({
      res,

      statusCode:
        Number.isInteger(
          error.statusCode
        )
          ? error.statusCode
          : 400,

      code:
        error.code ||
        "CATEGORY_ERROR",

      message:
        error.message ||
        "Category operation failed.",
    });
  }


  /*
  =======================================================
  MULTER ERROR
  =======================================================
  */

  if (
    error?.name === "MulterError"
  ) {

    let message =
      "Category image upload failed.";

    let code =
      "CATEGORY_IMAGE_INVALID";


    switch (error.code) {

      case "LIMIT_FILE_SIZE":

        code =
          "CATEGORY_IMAGE_TOO_LARGE";

        message =
          "Category image must not exceed 5 MB.";

        break;


      case "LIMIT_UNEXPECTED_FILE":

        code =
          "CATEGORY_IMAGE_INVALID";

        message =
          'Unexpected image field. Use "image".';

        break;


      case "LIMIT_FILE_COUNT":

        code =
          "CATEGORY_IMAGE_INVALID";

        message =
          "Only one category image is allowed.";

        break;


      case "LIMIT_FIELD_COUNT":

        code =
          "CATEGORY_IMAGE_INVALID";

        message =
          "Too many form fields were submitted.";

        break;


      case "LIMIT_PART_COUNT":

        code =
          "CATEGORY_IMAGE_INVALID";

        message =
          "Too many multipart form parts were submitted.";

        break;


      default:
        break;
    }


    return sendError({
      res,

      statusCode: 400,

      code,

      message,
    });
  }


  /*
  =======================================================
  IMAGE ERRORS
  =======================================================
  */

  const imageErrorCodes =
    new Set([
      "INVALID_IMAGE_TYPE",
      "INVALID_IMAGE_FORMAT",
      "INVALID_IMAGE_DATA",
      "INVALID_IMAGE_DIMENSIONS",
      "IMAGE_DIMENSIONS_TOO_LARGE",
      "INVALID_IMAGE",
      "CATEGORY_IMAGE_INVALID",
      "CATEGORY_IMAGE_TOO_LARGE",
      "CATEGORY_IMAGE_TYPE_NOT_ALLOWED",
      "CATEGORY_IMAGE_PROCESSING_FAILED",
      "CATEGORY_IMAGE_UPLOAD_FAILED",
    ]);


  if (
    imageErrorCodes.has(
      error?.code
    )
  ) {

    return sendError({
      res,

      statusCode:
        error.statusCode || 400,

      code:
        error.code,

      message:
        error.message ||
        "Invalid category image.",
    });
  }


  /*
  =======================================================
  SEQUELIZE VALIDATION
  =======================================================
  */

  if (
    error?.name ===
    "SequelizeValidationError"
  ) {

    const errors =
      Array.isArray(error.errors)
        ? error.errors.map(
            (item) => ({
              field:
                item.path || null,

              message:
                item.message ||
                "Invalid value.",
            })
          )
        : null;


    return sendError({
      res,

      statusCode: 400,

      code:
        "CATEGORY_VALIDATION_ERROR",

      message:
        "Category validation failed.",

      errors,
    });
  }


  /*
  =======================================================
  UNIQUE CONSTRAINT
  =======================================================
  */

  if (
    error?.name ===
    "SequelizeUniqueConstraintError"
  ) {

    return sendError({
      res,

      statusCode: 409,

      code:
        CATEGORY_ERROR_CODES
          ?.CATEGORY_DUPLICATE ||
        "CATEGORY_DUPLICATE",

      message:
        "A category with the same name already exists here.",
    });
  }


  /*
  =======================================================
  FOREIGN KEY
  =======================================================
  */

  if (
    error?.name ===
    "SequelizeForeignKeyConstraintError"
  ) {

    return sendError({
      res,

      statusCode: 400,

      code:
        "CATEGORY_FOREIGN_KEY_ERROR",

      message:
        "The category references an invalid related record.",
    });
  }


  /*
  =======================================================
  EMPTY RESULT
  =======================================================
  */

  if (
    error?.name ===
    "SequelizeEmptyResultError"
  ) {

    return sendError({
      res,

      statusCode: 404,

      code:
        "CATEGORY_NOT_FOUND",

      message:
        "Category not found.",
    });
  }


  /*
  =======================================================
  OPTIMISTIC LOCK
  =======================================================
  */

  if (
    error?.name ===
    "SequelizeOptimisticLockError"
  ) {

    return sendError({
      res,

      statusCode: 409,

      code:
        "CATEGORY_CONFLICT",

      message:
        "The category was modified by another request. Please refresh and try again.",
    });
  }


  /*
  =======================================================
  INVALID UUID
  =======================================================
  */

  if (
    error?.name ===
      "SequelizeDatabaseError" &&
    /invalid input syntax for type uuid/i.test(
      error?.message || ""
    )
  ) {

    return sendError({
      res,

      statusCode: 400,

      code:
        "CATEGORY_INVALID_ID",

      message:
        "The category ID is invalid.",
    });
  }


  /*
  =======================================================
  DATABASE ERROR
  =======================================================
  */

  if (
    error?.name ===
    "SequelizeDatabaseError"
  ) {

    return sendError({
      res,

      statusCode: 500,

      code:
        "CATEGORY_DATABASE_ERROR",

      message:
        "A database error occurred while processing the category.",
    });
  }


  /*
  =======================================================
  GENERAL VALIDATION
  =======================================================
  */

  if (
    error?.name ===
    "ValidationError"
  ) {

    return sendError({
      res,

      statusCode: 400,

      code:
        "CATEGORY_VALIDATION_ERROR",

      message:
        error.message ||
        "Category validation failed.",
    });
  }


  /*
  =======================================================
  UNKNOWN ERROR
  =======================================================
  */

  return sendError({
    res,

    statusCode: 500,

    code:
      "CATEGORY_INTERNAL_ERROR",

    message:
      "Unable to process category request.",
  });
};


/* =========================================================
   BUILD SAFE CATEGORY DATA
========================================================= */


/*
---------------------------------------------------------
BUILD CATEGORY DATA
---------------------------------------------------------

Allowed frontend fields:

- name
- description
- parentId
- image

Never trust:

- id
- createdBy
- creatorId
- sellerId
- userId
- level
- isLocked
- isActive
- role
- isAdmin
---------------------------------------------------------
*/

const buildCategoryData = (
  req,
  validatedData = {}
) => {

  const data = {};


  if (
    !isPlainObject(validatedData)
  ) {

    return data;
  }


  /*
  -------------------------------------------------------
  NAME
  -------------------------------------------------------
  */

  if (
    Object.prototype.hasOwnProperty.call(
      validatedData,
      "name"
    )
  ) {

    data.name =
      validatedData.name;
  }


  /*
  -------------------------------------------------------
  DESCRIPTION
  -------------------------------------------------------
  */

  if (
    Object.prototype.hasOwnProperty.call(
      validatedData,
      "description"
    )
  ) {

    data.description =
      validatedData.description;
  }


  /*
  -------------------------------------------------------
  PARENT ID
  -------------------------------------------------------
  */

  if (
    Object.prototype.hasOwnProperty.call(
      validatedData,
      "parentId"
    )
  ) {

    data.parentId =
      validatedData.parentId;
  }


  /*
  -------------------------------------------------------
  IMAGE
  -------------------------------------------------------

  Priority:

  1. Sharp processed image
  2. Validator-provided image
  -------------------------------------------------------
  */

  if (
    req.file?.url
  ) {

    data.image =
      req.file.url;

  } else if (
    Object.prototype.hasOwnProperty.call(
      validatedData,
      "image"
    )
  ) {

    data.image =
      validatedData.image;
  }


  /*
  -------------------------------------------------------
  SECURITY CLEANUP
  -------------------------------------------------------
  */

  delete data.id;
  delete data.createdBy;
  delete data.creatorId;
  delete data.sellerId;
  delete data.userId;
  delete data.level;
  delete data.isLocked;
  delete data.isActive;
  delete data.role;
  delete data.isAdmin;


  return data;
};


/* =========================================================
   CREATE CATEGORY
========================================================= */


/*
POST:
/api/seller/categories
---------------------------------------------------------
*/

const createCategory = async (
  req,
  res
) => {

  try {

    /*
    =======================================================
    AUTHENTICATION
    =======================================================
    */

    const creatorId =
      getAuthenticatedUserId(req);


    if (
      creatorId === null
    ) {

      return sendError({
        res,

        statusCode: 401,

        code:
          "AUTHENTICATION_REQUIRED",

        message:
          "Authentication is required to create a category.",
      });
    }


    /*
    =======================================================
    VALIDATED DATA
    =======================================================
    */

    const validatedData =
      isPlainObject(
        req.categoryData
      )
        ? req.categoryData
        : {};


    /*
    =======================================================
    SAFE DATA
    =======================================================
    */

    const data =
      buildCategoryData(
        req,
        validatedData
      );


    /*
    =======================================================
    BASIC VALIDATION
    =======================================================
    */

    if (
      !data.name ||
      String(data.name).trim() === ""
    ) {

      return sendError({
        res,

        statusCode: 400,

        code:
          "CATEGORY_NAME_REQUIRED",

        message:
          "Category name is required.",
      });
    }


    /*
    =======================================================
    SERVICE
    =======================================================
    */

    const result =
      await CategoryService.createCategory({
        data,

        creatorId,
      });


    /*
    =======================================================
    IMPORTANT
    =======================================================

    Service returns:

    {
      success,
      code,
      message,
      category
    }

    Therefore use result.category for socket.
    =======================================================
    */

    const category =
      toPlainCategory(
        result?.category
      );


    /*
    =======================================================
    REALTIME
    =======================================================
    */

    if (category) {

      emitCategoryLevelEvent(
        req,

        "created",

        category,

        {
          category,

          categoryId:
            normalizeId(
              category.id
            ),
        }
      );
    }


    /*
    =======================================================
    RESPONSE
    =======================================================
    */

    return sendSuccess({
      res,

      statusCode: 201,

      code:
        result?.code ||
        CATEGORY_SUCCESS_CODES
          .CATEGORY_CREATED ||
        "CATEGORY_CREATED",

      message:
        result?.message ||
        "Category created successfully.",

      data: {
        category,
      },
    });

  } catch (error) {

    return handleControllerError(
      res,
      error
    );
  }
};


/* =========================================================
   GET CATEGORIES
========================================================= */


/*
GET:
/api/seller/categories
---------------------------------------------------------
*/

const getCategories = async (
  req,
  res
) => {

  try {

    const {
      parentId,
      level,
      search,
      isActive,
    } = req.query;


    /*
    -------------------------------------------------------
    PARENT ID
    -------------------------------------------------------
    */

    const parsedParentId =
      parentId === undefined ||
      parentId === null ||
      String(parentId).trim() === ""
        ? undefined
        : String(parentId).trim();


    /*
    -------------------------------------------------------
    LEVEL
    -------------------------------------------------------
    */

    let parsedLevel;


    if (
      level !== undefined &&
      level !== null &&
      level !== ""
    ) {

      parsedLevel =
        Number(level);


      if (
        !Number.isInteger(
          parsedLevel
        ) ||
        parsedLevel < 0
      ) {

        return sendError({
          res,

          statusCode: 400,

          code:
            "CATEGORY_INVALID_LEVEL",

          message:
            "Category level must be a valid non-negative integer.",
        });
      }
    }


    /*
    -------------------------------------------------------
    ACTIVE
    -------------------------------------------------------
    */

    let parsedIsActive = true;


    if (
      isActive !== undefined &&
      isActive !== null &&
      isActive !== ""
    ) {

      const normalized =
        String(isActive)
          .trim()
          .toLowerCase();


      if (
        normalized === "true"
      ) {

        parsedIsActive = true;

      } else if (
        normalized === "false"
      ) {

        parsedIsActive = false;

      } else {

        return sendError({
          res,

          statusCode: 400,

          code:
            "CATEGORY_INVALID_ACTIVE_STATUS",

          message:
            "isActive must be true or false.",
        });
      }
    }


    /*
    -------------------------------------------------------
    SERVICE
    -------------------------------------------------------
    */

    const result =
      await CategoryService.getCategories({
        parentId:
          parsedParentId,

        level:
          parsedLevel,

        search:
          search !== undefined &&
          search !== null
            ? String(search).trim()
            : undefined,

        isActive:
          parsedIsActive,
      });


    /*
    -------------------------------------------------------
    SERVICE RESULT
    -------------------------------------------------------

    result:

    {
      success,
      code,
      count,
      categories
    }
    -------------------------------------------------------
    */

    const categories =
      Array.isArray(
        result?.categories
      )
        ? result.categories
        : [];


    return sendSuccess({
      res,

      statusCode: 200,

      code:
        result?.code ||
        CATEGORY_SUCCESS_CODES
          .CATEGORIES_FETCHED ||
        "CATEGORIES_FETCHED",

      message:
        "Categories fetched successfully.",

      data: {
        categories,

        count:
          result?.count ??
          categories.length,
      },
    });

  } catch (error) {

    return handleControllerError(
      res,
      error
    );
  }
};


/* =========================================================
   GET SINGLE CATEGORY
========================================================= */


/*
GET:
/api/seller/categories/:id
---------------------------------------------------------
*/

const getCategory = async (
  req,
  res
) => {

  try {

    const id =
      normalizeId(
        req.params?.id
      );


    if (!id) {

      return sendError({
        res,

        statusCode: 400,

        code:
          "CATEGORY_ID_REQUIRED",

        message:
          "Category ID is required.",
      });
    }


    const result =
      await CategoryService.getCategory(
        id
      );


    const category =
      toPlainCategory(
        result?.category
      );


    return sendSuccess({
      res,

      statusCode: 200,

      code:
        result?.code ||
        CATEGORY_SUCCESS_CODES
          .CATEGORY_FETCHED ||
        "CATEGORY_FETCHED",

      message:
        "Category fetched successfully.",

      data: {
        category,
      },
    });

  } catch (error) {

    return handleControllerError(
      res,
      error
    );
  }
};


/* =========================================================
   GET ROOT CATEGORIES
========================================================= */


/*
GET:
/api/seller/categories/root
---------------------------------------------------------
*/

const getRootCategories = async (
  req,
  res
) => {

  try {

    const categories =
      await CategoryService.getRootCategories();


    return sendSuccess({
      res,

      statusCode: 200,

      code:
        CATEGORY_SUCCESS_CODES
          .CATEGORIES_FETCHED ||
        "CATEGORIES_FETCHED",

      message:
        "Root categories fetched successfully.",

      data: {
        categories,

        count:
          Array.isArray(categories)
            ? categories.length
            : 0,
      },
    });

  } catch (error) {

    return handleControllerError(
      res,
      error
    );
  }
};


/* =========================================================
   GET CHILDREN
========================================================= */


/*
GET:
/api/seller/categories/:id/children
---------------------------------------------------------
*/

const getChildren = async (
  req,
  res
) => {

  try {

    const id =
      normalizeId(
        req.params?.id
      );


    if (!id) {

      return sendError({
        res,

        statusCode: 400,

        code:
          "CATEGORY_ID_REQUIRED",

        message:
          "Category ID is required.",
      });
    }


    const children =
      await CategoryService.getChildren(
        id
      );


    return sendSuccess({
      res,

      statusCode: 200,

      code:
        CATEGORY_SUCCESS_CODES
          .CATEGORY_CHILDREN_FETCHED ||
        CATEGORY_SUCCESS_CODES
          .CATEGORIES_FETCHED ||
        "CATEGORY_CHILDREN_FETCHED",

      message:
        "Child categories fetched successfully.",

      data: {
        categories:
          children,

        count:
          Array.isArray(children)
            ? children.length
            : 0,
      },
    });

  } catch (error) {

    return handleControllerError(
      res,
      error
    );
  }
};


/* =========================================================
   GET CATEGORY HIERARCHY
========================================================= */


/*
GET:
/api/seller/categories/:id/hierarchy
---------------------------------------------------------
*/

const getCategoryHierarchy = async (
  req,
  res
) => {

  try {

    const id =
      normalizeId(
        req.params?.id
      );


    if (!id) {

      return sendError({
        res,

        statusCode: 400,

        code:
          "CATEGORY_ID_REQUIRED",

        message:
          "Category ID is required.",
      });
    }


    const result =
      await CategoryService.getCategoryHierarchy(
        id
      );


    const hierarchy =
      toPlainCategory(
        result?.category
      );


    return sendSuccess({
      res,

      statusCode: 200,

      code:
        result?.code ||
        CATEGORY_SUCCESS_CODES
          .CATEGORY_HIERARCHY_FETCHED ||
        CATEGORY_SUCCESS_CODES
          .CATEGORY_FETCHED ||
        "CATEGORY_HIERARCHY_FETCHED",

      message:
        "Category hierarchy fetched successfully.",

      data: {
        hierarchy,
      },
    });

  } catch (error) {

    return handleControllerError(
      res,
      error
    );
  }
};


/* =========================================================
   GET CATEGORY PATH
========================================================= */


/*
GET:
/api/seller/categories/:id/path
---------------------------------------------------------
*/

const getCategoryPath = async (
  req,
  res
) => {

  try {

    const id =
      normalizeId(
        req.params?.id
      );


    if (!id) {

      return sendError({
        res,

        statusCode: 400,

        code:
          "CATEGORY_ID_REQUIRED",

        message:
          "Category ID is required.",
      });
    }


    const categoryPath =
      await CategoryService.getCategoryPath(
        id
      );


    return sendSuccess({
      res,

      statusCode: 200,

      code:
        CATEGORY_SUCCESS_CODES
          .CATEGORY_PATH_FETCHED ||
        CATEGORY_SUCCESS_CODES
          .CATEGORY_FETCHED ||
        "CATEGORY_PATH_FETCHED",

      message:
        "Category path fetched successfully.",

      data: {
        path:
          categoryPath,
      },
    });

  } catch (error) {

    return handleControllerError(
      res,
      error
    );
  }
};


/* =========================================================
   UPDATE CATEGORY
========================================================= */


/*
PUT:
/api/seller/categories/:id
---------------------------------------------------------
*/

const updateCategory = async (
  req,
  res
) => {

  try {

    /*
    =======================================================
    AUTHENTICATION
    =======================================================
    */

    const userId =
      getAuthenticatedUserId(req);


    if (
      userId === null
    ) {

      return sendError({
        res,

        statusCode: 401,

        code:
          "AUTHENTICATION_REQUIRED",

        message:
          "Authentication is required to update a category.",
      });
    }


    /*
    =======================================================
    CATEGORY ID
    =======================================================
    */

    const categoryId =
      normalizeId(
        req.params?.id
      );


    if (!categoryId) {

      return sendError({
        res,

        statusCode: 400,

        code:
          "CATEGORY_ID_REQUIRED",

        message:
          "Category ID is required.",
      });
    }


    /*
    =======================================================
    ADMIN
    =======================================================
    */

    const isAdmin =
      isAuthenticatedAdmin(req);


    /*
    =======================================================
    VALIDATED DATA
    =======================================================
    */

    const validatedData =
      isPlainObject(
        req.categoryData
      )
        ? req.categoryData
        : {};


    /*
    =======================================================
    SAFE DATA
    =======================================================
    */

    const data =
      buildCategoryData(
        req,
        validatedData
      );


    /*
    =======================================================
    SERVICE
    =======================================================
    */

    const result =
      await CategoryService.updateCategory({
        categoryId,

        data,

        userId,

        isAdmin,
      });


    /*
    =======================================================
    IMPORTANT
    =======================================================

    Service returns:

    {
      success,
      code,
      message,
      category
    }

    Use result.category.
    =======================================================
    */

    const category =
      toPlainCategory(
        result?.category
      );


    /*
    =======================================================
    REALTIME
    =======================================================
    */

    if (category) {

      emitCategoryLevelEvent(
        req,

        "updated",

        category,

        {
          category,

          categoryId,
        }
      );
    }


    /*
    =======================================================
    RESPONSE
    =======================================================
    */

    return sendSuccess({
      res,

      statusCode: 200,

      code:
        result?.code ||
        CATEGORY_SUCCESS_CODES
          .CATEGORY_UPDATED ||
        "CATEGORY_UPDATED",

      message:
        result?.message ||
        "Category updated successfully.",

      data: {
        category,
      },
    });

  } catch (error) {

    return handleControllerError(
      res,
      error
    );
  }
};


/* =========================================================
   DELETE CATEGORY
========================================================= */


/*
DELETE:
/api/seller/categories/:id
---------------------------------------------------------
*/

const deleteCategory = async (
  req,
  res
) => {

  try {

    /*
    =======================================================
    AUTHENTICATION
    =======================================================
    */

    const userId =
      getAuthenticatedUserId(req);


    if (
      userId === null
    ) {

      return sendError({
        res,

        statusCode: 401,

        code:
          "AUTHENTICATION_REQUIRED",

        message:
          "Authentication is required to delete a category.",
      });
    }


    /*
    =======================================================
    CATEGORY ID
    =======================================================
    */

    const categoryId =
      normalizeId(
        req.params?.id
      );


    if (!categoryId) {

      return sendError({
        res,

        statusCode: 400,

        code:
          "CATEGORY_ID_REQUIRED",

        message:
          "Category ID is required.",
      });
    }


    /*
    =======================================================
    ADMIN
    =======================================================
    */

    const isAdmin =
      isAuthenticatedAdmin(req);


    /*
    =======================================================
    SERVICE
    =======================================================
    */

    const result =
      await CategoryService.deleteCategory({
        categoryId,

        userId,

        isAdmin,
      });


    /*
    =======================================================
    GET DELETED CATEGORY
    =======================================================

    Our corrected service returns:

    result.deletedCategory
    result.category

    Support both.
    =======================================================
    */

    const deletedCategory =
      toPlainCategory(
        result?.deletedCategory ??
        result?.category ??
        result?.data?.category
      );


    /*
    =======================================================
    REALTIME DELETE
    =======================================================
    */

    if (deletedCategory) {

      emitCategoryLevelEvent(
        req,

        "deleted",

        deletedCategory,

        {
          categoryId,

          category:
            deletedCategory,
        }
      );

    } else {

      /*
      -----------------------------------------------------
      FALLBACK
      -----------------------------------------------------

      If exact deleted category data is unavailable,
      emit generic event.
      -----------------------------------------------------
      */

      emitCategoryEvent(
        req,

        "category:deleted",

        {
          categoryId,
        }
      );
    }


    /*
    =======================================================
    RESPONSE
    =======================================================
    */

    return sendSuccess({
      res,

      statusCode: 200,

      code:
        result?.code ||
        CATEGORY_SUCCESS_CODES
          .CATEGORY_DELETED ||
        "CATEGORY_DELETED",

      message:
        result?.message ||
        "Category deleted successfully.",

      data: {
        category:
          deletedCategory,

        categoryId,

        result,
      },
    });

  } catch (error) {

    return handleControllerError(
      res,
      error
    );
  }
};


/* =========================================================
   EXPORTS
========================================================= */

module.exports = {

  /*
  ---------------------------------------------------------
  CATEGORY OPERATIONS
  ---------------------------------------------------------
  */

  createCategory,

  getCategories,

  getCategory,

  getRootCategories,

  getChildren,

  getCategoryHierarchy,

  getCategoryPath,

  updateCategory,

  deleteCategory,


  /*
  ---------------------------------------------------------
  AUTH HELPERS
  ---------------------------------------------------------
  */

  getAuthenticatedUserId,

  getAuthenticatedUserRole,

  isAuthenticatedAdmin,


  /*
  ---------------------------------------------------------
  DATA HELPERS
  ---------------------------------------------------------
  */

  buildCategoryData,

  toPlainCategory,


  /*
  ---------------------------------------------------------
  ERROR HANDLER
  ---------------------------------------------------------
  */

  handleControllerError,


  /*
  ---------------------------------------------------------
  SOCKET HELPERS
  ---------------------------------------------------------
  */

  emitCategoryEvent,

  emitCategoryLevelEvent,

  getCategoryLevel,

  getCategorySocketEntity,

  buildCategorySocketEvent,
};