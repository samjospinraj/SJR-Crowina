"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN PRODUCT API — FRONTEND FACADE

   FILE:
   src/api/admin/adminProductApi.js

   CHANGES IN THIS REVISION
   ---------------------------------------------------------
   • No more double URL-encoding (route groups on adminApiClient
     already encode — they receive the RAW id).
   • approveMany / rejectMany run in parallel with allSettled via the
     shared runBulk helper (they were a slow sequential loop).
   • listAll uses the shared fetchAllPages helper.
   • New: unfeatureMany / featureMany / removeMany for symmetry.
========================================================= */

import adminApiClient from "../../redux/admin/store/adminApiClient";
import {
    cleanQuery,
    normalizeList,
    seg,
    buildReasonBody,
    fetchAllPages,
    runBulk,
    IS_PROD,
} from "./adminApiUtils";

/* =========================================================
   PRODUCT API
========================================================= */

const productApi = {
    async list(query, options = {}) {
        const q = cleanQuery(query);
        const { signal } = options || {};

        const data =
            signal !== undefined
                ? await adminApiClient.request("GET", "/products", {
                      query: q,
                      signal,
                  })
                : await adminApiClient.products.list(q);

        const normalized = normalizeList(data);
        return {
            ...normalized,
            stats: data?.stats ?? null,
        };
    },

    async getOne(id, options = {}) {
        const { signal } = options || {};

        if (signal !== undefined) {
            return adminApiClient.request("GET", `/products/${seg(id)}`, {
                signal,
            });
        }
        return adminApiClient.products.getOne(id);
    },

    approve(id) {
        return adminApiClient.products.approve(id);
    },

    reject(id, reason) {
        return adminApiClient.products.reject(id, buildReasonBody(reason));
    },

    feature(id) {
        return adminApiClient.products.feature(id);
    },

    unfeature(id) {
        return adminApiClient.products.unfeature(id);
    },

    /** options: { force?: boolean, signal?: AbortSignal } */
    remove(id, options) {
        return adminApiClient.products.remove(id, options);
    },

    async seed(payload) {
        if (IS_PROD) {
            throw new Error(
                "productApi.seed() is unavailable in production builds."
            );
        }
        return adminApiClient.request("POST", "/products/_seed", {
            body: payload,
        });
    },

    listAll(query, options = {}) {
        return fetchAllPages((q, o) => this.list(q, o), query, options);
    },

    /* ---------- bulk (parallel, never short-circuits) ---------- */

    approveMany(ids) {
        return runBulk(ids, (id) => this.approve(id));
    },

    rejectMany(ids, reason) {
        return runBulk(ids, (id) => this.reject(id, reason));
    },

    featureMany(ids) {
        return runBulk(ids, (id) => this.feature(id));
    },

    unfeatureMany(ids) {
        return runBulk(ids, (id) => this.unfeature(id));
    },

    removeMany(ids, options) {
        return runBulk(ids, (id) => this.remove(id, options));
    },
};

/* =========================================================
   BUNDLE
========================================================= */

const adminProductApi = {
    products: productApi,
    list: productApi.list.bind(productApi),
    listAll: productApi.listAll.bind(productApi),
    getOne: productApi.getOne.bind(productApi),
    approve: productApi.approve.bind(productApi),
    approveMany: productApi.approveMany.bind(productApi),
    reject: productApi.reject.bind(productApi),
    rejectMany: productApi.rejectMany.bind(productApi),
    feature: productApi.feature.bind(productApi),
    featureMany: productApi.featureMany.bind(productApi),
    unfeature: productApi.unfeature.bind(productApi),
    unfeatureMany: productApi.unfeatureMany.bind(productApi),
    remove: productApi.remove.bind(productApi),
    removeMany: productApi.removeMany.bind(productApi),
    seed: productApi.seed.bind(productApi),
    cleanQuery,
    normalizeList,
    buildReasonBody,
};

export {
    productApi,
    cleanQuery,
    normalizeList,
    buildReasonBody,
    IS_PROD,
};
export default adminProductApi;