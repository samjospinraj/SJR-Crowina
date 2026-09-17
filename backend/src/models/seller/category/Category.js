"use strict";

/* =========================================================
   SJR CROWNIA
   CATEGORY MODEL

   FILE:
   src/models/seller/category/Category.js

   PURPOSE
   ---------------------------------------------------------
   Universal product category hierarchy.

   LEVELS
   ---------------------------------------------------------
   0 = CATEGORY
   1 = SUBCATEGORY
   2 = SUB-SUBCATEGORY

   IMPORTANT
   ---------------------------------------------------------
   The model provides database-level validation.

   CategoryService is authoritative for:

       createdBy
       level
       isLocked
       isActive
       parent relationship
       duplicate checking
       hierarchy rules
       permission rules
========================================================= */

const {
  DataTypes,
} = require("sequelize");

const {
  sequelize,
} = require("../../../config/db");

/* =========================================================
   CATEGORY CONSTANTS
========================================================= */

const {
  CATEGORY_LEVELS,
  CATEGORY_MAX_LEVEL,
  CATEGORY_NAME_MIN_LENGTH,
  CATEGORY_NAME_MAX_LENGTH,
  CATEGORY_DESCRIPTION_MAX_LENGTH,
  CATEGORY_IMAGE_MAX_LENGTH,
  CATEGORY_NAME_REGEX,
} = require(
  "../../../constants/seller/category/categoryConstants"
);

/* =========================================================
   FALLBACK VALUES
========================================================= */

const LEVEL_CATEGORY =
  Number.isInteger(CATEGORY_LEVELS?.CATEGORY)
    ? CATEGORY_LEVELS.CATEGORY
    : 0;

const LEVEL_SUBCATEGORY =
  Number.isInteger(CATEGORY_LEVELS?.SUBCATEGORY)
    ? CATEGORY_LEVELS.SUBCATEGORY
    : 1;

const LEVEL_SUB_SUBCATEGORY =
  Number.isInteger(
    CATEGORY_LEVELS?.SUB_SUBCATEGORY
  )
    ? CATEGORY_LEVELS.SUB_SUBCATEGORY
    : 2;

const MAX_LEVEL =
  Number.isInteger(CATEGORY_MAX_LEVEL)
    ? CATEGORY_MAX_LEVEL
    : LEVEL_SUB_SUBCATEGORY;

const NAME_MIN_LENGTH =
  Number.isInteger(CATEGORY_NAME_MIN_LENGTH)
    ? CATEGORY_NAME_MIN_LENGTH
    : 2;

const NAME_MAX_LENGTH =
  Number.isInteger(CATEGORY_NAME_MAX_LENGTH)
    ? CATEGORY_NAME_MAX_LENGTH
    : 150;

const DESCRIPTION_MAX_LENGTH =
  Number.isInteger(
    CATEGORY_DESCRIPTION_MAX_LENGTH
  )
    ? CATEGORY_DESCRIPTION_MAX_LENGTH
    : 2000;

const IMAGE_MAX_LENGTH =
  Number.isInteger(CATEGORY_IMAGE_MAX_LENGTH)
    ? CATEGORY_IMAGE_MAX_LENGTH
    : 500;

/* =========================================================
   CATEGORY NAME REGEX
========================================================= */

const DEFAULT_CATEGORY_NAME_REGEX =
  /^[A-Za-z0-9À-ÿ\u0100-\uFFFF][A-Za-z0-9À-ÿ\u0100-\uFFFF\s&'().,\-/]*$/;

const CATEGORY_NAME_PATTERN =
  CATEGORY_NAME_REGEX instanceof RegExp
    ? CATEGORY_NAME_REGEX
    : DEFAULT_CATEGORY_NAME_REGEX;

/* =========================================================
   CATEGORY MODEL
========================================================= */

const Category = sequelize.define(
  "Category",

  {
    /* =====================================================
       PRIMARY KEY
    ===================================================== */

    id: {
      type: DataTypes.UUID,

      defaultValue: DataTypes.UUIDV4,

      primaryKey: true,

      allowNull: false,
    },

    /* =====================================================
       CATEGORY NAME
    ===================================================== */

    name: {
      type: DataTypes.STRING(NAME_MAX_LENGTH),

      allowNull: false,

      validate: {
        notNull: {
          msg: "Category name is required.",
        },

        notEmpty: {
          msg: "Category name is required.",
        },

        len: {
          args: [
            NAME_MIN_LENGTH,
            NAME_MAX_LENGTH,
          ],

          msg:
            `Category name must be between ${NAME_MIN_LENGTH} and ${NAME_MAX_LENGTH} characters.`,
        },

        isValidCategoryName(value) {
          if (typeof value !== "string") {
            throw new Error(
              "Category name must be text."
            );
          }

          const normalized =
            value.trim();

          if (!normalized) {
            throw new Error(
              "Category name is required."
            );
          }

          if (
            !CATEGORY_NAME_PATTERN.test(
              normalized
            )
          ) {
            throw new Error(
              "Category name contains invalid characters."
            );
          }
        },
      },
    },

    /* =====================================================
       DESCRIPTION
    ===================================================== */

    description: {
      type: DataTypes.TEXT,

      allowNull: true,

      defaultValue: null,

      validate: {
        maxDescriptionLength(value) {
          if (
            value === null ||
            value === undefined ||
            value === ""
          ) {
            return;
          }

          if (typeof value !== "string") {
            throw new Error(
              "Category description must be text."
            );
          }

          if (
            value.length >
            DESCRIPTION_MAX_LENGTH
          ) {
            throw new Error(
              `Category description cannot exceed ${DESCRIPTION_MAX_LENGTH} characters.`
            );
          }
        },
      },
    },

    /* =====================================================
       CATEGORY IMAGE
    ===================================================== */

    image: {
      type: DataTypes.STRING(
        IMAGE_MAX_LENGTH
      ),

      allowNull: true,

      defaultValue: null,

      validate: {
        maxImageLength(value) {
          if (
            value === null ||
            value === undefined ||
            value === ""
          ) {
            return;
          }

          if (typeof value !== "string") {
            throw new Error(
              "Category image path must be text."
            );
          }

          if (
            value.length >
            IMAGE_MAX_LENGTH
          ) {
            throw new Error(
              `Category image path cannot exceed ${IMAGE_MAX_LENGTH} characters.`
            );
          }
        },
      },
    },

    /* =====================================================
       PARENT CATEGORY
    =====================================================

       NULL
       ----
       Root CATEGORY

       UUID
       ----
       Parent category/subcategory.

       Hierarchy:

       CATEGORY
          ↓
       SUBCATEGORY
          ↓
       SUB-SUBCATEGORY
    ===================================================== */

    parentId: {
      type: DataTypes.UUID,

      allowNull: true,

      defaultValue: null,

      references: {
        model: "categories",
        key: "id",
      },

      onUpdate: "CASCADE",

      onDelete: "RESTRICT",
    },

    /* =====================================================
       CATEGORY LEVEL
    =====================================================

       0 = CATEGORY
       1 = SUBCATEGORY
       2 = SUB-SUBCATEGORY

       IMPORTANT
       -----------------------------------------------------
       Frontend must NOT control this value.

       CategoryService calculates the correct level.
    ===================================================== */

    level: {
      type: DataTypes.INTEGER,

      allowNull: false,

      defaultValue: LEVEL_CATEGORY,

      validate: {
        isInt: {
          msg:
            "Category level must be an integer.",
        },

        min: {
          args: [
            LEVEL_CATEGORY,
          ],

          msg:
            "Category level cannot be negative.",
        },

        max: {
          args: [
            MAX_LEVEL,
          ],

          msg:
            `Category level cannot be greater than ${MAX_LEVEL}.`,
        },

        isValidLevel(value) {
          const numericLevel =
            Number(value);

          if (
            !Number.isInteger(
              numericLevel
            )
          ) {
            throw new Error(
              "Category level must be an integer."
            );
          }

          if (
            numericLevel <
              LEVEL_CATEGORY ||
            numericLevel >
              MAX_LEVEL
          ) {
            throw new Error(
              `Category level must be between ${LEVEL_CATEGORY} and ${MAX_LEVEL}.`
            );
          }
        },
      },
    },

    /* =====================================================
       LOCK STATUS
    =====================================================

       false
       -----
       Category can normally be edited/deleted according
       to permission rules.

       true
       ----
       Category is linked to product data and should be
       protected by CategoryService.

       IMPORTANT
       -----------------------------------------------------
       Do not change this from frontend.
    ===================================================== */

    isLocked: {
      type: DataTypes.BOOLEAN,

      allowNull: false,

      defaultValue: false,
    },

    /* =====================================================
       CREATED BY
    =====================================================

       IMPORTANT
       -----------------------------------------------------
       Your authenticated seller/user ID is an INTEGER.

       Example:

           3

       Therefore this field must be INTEGER.

       The frontend must NEVER send or control this value.

       CategoryService should use authenticated user data:

           req.user.id

       or your equivalent authenticated seller ID.
    ===================================================== */

    createdBy: {
      type: DataTypes.INTEGER,

      allowNull: false,

      validate: {
        notNull: {
          msg:
            "Category creator is required.",
        },

        isInt: {
          msg:
            "Category creator must be a valid user ID.",
        },

        isPositiveCreator(value) {
          const numericValue =
            Number(value);

          if (
            !Number.isInteger(
              numericValue
            ) ||
            numericValue <= 0
          ) {
            throw new Error(
              "Category creator must be a valid user ID."
            );
          }
        },
      },
    },

    /* =====================================================
       ACTIVE STATUS
    =====================================================

       IMPORTANT
       -----------------------------------------------------
       Service/admin logic controls activation/deactivation.

       Frontend should not directly control this value.
    ===================================================== */

    isActive: {
      type: DataTypes.BOOLEAN,

      allowNull: false,

      defaultValue: true,
    },
  },

  /* =======================================================
     MODEL OPTIONS
  ======================================================= */

  {
    tableName: "categories",

    timestamps: true,

    freezeTableName: true,

    /* =====================================================
       INDEXES
    ===================================================== */

    indexes: [
      {
        name:
          "idx_categories_parent_id",

        fields: [
          "parentId",
        ],
      },

      {
        name:
          "idx_categories_level",

        fields: [
          "level",
        ],
      },

      {
        name:
          "idx_categories_is_locked",

        fields: [
          "isLocked",
        ],
      },

      {
        name:
          "idx_categories_created_by",

        fields: [
          "createdBy",
        ],
      },

      {
        name:
          "idx_categories_is_active",

        fields: [
          "isActive",
        ],
      },

      {
        name:
          "idx_categories_parent_active",

        fields: [
          "parentId",
          "isActive",
        ],
      },

      {
        name:
          "idx_categories_level_active",

        fields: [
          "level",
          "isActive",
        ],
      },

      {
        name:
          "idx_categories_parent_name",

        fields: [
          "parentId",
          "name",
        ],
      },
    ],

    /* =====================================================
       MODEL HOOKS
    ===================================================== */

    hooks: {
      /* ===================================================
         BEFORE VALIDATE
      =================================================== */

      beforeValidate: (category) => {
        /* -------------------------------------------------
           Normalize category name
        ------------------------------------------------- */

        if (
          typeof category.name ===
          "string"
        ) {
          category.name =
            category.name.trim();
        }

        /* -------------------------------------------------
           Normalize description
        ------------------------------------------------- */

        if (
          typeof category.description ===
          "string"
        ) {
          const description =
            category.description.trim();

          category.description =
            description || null;
        }

        /* -------------------------------------------------
           Normalize image
        ------------------------------------------------- */

        if (
          typeof category.image ===
          "string"
        ) {
          const image =
            category.image.trim();

          category.image =
            image || null;
        }

        /* -------------------------------------------------
           Normalize parentId
        ------------------------------------------------- */

        if (
          category.parentId === ""
        ) {
          category.parentId = null;
        }

        /* -------------------------------------------------
           Normalize createdBy

           Example:

               "3"

           becomes:

               3

           This is only normalization.

           The value itself must come from authenticated
           backend/service logic.
        ------------------------------------------------- */

        if (
          category.createdBy !==
            undefined &&
          category.createdBy !==
            null &&
          category.createdBy !== ""
        ) {
          const numericCreator =
            Number(
              category.createdBy
            );

          if (
            Number.isInteger(
              numericCreator
            )
          ) {
            category.createdBy =
              numericCreator;
          }
        }

        /* -------------------------------------------------
           Normalize level
        ------------------------------------------------- */

        if (
          category.level !==
            undefined &&
          category.level !==
            null &&
          category.level !== ""
        ) {
          const numericLevel =
            Number(
              category.level
            );

          if (
            Number.isInteger(
              numericLevel
            )
          ) {
            category.level =
              numericLevel;
          }
        }
      },

      /* ===================================================
         BEFORE CREATE
      =================================================== */

      beforeCreate: (category) => {
        /*
         * Root category must have level 0.
         *
         * CategoryService should already calculate this,
         * but this provides a database-model safety rule.
         */

        if (
          !category.parentId
        ) {
          category.level =
            LEVEL_CATEGORY;
        }

        /*
         * Do NOT automatically overwrite:
         *
         *   isLocked
         *   isActive
         *   createdBy
         *
         * These belong to backend/service authorization
         * logic.
         */
      },

      /* ===================================================
         BEFORE UPDATE
      =================================================== */

      beforeUpdate: (category) => {
        /*
         * If a category becomes a root category,
         * its level must be 0.
         *
         * CategoryService must calculate the correct
         * level when parentId is changed.
         */

        if (
          !category.parentId
        ) {
          category.level =
            LEVEL_CATEGORY;
        }
      },
    },
  }
);

/* =========================================================
   MODEL METADATA
   ---------------------------------------------------------
   Exporting constants is optional but useful for services
   that need the same hierarchy values.
========================================================= */

Category.CATEGORY_LEVELS = {
  CATEGORY:
    LEVEL_CATEGORY,

  SUBCATEGORY:
    LEVEL_SUBCATEGORY,

  SUB_SUBCATEGORY:
    LEVEL_SUB_SUBCATEGORY,
};

Category.CATEGORY_MAX_LEVEL =
  MAX_LEVEL;

/* =========================================================
   MODEL EXPORT
========================================================= */

module.exports = Category;