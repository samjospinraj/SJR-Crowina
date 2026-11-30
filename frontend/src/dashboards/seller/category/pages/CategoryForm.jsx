"use strict";

/* =========================================================================
   CategoryForm — orchestrator + presentation layer
   -------------------------------------------------------------------------
   LOGIC: unchanged from the original (Redux, permissions, validation, submit)
   PRESENTATION: rebuilt
     • Single injected <style> tag for all keyframes (no per-element animate-[…])
     • CSS nth-child stagger (no inline style={{ animationDelay }})
     • Only standard Tailwind breakpoints (sm / md / lg / xl / 2xl)
     • Skeleton + NotFound extracted and memoized
     • Section wrapper component reused → less markup, less work per render
     • a11y: skip-link-friendly main, aria-busy on form, aria-live success
   ========================================================================= */

import React, {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { useNavigate, useParams } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";

/* ---------------- Seller context ---------------- */
import { useSeller } from "../../../../contexts/seller/SellerContext";

/* ---------------- Redux ---------------- */
import {
  createCategory,
  fetchRootCategories,
  fetchCategory,
  updateCategory,
  selectCategories,
  selectCategoryById,
  selectCategoryLoading,
  selectCreateLoading,
  selectUpdateLoading,
  selectCategoryError,
  selectRootCategoryLoading,
} from "../../../../redux/seller/categorySlice";

/* ---------------- Helpers ---------------- */
import {
  getCategoryId,
  createSlug,
  getImageUrl,
  normalizeId,
} from "../components/categoryHelpers";

/* ---------------- Presentation ---------------- */
import CategoryFormHeader from "../components/categoryform/CategoryFormHeader";
import CategoryFormMessages from "../components/categoryform/CategoryFormMessages";
import CategoryImageSection from "../components/categoryform/CategoryImageSection";
import CategoryNameField from "../components/categoryform/CategoryNameField";
import CategoryDescriptionField from "../components/categoryform/CategoryDescriptionField";
import CategoryStatusSection from "../components/categoryform/CategoryStatusSection";
import CategoryLockInformation from "../components/categoryform/CategoryLockInformation";
import CategoryFormFooter from "../components/categoryform/CategoryFormFooter";

/* =========================================================
   CONSTANTS
========================================================= */

const MAX_NAME = 60;
const MAX_DESCRIPTION = 1000;
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
];
const ALLOWED_IMAGE_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp", ".gif"];

const INITIAL_FORM = {
  name: "",
  description: "",
  image: "",
  status: "active",
};

/* =========================================================
   STYLE INJECTION — one <style> per page
========================================================= */

const STYLE_ID = "seller-category-form-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    /* ----------------- Entrance animations ----------------- */
    @keyframes scfEnter {
      from { opacity: 0; transform: translateY(6px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes scfPop {
      from { opacity: 0; transform: scale(.9); }
      to   { opacity: 1; transform: scale(1); }
    }
    @keyframes scfOrbA {
      0%,100% { transform: translate3d(0,0,0) scale(1); }
      50%     { transform: translate3d(-12px,14px,0) scale(1.05); }
    }
    @keyframes scfOrbB {
      0%,100% { transform: translate3d(0,0,0) scale(1); }
      50%     { transform: translate3d(14px,-10px,0) scale(1.04); }
    }
    @keyframes scfShimmer {
      0%   { background-position: -200% 0; }
      100% { background-position:  200% 0; }
    }

    .scf-enter { animation: scfEnter .34s cubic-bezier(.22,1,.36,1) both; }
    .scf-pop   { animation: scfPop .4s cubic-bezier(.34,1.56,.64,1) both; }
    .scf-orb-a { animation: scfOrbA 14s ease-in-out infinite; }
    .scf-orb-b { animation: scfOrbB 16s ease-in-out infinite; }

    /* Staggered entrance for section wrappers via nth-child */
    .scf-sections > .scf-section:nth-child(1) { animation-delay: .04s; }
    .scf-sections > .scf-section:nth-child(2) { animation-delay: .10s; }
    .scf-sections > .scf-section:nth-child(3) { animation-delay: .16s; }
    .scf-sections > .scf-section:nth-child(4) { animation-delay: .22s; }
    .scf-sections > .scf-section:nth-child(5) { animation-delay: .28s; }

    /* Shimmer for skeleton */
    .scf-shimmer {
      background-image: linear-gradient(
        90deg,
        transparent 0%,
        rgba(255,255,255,.65) 50%,
        transparent 100%
      );
      background-size: 200% 100%;
      background-repeat: no-repeat;
      animation: scfShimmer 1.4s ease-in-out infinite;
    }

    @media (prefers-reduced-motion: reduce) {
      .scf-enter,
      .scf-pop,
      .scf-orb-a,
      .scf-orb-b,
      .scf-shimmer { animation: none !important; }
    }
  `;
  document.head.appendChild(style);
};

/* =========================================================
   ROUTE HELPERS
========================================================= */

const getRouteCategoryId = (params) => {
  if (!params) return null;
  return normalizeId(
    params.categoryId ??
      params.subcategoryId ??
      params.subSubcategoryId ??
      params.id
  );
};

const getErrorMessage = (error, fallback = "Something went wrong.") => {
  if (!error) return fallback;
  if (typeof error === "string") return error;
  return (
    error?.message ??
    error?.error ??
    error?.data?.message ??
    error?.data?.error ??
    fallback
  );
};

/* =========================================================
   IMAGE HELPERS
========================================================= */

const isAllowedImageType = (file) => {
  if (!file) return false;
  const mime = String(file.type || "").toLowerCase();
  if (ALLOWED_IMAGE_TYPES.includes(mime)) return true;
  const name = String(file.name ?? "").toLowerCase();
  return ALLOWED_IMAGE_EXTENSIONS.some((ext) => name.endsWith(ext));
};

/* =========================================================
   RESPONSE EXTRACTORS
========================================================= */

const extractCategories = (response) => {
  if (Array.isArray(response)) return response;
  const candidates = [
    response?.data?.categories,
    response?.data?.rows,
    response?.data?.children,
    response?.data?.category?.categories,
    response?.data?.category?.rows,
    response?.data?.category?.children,
    response?.categories,
    response?.rows,
    response?.children,
    response?.result?.categories,
    response?.result?.rows,
    response?.result?.children,
    response?.result,
  ];
  for (const candidate of candidates) {
    if (Array.isArray(candidate)) return candidate;
  }
  return [];
};

const extractCategory = (response) => {
  if (!response) return null;
  const category =
    response?.data?.category?.category ??
    response?.data?.category ??
    response?.category?.category ??
    response?.category ??
    response?.data?.item ??
    response?.item ??
    (response?.data &&
    typeof response.data === "object" &&
    !Array.isArray(response.data) &&
    response.data.id !== undefined
      ? response.data
      : null) ??
    (response &&
    typeof response === "object" &&
    !Array.isArray(response) &&
    response.id !== undefined
      ? response
      : null);

  if (
    category &&
    typeof category === "object" &&
    !Array.isArray(category) &&
    getCategoryId(category)
  ) {
    return category;
  }
  return null;
};

const normalizeCategoryForSearch = (category) => {
  if (!category || typeof category !== "object") return null;
  const id = getCategoryId(category);
  const name = String(category?.name ?? category?.categoryName ?? "").trim();
  if (!id || !name) return null;

  return {
    ...category,
    id,
    name,
    searchName: name.toLowerCase(),
    parentId: category?.parentId ?? null,
    level: Number.isFinite(Number(category?.level))
      ? Number(category.level)
      : 0,
    isActive: category?.isActive ?? true,
  };
};

/* =========================================================
   AMBIENT BACKDROP — shared between states
========================================================= */

const AmbientBackdrop = memo(function AmbientBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      <div className="scf-orb-a absolute -right-40 -top-40 h-96 w-96 rounded-full bg-seller-gold/10 blur-3xl" />
      <div className="scf-orb-b absolute -bottom-48 -left-40 h-96 w-96 rounded-full bg-seller-navy/5 blur-3xl" />
    </div>
  );
});

/* =========================================================
   SKELETON
========================================================= */

const SkeletonBlock = memo(function SkeletonBlock({
  className = "",
  rounded = "rounded-xl",
}) {
  return (
    <div
      aria-hidden="true"
      className={[
        "scf-shimmer bg-seller-cream",
        rounded,
        className,
      ].join(" ")}
    />
  );
});

const CategoryFormSkeleton = memo(function CategoryFormSkeleton() {
  return (
    <main className="relative min-h-[calc(100vh-4rem)] overflow-hidden bg-seller-cream px-3 py-4 sm:px-5 sm:py-6 lg:px-8 lg:py-8">
      <AmbientBackdrop />

      <div className="relative mx-auto w-full max-w-6xl space-y-4 sm:space-y-5">
        {/* Header skeleton */}
        <section className="overflow-hidden rounded-2xl border border-seller-border bg-seller-surface p-4 shadow-seller-xs sm:rounded-3xl sm:p-6">
          <div className="flex items-center gap-3">
            <SkeletonBlock className="h-11 w-11 shrink-0" rounded="rounded-2xl" />
            <div className="flex-1 space-y-2">
              <SkeletonBlock className="h-3 w-32" rounded="rounded-full" />
              <SkeletonBlock className="h-4 w-56" rounded="rounded-full" />
            </div>
          </div>
          <div className="mt-5 space-y-2">
            <SkeletonBlock className="h-5 w-72" rounded="rounded-full" />
            <SkeletonBlock className="h-3 w-96 max-w-full" rounded="rounded-full" />
          </div>
        </section>

        {/* Image skeleton */}
        <section className="overflow-hidden rounded-2xl border border-seller-border bg-seller-surface shadow-seller-xs sm:rounded-3xl">
          <div className="h-16 border-b border-seller-border-light bg-seller-cream/60" />
          <div className="grid gap-5 p-4 sm:p-6 lg:grid-cols-[1fr_320px]">
            <SkeletonBlock className="min-h-52 sm:min-h-64" rounded="rounded-2xl" />
            <SkeletonBlock className="aspect-square w-full" rounded="rounded-2xl" />
          </div>
        </section>

        {/* Fields skeleton */}
        <section className="overflow-hidden rounded-2xl border border-seller-border bg-seller-surface shadow-seller-xs sm:rounded-3xl">
          <div className="h-16 border-b border-seller-border-light bg-seller-cream/60" />
          <div className="grid gap-5 p-4 sm:p-6 lg:grid-cols-2">
            <div className="space-y-3">
              <SkeletonBlock className="h-3 w-24" rounded="rounded-full" />
              <SkeletonBlock className="h-12 w-full" />
            </div>
            <div className="space-y-3">
              <SkeletonBlock className="h-3 w-24" rounded="rounded-full" />
              <SkeletonBlock className="h-12 w-full" />
            </div>
          </div>
        </section>

        {/* Footer skeleton */}
        <SkeletonBlock className="h-20 w-full" rounded="rounded-2xl" />
      </div>
    </main>
  );
});

/* =========================================================
   NOT FOUND
========================================================= */

const CategoryNotFound = memo(function CategoryNotFound({ onBack }) {
  return (
    <main className="relative flex min-h-[calc(100vh-4rem)] items-center justify-center overflow-hidden bg-seller-cream px-4 py-8">
      <AmbientBackdrop />

      <div className="scf-enter relative w-full max-w-lg overflow-hidden rounded-3xl border border-seller-border bg-seller-surface p-6 text-center shadow-seller-md sm:p-8">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-transparent via-seller-danger-400 to-transparent"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-20 h-40 w-40 rounded-full bg-seller-danger-100/50 blur-3xl"
        />

        <div className="relative">
          <div className="scf-pop mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-seller-danger-200 bg-gradient-to-br from-seller-danger-50 to-seller-danger-100 text-seller-danger-700 shadow-seller-xs sm:h-20 sm:w-20">
            <i className="bi bi-folder-x text-3xl sm:text-4xl" />
          </div>

          <h1 className="mt-5 text-lg font-extrabold tracking-[-0.01em] text-seller-navy sm:text-xl">
            Category not found
          </h1>

          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-seller-muted">
            The category may have been removed, or you may not have permission
            to access it.
          </p>

          <button
            type="button"
            onClick={onBack}
            className="group/back mt-6 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-seller-gold/40 bg-gradient-to-br from-seller-navy to-seller-navy-light px-5 py-2.5 text-sm font-bold text-white shadow-seller-button transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-seller-gold/70 hover:shadow-seller-button-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2 active:translate-y-0 motion-reduce:transform-none sm:w-auto sm:min-w-52"
          >
            <i
              aria-hidden="true"
              className="bi bi-arrow-left transition-transform duration-200 group-hover/back:-translate-x-0.5 motion-reduce:transform-none"
            />
            <span>Back to Categories</span>
          </button>
        </div>
      </div>
    </main>
  );
});

/* =========================================================
   SECTION WRAPPER — reusable for all entrance-animated blocks
========================================================= */

const SectionWrap = memo(function SectionWrap({
  children,
  className = "",
}) {
  return (
    <div className={`scf-section scf-enter ${className}`}>{children}</div>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */

const CategoryForm = () => {
  ensureStyles();

  /* ---------------- Router / Redux / Seller ---------------- */
  const navigate = useNavigate();
  const params = useParams();
  const dispatch = useDispatch();

  const {
    seller,
    isSuperAdmin,
    hasAdministrativeAccess,
    isCreatedBySeller,
    isCategoryLocked,
    canEditCategory,
    isSellerLoggedIn,
  } = useSeller();

  /* ---------------- Route id / mode ---------------- */
  const routeCategoryId = useMemo(
    () => getRouteCategoryId(params),
    [
      params.categoryId,
      params.subcategoryId,
      params.subSubcategoryId,
      params.id,
    ]
  );
  const isEditMode = Boolean(routeCategoryId);

  /* ---------------- Redux selectors ---------------- */
  const categories = useSelector(selectCategories);
  const reduxCategory = useSelector((state) =>
    routeCategoryId ? selectCategoryById(state, routeCategoryId) : null
  );
  const categoryLoading = useSelector((state) =>
    routeCategoryId ? selectCategoryLoading(state, routeCategoryId) : false
  );
  const rootCategoryLoading = useSelector(selectRootCategoryLoading);
  const createLoading = useSelector(selectCreateLoading);
  const updateLoading = useSelector(selectUpdateLoading);
  const categoryError = useSelector(selectCategoryError);

  /* ---------------- Refs ---------------- */
  const fileInputRef = useRef(null);
  const mountedRef = useRef(false);
  const rootRequestStartedRef = useRef(false);
  const rootRequestSellerRef = useRef(null);
  const categoryRequestIdRef = useRef(null);
  const requestSequenceRef = useRef(0);
  const navigationTimerRef = useRef(null);

  /* ---------------- Local state ---------------- */
  const [formData, setFormData] = useState(INITIAL_FORM);
  const [imageFile, setImageFile] = useState(null);
  const [errors, setErrors] = useState({});
  const [imageFailed, setImageFailed] = useState(false);
  const [pageLoading, setPageLoading] = useState(isEditMode);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState("");
  const [localCategory, setLocalCategory] = useState(null);

  /* ---------------- Derived loading ---------------- */
  const formLoading = Boolean(
    pageLoading ||
      categoryLoading ||
      rootCategoryLoading ||
      createLoading ||
      updateLoading ||
      isSubmitting
  );

  /* ---------------- Normalized category list ---------------- */
  const normalizedCategories = useMemo(() => {
    const source = extractCategories(categories);
    if (!source.length) return [];
    const unique = new Map();
    source.forEach((category) => {
      const normalized = normalizeCategoryForSearch(category);
      if (!normalized) return;
      const key = String(normalized.id);
      if (!unique.has(key)) unique.set(key, normalized);
    });
    return Array.from(unique.values());
  }, [categories]);

  /* ---------------- Root suggestions ---------------- */
  const categorySuggestions = useMemo(() => {
    const currentId = normalizeId(routeCategoryId);
    return normalizedCategories
      .filter((category) => {
        if (currentId && normalizeId(category.id) === currentId) return false;
        const isRoot =
          category.parentId === null ||
          category.parentId === undefined ||
          String(category.parentId).trim() === "";
        return isRoot;
      })
      .filter((category) => category.isActive !== false)
      .map((category) => ({
        ...category,
        id: getCategoryId(category),
        name: String(category.name ?? category.categoryName ?? "").trim(),
      }));
  }, [normalizedCategories, routeCategoryId]);

  /* ---------------- Mount / unmount ---------------- */
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (navigationTimerRef.current) {
        window.clearTimeout(navigationTimerRef.current);
      }
    };
  }, []);

  /* ---------------- Reset root request on logout ---------------- */
  useEffect(() => {
    if (!isSellerLoggedIn || !seller) {
      rootRequestStartedRef.current = false;
      rootRequestSellerRef.current = null;
    }
  }, [isSellerLoggedIn, seller]);

  /* ---------------- Load root categories ---------------- */
  useEffect(() => {
    if (!isSellerLoggedIn || !seller) return;
    const sellerId = seller?.id ?? seller?._id ?? seller?.sellerId ?? "seller";

    if (
      rootRequestStartedRef.current &&
      String(rootRequestSellerRef.current) === String(sellerId)
    ) {
      return;
    }

    rootRequestStartedRef.current = true;
    rootRequestSellerRef.current = sellerId;

    let active = true;
    dispatch(fetchRootCategories())
      .unwrap()
      .catch(() => {
        if (active && mountedRef.current) {
          rootRequestStartedRef.current = false;
          rootRequestSellerRef.current = null;
        }
      });

    return () => {
      active = false;
    };
  }, [dispatch, seller, isSellerLoggedIn]);

  /* ---------------- Reset on route change ---------------- */
  useEffect(() => {
    requestSequenceRef.current += 1;
    categoryRequestIdRef.current = null;
    setErrors({});
    setSubmitSuccess("");
    setImageFailed(false);
    setImageFile(null);
    setNotFound(false);
    setLocalCategory(null);
    setFormData({ ...INITIAL_FORM });
    setPageLoading(isEditMode);
  }, [routeCategoryId, isEditMode]);

  /* ---------------- Load current category ---------------- */
  useEffect(() => {
    if (!isEditMode || !routeCategoryId || !seller || !isSellerLoggedIn) return;

    if (reduxCategory) {
      setLocalCategory(reduxCategory);
      setNotFound(false);
      setPageLoading(false);
      categoryRequestIdRef.current = routeCategoryId;
      return;
    }

    if (categoryRequestIdRef.current === routeCategoryId) return;
    categoryRequestIdRef.current = routeCategoryId;

    const requestId = ++requestSequenceRef.current;
    let active = true;

    const load = async () => {
      try {
        const result = await dispatch(fetchCategory(routeCategoryId)).unwrap();
        if (
          !active ||
          !mountedRef.current ||
          requestSequenceRef.current !== requestId
        ) {
          return;
        }
        const category = extractCategory(result);
        if (category && getCategoryId(category)) {
          setLocalCategory(category);
          setNotFound(false);
          setPageLoading(false);
          return;
        }
        setPageLoading(false);
      } catch {
        if (
          !active ||
          !mountedRef.current ||
          requestSequenceRef.current !== requestId
        ) {
          return;
        }
        if (reduxCategory) {
          setLocalCategory(reduxCategory);
          setNotFound(false);
          setPageLoading(false);
          return;
        }
        setNotFound(true);
        setPageLoading(false);
      }
    };

    load();
    return () => {
      active = false;
    };
  }, [
    dispatch,
    isEditMode,
    routeCategoryId,
    seller,
    isSellerLoggedIn,
    reduxCategory,
  ]);

  /* ---------------- Resolve current category ---------------- */
  const currentCategory = useMemo(() => {
    if (reduxCategory) return reduxCategory;
    if (localCategory) return localCategory;
    if (routeCategoryId && normalizedCategories.length) {
      return (
        normalizedCategories.find(
          (category) =>
            normalizeId(category.id) === normalizeId(routeCategoryId)
        ) ?? null
      );
    }
    return null;
  }, [reduxCategory, localCategory, normalizedCategories, routeCategoryId]);

  /* ---------------- Permissions ---------------- */
  const categoryLocked = Boolean(
    isEditMode &&
      (currentCategory?.isLocked ??
        (typeof isCategoryLocked === "function"
          ? isCategoryLocked(currentCategory)
          : isCategoryLocked ?? false))
  );

  const categoryCreatedByCurrentSeller = Boolean(
    isEditMode &&
      (typeof isCreatedBySeller === "function"
        ? isCreatedBySeller(currentCategory)
        : isCreatedBySeller ??
          (currentCategory?.createdBy != null &&
            seller?.id != null &&
            String(currentCategory.createdBy) === String(seller.id)))
  );

  const canEditCurrentCategory = Boolean(
    !isEditMode ||
      hasAdministrativeAccess ||
      (!categoryLocked &&
        (categoryCreatedByCurrentSeller ||
          (typeof canEditCategory === "function" &&
            canEditCategory(currentCategory))))
  );

  const fieldsDisabled = Boolean(isEditMode && !canEditCurrentCategory);

  /* ---------------- Populate edit form ---------------- */
  useEffect(() => {
    if (!isEditMode || !currentCategory) return;
    setFormData({
      name: currentCategory.name ?? currentCategory.categoryName ?? "",
      description: currentCategory.description ?? "",
      image: getImageUrl(
        currentCategory.image ??
          currentCategory.imageUrl ??
          currentCategory.thumbnail ??
          ""
      ),
      status: "active",
    });
    setImageFile(null);
    setImageFailed(false);
    setErrors({});
    setNotFound(false);
    setPageLoading(false);
  }, [isEditMode, currentCategory]);

  /* ---------------- Validation ---------------- */
  const validateForm = useCallback(() => {
    const next = {};
    const name = String(formData.name ?? "").trim();

    if (!name) next.name = "Category name is required.";
    else if (name.length < 2)
      next.name = "Category name must contain at least 2 characters.";
    else if (name.length > MAX_NAME)
      next.name = `Category name cannot exceed ${MAX_NAME} characters.`;

    const description = String(formData.description ?? "").trim();
    if (description.length > MAX_DESCRIPTION)
      next.description = `Description cannot exceed ${MAX_DESCRIPTION} characters.`;

    if (imageFile) {
      if (!isAllowedImageType(imageFile))
        next.image = "Only JPG, JPEG, PNG, WEBP and GIF images are allowed.";
      else if (imageFile.size > MAX_IMAGE_SIZE)
        next.image = "Image size cannot exceed 5 MB.";
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  }, [formData, imageFile]);

  /* ---------------- Field change ---------------- */
  const handleChange = useCallback(
    (event) => {
      const { name, value } = event.target;
      if (fieldsDisabled || formLoading) return;
      setFormData((prev) => ({ ...prev, [name]: value }));
      setErrors((prev) => {
        if (!prev[name]) return prev;
        const next = { ...prev };
        delete next[name];
        return next;
      });
      setSubmitSuccess("");
    },
    [fieldsDisabled, formLoading]
  );

  /* ---------------- Category select ---------------- */
  const handleCategorySelect = useCallback(
    (category) => {
      if (fieldsDisabled || formLoading || !category) return;
      const name = String(category?.name ?? category?.categoryName ?? "").trim();
      if (!name) return;
      setFormData((prev) => ({ ...prev, name }));
      setErrors((prev) => {
        const next = { ...prev };
        delete next.name;
        return next;
      });
      setSubmitSuccess("");
    },
    [fieldsDisabled, formLoading]
  );

  /* ---------------- Image change ---------------- */
  const handleImageChange = useCallback(
    (event) => {
      if (fieldsDisabled || formLoading) {
        event.target.value = "";
        return;
      }
      const file = event.target.files?.[0];
      if (!file) return;

      setErrors((prev) => {
        const next = { ...prev };
        delete next.image;
        return next;
      });
      setImageFailed(false);

      if (!isAllowedImageType(file)) {
        setErrors((prev) => ({
          ...prev,
          image: "Only JPG, JPEG, PNG, WEBP and GIF images are allowed.",
        }));
        event.target.value = "";
        return;
      }
      if (file.size > MAX_IMAGE_SIZE) {
        setErrors((prev) => ({
          ...prev,
          image: "Image size cannot exceed 5 MB.",
        }));
        event.target.value = "";
        return;
      }

      setImageFile(file);
      setFormData((prev) => ({ ...prev, image: "" }));
      setSubmitSuccess("");
    },
    [fieldsDisabled, formLoading]
  );

  /* ---------------- Remove image ---------------- */
  const removeImage = useCallback(() => {
    if (fieldsDisabled || formLoading) return;
    setImageFile(null);
    setImageFailed(false);
    setFormData((prev) => ({ ...prev, image: "" }));
    setErrors((prev) => {
      const next = { ...prev };
      delete next.image;
      return next;
    });
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, [fieldsDisabled, formLoading]);

  /* ---------------- Image error ---------------- */
  const handleImageError = useCallback(() => setImageFailed(true), []);

  /* ---------------- Open picker ---------------- */
  const handleOpenFilePicker = useCallback(() => {
    if (fieldsDisabled || formLoading) return;
    fileInputRef.current?.click();
  }, [fieldsDisabled, formLoading]);

  /* ---------------- Back ---------------- */
  const handleBack = useCallback(() => {
    if (isSubmitting) return;
    navigate("/seller/categories");
  }, [navigate, isSubmitting]);

  /* ---------------- Submit ---------------- */
  const handleSubmit = useCallback(
    async (event) => {
      event.preventDefault();
      if (isSubmitting) return;

      setSubmitSuccess("");
      if (!validateForm()) {
        requestAnimationFrame(() => {
          document.querySelector("[aria-invalid='true']")?.focus();
        });
        return;
      }

      if (isEditMode && !canEditCurrentCategory) {
        setErrors({
          form: "You do not have permission to update this category.",
        });
        return;
      }

      setIsSubmitting(true);
      try {
        if (isEditMode) {
          const categoryId =
            normalizeId(getCategoryId(currentCategory)) ?? routeCategoryId;
          if (!categoryId) throw new Error("Category ID is missing.");

          await dispatch(
            updateCategory({
              categoryId,
              name: String(formData.name ?? "").trim(),
              slug: createSlug(formData.name ?? ""),
              description: String(formData.description ?? "").trim(),
              status: "active",
              imageFile: imageFile || null,
            })
          ).unwrap();

          if (mountedRef.current) {
            setSubmitSuccess("Category updated successfully.");
          }
        } else {
          await dispatch(
            createCategory({
              name: String(formData.name ?? "").trim(),
              slug: createSlug(formData.name ?? ""),
              description: String(formData.description ?? "").trim(),
              status: "active",
              imageFile: imageFile || null,
            })
          ).unwrap();

          if (mountedRef.current) {
            setSubmitSuccess("Category created successfully.");
          }
        }

        navigationTimerRef.current = window.setTimeout(() => {
          if (mountedRef.current) navigate("/seller/categories");
        }, 650);
      } catch (error) {
        if (!mountedRef.current) return;
        setErrors({
          form: getErrorMessage(
            error,
            isEditMode
              ? "Unable to update category."
              : "Unable to create category."
          ),
        });
      } finally {
        if (mountedRef.current) setIsSubmitting(false);
      }
    },
    [
      isSubmitting,
      validateForm,
      isEditMode,
      canEditCurrentCategory,
      currentCategory,
      routeCategoryId,
      formData,
      imageFile,
      dispatch,
      navigate,
    ]
  );

  /* ---------------- Server error ---------------- */
  const serverError = useMemo(
    () => getErrorMessage(categoryError, ""),
    [categoryError]
  );

  /* =======================================================
     EARLY RETURNS
  ======================================================= */

  if (isEditMode && pageLoading && !currentCategory) {
    return <CategoryFormSkeleton />;
  }

  if (isEditMode && notFound && !currentCategory) {
    return <CategoryNotFound onBack={handleBack} />;
  }

  /* =======================================================
     MAIN UI
  ======================================================= */
  return (
    <main className="relative min-h-[calc(100vh-4rem)] overflow-hidden bg-seller-cream px-3 py-4 sm:px-5 sm:py-6 lg:px-8 lg:py-8 xl:px-10">
      <AmbientBackdrop />

      <div className="relative mx-auto w-full max-w-6xl 2xl:max-w-7xl">
        {/* Header */}
        <CategoryFormHeader
          isEditMode={isEditMode}
          formLoading={formLoading}
          onBack={handleBack}
        />

        {/* Messages */}
        <div className="scf-section scf-enter mt-4 sm:mt-5 lg:mt-6">
          <CategoryFormMessages
            isEditMode={isEditMode}
            categoryLocked={categoryLocked}
            hasAdministrativeAccess={hasAdministrativeAccess}
            categoryCreatedByCurrentSeller={categoryCreatedByCurrentSeller}
            isSuperAdmin={isSuperAdmin}
            error={errors.form || serverError}
            success={submitSuccess}
          />
        </div>

        {/* Form */}
        <form
          onSubmit={handleSubmit}
          noValidate
          aria-busy={formLoading || undefined}
          className="scf-sections mt-4 space-y-4 sm:mt-5 sm:space-y-5 lg:mt-6 lg:space-y-6"
        >
          {/* Image */}
          <SectionWrap>
            <CategoryImageSection
              formData={formData}
              imageFile={imageFile}
              imageFailed={imageFailed}
              errors={errors}
              fieldsDisabled={fieldsDisabled}
              formLoading={formLoading}
              canEditCurrentCategory={canEditCurrentCategory}
              fileInputRef={fileInputRef}
              onImageChange={handleImageChange}
              onRemoveImage={removeImage}
              onImageError={handleImageError}
              onOpenFilePicker={handleOpenFilePicker}
            />
          </SectionWrap>

          {/* Basic information */}
          <SectionWrap>
            <section className="group/info relative isolate overflow-visible rounded-2xl border border-seller-border bg-seller-surface shadow-seller-xs transition-[border-color,box-shadow] duration-200 ease-out hover:border-seller-gold/40 hover:shadow-seller-sm sm:rounded-3xl">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-[3px] rounded-t-2xl bg-gradient-to-r from-transparent via-seller-gold to-transparent opacity-80 transition-opacity duration-200 group-hover/info:opacity-100 sm:rounded-t-3xl"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -right-20 -top-24 h-48 w-48 rounded-full bg-seller-gold/10 blur-3xl opacity-60 sm:h-56 sm:w-56"
              />

              <header className="relative flex items-center gap-3 border-b border-seller-border-light bg-seller-cream/60 px-4 py-3.5 backdrop-blur-sm sm:gap-4 sm:px-6 sm:py-4">
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-seller-navy to-seller-navy-light text-seller-gold shadow-[0_6px_16px_rgba(7,29,73,0.22)] transition-transform duration-200 ease-out group-hover/info:scale-[1.04] motion-reduce:transform-none sm:h-11 sm:w-11 sm:rounded-2xl"
                >
                  <i className="bi bi-pencil-square text-base sm:text-lg" />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="text-sm font-extrabold tracking-[-0.01em] text-seller-navy sm:text-[15px]">
                    Category Information
                  </h2>
                  <p className="mt-0.5 text-[11px] leading-5 text-seller-muted sm:text-xs">
                    Search an existing category or enter a clear, meaningful name.
                  </p>
                </div>
              </header>

              <div className="relative grid gap-5 p-4 sm:p-6 lg:grid-cols-2 lg:gap-6 lg:p-7">
                <CategoryNameField
                  value={formData.name}
                  error={errors.name}
                  disabled={fieldsDisabled || formLoading}
                  onChange={handleChange}
                  categories={categorySuggestions}
                  currentCategoryId={routeCategoryId}
                  onSelectCategory={handleCategorySelect}
                  maxSuggestions={8}
                  maxLength={MAX_NAME}
                />

                <CategoryDescriptionField
                  value={formData.description}
                  error={errors.description}
                  disabled={fieldsDisabled || formLoading}
                  onChange={handleChange}
                  maxLength={MAX_DESCRIPTION}
                />
              </div>
            </section>
          </SectionWrap>

          {/* Status */}
          <SectionWrap>
            <CategoryStatusSection value="active" disabled />
          </SectionWrap>

          {/* Lock info (edit mode only) */}
          {isEditMode ? (
            <SectionWrap>
              <CategoryLockInformation
                categoryLocked={categoryLocked}
                hasAdministrativeAccess={hasAdministrativeAccess}
                categoryCreatedByCurrentSeller={categoryCreatedByCurrentSeller}
              />
            </SectionWrap>
          ) : null}

          {/* Footer */}
          <SectionWrap>
            <CategoryFormFooter
              isEditMode={isEditMode}
              formLoading={formLoading}
              categoryLocked={categoryLocked}
              canEditCurrentCategory={canEditCurrentCategory}
              onCancel={handleBack}
            />
          </SectionWrap>
        </form>
      </div>
    </main>
  );
};

export default CategoryForm;