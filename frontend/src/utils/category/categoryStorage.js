/* =========================================================
   SJR CROWNIA
   CATEGORY STORAGE
   LocalStorage utilities for Category Management
========================================================= */

const CATEGORY_STORAGE_KEY = "sjr_crownia_categories";

/* =========================================================
   INTERNAL PARSER
========================================================= */

const parseStoredCategories = (value) => {
  try {
    if (!value) {
      return null;
    }

    const parsed = JSON.parse(value);

    return Array.isArray(parsed) ? parsed : null;
  } catch (error) {
    console.error(
      "Category storage parse error:",
      error
    );

    return null;
  }
};

/* =========================================================
   GET STORED CATEGORIES
========================================================= */

export const getStoredCategories = () => {
  try {
    const stored = localStorage.getItem(
      CATEGORY_STORAGE_KEY
    );

    const categories = parseStoredCategories(stored);

    return categories || [];
  } catch (error) {
    console.error(
      "Failed to get stored categories:",
      error
    );

    return [];
  }
};

/* =========================================================
   SAVE STORED CATEGORIES
========================================================= */

export const saveStoredCategories = (categories) => {
  try {
    if (!Array.isArray(categories)) {
      console.warn(
        "saveStoredCategories expected an array."
      );

      return false;
    }

    localStorage.setItem(
      CATEGORY_STORAGE_KEY,
      JSON.stringify(categories)
    );

    return true;
  } catch (error) {
    console.error(
      "Failed to save categories:",
      error
    );

    return false;
  }
};

/* =========================================================
   ADD CATEGORY
========================================================= */

export const addStoredCategory = (category) => {
  const categories = getStoredCategories();

  categories.push(category);

  return saveStoredCategories(categories);
};

/* =========================================================
   UPDATE CATEGORY
========================================================= */

export const updateStoredCategory = (
  categoryId,
  updatedCategory
) => {
  const categories = getStoredCategories();

  const index = categories.findIndex(
    (category) =>
      category.id === categoryId
  );

  if (index === -1) {
    return false;
  }

  categories[index] = {
    ...categories[index],
    ...updatedCategory,
  };

  return saveStoredCategories(categories);
};

/* =========================================================
   DELETE CATEGORY
========================================================= */

export const deleteStoredCategory = (
  categoryId
) => {
  const categories = getStoredCategories();

  const filteredCategories =
    categories.filter(
      (category) =>
        category.id !== categoryId
    );

  return saveStoredCategories(
    filteredCategories
  );
};

/* =========================================================
   CLEAR ALL CATEGORIES
========================================================= */

export const clearStoredCategories = () => {
  try {
    localStorage.removeItem(
      CATEGORY_STORAGE_KEY
    );

    return true;
  } catch (error) {
    console.error(
      "Failed to clear categories:",
      error
    );

    return false;
  }
};

/* =========================================================
   RESET CATEGORIES
========================================================= */

export const resetStoredCategories = (
  defaultCategories = []
) => {
  return saveStoredCategories(
    defaultCategories
  );
};

/* =========================================================
   CHECK STORAGE
========================================================= */

export const hasStoredCategories = () => {
  const categories =
    getStoredCategories();

  return categories.length > 0;
};

/* =========================================================
   GET CATEGORY BY ID
========================================================= */

export const getStoredCategoryById = (
  categoryId
) => {
  const categories =
    getStoredCategories();

  return (
    categories.find(
      (category) =>
        category.id === categoryId
    ) || null
  );
};

/* =========================================================
   STORAGE KEY
========================================================= */

export const CATEGORY_STORAGE_KEY_NAME =
  CATEGORY_STORAGE_KEY;