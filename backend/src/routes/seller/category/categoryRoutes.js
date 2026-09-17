"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER CATEGORY ROUTES

   FILE:
   src/routes/seller/category/categoryRoutes.js

   PURPOSE
   ---------------------------------------------------------
   • Category CRUD routes
   • Category validation
   • Category image upload
   • Sharp image processing
   • Multer error handling
   • Category hierarchy routes
   • Category path routes
   • JWT-protected seller/admin operations

   API
   ---------------------------------------------------------

   POST   /api/seller/categories

   GET    /api/seller/categories
   GET    /api/seller/categories/root
   GET    /api/seller/categories/:id
   GET    /api/seller/categories/:id/children
   GET    /api/seller/categories/:id/hierarchy
   GET    /api/seller/categories/:id/path

   PUT    /api/seller/categories/:id

   DELETE /api/seller/categories/:id

   EXPECTED MOUNTING
   ---------------------------------------------------------

   Option A:
   app.use(
     "/api/seller",
     authenticateSellerJWT,
     categoryRoutes
   );

   Option B:
   This router itself applies authenticateSellerJWT.

   This file uses Option B so the router remains protected
   even if it is mounted elsewhere accidentally.

========================================================= */


/* =========================================================
   EXPRESS
========================================================= */

const express = require("express");


/* =========================================================
   CONTROLLER
========================================================= */

const categoryController = require(
  "../../../controllers/seller/category/categoryController"
);


/* =========================================================
   AUTHENTICATION
=========================================================

   IMPORTANT
   ---------------------------------------------------------
   The exact export name must match your actual middleware.

   Expected:

   authenticateSellerJWT

   If your project exports it differently, change ONLY
   this import.
========================================================= */

const authenticateSellerJWT = require(
  "../../../middleware/seller/authenticateSellerJWT"
);


/* =========================================================
   VALIDATORS
========================================================= */

const {
  validateCreateCategory,
  validateUpdateCategory,
  validateCategoryId,
  validateCategoryQuery,
} = require(
  "../../../validators/seller/category/categoryValidator"
);


/* =========================================================
   CATEGORY IMAGE MIDDLEWARE
=========================================================

   uploadCategoryImage.js exports:

   {
     uploadCategoryImage,
     processCategoryImage,
     handleCategoryImageUploadError
   }

   Therefore we destructure the exports.
========================================================= */

const {
  uploadCategoryImage,
  processCategoryImage,
  handleCategoryImageUploadError,
} = require(
  "../../../middleware/seller/category/uploadCategoryImage"
);


/* =========================================================
   ROUTER
========================================================= */

const router = express.Router();


/* =========================================================
   AUTHENTICATION
=========================================================

   ALL CATEGORY ROUTES ARE PROTECTED.

   This means:

   GET
   POST
   PUT
   DELETE

   all require a valid seller/admin JWT.

   The authentication middleware must populate one of:

   req.user
   req.seller

   with trusted authentication information.

   Example:

   req.user = {
     id,
     role,
     ...
   }

   OR

   req.seller = {
     id,
     role,
     ...
   }
========================================================= */

router.use(
  authenticateSellerJWT
);


/* =========================================================
   CREATE CATEGORY
   POST /api/seller/categories
=========================================================

   Content-Type:

   multipart/form-data

   Fields:

   name
   description
   parentId
   image

   SECURITY:

   Frontend MUST NOT control:

   createdBy
   level
   isLocked
   isActive
   role
   sellerId
   userId

   IMAGE FLOW:

   JWT
      ↓
   Multer
      ↓
   Sharp
      ↓
   Validator
      ↓
   Controller
      ↓
   Service
      ↓
   MySQL
      ↓
   Socket.IO
========================================================= */

router.post(
  "/categories",

  /* -------------------------------------------------------
     Step 1
     Upload image
     ------------------------------------------------------- */

  uploadCategoryImage.single(
    "image"
  ),

  /* -------------------------------------------------------
     Step 2
     Process image

     • Validate actual image
     • Check dimensions
     • Resize
     • Convert WebP
     • Compress
     • Save file
     • Set req.file.url
     ------------------------------------------------------- */

  processCategoryImage,

  /* -------------------------------------------------------
     Step 3
     Convert Multer / Sharp errors into API errors
     ------------------------------------------------------- */

  handleCategoryImageUploadError,

  /* -------------------------------------------------------
     Step 4
     Validate category fields
     ------------------------------------------------------- */

  validateCreateCategory,

  /* -------------------------------------------------------
     Step 5
     Controller
     ------------------------------------------------------- */

  categoryController.createCategory
);


/* =========================================================
   GET ROOT CATEGORIES
   GET /api/seller/categories/root
=========================================================

   IMPORTANT:

   This route MUST appear before:

   /categories/:id

   Otherwise "root" may be interpreted as a category ID.
========================================================= */

router.get(
  "/categories/root",

  categoryController.getRootCategories
);


/* =========================================================
   GET ALL / FILTERED CATEGORIES
   GET /api/seller/categories
=========================================================

   Supported:

   ?level=0
   ?level=1
   ?level=2

   ?parentId=<uuid>

   ?search=mobile

   ?isActive=true

   Example:

   GET /api/seller/categories?level=0
========================================================= */

router.get(
  "/categories",

  validateCategoryQuery,

  categoryController.getCategories
);


/* =========================================================
   GET CATEGORY HIERARCHY
   GET /api/seller/categories/:id/hierarchy
=========================================================

   Example:

   Electronics
        ↓
   Mobiles
        ↓
   Smartphones
========================================================= */

router.get(
  "/categories/:id/hierarchy",

  validateCategoryId,

  categoryController.getCategoryHierarchy
);


/* =========================================================
   GET CATEGORY PATH
   GET /api/seller/categories/:id/path
=========================================================

   Example:

   Electronics > Mobiles > Smartphones
========================================================= */

router.get(
  "/categories/:id/path",

  validateCategoryId,

  categoryController.getCategoryPath
);


/* =========================================================
   GET CHILD CATEGORIES
   GET /api/seller/categories/:id/children
=========================================================

   Example:

   Electronics
       ├── Mobiles
       ├── Laptops
       └── Cameras
========================================================= */

router.get(
  "/categories/:id/children",

  validateCategoryId,

  categoryController.getChildren
);


/* =========================================================
   GET SINGLE CATEGORY
   GET /api/seller/categories/:id
========================================================= */

router.get(
  "/categories/:id",

  validateCategoryId,

  categoryController.getCategory
);


/* =========================================================
   UPDATE CATEGORY
   PUT /api/seller/categories/:id
=========================================================

   Content-Type:

   multipart/form-data

   Allowed fields:

   name
   description
   image

   NOT trusted from frontend:

   createdBy
   level
   isLocked
   isActive
   role
   sellerId
   userId
   isAdmin

   parentId:

   Currently NOT accepted for normal update.

   Reason:

   Moving a category changes hierarchy and can create:

   • depth violations
   • circular parent relationships
   • descendant conflicts
   • child hierarchy inconsistencies

   If category moving is required later, implement it as
   a dedicated service operation with full hierarchy
   validation instead of treating it as a normal update.

   BUSINESS RULE:

   SELLER
   ---------------------------------------------------------
   • Must satisfy service ownership rules
   • Locked category cannot be modified

   ADMIN / SUPERADMIN
   ---------------------------------------------------------
   • Can bypass creator restriction
   • Can modify locked category according to service rules

   IMAGE:

   With image:
       Multer
          ↓
       Sharp
          ↓
       WebP
          ↓
       Controller
          ↓
       Service

   Without image:
       req.file === undefined
          ↓
       Existing image remains unchanged
========================================================= */

router.put(
  "/categories/:id",

  /* -------------------------------------------------------
     Step 1
     Validate category ID
     ------------------------------------------------------- */

  validateCategoryId,

  /* -------------------------------------------------------
     Step 2
     Optional image upload
     ------------------------------------------------------- */

  uploadCategoryImage.single(
    "image"
  ),

  /* -------------------------------------------------------
     Step 3
     Process optional image
     ------------------------------------------------------- */

  processCategoryImage,

  /* -------------------------------------------------------
     Step 4
     Handle upload/Sharp errors
     ------------------------------------------------------- */

  handleCategoryImageUploadError,

  /* -------------------------------------------------------
     Step 5
     Validate update fields
     ------------------------------------------------------- */

  validateUpdateCategory,

  /* -------------------------------------------------------
     Step 6
     Controller
     ------------------------------------------------------- */

  categoryController.updateCategory
);


/* =========================================================
   DELETE CATEGORY
   DELETE /api/seller/categories/:id
=========================================================

   SERVICE MUST CHECK:

   SELLER:
   • Authenticated user
   • Creator ownership
   • Category unlocked
   • No child categories
   • No products using category

   ADMIN / SUPERADMIN:
   • Can bypass creator restriction
   • Can bypass lock restriction

   IMPORTANT:

   Product usage must be checked in the service/database.

   Controller should NOT trust frontend flags such as:

   isLocked
   hasProducts
   hasChildren
========================================================= */

router.delete(
  "/categories/:id",

  validateCategoryId,

  categoryController.deleteCategory
);


/* =========================================================
   EXPORT
========================================================= */

module.exports = router;