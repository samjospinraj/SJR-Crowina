"use strict";

/* =========================================================================
   SubcategorySubmitError — "Smart Error Signal" (final)
   -------------------------------------------------------------------------
   FIXES
   • Removed non-standard breakpoint (min-[375px]:)
   • Removed arbitrary max-w-[1920px] → max-w-6xl 2xl:max-w-7xl
   • Replaced every inline animate-[…] custom keyframe with self-contained
     sse* animations injected once per page
   • Fixed info tone: seller-info-* doesn't exist → seller-sapphire-*
     (matches the rest of your design system)
   • Extracted + memoized: ErrorIcon, ErrorBadge, RecoveryHint, SideMark
   • ERROR_PRESETS + TONE_STYLES frozen at module scope
   • resolvePresetKey hoisted and hardened (checks message text for common
     phrases even when codes are missing)
   • Removed duplicate desktop error mark complexity — single, tone-aware
   • All animations are transform/opacity — GPU only
   ========================================================================= */

import { memo, useCallback, useMemo } from "react";

/* =========================================================
   STYLE INJECTION — one <style> per page
========================================================= */

const STYLE_ID = "seller-submit-error-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes sseEnter {
      from { opacity: 0; transform: translateY(-4px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes ssePop {
      from { opacity: 0; transform: scale(.9); }
      to   { opacity: 1; transform: scale(1); }
    }
    @keyframes ssePulse {
      0%,100% { transform: scale(1);   opacity: .65; }
      50%     { transform: scale(2);   opacity: 0;   }
    }
    @keyframes sseGlow {
      0%,100% { opacity: .55; transform: scale(1);    }
      50%     { opacity: .75; transform: scale(1.08); }
    }

    .sse-enter { animation: sseEnter .18s cubic-bezier(.22,1,.36,1) both; }
    .sse-pop   { animation: ssePop .18s cubic-bezier(.34,1.56,.64,1) both; }
    .sse-pulse { animation: ssePulse 1.6s ease-in-out infinite; }
    .sse-glow  { animation: sseGlow 8s ease-in-out infinite; }

    @media (prefers-reduced-motion: reduce) {
      .sse-enter, .sse-pop, .sse-pulse, .sse-glow {
        animation: none !important;
      }
    }
  `;
  document.head.appendChild(style);
};

/* =========================================================
   ERROR PRESETS — frozen, module scope
========================================================= */

const ERROR_PRESETS = Object.freeze({
  duplicate: Object.freeze({
    eyebrow: "Name in use",
    eyebrowIcon: "bi-copy",
    title: "This name is already in use",
    hint:
      "Pick a different name, or open the existing subcategory and edit it instead.",
    icon: "bi-copy",
    tone: "warning",
    defaultAction: "View existing",
  }),
  validation: Object.freeze({
    eyebrow: "Invalid details",
    eyebrowIcon: "bi-pencil-square",
    title: "Some details need your attention",
    hint:
      "Review the highlighted fields above and fix any issues before saving.",
    icon: "bi-pencil-square",
    tone: "warning",
  }),
  network: Object.freeze({
    eyebrow: "Connection issue",
    eyebrowIcon: "bi-wifi-off",
    title: "Could not reach the server",
    hint:
      "Check your internet connection and try again. If the problem persists, contact support.",
    icon: "bi-wifi-off",
    tone: "info",
  }),
  permission: Object.freeze({
    eyebrow: "Access denied",
    eyebrowIcon: "bi-shield-lock",
    title: "You don't have permission",
    hint:
      "Only the creator or an administrator can modify this subcategory.",
    icon: "bi-shield-lock",
    tone: "danger",
  }),
  notFound: Object.freeze({
    eyebrow: "Not found",
    eyebrowIcon: "bi-search",
    title: "This subcategory no longer exists",
    hint:
      "It may have been deleted or moved. Return to the subcategory list to see what's available.",
    icon: "bi-search",
    tone: "danger",
  }),
  server: Object.freeze({
    eyebrow: "Server error",
    eyebrowIcon: "bi-server",
    title: "Something went wrong on our end",
    hint:
      "Please wait a moment and try again. If the issue persists, contact support.",
    icon: "bi-server",
    tone: "danger",
  }),
  default: Object.freeze({
    eyebrow: "Unable to save",
    eyebrowIcon: "bi-exclamation-circle-fill",
    title: "We couldn't save this subcategory",
    hint: "Please review the form details and try again.",
    icon: "bi-exclamation-triangle-fill",
    tone: "danger",
  }),
});

/* =========================================================
   TONE STYLES — frozen, module scope
   (info uses seller-sapphire-* — matches rest of system)
========================================================= */

const TONE_STYLES = Object.freeze({
  danger: Object.freeze({
    container:
      "border-seller-danger-200 bg-gradient-to-br from-seller-danger-50 via-white to-seller-ivory",
    accent: "from-seller-danger-600 via-seller-danger-400 to-transparent",
    glow: "bg-seller-danger-200/30",
    iconWrap:
      "border-seller-danger-200 bg-gradient-to-br from-seller-danger-100 to-seller-danger-50 text-seller-danger-600",
    iconRing: "border-seller-danger-300/60",
    eyebrow: "text-seller-danger-700",
    chip: "border-seller-danger-200 bg-seller-danger-100 text-seller-danger-700",
    dot: "bg-seller-danger-500",
    message: "text-seller-danger-700",
    hintCard: "border-seller-danger-100",
    hintIcon: "text-seller-danger-500",
    hintText: "text-seller-danger-600/90",
    sideMark:
      "border-seller-danger-100 bg-seller-danger-50 text-seller-danger-500",
    actionBtn:
      "border-seller-danger-200 bg-seller-danger-50 text-seller-danger-700 hover:border-seller-danger-300 hover:bg-seller-danger-100",
    bottomAccent: "via-seller-danger-300",
  }),
  warning: Object.freeze({
    container:
      "border-seller-warning-200 bg-gradient-to-br from-seller-warning-50 via-white to-seller-ivory",
    accent: "from-seller-warning-600 via-seller-warning-400 to-transparent",
    glow: "bg-seller-warning-200/30",
    iconWrap:
      "border-seller-warning-200 bg-gradient-to-br from-seller-warning-100 to-seller-warning-50 text-seller-warning-700",
    iconRing: "border-seller-warning-300/60",
    eyebrow: "text-seller-warning-800",
    chip: "border-seller-warning-200 bg-seller-warning-100 text-seller-warning-800",
    dot: "bg-seller-warning-500",
    message: "text-seller-warning-800",
    hintCard: "border-seller-warning-100",
    hintIcon: "text-seller-warning-600",
    hintText: "text-seller-warning-700/90",
    sideMark:
      "border-seller-warning-100 bg-seller-warning-50 text-seller-warning-600",
    actionBtn:
      "border-seller-warning-200 bg-seller-warning-50 text-seller-warning-800 hover:border-seller-warning-300 hover:bg-seller-warning-100",
    bottomAccent: "via-seller-warning-300",
  }),
  info: Object.freeze({
    container:
      "border-seller-sapphire-200 bg-gradient-to-br from-seller-sapphire-50 via-white to-seller-ivory",
    accent: "from-seller-sapphire-600 via-seller-sapphire-400 to-transparent",
    glow: "bg-seller-sapphire-200/30",
    iconWrap:
      "border-seller-sapphire-200 bg-gradient-to-br from-seller-sapphire-100 to-seller-sapphire-50 text-seller-sapphire-700",
    iconRing: "border-seller-sapphire-300/60",
    eyebrow: "text-seller-sapphire-800",
    chip: "border-seller-sapphire-200 bg-seller-sapphire-100 text-seller-sapphire-800",
    dot: "bg-seller-sapphire-500",
    message: "text-seller-sapphire-800",
    hintCard: "border-seller-sapphire-100",
    hintIcon: "text-seller-sapphire-600",
    hintText: "text-seller-sapphire-700/90",
    sideMark:
      "border-seller-sapphire-100 bg-seller-sapphire-50 text-seller-sapphire-600",
    actionBtn:
      "border-seller-sapphire-200 bg-seller-sapphire-50 text-seller-sapphire-800 hover:border-seller-sapphire-300 hover:bg-seller-sapphire-100",
    bottomAccent: "via-seller-sapphire-300",
  }),
});

/* =========================================================
   PRESET RESOLVER — one pass, no allocations
========================================================= */

const resolvePresetKey = (errorCode, message) => {
  const code = String(errorCode ?? "").trim().toUpperCase();
  const text = String(message ?? "").toLowerCase();

  /* Duplicate / conflict */
  if (
    code.includes("DUPLICATE") ||
    code.includes("CONFLICT") ||
    code.includes("EXISTS") ||
    code.includes("ALREADY") ||
    code === "409"
  ) {
    return "duplicate";
  }

  /* Validation */
  if (
    code.includes("VALIDATION") ||
    code.includes("INVALID") ||
    code === "400" ||
    code === "422"
  ) {
    return "validation";
  }

  /* Network */
  if (
    code.includes("NETWORK") ||
    code.includes("TIMEOUT") ||
    code.includes("OFFLINE") ||
    code === "0"
  ) {
    return "network";
  }

  /* Permission */
  if (
    code.includes("UNAUTHORIZED") ||
    code.includes("FORBIDDEN") ||
    code.includes("PERMISSION") ||
    code === "401" ||
    code === "403"
  ) {
    return "permission";
  }

  /* Not found */
  if (code.includes("NOT_FOUND") || code === "404") {
    return "notFound";
  }

  /* Server */
  if (
    code.includes("SERVER") ||
    code === "500" ||
    code === "502" ||
    code === "503"
  ) {
    return "server";
  }

  /* Message-based fallback */
  if (
    text.includes("already exists") ||
    text.includes("already in use") ||
    text.includes("duplicate")
  ) {
    return "duplicate";
  }
  if (text.includes("permission") || text.includes("not allowed")) {
    return "permission";
  }
  if (text.includes("network") || text.includes("offline")) {
    return "network";
  }
  if (text.includes("not found") || text.includes("no longer")) {
    return "notFound";
  }

  return "default";
};

/* =========================================================
   ERROR ICON — memoized
========================================================= */

const ErrorIcon = memo(function ErrorIcon({ preset, tone }) {
  return (
    <span
      aria-hidden="true"
      className={[
        "sse-pop relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border shadow-seller-xs",
        "sm:h-10 sm:w-10 sm:rounded-2xl md:h-11 md:w-11",
        tone.iconWrap,
      ].join(" ")}
    >
      <span
        className={[
          "sse-pulse pointer-events-none absolute inset-0 rounded-xl border sm:rounded-2xl",
          tone.iconRing,
        ].join(" ")}
      />
      <i
        className={`bi ${preset.icon} relative z-10 text-sm sm:text-base md:text-lg`}
      />
    </span>
  );
});

/* =========================================================
   ERROR BADGE — memoized
========================================================= */

const ErrorBadge = memo(function ErrorBadge({ tone }) {
  return (
    <span
      className={[
        "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5",
        "text-[8px] font-bold uppercase tracking-[0.1em]",
        "sm:px-2.5 sm:py-1 sm:text-[9px] md:text-[10px]",
        tone.chip,
      ].join(" ")}
    >
      <span aria-hidden="true" className="relative flex h-1.5 w-1.5">
        <span
          className={`sse-pulse absolute inset-0 rounded-full ${tone.dot}`}
        />
        <span className={`relative h-1.5 w-1.5 rounded-full ${tone.dot}`} />
      </span>
      Error
    </span>
  );
});

/* =========================================================
   RECOVERY HINT — memoized
========================================================= */

const RecoveryHint = memo(function RecoveryHint({
  tone,
  hint,
  actionLabel,
  onAction,
}) {
  const showAction =
    Boolean(actionLabel) && typeof onAction === "function";

  return (
    <div
      className={[
        "mt-2.5 flex min-w-0 flex-col gap-2 rounded-xl border bg-seller-surface-soft px-2.5 py-2",
        "sm:mt-3 sm:flex-row sm:items-center sm:justify-between sm:px-3 sm:py-2.5",
        tone.hintCard,
      ].join(" ")}
    >
      <div className="flex min-w-0 items-start gap-2 sm:items-center">
        <i
          aria-hidden="true"
          className={[
            "bi bi-arrow-repeat mt-0.5 shrink-0 text-[11px]",
            "sm:mt-0 sm:text-xs md:text-sm",
            tone.hintIcon,
          ].join(" ")}
        />
        <span
          className={[
            "min-w-0 text-[10px] font-medium leading-4",
            "sm:text-[11px] sm:leading-5 md:text-xs",
            tone.hintText,
          ].join(" ")}
        >
          {hint}
        </span>
      </div>

      {showAction ? (
        <button
          type="button"
          onClick={onAction}
          className={[
            "group/action inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1 text-[10px] font-extrabold sm:text-[11px]",
            "transition-[transform,background-color,border-color] duration-100 ease-out",
            "hover:-translate-y-px motion-reduce:transform-none motion-reduce:transition-none",
            "focus:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold/30",
            tone.actionBtn,
          ].join(" ")}
        >
          <i
            aria-hidden="true"
            className="bi bi-arrow-up-right text-[11px]"
          />
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
});

/* =========================================================
   SIDE MARK — memoized
========================================================= */

const SideMark = memo(function SideMark({ tone }) {
  return (
    <span
      aria-hidden="true"
      className="hidden shrink-0 items-center justify-center sm:flex"
    >
      <span
        className={[
          "flex h-8 w-8 items-center justify-center rounded-xl border shadow-seller-xs",
          "transition-transform duration-150 ease-out group-hover/error:scale-105",
          "motion-reduce:transition-none motion-reduce:transform-none",
          "md:h-9 md:w-9 md:rounded-2xl",
          tone.sideMark,
        ].join(" ")}
      >
        <i className="bi bi-x-lg text-xs md:text-sm" />
      </span>
    </span>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */

const SubcategorySubmitError = memo(function SubcategorySubmitError({
  message = "",
  errorCode = "",
  actionLabel = "",
  onAction,
}) {
  ensureStyles();

  const safeMessage =
    typeof message === "string" ? message.trim() : "";

  const presetKey = useMemo(
    () => resolvePresetKey(errorCode, safeMessage),
    [errorCode, safeMessage]
  );

  const preset = ERROR_PRESETS[presetKey] || ERROR_PRESETS.default;
  const tone = TONE_STYLES[preset.tone] || TONE_STYLES.danger;

  const handleAction = useCallback(() => {
    if (typeof onAction === "function") onAction();
  }, [onAction]);

  /* Empty message → render nothing */
  if (!safeMessage) return null;

  const resolvedActionLabel =
    actionLabel || preset.defaultAction || "";

  return (
    <div
      role="alert"
      aria-live="assertive"
      aria-atomic="true"
      aria-label={preset.title}
      className={[
        "sse-enter group/error relative isolate w-full min-w-0 overflow-hidden border-b",
        tone.container,
      ].join(" ")}
    >
      {/* Top accent */}
      <span
        aria-hidden="true"
        className={[
          "pointer-events-none absolute left-0 top-0 h-[2px] w-20 bg-gradient-to-r sm:w-28 lg:w-36",
          tone.accent,
        ].join(" ")}
      />

      {/* Corner glow — 8s pulse */}
      <span
        aria-hidden="true"
        className={[
          "sse-glow pointer-events-none absolute -right-16 -top-20 h-40 w-40 rounded-full blur-3xl sm:h-48 sm:w-48 lg:h-56 lg:w-56",
          tone.glow,
        ].join(" ")}
      />

      {/* Content */}
      <div className="relative z-10 mx-auto flex w-full max-w-6xl min-w-0 items-start gap-3 px-3 py-3.5 sm:gap-4 sm:px-6 sm:py-4 lg:px-8 lg:py-5 xl:px-10 2xl:max-w-7xl 2xl:px-12">
        <ErrorIcon preset={preset} tone={tone} />

        <div className="min-w-0 flex-1">
          {/* Eyebrow + badge */}
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5">
            <span
              className={[
                "inline-flex min-w-0 items-center gap-1.5 text-[9px] font-extrabold uppercase tracking-[0.14em]",
                "sm:text-[10px] sm:tracking-[0.16em] md:text-[11px]",
                tone.eyebrow,
              ].join(" ")}
            >
              <i
                aria-hidden="true"
                className={`bi ${preset.eyebrowIcon} shrink-0`}
              />
              <span className="truncate">{preset.eyebrow}</span>
            </span>

            <ErrorBadge tone={tone} />
          </div>

          {/* Title */}
          <h3
            className={[
              "mt-1.5 text-[12px] font-extrabold leading-5 tracking-[-0.01em] sm:text-sm md:text-[15px]",
              tone.message,
            ].join(" ")}
          >
            {preset.title}
          </h3>

          {/* Message */}
          <p
            className={[
              "mt-1 max-w-4xl break-words text-[11px] font-semibold leading-5",
              "sm:text-xs sm:leading-5 md:text-sm md:leading-6 lg:text-[15px]",
              tone.message,
            ].join(" ")}
          >
            {safeMessage}
          </p>

          <RecoveryHint
            tone={tone}
            hint={preset.hint}
            actionLabel={resolvedActionLabel}
            onAction={handleAction}
          />
        </div>

        <SideMark tone={tone} />
      </div>

      {/* Bottom accent */}
      <span
        aria-hidden="true"
        className={[
          "pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent to-transparent",
          tone.bottomAccent,
        ].join(" ")}
      />
    </div>
  );
});

export default SubcategorySubmitError;