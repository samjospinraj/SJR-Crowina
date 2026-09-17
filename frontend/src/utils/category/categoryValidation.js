/* =========================================================
   SJR CROWNIA
   CATEGORY VALIDATION
========================================================= */

/* =========================================================
   CONSTANTS
========================================================= */

export const CATEGORY_VALIDATION_LIMITS = {
  nameMinLength: 2,
  nameMaxLength: 80,

  descriptionMinLength: 5,
  descriptionMaxLength: 500,
};

/* =========================================================
   NORMALIZE
========================================================= */

const normalizeValue = (value = "") => {
  return String(value)
    .trim()
    .replace(/\s+/g, " ");
};

/* =========================================================
   VALIDATE NAME
========================================================= */

export const validateCategoryName = (
  name
) => {
  const value = normalizeValue(name);

  if (!value) {
    return {
      valid: false,
      message:
        "Category name is required.",
    };
  }

  if (
    value.length <
    CATEGORY_VALIDATION_LIMITS.nameMinLength
  ) {
    return {
      valid: false,
      message:
        "Name must contain at least 2 characters.",
    };
  }

  if (
    value.length >
    CATEGORY_VALIDATION_LIMITS.nameMaxLength
  ) {
    return {
      valid: false,
      message:
        "Name cannot exceed 80 characters.",
    };
  }

  return {
    valid: true,
    message: "",
    value,
  };
};

/* =========================================================
   VALIDATE DESCRIPTION
========================================================= */

export const validateCategoryDescription = (
  description,
  required = false
) => {
  const value =
    normalizeValue(description);

  if (!value && !required) {
    return {
      valid: true,
      message: "",
      value: "",
    };
  }

  if (!value && required) {
    return {
      valid: false,
      message:
        "Description is required.",
    };
  }

  if (
    value.length <
    CATEGORY_VALIDATION_LIMITS.descriptionMinLength
  ) {
    return {
      valid: false,
      message:
        "Description must contain at least 5 characters.",
    };
  }

  if (
    value.length >
    CATEGORY_VALIDATION_LIMITS.descriptionMaxLength
  ) {
    return {
      valid: false,
      message:
        "Description cannot exceed 500 characters.",
    };
  }

  return {
    valid: true,
    message: "",
    value,
  };
};

/* =========================================================
   VALIDATE IMAGE
========================================================= */

export const validateCategoryImage = (
  image
) => {
  if (!image) {
    return {
      valid: true,
      message: "",
    };
  }

  if (typeof image !== "string") {
    return {
      valid: false,
      message:
        "Invalid image format.",
    };
  }

  return {
    valid: true,
    message: "",
  };
};

/* =========================================================
   DUPLICATE NAME CHECK
========================================================= */

export const isDuplicateCategoryName = (
  categories = [],
  name,
  excludeId = null
) => {
  const normalizedName =
    normalizeValue(name).toLowerCase();

  return categories.some(
    (category) => {
      if (
        excludeId &&
        category.id === excludeId
      ) {
        return false;
      }

      return (
        normalizeValue(
          category.name
        ).toLowerCase() ===
        normalizedName
      );
    }
  );
};

/* =========================================================
   DUPLICATE SUBCATEGORY CHECK
========================================================= */

export const isDuplicateSubcategoryName = (
  subcategories = [],
  name,
  excludeId = null
) => {
  const normalizedName =
    normalizeValue(name).toLowerCase();

  return subcategories.some(
    (subcategory) => {
      if (
        excludeId &&
        subcategory.id === excludeId
      ) {
        return false;
      }

      return (
        normalizeValue(
          subcategory.name
        ).toLowerCase() ===
        normalizedName
      );
    }
  );
};

/* =========================================================
   DUPLICATE SUB-SUBCATEGORY CHECK
========================================================= */

export const isDuplicateSubSubcategoryName = (
  subSubcategories = [],
  name,
  excludeId = null
) => {
  const normalizedName =
    normalizeValue(name).toLowerCase();

  return subSubcategories.some(
    (item) => {
      if (
        excludeId &&
        item.id === excludeId
      ) {
        return false;
      }

      return (
        normalizeValue(
          item.name
        ).toLowerCase() ===
        normalizedName
      );
    }
  );
};

/* =========================================================
   VALIDATE CATEGORY
========================================================= */

export const validateCategory = (
  data = {},
  existingCategories = [],
  excludeId = null
) => {
  const errors = {};

  const nameResult =
    validateCategoryName(data.name);

  if (!nameResult.valid) {
    errors.name = nameResult.message;
  }

  const descriptionResult =
    validateCategoryDescription(
      data.description
    );

  if (!descriptionResult.valid) {
    errors.description =
      descriptionResult.message;
  }

  const imageResult =
    validateCategoryImage(data.image);

  if (!imageResult.valid) {
    errors.image =
      imageResult.message;
  }

  if (
    nameResult.valid &&
    isDuplicateCategoryName(
      existingCategories,
      data.name,
      excludeId
    )
  ) {
    errors.name =
      "This category already exists.";
  }

  return {
    valid:
      Object.keys(errors).length === 0,

    errors,

    data: {
      ...data,
      name:
        nameResult.value ||
        normalizeValue(data.name),
      description:
        descriptionResult.value || "",
    },
  };
};

/* =========================================================
   VALIDATE SUBCATEGORY
========================================================= */

export const validateSubcategory = (
  data = {},
  existingSubcategories = [],
  excludeId = null
) => {
  const errors = {};

  const nameResult =
    validateCategoryName(data.name);

  if (!nameResult.valid) {
    errors.name = nameResult.message;
  }

  const descriptionResult =
    validateCategoryDescription(
      data.description
    );

  if (!descriptionResult.valid) {
    errors.description =
      descriptionResult.message;
  }

  const imageResult =
    validateCategoryImage(data.image);

  if (!imageResult.valid) {
    errors.image =
      imageResult.message;
  }

  if (
    nameResult.valid &&
    isDuplicateSubcategoryName(
      existingSubcategories,
      data.name,
      excludeId
    )
  ) {
    errors.name =
      "This subcategory already exists.";
  }

  return {
    valid:
      Object.keys(errors).length === 0,

    errors,

    data: {
      ...data,
      name:
        nameResult.value ||
        normalizeValue(data.name),
      description:
        descriptionResult.value || "",
    },
  };
};

/* =========================================================
   VALIDATE SUB-SUBCATEGORY
========================================================= */

export const validateSubSubcategory = (
  data = {},
  existingSubSubcategories = [],
  excludeId = null
) => {
  const errors = {};

  const nameResult =
    validateCategoryName(data.name);

  if (!nameResult.valid) {
    errors.name = nameResult.message;
  }

  const descriptionResult =
    validateCategoryDescription(
      data.description
    );

  if (!descriptionResult.valid) {
    errors.description =
      descriptionResult.message;
  }

  const imageResult =
    validateCategoryImage(data.image);

  if (!imageResult.valid) {
    errors.image =
      imageResult.message;
  }

  if (
    nameResult.valid &&
    isDuplicateSubSubcategoryName(
      existingSubSubcategories,
      data.name,
      excludeId
    )
  ) {
    errors.name =
      "This sub-subcategory already exists.";
  }

  return {
    valid:
      Object.keys(errors).length === 0,

    errors,

    data: {
      ...data,
      name:
        nameResult.value ||
        normalizeValue(data.name),
      description:
        descriptionResult.value || "",
    },
  };
};

/* =========================================================
   VALIDATE COMPLETE HIERARCHY
========================================================= */

export const validateCategoryHierarchy = ({
  category,
  subcategory,
  subSubcategory,
}) => {
  const errors = {};

  if (!category) {
    errors.category =
      "Please select a category.";
  }

  if (!subcategory) {
    errors.subcategory =
      "Please select a subcategory.";
  }

  if (!subSubcategory) {
    errors.subSubcategory =
      "Please select a sub-subcategory.";
  }

  return {
    valid:
      Object.keys(errors).length === 0,

    errors,
  };
};

/* =========================================================
   EXPORT DEFAULT
========================================================= */

export default {
  CATEGORY_VALIDATION_LIMITS,

  validateCategoryName,
  validateCategoryDescription,
  validateCategoryImage,

  isDuplicateCategoryName,
  isDuplicateSubcategoryName,
  isDuplicateSubSubcategoryName,

  validateCategory,
  validateSubcategory,
  validateSubSubcategory,

  validateCategoryHierarchy,
};