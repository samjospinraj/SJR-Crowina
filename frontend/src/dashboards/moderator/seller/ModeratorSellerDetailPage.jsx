"use strict";

/* =========================================================
   SJR CROWNIA
   MODERATOR SELLER DETAIL PAGE

   FILE:
   src/pages/moderator/ModeratorSellerDetailPage.jsx

   ROUTE:
   /moderator/sellers/:id

   BACKEND SHAPE (moderatorSellerController.getSeller):
   {
     success: true,
     data: { seller: {
       id, first_name, last_name, store_name, name, email, phone,
       role, status, email_verified, phone_verified, telegram_verified,
       verification_method, approved_at, approved_by,
       rejected_at, rejected_by, rejection_reason,
       suspended_at, suspended_by, suspension_reason,
       reactivated_at, reactivated_by,
       last_login_at, verified_at,
       created_at, updated_at, updated_by
     }}
   }

   All seller fields are snake_case. `normalizeSeller()` below
   converts them ONCE into a camelCase view so every child
   component reads the same shape.
========================================================= */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useNavigate, useParams } from "react-router-dom";

import {
  fetchModeratorSellerById,
  approveModeratorSeller,
  rejectModeratorSeller,
  suspendModeratorSeller,
  reactivateModeratorSeller,
  clearModeratorSellerDetailError,
  clearModeratorSellerMutationFeedback,
  selectModeratorSellerById,
  selectModeratorSellerDetailLoading,
  selectModeratorSellerDetailError,
  selectModeratorSellerMutationLoading,
  selectModeratorSellerLastMutationError,
  selectModeratorSellerLastMutationSuccess,
} from "../../../redux/moderator/slices/moderatorSellerSlice";

/* =========================================================
   CONSTANTS
========================================================= */

const REASON_MAX = 500;
const REASON_MIN_SUSPEND = 10;

const TABS = Object.freeze([
  { key: "overview", label: "Overview" },
  { key: "products", label: "Products" },
  { key: "orders",   label: "Orders" },
  { key: "reviews",  label: "Reviews" },
  { key: "audit",    label: "Audit log" },
]);

const STATUS_META = Object.freeze({
  pending:   { label: "Pending",   tone: "warning",  dot: "bg-seller-warning-500"  },
  approved:  { label: "Approved",  tone: "success",  dot: "bg-seller-emerald-500"  },
  rejected:  { label: "Rejected",  tone: "danger",   dot: "bg-seller-danger-500"   },
  suspended: { label: "Suspended", tone: "burgundy", dot: "bg-seller-burgundy-500" },
  inactive:  { label: "Inactive",  tone: "neutral",  dot: "bg-seller-gray-400"     },
});

const STATUS_ACCENT = Object.freeze({
  pending:   "from-seller-warning-600 via-seller-warning-500 to-seller-warning-300",
  approved:  "from-seller-emerald-700 via-seller-emerald-500 to-seller-emerald-300",
  rejected:  "from-seller-danger-600 via-seller-danger-500 to-seller-danger-300",
  suspended: "from-seller-burgundy-700 via-seller-burgundy-500 to-seller-burgundy-300",
  inactive:  "from-seller-gray-400 via-seller-gray-300 to-seller-gray-200",
});

/* =========================================================
   HELPERS
========================================================= */

const cn = (...parts) => parts.filter(Boolean).join(" ");

const normalizeStatus = (raw) => String(raw || "").trim().toLowerCase();

/* Convert snake_case & null-safe strings. */
function str(value) {
  if (value === null || value === undefined) return "";
  return String(value).trim();
}

function formatDate(value) {
  if (!value) return "—";
  try {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleDateString(undefined, {
      year: "numeric", month: "short", day: "numeric",
    });
  } catch { return "—"; }
}

function formatDateTime(value) {
  if (!value) return "—";
  try {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleString(undefined, {
      year: "numeric", month: "short", day: "numeric",
      hour: "2-digit", minute: "2-digit",
    });
  } catch { return "—"; }
}

function formatRelative(value) {
  if (!value) return "—";
  const t = new Date(value).getTime();
  if (!Number.isFinite(t)) return "—";
  const diff = Date.now() - t;
  if (diff < 0) return "just now";
  const sec = Math.floor(diff / 1000);
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const days = Math.floor(hr / 24);
  if (days < 7) return `${days}d ago`;
  return formatDate(value);
}

const formatNumber = (n) => {
  const num = Number(n);
  if (!Number.isFinite(num)) return "0";
  return num.toLocaleString("en-IN");
};

const safeArray = (v) => (Array.isArray(v) ? v : []);

/**
 * Turn the raw seller row into a single shape the rest of
 * this page reads. Keeps both naming conventions so the page
 * works against this backend AND a camelCase variant.
 */
function normalizeSeller(raw) {
  if (!raw || typeof raw !== "object") return null;

  const firstName = str(raw.first_name) || str(raw.firstName);
  const lastName  = str(raw.last_name)  || str(raw.lastName);
  const fullNameFromParts = [firstName, lastName].filter(Boolean).join(" ").trim();

  const storeName   = str(raw.store_name)   || str(raw.storeName)   || str(raw.businessName);
  const explicitName = str(raw.name) || str(raw.fullName) || str(raw.full_name);
  const displayName = explicitName || fullNameFromParts || storeName || str(raw.email) || "Unnamed seller";

  const status = normalizeStatus(raw.status || raw.sellerStatus) || "inactive";

  return {
    /* --- identity --- */
    id: raw.id ?? raw.sellerId ?? raw._id ?? null,
    firstName,
    lastName,
    storeName,
    name: displayName,
    email: str(raw.email),
    phone: str(raw.phone),

    /* --- state --- */
    role: str(raw.role) || "seller",
    status,

    /* --- verification --- */
    emailVerified:    Boolean(raw.email_verified    ?? raw.emailVerified),
    phoneVerified:    Boolean(raw.phone_verified    ?? raw.phoneVerified),
    telegramVerified: Boolean(raw.telegram_verified ?? raw.telegramVerified),
    verificationMethod: str(raw.verification_method ?? raw.verificationMethod),
    verifiedAt: raw.verified_at ?? raw.verifiedAt ?? null,

    /* --- audit timestamps + actors --- */
    approvedAt:  raw.approved_at  ?? raw.approvedAt  ?? null,
    approvedBy:  raw.approved_by  ?? raw.approvedBy  ?? null,
    rejectedAt:  raw.rejected_at  ?? raw.rejectedAt  ?? null,
    rejectedBy:  raw.rejected_by  ?? raw.rejectedBy  ?? null,
    rejectionReason: str(raw.rejection_reason ?? raw.rejectionReason),
    suspendedAt: raw.suspended_at ?? raw.suspendedAt ?? null,
    suspendedBy: raw.suspended_by ?? raw.suspendedBy ?? null,
    suspensionReason: str(raw.suspension_reason ?? raw.suspensionReason),
    reactivatedAt: raw.reactivated_at ?? raw.reactivatedAt ?? null,
    reactivatedBy: raw.reactivated_by ?? raw.reactivatedBy ?? null,

    /* --- login + lifecycle --- */
    lastLoginAt: raw.last_login_at ?? raw.lastLoginAt ?? null,
    createdAt:   raw.created_at    ?? raw.createdAt   ?? null,
    updatedAt:   raw.updated_at    ?? raw.updatedAt   ?? null,
    updatedBy:   raw.updated_by    ?? raw.updatedBy   ?? null,

    /* --- related collections (optional) --- */
    products:    safeArray(raw.products    ?? raw.productList),
    orders:      safeArray(raw.orders      ?? raw.orderList),
    reviews:     safeArray(raw.reviews     ?? raw.reviewList),
    auditEvents: safeArray(raw.auditEvents ?? raw.auditLog ?? raw.history),

    /* --- preserve anything else --- */
    _raw: raw,
  };
}

function sellerInitials(name) {
  const source = str(name);
  if (!source) return "M";
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return source.slice(0, 2).toUpperCase();
}

/* The "reason" the moderator should see for the current state. */
function reasonForSeller(seller) {
  if (!seller) return "";
  if (seller.status === "rejected") return seller.rejectionReason || "";
  if (seller.status === "suspended") return seller.suspensionReason || "";
  return seller.rejectionReason || seller.suspensionReason || "";
}

/* =========================================================
   PAGE
========================================================= */

export default function ModeratorSellerDetailPage() {
  const { id: rawId } = useParams();
  const id = rawId ? String(rawId) : null;
  const dispatch = useDispatch();
  const navigate = useNavigate();

  /* ------- store ------- */
  const rawSeller = useSelector((s) => selectModeratorSellerById(s, id));
  const loading = useSelector((s) => selectModeratorSellerDetailLoading(s, id));
  const detailError = useSelector((s) => selectModeratorSellerDetailError(s, id));
  const lastMutationError = useSelector(selectModeratorSellerLastMutationError);
  const lastMutationSuccess = useSelector(selectModeratorSellerLastMutationSuccess);

  /* ------- per-action loading ------- */
  const approving = useSelector((s) => selectModeratorSellerMutationLoading(s, "approve", id));
  const rejecting = useSelector((s) => selectModeratorSellerMutationLoading(s, "reject", id));
  const suspending = useSelector((s) => selectModeratorSellerMutationLoading(s, "suspend", id));
  const reactivating = useSelector((s) => selectModeratorSellerMutationLoading(s, "reactivate", id));
  const busy = approving || rejecting || suspending || reactivating;

  /* ------- local state ------- */
  const [activeTab, setActiveTab] = useState("overview");
  const [reasonModal, setReasonModal] = useState(null);
  const [toast, setToast] = useState(null);

  /* ------- normalize once ------- */
  const seller = useMemo(() => normalizeSeller(rawSeller), [rawSeller]);

  /* ------- fetch on mount / id change ------- */
  useEffect(() => {
    if (!id) return;
    dispatch(fetchModeratorSellerById(id));
  }, [dispatch, id]);

  /* ------- feedback → toast ------- */
  useEffect(() => {
    if (lastMutationSuccess) {
      setToast({
        kind: "success",
        message:
          lastMutationSuccess.message ||
          `Seller ${lastMutationSuccess.action}d successfully.`,
      });
      dispatch(clearModeratorSellerMutationFeedback());
    }
  }, [lastMutationSuccess, dispatch]);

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

  /* ------- actions ------- */
  const handleApprove = useCallback(() => {
    if (!id) return;
    dispatch(approveModeratorSeller(id));
  }, [dispatch, id]);

  const handleReactivate = useCallback(() => {
    if (!id) return;
    dispatch(reactivateModeratorSeller(id));
  }, [dispatch, id]);

  const openReasonModal = useCallback((action) => {
    setReasonModal({ action });
  }, []);

  const closeReasonModal = useCallback(() => setReasonModal(null), []);

  const submitReason = useCallback(
    (reason) => {
      if (!reasonModal || !id) return Promise.resolve();
      const { action } = reasonModal;
      const promise =
        action === "reject"
          ? dispatch(rejectModeratorSeller({ id, reason }))
          : dispatch(suspendModeratorSeller({ id, reason }));

      return Promise.resolve(promise)
        .unwrap()
        .then(() => closeReasonModal())
        .catch(() => {});
    },
    [reasonModal, id, dispatch, closeReasonModal]
  );

  const retry = useCallback(() => {
    if (!id) return;
    dispatch(clearModeratorSellerDetailError(id));
    dispatch(fetchModeratorSellerById(id));
  }, [dispatch, id]);

  /* ------- derived ------- */
  const status = seller?.status || "inactive";
  const meta = STATUS_META[status] || STATUS_META.inactive;
  const accent = STATUS_ACCENT[status] || STATUS_ACCENT.inactive;

  const counts = useMemo(() => {
    if (!seller) return { products: 0, orders: 0, reviews: 0, audit: 0 };
    return {
      products: seller.products.length,
      orders:   seller.orders.length,
      reviews:  seller.reviews.length,
      audit:    seller.auditEvents.length,
    };
  }, [seller]);

  /* =========================================================
     RENDER STATES
  ========================================================= */

  if (!id) {
    return (
      <PageFrame>
        <ErrorBlock
          title="No seller selected"
          message="Open a seller from the list to see their details."
          actionLabel="Back to sellers"
          onAction={() => navigate("/moderator/sellers")}
        />
      </PageFrame>
    );
  }

  if (loading && !seller) {
    return (
      <PageFrame>
        <DetailSkeleton />
      </PageFrame>
    );
  }

  if (detailError && !seller) {
    return (
      <PageFrame>
        <ErrorBlock
          title="Couldn’t load this seller"
          message={detailError.message || "Something went wrong while fetching the seller."}
          actionLabel="Try again"
          onAction={retry}
          secondaryLabel="Back to sellers"
          onSecondary={() => navigate("/moderator/sellers")}
        />
      </PageFrame>
    );
  }

  if (!seller) {
    return (
      <PageFrame>
        <ErrorBlock
          title="Seller not found"
          message="This seller may have been removed or you don’t have access."
          actionLabel="Back to sellers"
          onAction={() => navigate("/moderator/sellers")}
        />
      </PageFrame>
    );
  }

  /* =========================================================
     MAIN RENDER
  ========================================================= */

  return (
    <PageFrame>
      <div className="mx-auto w-full max-w-[1400px] flex flex-col gap-4 sm:gap-5 md:gap-6 animate-seller-fade-in">

        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[11px] text-seller-text-light">
          <Link
            to="/moderator"
            className="rounded-md px-1 py-0.5 font-semibold text-seller-text-secondary hover:bg-seller-navy-soft/60 hover:text-seller-navy transition-colors"
          >
            Dashboard
          </Link>
          <span aria-hidden="true" className="text-seller-border-dark/60">/</span>
          <Link
            to="/moderator/sellers"
            className="rounded-md px-1 py-0.5 font-semibold text-seller-text-secondary hover:bg-seller-navy-soft/60 hover:text-seller-navy transition-colors"
          >
            Sellers
          </Link>
          <span aria-hidden="true" className="text-seller-border-dark/60">/</span>
          <span className="rounded-md bg-seller-navy/5 px-1.5 py-0.5 font-bold text-seller-navy truncate max-w-[200px]">
            {seller.name}
          </span>
        </nav>

        {/* HERO */}
        <header className="relative overflow-hidden rounded-seller-2xl bg-gradient-to-br from-seller-navy-deep via-seller-navy to-seller-navy-light px-4 2xs:px-5 sm:px-6 md:px-8 py-5 sm:py-6 md:py-7 shadow-seller-luxury animate-seller-fade-up">
          <span
            aria-hidden="true"
            className={cn("absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r", accent)}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full border border-seller-gold/25 opacity-70 animate-seller-bg-pulse"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 -left-10 h-56 w-56 rounded-full bg-seller-gold/10 blur-2xl animate-seller-bg-one"
          />

          <div className="relative flex flex-col gap-4 smd:flex-row smd:items-start smd:justify-between">
            <div className="flex items-start gap-3 smd:gap-4 min-w-0">
              <div className="relative shrink-0">
                <div className="flex h-14 w-14 2xs:h-16 2xs:w-16 items-center justify-center rounded-seller-xl bg-gradient-to-br from-seller-gold to-seller-gold-light text-seller-navy-deep text-lg 2xs:text-xl font-black shadow-seller-gold ring-2 ring-white/20">
                  {sellerInitials(seller.name)}
                </div>
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute -bottom-1 -right-1 inline-block h-3.5 w-3.5 rounded-full border-2 border-seller-navy-deep",
                    meta.dot
                  )}
                />
              </div>

              <div className="min-w-0">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.28em] text-seller-gold-light">
                  {meta.label} seller
                </p>
                <h1 className="mt-0.5 truncate text-xl 2xs:text-2xl sm:text-3xl md:text-4xl font-black tracking-tight text-white drop-shadow-sm">
                  {seller.name}
                </h1>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/70">
                  <span className="inline-flex items-center gap-1 truncate">
                    {seller.email}
                    <VerifiedDot ok={seller.emailVerified} />
                  </span>
                  {seller.phone && (
                    <>
                      <span aria-hidden="true" className="text-white/30">·</span>
                      <span className="inline-flex items-center gap-1 truncate">
                        {seller.phone}
                        <VerifiedDot ok={seller.phoneVerified} />
                      </span>
                    </>
                  )}
                  <span aria-hidden="true" className="text-white/30">·</span>
                  <span className="truncate">Joined {formatDate(seller.createdAt)}</span>
                </div>
              </div>
            </div>

            {/* Desktop actions */}
            <div className="hidden smd:flex flex-wrap items-center gap-2">
              <HeroActions
                status={status}
                busy={busy}
                approving={approving}
                rejecting={rejecting}
                suspending={suspending}
                reactivating={reactivating}
                onApprove={handleApprove}
                onReject={() => openReasonModal("reject")}
                onSuspend={() => openReasonModal("suspend")}
                onReactivate={handleReactivate}
              />
            </div>
          </div>
        </header>

        {/* BODY: 2-column on xl+ */}
        <div className="grid grid-cols-1 gap-4 sm:gap-5 md:gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
          {/* LEFT: tabs + tab content */}
          <div className="min-w-0 flex flex-col gap-4">
            <TabBar value={activeTab} onChange={setActiveTab} counts={counts} />
            <TabContent tab={activeTab} seller={seller} />
          </div>

          {/* RIGHT: summary + activity */}
          <aside className="flex flex-col gap-4">
            <SummaryCard seller={seller} status={status} />
            <ActionsCard
              status={status}
              busy={busy}
              approving={approving}
              rejecting={rejecting}
              suspending={suspending}
              reactivating={reactivating}
              onApprove={handleApprove}
              onReject={() => openReasonModal("reject")}
              onSuspend={() => openReasonModal("suspend")}
              onReactivate={handleReactivate}
            />
            <RecentActivityCard seller={seller} />
          </aside>
        </div>

        {/* Mobile sticky action bar */}
        <MobileActionBar
          status={status}
          busy={busy}
          approving={approving}
          rejecting={rejecting}
          suspending={suspending}
          reactivating={reactivating}
          onApprove={handleApprove}
          onReject={() => openReasonModal("reject")}
          onSuspend={() => openReasonModal("suspend")}
          onReactivate={handleReactivate}
        />
      </div>

      <ReasonModal
        open={Boolean(reasonModal)}
        action={reasonModal?.action}
        seller={seller}
        onClose={closeReasonModal}
        onSubmit={submitReason}
      />

      <Toast toast={toast} onClose={() => setToast(null)} />
    </PageFrame>
  );
}

/* =========================================================
   PAGE FRAME
========================================================= */

function PageFrame({ children }) {
  return (
    <div className="seller-product-studio min-h-dvh w-full">
      <div className="mx-auto w-full px-3 2xs:px-4 xs:px-4 sm:px-5 smd:px-6 md:px-8 lg:px-10 xl:px-12 2xl:px-14 pb-24 smd:pb-16 pt-4 sm:pt-6">
        {children}
      </div>
    </div>
  );
}

/* =========================================================
   HERO ACTIONS
========================================================= */

function HeroActions({
  status, busy, approving, rejecting, suspending, reactivating,
  onApprove, onReject, onSuspend, onReactivate,
}) {
  return (
    <>
      {status === "pending" && (
        <>
          <HeroBtn tone="success" loading={approving} disabled={busy} onClick={onApprove} icon={<CheckIcon className="h-4 w-4" />}>
            Approve
          </HeroBtn>
          <HeroBtn tone="danger" loading={rejecting} disabled={busy} onClick={onReject} icon={<XIcon className="h-4 w-4" />}>
            Reject
          </HeroBtn>
        </>
      )}
      {status === "approved" && (
        <HeroBtn tone="burgundy" loading={suspending} disabled={busy} onClick={onSuspend} icon={<PauseIcon className="h-4 w-4" />}>
          Suspend
        </HeroBtn>
      )}
      {(status === "suspended" || status === "rejected") && (
        <HeroBtn tone="gold" loading={reactivating} disabled={busy} onClick={onReactivate} icon={<RefreshIcon className="h-4 w-4" />}>
          Reactivate
        </HeroBtn>
      )}
    </>
  );
}

function HeroBtn({ tone = "navy", icon, loading, disabled, onClick, children }) {
  const toneMap = {
    gold:     "border-seller-gold/60 bg-gradient-to-br from-seller-gold to-seller-gold-light text-seller-navy-deep hover:shadow-seller-gold-lg",
    success:  "border-seller-emerald-300/40 bg-seller-emerald-600 text-white hover:bg-seller-emerald-500",
    danger:   "border-seller-danger-300/40 bg-seller-danger-600 text-white hover:bg-seller-danger-500",
    burgundy: "border-seller-burgundy-300/40 bg-seller-burgundy-700 text-white hover:bg-seller-burgundy-600",
    navy:     "border-white/20 bg-white/10 text-white hover:bg-white/20",
  };
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || loading}
      className={cn(
        "inline-flex items-center gap-2 rounded-seller-md border px-3.5 py-2 text-xs font-bold shadow-seller-xs transition-all duration-200 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2 focus-visible:ring-offset-seller-navy-deep",
        toneMap[tone] || toneMap.navy
      )}
    >
      {loading ? (
        <span aria-hidden="true" className="inline-block h-3.5 w-3.5 animate-seller-spinner rounded-full border-2 border-white/40 border-t-white" />
      ) : (
        icon
      )}
      <span>{children}</span>
    </button>
  );
}

/* =========================================================
   TABS
========================================================= */

function TabBar({ value, onChange, counts }) {
  const tablistRef = useRef(null);

  const onKeyDown = (e) => {
    const idx = TABS.findIndex((t) => t.key === value);
    if (idx < 0) return;
    const move = (next) => {
      onChange(next);
      setTimeout(
        () => tablistRef.current?.querySelector(`[data-tab="${next}"]`)?.focus(),
        0
      );
    };
    if (e.key === "ArrowRight") { e.preventDefault(); move(TABS[(idx + 1) % TABS.length].key); }
    if (e.key === "ArrowLeft")  { e.preventDefault(); move(TABS[(idx - 1 + TABS.length) % TABS.length].key); }
    if (e.key === "Home")       { e.preventDefault(); move(TABS[0].key); }
    if (e.key === "End")        { e.preventDefault(); move(TABS[TABS.length - 1].key); }
  };

  return (
    <div
      role="tablist"
      aria-label="Seller details tabs"
      ref={tablistRef}
      onKeyDown={onKeyDown}
      className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {TABS.map((tab) => {
        const active = value === tab.key;
        const count = counts[tab.key];
        return (
          <button
            key={tab.key}
            data-tab={tab.key}
            type="button"
            role="tab"
            aria-selected={active}
            aria-controls={`panel-${tab.key}`}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(tab.key)}
            className={cn(
              "shrink-0 inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-bold transition-all duration-200 sm:text-sm",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2",
              active
                ? "border-seller-gold bg-gradient-to-br from-seller-gold to-seller-gold-light text-seller-navy-deep shadow-seller-gold"
                : "border-seller-border bg-white/80 text-seller-text-secondary hover:border-seller-gold/60 hover:bg-seller-surface-hover hover:text-seller-navy"
            )}
          >
            <span>{tab.label}</span>
            {typeof count === "number" && count > 0 && (
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[10px] font-extrabold leading-none tabular-nums",
                  active
                    ? "bg-seller-navy-deep/15 text-seller-navy-deep"
                    : "bg-seller-surface-muted text-seller-text-light"
                )}
              >
                {count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/* =========================================================
   TAB CONTENT
========================================================= */

function TabContent({ tab, seller }) {
  if (tab === "overview") return <OverviewTab seller={seller} />;
  if (tab === "products") return <RelatedListTab kind="products" seller={seller} />;
  if (tab === "orders")   return <RelatedListTab kind="orders" seller={seller} />;
  if (tab === "reviews")  return <RelatedListTab kind="reviews" seller={seller} />;
  if (tab === "audit")    return <AuditTab seller={seller} />;
  return null;
}

/* -------- OVERVIEW -------- */

function OverviewTab({ seller }) {
  const reason = reasonForSeller(seller);

  const profileFields = [
    { label: "Seller ID",     value: seller.id ?? "—", mono: true },
    { label: "Full name",     value: seller.name },
    { label: "Store name",    value: seller.storeName || "—" },
    { label: "Email",         value: seller.email || "—", verified: seller.emailVerified },
    { label: "Phone",         value: seller.phone || "—", verified: seller.phoneVerified },
    { label: "Role",          value: seller.role },
    { label: "Verification",  value: seller.verificationMethod || "—" },
    { label: "Joined",        value: formatDate(seller.createdAt) },
    { label: "Last login",    value: seller.lastLoginAt ? formatDateTime(seller.lastLoginAt) : "—" },
    { label: "Last updated",  value: seller.updatedAt ? formatDateTime(seller.updatedAt) : "—" },
  ];

  const auditFields = [
    { label: "Approved",   at: seller.approvedAt,  by: seller.approvedBy },
    { label: "Rejected",   at: seller.rejectedAt,  by: seller.rejectedBy },
    { label: "Suspended",  at: seller.suspendedAt, by: seller.suspendedBy },
    { label: "Reactivated", at: seller.reactivatedAt, by: seller.reactivatedBy },
    { label: "Verified",   at: seller.verifiedAt,  by: null },
  ].filter((f) => f.at || f.by);

  return (
    <div
      id="panel-overview"
      role="tabpanel"
      aria-labelledby="tab-overview"
      className="flex flex-col gap-4 animate-seller-content-reveal"
    >
      {/* Reason — shown for rejection/suspension with an honest empty state */}
      {(seller.status === "rejected" || seller.status === "suspended") && (
        <section className="rounded-seller-xl border border-seller-border bg-white p-4 shadow-seller-xs sm:p-5">
          <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-seller-text-light">
            {seller.status === "rejected" ? "Rejection reason" : "Suspension reason"}
          </p>
          {reason ? (
            <p className="mt-1.5 text-sm leading-relaxed text-seller-text-secondary">
              {reason}
            </p>
          ) : (
            <p className="mt-1.5 text-sm italic text-seller-text-light">
              No reason recorded.
            </p>
          )}
        </section>
      )}

      {/* Profile */}
      <section className="rounded-seller-xl border border-seller-border bg-white p-4 shadow-seller-xs sm:p-5">
        <h2 className="mb-3 text-sm font-bold text-seller-text sm:text-[0.95rem]">
          Profile information
        </h2>
        <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
          {profileFields.map((f) => (
            <div key={f.label} className="min-w-0">
              <dt className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-seller-text-light">
                {f.label}
              </dt>
              <dd
                className={cn(
                  "mt-0.5 flex items-center gap-1.5 truncate text-sm font-semibold text-seller-text",
                  f.mono && "font-mono text-xs"
                )}
                title={String(f.value ?? "")}
              >
                <span className="truncate">
                  {f.value === null || f.value === undefined || f.value === ""
                    ? "—"
                    : String(f.value)}
                </span>
                {f.verified !== undefined && <VerifiedDot ok={f.verified} />}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Verification summary */}
      <section className="rounded-seller-xl border border-seller-border bg-white p-4 shadow-seller-xs sm:p-5">
        <h2 className="mb-3 text-sm font-bold text-seller-text sm:text-[0.95rem]">
          Verification
        </h2>
        <ul className="flex flex-wrap gap-2">
          <VerificationBadge label="Email"  ok={seller.emailVerified} />
          <VerificationBadge label="Phone"  ok={seller.phoneVerified} />
          <VerificationBadge label="Telegram" ok={seller.telegramVerified} />
        </ul>
      </section>

      {/* Audit timestamps */}
      {auditFields.length > 0 && (
        <section className="rounded-seller-xl border border-seller-border bg-white p-4 shadow-seller-xs sm:p-5">
          <h2 className="mb-3 text-sm font-bold text-seller-text sm:text-[0.95rem]">
            Lifecycle
          </h2>
          <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
            {auditFields.map((f) => (
              <div key={f.label} className="min-w-0">
                <dt className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-seller-text-light">
                  {f.label}
                </dt>
                <dd className="mt-0.5 text-sm font-semibold text-seller-text">
                  {formatDateTime(f.at)}
                  {f.by && (
                    <span className="ml-1.5 text-[11px] font-normal text-seller-text-light">
                      by {f.by}
                    </span>
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </div>
  );
}

/* -------- PRODUCTS / ORDERS / REVIEWS -------- */

function RelatedListTab({ kind, seller }) {
  const items = seller?.[kind] || [];

  const labels = {
    products: { title: "Products", empty: "No products yet.", cols: ["Product", "SKU", "Price", "Status"] },
    orders:   { title: "Orders",   empty: "No orders yet.",   cols: ["Order", "Customer", "Amount", "Status"] },
    reviews:  { title: "Reviews",  empty: "No reviews yet.",  cols: ["Reviewer", "Rating", "Comment", "When"] },
  };
  const meta = labels[kind];

  return (
    <section
      id={`panel-${kind}`}
      role="tabpanel"
      aria-labelledby={`tab-${kind}`}
      className="rounded-seller-xl border border-seller-border bg-white shadow-seller-xs animate-seller-content-reveal"
    >
      <header className="flex items-center justify-between border-b border-seller-border-light px-4 py-3 sm:px-5">
        <h2 className="text-sm font-bold text-seller-text sm:text-[0.95rem]">
          {meta.title}
        </h2>
        <span className="rounded-full bg-seller-surface-muted px-2 py-0.5 text-[10px] font-extrabold text-seller-text-light tabular-nums">
          {items.length}
        </span>
      </header>

      {items.length === 0 ? (
        <div role="status" className="px-4 py-10 text-center text-sm text-seller-text-light sm:py-12">
          {meta.empty}
        </div>
      ) : (
        <div className="overflow-x-auto seller-scrollable">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead>
              <tr className="border-b border-seller-border-light bg-seller-surface-soft">
                {meta.cols.map((c) => (
                  <th key={c} scope="col" className="px-4 py-2.5 text-[10px] font-extrabold uppercase tracking-[0.14em] text-seller-text-light">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.map((row, i) => (
                <tr
                  key={row?.id ?? i}
                  className={cn(
                    "border-b border-seller-border-light last:border-0",
                    i % 2 === 1 ? "bg-seller-surface-soft/40" : "bg-white",
                    "hover:bg-seller-gold-50/40 transition-colors"
                  )}
                >
                  {kind === "products" && (
                    <>
                      <td className="px-4 py-3 font-semibold text-seller-text">{row?.title || row?.name || "—"}</td>
                      <td className="px-4 py-3 font-mono text-xs text-seller-text-light">{row?.sku || "—"}</td>
                      <td className="px-4 py-3 text-xs text-seller-text-secondary">₹{formatNumber(row?.price ?? row?.amount ?? 0)}</td>
                      <td className="px-4 py-3"><MiniStatus status={row?.status} /></td>
                    </>
                  )}
                  {kind === "orders" && (
                    <>
                      <td className="px-4 py-3 font-mono text-xs text-seller-text">{row?.orderNumber || row?.code || `#${row?.id ?? i}`}</td>
                      <td className="px-4 py-3 text-xs text-seller-text-secondary">{row?.customerName || row?.customer?.name || "—"}</td>
                      <td className="px-4 py-3 text-xs text-seller-text-secondary">₹{formatNumber(row?.total ?? row?.amount ?? 0)}</td>
                      <td className="px-4 py-3"><MiniStatus status={row?.status} /></td>
                    </>
                  )}
                  {kind === "reviews" && (
                    <>
                      <td className="px-4 py-3 text-xs text-seller-text">{row?.customerName || row?.reviewer || "—"}</td>
                      <td className="px-4 py-3 text-xs text-seller-warning-700 font-bold">{row?.rating ?? "—"} ★</td>
                      <td className="px-4 py-3 text-xs text-seller-text-secondary max-w-[280px] truncate" title={row?.comment || row?.body || ""}>
                        {row?.comment || row?.body || "—"}
                      </td>
                      <td className="px-4 py-3 text-xs text-seller-text-light">{formatRelative(row?.createdAt || row?.created_at)}</td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/* -------- AUDIT -------- */

function AuditTab({ seller }) {
  const events = seller.auditEvents || [];

  return (
    <section
      id="panel-audit"
      role="tabpanel"
      aria-labelledby="tab-audit"
      className="rounded-seller-xl border border-seller-border bg-white shadow-seller-xs animate-seller-content-reveal"
    >
      <header className="flex items-center justify-between border-b border-seller-border-light px-4 py-3 sm:px-5">
        <h2 className="text-sm font-bold text-seller-text sm:text-[0.95rem]">Audit log</h2>
        <span className="rounded-full bg-seller-surface-muted px-2 py-0.5 text-[10px] font-extrabold text-seller-text-light tabular-nums">
          {events.length}
        </span>
      </header>

      {events.length === 0 ? (
        <div role="status" className="px-4 py-10 text-center text-sm text-seller-text-light sm:py-12">
          No audit events for this seller yet.
        </div>
      ) : (
        <ul className="relative px-4 py-4 sm:px-5">
          <span aria-hidden="true" className="absolute left-[22px] top-6 bottom-6 w-px bg-seller-border-light sm:left-[26px]" />
          {events.map((e, i) => (
            <li key={e?.id ?? i} className="relative flex gap-3 py-2.5">
              <span
                aria-hidden="true"
                className="mt-1.5 z-10 flex h-2 w-2 shrink-0 rounded-full bg-seller-navy ring-4 ring-white"
              />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-seller-text">
                  <span className="font-bold text-seller-navy">{e?.actor || "System"}</span>{" "}
                  {e?.action || e?.verb || "performed"}{" "}
                  {e?.target && <span className="text-seller-text-secondary">{e.target}</span>}
                </p>
                <p className="mt-0.5 text-[10px] font-medium text-seller-text-faint">
                  {formatDateTime(e?.createdAt || e?.at || e?.timestamp)} · {formatRelative(e?.createdAt || e?.at || e?.timestamp)}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* =========================================================
   SIDE CARDS
========================================================= */

function SummaryCard({ seller, status }) {
  const rows = [
    { label: "Status",     value: <StatusChip status={status} /> },
    { label: "Joined",     value: formatDate(seller.createdAt) },
    { label: "Last login", value: seller.lastLoginAt ? formatRelative(seller.lastLoginAt) : "—" },
    { label: "Products",   value: formatNumber(seller.products.length) },
    { label: "Orders",     value: formatNumber(seller.orders.length) },
    { label: "Reviews",    value: formatNumber(seller.reviews.length) },
  ];
  return (
    <section className="rounded-seller-xl border border-seller-border bg-white p-4 shadow-seller-xs">
      <h2 className="mb-3 text-sm font-bold text-seller-text">Summary</h2>
      <dl className="space-y-2.5">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center justify-between gap-3">
            <dt className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-seller-text-light">
              {r.label}
            </dt>
            <dd className="text-xs font-semibold text-seller-text">{r.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function ActionsCard({
  status, busy, approving, rejecting, suspending, reactivating,
  onApprove, onReject, onSuspend, onReactivate,
}) {
  return (
    <section className="rounded-seller-xl border border-seller-border bg-white p-4 shadow-seller-xs">
      <h2 className="mb-3 text-sm font-bold text-seller-text">Actions</h2>
      <div className="flex flex-col gap-2">
        <SideAction status={status} kind="approve" loading={approving} busy={busy} onClick={onApprove} />
        <SideAction status={status} kind="reject"  loading={rejecting}  busy={busy} onClick={onReject} />
        <SideAction status={status} kind="suspend" loading={suspending} busy={busy} onClick={onSuspend} />
        <SideAction status={status} kind="reactivate" loading={reactivating} busy={busy} onClick={onReactivate} />
        <Link
          to="/moderator/sellers"
          className="mt-1 inline-flex items-center justify-center gap-1.5 rounded-seller-md border border-seller-border bg-white px-3 py-2 text-xs font-bold text-seller-text-secondary transition hover:bg-seller-surface-hover hover:text-seller-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2"
        >
          Back to sellers
        </Link>
      </div>
    </section>
  );
}

function SideAction({ status, kind, loading, busy, onClick }) {
  const config = {
    approve: {
      showFor: ["pending"],
      tone: "border-seller-emerald-600/40 bg-seller-emerald-600 text-white hover:bg-seller-emerald-500",
      label: "Approve seller",
      icon: <CheckIcon className="h-3.5 w-3.5" />,
    },
    reject: {
      showFor: ["pending"],
      tone: "border-seller-danger-600/40 bg-seller-danger-600 text-white hover:bg-seller-danger-500",
      label: "Reject seller",
      icon: <XIcon className="h-3.5 w-3.5" />,
    },
    suspend: {
      showFor: ["approved"],
      tone: "border-seller-burgundy-600/40 bg-seller-burgundy-700 text-white hover:bg-seller-burgundy-600",
      label: "Suspend seller",
      icon: <PauseIcon className="h-3.5 w-3.5" />,
    },
    reactivate: {
      showFor: ["rejected", "suspended"],
      tone: "border-seller-navy/40 bg-seller-navy text-white hover:bg-seller-navy-light",
      label: "Reactivate seller",
      icon: <RefreshIcon className="h-3.5 w-3.5" />,
    },
  }[kind];

  if (!config || !config.showFor.includes(status)) return null;

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-seller-md border px-3 py-2 text-xs font-bold shadow-seller-xs transition-all duration-200 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2",
        config.tone
      )}
    >
      {loading ? (
        <span aria-hidden="true" className="inline-block h-3.5 w-3.5 animate-seller-spinner rounded-full border-2 border-white/40 border-t-white" />
      ) : (
        config.icon
      )}
      {config.label}
    </button>
  );
}

function RecentActivityCard({ seller }) {
  const events = (seller.auditEvents || []).slice(0, 4);
  return (
    <section className="rounded-seller-xl border border-seller-border bg-white p-4 shadow-seller-xs">
      <h2 className="mb-3 text-sm font-bold text-seller-text">Recent activity</h2>
      {events.length === 0 ? (
        <p className="text-xs text-seller-text-light">No activity yet.</p>
      ) : (
        <ul className="space-y-2.5">
          {events.map((e, i) => (
            <li key={e?.id ?? i} className="flex gap-2.5">
              <span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-seller-gold" />
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-seller-text">
                  {e?.action || e?.verb || "Event"}
                </p>
                <p className="text-[10px] text-seller-text-light">
                  {formatRelative(e?.createdAt || e?.at || e?.timestamp)}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* =========================================================
   MOBILE ACTION BAR
========================================================= */

function MobileActionBar({
  status, busy, approving, rejecting, suspending, reactivating,
  onApprove, onReject, onSuspend, onReactivate,
}) {
  const showApprove = status === "pending";
  const showReject = status === "pending";
  const showSuspend = status === "approved";
  const showReactivate = status === "suspended" || status === "rejected";

  if (!showApprove && !showReject && !showSuspend && !showReactivate) return null;

  return (
    <div
      className="smd:hidden fixed bottom-0 inset-x-0 z-40 border-t border-seller-border-light bg-white/95 backdrop-blur-xl px-3 py-2 seller-safe-bottom"
      style={{ paddingBottom: "max(0.5rem, env(safe-area-inset-bottom))" }}
    >
      <div className="mx-auto flex max-w-[640px] gap-2">
        {showApprove && (
          <MobileBtn tone="success" loading={approving} disabled={busy} onClick={onApprove} icon={<CheckIcon className="h-4 w-4" />}>
            Approve
          </MobileBtn>
        )}
        {showReject && (
          <MobileBtn tone="danger" loading={rejecting} disabled={busy} onClick={onReject} icon={<XIcon className="h-4 w-4" />}>
            Reject
          </MobileBtn>
        )}
        {showSuspend && (
          <MobileBtn tone="burgundy" loading={suspending} disabled={busy} onClick={onSuspend} icon={<PauseIcon className="h-4 w-4" />}>
            Suspend
          </MobileBtn>
        )}
        {showReactivate && (
          <MobileBtn tone="navy" loading={reactivating} disabled={busy} onClick={onReactivate} icon={<RefreshIcon className="h-4 w-4" />}>
            Reactivate
          </MobileBtn>
        )}
      </div>
    </div>
  );
}

function MobileBtn({ tone, loading, disabled, onClick, icon, children }) {
  const toneMap = {
    success:  "bg-seller-emerald-600 text-white hover:bg-seller-emerald-500",
    danger:   "bg-seller-danger-600 text-white hover:bg-seller-danger-500",
    burgundy: "bg-seller-burgundy-700 text-white hover:bg-seller-burgundy-600",
    navy:     "bg-seller-navy text-white hover:bg-seller-navy-light",
  };
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || loading}
      className={cn(
        "flex-1 inline-flex items-center justify-center gap-1.5 rounded-seller-md px-3 py-2.5 text-xs font-bold shadow-seller-xs transition-all duration-200 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2",
        toneMap[tone] || toneMap.navy
      )}
    >
      {loading ? (
        <span aria-hidden="true" className="inline-block h-3.5 w-3.5 animate-seller-spinner rounded-full border-2 border-white/40 border-t-white" />
      ) : (
        icon
      )}
      <span>{children}</span>
    </button>
  );
}

/* =========================================================
   SMALL PIECES
========================================================= */

function VerifiedDot({ ok }) {
  if (!ok) return null;
  return (
    <span
      aria-label="Verified"
      title="Verified"
      className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-seller-emerald-400"
    />
  );
}

function VerificationBadge({ label, ok }) {
  return (
    <li
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.06em]",
        ok
          ? "border-seller-emerald-300 bg-seller-emerald-50 text-seller-emerald-700"
          : "border-seller-border bg-seller-surface-muted text-seller-text-light"
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", ok ? "bg-seller-emerald-500" : "bg-seller-gray-400")} />
      {label}
    </li>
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
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.06em]", toneMap[meta.tone] || toneMap.neutral)}>
      <span className={cn("h-1.5 w-1.5 rounded-full", meta.dot)} />
      {meta.label}
    </span>
  );
}

function MiniStatus({ status }) {
  const raw = String(status || "").toLowerCase();
  const map = {
    active:   "bg-seller-emerald-50 text-seller-emerald-700 border-seller-emerald-200",
    approved: "bg-seller-emerald-50 text-seller-emerald-700 border-seller-emerald-200",
    pending:  "bg-seller-warning-50 text-seller-warning-700 border-seller-warning-200",
    paid:     "bg-seller-emerald-50 text-seller-emerald-700 border-seller-emerald-200",
    cancelled:"bg-seller-danger-50 text-seller-danger-700 border-seller-danger-200",
    rejected: "bg-seller-danger-50 text-seller-danger-700 border-seller-danger-200",
    suspended:"bg-seller-burgundy-50 text-seller-burgundy-700 border-seller-burgundy-200",
    draft:    "bg-seller-surface-muted text-seller-text-light border-seller-border",
  };
  const cls = map[raw] || "bg-seller-surface-muted text-seller-text-light border-seller-border";
  return (
    <span className={cn("inline-flex rounded-full border px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider", cls)}>
      {status || "—"}
    </span>
  );
}

/* =========================================================
   ERROR / SKELETON
========================================================= */

function ErrorBlock({ title, message, actionLabel, onAction, secondaryLabel, onSecondary }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center justify-center rounded-seller-2xl border border-dashed border-seller-border bg-white/70 px-6 py-12 text-center shadow-seller-xs animate-seller-pop-in">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-seller-danger-50 text-seller-danger-600">
        <span aria-hidden="true" className="text-xl font-black">!</span>
      </div>
      <h2 className="text-base font-black text-seller-navy sm:text-lg">{title}</h2>
      <p className="mt-1.5 text-sm leading-relaxed text-seller-text-secondary">{message}</p>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
        {actionLabel && onAction && (
          <button
            type="button"
            onClick={onAction}
            className="inline-flex items-center gap-2 rounded-seller-md border border-seller-navy/30 bg-seller-navy px-4 py-2 text-xs font-bold text-white shadow-seller-xs transition hover:bg-seller-navy-light active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2"
          >
            {actionLabel}
          </button>
        )}
        {secondaryLabel && onSecondary && (
          <button
            type="button"
            onClick={onSecondary}
            className="inline-flex items-center gap-2 rounded-seller-md border border-seller-border bg-white px-4 py-2 text-xs font-bold text-seller-text-secondary shadow-seller-xs transition hover:bg-seller-surface-hover active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2"
          >
            {secondaryLabel}
          </button>
        )}
      </div>
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="mx-auto w-full max-w-[1400px] flex flex-col gap-4 sm:gap-5 md:gap-6" aria-busy="true" aria-label="Loading seller">
      <div className="h-3 w-24 rounded-full seller-loading-shimmer" />
      <div className="relative overflow-hidden rounded-seller-2xl bg-seller-navy-deep/90 px-5 py-6 shadow-seller-luxury sm:px-8 sm:py-7">
        <div className="flex items-center gap-4">
          <div className="h-16 w-16 rounded-seller-xl seller-loading-shimmer opacity-40" />
          <div className="flex-1 space-y-2">
            <div className="h-3 w-32 rounded-full seller-loading-shimmer opacity-30" />
            <div className="h-6 w-2/3 rounded-full seller-loading-shimmer opacity-30" />
            <div className="h-3 w-1/2 rounded-full seller-loading-shimmer opacity-30" />
          </div>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-3">
          <div className="h-10 w-2/3 rounded-full seller-loading-shimmer" />
          <div className="h-64 rounded-seller-xl seller-loading-shimmer" />
        </div>
        <div className="space-y-3">
          <div className="h-32 rounded-seller-xl seller-loading-shimmer" />
          <div className="h-32 rounded-seller-xl seller-loading-shimmer" />
        </div>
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
                {seller?.name || "—"} · {seller?.email || "—"}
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
              <p role="alert" className="mt-1 text-[11px] font-bold text-seller-danger-700">
                Please provide at least {minChars} characters.
              </p>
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
      <button type="button" onClick={onClose} className="rounded-full p-1 text-current/70 transition hover:bg-white/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current" aria-label="Dismiss notification">
        <XIcon className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

/* =========================================================
   ICONS
========================================================= */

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