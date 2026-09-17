"use strict";

/* =========================================================================
   CategoryFormMessages — "Guided Alert" (unified)
   -------------------------------------------------------------------------
   ONE component, TWO responsibilities
     1. Form feedback      → success / error, in BOTH create and edit modes
     2. Advisory notice    → lock / permission / admin, edit mode only

   PRIORITY (highest wins)
     success  >  error  >  advisory(locked)  >  advisory(noPermission)  >  advisory(admin)

   FIXES
   • Create-mode errors and successes are no longer swallowed
   • Handles every prop the caller (CategoryForm) actually passes
   • Ignores unknown props safely (no silent breakage)
   • Removed duplicated "motion-reduce:animate-none" class (already handled
     via the injected stylesheet @media query)
   • Single <style> tag, CSS-only animations, memoized, zero state

   A11Y
   • role="alert" + aria-live="assertive" for danger / warning
   • role="status" + aria-live="polite" for success / royal / info
   • All decorative elements aria-hidden
   ========================================================================= */

import React, { memo, useMemo } from "react";

/* =========================================================
   STYLE INJECTION — one <style> per page
========================================================= */

const STYLE_ID = "seller-form-messages-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes sfmEnter {
      from { opacity: 0; transform: translateY(6px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes sfmDot {
      0%,100% { transform: scale(1);   opacity: .55; }
      50%     { transform: scale(1.8); opacity: 0;   }
    }

    .sfm-enter { animation: sfmEnter .3s cubic-bezier(.22,1,.36,1) both; }
    .sfm-dot   { animation: sfmDot 2.4s ease-in-out infinite; }

    @media (prefers-reduced-motion: reduce) {
      .sfm-enter, .sfm-dot { animation: none !important; }
    }
  `;
  document.head.appendChild(style);
};

/* =========================================================
   TONES — module level, pre-computed
========================================================= */

const TONES = {
  success: {
    wrap: "border-seller-emerald-200/80 bg-gradient-to-br from-seller-emerald-50 to-seller-emerald-50/40",
    accent: "from-seller-emerald-400 via-seller-emerald-300 to-transparent",
    icon: "border-seller-emerald-200 bg-gradient-to-br from-white to-seller-emerald-100 text-seller-emerald-700",
    dot: "bg-seller-emerald-500",
    eyebrow: "text-seller-emerald-700",
    title: "text-seller-emerald-900",
    body: "text-seller-emerald-800/90",
    tip: "border-seller-emerald-200/70 bg-white/70 text-seller-emerald-800",
    tipIcon: "text-seller-emerald-600",
  },
  danger: {
    wrap: "border-seller-danger-200/80 bg-gradient-to-br from-seller-danger-50 to-seller-danger-50/40",
    accent: "from-seller-danger-400 via-seller-danger-300 to-transparent",
    icon: "border-seller-danger-200 bg-gradient-to-br from-white to-seller-danger-100 text-seller-danger-700",
    dot: "bg-seller-danger-500",
    eyebrow: "text-seller-danger-700",
    title: "text-seller-danger-900",
    body: "text-seller-danger-800/90",
    tip: "border-seller-danger-200/70 bg-white/70 text-seller-danger-800",
    tipIcon: "text-seller-danger-600",
  },
  warning: {
    wrap: "border-seller-warning-200/80 bg-gradient-to-br from-seller-warning-50 to-seller-warning-50/40",
    accent: "from-seller-warning-400 via-seller-warning-300 to-transparent",
    icon: "border-seller-warning-200 bg-gradient-to-br from-white to-seller-warning-100 text-seller-warning-700",
    dot: "bg-seller-warning-500",
    eyebrow: "text-seller-warning-700",
    title: "text-seller-warning-900",
    body: "text-seller-warning-800/90",
    tip: "border-seller-warning-200/70 bg-white/70 text-seller-warning-800",
    tipIcon: "text-seller-warning-600",
  },
  royal: {
    wrap: "border-seller-gold/30 bg-gradient-to-br from-seller-navy-soft to-seller-surface",
    accent: "from-seller-gold-deep via-seller-gold to-transparent",
    icon: "border-seller-gold/40 bg-gradient-to-br from-seller-navy to-seller-navy-light text-seller-gold",
    dot: "bg-seller-gold-500",
    eyebrow: "text-seller-gold-deep",
    title: "text-seller-navy",
    body: "text-seller-navy-light",
    tip: "border-seller-gold/30 bg-white/60 text-seller-navy-light",
    tipIcon: "text-seller-gold",
  },
};

/* =========================================================
   MESSAGE TEMPLATES — pre-computed
========================================================= */

const MSG = {
  successCreate: {
    tone: "success",
    icon: "bi-check-circle-fill",
    eyebrow: "Success",
    title: "Category created",
    tip: "You can manage it any time from the Categories page.",
  },
  successUpdate: {
    tone: "success",
    icon: "bi-check-circle-fill",
    eyebrow: "Success",
    title: "Category updated",
    tip: "Your changes are live in the catalogue.",
  },
  errorCreate: {
    tone: "danger",
    icon: "bi-exclamation-triangle-fill",
    eyebrow: "Couldn't create",
    title: "We couldn't create this category",
    tip: "Review the fields above, then try again.",
  },
  errorUpdate: {
    tone: "danger",
    icon: "bi-exclamation-triangle-fill",
    eyebrow: "Couldn't update",
    title: "We couldn't update this category",
    tip: "Review the fields above, then try again.",
  },
  locked: {
    tone: "warning",
    icon: "bi-lock-fill",
    eyebrow: "Locked",
    title: "Category is locked",
    body: "This category is already linked with products. Editing is restricted to administrators.",
    tip: "Contact an administrator if you need access.",
  },
  noPermission: {
    tone: "danger",
    icon: "bi-shield-exclamation",
    eyebrow: "Permission restricted",
    title: "You can't edit this category",
    body: "You can only edit categories created by your seller account.",
    tip: "Contact an administrator if you need access.",
  },
  admin: {
    tone: "royal",
    icon: "bi-shield-check",
    eyebrow: "Administrative access",
    title: "You have full control",
    body: "You have administrative permission to manage this category.",
  },
};

/* =========================================================
   MESSAGE RESOLVER — one function, deterministic priority
========================================================= */

const resolveMessage = ({
  mode,
  error,
  success,
  categoryLocked,
  hasAdministrativeAccess,
  categoryCreatedByCurrentSeller,
  isSuperAdmin,
}) => {
  const isEdit = mode === "edit";

  /* 1. Success — highest priority, any mode */
  if (success) {
    const base = isEdit ? MSG.successUpdate : MSG.successCreate;
    return { ...base, body: String(success) };
  }

  /* 2. Form-level error — any mode */
  if (error) {
    const base = isEdit ? MSG.errorUpdate : MSG.errorCreate;
    return { ...base, body: String(error) };
  }

  /* 3. Advisory — edit mode only */
  if (!isEdit) return null;

  const isAdmin = hasAdministrativeAccess || isSuperAdmin;

  if (categoryLocked && !isAdmin) return MSG.locked;
  if (!categoryCreatedByCurrentSeller && !isAdmin) return MSG.noPermission;
  if (isAdmin) return MSG.admin;

  return null;
};

/* =========================================================
   COMPONENT
========================================================= */

const CategoryFormMessages = memo(function CategoryFormMessages({
  /* Form feedback */
  mode = "create",
  error = "",
  success = "",

  /* Advisory (edit-mode only) */
  categoryLocked = false,
  hasAdministrativeAccess = false,
  categoryCreatedByCurrentSeller = true,
  isSuperAdmin = false,
}) {
  ensureStyles();

  const message = useMemo(
    () =>
      resolveMessage({
        mode,
        error,
        success,
        categoryLocked,
        hasAdministrativeAccess,
        categoryCreatedByCurrentSeller,
        isSuperAdmin,
      }),
    [
      mode,
      error,
      success,
      categoryLocked,
      hasAdministrativeAccess,
      categoryCreatedByCurrentSeller,
      isSuperAdmin,
    ]
  );

  if (!message) return null;

  const tone = TONES[message.tone] || TONES.warning;
  const isAlert =
    message.tone === "danger" || message.tone === "warning";

  return (
    <div
      role={isAlert ? "alert" : "status"}
      aria-live={isAlert ? "assertive" : "polite"}
      className={[
        "sfm-enter group relative isolate overflow-hidden rounded-2xl border p-4 shadow-seller-xs",
        "transition-[box-shadow] duration-200 ease-out hover:shadow-seller-sm",
        "sm:rounded-3xl sm:p-5",
        tone.wrap,
      ].join(" ")}
    >
      {/* Top accent bar */}
      <span
        aria-hidden="true"
        className={[
          "pointer-events-none absolute inset-x-0 top-0 h-[3px]",
          "bg-gradient-to-r opacity-85",
          tone.accent,
        ].join(" ")}
      />

      {/* Soft corner glow */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -top-20 h-40 w-40 rounded-full bg-white/45 blur-3xl"
      />

      <div className="relative flex items-start gap-3 sm:gap-4">
        {/* Icon bubble */}
        <span
          aria-hidden="true"
          className={[
            "flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border shadow-seller-xs",
            "transition-transform duration-200 ease-out group-hover:scale-[1.04]",
            "motion-reduce:transform-none",
            "sm:h-12 sm:w-12",
            tone.icon,
          ].join(" ")}
        >
          <i className={`bi ${message.icon} text-lg sm:text-xl`} />
        </span>

        {/* Content */}
        <div className="min-w-0 flex-1">
          {/* Eyebrow */}
          <div className="flex items-center gap-2">
            <span className="relative flex h-1.5 w-1.5 shrink-0">
              <span
                className={`sfm-dot absolute inset-0 rounded-full ${tone.dot}`}
              />
              <span
                className={`relative h-1.5 w-1.5 rounded-full ${tone.dot}`}
              />
            </span>
            <span
              className={[
                "text-[10px] font-extrabold uppercase tracking-[0.16em]",
                "sm:text-[11px]",
                tone.eyebrow,
              ].join(" ")}
            >
              {message.eyebrow}
            </span>
          </div>

          {/* Title */}
          <h3
            className={[
              "mt-1 text-sm font-extrabold tracking-[-0.01em]",
              "sm:text-[15px]",
              tone.title,
            ].join(" ")}
          >
            {message.title}
          </h3>

          {/* Body */}
          {message.body ? (
            <p
              className={[
                "mt-1 text-[12px] leading-5",
                "sm:text-[13px] sm:leading-6",
                tone.body,
              ].join(" ")}
            >
              {message.body}
            </p>
          ) : null}

          {/* Actionable tip */}
          {message.tip ? (
            <div
              className={[
                "mt-2.5 inline-flex max-w-full items-start gap-1.5 rounded-lg border px-2.5 py-1.5",
                "text-[11px] font-medium sm:text-[12px]",
                tone.tip,
              ].join(" ")}
            >
              <i
                aria-hidden="true"
                className={`bi bi-lightbulb-fill mt-[2px] shrink-0 text-[11px] ${tone.tipIcon}`}
              />
              <span className="leading-4">{message.tip}</span>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
});

export default CategoryFormMessages;