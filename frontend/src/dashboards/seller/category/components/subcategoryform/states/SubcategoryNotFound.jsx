"use strict";

/* =========================================================================
   SubcategoryNotFound — "Signal Lost" (final)
   -------------------------------------------------------------------------
   FIXES
   • Removed non-standard breakpoints (xs:, 4xl:, 2xl:py-18) that silently
     no-oped in default Tailwind
   • Removed inline style={{ animation }} on trail nodes and recovery hints
     → CSS nth-child stagger via injected stylesheet
   • Replaced every animate-[…] custom-keyframe utility with self-contained
     sln* keyframes injected once per page
   • Removed duplicated animation on primary button (opacity + keyframe
     combo was fragile)
   • All sub-components memoized: AmbientBackground, BrandMark, TrailNode,
     HierarchyTrail, RecoveryHint
   • Trail data + recovery hints frozen at module level
   • Grid for hints uses `sm:` only — mobile stacks, tablet+ becomes 3-up
   ========================================================================= */

import React, { memo, useCallback } from "react";
import { useNavigate } from "react-router-dom";

/* =========================================================
   STYLE INJECTION — one <style> per page
========================================================= */

const STYLE_ID = "seller-subcategory-notfound-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes slnCardIn {
      from { opacity: 0; transform: translateY(10px) scale(.985); }
      to   { opacity: 1; transform: translateY(0)    scale(1); }
    }
    @keyframes slnRise {
      from { opacity: 0; transform: translateY(6px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes slnPop {
      from { opacity: 0; transform: scale(.9); }
      to   { opacity: 1; transform: scale(1); }
    }
    @keyframes slnPulse {
      0%,100% { opacity: .35; transform: scale(1);    }
      50%     { opacity: .75; transform: scale(1.08); }
    }
    @keyframes slnFloat {
      0%,100% { transform: translateY(0);   opacity: .55; }
      50%     { transform: translateY(5px); opacity: 1;   }
    }
    @keyframes slnDot {
      0%,100% { opacity: .5; }
      50%     { opacity: 1;  }
    }
    @keyframes slnShine {
      0%   { transform: translateX(-160%) skewX(-20deg); opacity: 0; }
      18%  { opacity: .55; }
      46%  { transform: translateX(260%)  skewX(-20deg); opacity: 0; }
      100% { transform: translateX(260%)  skewX(-20deg); opacity: 0; }
    }

    .sln-card-in { animation: slnCardIn .22s cubic-bezier(.22,1,.36,1) both; }
    .sln-rise    { animation: slnRise .22s cubic-bezier(.22,1,.36,1) both; }
    .sln-pop     { animation: slnPop .24s cubic-bezier(.34,1.56,.64,1) both; }
    .sln-pulse   { animation: slnPulse 1.4s ease-in-out infinite; }
    .sln-float   { animation: slnFloat 2.4s ease-in-out infinite; }
    .sln-dot     { animation: slnDot 2.4s ease-in-out infinite; }
    .sln-shine   { animation: slnShine 1.4s ease-in-out; }

    /* Staggered trail nodes */
    .sln-trail > .sln-node:nth-child(1) { animation-delay: .04s; }
    .sln-trail > .sln-node:nth-child(2) { animation-delay: .10s; }
    .sln-trail > .sln-node:nth-child(3) { animation-delay: .16s; }

    /* Staggered recovery hints */
    .sln-hints > .sln-hint:nth-child(1) { animation-delay: .10s; }
    .sln-hints > .sln-hint:nth-child(2) { animation-delay: .14s; }
    .sln-hints > .sln-hint:nth-child(3) { animation-delay: .18s; }

    @media (prefers-reduced-motion: reduce) {
      .sln-card-in, .sln-rise, .sln-pop,
      .sln-pulse, .sln-float, .sln-dot, .sln-shine {
        animation: none !important;
      }
    }
  `;
  document.head.appendChild(style);
};

/* =========================================================
   CONSTANTS — frozen, module level
========================================================= */

const DEFAULT_MESSAGE =
  "The subcategory you are looking for could not be found. It may have been removed, moved, or the link may no longer be valid.";

const ROUTES = Object.freeze({
  back: "/seller/categories",
  create: "/seller/categories/create-subcategory",
});

const TRAIL_NODES = Object.freeze([
  Object.freeze({
    id: "root",
    icon: "bi-grid-3x3-gap-fill",
    label: "Root",
    state: "found",
  }),
  Object.freeze({
    id: "parent",
    icon: "bi-diagram-2-fill",
    label: "Parent",
    state: "found",
  }),
  Object.freeze({
    id: "target",
    icon: "bi-diagram-3-fill",
    label: "Missing",
    state: "missing",
  }),
]);

const RECOVERY_HINTS = Object.freeze([
  Object.freeze({
    id: "browse",
    icon: "bi-grid-3x3-gap-fill",
    title: "Browse",
    body: "See every subcategory in your store.",
  }),
  Object.freeze({
    id: "create",
    icon: "bi-plus-circle-fill",
    title: "Create",
    body: "Build a new one under any parent.",
  }),
  Object.freeze({
    id: "verify",
    icon: "bi-link-45deg",
    title: "Verify",
    body: "Confirm the URL is still valid.",
  }),
]);

/* =========================================================
   AMBIENT BACKGROUND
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

      {/* Single subtle floating dot */}
      <span className="sln-dot absolute left-[14%] top-[18%] h-1.5 w-1.5 rounded-full bg-seller-gold/55" />
    </div>
  );
});

/* =========================================================
   BRAND MARK
========================================================= */

const BrandMark = memo(function BrandMark() {
  return (
    <div className="relative flex min-w-0 items-center gap-3">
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
   TRAIL NODE
========================================================= */

const TrailNode = memo(function TrailNode({ node, isLast }) {
  const isFound = node.state === "found";
  const isMissing = node.state === "missing";

  return (
    <div className="sln-node sln-rise flex flex-col items-center">
      {/* NODE */}
      <div
        className={[
          "relative flex h-11 w-11 items-center justify-center rounded-xl border sm:h-12 sm:w-12 sm:rounded-2xl",
          isFound
            ? "border-seller-emerald-200 bg-gradient-to-br from-seller-emerald-50 to-seller-surface text-seller-emerald-700 shadow-seller-xs"
            : "border-dashed border-seller-gold/60 bg-seller-gold-50 text-seller-gold-700",
        ].join(" ")}
      >
        <i
          className={`bi ${node.icon} text-base sm:text-lg`}
          aria-hidden="true"
        />

        {isFound ? (
          <span
            aria-hidden="true"
            className="absolute -right-1 -top-1 z-10 flex h-4 w-4 items-center justify-center rounded-full border-2 border-seller-surface bg-seller-emerald-500 text-white sm:h-5 sm:w-5"
          >
            <i className="bi bi-check2 text-[8px] sm:text-[10px]" />
          </span>
        ) : null}

        {isMissing ? (
          <>
            <span
              aria-hidden="true"
              className="sln-pulse pointer-events-none absolute -inset-1 rounded-2xl border border-seller-gold/50"
            />
            <span
              aria-hidden="true"
              className="absolute -right-1 -top-1 z-10 flex h-4 w-4 items-center justify-center rounded-full border-2 border-seller-surface bg-seller-navy text-[9px] font-black text-seller-gold sm:h-5 sm:w-5 sm:text-[10px]"
            >
              ?
            </span>
          </>
        ) : null}
      </div>

      {/* LABEL */}
      <span
        className={[
          "mt-1.5 truncate text-[8px] font-black uppercase tracking-[0.14em] sm:text-[9px]",
          isFound ? "text-seller-emerald-700/85" : "text-seller-gold-700",
        ].join(" ")}
      >
        {node.label}
      </span>

      {/* CONNECTOR */}
      {!isLast ? (
        <span
          aria-hidden="true"
          className="relative my-0.5 h-6 w-[2px] overflow-hidden rounded-full bg-seller-border-light sm:h-7"
        >
          <span
            className={[
              "absolute inset-x-0 top-0 h-full origin-top rounded-full",
              "bg-gradient-to-b from-seller-emerald-400 via-seller-gold to-transparent",
              isFound ? "scale-y-100" : "scale-y-0",
            ].join(" ")}
          />
          {isFound ? (
            <span className="sln-float absolute left-1/2 top-0 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-seller-gold shadow-[0_0_6px_rgba(212,175,55,0.65)]" />
          ) : null}
        </span>
      ) : null}
    </div>
  );
});

/* =========================================================
   HIERARCHY TRAIL
========================================================= */

const HierarchyTrail = memo(function HierarchyTrail() {
  return (
    <div
      aria-hidden="true"
      className="sln-trail relative flex w-full flex-col items-center py-1"
    >
      {TRAIL_NODES.map((node, index) => (
        <TrailNode
          key={node.id}
          node={node}
          isLast={index === TRAIL_NODES.length - 1}
        />
      ))}
    </div>
  );
});

/* =========================================================
   RECOVERY HINT
========================================================= */

const RecoveryHint = memo(function RecoveryHint({ hint }) {
  return (
    <li className="sln-hint sln-rise group/hint relative flex min-w-0 items-start gap-2.5 rounded-xl border border-seller-border-light bg-seller-surface-soft px-2.5 py-2 transition-[border-color,background-color,transform] duration-150 ease-out hover:-translate-y-px hover:border-seller-gold/40 hover:bg-seller-surface motion-reduce:transform-none motion-reduce:transition-none sm:flex-col sm:gap-2 sm:px-3 sm:py-3">
      <span
        aria-hidden="true"
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-seller-gold/25 bg-seller-gold-50 text-seller-gold-700 transition-transform duration-150 group-hover/hint:scale-105 motion-reduce:transform-none sm:h-8 sm:w-8 sm:rounded-lg"
      >
        <i className={`bi ${hint.icon} text-[12px] sm:text-[13px]`} />
      </span>

      <div className="min-w-0 flex-1">
        <p className="text-[10px] font-extrabold leading-tight text-seller-navy sm:text-[11px]">
          {hint.title}
        </p>
        <p className="mt-0.5 text-[9px] leading-4 text-seller-muted sm:text-[10px] sm:leading-5">
          {hint.body}
        </p>
      </div>
    </li>
  );
});

/* =========================================================
   COMPONENT
========================================================= */

const SubcategoryNotFound = memo(function SubcategoryNotFound({
  reason = "",
}) {
  ensureStyles();

  const navigate = useNavigate();

  const message =
    typeof reason === "string" && reason.trim()
      ? reason.trim()
      : DEFAULT_MESSAGE;

  const handleBack = useCallback(() => {
    navigate(ROUTES.back);
  }, [navigate]);

  const handleCreate = useCallback(() => {
    navigate(ROUTES.create);
  }, [navigate]);

  return (
    <main
      role="alert"
      aria-live="polite"
      aria-labelledby="sln-title"
      aria-describedby="sln-message"
      className="relative flex min-h-screen min-h-dvh w-full items-center justify-center overflow-hidden bg-gradient-to-br from-seller-cream via-seller-surface to-seller-ivory px-3 py-6 sm:px-6 sm:py-10 lg:px-8 lg:py-14 xl:px-10 2xl:px-12 2xl:py-20"
    >
      <AmbientBackground />

      {/* Main card */}
      <section className="sln-card-in relative z-10 w-full max-w-sm overflow-hidden rounded-3xl border border-seller-border bg-seller-surface/95 shadow-seller-xl backdrop-blur-sm sm:max-w-lg lg:max-w-4xl xl:max-w-5xl 2xl:max-w-6xl">
        {/* ============== HEADER ============== */}
        <header className="relative overflow-hidden bg-gradient-to-br from-seller-navy-deep via-seller-navy to-seller-navy-light px-5 py-4 sm:px-7 sm:py-5 lg:px-9 lg:py-6">
          <span
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-transparent via-seller-gold to-transparent"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-20 h-40 w-40 rounded-full bg-seller-gold/10 blur-3xl sm:h-52 sm:w-52"
          />

          <div className="relative flex items-center gap-3">
            <BrandMark />

            <span className="ml-auto hidden shrink-0 items-center gap-1.5 rounded-full border border-seller-warning-200/30 bg-seller-warning-400/10 px-2.5 py-1 text-[9px] font-bold uppercase tracking-wider text-seller-warning-100 backdrop-blur-sm sm:inline-flex sm:py-1.5 sm:text-[10px]">
              <i
                className="bi bi-exclamation-circle-fill text-seller-warning-300"
                aria-hidden="true"
              />
              Not Found
            </span>
          </div>
        </header>

        {/* ============== BODY ============== */}
        <div className="relative flex flex-col gap-6 px-5 py-6 sm:gap-7 sm:px-8 sm:py-7 lg:flex-row lg:items-center lg:gap-10 lg:px-10 lg:py-9 xl:gap-12 xl:px-12 xl:py-10">
          {/* LEFT — TRAIL */}
          <div className="relative mx-auto w-full max-w-[240px] shrink-0 sm:max-w-[260px] lg:mx-0 lg:w-[240px] xl:w-[260px]">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-1/2 h-48 w-48 -translate-x-1/2 -translate-y-1/2 rounded-full bg-seller-gold/10 blur-3xl sm:h-56 sm:w-56"
            />

            <div className="relative">
              <HierarchyTrail />
            </div>

            <p className="mt-3 text-center text-[9px] font-bold uppercase tracking-[0.16em] text-seller-muted sm:text-[10px]">
              Missing in hierarchy
            </p>
          </div>

          {/* RIGHT — CONTENT */}
          <div className="min-w-0 flex-1">
            {/* Eyebrow */}
            <div className="sln-pop inline-flex items-center gap-1.5 rounded-full border border-seller-gold-200 bg-seller-gold-50 px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-[0.14em] text-seller-gold-700 sm:px-3 sm:py-1.5 sm:text-[10px]">
              <i
                className="bi bi-exclamation-circle-fill text-[10px]"
                aria-hidden="true"
              />
              Resource unavailable
            </div>

            {/* Title */}
            <h1
              id="sln-title"
              className="sln-rise mt-2.5 text-2xl font-black leading-[1.1] tracking-tight text-seller-navy sm:text-3xl lg:text-[2rem] xl:text-4xl 2xl:text-[2.5rem]"
            >
              Subcategory not found
            </h1>

            {/* Description */}
            <p
              id="sln-message"
              className="sln-rise mt-2 max-w-xl text-xs leading-5 text-seller-muted sm:text-sm sm:leading-6 lg:text-[15px] lg:leading-7"
            >
              {message}
            </p>

            {/* Recovery hints */}
            <div className="mt-5 sm:mt-6">
              <p className="mb-2 text-[10px] font-black uppercase tracking-[0.16em] text-seller-gold-700 sm:text-[11px]">
                What you can do
              </p>

              <ul className="sln-hints grid grid-cols-1 gap-2 sm:grid-cols-3 sm:gap-2.5 lg:gap-3">
                {RECOVERY_HINTS.map((hint) => (
                  <RecoveryHint key={hint.id} hint={hint} />
                ))}
              </ul>
            </div>

            {/* Actions */}
            <div className="sln-rise mt-5 flex flex-col gap-2.5 sm:mt-6 sm:flex-row sm:gap-3 lg:mt-7">
              {/* PRIMARY — BACK */}
              <button
                type="button"
                onClick={handleBack}
                className="group/back relative inline-flex min-h-11 w-full items-center justify-center gap-2 overflow-hidden rounded-xl border border-seller-gold/55 bg-gradient-to-br from-seller-navy to-seller-navy-light px-5 py-2.5 text-sm font-extrabold text-white shadow-seller-button transition-[transform,box-shadow,border-color] duration-150 ease-out hover:-translate-y-0.5 hover:border-seller-gold hover:shadow-seller-button-hover active:translate-y-0 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2 motion-reduce:transform-none motion-reduce:transition-none sm:w-auto sm:min-w-[200px] lg:min-h-[48px] lg:min-w-[220px]"
              >
                <span
                  aria-hidden="true"
                  className="sln-shine pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 bg-gradient-to-r from-transparent via-white/25 to-transparent opacity-0 transition-opacity duration-200 group-hover/back:opacity-100"
                />

                <i
                  className="bi bi-arrow-left relative text-base transition-transform duration-150 group-hover/back:-translate-x-0.5 motion-reduce:transform-none"
                  aria-hidden="true"
                />
                <span className="relative">Back to Categories</span>
              </button>

              {/* SECONDARY — CREATE */}
              <button
                type="button"
                onClick={handleCreate}
                className="group/create inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-seller-border bg-seller-surface px-5 py-2.5 text-sm font-bold text-seller-navy shadow-seller-xs transition-[transform,box-shadow,border-color,background-color] duration-150 ease-out hover:-translate-y-0.5 hover:border-seller-gold-300 hover:bg-seller-gold-50 hover:shadow-seller-sm active:translate-y-0 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2 motion-reduce:transform-none motion-reduce:transition-none sm:w-auto sm:min-w-[190px] lg:min-h-[48px] lg:min-w-[210px]"
              >
                <i
                  className="bi bi-plus-circle text-base text-seller-gold-700 transition-transform duration-150 group-hover/create:rotate-90 motion-reduce:transform-none"
                  aria-hidden="true"
                />
                <span>Create Subcategory</span>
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
          <span>SJR CROWNIA · Category Management</span>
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

export default SubcategoryNotFound;