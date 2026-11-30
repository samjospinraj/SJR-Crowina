"use strict";

/* =========================================================================
   SubSubcategoryForm — "Royal Binder" (final)
   -------------------------------------------------------------------------
   FIXES
   • Replaced every inline `animate-seller-*` custom keyframe with a single
     self-contained `ssf*` animation set injected once per page
   • Raw `red-*` palette → `seller-danger-*` for brand consistency
   • Narrowed `transition-all` on buttons → transform, shadow, colors
   • Added `min-h-dvh` for correct mobile viewport height
   • Extracted + memoized: AmbientBackground, FormCardDecor, ErrorBanner,
     SuccessBanner, EditStatusBanner, FormFooter
   • Only standard breakpoints (sm / md / lg / xl / 2xl)
   • Kept the "no API flood" child-loader effects intact
   • Every animation is transform + opacity → GPU only
   ========================================================================= */

import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { useLocation, useNavigate, useParams } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import "bootstrap-icons/font/bootstrap-icons.css";

import {
  fetchRootCategories,
  fetchCategoryChildren,
  fetchCategory,
  createCategory,
  updateCategory,
  selectCategories,
  selectRootCategories,
  selectChildrenMap,
  selectCategoryById,
  selectCategoryLoading,
  selectCreateLoading,
  selectUpdateLoading,
  selectCategoryError,
  selectCategoryMessage,
} from "../../../../redux/seller/categorySlice";

import { useSeller } from "../../../../contexts/seller/SellerContext";

import CategoryFormHeader from "../components/subsubcategoryform/CategoryFormHeader";
import ParentSelect from "../components/subsubcategoryform/ParentSelect";
import FormField from "../components/subsubcategoryform/FormField";
import ImageField from "../components/subsubcategoryform/ImageField";
import StatusField from "../components/subsubcategoryform/StatusField";
import NotFound from "../components/subsubcategoryform/NotFound";
import PermissionDenied from "../components/subsubcategoryform/PermissionDenied";

import {
  normalizeId,
  getId,
  getName,
  getImage,
  getChildren,
  isItemUsedByProduct,
} from "../../../../utils/seller/category/subsubcategoryHelpers";

import { validateSubSubcategory } from "../../../../utils/seller/category/subsubcategoryvalidation";

/* =========================================================
   CONSTANTS
========================================================= */

const MAX_NAME = 80;
const MAX_DESCRIPTION = 1000;
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

const ALLOWED_IMAGE_TYPES = Object.freeze([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const ALLOWED_IMAGE_TYPES_SET = new Set(ALLOWED_IMAGE_TYPES);

/* =========================================================
   STYLE INJECTION — one <style> per page
========================================================= */

const STYLE_ID = "seller-subsub-form-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes ssfEnter {
      from { opacity: 0; transform: translateY(6px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes ssfPop {
      from { opacity: 0; transform: scale(.985); }
      to   { opacity: 1; transform: scale(1); }
    }
    @keyframes ssfAlert {
      from { opacity: 0; transform: translateY(-3px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes ssfSpin {
      to { transform: rotate(360deg); }
    }
    @keyframes ssfOrbA {
      0%,100% { transform: translate3d(0, 0, 0) scale(1); }
      50%     { transform: translate3d(-12px, 14px, 0) scale(1.06); }
    }
    @keyframes ssfOrbB {
      0%,100% { transform: translate3d(0, 0, 0) scale(1); }
      50%     { transform: translate3d(14px, -10px, 0) scale(1.05); }
    }

    .ssf-enter { animation: ssfEnter .18s cubic-bezier(.22,1,.36,1) both; }
    .ssf-pop   { animation: ssfPop .20s cubic-bezier(.22,1,.36,1) both; }
    .ssf-alert { animation: ssfAlert .16s ease-out both; }
    .ssf-spin  { animation: ssfSpin .7s linear infinite; }
    .ssf-orb-a { animation: ssfOrbA 16s ease-in-out infinite; }
    .ssf-orb-b { animation: ssfOrbB 18s ease-in-out infinite; }

    @media (prefers-reduced-motion: reduce) {
      .ssf-enter, .ssf-pop, .ssf-alert, .ssf-spin,
      .ssf-orb-a, .ssf-orb-b {
        animation: none !important;
      }
    }
  `;
  document.head.appendChild(style);
};

/* =========================================================
   AMBIENT BACKGROUND — memoized
========================================================= */

const AmbientBackground = memo(function AmbientBackground() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
    >
      <div className="ssf-orb-a absolute -left-24 -top-24 h-64 w-64 rounded-full bg-seller-gold-200/25 blur-3xl sm:h-80 sm:w-80 lg:h-96 lg:w-96" />
      <div className="ssf-orb-b absolute -bottom-32 -right-24 h-64 w-64 rounded-full bg-seller-navy-soft/50 blur-3xl sm:h-80 sm:w-80 lg:h-96 lg:w-96" />
      <div className="absolute inset-0 opacity-[0.02] [background-image:linear-gradient(to_right,#071d49_1px,transparent_1px),linear-gradient(to_bottom,#071d49_1px,transparent_1px)] [background-size:44px_44px] sm:[background-size:56px_56px]" />
    </div>
  );
});

/* =========================================================
   FORM CARD DECOR — memoized
========================================================= */

const FormCardDecor = memo(function FormCardDecor() {
  return (
    <>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-30 h-[2px] bg-gradient-to-r from-transparent via-seller-gold to-transparent"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-3 top-3 z-30 h-3 w-3 rounded-tl-md border-l-2 border-t-2 border-seller-gold/60"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-3 right-3 z-30 h-3 w-3 rounded-br-md border-b-2 border-r-2 border-seller-gold/60"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-30 h-px bg-gradient-to-r from-transparent via-seller-gold-300 to-transparent"
      />
    </>
  );
});

/* =========================================================
   ERROR BANNER — memoized
========================================================= */

const ErrorBanner = memo(function ErrorBanner({ message }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      aria-live="assertive"
      className="ssf-alert m-4 flex items-start gap-3 rounded-xl border border-seller-danger-200 bg-seller-danger-50 px-4 py-3.5 text-seller-danger-700 sm:m-5 sm:px-5 sm:py-4"
    >
      <i
        aria-hidden="true"
        className="bi bi-exclamation-triangle-fill mt-0.5 shrink-0 text-base"
      />
      <span className="min-w-0 break-words text-sm font-semibold leading-5">
        {message}
      </span>
    </div>
  );
});

/* =========================================================
   SUCCESS BANNER — memoized
========================================================= */

const SuccessBanner = memo(function SuccessBanner({ message }) {
  if (!message) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="ssf-pop m-4 flex items-start gap-3 rounded-xl border border-seller-emerald-200 bg-seller-emerald-50 px-4 py-3.5 text-seller-emerald-700 sm:m-5 sm:px-5 sm:py-4"
    >
      <i
        aria-hidden="true"
        className="bi bi-check-circle-fill mt-0.5 shrink-0 text-base"
      />
      <span className="min-w-0 break-words text-sm font-semibold leading-5">
        {message}
      </span>
    </div>
  );
});

/* =========================================================
   EDIT STATUS BANNER — memoized
========================================================= */

const EditStatusBanner = memo(function EditStatusBanner({ locked }) {
  const isLocked = Boolean(locked);
  const tone = isLocked
    ? "border-seller-warning-200 bg-seller-warning-50"
    : "border-seller-gold-200 bg-seller-gold-50";
  const iconWrap = isLocked
    ? "bg-seller-warning-500 text-white"
    : "bg-seller-gold text-seller-navy-deep";
  const title = isLocked
    ? "Locked Sub-Subcategory"
    : "Editing Sub-Subcategory";
  const body = isLocked
    ? "This item is locked because it is being used by a product."
    : "You can update the parent hierarchy, name, description, image and status.";
  const icon = isLocked ? "bi-lock-fill" : "bi-unlock-fill";

  return (
    <div
      className={`ssf-pop mx-4 mt-4 flex items-start gap-3 rounded-xl border px-4 py-3.5 sm:mx-5 sm:mt-5 sm:px-5 sm:py-4 ${tone}`}
    >
      <span
        aria-hidden="true"
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${iconWrap}`}
      >
        <i className={`bi ${icon} text-sm sm:text-base`} />
      </span>
      <div className="min-w-0">
        <strong className="block text-sm font-extrabold text-seller-navy sm:text-[15px]">
          {title}
        </strong>
        <p className="mt-1 text-[12px] leading-5 text-seller-muted sm:text-[13px] sm:leading-6">
          {body}
        </p>
      </div>
    </div>
  );
});

/* =========================================================
   FORM FOOTER — memoized
========================================================= */

const FormFooter = memo(function FormFooter({
  loading,
  isEditMode,
  canEdit,
  onCancel,
  formId,
}) {
  return (
    <footer className="flex flex-col-reverse gap-2.5 border-t border-seller-border bg-seller-cream/60 p-4 sm:flex-row sm:justify-end sm:gap-3 sm:px-6 sm:py-5">
      <button
        type="button"
        disabled={loading}
        onClick={onCancel}
        className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-seller-border bg-seller-white px-5 py-2.5 text-sm font-semibold text-seller-navy transition-[transform,background-color,border-color,box-shadow] duration-150 ease-out hover:-translate-y-0.5 hover:border-seller-gold hover:bg-seller-gold-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2 active:translate-y-0 motion-reduce:transform-none motion-reduce:transition-none disabled:pointer-events-none disabled:opacity-50 sm:w-auto"
      >
        <i aria-hidden="true" className="bi bi-x-lg text-xs" />
        Cancel
      </button>

      <button
        type="submit"
        form={formId}
        disabled={loading || (isEditMode && !canEdit)}
        aria-busy={loading || undefined}
        className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-seller-gold/40 bg-gradient-to-br from-seller-navy-deep via-seller-navy to-seller-navy-light px-6 py-2.5 text-sm font-extrabold text-white shadow-seller-button transition-[transform,box-shadow,border-color] duration-150 ease-out hover:-translate-y-0.5 hover:border-seller-gold/70 hover:shadow-seller-button-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2 active:translate-y-0 motion-reduce:transform-none motion-reduce:transition-none disabled:pointer-events-none disabled:opacity-60 sm:w-auto sm:min-w-[190px]"
      >
        {loading ? (
          <>
            <span
              aria-hidden="true"
              className="ssf-spin h-4 w-4 rounded-full border-2 border-white/30 border-t-white"
            />
            Saving…
          </>
        ) : (
          <>
            <i
              aria-hidden="true"
              className={`bi ${isEditMode ? "bi-check-lg" : "bi-plus-lg"} text-base`}
            />
            {isEditMode ? "Update Sub-Subcategory" : "Create Sub-Subcategory"}
          </>
        )}
      </button>
    </footer>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */

const SubSubcategoryForm = memo(function SubSubcategoryForm() {
  ensureStyles();

  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useDispatch();
  const { subSubcategoryId } = useParams();
  const isEditMode = Boolean(subSubcategoryId);

  /* ---------------- Redux ---------------- */
  const categories = useSelector(selectCategories);
  const rootCategories = useSelector(selectRootCategories);
  const childrenMap = useSelector(selectChildrenMap);
  const categoryById = useSelector(selectCategoryById);
  const categoryLoading = useSelector(selectCategoryLoading);
  const createLoading = useSelector(selectCreateLoading);
  const updateLoading = useSelector(selectUpdateLoading);
  const categoryError = useSelector(selectCategoryError);
  const categoryMessage = useSelector(selectCategoryMessage);

  /* ---------------- Seller context ---------------- */
  const sellerContext = useSeller() || {};
  const {
    canEditSubSubcategory,
    isSubSubcategoryLocked,
    isCreatedBySeller,
    getItemPermission,
  } = sellerContext;

  /* ---------------- Refs + state ---------------- */
  const fileInputRef = useRef(null);
  const formId = "subsubcategory-form";

  const [categoryId, setCategoryId] = useState(
    location.state?.categoryId ? normalizeId(location.state.categoryId) : ""
  );
  const [subcategoryId, setSubcategoryId] = useState(
    location.state?.subcategoryId
      ? normalizeId(location.state.subcategoryId)
      : ""
  );

  const [formData, setFormData] = useState({
    name: "",
    description: "",
    image: "",
    isActive: true,
  });

  const [imageFile, setImageFile] = useState(null);
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isEditDataLoading, setIsEditDataLoading] = useState(isEditMode);

  /* ---------------- Lazy load: children of roots + children of subcats ---------------- */
  useEffect(() => {
    if (categories.length === 0) {
      dispatch(fetchRootCategories());
      return;
    }

    for (let i = 0; i < categories.length; i += 1) {
      const id = getId(categories[i]);
      if (id && !childrenMap[id]) {
        dispatch(fetchCategoryChildren(id));
      }
    }
  }, [categories, childrenMap, dispatch]);

  useEffect(() => {
    for (let i = 0; i < categories.length; i += 1) {
      const catChildren = getChildren(categories[i], childrenMap);
      for (let j = 0; j < catChildren.length; j += 1) {
        const id = getId(catChildren[j]);
        if (id && !childrenMap[id]) {
          dispatch(fetchCategoryChildren(id));
        }
      }
    }
  }, [categories, childrenMap, dispatch]);

  /* ---------------- Direct fetch of edit item ---------------- */
  useEffect(() => {
    if (!isEditMode) {
      setIsEditDataLoading(false);
      return undefined;
    }

    const targetId = normalizeId(subSubcategoryId);
    if (!targetId) {
      setIsEditDataLoading(false);
      return undefined;
    }

    if (categoryById?.[targetId]) {
      setIsEditDataLoading(false);
      return undefined;
    }

    let cancelled = false;
    setIsEditDataLoading(true);

    dispatch(fetchCategory(targetId))
      .unwrap()
      .catch(() => {
        if (cancelled) return;
      })
      .finally(() => {
        if (cancelled) return;
        setIsEditDataLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isEditMode, subSubcategoryId, categoryById, dispatch]);

  /* ---------------- Find current item ---------------- */
  const currentItem = useMemo(() => {
    if (!isEditMode) return null;
    const targetId = normalizeId(subSubcategoryId);
    if (!targetId) return null;

    const direct = categoryById?.[targetId] || null;

    for (let i = 0; i < categories.length; i += 1) {
      const category = categories[i];
      const subcats = getChildren(category, childrenMap);
      for (let j = 0; j < subcats.length; j += 1) {
        const subcat = subcats[j];
        const grandchildren = getChildren(subcat, childrenMap);
        for (let k = 0; k < grandchildren.length; k += 1) {
          const item = grandchildren[k];
          if (normalizeId(getId(item)) === targetId) {
            return {
              ...item,
              categoryId: getId(category),
              subcategoryId: getId(subcat),
              category,
              subcategory: subcat,
            };
          }
        }
      }
    }

    if (direct) {
      return {
        ...direct,
        categoryId:
          direct.categoryId ||
          direct.parentCategoryId ||
          direct.category?.id ||
          "",
        subcategoryId:
          direct.subcategoryId ||
          direct.parentSubcategoryId ||
          direct.subcategory?.id ||
          "",
      };
    }

    return null;
  }, [categories, childrenMap, categoryById, isEditMode, subSubcategoryId]);

  /* ---------------- Lock + permission ---------------- */
  const locked = useMemo(() => {
    if (!currentItem) return false;
    if (typeof isSubSubcategoryLocked === "function") {
      return Boolean(isSubSubcategoryLocked(currentItem));
    }
    return isItemUsedByProduct(currentItem);
  }, [currentItem, isSubSubcategoryLocked]);

  const permission = useMemo(() => {
    if (typeof getItemPermission === "function" && currentItem) {
      const result = getItemPermission(currentItem);
      if (result) {
        return {
          canEdit: Boolean(result.canEdit),
          canDelete: Boolean(result.canDelete),
          isLocked: Boolean(result.isLocked ?? locked),
          reason:
            result.reason ||
            "You are not allowed to edit this sub-subcategory.",
        };
      }
    }
    if (typeof canEditSubSubcategory === "function") {
      const allowed = Boolean(canEditSubSubcategory(currentItem));
      return {
        canEdit: allowed,
        canDelete: allowed,
        isLocked: locked,
        reason: locked
          ? "This sub-subcategory is locked because it is being used by a product. Only an administrator can modify it."
          : "Only the creator can edit this unused sub-subcategory.",
      };
    }
    if (typeof isCreatedBySeller === "function") {
      const creator = Boolean(isCreatedBySeller(currentItem));
      return {
        canEdit: creator && !locked,
        canDelete: creator && !locked,
        isLocked: locked,
        reason: locked
          ? "This sub-subcategory is locked because it is being used by a product. Only an administrator can modify it."
          : creator
          ? "You created this unused sub-subcategory."
          : "Only the creator can edit this unused sub-subcategory.",
      };
    }
    return {
      canEdit: false,
      canDelete: false,
      isLocked: locked,
      reason: "Permission information is unavailable.",
    };
  }, [
    currentItem,
    locked,
    canEditSubSubcategory,
    isSubSubcategoryLocked,
    isCreatedBySeller,
    getItemPermission,
  ]);

  const canEdit = !isEditMode || permission.canEdit;

  /* ---------------- Load edit data into form ---------------- */
  useEffect(() => {
    if (!isEditMode || !currentItem) return;

    const parentCategoryId =
      currentItem.categoryId ||
      currentItem.parentCategoryId ||
      currentItem.category?.id ||
      currentItem.category?._id ||
      "";
    const parentSubcategoryId =
      currentItem.subcategoryId ||
      currentItem.parentSubcategoryId ||
      currentItem.subcategory?.id ||
      currentItem.subcategory?._id ||
      "";

    setCategoryId(normalizeId(parentCategoryId));
    setSubcategoryId(normalizeId(parentSubcategoryId));

    setFormData({
      name: getName(currentItem),
      description: currentItem.description || "",
      image: getImage(currentItem),
      isActive: currentItem.isActive !== false,
    });

    setImageFile(null);
    setErrors({});
  }, [isEditMode, currentItem]);

  /* ---------------- Derived selected items ---------------- */
  const selectedCategory = useMemo(() => {
    const id = normalizeId(categoryId);
    if (!id) return null;

    const fromTree = categories.find((c) => normalizeId(getId(c)) === id);
    if (fromTree) return fromTree;
    if (categoryById?.[id]) return categoryById[id];
    if (currentItem?.category) return currentItem.category;
    return null;
  }, [categories, categoryById, categoryId, currentItem]);

  const subcategories = useMemo(() => {
    if (!selectedCategory) {
      const id = normalizeId(categoryId);
      if (id && childrenMap?.[id]) return childrenMap[id];
      return [];
    }
    return getChildren(selectedCategory, childrenMap);
  }, [selectedCategory, childrenMap, categoryId]);

  const selectedSubcategory = useMemo(() => {
    const id = normalizeId(subcategoryId);
    if (!id) return null;

    const fromList = subcategories.find((s) => normalizeId(getId(s)) === id);
    if (fromList) return fromList;
    if (categoryById?.[id]) return categoryById[id];
    if (currentItem?.subcategory) return currentItem.subcategory;
    return null;
  }, [subcategories, categoryById, subcategoryId, currentItem]);

  const siblingSubSubcategories = useMemo(
    () => getChildren(selectedSubcategory, childrenMap),
    [selectedSubcategory, childrenMap]
  );

  /* ---------------- Options for selects ---------------- */
  const categoryOptions = useMemo(
    () =>
      rootCategories.map((cat) => ({
        id: getId(cat),
        name: getName(cat),
        description: "Category",
        icon: "bi-folder-fill",
      })),
    [rootCategories]
  );

  const subcategoryOptions = useMemo(
    () =>
      subcategories.map((sub) => ({
        id: getId(sub),
        name: getName(sub),
        description: "Subcategory",
        icon: "bi-diagram-3-fill",
      })),
    [subcategories]
  );

  /* ---------------- Handlers ---------------- */
  const handleCategoryChange = useCallback(
    (value) => {
      if (!canEdit) return;
      setCategoryId(value);
      setSubcategoryId("");
      setErrors((prev) => ({
        ...prev,
        category: "",
        subcategory: "",
        submit: "",
      }));
    },
    [canEdit]
  );

  const handleSubcategoryChange = useCallback(
    (value) => {
      if (!canEdit) return;
      setSubcategoryId(value);
      setErrors((prev) => ({ ...prev, subcategory: "", submit: "" }));
    },
    [canEdit]
  );

  const handleChange = useCallback(
    (event) => {
      if (isEditMode && !canEdit) return;
      const { name, value } = event.target;
      setFormData((prev) => ({ ...prev, [name]: value }));
      setErrors((prev) => ({ ...prev, [name]: "", submit: "" }));
    },
    [isEditMode, canEdit]
  );

  const handleImageChange = useCallback(
    (event) => {
      if (isEditMode && !canEdit) {
        event.target.value = "";
        return;
      }
      const file = event.target.files?.[0];
      if (!file) return;

      if (!ALLOWED_IMAGE_TYPES_SET.has(file.type)) {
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
          image: "Image size must be 5 MB or less.",
        }));
        event.target.value = "";
        return;
      }

      const previewUrl = URL.createObjectURL(file);
      setFormData((prev) => ({ ...prev, image: previewUrl }));
      setImageFile(file);
      setErrors((prev) => ({ ...prev, image: "", submit: "" }));
    },
    [isEditMode, canEdit]
  );

  const removeImage = useCallback(() => {
    if (isEditMode && !canEdit) return;
    if (formData.image?.startsWith("blob:")) {
      URL.revokeObjectURL(formData.image);
    }
    setFormData((prev) => ({ ...prev, image: "" }));
    setImageFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    setErrors((prev) => ({ ...prev, image: "" }));
  }, [isEditMode, canEdit, formData.image]);

  useEffect(
    () => () => {
      if (formData.image?.startsWith("blob:")) {
        URL.revokeObjectURL(formData.image);
      }
    },
    [formData.image]
  );

  const handleCancel = useCallback(() => {
    navigate("/seller/categories");
  }, [navigate]);

  /* ---------------- Validation ---------------- */
  const validate = useCallback(() => {
    const nextErrors = validateSubSubcategory({
      isEditMode,
      permission,
      formData,
      imageFile,
      categoryId,
      subcategoryId,
      siblingSubSubcategories,
      subSubcategoryId,
      maxName: MAX_NAME,
      maxDescription: MAX_DESCRIPTION,
    });
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }, [
    isEditMode,
    permission,
    formData,
    imageFile,
    categoryId,
    subcategoryId,
    siblingSubSubcategories,
    subSubcategoryId,
  ]);

  /* ---------------- Submit ---------------- */
  const handleSubmit = useCallback(
    async (event) => {
      event.preventDefault();
      if (isSubmitting) return;

      if (isEditMode && !permission.canEdit) {
        setErrors({
          submit:
            permission.reason ||
            "You are not allowed to edit this sub-subcategory.",
        });
        return;
      }
      if (!validate()) return;

      setIsSubmitting(true);
      try {
        if (!isEditMode) {
          await dispatch(
            createCategory({
              parentId: subcategoryId,
              name: formData.name.trim(),
              description: formData.description.trim(),
              isActive: Boolean(formData.isActive),
              imageFile: imageFile || null,
            })
          ).unwrap();
        } else {
          await dispatch(
            updateCategory({
              categoryId: subSubcategoryId,
              name: formData.name.trim(),
              description: formData.description.trim(),
              isActive: Boolean(formData.isActive),
              imageFile: imageFile || null,
            })
          ).unwrap();
        }
        navigate("/seller/categories", { replace: true });
      } catch (error) {
        setErrors({
          submit:
            error?.message ||
            error?.response?.data?.message ||
            categoryError ||
            `Unable to ${isEditMode ? "update" : "create"} sub-subcategory.`,
        });
      } finally {
        setIsSubmitting(false);
      }
    },
    [
      isSubmitting,
      isEditMode,
      permission,
      validate,
      subcategoryId,
      formData,
      imageFile,
      dispatch,
      navigate,
      subSubcategoryId,
      categoryError,
    ]
  );

  const loading = isSubmitting || createLoading || updateLoading;

  /* =======================================================
     EARLY RETURNS
  ======================================================= */

  if (
    isEditMode &&
    !currentItem &&
    !isEditDataLoading &&
    !categoryLoading
  ) {
    return <NotFound onBack={handleCancel} />;
  }

  if (isEditMode && currentItem && !permission.canEdit) {
    return (
      <PermissionDenied
        onBack={handleCancel}
        item={currentItem}
        locked={locked}
        reason={permission.reason}
      />
    );
  }

  /* =======================================================
     RENDER
  ======================================================= */
  return (
    <section className="relative isolate min-h-screen min-h-dvh w-full overflow-x-hidden bg-seller-cream px-3 py-6 pb-16 sm:px-5 sm:py-8 sm:pb-20 lg:px-8 lg:py-10 lg:pb-24">
      <AmbientBackground />

      <div className="ssf-enter mx-auto w-full max-w-4xl">
        {/* Header */}
        <div className="mb-5 sm:mb-6">
          <CategoryFormHeader
            isEditMode={isEditMode}
            onBack={handleCancel}
          />
        </div>

        {/* Form card */}
        <form
          id={formId}
          onSubmit={handleSubmit}
          noValidate
          aria-busy={loading || undefined}
          className="relative overflow-hidden rounded-2xl border border-seller-border bg-seller-white shadow-seller-lg sm:rounded-3xl"
        >
          <FormCardDecor />

          <ErrorBanner message={errors.submit} />

          {!errors.submit && categoryMessage && !isSubmitting ? (
            <SuccessBanner message={categoryMessage} />
          ) : null}

          {isEditMode ? <EditStatusBanner locked={locked} /> : null}

          <div className="space-y-5 p-4 sm:space-y-6 sm:p-6 lg:p-8">
            {/* Parent Category */}
            <ParentSelect
              eyebrow="Parent Category"
              title="Select Category"
              icon="bi-folder-fill"
              value={categoryId}
              error={errors.category}
              disabled={isEditMode && !canEdit}
              onChange={handleCategoryChange}
              headerLabel="Root Categories"
              selectedOption={selectedCategory}
              options={categoryOptions}
              rootOnly={true}
            />

            {/* Parent Subcategory */}
            <ParentSelect
              eyebrow="Parent Subcategory"
              title="Select Subcategory"
              icon="bi-diagram-3-fill"
              value={subcategoryId}
              error={errors.subcategory}
              disabled={!selectedCategory || (isEditMode && !canEdit)}
              onChange={handleSubcategoryChange}
              headerLabel="Subcategories"
              selectedOption={selectedSubcategory}
              placeholder={
                selectedCategory
                  ? "Select a subcategory…"
                  : "Select category first"
              }
              options={subcategoryOptions}
              rootOnly={false}
            />

            {/* Name */}
            <FormField
              label="Sub-Subcategory Name"
              required
              count={formData.name.length}
              max={MAX_NAME}
              error={errors.name}
              icon="bi-tag-fill"
            >
              <input
                name="name"
                value={formData.name}
                maxLength={MAX_NAME}
                placeholder="Example: Smartphones"
                onChange={handleChange}
                disabled={isEditMode && !canEdit}
                autoComplete="off"
              />
            </FormField>

            {/* Description */}
            <FormField
              label="Description"
              required
              count={formData.description.length}
              max={MAX_DESCRIPTION}
              error={errors.description}
              icon="bi-file-text"
              textarea
            >
              <textarea
                name="description"
                value={formData.description}
                maxLength={MAX_DESCRIPTION}
                rows={7}
                placeholder="Describe the products that belong to this sub-subcategory…"
                onChange={handleChange}
                disabled={isEditMode && !canEdit}
              />
            </FormField>

            {/* Image */}
            <ImageField
              image={formData.image}
              error={errors.image}
              inputRef={fileInputRef}
              onChange={handleImageChange}
              onRemove={removeImage}
              title="Sub-Subcategory Image"
              required
              disabled={isEditMode && !canEdit}
            />

            {/* Status */}
            <StatusField
              active={formData.isActive}
              label="Sub-Subcategory Status"
            />
          </div>

          <FormFooter
            loading={loading}
            isEditMode={isEditMode}
            canEdit={canEdit}
            onCancel={handleCancel}
            formId={formId}
          />
        </form>
      </div>
    </section>
  );
});

export default SubSubcategoryForm;