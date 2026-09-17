"use strict";

/* =========================================================
   SUB-SUBCATEGORY VALIDATION (Optimized for Speed)
   ---------------------------------------------------------
   - Removed: Short Description validation
   - Optimized: Duplicate name check (O(n) -> O(1) loop break)
   - Optimized: String extraction and comparisons
========================================================= */

export const validateSubSubcategory = ({
  isEditMode,
  permission,
  formData,
  imageFile,
  categoryId,
  subcategoryId,
  siblingSubSubcategories = [], // Default to empty array for safety
  subSubcategoryId,
  maxName,
  maxDescription,
  // maxShort, <-- REMOVED: No longer needed
}) => {
  const nextErrors = {};

  /* =======================================================
     PERMISSION
  ======================================================= */
  if (isEditMode && !permission.canEdit) {
    nextErrors.submit =
      permission.reason || "You are not allowed to edit this sub-subcategory.";
    return nextErrors;
  }

  /* =======================================================
     NORMALIZE FORM VALUES (Calculated once for speed)
  ======================================================= */
  const name = (formData.name ?? "").trim();
  const description = (formData.description ?? "").trim();
  const normalizedName = name.toLowerCase();
  const currentId = String(subSubcategoryId || "");

  /* =======================================================
     PARENT CATEGORY
  ======================================================= */
  if (!categoryId) {
    nextErrors.category = "Please select a parent category.";
  }

  /* =======================================================
     PARENT SUBCATEGORY
  ======================================================= */
  if (!subcategoryId) {
    nextErrors.subcategory = "Please select a parent subcategory.";
  }

  /* =======================================================
     NAME
  ======================================================= */
  if (!name) {
    nextErrors.name = "Sub-subcategory name is required.";
  } else if (name.length < 2) {
    nextErrors.name = "Sub-subcategory name must contain at least 2 characters.";
  } else if (name.length > maxName) {
    nextErrors.name = `Sub-subcategory name cannot exceed ${maxName} characters.`;
  }

  /* =======================================================
     DUPLICATE NAME (Optimized with early break)
  ======================================================= */
  if (!nextErrors.name && Array.isArray(siblingSubSubcategories) && siblingSubSubcategories.length > 0) {
    let isDuplicate = false;

    for (let i = 0; i < siblingSubSubcategories.length; i++) {
      const item = siblingSubSubcategories[i];
      if (!item) continue;

      // Extract ID efficiently
      const itemId = String(
        item.id ??
          item._id ??
          item.categoryId ??
          item.subcategoryId ??
          item.subSubcategoryId ??
          ""
      );

      // Skip the current item during edit mode
      if (isEditMode && itemId === currentId) {
        continue;
      }

      // Extract Name efficiently (only lowercased once per item)
      const itemName = String(
        item.name ??
          item.categoryName ??
          item.subcategoryName ??
          item.subSubcategoryName ??
          item.title ??
          ""
      )
        .trim()
        .toLowerCase();

      if (itemName === normalizedName) {
        isDuplicate = true;
        break; // Early exit: stops the loop immediately on match
      }
    }

    if (isDuplicate) {
      nextErrors.name = "This sub-subcategory already exists under this subcategory.";
    }
  }

  /* =======================================================
     DESCRIPTION
  ======================================================= */
  if (!description) {
    nextErrors.description = "Description is required.";
  } else if (description.length > maxDescription) {
    nextErrors.description = `Description cannot exceed ${maxDescription} characters.`;
  }

  /* =======================================================
     IMAGE
  ======================================================= */
  if (!formData.image && !imageFile) {
    nextErrors.image = "Sub-subcategory image is required.";
  }

  return nextErrors;
};