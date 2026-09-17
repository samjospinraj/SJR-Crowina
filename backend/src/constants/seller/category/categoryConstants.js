
"use strict";

/*
=========================================================
SJR CROWNIA
CATEGORY CONSTANTS
=========================================================

FILE:
src/constants/seller/category/categoryConstants.js

PURPOSE:
---------------------------------------------------------

Centralized constants for universal category management.

Hierarchy:

LEVEL 0
CATEGORY

    ↓

LEVEL 1
SUBCATEGORY

    ↓

LEVEL 2
SUB-SUBCATEGORY


EXAMPLES:

Electronics
    ↓
Mobiles
    ↓
Smartphones


Fashion
    ↓
Men
    ↓
Shirts


Grocery
    ↓
Beverages
    ↓
Soft Drinks


IMPORTANT:
---------------------------------------------------------

These constants are shared by:

• Validators
• Services
• Controllers
• Routes
• Product services
• Category APIs
• React frontend responses

Do NOT hard-code category business rules in multiple files.
=========================================================
*/


/*
=========================================================
CATEGORY LEVELS
=========================================================

LEVEL 0:
Root category

LEVEL 1:
Child of category

LEVEL 2:
Child of subcategory
=========================================================
*/

const CATEGORY_LEVELS = Object.freeze({
  CATEGORY: 0,

  SUBCATEGORY: 1,

  SUB_SUBCATEGORY: 2,
});


/*
=========================================================
MAXIMUM HIERARCHY LEVEL
=========================================================

Highest allowed numeric level:

2

Therefore:

0 = Category
1 = Subcategory
2 = Sub-subcategory
=========================================================
*/

const CATEGORY_MAX_LEVEL =
  CATEGORY_LEVELS.SUB_SUBCATEGORY;


/*
=========================================================
MAXIMUM HIERARCHY DEPTH
=========================================================

Human-readable number of levels:

Category
+
Subcategory
+
Sub-subcategory

= 3 levels
=========================================================
*/

const CATEGORY_MAX_DEPTH = 3;


/*
=========================================================
CATEGORY NAME LIMITS
=========================================================
*/

const CATEGORY_NAME_MIN_LENGTH = 2;

const CATEGORY_NAME_MAX_LENGTH = 150;


/*
=========================================================
DESCRIPTION LIMIT
=========================================================
*/

const CATEGORY_DESCRIPTION_MAX_LENGTH = 2000;


/*
=========================================================
IMAGE URL / PATH LIMIT
=========================================================

Example:

/uploads/categories/category-electronics-123.webp
=========================================================
*/

const CATEGORY_IMAGE_MAX_LENGTH = 500;


/*
=========================================================
CATEGORY NAME REGEX
=========================================================

Allowed:

• English letters
• Latin accented letters
• Numbers
• Spaces
• &
• '
• (
• )
• .
• ,
• -
• /

Examples:

Electronics
Home & Kitchen
Men's Clothing
4K TVs
Car Parts / Accessories
Health & Beauty
Mobile Phones
Women's Fashion
=========================================================

NOTE:
---------------------------------------------------------

This regex is intentionally conservative.

More complex Unicode scripts can be supported later
if the application requires them.
=========================================================
*/

const CATEGORY_NAME_REGEX =
  /^[A-Za-z0-9À-ÿ][A-Za-z0-9À-ÿ\s&'().,\-/]*$/;


/*
=========================================================
CATEGORY LEVEL NAMES
=========================================================
*/

const CATEGORY_LEVEL_NAMES = Object.freeze({
  0: "CATEGORY",

  1: "SUBCATEGORY",

  2: "SUB_SUBCATEGORY",
});


/*
=========================================================
CATEGORY LEVEL DISPLAY NAMES
=========================================================
*/

const CATEGORY_LEVEL_DISPLAY_NAMES = Object.freeze({
  0: "Category",

  1: "Subcategory",

  2: "Sub-Subcategory",
});


/*
=========================================================
LOCK STATES
=========================================================

false:
Category can be modified according to permission rules.

true:
Category is locked because it is being used by a product.

IMPORTANT:
---------------------------------------------------------

Seller:

• Own + unlocked → can modify
• Own + locked → cannot modify

Admin:

• Locked category → can modify

Locking should be performed by the backend.
=========================================================
*/

const CATEGORY_LOCK_STATES = Object.freeze({
  UNLOCKED: false,

  LOCKED: true,
});


/*
=========================================================
DEFAULT VALUES
=========================================================
*/

const CATEGORY_DEFAULTS = Object.freeze({
  IS_LOCKED: false,

  IS_ACTIVE: true,

  LEVEL:
    CATEGORY_LEVELS.CATEGORY,

  PARENT_ID: null,

  IMAGE: null,

  DESCRIPTION: null,
});


/*
=========================================================
CATEGORY STATUS
=========================================================
*/

const CATEGORY_STATUS = Object.freeze({
  ACTIVE: true,

  INACTIVE: false,
});


/*
=========================================================
PERMISSION TYPES
=========================================================
*/

const CATEGORY_PERMISSIONS = Object.freeze({
  CREATE: "create",

  READ: "read",

  UPDATE: "update",

  DELETE: "delete",
});


/*
=========================================================
CATEGORY ERROR CODES
=========================================================

These codes are returned from:

Service
    ↓
Controller
    ↓
React

IMPORTANT:
---------------------------------------------------------

Keep these values stable.

Frontend code can depend on these codes.
=========================================================
*/

const CATEGORY_ERROR_CODES = Object.freeze({

  /*
  -------------------------------------------------------
  BASIC
  -------------------------------------------------------
  */

  CATEGORY_NOT_FOUND:
    "CATEGORY_NOT_FOUND",


  CATEGORY_NAME_REQUIRED:
    "CATEGORY_NAME_REQUIRED",


  CATEGORY_NAME_INVALID:
    "CATEGORY_NAME_INVALID",


  CATEGORY_NAME_TOO_SHORT:
    "CATEGORY_NAME_TOO_SHORT",


  CATEGORY_NAME_TOO_LONG:
    "CATEGORY_NAME_TOO_LONG",


  /*
  -------------------------------------------------------
  PARENT
  -------------------------------------------------------
  */

  CATEGORY_PARENT_NOT_FOUND:
    "CATEGORY_PARENT_NOT_FOUND",


  CATEGORY_INVALID_PARENT:
    "CATEGORY_INVALID_PARENT",


  CATEGORY_PARENT_INACTIVE:
    "CATEGORY_PARENT_INACTIVE",


  CATEGORY_PARENT_CHANGE_NOT_ALLOWED:
    "CATEGORY_PARENT_CHANGE_NOT_ALLOWED",


  /*
  -------------------------------------------------------
  LEVEL / HIERARCHY
  -------------------------------------------------------
  */

  CATEGORY_INVALID_LEVEL:
    "CATEGORY_INVALID_LEVEL",


  CATEGORY_MAX_DEPTH_EXCEEDED:
    "CATEGORY_MAX_DEPTH_EXCEEDED",


  CATEGORY_HIERARCHY_CORRUPTED:
    "CATEGORY_HIERARCHY_CORRUPTED",


  CATEGORY_CIRCULAR_HIERARCHY:
    "CATEGORY_CIRCULAR_HIERARCHY",


  /*
  -------------------------------------------------------
  DUPLICATE
  -------------------------------------------------------
  */

  CATEGORY_DUPLICATE:
    "CATEGORY_DUPLICATE",


  /*
  -------------------------------------------------------
  LOCK
  -------------------------------------------------------
  */

  CATEGORY_LOCKED:
    "CATEGORY_LOCKED",


  CATEGORY_ALREADY_LOCKED:
    "CATEGORY_ALREADY_LOCKED",


  CATEGORY_ALREADY_UNLOCKED:
    "CATEGORY_ALREADY_UNLOCKED",


  /*
  -------------------------------------------------------
  STATUS
  -------------------------------------------------------
  */

  CATEGORY_ALREADY_ACTIVE:
    "CATEGORY_ALREADY_ACTIVE",


  CATEGORY_ALREADY_INACTIVE:
    "CATEGORY_ALREADY_INACTIVE",


  CATEGORY_INACTIVE:
    "CATEGORY_INACTIVE",


  /*
  -------------------------------------------------------
  CHILDREN / PRODUCTS
  -------------------------------------------------------
  */

  CATEGORY_HAS_CHILDREN:
    "CATEGORY_HAS_CHILDREN",


  CATEGORY_HAS_PRODUCTS:
    "CATEGORY_HAS_PRODUCTS",


  CATEGORY_PRODUCT_REQUIRED:
    "CATEGORY_PRODUCT_REQUIRED",


  /*
  -------------------------------------------------------
  PERMISSION
  -------------------------------------------------------
  */

  CATEGORY_PERMISSION_DENIED:
    "CATEGORY_PERMISSION_DENIED",


  CATEGORY_CREATOR_REQUIRED:
    "CATEGORY_CREATOR_REQUIRED",


  /*
  -------------------------------------------------------
  DESCRIPTION
  -------------------------------------------------------
  */

  CATEGORY_DESCRIPTION_TOO_LONG:
    "CATEGORY_DESCRIPTION_TOO_LONG",


  CATEGORY_DESCRIPTION_INVALID:
    "CATEGORY_DESCRIPTION_INVALID",


  /*
  -------------------------------------------------------
  IMAGE
  -------------------------------------------------------
  */

  CATEGORY_IMAGE_INVALID:
    "CATEGORY_IMAGE_INVALID",


  CATEGORY_IMAGE_TOO_LARGE:
    "CATEGORY_IMAGE_TOO_LARGE",


  CATEGORY_IMAGE_TYPE_NOT_ALLOWED:
    "CATEGORY_IMAGE_TYPE_NOT_ALLOWED",


  CATEGORY_IMAGE_PROCESSING_FAILED:
    "CATEGORY_IMAGE_PROCESSING_FAILED",


  /*
  -------------------------------------------------------
  UPDATE PROTECTION
  -------------------------------------------------------
  */

  CATEGORY_LEVEL_CHANGE_NOT_ALLOWED:
    "CATEGORY_LEVEL_CHANGE_NOT_ALLOWED",


  CATEGORY_LOCK_CHANGE_NOT_ALLOWED:
    "CATEGORY_LOCK_CHANGE_NOT_ALLOWED",


  CATEGORY_CREATOR_CHANGE_NOT_ALLOWED:
    "CATEGORY_CREATOR_CHANGE_NOT_ALLOWED",


  /*
  -------------------------------------------------------
  PRODUCT INTEGRATION
  -------------------------------------------------------
  */

  CATEGORY_PRODUCT_LOCK_FAILED:
    "CATEGORY_PRODUCT_LOCK_FAILED",
});


/*
=========================================================
CATEGORY SUCCESS CODES
=========================================================
*/

const CATEGORY_SUCCESS_CODES = Object.freeze({

  /*
  -------------------------------------------------------
  CREATE
  -------------------------------------------------------
  */

  CATEGORY_CREATED:
    "CATEGORY_CREATED",


  /*
  -------------------------------------------------------
  READ
  -------------------------------------------------------
  */

  CATEGORY_FETCHED:
    "CATEGORY_FETCHED",


  CATEGORIES_FETCHED:
    "CATEGORIES_FETCHED",


  CATEGORY_CHILDREN_FETCHED:
    "CATEGORY_CHILDREN_FETCHED",


  CATEGORY_HIERARCHY_FETCHED:
    "CATEGORY_HIERARCHY_FETCHED",


  CATEGORY_PATH_FETCHED:
    "CATEGORY_PATH_FETCHED",


  /*
  -------------------------------------------------------
  UPDATE
  -------------------------------------------------------
  */

  CATEGORY_UPDATED:
    "CATEGORY_UPDATED",


  /*
  -------------------------------------------------------
  DELETE
  -------------------------------------------------------
  */

  CATEGORY_DELETED:
    "CATEGORY_DELETED",


  /*
  -------------------------------------------------------
  LOCK
  -------------------------------------------------------
  */

  CATEGORY_LOCKED:
    "CATEGORY_LOCKED",


  CATEGORY_HIERARCHY_LOCKED:
    "CATEGORY_HIERARCHY_LOCKED",
});


/*
=========================================================
IMAGE CONFIGURATION
=========================================================

These values should match the Sharp middleware.

Multer:
Maximum original upload = 5 MB

Sharp:
Maximum output = 1200 x 1200

Output:
WebP
=========================================================
*/

const CATEGORY_IMAGE_CONFIG = Object.freeze({
  MAX_FILE_SIZE_BYTES:
    5 * 1024 * 1024,

  MAX_WIDTH:
    1200,

  MAX_HEIGHT:
    1200,

  MAX_INPUT_PIXELS:
    25_000_000,

  WEBP_QUALITY:
    80,

  WEBP_EFFORT:
    4,

  ALLOWED_MIME_TYPES: Object.freeze([
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",
  ]),

  ALLOWED_FORMATS: Object.freeze([
    "jpeg",
    "png",
    "webp",
    "gif",
  ]),

  OUTPUT_FORMAT:
    "webp",

  OUTPUT_EXTENSION:
    ".webp",
});


/*
=========================================================
CATEGORY SEARCH CONFIGURATION
=========================================================
*/

const CATEGORY_SEARCH_CONFIG = Object.freeze({
  DEFAULT_LIMIT: 50,

  MAX_LIMIT: 100,

  MIN_SEARCH_LENGTH: 1,
});


/*
=========================================================
CATEGORY SORT CONFIGURATION
=========================================================
*/

const CATEGORY_SORT_CONFIG = Object.freeze({
  DEFAULT_FIELD: "name",

  DEFAULT_DIRECTION: "ASC",

  ALLOWED_FIELDS: Object.freeze([
    "id",
    "name",
    "level",
    "createdAt",
    "updatedAt",
  ]),

  ALLOWED_DIRECTIONS: Object.freeze([
    "ASC",
    "DESC",
  ]),
});


/*
=========================================================
CATEGORY BUSINESS RULES
=========================================================

Central place for important category rules.
=========================================================
*/

const CATEGORY_RULES = Object.freeze({

  /*
     New categories are unlocked.
  */

  NEW_CATEGORY_LOCKED:
    false,


  /*
     New categories are active.
  */

  NEW_CATEGORY_ACTIVE:
    true,


  /*
     Sellers can modify only their own categories.
  */

  SELLER_OWNERSHIP_REQUIRED:
    true,


  /*
     Sellers cannot modify locked categories.
  */

  SELLER_LOCK_PROTECTION:
    true,


  /*
     Admin can modify locked categories.
  */

  ADMIN_LOCK_BYPASS:
    true,


  /*
     Category with children cannot be physically deleted.
  */

  PREVENT_DELETE_WITH_CHILDREN:
    true,


  /*
     Category hierarchy level is calculated
     by the backend.
  */

  CALCULATE_LEVEL_SERVER_SIDE:
    true,


  /*
     Parent change is not part of normal update.
  */

  PREVENT_PARENT_CHANGE_ON_UPDATE:
    true,


  /*
     Level change is not allowed through normal update.
  */

  PREVENT_LEVEL_CHANGE_ON_UPDATE:
    true,


  /*
     Lock state cannot be directly changed
     through category update.
  */

  PREVENT_DIRECT_LOCK_CHANGE:
    true,


  /*
     Creator cannot be changed.
  */

  PREVENT_CREATOR_CHANGE:
    true,


  /*
     Product creation locks the complete hierarchy.
  */

  LOCK_COMPLETE_HIERARCHY_ON_PRODUCT:
    true,
});


/*
=========================================================
CATEGORY API FIELD NAMES
=========================================================

Useful for keeping frontend/backend field names
consistent.
=========================================================
*/

const CATEGORY_FIELDS = Object.freeze({
  ID: "id",

  NAME: "name",

  DESCRIPTION: "description",

  IMAGE: "image",

  LEVEL: "level",

  PARENT_ID: "parentId",

  CREATED_BY: "createdBy",

  IS_LOCKED: "isLocked",

  IS_ACTIVE: "isActive",

  CREATED_AT: "createdAt",

  UPDATED_AT: "updatedAt",
});


/*
=========================================================
CATEGORY IMAGE FIELD
=========================================================

Frontend FormData must use:

image

Example:

formData.append("image", imageFile);
=========================================================
*/

const CATEGORY_IMAGE_FIELD_NAME =
  "image";


/*
=========================================================
CATEGORY LEVEL HELPERS
=========================================================
*/

const isValidCategoryLevel = (
  level
) => {
  const numericLevel =
    Number(level);

  return (
    Number.isInteger(
      numericLevel
    ) &&
    numericLevel >=
      CATEGORY_LEVELS.CATEGORY &&
    numericLevel <=
      CATEGORY_MAX_LEVEL
  );
};


const isRootCategoryLevel = (
  level
) => {
  return (
    Number(level) ===
    CATEGORY_LEVELS.CATEGORY
  );
};


const isSubcategoryLevel = (
  level
) => {
  return (
    Number(level) ===
    CATEGORY_LEVELS.SUBCATEGORY
  );
};


const isSubSubcategoryLevel = (
  level
) => {
  return (
    Number(level) ===
    CATEGORY_LEVELS.SUB_SUBCATEGORY
  );
};


/*
=========================================================
EXPORT
=========================================================
*/

module.exports = {

  /*
     Levels
  */

  CATEGORY_LEVELS,

  CATEGORY_MAX_LEVEL,

  CATEGORY_MAX_DEPTH,

  /*
     Name
  */

  CATEGORY_NAME_MIN_LENGTH,

  CATEGORY_NAME_MAX_LENGTH,

  CATEGORY_NAME_REGEX,

  /*
     Description
  */

  CATEGORY_DESCRIPTION_MAX_LENGTH,

  /*
     Image
  */

  CATEGORY_IMAGE_MAX_LENGTH,

  CATEGORY_IMAGE_CONFIG,

  CATEGORY_IMAGE_FIELD_NAME,

  /*
     Display
  */

  CATEGORY_LEVEL_NAMES,

  CATEGORY_LEVEL_DISPLAY_NAMES,

  /*
     State
  */

  CATEGORY_LOCK_STATES,

  CATEGORY_DEFAULTS,

  CATEGORY_STATUS,

  /*
     Permissions
  */

  CATEGORY_PERMISSIONS,

  /*
     Business rules
  */

  CATEGORY_RULES,

  /*
     API fields
  */

  CATEGORY_FIELDS,

  /*
     Search / sort
  */

  CATEGORY_SEARCH_CONFIG,

  CATEGORY_SORT_CONFIG,

  /*
     Errors / success
  */

  CATEGORY_ERROR_CODES,

  CATEGORY_SUCCESS_CODES,

  /*
     Helpers
  */

  isValidCategoryLevel,

  isRootCategoryLevel,

  isSubcategoryLevel,

  isSubSubcategoryLevel,
};
