"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN SELLER API — FRONTEND FACADE (SHIM)

   FILE:
   src/api/admin/adminSellerApi.js

   The real API calls live in the slice (single source of truth,
   single adminApiClient import path). This file re-exports that
   `sellerApi` and layers the bulk / listAll helpers on top, so it
   no longer depends on ./adminApiUtils.js or a second guess at the
   adminApiClient path.

   You can delete this file once nothing imports it.
========================================================= */

import { sellerApi as baseApi } from "../../redux/admin/slices/adminSellerSlice";

/* ---------------------------------------------------------
   Bulk helper — Promise.allSettled so one failure doesn't
   short-circuit the batch.
--------------------------------------------------------- */

async function runBulk(ids, mutate) {
    const settled = await Promise.allSettled(ids.map((id) => mutate(id)));
    return settled.map((entry, index) => {
        const id = ids[index];
        return entry.status === "fulfilled"
            ? { id, ok: true, data: entry.value }
            : { id, ok: false, error: entry.reason };
    });
}

const sellerApi = {
    ...baseApi,

    /* Walks every page up to maxPages */
    async listAll(query, options = {}) {
        const { maxPages = 20, pageSize = 100, signal } = options;
        const baseQuery = query && typeof query === "object" ? query : {};

        const first = await baseApi.list(
            { ...baseQuery, page: 1, limit: pageSize },
            { signal }
        );

        const items = [...first.items];
        const meta = { ...first.meta };
        const lastPage = Math.min(Number(meta.pages) || 1, maxPages);

        for (let page = 2; page <= lastPage; page += 1) {
            if (signal && signal.aborted) break;
            const next = await baseApi.list(
                { ...baseQuery, page, limit: pageSize },
                { signal }
            );
            if (!next.items.length) break;
            items.push(...next.items);
        }

        return { items, meta: { ...meta, fetchedPages: lastPage } };
    },

    approveMany(ids) {
        return runBulk(ids, (id) => baseApi.approve(id));
    },
    rejectMany(ids, reason) {
        return runBulk(ids, (id) => baseApi.reject(id, reason));
    },
    suspendMany(ids, reason) {
        return runBulk(ids, (id) => baseApi.suspend(id, reason));
    },
    reactivateMany(ids) {
        return runBulk(ids, (id) => baseApi.reactivate(id));
    },
};

const adminSellerApi = {
    sellers: sellerApi,
    list: sellerApi.list,
    listAll: sellerApi.listAll,
    getOne: sellerApi.getOne,
    approve: sellerApi.approve,
    approveMany: sellerApi.approveMany,
    reject: sellerApi.reject,
    rejectMany: sellerApi.rejectMany,
    suspend: sellerApi.suspend,
    suspendMany: sellerApi.suspendMany,
    reactivate: sellerApi.reactivate,
    reactivateMany: sellerApi.reactivateMany,
};

export { sellerApi };
export default adminSellerApi;