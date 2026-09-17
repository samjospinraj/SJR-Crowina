"use strict";

/* =========================================================================
   SubcategoryPermissionDenied — "Access Seal" (final)
   -------------------------------------------------------------------------
   FIXES
   • Removed non-standard breakpoints (xs:, 4xl:) that silently no-oped
   • Removed inline style={{ borderTopColor }} + class .replace() hack —
     fragile ring rotation replaced with a proper dedicated keyframe
   • Replaced all custom animate-[…] keyframes with self-contained spd*
     animations injected once per page
   • Removed duplicated shine logic on Back button (single animation now)
   • Memoized: AmbientBackground, BrandMark, StateBadge, AccessEmblem
   • STATE_CONFIG + card structure frozen at module scope
   • CSS nth-child stagger for content blocks (no inline animationDelay)
   • Faster timings: card 0.18s, emblem 0.22s, ring 1.4s, dot 1.2s
   ========================================================================= */

import React, { memo, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";

/* =========================================================
   STYLE INJECTION — one <style> per page
========================================================= */

const STYLE_ID = "seller-permission-denied-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes spdCardIn {
      from { opacity: 0; transform: translateY(10px) scale(.985); }
      to   { opacity: 1; transform: translateY(0)    scale(1); }
    }
    @keyframes spdRise {
      from { opacity: 0; transform: translateY(6px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes spdPop {
      from { opacity: 0; transform: scale(.9); }
      to   { opacity: 1; transform: scale(1); }
    }
    @keyframes spdSpin {
      to { transform: rotate(360deg); }
    }
    @keyframes spdEmblemPulse {
      0%,100% { transform: scale(1);    box-shadow: 0 8px 24px rgba(7,29,73,.22), 0 0 0 0    currentColor; }
      50%     { transform: scale(1.04); box-shadow: 0 8px 24px rgba(7,29,73,.22), 0 0 0 10px transparent; }
    }
    @keyframes spdDot {
      0%,100% { transform: scale(1);   opacity: .65; }
      50%     { transform: scale(1.9); opacity: 0;   }
    }
    @keyframes spdShine {
      0%   { transform: translateX(-160%) skewX(-20deg); opacity: 0; }
      18%  { opacity: .6; }
      46%  { transform: translateX(260%)  skewX(-20deg); opacity: 0; }
      100% { transform: translateX(260%)  skewX(-20deg); opacity: 0; }
    }

    .spd-card-in   { animation: spdCardIn .18s cubic-bezier(.22,1,.36,1) both; }
    .spd-rise      { animation: spdRise .22s cubic-bezier(.22,1,.36,1) both; }
    .spd-pop       { animation: spdPop .22s cubic-bezier(.34,1.56,.64,1) both; }
    .spd-spin      { animation: spdSpin 1.4s linear infinite; }
    .spd-emblem    { animation: spdEmblemPulse 1.4s ease-in-out infinite; }
    .spd-dot       { animation: spdDot 1.2s ease-in-out infinite; }
    .spd-shine     { animation: spdShine 1.2s ease-in-out; }

    /* Staggered content inside the body */
    .spd-content > .spd-block:nth-child(1) { animation-delay: .04s; }
    .spd-content > .spd-block:nth-child(2) { animation-delay: .08s; }
    .spd-content > .spd-block:nth-child(3) { animation-delay: .12s; }
    .spd-content > .spd-block:nth-child(4) { animation-delay: .16s; }

    @media (prefers-reduced-motion: reduce) {
      .spd-card-in, .spd-rise, .spd-pop,
      .spd-spin, .spd-emblem, .spd-dot, .spd-shine {
        animation: none !important;
      }
    }
  `;
  document.head.appendChild(style);
};

/* =========================================================
   STATE CONFIG — frozen at module level
========================================================= */

const STATE_CONFIG = Object.freeze({
  locked: Object.freeze({
    eyebrow: "Category Protection",
    eyebrowIcon: "bi-shield-lock-fill",
    title: "Subcategory Locked",
    subtitle: "This subcategory is protected",
    badge: "Admin Only",
    badgeDot: "bg-seller-danger-400",

    emblemBorder: "border-seller-danger-300/60",
    emblemRing: "border-seller-danger-400/40",
    emblemArc: "border-t-seller-danger-500",
    emblemBg:
      "bg-gradient-to-br from-seller-danger-500 via-seller-danger-600 to-seller-danger-700",
    emblemText: "text-white",
    emblemIcon: "bi-lock-fill",

    accent: "via-seller-danger-500",

    infoIcon: "bi-shield-exclamation",
    infoTone:
      "border-seller-danger-200 bg-seller-danger-50 text-seller-danger-700",
    infoBody: "text-seller-danger-800/85",
    infoTitle: "text-seller-danger-900",
    infoLabel: "Why is this locked?",
    infoText:
      "Product-linked categories are protected to prevent accidental changes.",

    description:
      "This subcategory is currently linked to a product. Only an administrator can modify locked category information.",

    footer: "Category protection is active",
  }),

  creator: Object.freeze({
    eyebrow: "Access Control",
    eyebrowIcon: "bi-person-lock",
    title: "Permission Denied",
    subtitle: "You cannot modify this subcategory",
    badge: "Creator Only",
    badgeDot: "bg-seller-gold",

    emblemBorder: "border-seller-gold/50",
    emblemRing: "border-seller-gold/40",
    emblemArc: "border-t-seller-gold",
    emblemBg:
      "bg-gradient-to-br from-seller-gold-deep via-seller-gold to-seller-gold-light",
    emblemText: "text-seller-navy",
    emblemIcon: "bi-shield-lock-fill",

    accent: "via-seller-gold",

    infoIcon: "bi-person-check-fill",
    infoTone: "border-seller-gold-200 bg-seller-gold-50 text-seller-gold-700",
    infoBody: "text-seller-gold-800/85",
    infoTitle: "text-seller-gold-900",
    infoLabel: "Who can edit?",
    infoText:
      "Only the authorized creator can edit an unused subcategory.",

    description:
      "Only the creator of this unused subcategory can modify its information.",

    footer: "Creator access control is active",
  }),
});

const ROUTE_BACK = "/seller/categories";

/* =========================================================
   AMBIENT BACKGROUND — static, zero animation
========================================================= */

const AmbientBackground = memo(function AmbientBackground() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      <div className="absolute -left-32 -top-32 h-72 w-72 rounded-full bg-seller-gold-100/40 blur-3xl sm:h-96 sm:w-96" />
      <div className="absolute -bottom-32 -right-32 h-72 w-72 rounded-full bg-seller-navy-soft/25 blur-3xl sm:h-96 sm:w-96" />
      <div className="absolute inset-0 opacity-[0.03] [background-image:linear-gradient(to_right,#071d49_1px,transparent_1px),linear-gradient(to_bottom,#071d49_1px,transparent_1px)] [background-size:36px_36px] sm:[background-size:44px_44px]" />
    </div>
  );
});

/* =========================================================
   BRAND MARK
========================================================= */

const BrandMark = memo(function BrandMark() {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span
        aria-hidden="true"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-seller-gold/30 bg-white/10 text-seller-gold shadow-[0_4px_12px_rgba(212,175,55,0.18)] sm:h-10 sm:w-10 sm:rounded-2xl"
      >
        <i className="bi bi-diagram-3-fill text-sm sm:text-base" />
      </span>

      <div className="min-w-0">
        <span className="block text-[9px] font-extrabold uppercase tracking-[0.18em] text-seller-gold-light sm:text-[10px]">
          Category Management
        </span>
        <span className="mt-0.5 block truncate text-sm font-bold text-white sm:text-base lg:text-lg">
          SJR CROWNIA
        </span>
      </div>
    </div>
  );
});

/* =========================================================
   STATE BADGE — pill in the header top-right
========================================================= */

const StateBadge = memo(function StateBadge({ config }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[9px] font-bold uppercase tracking-wider text-white/90 backdrop-blur-sm sm:px-3 sm:py-1.5 sm:text-[10px]">
      <span aria-hidden="true" className="relative flex h-1.5 w-1.5">
        <span
          className={`spd-dot absolute inset-0 rounded-full ${config.badgeDot}`}
        />
        <span
          className={`relative h-1.5 w-1.5 rounded-full ${config.badgeDot}`}
        />
      </span>
      {config.badge}
    </span>
  );
});

/* =========================================================
   ACCESS EMBLEM — concentric rings + centered shield
========================================================= */

const AccessEmblem = memo(function AccessEmblem({ config }) {
  return (
    <div
      aria-hidden="true"
      className="relative mx-auto flex h-28 w-28 items-center justify-center sm:h-32 sm:w-32 lg:h-36 lg:w-36"
    >
      {/* Static dashed outer ring */}
      <span
        className={`absolute inset-0 rounded-full border border-dashed ${config.emblemRing}`}
      />

      {/* Rotating arc — single moving element */}
      <span
        className={`spd-spin absolute inset-2 rounded-full border-2 border-transparent ${config.emblemArc}`}
      />

      {/* Static inner ring */}
      <span
        className={`absolute inset-5 rounded-full border sm:inset-6 ${config.emblemRing}`}
      />

      {/* Emblem core — solid badge with pulse */}
      <span
        className={[
          "spd-emblem relative flex h-14 w-14 items-center justify-center rounded-2xl border shadow-seller-md",
          "sm:h-16 sm:w-16 sm:rounded-3xl lg:h-20 lg:w-20",
          config.emblemBorder,
          config.emblemBg,
          config.emblemText,
        ].join(" ")}
      >
        <i
          className={`bi ${config.emblemIcon} text-2xl sm:text-3xl lg:text-4xl`}
        />
      </span>
    </div>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */

const SubcategoryPermissionDenied = memo(function SubcategoryPermissionDenied({
  locked = false,
  reason = "",
}) {
  ensureStyles();

  const navigate = useNavigate();

  const config = useMemo(
    () => (locked ? STATE_CONFIG.locked : STATE_CONFIG.creator),
    [locked]
  );

  const description =
    typeof reason === "string" && reason.trim()
      ? reason.trim()
      : config.description;

  const handleBack = useCallback(() => {
    navigate(ROUTE_BACK);
  }, [navigate]);

  return (
    <main
      role="alert"
      aria-live="polite"
      aria-labelledby="spd-title"
      aria-describedby="spd-description"
      className="relative flex min-h-screen min-h-dvh w-full items-center justify-center overflow-hidden bg-gradient-to-br from-seller-cream via-seller-surface to-seller-ivory px-3 py-6 sm:px-6 sm:py-10 lg:px-8 lg:py-14 xl:px-10 2xl:px-12 2xl:py-20"
    >
      <AmbientBackground />

      {/* Main card */}
      <section className="spd-card-in relative z-10 w-full max-w-sm overflow-hidden rounded-3xl border border-seller-border bg-seller-surface/95 shadow-seller-xl backdrop-blur-sm sm:max-w-lg lg:max-w-4xl xl:max-w-5xl 2xl:max-w-6xl">
        {/* ============== HEADER ============== */}
        <header className="relative overflow-hidden bg-gradient-to-br from-seller-navy-deep via-seller-navy to-seller-navy-light px-5 py-4 text-white sm:px-7 sm:py-5 lg:px-9 lg:py-6">
          <span
            aria-hidden="true"
            className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-transparent to-transparent ${config.accent}`}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-20 h-40 w-40 rounded-full bg-seller-gold/10 blur-3xl sm:h-52 sm:w-52"
          />

          <div className="relative flex items-center justify-between gap-3">
            <BrandMark />
            <StateBadge config={config} />
          </div>
        </header>

        {/* ============== BODY ============== */}
        <div className="relative flex flex-col gap-6 px-5 py-6 sm:gap-7 sm:px-8 sm:py-7 lg:flex-row lg:items-center lg:gap-10 lg:px-10 lg:py-9 xl:gap-12 xl:px-12 xl:py-10">
          {/* LEFT — EMBLEM */}
          <div className="shrink-0">
            <AccessEmblem config={config} />
            <p className="mt-3 text-center text-[9px] font-black uppercase tracking-[0.16em] text-seller-muted sm:text-[10px]">
              {config.eyebrow}
            </p>
          </div>

          {/* RIGHT — CONTENT */}
          <div className="spd-content min-w-0 flex-1">
            {/* Eyebrow chip */}
            <div className="spd-block spd-pop inline-flex items-center gap-1.5 rounded-full border border-seller-border bg-seller-surface-soft px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-[0.14em] text-seller-navy sm:px-3 sm:py-1.5 sm:text-[10px]">
              <i
                className={`bi ${config.eyebrowIcon} text-[10px] text-seller-gold-700`}
                aria-hidden="true"
              />
              {config.eyebrow}
            </div>

            {/* Title + subtitle */}
            <h1
              id="spd-title"
              className="spd-block spd-rise mt-2.5 text-2xl font-black leading-[1.1] tracking-tight text-seller-navy sm:text-3xl lg:text-[2rem] xl:text-4xl 2xl:text-[2.5rem]"
            >
              {config.title}
            </h1>

            <p className="mt-1 text-[11px] font-bold uppercase tracking-[0.1em] text-seller-gold-700 sm:text-xs">
              {config.subtitle}
            </p>

            <p
              id="spd-description"
              className="spd-block spd-rise mt-3 max-w-xl text-xs leading-5 text-seller-muted sm:text-sm sm:leading-6 lg:text-[15px] lg:leading-7"
            >
              {description}
            </p>

            {/* Info chip + action */}
            <div className="spd-block spd-rise mt-5 sm:mt-6">
              <div
                className={`flex items-start gap-3 rounded-xl border px-3 py-2.5 sm:px-3.5 sm:py-3 ${config.infoTone}`}
              >
                <span
                  aria-hidden="true"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/60 bg-white/70 sm:h-8 sm:w-8 sm:rounded-xl"
                >
                  <i
                    className={`bi ${config.infoIcon} text-[12px] sm:text-sm`}
                  />
                </span>

                <div className="min-w-0 flex-1">
                  <p
                    className={`text-[10px] font-black uppercase tracking-[0.12em] sm:text-[11px] ${config.infoTitle}`}
                  >
                    {config.infoLabel}
                  </p>
                  <p
                    className={`mt-0.5 text-[10px] leading-4 sm:text-[11px] sm:leading-5 ${config.infoBody}`}
                  >
                    {config.infoText}
                  </p>
                </div>
              </div>

              {/* Back button */}
              <button
                type="button"
                onClick={handleBack}
                className="group/back relative mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 overflow-hidden rounded-xl border border-seller-gold/55 bg-gradient-to-br from-seller-navy to-seller-navy-light px-5 py-2.5 text-sm font-extrabold text-white shadow-seller-button transition-[transform,box-shadow,border-color] duration-150 ease-out hover:-translate-y-0.5 hover:border-seller-gold hover:shadow-seller-button-hover active:translate-y-0 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2 motion-reduce:transform-none motion-reduce:transition-none sm:mt-5 sm:w-auto sm:min-w-[220px] lg:min-h-[48px]"
              >
                <span
                  aria-hidden="true"
                  className="spd-shine pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 bg-gradient-to-r from-transparent via-white/25 to-transparent opacity-0 transition-opacity duration-200 group-hover/back:opacity-100"
                />

                <i
                  className="bi bi-arrow-left relative text-base transition-transform duration-150 group-hover/back:-translate-x-0.5 motion-reduce:transform-none"
                  aria-hidden="true"
                />
                <span className="relative">Back to Categories</span>
              </button>
            </div>
          </div>
        </div>

        {/* ============== FOOTER ============== */}
        <div className="flex items-center justify-center gap-2 border-t border-seller-border-light bg-seller-cream/60 px-5 py-3 text-[10px] font-semibold text-seller-muted sm:px-8 sm:py-3.5 sm:text-[11px] lg:px-10 lg:text-xs">
          <i
            className="bi bi-shield-check text-seller-emerald-600"
            aria-hidden="true"
          />
          <span>SJR CROWNIA · {config.footer}</span>
        </div>

        {/* Bottom accent */}
        <span
          aria-hidden="true"
          className="block h-1 w-full bg-gradient-to-r from-transparent via-seller-gold to-transparent opacity-70"
        />
      </section>
    </main>
  );
});

export default SubcategoryPermissionDenied;