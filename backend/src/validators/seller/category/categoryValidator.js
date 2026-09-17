"use strict";

/*
=========================================================
SJR CROWNIA
CATEGORY VALIDATOR
=========================================================

PURPOSE
---------------------------------------------------------
Validate Category API request data before it reaches
the service/database layer.

CATEGORY HIERARCHY

CATEGORY
   ↓
SUBCATEGORY
   ↓
SUB-SUBCATEGORY

Maximum: 3 levels

IMPORTANT
---------------------------------------------------------
This validator DOES NOT decide:

- Whether parentId exists
- Whether parentId belongs to correct level
- Whether parent category is locked
- Whether seller/user owns category
- Whether category is already used by products
- Whether category can be deleted
- Whether category can be edited
- What the final category level should be
- Who created the category

Those rules belong to categoryService.js.

createdBy
---------------------------------------------------------
createdBy MUST NEVER come from frontend.

The authenticated user ID is obtained from:

req.user.id
or
req.seller.id

The controller/service must set:

createdBy = authenticatedUserId
=========================================================
*/

const {
  CATEGORY_LEVELS,
  CATEGORY_MAX_LEVEL,
  CATEGORY_NAME_MIN_LENGTH,
  CATEGORY_NAME_MAX_LENGTH,
  CATEGORY_DESCRIPTION_MAX_LENGTH,
  CATEGORY_IMAGE_MAX_LENGTH,
  CATEGORY_NAME_REGEX,
} = require("../../../constants/seller/category/categoryConstants");


/*
=========================================================
COMMON HELPERS
=========================================================
*/

/*
---------------------------------------------------------
Check object
---------------------------------------------------------
*/

const isObject = (value) => {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value)
  );
};


/*
---------------------------------------------------------
Check UUID
---------------------------------------------------------
*/

const isUUID = (value) => {
  if (typeof value !== "string") {
    return false;
  }

  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value
  );
};


/*
---------------------------------------------------------
Clean string
---------------------------------------------------------
*/

const cleanString = (value) => {
  if (typeof value !== "string") {
    return value;
  }

  return value.trim();
};


/*
=========================================================
VALIDATE CATEGORY NAME
=========================================================
*/

const validateCategoryName = (name) => {
  const errors = [];

  /*
  -------------------------------------------------------
  REQUIRED
  -------------------------------------------------------
  */

  if (
    name === undefined ||
    name === null ||
    (typeof name === "string" && name.trim() === "")
  ) {
    errors.push({
      field: "name",
      code: "CATEGORY_NAME_REQUIRED",
      message: "Category name is required.",
    });

    return errors;
  }


  /*
  -------------------------------------------------------
  TYPE
  -------------------------------------------------------
  */

  if (typeof name !== "string") {
    errors.push({
      field: "name",
      code: "CATEGORY_NAME_INVALID",
      message: "Category name must be text.",
    });

    return errors;
  }


  const cleanedName = name.trim();


  /*
  -------------------------------------------------------
  MINIMUM LENGTH
  -------------------------------------------------------
  */

  if (
    cleanedName.length <
    CATEGORY_NAME_MIN_LENGTH
  ) {
    errors.push({
      field: "name",
      code: "CATEGORY_NAME_TOO_SHORT",
      message:
        `Category name must contain at least ${CATEGORY_NAME_MIN_LENGTH} characters.`,
    });
  }


  /*
  -------------------------------------------------------
  MAXIMUM LENGTH
  -------------------------------------------------------
  */

  if (
    cleanedName.length >
    CATEGORY_NAME_MAX_LENGTH
  ) {
    errors.push({
      field: "name",
      code: "CATEGORY_NAME_TOO_LONG",
      message:
        `Category name cannot exceed ${CATEGORY_NAME_MAX_LENGTH} characters.`,
    });
  }


  /*
  -------------------------------------------------------
  CHARACTER VALIDATION
  -------------------------------------------------------
  */

  if (
    cleanedName.length > 0 &&
    !CATEGORY_NAME_REGEX.test(cleanedName)
  ) {
    errors.push({
      field: "name",
      code: "CATEGORY_NAME_INVALID",
      message:
        "Category name contains unsupported characters.",
    });
  }


  return errors;
};


/*
=========================================================
VALIDATE DESCRIPTION
=========================================================
*/

const validateDescription = (description) => {
  const errors = [];

  /*
  -------------------------------------------------------
  OPTIONAL
  -------------------------------------------------------
  */

  if (
    description === undefined ||
    description === null ||
    description === ""
  ) {
    return errors;
  }


  /*
  -------------------------------------------------------
  TYPE
  -------------------------------------------------------
  */

  if (typeof description !== "string") {
    errors.push({
      field: "description",
      code: "CATEGORY_DESCRIPTION_INVALID",
      message:
        "Category description must be text.",
    });

    return errors;
  }


  /*
  -------------------------------------------------------
  MAXIMUM LENGTH
  -------------------------------------------------------
  */

  if (
    description.trim().length >
    CATEGORY_DESCRIPTION_MAX_LENGTH
  ) {
    errors.push({
      field: "description",
      code: "CATEGORY_DESCRIPTION_TOO_LONG",
      message:
        `Category description cannot exceed ${CATEGORY_DESCRIPTION_MAX_LENGTH} characters.`,
    });
  }


  return errors;
};


/*
=========================================================
VALIDATE IMAGE
=========================================================
*/

const validateImage = (image) => {
  const errors = [];

  /*
  -------------------------------------------------------
  OPTIONAL
  -------------------------------------------------------
  */

  if (
    image === undefined ||
    image === null ||
    image === ""
  ) {
    return errors;
  }


  /*
  -------------------------------------------------------
  TYPE
  -------------------------------------------------------
  */

  if (typeof image !== "string") {
    errors.push({
      field: "image",
      code: "CATEGORY_IMAGE_INVALID",
      message:
        "Category image must be text.",
    });

    return errors;
  }


  const cleanedImage = image.trim();


  /*
  -------------------------------------------------------
  MAXIMUM LENGTH
  -------------------------------------------------------
  */

  if (
    cleanedImage.length >
    CATEGORY_IMAGE_MAX_LENGTH
  ) {
    errors.push({
      field: "image",
      code: "CATEGORY_IMAGE_TOO_LONG",
      message:
        `Category image path cannot exceed ${CATEGORY_IMAGE_MAX_LENGTH} characters.`,
    });
  }


  /*
  -------------------------------------------------------
  URL / LOCAL PATH
  -------------------------------------------------------
  */

  if (cleanedImage.length > 0) {
    const validImagePattern =
      /^(https?:\/\/|\/)[^\s]+$/i;

    if (!validImagePattern.test(cleanedImage)) {
      errors.push({
        field: "image",
        code: "CATEGORY_IMAGE_INVALID",
        message:
          "Category image must be a valid URL or upload path.",
      });
    }
  }


  return errors;
};


/*
=========================================================
VALIDATE PARENT ID
=========================================================
*/

const validateParentId = (parentId) => {
  const errors = [];

  /*
  -------------------------------------------------------
  ROOT CATEGORY
  -------------------------------------------------------

  null / undefined / empty string
  means no parent.
  -------------------------------------------------------
  */

  if (
    parentId === undefined ||
    parentId === null ||
    parentId === ""
  ) {
    return errors;
  }


  /*
  -------------------------------------------------------
  TYPE
  -------------------------------------------------------
  */

  if (typeof parentId !== "string") {
    errors.push({
      field: "parentId",
      code: "CATEGORY_PARENT_ID_INVALID",
      message:
        "Parent category ID must be a valid UUID.",
    });

    return errors;
  }


  const cleanedParentId = parentId.trim();


  /*
  -------------------------------------------------------
  EMPTY AFTER TRIM
  -------------------------------------------------------
  */

  if (cleanedParentId === "") {
    return errors;
  }


  /*
  -------------------------------------------------------
  UUID
  -------------------------------------------------------
  */

  if (!isUUID(cleanedParentId)) {
    errors.push({
      field: "parentId",
      code: "CATEGORY_PARENT_ID_INVALID",
      message:
        "Parent category ID must be a valid UUID.",
    });
  }


  return errors;
};


/*
=========================================================
VALIDATE LEVEL
=========================================================

IMPORTANT:
---------------------------------------------------------
Frontend should NOT send level.

The service calculates:

parentId === null
      ↓
level = 0

parent level 0
      ↓
level = 1

parent level 1
      ↓
level = 2

Maximum = 2
=========================================================
*/

const validateLevel = (level) => {
  const errors = [];

  /*
  -------------------------------------------------------
  OPTIONAL
  -------------------------------------------------------
  */

  if (
    level === undefined ||
    level === null ||
    level === ""
  ) {
    return errors;
  }


  /*
  -------------------------------------------------------
  TYPE
  -------------------------------------------------------
  */

  if (
    typeof level !== "number" ||
    !Number.isInteger(level)
  ) {
    errors.push({
      field: "level",
      code: "CATEGORY_INVALID_LEVEL",
      message:
        "Category level must be an integer.",
    });

    return errors;
  }


  /*
  -------------------------------------------------------
  MIN
  -------------------------------------------------------
  */

  if (
    level < CATEGORY_LEVELS.CATEGORY
  ) {
    errors.push({
      field: "level",
      code: "CATEGORY_INVALID_LEVEL",
      message:
        "Category level cannot be less than 0.",
    });
  }


  /*
  -------------------------------------------------------
  MAX
  -------------------------------------------------------
  */

  if (
    level > CATEGORY_MAX_LEVEL
  ) {
    errors.push({
      field: "level",
      code: "CATEGORY_MAX_DEPTH_EXCEEDED",
      message:
        "Category hierarchy cannot exceed 3 levels.",
    });
  }


  return errors;
};


/*
=========================================================
FORBIDDEN CREATE FIELDS
=========================================================

These fields are controlled by backend.

createdBy → authenticated user
id → database
level → service
isLocked → service
isActive → service
=========================================================
*/

const CREATE_FORBIDDEN_FIELDS = [
  "id",
  "createdBy",
  "creatorId",
  "userId",
  "sellerId",
  "isLocked",
  "isActive",
];


/*
=========================================================
VALIDATE CREATE CATEGORY
=========================================================
*/

const validateCreateCategory = (req, res, next) => {
  const errors = [];

  const body = req.body;


  /*
  -------------------------------------------------------
  REQUEST BODY
  -------------------------------------------------------
  */

  if (!isObject(body)) {
    return res.status(400).json({
      success: false,
      code: "INVALID_REQUEST_BODY",
      message:
        "Request body must be a valid object.",
      errors: [],
    });
  }


  /*
  -------------------------------------------------------
  NAME
  -------------------------------------------------------
  */

  errors.push(
    ...validateCategoryName(body.name)
  );


  /*
  -------------------------------------------------------
  DESCRIPTION
  -------------------------------------------------------
  */

  errors.push(
    ...validateDescription(body.description)
  );


  /*
  -------------------------------------------------------
  IMAGE
  -------------------------------------------------------
  */

  /*
  IMPORTANT:
  With multer memoryStorage, the actual image is in:

  req.file

  Therefore image can be absent from body.
  The controller can later use req.file.url/path.
  */

  if (
    body.image !== undefined &&
    body.image !== null &&
    body.image !== ""
  ) {
    errors.push(
      ...validateImage(body.image)
    );
  }


  /*
  -------------------------------------------------------
  PARENT
  -------------------------------------------------------
  */

  errors.push(
    ...validateParentId(body.parentId)
  );


  /*
  -------------------------------------------------------
  LEVEL
  -------------------------------------------------------

  If frontend sends level, validate it.

  But service remains authoritative.
  -------------------------------------------------------
  */

  errors.push(
    ...validateLevel(body.level)
  );


  /*
  -------------------------------------------------------
  REJECT SECURITY FIELDS
  -------------------------------------------------------
  */

  const receivedForbiddenFields =
    CREATE_FORBIDDEN_FIELDS.filter(
      (field) =>
        Object.prototype.hasOwnProperty.call(
          body,
          field
        )
    );


  if (
    receivedForbiddenFields.length > 0
  ) {
    errors.push({
      field: "body",
      code: "FORBIDDEN_FIELDS",
      message:
        `The following fields cannot be provided by the client: ${receivedForbiddenFields.join(
          ", "
        )}.`,
    });
  }


  /*
  -------------------------------------------------------
  VALIDATION FAILED
  -------------------------------------------------------
  */

  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      code: "CATEGORY_VALIDATION_FAILED",
      message:
        "Category validation failed.",
      errors,
    });
  }


  /*
  =======================================================
  CLEAN INPUT
  =======================================================
  */

  req.categoryData = {
    name: cleanString(body.name),

    description:
      body.description !== undefined &&
      body.description !== null
        ? cleanString(body.description) || null
        : null,

    image:
      body.image !== undefined &&
      body.image !== null
        ? cleanString(body.image) || null
        : null,

    parentId:
      body.parentId !== undefined &&
      body.parentId !== null &&
      body.parentId !== ""
        ? cleanString(body.parentId)
        : null,
  };


  /*
  -------------------------------------------------------
  IMPORTANT
  -------------------------------------------------------

  We intentionally DO NOT add:

  createdBy
  creatorId
  userId
  sellerId
  level
  isLocked
  isActive

  These are backend-controlled.
  -------------------------------------------------------
  */

  next();
};


/*
=========================================================
UPDATE FORBIDDEN FIELDS
=========================================================
*/

const UPDATE_FORBIDDEN_FIELDS = [
  "id",
  "parentId",
  "level",
  "createdBy",
  "creatorId",
  "userId",
  "sellerId",
  "isLocked",
  "isActive",
];


/*
=========================================================
VALIDATE UPDATE CATEGORY
=========================================================
*/

const validateUpdateCategory = (req, res, next) => {
  const errors = [];

  const body = req.body;


  /*
  -------------------------------------------------------
  REQUEST BODY
  -------------------------------------------------------
  */

  if (!isObject(body)) {
    return res.status(400).json({
      success: false,
      code: "INVALID_REQUEST_BODY",
      message:
        "Request body must be a valid object.",
      errors: [],
    });
  }


  /*
  -------------------------------------------------------
  UPDATE MUST CONTAIN AT LEAST ONE FIELD
  -------------------------------------------------------
  */

  const allowedUpdateFields = [
    "name",
    "description",
    "image",
  ];


  const hasUpdateField =
    allowedUpdateFields.some(
      (field) =>
        Object.prototype.hasOwnProperty.call(
          body,
          field
        )
    );


  if (!hasUpdateField) {
    errors.push({
      field: "body",
      code: "NO_UPDATE_FIELDS",
      message:
        "At least one category field must be provided for update.",
    });
  }


  /*
  -------------------------------------------------------
  NAME
  -------------------------------------------------------
  */

  if (
    Object.prototype.hasOwnProperty.call(
      body,
      "name"
    )
  ) {
    errors.push(
      ...validateCategoryName(body.name)
    );
  }


  /*
  -------------------------------------------------------
  DESCRIPTION
  -------------------------------------------------------
  */

  if (
    Object.prototype.hasOwnProperty.call(
      body,
      "description"
    )
  ) {
    errors.push(
      ...validateDescription(
        body.description
      )
    );
  }


  /*
  -------------------------------------------------------
  IMAGE
  -------------------------------------------------------
  */

  if (
    Object.prototype.hasOwnProperty.call(
      body,
      "image"
    )
  ) {
    errors.push(
      ...validateImage(body.image)
    );
  }


  /*
  -------------------------------------------------------
  FORBIDDEN UPDATE FIELDS
  -------------------------------------------------------
  */

  const receivedForbiddenFields =
    UPDATE_FORBIDDEN_FIELDS.filter(
      (field) =>
        Object.prototype.hasOwnProperty.call(
          body,
          field
        )
    );


  if (
    receivedForbiddenFields.length > 0
  ) {
    errors.push({
      field: "body",
      code: "FORBIDDEN_FIELDS",
      message:
        `The following fields cannot be changed through this endpoint: ${receivedForbiddenFields.join(
          ", "
        )}.`,
    });
  }


  /*
  -------------------------------------------------------
  VALIDATION FAILED
  -------------------------------------------------------
  */

  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      code: "CATEGORY_VALIDATION_FAILED",
      message:
        "Category validation failed.",
      errors,
    });
  }


  /*
  =======================================================
  CLEAN UPDATE DATA
  =======================================================
  */

  const updateData = {};


  /*
  -------------------------------------------------------
  NAME
  -------------------------------------------------------
  */

  if (
    Object.prototype.hasOwnProperty.call(
      body,
      "name"
    )
  ) {
    updateData.name =
      cleanString(body.name);
  }


  /*
  -------------------------------------------------------
  DESCRIPTION
  -------------------------------------------------------
  */

  if (
    Object.prototype.hasOwnProperty.call(
      body,
      "description"
    )
  ) {
    updateData.description =
      body.description === null
        ? null
        : cleanString(body.description) || null;
  }


  /*
  -------------------------------------------------------
  IMAGE
  -------------------------------------------------------
  */

  if (
    Object.prototype.hasOwnProperty.call(
      body,
      "image"
    )
  ) {
    updateData.image =
      body.image === null
        ? null
        : cleanString(body.image) || null;
  }


  /*
  -------------------------------------------------------
  SAVE CLEAN DATA
  -------------------------------------------------------
  */

  req.categoryData = updateData;


  next();
};


/*
=========================================================
VALIDATE CATEGORY ID
=========================================================
*/

const validateCategoryId = (
  req,
  res,
  next
) => {
  const { id } = req.params;


  if (
    !id ||
    !isUUID(id)
  ) {
    return res.status(400).json({
      success: false,
      code: "CATEGORY_ID_INVALID",
      message:
        "Category ID must be a valid UUID.",
    });
  }


  next();
};


/*
=========================================================
VALIDATE CATEGORY QUERY
=========================================================
*/

const validateCategoryQuery = (
  req,
  res,
  next
) => {
  const {
    parentId,
    level,
    search,
  } = req.query;

  const errors = [];


  /*
  -------------------------------------------------------
  PARENT ID
  -------------------------------------------------------
  */

  if (
    parentId !== undefined &&
    parentId !== null &&
    parentId !== ""
  ) {
    if (!isUUID(parentId)) {
      errors.push({
        field: "parentId",
        code:
          "CATEGORY_PARENT_ID_INVALID",
        message:
          "parentId must be a valid UUID.",
      });
    }
  }


  /*
  -------------------------------------------------------
  LEVEL
  -------------------------------------------------------
  */

  if (
    level !== undefined &&
    level !== null &&
    level !== ""
  ) {
    const numericLevel =
      Number(level);


    if (
      !Number.isInteger(
        numericLevel
      )
    ) {
      errors.push({
        field: "level",
        code:
          "CATEGORY_INVALID_LEVEL",
        message:
          "Level must be an integer.",
      });
    } else if (
      numericLevel < 0 ||
      numericLevel > CATEGORY_MAX_LEVEL
    ) {
      errors.push({
        field: "level",
        code:
          "CATEGORY_MAX_DEPTH_EXCEEDED",
        message:
          "Level must be between 0 and 2.",
      });
    }
  }


  /*
  -------------------------------------------------------
  SEARCH
  -------------------------------------------------------
  */

  if (
    search !== undefined &&
    search !== null
  ) {
    if (
      typeof search !== "string"
    ) {
      errors.push({
        field: "search",
        code: "SEARCH_INVALID",
        message:
          "Search value must be text.",
      });
    } else if (
      search.trim().length > 150
    ) {
      errors.push({
        field: "search",
        code:
          "SEARCH_TOO_LONG",
        message:
          "Search value cannot exceed 150 characters.",
      });
    }
  }


  /*
  -------------------------------------------------------
  FAILED
  -------------------------------------------------------
  */

  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      code:
        "CATEGORY_QUERY_VALIDATION_FAILED",
      message:
        "Category query validation failed.",
      errors,
    });
  }


  next();
};


/*
=========================================================
EXPORT
=========================================================
*/

module.exports = {
  validateCreateCategory,
  validateUpdateCategory,
  validateCategoryId,
  validateCategoryQuery,

  validateCategoryName,
  validateDescription,
  validateImage,
  validateParentId,
  validateLevel,

  isUUID,
};