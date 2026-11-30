"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER CATEGORY CONTEXT

   FILE:
   src/contexts/seller/CategoryContext.jsx

   ⚠️  ARCHITECTURAL NOTE
   ---------------------------------------------------------
   The app also ships a Redux category system
   (`src/redux/seller/categorySlice.js` +
   `src/api/seller/categoryApi.js`). If both are mounted,
   they hold independent category state and diverge: a
   category created through this context does not reach the
   backend, and one created through Redux is invisible to
   this context. Mount ONLY one of the two, or bridge them
   explicitly. This file is bug-fixed on the assumption that
   it is still in use somewhere; if it is not, delete it.
========================================================= */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  getStoredCategories,
  saveStoredCategories,
} from "../../utils/category/categoryStorage.js";

import {
  defaultCategories,
} from "../../dashboards/seller/data/categories/defaultCategories.js";

import {
  generateCategoryId,
  generateSubcategoryId,
  generateSubSubcategoryId,
} from "../../utils/category/categoryHelpers";

import {
  validateCategory,
  validateSubcategory,
  validateSubSubcategory,
} from "../../utils/category/categoryValidation.js";

/* =========================================================
   CONTEXT
========================================================= */

const CategoryContext = createContext(null);

/* =========================================================
   CONSTANTS
========================================================= */

const ROLE_ADMIN = "admin";
const ROLE_SUPER_ADMIN = "super_admin";

/* =========================================================
   HELPERS
========================================================= */

const getNow = () => new Date().toISOString();

const isProd = (() => {
  try {
    if (
      typeof process !== "undefined" &&
      process.env &&
      typeof process.env.NODE_ENV === "string"
    ) {
      return process.env.NODE_ENV === "production";
    }
  } catch {
    /* ignore */
  }
  return false;
})();

const isAdminRole = (role) =>
  role === ROLE_ADMIN || role === ROLE_SUPER_ADMIN;

/* =========================================================
   NORMALIZERS
========================================================= */

const normalizeSubSubcategory = (item) => ({
  ...item,
  isLocked: item?.isLocked === true,
  createdBy: item?.createdBy || item?.sellerId || null,
  createdByRole: item?.createdByRole || "seller",
  productUsageCount: Number(item?.productUsageCount) || 0,
  lockedAt: item?.lockedAt || null,
  lastUsedProductId: item?.lastUsedProductId || null,
  createdAt: item?.createdAt || getNow(),
  updatedAt: item?.updatedAt || getNow(),
});

const normalizeSubcategory = (item) => ({
  ...item,
  isLocked: item?.isLocked === true,
  createdBy: item?.createdBy || item?.sellerId || null,
  createdByRole: item?.createdByRole || "seller",
  productUsageCount: Number(item?.productUsageCount) || 0,
  lockedAt: item?.lockedAt || null,
  lastUsedProductId: item?.lastUsedProductId || null,
  createdAt: item?.createdAt || getNow(),
  updatedAt: item?.updatedAt || getNow(),
  subSubcategories: Array.isArray(item?.subSubcategories)
    ? item.subSubcategories.map(normalizeSubSubcategory)
    : [],
});

const normalizeCategory = (category) => ({
  ...category,
  isLocked: category?.isLocked === true,
  createdBy: category?.createdBy || category?.sellerId || null,
  createdByRole: category?.createdByRole || "seller",
  productUsageCount: Number(category?.productUsageCount) || 0,
  lockedAt: category?.lockedAt || null,
  lastUsedProductId: category?.lastUsedProductId || null,
  createdAt: category?.createdAt || getNow(),
  updatedAt: category?.updatedAt || getNow(),
  subcategories: Array.isArray(category?.subcategories)
    ? category.subcategories.map(normalizeSubcategory)
    : [],
});

/* =========================================================
   PROVIDER
========================================================= */

export const CategoryProvider = ({ children }) => {
  /* =====================================================
     CATEGORY DATA
     -----------------------------------------------------
     🔴 FIX: respect an explicitly-empty stored array;
     seed defaults only when NOTHING is stored at all.
  ===================================================== */

  const [categories, setCategories] = useState(() => {
    try {
      const stored = getStoredCategories();

      if (Array.isArray(stored)) {
        return stored.map(normalizeCategory);
      }

      return Array.isArray(defaultCategories)
        ? defaultCategories.map(normalizeCategory)
        : [];
    } catch (error) {
      if (!isProd) {
        // eslint-disable-next-line no-console
        console.error("Failed to load categories:", error);
      }
      return Array.isArray(defaultCategories)
        ? defaultCategories.map(normalizeCategory)
        : [];
    }
  });

  /* =====================================================
     SELECTED HIERARCHY
  ===================================================== */

  const [selectedCategoryId, setSelectedCategoryId] = useState("");
  const [selectedSubcategoryId, setSelectedSubcategoryId] = useState("");
  const [selectedSubSubcategoryId, setSelectedSubSubcategoryId] = useState("");

  /* =====================================================
     SEARCH
  ===================================================== */

  const [categorySearch, setCategorySearch] = useState("");
  const [subcategorySearch, setSubcategorySearch] = useState("");
  const [subSubcategorySearch, setSubSubcategorySearch] = useState("");

  /* =====================================================
     PERSIST
  ===================================================== */

  useEffect(() => {
    try {
      saveStoredCategories(categories);
    } catch (error) {
      if (!isProd) {
        // eslint-disable-next-line no-console
        console.error("Failed to save categories:", error);
      }
    }
  }, [categories]);

  /* =====================================================
     SELECTED CATEGORY / SUBCATEGORY / SUB-SUBCATEGORY
  ===================================================== */

  const selectedCategory = useMemo(
    () =>
      categories.find((c) => c.id === selectedCategoryId) || null,
    [categories, selectedCategoryId]
  );

  const subcategories = useMemo(() => {
    if (!selectedCategory) return [];
    return Array.isArray(selectedCategory.subcategories)
      ? selectedCategory.subcategories
      : [];
  }, [selectedCategory]);

  const selectedSubcategory = useMemo(
    () =>
      subcategories.find((s) => s.id === selectedSubcategoryId) || null,
    [subcategories, selectedSubcategoryId]
  );

  const subSubcategories = useMemo(() => {
    if (!selectedSubcategory) return [];
    return Array.isArray(selectedSubcategory.subSubcategories)
      ? selectedSubcategory.subSubcategories
      : [];
  }, [selectedSubcategory]);

  const selectedSubSubcategory = useMemo(
    () =>
      subSubcategories.find((s) => s.id === selectedSubSubcategoryId) ||
      null,
    [subSubcategories, selectedSubSubcategoryId]
  );

  /* =====================================================
     FILTERED
  ===================================================== */

  const filteredCategories = useMemo(() => {
    const search = categorySearch.trim().toLowerCase();
    if (!search) return categories;
    return categories.filter(
      (c) =>
        c.name?.toLowerCase().includes(search) ||
        c.description?.toLowerCase().includes(search)
    );
  }, [categories, categorySearch]);

  const filteredSubcategories = useMemo(() => {
    const search = subcategorySearch.trim().toLowerCase();
    if (!search) return subcategories;
    return subcategories.filter(
      (s) =>
        s.name?.toLowerCase().includes(search) ||
        s.description?.toLowerCase().includes(search)
    );
  }, [subcategories, subcategorySearch]);

  const filteredSubSubcategories = useMemo(() => {
    const search = subSubcategorySearch.trim().toLowerCase();
    if (!search) return subSubcategories;
    return subSubcategories.filter(
      (s) =>
        s.name?.toLowerCase().includes(search) ||
        s.description?.toLowerCase().includes(search)
    );
  }, [subSubcategories, subSubcategorySearch]);

  /* =====================================================
     SELECTORS
  ===================================================== */

  const selectCategory = useCallback((categoryId) => {
    setSelectedCategoryId(categoryId || "");
    setSelectedSubcategoryId("");
    setSelectedSubSubcategoryId("");
    setSubcategorySearch("");
    setSubSubcategorySearch("");
  }, []);

  const selectSubcategory = useCallback((subcategoryId) => {
    setSelectedSubcategoryId(subcategoryId || "");
    setSelectedSubSubcategoryId("");
    setSubSubcategorySearch("");
  }, []);

  const selectSubSubcategory = useCallback((subSubcategoryId) => {
    setSelectedSubSubcategoryId(subSubcategoryId || "");
  }, []);

  /* =====================================================
     PERMISSIONS
     -----------------------------------------------------
     Two distinct questions:
       - Can this item itself be edited/deleted?
         → canModifyItem(item) — must own AND be unlocked,
           or be admin.
       - Can this item be extended (a child added under it)?
         → an item can be extended if it's unlocked, even by
           a seller who does not own it (shared roots).
  ===================================================== */

  const canModifyItem = useCallback((item, actor = {}) => {
    if (!item) return false;

    const role = actor?.role?.toLowerCase?.().trim?.() || "";
    const actorId = actor?.id || actor?.sellerId || actor?.userId || null;

    if (isAdminRole(role)) return true;
    if (item.isLocked === true) return false;

    return Boolean(
      role === "seller" &&
        actorId &&
        item.createdBy === actorId
    );
  }, []);

  const canExtendItem = useCallback((item, actor = {}) => {
    if (!item) return false;
    const role = actor?.role?.toLowerCase?.().trim?.() || "";
    if (isAdminRole(role)) return true;
    return item.isLocked !== true;
  }, []);

  const getItemPermission = useCallback((item, actor = {}) => {
    if (!item) {
      return {
        canEdit: false,
        canDelete: false,
        isLocked: false,
        isCreator: false,
        isAdmin: false,
      };
    }

    const role = actor?.role?.toLowerCase?.().trim?.() || "";
    const actorId = actor?.id || actor?.sellerId || actor?.userId || null;

    const isAdmin = isAdminRole(role);
    const isCreator = Boolean(actorId && item.createdBy === actorId);
    const isLocked = item.isLocked === true;
    const allowed =
      isAdmin || (!isLocked && role === "seller" && isCreator);

    return {
      canEdit: allowed,
      canDelete: allowed,
      isLocked,
      isCreator,
      isAdmin,
    };
  }, []);

  /* =====================================================
     ADD CATEGORY
  ===================================================== */

  const addCategory = useCallback(
    (categoryData, actor = {}) => {
      const actorId = actor?.id || actor?.sellerId || actor?.userId || null;
      const actorRole = actor?.role || "seller";

      if (!isAdminRole(actorRole) && !actorId) {
        return {
          success: false,
          message:
            "Authenticated seller identity is required to create a category.",
        };
      }

      const data = {
        name: categoryData?.name?.trim() || "",
        description: categoryData?.description?.trim() || "",
        image: categoryData?.image || "",
      };

      const validation = validateCategory(data);
      if (validation && validation.isValid === false) {
        return {
          success: false,
          message: validation.message || "Invalid category.",
        };
      }

      const duplicate = categories.some(
        (c) =>
          c.name?.trim().toLowerCase() === data.name.toLowerCase()
      );
      if (duplicate) {
        return { success: false, message: "Category already exists." };
      }

      const now = getNow();
      const newCategory = {
        id: generateCategoryId(),
        name: data.name,
        description: data.description,
        image: data.image,
        isLocked: false,
        createdBy: actorId,
        createdByRole: actorRole,
        productUsageCount: 0,
        lockedAt: null,
        lastUsedProductId: null,
        subcategories: [],
        createdAt: now,
        updatedAt: now,
      };

      setCategories((previous) => [...previous, newCategory]);
      setSelectedCategoryId(newCategory.id);
      setSelectedSubcategoryId("");
      setSelectedSubSubcategoryId("");

      return {
        success: true,
        category: newCategory,
        message: "Category added successfully.",
      };
    },
    [categories]
  );

  /* =====================================================
     ADD SUBCATEGORY
     -----------------------------------------------------
     Identity check moved BEFORE the lock check so that an
     unauthenticated seller gets the correct error message.
  ===================================================== */

  const addSubcategory = useCallback(
    (categoryId, subcategoryData, actor = {}) => {
      const targetCategoryId = categoryId || selectedCategoryId;
      if (!targetCategoryId) {
        return {
          success: false,
          message: "Please select a category first.",
        };
      }

      const category = categories.find((c) => c.id === targetCategoryId);
      if (!category) {
        return { success: false, message: "Category not found." };
      }

      const actorId = actor?.id || actor?.sellerId || actor?.userId || null;
      const actorRole = actor?.role || "seller";

      if (!isAdminRole(actorRole) && !actorId) {
        return {
          success: false,
          message:
            "Authenticated seller identity is required to create a subcategory.",
        };
      }

      if (!canExtendItem(category, actor)) {
        return {
          success: false,
          message:
            "This category is locked because it is being used by a product.",
        };
      }

      const data = {
        name: subcategoryData?.name?.trim() || "",
        description: subcategoryData?.description?.trim() || "",
        image: subcategoryData?.image || "",
      };

      const validation = validateSubcategory(data);
      if (validation && validation.isValid === false) {
        return {
          success: false,
          message: validation.message || "Invalid subcategory.",
        };
      }

      const existing = Array.isArray(category.subcategories)
        ? category.subcategories
        : [];

      const duplicate = existing.some(
        (s) =>
          s.name?.trim().toLowerCase() === data.name.toLowerCase()
      );
      if (duplicate) {
        return { success: false, message: "Subcategory already exists." };
      }

      const now = getNow();
      const newSubcategory = {
        id: generateSubcategoryId(),
        name: data.name,
        description: data.description,
        image: data.image,
        isLocked: false,
        createdBy: actorId,
        createdByRole: actorRole,
        productUsageCount: 0,
        lockedAt: null,
        lastUsedProductId: null,
        subSubcategories: [],
        createdAt: now,
        updatedAt: now,
      };

      setCategories((previous) =>
        previous.map((item) =>
          item.id !== targetCategoryId
            ? item
            : {
                ...item,
                subcategories: [
                  ...(Array.isArray(item.subcategories)
                    ? item.subcategories
                    : []),
                  newSubcategory,
                ],
                updatedAt: now,
              }
        )
      );

      setSelectedCategoryId(targetCategoryId);
      setSelectedSubcategoryId(newSubcategory.id);
      setSelectedSubSubcategoryId("");

      return {
        success: true,
        subcategory: newSubcategory,
        message: "Subcategory added successfully.",
      };
    },
    [categories, selectedCategoryId, canExtendItem]
  );

  /* =====================================================
     ADD SUB-SUBCATEGORY
  ===================================================== */

  const addSubSubcategory = useCallback(
    (categoryId, subcategoryId, subSubcategoryData, actor = {}) => {
      const targetCategoryId = categoryId || selectedCategoryId;
      const targetSubcategoryId =
        subcategoryId || selectedSubcategoryId;

      if (!targetCategoryId) {
        return {
          success: false,
          message: "Please select a category first.",
        };
      }
      if (!targetSubcategoryId) {
        return {
          success: false,
          message: "Please select a subcategory first.",
        };
      }

      const category = categories.find((c) => c.id === targetCategoryId);
      if (!category) {
        return { success: false, message: "Category not found." };
      }

      const subcategory = (category.subcategories || []).find(
        (s) => s.id === targetSubcategoryId
      );
      if (!subcategory) {
        return { success: false, message: "Subcategory not found." };
      }

      const actorId = actor?.id || actor?.sellerId || actor?.userId || null;
      const actorRole = actor?.role || "seller";

      if (!isAdminRole(actorRole) && !actorId) {
        return {
          success: false,
          message:
            "Authenticated seller identity is required to create a sub-subcategory.",
        };
      }

      /* Defensive ancestor-lock checks — should be redundant
         because lockCategoryHierarchy propagates, but the
         extra checks cost nothing and catch manual drift. */
      if (!canExtendItem(category, actor)) {
        return {
          success: false,
          message:
            "This category is locked because it is being used by a product.",
        };
      }
      if (!canExtendItem(subcategory, actor)) {
        return {
          success: false,
          message:
            "This subcategory is locked because it is being used by a product.",
        };
      }

      const data = {
        name: subSubcategoryData?.name?.trim() || "",
        description: subSubcategoryData?.description?.trim() || "",
        image: subSubcategoryData?.image || "",
      };

      const validation = validateSubSubcategory(data);
      if (validation && validation.isValid === false) {
        return {
          success: false,
          message:
            validation.message || "Invalid sub-subcategory.",
        };
      }

      const existing = Array.isArray(subcategory.subSubcategories)
        ? subcategory.subSubcategories
        : [];

      const duplicate = existing.some(
        (s) =>
          s.name?.trim().toLowerCase() === data.name.toLowerCase()
      );
      if (duplicate) {
        return {
          success: false,
          message: "Sub-subcategory already exists.",
        };
      }

      const now = getNow();
      const newSubSubcategory = {
        id: generateSubSubcategoryId(),
        name: data.name,
        description: data.description,
        image: data.image,
        isLocked: false,
        createdBy: actorId,
        createdByRole: actorRole,
        productUsageCount: 0,
        lockedAt: null,
        lastUsedProductId: null,
        createdAt: now,
        updatedAt: now,
      };

      setCategories((previous) =>
        previous.map((categoryItem) => {
          if (categoryItem.id !== targetCategoryId) return categoryItem;
          return {
            ...categoryItem,
            subcategories: (categoryItem.subcategories || []).map(
              (subcategoryItem) => {
                if (subcategoryItem.id !== targetSubcategoryId) {
                  return subcategoryItem;
                }
                return {
                  ...subcategoryItem,
                  subSubcategories: [
                    ...(Array.isArray(
                      subcategoryItem.subSubcategories
                    )
                      ? subcategoryItem.subSubcategories
                      : []),
                    newSubSubcategory,
                  ],
                  updatedAt: now,
                };
              }
            ),
            updatedAt: now,
          };
        })
      );

      setSelectedCategoryId(targetCategoryId);
      setSelectedSubcategoryId(targetSubcategoryId);
      setSelectedSubSubcategoryId(newSubSubcategory.id);

      return {
        success: true,
        subSubcategory: newSubSubcategory,
        message: "Sub-subcategory added successfully.",
      };
    },
    [
      categories,
      selectedCategoryId,
      selectedSubcategoryId,
      canExtendItem,
    ]
  );

  /* =====================================================
     LOCK HIERARCHY
     -----------------------------------------------------
     🔴 FIX: validate target nodes BEFORE setCategories.
  ===================================================== */

  const lockCategoryHierarchy = useCallback(
    (
      categoryId,
      subcategoryId = null,
      subSubcategoryId = null,
      productId = null
    ) => {
      if (!categoryId) {
        return {
          success: false,
          message: "Category ID is required.",
        };
      }

      const category = categories.find((c) => c.id === categoryId);
      if (!category) {
        return { success: false, message: "Category not found." };
      }

      let subcategory = null;
      if (subcategoryId) {
        subcategory = (category.subcategories || []).find(
          (s) => s.id === subcategoryId
        );
        if (!subcategory) {
          return { success: false, message: "Subcategory not found." };
        }
      }

      if (subSubcategoryId) {
        if (!subcategory) {
          return {
            success: false,
            message:
              "A sub-subcategory cannot be locked without its parent subcategory.",
          };
        }
        const subSubcategory = (
          subcategory.subSubcategories || []
        ).find((s) => s.id === subSubcategoryId);
        if (!subSubcategory) {
          return {
            success: false,
            message: "Sub-subcategory not found.",
          };
        }
      }

      const now = getNow();

      setCategories((previous) =>
        previous.map((categoryItem) => {
          if (categoryItem.id !== categoryId) return categoryItem;

          return {
            ...categoryItem,
            isLocked: true,
            productUsageCount:
              (Number(categoryItem.productUsageCount) || 0) + 1,
            lockedAt: categoryItem.lockedAt || now,
            lastUsedProductId:
              productId || categoryItem.lastUsedProductId || null,
            updatedAt: now,
            subcategories: (categoryItem.subcategories || []).map(
              (subcategoryItem) => {
                if (
                  !subcategoryId ||
                  subcategoryItem.id !== subcategoryId
                ) {
                  return subcategoryItem;
                }
                return {
                  ...subcategoryItem,
                  isLocked: true,
                  productUsageCount:
                    (Number(subcategoryItem.productUsageCount) || 0) + 1,
                  lockedAt: subcategoryItem.lockedAt || now,
                  lastUsedProductId:
                    productId ||
                    subcategoryItem.lastUsedProductId ||
                    null,
                  updatedAt: now,
                  subSubcategories: (
                    subcategoryItem.subSubcategories || []
                  ).map((subSubcategoryItem) => {
                    if (
                      !subSubcategoryId ||
                      subSubcategoryItem.id !== subSubcategoryId
                    ) {
                      return subSubcategoryItem;
                    }
                    return {
                      ...subSubcategoryItem,
                      isLocked: true,
                      productUsageCount:
                        (Number(
                          subSubcategoryItem.productUsageCount
                        ) || 0) + 1,
                      lockedAt:
                        subSubcategoryItem.lockedAt || now,
                      lastUsedProductId:
                        productId ||
                        subSubcategoryItem.lastUsedProductId ||
                        null,
                      updatedAt: now,
                    };
                  }),
                };
              }
            ),
          };
        })
      );

      return {
        success: true,
        locked: {
          category: true,
          subcategory: Boolean(subcategoryId),
          subSubcategory: Boolean(subSubcategoryId),
        },
        message:
          "Category hierarchy locked because it is now used by a product.",
      };
    },
    [categories]
  );

  /* =====================================================
     UNLOCK HIERARCHY (ADMIN ONLY)
  ===================================================== */

  const unlockCategoryHierarchy = useCallback(
    (categoryId, subcategoryId = null, subSubcategoryId = null) => {
      if (!categoryId) {
        return {
          success: false,
          message: "Category ID is required.",
        };
      }

      const category = categories.find((c) => c.id === categoryId);
      if (!category) {
        return { success: false, message: "Category not found." };
      }

      if (subcategoryId) {
        const subcategory = (category.subcategories || []).find(
          (s) => s.id === subcategoryId
        );
        if (!subcategory) {
          return {
            success: false,
            message: "Subcategory not found.",
          };
        }

        if (subSubcategoryId) {
          const subSubcategory = (
            subcategory.subSubcategories || []
          ).find((s) => s.id === subSubcategoryId);
          if (!subSubcategory) {
            return {
              success: false,
              message: "Sub-subcategory not found.",
            };
          }
        }
      } else if (subSubcategoryId) {
        return {
          success: false,
          message:
            "A sub-subcategory cannot be unlocked without its parent subcategory.",
        };
      }

      const now = getNow();

      setCategories((previous) =>
        previous.map((categoryItem) => {
          if (categoryItem.id !== categoryId) return categoryItem;

          return {
            ...categoryItem,
            isLocked: false,
            lockedAt: null,
            updatedAt: now,
            subcategories: (categoryItem.subcategories || []).map(
              (subcategoryItem) => {
                if (
                  !subcategoryId ||
                  subcategoryItem.id !== subcategoryId
                ) {
                  return subcategoryItem;
                }
                return {
                  ...subcategoryItem,
                  isLocked: false,
                  lockedAt: null,
                  updatedAt: now,
                  subSubcategories: (
                    subcategoryItem.subSubcategories || []
                  ).map((subSubcategoryItem) => {
                    if (
                      !subSubcategoryId ||
                      subSubcategoryItem.id !== subSubcategoryId
                    ) {
                      return subSubcategoryItem;
                    }
                    return {
                      ...subSubcategoryItem,
                      isLocked: false,
                      lockedAt: null,
                      updatedAt: now,
                    };
                  }),
                };
              }
            ),
          };
        })
      );

      return {
        success: true,
        message: "Hierarchy unlocked by administrative action.",
      };
    },
    [categories]
  );

  /* =====================================================
     UPDATE CATEGORY
  ===================================================== */

  const updateCategory = useCallback(
    (categoryId, updatedData, actor = {}) => {
      if (!categoryId) {
        return {
          success: false,
          message: "Category ID is required.",
        };
      }

      const category = categories.find((c) => c.id === categoryId);
      if (!category) {
        return { success: false, message: "Category not found." };
      }

      if (!canModifyItem(category, actor)) {
        return {
          success: false,
          message: category.isLocked
            ? "Category is locked because it is being used by a product."
            : "You do not have permission to edit this category.",
        };
      }

      const data = {
        name: updatedData?.name?.trim() || "",
        description: updatedData?.description?.trim() || "",
        image: updatedData?.image || "",
      };

      const duplicate = categories.some(
        (c) =>
          c.id !== categoryId &&
          c.name?.trim().toLowerCase() === data.name.toLowerCase()
      );
      if (duplicate) {
        return {
          success: false,
          message: "Another category with this name already exists.",
        };
      }

      const now = getNow();

      setCategories((previous) =>
        previous.map((item) =>
          item.id === categoryId
            ? { ...item, ...data, updatedAt: now }
            : item
        )
      );

      return {
        success: true,
        message: "Category updated successfully.",
      };
    },
    [categories, canModifyItem]
  );

  /* =====================================================
     UPDATE SUBCATEGORY
     -----------------------------------------------------
     🔴 FIX: only the target's ownership/lock is checked.
     The parent category's ownership no longer blocks the
     edit (shared roots).
  ===================================================== */

  const updateSubcategory = useCallback(
    (categoryId, subcategoryId, updatedData, actor = {}) => {
      if (!categoryId || !subcategoryId) {
        return {
          success: false,
          message: "Category and subcategory IDs are required.",
        };
      }

      const category = categories.find((c) => c.id === categoryId);
      if (!category) {
        return { success: false, message: "Category not found." };
      }

      const subcategory = (category.subcategories || []).find(
        (s) => s.id === subcategoryId
      );
      if (!subcategory) {
        return { success: false, message: "Subcategory not found." };
      }

      if (category.isLocked && !canModifyItem(category, actor)) {
        return {
          success: false,
          message:
            "Parent category is locked because it is being used by a product.",
        };
      }

      if (!canModifyItem(subcategory, actor)) {
        return {
          success: false,
          message: subcategory.isLocked
            ? "Subcategory is locked because it is being used by a product."
            : "You do not have permission to edit this subcategory.",
        };
      }

      const data = {
        name: updatedData?.name?.trim() || "",
        description: updatedData?.description?.trim() || "",
        image: updatedData?.image || "",
      };

      const duplicate = (category.subcategories || []).some(
        (s) =>
          s.id !== subcategoryId &&
          s.name?.trim().toLowerCase() === data.name.toLowerCase()
      );
      if (duplicate) {
        return {
          success: false,
          message:
            "Another subcategory with this name already exists.",
        };
      }

      const now = getNow();

      setCategories((previous) =>
        previous.map((categoryItem) => {
          if (categoryItem.id !== categoryId) return categoryItem;
          return {
            ...categoryItem,
            subcategories: (categoryItem.subcategories || []).map(
              (item) =>
                item.id === subcategoryId
                  ? { ...item, ...data, updatedAt: now }
                  : item
            ),
            updatedAt: now,
          };
        })
      );

      return {
        success: true,
        message: "Subcategory updated successfully.",
      };
    },
    [categories, canModifyItem]
  );

  /* =====================================================
     UPDATE SUB-SUBCATEGORY
  ===================================================== */

  const updateSubSubcategory = useCallback(
    (
      categoryId,
      subcategoryId,
      subSubcategoryId,
      updatedData,
      actor = {}
    ) => {
      if (!categoryId || !subcategoryId || !subSubcategoryId) {
        return {
          success: false,
          message: "All hierarchy IDs are required.",
        };
      }

      const category = categories.find((c) => c.id === categoryId);
      if (!category) {
        return { success: false, message: "Category not found." };
      }

      const subcategory = (category.subcategories || []).find(
        (s) => s.id === subcategoryId
      );
      if (!subcategory) {
        return { success: false, message: "Subcategory not found." };
      }

      const subSubcategory = (
        subcategory.subSubcategories || []
      ).find((s) => s.id === subSubcategoryId);
      if (!subSubcategory) {
        return {
          success: false,
          message: "Sub-subcategory not found.",
        };
      }

      if (category.isLocked && !canModifyItem(category, actor)) {
        return {
          success: false,
          message:
            "Category is locked because it is being used by a product.",
        };
      }
      if (
        subcategory.isLocked &&
        !canModifyItem(subcategory, actor)
      ) {
        return {
          success: false,
          message:
            "Subcategory is locked because it is being used by a product.",
        };
      }
      if (!canModifyItem(subSubcategory, actor)) {
        return {
          success: false,
          message: subSubcategory.isLocked
            ? "Sub-subcategory is locked because it is being used by a product."
            : "You do not have permission to edit this sub-subcategory.",
        };
      }

      const data = {
        name: updatedData?.name?.trim() || "",
        description: updatedData?.description?.trim() || "",
        image: updatedData?.image || "",
      };

      const duplicate = (
        subcategory.subSubcategories || []
      ).some(
        (s) =>
          s.id !== subSubcategoryId &&
          s.name?.trim().toLowerCase() === data.name.toLowerCase()
      );
      if (duplicate) {
        return {
          success: false,
          message:
            "Another sub-subcategory with this name already exists.",
        };
      }

      const now = getNow();

      setCategories((previous) =>
        previous.map((categoryItem) => {
          if (categoryItem.id !== categoryId) return categoryItem;
          return {
            ...categoryItem,
            subcategories: (categoryItem.subcategories || []).map(
              (subcategoryItem) => {
                if (subcategoryItem.id !== subcategoryId) {
                  return subcategoryItem;
                }
                return {
                  ...subcategoryItem,
                  subSubcategories: (
                    subcategoryItem.subSubcategories || []
                  ).map((item) =>
                    item.id === subSubcategoryId
                      ? { ...item, ...data, updatedAt: now }
                      : item
                  ),
                  updatedAt: now,
                };
              }
            ),
            updatedAt: now,
          };
        })
      );

      return {
        success: true,
        message: "Sub-subcategory updated successfully.",
      };
    },
    [categories, canModifyItem]
  );

  /* =====================================================
     DELETE CATEGORY
  ===================================================== */

  const deleteCategory = useCallback(
    (categoryId, actor = {}) => {
      if (!categoryId) {
        return {
          success: false,
          message: "Category ID is required.",
        };
      }

      const category = categories.find((c) => c.id === categoryId);
      if (!category) {
        return { success: false, message: "Category not found." };
      }

      if (!canModifyItem(category, actor)) {
        return {
          success: false,
          message: category.isLocked
            ? "Category cannot be deleted because it is being used by a product."
            : "You do not have permission to delete this category.",
        };
      }

      setCategories((previous) =>
        previous.filter((item) => item.id !== categoryId)
      );

      if (selectedCategoryId === categoryId) {
        setSelectedCategoryId("");
        setSelectedSubcategoryId("");
        setSelectedSubSubcategoryId("");
      }

      return {
        success: true,
        message: "Category deleted successfully.",
      };
    },
    [categories, selectedCategoryId, canModifyItem]
  );

  /* =====================================================
     DELETE SUBCATEGORY
  ===================================================== */

  const deleteSubcategory = useCallback(
    (categoryId, subcategoryId, actor = {}) => {
      if (!categoryId || !subcategoryId) {
        return {
          success: false,
          message: "Category and subcategory IDs are required.",
        };
      }

      const category = categories.find((c) => c.id === categoryId);
      if (!category) {
        return { success: false, message: "Category not found." };
      }

      const subcategory = (category.subcategories || []).find(
        (s) => s.id === subcategoryId
      );
      if (!subcategory) {
        return { success: false, message: "Subcategory not found." };
      }

      if (category.isLocked && !canModifyItem(category, actor)) {
        return {
          success: false,
          message:
            "Parent category is locked because it is being used by a product.",
        };
      }
      if (!canModifyItem(subcategory, actor)) {
        return {
          success: false,
          message: subcategory.isLocked
            ? "Subcategory cannot be deleted because it is being used by a product."
            : "You do not have permission to delete this subcategory.",
        };
      }

      setCategories((previous) =>
        previous.map((categoryItem) => {
          if (categoryItem.id !== categoryId) return categoryItem;
          return {
            ...categoryItem,
            subcategories: (
              categoryItem.subcategories || []
            ).filter((s) => s.id !== subcategoryId),
            updatedAt: getNow(),
          };
        })
      );

      if (selectedSubcategoryId === subcategoryId) {
        setSelectedSubcategoryId("");
        setSelectedSubSubcategoryId("");
      }

      return {
        success: true,
        message: "Subcategory deleted successfully.",
      };
    },
    [categories, selectedSubcategoryId, canModifyItem]
  );

  /* =====================================================
     DELETE SUB-SUBCATEGORY
  ===================================================== */

  const deleteSubSubcategory = useCallback(
    (categoryId, subcategoryId, subSubcategoryId, actor = {}) => {
      if (!categoryId || !subcategoryId || !subSubcategoryId) {
        return {
          success: false,
          message: "All hierarchy IDs are required.",
        };
      }

      const category = categories.find((c) => c.id === categoryId);
      if (!category) {
        return { success: false, message: "Category not found." };
      }

      const subcategory = (category.subcategories || []).find(
        (s) => s.id === subcategoryId
      );
      if (!subcategory) {
        return { success: false, message: "Subcategory not found." };
      }

      const subSubcategory = (
        subcategory.subSubcategories || []
      ).find((s) => s.id === subSubcategoryId);
      if (!subSubcategory) {
        return {
          success: false,
          message: "Sub-subcategory not found.",
        };
      }

      if (category.isLocked && !canModifyItem(category, actor)) {
        return {
          success: false,
          message:
            "Category is locked because it is being used by a product.",
        };
      }
      if (
        subcategory.isLocked &&
        !canModifyItem(subcategory, actor)
      ) {
        return {
          success: false,
          message:
            "Subcategory is locked because it is being used by a product.",
        };
      }
      if (!canModifyItem(subSubcategory, actor)) {
        return {
          success: false,
          message: subSubcategory.isLocked
            ? "Sub-subcategory cannot be deleted because it is being used by a product."
            : "You do not have permission to delete this sub-subcategory.",
        };
      }

      const now = getNow();

      setCategories((previous) =>
        previous.map((categoryItem) => {
          if (categoryItem.id !== categoryId) return categoryItem;
          return {
            ...categoryItem,
            subcategories: (categoryItem.subcategories || []).map(
              (subcategoryItem) => {
                if (subcategoryItem.id !== subcategoryId) {
                  return subcategoryItem;
                }
                return {
                  ...subcategoryItem,
                  subSubcategories: (
                    subcategoryItem.subSubcategories || []
                  ).filter((item) => item.id !== subSubcategoryId),
                  updatedAt: now,
                };
              }
            ),
            updatedAt: now,
          };
        })
      );

      if (selectedSubSubcategoryId === subSubcategoryId) {
        setSelectedSubSubcategoryId("");
      }

      return {
        success: true,
        message: "Sub-subcategory deleted successfully.",
      };
    },
    [categories, selectedSubSubcategoryId, canModifyItem]
  );

  /* =====================================================
     GETTERS
  ===================================================== */

  const getCategoryById = useCallback(
    (categoryId) =>
      categories.find((c) => c.id === categoryId) || null,
    [categories]
  );

  const getSubcategoryById = useCallback(
    (categoryId, subcategoryId) => {
      const category = categories.find((c) => c.id === categoryId);
      if (!category) return null;
      return (
        (category.subcategories || []).find(
          (s) => s.id === subcategoryId
        ) || null
      );
    },
    [categories]
  );

  const getSubSubcategoryById = useCallback(
    (categoryId, subcategoryId, subSubcategoryId) => {
      const subcategory = getSubcategoryById(
        categoryId,
        subcategoryId
      );
      if (!subcategory) return null;
      return (
        (subcategory.subSubcategories || []).find(
          (s) => s.id === subSubcategoryId
        ) || null
      );
    },
    [getSubcategoryById]
  );

  /* =====================================================
     GET COMPLETE HIERARCHY
  ===================================================== */

  const getCategoryHierarchy = useCallback(
    (categoryId, subcategoryId = null, subSubcategoryId = null) => {
      const category = getCategoryById(categoryId);
      if (!category) return null;

      const subcategory = subcategoryId
        ? getSubcategoryById(categoryId, subcategoryId)
        : null;

      const subSubcategory =
        subSubcategoryId && subcategory
          ? getSubSubcategoryById(
              categoryId,
              subcategoryId,
              subSubcategoryId
            )
          : null;

      return { category, subcategory, subSubcategory };
    },
    [
      getCategoryById,
      getSubcategoryById,
      getSubSubcategoryById,
    ]
  );

  /* =====================================================
     SELECTED HIERARCHY
  ===================================================== */

  const selectedHierarchy = useMemo(
    () => ({
      category: selectedCategory,
      subcategory: selectedSubcategory,
      subSubcategory: selectedSubSubcategory,
    }),
    [
      selectedCategory,
      selectedSubcategory,
      selectedSubSubcategory,
    ]
  );

  /* =====================================================
     RESET
  ===================================================== */

  const resetSelection = useCallback(() => {
    setSelectedCategoryId("");
    setSelectedSubcategoryId("");
    setSelectedSubSubcategoryId("");
    setCategorySearch("");
    setSubcategorySearch("");
    setSubSubcategorySearch("");
  }, []);

  const resetFromCategory = useCallback(() => {
    setSelectedSubcategoryId("");
    setSelectedSubSubcategoryId("");
    setSubcategorySearch("");
    setSubSubcategorySearch("");
  }, []);

  const resetFromSubcategory = useCallback(() => {
    setSelectedSubSubcategoryId("");
    setSubSubcategorySearch("");
  }, []);

  /* =====================================================
     HIERARCHY LABEL
  ===================================================== */

  const hierarchyLabel = useMemo(() => {
    const names = [];
    if (selectedCategory?.name) names.push(selectedCategory.name);
    if (selectedSubcategory?.name)
      names.push(selectedSubcategory.name);
    if (selectedSubSubcategory?.name)
      names.push(selectedSubSubcategory.name);
    return names.join(" → ");
  }, [
    selectedCategory,
    selectedSubcategory,
    selectedSubSubcategory,
  ]);

  /* =====================================================
     COUNTS (memoised)
  ===================================================== */

  const categoryCount = useMemo(
    () => categories.length,
    [categories]
  );

  const subcategoryCount = useMemo(
    () =>
      categories.reduce(
        (total, category) =>
          total + (category.subcategories?.length || 0),
        0
      ),
    [categories]
  );

  const subSubcategoryCount = useMemo(
    () =>
      categories.reduce(
        (total, category) =>
          total +
          (category.subcategories || []).reduce(
            (subTotal, subcategory) =>
              subTotal +
              (subcategory.subSubcategories?.length || 0),
            0
          ),
        0
      ),
    [categories]
  );

  const lockedCategoryCount = useMemo(
    () =>
      categories.filter((category) => category.isLocked).length,
    [categories]
  );

  const lockedSubcategoryCount = useMemo(
    () =>
      categories.reduce(
        (total, category) =>
          total +
          (category.subcategories || []).filter(
            (subcategory) => subcategory.isLocked
          ).length,
        0
      ),
    [categories]
  );

  const lockedSubSubcategoryCount = useMemo(
    () =>
      categories.reduce(
        (total, category) =>
          total +
          (category.subcategories || []).reduce(
            (subTotal, subcategory) =>
              subTotal +
              (subcategory.subSubcategories || []).filter(
                (item) => item.isLocked
              ).length,
            0
          ),
        0
      ),
    [categories]
  );

  /* =====================================================
     CONTEXT VALUE
  ===================================================== */

  const value = useMemo(
    () => ({
      /* ------------- DATA ------------- */
      categories,
      setCategories,

      filteredCategories,

      subcategories,
      filteredSubcategories,

      subSubcategories,
      filteredSubSubcategories,

      /* ------------- SELECTED ------------- */
      selectedCategoryId,
      selectedSubcategoryId,
      selectedSubSubcategoryId,

      selectedCategory,
      selectedSubcategory,
      selectedSubSubcategory,

      selectedHierarchy,
      hierarchyLabel,

      /* ------------- SEARCH ------------- */
      categorySearch,
      setCategorySearch,

      subcategorySearch,
      setSubcategorySearch,

      subSubcategorySearch,
      setSubSubcategorySearch,

      /* ------------- SELECT ------------- */
      selectCategory,
      selectSubcategory,
      selectSubSubcategory,

      /* ------------- CREATE ------------- */
      addCategory,
      addSubcategory,
      addSubSubcategory,

      /* ------------- UPDATE ------------- */
      updateCategory,
      updateSubcategory,
      updateSubSubcategory,

      /* ------------- DELETE ------------- */
      deleteCategory,
      deleteSubcategory,
      deleteSubSubcategory,

      /* ------------- PRODUCT LOCK SYSTEM ------------- */
      lockCategoryHierarchy,
      unlockCategoryHierarchy,

      /* ------------- PERMISSIONS ------------- */
      canModifyItem,
      canExtendItem,
      getItemPermission,

      /* ------------- GETTERS ------------- */
      getCategoryById,
      getSubcategoryById,
      getSubSubcategoryById,
      getCategoryHierarchy,

      /* ------------- RESET ------------- */
      resetSelection,
      resetFromCategory,
      resetFromSubcategory,

      /* ------------- COUNTS ------------- */
      categoryCount,
      subcategoryCount,
      subSubcategoryCount,

      lockedCategoryCount,
      lockedSubcategoryCount,
      lockedSubSubcategoryCount,
    }),
    [
      categories,
      filteredCategories,

      subcategories,
      filteredSubcategories,

      subSubcategories,
      filteredSubSubcategories,

      selectedCategoryId,
      selectedSubcategoryId,
      selectedSubSubcategoryId,

      selectedCategory,
      selectedSubcategory,
      selectedSubSubcategory,

      selectedHierarchy,
      hierarchyLabel,

      categorySearch,
      subcategorySearch,
      subSubcategorySearch,

      selectCategory,
      selectSubcategory,
      selectSubSubcategory,

      addCategory,
      addSubcategory,
      addSubSubcategory,

      updateCategory,
      updateSubcategory,
      updateSubSubcategory,

      deleteCategory,
      deleteSubcategory,
      deleteSubSubcategory,

      lockCategoryHierarchy,
      unlockCategoryHierarchy,

      canModifyItem,
      canExtendItem,
      getItemPermission,

      getCategoryById,
      getSubcategoryById,
      getSubSubcategoryById,
      getCategoryHierarchy,

      resetSelection,
      resetFromCategory,
      resetFromSubcategory,

      categoryCount,
      subcategoryCount,
      subSubcategoryCount,

      lockedCategoryCount,
      lockedSubcategoryCount,
      lockedSubSubcategoryCount,
    ]
  );

  /* =====================================================
     PROVIDER
  ===================================================== */

  return (
    <CategoryContext.Provider value={value}>
      {children}
    </CategoryContext.Provider>
  );
};

/* =========================================================
   HOOK
========================================================= */

export const useCategory = () => {
  const context = useContext(CategoryContext);

  if (!context) {
    throw new Error(
      "useCategory must be used inside CategoryProvider"
    );
  }

  return context;
};

export default CategoryContext;