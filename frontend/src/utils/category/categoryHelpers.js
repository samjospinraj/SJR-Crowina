/* =========================================================
   CATEGORY HELPERS
   SJR CROWNIA
========================================================= */

/* =========================================================
   NORMALIZE TEXT
========================================================= */

export const normalizeText = (value = "") => {
  return String(value)
    .trim()
    .replace(/\s+/g, " ");
};

/* =========================================================
   SLUGIFY
========================================================= */

export const slugify = (value = "") => {
  return normalizeText(value)
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
};

/* =========================================================
   GENERATE CATEGORY ID
========================================================= */

export const generateCategoryId = (name = "") => {
  const slug = slugify(name);

  return `category-${slug || Date.now()}`;
};

/* =========================================================
   GENERATE SUBCATEGORY ID
========================================================= */

export const generateSubcategoryId = (
  categoryId = "",
  name = ""
) => {
  const categoryPart =
    slugify(categoryId).replace(/^category-/, "");

  const namePart = slugify(name);

  return `subcategory-${categoryPart}-${namePart || Date.now()}`;
};

/* =========================================================
   GENERATE SUB-SUBCATEGORY ID
========================================================= */

export const generateSubSubcategoryId = (
  categoryId = "",
  subcategoryId = "",
  name = ""
) => {
  const categoryPart =
    slugify(categoryId).replace(/^category-/, "");

  const subcategoryPart =
    slugify(subcategoryId)
      .replace(/^subcategory-/, "")
      .replace(`${categoryPart}-`, "");

  const namePart = slugify(name);

  return `subsubcategory-${categoryPart}-${subcategoryPart}-${namePart || Date.now()}`;
};

/* =========================================================
   ALTERNATIVE ID HELPERS
   Useful when parent objects are passed instead of IDs
========================================================= */

export const createCategoryId = generateCategoryId;

export const createSubcategoryId = (
  category,
  name = ""
) => {
  const categoryId =
    typeof category === "object"
      ? category?.id || category?.slug || category?.name
      : category;

  return generateSubcategoryId(categoryId, name);
};

export const createSubSubcategoryId = (
  category,
  subcategory,
  name = ""
) => {
  const categoryId =
    typeof category === "object"
      ? category?.id || category?.slug || category?.name
      : category;

  const subcategoryId =
    typeof subcategory === "object"
      ? subcategory?.id ||
        subcategory?.slug ||
        subcategory?.name
      : subcategory;

  return generateSubSubcategoryId(
    categoryId,
    subcategoryId,
    name
  );
};

/* =========================================================
   FIND CATEGORY
========================================================= */

export const findCategoryById = (
  categories = [],
  categoryId
) => {
  return categories.find(
    (category) =>
      category?.id === categoryId
  );
};

/* =========================================================
   FIND SUBCATEGORY
========================================================= */

export const findSubcategoryById = (
  categories = [],
  categoryId,
  subcategoryId
) => {
  const category = findCategoryById(
    categories,
    categoryId
  );

  if (!category) {
    return null;
  }

  return (
    category.subcategories?.find(
      (subcategory) =>
        subcategory?.id === subcategoryId
    ) || null
  );
};

/* =========================================================
   FIND SUB-SUBCATEGORY
========================================================= */

export const findSubSubcategoryById = (
  categories = [],
  categoryId,
  subcategoryId,
  subSubcategoryId
) => {
  const subcategory =
    findSubcategoryById(
      categories,
      categoryId,
      subcategoryId
    );

  if (!subcategory) {
    return null;
  }

  return (
    subcategory.subSubcategories?.find(
      (item) =>
        item?.id === subSubcategoryId
    ) || null
  );
};

/* =========================================================
   FIND CATEGORY BY NAME
========================================================= */

export const findCategoryByName = (
  categories = [],
  name = ""
) => {
  const target = normalizeText(name).toLowerCase();

  return (
    categories.find(
      (category) =>
        normalizeText(category?.name).toLowerCase() ===
        target
    ) || null
  );
};

/* =========================================================
   FIND SUBCATEGORY BY NAME
========================================================= */

export const findSubcategoryByName = (
  category,
  name = ""
) => {
  if (!category) {
    return null;
  }

  const target = normalizeText(name).toLowerCase();

  return (
    category.subcategories?.find(
      (subcategory) =>
        normalizeText(
          subcategory?.name
        ).toLowerCase() === target
    ) || null
  );
};

/* =========================================================
   FIND SUB-SUBCATEGORY BY NAME
========================================================= */

export const findSubSubcategoryByName = (
  subcategory,
  name = ""
) => {
  if (!subcategory) {
    return null;
  }

  const target = normalizeText(name).toLowerCase();

  return (
    subcategory.subSubcategories?.find(
      (item) =>
        normalizeText(item?.name).toLowerCase() ===
        target
    ) || null
  );
};

/* =========================================================
   GET SUBCATEGORIES
========================================================= */

export const getSubcategories = (
  categories = [],
  categoryId
) => {
  const category = findCategoryById(
    categories,
    categoryId
  );

  return category?.subcategories || [];
};

/* =========================================================
   GET SUB-SUBCATEGORIES
========================================================= */

export const getSubSubcategories = (
  categories = [],
  categoryId,
  subcategoryId
) => {
  const subcategory =
    findSubcategoryById(
      categories,
      categoryId,
      subcategoryId
    );

  return subcategory?.subSubcategories || [];
};

/* =========================================================
   GET CATEGORY HIERARCHY
========================================================= */

export const getCategoryHierarchy = (
  categories = [],
  categoryId,
  subcategoryId,
  subSubcategoryId
) => {
  const category = findCategoryById(
    categories,
    categoryId
  );

  const subcategory =
    category && subcategoryId
      ? category.subcategories?.find(
          (item) =>
            item.id === subcategoryId
        )
      : null;

  const subSubcategory =
    subcategory && subSubcategoryId
      ? subcategory.subSubcategories?.find(
          (item) =>
            item.id === subSubcategoryId
        )
      : null;

  return {
    category,
    subcategory,
    subSubcategory,
  };
};

/* =========================================================
   CREATE HIERARCHY OBJECT
========================================================= */

export const createCategoryHierarchy = ({
  category = null,
  subcategory = null,
  subSubcategory = null,
} = {}) => {
  return {
    category,
    subcategory,
    subSubcategory,
    categoryId: category?.id || null,
    subcategoryId: subcategory?.id || null,
    subSubcategoryId:
      subSubcategory?.id || null,
  };
};

/* =========================================================
   HIERARCHY LABEL
========================================================= */

export const getHierarchyLabel = ({
  category = null,
  subcategory = null,
  subSubcategory = null,
} = {}) => {
  return [
    category?.name,
    subcategory?.name,
    subSubcategory?.name,
  ]
    .filter(Boolean)
    .join(" → ");
};

/* =========================================================
   HIERARCHY ARRAY
========================================================= */

export const getHierarchyArray = ({
  category = null,
  subcategory = null,
  subSubcategory = null,
} = {}) => {
  return [
    category,
    subcategory,
    subSubcategory,
  ].filter(Boolean);
};

/* =========================================================
   CHECK DUPLICATE CATEGORY
========================================================= */

export const categoryExists = (
  categories = [],
  name = "",
  excludeId = null
) => {
  const target = normalizeText(name).toLowerCase();

  return categories.some(
    (category) =>
      category?.id !== excludeId &&
      normalizeText(category?.name).toLowerCase() ===
        target
  );
};

/* =========================================================
   CHECK DUPLICATE SUBCATEGORY
========================================================= */

export const subcategoryExists = (
  category,
  name = "",
  excludeId = null
) => {
  if (!category) {
    return false;
  }

  const target = normalizeText(name).toLowerCase();

  return (
    category.subcategories?.some(
      (subcategory) =>
        subcategory?.id !== excludeId &&
        normalizeText(
          subcategory?.name
        ).toLowerCase() === target
    ) || false
  );
};

/* =========================================================
   CHECK DUPLICATE SUB-SUBCATEGORY
========================================================= */

export const subSubcategoryExists = (
  subcategory,
  name = "",
  excludeId = null
) => {
  if (!subcategory) {
    return false;
  }

  const target = normalizeText(name).toLowerCase();

  return (
    subcategory.subSubcategories?.some(
      (item) =>
        item?.id !== excludeId &&
        normalizeText(
          item?.name
        ).toLowerCase() === target
    ) || false
  );
};

/* =========================================================
   COUNT SUBCATEGORIES
========================================================= */

export const countSubcategories = (
  category
) => {
  return category?.subcategories?.length || 0;
};

/* =========================================================
   COUNT SUB-SUBCATEGORIES
========================================================= */

export const countSubSubcategories = (
  subcategory
) => {
  return (
    subcategory?.subSubcategories?.length || 0
  );
};

/* =========================================================
   COUNT ALL CATEGORY LEVELS
========================================================= */

export const getCategoryCounts = (
  categories = []
) => {
  let subcategoryCount = 0;
  let subSubcategoryCount = 0;

  categories.forEach((category) => {
    const subcategories =
      category?.subcategories || [];

    subcategoryCount +=
      subcategories.length;

    subcategories.forEach(
      (subcategory) => {
        subSubcategoryCount +=
          (
            subcategory?.subSubcategories ||
            []
          ).length;
      }
    );
  });

  return {
    categories: categories.length,
    subcategories: subcategoryCount,
    subSubcategories:
      subSubcategoryCount,
    total:
      categories.length +
      subcategoryCount +
      subSubcategoryCount,
  };
};

/* =========================================================
   SEARCH CATEGORIES
========================================================= */

export const searchCategories = (
  categories = [],
  searchTerm = ""
) => {
  const term = normalizeText(
    searchTerm
  ).toLowerCase();

  if (!term) {
    return categories;
  }

  return categories.filter(
    (category) => {
      const categoryMatch =
        normalizeText(
          category?.name
        )
          .toLowerCase()
          .includes(term);

      const descriptionMatch =
        normalizeText(
          category?.description
        )
          .toLowerCase()
          .includes(term);

      const subcategoryMatch =
        category?.subcategories?.some(
          (subcategory) =>
            normalizeText(
              subcategory?.name
            )
              .toLowerCase()
              .includes(term)
        );

      return (
        categoryMatch ||
        descriptionMatch ||
        subcategoryMatch
      );
    }
  );
};

/* =========================================================
   CREATE EMPTY CATEGORY
========================================================= */

export const createEmptyCategory = (
  name = ""
) => {
  return {
    id: generateCategoryId(name),
    name: normalizeText(name),
    description: "",
    image: "",
    subcategories: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
};

/* =========================================================
   CREATE EMPTY SUBCATEGORY
========================================================= */

export const createEmptySubcategory = (
  categoryId,
  name = ""
) => {
  return {
    id: generateSubcategoryId(
      categoryId,
      name
    ),
    name: normalizeText(name),
    description: "",
    image: "",
    subSubcategories: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
};

/* =========================================================
   CREATE EMPTY SUB-SUBCATEGORY
========================================================= */

export const createEmptySubSubcategory = (
  categoryId,
  subcategoryId,
  name = ""
) => {
  return {
    id: generateSubSubcategoryId(
      categoryId,
      subcategoryId,
      name
    ),
    name: normalizeText(name),
    description: "",
    image: "",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
};

/* =========================================================
   CLONE CATEGORY DATA
========================================================= */

export const cloneCategoryData = (
  categories = []
) => {
  try {
    return JSON.parse(
      JSON.stringify(categories)
    );
  } catch {
    return [];
  }
};

/* =========================================================
   FORMAT DATE
========================================================= */

export const formatCategoryDate = (
  date
) => {
  if (!date) {
    return "";
  }

  const parsedDate = new Date(date);

  if (
    Number.isNaN(parsedDate.getTime())
  ) {
    return "";
  }

  return parsedDate.toLocaleDateString(
    "en-IN",
    {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }
  );
};

/* =========================================================
   EXPORT DEFAULT
   Optional compatibility export
========================================================= */

const categoryHelpers = {
  normalizeText,
  slugify,

  generateCategoryId,
  generateSubcategoryId,
  generateSubSubcategoryId,

  createCategoryId,
  createSubcategoryId,
  createSubSubcategoryId,

  findCategoryById,
  findSubcategoryById,
  findSubSubcategoryById,

  findCategoryByName,
  findSubcategoryByName,
  findSubSubcategoryByName,

  getSubcategories,
  getSubSubcategories,

  getCategoryHierarchy,
  createCategoryHierarchy,
  getHierarchyLabel,
  getHierarchyArray,

  categoryExists,
  subcategoryExists,
  subSubcategoryExists,

  countSubcategories,
  countSubSubcategories,
  getCategoryCounts,

  searchCategories,

  createEmptyCategory,
  createEmptySubcategory,
  createEmptySubSubcategory,

  cloneCategoryData,
  formatCategoryDate,
};

export default categoryHelpers;