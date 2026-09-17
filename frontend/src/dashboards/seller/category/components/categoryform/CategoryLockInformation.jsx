"use strict";

/* =========================================================================
   CategoryLockInformation — "Advisory Card" redesign
   -------------------------------------------------------------------------
   NEW
   • Tone-aware hero header with a matching icon bubble and status dot
   • Fact cards with staggered entrance (pure CSS via nth-child)
   • Actionable "What to do next" hint per tone
   • Cleaner visual hierarchy: header → facts → advice strip
   • Speed: memoized, module-level resolvers, single injected <style>,
     no per-render inline keyframes, no unsupported breakpoints
   • a11y: section landmark, decorative elements aria-hidden, tone-aware
     role (alert for warnings, status for info/royal)
   ========================================================================= */

import React, { memo, useMemo } from "react";

/* =========================================================
   STYLE INJECTION — one <style> per page
========================================================= */

const STYLE_ID = "seller-lock-info-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes sliEnter {
      from { opacity: 0; transform: translateY(6px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes sliRowIn {
      from { opacity: 0; transform: translateY(5px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes sliDot {
      0%,100% { transform: scale(1);   opacity: .55; }
      50%     { transform: scale(1.8); opacity: 0;   }
    }

    .sli-enter { animation: sliEnter .3s cubic-bezier(.22,1,.36,1) both; }
    .sli-row   { animation: sliRowIn .32s cubic-bezier(.22,1,.36,1) both; }
    .sli-dot   { animation: sliDot 2.4s ease-in-out infinite; }

    /* Stagger rows without JS-driven delays */
    .sli-list > .sli-row:nth-child(1) { animation-delay: .04s; }
    .sli-list > .sli-row:nth-child(2) { animation-delay: .10s; }
    .sli-list > .sli-row:nth-child(3) { animation-delay: .16s; }
    .sli-list > .sli-row:nth-child(4) { animation-delay: .22s; }

    @media (prefers-reduced-motion: reduce) {
      .sli-enter, .sli-row, .sli-dot { animation: none !important; }
    }
  `;
  document.head.appendChild(style);
};

/* =========================================================
   TONE MAP — module level, pre-computed
========================================================= */

const TONES = {
  warning: {
    wrap: "border-seller-warning-200 bg-gradient-to-br from-seller-warning-50 via-white to-white",
    accent: "from-seller-warning-400 via-seller-warning-300 to-transparent",
    icon: "border-seller-warning-200 bg-gradient-to-br from-white to-seller-warning-100 text-seller-warning-700",
    dot: "bg-seller-warning-500",
    eyebrow: "text-seller-warning-700",
    title: "text-seller-warning-900",
    body: "text-seller-warning-800/90",
    row: "border-seller-warning-100 bg-white/70 hover:border-seller-warning-200 hover:bg-white",
    rowIcon: "bg-seller-warning-100 text-seller-warning-700",
    hint: "border-seller-warning-200 bg-seller-warning-50/70 text-seller-warning-800",
    hintIcon: "text-seller-warning-600",
    hintText: "text-seller-warning-700",
  },
  info: {
    wrap: "border-seller-sapphire-200 bg-gradient-to-br from-seller-sapphire-50 via-white to-white",
    accent: "from-seller-sapphire-400 via-seller-sapphire-300 to-transparent",
    icon: "border-seller-sapphire-200 bg-gradient-to-br from-white to-seller-sapphire-100 text-seller-sapphire-700",
    dot: "bg-seller-sapphire-500",
    eyebrow: "text-seller-sapphire-700",
    title: "text-seller-navy",
    body: "text-seller-sapphire-800/90",
    row: "border-seller-sapphire-100 bg-white/70 hover:border-seller-sapphire-200 hover:bg-white",
    rowIcon: "bg-seller-sapphire-100 text-seller-sapphire-700",
    hint: "border-seller-sapphire-200 bg-seller-sapphire-50/70 text-seller-sapphire-800",
    hintIcon: "text-seller-sapphire-600",
    hintText: "text-seller-sapphire-700",
  },
  royal: {
    wrap: "border-seller-gold/30 bg-gradient-to-br from-seller-navy-soft via-white to-white",
    accent: "from-seller-gold-deep via-seller-gold to-transparent",
    icon: "border-seller-gold/40 bg-gradient-to-br from-seller-navy to-seller-navy-light text-seller-gold",
    dot: "bg-seller-gold-500",
    eyebrow: "text-seller-gold-deep",
    title: "text-seller-navy",
    body: "text-seller-navy-light",
    row: "border-seller-gold/20 bg-white/70 hover:border-seller-gold/40 hover:bg-white",
    rowIcon: "bg-seller-gold-100 text-seller-gold-700",
    hint: "border-seller-gold/30 bg-seller-gold-50/60 text-seller-navy-light",
    hintIcon: "text-seller-gold",
    hintText: "text-seller-gold-700",
  },
};

/* =========================================================
   FACT + TONE RESOLVERS — module level
========================================================= */

const FACT_CATALOG = {
  locked: {
    key: "locked",
    icon: "bi-lock-fill",
    title: "Locked for editing",
    body: "This category is linked with products, so normal seller editing is disabled.",
  },
  notOwner: {
    key: "notOwner",
    icon: "bi-person-badge",
    title: "Created by another account",
    body: "This category was created by a different seller account, not yours.",
  },
  admin: {
    key: "admin",
    icon: "bi-shield-check",
    title: "Administrative access",
    body: "You can still manage this category because your account has administrative permissions.",
  },
};

const buildFacts = ({
  categoryLocked,
  hasAdministrativeAccess,
  categoryCreatedByCurrentSeller,
}) => {
  const facts = [];
  if (categoryLocked) facts.push(FACT_CATALOG.locked);
  if (!categoryCreatedByCurrentSeller) facts.push(FACT_CATALOG.notOwner);
  if (hasAdministrativeAccess) facts.push(FACT_CATALOG.admin);
  return facts;
};

const pickToneKey = ({ categoryLocked, hasAdministrativeAccess }) => {
  if (categoryLocked && !hasAdministrativeAccess) return "warning";
  if (hasAdministrativeAccess) return "royal";
  return "info";
};

/* Tone-aware actionable advice. */
const HINTS = {
  warning: {
    icon: "bi-lightbulb-fill",
    text: "Contact an administrator if you need to make changes to this category.",
  },
  info: {
    icon: "bi-info-circle-fill",
    text: "You can still view this category, but editing is limited.",
  },
  royal: {
    icon: "bi-shield-check",
    text: "You have full control — make your changes and save when ready.",
  },
};

/* =========================================================
   COMPONENT
========================================================= */

const CategoryLockInformation = memo(function CategoryLockInformation({
  categoryLocked = false,
  hasAdministrativeAccess = false,
  categoryCreatedByCurrentSeller = true,
}) {
  ensureStyles();

  const facts = useMemo(
    () =>
      buildFacts({
        categoryLocked,
        hasAdministrativeAccess,
        categoryCreatedByCurrentSeller,
      }),
    [categoryLocked, hasAdministrativeAccess, categoryCreatedByCurrentSeller]
  );

  /* Hidden when nothing is restricted */
  if (!categoryLocked && categoryCreatedByCurrentSeller) return null;

  const toneKey = pickToneKey({ categoryLocked, hasAdministrativeAccess });
  const tone = TONES[toneKey];
  const hint = HINTS[toneKey];

  const headerIcon = categoryLocked
    ? "bi-lock-fill"
    : hasAdministrativeAccess
    ? "bi-shield-check"
    : "bi-info-circle-fill";

  const headerEyebrow = categoryLocked
    ? "Locked"
    : hasAdministrativeAccess
    ? "Administrative access"
    : "Information";

  const isAlert = toneKey === "warning";

  return (
    <section
      aria-label="Category management information"
      role={isAlert ? "alert" : "status"}
      aria-live={isAlert ? "assertive" : "polite"}
      className={[
        "sli-enter group/section relative isolate overflow-hidden rounded-2xl border shadow-seller-xs",
        "transition-shadow duration-200 ease-out hover:shadow-seller-sm",
        "motion-reduce:animate-none",
        "sm:rounded-3xl",
        tone.wrap,
      ].join(" ")}
    >
      {/* Top accent */}
      <span
        aria-hidden="true"
        className={[
          "pointer-events-none absolute inset-x-0 top-0 h-[3px]",
          "bg-gradient-to-r opacity-85",
          tone.accent,
        ].join(" ")}
      />

      {/* Ambient glow */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-20 -top-24 h-44 w-44 rounded-full bg-white/45 blur-3xl sm:h-56 sm:w-56"
      />

      <div className="relative p-4 sm:p-5 lg:p-6">
        {/* ==============================
            HEADER
        ============================== */}
        <div className="flex items-start gap-3 sm:gap-4">
          <span
            aria-hidden="true"
            className={[
              "flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border shadow-seller-xs",
              "transition-transform duration-200 ease-out group-hover/section:scale-[1.04]",
              "motion-reduce:transform-none",
              "sm:h-12 sm:w-12",
              tone.icon,
            ].join(" ")}
          >
            <i className={`bi ${headerIcon} text-lg sm:text-xl`} />
          </span>

          <div className="min-w-0 flex-1">
            {/* Eyebrow */}
            <div className="flex items-center gap-2">
              <span className="relative flex h-1.5 w-1.5 shrink-0">
                <span
                  className={`sli-dot absolute inset-0 rounded-full ${tone.dot}`}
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
                {headerEyebrow}
              </span>
            </div>

            {/* Title */}
            <h2
              className={[
                "mt-1 text-sm font-extrabold tracking-[-0.01em]",
                "sm:text-[15px] lg:text-base",
                tone.title,
              ].join(" ")}
            >
              {categoryLocked
                ? "This category can't be edited"
                : hasAdministrativeAccess
                ? "You can still manage this category"
                : "Heads up about this category"}
            </h2>

            {/* Subtitle */}
            <p
              className={[
                "mt-1 text-[12px] leading-5 sm:text-[13px] sm:leading-6",
                tone.body,
              ].join(" ")}
            >
              Review the notes below before continuing.
            </p>
          </div>
        </div>

        {/* ==============================
            FACT CARDS
        ============================== */}
        {facts.length > 0 ? (
          <ul className="sli-list mt-4 space-y-2 sm:mt-5 sm:space-y-2.5">
            {facts.map((fact) => (
              <li
                key={fact.key}
                className={[
                  "sli-row group/fact flex items-start gap-3 rounded-xl border px-3 py-2.5",
                  "backdrop-blur-sm transition-[border-color,background-color,transform] duration-200 ease-out",
                  "hover:-translate-y-px motion-reduce:transform-none",
                  "sm:gap-3.5 sm:px-3.5 sm:py-3",
                  tone.row,
                ].join(" ")}
              >
                <span
                  aria-hidden="true"
                  className={[
                    "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl",
                    "transition-transform duration-200 ease-out group-hover/fact:scale-105",
                    "motion-reduce:transform-none",
                    tone.rowIcon,
                  ].join(" ")}
                >
                  <i className={`bi ${fact.icon} text-sm`} />
                </span>

                <div className="min-w-0 flex-1">
                  <p
                    className={[
                      "text-[12px] font-bold leading-5 sm:text-[13px]",
                      tone.title,
                    ].join(" ")}
                  >
                    {fact.title}
                  </p>
                  <p
                    className={[
                      "mt-0.5 text-[11px] leading-5 sm:text-xs sm:leading-6",
                      tone.body,
                    ].join(" ")}
                  >
                    {fact.body}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        ) : null}

        {/* ==============================
            ACTIONABLE HINT
        ============================== */}
        <div
          className={[
            "mt-3.5 inline-flex max-w-full items-start gap-2 rounded-xl border px-3 py-2",
            "text-[11px] font-semibold leading-5 sm:mt-4 sm:text-xs",
            tone.hint,
          ].join(" ")}
        >
          <i
            className={`bi ${hint.icon} mt-[2px] shrink-0 text-[12px] ${tone.hintIcon}`}
            aria-hidden="true"
          />
          <span className={tone.hintText}>{hint.text}</span>
        </div>
      </div>
    </section>
  );
});

export default CategoryLockInformation;