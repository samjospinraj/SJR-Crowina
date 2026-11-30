"use strict";

/* =========================================================
   SJR CROWNIA
   ADMIN SELLERS PAGE

   FILE:
   src/dashboards/admin/sellers/pages/AdminSellers.jsx

   ROUTE:
   /admin/sellers

   SLICE CONTRACT
   ---------------------------------------------------------
   Everything for the sellers feature lives in ONE file:

     src/redux/admin/slices/adminSellerSlice.js

   That file exports:
     • Thunks:      fetchSellers, fetchSeller, approveSeller,
                    rejectSeller, suspendSeller, reactivateSeller
     • Selectors:   selectSellerItems, selectSellerMeta,
                    selectSellerListStatus, selectSellerListError,
                    selectSellerCurrent, selectSellerCurrentStatus,
                    selectSellerMutationError
     • Actions:     clearListError, clearCurrent

   API LIST SHAPE (snake_case):
     { success, data: { items: [...], total, page, limit } }
========================================================= */

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useDispatch, useSelector } from "react-redux";
import { useSearchParams } from "react-router-dom";

import {
  /* Thunks */
  fetchSellers,
  fetchSeller,
  approveSeller,
  rejectSeller,
  suspendSeller,
  reactivateSeller,
  /* Selectors */
  selectSellerItems,
  selectSellerMeta,
  selectSellerListStatus,
  selectSellerListError,
  selectSellerCurrent,
  selectSellerCurrentStatus,
  selectSellerMutationError,
  /* Actions */
  clearListError,
  clearCurrent,
} from "../../../../redux/admin/slices/adminSellerSlice";

/* =========================================================
   NOTIFICATIONS (optional, safe)
========================================================= */

const notificationModules = import.meta.glob(
  "../../../../contexts/NotificationContext.jsx",
  { eager: true }
);

let notificationAvailable = false;

let useNotificationsSafe = () => ({
  success: () => {},
  error: () => {},
  warning: () => {},
  info: () => {},
});

{
  const mod = Object.values(notificationModules)[0];
  const candidate =
    mod?.useNotifications || mod?.useNotificationContext || mod?.default;
  if (typeof candidate === "function") {
    notificationAvailable = true;
    useNotificationsSafe = () => {
      try {
        return candidate();
      } catch {
        return {
          success: () => {},
          error: () => {},
          warning: () => {},
          info: () => {},
        };
      }
    };
  }
}

/* =========================================================
   CONSTANTS
========================================================= */

const PAGE_SIZE = 20;
const SEARCH_DEBOUNCE_MS = 300;

const STATUS_OPTIONS = Object.freeze([
  { value: "all", label: "All statuses" },
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "suspended", label: "Suspended" },
]);

const SORT_OPTIONS = Object.freeze([
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "name_asc", label: "Name A → Z" },
  { value: "name_desc", label: "Name Z → A" },
]);

const MAX_REASON_LENGTH = 500;

/* Fallback keyframes (used by inline `animation:` styles on rows).
   If your Tailwind config already defines `seller-fade-up`, the
   result is identical. */
const FALLBACK_KEYFRAMES = `
@keyframes seller-fade-up {
  from { opacity: 0; transform: translateY(8px); }
  to   { opacity: 1; transform: translateY(0); }
}
@media (prefers-reduced-motion: reduce) {
  [data-seller-row] { animation: none !important; }
}
`;

/* =========================================================
   SAFE HELPERS
========================================================= */

const safeStr = (value, fallback = "") => {
  if (value === null || value === undefined) return fallback;
  const s = String(value).trim();
  return s || fallback;
};

const safeNum = (value, fallback = 0) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

const firstNonEmpty = (...candidates) => {
  for (const c of candidates) {
    if (typeof c === "string" && c.trim() !== "") return c.trim();
  }
  return "";
};

const pick = (obj, ...keys) => {
  if (!obj || typeof obj !== "object") return undefined;
  for (const k of keys) {
    if (obj[k] !== null && obj[k] !== undefined && obj[k] !== "") {
      return obj[k];
    }
  }
  return undefined;
};

const toBool = (v) =>
  v === true || v === 1 || v === "1" || v === "true";

const deriveSellerName = (seller) => {
  if (!seller || typeof seller !== "object") return "Unnamed seller";

  const explicit = firstNonEmpty(
    seller.storeName,
    seller.store_name,
    seller.businessName,
    seller.business_name,
    seller.name,
    seller.fullName,
    seller.full_name,
    seller.sellerName,
    seller.seller_name
  );
  if (explicit) return explicit;

  const first = firstNonEmpty(seller.firstName, seller.first_name);
  const last = firstNonEmpty(seller.lastName, seller.last_name);
  if (first && last) return `${first} ${last}`;
  if (first) return first;
  if (last) return last;

  const email = firstNonEmpty(seller.email);
  if (email) return email.split("@")[0];

  return "Unnamed seller";
};

const deriveOwnerName = (seller) => {
  if (!seller || typeof seller !== "object") return "—";
  const first = firstNonEmpty(seller.firstName, seller.first_name);
  const last = firstNonEmpty(seller.lastName, seller.last_name);
  if (first && last) return `${first} ${last}`;
  if (first || last) return first || last;
  return firstNonEmpty(seller.fullName, seller.full_name, seller.name) || "—";
};

const deriveInitial = (seller) => {
  const name = deriveSellerName(seller);
  return String(name).charAt(0).toUpperCase() || "S";
};

const deriveSellerId = (seller) =>
  safeStr(seller?.id ?? seller?.sellerId ?? seller?.seller_id, "");

const normalizeStatus = (seller) => {
  const raw = safeStr(seller?.status, "").toLowerCase();

  if (raw === "pending" || raw === "awaiting_approval") return "pending";
  if (raw === "approved" || raw === "active") return "approved";
  if (raw === "rejected" || raw === "inactive" || raw === "blocked") {
    return "rejected";
  }
  if (raw === "suspended") return "suspended";

  if (seller?.rejectedAt || seller?.rejected_at) return "rejected";
  if (seller?.suspendedAt || seller?.suspended_at) return "suspended";
  if (seller?.approvedAt || seller?.approved_at) return "approved";
  return "pending";
};

const formatDate = (value) => {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const formatRelative = (value) => {
  if (!value) return "—";
  const t = new Date(value).getTime();
  if (!Number.isFinite(t)) return "—";
  const diffMin = Math.max(1, Math.round((Date.now() - t) / 60000));
  if (diffMin < 60) return `${diffMin}m ago`;
  const hr = Math.round(diffMin / 60);
  if (hr < 24) return `${hr}h ago`;
  const days = Math.round(hr / 24);
  if (days < 30) return `${days}d ago`;
  return formatDate(value);
};

const buildPageList = (current, total) => {
  const out = [];
  const push = (v) => {
    if (!out.includes(v)) out.push(v);
  };
  const win = 1;

  push(1);
  for (let p = current - win; p <= current + win; p += 1) {
    if (p > 1 && p < total) push(p);
  }
  if (total > 1) push(total);

  const merged = [];
  for (let i = 0; i < out.length; i += 1) {
    if (i > 0 && out[i] - out[i - 1] > 1) merged.push("…");
    merged.push(out[i]);
  }
  return merged;
};

/* =========================================================
   STATUS BADGE
========================================================= */

function SellerStatusBadge({ status, size = "md" }) {
  const s = normalizeStatus({ status });

  const cfg =
    s === "approved"
      ? {
          label: "Approved",
          cls: "border-emerald-200 bg-emerald-50 text-emerald-700",
          dot: "bg-emerald-500",
        }
      : s === "rejected"
      ? {
          label: "Rejected",
          cls: "border-rose-200 bg-rose-50 text-rose-700",
          dot: "bg-rose-500",
        }
      : s === "suspended"
      ? {
          label: "Suspended",
          cls: "border-amber-200 bg-amber-50 text-amber-800",
          dot: "bg-amber-500",
        }
      : {
          label: "Pending",
          cls: "border-seller-gold/40 bg-seller-gold-50 text-seller-gold-800",
          dot: "bg-seller-gold-500",
        };

  const sizeCls =
    size === "sm"
      ? "gap-1 px-2 py-0.5 text-[10px]"
      : "gap-1.5 px-2.5 py-1 text-[11px]";

  return (
    <span
      className={[
        "inline-flex items-center rounded-full border font-bold",
        sizeCls,
        cfg.cls,
      ].join(" ")}
    >
      <span
        aria-hidden="true"
        className={["h-1.5 w-1.5 rounded-full", cfg.dot].join(" ")}
      />
      {cfg.label}
    </span>
  );
}

/* =========================================================
   VERIFY CHIP
========================================================= */

function VerifyChip({ label, ok }) {
  return (
    <span
      className={[
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold",
        ok
          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
          : "border-seller-border bg-white text-seller-muted",
      ].join(" ")}
    >
      <i
        aria-hidden="true"
        className={`bi ${ok ? "bi-patch-check-fill" : "bi-dash-circle"} text-[10px]`}
      />
      {label}
      <span className="sr-only">{ok ? " verified" : " not verified"}</span>
    </span>
  );
}

/* =========================================================
   AVATAR
========================================================= */

function SellerAvatar({ seller, size = 40 }) {
  const [failed, setFailed] = useState(false);
  const img =
    safeStr(seller?.logo) ||
    safeStr(seller?.avatar) ||
    safeStr(seller?.profileImage) ||
    safeStr(seller?.profile_image);

  const initial = deriveInitial(seller);

  if (img && !failed) {
    return (
      <img
        src={img}
        alt=""
        loading="lazy"
        decoding="async"
        width={size}
        height={size}
        onError={() => setFailed(true)}
        className="shrink-0 rounded-xl border border-seller-gold/30 object-cover shadow-sm"
        style={{ width: size, height: size }}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className="flex shrink-0 items-center justify-center rounded-xl border border-seller-gold/30 bg-gradient-to-br from-seller-gold-100 to-seller-gold-200 font-black text-seller-navy shadow-sm"
      style={{ width: size, height: size, fontSize: size * 0.4 }}
    >
      {initial}
    </span>
  );
}

/* =========================================================
   REJECT / SUSPEND MODAL
========================================================= */

function ReasonModal({
  open,
  mode = "reject",
  sellersCount = 1,
  pending = false,
  onCancel,
  onConfirm,
}) {
  const [reason, setReason] = useState("");
  const textareaRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    setReason("");
    const t = setTimeout(() => {
      if (textareaRef.current) textareaRef.current.focus();
    }, 60);
    return () => clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape" && !pending) onCancel?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, pending, onCancel]);

  if (!open) return null;

  const isReject = mode === "reject";
  const title = isReject
    ? sellersCount > 1
      ? `Reject ${sellersCount} sellers`
      : "Reject seller"
    : sellersCount > 1
    ? `Suspend ${sellersCount} sellers`
    : "Suspend seller";

  const subtitle = isReject
    ? "The seller will be notified and their listings will be hidden."
    : "The seller account will be frozen until reactivated.";

  const confirmLabel = pending
    ? isReject
      ? "Rejecting…"
      : "Suspending…"
    : isReject
    ? "Reject seller"
    : "Suspend seller";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="reason-modal-title"
      className="fixed inset-0 z-[80] flex items-center justify-center p-4"
    >
      <div
        aria-hidden="true"
        onClick={() => !pending && onCancel?.()}
        className="absolute inset-0 bg-seller-navy-deep/45 backdrop-blur-[3px] motion-safe:animate-[fade-in_180ms_ease-out] motion-reduce:animate-none"
      />

      <div
        className={[
          "relative w-full max-w-md overflow-hidden rounded-2xl border bg-white shadow-seller-xl",
          "motion-safe:animate-[seller-modal-in_320ms_cubic-bezier(.22,1,.36,1)] motion-reduce:animate-none",
          isReject ? "border-rose-200" : "border-amber-200",
        ].join(" ")}
      >
        <div
          aria-hidden="true"
          className={[
            "h-[3px] w-full",
            isReject
              ? "bg-gradient-to-r from-rose-500 via-rose-400 to-rose-500"
              : "bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500",
          ].join(" ")}
        />

        <div className="p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className={[
                "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
                isReject
                  ? "bg-rose-100 text-rose-600"
                  : "bg-amber-100 text-amber-700",
              ].join(" ")}
            >
              <i
                className={`bi ${
                  isReject ? "bi-x-circle" : "bi-slash-circle"
                } text-lg`}
              />
            </span>

            <div className="min-w-0 flex-1">
              <h3
                id="reason-modal-title"
                className="text-base font-extrabold text-seller-navy sm:text-lg"
              >
                {title}
              </h3>
              <p className="mt-1 text-xs text-seller-muted sm:text-sm">
                {subtitle}
              </p>
            </div>
          </div>

          <label className="mt-4 block">
            <span className="text-[11px] font-bold uppercase tracking-wider text-seller-muted">
              Reason (optional)
            </span>
            <textarea
              ref={textareaRef}
              value={reason}
              onChange={(e) =>
                setReason(e.target.value.slice(0, MAX_REASON_LENGTH))
              }
              rows={4}
              maxLength={MAX_REASON_LENGTH}
              placeholder="Add context — the seller will see this message."
              className={[
                "mt-2 w-full resize-none rounded-xl border bg-white px-3 py-2.5 text-sm text-seller-text",
                "placeholder:text-seller-text-faint",
                "focus:outline-none focus:ring-4",
                isReject
                  ? "border-rose-200 focus:border-rose-400 focus:ring-rose-200/40"
                  : "border-amber-200 focus:border-amber-400 focus:ring-amber-200/40",
              ].join(" ")}
            />
            <span className="mt-1 flex justify-end text-[10px] font-semibold text-seller-text-faint">
              {reason.length} / {MAX_REASON_LENGTH}
            </span>
          </label>

          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={pending}
              onClick={onCancel}
              className="
                inline-flex min-h-10 items-center justify-center rounded-xl
                border border-seller-border bg-white px-4 text-sm font-bold text-seller-text-secondary
                transition-all duration-200 hover:bg-seller-surface-hover
                disabled:cursor-not-allowed disabled:opacity-60
                focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-seller-gold/20
                motion-reduce:transition-none
              "
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => onConfirm?.(reason.trim())}
              className={[
                "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold text-white shadow-sm",
                "transition-all duration-200 hover:-translate-y-px active:translate-y-0",
                "disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0",
                "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-offset-2",
                "motion-reduce:transition-none motion-reduce:hover:translate-y-0",
                isReject
                  ? "bg-rose-600 hover:bg-rose-700 focus-visible:ring-rose-300/50"
                  : "bg-amber-600 hover:bg-amber-700 focus-visible:ring-amber-300/50",
              ].join(" ")}
            >
              {pending ? (
                <span
                  aria-hidden="true"
                  className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white motion-reduce:animate-none"
                />
              ) : null}
              {confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* =========================================================
   SELLER DETAIL DRAWER
========================================================= */

function SellerDetailDrawer({
  open,
  seller,
  loading,
  busy = false,
  onClose,
  onApprove,
  onReject,
  onSuspend,
  onReactivate,
}) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (typeof document === "undefined" || !open) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open) return null;

  const status = seller ? normalizeStatus(seller) : "pending";
  const name = seller ? deriveSellerName(seller) : "Seller";
  const owner = seller ? deriveOwnerName(seller) : "—";
  const email = safeStr(seller?.email, "—");
  const phone = safeStr(seller?.phone, "—");
  const gst = safeStr(seller?.gstNumber || seller?.gst_number, "—");
  const pan = safeStr(seller?.panNumber || seller?.pan_number, "—");
  const address = safeStr(seller?.address, "—");
  const city = safeStr(seller?.city, "");
  const state = safeStr(seller?.state, "");
  const country = safeStr(seller?.country, "");

  const createdAt = pick(seller, "createdAt", "created_at");
  const approvedAt = pick(seller, "approvedAt", "approved_at");
  const rejectedAt = pick(seller, "rejectedAt", "rejected_at");
  const suspendedAt = pick(seller, "suspendedAt", "suspended_at");
  const reactivatedAt = pick(seller, "reactivatedAt", "reactivated_at");
  const lastLoginAt = pick(seller, "lastLoginAt", "last_login_at");
  const verifiedAt = pick(seller, "verifiedAt", "verified_at");

  const emailVerified = toBool(pick(seller, "emailVerified", "email_verified"));
  const phoneVerified = toBool(pick(seller, "phoneVerified", "phone_verified"));
  const telegramVerified = toBool(
    pick(seller, "telegramVerified", "telegram_verified")
  );
  const verificationMethod = safeStr(
    pick(seller, "verificationMethod", "verification_method"),
    "—"
  );

  const rejectionReason = safeStr(
    seller?.rejectionReason || seller?.rejection_reason,
    ""
  );
  const suspensionReason = safeStr(
    seller?.suspensionReason || seller?.suspension_reason,
    ""
  );

  const locationLine = [city, state, country].filter(Boolean).join(", ");

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="seller-drawer-title"
      className="fixed inset-0 z-[70]"
    >
      <div
        aria-hidden="true"
        onClick={onClose}
        className="absolute inset-0 bg-seller-navy-deep/45 backdrop-blur-[3px] motion-safe:animate-[fade-in_200ms_ease-out] motion-reduce:animate-none"
      />

      <aside
        className={[
          "absolute right-0 top-0 flex h-full w-full max-w-md flex-col",
          "border-l border-seller-border bg-white shadow-seller-xl",
          "motion-safe:animate-[seller-fade-left_320ms_cubic-bezier(.22,1,.36,1)] motion-reduce:animate-none",
        ].join(" ")}
      >
        <header className="relative shrink-0 overflow-hidden border-b border-seller-border">
          <div
            aria-hidden="true"
            className="h-[3px] w-full bg-gradient-to-r from-seller-navy via-seller-gold to-seller-navy"
          />
          <div className="flex items-start justify-between gap-3 p-5">
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-black uppercase tracking-[0.18em] text-seller-gold-deep">
                Seller detail
              </p>
              <h2
                id="seller-drawer-title"
                className="mt-1 truncate text-lg font-extrabold text-seller-navy"
              >
                {loading ? "Loading…" : name}
              </h2>
              <p className="mt-0.5 truncate text-xs text-seller-muted">
                {owner} · {email}
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close seller detail"
              className="
                flex h-9 w-9 shrink-0 items-center justify-center rounded-xl
                border border-seller-border bg-white text-seller-text-light
                transition-all duration-200
                hover:border-seller-gold/40 hover:bg-seller-champagne-50 hover:text-seller-gold-deep
                focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-seller-gold/20
                motion-reduce:transition-none
              "
            >
              <i aria-hidden="true" className="bi bi-x-lg text-sm" />
            </button>
          </div>

          {!loading && seller && (
            <div className="flex items-center gap-3 border-t border-seller-border bg-seller-surface-soft px-5 py-3">
              <SellerAvatar seller={seller} size={44} />
              <div className="min-w-0 flex-1">
                <SellerStatusBadge status={status} />
              </div>
              <span className="shrink-0 text-[10px] font-semibold text-seller-muted">
                {formatRelative(createdAt)}
              </span>
            </div>
          )}
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {loading || !seller ? (
            <DrawerSkeleton />
          ) : (
            <div className="space-y-5">
              <InfoSection title="Business" icon="bi-shop">
                <InfoRow label="Store name" value={name} />
                <InfoRow label="Owner" value={owner} />
                <InfoRow label="Email" value={email} />
                <InfoRow label="Phone" value={phone} />
              </InfoSection>

              <InfoSection title="Verification" icon="bi-shield-check">
                <div className="flex flex-wrap gap-1.5">
                  <VerifyChip label="Email" ok={emailVerified} />
                  <VerifyChip label="Phone" ok={phoneVerified} />
                  <VerifyChip label="Telegram" ok={telegramVerified} />
                </div>
                <InfoRow
                  label="Method"
                  value={
                    verificationMethod === "—"
                      ? "—"
                      : verificationMethod.toUpperCase()
                  }
                />
                {verifiedAt ? (
                  <InfoRow label="Verified" value={formatDate(verifiedAt)} />
                ) : null}
              </InfoSection>

              <InfoSection title="Compliance" icon="bi-file-earmark-check">
                <InfoRow label="GSTIN" value={gst} mono />
                <InfoRow label="PAN" value={pan} mono />
              </InfoSection>

              <InfoSection title="Address" icon="bi-geo-alt">
                <InfoRow label="Street" value={address} />
                <InfoRow label="Location" value={locationLine || "—"} />
              </InfoSection>

              <InfoSection title="Timeline" icon="bi-clock-history">
                <InfoRow label="Registered" value={formatDate(createdAt)} />
                <InfoRow
                  label="Last login"
                  value={lastLoginAt ? formatRelative(lastLoginAt) : "Never"}
                />
                {approvedAt ? (
                  <InfoRow label="Approved" value={formatDate(approvedAt)} />
                ) : null}
                {rejectedAt ? (
                  <InfoRow label="Rejected" value={formatDate(rejectedAt)} />
                ) : null}
                {suspendedAt ? (
                  <InfoRow label="Suspended" value={formatDate(suspendedAt)} />
                ) : null}
                {reactivatedAt ? (
                  <InfoRow
                    label="Reactivated"
                    value={formatDate(reactivatedAt)}
                  />
                ) : null}
              </InfoSection>

              {rejectionReason ? (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5">
                  <p className="text-[10px] font-black uppercase tracking-wider text-rose-600">
                    Rejection reason
                  </p>
                  <p className="mt-1 text-xs text-rose-700">
                    {rejectionReason}
                  </p>
                </div>
              ) : null}

              {suspensionReason ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5">
                  <p className="text-[10px] font-black uppercase tracking-wider text-amber-700">
                    Suspension reason
                  </p>
                  <p className="mt-1 text-xs text-amber-800">
                    {suspensionReason}
                  </p>
                </div>
              ) : null}
            </div>
          )}
        </div>

        {!loading && seller ? (
          <footer className="shrink-0 border-t border-seller-border bg-seller-surface-soft p-4">
            <div className="flex flex-wrap gap-2">
              {status === "pending" && (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onApprove?.()}
                    className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3 text-sm font-bold text-white shadow-sm transition-all duration-200 hover:-translate-y-px hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-300/50 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
                  >
                    <i aria-hidden="true" className="bi bi-check2-circle" />
                    Approve
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onReject?.()}
                    className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-rose-600 px-3 text-sm font-bold text-white shadow-sm transition-all duration-200 hover:-translate-y-px hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-rose-300/50 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
                  >
                    <i aria-hidden="true" className="bi bi-x-circle" />
                    Reject
                  </button>
                </>
              )}

              {status === "approved" && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onSuspend?.()}
                  className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-amber-600 px-3 text-sm font-bold text-white shadow-sm transition-all duration-200 hover:-translate-y-px hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300/50 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
                >
                  <i aria-hidden="true" className="bi bi-slash-circle" />
                  Suspend
                </button>
              )}

              {(status === "suspended" || status === "rejected") && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onReactivate?.()}
                  className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-seller-navy px-3 text-sm font-bold text-white shadow-sm transition-all duration-200 hover:-translate-y-px hover:bg-seller-navy-hover disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-seller-navy/30 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
                >
                  <i
                    aria-hidden="true"
                    className="bi bi-arrow-counterclockwise"
                  />
                  Reactivate
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-10 items-center justify-center rounded-xl border border-seller-border bg-white px-3 text-sm font-bold text-seller-text-secondary transition-all duration-200 hover:bg-seller-surface-hover focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-seller-gold/20 motion-reduce:transition-none"
              >
                Close
              </button>
            </div>
          </footer>
        ) : null}
      </aside>
    </div>
  );
}

function InfoSection({ title, icon, children }) {
  return (
    <section>
      <h3 className="mb-2 flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.14em] text-seller-gold-deep">
        <span
          aria-hidden="true"
          className="flex h-6 w-6 items-center justify-center rounded-lg bg-seller-gold/10"
        >
          <i aria-hidden="true" className={`bi ${icon} text-[11px]`} />
        </span>
        {title}
      </h3>
      <div className="space-y-2 rounded-xl border border-seller-border bg-seller-surface-soft p-3">
        {children}
      </div>
    </section>
  );
}

function InfoRow({ label, value, mono = false }) {
  return (
    <div className="flex items-start justify-between gap-3 text-xs">
      <span className="shrink-0 font-semibold text-seller-muted">{label}</span>
      <span
        className={[
          "min-w-0 flex-1 truncate text-right font-bold text-seller-navy",
          mono ? "font-mono text-[11px]" : "",
        ].join(" ")}
        title={String(value)}
      >
        {value}
      </span>
    </div>
  );
}

function DrawerSkeleton() {
  return (
    <div className="space-y-4">
      {Array.from({ length: 4 }).map((_, i) => (
        <div
          key={i}
          className="rounded-xl border border-seller-border bg-seller-surface-soft p-3"
        >
          <div className="mb-2 h-3 w-20 animate-pulse rounded bg-seller-surface-muted motion-reduce:animate-none" />
          <div className="space-y-2">
            <div className="h-3 w-full animate-pulse rounded bg-seller-surface-muted motion-reduce:animate-none" />
            <div className="h-3 w-3/4 animate-pulse rounded bg-seller-surface-muted motion-reduce:animate-none" />
          </div>
        </div>
      ))}
    </div>
  );
}

/* =========================================================
   SKELETON
========================================================= */

function SellersSkeleton({ rows = 6 }) {
  return (
    <div
      role="status"
      aria-label="Loading sellers"
      className="overflow-hidden rounded-2xl border border-seller-border bg-white shadow-seller"
    >
      <div className="flex h-[52px] items-center border-b border-seller-border bg-seller-surface-soft px-4">
        <div className="h-3 w-32 animate-pulse rounded bg-seller-surface-muted motion-reduce:animate-none" />
      </div>
      <div className="divide-y divide-seller-border">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="flex items-center gap-4 p-4">
            <div className="h-10 w-10 shrink-0 animate-pulse rounded-xl bg-seller-surface-muted motion-reduce:animate-none" />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="h-3 w-48 animate-pulse rounded bg-seller-surface-muted motion-reduce:animate-none" />
              <div className="h-3 w-64 animate-pulse rounded bg-seller-surface-muted motion-reduce:animate-none" />
            </div>
            <div className="hidden h-6 w-24 animate-pulse rounded-full bg-seller-surface-muted motion-reduce:animate-none sm:block" />
          </div>
        ))}
      </div>
    </div>
  );
}

/* =========================================================
   EMPTY STATE
========================================================= */

function SellersEmptyState({ filtered, onCreate, onClearFilters }) {
  return (
    <div className="rounded-2xl border border-dashed border-seller-border bg-white p-10 text-center shadow-sm">
      <span
        aria-hidden="true"
        className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-seller-gold/10 text-seller-gold-deep"
      >
        <i
          className={`bi ${filtered ? "bi-search" : "bi-shop"} text-2xl`}
        />
      </span>

      <h3 className="text-base font-extrabold text-seller-navy sm:text-lg">
        {filtered ? "No sellers match your filters" : "No sellers yet"}
      </h3>

      <p className="mx-auto mt-1.5 max-w-md text-xs text-seller-muted sm:text-sm">
        {filtered
          ? "Try clearing the search or picking a different status."
          : "As sellers register on the marketplace, they'll appear here for approval."}
      </p>

      <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
        {filtered ? (
          <button
            type="button"
            onClick={onClearFilters}
            className="
              inline-flex min-h-10 items-center gap-2 rounded-xl
              border border-seller-border bg-white px-4 text-sm font-bold text-seller-navy
              transition-all duration-200
              hover:border-seller-gold hover:bg-seller-gold/10
              focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-seller-gold/20
              motion-reduce:transition-none
            "
          >
            <i aria-hidden="true" className="bi bi-x-circle" />
            Clear filters
          </button>
        ) : onCreate ? (
          <button
            type="button"
            onClick={onCreate}
            className="
              inline-flex min-h-10 items-center gap-2 rounded-xl
              bg-seller-navy px-4 text-sm font-bold text-white shadow-sm
              transition-all duration-200 hover:-translate-y-px hover:bg-seller-navy-hover
              focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-seller-navy/30
              motion-reduce:transition-none motion-reduce:hover:translate-y-0
            "
          >
            <i aria-hidden="true" className="bi bi-plus-lg" />
            Invite seller
          </button>
        ) : null}
      </div>
    </div>
  );
}

/* =========================================================
   ERROR BANNER
========================================================= */

function SellersErrorBanner({ error, onRetry }) {
  if (!error) return null;
  const title =
    error.status === 401
      ? "Session expired."
      : error.status === 403
      ? "You don't have access to sellers."
      : "Couldn't load sellers.";

  return (
    <div
      role="alert"
      className="
        mb-4 flex flex-col gap-3 rounded-2xl border border-seller-danger-200
        bg-seller-danger-50 p-4 text-sm text-seller-danger-800
        shadow-sm
        motion-safe:animate-seller-alert motion-reduce:animate-none
        sm:flex-row sm:items-center sm:justify-between
      "
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-seller-danger-100 text-seller-danger-600"
        >
          <i className="bi bi-exclamation-triangle" />
        </span>
        <div className="min-w-0">
          <p className="font-semibold">{title}</p>
          <p className="mt-0.5 text-xs text-seller-danger-700/80">
            {error.message || "Please try again."}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={onRetry}
        className="
          inline-flex shrink-0 items-center justify-center gap-2 rounded-lg
          bg-seller-danger-600 px-3.5 py-2 text-xs font-bold text-white
          shadow-sm transition-all duration-200
          hover:-translate-y-px hover:bg-seller-danger-700
          focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-seller-danger-300/50
          motion-reduce:transition-none motion-reduce:hover:translate-y-0
        "
      >
        <i aria-hidden="true" className="bi bi-arrow-clockwise" />
        Retry
      </button>
    </div>
  );
}

/* =========================================================
   ROW ACTIONS MENU
========================================================= */

function RowActionsMenu({
  seller,
  disabled = false,
  onView,
  onApprove,
  onReject,
  onSuspend,
  onReactivate,
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const status = normalizeStatus(seller);

  useEffect(() => {
    if (!open) return undefined;
    const onDocClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const close = () => setOpen(false);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        className="
          inline-flex h-9 w-9 items-center justify-center rounded-xl
          border border-seller-border bg-white text-seller-text-light
          transition-all duration-200
          hover:border-seller-gold/40 hover:bg-seller-champagne-50 hover:text-seller-gold-deep
          disabled:cursor-not-allowed disabled:opacity-50
          focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-seller-gold/20
          motion-reduce:transition-none
        "
        aria-label="Seller actions"
      >
        {disabled ? (
          <span
            aria-hidden="true"
            className="h-4 w-4 animate-spin rounded-full border-2 border-seller-border border-t-seller-navy motion-reduce:animate-none"
          />
        ) : (
          <i aria-hidden="true" className="bi bi-three-dots-vertical text-sm" />
        )}
      </button>

      {open && (
        <div
          role="menu"
          className="
            absolute right-0 top-full z-30 mt-1 w-52 overflow-hidden rounded-xl
            border border-seller-border bg-white shadow-seller-lg
            motion-safe:animate-[seller-slide-down_180ms_cubic-bezier(.22,1,.36,1)] motion-reduce:animate-none
          "
        >
          <MenuItem
            icon="bi-eye"
            label="View details"
            onClick={() => {
              close();
              onView?.();
            }}
          />

          {status === "pending" && (
            <>
              <MenuItem
                icon="bi-check2-circle"
                label="Approve"
                tone="emerald"
                onClick={() => {
                  close();
                  onApprove?.();
                }}
              />
              <MenuItem
                icon="bi-x-circle"
                label="Reject"
                tone="rose"
                onClick={() => {
                  close();
                  onReject?.();
                }}
              />
            </>
          )}

          {status === "approved" && (
            <MenuItem
              icon="bi-slash-circle"
              label="Suspend"
              tone="amber"
              onClick={() => {
                close();
                onSuspend?.();
              }}
            />
          )}

          {(status === "suspended" || status === "rejected") && (
            <MenuItem
              icon="bi-arrow-counterclockwise"
              label="Reactivate"
              tone="navy"
              onClick={() => {
                close();
                onReactivate?.();
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}

function MenuItem({ icon, label, onClick, tone = "default" }) {
  const toneCls =
    tone === "emerald"
      ? "text-emerald-700 hover:bg-emerald-50"
      : tone === "rose"
      ? "text-rose-700 hover:bg-rose-50"
      : tone === "amber"
      ? "text-amber-700 hover:bg-amber-50"
      : tone === "navy"
      ? "text-seller-navy hover:bg-seller-navy/5"
      : "text-seller-text-secondary hover:bg-seller-surface-hover";

  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={[
        "flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-sm font-semibold",
        "transition-colors duration-150 motion-reduce:transition-none",
        toneCls,
      ].join(" ")}
    >
      <i aria-hidden="true" className={`bi ${icon} text-base`} />
      {label}
    </button>
  );
}

/* =========================================================
   MAIN COMPONENT
========================================================= */

const AdminSellers = () => {
  const dispatch = useDispatch();
  const toast = useNotificationsSafe();
  const [searchParams, setSearchParams] = useSearchParams();

  const items = useSelector(selectSellerItems) || [];
  const meta = useSelector(selectSellerMeta) || {};
  const listStatus = useSelector(selectSellerListStatus);
  const listError = useSelector(selectSellerListError);
  const current = useSelector(selectSellerCurrent);
  const currentStatus = useSelector(selectSellerCurrentStatus);
  const mutationError = useSelector(selectSellerMutationError);

  const [searchInput, setSearchInput] = useState(
    () => searchParams.get("q") || ""
  );
  const [debouncedSearch, setDebouncedSearch] = useState(searchInput);
  const [status, setStatus] = useState(
    () => searchParams.get("status") || "all"
  );
  const [sort, setSort] = useState(
    () => searchParams.get("sort") || "newest"
  );
  const [page, setPage] = useState(() => {
    const p = Number(searchParams.get("page") || 1);
    return Number.isInteger(p) && p > 0 ? p : 1;
  });

  const [selectedIds, setSelectedIds] = useState(() => new Set());

  const [drawer, setDrawer] = useState({
    open: false,
    sellerId: null,
  });

  const [reasonModal, setReasonModal] = useState({
    open: false,
    mode: "reject",
    ids: [],
  });

  const [pendingBulk, setPendingBulk] = useState(false);
  const [actingId, setActingId] = useState(null);

  /* Keep the open drawer's seller id readable from stable callbacks */
  const drawerIdRef = useRef(null);
  drawerIdRef.current = drawer.open ? drawer.sellerId : null;

  useEffect(() => {
    const handle = setTimeout(
      () => setDebouncedSearch(searchInput),
      SEARCH_DEBOUNCE_MS
    );
    return () => clearTimeout(handle);
  }, [searchInput]);

  const didSyncUrlRef = useRef(false);

  useEffect(() => {
    if (!didSyncUrlRef.current) {
      didSyncUrlRef.current = true;
      return;
    }

    const next = new URLSearchParams();
    if (debouncedSearch.trim()) next.set("q", debouncedSearch.trim());
    if (status && status !== "all") next.set("status", status);
    if (sort && sort !== "newest") next.set("sort", sort);
    if (page > 1) next.set("page", String(page));
    setSearchParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch, status, sort, page]);

  const buildQuery = useCallback(
    () => ({
      page,
      limit: PAGE_SIZE,
      q: debouncedSearch.trim() || undefined,
      status: status !== "all" ? status : undefined,
      sort,
    }),
    [page, debouncedSearch, status, sort]
  );

  const fetchList = useCallback(
    () => dispatch(fetchSellers({ query: buildQuery() })),
    [dispatch, buildQuery]
  );

  useEffect(() => {
    fetchList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buildQuery]);

  useEffect(() => {
    setSelectedIds(new Set());
  }, [debouncedSearch, status, sort, page]);

  useEffect(() => {
    try {
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      /* ignore */
    }
  }, [page]);

  /* After any mutation: reload the list and, if the affected seller is
     open in the drawer, reload its detail so status/reasons are fresh. */
  const refreshAfterMutation = useCallback(
    (ids = []) => {
      fetchList();
      const openId = drawerIdRef.current;
      if (openId && ids.map(String).includes(String(openId))) {
        dispatch(fetchSeller(openId));
      }
    },
    [dispatch, fetchList]
  );

  const handleRefresh = useCallback(() => {
    dispatch(clearListError());
    fetchList();
  }, [dispatch, fetchList]);

  const handleClearFilters = useCallback(() => {
    setSearchInput("");
    setDebouncedSearch("");
    setStatus("all");
    setSort("newest");
    setPage(1);
  }, []);

  const handleApprove = useCallback(
    async (seller) => {
      const id = deriveSellerId(seller);
      if (!id) return;
      setActingId(id);
      try {
        await dispatch(approveSeller(id)).unwrap();
        toast?.success?.("Seller approved.");
        refreshAfterMutation([id]);
      } catch (err) {
        toast?.error?.(err?.message || "Failed to approve seller.");
      } finally {
        setActingId(null);
      }
    },
    [dispatch, toast, refreshAfterMutation]
  );

  const handleReactivate = useCallback(
    async (seller) => {
      const id = deriveSellerId(seller);
      if (!id) return;
      setActingId(id);
      try {
        await dispatch(reactivateSeller(id)).unwrap();
        toast?.success?.("Seller reactivated.");
        refreshAfterMutation([id]);
      } catch (err) {
        toast?.error?.(err?.message || "Failed to reactivate seller.");
      } finally {
        setActingId(null);
      }
    },
    [dispatch, toast, refreshAfterMutation]
  );

  const openReasonModal = useCallback((mode, ids) => {
    setReasonModal({ open: true, mode, ids });
  }, []);

  const closeReasonModal = useCallback(() => {
    if (pendingBulk) return;
    setReasonModal({ open: false, mode: "reject", ids: [] });
  }, [pendingBulk]);

  const confirmReasonModal = useCallback(
    async (reason) => {
      const { mode, ids } = reasonModal;
      if (!ids.length) return;

      setPendingBulk(true);
      const isReject = mode === "reject";

      const results = await Promise.all(
        ids.map(async (id) => {
          try {
            if (isReject) {
              await dispatch(rejectSeller({ id, reason })).unwrap();
            } else {
              await dispatch(suspendSeller({ id, reason })).unwrap();
            }
            return { id, ok: true };
          } catch (err) {
            return { id, ok: false, error: err };
          }
        })
      );

      const okCount = results.filter((r) => r.ok).length;
      const failCount = results.length - okCount;

      if (okCount > 0) {
        toast?.success?.(
          `${okCount} seller${okCount === 1 ? "" : "s"} ${
            isReject ? "rejected" : "suspended"
          }.`
        );
      }
      if (failCount > 0) {
        const firstErr = results.find((r) => !r.ok)?.error;
        toast?.warning?.(
          failCount === 1 && firstErr?.message
            ? firstErr.message
            : `${failCount} failed. Check the list for details.`
        );
      }

      setPendingBulk(false);
      setReasonModal({ open: false, mode: "reject", ids: [] });
      setSelectedIds(new Set());

      refreshAfterMutation(ids);
    },
    [reasonModal, dispatch, toast, refreshAfterMutation]
  );

  const handleBulkApprove = useCallback(async () => {
    const ids = Array.from(selectedIds);
    if (!ids.length) return;

    setPendingBulk(true);
    const results = await Promise.all(
      ids.map(async (id) => {
        try {
          await dispatch(approveSeller(id)).unwrap();
          return { id, ok: true };
        } catch (err) {
          return { id, ok: false, error: err };
        }
      })
    );
    setPendingBulk(false);

    const ok = results.filter((r) => r.ok).length;
    const fail = results.length - ok;

    if (ok) toast?.success?.(`${ok} seller${ok === 1 ? "" : "s"} approved.`);
    if (fail) toast?.warning?.(`${fail} failed.`);

    setSelectedIds(new Set());
    refreshAfterMutation(ids);
  }, [selectedIds, dispatch, toast, refreshAfterMutation]);

  const openDrawer = useCallback(
    (seller) => {
      const id = deriveSellerId(seller);
      if (!id) return;
      setDrawer({ open: true, sellerId: id });
      dispatch(fetchSeller(id));
    },
    [dispatch]
  );

  const closeDrawer = useCallback(() => {
    setDrawer({ open: false, sellerId: null });
    dispatch(clearCurrent());
  }, [dispatch]);

  const pageIds = useMemo(
    () => items.map((s) => deriveSellerId(s)).filter(Boolean),
    [items]
  );

  const allOnPageSelected =
    pageIds.length > 0 && pageIds.every((id) => selectedIds.has(id));

  const someOnPageSelected = pageIds.some((id) => selectedIds.has(id));

  const toggleSelectAll = useCallback(() => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allOnPageSelected) {
        pageIds.forEach((id) => next.delete(id));
      } else {
        pageIds.forEach((id) => next.add(id));
      }
      return next;
    });
  }, [allOnPageSelected, pageIds]);

  const toggleSelectOne = useCallback((id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  /* API returns { total, page, limit } — no `pages`, so derive it. */
  const pageSize = safeNum(meta.limit, PAGE_SIZE) || PAGE_SIZE;
  const total = safeNum(meta.total ?? meta.totalItems, items.length);
  const totalPages = Math.max(
    1,
    safeNum(
      meta.pages ?? meta.totalPages,
      Math.ceil(total / pageSize)
    )
  );

  /* If the current page no longer exists (e.g. after rejecting the last
     row on the last page), step back. */
  useEffect(() => {
    if (total > 0 && page > totalPages) setPage(totalPages);
  }, [page, totalPages, total]);

  const isInitialLoading =
    (listStatus === "idle" || listStatus === "loading") &&
    items.length === 0;
  const isRefreshing = listStatus === "loading" && items.length > 0;
  const isFiltered =
    debouncedSearch.trim() !== "" || (status && status !== "all");
  const drawerSeller = current;
  const drawerLoading = currentStatus === "loading" && !current;
  const drawerBusy =
    pendingBulk ||
    (drawer.sellerId !== null && actingId === String(drawer.sellerId));

  const pageList = useMemo(
    () => buildPageList(page, totalPages),
    [page, totalPages]
  );

  const rangeStart = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const rangeEnd = Math.min(page * pageSize, total);

  return (
    <main
      id="admin-sellers"
      aria-labelledby="admin-sellers-title"
      className="relative isolate min-h-full w-full min-w-0 overflow-x-clip bg-seller-cream text-seller-text"
    >
      <style>{FALLBACK_KEYFRAMES}</style>

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
      >
        <div className="absolute -right-24 -top-24 h-56 w-56 rounded-full bg-seller-gold/8 blur-3xl sm:h-72 sm:w-72 lg:h-96 lg:w-96 motion-safe:animate-seller-bg-one motion-reduce:animate-none" />
        <div className="absolute -left-24 top-[32%] h-52 w-52 rounded-full bg-seller-navy/4 blur-3xl sm:h-64 sm:w-64 lg:h-96 lg:w-96 motion-safe:animate-seller-bg-two motion-reduce:animate-none" />
        <div className="absolute inset-x-0 top-0 h-48 bg-gradient-to-b from-white/25 to-transparent sm:h-64" />
        <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-seller-cream to-transparent" />
      </div>

      <div
        className="
          relative z-10 mx-auto w-full min-w-0 max-w-[2200px]
          px-3 py-4 min-[360px]:px-4 min-[360px]:py-5
          sm:px-5 sm:py-6 md:px-6 md:py-7 lg:px-8 lg:py-8
          xl:px-10 2xl:px-12 2xl:py-10 3xl:px-14 4xl:px-20 4xl:py-14
        "
      >
        <header
          className="
            group relative mb-5 w-full min-w-0 overflow-hidden
            rounded-2xl border border-seller-border bg-white
            shadow-seller
            sm:mb-6 sm:rounded-3xl
            motion-safe:animate-seller-fade-up motion-reduce:animate-none
          "
        >
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-seller-navy via-seller-gold to-seller-navy opacity-90"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-20 -top-20 h-44 w-44 rounded-full bg-seller-gold/8 blur-3xl transition-transform duration-700 group-hover:scale-110 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
          />

          <div
            className="
              relative flex min-w-0 flex-col gap-4 px-4 pb-5 pt-6
              min-[360px]:px-5 sm:px-6 sm:pb-6 sm:pt-7
              md:flex-row md:items-center md:justify-between md:gap-8
              lg:px-8 lg:pb-8 lg:pt-9
            "
          >
            <div className="min-w-0 flex-1 motion-safe:animate-seller-fade-left motion-reduce:animate-none">
              <div className="mb-2 flex min-w-0 items-center gap-2">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-6 shrink-0 rounded-full bg-seller-gold sm:w-8 motion-safe:animate-seller-pulse-soft motion-reduce:animate-none"
                />
                <span className="truncate text-[9px] font-extrabold uppercase tracking-[0.16em] text-seller-gold-deep sm:text-[10px] sm:tracking-[0.2em] md:text-xs">
                  Moderation
                </span>
              </div>

              <h1
                id="admin-sellers-title"
                className="m-0 text-[1.35rem] font-black leading-[1.14] tracking-[-0.03em] text-seller-navy min-[360px]:text-[1.5rem] sm:text-2xl md:text-3xl lg:text-[2.15rem] xl:text-4xl"
              >
                Sellers
              </h1>

              <p className="m-0 mt-2 max-w-2xl text-[11px] leading-5 text-seller-muted sm:text-sm sm:leading-6 lg:text-[15px]">
                Review seller applications, approve new stores, and keep the
                marketplace healthy.
              </p>
            </div>

            <div className="flex w-full shrink-0 items-center gap-2 md:w-auto motion-safe:animate-seller-fade-right motion-reduce:animate-none">
              <button
                type="button"
                onClick={handleRefresh}
                disabled={isRefreshing}
                aria-label="Refresh sellers"
                className="
                  inline-flex min-h-10 items-center gap-2 rounded-xl
                  border border-seller-border bg-white px-3.5
                  text-xs font-bold text-seller-text-secondary shadow-sm
                  transition-all duration-200
                  hover:-translate-y-px hover:border-seller-gold/40 hover:text-seller-navy hover:shadow-md
                  focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-seller-gold/20
                  disabled:cursor-not-allowed disabled:opacity-60
                  motion-reduce:transition-none motion-reduce:hover:translate-y-0
                "
              >
                <i
                  aria-hidden="true"
                  className={`bi bi-arrow-clockwise ${
                    isRefreshing
                      ? "motion-safe:animate-spin motion-reduce:animate-none"
                      : ""
                  }`}
                />
                Refresh
              </button>
            </div>
          </div>

          <div
            aria-hidden="true"
            className="h-px w-full bg-gradient-to-r from-transparent via-seller-gold/30 to-transparent"
          />
        </header>

        <section
          aria-label="Search and filters"
          className="
            sticky top-0 z-20 mb-4 flex flex-col gap-3
            rounded-2xl border border-seller-border bg-white/95 p-3 shadow-seller-sm backdrop-blur
            motion-safe:animate-seller-fade-up motion-reduce:animate-none
            sm:p-4
          "
          style={{ animationDelay: "80ms" }}
        >
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
            <label className="relative block">
              <span className="sr-only">Search sellers</span>
              <i
                aria-hidden="true"
                className="bi bi-search pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-seller-muted"
              />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  setPage(1);
                }}
                placeholder="Search by store, owner, or email…"
                autoComplete="off"
                className="
                  min-h-10 w-full rounded-xl border border-seller-border bg-white
                  pl-9 pr-9 text-sm text-seller-text
                  placeholder:text-seller-text-faint
                  transition-colors duration-200
                  focus:border-seller-gold focus:outline-none focus:ring-4 focus:ring-seller-gold/15
                "
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput("");
                    setPage(1);
                  }}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-seller-muted transition-colors hover:bg-seller-surface-hover hover:text-seller-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold"
                >
                  <i aria-hidden="true" className="bi bi-x text-sm" />
                </button>
              )}
            </label>

            <label className="relative block">
              <span className="sr-only">Filter by status</span>
              <select
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(1);
                }}
                className="
                  min-h-10 w-full appearance-none rounded-xl border border-seller-border
                  bg-white pl-3 pr-9 text-sm font-semibold text-seller-navy
                  transition-colors duration-200
                  focus:border-seller-gold focus:outline-none focus:ring-4 focus:ring-seller-gold/15
                  sm:w-auto
                "
              >
                {STATUS_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              <i
                aria-hidden="true"
                className="bi bi-chevron-down pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-seller-muted"
              />
            </label>

            <label className="relative block">
              <span className="sr-only">Sort sellers</span>
              <select
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value);
                  setPage(1);
                }}
                className="
                  min-h-10 w-full appearance-none rounded-xl border border-seller-border
                  bg-white pl-3 pr-9 text-sm font-semibold text-seller-navy
                  transition-colors duration-200
                  focus:border-seller-gold focus:outline-none focus:ring-4 focus:ring-seller-gold/15
                  sm:w-auto
                "
              >
                {SORT_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              <i
                aria-hidden="true"
                className="bi bi-chevron-down pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-seller-muted"
              />
            </label>
          </div>

          {selectedIds.size > 0 && (
            <div
              role="region"
              aria-label="Bulk actions"
              className="
                flex flex-wrap items-center gap-2
                rounded-xl border border-seller-gold/40 bg-seller-gold/5 p-2.5
                motion-safe:animate-seller-slide-down motion-reduce:animate-none
              "
            >
              <span className="inline-flex items-center gap-2 rounded-lg bg-seller-navy px-2.5 py-1 text-[11px] font-black text-seller-gold">
                <i aria-hidden="true" className="bi bi-check2-square" />
                {selectedIds.size} selected
              </span>

              <div className="ml-auto flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={pendingBulk}
                  onClick={handleBulkApprove}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white shadow-sm transition-all duration-200 hover:-translate-y-px hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-300/50 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
                >
                  <i aria-hidden="true" className="bi bi-check2-circle" />
                  Approve
                </button>
                <button
                  type="button"
                  disabled={pendingBulk}
                  onClick={() =>
                    openReasonModal("reject", Array.from(selectedIds))
                  }
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-rose-600 px-3 text-xs font-bold text-white shadow-sm transition-all duration-200 hover:-translate-y-px hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-rose-300/50 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
                >
                  <i aria-hidden="true" className="bi bi-x-circle" />
                  Reject
                </button>
                <button
                  type="button"
                  disabled={pendingBulk}
                  onClick={() =>
                    openReasonModal("suspend", Array.from(selectedIds))
                  }
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-amber-600 px-3 text-xs font-bold text-white shadow-sm transition-all duration-200 hover:-translate-y-px hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300/50 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
                >
                  <i aria-hidden="true" className="bi bi-slash-circle" />
                  Suspend
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIds(new Set())}
                  className="inline-flex min-h-9 items-center rounded-lg px-2.5 text-xs font-bold text-seller-muted transition-colors hover:bg-white hover:text-seller-navy focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-seller-gold/20"
                >
                  Clear
                </button>
              </div>
            </div>
          )}
        </section>

        <SellersErrorBanner error={listError} onRetry={handleRefresh} />

        <section
          aria-label="Sellers list"
          className="relative min-w-0 motion-safe:animate-seller-fade-up motion-reduce:animate-none"
          style={{ animationDelay: "160ms" }}
        >
          {isInitialLoading ? (
            <SellersSkeleton rows={6} />
          ) : items.length === 0 ? (
            <SellersEmptyState
              filtered={isFiltered}
              onClearFilters={handleClearFilters}
            />
          ) : (
            <>
              <div className="hidden overflow-hidden rounded-2xl border border-seller-border bg-white shadow-seller md:block">
                <table className="w-full table-fixed">
                  <thead>
                    <tr className="border-b border-seller-border bg-seller-surface-soft">
                      <th className="w-12 px-4 py-3">
                        <input
                          type="checkbox"
                          aria-label="Select all sellers on this page"
                          checked={allOnPageSelected}
                          ref={(el) => {
                            if (el)
                              el.indeterminate =
                                !allOnPageSelected && someOnPageSelected;
                          }}
                          onChange={toggleSelectAll}
                          className="h-4 w-4 cursor-pointer rounded border-seller-border text-seller-navy focus:ring-2 focus:ring-seller-gold/40"
                        />
                      </th>
                      <th className="px-4 py-3 text-left text-[10px] font-black uppercase tracking-wider text-seller-muted">
                        Seller
                      </th>
                      <th className="hidden px-4 py-3 text-left text-[10px] font-black uppercase tracking-wider text-seller-muted lg:table-cell">
                        Contact
                      </th>
                      <th className="px-4 py-3 text-left text-[10px] font-black uppercase tracking-wider text-seller-muted">
                        Status
                      </th>
                      <th className="hidden px-4 py-3 text-left text-[10px] font-black uppercase tracking-wider text-seller-muted xl:table-cell">
                        Registered
                      </th>
                      <th className="w-20 px-4 py-3 text-right text-[10px] font-black uppercase tracking-wider text-seller-muted">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((seller, index) => {
                      const id = deriveSellerId(seller);
                      const name = deriveSellerName(seller);
                      const owner = deriveOwnerName(seller);
                      const email = safeStr(seller?.email, "—");
                      const phone = safeStr(seller?.phone, "—");
                      const createdAt = pick(
                        seller,
                        "createdAt",
                        "created_at"
                      );
                      const isSelected = selectedIds.has(id);
                      const rowBusy = actingId === id;

                      return (
                        <tr
                          key={id || index}
                          data-seller-row
                          className={[
                            "border-b border-seller-border last:border-b-0",
                            "transition-colors duration-150",
                            "hover:bg-seller-gold/5",
                            "motion-reduce:transition-none",
                            isSelected ? "bg-seller-gold/5" : "",
                          ].join(" ")}
                          style={{
                            animation: `seller-fade-up 420ms cubic-bezier(.22,1,.36,1) ${
                              60 + Math.min(index, 8) * 30
                            }ms both`,
                          }}
                        >
                          <td className="px-4 py-3 align-middle">
                            <input
                              type="checkbox"
                              aria-label={`Select ${name}`}
                              checked={isSelected}
                              onChange={() => toggleSelectOne(id)}
                              className="h-4 w-4 cursor-pointer rounded border-seller-border text-seller-navy focus:ring-2 focus:ring-seller-gold/40"
                            />
                          </td>

                          <td className="min-w-0 px-4 py-3 align-middle">
                            <button
                              type="button"
                              onClick={() => openDrawer(seller)}
                              className="group/seller flex w-full min-w-0 items-center gap-3 text-left focus-visible:outline-none"
                            >
                              <SellerAvatar seller={seller} size={40} />
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-extrabold text-seller-navy group-hover/seller:text-seller-gold-deep">
                                  {name}
                                </p>
                                <p className="mt-0.5 truncate text-xs text-seller-muted">
                                  {owner}
                                </p>
                              </div>
                            </button>
                          </td>

                          <td className="hidden min-w-0 px-4 py-3 align-middle lg:table-cell">
                            <p className="truncate text-xs font-semibold text-seller-text">
                              {email}
                            </p>
                            <p className="mt-0.5 truncate text-[11px] text-seller-muted">
                              {phone}
                            </p>
                          </td>

                          <td className="px-4 py-3 align-middle">
                            <SellerStatusBadge
                              status={normalizeStatus(seller)}
                            />
                          </td>

                          <td className="hidden px-4 py-3 align-middle xl:table-cell">
                            <p className="text-xs text-seller-muted">
                              {formatRelative(createdAt)}
                            </p>
                          </td>

                          <td className="px-4 py-3 text-right align-middle">
                            <div className="flex justify-end">
                              <RowActionsMenu
                                seller={seller}
                                disabled={rowBusy || pendingBulk}
                                onView={() => openDrawer(seller)}
                                onApprove={() => handleApprove(seller)}
                                onReject={() =>
                                  openReasonModal("reject", [id])
                                }
                                onSuspend={() =>
                                  openReasonModal("suspend", [id])
                                }
                                onReactivate={() =>
                                  handleReactivate(seller)
                                }
                              />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="space-y-3 md:hidden">
                {items.map((seller, index) => {
                  const id = deriveSellerId(seller);
                  const name = deriveSellerName(seller);
                  const owner = deriveOwnerName(seller);
                  const email = safeStr(seller?.email, "—");
                  const createdAt = pick(seller, "createdAt", "created_at");
                  const isSelected = selectedIds.has(id);
                  const rowBusy = actingId === id;

                  return (
                    <article
                      key={id || index}
                      data-seller-row
                      className={[
                        "relative overflow-hidden rounded-2xl border bg-white p-4 shadow-seller",
                        "transition-all duration-200",
                        isSelected
                          ? "border-seller-gold/60 ring-2 ring-seller-gold/30"
                          : "border-seller-border",
                      ].join(" ")}
                      style={{
                        animation: `seller-fade-up 420ms cubic-bezier(.22,1,.36,1) ${
                          60 + Math.min(index, 8) * 40
                        }ms both`,
                      }}
                    >
                      <div className="flex items-start gap-3">
                        <input
                          type="checkbox"
                          aria-label={`Select ${name}`}
                          checked={isSelected}
                          onChange={() => toggleSelectOne(id)}
                          className="mt-1 h-4 w-4 cursor-pointer rounded border-seller-border text-seller-navy focus:ring-2 focus:ring-seller-gold/40"
                        />

                        <button
                          type="button"
                          onClick={() => openDrawer(seller)}
                          className="flex min-w-0 flex-1 items-start gap-3 text-left"
                        >
                          <SellerAvatar seller={seller} size={44} />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-extrabold text-seller-navy">
                              {name}
                            </p>
                            <p className="mt-0.5 truncate text-xs text-seller-muted">
                              {owner} · {email}
                            </p>
                            <div className="mt-2 flex items-center gap-2">
                              <SellerStatusBadge
                                status={normalizeStatus(seller)}
                                size="sm"
                              />
                              <span className="text-[10px] text-seller-text-faint">
                                {formatRelative(createdAt)}
                              </span>
                            </div>
                          </div>
                        </button>

                        <RowActionsMenu
                          seller={seller}
                          disabled={rowBusy || pendingBulk}
                          onView={() => openDrawer(seller)}
                          onApprove={() => handleApprove(seller)}
                          onReject={() => openReasonModal("reject", [id])}
                          onSuspend={() =>
                            openReasonModal("suspend", [id])
                          }
                          onReactivate={() => handleReactivate(seller)}
                        />
                      </div>
                    </article>
                  );
                })}
              </div>

              {total > 0 && (
                <nav
                  aria-label="Sellers pagination"
                  className="
                    mt-4 flex flex-col items-center justify-between gap-3
                    rounded-2xl border border-seller-border bg-white p-3 shadow-seller-sm
                    sm:flex-row sm:p-4
                  "
                >
                  <p className="m-0 text-[11px] font-semibold text-seller-muted sm:text-xs">
                    Showing{" "}
                    <span className="font-black text-seller-navy">
                      {rangeStart}–{rangeEnd}
                    </span>{" "}
                    of{" "}
                    <span className="font-black text-seller-navy">
                      {total}
                    </span>
                  </p>

                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="
                        inline-flex h-9 items-center gap-1 rounded-lg border border-seller-border bg-white px-3
                        text-xs font-bold text-seller-navy
                        transition-colors hover:border-seller-gold/40 hover:bg-seller-gold/5
                        disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-white
                        focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-seller-gold/20
                        motion-reduce:transition-none
                      "
                      aria-label="Previous page"
                    >
                      <i
                        aria-hidden="true"
                        className="bi bi-chevron-left text-[10px]"
                      />
                      Prev
                    </button>

                    <div className="flex items-center gap-1">
                      {pageList.map((p, i) =>
                        p === "…" ? (
                          <span
                            key={`gap-${i}`}
                            className="px-1.5 text-xs text-seller-muted"
                          >
                            …
                          </span>
                        ) : (
                          <button
                            key={p}
                            type="button"
                            onClick={() => setPage(p)}
                            aria-current={p === page ? "page" : undefined}
                            className={[
                              "inline-flex h-9 min-w-9 items-center justify-center rounded-lg border px-2.5 text-xs font-bold transition-colors",
                              "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-seller-gold/20",
                              "motion-reduce:transition-none",
                              p === page
                                ? "border-seller-navy bg-seller-navy text-white shadow-seller-button"
                                : "border-seller-border bg-white text-seller-navy hover:border-seller-gold/40 hover:bg-seller-gold/5",
                            ].join(" ")}
                          >
                            {p}
                          </button>
                        )
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={page >= totalPages}
                      onClick={() =>
                        setPage((p) => Math.min(totalPages, p + 1))
                      }
                      className="
                        inline-flex h-9 items-center gap-1 rounded-lg border border-seller-border bg-white px-3
                        text-xs font-bold text-seller-navy
                        transition-colors hover:border-seller-gold/40 hover:bg-seller-gold/5
                        disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-white
                        focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-seller-gold/20
                        motion-reduce:transition-none
                      "
                      aria-label="Next page"
                    >
                      Next
                      <i
                        aria-hidden="true"
                        className="bi bi-chevron-right text-[10px]"
                      />
                    </button>
                  </div>
                </nav>
              )}
            </>
          )}
        </section>

        <div aria-hidden="true" className="h-6 sm:h-8 lg:h-12" />
      </div>

      <SellerDetailDrawer
        open={drawer.open}
        seller={drawerSeller}
        loading={drawerLoading}
        busy={drawerBusy}
        onClose={closeDrawer}
        onApprove={() => drawerSeller && handleApprove(drawerSeller)}
        onReject={() =>
          drawerSeller &&
          openReasonModal("reject", [deriveSellerId(drawerSeller)])
        }
        onSuspend={() =>
          drawerSeller &&
          openReasonModal("suspend", [deriveSellerId(drawerSeller)])
        }
        onReactivate={() => drawerSeller && handleReactivate(drawerSeller)}
      />

      <ReasonModal
        open={reasonModal.open}
        mode={reasonModal.mode}
        sellersCount={reasonModal.ids.length}
        pending={pendingBulk}
        onCancel={closeReasonModal}
        onConfirm={confirmReasonModal}
      />

      {mutationError && !notificationAvailable ? (
        <div
          role="alert"
          className="fixed bottom-4 right-4 z-[90] max-w-sm rounded-xl border border-seller-danger-200 bg-seller-danger-50 px-4 py-3 text-xs font-semibold text-seller-danger-800 shadow-seller-lg"
        >
          <i
            aria-hidden="true"
            className="bi bi-exclamation-triangle mr-2"
          />
          {mutationError.message || "Action failed."}
        </div>
      ) : null}
    </main>
  );
};

export default AdminSellers;