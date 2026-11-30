"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN DASHBOARD API — FRONTEND FACADE

   FILE:
   src/api/admin/adminDashboardApi.js
========================================================= */

import adminApiClient from "../../redux/admin/store/adminApiClient";
import { cleanQuery, normalizeList } from "./adminApiUtils";

/* =========================================================
   DASHBOARD SUMMARY
========================================================= */

const dashboardApi = {
    async summary(query, options = {}) {
        const q = cleanQuery(query);
        const { signal } = options || {};

        if (signal !== undefined) {
            return adminApiClient.request("GET", "/dashboard/summary", {
                query: q,
                signal,
            });
        }
        return adminApiClient.dashboard.summary(q);
    },

    async ping(options = {}) {
        try {
            await this.summary(undefined, options);
            return true;
        } catch {
            return false;
        }
    },
};

/* =========================================================
   AUDIT LOGS
========================================================= */

const auditLogsApi = {
    async list(query, options = {}) {
        const q = cleanQuery(query);
        const { signal } = options || {};

        const data =
            signal !== undefined
                ? await adminApiClient.request("GET", "/audit-logs", {
                      query: q,
                      signal,
                  })
                : await adminApiClient.dashboard.auditLogs(q);

        return normalizeList(data);
    },

    async listAll(query, options = {}) {
        const { maxPages = 20, pageSize = 100, signal } = options;
        const baseQuery = cleanQuery(query) || {};

        const first = await this.list(
            { ...baseQuery, page: 1, limit: pageSize },
            { signal }
        );

        const items = [...first.items];
        const meta = { ...first.meta };

        const totalPages = Number.isFinite(meta.pages)
            ? meta.pages
            : Number.isFinite(meta.total) && pageSize > 0
            ? Math.ceil(meta.total / pageSize)
            : 1;

        const lastPage = Math.min(totalPages, maxPages);

        for (let page = 2; page <= lastPage; page += 1) {
            if (signal && signal.aborted) break;
            const next = await this.list(
                { ...baseQuery, page, limit: pageSize },
                { signal }
            );
            if (!next.items.length) break;
            items.push(...next.items);
        }

        return { items, meta: { ...meta, fetchedPages: lastPage } };
    },
};

/* =========================================================
   BUNDLE
========================================================= */

const adminDashboardApi = {
    dashboard: dashboardApi,
    auditLogs: auditLogsApi,
    summary: dashboardApi.summary.bind(dashboardApi),
    ping: dashboardApi.ping.bind(dashboardApi),
    listAuditLogs: auditLogsApi.list.bind(auditLogsApi),
    listAllAuditLogs: auditLogsApi.listAll.bind(auditLogsApi),
    cleanQuery,
    normalizeList,
};

export { dashboardApi, auditLogsApi, cleanQuery, normalizeList };
export default adminDashboardApi;