"use strict";

/* =========================================================
   SJR CROWNIA
   MODERATOR SELLERS PAGE

   FILE:
   src/pages/moderator/ModeratorSellersPage.jsx

   DATA FLOW
   ---------------------------------------------------------
   • The ACTIVE TAB + SEARCH + PAGE + PAGE SIZE drive the
     API query.
   • Tab COUNTS are fetched in parallel (limit=1) and stored
     in local state so the main list fetch never overwrites
     them with a 0.
   • Search is debounced 300ms.
   • Counts are fetched only AFTER the main list has finished
     loading, to avoid ConditionError aborts from the slice's
     thunk `condition`.
========================================================= */

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { useDispatch, useSelector, useStore } from "react-redux";
import { useNavigate } from "react-router-dom";

import {
  fetchModeratorSellers,
  approveModeratorSeller,
  rejectModeratorSeller,
  suspendModeratorSeller,
  reactivateModeratorSeller,
  clearModeratorSellerListError,
  clearModeratorSellerMutationFeedback,
  selectModeratorSellerList,
  selectModeratorSellerListLoading,
  selectModeratorSellerListError,
  selectModeratorSellerPagination,
  selectModeratorSellerMutationLoading,
  selectModeratorSellerLastMutationError,
  selectModeratorSellerLastMutationSuccess,
} from "../../../redux/moderator/slices/moderatorSellerSlice";

/* =========================================================
   CONSTANTS
========================================================= */

const DEFAULT_PAGE_SIZE = 12;
const PAGE_SIZE_OPTIONS = Object.freeze([12, 24, 48, 96]);
const REASON_MAX = 500;
const REASON_MIN_SUSPEND = 10;
const SEARCH_DEBOUNCE_MS = 300;

const VIEW_STORAGE_KEY = "sjr_moderator_sellers_view";
const PAGE_SIZE_STORAGE_KEY = "sjr_moderator_sellers_page_size";

const STATUS_TABS = Object.freeze([
  { key: "all",       label: "All",       icon: "◆", apiStatus: undefined },
  { key: "pending",   label: "Pending",   icon: "◷", apiStatus: "pending" },
  { key: "approved",  label: "Approved",  icon: "✓", apiStatus: "approved" },
  { key: "rejected",  label: "Rejected",  icon: "✕", apiStatus: "rejected" },
  { key: "suspended", label: "Suspended", icon: "⏸", apiStatus: "suspended" },
]);

const COUNT_STATUSES = Object.freeze(["pending", "approved", "rejected", "suspended"]);

const STATUS_META = Object.freeze({
  pending:   { label: "Pending",   tone: "warning",  dot: "bg-seller-warning-500"  },
  approved:  { label: "Approved",  tone: "success",  dot: "bg-seller-emerald-500"  },
  rejected:  { label: "Rejected",  tone: "danger",   dot: "bg-seller-danger-500"   },
  suspended: { label: "Suspended", tone: "burgundy", dot: "bg-seller-burgundy-500" },
  inactive:  { label: "Inactive",  tone: "neutral",  dot: "bg-seller-gray-400"     },
});

const STATUS_ACCENT_BAR = Object.freeze({
  pending:   "from-seller-warning-600 via-seller-warning-500 to-seller-warning-300",
  approved:  "from-seller-emerald-700 via-seller-emerald-500 to-seller-emerald-300",
  rejected:  "from-seller-danger-600 via-seller-danger-500 to-seller-danger-300",
  suspended: "from-seller-burgundy-700 via-seller-burgundy-500 to-seller-burgundy-300",
  inactive:  "from-seller-gray-400 via-seller-gray-300 to-seller-gray-200",
});

const SORTABLE_COLUMNS = Object.freeze([
  { key: "name",   label: "Seller",     sortKey: "name_asc" },
  { key: "email",  label: "Email" },
  { key: "status", label: "Status" },
  { key: "phone",  label: "Phone",      hideBelow: "xl" },
  { key: "joined", label: "Joined",     sortKey: "newest", hideBelow: "lg" },
]);

/* =========================================================
   HELPERS
========================================================= */

const cn = (...parts) => parts.filter(Boolean).join(" ");

const normalizeStatus = (raw) => String(raw || "").trim().toLowerCase();

const sellerStatus = (seller) =>
  normalizeStatus(seller?.status || seller?.sellerStatus);

const sellerName = (seller) =>
  seller?.name ||
  seller?.fullName ||
  seller?.full_name ||
  seller?.businessName ||
  seller?.storeName ||
  seller?.email ||
  "Unnamed seller";

const sellerEmail = (seller) => seller?.email || "—";

const sellerInitials = (seller) => {
  const name = sellerName(seller);
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
};

const formatDate = (value) => {
  if (!value) return "—";
  try {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return "—";
  }
};

function readStoredView() {
  try {
    const raw = localStorage.getItem(VIEW_STORAGE_KEY);
    if (raw === "table" || raw === "card") return raw;
  } catch {
    /* ignore */
  }
  return "card";
}
function persistView(view) {
  try { localStorage.setItem(VIEW_STORAGE_KEY, view); } catch { /* ignore */ }
}
function readStoredPageSize() {
  try {
    const raw = Number(localStorage.getItem(PAGE_SIZE_STORAGE_KEY));
    if (PAGE_SIZE_OPTIONS.includes(raw)) return raw;
  } catch { /* ignore */ }
  return DEFAULT_PAGE_SIZE;
}
function persistPageSize(size) {
  try { localStorage.setItem(PAGE_SIZE_STORAGE_KEY, String(size)); } catch { /* ignore */ }
}

/* Compact page list with ellipses for long ranges. */
function buildPageRange(current, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);

  const pages = new Set([1, 2, total - 1, total, current - 1, current, current + 1]);
  const sorted = [...pages].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i < sorted.length; i++) {
    if (i > 0 && sorted[i] - sorted[i - 1] > 1) out.push("…");
    out.push(sorted[i]);
  }
  return out;
}

/* True when an error is just a thunk "condition" abort (safe to ignore). */
function isConditionAbort(error) {
  if (!error) return false;
  const name = error.name || "";
  const message = String(error.message || "");
  return (
    name === "ConditionError" ||
    /aborted/i.test(message) ||
    /condition callback/i.test(message)
  );
}

/* =========================================================
   PAGE
========================================================= */

export default function ModeratorSellersPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const store = useStore();

  /* ------- selectors ------- */
  const sellers = useSelector(selectModeratorSellerList) || [];
  const loading = useSelector(selectModeratorSellerListLoading);
  const listError = useSelector(selectModeratorSellerListError);
  const pagination = useSelector(selectModeratorSellerPagination);
  const lastMutationError = useSelector(selectModeratorSellerLastMutationError);
  const lastMutationSuccess = useSelector(selectModeratorSellerLastMutationSuccess);

  /* ------- local state ------- */
  const [statusTab, setStatusTab] = useState("all");
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(() => readStoredPageSize());
  const [sort, setSort] = useState(null);
  const [view, setView] = useState(() => readStoredView());
  const [isWideEnoughForTable, setIsWideEnoughForTable] = useState(false);
  const [reasonModal, setReasonModal] = useState(null);
  const [paginationOpen, setPaginationOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const searchRef = useRef(null);

  /* ------- responsive: gate the table view ------- */
  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const mql = window.matchMedia("(min-width: 1024px)");
    const onChange = () => setIsWideEnoughForTable(mql.matches);
    onChange();
    mql.addEventListener?.("change", onChange);
    return () => mql.removeEventListener?.("change", onChange);
  }, []);

  /* ------- Counts (Local state isolated from main list) ------- */
  const [counts, setCounts] = useState({
    all: 0, pending: 0, approved: 0, rejected: 0, suspended: 0,
  });
  const [countsLoading, setCountsLoading] = useState(true);

  /* ------- Refs used to sequence fetches ------- */
  const listArgsRef = useRef(null);
  const listDispatchedRef = useRef(false);
  const countsQueuedRef = useRef(true);      // initial refresh needed
  const countsInFlightRef = useRef(false);
  const prevLoadingRef = useRef(false);      // detect loading true → false

  /* ------- Debounce search ------- */
  useEffect(() => {
    const t = setTimeout(() => setSearchQuery(searchInput.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [searchInput]);

  /* ------- Reset page when filters/size/sort change ------- */
  useEffect(() => {
    setPage(1);
  }, [statusTab, searchQuery, sort, pageSize]);

  /* ------- Active tab + list args ------- */
  const activeTab = useMemo(
    () => STATUS_TABS.find((t) => t.key === statusTab) || STATUS_TABS[0],
    [statusTab]
  );

  const listArgs = useMemo(
    () => ({
      page,
      limit: pageSize,
      status: activeTab.apiStatus,
      q: searchQuery || undefined,
      sort: sort || undefined,
    }),
    [page, pageSize, activeTab.apiStatus, searchQuery, sort]
  );

  /* Keep latest args for async callbacks without re-creating them. */
  useEffect(() => {
    listArgsRef.current = listArgs;
  }, [listArgs]);

  /* ------- Main list fetch ------- */
  useEffect(() => {
    listDispatchedRef.current = true;
    dispatch(fetchModeratorSellers(listArgs));
  }, [dispatch, listArgs]);

  /* ------- Counts fetch (robust, aborted-safe, sequential) ------- */
  const refreshCounts = useCallback(async () => {
    if (countsInFlightRef.current) return;
    countsInFlightRef.current = true;
    setCountsLoading(true);

    try {
      const results = await Promise.allSettled(
        COUNT_STATUSES.map((status) =>
          dispatch(fetchModeratorSellers({ page: 1, limit: 1, status })).unwrap()
        )
      );

      setCounts((prev) => {
        const next = { ...prev };

        COUNT_STATUSES.forEach((status, i) => {
          const r = results[i];
          if (r.status === "fulfilled") {
            const res = r.value;
            const total =
              res?.pagination?.total ??
              (Array.isArray(res?.sellers) ? res.sellers.length : 0);
            next[status] = Number(total) || 0;
          } else if (!isConditionAbort(r.reason)) {
            // Real failure — keep last known value, log it.
            console.error(`Failed to load "${status}" count`, r.reason);
          }
          // Aborted → silently keep previous value.
        });

        next.all = COUNT_STATUSES.reduce(
          (sum, status) => sum + (Number(next[status]) || 0),
          0
        );
        return next;
      });

      /* If a successful counts fetch overwrote the main list in the
         slice (pagination.limit === 1), restore the list. */
      const anyFulfilled = results.some((r) => r.status === "fulfilled");
      if (anyFulfilled) {
        const state = store.getState();
        const p = selectModeratorSellerPagination(state);
        const limit = p?.limit ?? p?.pageSize;
        if (limit === 1) {
          dispatch(fetchModeratorSellers(listArgsRef.current || {}));
        }
      }
    } finally {
      countsInFlightRef.current = false;
      setCountsLoading(false);
    }
  }, [dispatch, store]);

  /* Run queued counts refresh AFTER the list has finished loading.
     This avoids the thunk's `condition` aborting the counts requests
     while the main list fetch is in flight. */
  useEffect(() => {
    const wasLoading = prevLoadingRef.current;
    prevLoadingRef.current = loading;

    if (!listDispatchedRef.current) return;
    if (loading) return;
    if (!wasLoading) return; // only on true → false transition
    if (!countsQueuedRef.current) return;

    countsQueuedRef.current = false;
    refreshCounts();
  }, [loading, refreshCounts]);

  /* ------- Pagination derived ------- */
  const totalCount = pagination?.total ?? sellers.length;
  const totalPages = Math.max(
    1,
    pagination?.totalPages || Math.ceil(totalCount / pageSize) || 1
  );
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  /* ------- Feedback → toast ------- */
  useEffect(() => {
    if (lastMutationSuccess) {
      setToast({
        kind: "success",
        message:
          lastMutationSuccess.message ||
          `Seller ${lastMutationSuccess.action}d successfully.`,
      });
      dispatch(clearModeratorSellerMutationFeedback());

      // Re-fetch list; the queued counts refresh runs once loading settles.
      countsQueuedRef.current = true;
      dispatch(fetchModeratorSellers(listArgsRef.current || listArgs));
    }
  }, [lastMutationSuccess, dispatch, listArgs]);

  useEffect(() => {
    if (lastMutationError) {
      setToast({
        kind: "error",
        message:
          lastMutationError.error?.message ||
          `Failed to ${lastMutationError.action} seller.`,
      });
      dispatch(clearModeratorSellerMutationFeedback());
    }
  }, [lastMutationError, dispatch]);

  /* ------- Actions ------- */
  const handleApprove = useCallback(
    (seller) => seller?.id && dispatch(approveModeratorSeller(seller.id)),
    [dispatch]
  );
  const handleReactivate = useCallback(
    (seller) => seller?.id && dispatch(reactivateModeratorSeller(seller.id)),
    [dispatch]
  );
  const openReasonModal = useCallback((action, seller) => {
    setReasonModal({ action, seller });
  }, []);
  const closeReasonModal = useCallback(() => setReasonModal(null), []);

  const submitReason = useCallback(
    (reason) => {
      if (!reasonModal) return Promise.resolve();
      const { action, seller } = reasonModal;
      if (!seller?.id) return Promise.resolve();
      const promise =
        action === "reject"
          ? dispatch(rejectModeratorSeller({ id: seller.id, reason }))
          : dispatch(suspendModeratorSeller({ id: seller.id, reason }));
      return Promise.resolve(promise).unwrap()
        .then(() => closeReasonModal())
        .catch(() => {});
    },
    [reasonModal, dispatch, closeReasonModal]
  );

  const retryFetch = useCallback(() => {
    dispatch(clearModeratorSellerListError());
    countsQueuedRef.current = true;
    dispatch(fetchModeratorSellers(listArgsRef.current || listArgs));
  }, [dispatch, listArgs]);

  const clearFilters = useCallback(() => {
    setStatusTab("all");
    setSearchInput("");
    setSearchQuery("");
    setSort(null);
    setPage(1);
    searchRef.current?.blur();
  }, []);

  const goToDetail = useCallback(
    (seller) => seller?.id && navigate(`/moderator/sellers/${seller.id}`),
    [navigate]
  );

  /* ------- View toggle ------- */
  const effectiveView = isWideEnoughForTable ? view : "card";
  const changeView = useCallback(
    (next) => {
      if (next === "table" && !isWideEnoughForTable) return;
      setView(next);
      persistView(next);
    },
    [isWideEnoughForTable]
  );

  /* ------- Page size change ------- */
  const changePageSize = useCallback((size) => {
    if (!PAGE_SIZE_OPTIONS.includes(size)) return;
    setPageSize(size);
    persistPageSize(size);
    setPage(1);
  }, []);

  /* ------- Shortcut: Ctrl+/ ------- */
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === "/" || e.key === "?")) {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /* Stable toast closer (fixes auto-dismiss timer resetting each render). */
  const closeToast = useCallback(() => setToast(null), []);

  const hasFilter = statusTab !== "all" || searchQuery.length > 0 || Boolean(sort);

  /* =========================================================
     RENDER
  ========================================================= */

  return (
    <div className="seller-product-studio min-h-dvh w-full animate-seller-fade-in">
      <div className="mx-auto w-full max-w-[1400px] px-3 2xs:px-4 xs:px-4 sm:px-5 smd:px-6 md:px-8 lg:px-10 xl:px-12 2xl:px-14 pb-16 pt-4 sm:pt-6">

        {/* HERO */}
        <header className="relative mb-5 sm:mb-6 md:mb-8 overflow-hidden rounded-seller-2xl bg-gradient-to-br from-seller-navy-deep via-seller-navy to-seller-navy-light px-4 2xs:px-5 sm:px-6 md:px-8 py-5 sm:py-6 md:py-8 shadow-seller-luxury animate-seller-fade-up">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full border border-seller-gold/30 opacity-70 animate-seller-bg-pulse"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-20 -left-10 h-48 w-48 rounded-full bg-seller-gold/10 blur-2xl animate-seller-bg-one"
          />
          <div className="mb-3 h-[3px] w-16 rounded-full bg-gradient-to-r from-seller-gold-deep via-seller-gold-light to-seller-gold animate-seller-eyebrow" />

          <div className="relative flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div className="min-w-0">
              <p className="mb-1 inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.28em] text-seller-gold-light">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-seller-gold animate-seller-status-pulse" />
                Moderator Console
              </p>
              <h1 className="text-xl 2xs:text-[1.35rem] xs:text-2xl sm:text-3xl md:text-4xl font-black tracking-tight text-white drop-shadow-sm">
                Seller Moderation
              </h1>
              <p className="mt-1.5 max-w-xl text-xs xs:text-sm sm:text-[0.95rem] leading-relaxed text-white/70">
                Review, approve, suspend, or reactivate seller accounts.
                All actions are audited.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap sm:gap-3">
              <KpiPill label="Total" value={countsLoading && counts.all === 0 ? "…" : counts.all} tone="gold" />
              <KpiPill label="Pending" value={countsLoading && counts.pending === 0 ? "…" : counts.pending} tone="warning" />
              <KpiPill label="Approved" value={countsLoading && counts.approved === 0 ? "…" : counts.approved} tone="success" />
            </div>
          </div>
        </header>

        {/* ERROR */}
        {listError && (
          <div
            role="alert"
            className="mb-4 flex flex-col gap-3 rounded-seller-xl border border-seller-danger-200 bg-seller-danger-50 px-4 py-3 text-sm text-seller-danger-800 shadow-seller-sm sm:flex-row sm:items-center sm:justify-between animate-seller-alert"
          >
            <div className="flex items-start gap-2">
              <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-seller-danger-500 text-[11px] font-bold text-white">
                !
              </span>
              <span className="leading-relaxed">
                {listError.message || "Failed to load sellers."}
              </span>
            </div>
            <button
              type="button"
              onClick={retryFetch}
              className="self-start rounded-seller-sm border border-seller-danger-300 bg-white px-3 py-1.5 text-xs font-bold text-seller-danger-700 transition hover:bg-seller-danger-100 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-danger-500 sm:self-auto"
            >
              Retry
            </button>
          </div>
        )}

        {/* TOOLBAR */}
        <div className="mb-4 flex flex-col gap-3 sm:mb-5">
          <div
            role="tablist"
            aria-label="Filter sellers by status"
            className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {STATUS_TABS.map((tab) => {
              const active = statusTab === tab.key;
              const count = counts[tab.key] ?? 0;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setStatusTab(tab.key)}
                  className={cn(
                    "group relative flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-bold transition-all duration-200 xs:text-[0.8rem] sm:px-4 sm:py-2.5 sm:text-sm",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2",
                    active
                      ? "border-seller-gold bg-gradient-to-br from-seller-gold to-seller-gold-light text-seller-navy-deep shadow-seller-gold"
                      : "border-seller-border bg-white/80 text-seller-text-secondary hover:border-seller-gold/60 hover:bg-seller-surface-hover hover:text-seller-navy"
                  )}
                >
                  <span aria-hidden="true" className="text-[0.7em]">{tab.icon}</span>
                  <span>{tab.label}</span>
                  <span
                    className={cn(
                      "ml-0.5 min-w-[1.6em] rounded-full px-1.5 py-0.5 text-center text-[10px] font-extrabold leading-none tabular-nums",
                      active
                        ? "bg-seller-navy-deep/15 text-seller-navy-deep"
                        : "bg-seller-surface-muted text-seller-text-light"
                    )}
                  >
                    {countsLoading && count === 0 ? "…" : count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <label className="relative flex-1">
              <span className="sr-only">Search sellers</span>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-seller-text-light"
              >
                <SearchIcon className="h-4 w-4" />
              </span>
              <input
                ref={searchRef}
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search by name, email, or phone…"
                aria-label="Search sellers"
                className="
                  w-full rounded-seller-lg border border-seller-border bg-white/95 py-2.5 pl-10 pr-20 text-sm text-seller-text
                  shadow-seller-xs placeholder:text-seller-text-faint
                  focus:border-seller-gold-600 focus:outline-none focus:ring-2 focus:ring-seller-gold-500/30
                  [&::-webkit-search-cancel-button]:hidden
                "
              />
              <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded border border-seller-border bg-seller-surface-muted px-1.5 py-0.5 text-[10px] font-bold text-seller-text-light lg:inline-block">
                Ctrl /
              </kbd>
            </label>

            <div className="flex items-center gap-2">
              <ViewToggle
                value={effectiveView}
                onChange={changeView}
                disabled={!isWideEnoughForTable}
              />
              <button
                type="button"
                onClick={retryFetch}
                disabled={loading}
                className="inline-flex items-center justify-center gap-2 rounded-seller-lg border border-seller-border bg-white px-3.5 py-2.5 text-sm font-bold text-seller-navy shadow-seller-xs transition hover:border-seller-gold/60 hover:bg-seller-surface-hover active:scale-[0.98] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2"
              >
                <RefreshIcon className={cn("h-4 w-4", loading && "animate-seller-spinner")} />
                <span className="hidden smd:inline">Refresh</span>
              </button>
            </div>
          </div>
        </div>

        {/* LIST */}
        {loading && sellers.length === 0 ? (
          effectiveView === "table" ? <TableSkeleton /> : <CardSkeleton />
        ) : sellers.length === 0 ? (
          <EmptyState hasFilter={hasFilter} onClear={clearFilters} onRefresh={retryFetch} />
        ) : effectiveView === "table" ? (
          <SellerTable
            sellers={sellers}
            sort={sort}
            onSortChange={setSort}
            onApprove={handleApprove}
            onReject={(s) => openReasonModal("reject", s)}
            onSuspend={(s) => openReasonModal("suspend", s)}
            onReactivate={handleReactivate}
            onDetails={goToDetail}
          />
        ) : (
          <SellerCardGrid
            sellers={sellers}
            statusTab={statusTab}
            onApprove={handleApprove}
            onReject={(s) => openReasonModal("reject", s)}
            onSuspend={(s) => openReasonModal("suspend", s)}
            onReactivate={handleReactivate}
            onDetails={goToDetail}
          />
        )}

        {/* PAGINATION */}
        {totalPages > 1 && (
          <nav
            aria-label="Pagination"
            className="mt-6 flex flex-col items-center justify-between gap-3 rounded-seller-xl border border-seller-border bg-white/80 px-4 py-3 shadow-seller-xs sm:flex-row"
          >
            <p className="text-xs text-seller-text-secondary sm:text-sm">
              Showing{" "}
              <span className="font-bold text-seller-navy">
                {(safePage - 1) * pageSize + 1}–
                {Math.min(safePage * pageSize, totalCount)}
              </span>{" "}
              of <span className="font-bold text-seller-navy">{totalCount}</span>
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={safePage <= 1 || loading}
                className="rounded-seller-md border border-seller-border bg-white px-3 py-1.5 text-xs font-bold text-seller-navy transition hover:bg-seller-surface-hover disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold"
                aria-label="Previous page"
              >
                Prev
              </button>

              <label className="hidden items-center gap-1 text-xs font-bold text-seller-text-secondary smd:flex">
                <span className="sr-only">Jump to page</span>
                <input
                  type="number"
                  min={1}
                  max={totalPages}
                  value={safePage}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    if (Number.isFinite(n) && n >= 1 && n <= totalPages) setPage(n);
                  }}
                  className="w-12 rounded-md border border-seller-border bg-white px-1.5 py-1 text-center text-xs font-bold text-seller-navy focus:border-seller-gold-600 focus:outline-none focus:ring-2 focus:ring-seller-gold-500/30 [&::-webkit-inner-spin-button]:hidden [&::-webkit-outer-spin-button]:hidden"
                />
                <span>/ {totalPages}</span>
              </label>
              <span className="px-2 text-xs font-bold text-seller-text-secondary smd:hidden">
                {safePage} / {totalPages}
              </span>

              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage >= totalPages || loading}
                className="rounded-seller-md border border-seller-border bg-white px-3 py-1.5 text-xs font-bold text-seller-navy transition hover:bg-seller-surface-hover disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold"
                aria-label="Next page"
              >
                Next
              </button>

              <button
                type="button"
                onClick={() => setPaginationOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-seller-md border border-seller-border bg-white px-3 py-1.5 text-xs font-bold text-seller-navy transition hover:border-seller-gold/60 hover:bg-seller-gold-50 hover:text-seller-gold-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2"
                aria-haspopup="dialog"
              >
                <PagesIcon className="h-3.5 w-3.5" />
                <span className="hidden smd:inline">Jump</span>
              </button>
            </div>
          </nav>
        )}
      </div>

      {/* Modals & Toast */}
      <ReasonModal
        open={Boolean(reasonModal)}
        action={reasonModal?.action}
        seller={reasonModal?.seller}
        onClose={closeReasonModal}
        onSubmit={submitReason}
      />

      <PaginationModal
        open={paginationOpen}
        onClose={() => setPaginationOpen(false)}
        page={safePage}
        totalPages={totalPages}
        totalCount={totalCount}
        pageSize={pageSize}
        pageSizeOptions={PAGE_SIZE_OPTIONS}
        onChangePage={(p) => setPage(p)}
        onChangePageSize={changePageSize}
      />

      <Toast toast={toast} onClose={closeToast} />
    </div>
  );
}

/* =========================================================
   PAGINATION MODAL
========================================================= */

function PaginationModal({
  open,
  onClose,
  page,
  totalPages,
  totalCount,
  pageSize,
  pageSizeOptions,
  onChangePage,
  onChangePageSize,
}) {
  const [draft, setDraft] = useState(String(page));
  const [error, setError] = useState(null);
  const inputRef = useRef(null);
  const modalRef = useRef(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    if (!open) return undefined;
    setDraft(String(page));
    setError(null);
    const raf = requestAnimationFrame(() => {
      inputRef.current?.focus({ preventScroll: true });
      inputRef.current?.select();
    });
    return () => cancelAnimationFrame(raf);
  }, [open, page]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose?.();
        return;
      }
      if (e.key === "Tab") {
        const container = modalRef.current;
        if (!container) return;
        const focusable = container.querySelectorAll(
          'input, button:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const active = document.activeElement;
        if (e.shiftKey && active === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && active === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const commit = () => {
    const n = Number(draft);
    if (!Number.isFinite(n) || n < 1 || n > totalPages) {
      setError(`Enter a page between 1 and ${totalPages}.`);
      return;
    }
    onChangePage?.(Math.trunc(n));
    onClose?.();
  };

  const onKeyDown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      commit();
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setDraft((v) => String(Math.min(totalPages, Math.max(1, Number(v) + 1 || 1))));
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setDraft((v) => String(Math.min(totalPages, Math.max(1, Number(v) - 1 || 1))));
    }
  };

  const pages = buildPageRange(page, totalPages);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descId}
      className="fixed inset-0 z-[90] flex items-end justify-center bg-seller-navy-deep/60 p-0 backdrop-blur-sm animate-seller-fade-in smd:items-center smd:bg-seller-navy-deep/50 smd:p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={modalRef}
        className="w-full max-w-md overflow-hidden rounded-t-seller-2xl bg-white shadow-seller-modal animate-seller-sheet-up smd:rounded-seller-2xl smd:animate-seller-modal-in"
      >
        <div className="h-1 w-full bg-gradient-to-r from-seller-navy-deep via-seller-navy to-seller-navy-light" />

        <div className="px-5 pt-5 sm:px-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 id={titleId} className="text-lg font-black text-seller-navy">
                Jump to page
              </h2>
              <p id={descId} className="mt-1 text-sm text-seller-text-secondary">
                {page} of {totalPages} · {totalCount} seller
                {totalCount === 1 ? "" : "s"}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="shrink-0 rounded-full p-1.5 text-seller-text-light transition hover:bg-seller-surface-muted hover:text-seller-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold"
              aria-label="Close dialog"
            >
              <XIcon className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4">
            <label className="block text-xs font-extrabold uppercase tracking-[0.14em] text-seller-text-light">
              Page number
            </label>
            <div className="mt-1.5 flex items-center gap-2">
              <input
                ref={inputRef}
                type="number"
                min={1}
                max={totalPages}
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  if (error) setError(null);
                }}
                onKeyDown={onKeyDown}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? `${titleId}-err` : undefined}
                className={cn(
                  "w-24 rounded-seller-md border bg-white px-3 py-2 text-center text-sm font-bold tabular-nums text-seller-navy shadow-seller-xs focus:outline-none focus:ring-2",
                  error
                    ? "border-seller-danger-300 focus:border-seller-danger-500 focus:ring-seller-danger-500/30"
                    : "border-seller-border focus:border-seller-gold-600 focus:ring-seller-gold-500/30",
                  "[&::-webkit-inner-spin-button]:hidden [&::-webkit-outer-spin-button]:hidden"
                )}
              />
              <span className="text-xs font-bold text-seller-text-light">
                / {totalPages}
              </span>
              <button
                type="button"
                onClick={commit}
                className="ml-auto inline-flex items-center gap-1.5 rounded-seller-md border border-seller-navy/30 bg-gradient-to-br from-seller-navy to-seller-navy-light px-3.5 py-2 text-xs font-bold text-white shadow-seller-xs transition hover:border-seller-gold/60 hover:shadow-seller-button-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2"
              >
                Go
              </button>
            </div>
            {error && (
              <p
                id={`${titleId}-err`}
                role="alert"
                className="mt-1.5 text-[11px] font-bold text-seller-danger-700"
              >
                {error}
              </p>
            )}
          </div>

          <div className="mt-5">
            <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-seller-text-light">
              Or pick a page
            </p>
            <ul className="mt-2 grid grid-cols-4 gap-1.5 sm:grid-cols-6">
              {pages.map((p, i) => {
                if (p === "…") {
                  return (
                    <li
                      key={`ellipsis-${i}`}
                      aria-hidden="true"
                      className="flex h-9 items-center justify-center text-xs font-bold text-seller-text-faint"
                    >
                      …
                    </li>
                  );
                }
                const active = p === page;
                return (
                  <li key={p}>
                    <button
                      type="button"
                      onClick={() => {
                        onChangePage?.(p);
                        onClose?.();
                      }}
                      aria-current={active ? "page" : undefined}
                      aria-label={`Go to page ${p}`}
                      className={cn(
                        "flex h-9 w-full items-center justify-center rounded-seller-md border text-xs font-bold tabular-nums transition-all duration-150",
                        active
                          ? "border-seller-gold bg-gradient-to-br from-seller-gold to-seller-gold-light text-seller-navy-deep shadow-seller-gold"
                          : "border-seller-border bg-white text-seller-navy hover:border-seller-gold/60 hover:bg-seller-surface-hover active:scale-95",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2"
                      )}
                    >
                      {p}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="mt-5">
            <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-seller-text-light">
              Rows per page
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {pageSizeOptions.map((size) => {
                const active = size === pageSize;
                return (
                  <button
                    key={size}
                    type="button"
                    onClick={() => onChangePageSize?.(size)}
                    aria-pressed={active}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold tabular-nums transition-all duration-150",
                      active
                        ? "border-seller-navy bg-seller-navy text-white shadow-seller-xs"
                        : "border-seller-border bg-white text-seller-text-secondary hover:border-seller-gold/60 hover:bg-seller-gold-50 hover:text-seller-gold-deep",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2"
                    )}
                  >
                    {active && <CheckIcon className="h-3 w-3" />}
                    {size}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2 border-t border-seller-border-light bg-seller-surface-soft/60 px-5 py-3 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="rounded-seller-md border border-seller-border bg-white px-3.5 py-2 text-xs font-bold text-seller-text-secondary transition hover:bg-seller-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

/* =========================================================
   VIEW TOGGLE
========================================================= */

function ViewToggle({ value, onChange, disabled }) {
  const hintId = useId();
  return (
    <div
      role="group"
      aria-label="Toggle seller view"
      aria-describedby={disabled ? hintId : undefined}
      className={cn(
        "inline-flex items-center rounded-seller-lg border border-seller-border bg-white p-0.5 shadow-seller-xs",
        disabled && "opacity-60"
      )}
    >
      <button
        type="button"
        onClick={() => onChange("card")}
        aria-pressed={value === "card"}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[11px] font-bold transition-colors",
          value === "card"
            ? "bg-seller-navy text-white"
            : "text-seller-text-secondary hover:bg-seller-surface-hover hover:text-seller-navy",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold"
        )}
      >
        <GridIcon className="h-3.5 w-3.5" />
        <span className="hidden smd:inline">Cards</span>
      </button>
      <button
        type="button"
        onClick={() => onChange("table")}
        aria-pressed={value === "table"}
        disabled={disabled}
        title={disabled ? "Table view requires a wider screen (≥1024px)" : undefined}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[11px] font-bold transition-colors",
          value === "table"
            ? "bg-seller-navy text-white"
            : "text-seller-text-secondary hover:bg-seller-surface-hover hover:text-seller-navy",
          disabled && "cursor-not-allowed",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold"
        )}
      >
        <TableIcon className="h-3.5 w-3.5" />
        <span className="hidden smd:inline">Table</span>
      </button>
      {disabled && (
        <span id={hintId} className="sr-only">
          Table view is only available on wider screens.
        </span>
      )}
    </div>
  );
}

/* =========================================================
   CARD VIEW
========================================================= */

function SellerCardGrid({
  sellers, statusTab, onApprove, onReject, onSuspend, onReactivate, onDetails,
}) {
  return (
    <ul role="list" className="grid grid-cols-1 gap-3 sm:gap-4 smd:grid-cols-2 xl:grid-cols-3">
      {sellers.map((seller, idx) => (
        <li
          key={`${statusTab}-${seller?.id ?? idx}`}
          className="animate-seller-row-reveal"
          style={{ animationDelay: `${Math.min(idx * 40, 240)}ms` }}
        >
          <SellerCard
            seller={seller}
            onApprove={onApprove}
            onReject={onReject}
            onSuspend={onSuspend}
            onReactivate={onReactivate}
            onDetails={onDetails}
          />
        </li>
      ))}
    </ul>
  );
}

function SellerCard({
  seller, onApprove, onReject, onSuspend, onReactivate, onDetails,
}) {
  const status = sellerStatus(seller) || "inactive";
  const meta = STATUS_META[status] || STATUS_META.inactive;
  const accentBar = STATUS_ACCENT_BAR[status] || STATUS_ACCENT_BAR.inactive;
  const sellerId = seller?.id;

  const approving = useSelector((s) => selectModeratorSellerMutationLoading(s, "approve", sellerId));
  const rejecting = useSelector((s) => selectModeratorSellerMutationLoading(s, "reject", sellerId));
  const suspending = useSelector((s) => selectModeratorSellerMutationLoading(s, "suspend", sellerId));
  const reactivating = useSelector((s) => selectModeratorSellerMutationLoading(s, "reactivate", sellerId));
  const busy = approving || rejecting || suspending || reactivating;

  const reason = seller?.reason || seller?.rejectionReason || seller?.suspendReason;

  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-seller-xl border border-seller-border bg-white shadow-seller-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-seller-gold/50 hover:shadow-seller-md focus-within:border-seller-gold/60 focus-within:shadow-seller-md">
      <span aria-hidden="true" className={cn("absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r", accentBar)} />

      <div className="flex items-start gap-3 px-4 pt-4 sm:px-5">
        <div className="relative shrink-0">
          <div className="flex h-11 w-11 items-center justify-center rounded-seller-lg bg-gradient-to-br from-seller-navy to-seller-navy-light text-sm font-black text-seller-gold-light shadow-seller-xs">
            {sellerInitials(seller)}
          </div>
          <span
            aria-hidden="true"
            className={cn(
              "absolute -bottom-0.5 -right-0.5 inline-block h-3 w-3 rounded-full border-2 border-white",
              meta.dot
            )}
          />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-bold text-seller-text sm:text-[0.95rem]">
            {sellerName(seller)}
          </h3>
          <p className="truncate text-xs text-seller-text-secondary">
            {sellerEmail(seller)}
          </p>
        </div>
        <StatusChip status={status} />
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 px-4 sm:px-5">
        <MetaRow label="Phone" value={seller?.phone || "—"} />
        <MetaRow label="Joined" value={formatDate(seller?.createdAt || seller?.created_at)} />
      </div>

      {reason && (
        <div className="mx-4 mt-3 rounded-seller-md border border-seller-border-light bg-seller-surface-muted/60 px-3 py-2 text-[11px] leading-relaxed text-seller-text-secondary sm:mx-5">
          <span className="font-bold text-seller-text">Reason: </span>
          {reason}
        </div>
      )}

      <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-seller-border-light bg-seller-surface-soft/60 px-4 py-3 sm:px-5">
        <SellerActions
          status={status}
          busy={busy}
          approving={approving}
          rejecting={rejecting}
          suspending={suspending}
          reactivating={reactivating}
          onApprove={() => onApprove(seller)}
          onReject={() => onReject(seller)}
          onSuspend={() => onSuspend(seller)}
          onReactivate={() => onReactivate(seller)}
        />
        <button
          type="button"
          onClick={() => onDetails(seller)}
          className="ml-auto rounded-seller-sm px-2 py-1 text-[11px] font-bold text-seller-text-light transition hover:text-seller-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2"
        >
          Details →
        </button>
      </div>
    </article>
  );
}

/* =========================================================
   TABLE VIEW
========================================================= */

function SellerTable({
  sellers, sort, onSortChange, onApprove, onReject, onSuspend, onReactivate, onDetails,
}) {
  const captionId = useId();
  const sortDirection = (key) => {
    if (!key) return null;
    if (sort === key) return "asc";
    if (sort === `${key}_desc` || (key === "name" && sort === "name_desc")) return "desc";
    return null;
  };
  const toggleSort = (col) => {
    if (!col.sortKey) return;
    if (col.key === "name") {
      onSortChange(sort === "name_asc" ? "name_desc" : sort === "name_desc" ? null : "name_asc");
    } else if (col.key === "joined") {
      onSortChange(sort === "newest" ? "oldest" : sort === "oldest" ? null : "newest");
    }
  };

  return (
    <div className="overflow-hidden rounded-seller-xl border border-seller-border bg-white shadow-seller-sm">
      <div className="overflow-x-auto seller-scrollable">
        <table aria-labelledby={captionId} className="w-full min-w-[720px] border-collapse text-left text-sm">
          <caption id={captionId} className="sr-only">
            List of sellers matching the current filters
          </caption>
          <thead>
            <tr className="border-b border-seller-border-light bg-seller-surface-soft">
              {SORTABLE_COLUMNS.map((col) => {
                const dir = sortDirection(col.sortKey);
                const hideClass = col.hideBelow === "xl" ? "hidden xl:table-cell" : "";
                return (
                  <th
                    key={col.key}
                    scope="col"
                    className={cn(
                      "px-4 py-3 text-[10px] font-extrabold uppercase tracking-[0.14em] text-seller-text-light",
                      hideClass
                    )}
                  >
                    {col.sortKey ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(col)}
                        className="inline-flex items-center gap-1.5 rounded-md px-1 py-0.5 -mx-1 transition-colors hover:text-seller-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold"
                        aria-label={`Sort by ${col.label}${dir === "asc" ? ", currently ascending" : dir === "desc" ? ", currently descending" : ""}`}
                      >
                        <span>{col.label}</span>
                        <SortArrows direction={dir} />
                      </button>
                    ) : (
                      col.label
                    )}
                  </th>
                );
              })}
              <th
                scope="col"
                className="w-[240px] px-4 py-3 text-right text-[10px] font-extrabold uppercase tracking-[0.14em] text-seller-text-light"
              >
                Actions
              </th>
            </tr>
          </thead>
          <tbody>
            {sellers.map((seller, idx) => (
              <SellerRow
                key={seller?.id ?? idx}
                seller={seller}
                onApprove={onApprove}
                onReject={onReject}
                onSuspend={onSuspend}
                onReactivate={onReactivate}
                onDetails={onDetails}
                striped={idx % 2 === 1}
              />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function SellerRow({
  seller, onApprove, onReject, onSuspend, onReactivate, onDetails, striped,
}) {
  const status = sellerStatus(seller) || "inactive";
  const meta = STATUS_META[status] || STATUS_META.inactive;
  const sellerId = seller?.id;

  const approving = useSelector((s) => selectModeratorSellerMutationLoading(s, "approve", sellerId));
  const rejecting = useSelector((s) => selectModeratorSellerMutationLoading(s, "reject", sellerId));
  const suspending = useSelector((s) => selectModeratorSellerMutationLoading(s, "suspend", sellerId));
  const reactivating = useSelector((s) => selectModeratorSellerMutationLoading(s, "reactivate", sellerId));
  const busy = approving || rejecting || suspending || reactivating;

  return (
    <tr
      className={cn(
        "group border-b border-seller-border-light transition-colors last:border-0",
        striped ? "bg-seller-surface-soft/40" : "bg-white",
        "hover:bg-seller-gold-50/40"
      )}
    >
      <td className="px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="relative shrink-0">
            <div className="flex h-9 w-9 items-center justify-center rounded-seller-md bg-gradient-to-br from-seller-navy to-seller-navy-light text-[11px] font-black text-seller-gold-light">
              {sellerInitials(seller)}
            </div>
            <span
              aria-hidden="true"
              className={cn(
                "absolute -bottom-0.5 -right-0.5 inline-block h-2.5 w-2.5 rounded-full border-2 border-white",
                meta.dot
              )}
            />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-seller-text">{sellerName(seller)}</p>
            <p className="truncate text-[11px] text-seller-text-light sm:hidden">{sellerEmail(seller)}</p>
          </div>
        </div>
      </td>
      <td className="hidden px-4 py-3 text-xs text-seller-text-secondary sm:table-cell">
        <span className="truncate">{sellerEmail(seller)}</span>
      </td>
      <td className="px-4 py-3"><StatusChip status={status} /></td>
      <td className="hidden px-4 py-3 text-xs text-seller-text-secondary xl:table-cell">
        {seller?.phone || "—"}
      </td>
      <td className="hidden px-4 py-3 text-xs text-seller-text-secondary lg:table-cell">
        {formatDate(seller?.createdAt || seller?.created_at)}
      </td>
      <td className="px-4 py-3">
        <div className="flex items-center justify-end gap-1.5">
          <SellerActions
            status={status}
            busy={busy}
            approving={approving}
            rejecting={rejecting}
            suspending={suspending}
            reactivating={reactivating}
            onApprove={() => onApprove(seller)}
            onReject={() => onReject(seller)}
            onSuspend={() => onSuspend(seller)}
            onReactivate={() => onReactivate(seller)}
            compact
          />
          <button
            type="button"
            onClick={() => onDetails(seller)}
            className="rounded-seller-sm px-2 py-1 text-[11px] font-bold text-seller-text-light transition hover:text-seller-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold"
            aria-label={`View details for ${sellerName(seller)}`}
          >
            Details →
          </button>
        </div>
      </td>
    </tr>
  );
}

/* =========================================================
   SHARED ACTIONS
========================================================= */

function SellerActions({
  status, busy, approving, rejecting, suspending, reactivating,
  onApprove, onReject, onSuspend, onReactivate, compact = false,
}) {
  const iconOnly = compact;
  return (
    <>
      {status === "pending" && (
        <>
          <ActionBtn tone="success" icon={<CheckIcon className="h-3.5 w-3.5" />} loading={approving} disabled={busy} onClick={onApprove} iconOnly={iconOnly} aria-label="Approve seller">Approve</ActionBtn>
          <ActionBtn tone="danger" icon={<XIcon className="h-3.5 w-3.5" />} loading={rejecting} disabled={busy} onClick={onReject} iconOnly={iconOnly} aria-label="Reject seller">Reject</ActionBtn>
        </>
      )}
      {status === "approved" && (
        <ActionBtn tone="burgundy" icon={<PauseIcon className="h-3.5 w-3.5" />} loading={suspending} disabled={busy} onClick={onSuspend} iconOnly={iconOnly} aria-label="Suspend seller">Suspend</ActionBtn>
      )}
      {(status === "suspended" || status === "rejected") && (
        <ActionBtn tone="navy" icon={<RefreshIcon className="h-3.5 w-3.5" />} loading={reactivating} disabled={busy} onClick={onReactivate} iconOnly={iconOnly} aria-label="Reactivate seller">Reactivate</ActionBtn>
      )}
    </>
  );
}

function ActionBtn({
  tone = "navy", icon, loading, disabled, onClick, iconOnly = false,
  "aria-label": ariaLabel, children,
}) {
  const toneMap = {
    navy:     "border-seller-navy/30 bg-gradient-to-br from-seller-navy to-seller-navy-light text-white hover:border-seller-gold/60 hover:shadow-seller-button-hover",
    success:  "border-seller-emerald-600/40 bg-gradient-to-br from-seller-emerald-600 to-seller-emerald-500 text-white hover:border-seller-emerald-300",
    danger:   "border-seller-danger-600/40 bg-gradient-to-br from-seller-danger-600 to-seller-danger-500 text-white hover:border-seller-danger-300",
    burgundy: "border-seller-burgundy-600/40 bg-gradient-to-br from-seller-burgundy-700 to-seller-burgundy-500 text-white hover:border-seller-burgundy-300",
  };
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || loading}
      aria-label={iconOnly ? ariaLabel : undefined}
      title={iconOnly ? ariaLabel : undefined}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-seller-md border text-xs font-bold shadow-seller-xs transition-all duration-200 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2",
        iconOnly ? "h-7 w-7 justify-center px-0 py-0" : "px-3 py-1.5",
        toneMap[tone] || toneMap.navy
      )}
    >
      {loading ? (
        <span aria-hidden="true" className="inline-block h-3.5 w-3.5 animate-seller-spinner rounded-full border-2 border-white/40 border-t-white" />
      ) : (
        icon
      )}
      {!iconOnly && <span>{children}</span>}
    </button>
  );
}

/* =========================================================
   SORT ARROWS
========================================================= */

function SortArrows({ direction }) {
  return (
    <span aria-hidden="true" className="inline-flex flex-col -space-y-1">
      <svg viewBox="0 0 8 5" className={cn("h-1.5 w-2", direction === "asc" ? "text-seller-navy" : "text-seller-text-faint/60")} fill="currentColor">
        <path d="M4 0 8 5H0z" />
      </svg>
      <svg viewBox="0 0 8 5" className={cn("h-1.5 w-2", direction === "desc" ? "text-seller-navy" : "text-seller-text-faint/60")} fill="currentColor">
        <path d="M0 0h8L4 5z" />
      </svg>
    </span>
  );
}

/* =========================================================
   KPI / STATUS / META
========================================================= */

function KpiPill({ label, value, tone }) {
  const toneMap = {
    gold:    "border-seller-gold/40 bg-seller-gold/10 text-seller-gold-100",
    warning: "border-seller-warning-300/40 bg-seller-warning-400/10 text-seller-warning-100",
    success: "border-seller-emerald-300/40 bg-seller-emerald-400/10 text-seller-emerald-100",
  };
  return (
    <div className={cn("flex min-w-0 flex-col rounded-seller-lg border px-2.5 py-2 backdrop-blur-sm xs:px-3", toneMap[tone] || toneMap.gold)}>
      <span className="truncate text-[10px] font-extrabold uppercase tracking-[0.18em] opacity-80">{label}</span>
      <span className="truncate text-base font-black leading-tight text-white xs:text-lg tabular-nums">{value}</span>
    </div>
  );
}

function StatusChip({ status }) {
  const meta = STATUS_META[status] || STATUS_META.inactive;
  const toneMap = {
    warning:  "border-seller-warning-300 bg-seller-warning-50 text-seller-warning-700",
    success:  "border-seller-emerald-300 bg-seller-emerald-50 text-seller-emerald-700",
    danger:   "border-seller-danger-300 bg-seller-danger-50 text-seller-danger-700",
    burgundy: "border-seller-burgundy-300 bg-seller-burgundy-50 text-seller-burgundy-700",
    neutral:  "border-seller-border bg-seller-surface-muted text-seller-text-light",
  };
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.06em]", toneMap[meta.tone] || toneMap.neutral)}>
      <span className={cn("h-1.5 w-1.5 rounded-full", meta.dot)} />
      {meta.label}
    </span>
  );
}

function MetaRow({ label, value }) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-seller-text-light">{label}</p>
      <p className="truncate text-xs font-semibold text-seller-text-secondary">{value}</p>
    </div>
  );
}

/* =========================================================
   SKELETONS
========================================================= */

function CardSkeleton() {
  return (
    <ul aria-busy="true" aria-label="Loading sellers" className="grid grid-cols-1 gap-3 sm:gap-4 smd:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: 6 }).map((_, i) => (
        <li key={i} className="overflow-hidden rounded-seller-xl border border-seller-border bg-white shadow-seller-xs">
          <div className="h-[3px] w-full seller-loading-shimmer" />
          <div className="flex items-center gap-3 px-4 pt-4">
            <div className="h-11 w-11 rounded-seller-lg seller-loading-shimmer" />
            <div className="flex-1 space-y-2">
              <div className="h-3 w-2/3 rounded-full seller-loading-shimmer" />
              <div className="h-2.5 w-1/2 rounded-full seller-loading-shimmer" />
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 px-4">
            <div className="h-6 rounded seller-loading-shimmer" />
            <div className="h-6 rounded seller-loading-shimmer" />
          </div>
          <div className="mt-4 flex gap-2 border-t border-seller-border-light bg-seller-surface-soft/60 px-4 py-3">
            <div className="h-7 w-24 rounded-seller-md seller-loading-shimmer" />
            <div className="h-7 w-24 rounded-seller-md seller-loading-shimmer" />
          </div>
        </li>
      ))}
    </ul>
  );
}

function TableSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading sellers" className="overflow-hidden rounded-seller-xl border border-seller-border bg-white shadow-seller-sm">
      <div className="border-b border-seller-border-light bg-seller-surface-soft px-4 py-3">
        <div className="h-3 w-1/3 rounded-full seller-loading-shimmer" />
      </div>
      <ul className="divide-y divide-seller-border-light">
        {Array.from({ length: 8 }).map((_, i) => (
          <li key={i} className="flex items-center gap-4 px-4 py-3">
            <div className="h-9 w-9 rounded-seller-md seller-loading-shimmer" />
            <div className="flex-1 space-y-1.5">
              <div className="h-3 w-1/3 rounded-full seller-loading-shimmer" />
              <div className="h-2.5 w-1/4 rounded-full seller-loading-shimmer" />
            </div>
            <div className="hidden h-5 w-20 rounded-full seller-loading-shimmer smd:block" />
            <div className="hidden h-5 w-24 rounded-full seller-loading-shimmer xl:block" />
            <div className="h-7 w-28 rounded-seller-md seller-loading-shimmer" />
          </li>
        ))}
      </ul>
    </div>
  );
}

/* =========================================================
   EMPTY STATE
========================================================= */

function EmptyState({ hasFilter, onClear, onRefresh }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center justify-center rounded-seller-2xl border border-dashed border-seller-border bg-white/70 px-6 py-12 text-center shadow-seller-xs animate-seller-pop-in">
      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-seller-gold-100 to-seller-gold-200 text-seller-gold-700 shadow-seller-gold">
        <InboxIcon className="h-7 w-7" />
      </div>
      <h3 className="text-base font-black text-seller-navy sm:text-lg">
        {hasFilter ? "No sellers match your filters" : "No sellers yet"}
      </h3>
      <p className="mt-1.5 text-sm leading-relaxed text-seller-text-secondary">
        {hasFilter ? "Try a different status, clear the search, or refresh the list." : "New seller registrations will appear here for moderation."}
      </p>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
        {hasFilter && (
          <button type="button" onClick={onClear} className="inline-flex items-center gap-2 rounded-seller-md border border-seller-navy/30 bg-seller-navy px-4 py-2 text-xs font-bold text-white shadow-seller-xs transition hover:bg-seller-navy-light active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2">
            Clear filters
          </button>
        )}
        <button type="button" onClick={onRefresh} className="inline-flex items-center gap-2 rounded-seller-md border border-seller-border bg-white px-4 py-2 text-xs font-bold text-seller-navy shadow-seller-xs transition hover:bg-seller-surface-hover active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2">
          <RefreshIcon className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>
    </div>
  );
}

/* =========================================================
   REASON MODAL
========================================================= */

function ReasonModal({ open, action, seller, onClose, onSubmit }) {
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [touched, setTouched] = useState(false);
  const modalRef = useRef(null);
  const textareaRef = useRef(null);

  const isReject = action === "reject";
  const title = isReject ? "Reject seller" : "Suspend seller";
  const verb = isReject ? "rejection" : "suspension";
  const minChars = isReject ? 0 : REASON_MIN_SUSPEND;

  useEffect(() => {
    if (!open) return undefined;
    setReason(""); setTouched(false); setSubmitting(false);
    const raf = requestAnimationFrame(() => textareaRef.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(raf);
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") { e.preventDefault(); onClose?.(); return; }
      if (e.key === "Tab") {
        const container = modalRef.current;
        if (!container) return;
        const focusable = container.querySelectorAll("textarea, button:not([disabled])");
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const active = document.activeElement;
        if (e.shiftKey && active === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const trimmed = reason.trim();
  const tooShort = trimmed.length < minChars;
  const remaining = REASON_MAX - reason.length;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setTouched(true);
    if (tooShort) return;
    setSubmitting(true);
    try { await onSubmit(trimmed); } finally { setSubmitting(false); }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="reason-modal-title"
      aria-describedby="reason-modal-desc"
      className="fixed inset-0 z-[80] flex items-end justify-center bg-seller-navy-deep/60 p-0 backdrop-blur-sm animate-seller-fade-in smd:items-center smd:bg-seller-navy-deep/50 smd:p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <form
        ref={modalRef}
        onSubmit={handleSubmit}
        className="w-full max-w-md overflow-hidden rounded-t-seller-2xl bg-white shadow-seller-modal animate-seller-sheet-up smd:rounded-seller-2xl smd:animate-seller-modal-in"
      >
        <div className={cn("h-1 w-full bg-gradient-to-r", isReject ? "from-seller-danger-600 to-seller-danger-500" : "from-seller-burgundy-700 to-seller-burgundy-500")} />
        <div className="px-5 pt-5 sm:px-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 id="reason-modal-title" className="text-lg font-black text-seller-navy">{title}</h2>
              <p id="reason-modal-desc" className="mt-1 truncate text-sm text-seller-text-secondary">
                {sellerName(seller)} · {sellerEmail(seller)}
              </p>
            </div>
            <button type="button" onClick={onClose} className="shrink-0 rounded-full p-1.5 text-seller-text-light transition hover:bg-seller-surface-muted hover:text-seller-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold" aria-label="Close dialog">
              <XIcon className="h-4 w-4" />
            </button>
          </div>

          <label className="mt-4 block">
            <span className="mb-1.5 block text-xs font-extrabold uppercase tracking-[0.14em] text-seller-text-light">
              Reason {minChars > 0 ? "(required)" : "(optional)"}
            </span>
            <textarea
              ref={textareaRef}
              value={reason}
              onChange={(e) => setReason(e.target.value.slice(0, REASON_MAX))}
              onBlur={() => setTouched(true)}
              rows={4}
              maxLength={REASON_MAX}
              aria-invalid={touched && tooShort}
              aria-describedby="reason-modal-help"
              placeholder={`Explain why you are performing this ${verb}…`}
              className={cn(
                "w-full resize-none rounded-seller-md border bg-white px-3 py-2.5 text-sm text-seller-text shadow-seller-xs focus:outline-none focus:ring-2",
                touched && tooShort
                  ? "border-seller-danger-300 focus:border-seller-danger-500 focus:ring-seller-danger-500/30"
                  : "border-seller-border focus:border-seller-gold-600 focus:ring-seller-gold-500/30"
              )}
            />
            <div id="reason-modal-help" className="mt-1 flex flex-wrap items-center justify-between gap-1 text-[11px] text-seller-text-light">
              <span>{minChars > 0 ? `The seller will receive this reason (min ${minChars} chars).` : "The seller will receive this reason."}</span>
              <span className={cn("tabular-nums", remaining <= 20 && "font-bold text-seller-warning-700", remaining <= 0 && "text-seller-danger-700")}>
                {reason.length}/{REASON_MAX}
              </span>
            </div>
            {touched && tooShort && (
              <p role="alert" className="mt-1 text-[11px] font-bold text-seller-danger-700">Please provide at least {minChars} characters.</p>
            )}
          </label>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2 border-t border-seller-border-light bg-seller-surface-soft/60 px-5 py-3 sm:px-6">
                    <button type="button" onClick={onClose} disabled={submitting} className="rounded-seller-md border border-seller-border bg-white px-3.5 py-2 text-xs font-bold text-seller-text-secondary transition hover:bg-seller-surface-hover disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2">
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || tooShort}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-seller-md border px-3.5 py-2 text-xs font-bold text-white shadow-seller-xs transition hover:shadow-seller-button-hover active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2",
              isReject
                ? "border-seller-danger-600/40 bg-gradient-to-br from-seller-danger-600 to-seller-danger-500"
                : "border-seller-burgundy-600/40 bg-gradient-to-br from-seller-burgundy-700 to-seller-burgundy-500"
            )}
          >
            {submitting && (
              <span aria-hidden="true" className="inline-block h-3.5 w-3.5 animate-seller-spinner rounded-full border-2 border-white/40 border-t-white" />
            )}
            {submitting ? "Submitting…" : `Confirm ${isReject ? "reject" : "suspend"}`}
          </button>
        </div>
      </form>
    </div>
  );
}

/* =========================================================
   TOAST
========================================================= */

function Toast({ toast, onClose }) {
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    if (!toast || hovered) return undefined;
    const duration = toast.kind === "error" ? 7000 : 4000;
    const t = setTimeout(onClose, duration);
    return () => clearTimeout(t);
  }, [toast, hovered, onClose]);

  if (!toast) return null;
  const isError = toast.kind === "error";

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
      className={cn(
        "fixed bottom-4 left-1/2 z-[100] flex w-[min(92vw,420px)] -translate-x-1/2 items-start gap-3 rounded-seller-lg border px-4 py-3 text-sm shadow-seller-modal animate-toast-in sm:bottom-6",
        isError
          ? "border-seller-danger-300 bg-seller-danger-50 text-seller-danger-800"
          : "border-seller-emerald-300 bg-seller-emerald-50 text-seller-emerald-800"
      )}
    >
      <span aria-hidden="true" className={cn("mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white", isError ? "bg-seller-danger-500" : "bg-seller-emerald-500")}>
        {isError ? "!" : "✓"}
      </span>
      <span className="flex-1 leading-relaxed">{toast.message}</span>
      <button
        type="button"
        onClick={onClose}
        className="rounded-full p-1 text-current/70 transition hover:bg-white/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current"
        aria-label="Dismiss notification"
      >
        <XIcon className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

/* =========================================================
   ICONS
========================================================= */

function SearchIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  );
}
function RefreshIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <polyline points="23 4 23 10 17 10" />
      <polyline points="1 20 1 14 7 14" />
      <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10" />
      <path d="M20.49 15a9 9 0 0 1-14.85 3.36L1 14" />
    </svg>
  );
}
function CheckIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}
function XIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}
function PauseIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <rect x="6" y="5" width="4" height="14" rx="1" />
      <rect x="14" y="5" width="4" height="14" rx="1" />
    </svg>
  );
}
function InboxIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <polyline points="22 12 16 12 14 15 10 15 8 12 2 12" />
      <path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
    </svg>
  );
}
function GridIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </svg>
  );
}
function TableIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M3 10h18M9 4v16" />
    </svg>
  );
}
function PagesIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="7" y="3" width="12" height="16" rx="1.5" />
      <path d="M7 7H5a1.5 1.5 0 0 0-1.5 1.5v10A1.5 1.5 0 0 0 5 20h9a1.5 1.5 0 0 0 1.5-1.5V17" />
    </svg>
  );
}