"use strict";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  memo,
} from "react";

import { useLocation, useNavigate, useParams } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import "bootstrap-icons/font/bootstrap-icons.css";

import {
  fetchRootCategories,
  fetchCategoryChildren,
  createCategory,
  updateCategory,
  selectCategories,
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

const MAX_NAME = 80;
const MAX_DESCRIPTION = 1000;
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
];
const ALLOWED_IMAGE_TYPES_SET = new Set(ALLOWED_IMAGE_TYPES);

const SubSubcategoryForm = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useDispatch();
  const { subSubcategoryId } = useParams();
  const isEditMode = Boolean(subSubcategoryId);

  const categories = useSelector(selectCategories);
  const childrenMap = useSelector(selectChildrenMap);
  const categoryById = useSelector(selectCategoryById);
  const categoryLoading = useSelector(selectCategoryLoading);
  const createLoading = useSelector(selectCreateLoading);
  const updateLoading = useSelector(selectUpdateLoading);
  const categoryError = useSelector(selectCategoryError);
  const categoryMessage = useSelector(selectCategoryMessage);

  const sellerContext = useSeller() || {};
  const {
    canEditSubSubcategory,
    isSubSubcategoryLocked,
    isCreatedBySeller,
    getItemPermission,
  } = sellerContext;

  const fileInputRef = useRef(null);

  const [categoryId, setCategoryId] = useState(
    location.state?.categoryId ? normalizeId(location.state.categoryId) : ""
  );
  const [subcategoryId, setSubcategoryId] = useState(
    location.state?.subcategoryId ? normalizeId(location.state.subcategoryId) : ""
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

  /* =======================================================
     OPTIMIZED DATA LOADING
  ======================================================= */
  useEffect(() => {
    if (categories.length === 0) {
      dispatch(fetchRootCategories());
      return;
    }
    categories.forEach((category) => {
      const id = getId(category);
      if (id && !childrenMap[id]) {
        dispatch(fetchCategoryChildren(id));
      }
    });
  }, [categories, childrenMap, dispatch]);

  useEffect(() => {
    categories.forEach((category) => {
      const categoryChildren = getChildren(category, childrenMap);
      categoryChildren.forEach((subcategory) => {
        const id = getId(subcategory);
        if (id && !childrenMap[id]) {
          dispatch(fetchCategoryChildren(id));
        }
      });
    });
  }, [categories, childrenMap, dispatch]);

  /* =======================================================
     FIND CURRENT SUB-SUBCATEGORY
  ======================================================= */
  const currentItem = useMemo(() => {
    if (!isEditMode) return null;
    const targetId = normalizeId(subSubcategoryId);
    if (!targetId) return null;

    const directItem = categoryById?.[targetId];
    if (directItem) {
      for (const category of categories) {
        const subcategories = getChildren(category, childrenMap);
        for (const subcategory of subcategories) {
          const children = getChildren(subcategory, childrenMap);
          if (children.some((item) => normalizeId(getId(item)) === targetId)) {
            return {
              ...directItem,
              categoryId: getId(category),
              subcategoryId: getId(subcategory),
              category,
              subcategory,
            };
          }
        }
      }
      return directItem;
    }
    return null;
  }, [categories, childrenMap, categoryById, isEditMode, subSubcategoryId]);

  /* =======================================================
     LOCK STATE & PERMISSION
  ======================================================= */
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
          reason: result.reason || "You are not allowed to edit this sub-subcategory.",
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
  }, [currentItem, locked, canEditSubSubcategory, isSubSubcategoryLocked, isCreatedBySeller, getItemPermission]);

  const canEdit = !isEditMode || permission.canEdit;

  /* =======================================================
     LOAD EDIT DATA
  ======================================================= */
  useEffect(() => {
    if (!isEditMode || !currentItem) return;

    const parentCategoryId =
      currentItem.categoryId || currentItem.parentCategoryId || currentItem.category?.id || currentItem.category?._id || "";
    const parentSubcategoryId =
      currentItem.subcategoryId || currentItem.parentSubcategoryId || currentItem.subcategory?.id || currentItem.subcategory?._id || "";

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

  /* =======================================================
     DERIVED DATA FOR SELECTS
  ======================================================= */
  const selectedCategory = useMemo(() => {
    const id = normalizeId(categoryId);
    if (!id) return null;
    return categories.find((c) => normalizeId(getId(c)) === id) || categoryById?.[id] || null;
  }, [categories, categoryById, categoryId]);

  const subcategories = useMemo(() => {
    if (!selectedCategory) return [];
    return getChildren(selectedCategory, childrenMap);
  }, [selectedCategory, childrenMap]);

  const selectedSubcategory = useMemo(() => {
    const id = normalizeId(subcategoryId);
    if (!id) return null;
    return subcategories.find((s) => normalizeId(getId(s)) === id) || categoryById?.[id] || null;
  }, [subcategories, categoryById, subcategoryId]);

  const siblingSubSubcategories = useMemo(() => {
    return getChildren(selectedSubcategory, childrenMap);
  }, [selectedSubcategory, childrenMap]);

  /* =======================================================
     REAL-TIME FIELD VALIDATION HELPER
     ---------------------------------------------------------
     Runs the full validator but only extracts the specific
     field's error. This keeps validation rules in one place.
  ======================================================= */
  const validateSingleField = useCallback(
    (fieldName, nextFormData, nextImageFile = imageFile) => {
      const allErrors = validateSubSubcategory({
        isEditMode,
        permission,
        formData: nextFormData,
        imageFile: nextImageFile,
        categoryId,
        subcategoryId,
        siblingSubSubcategories,
        subSubcategoryId,
        maxName: MAX_NAME,
        maxDescription: MAX_DESCRIPTION,
      });

      setErrors((prev) => ({
        ...prev,
        [fieldName]: allErrors[fieldName] || "",
        submit: "",
      }));
    },
    [isEditMode, permission, categoryId, subcategoryId, siblingSubSubcategories, subSubcategoryId, imageFile]
  );

  /* =======================================================
     HANDLERS WITH AUTO-VALIDATION
  ======================================================= */
  const handleCategoryChange = useCallback(
    (value) => {
      if (isEditMode) return;
      setCategoryId(value);
      setSubcategoryId("");
      setErrors((prev) => ({ ...prev, category: "", subcategory: "", submit: "" }));
    },
    [isEditMode]
  );

  const handleSubcategoryChange = useCallback(
    (value) => {
      if (isEditMode) return;
      setSubcategoryId(value);
      setErrors((prev) => ({ ...prev, subcategory: "", submit: "" }));
    },
    [isEditMode]
  );

  const handleChange = useCallback(
    (event) => {
      if (isEditMode && !canEdit) return;
      const { name, value } = event.target;

      setFormData((prev) => {
        const next = { ...prev, [name]: value };

        // AUTO-VALIDATION: Only validate name & description on change
        if (name === "name" || name === "description") {
          // Use microtask to avoid updating errors during render
          queueMicrotask(() => validateSingleField(name, next));
        }

        return next;
      });
    },
    [isEditMode, canEdit, validateSingleField]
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
        setErrors((prev) => ({ ...prev, image: "Only JPG, JPEG, PNG, WEBP and GIF images are allowed." }));
        event.target.value = "";
        return;
      }
      if (file.size > MAX_IMAGE_SIZE) {
        setErrors((prev) => ({ ...prev, image: "Image size must be 5 MB or less." }));
        event.target.value = "";
        return;
      }

      const previewUrl = URL.createObjectURL(file);
      const nextFormData = { ...formData, image: previewUrl };
      setFormData(nextFormData);
      setImageFile(file);

      // AUTO-VALIDATION: Clear image error immediately
      setErrors((prev) => ({ ...prev, image: "", submit: "" }));
    },
    [isEditMode, canEdit, formData]
  );

  const removeImage = useCallback(() => {
    if (isEditMode && !canEdit) return;
    if (formData.image?.startsWith("blob:")) {
      URL.revokeObjectURL(formData.image);
    }
    const nextFormData = { ...formData, image: "" };
    setFormData(nextFormData);
    setImageFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";

    // AUTO-VALIDATION: Image is required, so re-validate immediately
    if (!isEditMode) {
      setErrors((prev) => ({ ...prev, image: "Sub-subcategory image is required.", submit: "" }));
    } else {
      setErrors((prev) => ({ ...prev, image: "", submit: "" }));
    }
  }, [isEditMode, canEdit, formData]);

  useEffect(() => {
    return () => {
      if (formData.image?.startsWith("blob:")) {
        URL.revokeObjectURL(formData.image);
      }
    };
  }, [formData.image]);

  /* =======================================================
     VALIDATION & SUBMIT
  ======================================================= */
  const validate = useCallback(() => {
    const nextErrors = validateSubSubcategory({
      isEditMode,
      permission,
      formData,
      imageFile,
      categoryId,
      subcategoryId,
      siblingSubSubcategories,
      subSubCategoryId: subSubcategoryId,
      maxName: MAX_NAME,
      maxDescription: MAX_DESCRIPTION,
    });
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }, [isEditMode, permission, formData, imageFile, categoryId, subcategoryId, siblingSubSubcategories, subSubcategoryId]);

  const handleSubmit = useCallback(
    async (event) => {
      event.preventDefault();
      if (isSubmitting) return;
      if (isEditMode && !permission.canEdit) {
        setErrors({ submit: permission.reason || "You are not allowed to edit this sub-subcategory." });
        return;
      }
      if (!validate()) return;

      setIsSubmitting(true);
      try {
        if (!isEditMode) {
          const payload = {
            parentId: subcategoryId,
            name: formData.name.trim(),
            description: formData.description.trim(),
            isActive: Boolean(formData.isActive),
            imageFile: imageFile || null,
          };
          await dispatch(createCategory(payload)).unwrap();
        } else {
          const payload = {
            name: formData.name.trim(),
            description: formData.description.trim(),
            isActive: Boolean(formData.isActive),
            imageFile: imageFile || null,
          };
          await dispatch(updateCategory({ categoryId: subSubcategoryId, ...payload })).unwrap();
        }
        navigate("/seller/categories", { replace: true });
      } catch (error) {
        console.error("Sub-subcategory save error:", error);
        setErrors({
          submit: error?.message || error?.response?.data?.message || categoryError || `Unable to ${isEditMode ? "update" : "create"} sub-subcategory.`,
        });
      } finally {
        setIsSubmitting(false);
      }
    },
    [isSubmitting, isEditMode, permission, validate, subcategoryId, formData, imageFile, dispatch, navigate, subSubcategoryId, categoryError]
  );

  const loading = isSubmitting || createLoading || updateLoading;

  if (isEditMode && !currentItem && !categoryLoading) {
    return <NotFound onBack={() => navigate("/seller/categories")} />;
  }

  if (isEditMode && currentItem && !permission.canEdit) {
    return (
      <PermissionDenied
        onBack={() => navigate("/seller/categories")}
        item={currentItem}
        locked={locked}
        reason={permission.reason}
      />
    );
  }

  return (
    <section className="min-h-screen bg-seller-cream py-8 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl animate-seller-fade-up">
        <div className="mb-6">
          <CategoryFormHeader isEditMode={isEditMode} onBack={() => navigate("/seller/categories")} />
        </div>

        <form onSubmit={handleSubmit} noValidate className="relative overflow-hidden rounded-3xl border border-seller-border bg-seller-white shadow-seller-xl">
          <div className="absolute top-0 left-0 h-1.5 w-full bg-gradient-to-r from-seller-gold-deep via-seller-gold to-transparent" />

          {errors.submit && (
            <div className="m-5 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-4 text-red-700 animate-seller-pop-in">
              <i className="bi bi-exclamation-triangle-fill mt-0.5" />
              <span className="text-sm font-medium">{errors.submit}</span>
            </div>
          )}

          {!errors.submit && categoryMessage && !isSubmitting && (
            <div className="m-5 flex items-start gap-3 rounded-xl border border-seller-gold-200 bg-seller-gold-50 px-4 py-4 text-seller-navy animate-seller-pop-in">
              <i className="bi bi-check-circle-fill mt-0.5 text-seller-gold-deep" />
              <span className="text-sm font-medium">{categoryMessage}</span>
            </div>
          )}

          {isEditMode && (
            <div className="mx-5 mt-5 flex items-start gap-3 rounded-xl border border-seller-gold-200 bg-seller-gold-50 px-4 py-4 animate-seller-fade-in">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-seller-gold text-seller-navy">
                <i className={locked ? "bi bi-lock-fill" : "bi bi-unlock-fill"} />
              </div>
              <div>
                <strong className="block text-sm font-bold text-seller-navy">
                  {locked ? "Locked Sub-Subcategory" : "Unused Sub-Subcategory"}
                </strong>
                <p className="mt-1 text-sm leading-6 text-seller-muted">
                  {locked ? "This item is locked because it is being used by a product." : "This item is currently available for editing because it has not been locked by product usage."}
                </p>
              </div>
            </div>
          )}

          <div className="p-5 sm:p-8 space-y-6">
            <ParentSelect
              eyebrow="PARENT CATEGORY"
              title="Select Category"
              icon="bi-folder-fill"
              value={categoryId}
              error={errors.category}
              disabled={isEditMode}
              onChange={handleCategoryChange}
              headerLabel="Root Categories"
              options={categories.map((cat) => ({
                id: getId(cat),
                name: getName(cat),
                description: "Category",
                icon: "bi-folder-fill",
              }))}
            />

            <ParentSelect
              eyebrow="PARENT SUBCATEGORY"
              title="Select Subcategory"
              icon="bi-diagram-3-fill"
              value={subcategoryId}
              error={errors.subcategory}
              disabled={!selectedCategory || isEditMode}
              onChange={handleSubcategoryChange}
              headerLabel="Subcategories"
              placeholder={selectedCategory ? "Select a subcategory..." : "Select category first"}
              options={subcategories.map((sub) => ({
                id: getId(sub),
                name: getName(sub),
                description: "Subcategory",
                icon: "bi-diagram-3-fill",
              }))}
            />

            <FormField
              label="Sub-Subcategory Name"
              required
              count={formData.name.length}
              max={MAX_NAME}
              error={errors.name}
              icon="bi-tag"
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
                placeholder="Describe the products that belong to this sub-subcategory..."
                onChange={handleChange}
                disabled={isEditMode && !canEdit}
              />
            </FormField>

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

            <StatusField active={formData.isActive} label="Sub-Subcategory Status" />
          </div>

          <footer className="flex flex-col-reverse gap-3 border-t border-seller-border bg-seller-cream/60 p-5 sm:flex-row sm:justify-end sm:px-8">
            <button
              type="button"
              disabled={loading}
              onClick={() => navigate("/seller/categories")}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-seller-border bg-seller-white px-5 py-3 text-sm font-semibold text-seller-navy transition-all duration-200 hover:border-seller-gold hover:bg-seller-gold-50 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <i className="bi bi-x-lg" />
              Cancel
            </button>

            <button
              type="submit"
              disabled={loading || (isEditMode && !canEdit)}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-seller-navy px-6 py-3 text-sm font-bold text-seller-white shadow-seller-button transition-all duration-200 hover:bg-seller-navy-hover hover:shadow-seller-button-hover active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? (
                <>
                  <span className="h-4 w-4 animate-seller-spinner rounded-full border-2 border-white/30 border-t-white" />
                  Saving...
                </>
              ) : (
                <>
                  <i className={`bi ${isEditMode ? "bi-check-lg" : "bi-plus-lg"}`} />
                  {isEditMode ? "Update Sub-Subcategory" : "Create Sub-Subcategory"}
                </>
              )}
            </button>
          </footer>
        </form>
      </div>
    </section>
  );
};

export default memo(SubSubcategoryForm);