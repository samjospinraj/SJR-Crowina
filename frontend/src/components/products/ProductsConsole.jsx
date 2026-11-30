"use strict";

/* ============================================================================
 * SJR CROWNIA — UNIFIED PRODUCTS MANAGEMENT CONSOLE
 * Supports: Admin, SuperAdmin, Moderator
 * Features:
 *   • Full device responsiveness (Mobile 320px+ / Tablet / Desktop / Ultrawide)
 *   • Royal Crownia design system (Deep Navy, Royal Gold, Soft Surfaces)
 *   • Tailwind animation model (Fade-ins, scale-ups, shimmer, glowing badges)
 *   • Live search with debounced querying
 *   • Real-time KPI stats ribbon with interactive filter switching
 *   • Table View & Grid View toggling (persisted)
 *   • Multi-select & floating bulk actions bar
 *   • Quick View modal with media gallery and audit details
 *   • Thoughtful reject modal with 5 canned reasons + live counter
 *   • Permanent delete modal (for SuperAdmin)
 *   • CSV / JSON export
 *   • Dynamic Toast notification system
 * ==========================================================================*/

import React, {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";

/* ============================================================================
 * CONSTANTS & HELPERS
 * ==========================================================================*/

const PLACEHOLDER_IMAGE =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice">
      <rect width="200" height="200" fill="#f8f6ef"/>
      <path d="M60 130l30-30 20 20 30-30v50H60z" fill="#d8d2c1"/>
      <circle cx="80" cy="80" r="12" fill="#d8d2c1"/>
      <text x="100" y="175" text-anchor="middle" font-family="system-ui, sans-serif" font-weight="bold" font-size="11" fill="#8c6818" letter-spacing=".05em">SJR CROWNIA</text>
    </svg>`
  );

const CANNED_REASONS = [
  "Incomplete product specifications or missing details.",
  "Low resolution, watermarked, or unclear product imagery.",
  "Prohibited, counterfeit, or policy-restricted merchandise.",
  "Pricing or MRP anomaly detected compared to market rates.",
  "Trademark, copyright, or brand policy violation.",
];

const STATUS_FILTERS = [
  { id: "all", label: "All Products", icon: "bi-grid-fill" },
  { id: "pending", label: "Pending Review", icon: "bi-hourglass-split" },
  { id: "active", label: "Active Live", icon: "bi-check-circle-fill" },
  { id: "rejected", label: "Rejected", icon: "bi-x-circle-fill" },
  { id: "low_stock", label: "Low Stock (≤5)", icon: "bi-exclamation-triangle-fill" },
  { id: "featured", label: "Featured", icon: "bi-star-fill" },
  { id: "draft", label: "Drafts", icon: "bi-file-earmark" },
];

const SORT_OPTIONS = [
  { value: "createdAt:DESC", label: "Newest First" },
  { value: "createdAt:ASC", label: "Oldest First" },
  { value: "price:ASC", label: "Price: Low to High" },
  { value: "price:DESC", label: "Price: High to Low" },
  { value: "stockQuantity:ASC", label: "Stock: Low to High" },
  { value: "name:ASC", label: "Title: A to Z" },
];

const LIMIT_OPTIONS = [10, 20, 50, 100];

const formatCurrency = (val) => {
  const n = Number(val);
  return `₹${Number.isFinite(n) ? n.toLocaleString("en-IN") : "0"}`;
};

const formatDate = (val) => {
  if (!val) return "—";
  try {
    return new Intl.DateTimeFormat("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(val));
  } catch {
    return String(val);
  }
};

/* ============================================================================
 * MAIN PRODUCTS CONSOLE COMPONENT
 * ==========================================================================*/

export default function ProductsConsole({
  role = "admin", // "admin" | "super_admin" | "moderator"
  api, // productApi instance with list, getOne, approve, reject, feature, unfeature, [remove]
  categoriesApi,
  basePath = "/admin/products",
  title = "Products Management",
  subtitle = "Review, moderate, and manage products catalog across the marketplace",
  canDelete = false,
  defaultStatus = "all",
}) {
  const storageViewKey = `sjr_${role}_products_view_mode`;

  /* View Mode: 'table' or 'grid' */
  const [viewMode, setViewMode] = useState(() => {
    try {
      return localStorage.getItem(storageViewKey) || "table";
    } catch {
      return "table";
    }
  });

  const handleSetViewMode = (mode) => {
    setViewMode(mode);
    try {
      localStorage.setItem(storageViewKey, mode);
    } catch {}
  };

  /* Data & Pagination State */
  const [products, setProducts] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  /* Filters */
  const [statusFilter, setStatusFilter] = useState(defaultStatus);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [sortOption, setSortOption] = useState("createdAt:DESC");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [categoriesList, setCategoriesList] = useState([]);

  /* Selection for bulk actions */
  const [selectedIds, setSelectedIds] = useState(new Set());

  /* Modals */
  const [quickViewProduct, setQuickViewProduct] = useState(null);
  const [rejectingProduct, setRejectingProduct] = useState(null); // single or 'bulk'
  const [rejectReason, setRejectReason] = useState("");
  const [deletingProduct, setDeletingProduct] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  /* Toasts */
  const [toasts, setToasts] = useState([]);
  const addToast = useCallback((toast) => {
    const id = Date.now() + Math.random().toString(36).substring(2, 6);
    setToasts((prev) => [...prev, { id, ...toast }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  /* Search Debounce */
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
      setPage(1);
    }, 280);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  /* Fetch Categories once for dropdown */
  useEffect(() => {
    const controller = new AbortController();
    const fetchCats = async () => {
      if (!categoriesApi?.list) return;
      try {
        const response = await categoriesApi.list(
          { limit: 100 },
          { signal: controller.signal }
        );
        const items = response?.items || response?.data?.items || [];
        if (Array.isArray(items)) {
          setCategoriesList(items);
        }
      } catch (err) {
        if (err?.name !== "AbortError" && !controller.signal.aborted) {
          addToast({
            type: "error",
            title: "Categories unavailable",
            message: err?.message || "Failed to load product categories.",
          });
        }
      }
    };
    fetchCats();
    return () => {
      controller.abort();
    };
  }, [categoriesApi, addToast]);

  /* Fetch Products List */
  const loadProducts = useCallback(
    async (signal) => {
      setLoading(true);
      setError(null);
      try {
        const [sort_by, sort_order] = sortOption.split(":");
        const queryParams = {
          page,
          limit,
          sort_by,
          sort_order,
        };

        if (debouncedSearch) {
          queryParams.search = debouncedSearch;
        }

        if (statusFilter === "pending") {
          queryParams.status = "pending";
        } else if (statusFilter === "active") {
          queryParams.status = "active";
        } else if (statusFilter === "rejected") {
          queryParams.status = "rejected";
        } else if (statusFilter === "draft") {
          queryParams.status = "draft";
        } else if (statusFilter === "low_stock") {
          queryParams.status = "active";
          queryParams.stock_lte = 5;
        } else if (statusFilter === "featured") {
          queryParams.featured = "true";
        }

        if (selectedCategory !== "all") {
          queryParams.category_id = selectedCategory;
        }

        const data = await api.list(queryParams, { signal });
        if (signal?.aborted) return;
        const listItems = data?.items || [];

        setProducts(listItems);
        setTotal(data?.total ?? data?.meta?.total ?? listItems.length);
        if (data?.stats) {
          setStats(data.stats);
        }
      } catch (err) {
        if (err?.name === "AbortError") return;
        const msg = err?.message || "Failed to load products.";
        setError(msg);
        addToast({ type: "error", title: "Error", message: msg });
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [api, page, limit, statusFilter, debouncedSearch, sortOption, selectedCategory, addToast]
  );

  useEffect(() => {
    const controller = new AbortController();
    const requestTimer = setTimeout(() => {
      if (!controller.signal.aborted) {
        loadProducts(controller.signal);
      }
    }, 0);

    return () => {
      clearTimeout(requestTimer);
      controller.abort();
    };
  }, [loadProducts]);

  useEffect(() => {
    const controllers = new Map();
    const matchesCurrentFilters = (product) => {
      const currentStatus = String(product?.status || "").toLowerCase();
      const stock = Number(product?.stock ?? product?.stock_quantity ?? 0);
      if (statusFilter === "pending" && currentStatus !== "pending") return false;
      if (statusFilter === "active" && currentStatus !== "active") return false;
      if (statusFilter === "rejected" && currentStatus !== "rejected") return false;
      if (statusFilter === "draft" && currentStatus !== "draft") return false;
      if (statusFilter === "featured" && !product?.featured) return false;
      if (
        statusFilter === "low_stock" &&
        (currentStatus !== "active" || stock > 5)
      ) return false;
      if (
        selectedCategory !== "all" &&
        String(product?.category_id ?? product?.categoryId ?? "") !==
          String(selectedCategory)
      ) return false;
      if (debouncedSearch) {
        const query = debouncedSearch.toLowerCase();
        const searchable = [
          product?.title,
          product?.name,
          product?.sku,
          product?.brand,
          product?.category_name,
        ].join(" ").toLowerCase();
        if (!searchable.includes(query)) return false;
      }
      return true;
    };

    const handleProductChanged = async (event) => {
      const change = event.detail;
      const productId = String(change?.productId || "");
      if (!productId) return;

      const existing = products.find((item) => String(item.id) === productId);
      if (change.action === "deleted") {
        controllers.get(productId)?.abort();
        controllers.delete(productId);
        if (!existing) return;
        setProducts((current) =>
          current.filter((item) => String(item.id) !== productId)
        );
        setTotal((current) => Math.max(0, current - 1));
        if (String(quickViewProduct?.id) === productId) {
          setQuickViewProduct(null);
        }
        return;
      }

      const isNewOnFirstPage =
        !existing &&
        change.action === "created" &&
        page === 1 &&
        sortOption === "createdAt:DESC";
      if ((!existing && !isNewOnFirstPage) || typeof api.getOne !== "function") {
        return;
      }
      controllers.get(productId)?.abort();
      const controller = new AbortController();
      controllers.set(productId, controller);
      try {
        const response = await api.getOne(productId, {
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        const updated = response?.product ?? response?.data?.product ?? response;
        if (!updated || String(updated.id) !== productId) return;

        if (!matchesCurrentFilters(updated)) {
          if (!existing) return;
          setProducts((current) =>
            current.filter((item) => String(item.id) !== productId)
          );
          setTotal((current) => Math.max(0, current - 1));
        } else if (!existing) {
          setProducts((current) => {
            if (current.some((item) => String(item.id) === productId)) {
              return current;
            }
            return [updated, ...current].slice(0, limit);
          });
          setTotal((current) => current + 1);
        } else {
          setProducts((current) =>
            current.map((item) =>
              String(item.id) === productId ? { ...item, ...updated } : item
            )
          );
        }

        setQuickViewProduct((current) =>
          String(current?.id) === productId ? { ...current, ...updated } : current
        );
      } catch (err) {
        if (!controller.signal.aborted && import.meta.env?.DEV) {
          console.warn("[ProductsConsole] Live product update failed:", err);
        }
      } finally {
        if (controllers.get(productId) === controller) {
          controllers.delete(productId);
        }
      }
    };

    window.addEventListener("sjr:product-changed", handleProductChanged);
    return () => {
      window.removeEventListener("sjr:product-changed", handleProductChanged);
      for (const controller of controllers.values()) controller.abort();
      controllers.clear();
    };
  }, [
    api,
    products,
    quickViewProduct,
    statusFilter,
    selectedCategory,
    debouncedSearch,
    page,
    limit,
    sortOption,
  ]);

  /* Clear selection on page/filter change */
  useEffect(() => {
    setSelectedIds(new Set());
  }, [page, statusFilter, debouncedSearch, selectedCategory]);

  /* Selection Handlers */
  const toggleSelectAll = () => {
    if (selectedIds.size === products.length && products.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(products.map((p) => p.id)));
    }
  };

  const toggleSelectOne = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  /* Actions: Approve */
  const handleApprove = async (product) => {
    setActionLoading(true);
    try {
      await api.approve(product.id);
      addToast({
        type: "success",
        title: "Product Approved",
        message: `"${product.title || product.name}" is now live on marketplace.`,
      });
      if (quickViewProduct?.id === product.id) {
        setQuickViewProduct((prev) => ({ ...prev, status: "ACTIVE" }));
      }
      loadProducts();
    } catch (err) {
      addToast({
        type: "error",
        title: "Approval Failed",
        message: err?.message || "Could not approve product.",
      });
    } finally {
      setActionLoading(false);
    }
  };

  /* Actions: Reject */
  const handleConfirmReject = async () => {
    if (!rejectingProduct) return;
    setActionLoading(true);
    try {
      if (rejectingProduct === "bulk") {
        const ids = Array.from(selectedIds);
        await api.rejectMany(ids, rejectReason);
        addToast({
          type: "success",
          title: "Bulk Rejection Complete",
          message: `${ids.length} products have been marked as rejected.`,
        });
        setSelectedIds(new Set());
      } else {
        await api.reject(rejectingProduct.id, rejectReason);
        addToast({
          type: "success",
          title: "Product Rejected",
          message: `"${rejectingProduct.title || rejectingProduct.name}" was rejected.`,
        });
        if (quickViewProduct?.id === rejectingProduct.id) {
          setQuickViewProduct((prev) => ({
            ...prev,
            status: "REJECTED",
            rejection_reason: rejectReason,
          }));
        }
      }
      setRejectingProduct(null);
      setRejectReason("");
      loadProducts();
    } catch (err) {
      addToast({
        type: "error",
        title: "Rejection Failed",
        message: err?.message || "Could not reject product.",
      });
    } finally {
      setActionLoading(false);
    }
  };

  /* Actions: Feature / Unfeature */
  const handleToggleFeature = async (product) => {
    setActionLoading(true);
    try {
      if (product.featured) {
        await api.unfeature(product.id);
        addToast({
          type: "info",
          title: "Product Unfeatured",
          message: `"${product.title || product.name}" removed from featured list.`,
        });
      } else {
        await api.feature(product.id);
        addToast({
          type: "success",
          title: "Product Featured!",
          message: `"${product.title || product.name}" marked as a featured item.`,
        });
      }
      loadProducts();
    } catch (err) {
      addToast({
        type: "error",
        title: "Action Failed",
        message: err?.message || "Could not update featured status.",
      });
    } finally {
      setActionLoading(false);
    }
  };

  /* Actions: Permanent Delete (SuperAdmin only) */
  const handleConfirmDelete = async () => {
    if (!deletingProduct || !canDelete) return;
    setActionLoading(true);
    try {
      if (deletingProduct === "bulk") {
        const ids = Array.from(selectedIds);
        if (api.removeMany) {
          await api.removeMany(ids);
        } else {
          await Promise.all(ids.map((id) => api.remove(id)));
        }
        addToast({
          type: "success",
          title: "Bulk Delete Complete",
          message: `${ids.length} products permanently deleted.`,
        });
        setSelectedIds(new Set());
      } else {
        await api.remove(deletingProduct.id);
        addToast({
          type: "success",
          title: "Product Deleted",
          message: `"${deletingProduct.title || deletingProduct.name}" removed permanently.`,
        });
        if (quickViewProduct?.id === deletingProduct.id) {
          setQuickViewProduct(null);
        }
      }
      setDeletingProduct(null);
      loadProducts();
    } catch (err) {
      addToast({
        type: "error",
        title: "Deletion Failed",
        message: err?.message || "Could not delete product.",
      });
    } finally {
      setActionLoading(false);
    }
  };

  /* Bulk Actions: Approve */
  const handleBulkApprove = async () => {
    const ids = Array.from(selectedIds);
    if (!ids.length) return;
    setActionLoading(true);
    try {
      if (api.approveMany) {
        await api.approveMany(ids);
      } else {
        await Promise.all(ids.map((id) => api.approve(id)));
      }
      addToast({
        type: "success",
        title: "Bulk Approval Complete",
        message: `${ids.length} products approved successfully.`,
      });
      setSelectedIds(new Set());
      loadProducts();
    } catch (err) {
      addToast({
        type: "error",
        title: "Bulk Action Failed",
        message: err?.message || "Failed to approve products.",
      });
    } finally {
      setActionLoading(false);
    }
  };

  /* Export CSV / JSON */
  const handleExport = (format = "csv") => {
    if (!products.length) {
      addToast({ type: "info", title: "No Data", message: "No products to export." });
      return;
    }

    if (format === "json") {
      const jsonStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(products, null, 2));
      const downloadAnchor = document.createElement("a");
      downloadAnchor.setAttribute("href", jsonStr);
      downloadAnchor.setAttribute("download", `products_export_${Date.now()}.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
      addToast({ type: "success", title: "Export Started", message: "Exporting JSON file." });
      return;
    }

    // CSV format
    const headers = ["ID", "Title", "Brand", "SKU", "Category", "Price", "Stock", "Status", "Featured", "Seller"];
    const rows = products.map((p) => [
      `"${p.id}"`,
      `"${(p.title || p.name || "").replace(/"/g, '""')}"`,
      `"${(p.brand || "").replace(/"/g, '""')}"`,
      `"${p.sku || ""}"`,
      `"${(p.category_name || "").replace(/"/g, '""')}"`,
      p.price || 0,
      p.stock || p.stock_quantity || 0,
      `"${p.status}"`,
      p.featured ? "YES" : "NO",
      `"${(p.seller_name || "").replace(/"/g, '""')}"`,
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `products_export_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    addToast({ type: "success", title: "Export Started", message: "Exporting CSV spreadsheet." });
  };

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div className="w-full min-h-screen px-3 py-4 sm:px-6 sm:py-6 lg:px-8 bg-seller-cream/40 text-seller-text font-sans transition-colors duration-200">
      <div className="max-w-[1680px] mx-auto space-y-6">

        {/* ==================================================================
         * 1. TOP HERO HEADER & ROLE BADGE
         * ================================================================== */}
        <header className="relative flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 sm:p-6 rounded-2xl bg-gradient-to-r from-seller-navy via-seller-navy-light to-seller-navy text-white shadow-seller-royal overflow-hidden border border-white/10 animate-seller-fade-in">
          {/* Ambient Royal Gold Orb */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-seller-gold/20 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-16 -bottom-16 h-48 w-48 rounded-full bg-seller-sapphire-400/15 blur-2xl"
          />

          <div className="relative z-10 flex flex-col gap-1.5 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider bg-seller-gold/20 text-seller-gold-light border border-seller-gold/40 shadow-sm">
                <i className="bi bi-shield-check text-xs" />
                {role === "super_admin"
                  ? "Super Admin Console"
                  : role === "moderator"
                  ? "Moderator Queue"
                  : "Admin Workspace"}
              </span>
              <span className="text-white/60 text-xs hidden sm:inline">•</span>
              <span className="text-white/75 text-xs font-medium">Marketplace Catalog</span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight flex items-center gap-3">
              <span className="flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-xl bg-seller-gold/25 text-seller-gold ring-1 ring-seller-gold/50 shadow-inner">
                <i className="bi bi-box-seam text-lg sm:text-xl" />
              </span>
              <span>{title}</span>
            </h1>
            <p className="text-xs sm:text-sm text-white/80 max-w-2xl font-normal leading-relaxed">
              {subtitle}
            </p>
          </div>

          {/* Top Quick Actions */}
          <div className="relative z-10 flex items-center gap-2.5 shrink-0 flex-wrap">
            {/* View Mode Toggle */}
            <div className="flex items-center bg-white/10 p-1 rounded-xl border border-white/15 backdrop-blur-sm">
              <button
                type="button"
                onClick={() => handleSetViewMode("table")}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-all duration-200 ${
                  viewMode === "table"
                    ? "bg-seller-gold text-seller-navy shadow-sm font-extrabold"
                    : "text-white/75 hover:text-white hover:bg-white/10"
                }`}
                title="Table View (Desktop optimal)"
              >
                <i className="bi bi-table text-sm" />
                <span className="hidden sm:inline">Table</span>
              </button>
              <button
                type="button"
                onClick={() => handleSetViewMode("grid")}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-all duration-200 ${
                  viewMode === "grid"
                    ? "bg-seller-gold text-seller-navy shadow-sm font-extrabold"
                    : "text-white/75 hover:text-white hover:bg-white/10"
                }`}
                title="Card Grid View (Touch optimal)"
              >
                <i className="bi bi-grid-fill text-sm" />
                <span className="hidden sm:inline">Grid</span>
              </button>
            </div>

            {/* Refresh Button */}
            <button
              type="button"
              onClick={() => loadProducts()}
              disabled={loading}
              className="flex items-center gap-2 px-3 py-2 text-xs font-bold rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 backdrop-blur-sm transition-all duration-200 active:scale-95 disabled:opacity-50"
              title="Refresh product list"
            >
              <i className={`bi bi-arrow-clockwise text-sm ${loading ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            {/* Export Dropdown / Button */}
            <div className="relative group">
              <button
                type="button"
                onClick={() => handleExport("csv")}
                className="flex items-center gap-2 px-3.5 py-2 text-xs font-extrabold rounded-xl bg-seller-gold text-seller-navy hover:bg-seller-gold-light transition-all duration-200 shadow-seller-button active:scale-95"
              >
                <i className="bi bi-download text-sm" />
                <span>Export CSV</span>
              </button>
            </div>
          </div>
        </header>

        {/* ==================================================================
         * 2. STATS KPI RIBBON
         * ================================================================== */}
        <section aria-label="Catalog Overview Stats" className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4 animate-seller-fade-up">
          {/* Total Products */}
          <button
            type="button"
            onClick={() => {
              setStatusFilter("all");
              setPage(1);
            }}
            className={`flex flex-col p-4 rounded-2xl border text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
              statusFilter === "all"
                ? "bg-white border-seller-navy ring-2 ring-seller-navy/20 shadow-sm"
                : "bg-white/80 border-seller-border hover:bg-white"
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-seller-navy">
              <span className="text-xs font-bold uppercase tracking-wider text-seller-muted">Total Products</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-seller-navy/10 text-seller-navy">
                <i className="bi bi-box-seam text-sm" />
              </span>
            </div>
            <div className="mt-2 text-2xl sm:text-3xl font-black text-seller-navy">
              {stats?.total ?? total}
            </div>
            <span className="mt-1 text-[11px] text-seller-muted">Full marketplace inventory</span>
          </button>

          {/* Pending Review */}
          <button
            type="button"
            onClick={() => {
              setStatusFilter("pending");
              setPage(1);
            }}
            className={`flex flex-col p-4 rounded-2xl border text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
              statusFilter === "pending"
                ? "bg-amber-50/80 border-amber-500 ring-2 ring-amber-500/25 shadow-sm"
                : "bg-white/80 border-seller-border hover:bg-amber-50/40"
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-amber-700">
              <span className="text-xs font-bold uppercase tracking-wider">Pending Review</span>
              <span className="relative flex h-8 w-8 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                <i className="bi bi-hourglass-split text-sm" />
                {(stats?.pending ?? 0) > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-3 w-3">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-3 w-3 bg-amber-500" />
                  </span>
                )}
              </span>
            </div>
            <div className="mt-2 text-2xl sm:text-3xl font-black text-amber-900">
              {stats?.pending ?? 0}
            </div>
            <span className="mt-1 text-[11px] text-amber-700/80 font-medium">Awaiting moderation action</span>
          </button>

          {/* Active Live */}
          <button
            type="button"
            onClick={() => {
              setStatusFilter("active");
              setPage(1);
            }}
            className={`flex flex-col p-4 rounded-2xl border text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
              statusFilter === "active"
                ? "bg-emerald-50/80 border-emerald-500 ring-2 ring-emerald-500/25 shadow-sm"
                : "bg-white/80 border-seller-border hover:bg-emerald-50/40"
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-emerald-700">
              <span className="text-xs font-bold uppercase tracking-wider">Active Live</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                <i className="bi bi-check-circle-fill text-sm" />
              </span>
            </div>
            <div className="mt-2 text-2xl sm:text-3xl font-black text-emerald-900">
              {stats?.active ?? 0}
            </div>
            <span className="mt-1 text-[11px] text-emerald-700/80 font-medium">Published & searchable</span>
          </button>

          {/* Rejected */}
          <button
            type="button"
            onClick={() => {
              setStatusFilter("rejected");
              setPage(1);
            }}
            className={`flex flex-col p-4 rounded-2xl border text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
              statusFilter === "rejected"
                ? "bg-rose-50/80 border-rose-500 ring-2 ring-rose-500/25 shadow-sm"
                : "bg-white/80 border-seller-border hover:bg-rose-50/40"
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-rose-700">
              <span className="text-xs font-bold uppercase tracking-wider">Rejected</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-100 text-rose-700">
                <i className="bi bi-x-circle-fill text-sm" />
              </span>
            </div>
            <div className="mt-2 text-2xl sm:text-3xl font-black text-rose-900">
              {stats?.rejected ?? 0}
            </div>
            <span className="mt-1 text-[11px] text-rose-700/80 font-medium">Flagged policy violations</span>
          </button>

          {/* Low Stock Alerts */}
          <button
            type="button"
            onClick={() => {
              setStatusFilter("low_stock");
              setPage(1);
            }}
            className={`col-span-2 sm:col-span-1 flex flex-col p-4 rounded-2xl border text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
              statusFilter === "low_stock"
                ? "bg-amber-50/90 border-amber-500 ring-2 ring-amber-500/25 shadow-sm"
                : "bg-white/80 border-seller-border hover:bg-amber-50/40"
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-amber-800">
              <span className="text-xs font-bold uppercase tracking-wider">Low Stock (≤5)</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                <i className="bi bi-exclamation-triangle-fill text-sm" />
              </span>
            </div>
            <div className="mt-2 text-2xl sm:text-3xl font-black text-amber-900">
              {stats?.low_stock ?? 0}
            </div>
            <span className="mt-1 text-[11px] text-amber-800/80 font-medium">Inventory needs replenishment</span>
          </button>
        </section>

        {/* ==================================================================
         * 3. SMART TOOLBAR: SEARCH & FILTERS
         * ================================================================== */}
        <section
          aria-label="Filter & Search Toolbar"
          className="p-4 sm:p-5 rounded-2xl bg-white border border-seller-border shadow-seller space-y-4"
        >
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
            {/* Search Input */}
            <div className="relative flex-1 min-w-[240px]">
              <i className="bi bi-search absolute left-3.5 top-1/2 -translate-y-1/2 text-seller-muted text-sm" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by product name, brand, SKU code..."
                className="w-full pl-10 pr-9 py-2.5 text-xs sm:text-sm font-medium rounded-xl border border-seller-border bg-seller-surface-soft text-seller-text placeholder-seller-muted/70 focus:outline-none focus:ring-2 focus:ring-seller-gold focus:border-seller-gold transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-seller-muted hover:text-seller-text p-1 text-xs"
                  title="Clear search"
                >
                  <i className="bi bi-x-lg" />
                </button>
              )}
            </div>

            {/* Category Dropdown */}
            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative min-w-[160px] sm:min-w-[190px]">
                <select
                  value={selectedCategory}
                  onChange={(e) => {
                    setSelectedCategory(e.target.value);
                    setPage(1);
                  }}
                  className="w-full appearance-none px-3.5 py-2.5 text-xs font-semibold rounded-xl border border-seller-border bg-seller-surface-soft text-seller-text pr-8 focus:outline-none focus:ring-2 focus:ring-seller-gold"
                >
                  <option value="all">All Categories</option>
                  {categoriesList.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
                <i className="bi bi-chevron-down absolute right-3 top-1/2 -translate-y-1/2 text-seller-muted pointer-events-none text-xs" />
              </div>

              {/* Sort Dropdown */}
              <div className="relative min-w-[160px] sm:min-w-[180px]">
                <select
                  value={sortOption}
                  onChange={(e) => {
                    setSortOption(e.target.value);
                    setPage(1);
                  }}
                  className="w-full appearance-none px-3.5 py-2.5 text-xs font-semibold rounded-xl border border-seller-border bg-seller-surface-soft text-seller-text pr-8 focus:outline-none focus:ring-2 focus:ring-seller-gold"
                >
                  {SORT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <i className="bi bi-arrow-down-up absolute right-3 top-1/2 -translate-y-1/2 text-seller-muted pointer-events-none text-xs" />
              </div>

              {/* Limit selector */}
              <div className="relative">
                <select
                  value={limit}
                  onChange={(e) => {
                    setLimit(Number(e.target.value));
                    setPage(1);
                  }}
                  className="appearance-none px-3 py-2.5 text-xs font-bold rounded-xl border border-seller-border bg-seller-surface-soft text-seller-text pr-7 focus:outline-none focus:ring-2 focus:ring-seller-gold"
                  title="Items per page"
                >
                  {LIMIT_OPTIONS.map((lim) => (
                    <option key={lim} value={lim}>
                      {lim} / page
                    </option>
                  ))}
                </select>
                <i className="bi bi-chevron-down absolute right-2.5 top-1/2 -translate-y-1/2 text-seller-muted pointer-events-none text-[10px]" />
              </div>
            </div>
          </div>

          {/* Status Filter Tabs (Horizontal scroll on mobile) */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 pt-1 no-scrollbar border-t border-seller-border/60">
            {STATUS_FILTERS.map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setStatusFilter(tab.id);
                    setPage(1);
                  }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 transition-all duration-200 ${
                    active
                      ? "bg-seller-navy text-seller-gold ring-1 ring-seller-gold/50 shadow-sm"
                      : "bg-seller-surface-soft text-seller-muted hover:text-seller-text hover:bg-seller-surface-muted"
                  }`}
                >
                  <i className={`bi ${tab.icon} text-xs`} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* ==================================================================
         * 4. FLOATING BULK ACTIONS BAR (When items are selected)
         * ================================================================== */}
        {selectedIds.size > 0 && (
          <aside
            aria-label="Bulk actions toolbar"
            className="sticky top-4 z-30 flex items-center justify-between gap-3 p-3.5 sm:p-4 rounded-2xl bg-seller-navy-deep text-white border border-seller-gold/40 shadow-seller-royal animate-seller-fade-up"
          >
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-seller-gold text-seller-navy text-xs font-black">
                {selectedIds.size}
              </span>
              <span className="text-xs sm:text-sm font-bold text-white/90">
                products selected
              </span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={handleBulkApprove}
                disabled={actionLoading}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm transition-all active:scale-95 disabled:opacity-50"
              >
                <i className="bi bi-check-lg" />
                <span>Bulk Approve</span>
              </button>

              <button
                type="button"
                onClick={() => setRejectingProduct("bulk")}
                disabled={actionLoading}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold rounded-xl bg-rose-600 hover:bg-rose-500 text-white shadow-sm transition-all active:scale-95 disabled:opacity-50"
              >
                <i className="bi bi-x-lg" />
                <span>Bulk Reject</span>
              </button>

              {canDelete && (
                <button
                  type="button"
                  onClick={() => setDeletingProduct("bulk")}
                  disabled={actionLoading}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold rounded-xl bg-red-700 hover:bg-red-600 text-white shadow-sm transition-all active:scale-95 disabled:opacity-50"
                >
                  <i className="bi bi-trash3" />
                  <span>Bulk Delete</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="px-2.5 py-1.5 text-xs font-semibold text-white/70 hover:text-white"
              >
                Clear
              </button>
            </div>
          </aside>
        )}

        {/* ==================================================================
         * 5. CONTENT: DATA TABLE OR CARD GRID
         * ================================================================== */}
        {loading ? (
          /* Shimmer Skeleton */
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 animate-pulse">
            {[...Array(8)].map((_, i) => (
              <div
                key={i}
                className="h-64 rounded-2xl bg-white border border-seller-border p-4 flex flex-col justify-between"
              >
                <div className="h-32 rounded-xl bg-slate-200" />
                <div className="space-y-2 mt-3">
                  <div className="h-4 bg-slate-200 rounded w-3/4" />
                  <div className="h-3 bg-slate-100 rounded w-1/2" />
                </div>
                <div className="h-8 bg-slate-100 rounded mt-2" />
              </div>
            ))}
          </div>
        ) : error ? (
          /* Error State */
          <div className="flex flex-col items-center justify-center p-12 text-center rounded-2xl bg-white border border-rose-200 shadow-seller">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 text-2xl mb-3">
              <i className="bi bi-exclamation-octagon" />
            </span>
            <h2 className="text-lg font-bold text-seller-navy">Failed to Load Products</h2>
            <p className="text-xs text-seller-muted mt-1 max-w-md">{error}</p>
            <button
              type="button"
              onClick={() => loadProducts()}
              className="mt-4 px-4 py-2 text-xs font-bold rounded-xl bg-seller-navy text-white hover:bg-seller-navy-light"
            >
              Retry
            </button>
          </div>
        ) : products.length === 0 ? (
          /* Empty State */
          <div className="flex flex-col items-center justify-center p-12 sm:p-16 text-center rounded-2xl bg-white border border-seller-border shadow-seller">
            <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-seller-gold/15 text-seller-gold-deep text-3xl mb-3 animate-seller-float">
              <i className="bi bi-inbox" />
            </span>
            <h2 className="text-lg font-extrabold text-seller-navy">No Products Found</h2>
            <p className="text-xs sm:text-sm text-seller-muted mt-1 max-w-sm">
              We couldn&apos;t find any products matching your current filters or search terms.
            </p>
            <button
              type="button"
              onClick={() => {
                setStatusFilter("all");
                setSearchQuery("");
                setSelectedCategory("all");
                setPage(1);
              }}
              className="mt-4 px-4 py-2 text-xs font-bold rounded-xl bg-seller-gold text-seller-navy hover:bg-seller-gold-light transition-all shadow-sm"
            >
              Reset Filters
            </button>
          </div>
        ) : viewMode === "table" ? (
          /* ================================================================
           * TABLE VIEW (Desktop / Tablet optimized)
           * ================================================================ */
          <div className="overflow-hidden rounded-2xl bg-white border border-seller-border shadow-seller">
            <div className="overflow-x-auto min-w-full">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-seller-border bg-seller-surface-soft/80 text-[11px] font-bold text-seller-text-secondary uppercase tracking-wider select-none">
                    <th scope="col" className="p-3.5 pl-4 w-10 text-center">
                      <input
                        type="checkbox"
                        checked={selectedIds.size === products.length && products.length > 0}
                        onChange={toggleSelectAll}
                        className="rounded border-seller-border text-seller-navy focus:ring-seller-gold h-4 w-4 cursor-pointer"
                        title="Select All"
                      />
                    </th>
                    <th scope="col" className="p-3.5 min-w-[280px]">Product</th>
                    <th scope="col" className="p-3.5 min-w-[140px]">Category</th>
                    <th scope="col" className="p-3.5 min-w-[140px]">Seller</th>
                    <th scope="col" className="p-3.5 min-w-[120px]">Price</th>
                    <th scope="col" className="p-3.5 min-w-[110px]">Stock</th>
                    <th scope="col" className="p-3.5 min-w-[110px]">Status</th>
                    <th scope="col" className="p-3.5 text-center min-w-[80px]">Featured</th>
                    <th scope="col" className="p-3.5 pr-4 text-right min-w-[150px]">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-seller-border/60">
                  {products.map((item) => {
                    const isSelected = selectedIds.has(item.id);
                    const stock = item.stock ?? item.stock_quantity ?? 0;
                    const isLowStock = stock <= 5 && stock > 0;
                    const isOutOfStock = stock <= 0;
                    const status = (item.status || "DRAFT").toUpperCase();

                    return (
                      <tr
                        key={item.id}
                        className={`transition-colors duration-150 hover:bg-seller-surface-soft/80 ${
                          isSelected ? "bg-seller-gold-50/50" : ""
                        }`}
                      >
                        {/* Checkbox */}
                        <td className="p-3.5 pl-4 text-center">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectOne(item.id)}
                            className="rounded border-seller-border text-seller-navy focus:ring-seller-gold h-4 w-4 cursor-pointer"
                          />
                        </td>

                        {/* Product Info */}
                        <td className="p-3.5">
                          <div className="flex items-center gap-3">
                            <div className="relative h-12 w-12 shrink-0 rounded-xl overflow-hidden bg-seller-pearl border border-seller-border group">
                              <img
                                src={item.thumbnail || PLACEHOLDER_IMAGE}
                                alt={item.title || item.name}
                                onError={(e) => {
                                  e.currentTarget.src = PLACEHOLDER_IMAGE;
                                }}
                                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-110"
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div
                                onClick={() => setQuickViewProduct(item)}
                                className="font-bold text-seller-navy hover:text-seller-gold-deep cursor-pointer truncate max-w-[240px] text-xs sm:text-sm"
                                title={item.title || item.name}
                              >
                                {item.title || item.name}
                              </div>
                              <div className="flex items-center gap-2 mt-0.5 text-[11px] text-seller-muted">
                                {item.brand && (
                                  <span className="font-semibold text-seller-text-secondary">
                                    {item.brand}
                                  </span>
                                )}
                                {item.sku && (
                                  <span className="font-mono text-[10px] bg-slate-100 px-1.5 py-0.2 rounded text-slate-600">
                                    {item.sku}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Category */}
                        <td className="p-3.5">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-seller-navy-soft text-seller-navy">
                            {item.category_name || "General"}
                          </span>
                        </td>

                        {/* Seller */}
                        <td className="p-3.5 text-seller-muted">
                          <div className="flex items-center gap-1.5 truncate max-w-[140px]">
                            <i className="bi bi-shop text-xs text-seller-gold-deep" />
                            <span className="font-semibold text-seller-text truncate">
                              {item.seller_name || `Seller #${item.seller_id || "—"}`}
                            </span>
                          </div>
                        </td>

                        {/* Price */}
                        <td className="p-3.5">
                          <div className="font-extrabold text-seller-navy text-xs sm:text-sm">
                            {formatCurrency(item.price)}
                          </div>
                          {item.old_price && item.old_price > item.price && (
                            <div className="text-[10px] text-seller-muted line-through">
                              {formatCurrency(item.old_price)}
                            </div>
                          )}
                        </td>

                        {/* Stock */}
                        <td className="p-3.5">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${
                              isOutOfStock
                                ? "bg-rose-100 text-rose-800"
                                : isLowStock
                                ? "bg-amber-100 text-amber-800"
                                : "bg-emerald-100 text-emerald-800"
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                isOutOfStock
                                  ? "bg-rose-500"
                                  : isLowStock
                                  ? "bg-amber-500 animate-pulse"
                                  : "bg-emerald-500"
                              }`}
                            />
                            {isOutOfStock ? "Out of Stock" : `${stock} in stock`}
                          </span>
                        </td>

                        {/* Status */}
                        <td className="p-3.5">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold tracking-wide ${
                              status === "ACTIVE"
                                ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-500/30"
                                : status === "PENDING"
                                ? "bg-amber-50 text-amber-700 ring-1 ring-amber-500/30"
                                : status === "REJECTED"
                                ? "bg-rose-50 text-rose-700 ring-1 ring-rose-500/30"
                                : "bg-slate-100 text-slate-700 ring-1 ring-slate-400/30"
                            }`}
                          >
                            {status === "ACTIVE" && (
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            )}
                            {status === "PENDING" && <i className="bi bi-clock text-[10px]" />}
                            {status === "REJECTED" && <i className="bi bi-x-circle text-[10px]" />}
                            <span>{status}</span>
                          </span>
                        </td>

                        {/* Featured */}
                        <td className="p-3.5 text-center">
                          <button
                            type="button"
                            onClick={() => handleToggleFeature(item)}
                            className={`p-1.5 rounded-lg transition-transform active:scale-90 ${
                              item.featured
                                ? "text-amber-500 hover:text-amber-600 bg-amber-50"
                                : "text-slate-300 hover:text-slate-400 hover:bg-slate-50"
                            }`}
                            title={item.featured ? "Unfeature product" : "Feature product"}
                          >
                            <i
                              className={`text-base ${
                                item.featured ? "bi bi-star-fill animate-seller-pop-in" : "bi bi-star"
                              }`}
                            />
                          </button>
                        </td>

                        {/* Actions */}
                        <td className="p-3.5 pr-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {/* Quick View */}
                            <button
                              type="button"
                              onClick={() => setQuickViewProduct(item)}
                              className="p-1.5 rounded-lg text-seller-muted hover:text-seller-navy hover:bg-seller-surface-muted transition-colors"
                              title="Quick View Details"
                            >
                              <i className="bi bi-eye text-sm" />
                            </button>

                            {/* Quick Approve */}
                            {status !== "ACTIVE" && (
                              <button
                                type="button"
                                onClick={() => handleApprove(item)}
                                disabled={actionLoading}
                                className="p-1.5 rounded-lg text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 transition-colors"
                                title="Approve Product"
                              >
                                <i className="bi bi-check-circle text-sm" />
                              </button>
                            )}

                            {/* Quick Reject */}
                            {status !== "REJECTED" && (
                              <button
                                type="button"
                                onClick={() => {
                                  setRejectingProduct(item);
                                  setRejectReason("");
                                }}
                                disabled={actionLoading}
                                className="p-1.5 rounded-lg text-rose-600 hover:text-rose-700 hover:bg-rose-50 transition-colors"
                                title="Reject Product"
                              >
                                <i className="bi bi-x-circle text-sm" />
                              </button>
                            )}

                            {/* Delete (SuperAdmin only) */}
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => setDeletingProduct(item)}
                                disabled={actionLoading}
                                className="p-1.5 rounded-lg text-red-600 hover:text-red-700 hover:bg-red-50 transition-colors"
                                title="Delete Permanently"
                              >
                                <i className="bi bi-trash3 text-sm" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          /* ================================================================
           * CARD GRID VIEW (Mobile & Touch optimal)
           * ================================================================ */
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-6 animate-seller-fade-in">
            {products.map((item) => {
              const isSelected = selectedIds.has(item.id);
              const stock = item.stock ?? item.stock_quantity ?? 0;
              const isLowStock = stock <= 5 && stock > 0;
              const isOutOfStock = stock <= 0;
              const status = (item.status || "DRAFT").toUpperCase();

              return (
                <div
                  key={item.id}
                  className={`group relative flex flex-col rounded-2xl bg-white border overflow-hidden transition-all duration-300 hover:-translate-y-1 hover:shadow-lg ${
                    isSelected ? "border-seller-gold ring-2 ring-seller-gold/30 shadow-md" : "border-seller-border shadow-seller"
                  }`}
                >
                  {/* Card Thumbnail Area */}
                  <div className="relative aspect-square w-full bg-seller-pearl overflow-hidden">
                    <img
                      src={item.thumbnail || PLACEHOLDER_IMAGE}
                      alt={item.title || item.name}
                      onError={(e) => {
                        e.currentTarget.src = PLACEHOLDER_IMAGE;
                      }}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />

                    {/* Top Status & Selection Overlays */}
                    <div className="absolute top-3 left-3 right-3 flex items-center justify-between pointer-events-none">
                      <span
                        className={`pointer-events-auto inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider shadow-sm backdrop-blur-md ${
                          status === "ACTIVE"
                            ? "bg-emerald-600/90 text-white"
                            : status === "PENDING"
                            ? "bg-amber-500/90 text-white"
                            : status === "REJECTED"
                            ? "bg-rose-600/90 text-white"
                            : "bg-slate-700/90 text-white"
                        }`}
                      >
                        {status}
                      </span>

                      <div className="pointer-events-auto flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleToggleFeature(item)}
                          className={`flex h-8 w-8 items-center justify-center rounded-full backdrop-blur-md transition-transform active:scale-90 shadow-sm ${
                            item.featured
                              ? "bg-amber-400 text-seller-navy shadow-amber-300/50"
                              : "bg-black/30 text-white hover:bg-black/50"
                          }`}
                          title="Toggle Featured"
                        >
                          <i className={`text-xs ${item.featured ? "bi bi-star-fill" : "bi bi-star"}`} />
                        </button>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectOne(item.id)}
                          className="h-5 w-5 rounded border-white/50 text-seller-navy focus:ring-seller-gold cursor-pointer"
                        />
                      </div>
                    </div>

                    {/* Low Stock Warning Pill */}
                    {isLowStock && (
                      <span className="absolute bottom-2.5 left-2.5 px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-amber-500 text-white shadow-sm">
                        Low Stock: {stock} left
                      </span>
                    )}
                    {isOutOfStock && (
                      <span className="absolute bottom-2.5 left-2.5 px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-rose-600 text-white shadow-sm">
                        Sold Out
                      </span>
                    )}
                  </div>

                  {/* Card Content Area */}
                  <div className="flex flex-col flex-1 p-4 justify-between space-y-3">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] text-seller-muted gap-2">
                        <span className="truncate font-semibold text-seller-gold-deep">
                          {item.category_name || "General"}
                        </span>
                        {item.sku && <span className="font-mono text-[10px]">{item.sku}</span>}
                      </div>

                      <h3
                        onClick={() => setQuickViewProduct(item)}
                        className="font-bold text-sm text-seller-navy line-clamp-2 cursor-pointer hover:text-seller-gold-deep"
                        title={item.title || item.name}
                      >
                        {item.title || item.name}
                      </h3>

                      <div className="flex items-baseline gap-2 pt-1">
                        <span className="text-base font-extrabold text-seller-navy">
                          {formatCurrency(item.price)}
                        </span>
                        {item.old_price && item.old_price > item.price && (
                          <span className="text-xs text-seller-muted line-through">
                            {formatCurrency(item.old_price)}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Card Actions Footer */}
                    <div className="pt-3 border-t border-seller-border flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setQuickViewProduct(item)}
                        className="flex-1 py-1.5 text-xs font-bold rounded-xl bg-seller-surface-soft hover:bg-seller-surface-muted text-seller-navy border border-seller-border transition-colors text-center"
                      >
                        Details
                      </button>

                      {status !== "ACTIVE" && (
                        <button
                          type="button"
                          onClick={() => handleApprove(item)}
                          disabled={actionLoading}
                          className="px-2.5 py-1.5 text-xs font-bold rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 transition-colors"
                          title="Approve"
                        >
                          <i className="bi bi-check-lg" />
                        </button>
                      )}

                      {status !== "REJECTED" && (
                        <button
                          type="button"
                          onClick={() => {
                            setRejectingProduct(item);
                            setRejectReason("");
                          }}
                          disabled={actionLoading}
                          className="px-2.5 py-1.5 text-xs font-bold rounded-xl bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 transition-colors"
                          title="Reject"
                        >
                          <i className="bi bi-x-lg" />
                        </button>
                      )}

                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => setDeletingProduct(item)}
                          disabled={actionLoading}
                          className="px-2.5 py-1.5 text-xs font-bold rounded-xl bg-red-50 text-red-700 hover:bg-red-100 border border-red-200 transition-colors"
                          title="Delete"
                        >
                          <i className="bi bi-trash3" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ==================================================================
         * 6. RESPONSIVE PAGINATION
         * ================================================================== */}
        {!loading && total > 0 && (
          <nav
            aria-label="Product list pagination"
            className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 rounded-2xl bg-white border border-seller-border shadow-seller"
          >
            <div className="text-xs text-seller-muted">
              Showing{" "}
              <span className="font-bold text-seller-navy">
                {Math.min(total, (page - 1) * limit + 1)}
              </span>{" "}
              to{" "}
              <span className="font-bold text-seller-navy">
                {Math.min(total, page * limit)}
              </span>{" "}
              of <span className="font-bold text-seller-navy">{total}</span> items
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="px-3 py-1.5 text-xs font-bold rounded-xl border border-seller-border bg-seller-surface-soft hover:bg-seller-surface-muted text-seller-navy disabled:opacity-40 transition-colors"
              >
                Previous
              </button>

              <div className="flex items-center gap-1">
                {[...Array(Math.min(5, totalPages))].map((_, i) => {
                  let pNum = i + 1;
                  if (totalPages > 5 && page > 3) {
                    pNum = Math.min(totalPages - 4, page - 2) + i;
                  }
                  return (
                    <button
                      key={pNum}
                      type="button"
                      onClick={() => setPage(pNum)}
                      className={`h-8 w-8 text-xs font-bold rounded-xl transition-all ${
                        page === pNum
                          ? "bg-seller-navy text-seller-gold ring-1 ring-seller-gold"
                          : "border border-seller-border bg-seller-surface-soft hover:bg-seller-surface-muted text-seller-navy"
                      }`}
                    >
                      {pNum}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="px-3 py-1.5 text-xs font-bold rounded-xl border border-seller-border bg-seller-surface-soft hover:bg-seller-surface-muted text-seller-navy disabled:opacity-40 transition-colors"
              >
                Next
              </button>
            </div>
          </nav>
        )}

      </div>

      {/* ====================================================================
       * MODAL 1: QUICK VIEW DETAILS DRAWER / MODAL
       * ==================================================================== */}
      {quickViewProduct && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-seller-navy-deep/60 backdrop-blur-md animate-seller-fade-in"
        >
          <div
            className="relative flex flex-col w-full max-w-3xl max-h-[90vh] bg-white rounded-3xl shadow-2xl border border-seller-border overflow-hidden animate-seller-modal-in"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between p-5 border-b border-seller-border bg-seller-surface-soft/60">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-seller-navy text-seller-gold">
                  <i className="bi bi-box-seam" />
                </span>
                <div>
                  <h3 className="text-base font-extrabold text-seller-navy truncate max-w-md">
                    {quickViewProduct.title || quickViewProduct.name}
                  </h3>
                  <span className="text-[11px] text-seller-muted font-mono">
                    ID: {quickViewProduct.id}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQuickViewProduct(null)}
                className="h-8 w-8 rounded-full flex items-center justify-center text-seller-muted hover:text-seller-navy hover:bg-seller-surface-muted"
              >
                <i className="bi bi-x-lg text-sm" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="overflow-y-auto p-5 sm:p-6 space-y-6">
              {/* Image & Price Banner */}
              <div className="flex flex-col sm:flex-row gap-5 items-center bg-seller-pearl p-4 rounded-2xl border border-seller-border">
                <div className="h-32 w-32 shrink-0 rounded-xl overflow-hidden border border-seller-border bg-white">
                  <img
                    src={quickViewProduct.thumbnail || PLACEHOLDER_IMAGE}
                    alt={quickViewProduct.title || quickViewProduct.name}
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="flex-1 space-y-2 text-center sm:text-left">
                  <div className="flex items-center gap-2 flex-wrap justify-center sm:justify-start">
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-seller-navy text-seller-gold">
                      {quickViewProduct.status || "DRAFT"}
                    </span>
                    {quickViewProduct.featured && (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-amber-400 text-seller-navy">
                        Featured
                      </span>
                    )}
                    <span className="text-xs text-seller-muted">
                      Category: {quickViewProduct.category_name || "General"}
                    </span>
                  </div>
                  <div className="text-2xl font-black text-seller-navy">
                    {formatCurrency(quickViewProduct.price)}
                    {quickViewProduct.old_price && (
                      <span className="text-sm font-normal text-seller-muted line-through ml-2">
                        {formatCurrency(quickViewProduct.old_price)}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-seller-muted">
                    Seller: <strong className="text-seller-navy">{quickViewProduct.seller_name || quickViewProduct.seller_id}</strong>
                  </div>
                </div>
              </div>

              {/* Key Specs Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-xl bg-seller-surface-soft border border-seller-border">
                  <div className="text-[10px] text-seller-muted uppercase font-bold">Stock Quantity</div>
                  <div className="text-base font-extrabold text-seller-navy mt-1">
                    {quickViewProduct.stock ?? quickViewProduct.stock_quantity ?? 0}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-seller-surface-soft border border-seller-border">
                  <div className="text-[10px] text-seller-muted uppercase font-bold">SKU Code</div>
                  <div className="text-sm font-mono font-bold text-seller-navy mt-1 truncate">
                    {quickViewProduct.sku || "—"}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-seller-surface-soft border border-seller-border">
                  <div className="text-[10px] text-seller-muted uppercase font-bold">Brand</div>
                  <div className="text-sm font-bold text-seller-navy mt-1 truncate">
                    {quickViewProduct.brand || "—"}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-seller-surface-soft border border-seller-border">
                  <div className="text-[10px] text-seller-muted uppercase font-bold">Product Type</div>
                  <div className="text-sm font-bold text-seller-navy mt-1 truncate">
                    {quickViewProduct.product_type || "General"}
                  </div>
                </div>
              </div>

              {/* Description */}
              {quickViewProduct.description && (
                <div className="space-y-1">
                  <h4 className="text-xs font-bold text-seller-navy uppercase">Description</h4>
                  <p className="text-xs text-seller-muted leading-relaxed bg-seller-surface-soft p-3 rounded-xl border border-seller-border">
                    {quickViewProduct.description}
                  </p>
                </div>
              )}

              {/* Moderation & Audit History */}
              <div className="space-y-2 pt-2 border-t border-seller-border">
                <h4 className="text-xs font-bold text-seller-navy uppercase tracking-wider">
                  Audit & Moderation Information
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 rounded-xl bg-seller-surface-soft border border-seller-border">
                    <span className="text-seller-muted">Approved At: </span>
                    <strong className="text-seller-navy">{formatDate(quickViewProduct.approved_at)}</strong>
                  </div>
                  <div className="p-2.5 rounded-xl bg-seller-surface-soft border border-seller-border">
                    <span className="text-seller-muted">Rejected At: </span>
                    <strong className="text-rose-700">{formatDate(quickViewProduct.rejected_at)}</strong>
                  </div>
                  {quickViewProduct.rejection_reason && (
                    <div className="col-span-1 sm:col-span-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800">
                      <span className="font-bold">Rejection Reason: </span>
                      {quickViewProduct.rejection_reason}
                    </div>
                  )}
                  <div className="p-2.5 rounded-xl bg-seller-surface-soft border border-seller-border">
                    <span className="text-seller-muted">Created: </span>
                    <strong className="text-seller-navy">{formatDate(quickViewProduct.created_at)}</strong>
                  </div>
                  <div className="p-2.5 rounded-xl bg-seller-surface-soft border border-seller-border">
                    <span className="text-seller-muted">Last Updated: </span>
                    <strong className="text-seller-navy">{formatDate(quickViewProduct.updated_at)}</strong>
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Actions Footer */}
            <div className="p-4 sm:p-5 border-t border-seller-border bg-seller-surface-soft flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setQuickViewProduct(null)}
                className="px-4 py-2 text-xs font-bold rounded-xl border border-seller-border bg-white text-seller-navy hover:bg-seller-surface-muted"
              >
                Close
              </button>

              <div className="flex items-center gap-2">
                {quickViewProduct.status !== "ACTIVE" && (
                  <button
                    type="button"
                    onClick={() => handleApprove(quickViewProduct)}
                    disabled={actionLoading}
                    className="px-4 py-2 text-xs font-extrabold rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm transition-all"
                  >
                    Approve Product
                  </button>
                )}

                {quickViewProduct.status !== "REJECTED" && (
                  <button
                    type="button"
                    onClick={() => {
                      setRejectingProduct(quickViewProduct);
                      setRejectReason("");
                    }}
                    disabled={actionLoading}
                    className="px-4 py-2 text-xs font-extrabold rounded-xl bg-rose-600 hover:bg-rose-500 text-white shadow-sm transition-all"
                  >
                    Reject Product
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
       * MODAL 2: THOUGHTFUL REJECT MODAL WITH CANNED REASONS
       * ==================================================================== */}
      {rejectingProduct && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-seller-navy-deep/60 backdrop-blur-md animate-seller-fade-in"
        >
          <div className="relative flex flex-col w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-rose-200 overflow-hidden animate-seller-modal-in">
            <div className="p-5 border-b border-rose-100 bg-rose-50/50 flex items-center justify-between">
              <div className="flex items-center gap-2.5 text-rose-700">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-100 text-rose-700 text-lg">
                  <i className="bi bi-x-circle-fill" />
                </span>
                <div>
                  <h3 className="text-base font-extrabold text-rose-900">
                    Reject Product {rejectingProduct === "bulk" ? `(${selectedIds.size} items)` : ""}
                  </h3>
                  <p className="text-[11px] text-rose-600 font-medium">
                    Provide a clear explanation for the seller.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRejectingProduct(null)}
                className="h-8 w-8 rounded-full flex items-center justify-center text-rose-400 hover:text-rose-700"
              >
                <i className="bi bi-x-lg text-sm" />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-4">
              {/* Quick Canned Reason Chips */}
              <div>
                <label className="text-xs font-bold text-seller-navy block mb-2">
                  Quick Canned Reasons (Click to insert):
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {CANNED_REASONS.map((reason, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setRejectReason(reason)}
                      className="px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-slate-200 bg-slate-50 hover:bg-rose-50 hover:border-rose-300 text-slate-700 hover:text-rose-800 transition-colors text-left"
                    >
                      + {reason}
                    </button>
                  ))}
                </div>
              </div>

              {/* Custom Reason Textarea */}
              <div>
                <div className="flex items-center justify-between text-xs font-bold text-seller-navy mb-1.5">
                  <span>Rejection Note:</span>
                  <span className={`text-[10px] ${rejectReason.length > 500 ? "text-rose-600" : "text-seller-muted"}`}>
                    {rejectReason.length} / 500 characters
                  </span>
                </div>
                <textarea
                  rows={4}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  maxLength={500}
                  placeholder="Detail the exact issues or policy violation requiring correction before re-approval..."
                  className="w-full p-3 text-xs sm:text-sm rounded-xl border border-slate-200 bg-slate-50/50 text-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-500 focus:border-rose-500"
                />
              </div>
            </div>

            <div className="p-4 sm:p-5 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setRejectingProduct(null)}
                disabled={actionLoading}
                className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmReject}
                disabled={actionLoading}
                className="flex items-center gap-1.5 px-4 py-2 text-xs font-extrabold rounded-xl bg-rose-600 hover:bg-rose-500 text-white shadow-sm transition-all disabled:opacity-50"
              >
                {actionLoading && <i className="bi bi-arrow-clockwise animate-spin" />}
                <span>Confirm Rejection</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
       * MODAL 3: PERMANENT DELETE MODAL (SuperAdmin only)
       * ==================================================================== */}
      {deletingProduct && canDelete && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-seller-navy-deep/60 backdrop-blur-md animate-seller-fade-in"
        >
          <div className="relative flex flex-col w-full max-w-md bg-white rounded-3xl shadow-2xl border border-red-200 overflow-hidden animate-seller-modal-in">
            <div className="p-5 border-b border-red-100 bg-red-50/50 flex items-center gap-3 text-red-700">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-700 text-xl">
                <i className="bi bi-trash3-fill" />
              </span>
              <div>
                <h3 className="text-base font-extrabold text-red-900">Permanent Delete</h3>
                <p className="text-xs text-red-600">This action cannot be undone.</p>
              </div>
            </div>

            <div className="p-5 text-xs sm:text-sm text-seller-muted space-y-2">
              <p>
                Are you sure you want to permanently delete{" "}
                <strong className="text-seller-navy">
                  {deletingProduct === "bulk"
                    ? `${selectedIds.size} selected products`
                    : `"${deletingProduct.title || deletingProduct.name}"`}
                </strong>
                ?
              </p>
              <p className="text-[11px] text-red-600 bg-red-50 p-2.5 rounded-xl border border-red-200">
                All related records including images, inventory units, and variants will be wiped from database.
              </p>
            </div>

            <div className="p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeletingProduct(null)}
                disabled={actionLoading}
                className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={actionLoading}
                className="flex items-center gap-1.5 px-4 py-2 text-xs font-extrabold rounded-xl bg-red-600 hover:bg-red-500 text-white shadow-sm transition-all disabled:opacity-50"
              >
                {actionLoading && <i className="bi bi-arrow-clockwise animate-spin" />}
                <span>Delete Permanently</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
       * FLOATING TOAST NOTIFICATIONS
       * ==================================================================== */}
      <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-3 p-3.5 rounded-2xl shadow-xl border backdrop-blur-md animate-toast-in transition-all ${
              toast.type === "success"
                ? "bg-emerald-950/90 text-white border-emerald-500/40"
                : toast.type === "error"
                ? "bg-rose-950/90 text-white border-rose-500/40"
                : "bg-seller-navy-deep/95 text-white border-seller-gold/40"
            }`}
          >
            <span
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs ${
                toast.type === "success"
                  ? "bg-emerald-500 text-white"
                  : toast.type === "error"
                  ? "bg-rose-500 text-white"
                  : "bg-seller-gold text-seller-navy"
              }`}
            >
              <i
                className={`bi ${
                  toast.type === "success"
                    ? "bi-check-lg"
                    : toast.type === "error"
                    ? "bi-x-lg"
                    : "bi-info-circle-fill"
                }`}
              />
            </span>
            <div className="flex-1 min-w-0">
              <div className="text-xs font-extrabold">{toast.title}</div>
              <div className="text-[11px] text-white/80 mt-0.5 leading-snug">
                {toast.message}
              </div>
            </div>
            <button
              type="button"
              onClick={() => removeToast(toast.id)}
              className="text-white/60 hover:text-white p-1 text-xs"
            >
              <i className="bi bi-x" />
            </button>
          </div>
        ))}
      </div>

    </div>
  );
}
