"use strict";

import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { createPortal } from "react-dom";

import { useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";

import "bootstrap-icons/font/bootstrap-icons.css";

import { useSeller } from "../../../../contexts/seller/SellerContext";

import {
  fetchRootCategories,
  fetchCategoryChildren,
  deleteCategory as deleteCategoryThunk,
  clearCategoryError,
  clearCategoryMessage,
  resetCategoryState,
  selectRootCategories,
  selectRootCategoriesLoaded,
  selectChildrenMap,
  selectChildrenLoadingMap,
  selectCategoryLoading,
  selectDeleteLoading,
  selectCategoryError,
  selectCategoryMessage,
} from "../../../../redux/seller/categorySlice";

import {
  getId,
  normalizeId,
  getName,
  getDescription,
  getStatus,
  getMappedChildren,
} from "../components/categoryHelpers";

import CategoryPageHeader from "../components/sellercategories/CategoryPageHeader";
import CategoryBreadcrumb from "../components/sellercategories/CategoryBreadcrumb";
import CategoryStats from "../components/sellercategories/CategoryStats";
import CategoryLevelNavigation from "../components/sellercategories/CategoryLevelNavigation";
import CategoryParentBanner from "../components/sellercategories/CategoryParentBanner";
import CategoryToolbar from "../components/sellercategories/CategoryToolbar";
import CategoryResultBar from "../components/sellercategories/CategoryResultBar";
import CategoryLoading from "../components/sellercategories/CategoryLoading";
import CategoryEmptyState from "../components/sellercategories/CategoryEmptyState";
import CategoryTable from "../components/sellercategories/CategoryTable";
import CategoryCardGrid from "../components/sellercategories/CategoryCardGrid";
import CategoryTree from "../components/sellercategories/CategoryTree";

/* =========================================================
   CONSTANTS
========================================================= */

const DEFAULT_VIEW_MODE = "table";
const MOBILE_BREAKPOINT = 1024;
const PRELOAD_DELAY = 250;
const CHILDREN_CONCURRENCY = 4;

/* =========================================================
   CONCURRENCY LIMITER
========================================================= */

const runWithConcurrency = async (tasks, limit = CHILDREN_CONCURRENCY) => {
  if (!Array.isArray(tasks) || tasks.length === 0) return;

  const queue = tasks.slice();
  const workerCount = Math.min(Math.max(1, limit), queue.length);

  const workers = Array.from({ length: workerCount }, async () => {
    while (queue.length > 0) {
      const task = queue.shift();
      if (typeof task !== "function") continue;
      try {
        await task();
      } catch {
        /* one failed preload must not stop the others */
      }
    }
  });

  await Promise.all(workers);
};

/* =========================================================
   CONDITION ERROR DETECTOR
========================================================= */

const isConditionError = (error) =>
  error?.name === "ConditionError" ||
  (typeof error?.message === "string" &&
    error.message.includes("condition callback returning false")) ||
  error?.meta?.condition === true;

/* =========================================================
   HIERARCHY URL BUILDER
========================================================= */

const buildHierarchyUrl = (basePath, params = {}) => {
  const search = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    const normalized = normalizeId(value);
    if (normalized) search.set(key, normalized);
  });

  const query = search.toString();
  return query ? `${basePath}?${query}` : basePath;
};

/* =========================================================
   LEVEL CONFIG
========================================================= */

const LEVEL_CONFIG = Object.freeze({
  categories: Object.freeze({
    label: "Categories",
    singular: "Category",
    icon: "bi-grid-3x3-gap-fill",
    addLabel: "Add New Category",
  }),

  subcategories: Object.freeze({
    label: "Sub Categories",
    singular: "Sub Category",
    icon: "bi-diagram-2-fill",
    addLabel: "Add New Sub Category",
  }),

  subsubcategories: Object.freeze({
    label: "Sub Sub Categories",
    singular: "Sub Sub Category",
    icon: "bi-diagram-3-fill",
    addLabel: "Add New Sub Sub Category",
  }),
});

/* =========================================================
   SELLER CATEGORIES
========================================================= */

const SellerCategories = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch();

  /* =======================================================
     SELLER CONTEXT
  ======================================================= */

  const sellerContext = useSeller();

  const {
    isSellerLoggedIn,
    hasAdministrativeAccess,
    isCreatedBySeller,
    isItemLocked,
  } = sellerContext;

  const seller =
    sellerContext?.seller ??
    sellerContext?.currentSeller ??
    sellerContext?.sellerData ??
    null;

  const sellerId = normalizeId(
    seller?.id ??
      seller?.sellerId ??
      seller?._id ??
      sellerContext?.sellerId ??
      sellerContext?.currentSellerId
  );

  /* =======================================================
     REDUX
  ======================================================= */

  const rootCategories = useSelector(selectRootCategories);
  const rootCategoriesLoaded = useSelector(selectRootCategoriesLoaded);
  const childrenMap = useSelector(selectChildrenMap);
  const childrenLoadingMap = useSelector(selectChildrenLoadingMap);
  const loading = useSelector(selectCategoryLoading);
  const deleteLoading = useSelector(selectDeleteLoading);
  const categoryError = useSelector(selectCategoryError);
  const categoryMessage = useSelector(selectCategoryMessage);

  /* =======================================================
     SAFE DISPATCH
  ======================================================= */

  const safeDispatchThunk = useCallback(
    async (thunkAction) => {
      try {
        const result = await dispatch(thunkAction).unwrap();
        return { ok: true, result };
      } catch (error) {
        if (isConditionError(error)) {
          return { ok: true, skipped: true };
        }
        throw error;
      }
    },
    [dispatch]
  );

  /* =======================================================
     LOCAL STATE
  ======================================================= */

  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [statusFilter, setStatusFilter] = useState("all");

  const [viewMode, setViewMode] = useState(() => {
    if (typeof window === "undefined") return DEFAULT_VIEW_MODE;
    return window.innerWidth < MOBILE_BREAKPOINT ? "card" : "table";
  });

  const [activeLevel, setActiveLevel] = useState("categories");
  const [selectedCategoryId, setSelectedCategoryId] = useState(null);
  const [selectedSubcategoryId, setSelectedSubcategoryId] = useState(null);

  /* =======================================================
     REFS
  ======================================================= */

  const requestedChildrenRef = useRef(new Set());
  const previousSellerIdRef = useRef(null);
  const rootPreloadRef = useRef(false);
  const preloadTimerRef = useRef(null);

  /* =======================================================
     RESET LOCAL VIEW
  ======================================================= */

  const resetLocalCategoryView = useCallback(() => {
    requestedChildrenRef.current.clear();
    rootPreloadRef.current = false;

    if (preloadTimerRef.current) {
      clearTimeout(preloadTimerRef.current);
      preloadTimerRef.current = null;
    }

    setSelectedCategoryId(null);
    setSelectedSubcategoryId(null);
    setActiveLevel("categories");
    setSearch("");
    setStatusFilter("all");
  }, []);

  /* =======================================================
     RESPONSIVE VIEW MODE
  ======================================================= */

  useEffect(() => {
    if (typeof window === "undefined") return undefined;

    const handleResize = () => {
      setViewMode((currentMode) => {
        if (currentMode === "tree") return currentMode;
        const shouldUseCard = window.innerWidth < MOBILE_BREAKPOINT;
        if (shouldUseCard && currentMode !== "card") return "card";
        if (!shouldUseCard && currentMode !== "table") return "table";
        return currentMode;
      });
    };

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  /* =======================================================
     INITIAL LOAD / SELLER CHANGE
  ======================================================= */

  useEffect(() => {
    if (!isSellerLoggedIn) {
      previousSellerIdRef.current = null;
      // Clearing local selections is required when the authenticated session ends.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      resetLocalCategoryView();
      dispatch(resetCategoryState());
      dispatch(clearCategoryError());
      dispatch(clearCategoryMessage());
      return;
    }

    if (!sellerId) return;

    const previousSellerId = previousSellerIdRef.current;
    const sellerChanged =
      previousSellerId !== null && previousSellerId !== sellerId;

    if (sellerChanged) {
      // A new seller must not retain the previous seller's selected hierarchy.
      resetLocalCategoryView();
      dispatch(resetCategoryState());
      dispatch(clearCategoryError());
      dispatch(clearCategoryMessage());

      previousSellerIdRef.current = sellerId;
      safeDispatchThunk(fetchRootCategories()).catch(() => {});
      return;
    }

    previousSellerIdRef.current = sellerId;

    if (!rootCategoriesLoaded) {
      safeDispatchThunk(fetchRootCategories()).catch(() => {});
    }
  }, [
    dispatch,
    isSellerLoggedIn,
    sellerId,
    rootCategoriesLoaded,
    resetLocalCategoryView,
    safeDispatchThunk,
  ]);

  /* =======================================================
     LOAD CHILDREN
  ======================================================= */

  const loadChildren = useCallback(
    async (parentId, options = {}) => {
      const normalizedId = normalizeId(parentId);
      if (!normalizedId) return false;

      const force = options?.force === true;

      if (!force && requestedChildrenRef.current.has(normalizedId)) {
        return true;
      }

      requestedChildrenRef.current.add(normalizedId);

      try {
        await safeDispatchThunk(fetchCategoryChildren(normalizedId));
        return true;
      } catch (error) {
        requestedChildrenRef.current.delete(normalizedId);
        console.error("Load category children error:", error);
        return false;
      }
    },
    [safeDispatchThunk]
  );

  /* =======================================================
     ALL SUBCATEGORIES
  ======================================================= */

  const allSubcategories = useMemo(() => {
    if (rootCategories.length === 0) return [];

    const result = [];

    for (const category of rootCategories) {
      const categoryId = getId(category);
      if (!categoryId) continue;

      const children = getMappedChildren(childrenMap, categoryId);
      if (children.length === 0) continue;

      const parentName = getName(category);

      for (const subcategory of children) {
        result.push({
          ...subcategory,
          parentCategory: category,
          parentCategoryId: categoryId,
          parentCategoryName: parentName,
        });
      }
    }

    return result;
  }, [rootCategories, childrenMap]);

  /* =======================================================
     ALL SUB-SUBCATEGORIES
  ======================================================= */

  const allSubSubcategories = useMemo(() => {
    if (allSubcategories.length === 0) return [];

    const result = [];

    for (const subcategory of allSubcategories) {
      const subcategoryId = getId(subcategory);
      if (!subcategoryId) continue;

      const children = getMappedChildren(childrenMap, subcategoryId);
      if (children.length === 0) continue;

      const parentSubcategoryName = getName(subcategory);

      for (const subSubcategory of children) {
        result.push({
          ...subSubcategory,
          parentCategory: subcategory.parentCategory,
          parentCategoryId: subcategory.parentCategoryId,
          parentCategoryName: subcategory.parentCategoryName,
          parentSubcategory: subcategory,
          parentSubcategoryId: subcategoryId,
          parentSubcategoryName: parentSubcategoryName,
        });
      }
    }

    return result;
  }, [allSubcategories, childrenMap]);

  /* =======================================================
     ROOT CHILDREN BACKGROUND PRELOAD
  ======================================================= */

  useEffect(() => {
    if (!isSellerLoggedIn) {
      rootPreloadRef.current = false;
      return undefined;
    }

    if (rootCategories.length === 0) return undefined;
    if (rootPreloadRef.current) return undefined;

    rootPreloadRef.current = true;

    if (preloadTimerRef.current) clearTimeout(preloadTimerRef.current);

    preloadTimerRef.current = setTimeout(() => {
      const tasks = rootCategories
        .map((category) => normalizeId(getId(category)))
        .filter(Boolean)
        .map((id) => () => loadChildren(id));

      runWithConcurrency(tasks, CHILDREN_CONCURRENCY);
      preloadTimerRef.current = null;
    }, PRELOAD_DELAY);

    return () => {
      if (preloadTimerRef.current) {
        clearTimeout(preloadTimerRef.current);
        preloadTimerRef.current = null;
      }
    };
  }, [isSellerLoggedIn, rootCategories, loadChildren]);

  useEffect(() => {
    if (viewMode !== "tree" || allSubcategories.length === 0) return;

    const tasks = allSubcategories
      .map((subcategory) => normalizeId(getId(subcategory)))
      .filter(Boolean)
      .map((id) => () => loadChildren(id));

    runWithConcurrency(tasks, CHILDREN_CONCURRENCY);
  }, [viewMode, allSubcategories, loadChildren]);

  /* =======================================================
     SELECTED CATEGORY
  ======================================================= */

  const selectedCategory = useMemo(() => {
    const normalizedId = normalizeId(selectedCategoryId);
    if (!normalizedId) return null;

    for (const item of rootCategories) {
      if (normalizeId(getId(item)) === normalizedId) return item;
    }

    return null;
  }, [rootCategories, selectedCategoryId]);

  /* =======================================================
     SELECTED SUBCATEGORY
  ======================================================= */

  const selectedSubcategory = useMemo(() => {
    const normalizedId = normalizeId(selectedSubcategoryId);
    if (!normalizedId) return null;

    for (const item of allSubcategories) {
      if (normalizeId(getId(item)) === normalizedId) return item;
    }

    return null;
  }, [allSubcategories, selectedSubcategoryId]);

  /* =======================================================
     PERMISSION
  ======================================================= */

  const getPermission = useCallback(
    (item) => {
      const admin = Boolean(hasAdministrativeAccess);

      const locked =
        typeof isItemLocked === "function"
          ? Boolean(isItemLocked(item))
          : Boolean(item?.isLocked === true || item?.isLocked === "true");

      const creator =
        typeof isCreatedBySeller === "function"
          ? Boolean(isCreatedBySeller(item))
          : false;

      if (admin) {
        return {
          canEdit: true,
          canDelete: true,
          locked,
          reason: "Administrator has full control.",
        };
      }

      if (locked) {
        return {
          canEdit: false,
          canDelete: false,
          locked: true,
          reason: "This category is locked because it is used by a product.",
        };
      }

      if (creator) {
        return { canEdit: true, canDelete: true, locked: false, reason: "" };
      }

      return {
        canEdit: false,
        canDelete: false,
        locked: false,
        reason: "Only the creator can edit or delete this item.",
      };
    },
    [hasAdministrativeAccess, isCreatedBySeller, isItemLocked]
  );

  /* =======================================================
     CURRENT DATA
  ======================================================= */

  const currentData = useMemo(() => {
    if (activeLevel === "categories") return rootCategories;

    if (activeLevel === "subcategories") {
      if (selectedCategory) {
        const id = getId(selectedCategory);
        const children = getMappedChildren(childrenMap, id);
        if (children.length === 0) return [];

        const parentName = getName(selectedCategory);

        return children.map((item) => ({
          ...item,
          parentCategory: selectedCategory,
          parentCategoryId: id,
          parentCategoryName: parentName,
        }));
      }

      return allSubcategories;
    }

    if (selectedSubcategory) {
      const id = getId(selectedSubcategory);
      const children = getMappedChildren(childrenMap, id);
      if (children.length === 0) return [];

      return children.map((item) => ({
        ...item,
        parentCategory: selectedSubcategory.parentCategory,
        parentCategoryId: selectedSubcategory.parentCategoryId,
        parentCategoryName: selectedSubcategory.parentCategoryName,
        parentSubcategory: selectedSubcategory,
        parentSubcategoryId: id,
        parentSubcategoryName: getName(selectedSubcategory),
      }));
    }

    return allSubSubcategories;
  }, [
    activeLevel,
    rootCategories,
    selectedCategory,
    selectedSubcategory,
    childrenMap,
    allSubcategories,
    allSubSubcategories,
  ]);

  /* =======================================================
     STATISTICS
  ======================================================= */

  const statistics = useMemo(() => {
    let activeCategories = 0;
    let activeSubcategories = 0;
    let activeSubSubcategories = 0;

    for (const item of rootCategories) {
      if (getStatus(item) === "active") activeCategories++;
    }
    for (const item of allSubcategories) {
      if (getStatus(item) === "active") activeSubcategories++;
    }
    for (const item of allSubSubcategories) {
      if (getStatus(item) === "active") activeSubSubcategories++;
    }

    return {
      categories: rootCategories.length,
      subcategories: allSubcategories.length,
      subSubcategories: allSubSubcategories.length,
      activeCategories,
      activeSubcategories,
      activeSubSubcategories,
    };
  }, [rootCategories, allSubcategories, allSubSubcategories]);

  /* =======================================================
     FILTERED DATA
  ======================================================= */

  const filteredData = useMemo(() => {
    const query =
      typeof deferredSearch === "string"
        ? deferredSearch.trim().toLowerCase()
        : "";

    const hasSearch = query.length > 0;
    const hasStatusFilter = statusFilter !== "all";

    if (!hasSearch && !hasStatusFilter) return currentData;

    return currentData.filter((item) => {
      if (hasSearch) {
        const name = getName(item);
        const description = getDescription(item);
        const parentCategoryName = item?.parentCategoryName;
        const parentSubcategoryName = item?.parentSubcategoryName;

        const matchesSearch =
          String(name ?? "").toLowerCase().includes(query) ||
          String(description ?? "").toLowerCase().includes(query) ||
          String(parentCategoryName ?? "").toLowerCase().includes(query) ||
          String(parentSubcategoryName ?? "").toLowerCase().includes(query);

        if (!matchesSearch) return false;
      }

      if (hasStatusFilter && getStatus(item) !== statusFilter) return false;

      return true;
    });
  }, [currentData, deferredSearch, statusFilter]);

  /* =======================================================
     LEVEL CONFIG
  ======================================================= */

  const levelConfig =
    LEVEL_CONFIG[activeLevel] ?? LEVEL_CONFIG.categories;

  const headerIcon = levelConfig.icon;

  const tierIndex =
    activeLevel === "categories" ? 1 : activeLevel === "subcategories" ? 2 : 3;

  /* =======================================================
     NAVIGATION
  ======================================================= */

  const goManagement = useCallback(() => {
    navigate("/seller/categories/manage");
  }, [navigate]);

  /* -------------------------------------------------------
     ADD NEW CATEGORY
     URL: /seller/categories/add
  ------------------------------------------------------- */

  const goAddCategory = useCallback(() => {
    navigate("/seller/categories/add");
  }, [navigate]);

  /* -------------------------------------------------------
     ADD NEW SUB CATEGORY
     URL: /seller/categories/subcategory/add
          ?parentCategoryId=<CATEGORY_ID>   (optional)

     FIX: always navigates. If a parent category is
     selected, its ID is passed as a hint. Otherwise the
     add form's own parent picker handles selection.
  ------------------------------------------------------- */

  const goAddSubcategory = useCallback(
    (category = selectedCategory) => {
      const parentCategoryId = getId(category);

      navigate(
        buildHierarchyUrl("/seller/categories/subcategory/add", {
          parentCategoryId,
        })
      );
    },
    [navigate, selectedCategory]
  );

  /* -------------------------------------------------------
     ADD NEW SUB SUB CATEGORY
     URL: /seller/categories/sub-subcategory/add
          ?parentSubcategoryId=<SUB_ID>     (optional)
          &parentCategoryId=<CATEGORY_ID>   (optional)

     FIX: always navigates. Parent IDs are passed only as
     hints when available; the add form handles selection.
  ------------------------------------------------------- */

  const goAddSubSubcategory = useCallback(
    (subcategory = selectedSubcategory) => {
      const parentSubcategoryId = getId(subcategory);
      const parentCategoryId = normalizeId(
        subcategory?.parentCategoryId ?? subcategory?.parentId
      );

      navigate(
        buildHierarchyUrl("/seller/categories/sub-subcategory/add", {
          parentSubcategoryId,
          parentCategoryId,
        })
      );
    },
    [navigate, selectedSubcategory]
  );

  const addTreeChild = useCallback(
    (item, level) => {
      if (level === 1) goAddSubcategory(item);
      else if (level === 2) goAddSubSubcategory(item);
    },
    [goAddSubcategory, goAddSubSubcategory]
  );

  /* -------------------------------------------------------
     ADD CURRENT LEVEL
  ------------------------------------------------------- */

  const goAddCurrentLevel = useCallback(() => {
    if (activeLevel === "categories") return goAddCategory();
    if (activeLevel === "subcategories") return goAddSubcategory();
    return goAddSubSubcategory();
  }, [
    activeLevel,
    goAddCategory,
    goAddSubcategory,
    goAddSubSubcategory,
  ]);

  /* =======================================================
     DETAILS
  ======================================================= */

  const goDetails = useCallback(
    (item, targetLevel = activeLevel) => {
      const id = getId(item);
      if (!id) return;

      if (targetLevel === "categories") {
        navigate(
          `/seller/categories/details/category/${encodeURIComponent(id)}`
        );
        return;
      }

      if (targetLevel === "subcategories") {
        navigate(
          `/seller/categories/details/subcategory/${encodeURIComponent(id)}`
        );
        return;
      }

      navigate(
        `/seller/categories/details/sub-subcategory/${encodeURIComponent(id)}`
      );
    },
    [activeLevel, navigate]
  );

  /* =======================================================
     EDIT
  ======================================================= */

  const goEdit = useCallback(
    (item, targetLevel = activeLevel) => {
      const permission = getPermission(item);
      if (!permission.canEdit) return;

      const id = getId(item);
      if (!id) return;

      if (targetLevel === "categories") {
        navigate(`/seller/categories/edit/${encodeURIComponent(id)}`);
        return;
      }

      if (targetLevel === "subcategories") {
        navigate(
          `/seller/categories/subcategory/edit/${encodeURIComponent(id)}`
        );
        return;
      }

      navigate(
        `/seller/categories/sub-subcategory/edit/${encodeURIComponent(id)}`
      );
    },
    [activeLevel, getPermission, navigate]
  );

  /* =======================================================
     DELETE
  ======================================================= */

  const handleDelete = useCallback(
    async (item, targetLevel = activeLevel) => {
      const permission = getPermission(item);
      if (!permission.canDelete) return;

      const id = getId(item);
      const name = getName(item);
      if (!id) return;

      const children = getMappedChildren(childrenMap, id);
      let message = `Are you sure you want to delete "${name}"?`;

      if (children.length > 0) {
        const childLabel =
          targetLevel === "categories"
            ? "subcategories"
            : "sub-subcategories";

        message =
          `"${name}" contains ${children.length} ${childLabel}.\n\n` +
          `Deleting this item may affect its child hierarchy.\n\n` +
          `Do you want to continue?`;
      }

      if (typeof window !== "undefined" && !window.confirm(message)) return;

      try {
        await dispatch(deleteCategoryThunk(id)).unwrap();

        const normalizedId = normalizeId(id);
        requestedChildrenRef.current.delete(normalizedId);

        if (targetLevel === "subcategories" && selectedCategory) {
          requestedChildrenRef.current.delete(
            normalizeId(getId(selectedCategory))
          );
        }

        if (targetLevel === "subsubcategories" && selectedSubcategory) {
          requestedChildrenRef.current.delete(
            normalizeId(getId(selectedSubcategory))
          );
        }

        rootPreloadRef.current = false;

        if (targetLevel === "categories") {
          setSelectedCategoryId(null);
          setSelectedSubcategoryId(null);
        }

        if (targetLevel === "subcategories") {
          setSelectedSubcategoryId(null);
        }

        await safeDispatchThunk(fetchRootCategories());

        if (targetLevel === "subcategories" && selectedCategory) {
          await loadChildren(getId(selectedCategory), { force: true });
        }

        if (targetLevel === "subsubcategories" && selectedSubcategory) {
          await loadChildren(getId(selectedSubcategory), { force: true });
        }
      } catch (error) {
        console.error("Delete category error:", error);
      }
    },
    [
      activeLevel,
      childrenMap,
      dispatch,
      getPermission,
      loadChildren,
      safeDispatchThunk,
      selectedCategory,
      selectedSubcategory,
    ]
  );

  const handleViewModeChange = useCallback((mode) => {
    setViewMode(mode);
    if (mode === "tree") {
      setActiveLevel("categories");
      setSelectedCategoryId(null);
      setSelectedSubcategoryId(null);
    }
  }, []);

  /* =======================================================
     OPEN CATEGORY CHILDREN
  ======================================================= */

  const openCategoryChildren = useCallback(
    (category) => {
      const id = getId(category);
      if (!id) return;

      setSelectedCategoryId(id);
      setSelectedSubcategoryId(null);
      setSearch("");
      setStatusFilter("all");
      setActiveLevel("subcategories");

      loadChildren(id);
    },
    [loadChildren]
  );

  /* =======================================================
     OPEN SUBCATEGORY CHILDREN
  ======================================================= */

  const openSubcategoryChildren = useCallback(
    (subcategory) => {
      const id = getId(subcategory);
      if (!id) return;

      setSelectedSubcategoryId(id);
      setSearch("");
      setStatusFilter("all");
      setActiveLevel("subsubcategories");

      loadChildren(id);
    },
    [loadChildren]
  );

  /* =======================================================
     ITEM CLICK
  ======================================================= */

  const handleItemClick = useCallback(
    (item) => {
      if (activeLevel === "categories") return openCategoryChildren(item);
      if (activeLevel === "subcategories") return openSubcategoryChildren(item);
      return goDetails(item);
    },
    [
      activeLevel,
      goDetails,
      openCategoryChildren,
      openSubcategoryChildren,
    ]
  );

  /* =======================================================
     LEVEL CHANGE
  ======================================================= */

  const changeLevel = useCallback(
    (level) => {
      if (!LEVEL_CONFIG[level]) return;

      if (level === "categories") {
        setSelectedCategoryId(null);
        setSelectedSubcategoryId(null);
      } else if (level === "subcategories") {
        setSelectedSubcategoryId(null);
      }

      setSearch("");
      setStatusFilter("all");
      setActiveLevel(level);

      if (level === "subcategories") {
        if (selectedCategory) {
          loadChildren(getId(selectedCategory));
        } else {
          const tasks = rootCategories
            .map((category) => normalizeId(getId(category)))
            .filter(Boolean)
            .filter((id) => !requestedChildrenRef.current.has(id))
            .map((id) => () => loadChildren(id));

          if (tasks.length > 0) {
            runWithConcurrency(tasks, CHILDREN_CONCURRENCY);
          }
        }
      }

      if (level === "subsubcategories") {
        if (selectedSubcategory) {
          loadChildren(getId(selectedSubcategory));
        } else {
          const tasks = allSubcategories
            .map((subcategory) => normalizeId(getId(subcategory)))
            .filter(Boolean)
            .filter((id) => !requestedChildrenRef.current.has(id))
            .map((id) => () => loadChildren(id));

          if (tasks.length > 0) {
            runWithConcurrency(tasks, CHILDREN_CONCURRENCY);
          }
        }
      }
    },
    [
      loadChildren,
      selectedCategory,
      selectedSubcategory,
      rootCategories,
      allSubcategories,
    ]
  );

  /* =======================================================
     BACK
  ======================================================= */

  const goBackLevel = useCallback(() => {
    if (activeLevel === "subsubcategories") {
      setActiveLevel("subcategories");
      setSelectedSubcategoryId(null);
      setSearch("");
      setStatusFilter("all");
      return;
    }

    if (activeLevel === "subcategories") {
      setActiveLevel("categories");
      setSelectedCategoryId(null);
      setSelectedSubcategoryId(null);
      setSearch("");
      setStatusFilter("all");
    }
  }, [activeLevel]);

  /* =======================================================
     ERROR MESSAGE
  ======================================================= */

  const displayError = useMemo(() => {
    if (typeof categoryError === "string") return categoryError;
    if (categoryError?.message) return categoryError.message;
    return null;
  }, [categoryError]);

  /* =======================================================
     PARENT NAME
  ======================================================= */

  const currentParentName =
    activeLevel === "subcategories"
      ? selectedCategory
        ? getName(selectedCategory)
        : "All Categories"
      : selectedSubcategory
        ? getName(selectedSubcategory)
        : "All Sub Categories";

  /* =======================================================
     LOADING STATE
  ======================================================= */

  const initialLoading = Boolean(loading) && currentData.length === 0;

  const statusModal = useMemo(() => {
    if (displayError) {
      return { open: true, type: "error", message: displayError };
    }

    if (categoryMessage) {
      return { open: true, type: "success", message: categoryMessage };
    }

    return { open: false, type: null, message: "" };
  }, [displayError, categoryMessage]);

  /* =======================================================
     CLOSE STATUS MODAL
  ======================================================= */

  const closeStatusModal = useCallback(() => {
    dispatch(clearCategoryError());
    dispatch(clearCategoryMessage());
  }, [dispatch]);

  /* =======================================================
     CLEANUP
  ======================================================= */

  useEffect(() => {
    return () => {
      if (preloadTimerRef.current) {
        clearTimeout(preloadTimerRef.current);
        preloadTimerRef.current = null;
      }
    };
  }, []);

  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <>
      <main
        className="
          relative min-h-screen min-h-dvh w-full overflow-x-clip
          bg-[#f8f6ef] text-[#17233c]
          px-3 py-4
          min-[375px]:px-4 min-[375px]:py-5
          min-[480px]:px-5
          sm:px-6 sm:py-6
          md:px-7
          lg:px-8 lg:py-8
          xl:px-9
          2xl:px-10 2xl:py-10
          min-[1920px]:px-12 min-[1920px]:py-12
          min-[2560px]:px-16
          min-[3840px]:px-20
        "
      >
        <div className="relative z-10 mx-auto w-full max-w-[2560px]">
          <CategoryPageHeader
            levelConfig={levelConfig}
            onManagement={goManagement}
            onAdd={goAddCurrentLevel}
          />

          <div className="mt-4 sm:mt-5">
            <CategoryBreadcrumb
              activeLevel={activeLevel}
              selectedCategory={selectedCategory}
              selectedSubcategory={selectedSubcategory}
              onChangeLevel={changeLevel}
            />
          </div>

          {activeLevel !== "categories" && (
            <button
              type="button"
              onClick={goBackLevel}
              aria-label={
                activeLevel === "subcategories"
                  ? "Back to categories"
                  : "Back to sub categories"
              }
              className="
                mt-3 inline-flex min-h-10 max-w-full
                items-center gap-2 rounded-xl
                border border-[#e6e2d6] bg-white px-3 py-2.5
                text-xs font-black text-[#071d49]
                shadow-[0_3px_10px_rgba(7,21,47,0.04)]
                transition-[transform,border-color,background-color]
                duration-150
                hover:-translate-x-0.5 hover:border-[#d4af37] hover:bg-[#fffdf7]
                active:scale-[0.98]
                focus-visible:outline-none focus-visible:ring-2
                focus-visible:ring-[#d4af37] focus-visible:ring-offset-2
                motion-reduce:transform-none motion-reduce:transition-none
                sm:mt-4 sm:px-3.5
              "
            >
              <i className="bi bi-arrow-left" aria-hidden="true" />
              <span>Back</span>
              <span
                className="
                  hidden border-l border-[#e6e2d6] pl-2
                  font-medium text-[#666666] min-[420px]:inline
                "
              >
                {activeLevel === "subcategories"
                  ? "Categories"
                  : "Sub Categories"}
              </span>
            </button>
          )}

          <div className="mt-5 sm:mt-6 lg:mt-7">
            <CategoryStats statistics={statistics} />
          </div>

          <div className="mt-1 sm:mt-2">
            <CategoryLevelNavigation
              activeLevel={activeLevel}
              statistics={statistics}
              onChangeLevel={changeLevel}
            />
          </div>

          <section
            aria-label={`${levelConfig.label} management`}
            className="
              relative mt-5 min-w-0 overflow-hidden
              rounded-2xl border border-[#e6e2d6] bg-white
              shadow-[0_8px_24px_rgba(7,21,47,0.06)]
              sm:mt-6 sm:rounded-3xl
              lg:shadow-[0_10px_30px_rgba(7,21,47,0.07)]
            "
          >
            <span
              aria-hidden="true"
              className="
                pointer-events-none absolute left-3 top-3 z-20 h-3 w-3
                rounded-tl-md border-l-2 border-t-2 border-[#d4af37]/60
              "
            />

            <span
              aria-hidden="true"
              className="
                pointer-events-none absolute bottom-3 right-3 z-20 h-3 w-3
                rounded-br-md border-b-2 border-r-2 border-[#d4af37]/60
              "
            />

            <header
              className="
                relative overflow-hidden border-b border-white/10
                bg-gradient-to-br from-[#071d49] via-[#071d49] to-[#07152f]
                p-3.5 min-[375px]:p-4 min-[480px]:p-5
                sm:p-6 lg:p-7 2xl:p-8
              "
            >
              <div
                aria-hidden="true"
                className="
                  pointer-events-none absolute inset-x-0 bottom-0 h-px
                  bg-gradient-to-r from-transparent via-[#d4af37]/70 to-transparent
                "
              />

              <span
                aria-hidden="true"
                className="
                  absolute right-4 top-4 z-20 hidden items-center gap-1.5
                  rounded-full border border-[#d4af37]/40 bg-[#07152f]/60
                  px-2.5 py-1 text-[9px] font-black uppercase tracking-[0.14em]
                  text-[#d4af37] sm:inline-flex
                "
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#d4af37]" />
                Tier {tierIndex} / 3
              </span>

              <div
                className="
                  relative z-10 flex flex-col gap-4
                  sm:flex-row sm:items-center sm:justify-between
                "
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div
                    className="
                      flex h-11 w-11 shrink-0 items-center justify-center rounded-xl
                      border border-[#d4af37]/25 bg-white/10 text-[#d4af37]
                      transition-transform duration-150 hover:scale-[1.02]
                      sm:h-12 sm:w-12 lg:h-[3.25rem] lg:w-[3.25rem]
                    "
                  >
                    <i
                      className={`bi ${headerIcon} text-sm min-[375px]:text-base sm:text-lg`}
                      aria-hidden="true"
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className="h-px w-3 shrink-0 bg-[#d4af37]/70"
                      />
                      <span
                        className="
                          truncate text-[8px] font-black uppercase
                          tracking-[0.18em] text-[#d4af37]
                          min-[375px]:text-[9px] sm:text-[10px]
                        "
                      >
                        Current View
                      </span>
                    </div>

                    <h2
                      className="
                        mt-0.5 truncate text-base font-black leading-tight
                        text-white min-[375px]:text-lg sm:text-xl lg:text-2xl
                      "
                    >
                      {levelConfig.label}
                    </h2>
                  </div>

                  <div
                    aria-label={`${filteredData.length} items`}
                    className="
                      hidden min-h-8 min-w-8 shrink-0 items-center justify-center
                      rounded-full border border-white/10 bg-white/10 px-2.5
                      text-[10px] font-black text-white
                      min-[420px]:flex sm:min-h-9 sm:min-w-9 sm:text-xs
                    "
                  >
                    {filteredData.length}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={goAddCurrentLevel}
                  className="
                    inline-flex min-h-11 w-full items-center justify-center
                    gap-2 rounded-xl bg-[#d4af37] px-4 text-[11px] font-black
                    text-[#071d49] shadow-[0_5px_14px_rgba(212,175,55,0.16)]
                    transition-[transform,background-color] duration-150
                    hover:-translate-y-0.5 hover:bg-white active:scale-[0.98]
                    focus-visible:outline-none focus-visible:ring-2
                    focus-visible:ring-white focus-visible:ring-offset-2
                    focus-visible:ring-offset-[#071d49]
                    motion-reduce:transform-none motion-reduce:transition-none
                    sm:min-h-12 sm:w-auto sm:min-w-[190px] sm:px-5 sm:text-xs
                  "
                >
                  <i className="bi bi-plus-lg" aria-hidden="true" />
                  <span className="truncate">{levelConfig.addLabel}</span>
                </button>
              </div>
            </header>

            <CategoryParentBanner
              activeLevel={activeLevel}
              currentParentName={currentParentName}
            />

            <CategoryToolbar
              search={search}
              setSearch={setSearch}
              statusFilter={statusFilter}
              setStatusFilter={setStatusFilter}
              viewMode={viewMode}
              setViewMode={handleViewModeChange}
              levelConfig={levelConfig}
            />

            <CategoryResultBar
              filteredCount={filteredData.length}
              currentCount={currentData.length}
              levelConfig={levelConfig}
              search={search}
              clearSearch={() => setSearch("")}
            />

            <div className="relative min-w-0">
              {initialLoading ? (
                <CategoryLoading />
              ) : viewMode === "tree" ? (
                <CategoryTree
                  categories={rootCategories}
                  childrenMap={childrenMap}
                  childrenLoading={childrenLoadingMap}
                  search={deferredSearch}
                  statusFilter={statusFilter}
                  getPermission={getPermission}
                  onLoadChildren={loadChildren}
                  onDetails={goDetails}
                  onEdit={goEdit}
                  onDelete={handleDelete}
                  onAddChild={addTreeChild}
                />
              ) : filteredData.length === 0 ? (
                <CategoryEmptyState
                  search={search}
                  statusFilter={statusFilter}
                  levelConfig={levelConfig}
                  onClear={() => {
                    setSearch("");
                    setStatusFilter("all");
                  }}
                  onAdd={goAddCurrentLevel}
                />
              ) : viewMode === "table" ? (
                <CategoryTable
                  filteredData={filteredData}
                  activeLevel={activeLevel}
                  childrenMap={childrenMap}
                  isItemLocked={isItemLocked}
                  getPermission={getPermission}
                  deleteLoading={deleteLoading}
                  onItemClick={handleItemClick}
                  onDetails={goDetails}
                  onEdit={goEdit}
                  onDelete={handleDelete}
                  levelConfig={levelConfig}
                />
              ) : (
                <CategoryCardGrid
                  filteredData={filteredData}
                  activeLevel={activeLevel}
                  childrenMap={childrenMap}
                  isItemLocked={isItemLocked}
                  hasAdministrativeAccess={hasAdministrativeAccess}
                  getPermission={getPermission}
                  deleteLoading={deleteLoading}
                  levelConfig={levelConfig}
                  onItemClick={handleItemClick}
                  onDetails={goDetails}
                  onEdit={goEdit}
                  onDelete={handleDelete}
                />
              )}

              {loading && currentData.length > 0 && (
                <div
                  aria-hidden="true"
                  className="
                    pointer-events-none absolute inset-x-0 bottom-0 h-0.5
                    overflow-hidden bg-[#d4af37]/10
                  "
                >
                  <span
                    className="absolute inset-y-0 left-0 w-1/3 rounded-full bg-[#d4af37]"
                    style={{ transform: "translateX(-20%)" }}
                  />
                </div>
              )}
            </div>
          </section>

          <footer
            className="
              flex items-center justify-center gap-2 px-3 py-5
              text-center sm:py-6 lg:py-7 2xl:py-8
            "
          >
            <span
              aria-hidden="true"
              className="h-1 w-1 shrink-0 rounded-full bg-[#d4af37]"
            />
            <p
              className="
                max-w-full truncate text-[8px] font-bold uppercase
                tracking-[0.14em] text-[#666666] sm:text-[9px]
              "
            >
              SJR CROWNIA · Category Management
            </p>
            <span
              aria-hidden="true"
              className="h-1 w-1 shrink-0 rounded-full bg-[#d4af37]"
            />
          </footer>
        </div>
      </main>

      <CategoryStatusModal
        open={statusModal.open}
        type={statusModal.type}
        message={statusModal.message}
        onClose={closeStatusModal}
      />
    </>
  );
};

/* =========================================================
   CATEGORY STATUS MODAL
========================================================= */

const CategoryStatusModal = ({ open, type, message, onClose }) => {
  const isError = type === "error";
  const autoDismiss = !isError;

  useEffect(() => {
    if (!open) return undefined;

    const handleKey = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };

    document.addEventListener("keydown", handleKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", handleKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !autoDismiss) return undefined;
    const timer = setTimeout(() => onClose(), 4000);
    return () => clearTimeout(timer);
  }, [open, autoDismiss, onClose]);

  if (!open || typeof document === "undefined") return null;

  const accent = isError ? "#ef4444" : "#10b981";
  const accentDeep = isError ? "#b91c1c" : "#047857";
  const accentSoft = isError ? "#fee2e2" : "#d1fae5";
  const accentRing = isError
    ? "rgba(239,68,68,0.35)"
    : "rgba(16,185,129,0.35)";

  const title = isError ? "Something went wrong" : "Success";
  const iconClass = isError
    ? "bi-exclamation-triangle-fill"
    : "bi-check-circle-fill";

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cat-status-title"
      aria-describedby="cat-status-msg"
      className="fixed inset-0 z-[10000] flex items-center justify-center p-4"
    >
      <button
        type="button"
        aria-label="Close dialog"
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-[#07152f]/55"
      />

      <div
        className="
          relative z-10 w-full max-w-md overflow-hidden rounded-2xl
          border border-[#e6e2d6] bg-white
          shadow-[0_20px_60px_rgba(7,21,47,0.25)]
          sm:max-w-lg sm:rounded-3xl
        "
      >
        <span
          aria-hidden="true"
          className="block h-1 w-full"
          style={{
            background: `linear-gradient(90deg, transparent, ${accent}, transparent)`,
          }}
        />

        <div className="px-6 pt-6 pb-5 sm:px-8 sm:pt-8 sm:pb-6">
          <div className="flex justify-center">
            <div
              className="
                flex h-16 w-16 shrink-0 items-center justify-center
                rounded-2xl sm:h-20 sm:w-20 sm:rounded-3xl
              "
              style={{
                background: accentSoft,
                color: accentDeep,
                border: `1px solid ${accentRing}`,
              }}
            >
              <i
                className={`bi ${iconClass} text-2xl sm:text-3xl`}
                aria-hidden="true"
              />
            </div>
          </div>

          <h2
            id="cat-status-title"
            className="mt-5 text-center text-lg font-black tracking-tight text-[#071d49] sm:mt-6 sm:text-xl"
          >
            {title}
          </h2>

          <p
            id="cat-status-msg"
            className="
              mt-2 whitespace-pre-line break-words text-center text-xs
              font-medium leading-5 text-[#666666]
              sm:text-sm sm:leading-6
            "
          >
            {message}
          </p>

          <div className="mt-6 grid grid-cols-1 gap-3 sm:mt-7">
            <button
              type="button"
              onClick={onClose}
              className="
                inline-flex min-h-[44px] w-full items-center justify-center
                gap-1.5 rounded-xl border px-4 py-2.5 text-xs font-black
                text-white transition-[transform,background-color] duration-100
                active:scale-[0.98] focus-visible:outline-none
                focus-visible:ring-2 focus-visible:ring-offset-2
                motion-reduce:transform-none motion-reduce:transition-none
                sm:text-sm
              "
              style={{
                background: isError ? "#dc2626" : "#059669",
                borderColor: isError ? "#b91c1c" : "#047857",
              }}
            >
              <i className="bi bi-check2" aria-hidden="true" />
              <span>{isError ? "Dismiss" : "Got it"}</span>
            </button>
          </div>
        </div>

        <div
          className="
            border-t border-[#e6e2d6] bg-[#f8f6ef]/70 px-6 py-3
            text-center sm:px-8
          "
        >
          {autoDismiss ? (
            <span
              className="text-[10px] font-black uppercase tracking-[0.14em] sm:text-[11px]"
              style={{ color: accentDeep }}
            >
              <i className="bi bi-clock mr-1.5" aria-hidden="true" />
              Auto-closing soon
            </span>
          ) : (
            <span
              className="
                text-[10px] font-black uppercase tracking-[0.14em]
                text-[#8c6818] sm:text-[11px]
              "
            >
              <i className="bi bi-info-circle mr-1.5" aria-hidden="true" />
              Action required
            </span>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default SellerCategories;