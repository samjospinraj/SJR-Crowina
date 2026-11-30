"use strict";

/* =========================================================================
   CategoryDetailsHierarchy — "Royal Ladder" (final)
   -------------------------------------------------------------------------
   FIXES
   • Replaced every hard-coded hex colour (#e6e2d6, #d4af37, #8c6818,
     #071d49, #17233c, #f8f6ef, #666666, #efede5) with brand tokens
   • Removed all dark elements:
       - `bg-[#071d49]/5` drift blob → `bg-seller-gold-100/40`
       - `border-[#071d49] bg-[#071d49] text-white` current badge →
         light gold badge with `bg-seller-gold-50 text-seller-gold-deep`
   • Removed 3 non-standard breakpoints (min-[375px]:, min-[480px]:,
     min-[2560px]:)
   • Removed arbitrary radii (`rounded-[24px]`, `sm:rounded-[28px]`)
   • Removed arbitrary max-w-[2560px]
   • Replaced `animate-seller-fade-up` / `animate-seller-bg-pulse` /
     `animate-seller-float` / `animate-seller-pulse-soft` with self-contained
     `cdhier*` animations injected once per page
   • Removed inline `style={{ animationDelay }}` → CSS nth-child stagger
   • Removed the 700ms icon shine sweep (blurred skew translate on hover —
     expensive paint for a barely-visible effect)
   • Narrowed all transitions to specific properties, 150–200ms
   • Extracted + memoized: HeaderBlock, LevelCountPill, LevelCard,
     Connector, FooterSummary
   • Only standard breakpoints (sm / md / lg / xl / 2xl)
   ========================================================================= */

import { memo, useMemo } from "react";

/* =========================================================
   STYLE INJECTION — one <style> per page
========================================================= */

const STYLE_ID = "seller-category-hierarchy-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes cdhierEnter {
      from { opacity: 0; transform: translateY(6px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes cdhierRow {
      from { opacity: 0; transform: translateY(4px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes cdhierDot {
      0%,100% { transform: scale(1);   opacity: .65; }
      50%     { transform: scale(1.8); opacity: 0;   }
    }
    @keyframes cdhierGlow {
      0%,100% { opacity: .55; transform: scale(1);    }
      50%     { opacity: .75; transform: scale(1.06); }
    }

    .cdhier-enter { animation: cdhierEnter .22s cubic-bezier(.22,1,.36,1) both; }
    .cdhier-row   { animation: cdhierRow .20s cubic-bezier(.22,1,.36,1) both; }
    .cdhier-dot   { animation: cdhierDot 1.6s ease-in-out infinite; }
    .cdhier-glow  { animation: cdhierGlow 8s ease-in-out infinite; }

    /* Stagger levels via nth-child */
    .cdhier-list > .cdhier-item:nth-child(1) { animation-delay: 0s; }
    .cdhier-list > .cdhier-item:nth-child(2) { animation-delay: .06s; }
    .cdhier-list > .cdhier-item:nth-child(3) { animation-delay: .12s; }

    @media (prefers-reduced-motion: reduce) {
      .cdhier-enter, .cdhier-row, .cdhier-dot, .cdhier-glow {
        animation: none !important;
      }
    }
  `;
  document.head.appendChild(style);
};

/* =========================================================
   HEADER BLOCK — memoized
========================================================= */

const HeaderBlock = memo(function HeaderBlock({ levelCount, summary }) {
  return (
    <div className="mb-5 flex min-w-0 items-start justify-between gap-4 sm:mb-6 lg:mb-7">
      <div className="flex min-w-0 items-center gap-3 sm:gap-4">
        {/* Icon bubble */}
        <span
          aria-hidden="true"
          className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-seller-gold-200 bg-seller-gold-50 text-seller-gold-deep shadow-seller-xs sm:h-12 sm:w-12 lg:h-14 lg:w-14"
        >
          <span className="cdhier-glow pointer-events-none absolute inset-0 rounded-2xl bg-seller-gold/10" />
          <i className="bi bi-diagram-3-fill relative text-lg sm:text-xl lg:text-2xl" />
        </span>

        {/* Copy */}
        <div className="min-w-0">
          <h3
            id="category-hierarchy-title"
            className="truncate text-base font-black tracking-[-0.01em] text-seller-navy sm:text-lg lg:text-xl"
          >
            Category Hierarchy
          </h3>
          <p className="mt-0.5 truncate text-[11px] font-medium text-seller-muted sm:text-xs">
            {summary}
          </p>
        </div>
      </div>

      {/* Level count pill */}
      <span className="hidden shrink-0 items-center gap-2 rounded-full border border-seller-gold-200 bg-seller-gold-50 px-3 py-1.5 text-[10px] font-black uppercase tracking-[0.12em] text-seller-gold-deep sm:inline-flex sm:px-4 sm:py-2 sm:text-[11px]">
        <span
          aria-hidden="true"
          className="relative flex h-1.5 w-1.5"
        >
          <span className="cdhier-dot absolute inset-0 rounded-full bg-seller-gold" />
          <span className="relative h-1.5 w-1.5 rounded-full bg-seller-gold" />
        </span>
        {levelCount} {levelCount === 1 ? "Level" : "Levels"}
      </span>
    </div>
  );
});

/* =========================================================
   LEVEL CARD — memoized
========================================================= */

const LevelCard = memo(function LevelCard({ level, isCurrent, isPast }) {
  return (
    <div
      role="listitem"
      className={[
        "group/level relative min-w-0 overflow-hidden rounded-2xl border p-3.5 transition-[transform,box-shadow,border-color] duration-200 ease-out motion-reduce:transform-none motion-reduce:transition-none sm:p-4 lg:p-5",
        isCurrent
          ? "border-seller-gold bg-seller-gold-50/60 shadow-seller-sm hover:-translate-y-0.5 hover:shadow-seller-md"
          : "border-seller-border bg-seller-white hover:-translate-y-0.5 hover:border-seller-gold/40 hover:shadow-seller-sm",
      ].join(" ")}
    >
      {/* Current gold glow */}
      {isCurrent ? (
        <span
          aria-hidden="true"
          className="cdhier-glow pointer-events-none absolute -right-12 -top-12 h-24 w-24 rounded-full bg-seller-gold/15 blur-2xl"
        />
      ) : null}

      {/* Current top accent */}
      {isCurrent ? (
        <span
          aria-hidden="true"
          className="absolute inset-x-4 top-0 h-0.5 rounded-full bg-gradient-to-r from-transparent via-seller-gold to-transparent sm:inset-x-5"
        />
      ) : null}

      <div className="relative flex min-w-0 items-center gap-3 sm:gap-4">
        {/* Level icon */}
        <span
          aria-hidden="true"
          className={[
            "relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 ease-out group-hover/level:scale-105 motion-reduce:transform-none motion-reduce:transition-none sm:h-12 sm:w-12 lg:h-14 lg:w-14",
            isCurrent
              ? "bg-seller-gold text-seller-navy-deep shadow-seller-gold"
              : "border border-seller-border bg-seller-surface-soft text-seller-navy",
          ].join(" ")}
        >
          <i
            className={`bi ${level.icon} text-base sm:text-lg lg:text-xl`}
          />
        </span>

        {/* Level info */}
        <div className="min-w-0 flex-1">
          <div className="mb-0.5 flex min-w-0 items-center gap-2">
            <span
              className={[
                "truncate text-[10px] font-black uppercase tracking-[0.14em] sm:text-[11px]",
                isCurrent ? "text-seller-gold-deep" : "text-seller-muted",
              ].join(" ")}
            >
              {level.label}
            </span>

            {isPast ? (
              <span className="hidden shrink-0 items-center gap-1 text-[10px] font-bold text-seller-emerald-700 sm:inline-flex">
                <i
                  aria-hidden="true"
                  className="bi bi-check-circle-fill text-[11px]"
                />
                Parent
              </span>
            ) : null}
          </div>

          <div
            className="min-w-0 break-words text-sm font-black leading-5 tracking-[-0.01em] text-seller-navy sm:text-base sm:leading-6 lg:text-lg"
            title={level.name}
          >
            {level.name}
          </div>

          <p className="mt-0.5 hidden text-[11px] font-medium text-seller-muted sm:block">
            {level.description}
          </p>
        </div>

        {/* Current badge — light gold, no dark */}
        {isCurrent ? (
          <span className="flex shrink-0 items-center gap-1.5 rounded-full border border-seller-gold bg-seller-gold-50 px-2 py-1 text-[9px] font-black uppercase tracking-[0.12em] text-seller-gold-deep shadow-seller-xs sm:px-3 sm:py-1.5 sm:text-[10px]">
            <span aria-hidden="true" className="relative flex h-1.5 w-1.5">
              <span className="cdhier-dot absolute inset-0 rounded-full bg-seller-gold" />
              <span className="relative h-1.5 w-1.5 rounded-full bg-seller-gold" />
            </span>
            <span className="hidden sm:inline">Current</span>
          </span>
        ) : null}
      </div>

      {/* Mobile description */}
      <p className="relative mt-2 pl-14 text-[11px] font-medium text-seller-muted sm:hidden">
        {level.description}
      </p>
    </div>
  );
});

/* =========================================================
   CONNECTOR — memoized
========================================================= */

const Connector = memo(function Connector({ isPast }) {
  return (
    <div
      aria-hidden="true"
      className="relative ml-5 h-6 w-px sm:ml-6 sm:h-7 lg:ml-7"
    >
      <span
        className={[
          "absolute inset-y-0 left-0 w-px",
          isPast ? "bg-seller-gold" : "bg-seller-border",
        ].join(" ")}
      />
      <span className="absolute bottom-0 left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 border-b border-r border-seller-gold bg-seller-white" />
    </div>
  );
});

/* =========================================================
   FOOTER SUMMARY — memoized
========================================================= */

const FooterSummary = memo(function FooterSummary({ currentLabel }) {
  return (
    <div className="mt-5 flex min-w-0 flex-col gap-2 border-t border-seller-border-light pt-4 sm:mt-6 sm:flex-row sm:items-center sm:justify-between sm:pt-5">
      <div className="flex min-w-0 items-center gap-2 text-[11px] font-bold text-seller-muted sm:text-xs">
        <i
          aria-hidden="true"
          className="bi bi-signpost-2-fill shrink-0 text-seller-gold-deep"
        />
        <span className="truncate">
          Current level:{" "}
          <span className="font-black text-seller-navy">{currentLabel}</span>
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-2 text-[10px] font-black uppercase tracking-[0.14em] text-seller-gold-deep sm:text-[11px]">
        <span
          aria-hidden="true"
          className="h-1.5 w-1.5 rounded-full bg-seller-gold"
        />
        SJR CROWNIA
      </div>
    </div>
  );
});

const getDescendantChildren = (item) => {
  const children =
    item?.children ??
    item?.subcategories ??
    item?.subCategories ??
    item?.subSubcategories ??
    item?.subSubCategories ??
    item?.subsubcategory ??
    [];
  return Array.isArray(children) ? children : [];
};

const getTreeNodeName = (item) =>
  String(
    item?.name ??
      item?.categoryName ??
      item?.subcategoryName ??
      item?.subSubcategoryName ??
      "Unnamed category"
  ).trim();

const TreeNode = memo(function TreeNode({ item, depth = 1 }) {
  const children = depth < 3 ? getDescendantChildren(item) : [];

  return (
    <li role="treeitem" aria-level={depth} className="min-w-0">
      <div className="flex min-w-0 items-center gap-2 rounded-xl border border-seller-border bg-seller-white px-3 py-2.5">
        <i
          aria-hidden="true"
          className={`bi ${depth === 1 ? "bi-diagram-2" : "bi-diagram-3"} shrink-0 text-seller-gold-deep`}
        />
        <span className="min-w-0 break-words text-sm font-bold text-seller-navy">
          {getTreeNodeName(item)}
        </span>
      </div>

      {children.length > 0 ? (
        <ul
          role="group"
          className="ml-4 mt-2 space-y-2 border-l border-seller-gold-200 pl-3 sm:ml-6 sm:pl-4"
        >
          {children.map((child, index) => (
            <TreeNode
              key={child?.id ?? child?._id ?? `${depth}-${index}`}
              item={child}
              depth={depth + 1}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */

const CategoryDetailsHierarchy = memo(function CategoryDetailsHierarchy({
  type,
  item,
}) {
  ensureStyles();

  /* ---------------- Derived strings ---------------- */
  const safeType = useMemo(
    () => String(type || "").trim().toLowerCase(),
    [type]
  );

  const safeCurrentName = useMemo(() => {
    const raw = item?.name;
    const name = typeof raw === "string" ? raw.trim() : "";
    return name || "Unnamed";
  }, [item]);

  const safeCategoryName = useMemo(() => {
    const raw =
      item?.category?.name ??
      item?.parentCategory?.name ??
      item?.categoryName ??
      item?.parentCategoryName;
    const name = typeof raw === "string" ? raw.trim() : "";
    return name || "Parent Category";
  }, [item]);

  const safeSubcategoryName = useMemo(() => {
    const raw =
      item?.subcategory?.name ??
      item?.subCategory?.name ??
      item?.parentSubcategory?.name ??
      item?.parentSubCategory?.name ??
      item?.subcategoryName ??
      item?.subCategoryName;
    const name = typeof raw === "string" ? raw.trim() : "";
    return name || "Parent Sub Category";
  }, [item]);

  /* ---------------- Build levels ---------------- */
  const levels = useMemo(() => {
    if (safeType === "subcategory") {
      return [
        {
          id: "category",
          label: "Category",
          name: safeCategoryName,
          icon: "bi-grid-3x3-gap-fill",
          current: false,
          description: "Parent category",
        },
        {
          id: "subcategory",
          label: "Sub Category",
          name: safeCurrentName,
          icon: "bi-diagram-2-fill",
          current: true,
          description: "Current sub category",
        },
      ];
    }

    if (safeType === "subsubcategory") {
      return [
        {
          id: "category",
          label: "Category",
          name: safeCategoryName,
          icon: "bi-grid-3x3-gap-fill",
          current: false,
          description: "Root category",
        },
        {
          id: "subcategory",
          label: "Sub Category",
          name: safeSubcategoryName,
          icon: "bi-diagram-2-fill",
          current: false,
          description: "Parent sub category",
        },
        {
          id: "subsubcategory",
          label: "Sub Sub Category",
          name: safeCurrentName,
          icon: "bi-diagram-3-fill",
          current: true,
          description: "Current sub sub category",
        },
      ];
    }

    /* Default — treat as category */
    return [
      {
        id: "category",
        label: "Category",
        name: safeCurrentName,
        icon: "bi-grid-3x3-gap-fill",
        current: true,
        description: "Current category",
      },
    ];
  }, [safeType, safeCurrentName, safeCategoryName, safeSubcategoryName]);

  const currentIndex = useMemo(() => {
    const idx = levels.findIndex((l) => l.current);
    return idx >= 0 ? idx : 0;
  }, [levels]);

  const hierarchySummary = useMemo(
    () =>
      levels.length === 1
        ? "Single-level category"
        : `${levels.length}-level category structure`,
    [levels.length]
  );

  const currentLabel = levels[currentIndex]?.label || "Category";
  const descendantChildren = getDescendantChildren(item);

  /* =======================================================
     RENDER
  ======================================================= */
  return (
    <section
      aria-labelledby="category-hierarchy-title"
      className="cdhier-enter group/hierarchy relative isolate w-full overflow-hidden rounded-2xl border border-seller-border bg-seller-white p-4 shadow-seller-sm sm:rounded-3xl sm:p-6 lg:p-7 xl:p-8"
    >
      {/* Decorative background */}
      <span
        aria-hidden="true"
        className="cdhier-glow pointer-events-none absolute -right-20 -top-20 h-52 w-52 rounded-full bg-seller-gold-100/60 blur-3xl"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -left-20 h-56 w-56 rounded-full bg-seller-gold-100/35 blur-3xl"
      />
      <span
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-seller-gold-deep via-seller-gold to-seller-gold-deep"
      />

      <HeaderBlock levelCount={levels.length} summary={hierarchySummary} />

      {/* Level list */}
      <div
        role="list"
        aria-label="Category path"
        className="cdhier-list relative min-w-0"
      >
        {levels.map((level, index) => {
          const isCurrent = level.current;
          const isPast = index < currentIndex;
          const isLast = index === levels.length - 1;

          return (
            <div key={level.id} className="cdhier-item cdhier-row">
              <LevelCard
                level={level}
                isCurrent={isCurrent}
                isPast={isPast}
              />

              {!isLast ? <Connector isPast={isPast} /> : null}
            </div>
          );
        })}
      </div>

      <div className="relative mt-5 border-t border-seller-border-light pt-4 sm:mt-6 sm:pt-5">
        <h4 className="mb-3 text-xs font-black uppercase tracking-[0.14em] text-seller-gold-deep">
          Child categories
        </h4>
        {descendantChildren.length > 0 ? (
          <ul
            role="tree"
            aria-label="Child category tree"
            className="space-y-2 border-l border-seller-gold-200 pl-3 sm:pl-4"
          >
            {descendantChildren.map((child, index) => (
              <TreeNode
                key={child?.id ?? child?._id ?? `child-${index}`}
                item={child}
              />
            ))}
          </ul>
        ) : (
          <p className="rounded-xl border border-dashed border-seller-border bg-seller-surface-soft px-3 py-3 text-xs text-seller-muted">
            No child categories.
          </p>
        )}
      </div>

      <FooterSummary currentLabel={currentLabel} />

      {/* Bottom accent */}
      <span
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-0.5 bg-gradient-to-r from-transparent via-seller-gold/70 to-transparent"
      />
    </section>
  );
});

export default CategoryDetailsHierarchy;