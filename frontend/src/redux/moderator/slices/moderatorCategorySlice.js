// src/redux/moderator/category/moderatorCategorySlice.js
"use strict";

/* =========================================================
   SJR CROWNIA
   MODERATOR CATEGORY SLICE

   ✅ FIXES IN THIS REVISION
   ---------------------------------------------------------
   • 🔴 FIX (selectFlattenedCategories): the previous
     implementation pushed every sub-subcategory twice —
     once via the recursive `walk()` and once via the
     trailing `forEach`. Any tree/dropdown built on this
     selector showed duplicate nodes. The trailing loop is
     removed; `walk()` alone covers all three levels.

   • 🔴 FIX (selectCategoryById): the previous implementation
     was a selector FACTORY. Calling it on every render
     (`selectCategoryById(id)(state)` or
     `useSelector((s) => selectCategoryById(s, id))`)
     created a brand-new selector each time, breaking
     memoisation and forcing re-renders. Converted to a
     proper input-selector with a `(_, id) => id` argument
     selector, so `selectCategoryById(state, id)` memoises
     correctly across renders.
========================================================= */

import {
  createSlice,
  createAsyncThunk,
  createSelector,
} from "@reduxjs/toolkit";

import moderatorCategoryApi from "../../../api/moderator/moderatorCategoryApi";

/* =========================================================
   CONSTANTS
========================================================= */

const STATUS = Object.freeze({
  IDLE: "idle",
  LOADING: "loading",
  SUCCEEDED: "succeeded",
  FAILED: "failed",
});

const ADMIN_ROLES = Object.freeze(["admin", "super_admin", "superadmin"]);
const MODERATOR_ROLES = Object.freeze(["moderator", ...ADMIN_ROLES]);

const ADMIN_ACTIONS = Object.freeze([
  "restore",
  "lock",
  "unlock",
  "activate",
  "deactivate",
]);

/* =========================================================
   HELPERS
========================================================= */

const getNow = () => new Date().toISOString();
const normalizeRole = (role) => String(role || "").toLowerCase().trim();
const isAdminRole = (role) => ADMIN_ROLES.includes(normalizeRole(role));
const isModeratorRole = (role) =>
  MODERATOR_ROLES.includes(normalizeRole(role));

const extractApiError = (error) => {
  if (!error) {
    return { status: 0, code: "UNKNOWN_ERROR", message: "Unknown error.", errors: [] };
  }
  return {
    status: typeof error.status === "number" ? error.status : 0,
    code: error.code || `HTTP_${error.status || 500}`,
    message: error.message || "Request failed.",
    errors: Array.isArray(error.errors) ? error.errors : [],
  };
};

const extractList = (response) => {
  if (!response) return { items: [], pagination: null };
  if (Array.isArray(response)) return { items: response, pagination: null };

  const listCandidates = [
    response.data?.items,
    response.data?.categories,
    response.data?.results,
    response.items,
    response.categories,
    response.results,
  ];

  for (const candidate of listCandidates) {
    if (Array.isArray(candidate)) {
      const pagination =
        response.pagination ||
        response.meta ||
        response.data?.pagination ||
        response.data?.meta ||
        null;
      return { items: candidate, pagination };
    }
  }

  return { items: [], pagination: response.pagination || response.meta || null };
};

const extractCategory = (response) => {
  if (!response) return null;
  if (response.data && typeof response.data === "object") {
    if (response.data.id || response.data._id) return response.data;
    if (response.data.category) return response.data.category;
    if (response.data.item) return response.data.item;
    if (response.data.result) return response.data.result;
  }
  if (response.category) return response.category;
  if (response.item) return response.item;
  if (response.result) return response.result;
  if (response.id || response._id) return response;
  return null;
};

const normalizeSubSubcategory = (item) => ({
  ...item,
  isLocked: item?.isLocked === true,
  createdBy: item?.createdBy || item?.sellerId || null,
  createdByRole: item?.createdByRole || "seller",
  productUsageCount: Number(item?.productUsageCount) || 0,
  lockedAt: item?.lockedAt || null,
  lastUsedProductId: item?.lastUsedProductId || null,
  createdAt: item?.createdAt || getNow(),
  updatedAt: item?.updatedAt || getNow(),
});

const normalizeSubcategory = (item) => ({
  ...item,
  isLocked: item?.isLocked === true,
  createdBy: item?.createdBy || item?.sellerId || null,
  createdByRole: item?.createdByRole || "seller",
  productUsageCount: Number(item?.productUsageCount) || 0,
  lockedAt: item?.lockedAt || null,
  lastUsedProductId: item?.lastUsedProductId || null,
  createdAt: item?.createdAt || getNow(),
  updatedAt: item?.updatedAt || getNow(),
  subSubcategories: Array.isArray(item?.subSubcategories)
    ? item.subSubcategories.map(normalizeSubSubcategory)
    : [],
});

const normalizeCategory = (category) => ({
  ...category,
  isLocked: category?.isLocked === true,
  createdBy: category?.createdBy || category?.sellerId || null,
  createdByRole: category?.createdByRole || "seller",
  productUsageCount: Number(category?.productUsageCount) || 0,
  lockedAt: category?.lockedAt || null,
  lastUsedProductId: category?.lastUsedProductId || null,
  createdAt: category?.createdAt || getNow(),
  updatedAt: category?.updatedAt || getNow(),
  subcategories: Array.isArray(category?.subcategories)
    ? category.subcategories.map(normalizeSubcategory)
    : [],
});

const normalizeCategoryList = (items) =>
  Array.isArray(items) ? items.map(normalizeCategory) : [];

/* =========================================================
   DEEP TREE HELPERS
========================================================= */

const deepReplaceCategory = (items, updated) => {
  if (!Array.isArray(items) || !updated?.id) return items;

  let anyChanged = false;

  const next = items.map((category) => {
    if (category.id === updated.id) {
      anyChanged = true;
      return normalizeCategory({
        ...category,
        ...updated,
        subcategories:
          updated.subcategories !== undefined
            ? updated.subcategories
            : category.subcategories,
      });
    }

    let subChanged = false;
    const nextSubs = (category.subcategories || []).map((sub) => {
      if (sub.id === updated.id) {
        subChanged = true;
        anyChanged = true;
        return normalizeSubcategory({
          ...sub,
          ...updated,
          subSubcategories:
            updated.subSubcategories !== undefined
              ? updated.subSubcategories
              : sub.subSubcategories,
        });
      }

      let ssChanged = false;
      const nextSubSubs = (sub.subSubcategories || []).map((ss) => {
        if (ss.id === updated.id) {
          ssChanged = true;
          anyChanged = true;
          return normalizeSubSubcategory({ ...ss, ...updated });
        }
        return ss;
      });

      return ssChanged ? { ...sub, subSubcategories: nextSubSubs } : sub;
    });

    return subChanged ? { ...category, subcategories: nextSubs } : category;
  });

  return anyChanged ? next : items;
};

const deepRemoveCategory = (items, id) => {
  if (!Array.isArray(items) || !id) return { items, removed: false };

  let removed = false;

  const nextItems = items
    .filter((category) => {
      if (category.id === id) {
        removed = true;
        return false;
      }
      return true;
    })
    .map((category) => {
      let subRemoved = false;
      const nextSubs = (category.subcategories || [])
        .filter((sub) => {
          if (sub.id === id) {
            subRemoved = true;
            return false;
          }
          return true;
        })
        .map((sub) => {
          let ssRemoved = false;
          const nextSubSubs = (sub.subSubcategories || []).filter((ss) => {
            if (ss.id === id) {
              ssRemoved = true;
              return false;
            }
            return true;
          });
          return ssRemoved ? { ...sub, subSubcategories: nextSubSubs } : sub;
        });

      return subRemoved ? { ...category, subcategories: nextSubs } : category;
    });

  if (!removed) return { items, removed: false };
  return { items: nextItems, removed: true };
};

const deepFindCategory = (items, id) => {
  if (!Array.isArray(items) || !id) return null;
  for (const category of items) {
    if (category.id === id) return category;
    for (const sub of category.subcategories || []) {
      if (sub.id === id) return sub;
      for (const ss of sub.subSubcategories || []) {
        if (ss.id === id) return ss;
      }
    }
  }
  return null;
};

const insertCategoryIntoList = (items, created) => {
  if (!created?.id) return items;

  const exists = deepFindCategory(items, created.id);
  if (exists) return deepReplaceCategory(items, created);

  const parentId = created.parentId || created.parent_id || null;
  if (parentId) {
    let inserted = false;
    const next = items.map((category) => {
      if (category.id === parentId) {
        inserted = true;
        return {
          ...category,
          subcategories: [
            ...(category.subcategories || []),
            normalizeSubcategory(created),
          ],
        };
      }
      const nextSubs = (category.subcategories || []).map((sub) => {
        if (sub.id === parentId) {
          inserted = true;
          return {
            ...sub,
            subSubcategories: [
              ...(sub.subSubcategories || []),
              normalizeSubSubcategory(created),
            ],
          };
        }
        return sub;
      });
      const subChanged = nextSubs.some(
        (s, i) => s !== category.subcategories[i]
      );
      return subChanged ? { ...category, subcategories: nextSubs } : category;
    });
    if (inserted) return next;
  }

  return [...items, normalizeCategory(created)];
};

/* =========================================================
   INITIAL STATE
========================================================= */

const initialState = {
  list: {
    items: [],
    pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
    status: STATUS.IDLE,
    error: null,
  },
  roots: { items: [], status: STATUS.IDLE, error: null },
  deleted: {
    items: [],
    pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
    status: STATUS.IDLE,
    error: null,
  },

  detail: { data: null, status: STATUS.IDLE, error: null },
  hierarchy: { data: null, status: STATUS.IDLE, error: null },
  path: { data: null, status: STATUS.IDLE, error: null },
  ancestors: { data: null, status: STATUS.IDLE, error: null },
  children: { data: null, status: STATUS.IDLE, error: null },
  withPath: { data: null, status: STATUS.IDLE, error: null },

  filters: {
    search: "",
    status: null,
    parentId: null,
    sortBy: null,
    sortOrder: null,
    includeDeleted: false,
  },

  create: { status: STATUS.IDLE, error: null },
  update: { status: STATUS.IDLE, error: null },
  remove: { status: STATUS.IDLE, error: null },
  action: { status: STATUS.IDLE, error: null, lastType: null, lastId: null },

  lastUpdated: null,
  lastMutation: null,
};

/* =========================================================
   THUNKS — READS
========================================================= */

const makeRead = (name, handler) =>
  createAsyncThunk(
    `moderatorCategory/${name}`,
    async (args, { rejectWithValue }) => {
      try {
        return await handler(args);
      } catch (error) {
        return rejectWithValue(extractApiError(error));
      }
    }
  );

export const fetchCategories = makeRead("fetchCategories", async (params = {}) => {
  const response = await moderatorCategoryApi.getCategories(params);
  const { items, pagination } = extractList(response);
  return { items: normalizeCategoryList(items), pagination, filters: params };
});

export const fetchRootCategories = makeRead("fetchRootCategories", async (params = {}) => {
  const response = await moderatorCategoryApi.getRootCategories(params);
  const { items } = extractList(response);
  return { items: normalizeCategoryList(items) };
});

export const fetchDeletedCategories = makeRead("fetchDeletedCategories", async (params = {}) => {
  const response = await moderatorCategoryApi.getDeletedCategories(params);
  const { items, pagination } = extractList(response);
  return { items: normalizeCategoryList(items), pagination };
});

export const fetchCategory = makeRead("fetchCategory", async (id) => {
  const response = await moderatorCategoryApi.getCategory(id);
  const category = extractCategory(response);
  return category ? normalizeCategory(category) : null;
});

export const fetchCategoryHierarchy = makeRead("fetchCategoryHierarchy", async (id) => {
  const response = await moderatorCategoryApi.getCategoryHierarchy(id);
  return response?.data || response || null;
});

export const fetchCategoryPath = makeRead("fetchCategoryPath", async (id) => {
  const response = await moderatorCategoryApi.getCategoryPath(id);
  const list = Array.isArray(response?.data)
    ? response.data
    : Array.isArray(response?.path)
    ? response.path
    : Array.isArray(response)
    ? response
    : [];
  return normalizeCategoryList(list);
});

export const fetchAncestors = makeRead("fetchAncestors", async (id) => {
  const response = await moderatorCategoryApi.getAncestors(id);
  const list = Array.isArray(response?.data)
    ? response.data
    : Array.isArray(response?.ancestors)
    ? response.ancestors
    : Array.isArray(response)
    ? response
    : [];
  return normalizeCategoryList(list);
});

export const fetchChildren = makeRead("fetchChildren", async (id) => {
  const response = await moderatorCategoryApi.getChildren(id);
  const list = Array.isArray(response?.data)
    ? response.data
    : Array.isArray(response?.children)
    ? response.children
    : Array.isArray(response)
    ? response
    : [];
  return normalizeCategoryList(list);
});

export const fetchCategoryWithPath = makeRead("fetchCategoryWithPath", async (id) => {
  const response = await moderatorCategoryApi.getCategoryWithPath(id);
  return response?.data || response || null;
});

/* =========================================================
   THUNKS — WRITES
========================================================= */

export const createCategory = createAsyncThunk(
  "moderatorCategory/createCategory",
  async (payload, { rejectWithValue }) => {
    try {
      const response = await moderatorCategoryApi.createCategory(payload);
      const created = extractCategory(response);
      return created ? normalizeCategory(created) : null;
    } catch (error) {
      return rejectWithValue(extractApiError(error));
    }
  }
);

export const updateCategory = createAsyncThunk(
  "moderatorCategory/updateCategory",
  async ({ id, payload, method = "PUT" }, { rejectWithValue }) => {
    try {
      const call =
        method === "PATCH"
          ? moderatorCategoryApi.patchCategory
          : moderatorCategoryApi.updateCategory;
      const response = await call(id, payload);
      const updated = extractCategory(response);
      return updated ? normalizeCategory(updated) : null;
    } catch (error) {
      return rejectWithValue(extractApiError(error));
    }
  }
);

export const patchCategory = createAsyncThunk(
  "moderatorCategory/patchCategory",
  async ({ id, payload }, { rejectWithValue }) => {
    try {
      const response = await moderatorCategoryApi.patchCategory(id, payload);
      const updated = extractCategory(response);
      return updated ? normalizeCategory(updated) : null;
    } catch (error) {
      return rejectWithValue(extractApiError(error));
    }
  }
);

export const deleteCategory = createAsyncThunk(
  "moderatorCategory/deleteCategory",
  async (id, { rejectWithValue }) => {
    try {
      await moderatorCategoryApi.deleteCategory(id);
      return { id };
    } catch (error) {
      return rejectWithValue(extractApiError(error));
    }
  }
);

/* =========================================================
   THUNKS — ADMIN ACTIONS
========================================================= */

const makeAdminAction = (type) =>
  createAsyncThunk(
    `moderatorCategory/${type}Category`,
    async (args, { rejectWithValue }) => {
      try {
        const id = typeof args === "string" ? args : args?.id;
        const opts = typeof args === "object" ? args : {};

        let response;
        switch (type) {
          case "restore":
            response = await moderatorCategoryApi.restoreCategory(id);
            break;
          case "lock":
            response = await moderatorCategoryApi.lockCategory(id);
            break;
          case "unlock":
            response = await moderatorCategoryApi.unlockCategory(id);
            break;
          case "activate":
            response = await moderatorCategoryApi.activateCategory(id);
            break;
          case "deactivate":
            response = await moderatorCategoryApi.deactivateCategory(id, {
              cascade: Boolean(opts.cascade),
            });
            break;
          default:
            throw new Error(`Unknown admin action: ${type}`);
        }

        const updated = extractCategory(response);
        return { id, type, category: updated ? normalizeCategory(updated) : null };
      } catch (error) {
        return rejectWithValue(extractApiError(error));
      }
    }
  );

export const restoreCategory = makeAdminAction("restore");
export const lockCategory = makeAdminAction("lock");
export const unlockCategory = makeAdminAction("unlock");
export const activateCategory = makeAdminAction("activate");
export const deactivateCategory = makeAdminAction("deactivate");

export const performAdminAction = createAsyncThunk(
  "moderatorCategory/performAdminAction",
  async ({ id, action, cascade = false }, { rejectWithValue }) => {
    if (!id) {
      return rejectWithValue({
        status: 0,
        code: "INVALID_CATEGORY_ID",
        message: "Category id is required.",
        errors: [],
      });
    }
    if (!ADMIN_ACTIONS.includes(action)) {
      return rejectWithValue({
        status: 0,
        code: "INVALID_ACTION",
        message: `Unknown admin action: ${action}`,
        errors: [],
      });
    }

    try {
      let response;
      switch (action) {
        case "restore":
          response = await moderatorCategoryApi.restoreCategory(id);
          break;
        case "lock":
          response = await moderatorCategoryApi.lockCategory(id);
          break;
        case "unlock":
          response = await moderatorCategoryApi.unlockCategory(id);
          break;
        case "activate":
          response = await moderatorCategoryApi.activateCategory(id);
          break;
        case "deactivate":
          response = await moderatorCategoryApi.deactivateCategory(id, {
            cascade: Boolean(cascade),
          });
          break;
        default:
          throw new Error(`Unknown admin action: ${action}`);
      }

      const updated = extractCategory(response);
      return { id, type: action, category: updated ? normalizeCategory(updated) : null };
    } catch (error) {
      return rejectWithValue(extractApiError(error));
    }
  }
);

/* =========================================================
   SLICE
========================================================= */

const moderatorCategorySlice = createSlice({
  name: "moderatorCategory",
  initialState,
  reducers: {
    setFilters(state, action) {
      state.filters = { ...state.filters, ...(action.payload || {}) };
    },
    resetFilters(state) {
      state.filters = { ...initialState.filters };
    },
    clearSelectedCategory(state) {
      state.detail = { data: null, status: STATUS.IDLE, error: null };
    },
    clearHierarchy(state) {
      state.hierarchy = { data: null, status: STATUS.IDLE, error: null };
    },
    clearPath(state) {
      state.path = { data: null, status: STATUS.IDLE, error: null };
    },
    clearAncestors(state) {
      state.ancestors = { data: null, status: STATUS.IDLE, error: null };
    },
    clearChildren(state) {
      state.children = { data: null, status: STATUS.IDLE, error: null };
    },
    clearWithPath(state) {
      state.withPath = { data: null, status: STATUS.IDLE, error: null };
    },
    clearAllDetails(state) {
      state.detail = { data: null, status: STATUS.IDLE, error: null };
      state.hierarchy = { data: null, status: STATUS.IDLE, error: null };
      state.path = { data: null, status: STATUS.IDLE, error: null };
      state.ancestors = { data: null, status: STATUS.IDLE, error: null };
      state.children = { data: null, status: STATUS.IDLE, error: null };
      state.withPath = { data: null, status: STATUS.IDLE, error: null };
    },
    clearCreateError(state) {
      state.create = { status: STATUS.IDLE, error: null };
    },
    clearUpdateError(state) {
      state.update = { status: STATUS.IDLE, error: null };
    },
    clearRemoveError(state) {
      state.remove = { status: STATUS.IDLE, error: null };
    },
    clearActionError(state) {
      state.action = { ...state.action, status: STATUS.IDLE, error: null };
    },
    resetState() {
      return { ...initialState };
    },
  },
  extraReducers: (builder) => {
    /* ---- list ---- */
    builder
      .addCase(fetchCategories.pending, (state) => {
        state.list.status = STATUS.LOADING;
        state.list.error = null;
      })
      .addCase(fetchCategories.fulfilled, (state, action) => {
        state.list.status = STATUS.SUCCEEDED;
        state.list.items = action.payload.items;
        state.list.pagination = action.payload.pagination || state.list.pagination;
        if (action.payload.filters) {
          state.filters = { ...state.filters, ...action.payload.filters };
        }
        state.lastUpdated = getNow();
      })
      .addCase(fetchCategories.rejected, (state, action) => {
        state.list.status = STATUS.FAILED;
        state.list.error = action.payload || null;
      });

    /* ---- roots ---- */
    builder
      .addCase(fetchRootCategories.pending, (state) => {
        state.roots.status = STATUS.LOADING;
        state.roots.error = null;
      })
      .addCase(fetchRootCategories.fulfilled, (state, action) => {
        state.roots.status = STATUS.SUCCEEDED;
        state.roots.items = action.payload.items;
      })
      .addCase(fetchRootCategories.rejected, (state, action) => {
        state.roots.status = STATUS.FAILED;
        state.roots.error = action.payload || null;
      });

    /* ---- deleted ---- */
    builder
      .addCase(fetchDeletedCategories.pending, (state) => {
        state.deleted.status = STATUS.LOADING;
        state.deleted.error = null;
      })
      .addCase(fetchDeletedCategories.fulfilled, (state, action) => {
        state.deleted.status = STATUS.SUCCEEDED;
        state.deleted.items = action.payload.items;
        state.deleted.pagination = action.payload.pagination || state.deleted.pagination;
      })
      .addCase(fetchDeletedCategories.rejected, (state, action) => {
        state.deleted.status = STATUS.FAILED;
        state.deleted.error = action.payload || null;
      });

    /* ---- detail ---- */
    builder
      .addCase(fetchCategory.pending, (state) => {
        state.detail.status = STATUS.LOADING;
        state.detail.error = null;
      })
      .addCase(fetchCategory.fulfilled, (state, action) => {
        state.detail.status = STATUS.SUCCEEDED;
        state.detail.data = action.payload || null;
      })
      .addCase(fetchCategory.rejected, (state, action) => {
        state.detail.status = STATUS.FAILED;
        state.detail.error = action.payload || null;
      });

    /* ---- hierarchy ---- */
    builder
      .addCase(fetchCategoryHierarchy.pending, (state) => {
        state.hierarchy.status = STATUS.LOADING;
        state.hierarchy.error = null;
      })
      .addCase(fetchCategoryHierarchy.fulfilled, (state, action) => {
        state.hierarchy.status = STATUS.SUCCEEDED;
        state.hierarchy.data = action.payload || null;
      })
      .addCase(fetchCategoryHierarchy.rejected, (state, action) => {
        state.hierarchy.status = STATUS.FAILED;
        state.hierarchy.error = action.payload || null;
      });

    /* ---- path / ancestors / children ---- */
    for (const [thunk, key] of [
      [fetchCategoryPath, "path"],
      [fetchAncestors, "ancestors"],
      [fetchChildren, "children"],
    ]) {
      builder
        .addCase(thunk.pending, (state) => {
          state[key].status = STATUS.LOADING;
          state[key].error = null;
        })
        .addCase(thunk.fulfilled, (state, action) => {
          state[key].status = STATUS.SUCCEEDED;
          state[key].data = Array.isArray(action.payload) ? action.payload : [];
        })
        .addCase(thunk.rejected, (state, action) => {
          state[key].status = STATUS.FAILED;
          state[key].error = action.payload || null;
        });
    }

    /* ---- with-path ---- */
    builder
      .addCase(fetchCategoryWithPath.pending, (state) => {
        state.withPath.status = STATUS.LOADING;
        state.withPath.error = null;
      })
      .addCase(fetchCategoryWithPath.fulfilled, (state, action) => {
        state.withPath.status = STATUS.SUCCEEDED;
        state.withPath.data = action.payload || null;
      })
      .addCase(fetchCategoryWithPath.rejected, (state, action) => {
        state.withPath.status = STATUS.FAILED;
        state.withPath.error = action.payload || null;
      });

    /* ---- create ---- */
    builder
      .addCase(createCategory.pending, (state) => {
        state.create.status = STATUS.LOADING;
        state.create.error = null;
      })
      .addCase(createCategory.fulfilled, (state, action) => {
        state.create.status = STATUS.SUCCEEDED;
        state.create.error = null;

        const created = action.payload;
        if (!created?.id) return;

        state.list.items = insertCategoryIntoList(state.list.items, created);

        if (!created.parentId && !created.parent_id) {
          const exists = state.roots.items.some((c) => c.id === created.id);
          state.roots.items = exists
            ? state.roots.items.map((c) =>
                c.id === created.id ? normalizeCategory(created) : c
              )
            : [...state.roots.items, normalizeCategory(created)];
        }

        state.detail.data = normalizeCategory(created);
        state.detail.status = STATUS.SUCCEEDED;
        state.detail.error = null;

        state.lastUpdated = getNow();
        state.lastMutation = { type: "create", id: created.id, at: getNow() };
      })
      .addCase(createCategory.rejected, (state, action) => {
        state.create.status = STATUS.FAILED;
        state.create.error = action.payload || null;
      });

    /* ---- update / patch ---- */
    for (const thunk of [updateCategory, patchCategory]) {
      builder
        .addCase(thunk.pending, (state) => {
          state.update.status = STATUS.LOADING;
          state.update.error = null;
        })
        .addCase(thunk.fulfilled, (state, action) => {
          state.update.status = STATUS.SUCCEEDED;
          state.update.error = null;

          const updated = action.payload;
          if (!updated?.id) return;

          state.list.items = deepReplaceCategory(state.list.items, updated);
          state.roots.items = deepReplaceCategory(state.roots.items, updated);
          state.deleted.items = deepReplaceCategory(state.deleted.items, updated);

          if (state.detail.data?.id === updated.id) {
            state.detail.data = updated;
          }

          state.lastUpdated = getNow();
          state.lastMutation = { type: "update", id: updated.id, at: getNow() };
        })
        .addCase(thunk.rejected, (state, action) => {
          state.update.status = STATUS.FAILED;
          state.update.error = action.payload || null;
        });
    }

    /* ---- delete ---- */
    builder
      .addCase(deleteCategory.pending, (state) => {
        state.remove.status = STATUS.LOADING;
        state.remove.error = null;
      })
      .addCase(deleteCategory.fulfilled, (state, action) => {
        state.remove.status = STATUS.SUCCEEDED;
        state.remove.error = null;

        const { id } = action.payload;

        state.list.items = deepRemoveCategory(state.list.items, id).items;
        state.roots.items = deepRemoveCategory(state.roots.items, id).items;

        if (state.detail.data?.id === id) {
          state.detail = { data: null, status: STATUS.IDLE, error: null };
        }

        state.lastUpdated = getNow();
        state.lastMutation = { type: "delete", id, at: getNow() };
      })
      .addCase(deleteCategory.rejected, (state, action) => {
        state.remove.status = STATUS.FAILED;
        state.remove.error = action.payload || null;
      });

    /* ---- admin actions ---- */
    for (const [type, thunk] of [
      ["restore", restoreCategory],
      ["lock", lockCategory],
      ["unlock", unlockCategory],
      ["activate", activateCategory],
      ["deactivate", deactivateCategory],
      ["perform", performAdminAction],
    ]) {
      builder
        .addCase(thunk.pending, (state, action) => {
          state.action.status = STATUS.LOADING;
          state.action.error = null;
          state.action.lastType = type;
          const id =
            typeof action.meta.arg === "string"
              ? action.meta.arg
              : action.meta.arg?.id ?? null;
          state.action.lastId = id;
        })
        .addCase(thunk.fulfilled, (state, action) => {
          state.action.status = STATUS.SUCCEEDED;
          state.action.error = null;

          const payload = action.payload || {};
          const updated = payload.category;
          const id = payload.id;
          const resolvedType = payload.type || type;

          if (updated?.id) {
            state.list.items = deepReplaceCategory(state.list.items, updated);
            state.roots.items = deepReplaceCategory(state.roots.items, updated);

            if (resolvedType === "restore") {
              state.deleted.items = deepRemoveCategory(
                state.deleted.items,
                updated.id
              ).items;

              state.list.items = insertCategoryIntoList(state.list.items, updated);

              if (!updated.parentId && !updated.parent_id) {
                const exists = state.roots.items.some((c) => c.id === updated.id);
                if (!exists) {
                  state.roots.items = [
                    ...state.roots.items,
                    normalizeCategory(updated),
                  ];
                }
              }
            }

            if (state.detail.data?.id === updated.id) {
              state.detail.data = updated;
            }
          } else if (id) {
            const patch =
              resolvedType === "lock"
                ? { isLocked: true, lockedAt: getNow() }
                : resolvedType === "unlock"
                ? { isLocked: false, lockedAt: null }
                : resolvedType === "activate"
                ? { isActive: true }
                : resolvedType === "deactivate"
                ? { isActive: false }
                : {};

            if (Object.keys(patch).length) {
              const patchNode = { id, ...patch };
              state.list.items = deepReplaceCategory(state.list.items, patchNode);
              state.roots.items = deepReplaceCategory(state.roots.items, patchNode);
              if (state.detail.data?.id === id) {
                state.detail.data = { ...state.detail.data, ...patch };
              }
            }
          }

          state.lastUpdated = getNow();
          state.lastMutation = {
            type: resolvedType,
            id: id ?? null,
            at: getNow(),
          };
        })
        .addCase(thunk.rejected, (state, action) => {
          state.action.status = STATUS.FAILED;
          state.action.error = action.payload || null;
        });
    }
  },
});

/* =========================================================
   ACTIONS
========================================================= */

export const {
  setFilters,
  resetFilters,
  clearSelectedCategory,
  clearHierarchy,
  clearPath,
  clearAncestors,
  clearChildren,
  clearWithPath,
  clearAllDetails,
  clearCreateError,
  clearUpdateError,
  clearRemoveError,
  clearActionError,
  resetState,
} = moderatorCategorySlice.actions;

/* =========================================================
   PERMISSION HELPERS
========================================================= */

export const canMutateCategory = (item, actor = {}) => {
  if (!item) return false;
  const role = normalizeRole(actor?.role);
  if (isAdminRole(role)) return true;
  if (!isModeratorRole(role)) return false;
  return item.isLocked !== true;
};

export const canRestoreCategory = (actor = {}) => isAdminRole(actor?.role);
export const canViewDeletedCategories = (actor = {}) => isAdminRole(actor?.role);

export const canPerformAdminAction = (actionType, actor = {}) => {
  if (!isModeratorRole(actor?.role)) return false;
  if (actionType === "restore") return isAdminRole(actor?.role);
  return ADMIN_ACTIONS.includes(actionType);
};

/* =========================================================
   SELECTORS
========================================================= */

const selectSelf = (state) => state.moderatorCategory ?? state;

/* ---- list ---- */
export const selectCategories = createSelector(selectSelf, (s) => s.list.items);
export const selectCategoriesStatus = createSelector(selectSelf, (s) => s.list.status);
export const selectCategoriesError = createSelector(selectSelf, (s) => s.list.error);
export const selectPagination = createSelector(selectSelf, (s) => s.list.pagination);
export const selectFilters = createSelector(selectSelf, (s) => s.filters);

/* ---- roots ---- */
export const selectRootCategories = createSelector(selectSelf, (s) => s.roots.items);
export const selectRootsStatus = createSelector(selectSelf, (s) => s.roots.status);
export const selectRootsError = createSelector(selectSelf, (s) => s.roots.error);

/* ---- deleted ---- */
export const selectDeletedCategories = createSelector(selectSelf, (s) => s.deleted.items);
export const selectDeletedStatus = createSelector(selectSelf, (s) => s.deleted.status);
export const selectDeletedError = createSelector(selectSelf, (s) => s.deleted.error);

/* ---- detail ---- */
export const selectSelectedCategory = createSelector(selectSelf, (s) => s.detail.data);
export const selectSelectedCategoryStatus = createSelector(selectSelf, (s) => s.detail.status);
export const selectSelectedCategoryError = createSelector(selectSelf, (s) => s.detail.error);

/* ---- detail sub-resources ---- */
export const selectHierarchy = createSelector(selectSelf, (s) => s.hierarchy.data);
export const selectHierarchyStatus = createSelector(selectSelf, (s) => s.hierarchy.status);
export const selectCategoryPath = createSelector(selectSelf, (s) => s.path.data);
export const selectCategoryAncestors = createSelector(selectSelf, (s) => s.ancestors.data);
export const selectCategoryChildren = createSelector(selectSelf, (s) => s.children.data);
export const selectCategoryWithPath = createSelector(selectSelf, (s) => s.withPath.data);

/* ---- mutations ---- */
export const selectCreateStatus = createSelector(selectSelf, (s) => s.create.status);
export const selectCreateError = createSelector(selectSelf, (s) => s.create.error);
export const selectUpdateStatus = createSelector(selectSelf, (s) => s.update.status);
export const selectUpdateError = createSelector(selectSelf, (s) => s.update.error);
export const selectDeleteStatus = createSelector(selectSelf, (s) => s.remove.status);
export const selectDeleteError = createSelector(selectSelf, (s) => s.remove.error);
export const selectActionStatus = createSelector(selectSelf, (s) => s.action.status);
export const selectActionError = createSelector(selectSelf, (s) => s.action.error);
export const selectLastAdminAction = createSelector(selectSelf, (s) => ({
  type: s.action.lastType,
  id: s.action.lastId,
  status: s.action.status,
  error: s.action.error,
}));

/* ---- composed ---- */
export const selectIsLoadingList = createSelector(
  selectCategoriesStatus,
  (status) => status === STATUS.LOADING
);

export const selectIsMutating = createSelector(selectSelf, (s) =>
  s.create.status === STATUS.LOADING ||
  s.update.status === STATUS.LOADING ||
  s.remove.status === STATUS.LOADING ||
  s.action.status === STATUS.LOADING
);

/* 🔴 FIX: removed the trailing forEach that re-added
   sub-subcategories (double-count). `walk()` alone walks all
   three levels: root → subcategory → sub-subcategory. */
export const selectFlattenedCategories = createSelector(
  selectCategories,
  (items) => {
    const flat = [];
    const walk = (node, depth, parentId) => {
      flat.push({ ...node, depth, parentId: parentId ?? null });
      (node.subcategories || []).forEach((sub) => walk(sub, depth + 1, node.id));
      (node.subSubcategories || []).forEach((ss) => walk(ss, depth + 1, node.id));
    };
    items.forEach((category) => walk(category, 0, null));
    return flat;
  }
);

/* 🔴 FIX: was a selector factory — a new selector was
   created on every call, defeating memoisation. Now a
   proper input-selector with a second `id` argument. */
export const selectCategoryById = createSelector(
  [selectCategories, (_state, id) => id],
  (items, id) => deepFindCategory(items, id)
);

/* =========================================================
   EXPORTS
========================================================= */

export default moderatorCategorySlice.reducer;
export { STATUS, ADMIN_ACTIONS, ADMIN_ROLES, MODERATOR_ROLES };
export { isAdminRole, isModeratorRole, normalizeRole };
export { moderatorCategorySlice };