"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER CATEGORY API
   =========================================================

   BASE:
   /api/seller/categories

   ENDPOINTS:

   POST   /api/seller/categories
   GET    /api/seller/categories
   GET    /api/seller/categories/root
   GET    /api/seller/categories/:id
   GET    /api/seller/categories/:id/children
   GET    /api/seller/categories/:id/hierarchy
   GET    /api/seller/categories/:id/path
   PUT    /api/seller/categories/:id
   DELETE /api/seller/categories/:id

   REALTIME:

   HTTP API
      ↓
   Backend Socket.IO
      ↓
   SocketProvider
      ↓
   Redux categorySlice
      ↓
   Seller UI

   IMPORTANT:

   Category data is NOT stored in localStorage.

   Seller A creates category
      ↓
   Backend saves category
      ↓
   Backend emits category:created
      ↓
   All connected sellers receive event
      ↓
   Redux updates immediately

   ========================================================= */


/* =========================================================
   API BASE URL
========================================================= */

const API_BASE_URL = String(
  import.meta.env.VITE_API_BASE_URL ||
    "http://localhost:5000"
)
  .trim()
  .replace(/\/+$/, "");


/* =========================================================
   CATEGORY URL
========================================================= */

const CATEGORY_URL =
  `${API_BASE_URL}/api/seller/categories`;


/* =========================================================
   TOKEN KEYS
========================================================= */

const TOKEN_KEYS = [
  "sjr_crownia_seller_token",
  "sellerToken",
  "seller_token",
  "token",
];


/* =========================================================
   IMAGE CONFIG
========================================================= */

const MAX_IMAGE_SIZE =
  5 * 1024 * 1024;

const ALLOWED_IMAGE_TYPES =
  new Set([
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
    "image/gif",
  ]);


/* =========================================================
   CONSTANTS
========================================================= */

const JSON_ACCEPT =
  "application/json";

const DEFAULT_SUCCESS_MESSAGE =
  "Request completed successfully.";

const NETWORK_ERROR_MESSAGE =
  "Unable to connect to the server. Please check whether the SJR CROWNIA backend is running.";


/* =========================================================
   STORAGE HELPER
========================================================= */

function getStorageValue(
  storage,
  key
) {
  try {
    if (!storage) {
      return null;
    }

    const value =
      storage.getItem(key);

    if (
      typeof value !== "string"
    ) {
      return null;
    }

    const trimmed =
      value.trim();

    return trimmed || null;
  } catch {
    return null;
  }
}


/* =========================================================
   GET TOKEN
=========================================================

   Priority:

   1. localStorage
   2. sessionStorage

   Primary:

   sjr_crownia_seller_token

   Legacy:

   sellerToken
   seller_token
   token

========================================================= */

function getToken() {
  /* -------------------------------------------------------
     LOCAL STORAGE
  ------------------------------------------------------- */

  if (
    typeof localStorage !==
    "undefined"
  ) {
    for (
      let i = 0;
      i < TOKEN_KEYS.length;
      i += 1
    ) {
      const token =
        getStorageValue(
          localStorage,
          TOKEN_KEYS[i]
        );

      if (token) {
        return token;
      }
    }
  }


  /* -------------------------------------------------------
     SESSION STORAGE
  ------------------------------------------------------- */

  if (
    typeof sessionStorage !==
    "undefined"
  ) {
    for (
      let i = 0;
      i < TOKEN_KEYS.length;
      i += 1
    ) {
      const token =
        getStorageValue(
          sessionStorage,
          TOKEN_KEYS[i]
        );

      if (token) {
        return token;
      }
    }
  }


  return null;
}


/* =========================================================
   AUTH HEADERS
========================================================= */

function getAuthHeaders() {
  const headers = {
    Accept: JSON_ACCEPT,
  };

  const token =
    getToken();

  if (token) {
    headers.Authorization =
      `Bearer ${token}`;
  }

  /*
   * IMPORTANT:
   *
   * Do NOT set:
   *
   * Content-Type: multipart/form-data
   *
   * when using FormData.
   *
   * Browser automatically adds the correct boundary.
   */

  return headers;
}


/* =========================================================
   REQUEST OPTIONS
========================================================= */

function getRequestOptions({
  method = "GET",
  body,
  signal,
  cache = "default",
} = {}) {
  const options = {
    method,
    headers:
      getAuthHeaders(),

    credentials:
      "include",

    cache,
  };

  if (
    body !== undefined
  ) {
    options.body = body;
  }

  if (signal) {
    options.signal =
      signal;
  }

  return options;
}


/* =========================================================
   CREATE API ERROR
========================================================= */

function createApiError({
  message,
  status = null,
  code = null,
  errors = [],
  data = null,
} = {}) {
  const error =
    new Error(
      message ||
        "Something went wrong."
    );

  error.name =
    "CategoryApiError";

  error.status =
    status;

  error.code =
    code;

  error.errors =
    Array.isArray(errors)
      ? errors
      : [];

  error.data =
    data;

  return error;
}


/* =========================================================
   PARSE RESPONSE BODY
========================================================= */

async function parseResponseBody(
  response
) {
  if (
    response.status === 204
  ) {
    return null;
  }

  const contentType =
    response.headers.get(
      "content-type"
    ) || "";

  /*
   * JSON
   */

  if (
    contentType
      .toLowerCase()
      .includes(
        "application/json"
      )
  ) {
    try {
      return await response.json();
    } catch {
      return null;
    }
  }


  /*
   * Non JSON
   */

  try {
    const text =
      await response.text();

    if (!text) {
      return null;
    }

    try {
      return JSON.parse(text);
    } catch {
      return {
        message: text,
      };
    }
  } catch {
    return null;
  }
}


/* =========================================================
   EXTRACT ERROR MESSAGE
========================================================= */

function extractErrorMessage(
  result,
  status
) {
  const errors =
    Array.isArray(
      result?.errors
    )
      ? result.errors
      : [];

  const firstError =
    errors[0];

  let firstErrorMessage =
    null;

  if (
    typeof firstError ===
    "string"
  ) {
    firstErrorMessage =
      firstError;
  } else if (
    firstError &&
    typeof firstError ===
      "object"
  ) {
    firstErrorMessage =
      firstError.message ||
      null;
  }

  return (
    result?.message ||
    result?.error ||
    firstErrorMessage ||
    `Request failed with status ${status}.`
  );
}


/* =========================================================
   HANDLE RESPONSE
========================================================= */

async function handleResponse(
  response
) {
  /*
   * NO CONTENT
   */

  if (
    response.status === 204
  ) {
    return {
      success: true,
      message:
        DEFAULT_SUCCESS_MESSAGE,
    };
  }


  /*
   * BODY
   */

  const result =
    await parseResponseBody(
      response
    );


  /*
   * ERROR RESPONSE
   */

  if (!response.ok) {
    const errors =
      Array.isArray(
        result?.errors
      )
        ? result.errors
        : [];

    throw createApiError({
      message:
        extractErrorMessage(
          result,
          response.status
        ),

      status:
        response.status,

      code:
        result?.code ||
        null,

      errors,

      data:
        result,
    });
  }


  /*
   * SUCCESS
   */

  return (
    result || {
      success: true,
      message:
        DEFAULT_SUCCESS_MESSAGE,
    }
  );
}


/* =========================================================
   CENTRAL REQUEST
========================================================= */

async function request(
  url,
  options = {}
) {
  try {
    const response =
      await fetch(
        url,
        options
      );

    return await handleResponse(
      response
    );
  } catch (error) {

    /* -----------------------------------------------------
       ABORT ERROR
    ----------------------------------------------------- */

    if (
      error?.name ===
      "AbortError"
    ) {
      throw error;
    }


    /* -----------------------------------------------------
       ALREADY NORMALIZED API ERROR
    ----------------------------------------------------- */

    if (
      error?.name ===
      "CategoryApiError"
    ) {
      throw error;
    }


    /* -----------------------------------------------------
       NETWORK ERROR
    ----------------------------------------------------- */

    throw createApiError({
      message:
        NETWORK_ERROR_MESSAGE,

      code:
        "NETWORK_ERROR",

      data:
        error,
    });
  }
}


/* =========================================================
   CATEGORY ID VALIDATION
========================================================= */

function requireCategoryId(
  categoryId
) {
  if (
    categoryId ===
      undefined ||
    categoryId === null ||
    String(categoryId)
      .trim() === ""
  ) {
    throw createApiError({
      message:
        "Category ID is required.",

      code:
        "CATEGORY_ID_REQUIRED",
    });
  }

  return String(
    categoryId
  ).trim();
}


/* =========================================================
   CATEGORY NAME VALIDATION
========================================================= */

function requireCategoryName(
  name
) {
  if (
    typeof name !==
      "string" ||
    name.trim() === ""
  ) {
    throw createApiError({
      message:
        "Category name is required.",

      code:
        "CATEGORY_NAME_REQUIRED",
    });
  }

  return name.trim();
}


/* =========================================================
   OPTIONAL STRING
========================================================= */

function normalizeOptionalString(
  value
) {
  if (
    value === undefined ||
    value === null
  ) {
    return "";
  }

  return String(
    value
  ).trim();
}


/* =========================================================
   PARENT ID
========================================================= */

function normalizeParentId(
  parentId
) {
  if (
    parentId === undefined ||
    parentId === null
  ) {
    return null;
  }

  const value =
    String(parentId)
      .trim();

  return value || null;
}


/* =========================================================
   BOOLEAN FILTER
========================================================= */

function normalizeBooleanFilter(
  value
) {
  if (
    value === undefined ||
    value === null ||
    value === ""
  ) {
    return null;
  }

  if (
    value === true ||
    value === "true" ||
    value === 1 ||
    value === "1"
  ) {
    return true;
  }

  if (
    value === false ||
    value === "false" ||
    value === 0 ||
    value === "0"
  ) {
    return false;
  }

  return null;
}


/* =========================================================
   IMAGE VALIDATION
========================================================= */

function validateImageFile(
  imageFile
) {
  /*
   * No image
   */

  if (!imageFile) {
    return null;
  }


  /*
   * Browser File validation
   */

  if (
    typeof File !==
      "undefined" &&
    !(imageFile instanceof File)
  ) {
    throw createApiError({
      message:
        "Invalid image file.",

      code:
        "INVALID_IMAGE_FILE",
    });
  }


  /*
   * MIME TYPE
   */

  const fileType =
    typeof imageFile.type ===
      "string"
      ? imageFile.type
          .toLowerCase()
          .trim()
      : "";

  if (
    fileType &&
    !ALLOWED_IMAGE_TYPES.has(
      fileType
    )
  ) {
    throw createApiError({
      message:
        "Only JPG, JPEG, PNG, WEBP and GIF images are allowed.",

      code:
        "INVALID_IMAGE_TYPE",
    });
  }


  /*
   * FILE SIZE
   */

  if (
    typeof imageFile.size ===
      "number" &&
    imageFile.size >
      MAX_IMAGE_SIZE
  ) {
    throw createApiError({
      message:
        "Image size must be less than or equal to 5 MB.",

      code:
        "IMAGE_TOO_LARGE",
    });
  }


  return imageFile;
}


/* =========================================================
   BUILD CREATE FORM DATA
========================================================= */

function buildCreateFormData({
  name,
  description = "",
  parentId = null,
  imageFile = null,
} = {}) {
  const formData =
    new FormData();


  /*
   * NAME
   */

  formData.append(
    "name",
    requireCategoryName(
      name
    )
  );


  /*
   * DESCRIPTION
   */

  const normalizedDescription =
    normalizeOptionalString(
      description
    );

  if (
    normalizedDescription
  ) {
    formData.append(
      "description",
      normalizedDescription
    );
  }


  /*
   * PARENT
   */

  const normalizedParentId =
    normalizeParentId(
      parentId
    );

  if (
    normalizedParentId
  ) {
    formData.append(
      "parentId",
      normalizedParentId
    );
  }


  /*
   * IMAGE
   */

  const validImage =
    validateImageFile(
      imageFile
    );

  if (validImage) {
    formData.append(
      "image",
      validImage
    );
  }


  return formData;
}


/* =========================================================
   CREATE CATEGORY
========================================================= */

export async function createCategory({
  name,
  description = "",
  parentId = null,
  imageFile = null,
  signal,
} = {}) {
  const formData =
    buildCreateFormData({
      name,
      description,
      parentId,
      imageFile,
    });

  return request(
    CATEGORY_URL,

    getRequestOptions({
      method: "POST",

      body: formData,

      signal,

      cache:
        "no-store",
    })
  );
}


/* =========================================================
   BUILD CATEGORY QUERY
========================================================= */

function buildCategoryQuery({
  parentId,
  level,
  search,
  isActive,
} = {}) {
  const params =
    new URLSearchParams();


  /*
   * PARENT ID
   *
   * IMPORTANT:
   *
   * undefined/null
   * = do not send parentId
   *
   * This allows:
   *
   * GET /categories
   * = all categories
   *
   * while:
   *
   * GET /categories?parentId=xxx
   * = children of xxx
   */

  const normalizedParentId =
    normalizeParentId(
      parentId
    );

  if (
    normalizedParentId
  ) {
    params.set(
      "parentId",
      normalizedParentId
    );
  }


  /*
   * LEVEL
   */

  if (
    level !== undefined &&
    level !== null &&
    String(level).trim() !== ""
  ) {
    params.set(
      "level",
      String(level).trim()
    );
  }


  /*
   * SEARCH
   */

  if (
    typeof search ===
      "string"
  ) {
    const normalizedSearch =
      search.trim();

    if (
      normalizedSearch
    ) {
      params.set(
        "search",
        normalizedSearch
      );
    }
  }


  /*
   * ACTIVE
   */

  const normalizedIsActive =
    normalizeBooleanFilter(
      isActive
    );

  if (
    normalizedIsActive !==
    null
  ) {
    params.set(
      "isActive",
      String(
        normalizedIsActive
      )
    );
  }


  return params.toString();
}


/* =========================================================
   GET ALL CATEGORIES
========================================================= */

export async function getCategories({
  parentId,
  level,
  search,
  isActive,
  signal,
} = {}) {
  const query =
    buildCategoryQuery({
      parentId,
      level,
      search,
      isActive,
    });

  const url =
    query
      ? `${CATEGORY_URL}?${query}`
      : CATEGORY_URL;

  return request(
    url,

    getRequestOptions({
      method: "GET",

      signal,

      cache:
        "no-store",
    })
  );
}


/* =========================================================
   GET SINGLE CATEGORY
========================================================= */

export async function getCategory(
  categoryId,
  {
    signal,
  } = {}
) {
  const id =
    requireCategoryId(
      categoryId
    );

  const url =
    `${CATEGORY_URL}/${encodeURIComponent(id)}`;

  return request(
    url,

    getRequestOptions({
      method: "GET",

      signal,

      cache:
        "default",
    })
  );
}


/* =========================================================
   GET CATEGORY BY ID
========================================================= */

export async function getCategoryById(
  categoryId,
  {
    signal,
  } = {}
) {
  return getCategory(
    categoryId,
    {
      signal,
    }
  );
}


/* =========================================================
   GET ROOT CATEGORIES
========================================================= */

export async function getRootCategories({
  signal,
} = {}) {
  return request(
    `${CATEGORY_URL}/root`,

    getRequestOptions({
      method: "GET",

      signal,

      cache:
        "no-store",
    })
  );
}


/* =========================================================
   GET CATEGORY CHILDREN
========================================================= */

export async function getCategoryChildren(
  categoryId,
  {
    signal,
  } = {}
) {
  const id =
    requireCategoryId(
      categoryId
    );

  return request(
    `${CATEGORY_URL}/${encodeURIComponent(id)}/children`,

    getRequestOptions({
      method: "GET",

      signal,

      cache:
        "no-store",
    })
  );
}


/* =========================================================
   GET CATEGORY HIERARCHY
========================================================= */

export async function getCategoryHierarchy(
  categoryId,
  {
    signal,
  } = {}
) {
  const id =
    requireCategoryId(
      categoryId
    );

  return request(
    `${CATEGORY_URL}/${encodeURIComponent(id)}/hierarchy`,

    getRequestOptions({
      method: "GET",

      signal,

      cache:
        "no-store",
    })
  );
}


/* =========================================================
   GET CATEGORY PATH
========================================================= */

export async function getCategoryPath(
  categoryId,
  {
    signal,
  } = {}
) {
  const id =
    requireCategoryId(
      categoryId
    );

  return request(
    `${CATEGORY_URL}/${encodeURIComponent(id)}/path`,

    getRequestOptions({
      method: "GET",

      signal,

      cache:
        "no-store",
    })
  );
}


/* =========================================================
   BUILD UPDATE FORM DATA
=========================================================

   Editable:

   name
   description
   image

   Protected:

   id
   parentId
   level
   createdBy
   creatorId
   sellerId
   isLocked
   isActive
   role
   isAdmin

========================================================= */

function buildUpdateFormData({
  name,
  description,
  imageFile = null,
} = {}) {
  const formData =
    new FormData();

  let hasField =
    false;


  /*
   * NAME
   */

  if (
    name !== undefined &&
    name !== null
  ) {
    formData.append(
      "name",
      requireCategoryName(
        name
      )
    );

    hasField = true;
  }


  /*
   * DESCRIPTION
   */

  if (
    description !==
      undefined &&
    description !== null
  ) {
    formData.append(
      "description",
      normalizeOptionalString(
        description
      )
    );

    hasField = true;
  }


  /*
   * IMAGE
   */

  const validImage =
    validateImageFile(
      imageFile
    );

  if (validImage) {
    formData.append(
      "image",
      validImage
    );

    hasField = true;
  }


  /*
   * EMPTY UPDATE
   */

  if (!hasField) {
    throw createApiError({
      message:
        "At least one category field is required for update.",

      code:
        "NO_UPDATE_FIELDS",
    });
  }


  return formData;
}


/* =========================================================
   UPDATE CATEGORY
========================================================= */

export async function updateCategory(
  categoryId,
  {
    name,
    description,
    imageFile = null,
    signal,
  } = {}
) {
  const id =
    requireCategoryId(
      categoryId
    );

  const formData =
    buildUpdateFormData({
      name,
      description,
      imageFile,
    });

  return request(
    `${CATEGORY_URL}/${encodeURIComponent(id)}`,

    getRequestOptions({
      method: "PUT",

      body: formData,

      signal,

      cache:
        "no-store",
    })
  );
}


/* =========================================================
   DELETE CATEGORY
========================================================= */

export async function deleteCategory(
  categoryId,
  {
    signal,
  } = {}
) {
  const id =
    requireCategoryId(
      categoryId
    );

  return request(
    `${CATEGORY_URL}/${encodeURIComponent(id)}`,

    getRequestOptions({
      method: "DELETE",

      signal,

      cache:
        "no-store",
    })
  );
}


/* =========================================================
   EXPORT HELPERS
========================================================= */

export {
  getToken,

  getAuthHeaders,

  getRequestOptions,

  createApiError,

  normalizeOptionalString,

  normalizeParentId,

  normalizeBooleanFilter,

  requireCategoryId,

  requireCategoryName,

  validateImageFile,

  buildCreateFormData,

  buildUpdateFormData,
};


/* =========================================================
   DEFAULT EXPORT
========================================================= */

const categoryApi = {
  createCategory,

  getCategories,

  getCategory,

  getCategoryById,

  getRootCategories,

  getCategoryChildren,

  getCategoryHierarchy,

  getCategoryPath,

  updateCategory,

  deleteCategory,
};

export default categoryApi;