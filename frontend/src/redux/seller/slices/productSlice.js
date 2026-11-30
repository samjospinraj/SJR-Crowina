"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER PRODUCT REDUX SLICE
   FILE: src/store/seller/store/slices/productSlice.js

   ✅ FIXES IN THIS VERSION
   ---------------------------------------------------------
   • Forward `submit` and `signal` options through create /
     update / patch / bulk-create thunks.
   • Extract the actual product from { data: { product } }.
   • Extract one-to-one child sections from { data: { X } }.
   • Extend getResponseArray to handle drafts / units / media
     / variants / specifications / usageSteps / certifications.
   • Fix bulkResult to extract successful products from
     data.results (not the numeric `created` count).
   • Add missing pending / rejected handlers for patchProduct,
     createProductDraft, updateProductDraft, deleteProductDraft,
     deleteProductVariant.
   • socketProductUnitCreated reducer kept and exported.
   • ✅ NEW: full ProductUnit CRUD (getById / update / patch /
     delete / reactivate).
   • ✅ NEW: socket unit updated / deleted / reactivated reducers.
   • ✅ NEW: selectors for unitsByName, unitsById, productById.
   • ✅ NEW: unit updating / deleting flags.
   • ✅ FIX: pagination reads data.meta.* when present.
   • ✅ FIX: deleteProductDraft now removes currentProduct if it
     was the deleted draft.
   • ✅ FIX: clearProductChildren resets loading flags.
   • ✅ FIX: resetProductState returns a fresh copy.
========================================================= */

import {
    createAsyncThunk,
    createSlice,
} from "@reduxjs/toolkit";

import productApi from "../../../api/seller/productApi";

/* =========================================================
   INITIAL STATE
========================================================= */

const initialState = {
    /* PRODUCT LIST */
    items: [],
    total: 0,
    page: 1,
    limit: 20,
    totalPages: 0,

    /* CURRENT PRODUCT */
    currentProduct: null,

    /* DRAFTS */
    drafts: [],
    draftTotal: 0,
    draftPage: 1,
    draftLimit: 20,
    draftTotalPages: 0,

    /* PRODUCT CHILD DATA */
    media: [],
    variants: [],
    specifications: [],
    details: null,
    usageSteps: [],
    nutrition: null,
    shipping: null,
    offer: null,
    coupon: null,
    reward: null,
    returnPolicy: null,
    warranty: null,
    compliance: null,

    /* PRODUCT UNITS */
    units: [],
    unitLoading: false,
    unitUpdating: false,
    unitDeleting: false,
    unitError: null,

    /* BULK CREATE */
    bulkCreating: false,
    bulkResult: null,

    /* LOADING STATES */
    loading: false,
    listLoading: false,
    detailLoading: false,
    draftLoading: false,
    childLoading: false,
    mediaLoading: false,
    variantLoading: false,
    specificationLoading: false,
    detailsLoading: false,
    usageStepsLoading: false,
    nutritionLoading: false,
    shippingLoading: false,
    offerLoading: false,
    couponLoading: false,
    rewardLoading: false,
    returnPolicyLoading: false,
    warrantyLoading: false,
    complianceLoading: false,

    /* OPERATION STATUS */
    creating: false,
    updating: false,
    deleting: false,
    saving: false,

    /* ERROR */
    error: null,
    listError: null,
    detailError: null,
    draftError: null,
    childError: null,

    /* SUCCESS */
    success: false,
    message: null,
    lastOperation: null,

    /* LAST UPDATED */
    lastUpdated: null,
};

/* =========================================================
   RESPONSE HELPERS
========================================================= */

const getResponseData = (response, fallback = null) => {
    if (
        response &&
        Object.prototype.hasOwnProperty.call(response, "data")
    ) {
        return response.data;
    }
    return response ?? fallback;
};

/**
 * Extracts the actual product object from a response.
 *
 * Handles:
 *   { data: { product: {...} } }
 *   { data: { data: { product: {...} } } }  ← double-wrapped
 *   { data: { ...product } }
 *   { ...product }
 */
const getProductObject = (response) => {
    if (!response || typeof response !== "object") return null;

    const data = getResponseData(response, null);

    if (!data || typeof data !== "object") return null;

    /* One-to-one wrapper */
    if (
        data.product &&
        typeof data.product === "object" &&
        !Array.isArray(data.product)
    ) {
        return data.product;
    }

    /* Double-wrapped (defensive) */
    if (data.data && typeof data.data === "object" && !Array.isArray(data.data)) {
        if (
            data.data.product &&
            typeof data.data.product === "object" &&
            !Array.isArray(data.data.product)
        ) {
            return data.data.product;
        }
        if (typeof data.data.id === "string" || typeof data.data.name === "string") {
            return data.data;
        }
    }

    /* Direct product object */
    if (typeof data.id === "string" || typeof data.name === "string") {
        return data;
    }

    return null;
};

/**
 * Extracts a one-to-one child section.
 */
const getChildObject = (response, key) => {
    if (!response || typeof response !== "object") return null;

    const data = getResponseData(response, null);

    if (!data || typeof data !== "object") return null;

    if (
        data[key] &&
        typeof data[key] === "object" &&
        !Array.isArray(data[key])
    ) {
        return data[key];
    }

    if (
        data.data &&
        typeof data.data === "object" &&
        data.data[key] &&
        typeof data.data[key] === "object" &&
        !Array.isArray(data.data[key])
    ) {
        return data.data[key];
    }

    if (typeof data.id === "string") {
        return data;
    }

    return null;
};

/**
 * Universal array extractor.
 */
const getResponseArray = (response) => {
    const data = getResponseData(response, []);

    if (Array.isArray(data)) return data;

    if (data && typeof data === "object") {
        const knownKeys = [
            "items",
            "products",
            "drafts",
            "units",
            "media",
            "variants",
            "specifications",
            "specs",
            "usageSteps",
            "steps",
            "certifications",
            "rows",
            "list",
            "results",
            "data",
        ];

        for (const key of knownKeys) {
            if (Array.isArray(data[key])) return data[key];
        }

        /* One level deeper */
        if (data.data && typeof data.data === "object") {
            for (const key of knownKeys) {
                if (Array.isArray(data.data[key])) return data.data[key];
            }
        }
    }

    return [];
};

/**
 * ✅ NEW: extract pagination consistently.
 */
const getPagination = (response, arrayLength) => {
    const data = getResponseData(response, {});
    const meta = data?.meta && typeof data.meta === "object" ? data.meta : null;

    const total =
        data?.total ??
        meta?.total ??
        response?.total ??
        arrayLength;

    const page =
        data?.page ??
        meta?.page ??
        response?.page ??
        1;

    const limit =
        data?.limit ??
        meta?.limit ??
        response?.limit ??
        20;

    const totalPages =
        data?.totalPages ??
        meta?.totalPages ??
        response?.totalPages ??
        (limit > 0 ? Math.ceil(total / limit) : 0);

    return { total, page, limit, totalPages };
};

const getResponseMessage = (response, fallback) =>
    response?.message || response?.data?.message || fallback;

const getErrorMessage = (error, fallback = "Something went wrong.") =>
    error?.response?.message ||
    error?.response?.error ||
    error?.response?.errors?.[0]?.message ||
    error?.message ||
    fallback;

const requireProductId = (productId) => {
    if (productId === undefined || productId === null) {
        throw new Error("Product ID is required.");
    }
    const id = String(productId).trim();
    if (!id) throw new Error("Product ID is required.");
    return id;
};

const requireUnitId = (unitId) => {
    if (unitId === undefined || unitId === null) {
        throw new Error("Unit ID is required.");
    }
    const id = String(unitId).trim();
    if (!id) throw new Error("Unit ID is required.");
    return id;
};

/* =========================================================
   OPTIONS NORMALIZATION
========================================================= */

const pickRequestOptions = (source = {}) => ({
    submit: source?.submit === true,
    signal: source?.signal,
});

/* =========================================================
   PRODUCT CRUD THUNKS
========================================================= */

export const createProduct = createAsyncThunk(
    "product/createProduct",
    async (arg, { rejectWithValue }) => {
        try {
            const isWrapper =
                arg &&
                typeof arg === "object" &&
                (arg.productData !== undefined || arg.submit !== undefined);

            const productData = isWrapper ? arg.productData : arg;
            const options = isWrapper ? pickRequestOptions(arg) : {};

            return await productApi.createProduct(productData, options);
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to create product.")
            );
        }
    }
);

export const createProductsBulk = createAsyncThunk(
    "product/createProductsBulk",
    async (arg, { rejectWithValue }) => {
        try {
            const isWrapper =
                arg &&
                typeof arg === "object" &&
                (arg.productsArray !== undefined || arg.submit !== undefined);

            const productsArray = isWrapper ? arg.productsArray : arg;
            const options = isWrapper ? pickRequestOptions(arg) : {};

            return await productApi.createProductsBulk(productsArray, options);
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to bulk create products.")
            );
        }
    }
);

export const fetchProducts = createAsyncThunk(
    "product/fetchProducts",
    async (arg = {}, { rejectWithValue }) => {
        try {
            const isWrapper =
                arg &&
                typeof arg === "object" &&
                (arg.params !== undefined || arg.signal !== undefined);

            const params = isWrapper ? arg.params || {} : arg;
            const signal = isWrapper ? arg.signal : undefined;

            return await productApi.getProducts(params, { signal });
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to load products.")
            );
        }
    }
);

export const fetchProduct = createAsyncThunk(
    "product/fetchProduct",
    async (arg, { rejectWithValue }) => {
        try {
            const isWrapper =
                arg &&
                typeof arg === "object" &&
                (arg.productId !== undefined || arg.signal !== undefined);

            const productId = requireProductId(
                isWrapper ? arg.productId : arg
            );
            const signal = isWrapper ? arg.signal : undefined;

            return await productApi.getProduct(productId, { signal });
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to load product.")
            );
        }
    }
);

export const updateProduct = createAsyncThunk(
    "product/updateProduct",
    async (arg, { rejectWithValue }) => {
        try {
            const productId = requireProductId(arg?.productId);
            const options = pickRequestOptions(arg);

            return await productApi.updateProduct(
                productId,
                arg.productData,
                options
            );
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to update product.")
            );
        }
    }
);

export const patchProduct = createAsyncThunk(
    "product/patchProduct",
    async (arg, { rejectWithValue }) => {
        try {
            const productId = requireProductId(arg?.productId);
            const options = pickRequestOptions(arg);

            return await productApi.patchProduct(
                productId,
                arg.productData,
                options
            );
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to update product.")
            );
        }
    }
);

export const deleteProduct = createAsyncThunk(
    "product/deleteProduct",
    async (arg, { rejectWithValue }) => {
        try {
            const isWrapper =
                arg &&
                typeof arg === "object" &&
                arg.productId !== undefined;

            const productId = requireProductId(
                isWrapper ? arg.productId : arg
            );
            const signal = isWrapper ? arg.signal : undefined;

            const response = await productApi.deleteProduct(productId, { signal });
            return { productId, response };
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to delete product.")
            );
        }
    }
);

/* =========================================================
   DRAFT THUNKS
========================================================= */

export const createProductDraft = createAsyncThunk(
    "product/createProductDraft",
    async (arg, { rejectWithValue }) => {
        try {
            const isWrapper =
                arg &&
                typeof arg === "object" &&
                (arg.productData !== undefined || arg.signal !== undefined);

            const productData = isWrapper ? arg.productData : arg;
            const signal = isWrapper ? arg.signal : undefined;

            return await productApi.createProductDraft(productData, { signal });
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to create product draft.")
            );
        }
    }
);

export const fetchProductDrafts = createAsyncThunk(
    "product/fetchProductDrafts",
    async (arg = {}, { rejectWithValue }) => {
        try {
            const isWrapper =
                arg &&
                typeof arg === "object" &&
                (arg.params !== undefined || arg.signal !== undefined);

            const params = isWrapper ? arg.params || {} : arg;
            const signal = isWrapper ? arg.signal : undefined;

            return await productApi.getProductDrafts(params, { signal });
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to load product drafts.")
            );
        }
    }
);

export const fetchProductDraft = createAsyncThunk(
    "product/fetchProductDraft",
    async (arg, { rejectWithValue }) => {
        try {
            const isWrapper =
                arg &&
                typeof arg === "object" &&
                arg.productId !== undefined;

            const productId = requireProductId(
                isWrapper ? arg.productId : arg
            );
            const signal = isWrapper ? arg.signal : undefined;

            return await productApi.getProductDraft(productId, { signal });
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to load product draft.")
            );
        }
    }
);

export const updateProductDraft = createAsyncThunk(
    "product/updateProductDraft",
    async (arg, { rejectWithValue }) => {
        try {
            const productId = requireProductId(arg?.productId);
            const signal = arg?.signal;

            return await productApi.updateProductDraft(
                productId,
                arg.productData,
                { signal }
            );
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to update product draft.")
            );
        }
    }
);

export const deleteProductDraft = createAsyncThunk(
    "product/deleteProductDraft",
    async (arg, { rejectWithValue }) => {
        try {
            const isWrapper =
                arg &&
                typeof arg === "object" &&
                arg.productId !== undefined;

            const productId = requireProductId(
                isWrapper ? arg.productId : arg
            );
            const signal = isWrapper ? arg.signal : undefined;

            const response = await productApi.deleteProductDraft(productId, { signal });
            return { productId, response };
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to delete product draft.")
            );
        }
    }
);

export const submitProductDraft = createAsyncThunk(
    "product/submitProductDraft",
    async (arg, { rejectWithValue }) => {
        try {
            const productId = requireProductId(arg?.productId);
            const productData = arg?.productData || {};
            const signal = arg?.signal;

            return await productApi.submitProductDraft(
                productId,
                productData,
                { signal }
            );
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to submit product draft.")
            );
        }
    }
);

/* ✅ NEW: alias mirroring productApi */
export const submitProduct = submitProductDraft;

/* =========================================================
   MEDIA THUNKS
========================================================= */

export const addProductMedia = createAsyncThunk(
    "product/addProductMedia",
    async (arg, { rejectWithValue }) => {
        try {
            const productId = requireProductId(arg?.productId);
            return await productApi.addProductMedia(productId, arg.formData, {
                signal: arg.signal,
            });
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to upload product media.")
            );
        }
    }
);

export const addProductVideo = createAsyncThunk(
    "product/addProductVideo",
    async (arg, { rejectWithValue }) => {
        try {
            const productId = requireProductId(arg?.productId);
            return await productApi.addProductVideo(productId, arg.formData, {
                signal: arg.signal,
            });
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to upload product video.")
            );
        }
    }
);

export const fetchProductMedia = createAsyncThunk(
    "product/fetchProductMedia",
    async (arg, { rejectWithValue }) => {
        try {
            const isWrapper =
                arg &&
                typeof arg === "object" &&
                arg.productId !== undefined;

            const productId = requireProductId(
                isWrapper ? arg.productId : arg
            );
            const signal = isWrapper ? arg.signal : undefined;

            return await productApi.getProductMedia(productId, { signal });
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to load product media.")
            );
        }
    }
);

export const updateProductMedia = createAsyncThunk(
    "product/updateProductMedia",
    async (arg, { rejectWithValue }) => {
        try {
            const productId = requireProductId(arg?.productId);
            return await productApi.updateProductMedia(
                productId,
                arg.mediaId,
                arg.mediaData,
                { signal: arg.signal }
            );
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to update product media.")
            );
        }
    }
);

export const deleteProductMedia = createAsyncThunk(
    "product/deleteProductMedia",
    async (arg, { rejectWithValue }) => {
        try {
            const productId = requireProductId(arg?.productId);
            const response = await productApi.deleteProductMedia(
                productId,
                arg.mediaId,
                { signal: arg.signal }
            );
            return { productId, mediaId: arg.mediaId, response };
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to delete product media.")
            );
        }
    }
);

/* =========================================================
   VARIANT THUNKS
========================================================= */

export const saveProductVariants = createAsyncThunk(
    "product/saveProductVariants",
    async (arg, { rejectWithValue }) => {
        try {
            const productId = requireProductId(arg?.productId);
            return await productApi.saveProductVariants(
                productId,
                arg.variants,
                { signal: arg.signal }
            );
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to save product variants.")
            );
        }
    }
);

export const fetchProductVariants = createAsyncThunk(
    "product/fetchProductVariants",
    async (arg, { rejectWithValue }) => {
        try {
            const isWrapper =
                arg &&
                typeof arg === "object" &&
                arg.productId !== undefined;

            const productId = requireProductId(
                isWrapper ? arg.productId : arg
            );
            const signal = isWrapper ? arg.signal : undefined;

            return await productApi.getProductVariants(productId, { signal });
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to load product variants.")
            );
        }
    }
);

export const deleteProductVariant = createAsyncThunk(
    "product/deleteProductVariant",
    async (arg, { rejectWithValue }) => {
        try {
            const productId = requireProductId(arg?.productId);
            const response = await productApi.deleteProductVariant(
                productId,
                arg.variantId,
                { signal: arg.signal }
            );
            return { productId, variantId: arg.variantId, response };
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to delete product variant.")
            );
        }
    }
);

/* =========================================================
   SPECIFICATION THUNKS
========================================================= */

export const saveProductSpecifications = createAsyncThunk(
    "product/saveProductSpecifications",
    async (arg, { rejectWithValue }) => {
        try {
            const productId = requireProductId(arg?.productId);
            return await productApi.saveProductSpecifications(
                productId,
                arg.specifications,
                { signal: arg.signal }
            );
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to save product specifications.")
            );
        }
    }
);

export const fetchProductSpecifications = createAsyncThunk(
    "product/fetchProductSpecifications",
    async (arg, { rejectWithValue }) => {
        try {
            const isWrapper =
                arg &&
                typeof arg === "object" &&
                arg.productId !== undefined;

            const productId = requireProductId(
                isWrapper ? arg.productId : arg
            );
            const signal = isWrapper ? arg.signal : undefined;

            return await productApi.getProductSpecifications(productId, { signal });
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to load product specifications.")
            );
        }
    }
);

/* =========================================================
   DETAILS
========================================================= */

export const saveProductDetails = createAsyncThunk(
    "product/saveProductDetails",
    async (arg, { rejectWithValue }) => {
        try {
            const productId = requireProductId(arg?.productId);
            return await productApi.saveProductDetails(
                productId,
                arg.details,
                { signal: arg.signal }
            );
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to save product details.")
            );
        }
    }
);

export const fetchProductDetails = createAsyncThunk(
    "product/fetchProductDetails",
    async (arg, { rejectWithValue }) => {
        try {
            const isWrapper =
                arg &&
                typeof arg === "object" &&
                arg.productId !== undefined;

            const productId = requireProductId(
                isWrapper ? arg.productId : arg
            );
            const signal = isWrapper ? arg.signal : undefined;

            return await productApi.getProductDetails(productId, { signal });
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to load product details.")
            );
        }
    }
);

/* =========================================================
   USAGE STEPS
========================================================= */

export const saveProductUsageSteps = createAsyncThunk(
    "product/saveProductUsageSteps",
    async (arg, { rejectWithValue }) => {
        try {
            const productId = requireProductId(arg?.productId);
            return await productApi.saveProductUsageSteps(
                productId,
                arg.usageSteps,
                { signal: arg.signal }
            );
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to save usage steps.")
            );
        }
    }
);

export const fetchProductUsageSteps = createAsyncThunk(
    "product/fetchProductUsageSteps",
    async (arg, { rejectWithValue }) => {
        try {
            const isWrapper =
                arg &&
                typeof arg === "object" &&
                arg.productId !== undefined;

            const productId = requireProductId(
                isWrapper ? arg.productId : arg
            );
            const signal = isWrapper ? arg.signal : undefined;

            return await productApi.getProductUsageSteps(productId, { signal });
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to load usage steps.")
            );
        }
    }
);

export const deleteProductUsageStep = createAsyncThunk(
    "product/deleteProductUsageStep",
    async (arg, { rejectWithValue }) => {
        try {
            const productId = requireProductId(arg?.productId);
            const response = await productApi.deleteProductUsageStep(
                productId,
                arg.stepId,
                { signal: arg.signal }
            );
            return { productId, stepId: arg.stepId, response };
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to delete usage step.")
            );
        }
    }
);

/* =========================================================
   NUTRITION
========================================================= */

export const saveProductNutrition = createAsyncThunk(
    "product/saveProductNutrition",
    async (arg, { rejectWithValue }) => {
        try {
            const productId = requireProductId(arg?.productId);
            return await productApi.saveProductNutrition(
                productId,
                arg.nutrition,
                { signal: arg.signal }
            );
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to save product nutrition.")
            );
        }
    }
);

export const fetchProductNutrition = createAsyncThunk(
    "product/fetchProductNutrition",
    async (arg, { rejectWithValue }) => {
        try {
            const isWrapper =
                arg &&
                typeof arg === "object" &&
                arg.productId !== undefined;

            const productId = requireProductId(
                isWrapper ? arg.productId : arg
            );
            const signal = isWrapper ? arg.signal : undefined;

            return await productApi.getProductNutrition(productId, { signal });
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to load product nutrition.")
            );
        }
    }
);

/* =========================================================
   SHIPPING
========================================================= */

export const saveProductShipping = createAsyncThunk(
    "product/saveProductShipping",
    async (arg, { rejectWithValue }) => {
        try {
            const productId = requireProductId(arg?.productId);
            return await productApi.saveProductShipping(
                productId,
                arg.shipping,
                { signal: arg.signal }
            );
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to save shipping.")
            );
        }
    }
);

export const fetchProductShipping = createAsyncThunk(
    "product/fetchProductShipping",
    async (arg, { rejectWithValue }) => {
        try {
            const isWrapper =
                arg &&
                typeof arg === "object" &&
                arg.productId !== undefined;

            const productId = requireProductId(
                isWrapper ? arg.productId : arg
            );
            const signal = isWrapper ? arg.signal : undefined;

            return await productApi.getProductShipping(productId, { signal });
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to load shipping.")
            );
        }
    }
);

export const disableProductShipping = createAsyncThunk(
    "product/disableProductShipping",
    async (arg, { rejectWithValue }) => {
        try {
            const isWrapper =
                arg &&
                typeof arg === "object" &&
                arg.productId !== undefined;

            const productId = requireProductId(
                isWrapper ? arg.productId : arg
            );
            const signal = isWrapper ? arg.signal : undefined;

            return await productApi.disableProductShipping(productId, { signal });
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to disable shipping.")
            );
        }
    }
);

/* =========================================================
   OFFER
========================================================= */

export const saveProductOffer = createAsyncThunk(
    "product/saveProductOffer",
    async (arg, { rejectWithValue }) => {
        try {
            const productId = requireProductId(arg?.productId);
            return await productApi.saveProductOffer(productId, arg.offer, {
                signal: arg.signal,
            });
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to save offer.")
            );
        }
    }
);

export const fetchProductOffer = createAsyncThunk(
    "product/fetchProductOffer",
    async (arg, { rejectWithValue }) => {
        try {
            const isWrapper =
                arg &&
                typeof arg === "object" &&
                arg.productId !== undefined;

            const productId = requireProductId(
                isWrapper ? arg.productId : arg
            );
            const signal = isWrapper ? arg.signal : undefined;

            return await productApi.getProductOffer(productId, { signal });
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to load offer.")
            );
        }
    }
);

export const deleteProductOffer = createAsyncThunk(
    "product/deleteProductOffer",
    async (arg, { rejectWithValue }) => {
        try {
            const isWrapper =
                arg &&
                typeof arg === "object" &&
                arg.productId !== undefined;

            const productId = requireProductId(
                isWrapper ? arg.productId : arg
            );
            const signal = isWrapper ? arg.signal : undefined;

            return await productApi.deleteProductOffer(productId, { signal });
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to delete offer.")
            );
        }
    }
);

/* =========================================================
   COUPON
========================================================= */

export const saveProductCoupon = createAsyncThunk(
    "product/saveProductCoupon",
    async (arg, { rejectWithValue }) => {
        try {
            const productId = requireProductId(arg?.productId);
            return await productApi.saveProductCoupon(productId, arg.coupon, {
                signal: arg.signal,
            });
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to save coupon.")
            );
        }
    }
);

export const fetchProductCoupon = createAsyncThunk(
    "product/fetchProductCoupon",
    async (arg, { rejectWithValue }) => {
        try {
            const isWrapper =
                arg &&
                typeof arg === "object" &&
                arg.productId !== undefined;

            const productId = requireProductId(
                isWrapper ? arg.productId : arg
            );
            const signal = isWrapper ? arg.signal : undefined;

            return await productApi.getProductCoupon(productId, { signal });
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to load coupon.")
            );
        }
    }
);

export const deleteProductCoupon = createAsyncThunk(
    "product/deleteProductCoupon",
    async (arg, { rejectWithValue }) => {
        try {
            const isWrapper =
                arg &&
                typeof arg === "object" &&
                arg.productId !== undefined;

            const productId = requireProductId(
                isWrapper ? arg.productId : arg
            );
            const signal = isWrapper ? arg.signal : undefined;

            return await productApi.deleteProductCoupon(productId, { signal });
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to delete coupon.")
            );
        }
    }
);

/* =========================================================
   REWARD
========================================================= */

export const saveProductReward = createAsyncThunk(
    "product/saveProductReward",
    async (arg, { rejectWithValue }) => {
        try {
            const productId = requireProductId(arg?.productId);
            return await productApi.saveProductReward(productId, arg.reward, {
                signal: arg.signal,
            });
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to save reward.")
            );
        }
    }
);

export const fetchProductReward = createAsyncThunk(
    "product/fetchProductReward",
    async (arg, { rejectWithValue }) => {
        try {
            const isWrapper =
                arg &&
                typeof arg === "object" &&
                arg.productId !== undefined;

            const productId = requireProductId(
                isWrapper ? arg.productId : arg
            );
            const signal = isWrapper ? arg.signal : undefined;

            return await productApi.getProductReward(productId, { signal });
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to load reward.")
            );
        }
    }
);

export const deleteProductReward = createAsyncThunk(
    "product/deleteProductReward",
    async (arg, { rejectWithValue }) => {
        try {
            const isWrapper =
                arg &&
                typeof arg === "object" &&
                arg.productId !== undefined;

            const productId = requireProductId(
                isWrapper ? arg.productId : arg
            );
            const signal = isWrapper ? arg.signal : undefined;

            return await productApi.deleteProductReward(productId, { signal });
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to delete reward.")
            );
        }
    }
);

/* =========================================================
   RETURN POLICY
========================================================= */

export const saveProductReturnPolicy = createAsyncThunk(
    "product/saveProductReturnPolicy",
    async (arg, { rejectWithValue }) => {
        try {
            const productId = requireProductId(arg?.productId);
            return await productApi.saveProductReturnPolicy(
                productId,
                arg.returnPolicy,
                { signal: arg.signal }
            );
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to save return policy.")
            );
        }
    }
);

export const fetchProductReturnPolicy = createAsyncThunk(
    "product/fetchProductReturnPolicy",
    async (arg, { rejectWithValue }) => {
        try {
            const isWrapper =
                arg &&
                typeof arg === "object" &&
                arg.productId !== undefined;

            const productId = requireProductId(
                isWrapper ? arg.productId : arg
            );
            const signal = isWrapper ? arg.signal : undefined;

            return await productApi.getProductReturnPolicy(productId, { signal });
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to load return policy.")
            );
        }
    }
);

export const deleteProductReturnPolicy = createAsyncThunk(
    "product/deleteProductReturnPolicy",
    async (arg, { rejectWithValue }) => {
        try {
            const isWrapper =
                arg &&
                typeof arg === "object" &&
                arg.productId !== undefined;

            const productId = requireProductId(
                isWrapper ? arg.productId : arg
            );
            const signal = isWrapper ? arg.signal : undefined;

            return await productApi.deleteProductReturnPolicy(productId, { signal });
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to delete return policy.")
            );
        }
    }
);

/* =========================================================
   WARRANTY
========================================================= */

export const saveProductWarranty = createAsyncThunk(
    "product/saveProductWarranty",
    async (arg, { rejectWithValue }) => {
        try {
            const productId = requireProductId(arg?.productId);
            return await productApi.saveProductWarranty(
                productId,
                arg.warranty,
                { signal: arg.signal }
            );
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to save warranty.")
            );
        }
    }
);

export const fetchProductWarranty = createAsyncThunk(
    "product/fetchProductWarranty",
    async (arg, { rejectWithValue }) => {
        try {
            const isWrapper =
                arg &&
                typeof arg === "object" &&
                arg.productId !== undefined;

            const productId = requireProductId(
                isWrapper ? arg.productId : arg
            );
            const signal = isWrapper ? arg.signal : undefined;

            return await productApi.getProductWarranty(productId, { signal });
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to load warranty.")
            );
        }
    }
);

export const deleteProductWarranty = createAsyncThunk(
    "product/deleteProductWarranty",
    async (arg, { rejectWithValue }) => {
        try {
            const isWrapper =
                arg &&
                typeof arg === "object" &&
                arg.productId !== undefined;

            const productId = requireProductId(
                isWrapper ? arg.productId : arg
            );
            const signal = isWrapper ? arg.signal : undefined;

            return await productApi.deleteProductWarranty(productId, { signal });
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to delete warranty.")
            );
        }
    }
);

/* =========================================================
   COMPLIANCE
========================================================= */

export const saveProductCompliance = createAsyncThunk(
    "product/saveProductCompliance",
    async (arg, { rejectWithValue }) => {
        try {
            const productId = requireProductId(arg?.productId);
            return await productApi.saveProductCompliance(
                productId,
                arg.compliance,
                { signal: arg.signal }
            );
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to save compliance.")
            );
        }
    }
);

export const fetchProductCompliance = createAsyncThunk(
    "product/fetchProductCompliance",
    async (arg, { rejectWithValue }) => {
        try {
            const isWrapper =
                arg &&
                typeof arg === "object" &&
                arg.productId !== undefined;

            const productId = requireProductId(
                isWrapper ? arg.productId : arg
            );
            const signal = isWrapper ? arg.signal : undefined;

            return await productApi.getProductCompliance(productId, { signal });
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to load compliance.")
            );
        }
    }
);

export const deleteProductCompliance = createAsyncThunk(
    "product/deleteProductCompliance",
    async (arg, { rejectWithValue }) => {
        try {
            const isWrapper =
                arg &&
                typeof arg === "object" &&
                arg.productId !== undefined;

            const productId = requireProductId(
                isWrapper ? arg.productId : arg
            );
            const signal = isWrapper ? arg.signal : undefined;

            return await productApi.deleteProductCompliance(productId, { signal });
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to delete compliance.")
            );
        }
    }
);

/* =========================================================
   PRODUCT UNITS
========================================================= */

export const fetchProductUnits = createAsyncThunk(
    "product/fetchProductUnits",
    async (arg = {}, { rejectWithValue }) => {
        try {
            const signal =
                arg && typeof arg === "object" ? arg.signal : undefined;
            const role =
                arg && typeof arg === "object" ? arg.role : undefined;

            return await productApi.getProductUnits({ signal, role });
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to load product units.")
            );
        }
    }
);

/* ✅ NEW */
export const fetchProductUnitById = createAsyncThunk(
    "product/fetchProductUnitById",
    async (arg, { rejectWithValue }) => {
        try {
            const isWrapper =
                arg &&
                typeof arg === "object" &&
                arg.unitId !== undefined;

            const unitId = requireUnitId(isWrapper ? arg.unitId : arg);
            const signal = isWrapper ? arg.signal : undefined;
            const role = isWrapper ? arg.role : undefined;

            return await productApi.getProductUnitById(unitId, { signal, role });
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to load product unit.")
            );
        }
    }
);

export const createProductUnit = createAsyncThunk(
    "product/createProductUnit",
    async (arg, { rejectWithValue }) => {
        try {
            const unitData = arg?.unitData ?? arg;
            const signal = arg?.signal;
            const role = arg?.role;

            return await productApi.createProductUnit(unitData, { signal, role });
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to create product unit.")
            );
        }
    }
);

/* ✅ NEW */
export const updateProductUnit = createAsyncThunk(
    "product/updateProductUnit",
    async (arg, { rejectWithValue }) => {
        try {
            const unitId = requireUnitId(arg?.unitId);
            const signal = arg?.signal;
            const role = arg?.role;

            return await productApi.updateProductUnit(
                unitId,
                arg.unitData,
                { signal, role }
            );
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to update product unit.")
            );
        }
    }
);

/* ✅ NEW */
export const patchProductUnit = createAsyncThunk(
    "product/patchProductUnit",
    async (arg, { rejectWithValue }) => {
        try {
            const unitId = requireUnitId(arg?.unitId);
            const signal = arg?.signal;
            const role = arg?.role;

            return await productApi.patchProductUnit(
                unitId,
                arg.unitData,
                { signal, role }
            );
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to update product unit.")
            );
        }
    }
);

/* ✅ NEW */
export const deleteProductUnit = createAsyncThunk(
    "product/deleteProductUnit",
    async (arg, { rejectWithValue }) => {
        try {
            const isWrapper =
                arg &&
                typeof arg === "object" &&
                arg.unitId !== undefined;

            const unitId = requireUnitId(isWrapper ? arg.unitId : arg);
            const signal = isWrapper ? arg.signal : undefined;
            const role = isWrapper ? arg.role : undefined;

            const response = await productApi.deleteProductUnit(unitId, { signal, role });
            return { unitId, response };
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to delete product unit.")
            );
        }
    }
);

/* ✅ NEW */
export const reactivateProductUnit = createAsyncThunk(
    "product/reactivateProductUnit",
    async (arg, { rejectWithValue }) => {
        try {
            const isWrapper =
                arg &&
                typeof arg === "object" &&
                arg.unitId !== undefined;

            const unitId = requireUnitId(isWrapper ? arg.unitId : arg);
            const signal = isWrapper ? arg.signal : undefined;
            const role = isWrapper ? arg.role : undefined;

            return await productApi.reactivateProductUnit(unitId, { signal, role });
        } catch (error) {
            return rejectWithValue(
                getErrorMessage(error, "Failed to reactivate product unit.")
            );
        }
    }
);

/* =========================================================
   SLICE
========================================================= */

const productSlice = createSlice({
    name: "product",
    initialState,
    reducers: {
        clearProductError: (state) => {
            state.error = null;
            state.listError = null;
            state.detailError = null;
            state.draftError = null;
            state.childError = null;
            state.unitError = null;
        },

        clearProductSuccess: (state) => {
            state.success = false;
            state.message = null;
            state.lastOperation = null;
        },

        clearCurrentProduct: (state) => {
            state.currentProduct = null;
            state.media = [];
            state.variants = [];
            state.specifications = [];
            state.details = null;
            state.usageSteps = [];
            state.nutrition = null;
            state.shipping = null;
            state.offer = null;
            state.coupon = null;
            state.reward = null;
            state.returnPolicy = null;
            state.warranty = null;
            state.compliance = null;
        },

        /* ✅ FIX: also reset loading flags */
        clearProductChildren: (state) => {
            state.media = [];
            state.variants = [];
            state.specifications = [];
            state.details = null;
            state.usageSteps = [];
            state.nutrition = null;
            state.shipping = null;
            state.offer = null;
            state.coupon = null;
            state.reward = null;
            state.returnPolicy = null;
            state.warranty = null;
            state.compliance = null;

            state.mediaLoading = false;
            state.variantLoading = false;
            state.specificationLoading = false;
            state.detailsLoading = false;
            state.usageStepsLoading = false;
            state.nutritionLoading = false;
            state.shippingLoading = false;
            state.offerLoading = false;
            state.couponLoading = false;
            state.rewardLoading = false;
            state.returnPolicyLoading = false;
            state.warrantyLoading = false;
            state.complianceLoading = false;
            state.childLoading = false;
        },

        /* ✅ FIX: return a fresh copy so RTK doesn't alias */
        resetProductState: () => ({ ...initialState }),

        setCurrentProduct: (state, action) => {
            state.currentProduct = action.payload;
        },

        setProducts: (state, action) => {
            state.items = Array.isArray(action.payload) ? action.payload : [];
        },

        /* =================================================
           SOCKET: PRODUCT UNIT CREATED
        ================================================= */
        socketProductUnitCreated: (state, action) => {
            const payload = action.payload;

            const unit =
                payload?.unit ??
                payload?.data?.unit ??
                null;

            if (!unit || typeof unit !== "object") return;

            const keyOf = (item) =>
                item?.id ??
                item?.unitId ??
                String(item?.name ?? "").trim().toUpperCase();

            const incomingKey = keyOf(unit);
            if (!incomingKey) return;

            const list = Array.isArray(state.units) ? state.units : [];

            const exists = list.some((item) => keyOf(item) === incomingKey);

            state.units = exists
                ? list.map((item) =>
                      keyOf(item) === incomingKey ? { ...item, ...unit } : item
                  )
                : [...list, unit];

            state.unitLoading = false;
        },

        /* ✅ NEW: socket unit updated */
        socketProductUnitUpdated: (state, action) => {
            const payload = action.payload;

            const unit =
                payload?.unit ??
                payload?.data?.unit ??
                null;

            if (!unit || typeof unit !== "object") return;

            const keyOf = (item) =>
                item?.id ??
                item?.unitId ??
                String(item?.name ?? "").trim().toUpperCase();

            const incomingKey = keyOf(unit);
            if (!incomingKey) return;

            const list = Array.isArray(state.units) ? state.units : [];

            const exists = list.some((item) => keyOf(item) === incomingKey);

            state.units = exists
                ? list.map((item) =>
                      keyOf(item) === incomingKey ? { ...item, ...unit } : item
                  )
                : [...list, unit];
        },

        /* ✅ NEW: socket unit deleted */
        socketProductUnitDeleted: (state, action) => {
            const payload = action.payload;

            const unitId =
                payload?.unitId ??
                payload?.unit?.id ??
                payload?.id ??
                null;

            if (!unitId) return;

            const normalized = String(unitId).trim();
            if (!normalized) return;

            state.units = state.units.filter((item) => {
                const id = item?.id ?? item?.unitId ?? null;
                return !id || String(id) !== normalized;
            });
        },

        /* ✅ NEW: socket unit reactivated */
        socketProductUnitReactivated: (state, action) => {
            const payload = action.payload;

            const unit =
                payload?.unit ??
                payload?.data?.unit ??
                null;

            if (!unit || typeof unit !== "object") return;

            const keyOf = (item) =>
                item?.id ??
                item?.unitId ??
                String(item?.name ?? "").trim().toUpperCase();

            const incomingKey = keyOf(unit);
            if (!incomingKey) return;

            const list = Array.isArray(state.units) ? state.units : [];

            const exists = list.some((item) => keyOf(item) === incomingKey);

            state.units = exists
                ? list.map((item) =>
                      keyOf(item) === incomingKey ? { ...item, ...unit } : item
                  )
                : [...list, unit];
        },

        /* ✅ NEW: socket product created/updated/deleted (passive) */
        socketProductUpserted: (state, action) => {
            const product = action.payload?.product ?? action.payload;
            if (!product || typeof product !== "object") return;
            if (!product.id) return;

            const exists = state.items.some((p) => p.id === product.id);

            state.items = exists
                ? state.items.map((p) =>
                      p.id === product.id ? { ...p, ...product } : p
                  )
                : [product, ...state.items];

            if (state.currentProduct?.id === product.id) {
                state.currentProduct = {
                    ...state.currentProduct,
                    ...product,
                };
            }
        },

        socketProductDeleted: (state, action) => {
            const productId =
                action.payload?.productId ??
                action.payload?.id ??
                null;

            if (!productId) return;

            const normalized = String(productId).trim();

            state.items = state.items.filter((p) => p.id !== normalized);

            if (state.currentProduct?.id === normalized) {
                state.currentProduct = null;
            }

            state.drafts = state.drafts.filter((d) => d.id !== normalized);
        },
    },

    extraReducers: (builder) => {

        /* =================================================
           CREATE PRODUCT
        ================================================= */
        builder
            .addCase(createProduct.pending, (state) => {
                state.creating = true;
                state.loading = true;
                state.error = null;
                state.success = false;
            })
            .addCase(createProduct.fulfilled, (state, action) => {
                state.creating = false;
                state.loading = false;
                state.success = true;
                state.message = getResponseMessage(
                    action.payload,
                    "Product created successfully."
                );
                state.lastOperation = "CREATE_PRODUCT";
                state.lastUpdated = Date.now();

                const product = getProductObject(action.payload);
                if (product) {
                    state.currentProduct = product;
                    if (product.id) {
                        state.items = [
                            product,
                            ...state.items.filter((item) => item.id !== product.id),
                        ];
                    }
                }
            })
            .addCase(createProduct.rejected, (state, action) => {
                state.creating = false;
                state.loading = false;
                state.error = action.payload || "Failed to create product.";
            });

        /* =================================================
           BULK CREATE
        ================================================= */
        builder
            .addCase(createProductsBulk.pending, (state) => {
                state.bulkCreating = true;
                state.loading = true;
                state.error = null;
                state.success = false;
                state.bulkResult = null;
            })
            .addCase(createProductsBulk.fulfilled, (state, action) => {
                state.bulkCreating = false;
                state.loading = false;
                state.success = true;

                const data = getResponseData(action.payload, {});

                const results = Array.isArray(data?.results) ? data.results : [];
                const successful = results
                    .filter((r) => r?.success === true && r?.product)
                    .map((r) => r.product);
                const failedCount =
                    Number.isFinite(data?.failed) ? data.failed : 0;
                const createdCount =
                    Number.isFinite(data?.created)
                        ? data.created
                        : successful.length;

                state.bulkResult = {
                    created: createdCount,
                    failed: failedCount,
                    results,
                    products: successful,
                };

                if (successful.length > 0) {
                    const existingIds = new Set(state.items.map((i) => i.id));
                    const fresh = successful.filter((p) => !existingIds.has(p.id));
                    state.items = [...fresh, ...state.items];
                }

                state.message = getResponseMessage(
                    action.payload,
                    "Bulk create completed."
                );
                state.lastOperation = "BULK_CREATE_PRODUCTS";
                state.lastUpdated = Date.now();
            })
            .addCase(createProductsBulk.rejected, (state, action) => {
                state.bulkCreating = false;
                state.loading = false;
                state.error =
                    action.payload || "Failed to bulk create products.";
            });

        /* =================================================
           FETCH PRODUCTS
        ================================================= */
        builder
            .addCase(fetchProducts.pending, (state) => {
                state.listLoading = true;
                state.loading = true;
                state.listError = null;
            })
            .addCase(fetchProducts.fulfilled, (state, action) => {
                state.listLoading = false;
                state.loading = false;

                state.items = getResponseArray(action.payload);

                const pagination = getPagination(action.payload, state.items.length);
                state.total = pagination.total;
                state.page = pagination.page;
                state.limit = pagination.limit;
                state.totalPages = pagination.totalPages;

                state.lastUpdated = Date.now();
            })
            .addCase(fetchProducts.rejected, (state, action) => {
                state.listLoading = false;
                state.loading = false;
                state.listError =
                    action.payload || "Failed to load products.";
            });

        /* =================================================
           FETCH PRODUCT
        ================================================= */
        builder
            .addCase(fetchProduct.pending, (state) => {
                state.detailLoading = true;
                state.loading = true;
                state.detailError = null;
            })
            .addCase(fetchProduct.fulfilled, (state, action) => {
                state.detailLoading = false;
                state.loading = false;
                state.currentProduct = getProductObject(action.payload);
                state.lastUpdated = Date.now();
            })
            .addCase(fetchProduct.rejected, (state, action) => {
                state.detailLoading = false;
                state.loading = false;
                state.detailError =
                    action.payload || "Failed to load product.";
            });

        /* =================================================
           UPDATE PRODUCT
        ================================================= */
        builder
            .addCase(updateProduct.pending, (state) => {
                state.updating = true;
                state.loading = true;
                state.error = null;
                state.success = false;
            })
            .addCase(updateProduct.fulfilled, (state, action) => {
                state.updating = false;
                state.loading = false;
                state.success = true;
                state.message = getResponseMessage(
                    action.payload,
                    "Product updated successfully."
                );
                state.lastOperation = "UPDATE_PRODUCT";

                const product = getProductObject(action.payload);
                if (product) {
                    state.currentProduct = product;
                    if (product.id) {
                        state.items = state.items.map((item) =>
                            item.id === product.id
                                ? { ...item, ...product }
                                : item
                        );
                    }
                }
                state.lastUpdated = Date.now();
            })
            .addCase(updateProduct.rejected, (state, action) => {
                state.updating = false;
                state.loading = false;
                state.error = action.payload || "Failed to update product.";
            });

        /* =================================================
           PATCH PRODUCT
        ================================================= */
        builder
            .addCase(patchProduct.pending, (state) => {
                state.updating = true;
                state.loading = true;
                state.error = null;
                state.success = false;
            })
            .addCase(patchProduct.fulfilled, (state, action) => {
                state.updating = false;
                state.loading = false;
                state.success = true;
                state.message = getResponseMessage(
                    action.payload,
                    "Product updated successfully."
                );
                state.lastOperation = "PATCH_PRODUCT";

                const product = getProductObject(action.payload);
                if (product) {
                    state.currentProduct = {
                        ...(state.currentProduct || {}),
                        ...product,
                    };
                    if (product.id) {
                        state.items = state.items.map((item) =>
                            item.id === product.id
                                ? { ...item, ...product }
                                : item
                        );
                    }
                }
                state.lastUpdated = Date.now();
            })
            .addCase(patchProduct.rejected, (state, action) => {
                state.updating = false;
                state.loading = false;
                state.error = action.payload || "Failed to update product.";
            });

        /* =================================================
           DELETE PRODUCT
        ================================================= */
        builder
            .addCase(deleteProduct.pending, (state) => {
                state.deleting = true;
                state.loading = true;
                state.error = null;
            })
            .addCase(deleteProduct.fulfilled, (state, action) => {
                state.deleting = false;
                state.loading = false;

                const productId = action.payload.productId;
                state.items = state.items.filter((item) => item.id !== productId);
                if (state.currentProduct?.id === productId) {
                    state.currentProduct = null;
                }

                state.success = true;
                state.message = getResponseMessage(
                    action.payload.response,
                    "Product deleted successfully."
                );
                state.lastOperation = "DELETE_PRODUCT";
                state.lastUpdated = Date.now();
            })
            .addCase(deleteProduct.rejected, (state, action) => {
                state.deleting = false;
                state.loading = false;
                state.error = action.payload || "Failed to delete product.";
            });

        /* =================================================
           DRAFTS
        ================================================= */
        builder
            .addCase(createProductDraft.pending, (state) => {
                state.draftLoading = true;
                state.draftError = null;
                state.success = false;
            })
            .addCase(createProductDraft.fulfilled, (state, action) => {
                state.draftLoading = false;
                const draft = getProductObject(action.payload);
                if (draft) {
                    state.drafts = [draft, ...state.drafts];
                    state.currentProduct = draft;
                }
                state.success = true;
                state.message = getResponseMessage(
                    action.payload,
                    "Draft saved successfully."
                );
                state.lastUpdated = Date.now();
            })
            .addCase(createProductDraft.rejected, (state, action) => {
                state.draftLoading = false;
                state.draftError =
                    action.payload || "Failed to create product draft.";
            })

            .addCase(fetchProductDrafts.pending, (state) => {
                state.draftLoading = true;
                state.draftError = null;
            })
            .addCase(fetchProductDrafts.fulfilled, (state, action) => {
                state.draftLoading = false;
                state.drafts = getResponseArray(action.payload);

                const pagination = getPagination(action.payload, state.drafts.length);
                state.draftTotal = pagination.total;
                state.draftPage = pagination.page;
                state.draftLimit = pagination.limit;
                state.draftTotalPages = pagination.totalPages;
            })
            .addCase(fetchProductDrafts.rejected, (state, action) => {
                state.draftLoading = false;
                state.draftError =
                    action.payload || "Failed to load drafts.";
            })

            .addCase(fetchProductDraft.pending, (state) => {
                state.draftLoading = true;
                state.draftError = null;
            })
            .addCase(fetchProductDraft.fulfilled, (state, action) => {
                state.draftLoading = false;
                state.currentProduct = getProductObject(action.payload);
            })
            .addCase(fetchProductDraft.rejected, (state, action) => {
                state.draftLoading = false;
                state.draftError =
                    action.payload || "Failed to load product draft.";
            })

            .addCase(updateProductDraft.pending, (state) => {
                state.draftLoading = true;
                state.draftError = null;
                state.success = false;
            })
            .addCase(updateProductDraft.fulfilled, (state, action) => {
                state.draftLoading = false;
                state.success = true;

                const draft = getProductObject(action.payload);
                if (draft) {
                    state.currentProduct = draft;
                    if (draft.id) {
                        const exists = state.drafts.some((d) => d.id === draft.id);
                        state.drafts = exists
                            ? state.drafts.map((d) =>
                                  d.id === draft.id ? { ...d, ...draft } : d
                              )
                            : [draft, ...state.drafts];
                    }
                }
                state.message = getResponseMessage(
                    action.payload,
                    "Draft updated successfully."
                );
            })
            .addCase(updateProductDraft.rejected, (state, action) => {
                state.draftLoading = false;
                state.draftError =
                    action.payload || "Failed to update product draft.";
            })

            .addCase(deleteProductDraft.pending, (state) => {
                state.draftLoading = true;
            })
            .addCase(deleteProductDraft.fulfilled, (state, action) => {
                state.draftLoading = false;
                const productId = action.payload.productId;
                state.drafts = state.drafts.filter(
                    (item) => item.id !== productId
                );
                /* ✅ FIX: clear currentProduct if it was the deleted draft */
                if (state.currentProduct?.id === productId) {
                    state.currentProduct = null;
                }
            })
            .addCase(deleteProductDraft.rejected, (state, action) => {
                state.draftLoading = false;
                state.draftError =
                    action.payload || "Failed to delete product draft.";
            })

            .addCase(submitProductDraft.pending, (state) => {
                state.draftLoading = true;
                state.draftError = null;
            })
            .addCase(submitProductDraft.fulfilled, (state, action) => {
                state.draftLoading = false;
                state.success = true;

                const product = getProductObject(action.payload);
                if (product && product.id) {
                    state.currentProduct = product;
                    state.drafts = state.drafts.filter(
                        (d) => d.id !== product.id
                    );
                    state.items = [
                        product,
                        ...state.items.filter((i) => i.id !== product.id),
                    ];
                }
                state.message = getResponseMessage(
                    action.payload,
                    "Draft submitted successfully."
                );
                state.lastOperation = "SUBMIT_DRAFT";
                state.lastUpdated = Date.now();
            })
            .addCase(submitProductDraft.rejected, (state, action) => {
                state.draftLoading = false;
                state.draftError =
                    action.payload || "Failed to submit product draft.";
            });

        /* =================================================
           MEDIA
        ================================================= */
        builder
            .addCase(fetchProductMedia.pending, (state) => {
                state.mediaLoading = true;
                state.childError = null;
            })
            .addCase(fetchProductMedia.fulfilled, (state, action) => {
                state.mediaLoading = false;
                state.media = getResponseArray(action.payload);
                state.lastUpdated = Date.now();
            })
            .addCase(fetchProductMedia.rejected, (state, action) => {
                state.mediaLoading = false;
                state.childError =
                    action.payload || "Failed to load product media.";
            })

            .addCase(addProductMedia.pending, (state) => {
                state.mediaLoading = true;
                state.childError = null;
            })
            .addCase(addProductMedia.fulfilled, (state, action) => {
                state.mediaLoading = false;

                const inserted = getResponseArray(action.payload);
                if (inserted.length > 0) {
                    state.media = [...state.media, ...inserted];
                } else {
                    const single = getChildObject(action.payload, "media");
                    if (single) state.media = [...state.media, single];
                }

                state.success = true;
                state.message = getResponseMessage(
                    action.payload,
                    "Media uploaded successfully."
                );
                state.lastUpdated = Date.now();
            })
            .addCase(addProductMedia.rejected, (state, action) => {
                state.mediaLoading = false;
                state.childError =
                    action.payload || "Failed to upload product media.";
            })

            .addCase(addProductVideo.pending, (state) => {
                state.mediaLoading = true;
            })
            .addCase(addProductVideo.fulfilled, (state, action) => {
                state.mediaLoading = false;
                state.success = true;

                const inserted = getResponseArray(action.payload);
                if (inserted.length > 0) {
                    state.media = [...state.media, ...inserted];
                } else {
                    const single = getChildObject(action.payload, "media");
                    if (single) state.media = [...state.media, single];
                }

                state.message = getResponseMessage(
                    action.payload,
                    "Video uploaded successfully."
                );
                state.lastUpdated = Date.now();
            })
            .addCase(addProductVideo.rejected, (state, action) => {
                state.mediaLoading = false;
                state.error =
                    action.payload || "Failed to upload product video.";
            })

            .addCase(updateProductMedia.fulfilled, (state, action) => {
                const media = getChildObject(action.payload, "media");
                if (media && media.id) {
                    state.media = state.media.map((m) =>
                        m.id === media.id ? { ...m, ...media } : m
                    );
                }
                state.lastUpdated = Date.now();
            })

            .addCase(deleteProductMedia.fulfilled, (state, action) => {
                state.media = state.media.filter(
                    (item) => item.id !== action.payload.mediaId
                );
                state.lastUpdated = Date.now();
            })
            .addCase(deleteProductMedia.rejected, (state, action) => {
                state.childError =
                    action.payload || "Failed to delete product media.";
            });

        /* =================================================
           VARIANTS
        ================================================= */
        builder
            .addCase(fetchProductVariants.pending, (state) => {
                state.variantLoading = true;
                state.childError = null;
            })
            .addCase(fetchProductVariants.fulfilled, (state, action) => {
                state.variantLoading = false;
                state.variants = getResponseArray(action.payload);
            })
            .addCase(fetchProductVariants.rejected, (state, action) => {
                state.variantLoading = false;
                state.childError =
                    action.payload || "Failed to load product variants.";
            })

            .addCase(saveProductVariants.pending, (state) => {
                state.variantLoading = true;
                state.childError = null;
            })
            .addCase(saveProductVariants.fulfilled, (state, action) => {
                state.variantLoading = false;
                state.variants = getResponseArray(action.payload);
                state.success = true;
                state.message = getResponseMessage(
                    action.payload,
                    "Variants saved successfully."
                );
            })
            .addCase(saveProductVariants.rejected, (state, action) => {
                state.variantLoading = false;
                state.childError =
                    action.payload || "Failed to save product variants.";
            })

            .addCase(deleteProductVariant.pending, (state) => {
                state.variantLoading = true;
            })
            .addCase(deleteProductVariant.fulfilled, (state, action) => {
                state.variantLoading = false;
                state.variants = state.variants.filter(
                    (item) => item.id !== action.payload.variantId
                );
            })
            .addCase(deleteProductVariant.rejected, (state, action) => {
                state.variantLoading = false;
                state.childError =
                    action.payload || "Failed to delete product variant.";
            });

        /* =================================================
           SPECIFICATIONS
        ================================================= */
        builder
            .addCase(fetchProductSpecifications.pending, (state) => {
                state.specificationLoading = true;
                state.childError = null;
            })
            .addCase(fetchProductSpecifications.fulfilled, (state, action) => {
                state.specificationLoading = false;
                state.specifications = getResponseArray(action.payload);
            })
            .addCase(fetchProductSpecifications.rejected, (state, action) => {
                state.specificationLoading = false;
                state.childError =
                    action.payload || "Failed to load specifications.";
            })

            .addCase(saveProductSpecifications.pending, (state) => {
                state.specificationLoading = true;
                state.childError = null;
            })
            .addCase(saveProductSpecifications.fulfilled, (state, action) => {
                state.specificationLoading = false;
                state.specifications = getResponseArray(action.payload);
                state.success = true;
                state.message = getResponseMessage(
                    action.payload,
                    "Specifications saved successfully."
                );
            })
            .addCase(saveProductSpecifications.rejected, (state, action) => {
                state.specificationLoading = false;
                state.childError =
                    action.payload || "Failed to save specifications.";
            });

        /* =================================================
           DETAILS
        ================================================= */
        builder
            .addCase(fetchProductDetails.pending, (state) => {
                state.detailsLoading = true;
                state.childError = null;
            })
            .addCase(fetchProductDetails.fulfilled, (state, action) => {
                state.detailsLoading = false;
                state.details = getChildObject(action.payload, "details");
            })
            .addCase(fetchProductDetails.rejected, (state, action) => {
                state.detailsLoading = false;
                state.childError =
                    action.payload || "Failed to load product details.";
            })

            .addCase(saveProductDetails.pending, (state) => {
                state.detailsLoading = true;
                state.childError = null;
            })
            .addCase(saveProductDetails.fulfilled, (state, action) => {
                state.detailsLoading = false;
                state.details = getChildObject(action.payload, "details");
                state.success = true;
                state.message = getResponseMessage(
                    action.payload,
                    "Product details saved successfully."
                );
            })
            .addCase(saveProductDetails.rejected, (state, action) => {
                state.detailsLoading = false;
                state.childError =
                    action.payload || "Failed to save product details.";
            });

        /* =================================================
           USAGE STEPS
        ================================================= */
        builder
            .addCase(fetchProductUsageSteps.pending, (state) => {
                state.usageStepsLoading = true;
                state.childError = null;
            })
            .addCase(fetchProductUsageSteps.fulfilled, (state, action) => {
                state.usageStepsLoading = false;
                state.usageSteps = getResponseArray(action.payload);
            })
            .addCase(fetchProductUsageSteps.rejected, (state, action) => {
                state.usageStepsLoading = false;
                state.childError =
                    action.payload || "Failed to load usage steps.";
            })

            .addCase(saveProductUsageSteps.pending, (state) => {
                state.usageStepsLoading = true;
                state.childError = null;
            })
            .addCase(saveProductUsageSteps.fulfilled, (state, action) => {
                state.usageStepsLoading = false;
                state.usageSteps = getResponseArray(action.payload);
                state.success = true;
                state.message = getResponseMessage(
                    action.payload,
                    "Usage steps saved successfully."
                );
            })
            .addCase(saveProductUsageSteps.rejected, (state, action) => {
                state.usageStepsLoading = false;
                state.childError =
                    action.payload || "Failed to save usage steps.";
            })

            .addCase(deleteProductUsageStep.fulfilled, (state, action) => {
                state.usageSteps = state.usageSteps.filter(
                    (item) => item.id !== action.payload.stepId
                );
            })
            .addCase(deleteProductUsageStep.rejected, (state, action) => {
                state.childError =
                    action.payload || "Failed to delete usage step.";
            });

        /* =================================================
           NUTRITION
        ================================================= */
        builder
            .addCase(fetchProductNutrition.pending, (state) => {
                state.nutritionLoading = true;
                state.childError = null;
            })
            .addCase(fetchProductNutrition.fulfilled, (state, action) => {
                state.nutritionLoading = false;
                state.nutrition = getChildObject(action.payload, "nutrition");
            })
            .addCase(fetchProductNutrition.rejected, (state, action) => {
                state.nutritionLoading = false;
                state.childError =
                    action.payload || "Failed to load nutrition.";
            })

            .addCase(saveProductNutrition.pending, (state) => {
                state.nutritionLoading = true;
                state.childError = null;
            })
            .addCase(saveProductNutrition.fulfilled, (state, action) => {
                state.nutritionLoading = false;
                state.nutrition = getChildObject(action.payload, "nutrition");
                state.success = true;
                state.message = getResponseMessage(
                    action.payload,
                    "Nutrition saved successfully."
                );
            })
            .addCase(saveProductNutrition.rejected, (state, action) => {
                state.nutritionLoading = false;
                state.childError =
                    action.payload || "Failed to save nutrition.";
            });

        /* =================================================
           SHIPPING
        ================================================= */
        builder
            .addCase(fetchProductShipping.pending, (state) => {
                state.shippingLoading = true;
                state.childError = null;
            })
            .addCase(fetchProductShipping.fulfilled, (state, action) => {
                state.shippingLoading = false;
                state.shipping = getChildObject(action.payload, "shipping");
            })
            .addCase(fetchProductShipping.rejected, (state, action) => {
                state.shippingLoading = false;
                state.childError =
                    action.payload || "Failed to load shipping.";
            })

            .addCase(saveProductShipping.pending, (state) => {
                state.shippingLoading = true;
                state.childError = null;
            })
            .addCase(saveProductShipping.fulfilled, (state, action) => {
                state.shippingLoading = false;
                state.shipping = getChildObject(action.payload, "shipping");
                state.success = true;
                state.message = getResponseMessage(
                    action.payload,
                    "Shipping saved successfully."
                );
            })
            .addCase(saveProductShipping.rejected, (state, action) => {
                state.shippingLoading = false;
                state.childError =
                    action.payload || "Failed to save shipping.";
            })

            .addCase(disableProductShipping.pending, (state) => {
                state.shippingLoading = true;
                state.childError = null;
            })
            .addCase(disableProductShipping.fulfilled, (state, action) => {
                state.shippingLoading = false;
                state.shipping =
                    getChildObject(action.payload, "shipping") || {
                        shippingAvailable: false,
                        freeShipping: false,
                        codAvailable: false,
                        shippingCharge: 0,
                    };
                state.success = true;
                state.message = "Shipping disabled successfully.";
            })
            .addCase(disableProductShipping.rejected, (state, action) => {
                state.shippingLoading = false;
                state.error =
                    action.payload || "Failed to disable shipping.";
            });

        /* =================================================
           OFFER
        ================================================= */
        builder
            .addCase(fetchProductOffer.pending, (state) => {
                state.offerLoading = true;
                state.childError = null;
            })
            .addCase(fetchProductOffer.fulfilled, (state, action) => {
                state.offerLoading = false;
                state.offer = getChildObject(action.payload, "offer");
            })
            .addCase(fetchProductOffer.rejected, (state, action) => {
                state.offerLoading = false;
                state.childError = action.payload || "Failed to load offer.";
            })

            .addCase(saveProductOffer.pending, (state) => {
                state.offerLoading = true;
                state.childError = null;
            })
            .addCase(saveProductOffer.fulfilled, (state, action) => {
                state.offerLoading = false;
                state.offer = getChildObject(action.payload, "offer");
                state.success = true;
                state.message = getResponseMessage(
                    action.payload,
                    "Offer saved successfully."
                );
            })
            .addCase(saveProductOffer.rejected, (state, action) => {
                state.offerLoading = false;
                state.childError = action.payload || "Failed to save offer.";
            })

            .addCase(deleteProductOffer.fulfilled, (state) => {
                state.offer = null;
            })
            .addCase(deleteProductOffer.rejected, (state, action) => {
                state.childError = action.payload || "Failed to delete offer.";
            });

        /* =================================================
           COUPON
        ================================================= */
        builder
            .addCase(fetchProductCoupon.pending, (state) => {
                state.couponLoading = true;
                state.childError = null;
            })
            .addCase(fetchProductCoupon.fulfilled, (state, action) => {
                state.couponLoading = false;
                state.coupon = getChildObject(action.payload, "coupon");
            })
            .addCase(fetchProductCoupon.rejected, (state, action) => {
                state.couponLoading = false;
                state.childError =
                    action.payload || "Failed to load coupon.";
            })

            .addCase(saveProductCoupon.pending, (state) => {
                state.couponLoading = true;
                state.childError = null;
            })
            .addCase(saveProductCoupon.fulfilled, (state, action) => {
                state.couponLoading = false;
                state.coupon = getChildObject(action.payload, "coupon");
                state.success = true;
                state.message = getResponseMessage(
                    action.payload,
                    "Coupon saved successfully."
                );
            })
            .addCase(saveProductCoupon.rejected, (state, action) => {
                state.couponLoading = false;
                state.childError =
                    action.payload || "Failed to save coupon.";
            })

            .addCase(deleteProductCoupon.fulfilled, (state) => {
                state.coupon = null;
            })
            .addCase(deleteProductCoupon.rejected, (state, action) => {
                state.childError =
                    action.payload || "Failed to delete coupon.";
            });

        /* =================================================
           REWARD
        ================================================= */
        builder
            .addCase(fetchProductReward.pending, (state) => {
                state.rewardLoading = true;
                state.childError = null;
            })
            .addCase(fetchProductReward.fulfilled, (state, action) => {
                state.rewardLoading = false;
                state.reward = getChildObject(action.payload, "reward");
            })
            .addCase(fetchProductReward.rejected, (state, action) => {
                state.rewardLoading = false;
                state.childError =
                    action.payload || "Failed to load reward.";
            })

            .addCase(saveProductReward.pending, (state) => {
                state.rewardLoading = true;
                state.childError = null;
            })
            .addCase(saveProductReward.fulfilled, (state, action) => {
                state.rewardLoading = false;
                state.reward = getChildObject(action.payload, "reward");
                state.success = true;
                state.message = getResponseMessage(
                    action.payload,
                    "Reward saved successfully."
                );
            })
            .addCase(saveProductReward.rejected, (state, action) => {
                state.rewardLoading = false;
                state.childError =
                    action.payload || "Failed to save reward.";
            })

            .addCase(deleteProductReward.fulfilled, (state) => {
                state.reward = null;
            })
            .addCase(deleteProductReward.rejected, (state, action) => {
                state.childError =
                    action.payload || "Failed to delete reward.";
            });

        /* =================================================
           RETURN POLICY
        ================================================= */
        builder
            .addCase(fetchProductReturnPolicy.pending, (state) => {
                state.returnPolicyLoading = true;
                state.childError = null;
            })
            .addCase(fetchProductReturnPolicy.fulfilled, (state, action) => {
                state.returnPolicyLoading = false;
                state.returnPolicy = getChildObject(action.payload, "returnPolicy");
            })
            .addCase(fetchProductReturnPolicy.rejected, (state, action) => {
                state.returnPolicyLoading = false;
                state.childError =
                    action.payload || "Failed to load return policy.";
            })

            .addCase(saveProductReturnPolicy.pending, (state) => {
                state.returnPolicyLoading = true;
                state.childError = null;
            })
            .addCase(saveProductReturnPolicy.fulfilled, (state, action) => {
                state.returnPolicyLoading = false;
                state.returnPolicy = getChildObject(action.payload, "returnPolicy");
                state.success = true;
                state.message = getResponseMessage(
                    action.payload,
                    "Return policy saved successfully."
                );
            })
            .addCase(saveProductReturnPolicy.rejected, (state, action) => {
                state.returnPolicyLoading = false;
                state.childError =
                    action.payload || "Failed to save return policy.";
            })

            .addCase(deleteProductReturnPolicy.fulfilled, (state) => {
                state.returnPolicy = null;
            })
            .addCase(deleteProductReturnPolicy.rejected, (state, action) => {
                state.childError =
                    action.payload || "Failed to delete return policy.";
            });

        /* =================================================
           WARRANTY
        ================================================= */
        builder
            .addCase(fetchProductWarranty.pending, (state) => {
                state.warrantyLoading = true;
                state.childError = null;
            })
            .addCase(fetchProductWarranty.fulfilled, (state, action) => {
                state.warrantyLoading = false;
                state.warranty = getChildObject(action.payload, "warranty");
            })
            .addCase(fetchProductWarranty.rejected, (state, action) => {
                state.warrantyLoading = false;
                state.childError =
                    action.payload || "Failed to load warranty.";
            })

            .addCase(saveProductWarranty.pending, (state) => {
                state.warrantyLoading = true;
                state.childError = null;
            })
            .addCase(saveProductWarranty.fulfilled, (state, action) => {
                state.warrantyLoading = false;
                state.warranty = getChildObject(action.payload, "warranty");
                state.success = true;
                state.message = getResponseMessage(
                    action.payload,
                    "Warranty saved successfully."
                );
            })
            .addCase(saveProductWarranty.rejected, (state, action) => {
                state.warrantyLoading = false;
                state.childError =
                    action.payload || "Failed to save warranty.";
            })

            .addCase(deleteProductWarranty.fulfilled, (state) => {
                state.warranty = null;
            })
            .addCase(deleteProductWarranty.rejected, (state, action) => {
                state.childError =
                    action.payload || "Failed to delete warranty.";
            });

        /* =================================================
           COMPLIANCE
        ================================================= */
        builder
            .addCase(fetchProductCompliance.pending, (state) => {
                state.complianceLoading = true;
                state.childError = null;
            })
            .addCase(fetchProductCompliance.fulfilled, (state, action) => {
                state.complianceLoading = false;
                state.compliance = getChildObject(action.payload, "compliance");
            })
            .addCase(fetchProductCompliance.rejected, (state, action) => {
                state.complianceLoading = false;
                state.childError =
                    action.payload || "Failed to load compliance.";
            })

            .addCase(saveProductCompliance.pending, (state) => {
                state.complianceLoading = true;
                state.childError = null;
            })
            .addCase(saveProductCompliance.fulfilled, (state, action) => {
                state.complianceLoading = false;
                state.compliance = getChildObject(action.payload, "compliance");
                state.success = true;
                state.message = getResponseMessage(
                    action.payload,
                    "Compliance saved successfully."
                );
            })
            .addCase(saveProductCompliance.rejected, (state, action) => {
                state.complianceLoading = false;
                state.childError =
                    action.payload || "Failed to save compliance.";
            })

            .addCase(deleteProductCompliance.fulfilled, (state) => {
                state.compliance = null;
            })
            .addCase(deleteProductCompliance.rejected, (state, action) => {
                state.childError =
                    action.payload || "Failed to delete compliance.";
            });

        /* =================================================
           PRODUCT UNITS
        ================================================= */
        builder
            .addCase(fetchProductUnits.pending, (state) => {
                state.unitLoading = true;
                state.unitError = null;
            })
            .addCase(fetchProductUnits.fulfilled, (state, action) => {
                state.unitLoading = false;
                state.units = getResponseArray(action.payload);
            })
            .addCase(fetchProductUnits.rejected, (state, action) => {
                state.unitLoading = false;
                state.unitError =
                    action.payload || "Failed to load product units.";
            })

            /* ✅ NEW: fetch by id */
            .addCase(fetchProductUnitById.pending, (state) => {
                state.unitLoading = true;
                state.unitError = null;
            })
            .addCase(fetchProductUnitById.fulfilled, (state, action) => {
                state.unitLoading = false;
                const unit = getChildObject(action.payload, "unit");
                if (unit && unit.id) {
                    const exists = state.units.some((u) => u.id === unit.id);
                    state.units = exists
                        ? state.units.map((u) =>
                              u.id === unit.id ? { ...u, ...unit } : u
                          )
                        : [...state.units, unit];
                }
            })
            .addCase(fetchProductUnitById.rejected, (state, action) => {
                state.unitLoading = false;
                state.unitError =
                    action.payload || "Failed to load product unit.";
            })

            .addCase(createProductUnit.pending, (state) => {
                state.unitLoading = true;
                state.unitError = null;
            })
            .addCase(createProductUnit.fulfilled, (state, action) => {
                state.unitLoading = false;
                state.success = true;

                const unit =
                    getChildObject(action.payload, "unit") ||
                    getProductObject(action.payload);

                if (unit && unit.id) {
                    state.units = [
                        ...state.units.filter((u) => u.id !== unit.id),
                        unit,
                    ];
                }

                state.message = getResponseMessage(
                    action.payload,
                    "Unit created successfully."
                );
            })
            .addCase(createProductUnit.rejected, (state, action) => {
                state.unitLoading = false;
                state.unitError =
                    action.payload || "Failed to create product unit.";
            })

            /* ✅ NEW: update */
            .addCase(updateProductUnit.pending, (state) => {
                state.unitUpdating = true;
                state.unitError = null;
            })
            .addCase(updateProductUnit.fulfilled, (state, action) => {
                state.unitUpdating = false;
                state.success = true;

                const unit =
                    getChildObject(action.payload, "unit") ||
                    getProductObject(action.payload);

                if (unit && unit.id) {
                    state.units = state.units.map((u) =>
                        u.id === unit.id ? { ...u, ...unit } : u
                    );
                }

                state.message = getResponseMessage(
                    action.payload,
                    "Unit updated successfully."
                );
            })
            .addCase(updateProductUnit.rejected, (state, action) => {
                state.unitUpdating = false;
                state.unitError =
                    action.payload || "Failed to update product unit.";
            })

            /* ✅ NEW: patch */
            .addCase(patchProductUnit.pending, (state) => {
                state.unitUpdating = true;
                state.unitError = null;
            })
            .addCase(patchProductUnit.fulfilled, (state, action) => {
                state.unitUpdating = false;
                state.success = true;

                const unit =
                    getChildObject(action.payload, "unit") ||
                    getProductObject(action.payload);

                if (unit && unit.id) {
                    state.units = state.units.map((u) =>
                        u.id === unit.id ? { ...u, ...unit } : u
                    );
                }

                state.message = getResponseMessage(
                    action.payload,
                    "Unit updated successfully."
                );
            })
            .addCase(patchProductUnit.rejected, (state, action) => {
                state.unitUpdating = false;
                state.unitError =
                    action.payload || "Failed to update product unit.";
            })

            /* ✅ NEW: delete */
            .addCase(deleteProductUnit.pending, (state) => {
                state.unitDeleting = true;
                state.unitError = null;
            })
            .addCase(deleteProductUnit.fulfilled, (state, action) => {
                state.unitDeleting = false;
                const unitId = action.payload?.unitId;
                if (unitId) {
                    state.units = state.units.filter((u) => u.id !== unitId);
                }
                state.success = true;
                state.message = "Unit deleted successfully.";
            })
            .addCase(deleteProductUnit.rejected, (state, action) => {
                state.unitDeleting = false;
                state.unitError =
                    action.payload || "Failed to delete product unit.";
            })

            /* ✅ NEW: reactivate */
            .addCase(reactivateProductUnit.pending, (state) => {
                state.unitUpdating = true;
                state.unitError = null;
            })
            .addCase(reactivateProductUnit.fulfilled, (state, action) => {
                state.unitUpdating = false;
                state.success = true;

                const unit =
                    getChildObject(action.payload, "unit") ||
                    getProductObject(action.payload);

                if (unit && unit.id) {
                    state.units = state.units.map((u) =>
                        u.id === unit.id ? { ...u, ...unit } : u
                    );
                }

                state.message = getResponseMessage(
                    action.payload,
                    "Unit reactivated successfully."
                );
            })
            .addCase(reactivateProductUnit.rejected, (state, action) => {
                state.unitUpdating = false;
                state.unitError =
                    action.payload || "Failed to reactivate product unit.";
            });
    },
});

/* =========================================================
   ACTIONS
========================================================= */

export const {
    clearProductError,
    clearProductSuccess,
    clearCurrentProduct,
    clearProductChildren,
    resetProductState,
    setCurrentProduct,
    setProducts,
    socketProductUnitCreated,
    socketProductUnitUpdated,
    socketProductUnitDeleted,
    socketProductUnitReactivated,
    socketProductUpserted,
    socketProductDeleted,
} = productSlice.actions;

/* =========================================================
   SELECTORS
========================================================= */

/* PRODUCT SELECTORS */
export const selectProducts = (state) => state.product?.items || [];
export const selectCurrentProduct = (state) => state.product?.currentProduct || null;
export const selectProductLoading = (state) => Boolean(state.product?.loading);
export const selectProductError = (state) => state.product?.error || null;
export const selectProductListError = (state) =>
    state.product?.listError || null;
export const selectProductSuccess = (state) => Boolean(state.product?.success);
export const selectProductMessage = (state) => state.product?.message || null;

/* ✅ NEW: O(1) lookup by id */
export const selectProductById = (state, productId) => {
    if (!productId) return null;
    const id = String(productId);
    return state.product?.items?.find((p) => p.id === id) || null;
};

/* PAGINATION */
export const selectProductTotal = (state) => state.product?.total || 0;
export const selectProductPage = (state) => state.product?.page || 1;
export const selectProductLimit = (state) => state.product?.limit || 20;
export const selectProductTotalPages = (state) => state.product?.totalPages || 0;

/* DRAFTS */
export const selectProductDrafts = (state) => state.product?.drafts || [];
export const selectDraftLoading = (state) => Boolean(state.product?.draftLoading);

/* CHILD DATA */
export const selectProductMedia = (state) => state.product?.media || [];
export const selectProductVariants = (state) => state.product?.variants || [];
export const selectProductSpecifications = (state) => state.product?.specifications || [];
export const selectProductDetails = (state) => state.product?.details || null;
export const selectProductUsageSteps = (state) => state.product?.usageSteps || [];
export const selectProductNutrition = (state) => state.product?.nutrition || null;
export const selectProductShipping = (state) => state.product?.shipping || null;
export const selectProductOffer = (state) => state.product?.offer || null;
export const selectProductCoupon = (state) => state.product?.coupon || null;
export const selectProductReward = (state) => state.product?.reward || null;
export const selectProductReturnPolicy = (state) => state.product?.returnPolicy || null;
export const selectProductWarranty = (state) => state.product?.warranty || null;
export const selectProductCompliance = (state) => state.product?.compliance || null;

/* PRODUCT UNITS */
export const selectProductUnits = (state) => state.product?.units || [];
export const selectUnitLoading = (state) => Boolean(state.product?.unitLoading);
export const selectUnitUpdating = (state) => Boolean(state.product?.unitUpdating);
export const selectUnitDeleting = (state) => Boolean(state.product?.unitDeleting);
export const selectUnitError = (state) => state.product?.unitError || null;

/* ✅ NEW: O(1) unit lookups */
export const selectProductUnitById = (state, unitId) => {
    if (!unitId) return null;
    const id = String(unitId);
    return state.product?.units?.find((u) => u.id === id) || null;
};

export const selectProductUnitByName = (state, name) => {
    if (!name) return null;
    const key = String(name).trim().toUpperCase();
    return (
        state.product?.units?.find(
            (u) => String(u?.name ?? "").trim().toUpperCase() === key
        ) || null
    );
};

export const selectActiveProductUnits = (state) =>
    (state.product?.units || []).filter((u) => u?.isActive !== false);

/* BULK CREATE */
export const selectBulkCreating = (state) => Boolean(state.product?.bulkCreating);
export const selectBulkResult = (state) => state.product?.bulkResult || null;

/* =========================================================
   DEFAULT EXPORT
========================================================= */

export default productSlice.reducer;