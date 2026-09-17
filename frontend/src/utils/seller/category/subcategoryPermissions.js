"use strict";

import {
  getCreatorId,
  getSellerId,
  isItemLocked,
  // normalizeId, // Removed: No longer needed directly in this file
} from "./subcategoryHelpers";

/* =========================================================
   INTERNAL HELPERS
========================================================= */

// Pre-compiled Sets for O(1) boolean string lookups
const TRUE_VALUES = new Set(["true", "1", "yes"]);
const FALSE_VALUES = new Set(["false", "0", "no"]);

/**
 * Normalize a role value.
 */
function normalizeRole(value) {
  if (value == null) return "";
  
  return String(value)
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
}

/**
 * Safely interpret common boolean values.
 */
function toBoolean(value) {
  if (value == null || value === "") return false;
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;

  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (TRUE_VALUES.has(normalized)) return true;
    if (FALSE_VALUES.has(normalized)) return false;
  }

  return Boolean(value);
}

/* =========================================================
   ADMIN / SUPER ADMIN
========================================================= */

/**
 * Check whether the current seller has admin-level access.
 */
export function isAdminSeller(seller) {
  if (!seller) return false;

  const role = normalizeRole(
    seller?.role ??
      seller?.userRole ??
      seller?.accountRole ??
      seller?.type ??
      ""
  );

  // Early return if role matches (faster than checking flags)
  if (
    role === "admin" ||
    role === "administrator" ||
    role === "super_admin" ||
    role === "superadmin"
  ) {
    return true;
  }

  // Fallback to boolean flags
  return (
    toBoolean(seller?.isAdmin) ||
    toBoolean(seller?.isSuperAdmin)
  );
}

/* =========================================================
   CREATOR CHECK
========================================================= */

/**
 * Check whether the current seller created the category.
 * 
 * NOTE: getCreatorId and getSellerId from subcategoryHelpers
 * already return normalized IDs, so we don't need to call 
 * normalizeId again here.
 */
export function isCreatedByCurrentSeller(item, seller) {
  if (!item || !seller) return false;

  const creatorId = getCreatorId(item);
  const sellerId = getSellerId(seller);

  if (!creatorId || !sellerId) return false;

  return creatorId === sellerId;
}

/* =========================================================
   FALLBACK PERMISSION
========================================================= */

/**
 * Determine frontend fallback permissions.
 */
export function getFallbackPermission(item, seller) {
  // Calculate all states once
  const locked = isItemLocked(item);
  const admin = isAdminSeller(seller);
  const isCreator = isCreatedByCurrentSeller(item, seller);

  /* =======================================================
     ADMIN / SUPER ADMIN
  ======================================================= */
  if (admin) {
    return {
      canEdit: true,
      canDelete: true,
      locked,
      isAdmin: true,
      isCreator: false, // Admin acting on a category isn't necessarily the creator
      reason: locked
        ? "Admin access: locked category can be managed."
        : "Admin access granted.",
    };
  }

  /* =======================================================
     LOCKED CATEGORY
  ======================================================= */
  if (locked) {
    return {
      canEdit: false,
      canDelete: false,
      locked: true,
      isAdmin: false,
      isCreator,
      reason:
        "This category is locked because products are linked to it. Only an admin can modify it.",
    };
  }

  /* =======================================================
     ORIGINAL CREATOR
  ======================================================= */
  if (isCreator) {
    return {
      canEdit: true,
      canDelete: true,
      locked: false,
      isAdmin: false,
      isCreator: true,
      reason: "You are the creator of this category.",
    };
  }

  /* =======================================================
     OTHER SELLER
  ======================================================= */
  return {
    canEdit: false,
    canDelete: false,
    locked: false,
    isAdmin: false,
    isCreator: false,
    reason: "You do not have permission to modify this category.",
  };
}