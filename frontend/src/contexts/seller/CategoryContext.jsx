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

/*
 * Normalize old category data.
 *
 * This is important because your existing localStorage data
 * may not contain:
 *
 * isLocked
 * createdBy
 * createdByRole
 * productUsageCount
 * lockedAt
 *
 * Old data will continue to work.
 */
const normalizeSubSubcategory = (item) => ({
  ...item,

  isLocked:
    item?.isLocked === true,

  createdBy:
    item?.createdBy ||
    item?.sellerId ||
    null,

  createdByRole:
    item?.createdByRole ||
    "seller",

  productUsageCount:
    Number(item?.productUsageCount) || 0,

  lockedAt:
    item?.lockedAt || null,

  createdAt:
    item?.createdAt || getNow(),

  updatedAt:
    item?.updatedAt || getNow(),
});

const normalizeSubcategory = (item) => ({
  ...item,

  isLocked:
    item?.isLocked === true,

  createdBy:
    item?.createdBy ||
    item?.sellerId ||
    null,

  createdByRole:
    item?.createdByRole ||
    "seller",

  productUsageCount:
    Number(item?.productUsageCount) || 0,

  lockedAt:
    item?.lockedAt || null,

  createdAt:
    item?.createdAt || getNow(),

  updatedAt:
    item?.updatedAt || getNow(),

  subSubcategories: Array.isArray(
    item?.subSubcategories
  )
    ? item.subSubcategories.map(
        normalizeSubSubcategory
      )
    : [],
});

const normalizeCategory = (category) => ({
  ...category,

  isLocked:
    category?.isLocked === true,

  createdBy:
    category?.createdBy ||
    category?.sellerId ||
    null,

  createdByRole:
    category?.createdByRole ||
    "seller",

  productUsageCount:
    Number(category?.productUsageCount) || 0,

  lockedAt:
    category?.lockedAt || null,

  createdAt:
    category?.createdAt || getNow(),

  updatedAt:
    category?.updatedAt || getNow(),

  subcategories: Array.isArray(
    category?.subcategories
  )
    ? category.subcategories.map(
        normalizeSubcategory
      )
    : [],
});

/* =========================================================
   PROVIDER
========================================================= */

export const CategoryProvider = ({
  children,
}) => {
  /* =======================================================
     CATEGORY DATA
  ======================================================= */

  const [categories, setCategories] =
    useState(() => {
      try {
        const stored =
          getStoredCategories();

        if (
          Array.isArray(stored) &&
          stored.length > 0
        ) {
          return stored.map(
            normalizeCategory
          );
        }

        return Array.isArray(
          defaultCategories
        )
          ? defaultCategories.map(
              normalizeCategory
            )
          : [];
      } catch (error) {
        console.error(
          "Failed to load categories:",
          error
        );

        return Array.isArray(
          defaultCategories
        )
          ? defaultCategories.map(
              normalizeCategory
            )
          : [];
      }
    });

  /* =======================================================
     SELECTED HIERARCHY
  ======================================================= */

  const [
    selectedCategoryId,
    setSelectedCategoryId,
  ] = useState("");

  const [
    selectedSubcategoryId,
    setSelectedSubcategoryId,
  ] = useState("");

  const [
    selectedSubSubcategoryId,
    setSelectedSubSubcategoryId,
  ] = useState("");

  /* =======================================================
     SEARCH
  ======================================================= */

  const [
    categorySearch,
    setCategorySearch,
  ] = useState("");

  const [
    subcategorySearch,
    setSubcategorySearch,
  ] = useState("");

  const [
    subSubcategorySearch,
    setSubSubcategorySearch,
  ] = useState("");

  /* =======================================================
     PERSIST DATA
  ======================================================= */

  useEffect(() => {
    try {
      saveStoredCategories(categories);
    } catch (error) {
      console.error(
        "Failed to save categories:",
        error
      );
    }
  }, [categories]);

  /* =======================================================
     SELECTED CATEGORY
  ======================================================= */

  const selectedCategory = useMemo(
    () =>
      categories.find(
        (category) =>
          category.id ===
          selectedCategoryId
      ) || null,
    [
      categories,
      selectedCategoryId,
    ]
  );

  /* =======================================================
     SUBCATEGORIES
  ======================================================= */

  const subcategories = useMemo(() => {
    if (!selectedCategory) {
      return [];
    }

    return Array.isArray(
      selectedCategory.subcategories
    )
      ? selectedCategory.subcategories
      : [];
  }, [selectedCategory]);

  /* =======================================================
     SELECTED SUBCATEGORY
  ======================================================= */

  const selectedSubcategory =
    useMemo(
      () =>
        subcategories.find(
          (subcategory) =>
            subcategory.id ===
            selectedSubcategoryId
        ) || null,
      [
        subcategories,
        selectedSubcategoryId,
      ]
    );

  /* =======================================================
     SUB-SUBCATEGORIES
  ======================================================= */

  const subSubcategories =
    useMemo(() => {
      if (!selectedSubcategory) {
        return [];
      }

      return Array.isArray(
        selectedSubcategory.subSubcategories
      )
        ? selectedSubcategory.subSubcategories
        : [];
    }, [selectedSubcategory]);

  /* =======================================================
     SELECTED SUB-SUBCATEGORY
  ======================================================= */

  const selectedSubSubcategory =
    useMemo(
      () =>
        subSubcategories.find(
          (item) =>
            item.id ===
            selectedSubSubcategoryId
        ) || null,
      [
        subSubcategories,
        selectedSubSubcategoryId,
      ]
    );

  /* =======================================================
     FILTERED CATEGORIES
  ======================================================= */

  const filteredCategories =
    useMemo(() => {
      const search =
        categorySearch
          .trim()
          .toLowerCase();

      if (!search) {
        return categories;
      }

      return categories.filter(
        (category) =>
          category.name
            ?.toLowerCase()
            .includes(search) ||
          category.description
            ?.toLowerCase()
            .includes(search)
      );
    }, [
      categories,
      categorySearch,
    ]);

  /* =======================================================
     FILTERED SUBCATEGORIES
  ======================================================= */

  const filteredSubcategories =
    useMemo(() => {
      const search =
        subcategorySearch
          .trim()
          .toLowerCase();

      if (!search) {
        return subcategories;
      }

      return subcategories.filter(
        (subcategory) =>
          subcategory.name
            ?.toLowerCase()
            .includes(search) ||
          subcategory.description
            ?.toLowerCase()
            .includes(search)
      );
    }, [
      subcategories,
      subcategorySearch,
    ]);

  /* =======================================================
     FILTERED SUB-SUBCATEGORIES
  ======================================================= */

  const filteredSubSubcategories =
    useMemo(() => {
      const search =
        subSubcategorySearch
          .trim()
          .toLowerCase();

      if (!search) {
        return subSubcategories;
      }

      return subSubcategories.filter(
        (item) =>
          item.name
            ?.toLowerCase()
            .includes(search) ||
          item.description
            ?.toLowerCase()
            .includes(search)
      );
    }, [
      subSubcategories,
      subSubcategorySearch,
    ]);

  /* =======================================================
     SELECT CATEGORY
  ======================================================= */

  const selectCategory = useCallback(
    (categoryId) => {
      setSelectedCategoryId(
        categoryId || ""
      );

      setSelectedSubcategoryId("");
      setSelectedSubSubcategoryId("");

      setSubcategorySearch("");
      setSubSubcategorySearch("");
    },
    []
  );

  /* =======================================================
     SELECT SUBCATEGORY
  ======================================================= */

  const selectSubcategory =
    useCallback((subcategoryId) => {
      setSelectedSubcategoryId(
        subcategoryId || ""
      );

      setSelectedSubSubcategoryId("");

      setSubSubcategorySearch("");
    }, []);

  /* =======================================================
     SELECT SUB-SUBCATEGORY
  ======================================================= */

  const selectSubSubcategory =
    useCallback(
      (subSubcategoryId) => {
        setSelectedSubSubcategoryId(
          subSubcategoryId || ""
        );
      },
      []
    );

  /* =======================================================
     PERMISSION CHECK
  ======================================================= */

  /*
   * ADMIN:
   * Always has complete control.
   *
   * SELLER:
   * Can edit/delete only if:
   *
   * 1. Item is not locked
   * 2. Current seller created the item
   */
  const canModifyItem = useCallback(
    (item, actor = {}) => {
      if (!item) {
        return false;
      }

      const role =
        actor?.role
          ?.toLowerCase()
          ?.trim() || "";

      const actorId =
        actor?.id ||
        actor?.sellerId ||
        actor?.userId ||
        null;

      /* ADMIN / SUPER ADMIN */

      if (
        role === ROLE_ADMIN ||
        role === ROLE_SUPER_ADMIN
      ) {
        return true;
      }

      /* LOCKED */

      if (item.isLocked === true) {
        return false;
      }

      /* SELLER CREATOR */

      if (
        role === "seller" &&
        actorId &&
        item.createdBy === actorId
      ) {
        return true;
      }

      return false;
    },
    []
  );

  /* =======================================================
     GET PERMISSION
  ======================================================= */

  const getItemPermission =
    useCallback(
      (item, actor = {}) => {
        if (!item) {
          return {
            canEdit: false,
            canDelete: false,
            isLocked: false,
            isCreator: false,
            isAdmin: false,
          };
        }

        const role =
          actor?.role
            ?.toLowerCase()
            ?.trim() || "";

        const actorId =
          actor?.id ||
          actor?.sellerId ||
          actor?.userId ||
          null;

        const isAdmin =
          role === ROLE_ADMIN ||
          role === ROLE_SUPER_ADMIN;

        const isCreator =
          Boolean(
            actorId &&
              item.createdBy ===
                actorId
          );

        const isLocked =
          item.isLocked === true;

        const allowed =
          isAdmin ||
          (!isLocked &&
            role === "seller" &&
            isCreator);

        return {
          canEdit: allowed,
          canDelete: allowed,
          isLocked,
          isCreator,
          isAdmin,
        };
      },
      []
    );

  /* =======================================================
     ADD CATEGORY
  ======================================================= */

  const addCategory = useCallback(
    (
      categoryData,
      actor = {}
    ) => {
      const data = {
        name:
          categoryData?.name?.trim() ||
          "",
        description:
          categoryData?.description?.trim() ||
          "",
        image:
          categoryData?.image || "",
      };

      const validation =
        validateCategory(data);

      if (
        validation &&
        validation.isValid === false
      ) {
        return {
          success: false,
          message:
            validation.message ||
            "Invalid category.",
        };
      }

      const duplicate =
        categories.some(
          (category) =>
            category.name
              ?.trim()
              .toLowerCase() ===
            data.name.toLowerCase()
        );

      if (duplicate) {
        return {
          success: false,
          message:
            "Category already exists.",
        };
      }

      const actorId =
        actor?.id ||
        actor?.sellerId ||
        actor?.userId ||
        null;

      const actorRole =
        actor?.role ||
        "seller";

      const now = getNow();

      const newCategory = {
        id: generateCategoryId(),

        name: data.name,

        description:
          data.description,

        image: data.image,

        /*
         * LOCK SYSTEM
         */
        isLocked: false,

        /*
         * CREATOR
         */
        createdBy: actorId,

        createdByRole:
          actorRole,

        /*
         * PRODUCT USAGE
         */
        productUsageCount: 0,

        lockedAt: null,

        subcategories: [],

        createdAt: now,

        updatedAt: now,
      };

      setCategories(
        (previous) => [
          ...previous,
          newCategory,
        ]
      );

      setSelectedCategoryId(
        newCategory.id
      );

      setSelectedSubcategoryId("");
      setSelectedSubSubcategoryId("");

      return {
        success: true,
        category: newCategory,
        message:
          "Category added successfully.",
      };
    },
    [categories]
  );

  /* =======================================================
     ADD SUBCATEGORY
  ======================================================= */

  const addSubcategory =
    useCallback(
      (
        categoryId,
        subcategoryData,
        actor = {}
      ) => {
        const targetCategoryId =
          categoryId ||
          selectedCategoryId;

        if (!targetCategoryId) {
          return {
            success: false,
            message:
              "Please select a category first.",
          };
        }

        const category =
          categories.find(
            (item) =>
              item.id ===
              targetCategoryId
          );

        if (!category) {
          return {
            success: false,
            message:
              "Category not found.",
          };
        }

        /*
         * If category is locked, seller cannot
         * add hierarchy below it.
         *
         * Admin can still manage it.
         */
        if (
          category.isLocked &&
          !canModifyItem(
            category,
            actor
          )
        ) {
          return {
            success: false,
            message:
              "This category is locked because it is being used by a product.",
          };
        }

        const data = {
          name:
            subcategoryData?.name?.trim() ||
            "",
          description:
            subcategoryData?.description?.trim() ||
            "",
          image:
            subcategoryData?.image ||
            "",
        };

        const validation =
          validateSubcategory(data);

        if (
          validation &&
          validation.isValid === false
        ) {
          return {
            success: false,
            message:
              validation.message ||
              "Invalid subcategory.",
          };
        }

        const existing =
          Array.isArray(
            category.subcategories
          )
            ? category.subcategories
            : [];

        const duplicate =
          existing.some(
            (item) =>
              item.name
                ?.trim()
                .toLowerCase() ===
              data.name.toLowerCase()
          );

        if (duplicate) {
          return {
            success: false,
            message:
              "Subcategory already exists.",
          };
        }

        const actorId =
          actor?.id ||
          actor?.sellerId ||
          actor?.userId ||
          null;

        const actorRole =
          actor?.role ||
          "seller";

        const now = getNow();

        const newSubcategory = {
          id: generateSubcategoryId(),

          name: data.name,

          description:
            data.description,

          image: data.image,

          isLocked: false,

          createdBy: actorId,

          createdByRole:
            actorRole,

          productUsageCount: 0,

          lockedAt: null,

          subSubcategories: [],

          createdAt: now,

          updatedAt: now,
        };

        setCategories(
          (previous) =>
            previous.map(
              (item) =>
                item.id !==
                targetCategoryId
                  ? item
                  : {
                      ...item,

                      subcategories: [
                        ...(Array.isArray(
                          item.subcategories
                        )
                          ? item.subcategories
                          : []),
                        newSubcategory,
                      ],

                      updatedAt: now,
                    }
            )
        );

        setSelectedCategoryId(
          targetCategoryId
        );

        setSelectedSubcategoryId(
          newSubcategory.id
        );

        setSelectedSubSubcategoryId("");

        return {
          success: true,
          subcategory:
            newSubcategory,
          message:
            "Subcategory added successfully.",
        };
      },
      [
        categories,
        selectedCategoryId,
        canModifyItem,
      ]
    );

  /* =======================================================
     ADD SUB-SUBCATEGORY
  ======================================================= */

  const addSubSubcategory =
    useCallback(
      (
        categoryId,
        subcategoryId,
        subSubcategoryData,
        actor = {}
      ) => {
        const targetCategoryId =
          categoryId ||
          selectedCategoryId;

        const targetSubcategoryId =
          subcategoryId ||
          selectedSubcategoryId;

        if (!targetCategoryId) {
          return {
            success: false,
            message:
              "Please select a category first.",
          };
        }

        if (!targetSubcategoryId) {
          return {
            success: false,
            message:
              "Please select a subcategory first.",
          };
        }

        const category =
          categories.find(
            (item) =>
              item.id ===
              targetCategoryId
          );

        if (!category) {
          return {
            success: false,
            message:
              "Category not found.",
          };
        }

        const subcategory =
          (
            category.subcategories ||
            []
          ).find(
            (item) =>
              item.id ===
              targetSubcategoryId
          );

        if (!subcategory) {
          return {
            success: false,
            message:
              "Subcategory not found.",
          };
        }

        /*
         * Locked category/subcategory cannot
         * be modified by sellers.
         */
        if (
          !canModifyItem(
            category,
            actor
          )
        ) {
          return {
            success: false,
            message:
              "This category is locked or you do not have permission.",
          };
        }

        if (
          !canModifyItem(
            subcategory,
            actor
          )
        ) {
          return {
            success: false,
            message:
              "This subcategory is locked or you do not have permission.",
          };
        }

        const data = {
          name:
            subSubcategoryData?.name?.trim() ||
            "",
          description:
            subSubcategoryData?.description?.trim() ||
            "",
          image:
            subSubcategoryData?.image ||
            "",
        };

        const validation =
          validateSubSubcategory(
            data
          );

        if (
          validation &&
          validation.isValid === false
        ) {
          return {
            success: false,
            message:
              validation.message ||
              "Invalid sub-subcategory.",
          };
        }

        const existing =
          Array.isArray(
            subcategory.subSubcategories
          )
            ? subcategory.subSubcategories
            : [];

        const duplicate =
          existing.some(
            (item) =>
              item.name
                ?.trim()
                .toLowerCase() ===
              data.name.toLowerCase()
          );

        if (duplicate) {
          return {
            success: false,
            message:
              "Sub-subcategory already exists.",
          };
        }

        const actorId =
          actor?.id ||
          actor?.sellerId ||
          actor?.userId ||
          null;

        const actorRole =
          actor?.role ||
          "seller";

        const now = getNow();

        const newSubSubcategory = {
          id: generateSubSubcategoryId(),

          name: data.name,

          description:
            data.description,

          image: data.image,

          isLocked: false,

          createdBy: actorId,

          createdByRole:
            actorRole,

          productUsageCount: 0,

          lockedAt: null,

          createdAt: now,

          updatedAt: now,
        };

        setCategories(
          (previous) =>
            previous.map(
              (categoryItem) => {
                if (
                  categoryItem.id !==
                  targetCategoryId
                ) {
                  return categoryItem;
                }

                return {
                  ...categoryItem,

                  subcategories:
                    (
                      categoryItem.subcategories ||
                      []
                    ).map(
                      (
                        subcategoryItem
                      ) => {
                        if (
                          subcategoryItem.id !==
                          targetSubcategoryId
                        ) {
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
              }
            )
        );

        setSelectedCategoryId(
          targetCategoryId
        );

        setSelectedSubcategoryId(
          targetSubcategoryId
        );

        setSelectedSubSubcategoryId(
          newSubSubcategory.id
        );

        return {
          success: true,
          subSubcategory:
            newSubSubcategory,
          message:
            "Sub-subcategory added successfully.",
        };
      },
      [
        categories,
        selectedCategoryId,
        selectedSubcategoryId,
        canModifyItem,
      ]
    );

  /* =======================================================
     LOCK CATEGORY HIERARCHY
  ======================================================= */

  /*
   * IMPORTANT:
   *
   * Product creation MUST call this function.
   *
   * Example:
   *
   * lockCategoryHierarchy(
   *   categoryId,
   *   subcategoryId,
   *   subSubcategoryId
   * );
   *
   * Result:
   *
   * Category       -> LOCKED
   * Subcategory    -> LOCKED
   * SubSubcategory -> LOCKED
   *
   * This applies regardless of which seller created
   * the product.
   */

  const lockCategoryHierarchy =
    useCallback(
      (
        categoryId,
        subcategoryId = null,
        subSubcategoryId = null,
        productId = null
      ) => {
        if (!categoryId) {
          return {
            success: false,
            message:
              "Category ID is required.",
          };
        }

        const now = getNow();

        let foundCategory =
          false;

        let foundSubcategory =
          false;

        let foundSubSubcategory =
          false;

        setCategories(
          (previous) =>
            previous.map(
              (category) => {
                if (
                  category.id !==
                  categoryId
                ) {
                  return category;
                }

                foundCategory = true;

                return {
                  ...category,

                  isLocked: true,

                  productUsageCount:
                    (
                      Number(
                        category.productUsageCount
                      ) || 0
                    ) + 1,

                  lockedAt:
                    category.lockedAt ||
                    now,

                  lastUsedProductId:
                    productId ||
                    category.lastUsedProductId ||
                    null,

                  updatedAt: now,

                  subcategories:
                    (
                      category.subcategories ||
                      []
                    ).map(
                      (subcategory) => {
                        if (
                          !subcategoryId ||
                          subcategory.id !==
                            subcategoryId
                        ) {
                          return subcategory;
                        }

                        foundSubcategory =
                          true;

                        return {
                          ...subcategory,

                          isLocked: true,

                          productUsageCount:
                            (
                              Number(
                                subcategory.productUsageCount
                              ) || 0
                            ) + 1,

                          lockedAt:
                            subcategory.lockedAt ||
                            now,

                          lastUsedProductId:
                            productId ||
                            subcategory.lastUsedProductId ||
                            null,

                          updatedAt: now,

                          subSubcategories:
                            (
                              subcategory.subSubcategories ||
                              []
                            ).map(
                              (
                                subSubcategory
                              ) => {
                                if (
                                  !subSubcategoryId ||
                                  subSubcategory.id !==
                                    subSubcategoryId
                                ) {
                                  return subSubcategory;
                                }

                                foundSubSubcategory =
                                  true;

                                return {
                                  ...subSubcategory,

                                  isLocked:
                                    true,

                                  productUsageCount:
                                    (
                                      Number(
                                        subSubcategory.productUsageCount
                                      ) || 0
                                    ) + 1,

                                  lockedAt:
                                    subSubcategory.lockedAt ||
                                    now,

                                  lastUsedProductId:
                                    productId ||
                                    subSubcategory.lastUsedProductId ||
                                    null,

                                  updatedAt:
                                    now,
                                };
                              }
                            ),
                        };
                      }
                    ),
                };
              }
            )
        );

        if (!foundCategory) {
          return {
            success: false,
            message:
              "Category not found.",
          };
        }

        if (
          subcategoryId &&
          !foundSubcategory
        ) {
          return {
            success: false,
            message:
              "Subcategory not found.",
          };
        }

        if (
          subSubcategoryId &&
          !foundSubSubcategory
        ) {
          return {
            success: false,
            message:
              "Sub-subcategory not found.",
          };
        }

        return {
          success: true,

          locked: {
            category: true,

            subcategory:
              Boolean(
                subcategoryId
              ),

            subSubcategory:
              Boolean(
                subSubcategoryId
              ),
          },

          message:
            "Category hierarchy locked because it is now used by a product.",
        };
      },
      []
    );

  /* =======================================================
     UNLOCK HIERARCHY
  ======================================================= */

  /*
   * DO NOT use this from Seller UI.
   *
   * This is intentionally exposed only for Admin-level
   * workflows.
   *
   * Normal product deletion should NOT automatically
   * unlock the hierarchy.
   *
   * This prevents data consistency problems.
   */

  const unlockCategoryHierarchy =
    useCallback(
      (
        categoryId,
        subcategoryId = null,
        subSubcategoryId = null
      ) => {
        if (!categoryId) {
          return {
            success: false,
            message:
              "Category ID is required.",
          };
        }

        const now = getNow();

        setCategories(
          (previous) =>
            previous.map(
              (category) => {
                if (
                  category.id !==
                  categoryId
                ) {
                  return category;
                }

                return {
                  ...category,

                  isLocked: false,

                  lockedAt: null,

                  updatedAt: now,

                  subcategories:
                    (
                      category.subcategories ||
                      []
                    ).map(
                      (subcategory) => {
                        if (
                          !subcategoryId ||
                          subcategory.id !==
                            subcategoryId
                        ) {
                          return subcategory;
                        }

                        return {
                          ...subcategory,

                          isLocked: false,

                          lockedAt: null,

                          updatedAt: now,

                          subSubcategories:
                            (
                              subcategory.subSubcategories ||
                              []
                            ).map(
                              (
                                subSubcategory
                              ) =>
                                !subSubcategoryId ||
                                subSubcategory.id !==
                                  subSubcategoryId
                                  ? subSubcategory
                                  : {
                                      ...subSubcategory,

                                      isLocked:
                                        false,

                                      lockedAt:
                                        null,

                                      updatedAt:
                                        now,
                                    }
                            ),
                        };
                      }
                    ),
                };
              }
            )
        );

        return {
          success: true,
          message:
            "Hierarchy unlocked by administrative action.",
        };
      },
      []
    );

  /* =======================================================
     UPDATE CATEGORY
  ======================================================= */

  const updateCategory =
    useCallback(
      (
        categoryId,
        updatedData,
        actor = {}
      ) => {
        if (!categoryId) {
          return {
            success: false,
            message:
              "Category ID is required.",
          };
        }

        const category =
          categories.find(
            (item) =>
              item.id === categoryId
          );

        if (!category) {
          return {
            success: false,
            message:
              "Category not found.",
          };
        }

        if (
          !canModifyItem(
            category,
            actor
          )
        ) {
          return {
            success: false,
            message: category.isLocked
              ? "Category is locked because it is being used by a product."
              : "You do not have permission to edit this category.",
          };
        }

        const data = {
          name:
            updatedData?.name?.trim() ||
            "",
          description:
            updatedData?.description?.trim() ||
            "",
          image:
            updatedData?.image || "",
        };

        const duplicate =
          categories.some(
            (item) =>
              item.id !== categoryId &&
              item.name
                ?.trim()
                .toLowerCase() ===
                data.name.toLowerCase()
          );

        if (duplicate) {
          return {
            success: false,
            message:
              "Another category with this name already exists.",
          };
        }

        const now = getNow();

        setCategories(
          (previous) =>
            previous.map(
              (item) =>
                item.id === categoryId
                  ? {
                      ...item,
                      ...data,
                      updatedAt: now,
                    }
                  : item
            )
        );

        return {
          success: true,
          message:
            "Category updated successfully.",
        };
      },
      [categories, canModifyItem]
    );

  /* =======================================================
     UPDATE SUBCATEGORY
  ======================================================= */

  const updateSubcategory =
    useCallback(
      (
        categoryId,
        subcategoryId,
        updatedData,
        actor = {}
      ) => {
        if (
          !categoryId ||
          !subcategoryId
        ) {
          return {
            success: false,
            message:
              "Category and subcategory IDs are required.",
          };
        }

        const category =
          categories.find(
            (item) =>
              item.id === categoryId
          );

        if (!category) {
          return {
            success: false,
            message:
              "Category not found.",
          };
        }

        const subcategory =
          (
            category.subcategories ||
            []
          ).find(
            (item) =>
              item.id ===
              subcategoryId
          );

        if (!subcategory) {
          return {
            success: false,
            message:
              "Subcategory not found.",
          };
        }

        /*
         * BOTH hierarchy levels must allow modification.
         */
        if (
          !canModifyItem(
            category,
            actor
          )
        ) {
          return {
            success: false,
            message:
              "Parent category is locked or you do not have permission.",
          };
        }

        if (
          !canModifyItem(
            subcategory,
            actor
          )
        ) {
          return {
            success: false,
            message:
              subcategory.isLocked
                ? "Subcategory is locked because it is being used by a product."
                : "You do not have permission to edit this subcategory.",
          };
        }

        const data = {
          name:
            updatedData?.name?.trim() ||
            "",
          description:
            updatedData?.description?.trim() ||
            "",
          image:
            updatedData?.image || "",
        };

        const duplicate =
          (
            category.subcategories ||
            []
          ).some(
            (item) =>
              item.id !==
                subcategoryId &&
              item.name
                ?.trim()
                .toLowerCase() ===
                data.name.toLowerCase()
          );

        if (duplicate) {
          return {
            success: false,
            message:
              "Another subcategory with this name already exists.",
          };
        }

        const now = getNow();

        setCategories(
          (previous) =>
            previous.map(
              (categoryItem) => {
                if (
                  categoryItem.id !==
                  categoryId
                ) {
                  return categoryItem;
                }

                return {
                  ...categoryItem,

                  subcategories:
                    (
                      categoryItem.subcategories ||
                      []
                    ).map(
                      (item) =>
                        item.id ===
                        subcategoryId
                          ? {
                              ...item,
                              ...data,
                              updatedAt:
                                now,
                            }
                          : item
                    ),

                  updatedAt: now,
                };
              }
            )
        );

        return {
          success: true,
          message:
            "Subcategory updated successfully.",
        };
      },
      [categories, canModifyItem]
    );

  /* =======================================================
     UPDATE SUB-SUBCATEGORY
  ======================================================= */

  const updateSubSubcategory =
    useCallback(
      (
        categoryId,
        subcategoryId,
        subSubcategoryId,
        updatedData,
        actor = {}
      ) => {
        if (
          !categoryId ||
          !subcategoryId ||
          !subSubcategoryId
        ) {
          return {
            success: false,
            message:
              "All hierarchy IDs are required.",
          };
        }

        const category =
          categories.find(
            (item) =>
              item.id === categoryId
          );

        if (!category) {
          return {
            success: false,
            message:
              "Category not found.",
          };
        }

        const subcategory =
          (
            category.subcategories ||
            []
          ).find(
            (item) =>
              item.id ===
              subcategoryId
          );

        if (!subcategory) {
          return {
            success: false,
            message:
              "Subcategory not found.",
          };
        }

        const subSubcategory =
          (
            subcategory.subSubcategories ||
            []
          ).find(
            (item) =>
              item.id ===
              subSubcategoryId
          );

        if (!subSubcategory) {
          return {
            success: false,
            message:
              "Sub-subcategory not found.",
          };
        }

        /*
         * ALL THREE levels must be editable.
         */
        if (
          !canModifyItem(
            category,
            actor
          )
        ) {
          return {
            success: false,
            message:
              "Category is locked or you do not have permission.",
          };
        }

        if (
          !canModifyItem(
            subcategory,
            actor
          )
        ) {
          return {
            success: false,
            message:
              "Subcategory is locked or you do not have permission.",
          };
        }

        if (
          !canModifyItem(
            subSubcategory,
            actor
          )
        ) {
          return {
            success: false,
            message:
              subSubcategory.isLocked
                ? "Sub-subcategory is locked because it is being used by a product."
                : "You do not have permission to edit this sub-subcategory.",
          };
        }

        const data = {
          name:
            updatedData?.name?.trim() ||
            "",
          description:
            updatedData?.description?.trim() ||
            "",
          image:
            updatedData?.image || "",
        };

        const duplicate =
          (
            subcategory.subSubcategories ||
            []
          ).some(
            (item) =>
              item.id !==
                subSubcategoryId &&
              item.name
                ?.trim()
                .toLowerCase() ===
                data.name.toLowerCase()
          );

        if (duplicate) {
          return {
            success: false,
            message:
              "Another sub-subcategory with this name already exists.",
          };
        }

        const now = getNow();

        setCategories(
          (previous) =>
            previous.map(
              (categoryItem) => {
                if (
                  categoryItem.id !==
                  categoryId
                ) {
                  return categoryItem;
                }

                return {
                  ...categoryItem,

                  subcategories:
                    (
                      categoryItem.subcategories ||
                      []
                    ).map(
                      (
                        subcategoryItem
                      ) => {
                        if (
                          subcategoryItem.id !==
                          subcategoryId
                        ) {
                          return subcategoryItem;
                        }

                        return {
                          ...subcategoryItem,

                          subSubcategories:
                            (
                              subcategoryItem.subSubcategories ||
                              []
                            ).map(
                              (item) =>
                                item.id ===
                                subSubcategoryId
                                  ? {
                                      ...item,
                                      ...data,
                                      updatedAt:
                                        now,
                                    }
                                  : item
                            ),

                          updatedAt: now,
                        };
                      }
                    ),

                  updatedAt: now,
                };
              }
            )
        );

        return {
          success: true,
          message:
            "Sub-subcategory updated successfully.",
        };
      },
      [categories, canModifyItem]
    );

  /* =======================================================
     DELETE CATEGORY
  ======================================================= */

  const deleteCategory =
    useCallback(
      (
        categoryId,
        actor = {}
      ) => {
        if (!categoryId) {
          return {
            success: false,
            message:
              "Category ID is required.",
          };
        }

        const category =
          categories.find(
            (item) =>
              item.id === categoryId
          );

        if (!category) {
          return {
            success: false,
            message:
              "Category not found.",
          };
        }

        if (
          !canModifyItem(
            category,
            actor
          )
        ) {
          return {
            success: false,
            message: category.isLocked
              ? "Category cannot be deleted because it is being used by a product."
              : "You do not have permission to delete this category.",
          };
        }

        setCategories(
          (previous) =>
            previous.filter(
              (item) =>
                item.id !== categoryId
            )
        );

        if (
          selectedCategoryId ===
          categoryId
        ) {
          setSelectedCategoryId("");
          setSelectedSubcategoryId("");
          setSelectedSubSubcategoryId("");
        }

        return {
          success: true,
          message:
            "Category deleted successfully.",
        };
      },
      [
        categories,
        selectedCategoryId,
        canModifyItem,
      ]
    );

  /* =======================================================
     DELETE SUBCATEGORY
  ======================================================= */

  const deleteSubcategory =
    useCallback(
      (
        categoryId,
        subcategoryId,
        actor = {}
      ) => {
        if (
          !categoryId ||
          !subcategoryId
        ) {
          return {
            success: false,
            message:
              "Category and subcategory IDs are required.",
          };
        }

        const category =
          categories.find(
            (item) =>
              item.id === categoryId
          );

        if (!category) {
          return {
            success: false,
            message:
              "Category not found.",
          };
        }

        const subcategory =
          (
            category.subcategories ||
            []
          ).find(
            (item) =>
              item.id ===
              subcategoryId
          );

        if (!subcategory) {
          return {
            success: false,
            message:
              "Subcategory not found.",
          };
        }

        if (
          !canModifyItem(
            category,
            actor
          )
        ) {
          return {
            success: false,
            message:
              "Parent category is locked or you do not have permission.",
          };
        }

        if (
          !canModifyItem(
            subcategory,
            actor
          )
        ) {
          return {
            success: false,
            message:
              subcategory.isLocked
                ? "Subcategory cannot be deleted because it is being used by a product."
                : "You do not have permission to delete this subcategory.",
          };
        }

        setCategories(
          (previous) =>
            previous.map(
              (categoryItem) => {
                if (
                  categoryItem.id !==
                  categoryId
                ) {
                  return categoryItem;
                }

                return {
                  ...categoryItem,

                  subcategories:
                    (
                      categoryItem.subcategories ||
                      []
                    ).filter(
                      (item) =>
                        item.id !==
                        subcategoryId
                    ),

                  updatedAt: getNow(),
                };
              }
            )
        );

        if (
          selectedSubcategoryId ===
          subcategoryId
        ) {
          setSelectedSubcategoryId("");
          setSelectedSubSubcategoryId("");
        }

        return {
          success: true,
          message:
            "Subcategory deleted successfully.",
        };
      },
      [
        categories,
        selectedSubcategoryId,
        canModifyItem,
      ]
    );

  /* =======================================================
     DELETE SUB-SUBCATEGORY
  ======================================================= */

  const deleteSubSubcategory =
    useCallback(
      (
        categoryId,
        subcategoryId,
        subSubcategoryId,
        actor = {}
      ) => {
        if (
          !categoryId ||
          !subcategoryId ||
          !subSubcategoryId
        ) {
          return {
            success: false,
            message:
              "All hierarchy IDs are required.",
          };
        }

        const category =
          categories.find(
            (item) =>
              item.id === categoryId
          );

        if (!category) {
          return {
            success: false,
            message:
              "Category not found.",
          };
        }

        const subcategory =
          (
            category.subcategories ||
            []
          ).find(
            (item) =>
              item.id ===
              subcategoryId
          );

        if (!subcategory) {
          return {
            success: false,
            message:
              "Subcategory not found.",
          };
        }

        const subSubcategory =
          (
            subcategory.subSubcategories ||
            []
          ).find(
            (item) =>
              item.id ===
              subSubcategoryId
          );

        if (!subSubcategory) {
          return {
            success: false,
            message:
              "Sub-subcategory not found.",
          };
        }

        if (
          !canModifyItem(
            category,
            actor
          )
        ) {
          return {
            success: false,
            message:
              "Category is locked or you do not have permission.",
          };
        }

        if (
          !canModifyItem(
            subcategory,
            actor
          )
        ) {
          return {
            success: false,
            message:
              "Subcategory is locked or you do not have permission.",
          };
        }

        if (
          !canModifyItem(
            subSubcategory,
            actor
          )
        ) {
          return {
            success: false,
            message:
              subSubcategory.isLocked
                ? "Sub-subcategory cannot be deleted because it is being used by a product."
                : "You do not have permission to delete this sub-subcategory.",
          };
        }

        setCategories(
          (previous) =>
            previous.map(
              (categoryItem) => {
                if (
                  categoryItem.id !==
                  categoryId
                ) {
                  return categoryItem;
                }

                return {
                  ...categoryItem,

                  subcategories:
                    (
                      categoryItem.subcategories ||
                      []
                    ).map(
                      (
                        subcategoryItem
                      ) => {
                        if (
                          subcategoryItem.id !==
                          subcategoryId
                        ) {
                          return subcategoryItem;
                        }

                        return {
                          ...subcategoryItem,

                          subSubcategories:
                            (
                              subcategoryItem.subSubcategories ||
                              []
                            ).filter(
                              (item) =>
                                item.id !==
                                subSubcategoryId
                            ),

                          updatedAt:
                            getNow(),
                        };
                      }
                    ),

                  updatedAt: getNow(),
                };
              }
            )
        );

        if (
          selectedSubSubcategoryId ===
          subSubcategoryId
        ) {
          setSelectedSubSubcategoryId("");
        }

        return {
          success: true,
          message:
            "Sub-subcategory deleted successfully.",
        };
      },
      [
        categories,
        selectedSubSubcategoryId,
        canModifyItem,
      ]
    );

  /* =======================================================
     GET CATEGORY
  ======================================================= */

  const getCategoryById =
    useCallback(
      (categoryId) =>
        categories.find(
          (category) =>
            category.id === categoryId
        ) || null,
      [categories]
    );

  /* =======================================================
     GET SUBCATEGORY
  ======================================================= */

  const getSubcategoryById =
    useCallback(
      (
        categoryId,
        subcategoryId
      ) => {
        const category =
          categories.find(
            (item) =>
              item.id === categoryId
          );

        if (!category) {
          return null;
        }

        return (
          (
            category.subcategories ||
            []
          ).find(
            (item) =>
              item.id ===
              subcategoryId
          ) || null
        );
      },
      [categories]
    );

  /* =======================================================
     GET SUB-SUBCATEGORY
  ======================================================= */

  const getSubSubcategoryById =
    useCallback(
      (
        categoryId,
        subcategoryId,
        subSubcategoryId
      ) => {
        const subcategory =
          getSubcategoryById(
            categoryId,
            subcategoryId
          );

        if (!subcategory) {
          return null;
        }

        return (
          (
            subcategory.subSubcategories ||
            []
          ).find(
            (item) =>
              item.id ===
              subSubcategoryId
          ) || null
        );
      },
      [getSubcategoryById]
    );

  /* =======================================================
     GET COMPLETE HIERARCHY
  ======================================================= */

  const getCategoryHierarchy =
    useCallback(
      (
        categoryId,
        subcategoryId = null,
        subSubcategoryId = null
      ) => {
        const category =
          getCategoryById(
            categoryId
          );

        if (!category) {
          return null;
        }

        const subcategory =
          subcategoryId
            ? getSubcategoryById(
                categoryId,
                subcategoryId
              )
            : null;

        const subSubcategory =
          subSubcategoryId &&
          subcategory
            ? getSubSubcategoryById(
                categoryId,
                subcategoryId,
                subSubcategoryId
              )
            : null;

        return {
          category,
          subcategory,
          subSubcategory,
        };
      },
      [
        getCategoryById,
        getSubcategoryById,
        getSubSubcategoryById,
      ]
    );

  /* =======================================================
     SELECTED HIERARCHY
  ======================================================= */

  const selectedHierarchy =
    useMemo(
      () => ({
        category:
          selectedCategory,
        subcategory:
          selectedSubcategory,
        subSubcategory:
          selectedSubSubcategory,
      }),
      [
        selectedCategory,
        selectedSubcategory,
        selectedSubSubcategory,
      ]
    );

  /* =======================================================
     RESET SELECTION
  ======================================================= */

  const resetSelection =
    useCallback(() => {
      setSelectedCategoryId("");
      setSelectedSubcategoryId("");
      setSelectedSubSubcategoryId("");

      setCategorySearch("");
      setSubcategorySearch("");
      setSubSubcategorySearch("");
    }, []);

  /* =======================================================
     RESET FROM CATEGORY
  ======================================================= */

  const resetFromCategory =
    useCallback(() => {
      setSelectedSubcategoryId("");
      setSelectedSubSubcategoryId("");

      setSubcategorySearch("");
      setSubSubcategorySearch("");
    }, []);

  /* =======================================================
     RESET FROM SUBCATEGORY
  ======================================================= */

  const resetFromSubcategory =
    useCallback(() => {
      setSelectedSubSubcategoryId("");
      setSubSubcategorySearch("");
    }, []);

  /* =======================================================
     HIERARCHY LABEL
  ======================================================= */

  const hierarchyLabel =
    useMemo(() => {
      const names = [];

      if (selectedCategory?.name) {
        names.push(
          selectedCategory.name
        );
      }

      if (
        selectedSubcategory?.name
      ) {
        names.push(
          selectedSubcategory.name
        );
      }

      if (
        selectedSubSubcategory?.name
      ) {
        names.push(
          selectedSubSubcategory.name
        );
      }

      return names.join(" → ");
    }, [
      selectedCategory,
      selectedSubcategory,
      selectedSubSubcategory,
    ]);

  /* =======================================================
     COUNTS
  ======================================================= */

  const categoryCount =
    categories.length;

  const subcategoryCount =
    categories.reduce(
      (total, category) =>
        total +
        (
          category.subcategories
            ?.length || 0
        ),
      0
    );

  const subSubcategoryCount =
    categories.reduce(
      (total, category) =>
        total +
        (
          category.subcategories ||
          []
        ).reduce(
          (
            subTotal,
            subcategory
          ) =>
            subTotal +
            (
              subcategory
                .subSubcategories
                ?.length || 0
            ),
          0
        ),
      0
    );

  /* =======================================================
     LOCKED COUNTS
  ======================================================= */

  const lockedCategoryCount =
    categories.filter(
      (category) =>
        category.isLocked
    ).length;

  const lockedSubcategoryCount =
    categories.reduce(
      (total, category) =>
        total +
        (
          category.subcategories ||
          []
        ).filter(
          (subcategory) =>
            subcategory.isLocked
        ).length,
      0
    );

  const lockedSubSubcategoryCount =
    categories.reduce(
      (total, category) =>
        total +
        (
          category.subcategories ||
          []
        ).reduce(
          (
            subTotal,
            subcategory
          ) =>
            subTotal +
            (
              subcategory
                .subSubcategories ||
              []
            ).filter(
              (item) =>
                item.isLocked
            ).length,
          0
        ),
      0
    );

  /* =======================================================
     CONTEXT VALUE
  ======================================================= */

  const value = useMemo(
    () => ({
      /* -----------------------------------------------
         DATA
      ----------------------------------------------- */

      categories,
      setCategories,

      filteredCategories,

      subcategories,
      filteredSubcategories,

      subSubcategories,
      filteredSubSubcategories,

      /* -----------------------------------------------
         SELECTED
      ----------------------------------------------- */

      selectedCategoryId,
      selectedSubcategoryId,
      selectedSubSubcategoryId,

      selectedCategory,
      selectedSubcategory,
      selectedSubSubcategory,

      selectedHierarchy,
      hierarchyLabel,

      /* -----------------------------------------------
         SEARCH
      ----------------------------------------------- */

      categorySearch,
      setCategorySearch,

      subcategorySearch,
      setSubcategorySearch,

      subSubcategorySearch,
      setSubSubcategorySearch,

      /* -----------------------------------------------
         SELECT
      ----------------------------------------------- */

      selectCategory,
      selectSubcategory,
      selectSubSubcategory,

      /* -----------------------------------------------
         CREATE
      ----------------------------------------------- */

      addCategory,
      addSubcategory,
      addSubSubcategory,

      /* -----------------------------------------------
         UPDATE
      ----------------------------------------------- */

      updateCategory,
      updateSubcategory,
      updateSubSubcategory,

      /* -----------------------------------------------
         DELETE
      ----------------------------------------------- */

      deleteCategory,
      deleteSubcategory,
      deleteSubSubcategory,

      /* -----------------------------------------------
         PRODUCT LOCK SYSTEM
      ----------------------------------------------- */

      lockCategoryHierarchy,
      unlockCategoryHierarchy,

      /* -----------------------------------------------
         PERMISSIONS
      ----------------------------------------------- */

      canModifyItem,
      getItemPermission,

      /* -----------------------------------------------
         GETTERS
      ----------------------------------------------- */

      getCategoryById,
      getSubcategoryById,
      getSubSubcategoryById,
      getCategoryHierarchy,

      /* -----------------------------------------------
         RESET
      ----------------------------------------------- */

      resetSelection,
      resetFromCategory,
      resetFromSubcategory,

      /* -----------------------------------------------
         COUNTS
      ----------------------------------------------- */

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

  /* =======================================================
     PROVIDER
  ======================================================= */

  return (
    <CategoryContext.Provider
      value={value}
    >
      {children}
    </CategoryContext.Provider>
  );
};

/* =========================================================
   HOOK
========================================================= */

export const useCategory = () => {
  const context =
    useContext(CategoryContext);

  if (!context) {
    throw new Error(
      "useCategory must be used inside CategoryProvider"
    );
  }

  return context;
};

export default CategoryContext;