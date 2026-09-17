"use strict";

/* =========================================================
   CONSTANTS
========================================================= */

export const MAX_NAME = 80;
export const MAX_DESCRIPTION = 1000;
export const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

export const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
];

// Pre-compiled Sets for O(1) lookup speed (faster than Array.includes)
const ALLOWED_IMAGE_TYPES_SET = new Set(ALLOWED_IMAGE_TYPES);

const ALLOWED_IMAGE_EXTENSIONS = [
  "jpg",
  "jpeg",
  "png",
  "webp",
  "gif",
];

const ALLOWED_IMAGE_EXTENSIONS_SET = new Set(ALLOWED_IMAGE_EXTENSIONS);

/* =========================================================
   HELPERS
========================================================= */

/**
 * Safely convert any value into a trimmed string.
 */
function normalizeString(value) {
  if (value == null) return "";
  return String(value).trim();
}

/**
 * Normalize IDs so number/string IDs compare correctly.
 */
function normalizeCategoryId(value) {
  return normalizeString(value);
}

/**
 * Get an item's ID from different possible API shapes.
 */
function getItemId(item) {
  if (!item) return "";

  return normalizeCategoryId(
    item?.id ??
      item?._id ??
      item?.subcategoryId ??
      item?.categoryId ??
      item?.subSubcategoryId ??
      item?.uuid ??
      ""
  );
}

/**
 * Get an item's name from different possible API shapes.
 */
function getItemName(item) {
  if (!item) return "";

  return normalizeString(
    item?.name ??
      item?.subcategoryName ??
      item?.categoryName ??
      item?.subSubcategoryName ??
      item?.title ??
      ""
  );
}

/**
 * Get file extension safely.
 * 
 * OPTIMIZATION: Uses lastIndexOf + slice instead of split(".").
 * This avoids creating an unnecessary array in memory.
 */
function getFileExtension(file) {
  const fileName = normalizeString(file?.name);
  if (!fileName) return "";

  const dotIndex = fileName.lastIndexOf(".");
  
  // If no dot exists, or dot is the last character (e.g., "file.")
  if (dotIndex === -1 || dotIndex === fileName.length - 1) {
    return "";
  }

  // Only lowercase the extension part, not the whole filename
  return fileName.slice(dotIndex + 1).toLowerCase();
}

/**
 * Check whether a value is a File object.
 */
function isFileObject(value) {
  return typeof File !== "undefined" && value instanceof File;
}

/**
 * Check whether an existing image value is present.
 */
function hasExistingImage(image) {
  if (!image) return false;

  if (typeof image === "string" || typeof image === "number") {
    return normalizeString(image).length > 0;
  }

  if (typeof image === "object") {
    return Boolean(
      normalizeString(
        image?.url ??
          image?.imageUrl ??
          image?.imageURL ??
          image?.path ??
          image?.src ??
          ""
      )
    );
  }

  return false;
}

/* =========================================================
   IMAGE VALIDATION
========================================================= */

/**
 * Validate a newly selected image.
 */
export function validateImageFile(file) {
  /* -------------------------------------------------------
     No file
  ------------------------------------------------------- */
  if (!file) return "";

  /* -------------------------------------------------------
     Basic File validation
  ------------------------------------------------------- */
  if (!isFileObject(file)) {
    return "Please select a valid image file.";
  }

  /* -------------------------------------------------------
     FILE SIZE
  ------------------------------------------------------- */
  const fileSize = Number(file.size);

  if (!Number.isFinite(fileSize) || fileSize <= 0) {
    return "Please select a valid image file.";
  }

  if (fileSize > MAX_IMAGE_SIZE) {
    return "Image size must be 5 MB or smaller.";
  }

  /* -------------------------------------------------------
     FILE TYPE
  ------------------------------------------------------- */
  const fileType = normalizeString(file.type).toLowerCase();
  const fileExtension = getFileExtension(file);

  // Use Set.has() for instant lookup
  const typeIsAllowed = ALLOWED_IMAGE_TYPES_SET.has(fileType);
  const extensionIsAllowed = ALLOWED_IMAGE_EXTENSIONS_SET.has(fileExtension);

  /*
   * Accept the file when either the MIME type or the
   * extension identifies it as an allowed image.
   */
  if (!typeIsAllowed && !extensionIsAllowed) {
    return "Only JPG, JPEG, PNG, WEBP and GIF images are allowed.";
  }

  /*
   * If MIME type exists and is explicitly a non-image
   * type, do not trust a matching extension alone.
   */
  if (fileType && !typeIsAllowed && !fileType.startsWith("image/")) {
    return "Only JPG, JPEG, PNG, WEBP and GIF images are allowed.";
  }

  return "";
}

/* =========================================================
   DUPLICATE NAME VALIDATION
========================================================= */

/**
 * Check whether a sibling subcategory already uses the same name.
 */
function hasDuplicateSubcategoryName({
  name,
  siblingSubcategories = [],
  isEditMode = false,
  subcategoryId = "",
}) {
  if (!Array.isArray(siblingSubcategories) || siblingSubcategories.length === 0) {
    return false;
  }

  const normalizedName = normalizeString(name).toLowerCase();
  if (!normalizedName) return false;

  const currentId = normalizeCategoryId(subcategoryId);

  // OPTIMIZATION: Replaced .some() with a standard for loop.
  // This avoids creating a new function closure on every iteration.
  for (let i = 0; i < siblingSubcategories.length; i++) {
    const item = siblingSubcategories[i];
    if (!item) continue;

    const itemId = getItemId(item);

    // Ignore current subcategory while editing
    if (isEditMode && currentId && itemId === currentId) {
      continue;
    }

    const itemName = getItemName(item).toLowerCase();
    if (itemName === normalizedName) {
      return true; // Early exit on match
    }
  }

  return false;
}

/* =========================================================
   FORM VALIDATION
========================================================= */

/**
 * Validate the complete subcategory form.
 */
export function validateSubcategoryForm({
  formData = {},
  categoryId = "",
  siblingSubcategories = [],
  isEditMode = false,
  subcategoryId = "",
  imageFile = null,
} = {}) {
  const errors = {};

  /* -------------------------------------------------------
     NORMALIZE FORM VALUES
  ------------------------------------------------------- */
  const name = normalizeString(formData?.name);
  const description = normalizeString(formData?.description);
  const parentCategoryId = normalizeCategoryId(categoryId);
  const editing = Boolean(isEditMode);

  /* =======================================================
     PARENT CATEGORY
  ======================================================= */
  if (!parentCategoryId) {
    errors.category = "Please select a parent category.";
  }

  /* =======================================================
     SUBCATEGORY NAME
  ======================================================= */
  if (!name) {
    errors.name = "Subcategory name is required.";
  } else if (name.length < 2) {
    errors.name = "Subcategory name must contain at least 2 characters.";
  } else if (name.length > MAX_NAME) {
    errors.name = `Subcategory name cannot exceed ${MAX_NAME} characters.`;
  }

  /* =======================================================
     DUPLICATE NAME
  ======================================================= */
  if (
    !errors.name &&
    hasDuplicateSubcategoryName({
      name,
      siblingSubcategories,
      isEditMode: editing,
      subcategoryId,
    })
  ) {
    errors.name = "A subcategory with this name already exists under this category.";
  }

  /* =======================================================
     DESCRIPTION
  ======================================================= */
  if (!description) {
    errors.description = "Description is required.";
  } else if (description.length > MAX_DESCRIPTION) {
    errors.description = `Description cannot exceed ${MAX_DESCRIPTION} characters.`;
  }

  /* =======================================================
     IMAGE
  ======================================================= */
  
  // Validate newly selected image
  if (imageFile) {
    const imageError = validateImageFile(imageFile);
    if (imageError) {
      errors.image = imageError;
    }
  }

  // Determine whether an existing server image is available
  const existingImage = hasExistingImage(formData?.image);

  // Create mode: Image is required
  if (!editing && !imageFile && !existingImage) {
    errors.image = "Subcategory image is required.";
  }

  /*
   * Edit mode: Existing server image is allowed.
   * No image deletion is assumed here because the current
   * update contract treats imageFile: null as "keep current image".
   */

  return errors;
}

/* =========================================================
   BACKWARD-COMPATIBLE ALIAS
========================================================= */

export const validateSubcategory = validateSubcategoryForm;