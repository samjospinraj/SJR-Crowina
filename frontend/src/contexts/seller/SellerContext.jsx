"use strict";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

/* =========================================================
   SELLER CONTEXT
   SJR CROWNIA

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

   IMPORTANT
   ---------------------------------------------------------
   Category DATA is NOT managed here.

   Category DATA:
      Redux Toolkit
         ↓
      categorySlice.js

   Real-time CATEGORY DATA:
      Socket.IO
         ↓
      SocketProvider
         ↓
      categorySlice.js

   SellerContext:
      AUTH + PERMISSIONS ONLY
========================================================= */

const SellerContext = createContext(null);

/* =========================================================
   STORAGE KEYS
========================================================= */

const SELLER_STORAGE_KEY =
  "sjr_crownia_seller";

const SELLER_TOKEN_KEY =
  "sjr_crownia_seller_token";

/* =========================================================
   SAME-TAB AUTH EVENT
   ---------------------------------------------------------
   Browser "storage" event does NOT fire in the same tab
   that changes localStorage.

   Therefore SellerContext dispatches this custom event
   after login/logout/token changes.

   SocketProvider listens for this event.
========================================================= */

const SELLER_AUTH_EVENT =
  "sjr-crownia:seller-auth-changed";

/* =========================================================
   ROLE CONSTANTS
========================================================= */

const ROLES = Object.freeze({
  SELLER: "seller",
  ADMIN: "admin",
  SUPER_ADMIN: "super_admin",
});

/* =========================================================
   VALID ROLES
========================================================= */

const VALID_ROLES =
  Object.values(ROLES);

/* =========================================================
   SAFE JSON PARSE
========================================================= */

const safeParse = (
  value,
  fallback = null
) => {
  try {
    if (!value) {
      return fallback;
    }

    const parsed =
      JSON.parse(value);

    return parsed ?? fallback;
  } catch (error) {
    console.error(
      "SellerContext JSON parse error:",
      error
    );

    return fallback;
  }
};

/* =========================================================
   GET STORED SELLER
========================================================= */

const getStoredSeller = () => {
  if (
    typeof window === "undefined"
  ) {
    return null;
  }

  const storedSeller =
    window.localStorage.getItem(
      SELLER_STORAGE_KEY
    );

  return safeParse(
    storedSeller,
    null
  );
};

/* =========================================================
   GET STORED TOKEN
========================================================= */

const getStoredToken = () => {
  if (
    typeof window === "undefined"
  ) {
    return null;
  }

  const storedToken =
    window.localStorage.getItem(
      SELLER_TOKEN_KEY
    );

  if (
    typeof storedToken !== "string" ||
    !storedToken.trim()
  ) {
    return null;
  }

  return storedToken.trim();
};

/* =========================================================
   NORMALIZE ROLE
   ---------------------------------------------------------
   Supports:

   seller
   SELLER

   admin
   ADMIN

   super_admin
   SUPER_ADMIN
   super-admin
   super admin
   SUPERADMIN
========================================================= */

const normalizeRole = (
  user
) => {
  if (!user) {
    return "";
  }

  const rawRole =
    user.role ||
    user.userType ||
    user.accountType ||
    "";

  const role = String(rawRole)
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

  /* -------------------------------------------------------
     SELLER
  ------------------------------------------------------- */

  if (role === "seller") {
    return ROLES.SELLER;
  }

  /* -------------------------------------------------------
     ADMIN
  ------------------------------------------------------- */

  if (role === "admin") {
    return ROLES.ADMIN;
  }

  /* -------------------------------------------------------
     SUPER ADMIN
  ------------------------------------------------------- */

  if (
    role === "super_admin" ||
    role === "superadmin"
  ) {
    return ROLES.SUPER_ADMIN;
  }

  return "";
};

/* =========================================================
   GET USER ID
========================================================= */

const getUserId = (
  user
) => {
  if (!user) {
    return null;
  }

  return (
    user._id ||
    user.id ||
    user.sellerId ||
    user.userId ||
    null
  );
};

/* =========================================================
   VALID SELLER OBJECT
========================================================= */

const isValidSellerObject = (
  user
) => {
  if (
    !user ||
    typeof user !== "object" ||
    Array.isArray(user)
  ) {
    return false;
  }

  const userId =
    getUserId(user);

  const role =
    normalizeRole(user);

  if (!userId) {
    return false;
  }

  if (
    !VALID_ROLES.includes(role)
  ) {
    return false;
  }

  return true;
};

/* =========================================================
   NORMALIZE SELLER OBJECT
========================================================= */

const normalizeSellerObject = (
  user
) => {
  if (
    !isValidSellerObject(user)
  ) {
    return null;
  }

  return {
    ...user,
    role: normalizeRole(user),
  };
};

/* =========================================================
   GET ITEM OWNER / CREATOR ID
========================================================= */

const getOwnerId = (
  item
) => {
  if (!item) {
    return null;
  }

  const createdBy =
    item.createdBy;

  /* -------------------------------------------------------
     createdBy OBJECT
  ------------------------------------------------------- */

  if (
    createdBy &&
    typeof createdBy === "object"
  ) {
    return (
      createdBy._id ||
      createdBy.id ||
      createdBy.sellerId ||
      createdBy.userId ||
      null
    );
  }

  /* -------------------------------------------------------
     createdBy PRIMITIVE
  ------------------------------------------------------- */

  if (
    typeof createdBy === "string" ||
    typeof createdBy === "number"
  ) {
    return createdBy;
  }

  /* -------------------------------------------------------
     BACKWARD COMPATIBILITY
  ------------------------------------------------------- */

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

const isLockedItem = (
  item
) => {
  if (!item) {
    return false;
  }

  return item.isLocked === true;
};

/* =========================================================
   DISPATCH SAME-TAB AUTH EVENT
========================================================= */

const dispatchSellerAuthEvent = (
  action
) => {
  if (
    typeof window === "undefined"
  ) {
    return;
  }

  try {
    window.dispatchEvent(
      new CustomEvent(
        SELLER_AUTH_EVENT,
        {
          detail: {
            action,
            timestamp:
              Date.now(),
          },
        }
      )
    );
  } catch (error) {
    console.error(
      "SellerContext auth event error:",
      error
    );
  }
};

/* =========================================================
   SELLER PROVIDER
========================================================= */

export const SellerProvider = ({
  children,
}) => {
  /* =======================================================
     AUTH STATE
  ======================================================= */

  const [
    seller,
    setSeller,
  ] = useState(null);

  const [
    token,
    setToken,
  ] = useState(null);

  const [
    loading,
    setLoading,
  ] = useState(true);

  /* =======================================================
     INITIAL AUTHENTICATION
  ======================================================= */

  useEffect(() => {
    let mounted = true;

    const initializeAuth = () => {
      try {
        const storedSeller =
          getStoredSeller();

        const storedToken =
          getStoredToken();

        const normalizedSeller =
          normalizeSellerObject(
            storedSeller
          );

        /* -----------------------------------------------
           VALID SESSION
        ------------------------------------------------ */

        if (
          normalizedSeller &&
          storedToken
        ) {
          if (!mounted) {
            return;
          }

          setSeller(
            normalizedSeller
          );

          setToken(
            storedToken
          );

          return;
        }

        /* -----------------------------------------------
           INVALID / INCOMPLETE SESSION
        ------------------------------------------------ */

        if (!mounted) {
          return;
        }

        setSeller(null);

        setToken(null);

        if (
          typeof window !==
          "undefined"
        ) {
          localStorage.removeItem(
            SELLER_STORAGE_KEY
          );

          localStorage.removeItem(
            SELLER_TOKEN_KEY
          );
        }
      } catch (error) {
        console.error(
          "SellerContext initialization error:",
          error
        );

        if (!mounted) {
          return;
        }

        setSeller(null);

        setToken(null);

        if (
          typeof window !==
          "undefined"
        ) {
          localStorage.removeItem(
            SELLER_STORAGE_KEY
          );

          localStorage.removeItem(
            SELLER_TOKEN_KEY
          );
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    initializeAuth();

    return () => {
      mounted = false;
    };
  }, []);

  /* =======================================================
     SAME-TAB + CROSS-TAB AUTH SYNCHRONIZATION
======================================================= */

  useEffect(() => {
    if (
      typeof window === "undefined"
    ) {
      return undefined;
    }

    /* -----------------------------------------------------
       SAME-TAB EVENT
    ----------------------------------------------------- */

    const handleSellerAuthChanged =
      () => {
        const storedSeller =
          getStoredSeller();

        const storedToken =
          getStoredToken();

        const normalizedSeller =
          normalizeSellerObject(
            storedSeller
          );

        if (
          normalizedSeller &&
          storedToken
        ) {
          setSeller(
            normalizedSeller
          );

          setToken(
            storedToken
          );

          return;
        }

        setSeller(null);

        setToken(null);
      };

    /* -----------------------------------------------------
       CROSS-TAB STORAGE EVENT
    ----------------------------------------------------- */

    const handleStorageChange =
      (event) => {
        if (
          event.storageArea !==
          window.localStorage
        ) {
          return;
        }

        if (
          event.key !==
            SELLER_STORAGE_KEY &&
          event.key !==
            SELLER_TOKEN_KEY
        ) {
          return;
        }

        handleSellerAuthChanged();
      };

    window.addEventListener(
      SELLER_AUTH_EVENT,
      handleSellerAuthChanged
    );

    window.addEventListener(
      "storage",
      handleStorageChange
    );

    return () => {
      window.removeEventListener(
        SELLER_AUTH_EVENT,
        handleSellerAuthChanged
      );

      window.removeEventListener(
        "storage",
        handleStorageChange
      );
    };
  }, []);

  /* =======================================================
     LOGIN SELLER
======================================================= */

  const loginSeller =
    useCallback(
      (
        sellerData,
        sellerToken
      ) => {
        /* -------------------------------------------------
           VALIDATE SELLER
        ------------------------------------------------- */

        if (
          !isValidSellerObject(
            sellerData
          )
        ) {
          console.error(
            "SellerContext: Invalid seller data."
          );

          return {
            success: false,
            message:
              "Invalid seller account data.",
          };
        }

        /* -------------------------------------------------
           VALIDATE TOKEN
        ------------------------------------------------- */

        if (
          !sellerToken ||
          typeof sellerToken !==
            "string" ||
          !sellerToken.trim()
        ) {
          console.error(
            "SellerContext: Authentication token is missing."
          );

          return {
            success: false,
            message:
              "Authentication token is required.",
          };
        }

        /* -------------------------------------------------
           NORMALIZE ROLE
        ------------------------------------------------- */

        const role =
          normalizeRole(
            sellerData
          );

        if (
          !VALID_ROLES.includes(
            role
          )
        ) {
          return {
            success: false,
            message:
              "You do not have permission to access the seller portal.",
          };
        }

        /* -------------------------------------------------
           NORMALIZE SELLER
        ------------------------------------------------- */

        const normalizedSeller = {
          ...sellerData,
          role,
        };

        const normalizedToken =
          sellerToken.trim();

        /* -------------------------------------------------
           SAVE REACT STATE
        ------------------------------------------------- */

        setSeller(
          normalizedSeller
        );

        setToken(
          normalizedToken
        );

        /* -------------------------------------------------
           PERSIST STORAGE
        ------------------------------------------------- */

        if (
          typeof window !==
          "undefined"
        ) {
          localStorage.setItem(
            SELLER_STORAGE_KEY,
            JSON.stringify(
              normalizedSeller
            )
          );

          localStorage.setItem(
            SELLER_TOKEN_KEY,
            normalizedToken
          );

          /*
           * IMPORTANT:
           *
           * "storage" event does not fire
           * in the same browser tab.
           *
           * This custom event tells SocketProvider
           * to connect immediately.
           */

          dispatchSellerAuthEvent(
            "login"
          );
        }

        return {
          success: true,
          seller:
            normalizedSeller,
          token:
            normalizedToken,
          message:
            "Seller logged in successfully.",
        };
      },
      []
    );

  /* =======================================================
     UPDATE SELLER
======================================================= */

  const updateSeller =
    useCallback(
      (updatedSeller) => {
        if (
          !isValidSellerObject(
            updatedSeller
          )
        ) {
          return {
            success: false,
            message:
              "Invalid seller data.",
          };
        }

        const normalizedSeller = {
          ...updatedSeller,
          role:
            normalizeRole(
              updatedSeller
            ),
        };

        setSeller(
          normalizedSeller
        );

        if (
          typeof window !==
          "undefined"
        ) {
          localStorage.setItem(
            SELLER_STORAGE_KEY,
            JSON.stringify(
              normalizedSeller
            )
          );

          dispatchSellerAuthEvent(
            "seller-updated"
          );
        }

        return {
          success: true,
          seller:
            normalizedSeller,
          message:
            "Seller updated successfully.",
        };
      },
      []
    );

  /* =======================================================
     LOGOUT SELLER
======================================================= */

  const logoutSeller =
    useCallback(() => {
      /* -------------------------------------------------
         CLEAR REACT STATE
      ------------------------------------------------- */

      setSeller(null);

      setToken(null);

      /* -------------------------------------------------
         CLEAR STORAGE
      ------------------------------------------------- */

      if (
        typeof window !==
        "undefined"
      ) {
        localStorage.removeItem(
          SELLER_STORAGE_KEY
        );

        localStorage.removeItem(
          SELLER_TOKEN_KEY
        );

        /*
         * IMPORTANT:
         *
         * SocketProvider receives this event
         * and disconnects the socket immediately.
         */

        dispatchSellerAuthEvent(
          "logout"
        );
      }

      return {
        success: true,
        message:
          "Seller logged out successfully.",
      };
    }, []);

  /* =======================================================
     AUTHENTICATED STATUS
======================================================= */

  const isSellerLoggedIn =
    useMemo(() => {
      return Boolean(
        seller &&
        token &&
        isValidSellerObject(
          seller
        )
      );
    }, [
      seller,
      token,
    ]);

  /* =======================================================
     SELLER ROLE
======================================================= */

  const sellerRole =
    useMemo(() => {
      return normalizeRole(
        seller
      );
    }, [seller]);

  /* =======================================================
     ADMIN
======================================================= */

  const isAdmin =
    useMemo(() => {
      return (
        isSellerLoggedIn &&
        sellerRole ===
          ROLES.ADMIN
      );
    }, [
      isSellerLoggedIn,
      sellerRole,
    ]);

  /* =======================================================
     SUPER ADMIN
======================================================= */

  const isSuperAdmin =
    useMemo(() => {
      return (
        isSellerLoggedIn &&
        sellerRole ===
          ROLES.SUPER_ADMIN
      );
    }, [
      isSellerLoggedIn,
      sellerRole,
    ]);

  /* =======================================================
     ADMINISTRATIVE ACCESS
======================================================= */

  const hasAdministrativeAccess =
    useMemo(() => {
      return Boolean(
        isAdmin ||
        isSuperAdmin
      );
    }, [
      isAdmin,
      isSuperAdmin,
    ]);

  /* =======================================================
     SELLER ID
======================================================= */

  const sellerId =
    useMemo(() => {
      return getUserId(
        seller
      );
    }, [seller]);

  /* =======================================================
     CURRENT SELLER ID
======================================================= */

  const currentSellerId =
    useMemo(() => {
      if (!sellerId) {
        return null;
      }

      return String(
        sellerId
      );
    }, [sellerId]);

  /* =======================================================
     CREATOR CHECK
======================================================= */

  const isCreatedBySeller =
    useCallback(
      (item) => {
        if (
          !item ||
          !currentSellerId
        ) {
          return false;
        }

        const creatorId =
          getOwnerId(item);

        if (
          creatorId === null ||
          creatorId === undefined
        ) {
          return false;
        }

        return (
          String(
            creatorId
          ) ===
          currentSellerId
        );
      },
      [currentSellerId]
    );

  /* =======================================================
     LOCK CHECKS
======================================================= */

  const isItemLocked =
    useCallback(
      (item) =>
        isLockedItem(item),
      []
    );

  const isCategoryLocked =
    useCallback(
      (category) =>
        isLockedItem(category),
      []
    );

  const isSubcategoryLocked =
    useCallback(
      (subcategory) =>
        isLockedItem(subcategory),
      []
    );

  const isSubSubcategoryLocked =
    useCallback(
      (subSubcategory) =>
        isLockedItem(
          subSubcategory
        ),
      []
    );

  /* =======================================================
     CREATE PERMISSIONS
======================================================= */

  const canCreateCategory =
    isSellerLoggedIn;

  const canCreateSubcategory =
    isSellerLoggedIn;

  const canCreateSubSubcategory =
    isSellerLoggedIn;

  const canCreateProduct =
    isSellerLoggedIn;

  /* =======================================================
     GENERIC EDIT PERMISSION
======================================================= */

  const canEditItem =
    useCallback(
      (item) => {
        if (
          !item ||
          !isSellerLoggedIn
        ) {
          return false;
        }

        /* -----------------------------------------------
           ADMIN / SUPER ADMIN
        ------------------------------------------------ */

        if (
          hasAdministrativeAccess
        ) {
          return true;
        }

        /* -----------------------------------------------
           LOCKED ITEM
        ------------------------------------------------ */

        if (
          isLockedItem(item)
        ) {
          return false;
        }

        /* -----------------------------------------------
           CREATOR ONLY
        ------------------------------------------------ */

        return isCreatedBySeller(
          item
        );
      },
      [
        isSellerLoggedIn,
        hasAdministrativeAccess,
        isCreatedBySeller,
      ]
    );

  /* =======================================================
     GENERIC DELETE PERMISSION
======================================================= */

  const canDeleteItem =
    useCallback(
      (item) => {
        if (
          !item ||
          !isSellerLoggedIn
        ) {
          return false;
        }

        /* -----------------------------------------------
           ADMIN / SUPER ADMIN
        ------------------------------------------------ */

        if (
          hasAdministrativeAccess
        ) {
          return true;
        }

        /* -----------------------------------------------
           LOCKED ITEM
        ------------------------------------------------ */

        if (
          isLockedItem(item)
        ) {
          return false;
        }

        /* -----------------------------------------------
           CREATOR ONLY
        ------------------------------------------------ */

        return isCreatedBySeller(
          item
        );
      },
      [
        isSellerLoggedIn,
        hasAdministrativeAccess,
        isCreatedBySeller,
      ]
    );

  /* =======================================================
     CATEGORY PERMISSIONS
======================================================= */

  const canEditCategory =
    useCallback(
      (category) =>
        canEditItem(category),
      [canEditItem]
    );

  const canDeleteCategory =
    useCallback(
      (category) =>
        canDeleteItem(category),
      [canDeleteItem]
    );

  /* =======================================================
     SUBCATEGORY PERMISSIONS
======================================================= */

  const canEditSubcategory =
    useCallback(
      (subcategory) =>
        canEditItem(subcategory),
      [canEditItem]
    );

  const canDeleteSubcategory =
    useCallback(
      (subcategory) =>
        canDeleteItem(subcategory),
      [canDeleteItem]
    );

  /* =======================================================
     SUB-SUBCATEGORY PERMISSIONS
======================================================= */

  const canEditSubSubcategory =
    useCallback(
      (subSubcategory) =>
        canEditItem(
          subSubcategory
        ),
      [canEditItem]
    );

  const canDeleteSubSubcategory =
    useCallback(
      (subSubcategory) =>
        canDeleteItem(
          subSubcategory
        ),
      [canDeleteItem]
    );

  /* =======================================================
     PRODUCT EDIT
======================================================= */

  const canEditProduct =
    useCallback(
      (product) => {
        if (
          !product ||
          !isSellerLoggedIn
        ) {
          return false;
        }

        if (
          hasAdministrativeAccess
        ) {
          return true;
        }

        const ownerId =
          getOwnerId(product);

        if (
          ownerId === null ||
          ownerId === undefined
        ) {
          return false;
        }

        return (
          String(ownerId) ===
          currentSellerId
        );
      },
      [
        isSellerLoggedIn,
        hasAdministrativeAccess,
        currentSellerId,
      ]
    );

  /* =======================================================
     PRODUCT DELETE
======================================================= */

  const canDeleteProduct =
    useCallback(
      (product) => {
        if (
          !product ||
          !isSellerLoggedIn
        ) {
          return false;
        }

        if (
          hasAdministrativeAccess
        ) {
          return true;
        }

        const ownerId =
          getOwnerId(product);

        if (
          ownerId === null ||
          ownerId === undefined
        ) {
          return false;
        }

        return (
          String(ownerId) ===
          currentSellerId
        );
      },
      [
        isSellerLoggedIn,
        hasAdministrativeAccess,
        currentSellerId,
      ]
    );

  /* =======================================================
     SHOULD LOCK CATEGORY
======================================================= */

  const shouldLockCategory =
    useCallback(
      (category) => {
        if (!category) {
          return false;
        }

        return (
          category.isLocked !==
          true
        );
      },
      []
    );

  /* =======================================================
     SHOULD LOCK SUBCATEGORY
======================================================= */

  const shouldLockSubcategory =
    useCallback(
      (subcategory) => {
        if (!subcategory) {
          return false;
        }

        return (
          subcategory.isLocked !==
          true
        );
      },
      []
    );

  /* =======================================================
     SHOULD LOCK SUB-SUBCATEGORY
======================================================= */

  const shouldLockSubSubcategory =
    useCallback(
      (subSubcategory) => {
        if (!subSubcategory) {
          return false;
        }

        return (
          subSubcategory.isLocked !==
          true
        );
      },
      []
    );

  /* =======================================================
     PRODUCT CLASSIFICATION LOCK STATE
======================================================= */

  const getProductCategoryLockState =
    useCallback(
      (product) => {
        if (!product) {
          return {
            categoryLocked: false,
            subcategoryLocked: false,
            subSubcategoryLocked: false,
            isFullyLocked: false,
          };
        }

        const category =
          product.category ||
          null;

        const subcategory =
          product.subcategory ||
          null;

        const subSubcategory =
          product.subSubcategory ||
          product.subsubcategory ||
          null;

        const categoryLocked =
          category?.isLocked ===
          true;

        const subcategoryLocked =
          subcategory?.isLocked ===
          true;

        const subSubcategoryLocked =
          subSubcategory?.isLocked ===
          true;

        const classifications = [
          category,
          subcategory,
          subSubcategory,
        ].filter(Boolean);

        const isFullyLocked =
          classifications.length >
            0 &&
          classifications.every(
            (item) =>
              item?.isLocked ===
              true
          );

        return {
          categoryLocked,
          subcategoryLocked,
          subSubcategoryLocked,
          isFullyLocked,
        };
      },
      []
    );

  /* =======================================================
     CURRENT SELLER CREATOR
======================================================= */

  const isCurrentSellerCreator =
    useCallback(
      (item) =>
        isCreatedBySeller(item),
      [isCreatedBySeller]
    );

  /* =======================================================
     CAN MANAGE ITEM
======================================================= */

  const canManageItem =
    useCallback(
      (item) =>
        canEditItem(item),
      [canEditItem]
    );

  /* =======================================================
     ITEM PERMISSION INFORMATION
======================================================= */

  const getItemPermission =
    useCallback(
      (item) => {
        if (!item) {
          return {
            canEdit: false,
            canDelete: false,
            isLocked: false,
            isCreator: false,
            isAdmin: false,
            reason:
              "Item not found.",
          };
        }

        if (!isSellerLoggedIn) {
          return {
            canEdit: false,
            canDelete: false,
            isLocked:
              isLockedItem(item),
            isCreator: false,
            isAdmin: false,
            reason:
              "You must login first.",
          };
        }

        const locked =
          isLockedItem(item);

        const creator =
          isCreatedBySeller(item);

        /* -----------------------------------------------
           ADMINISTRATOR
        ------------------------------------------------ */

        if (
          hasAdministrativeAccess
        ) {
          return {
            canEdit: true,
            canDelete: true,
            isLocked: locked,
            isCreator: creator,
            isAdmin: true,
            reason:
              "Administrator has full control.",
          };
        }

        /* -----------------------------------------------
           LOCKED
        ------------------------------------------------ */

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

        /* -----------------------------------------------
           CREATOR + UNUSED
        ------------------------------------------------ */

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

        /* -----------------------------------------------
           OTHER SELLER
        ------------------------------------------------ */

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
      [
        isSellerLoggedIn,
        hasAdministrativeAccess,
        isCreatedBySeller,
      ]
    );

  /* =======================================================
     CONTEXT VALUE
======================================================= */

  const contextValue =
    useMemo(
      () => ({
        /* -----------------------------------------------
           AUTH
        ------------------------------------------------ */

        seller,
        sellerId,
        currentSellerId,
        token,
        loading,
        isSellerLoggedIn,

        /* -----------------------------------------------
           ROLE
        ------------------------------------------------ */

        sellerRole,
        isAdmin,
        isSuperAdmin,
        hasAdministrativeAccess,

        /* -----------------------------------------------
           AUTH ACTIONS
        ------------------------------------------------ */

        loginSeller,
        updateSeller,
        logoutSeller,

        /* -----------------------------------------------
           CREATOR
        ------------------------------------------------ */

        isCreatedBySeller,
        isCurrentSellerCreator,

        /* -----------------------------------------------
           LOCK
        ------------------------------------------------ */

        isItemLocked,
        isCategoryLocked,
        isSubcategoryLocked,
        isSubSubcategoryLocked,

        /* -----------------------------------------------
           CREATE
        ------------------------------------------------ */

        canCreateCategory,
        canCreateSubcategory,
        canCreateSubSubcategory,
        canCreateProduct,

        /* -----------------------------------------------
           CATEGORY
        ------------------------------------------------ */

        canEditCategory,
        canDeleteCategory,

        /* -----------------------------------------------
           SUBCATEGORY
        ------------------------------------------------ */

        canEditSubcategory,
        canDeleteSubcategory,

        /* -----------------------------------------------
           SUB-SUBCATEGORY
        ------------------------------------------------ */

        canEditSubSubcategory,
        canDeleteSubSubcategory,

        /* -----------------------------------------------
           GENERIC
        ------------------------------------------------ */

        canEditItem,
        canDeleteItem,
        canManageItem,

        /* -----------------------------------------------
           PRODUCT
        ------------------------------------------------ */

        canEditProduct,
        canDeleteProduct,

        /* -----------------------------------------------
           CLASSIFICATION
        ------------------------------------------------ */

        shouldLockCategory,
        shouldLockSubcategory,
        shouldLockSubSubcategory,
        getProductCategoryLockState,

        /* -----------------------------------------------
           PERMISSION
        ------------------------------------------------ */

        getItemPermission,
      }),
      [
        seller,
        sellerId,
        currentSellerId,
        token,
        loading,
        isSellerLoggedIn,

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
    <SellerContext.Provider
      value={contextValue}
    >
      {children}
    </SellerContext.Provider>
  );
};

/* =========================================================
   USE SELLER
========================================================= */

export const useSeller = () => {
  const context =
    useContext(
      SellerContext
    );

  if (!context) {
    throw new Error(
      "useSeller must be used inside SellerProvider"
    );
  }

  return context;
};

/* =========================================================
   DEFAULT EXPORT
========================================================= */

export default SellerContext;