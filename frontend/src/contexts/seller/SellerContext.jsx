"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER CONTEXT

   FILE:
   src/context/SellerContext.jsx

   RESPONSIBILITY
   ---------------------------------------------------------
   • Seller authentication
   • Seller session persistence
   • Seller JWT token
   • Seller role
   • Admin / Super Admin access
   • Seller ownership checks
   • Classification permissions
   • Same-tab authentication events
   • Cross-tab authentication synchronization
   • Name normalization (fixes "sa as" display bug)
========================================================= */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

/* =========================================================
   ✅ FIX: CREATE THE CONTEXT
   ---------------------------------------------------------
   This was missing entirely. Without it:
     • <SellerContext.Provider> → ReferenceError
     • useContext(SellerContext) → ReferenceError
========================================================= */

const SellerContext = createContext(null);

/* =========================================================
   STORAGE KEYS
   ========================================================= */

const SELLER_STORAGE_KEY = "sjr_crownia_seller";
const SELLER_TOKEN_KEY = "sjr_crownia_seller_token";

/* =========================================================
   SAME-TAB AUTH EVENT
   ========================================================= */

const SELLER_AUTH_EVENT = "sjr-crownia:seller-auth-changed";

/* =========================================================
   ROLE CONSTANTS
   ========================================================= */

const ROLES = Object.freeze({
  SELLER: "seller",
  ADMIN: "admin",
  SUPER_ADMIN: "super_admin",
});

const VALID_ROLES = Object.values(ROLES);

/* =========================================================
   SAFE STORAGE
   ========================================================= */

const safeLocalStorage = () => {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    /* Safari private mode, sandboxed iframe, etc. */
  }
  return null;
};

const safeGetItem = (storage, key) => {
  if (!storage) return null;
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
};

const safeSetItem = (storage, key, value) => {
  if (!storage) return false;
  try {
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
};

const safeRemoveItem = (storage, key) => {
  if (!storage) return;
  try {
    storage.removeItem(key);
  } catch {
    /* ignore */
  }
};

/* =========================================================
   SAFE JSON PARSE
   ========================================================= */

const safeParse = (value, fallback = null) => {
  try {
    if (!value) return fallback;
    const parsed = JSON.parse(value);
    return parsed ?? fallback;
  } catch (error) {
    console.error("SellerContext JSON parse error:", error);
    return fallback;
  }
};

/* =========================================================
   GET STORED SELLER
   ========================================================= */

const getStoredSeller = () => {
  const storage = safeLocalStorage();
  const raw = safeGetItem(storage, SELLER_STORAGE_KEY);
  return safeParse(raw, null);
};

/* =========================================================
   GET STORED TOKEN
   ========================================================= */

const getStoredToken = () => {
  const storage = safeLocalStorage();
  const storedToken = safeGetItem(storage, SELLER_TOKEN_KEY);
  if (typeof storedToken !== "string" || !storedToken.trim()) return null;
  return storedToken.trim();
};

/* =========================================================
   NORMALIZE ROLE
   ========================================================= */

const normalizeRole = (user) => {
  if (!user) return "";

  const rawRole = user.role || user.userType || user.accountType || "";

  const role = String(rawRole)
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

  if (role === "seller") return ROLES.SELLER;
  if (role === "admin") return ROLES.ADMIN;
  if (role === "super_admin" || role === "superadmin") {
    return ROLES.SUPER_ADMIN;
  }

  return "";
};

/* =========================================================
   GET USER ID
   ========================================================= */

const getUserId = (user) => {
  if (!user) return null;
  return (
    user._id ||
    user.id ||
    user.sellerId ||
    user.userId ||
    null
  );
};

/* =========================================================
   NAME RESOLUTION HELPERS
   ========================================================= */

const firstNonEmptyString = (...candidates) => {
  for (const c of candidates) {
    if (typeof c === "string") {
      const trimmed = c.trim();
      if (trimmed) return trimmed;
    }
  }
  return "";
};

const isSuspectFragment = (s) => {
  if (!s || typeof s !== "string") return true;
  const t = s.trim().toLowerCase();
  if (!t || t.length < 2) return true;
  if (t === "sa" || t === "as") return true;
  return false;
};

const deriveOwnerName = (seller) => {
  if (!seller || typeof seller !== "object") return "";

  const explicit = firstNonEmptyString(
    seller.sellerName,
    seller.seller_name,
    seller.owner,
    seller.fullName,
    seller.full_name,
    seller.name
  );
  if (explicit) return explicit;

  const first =
    typeof seller.firstName === "string"
      ? seller.firstName
      : typeof seller.first_name === "string"
      ? seller.first_name
      : "";

  const last =
    typeof seller.lastName === "string"
      ? seller.lastName
      : typeof seller.last_name === "string"
      ? seller.last_name
      : "";

  const firstOk = !isSuspectFragment(first);
  const lastOk = !isSuspectFragment(last);

  if (firstOk && lastOk) {
    const combined = `${first.trim()} ${last.trim()}`
      .replace(/\s+/g, " ")
      .trim();
    if (combined.toLowerCase() !== "sa as") return combined;
  }

  if (firstOk) return first.trim();
  if (lastOk) return last.trim();

  const store = firstNonEmptyString(
    seller.storeName,
    seller.store_name,
    seller.businessName,
    seller.business_name
  );
  if (store) return store;

  return "";
};

const deriveStoreName = (seller) => {
  if (!seller || typeof seller !== "object") return "";
  return firstNonEmptyString(
    seller.storeName,
    seller.store_name,
    seller.businessName,
    seller.business_name
  );
};

/* =========================================================
   VALID SELLER OBJECT
   ========================================================= */

const isValidSellerObject = (user) => {
  if (!user || typeof user !== "object" || Array.isArray(user)) {
    return false;
  }

  const userId = getUserId(user);
  const role = normalizeRole(user);

  if (!userId) return false;
  if (!VALID_ROLES.includes(role)) return false;

  return true;
};

/* =========================================================
   NORMALIZE SELLER OBJECT
   ========================================================= */

const normalizeSellerObject = (user) => {
  if (!isValidSellerObject(user)) return null;

  const role = normalizeRole(user);
  const cleanOwner = deriveOwnerName(user);
  const cleanStore = deriveStoreName(user);

  return {
    ...user,
    role,
    sellerName: cleanOwner,
    owner: cleanOwner,
    storeName: cleanStore,
  };
};

/* =========================================================
   OWNER ID
   ========================================================= */

const getOwnerId = (item) => {
  if (!item) return null;

  const createdBy = item.createdBy;

  if (createdBy && typeof createdBy === "object") {
    return (
      createdBy._id ||
      createdBy.id ||
      createdBy.sellerId ||
      createdBy.userId ||
      null
    );
  }

  if (typeof createdBy === "string" || typeof createdBy === "number") {
    return createdBy;
  }

  return (
    item.creatorId ||
    item.sellerId ||
    item.ownerId ||
    item.userId ||
    null
  );
};

/* =========================================================
   LOCK CHECK
   ========================================================= */

const isLockedItem = (item) => {
  if (!item) return false;
  return item.isLocked === true;
};

/* =========================================================
   DISPATCH SAME-TAB AUTH EVENT
   ========================================================= */

const dispatchSellerAuthEvent = (action) => {
  if (typeof window === "undefined") return;

  try {
    window.dispatchEvent(
      new CustomEvent(SELLER_AUTH_EVENT, {
        detail: { action, timestamp: Date.now() },
      })
    );
  } catch (error) {
    console.error("SellerContext auth event error:", error);
  }
};

/* =========================================================
   SELLER PROVIDER
   ========================================================= */

export const SellerProvider = ({ children }) => {
  const [seller, setSeller] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);

  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  /* =======================================================
     INITIAL AUTHENTICATION
  ======================================================= */

  useEffect(() => {
    const initializeAuth = () => {
      try {
        const storedSeller = getStoredSeller();
        const storedToken = getStoredToken();
        const normalizedSeller = normalizeSellerObject(storedSeller);

        if (normalizedSeller && storedToken) {
          if (!mountedRef.current) return;
          setSeller(normalizedSeller);
          setToken(storedToken);

          const storage = safeLocalStorage();
          safeSetItem(
            storage,
            SELLER_STORAGE_KEY,
            JSON.stringify(normalizedSeller)
          );

          return;
        }

        if (!mountedRef.current) return;

        setSeller(null);
        setToken(null);

        const storage = safeLocalStorage();
        safeRemoveItem(storage, SELLER_STORAGE_KEY);
        safeRemoveItem(storage, SELLER_TOKEN_KEY);
      } catch (error) {
        console.error("SellerContext initialization error:", error);

        if (!mountedRef.current) return;

        setSeller(null);
        setToken(null);

        const storage = safeLocalStorage();
        safeRemoveItem(storage, SELLER_STORAGE_KEY);
        safeRemoveItem(storage, SELLER_TOKEN_KEY);
      } finally {
        if (mountedRef.current) setLoading(false);
      }
    };

    initializeAuth();
  }, []);

  /* =======================================================
     SAME-TAB + CROSS-TAB SYNC
  ======================================================= */

  useEffect(() => {
    if (typeof window === "undefined") return undefined;

    const handleSellerAuthChanged = () => {
      const storedSeller = getStoredSeller();
      const storedToken = getStoredToken();
      const normalizedSeller = normalizeSellerObject(storedSeller);

      if (normalizedSeller && storedToken) {
        setSeller(normalizedSeller);
        setToken(storedToken);
        return;
      }

      setSeller(null);
      setToken(null);
    };

    const handleStorageChange = (event) => {
      if (event.storageArea !== window.localStorage) return;
      if (
        event.key !== SELLER_STORAGE_KEY &&
        event.key !== SELLER_TOKEN_KEY
      ) {
        return;
      }
      handleSellerAuthChanged();
    };

    window.addEventListener(SELLER_AUTH_EVENT, handleSellerAuthChanged);
    window.addEventListener("storage", handleStorageChange);

    return () => {
      window.removeEventListener(
        SELLER_AUTH_EVENT,
        handleSellerAuthChanged
      );
      window.removeEventListener("storage", handleStorageChange);
    };
  }, []);

  /* =======================================================
     SELF-HEALING NAME EFFECT
  ======================================================= */

  useEffect(() => {
    if (!seller) return;

    const cleanOwner = deriveOwnerName(seller);
    const cleanStore = deriveStoreName(seller);

    const currentOwner =
      typeof seller.owner === "string" ? seller.owner.trim() : "";
    const currentStoreName =
      typeof seller.storeName === "string" ? seller.storeName.trim() : "";
    const currentSellerName =
      typeof seller.sellerName === "string" ? seller.sellerName.trim() : "";

    const needsRepair =
      currentOwner !== cleanOwner ||
      currentStoreName !== cleanStore ||
      currentSellerName !== cleanOwner;

    if (!needsRepair) return;

    const repaired = {
      ...seller,
      sellerName: cleanOwner,
      owner: cleanOwner,
      storeName: cleanStore,
    };

    setSeller(repaired);

    const storage = safeLocalStorage();
    safeSetItem(
      storage,
      SELLER_STORAGE_KEY,
      JSON.stringify(repaired)
    );
  }, [seller]);

  /* =======================================================
     LOGIN SELLER
  ======================================================= */

  const loginSeller = useCallback((sellerData, sellerToken) => {
    if (!isValidSellerObject(sellerData)) {
      console.error("SellerContext: Invalid seller data.");
      return {
        success: false,
        message: "Invalid seller account data.",
      };
    }

    if (
      !sellerToken ||
      typeof sellerToken !== "string" ||
      !sellerToken.trim()
    ) {
      console.error("SellerContext: Authentication token is missing.");
      return {
        success: false,
        message: "Authentication token is required.",
      };
    }

    const role = normalizeRole(sellerData);

    if (!VALID_ROLES.includes(role)) {
      return {
        success: false,
        message:
          "You do not have permission to access the seller portal.",
      };
    }

    const normalizedSeller = normalizeSellerObject({
      ...sellerData,
      role,
    });

    if (!normalizedSeller) {
      return {
        success: false,
        message: "Invalid seller account data.",
      };
    }

    const normalizedToken = sellerToken.trim();

    setSeller(normalizedSeller);
    setToken(normalizedToken);

    const storage = safeLocalStorage();
    safeSetItem(
      storage,
      SELLER_STORAGE_KEY,
      JSON.stringify(normalizedSeller)
    );
    safeSetItem(storage, SELLER_TOKEN_KEY, normalizedToken);

    dispatchSellerAuthEvent("login");

    return {
      success: true,
      seller: normalizedSeller,
      token: normalizedToken,
      message: "Seller logged in successfully.",
    };
  }, []);

  /* =======================================================
     UPDATE SELLER
  ======================================================= */

  const updateSeller = useCallback((updatedSeller) => {
    if (!isValidSellerObject(updatedSeller)) {
      return {
        success: false,
        message: "Invalid seller data.",
      };
    }

    const normalizedSeller = normalizeSellerObject(updatedSeller);

    if (!normalizedSeller) {
      return {
        success: false,
        message: "Invalid seller data.",
      };
    }

    setSeller(normalizedSeller);

    const storage = safeLocalStorage();
    safeSetItem(
      storage,
      SELLER_STORAGE_KEY,
      JSON.stringify(normalizedSeller)
    );

    dispatchSellerAuthEvent("seller-updated");

    return {
      success: true,
      seller: normalizedSeller,
      message: "Seller updated successfully.",
    };
  }, []);

  /* =======================================================
     LOGOUT SELLER
  ======================================================= */

  const logoutSeller = useCallback(() => {
    setSeller(null);
    setToken(null);

    const storage = safeLocalStorage();
    safeRemoveItem(storage, SELLER_STORAGE_KEY);
    safeRemoveItem(storage, SELLER_TOKEN_KEY);

    dispatchSellerAuthEvent("logout");

    return {
      success: true,
      message: "Seller logged out successfully.",
    };
  }, []);

  /* =======================================================
     DERIVED STATE
  ======================================================= */

  const isSellerLoggedIn = useMemo(() => {
    return Boolean(seller && token && isValidSellerObject(seller));
  }, [seller, token]);

  const sellerRole = useMemo(() => normalizeRole(seller), [seller]);

  const isAdmin = useMemo(() => {
    return isSellerLoggedIn && sellerRole === ROLES.ADMIN;
  }, [isSellerLoggedIn, sellerRole]);

  const isSuperAdmin = useMemo(() => {
    return isSellerLoggedIn && sellerRole === ROLES.SUPER_ADMIN;
  }, [isSellerLoggedIn, sellerRole]);

  const hasAdministrativeAccess = useMemo(() => {
    return Boolean(isAdmin || isSuperAdmin);
  }, [isAdmin, isSuperAdmin]);

  const sellerId = useMemo(() => getUserId(seller), [seller]);

  const currentSellerId = useMemo(() => {
    if (!sellerId) return null;
    return String(sellerId);
  }, [sellerId]);

  const sellerName = useMemo(() => deriveOwnerName(seller), [seller]);
  const storeName = useMemo(() => deriveStoreName(seller), [seller]);

  /* =======================================================
     CREATOR CHECK
  ======================================================= */

  const isCreatedBySeller = useCallback(
    (item) => {
      if (!item || !currentSellerId) return false;
      if (typeof item.isCreator === "boolean") return item.isCreator;

      const creatorId = getOwnerId(item);
      if (creatorId === null || creatorId === undefined) return false;

      return String(creatorId) === currentSellerId;
    },
    [currentSellerId]
  );

  /* =======================================================
     LOCK CHECKS
  ======================================================= */

  const isItemLocked = useCallback((item) => isLockedItem(item), []);
  const isCategoryLocked = useCallback(
    (category) => isLockedItem(category),
    []
  );
  const isSubcategoryLocked = useCallback(
    (subcategory) => isLockedItem(subcategory),
    []
  );
  const isSubSubcategoryLocked = useCallback(
    (subSubcategory) => isLockedItem(subSubcategory),
    []
  );

  /* =======================================================
     CREATE PERMISSIONS
  ======================================================= */

  const canCreateCategory = isSellerLoggedIn;
  const canCreateSubcategory = isSellerLoggedIn;
  const canCreateSubSubcategory = isSellerLoggedIn;
  const canCreateProduct = isSellerLoggedIn;

  /* =======================================================
     GENERIC EDIT / DELETE
  ======================================================= */

  const canEditItem = useCallback(
    (item) => {
      if (!item || !isSellerLoggedIn) return false;
      if (hasAdministrativeAccess) return true;
      if (isLockedItem(item)) return false;
      return isCreatedBySeller(item);
    },
    [isSellerLoggedIn, hasAdministrativeAccess, isCreatedBySeller]
  );

  const canDeleteItem = useCallback(
    (item) => {
      if (!item || !isSellerLoggedIn) return false;
      if (hasAdministrativeAccess) return true;
      if (isLockedItem(item)) return false;
      return isCreatedBySeller(item);
    },
    [isSellerLoggedIn, hasAdministrativeAccess, isCreatedBySeller]
  );

  /* =======================================================
     CATEGORY / SUBCATEGORY / SUB-SUBCATEGORY
  ======================================================= */

  const canEditCategory = useCallback(
    (category) => canEditItem(category),
    [canEditItem]
  );

  const canDeleteCategory = useCallback(
    (category) => canDeleteItem(category),
    [canDeleteItem]
  );

  const canEditSubcategory = useCallback(
    (subcategory) => canEditItem(subcategory),
    [canEditItem]
  );

  const canDeleteSubcategory = useCallback(
    (subcategory) => canDeleteItem(subcategory),
    [canDeleteItem]
  );

  const canEditSubSubcategory = useCallback(
    (subSubcategory) => canEditItem(subSubcategory),
    [canEditItem]
  );

  const canDeleteSubSubcategory = useCallback(
    (subSubcategory) => canDeleteItem(subSubcategory),
    [canDeleteItem]
  );

  /* =======================================================
     PRODUCT EDIT / DELETE
  ======================================================= */

  const canEditProduct = useCallback(
    (product) => {
      if (!product || !isSellerLoggedIn) return false;
      if (hasAdministrativeAccess) return true;

      const ownerId = getOwnerId(product);
      if (ownerId === null || ownerId === undefined) return false;

      return String(ownerId) === currentSellerId;
    },
    [isSellerLoggedIn, hasAdministrativeAccess, currentSellerId]
  );

  const canDeleteProduct = useCallback(
    (product) => {
      if (!product || !isSellerLoggedIn) return false;
      if (hasAdministrativeAccess) return true;

      const ownerId = getOwnerId(product);
      if (ownerId === null || ownerId === undefined) return false;

      return String(ownerId) === currentSellerId;
    },
    [isSellerLoggedIn, hasAdministrativeAccess, currentSellerId]
  );

  /* =======================================================
     SHOULD LOCK
  ======================================================= */

  const shouldLockCategory = useCallback((category) => {
    if (!category) return false;
    return category.isLocked !== true;
  }, []);

  const shouldLockSubcategory = useCallback((subcategory) => {
    if (!subcategory) return false;
    return subcategory.isLocked !== true;
  }, []);

  const shouldLockSubSubcategory = useCallback((subSubcategory) => {
    if (!subSubcategory) return false;
    return subSubcategory.isLocked !== true;
  }, []);

  /* =======================================================
     PRODUCT CLASSIFICATION LOCK STATE
  ======================================================= */

  const getProductCategoryLockState = useCallback((product) => {
    if (!product) {
      return {
        categoryLocked: false,
        subcategoryLocked: false,
        subSubcategoryLocked: false,
        isFullyLocked: false,
      };
    }

    const category = product.category || null;
    const subcategory = product.subcategory || null;
    const subSubcategory =
      product.subSubcategory || product.subsubcategory || null;

    const categoryLocked = category?.isLocked === true;
    const subcategoryLocked = subcategory?.isLocked === true;
    const subSubcategoryLocked = subSubcategory?.isLocked === true;

    const classifications = [category, subcategory, subSubcategory].filter(Boolean);

    const isFullyLocked =
      classifications.length > 0 &&
      classifications.every((item) => item?.isLocked === true);

    return {
      categoryLocked,
      subcategoryLocked,
      subSubcategoryLocked,
      isFullyLocked,
    };
  }, []);

  /* =======================================================
     ALIASES
  ======================================================= */

  const isCurrentSellerCreator = useCallback(
    (item) => isCreatedBySeller(item),
    [isCreatedBySeller]
  );

  const canManageItem = useCallback(
    (item) => canEditItem(item),
    [canEditItem]
  );

  /* =======================================================
     ITEM PERMISSION INFORMATION
  ======================================================= */

  const getItemPermission = useCallback(
    (item) => {
      if (!item) {
        return {
          canEdit: false,
          canDelete: false,
          isLocked: false,
          isCreator: false,
          isAdmin: false,
          reason: "Item not found.",
        };
      }

      if (!isSellerLoggedIn) {
        return {
          canEdit: false,
          canDelete: false,
          isLocked: isLockedItem(item),
          isCreator: false,
          isAdmin: false,
          reason: "You must login first.",
        };
      }

      const locked = isLockedItem(item);
      const creator = isCreatedBySeller(item);

      if (hasAdministrativeAccess) {
        return {
          canEdit: true,
          canDelete: true,
          isLocked: locked,
          isCreator: creator,
          isAdmin: true,
          reason: "Administrator has full control.",
        };
      }

      if (locked) {
        return {
          canEdit: false,
          canDelete: false,
          isLocked: true,
          isCreator: creator,
          isAdmin: false,
          reason:
            "This classification is locked because it is being used by a product.",
        };
      }

      if (creator) {
        return {
          canEdit: true,
          canDelete: true,
          isLocked: false,
          isCreator: true,
          isAdmin: false,
          reason:
            "You created this classification and it is not used yet.",
        };
      }

      return {
        canEdit: false,
        canDelete: false,
        isLocked: false,
        isCreator: false,
        isAdmin: false,
        reason:
          "Only the creator can edit or delete an unused classification.",
      };
    },
    [isSellerLoggedIn, hasAdministrativeAccess, isCreatedBySeller]
  );

  /* =======================================================
     CONTEXT VALUE
  ======================================================= */

  const contextValue = useMemo(
    () => ({
      /* AUTH */
      seller,
      sellerId,
      currentSellerId,
      token,
      loading,
      isSellerLoggedIn,

      /* DISPLAY */
      sellerName,
      storeName,

      /* ROLE */
      sellerRole,
      isAdmin,
      isSuperAdmin,
      hasAdministrativeAccess,

      /* ACTIONS */
      loginSeller,
      updateSeller,
      logoutSeller,

      /* CREATOR */
      isCreatedBySeller,
      isCurrentSellerCreator,

      /* LOCK */
      isItemLocked,
      isCategoryLocked,
      isSubcategoryLocked,
      isSubSubcategoryLocked,

      /* CREATE */
      canCreateCategory,
      canCreateSubcategory,
      canCreateSubSubcategory,
      canCreateProduct,

      /* CATEGORY */
      canEditCategory,
      canDeleteCategory,

      /* SUBCATEGORY */
      canEditSubcategory,
      canDeleteSubcategory,

      /* SUB-SUBCATEGORY */
      canEditSubSubcategory,
      canDeleteSubSubcategory,

      /* GENERIC */
      canEditItem,
      canDeleteItem,
      canManageItem,

      /* PRODUCT */
      canEditProduct,
      canDeleteProduct,

      /* CLASSIFICATION */
      shouldLockCategory,
      shouldLockSubcategory,
      shouldLockSubSubcategory,
      getProductCategoryLockState,

      /* PERMISSION */
      getItemPermission,
    }),
    [
      seller,
      sellerId,
      currentSellerId,
      token,
      loading,
      isSellerLoggedIn,
      sellerName,
      storeName,
      sellerRole,
      isAdmin,
      isSuperAdmin,
      hasAdministrativeAccess,
      loginSeller,
      updateSeller,
      logoutSeller,
      isCreatedBySeller,
      isCurrentSellerCreator,
      isItemLocked,
      isCategoryLocked,
      isSubcategoryLocked,
      isSubSubcategoryLocked,
      canCreateCategory,
      canCreateSubcategory,
      canCreateSubSubcategory,
      canCreateProduct,
      canEditCategory,
      canDeleteCategory,
      canEditSubcategory,
      canDeleteSubcategory,
      canEditSubSubcategory,
      canDeleteSubSubcategory,
      canEditItem,
      canDeleteItem,
      canManageItem,
      canEditProduct,
      canDeleteProduct,
      shouldLockCategory,
      shouldLockSubcategory,
      shouldLockSubSubcategory,
      getProductCategoryLockState,
      getItemPermission,
    ]
  );

  /* =======================================================
     PROVIDER
  ======================================================= */

  return (
    <SellerContext.Provider value={contextValue}>
      {children}
    </SellerContext.Provider>
  );
};

/* =========================================================
   USE SELLER
========================================================= */

export const useSeller = () => {
  const context = useContext(SellerContext);

  if (!context) {
    throw new Error("useSeller must be used inside SellerProvider");
  }

  return context;
};

/* =========================================================
   DEFAULT EXPORT
========================================================= */

export default SellerContext;