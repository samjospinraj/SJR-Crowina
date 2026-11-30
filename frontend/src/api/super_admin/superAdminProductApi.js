"use strict";

/* =========================================================
   SJR CROWNIA
   SUPER ADMIN PRODUCT API (CLIENT)

   FILE:
   src/api/super_admin/superAdminProductApi.js
========================================================= */

import { axiosRequest } from "../../lib/axiosRequest.js";
import { getSuperAdminToken as getSharedSuperAdminToken } from "./sharedStorage";

function readEnv() {
  try {
    if (typeof import.meta !== "undefined" && import.meta?.env) {
      return import.meta.env;
    }
  } catch {}
  return {};
}

const env = readEnv();
const RAW_API_BASE_URL =
  env.VITE_SUPER_ADMIN_API_BASE_URL ||
  env.VITE_API_BASE_URL ||
  env.VITE_API_URL ||
  "http://localhost:5000";

const API_BASE_URL = String(RAW_API_BASE_URL)
  .trim()
  .replace(/\/+$/, "")
  .replace(/\/api(?:\/super-admin)?$/i, "");

const SUPER_ADMIN_PRODUCTS_API_URL = `${API_BASE_URL}/api/super-admin/products`;

const getAuthHeaders = () => {
  const token = getSharedSuperAdminToken();
  if (!token) {
    const err = new Error("Super Admin authentication token is missing. Please log in.");
    err.code = "SUPER_ADMIN_TOKEN_MISSING";
    err.status = 401;
    throw err;
  }
  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
};

const cleanQuery = (query = {}) => {
  const q = {};
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined && v !== null && v !== "") {
      q[k] = String(v).trim();
    }
  }
  return q;
};

const buildUrl = (path = "", query = {}) => {
  const base = path
    ? `${SUPER_ADMIN_PRODUCTS_API_URL}/${String(path).replace(/^\/+/, "")}`
    : SUPER_ADMIN_PRODUCTS_API_URL;
  const q = cleanQuery(query);
  const qs = new URLSearchParams(q).toString();
  return qs ? `${base}?${qs}` : base;
};

async function executeRequest(url, method = "GET", body = null, options = {}) {
  const headers = {
    ...getAuthHeaders(),
    ...(options.headers || {}),
  };

  const reqOptions = {
    method,
    headers,
    signal: options.signal,
  };

  if (body !== null && body !== undefined && method !== "GET") {
    reqOptions.body = JSON.stringify(body);
  }

  const response = await axiosRequest(url, reqOptions);
  const data = await response.json();

  if (!response.ok || (data && data.success === false)) {
    const error = new Error(
      data?.message || `Request failed with status ${response.status}`
    );
    error.status = response.status;
    error.code = data?.code || "SUPER_ADMIN_PRODUCT_ERROR";
    throw error;
  }

  return data?.data ?? data;
}

export const superAdminProductApi = {
  async list(query = {}, options = {}) {
    const url = buildUrl("", query);
    const data = await executeRequest(url, "GET", null, options);
    return {
      items: Array.isArray(data?.items) ? data.items : Array.isArray(data) ? data : [],
      total: data?.total ?? (Array.isArray(data) ? data.length : 0),
      page: data?.page ?? 1,
      limit: data?.limit ?? 20,
      stats: data?.stats ?? null,
    };
  },

  async getOne(id, options = {}) {
    const url = buildUrl(encodeURIComponent(String(id).trim()));
    const data = await executeRequest(url, "GET", null, options);
    return data?.product ?? data;
  },

  async approve(id, options = {}) {
    const url = buildUrl(`${encodeURIComponent(String(id).trim())}/approve`);
    return executeRequest(url, "POST", {}, options);
  },

  async reject(id, reason = null, options = {}) {
    const url = buildUrl(`${encodeURIComponent(String(id).trim())}/reject`);
    const body = reason ? { reason: String(reason).trim().slice(0, 500) } : {};
    return executeRequest(url, "POST", body, options);
  },

  async feature(id, options = {}) {
    const url = buildUrl(`${encodeURIComponent(String(id).trim())}/feature`);
    return executeRequest(url, "POST", {}, options);
  },

  async unfeature(id, options = {}) {
    const url = buildUrl(`${encodeURIComponent(String(id).trim())}/unfeature`);
    return executeRequest(url, "POST", {}, options);
  },

  async remove(id, options = {}) {
    const url = buildUrl(encodeURIComponent(String(id).trim()));
    return executeRequest(url, "DELETE", {}, options);
  },

  async approveMany(ids = [], options = {}) {
    const results = await Promise.allSettled(
      ids.map((id) => this.approve(id, options))
    );
    return results.map((r, i) => ({
      id: ids[i],
      success: r.status === "fulfilled",
      error: r.status === "rejected" ? r.reason?.message : null,
    }));
  },

  async rejectMany(ids = [], reason = null, options = {}) {
    const results = await Promise.allSettled(
      ids.map((id) => this.reject(id, reason, options))
    );
    return results.map((r, i) => ({
      id: ids[i],
      success: r.status === "fulfilled",
      error: r.status === "rejected" ? r.reason?.message : null,
    }));
  },

  async removeMany(ids = [], options = {}) {
    const results = await Promise.allSettled(
      ids.map((id) => this.remove(id, options))
    );
    return results.map((r, i) => ({
      id: ids[i],
      success: r.status === "fulfilled",
      error: r.status === "rejected" ? r.reason?.message : null,
    }));
  },
};

export default superAdminProductApi;
