"use strict";

/*
=========================================================
SJR CROWNIA
CATEGORY SERVICE
=========================================================

FILE:
src/services/seller/category/categoryService.js

RESPONSIBILITY
---------------------------------------------------------
Business logic for universal category management.

HIERARCHY:

CATEGORY
    |
SUBCATEGORY
    |
SUB-SUBCATEGORY

LEVELS:

0 = CATEGORY
1 = SUBCATEGORY
2 = SUB-SUBCATEGORY

IMPORTANT
---------------------------------------------------------
Frontend NEVER controls:

- id
- createdBy
- level
- isLocked
- isActive

Backend controls all of them.
=========================================================
*/

const { Op } = require("sequelize");

const Category = require(
  "../../../models/seller/category/Category"
);

const {
  CATEGORY_LEVELS,
  CATEGORY_MAX_LEVEL,
  CATEGORY_ERROR_CODES,
  CATEGORY_SUCCESS_CODES,
} = require(
  "../../../constants/seller/category/categoryConstants"
);


/*
=========================================================
CUSTOM SERVICE ERROR
=========================================================
*/

class CategoryServiceError extends Error {
  constructor(
    message,
    code,
    statusCode = 400
  ) {
    super(message);

    this.name = "CategoryServiceError";

    this.code = code;

    this.statusCode = statusCode;

    if (Error.captureStackTrace) {
      Error.captureStackTrace(
        this,
        CategoryServiceError
      );
    }
  }
}


/*
=========================================================
CREATE ERROR
=========================================================
*/

const createError = (
  message,
  code,
  statusCode = 400
) => {
  return new CategoryServiceError(
    message,
    code,
    statusCode
  );
};


/*
=========================================================
UUID VALIDATION
=========================================================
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
=========================================================
CREATOR ID NORMALIZATION
=========================================================
*/

const normalizeCreatorId = (creatorId) => {
  if (
    creatorId === undefined ||
    creatorId === null ||
    creatorId === ""
  ) {
    throw createError(
      "Category creator is required.",
      CATEGORY_ERROR_CODES.CATEGORY_CREATOR_REQUIRED,
      401
    );
  }

  if (
    typeof creatorId === "object" ||
    typeof creatorId === "function"
  ) {
    throw createError(
      "Category creator ID is invalid.",
      CATEGORY_ERROR_CODES.CATEGORY_CREATOR_REQUIRED,
      401
    );
  }

  return creatorId;
};


/*
=========================================================
NORMALIZE CATEGORY NAME
=========================================================
*/

const normalizeCategoryName = (name) => {
  return String(name || "")
    .trim()
    .replace(/\s+/g, " ");
};


/*
=========================================================
NORMALIZE PARENT ID
=========================================================
*/

const normalizeParentId = (parentId) => {
  if (
    parentId === undefined ||
    parentId === null ||
    parentId === ""
  ) {
    return null;
  }

  const value = String(parentId).trim();

  return value || null;
};


/*
=========================================================
NORMALIZE DESCRIPTION
=========================================================
*/

const normalizeDescription = (description) => {
  if (
    description === undefined ||
    description === null
  ) {
    return null;
  }

  const value = String(description).trim();

  return value || null;
};


/*
=========================================================
VALIDATE CATEGORY NAME
=========================================================
*/

const validateCategoryName = (name) => {
  const normalizedName =
    normalizeCategoryName(name);

  if (!normalizedName) {
    throw createError(
      "Category name is required.",
      CATEGORY_ERROR_CODES.CATEGORY_NAME_REQUIRED,
      400
    );
  }

  if (normalizedName.length > 150) {
    throw createError(
      "Category name must not exceed 150 characters.",
      CATEGORY_ERROR_CODES.CATEGORY_NAME_TOO_LONG,
      400
    );
  }

  return normalizedName;
};


/*
=========================================================
VALIDATE PARENT ID FORMAT
=========================================================
*/

const validateParentIdFormat = (parentId) => {
  const normalizedParentId =
    normalizeParentId(parentId);

  if (!normalizedParentId) {
    return null;
  }

  if (!isUUID(normalizedParentId)) {
    throw createError(
      "Parent category ID must be a valid UUID.",
      CATEGORY_ERROR_CODES.CATEGORY_PARENT_ID_INVALID ||
        CATEGORY_ERROR_CODES.CATEGORY_INVALID_PARENT,
      400
    );
  }

  return normalizedParentId;
};


/*
=========================================================
FIND CATEGORY BY ID
=========================================================
*/

const findCategoryById = async (
  categoryId,
  options = {}
) => {
  if (
    categoryId === undefined ||
    categoryId === null ||
    categoryId === ""
  ) {
    throw createError(
      "Category ID is required.",
      CATEGORY_ERROR_CODES.CATEGORY_NOT_FOUND,
      400
    );
  }

  const category =
    await Category.findByPk(
      categoryId,
      options
    );

  if (!category) {
    throw createError(
      "Category not found.",
      CATEGORY_ERROR_CODES.CATEGORY_NOT_FOUND,
      404
    );
  }

  return category;
};


/*
=========================================================
CHECK DUPLICATE CATEGORY
=========================================================

Same name + same parent = duplicate.

Example:

Electronics
    |
    Mobiles

Another Mobiles under Electronics
= NOT ALLOWED

Fashion
    |
    Mobiles

= ALLOWED
=========================================================
*/

const checkDuplicateCategory = async ({
  name,
  parentId = null,
  excludeId = null,
  transaction = null,
}) => {
  const normalizedName =
    validateCategoryName(name);

  const normalizedParentId =
    normalizeParentId(parentId);

  const where = {
    name: normalizedName,
    parentId: normalizedParentId,
  };

  if (
    excludeId !== undefined &&
    excludeId !== null &&
    excludeId !== ""
  ) {
    where.id = {
      [Op.ne]: excludeId,
    };
  }

  const existingCategory =
    await Category.findOne({
      where,
      transaction,
    });

  if (existingCategory) {
    throw createError(
      "A category with this name already exists under the selected parent.",
      CATEGORY_ERROR_CODES.CATEGORY_DUPLICATE,
      409
    );
  }

  return false;
};


/*
=========================================================
GET PARENT CATEGORY
=========================================================
*/

const getParentCategory = async (
  parentId,
  options = {}
) => {
  const normalizedParentId =
    normalizeParentId(parentId);

  if (!normalizedParentId) {
    return null;
  }

  const parent =
    await Category.findByPk(
      normalizedParentId,
      options
    );

  if (!parent) {
    throw createError(
      "Parent category not found.",
      CATEGORY_ERROR_CODES.CATEGORY_PARENT_NOT_FOUND,
      404
    );
  }

  return parent;
};


/*
=========================================================
VALIDATE PARENT LEVEL
=========================================================
*/

const validateParentLevel = (parent) => {
  if (!parent) {
    return CATEGORY_LEVELS.CATEGORY;
  }

  const parentLevel =
    Number(parent.level);

  if (!Number.isInteger(parentLevel)) {
    throw createError(
      "Parent category has an invalid hierarchy level.",
      CATEGORY_ERROR_CODES.CATEGORY_INVALID_PARENT,
      500
    );
  }

  if (
    parentLevel < CATEGORY_LEVELS.CATEGORY ||
    parentLevel > CATEGORY_MAX_LEVEL
  ) {
    throw createError(
      "Parent category has an invalid hierarchy level.",
      CATEGORY_ERROR_CODES.CATEGORY_INVALID_PARENT,
      500
    );
  }

  return parentLevel;
};


/*
=========================================================
CALCULATE LEVEL
=========================================================
*/

const calculateLevelFromParent = (
  parentCategory
) => {
  if (!parentCategory) {
    return CATEGORY_LEVELS.CATEGORY;
  }

  const parentLevel =
    validateParentLevel(parentCategory);

  const nextLevel =
    parentLevel + 1;

  if (nextLevel > CATEGORY_MAX_LEVEL) {
    throw createError(
      "Category hierarchy cannot exceed 3 levels.",
      CATEGORY_ERROR_CODES.CATEGORY_MAX_DEPTH_EXCEEDED,
      400
    );
  }

  return nextLevel;
};


/*
=========================================================
VALIDATE PARENT FOR CREATE
=========================================================
*/

const validateParentForCreate = async ({
  parentId,
  transaction = null,
}) => {
  const normalizedParentId =
    validateParentIdFormat(parentId);

  /*
  -------------------------------------------------------
  ROOT CATEGORY
  -------------------------------------------------------
  */

  if (!normalizedParentId) {
    return {
      parent: null,
      level: CATEGORY_LEVELS.CATEGORY,
    };
  }

  /*
  -------------------------------------------------------
  FIND PARENT
  -------------------------------------------------------
  */

  const parent =
    await getParentCategory(
      normalizedParentId,
      {
        transaction,
      }
    );

  /*
  -------------------------------------------------------
  PARENT MUST BE ACTIVE
  -------------------------------------------------------
  */

  if (!parent.isActive) {
    throw createError(
      "Cannot create a category under an inactive parent.",
      CATEGORY_ERROR_CODES.CATEGORY_INVALID_PARENT,
      400
    );
  }

  /*
  -------------------------------------------------------
  CALCULATE LEVEL
  -------------------------------------------------------
  */

  const level =
    calculateLevelFromParent(parent);

  return {
    parent,
    level,
  };
};


/*
=========================================================
CREATE CATEGORY
=========================================================
*/

const createCategory = async ({
  data = {},
  creatorId,
  transaction = null,
}) => {
  /*
  -------------------------------------------------------
  CREATOR
  -------------------------------------------------------
  */

  const normalizedCreatorId =
    normalizeCreatorId(creatorId);

  console.log(
    "[CATEGORY_CREATE] creatorId:",
    normalizedCreatorId
  );

  console.log(
    "[CATEGORY_CREATE] creatorId type:",
    typeof normalizedCreatorId
  );


  /*
  -------------------------------------------------------
  NAME
  -------------------------------------------------------
  */

  const name =
    validateCategoryName(data.name);


  /*
  -------------------------------------------------------
  PARENT + LEVEL
  -------------------------------------------------------
  */

  const {
    parent,
    level,
  } =
    await validateParentForCreate({
      parentId: data.parentId,
      transaction,
    });


  /*
  -------------------------------------------------------
  FINAL PARENT ID
  -------------------------------------------------------
  */

  const parentId =
    parent
      ? parent.id
      : null;


  /*
  -------------------------------------------------------
  DUPLICATE
  -------------------------------------------------------
  */

  await checkDuplicateCategory({
    name,
    parentId,
    transaction,
  });


  /*
  -------------------------------------------------------
  DATABASE DATA
  -------------------------------------------------------
  */

  const categoryData = {
    name,

    description:
      normalizeDescription(
        data.description
      ),

    image:
      data.image || null,

    parentId,

    /*
    Backend calculated
    */

    level,

    /*
    New category
    */

    isLocked: false,

    /*
    Authenticated creator
    */

    createdBy:
      normalizedCreatorId,

    /*
    New category is active
    */

    isActive: true,
  };


  /*
  -------------------------------------------------------
  DEBUG
  -------------------------------------------------------
  */

  console.log(
    "=========================================="
  );

  console.log(
    "[CATEGORY_CREATE] FINAL DATABASE DATA"
  );

  console.log(categoryData);

  console.log(
    "[CATEGORY_CREATE] createdBy:",
    categoryData.createdBy
  );

  console.log(
    "[CATEGORY_CREATE] createdBy type:",
    typeof categoryData.createdBy
  );

  console.log(
    "=========================================="
  );


  /*
  -------------------------------------------------------
  CREATE
  -------------------------------------------------------
  */

  const category =
    await Category.create(
      categoryData,
      {
        transaction,
      }
    );


  /*
  -------------------------------------------------------
  RESULT
  -------------------------------------------------------
  */

  return {
    success: true,

    code:
      CATEGORY_SUCCESS_CODES.CATEGORY_CREATED,

    message:
      "Category created successfully.",

    category,
  };
};


/*
=========================================================
GET CATEGORY
=========================================================
*/

const getCategory = async (
  categoryId,
  options = {}
) => {
  const category =
    await findCategoryById(
      categoryId,
      options
    );

  return {
    success: true,

    code:
      CATEGORY_SUCCESS_CODES.CATEGORY_FETCHED,

    category,
  };
};


/*
=========================================================
GET CATEGORIES
=========================================================
*/

const getCategories = async ({
  parentId = undefined,
  level = undefined,
  search = undefined,
  isActive = true,
  transaction = null,
} = {}) => {
  const where = {};


  /*
  -------------------------------------------------------
  ACTIVE
  -------------------------------------------------------
  */

  if (
    isActive !== undefined &&
    isActive !== null
  ) {
    where.isActive =
      Boolean(isActive);
  }


  /*
  -------------------------------------------------------
  PARENT
  -------------------------------------------------------
  */

  if (parentId !== undefined) {
    const normalizedParentId =
      validateParentIdFormat(parentId);

    where.parentId =
      normalizedParentId;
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
      !Number.isInteger(numericLevel) ||
      numericLevel < CATEGORY_LEVELS.CATEGORY ||
      numericLevel > CATEGORY_MAX_LEVEL
    ) {
      throw createError(
        "Invalid category hierarchy level.",
        CATEGORY_ERROR_CODES.CATEGORY_INVALID_LEVEL,
        400
      );
    }

    where.level =
      numericLevel;
  }


  /*
  -------------------------------------------------------
  SEARCH
  -------------------------------------------------------
  */

  if (
    search !== undefined &&
    search !== null &&
    String(search).trim()
  ) {
    where.name = {
      [Op.like]:
        `%${String(search).trim()}%`,
    };
  }


  /*
  -------------------------------------------------------
  DATABASE
  -------------------------------------------------------
  */

  const categories =
    await Category.findAll({
      where,

      order: [
        ["name", "ASC"],
        ["id", "ASC"],
      ],

      transaction,
    });


  return {
    success: true,

    code:
      CATEGORY_SUCCESS_CODES.CATEGORIES_FETCHED,

    count:
      categories.length,

    categories,
  };
};


/*
=========================================================
GET CHILDREN
=========================================================
*/

const getChildren = async (
  parentId,
  options = {}
) => {
  const parent =
    await findCategoryById(
      parentId,
      options
    );


  const children =
    await Category.findAll({
      where: {
        parentId: parent.id,
        isActive: true,
      },

      order: [
        ["name", "ASC"],
        ["id", "ASC"],
      ],

      transaction:
        options.transaction,
    });


  return children;
};


/*
=========================================================
GET ROOT CATEGORIES
=========================================================
*/

const getRootCategories = async (
  options = {}
) => {
  const categories =
    await Category.findAll({
      where: {
        parentId: null,
        isActive: true,
      },

      order: [
        ["name", "ASC"],
        ["id", "ASC"],
      ],

      transaction:
        options.transaction,
    });


  return categories;
};


/*
=========================================================
GET COMPLETE HIERARCHY
=========================================================
*/

const getCategoryHierarchy = async (
  categoryId,
  options = {}
) => {
  const category =
    await findCategoryById(
      categoryId,
      options
    );


  /*
  -------------------------------------------------------
  RECURSIVE CHILD BUILDER
  -------------------------------------------------------
  */

  const buildChildren =
    async (
      parentId,
      currentLevel
    ) => {
      if (
        currentLevel >=
        CATEGORY_MAX_LEVEL
      ) {
        return [];
      }


      const children =
        await Category.findAll({
          where: {
            parentId,
            isActive: true,
          },

          order: [
            ["name", "ASC"],
            ["id", "ASC"],
          ],

          transaction:
            options.transaction,
        });


      const result = [];


      for (
        const child of children
      ) {
        const childData =
          child.toJSON();


        childData.children =
          await buildChildren(
            child.id,
            Number(child.level)
          );


        result.push(
          childData
        );
      }


      return result;
    };


  const hierarchy =
    category.toJSON();


  hierarchy.children =
    await buildChildren(
      category.id,
      Number(category.level)
    );


  return {
    success: true,

    code:
      CATEGORY_SUCCESS_CODES.CATEGORY_FETCHED,

    category:
      hierarchy,
  };
};


/*
=========================================================
GET ANCESTORS
=========================================================
*/

const getAncestors = async (
  categoryId,
  options = {}
) => {
  const ancestors = [];

  const visitedIds =
    new Set();

  let current =
    await findCategoryById(
      categoryId,
      options
    );


  while (current) {
    const currentId =
      String(current.id);


    /*
    -------------------------------------------------------
    CIRCULAR PROTECTION
    -------------------------------------------------------
    */

    if (
      visitedIds.has(currentId)
    ) {
      throw createError(
        "Category hierarchy contains a circular parent relationship.",
        CATEGORY_ERROR_CODES.CATEGORY_INVALID_PARENT,
        500
      );
    }


    visitedIds.add(currentId);


    ancestors.unshift(current);


    /*
    -------------------------------------------------------
    ROOT
    -------------------------------------------------------
    */

    if (!current.parentId) {
      break;
    }


    /*
    -------------------------------------------------------
    MAX DEPTH PROTECTION
    -------------------------------------------------------
    */

    if (
      visitedIds.size >
      CATEGORY_MAX_LEVEL + 1
    ) {
      throw createError(
        "Category hierarchy exceeds the supported depth.",
        CATEGORY_ERROR_CODES.CATEGORY_MAX_DEPTH_EXCEEDED,
        500
      );
    }


    /*
    -------------------------------------------------------
    FIND PARENT
    -------------------------------------------------------
    */

    current =
      await Category.findByPk(
        current.parentId,
        {
          transaction:
            options.transaction,
        }
      );


    /*
    -------------------------------------------------------
    MISSING PARENT
    -------------------------------------------------------
    */

    if (!current) {
      throw createError(
        "Category hierarchy is corrupted because a parent category is missing.",
        CATEGORY_ERROR_CODES.CATEGORY_INVALID_PARENT,
        500
      );
    }
  }


  return ancestors;
};


/*
=========================================================
GET CATEGORY PATH
=========================================================
*/

const getCategoryPath = async (
  categoryId,
  options = {}
) => {
  return getAncestors(
    categoryId,
    options
  );
};


/*
=========================================================
CHECK CREATOR OWNERSHIP
=========================================================
*/

const checkCreatorOwnership = (
  category,
  creatorId
) => {
  if (
    creatorId === undefined ||
    creatorId === null ||
    creatorId === ""
  ) {
    throw createError(
      "User identity is required.",
      CATEGORY_ERROR_CODES.CATEGORY_PERMISSION_DENIED,
      403
    );
  }


  if (
    String(category.createdBy) !==
    String(creatorId)
  ) {
    throw createError(
      "You do not have permission to modify this category.",
      CATEGORY_ERROR_CODES.CATEGORY_PERMISSION_DENIED,
      403
    );
  }
};


/*
=========================================================
CHECK CATEGORY LOCK
=========================================================
*/

const checkCategoryUnlocked = (
  category
) => {
  if (category.isLocked) {
    throw createError(
      "This category is locked because it is being used by a product.",
      CATEGORY_ERROR_CODES.CATEGORY_LOCKED,
      409
    );
  }
};


/*
=========================================================
CHECK CATEGORY ACTIVE
=========================================================
*/

const checkCategoryActive = (
  category
) => {
  if (!category.isActive) {
    throw createError(
      "This category is inactive.",
      CATEGORY_ERROR_CODES.CATEGORY_INACTIVE,
      409
    );
  }
};


/*
=========================================================
UPDATE CATEGORY
=========================================================
*/

const updateCategory = async ({
  categoryId,
  data = {},
  userId,
  isAdmin = false,
  transaction = null,
}) => {
  /*
  -------------------------------------------------------
  FIND
  -------------------------------------------------------
  */

  const category =
    await findCategoryById(
      categoryId,
      {
        transaction,
      }
    );


  /*
  -------------------------------------------------------
  PERMISSION
  -------------------------------------------------------
  */

  if (!isAdmin) {
    checkCreatorOwnership(
      category,
      userId
    );

    checkCategoryUnlocked(
      category
    );
  }


  /*
  -------------------------------------------------------
  PARENT CHANGE
  -------------------------------------------------------
  */

  if (
    Object.prototype.hasOwnProperty.call(
      data,
      "parentId"
    )
  ) {
    throw createError(
      "Changing a category parent is not allowed through the normal update operation.",
      CATEGORY_ERROR_CODES.CATEGORY_PARENT_CHANGE_NOT_ALLOWED,
      400
    );
  }


  /*
  -------------------------------------------------------
  LEVEL CHANGE
  -------------------------------------------------------
  */

  if (
    Object.prototype.hasOwnProperty.call(
      data,
      "level"
    )
  ) {
    throw createError(
      "Category hierarchy level is calculated by the backend and cannot be changed directly.",
      CATEGORY_ERROR_CODES.CATEGORY_INVALID_LEVEL,
      400
    );
  }


  /*
  -------------------------------------------------------
  LOCK CHANGE
  -------------------------------------------------------
  */

  if (
    Object.prototype.hasOwnProperty.call(
      data,
      "isLocked"
    )
  ) {
    throw createError(
      "Category lock status cannot be changed directly.",
      CATEGORY_ERROR_CODES.CATEGORY_LOCKED,
      400
    );
  }


  /*
  -------------------------------------------------------
  CREATOR CHANGE
  -------------------------------------------------------
  */

  if (
    Object.prototype.hasOwnProperty.call(
      data,
      "createdBy"
    )
  ) {
    throw createError(
      "Category creator cannot be changed.",
      CATEGORY_ERROR_CODES.CATEGORY_PERMISSION_DENIED,
      403
    );
  }


  /*
  -------------------------------------------------------
  ACTIVE STATUS CHANGE
  -------------------------------------------------------
  */

  if (
    Object.prototype.hasOwnProperty.call(
      data,
      "isActive"
    )
  ) {
    throw createError(
      "Category active status cannot be changed through this endpoint.",
      CATEGORY_ERROR_CODES.CATEGORY_PERMISSION_DENIED,
      403
    );
  }


  /*
  -------------------------------------------------------
  NAME
  -------------------------------------------------------
  */

  if (
    Object.prototype.hasOwnProperty.call(
      data,
      "name"
    )
  ) {
    const newName =
      validateCategoryName(
        data.name
      );


    await checkDuplicateCategory({
      name: newName,

      parentId:
        category.parentId,

      excludeId:
        category.id,

      transaction,
    });


    category.name =
      newName;
  }


  /*
  -------------------------------------------------------
  DESCRIPTION
  -------------------------------------------------------
  */

  if (
    Object.prototype.hasOwnProperty.call(
      data,
      "description"
    )
  ) {
    category.description =
      normalizeDescription(
        data.description
      );
  }


  /*
  -------------------------------------------------------
  IMAGE
  -------------------------------------------------------
  */

  if (
    Object.prototype.hasOwnProperty.call(
      data,
      "image"
    )
  ) {
    category.image =
      data.image || null;
  }


  /*
  -------------------------------------------------------
  SAVE
  -------------------------------------------------------
  */

  await category.save({
    transaction,
  });


  /*
  -------------------------------------------------------
  RETURN UPDATED CATEGORY
  -------------------------------------------------------
  */

  return {
    success: true,

    code:
      CATEGORY_SUCCESS_CODES.CATEGORY_UPDATED,

    message:
      "Category updated successfully.",

    category,
  };
};


/*
=========================================================
CHECK CHILDREN
=========================================================
*/

const hasChildren = async (
  categoryId,
  options = {}
) => {
  const count =
    await Category.count({
      where: {
        parentId:
          categoryId,
      },

      transaction:
        options.transaction,
    });


  return count > 0;
};


/*
=========================================================
CHECK ACTIVE CHILDREN
=========================================================
*/

const hasActiveChildren = async (
  categoryId,
  options = {}
) => {
  const count =
    await Category.count({
      where: {
        parentId:
          categoryId,

        isActive: true,
      },

      transaction:
        options.transaction,
    });


  return count > 0;
};


/*
=========================================================
DELETE CATEGORY
=========================================================
*/

const deleteCategory = async ({
  categoryId,
  userId,
  isAdmin = false,
  transaction = null,
}) => {
  /*
  -------------------------------------------------------
  FIND
  -------------------------------------------------------
  */

  const category =
    await findCategoryById(
      categoryId,
      {
        transaction,
      }
    );


  /*
  -------------------------------------------------------
  PERMISSION
  -------------------------------------------------------
  */

  if (!isAdmin) {
    checkCreatorOwnership(
      category,
      userId
    );

    checkCategoryUnlocked(
      category
    );
  }


  /*
  -------------------------------------------------------
  CHECK CHILDREN
  -------------------------------------------------------
  */

  const childrenExist =
    await hasChildren(
      category.id,
      {
        transaction,
      }
    );


  if (childrenExist) {
    throw createError(
      "Cannot delete a category that contains child categories.",
      CATEGORY_ERROR_CODES.CATEGORY_HAS_CHILDREN,
      409
    );
  }


  /*
  -------------------------------------------------------
  IMPORTANT:
  CREATE SNAPSHOT BEFORE DESTROY
  -------------------------------------------------------

  After destroy(), Sequelize instance should not
  be relied on for realtime delete payload.

  We preserve the complete category data before delete.
  -------------------------------------------------------
  */

  const deletedCategory =
    typeof category.toJSON === "function"
      ? category.toJSON()
      : {
          id: category.id,
          name: category.name,
          description: category.description,
          image: category.image,
          parentId: category.parentId,
          level: category.level,
          createdBy: category.createdBy,
          isLocked: category.isLocked,
          isActive: category.isActive,
        };


  /*
  -------------------------------------------------------
  DELETE
  -------------------------------------------------------
  */

  await category.destroy({
    transaction,
  });


  /*
  -------------------------------------------------------
  RESULT
  -------------------------------------------------------

  Both deletedCategory and category are returned
  for controller compatibility.

  Realtime socket controller can use:

  result.deletedCategory

  -------------------------------------------------------
  */

  return {
    success: true,

    code:
      CATEGORY_SUCCESS_CODES.CATEGORY_DELETED,

    message:
      "Category deleted successfully.",

    deletedCategory,

    category:
      deletedCategory,
  };
};


/*
=========================================================
LOCK SINGLE CATEGORY
=========================================================
*/

const lockCategory = async (
  categoryId,
  options = {}
) => {
  const category =
    await findCategoryById(
      categoryId,
      options
    );


  if (!category.isLocked) {
    category.isLocked = true;


    await category.save({
      transaction:
        options.transaction,
    });
  }


  return category;
};


/*
=========================================================
LOCK COMPLETE HIERARCHY
=========================================================
*/

const lockCategoryHierarchy = async ({
  categoryId,
  transaction = null,
}) => {
  let currentCategory =
    await findCategoryById(
      categoryId,
      {
        transaction,
      }
    );


  const lockedCategories = [];

  const visitedIds =
    new Set();


  while (currentCategory) {
    const currentId =
      String(
        currentCategory.id
      );


    /*
    -------------------------------------------------------
    CIRCULAR PROTECTION
    -------------------------------------------------------
    */

    if (
      visitedIds.has(currentId)
    ) {
      throw createError(
        "Category hierarchy contains a circular parent relationship.",
        CATEGORY_ERROR_CODES.CATEGORY_INVALID_PARENT,
        500
      );
    }


    visitedIds.add(currentId);


    /*
    -------------------------------------------------------
    MAX DEPTH
    -------------------------------------------------------
    */

    if (
      visitedIds.size >
      CATEGORY_MAX_LEVEL + 1
    ) {
      throw createError(
        "Category hierarchy exceeds the supported depth.",
        CATEGORY_ERROR_CODES.CATEGORY_MAX_DEPTH_EXCEEDED,
        500
      );
    }


    /*
    -------------------------------------------------------
    LOCK
    -------------------------------------------------------
    */

    if (!currentCategory.isLocked) {
      currentCategory.isLocked =
        true;


      await currentCategory.save({
        transaction,
      });
    }


    lockedCategories.push(
      currentCategory
    );


    /*
    -------------------------------------------------------
    ROOT
    -------------------------------------------------------
    */

    if (!currentCategory.parentId) {
      break;
    }


    /*
    -------------------------------------------------------
    FIND PARENT
    -------------------------------------------------------
    */

    currentCategory =
      await Category.findByPk(
        currentCategory.parentId,
        {
          transaction,
        }
      );


    /*
    -------------------------------------------------------
    MISSING PARENT
    -------------------------------------------------------
    */

    if (!currentCategory) {
      throw createError(
        "Unable to lock category hierarchy because a parent category was not found.",
        CATEGORY_ERROR_CODES.CATEGORY_INVALID_PARENT,
        500
      );
    }
  }


  return {
    success: true,

    code:
      CATEGORY_SUCCESS_CODES.CATEGORY_LOCKED,

    message:
      "Category hierarchy locked successfully.",

    categories:
      lockedCategories,
  };
};


/*
=========================================================
VALIDATE CATEGORY FOR PRODUCT
=========================================================
*/

const validateCategoryForProduct = async ({
  categoryId,
  transaction = null,
}) => {
  const category =
    await findCategoryById(
      categoryId,
      {
        transaction,
      }
    );


  checkCategoryActive(
    category
  );


  return category;
};


/*
=========================================================
GET CATEGORY WITH PATH
=========================================================
*/

const getCategoryWithPath = async (
  categoryId,
  options = {}
) => {
  const category =
    await findCategoryById(
      categoryId,
      options
    );


  const path =
    await getCategoryPath(
      categoryId,
      options
    );


  return {
    success: true,

    category,

    path,
  };
};


/*
=========================================================
EXPORT
=========================================================
*/

module.exports = {
  /*
  -------------------------------------------------------
  ERROR
  -------------------------------------------------------
  */

  CategoryServiceError,

  createError,


  /*
  -------------------------------------------------------
  HELPERS
  -------------------------------------------------------
  */

  isUUID,

  normalizeCreatorId,

  normalizeCategoryName,

  normalizeParentId,

  normalizeDescription,

  validateCategoryName,

  validateParentIdFormat,

  findCategoryById,

  getParentCategory,

  calculateLevelFromParent,

  validateParentForCreate,

  checkDuplicateCategory,

  checkCreatorOwnership,

  checkCategoryUnlocked,

  checkCategoryActive,

  hasChildren,

  hasActiveChildren,


  /*
  -------------------------------------------------------
  CRUD
  -------------------------------------------------------
  */

  createCategory,

  getCategory,

  getCategories,

  getChildren,

  getRootCategories,

  getCategoryHierarchy,

  getAncestors,

  getCategoryPath,

  getCategoryWithPath,

  updateCategory,

  deleteCategory,


  /*
  -------------------------------------------------------
  PRODUCT INTEGRATION
  -------------------------------------------------------
  */

  validateCategoryForProduct,

  lockCategory,

  lockCategoryHierarchy,
};