"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN PRODUCT THUNKS

   FILE:
   src/redux/store/admin/adminProductThunks.js
========================================================= */

import { createAsyncThunk } from "@reduxjs/toolkit";
import { productApi } from "../../../api/admin/adminProductApi";

/* =========================================================
   LIST
========================================================= */

export const fetchProducts = createAsyncThunk(
    "adminProducts/fetchList",
    async ({ query, options } = {}, { rejectWithValue, signal }) => {
        try {
            return await productApi.list(query, {
                ...(options || {}),
                signal,
            });
        } catch (err) {
            if (err?.name === "AbortError") throw err;
            return rejectWithValue({
                code: err?.code || "ADMIN_PRODUCTS_LIST_FAILED",
                message: err?.message || "Failed to load products.",
                status: err?.status || 0,
            });
        }
    }
);

/* =========================================================
   GET ONE
========================================================= */

export const fetchProduct = createAsyncThunk(
    "adminProducts/fetchOne",
    async (id, { rejectWithValue, signal }) => {
        try {
            return await productApi.getOne(id, { signal });
        } catch (err) {
            if (err?.name === "AbortError") throw err;
            return rejectWithValue({
                code: err?.code || "ADMIN_PRODUCT_FETCH_FAILED",
                message: err?.message || "Failed to load product.",
                status: err?.status || 0,
            });
        }
    }
);

/* =========================================================
   APPROVE
========================================================= */

export const approveProduct = createAsyncThunk(
    "adminProducts/approve",
    async (id, { rejectWithValue }) => {
        try {
            const data = await productApi.approve(id);
            return { id, data };
        } catch (err) {
            if (err?.name === "AbortError") throw err;
            return rejectWithValue({
                code: err?.code || "ADMIN_PRODUCT_APPROVE_FAILED",
                message: err?.message || "Failed to approve product.",
                status: err?.status || 0,
            });
        }
    }
);

/* =========================================================
   REJECT
========================================================= */

export const rejectProduct = createAsyncThunk(
    "adminProducts/reject",
    async ({ id, reason } = {}, { rejectWithValue }) => {
        try {
            const data = await productApi.reject(id, reason);
            return { id, reason: reason || null, data };
        } catch (err) {
            if (err?.name === "AbortError") throw err;
            return rejectWithValue({
                code: err?.code || "ADMIN_PRODUCT_REJECT_FAILED",
                message: err?.message || "Failed to reject product.",
                status: err?.status || 0,
            });
        }
    }
);

/* =========================================================
   FEATURE
========================================================= */

export const featureProduct = createAsyncThunk(
    "adminProducts/feature",
    async (id, { rejectWithValue }) => {
        try {
            const data = await productApi.feature(id);
            return { id, data };
        } catch (err) {
            if (err?.name === "AbortError") throw err;
            return rejectWithValue({
                code: err?.code || "ADMIN_PRODUCT_FEATURE_FAILED",
                message: err?.message || "Failed to feature product.",
                status: err?.status || 0,
            });
        }
    }
);

/* =========================================================
   UNFEATURE
========================================================= */

export const unfeatureProduct = createAsyncThunk(
    "adminProducts/unfeature",
    async (id, { rejectWithValue }) => {
        try {
            const data = await productApi.unfeature(id);
            return { id, data };
        } catch (err) {
            if (err?.name === "AbortError") throw err;
            return rejectWithValue({
                code: err?.code || "ADMIN_PRODUCT_UNFEATURE_FAILED",
                message: err?.message || "Failed to unfeature product.",
                status: err?.status || 0,
            });
        }
    }
);

/* =========================================================
   DELETE
========================================================= */

export const deleteProduct = createAsyncThunk(
    "adminProducts/delete",
    async ({ id, options } = {}, { rejectWithValue }) => {
        try {
            await productApi.remove(id, options);
            return { id };
        } catch (err) {
            if (err?.name === "AbortError") throw err;
            return rejectWithValue({
                code: err?.code || "ADMIN_PRODUCT_DELETE_FAILED",
                message: err?.message || "Failed to delete product.",
                status: err?.status || 0,
            });
        }
    }
);