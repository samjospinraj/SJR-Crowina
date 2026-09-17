"use strict";

/* =========================================================
   REDUX TOOLKIT
========================================================= */

import { configureStore } from "@reduxjs/toolkit";

/* =========================================================
   REDUCERS
========================================================= */

import categoryReducer from "./seller/categorySlice";

/* =========================================================
   ENVIRONMENT
========================================================= */

const isProduction = import.meta.env.PROD;

/* =========================================================
   PERFORMANCE CONFIGURATION
========================================================= */

/*
  CATEGORY STATE CAN BECOME LARGE
  --------------------------------

  categories[]
  rootCategories[]
  categoryById{}
  childrenMap{}
  hierarchyById{}
  pathById{}

  Redux Toolkit development checks can become expensive
  when category data becomes large.

  Therefore:

    immutableCheck     → disabled
    serializableCheck → disabled
    DevTools           → development only
*/

const middlewareOptions = {
  /*
   * Immer already protects immutable updates inside
   * Redux Toolkit reducers.
   *
   * Therefore the additional immutable-state traversal
   * is disabled for performance.
   */
  immutableCheck: false,

  /*
   * Category image File / Blob / FormData objects
   * must NOT be stored inside Redux.
   *
   * Keep imageFile inside component state.
   *
   * Redux should contain only server-safe values such as:
   *
   * image URL
   * category data
   * IDs
   * strings
   * numbers
   * booleans
   */
  serializableCheck: false,
};

/* =========================================================
   REDUX STORE
========================================================= */

export const store = configureStore({
  /*
   * ROOT REDUX STATE
   *
   * state.categories
   *        ↓
   * categoryReducer
   */
  reducer: {
    categories: categoryReducer,
  },

  /*
   * DEFAULT REDUX TOOLKIT MIDDLEWARE
   *
   * Redux Toolkit automatically provides:
   *
   * - redux-thunk
   * - immutable middleware
   * - serializable middleware
   *
   * The expensive development checks are overridden above.
   */
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware(middlewareOptions),

  /*
   * REDUX DEVTOOLS
   *
   * Development:
   *   enabled
   *
   * Production:
   *   disabled
   */
  devTools: !isProduction,
});

/* =========================================================
   DEFAULT EXPORT
========================================================= */

export default store;