"use strict";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  useLocation,
  useNavigate,
  useParams,
} from "react-router-dom";

import {
  useDispatch,
  useSelector,
} from "react-redux";

import { useSeller } from "../../../contexts/seller/SellerContext";

/* =========================================================
   REDUX
========================================================= */

import {
  createCategory as createCategoryThunk,
  updateCategory as updateCategoryThunk,
  fetchCategory,
  fetchCategories,
  fetchRootCategories,
  selectCategories,
  selectRootCategories,
  selectCategoriesLoaded,
  selectRootCategoriesLoaded,
  selectCategoryById,
} from "../../../redux/seller/categorySlice";

/* =========================================================
   HELPERS
========================================================= */

import {
  normalizeId,
  getId,
  getName,
  getCategoryId,
  getCategoryChildren,
  getImageUrl,
  isItemLocked,
} from "../../../utils/seller/category/subcategoryHelpers";

/* =========================================================
   PERMISSIONS
========================================================= */

import {
  isAdminSeller,
  getFallbackPermission,
} from "../../../utils/seller/category/subcategoryPermissions";

/* =========================================================
   VALIDATION
========================================================= */

import {
  validateSubcategoryForm,
  ALLOWED_IMAGE_TYPES,
  MAX_IMAGE_SIZE,
} from "../../../utils/seller/category/subcategoryValidation";

/* =========================================================
   CONSTANTS
========================================================= */

const EMPTY_ARRAY = [];

const EMPTY_FORM = {
  name: "",
  description: "",
  image: "",
  isActive: true,
};

// OPTIMIZATION: Pre-compiled Set for O(1) file type lookups
const ALLOWED_IMAGE_TYPES_SET = new Set(ALLOWED_IMAGE_TYPES);

/* =========================================================
   FILE HELPER
========================================================= */

const isFile = (value) => {
  return typeof File !== "undefined" && value instanceof File;
};

/* =========================================================
   CONDITION ERROR
========================================================= */

const isConditionError = (error) => {
  return (
    error?.name === "ConditionError" ||
    error?.message === "Aborted due to condition callback returning false."
  );
};

/* =========================================================
   ERROR MESSAGE
========================================================= */

const getErrorMessage = (error, fallback = "Something went wrong.") => {
  const possibleMessages = [
    error?.response?.data?.message,
    error?.response?.data?.error,
    error?.data?.message,
    error?.data?.error,
    error?.message,
  ];

  const message = possibleMessages.find(
    (value) => typeof value === "string" && value.trim().length > 0
  );

  return message?.trim() || fallback;
};

/* =========================================================
   RESPONSE ITEM EXTRACTOR
========================================================= */

// OPTIMIZATION: Cleaned up logic to reduce unnecessary loops
const extractItem = (response) => {
  let value = response;

  for (let index = 0; index < 6; index += 1) {
    if (!value) return null;
    if (Array.isArray(value)) return value[0] ?? null;
    if (typeof value !== "object") return null;

    if (value.category && typeof value.category === "object") {
      value = value.category;
      continue;
    }
    if (value.item && typeof value.item === "object") {
      value = value.item;
      continue;
    }
    if (value.result && typeof value.result === "object") {
      value = value.result;
      continue;
    }
    if (value.data && typeof value.data === "object") {
      value = value.data;
      continue;
    }

    if (value.id || value._id || value.uuid) return value;
    return null;
  }
  return null;
};

/* =========================================================
   HOOK
========================================================= */

export const useSubcategoryForm = () => {
  /* =======================================================
     ROUTER & CONTEXT
  ======================================================= */
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useDispatch();
  const { subcategoryId } = useParams();

  const { seller, getItemPermission, canEditSubcategory } = useSeller();

  /* =======================================================
     MODE
  ======================================================= */
  const isEditMode = Boolean(subcategoryId);

  const normalizedSubcategoryId = useMemo(
    () => normalizeId(subcategoryId),
    [subcategoryId]
  );

  /* =======================================================
     REDUX SELECTORS
  ======================================================= */
  const rootCategories = useSelector(selectRootCategories);
  const allCategories = useSelector(selectCategories);
  
  const categories = isEditMode ? allCategories : rootCategories;

  const categoriesLoaded = useSelector(selectCategoriesLoaded);
  const rootCategoriesLoaded = useSelector(selectRootCategoriesLoaded);

  const categoryLoading = useSelector((state) => {
    const categoryState = state.categories;
    return Boolean(
      categoryState?.loading ||
      categoryState?.rootLoading ||
      categoryState?.categoryLoading?.[normalizedSubcategoryId]
    );
  });

  const cachedSubcategory = useSelector((state) => {
    if (!normalizedSubcategoryId) return null;
    return selectCategoryById(state, normalizedSubcategoryId) ?? null;
  });

  /* =======================================================
     REFS
  ======================================================= */
  const objectUrlRef = useRef(null);
  const fileInputRef = useRef(null);
  const editRequestIdRef = useRef(0);

  /* =======================================================
     STATE
  ======================================================= */
  const [categoryId, setCategoryId] = useState(
    () => normalizeId(location.state?.categoryId) ?? ""
  );

  const [formData, setFormData] = useState(EMPTY_FORM);
  const [imageFile, setImageFile] = useState(null);
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [currentSubcategory, setCurrentSubcategory] = useState(null);
  const [editDataLoading, setEditDataLoading] = useState(
    Boolean(isEditMode && normalizedSubcategoryId)
  );

  /* =======================================================
     RESET WHEN ROUTE CHANGES
  ======================================================= */
  useEffect(() => {
    editRequestIdRef.current += 1;
    setCurrentSubcategory(null);
    setEditDataLoading(Boolean(isEditMode && normalizedSubcategoryId));

    if (!isEditMode) {
      setCategoryId(normalizeId(location.state?.categoryId) ?? "");
      setFormData({ ...EMPTY_FORM });
      setImageFile(null);
      setErrors({});
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }, [isEditMode, normalizedSubcategoryId, location.state?.categoryId]);

  /* =======================================================
     LOAD CATEGORIES
  ======================================================= */
  useEffect(() => {
    if (!isEditMode) {
      if (rootCategoriesLoaded) return;
      dispatch(fetchRootCategories()).catch((error) => {
        if (!isConditionError(error)) console.error("Failed to load root categories:", error);
      });
      return;
    }

    if (categoriesLoaded) return;
    dispatch(fetchCategories()).catch((error) => {
      if (!isConditionError(error)) console.error("Failed to load categories:", error);
    });
  }, [dispatch, isEditMode, categoriesLoaded, rootCategoriesLoaded]);

  /* =======================================================
     LOAD EDIT SUBCATEGORY
  ======================================================= */
  useEffect(() => {
    if (!isEditMode || !normalizedSubcategoryId) {
      setEditDataLoading(false);
      return;
    }

    if (cachedSubcategory) {
      setCurrentSubcategory(cachedSubcategory);
      setEditDataLoading(false);
      return;
    }

    const requestId = ++editRequestIdRef.current;
    let cancelled = false;

    setCurrentSubcategory(null);
    setEditDataLoading(true);

    const loadSubcategory = async () => {
      try {
        const response = await dispatch(fetchCategory(normalizedSubcategoryId)).unwrap();
        if (cancelled || requestId !== editRequestIdRef.current) return;

        const item = extractItem(response);
        if (!item) {
          setCurrentSubcategory(null);
          setErrors({ submit: "Unable to load the selected subcategory." });
          return;
        }

        const itemId = normalizeId(item.id ?? item._id ?? item.uuid ?? normalizedSubcategoryId) || normalizedSubcategoryId;
        const parentId = normalizeId(
          item.categoryId ?? item.parentId ?? item.parentCategoryId ?? 
          item.parent?.id ?? item.parent?._id ?? item.parentCategory?.id ?? item.parentCategory?._id ?? ""
        );

        const normalizedItem = { ...item, id: itemId, categoryId: parentId || null };
        setCurrentSubcategory(normalizedItem);
        if (parentId) setCategoryId(parentId);

      } catch (error) {
        if (cancelled || requestId !== editRequestIdRef.current) return;
        if (isConditionError(error)) return;

        console.error("Failed to load subcategory:", error);
        setCurrentSubcategory(null);
        setErrors({ submit: getErrorMessage(error, "Unable to load subcategory.") });
      } finally {
        if (!cancelled && requestId === editRequestIdRef.current) {
          setEditDataLoading(false);
        }
      }
    };

    loadSubcategory();

    return () => { cancelled = true; };
  }, [dispatch, isEditMode, normalizedSubcategoryId, cachedSubcategory]);

  /* =======================================================
     CATEGORY LOOKUP MAP (MAJOR SPEED OPTIMIZATION)
     ---------------------------------------------------------
     Replaces O(n) Array.find() with O(1) Map.get()
  ======================================================= */
  const categoryLookup = useMemo(() => {
    const map = new Map();
    for (let i = 0; i < categories.length; i++) {
      const cat = categories[i];
      const catId = normalizeId(getCategoryId(cat));
      const genericId = normalizeId(getId(cat));
      
      if (catId) map.set(catId, cat);
      if (genericId && genericId !== catId) map.set(genericId, cat);
    }
    return map;
  }, [categories]);

  /* =======================================================
     RESOLVE PARENT CATEGORY
  ======================================================= */
  const selectedCategory = useMemo(() => {
    const selectedId = normalizeId(categoryId);
    if (!selectedId) return null;

    // Fast O(1) lookup
    const match = categoryLookup.get(selectedId);
    if (match) return match;

    // Fallback to API parent
    if (currentSubcategory) {
      const parent = currentSubcategory.parent ?? currentSubcategory.parentCategory;
      if (parent) {
        const parentId = normalizeId(getId(parent) ?? parent.id ?? parent._id);
        if (parentId === selectedId) return parent;
      }
    }
    return null;
  }, [categoryLookup, categoryId, currentSubcategory]);

  /* =======================================================
     SIBLING SUBCATEGORIES
  ======================================================= */
  const siblingSubcategories = useMemo(() => {
    if (selectedCategory) {
      const children = getCategoryChildren(selectedCategory);
      if (children.length > 0) return children;
    }

    if (currentSubcategory && normalizeId(getId(currentSubcategory)) === normalizedSubcategoryId) {
      return [currentSubcategory];
    }

    return EMPTY_ARRAY;
  }, [selectedCategory, currentSubcategory, normalizedSubcategoryId]);

  /* =======================================================
     ADMIN & PERMISSION
  ======================================================= */
  const admin = useMemo(() => isAdminSeller(seller), [seller]);

  const permission = useMemo(() => {
    if (!isEditMode) {
      return { canEdit: true, canDelete: false, isLocked: false, isCreator: false, isAdmin: admin, reason: "" };
    }

    if (editDataLoading && !currentSubcategory) {
      return { canEdit: false, canDelete: false, isLocked: false, isCreator: false, isAdmin: admin, reason: "" };
    }

    if (!currentSubcategory) {
      return { canEdit: false, canDelete: false, isLocked: false, isCreator: false, isAdmin: admin, reason: "Subcategory not found." };
    }

    if (typeof getItemPermission === "function") {
      try {
        const result = getItemPermission(currentSubcategory);
        if (result) {
          return {
            canEdit: Boolean(result.canEdit),
            canDelete: Boolean(result.canDelete),
            isLocked: Boolean(result.isLocked ?? result.locked ?? isItemLocked(currentSubcategory)),
            isCreator: Boolean(result.isCreator),
            isAdmin: Boolean(result.isAdmin ?? admin),
            reason: typeof result.reason === "string" ? result.reason : "",
          };
        }
      } catch (error) {
        console.warn("getItemPermission failed:", error);
      }
    }

    if (typeof canEditSubcategory === "function") {
      try {
        const result = canEditSubcategory(currentSubcategory);
        if (typeof result === "boolean") {
          const itemLocked = isItemLocked(currentSubcategory);
          return {
            canEdit: result,
            canDelete: result,
            isLocked: itemLocked,
            isCreator: result,
            isAdmin: admin,
            reason: result ? "" : itemLocked ? "This subcategory is locked. Only an administrator can modify it." : "You do not have permission to edit this subcategory.",
          };
        }
      } catch (error) {
        console.warn("canEditSubcategory failed:", error);
      }
    }

    const fallback = getFallbackPermission(currentSubcategory, seller);
    return {
      canEdit: Boolean(fallback?.canEdit),
      canDelete: Boolean(fallback?.canDelete),
      isLocked: Boolean(fallback?.isLocked ?? fallback?.locked ?? isItemLocked(currentSubcategory)),
      isCreator: Boolean(fallback?.isCreator),
      isAdmin: Boolean(fallback?.isAdmin ?? admin),
      reason: typeof fallback?.reason === "string" ? fallback.reason : "",
    };
  }, [isEditMode, editDataLoading, currentSubcategory, seller, admin, getItemPermission, canEditSubcategory]);

  const locked = useMemo(() => {
    if (!currentSubcategory) return false;
    return Boolean(permission.isLocked || isItemLocked(currentSubcategory));
  }, [permission.isLocked, currentSubcategory]);

  /* =======================================================
     EXISTING IMAGE
  ======================================================= */
  const existingImage = useMemo(() => {
    if (!currentSubcategory) return "";
    const image = getImageUrl(currentSubcategory) ?? currentSubcategory.imageUrl ?? currentSubcategory.image?.url ?? (typeof currentSubcategory.image === "string" ? currentSubcategory.image : "") ?? "";
    return typeof image === "string" ? image : "";
  }, [currentSubcategory]);

  /* =======================================================
     POPULATE EDIT FORM (OPTIMIZED)
  ======================================================= */
  useEffect(() => {
    if (!isEditMode || !currentSubcategory) return;

    const name = getName(currentSubcategory) ?? currentSubcategory.name ?? currentSubcategory.categoryName ?? "";
    const description = currentSubcategory.description ?? currentSubcategory.desc ?? "";
    const parentId = normalizeId(
      currentSubcategory.categoryId ?? currentSubcategory.parentId ?? currentSubcategory.parentCategoryId ?? 
      currentSubcategory.parent?.id ?? currentSubcategory.parent?._id ?? currentSubcategory.parentCategory?.id ?? currentSubcategory.parentCategory?._id ?? ""
    );

    if (parentId) setCategoryId(parentId);

    // OPTIMIZATION: Only update state if values actually changed to prevent extra renders
    setFormData((prev) => {
      const nextForm = {
        name: String(name),
        description: String(description),
        image: existingImage,
        isActive: Boolean(currentSubcategory.isActive ?? currentSubcategory.active ?? true),
      };
      
      if (
        prev.name === nextForm.name &&
        prev.description === nextForm.description &&
        prev.image === nextForm.image &&
        prev.isActive === nextForm.isActive
      ) {
        return prev; // Return previous state to bail out of re-render
      }
      return nextForm;
    });

    setImageFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    setErrors({});
  }, [isEditMode, currentSubcategory, existingImage]);

  /* =======================================================
     OBJECT URL CLEANUP
  ======================================================= */
  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, []);

  /* =======================================================
     HANDLERS
  ======================================================= */
  const handleChange = useCallback((event) => {
    if (!event?.target) return;
    const { name, value, type, checked } = event.target;
    if (!name) return;

    const nextValue = type === "checkbox" ? Boolean(checked) : value;

    setFormData((prev) => ({ ...prev, [name]: nextValue }));
    setErrors((prev) => ({ ...prev, [name]: "", submit: "" }));
  }, []);

  const handleCategoryChange = useCallback((value) => {
    setCategoryId(normalizeId(value) ?? "");
    setErrors((prev) => ({ ...prev, category: "", submit: "" }));
  }, []);

  const handleImageChange = useCallback((eventOrFile) => {
    const file = eventOrFile?.target?.files?.[0] ?? (isFile(eventOrFile) ? eventOrFile : null);
    if (!file) return;

    const fileType = String(file.type ?? "").trim().toLowerCase();

    // OPTIMIZATION: Use Set for O(1) lookup instead of Array.includes()
    if (!ALLOWED_IMAGE_TYPES_SET.has(fileType)) {
      setErrors((prev) => ({ ...prev, image: "Only JPG, JPEG, PNG, WEBP and GIF images are allowed.", submit: "" }));
      if (eventOrFile?.target) eventOrFile.target.value = "";
      return;
    }

    if (file.size <= 0 || file.size > MAX_IMAGE_SIZE) {
      setErrors((prev) => ({ ...prev, image: file.size <= 0 ? "The selected image is empty." : "Image size must be 5 MB or less.", submit: "" }));
      if (eventOrFile?.target) eventOrFile.target.value = "";
      return;
    }

    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    const previewUrl = URL.createObjectURL(file);
    objectUrlRef.current = previewUrl;

    setImageFile(file);
    setFormData((prev) => ({ ...prev, image: previewUrl }));
    setErrors((prev) => ({ ...prev, image: "", submit: "" }));
  }, []);

  const removeImage = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
    
    setImageFile(null);
    setFormData((prev) => ({ ...prev, image: isEditMode ? existingImage : "" }));
    setErrors((prev) => ({ ...prev, image: "", submit: "" }));
  }, [isEditMode, existingImage]);

  /* =======================================================
     VALIDATION & SUBMIT
  ======================================================= */
  const validate = useCallback(() => {
    const nextErrors = validateSubcategoryForm({
      formData,
      categoryId,
      siblingSubcategories,
      subcategoryId: normalizedSubcategoryId,
      isEditMode,
      imageFile,
    });

    const safeErrors = nextErrors && typeof nextErrors === "object" ? nextErrors : {};
    setErrors(safeErrors);
    return Object.keys(safeErrors).length === 0;
  }, [formData, categoryId, siblingSubcategories, normalizedSubcategoryId, isEditMode, imageFile]);

  const buildCreatePayload = useCallback(() => ({
    name: String(formData.name ?? "").trim(),
    description: String(formData.description ?? "").trim(),
    parentId: normalizeId(categoryId),
    imageFile: isFile(imageFile) ? imageFile : null,
  }), [formData.name, formData.description, categoryId, imageFile]);

  const buildUpdatePayload = useCallback(() => ({
    name: String(formData.name ?? "").trim(),
    description: String(formData.description ?? "").trim(),
    imageFile: isFile(imageFile) ? imageFile : null,
  }), [formData.name, formData.description, imageFile]);

  const handleSubmit = useCallback(async (event) => {
    event?.preventDefault();
    if (isSubmitting) return;

    if (isEditMode && !currentSubcategory) {
      setErrors({ submit: editDataLoading ? "Please wait while the subcategory is loading." : "Subcategory not found." });
      return;
    }

    if (isEditMode && !permission.canEdit) {
      setErrors({ submit: permission.reason || "You do not have permission to edit this subcategory." });
      return;
    }

    if (isEditMode && locked && !admin) {
      setErrors({ submit: "This subcategory is locked. Only an administrator can modify it." });
      return;
    }

    if (!validate()) return;

    setIsSubmitting(true);
    setErrors((prev) => ({ ...prev, submit: "" }));

    try {
      if (!isEditMode) {
        await dispatch(createCategoryThunk(buildCreatePayload())).unwrap();
      } else {
        const payload = buildUpdatePayload();
        await dispatch(updateCategoryThunk({
          id: normalizedSubcategoryId,
          name: payload.name,
          description: payload.description,
          imageFile: payload.imageFile,
        })).unwrap();
      }
      navigate("/seller/categories", { replace: true });
    } catch (error) {
      if (isConditionError(error)) return;
      console.error("Subcategory save error:", error);
      setErrors({
        submit: getErrorMessage(error, isEditMode ? "Unable to update subcategory." : "Unable to create subcategory."),
      });
    } finally {
      setIsSubmitting(false);
    }
  }, [
    dispatch, isSubmitting, isEditMode, currentSubcategory, editDataLoading,
    permission, locked, admin, validate, buildCreatePayload, buildUpdatePayload,
    normalizedSubcategoryId, navigate,
  ]);

  /* =======================================================
     RETURN
  ======================================================= */
  return {
    navigate,
    categories,
    rootCategories,
    categoryLoading,
    categoriesLoaded,
    rootCategoriesLoaded,
    isEditMode,
    subcategoryId,
    normalizedSubcategoryId,
    editDataLoading,
    categoryId,
    setCategoryId,
    selectedCategory,
    handleCategoryChange,
    formData,
    setFormData,
    imageFile,
    fileInputRef,
    errors,
    isSubmitting,
    currentSubcategory,
    siblingSubcategories,
    permission,
    locked,
    admin,
    handleChange,
    handleImageChange,
    removeImage,
    handleSubmit,
  };
};

export default useSubcategoryForm;