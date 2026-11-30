"use strict";

import React, { memo, useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";

import CategoryImage from "./CategoryImage";
import StatusBadge from "./StatusBadge";
import LockBadge from "./LockBadge";

import {
  getId,
  getName,
  getDescription,
  getStatus,
  getMappedChildren,
  getProductCount,
  formatDate,
} from "../categoryHelpers";

/* =========================================================
   SJR CROWNIA — SELLER CATEGORY CARD GRID
   ---------------------------------------------------------
   GRID: 1 / 2 / 3 — max 3 cards per row on every screen ≥ lg
   ========================================================= */

const STYLE_ID = "seller-category-grid-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes ccgCardIn {
      from { opacity: 0; transform: translateY(10px) scale(0.985); }
      to   { opacity: 1; transform: translateY(0)   scale(1);     }
    }
    @keyframes ccgFadeUp {
      from { opacity: 0; transform: translateY(6px); }
      to   { opacity: 1; transform: translateY(0);   }
    }
    @keyframes ccgFadeIn { from { opacity: 0; } to { opacity: 1; } }
    @keyframes ccgModalIn {
      from { opacity: 0; transform: translateY(12px) scale(0.96); }
      to   { opacity: 1; transform: translateY(0)    scale(1);    }
    }
    @keyframes ccgSpin { to { transform: rotate(360deg); } }
    @keyframes ccgPulseSoft {
      0%,100% { transform: scale(1);    opacity: 1;   }
      50%     { transform: scale(1.08); opacity: .78; }
    }

    .ccg-card {
      animation: ccgCardIn .34s cubic-bezier(.22,1,.36,1) both;
      animation-delay: calc(var(--i, 0) * 40ms);
      contain: layout style paint;
    }
    .ccg-fade-up { animation: ccgFadeUp .28s cubic-bezier(.22,1,.36,1) both; }
    .ccg-fade-in { animation: ccgFadeIn .22s ease both; }
    .ccg-modal   { animation: ccgModalIn .26s cubic-bezier(.22,1,.36,1) both; }
    .ccg-spin    { animation: ccgSpin .9s linear infinite; }
    .ccg-pulse   { animation: ccgPulseSoft 2.2s ease-in-out infinite; }

    @media (prefers-reduced-motion: reduce) {
      .ccg-card, .ccg-fade-up, .ccg-fade-in, .ccg-modal,
      .ccg-spin, .ccg-pulse {
        animation: none !important;
      }
    }
  `;
  document.head.appendChild(style);
};

/* =========================================================
   CONSTANTS
========================================================= */

const PAGE_SIZE = 10;

const safeText = (value, fallback = "") => {
  if (value === null || value === undefined) return fallback;
  const text = String(value).trim();
  return text || fallback;
};

const getLevelLabel = (level) => {
  switch (level) {
    case "subcategories":
      return "Sub Category";
    case "subsubcategories":
      return "Sub Sub Category";
    default:
      return "Category";
  }
};

const buildPageList = (currentPage, totalPages) => {
  if (totalPages <= 7) {
    const pages = [];
    for (let page = 1; page <= totalPages; page += 1) pages.push(page);
    return pages;
  }
  const pages = [1];
  const left = Math.max(2, currentPage - 1);
  const right = Math.min(totalPages - 1, currentPage + 1);
  if (left > 2) pages.push("left-ellipsis");
  for (let page = left; page <= right; page += 1) pages.push(page);
  if (right < totalPages - 1) pages.push("right-ellipsis");
  pages.push(totalPages);
  return pages;
};

/* =========================================================
   MAIN GRID
========================================================= */

const CategoryCardGrid = ({
  filteredData = [],
  activeLevel = "categories",
  childrenMap,
  isItemLocked,
  hasAdministrativeAccess = false,
  getPermission,
  deleteLoading,
  levelConfig = {},

  onNavigate,
  onItemClick,
  onDetails,
  onEdit,
  onDelete,
}) => {
  ensureStyles();

  const data = Array.isArray(filteredData) ? filteredData : [];

  const singularLabel = safeText(levelConfig?.singular, "Category");
  const pluralLabel = safeText(levelConfig?.plural, "Categories");
  const levelLabel = getLevelLabel(activeLevel);

  /* ---------------- Pagination ---------------- */
  const [currentPage, setCurrentPage] = useState(1);
  const totalItems = data.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));

  useEffect(() => {
    setCurrentPage(1);
  }, [totalItems, activeLevel]);

  useEffect(() => {
    setCurrentPage((page) => (page > totalPages ? totalPages : page));
  }, [totalPages]);

  const startIndex = (currentPage - 1) * PAGE_SIZE;
  const pagedData = data.slice(startIndex, startIndex + PAGE_SIZE);

  const rangeStart = totalItems === 0 ? 0 : startIndex + 1;
  const rangeEnd = Math.min(startIndex + PAGE_SIZE, totalItems);

  const goToPage = useCallback(
    (page) => {
      const nextPage = Math.min(Math.max(1, page), totalPages);
      if (nextPage === currentPage) return;
      setCurrentPage(nextPage);
      if (typeof window === "undefined") return;
      window.requestAnimationFrame(() => {
        const el = document.getElementById("category-grid-top");
        if (!el) return;
        const top = el.getBoundingClientRect().top + window.scrollY - 12;
        window.scrollTo({ top, behavior: "auto" });
      });
    },
    [currentPage, totalPages]
  );

  /* ---------------- Confirm modal ---------------- */
  const [confirmState, setConfirmState] = useState({
    open: false,
    type: null,
    item: null,
    name: "",
  });

  const openConfirm = useCallback((type, item, name) => {
    setConfirmState({ open: true, type, item, name });
  }, []);

  const closeConfirm = useCallback(() => {
    setConfirmState({ open: false, type: null, item: null, name: "" });
  }, []);

  const handleConfirm = useCallback(() => {
    const { type, item } = confirmState;
    if (type === "delete" && item) onDelete?.(item);
    closeConfirm();
  }, [confirmState, onDelete, closeConfirm]);

  /* ---------------- Navigation ---------------- */
  const handleNavigate = useCallback(
    (item) => {
      if (!item) return;
      if (typeof onNavigate === "function") {
        onNavigate(item);
        return;
      }
      if (typeof onItemClick === "function") onItemClick(item);
    },
    [onNavigate, onItemClick]
  );

  const handleItemKeyDown = useCallback(
    (event, item) => {
      if (!item) return;
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        handleNavigate(item);
      }
    },
    [handleNavigate]
  );

  /* ---------------- Empty ---------------- */
  if (data.length === 0) {
    return (
      <div className="w-full px-4 py-6 sm:px-6 lg:px-8 2xl:px-10">
        <EmptyState plural={pluralLabel} />
      </div>
    );
  }

  /* ---------------- Render ---------------- */
  return (
    <>
      <div
        id="category-grid-top"
        className="mx-auto flex w-full max-w-[2560px] min-w-0 flex-col gap-4 px-4 py-4 sm:gap-5 sm:px-6 sm:py-5 lg:gap-6 lg:px-8 lg:py-6 2xl:px-10 2xl:py-7"
      >
        {/* Meta bar */}
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-2xl border border-seller-border bg-seller-white px-3 py-2.5 shadow-seller-xs sm:px-4 sm:py-3">
          <div className="flex min-w-0 items-center gap-2">
            <span
              aria-hidden="true"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-seller-gold-100 text-seller-gold-deep"
            >
              <i className="bi bi-collection text-[10px]" />
            </span>
            <span className="min-w-0 truncate text-[11px] font-bold text-seller-muted sm:text-xs">
              Showing{" "}
              <strong className="tabular-nums text-seller-navy">
                {rangeStart}–{rangeEnd}
              </strong>{" "}
              of{" "}
              <strong className="tabular-nums text-seller-navy">
                {totalItems}
              </strong>{" "}
              {pluralLabel.toLowerCase()}
            </span>
          </div>

          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-seller-gold-200 bg-seller-gold-50 px-2.5 py-1 text-[10px] font-black uppercase tracking-[0.12em] text-seller-gold-deep sm:text-[11px]">
            <i className="bi bi-stack text-[10px]" aria-hidden="true" />
            Page {currentPage} / {totalPages}
          </span>
        </div>

        {/* Card grid — 1 / 2 / 3 (max 3 per row) */}
        <div className="grid w-full min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 lg:gap-6">
          {pagedData.map((item, index) => (
            <CategoryCard
              key={getId(item) ?? `${getName(item) || "item"}-${index}`}
              item={item}
              index={index}
              globalIndex={startIndex + index}
              activeLevel={activeLevel}
              levelLabel={levelLabel}
              singularLabel={singularLabel}
              childrenMap={childrenMap}
              isItemLocked={isItemLocked}
              hasAdministrativeAccess={hasAdministrativeAccess}
              getPermission={getPermission}
              deleteLoading={deleteLoading}
              levelConfig={levelConfig}
              onNavigate={handleNavigate}
              onItemKeyDown={handleItemKeyDown}
              onDetails={onDetails}
              onEdit={onEdit}
              openConfirm={openConfirm}
            />
          ))}
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            onGoTo={goToPage}
          />
        )}
      </div>

      {/* Confirm modal */}
      <ConfirmModal
        open={confirmState.open}
        type={confirmState.type}
        itemName={confirmState.name}
        onConfirm={handleConfirm}
        onCancel={closeConfirm}
      />
    </>
  );
};

/* =========================================================
   CATEGORY CARD
========================================================= */

const CategoryCard = memo(function CategoryCard({
  item,
  index,
  globalIndex,
  activeLevel,
  levelLabel,
  singularLabel,
  childrenMap,
  isItemLocked,
  hasAdministrativeAccess,
  getPermission,
  deleteLoading,
  levelConfig,
  onNavigate,
  onItemKeyDown,
  onDetails,
  onEdit,
  openConfirm,
}) {
  const itemId = getId(item);
  const itemName = safeText(getName(item), `Unnamed ${singularLabel}`);
  const status = getStatus(item);
  const description = safeText(getDescription(item));

  const locked =
    typeof isItemLocked === "function"
      ? Boolean(isItemLocked(item))
      : Boolean(item?.isLocked === true || item?.isLocked === "true");

  const permission =
    typeof getPermission === "function" ? getPermission(item) || {} : {};

  const canEdit = permission?.canEdit === true;
  const canDelete = permission?.canDelete === true;

  const children = getMappedChildren(childrenMap, itemId);
  const childCount = Array.isArray(children) ? children.length : 0;
  const productCount = getProductCount(item);

  const isDeleting = deleteLoading === itemId || deleteLoading === true;

  const safeDate = item?.createdAt ? formatDate(item.createdAt) : "—";

  let countLabel = `${productCount} Products`;
  let countIcon = "bi-box-seam";
  if (activeLevel === "categories") {
    countLabel = `${childCount} Sub ${childCount === 1 ? "Category" : "Categories"}`;
    countIcon = "bi-diagram-2";
  } else if (activeLevel === "subcategories") {
    countLabel = `${childCount} Sub Sub ${childCount === 1 ? "Category" : "Categories"}`;
    countIcon = "bi-diagram-3";
  }

  const parentName =
    activeLevel === "subcategories"
      ? item?.parentCategoryName
      : activeLevel === "subsubcategories"
      ? item?.parentSubcategoryName
      : null;

  const showPermissionMsg = !canEdit && !hasAdministrativeAccess;
  const showAdminMsg = hasAdministrativeAccess && locked;

  const handleView = useCallback(
    (event) => {
      event.stopPropagation();
      onDetails?.(item);
    },
    [item, onDetails]
  );

  const handleEdit = useCallback(
    (event) => {
      event.stopPropagation();
      if (canEdit) onEdit?.(item);
    },
    [item, onEdit, canEdit]
  );

  const handleDelete = useCallback(
    (event) => {
      event.stopPropagation();
      if (canDelete && !isDeleting) openConfirm("delete", item, itemName);
    },
    [canDelete, isDeleting, item, itemName, openConfirm]
  );

  return (
    <article
      aria-label={`${itemName} ${levelLabel}`}
      style={{ "--i": String(Math.min(index, 9)) }}
      className="ccg-card group relative flex min-w-0 flex-col overflow-hidden rounded-2xl border border-seller-border bg-seller-white shadow-seller-xs transition-[transform,box-shadow,border-color] duration-200 ease-out hover:-translate-y-0.5 hover:border-seller-gold/50 hover:shadow-seller-md focus-within:border-seller-gold/50 focus-within:shadow-seller-md motion-reduce:transform-none motion-reduce:transition-none sm:rounded-3xl"
    >
      {/* Top gold hairline on hover */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-40 h-[2px] origin-left scale-x-0 bg-gradient-to-r from-transparent via-seller-gold to-transparent transition-transform duration-300 group-hover:scale-x-100 motion-reduce:transition-none"
      />

      {/* ---------- IMAGE ---------- */}
      <div
        role="button"
        tabIndex={0}
        aria-label={`Open ${itemName}`}
        onClick={() => onNavigate(item)}
        onKeyDown={(event) => onItemKeyDown(event, item)}
        className="group/image relative aspect-[16/10] w-full shrink-0 cursor-pointer overflow-hidden bg-seller-surface-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-seller-gold"
      >
        <CategoryImage
          item={item}
          icon={levelConfig?.icon || "bi-folder"}
          className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover/image:scale-[1.04] motion-reduce:transform-none motion-reduce:transition-none"
        />

        {/* Gradient veil */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[5] bg-gradient-to-t from-seller-navy/90 via-seller-navy/25 to-transparent"
        />

        {/* Badges */}
        <div className="absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2 p-3 sm:p-4">
          <StatusBadge status={status} />
          <LockBadge locked={locked} />
        </div>

        {/* Image footer meta */}
        <div className="absolute inset-x-0 bottom-0 z-10 flex items-end justify-between gap-2 p-3.5 sm:p-4">
          <div className="min-w-0">
            <span className="block truncate text-[9px] font-black uppercase tracking-[0.14em] text-white/90 sm:text-[10px]">
              {levelLabel}
            </span>
            {parentName ? (
              <span className="mt-0.5 block max-w-[180px] truncate text-[9px] font-semibold text-white/70 sm:max-w-[220px] sm:text-[10px]">
                Under {parentName}
              </span>
            ) : null}
          </div>

          <span className="shrink-0 rounded-full border border-white/20 bg-seller-navy/60 px-2 py-0.5 text-[9px] font-bold tabular-nums text-white/90 sm:px-2.5 sm:text-[10px]">
            #{globalIndex + 1}
          </span>
        </div>

        {/* Desktop hover toolbar */}
        <div className="pointer-events-none absolute inset-x-0 bottom-3 z-30 hidden translate-y-2 justify-center opacity-0 transition-[opacity,transform] duration-200 ease-out sm:flex sm:group-hover/image:pointer-events-auto sm:group-hover/image:translate-y-0 sm:group-hover/image:opacity-100 motion-reduce:transform-none motion-reduce:transition-none">
          <div className="flex items-center gap-1 rounded-full border border-white/20 bg-seller-navy/85 p-1 shadow-seller-md">
            <ToolbarButton
              icon="bi-eye"
              label={`View ${itemName}`}
              variant="view"
              onClick={handleView}
            />
            <ToolbarButton
              icon={locked ? "bi-lock-fill" : "bi-pencil"}
              label={
                canEdit
                  ? `Edit ${itemName}`
                  : permission?.reason || "You cannot edit this category."
              }
              variant="edit"
              disabled={!canEdit}
              onClick={handleEdit}
            />
            <ToolbarButton
              icon={
                locked
                  ? "bi-lock-fill"
                  : isDeleting
                  ? "bi-arrow-repeat"
                  : "bi-trash3"
              }
              label={
                canDelete
                  ? `Delete ${itemName}`
                  : permission?.reason || "You cannot delete this category."
              }
              variant="delete"
              disabled={!canDelete || isDeleting}
              spinning={isDeleting}
              onClick={handleDelete}
            />
          </div>
        </div>
      </div>

      {/* ---------- BODY ---------- */}
      <div className="flex min-w-0 flex-1 flex-col p-4 sm:p-5">
        {/* Level label + Title */}
        <div className="min-w-0">
          <span className="block text-[9px] font-black uppercase tracking-[0.16em] text-seller-gold-deep sm:text-[10px]">
            {levelLabel}
          </span>

          <button
            type="button"
            onClick={() => onNavigate(item)}
            className="mt-1 block max-w-full rounded text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2"
          >
            <h3
              title={itemName}
              className="line-clamp-2 break-words text-[15px] font-black leading-snug text-seller-navy transition-colors duration-150 group-hover:text-seller-gold-deep motion-reduce:transition-none sm:text-base lg:text-[17px]"
            >
              {itemName}
            </h3>
          </button>
        </div>

        {/* Parent chip */}
        {activeLevel !== "categories" && (
          <div className="mt-3">
            <ParentInfo
              icon={
                activeLevel === "subsubcategories"
                  ? "bi-diagram-2-fill"
                  : "bi-grid-3x3-gap-fill"
              }
              value={parentName}
            />
          </div>
        )}

        {/* Description */}
        <div className="mt-3 min-w-0 flex-1">
          {description ? (
            <p
              title={description}
              className="line-clamp-3 text-[12px] font-medium leading-5 text-seller-text sm:text-[13px] sm:leading-6"
            >
              {description}
            </p>
          ) : (
            <div className="flex min-h-[54px] items-center rounded-xl border border-dashed border-seller-border bg-seller-surface-soft/60 px-3 py-2.5 text-[11px] font-medium leading-4 text-seller-muted sm:text-xs">
              <span className="min-w-0">
                <i
                  className="bi bi-info-circle mr-1.5"
                  aria-hidden="true"
                />
                No description available.
              </span>
            </div>
          )}
        </div>

        {/* Meta row */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-seller-border-light pt-3">
          <span
            title={countLabel}
            className="inline-flex min-w-0 max-w-[60%] items-center gap-1.5 truncate text-[10px] font-bold text-seller-muted sm:text-[11px]"
          >
            <i
              className={`bi ${countIcon} shrink-0 text-seller-gold-deep`}
              aria-hidden="true"
            />
            <span className="truncate">{countLabel}</span>
          </span>

          <span
            title={safeDate}
            className="inline-flex shrink-0 items-center gap-1 text-[10px] font-semibold text-seller-muted sm:text-[11px]"
          >
            <i className="bi bi-calendar3" aria-hidden="true" />
            <span>{safeDate}</span>
          </span>
        </div>

        {/* Permission / Admin notes */}
        {(showPermissionMsg || showAdminMsg) && (
          <div className="mt-3 space-y-2">
            {showPermissionMsg && (
              <PermissionMessage
                locked={locked}
                message={
                  locked
                    ? "Locked — used by a product."
                    : "Only the creator can edit or delete this item."
                }
              />
            )}
            {showAdminMsg && <AdminMessage />}
          </div>
        )}

        {/* Mobile action row */}
        <div className="mt-4 grid grid-cols-3 gap-2 border-t border-seller-border-light pt-3 sm:hidden">
          <ActionButton
            type="view"
            label="View"
            icon="bi-eye"
            title={`View ${itemName}`}
            onClick={handleView}
          />
          <ActionButton
            type="edit"
            label="Edit"
            icon={locked ? "bi-lock-fill" : "bi-pencil"}
            disabled={!canEdit}
            title={
              canEdit
                ? `Edit ${itemName}`
                : permission?.reason || "You cannot edit this category."
            }
            onClick={handleEdit}
          />
          <ActionButton
            type="delete"
            label={isDeleting ? "…" : "Delete"}
            icon={
              locked
                ? "bi-lock-fill"
                : isDeleting
                ? "bi-arrow-repeat"
                : "bi-trash3"
            }
            disabled={!canDelete || isDeleting}
            title={
              canDelete
                ? `Delete ${itemName}`
                : permission?.reason || "You cannot delete this category."
            }
            onClick={handleDelete}
          />
        </div>
      </div>

      {/* Bottom gold accent on hover */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] origin-left scale-x-0 bg-seller-gold transition-transform duration-200 group-hover:scale-x-100 motion-reduce:transition-none"
      />
    </article>
  );
});

CategoryCard.displayName = "CategoryCard";

/* =========================================================
   PAGINATION
========================================================= */

const Pagination = memo(function Pagination({
  currentPage,
  totalPages,
  onGoTo,
}) {
  const pages = buildPageList(currentPage, totalPages);
  const isFirst = currentPage === 1;
  const isLast = currentPage === totalPages;

  return (
    <nav
      aria-label="Category pagination"
      className="relative mt-1 w-full overflow-hidden rounded-2xl border border-seller-border bg-seller-white shadow-seller-xs sm:rounded-3xl"
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-seller-gold to-transparent"
      />

      <div className="flex min-w-0 flex-col items-center justify-between gap-3 px-3 py-3 sm:flex-row sm:px-5 sm:py-3.5 lg:px-6">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-seller-muted sm:text-xs">
          <span
            aria-hidden="true"
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-seller-gold-100 text-seller-gold-deep"
          >
            <i className="bi bi-signpost-2 text-[10px]" />
          </span>
          Page{" "}
          <strong className="tabular-nums text-seller-navy">{currentPage}</strong>{" "}
          of{" "}
          <strong className="tabular-nums text-seller-navy">{totalPages}</strong>
        </span>

        <div className="flex items-center gap-1.5">
          <PaginationIconButton
            icon="bi-chevron-double-left"
            label="First page"
            disabled={isFirst}
            onClick={() => onGoTo(1)}
          />
          <PaginationIconButton
            icon="bi-chevron-left"
            label="Previous page"
            disabled={isFirst}
            onClick={() => onGoTo(currentPage - 1)}
          />

          <div className="hidden items-center gap-1 min-[420px]:flex">
            {pages.map((page, index) => {
              if (typeof page === "string") {
                return (
                  <span
                    key={`${page}-${index}`}
                    aria-hidden="true"
                    className="inline-flex h-8 w-5 items-center justify-center text-[11px] font-black text-seller-gold-deep/70"
                  >
                    …
                  </span>
                );
              }

              const active = page === currentPage;

              return (
                <button
                  key={page}
                  type="button"
                  onClick={() => onGoTo(page)}
                  aria-label={`Go to page ${page}`}
                  aria-current={active ? "page" : undefined}
                  className={`relative inline-flex h-8 min-w-8 items-center justify-center rounded-lg px-2 text-[11px] font-black tabular-nums transition-[transform,background-color,border-color,color,box-shadow] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2 active:scale-95 motion-reduce:transform-none motion-reduce:transition-none sm:h-9 sm:min-w-9 sm:text-xs ${
                    active
                      ? "border border-seller-navy bg-seller-navy text-white shadow-seller-xs"
                      : "border border-seller-border bg-seller-white text-seller-navy hover:-translate-y-0.5 hover:border-seller-gold hover:bg-seller-gold-50"
                  }`}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-2 bottom-0.5 h-[2px] rounded-full bg-seller-gold"
                    />
                  )}
                  {page}
                </button>
              );
            })}
          </div>

          <span className="inline-flex h-8 min-w-[58px] items-center justify-center rounded-lg border border-seller-border bg-seller-surface-soft px-2 text-[10px] font-black tabular-nums text-seller-gold-deep min-[420px]:hidden">
            {currentPage} / {totalPages}
          </span>

          <PaginationIconButton
            icon="bi-chevron-right"
            label="Next page"
            disabled={isLast}
            onClick={() => onGoTo(currentPage + 1)}
          />
          <PaginationIconButton
            icon="bi-chevron-double-right"
            label="Last page"
            disabled={isLast}
            onClick={() => onGoTo(totalPages)}
          />
        </div>
      </div>

      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-seller-border-light"
      >
        <span
          className="absolute inset-y-0 left-0 rounded-r-full bg-gradient-to-r from-seller-gold-deep via-seller-gold to-seller-gold-light transition-[width] duration-300 ease-out motion-reduce:transition-none"
          style={{ width: `${(currentPage / totalPages) * 100}%` }}
        />
      </span>
    </nav>
  );
});

Pagination.displayName = "Pagination";

/* =========================================================
   PAGINATION ICON BUTTON
========================================================= */

const PaginationIconButton = memo(function PaginationIconButton({
  icon,
  label,
  disabled,
  onClick,
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-[transform,background-color,border-color,color,box-shadow] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2 active:scale-95 motion-reduce:transform-none motion-reduce:transition-none sm:h-9 sm:w-9 ${
        disabled
          ? "cursor-not-allowed border-seller-border bg-seller-surface-soft text-seller-muted opacity-50"
          : "border-seller-border bg-seller-white text-seller-navy hover:-translate-y-0.5 hover:border-seller-navy hover:bg-seller-navy hover:text-seller-gold hover:shadow-seller-xs"
      }`}
    >
      <i className={`bi ${icon} text-[11px] sm:text-xs`} aria-hidden="true" />
    </button>
  );
});

PaginationIconButton.displayName = "PaginationIconButton";

/* =========================================================
   TOOLBAR BUTTON (desktop hover)
========================================================= */

const ToolbarButton = memo(function ToolbarButton({
  icon,
  label,
  variant = "view",
  disabled = false,
  spinning = false,
  onClick,
}) {
  const variantClass =
    variant === "edit"
      ? "text-seller-gold-light hover:bg-seller-gold hover:text-seller-navy focus-visible:ring-seller-gold"
      : variant === "delete"
      ? "text-red-100 hover:bg-red-500 hover:text-white focus-visible:ring-red-400"
      : "text-white hover:bg-white hover:text-seller-navy focus-visible:ring-white";

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className={`inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/5 transition-[transform,background-color,color] duration-150 hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transform-none motion-reduce:transition-none ${variantClass}`}
    >
      <i
        className={`bi ${icon} text-sm ${
          spinning ? "ccg-spin" : ""
        }`}
        aria-hidden="true"
      />
    </button>
  );
});

ToolbarButton.displayName = "ToolbarButton";

/* =========================================================
   MOBILE ACTION BUTTON
========================================================= */

const ActionButton = memo(function ActionButton({
  type,
  onClick,
  disabled = false,
  label,
  icon,
  title,
}) {
  let colorClass = "";

  if (type === "view") {
    colorClass =
      "border-seller-border bg-seller-white text-seller-navy hover:border-seller-navy hover:bg-seller-navy hover:text-white";
  } else if (type === "edit") {
    colorClass = disabled
      ? "border-seller-border bg-seller-surface-soft text-seller-muted opacity-60"
      : "border-seller-gold/50 bg-seller-gold-50 text-seller-gold-deep hover:border-seller-gold hover:bg-seller-gold hover:text-seller-navy";
  } else {
    colorClass = disabled
      ? "border-seller-border bg-seller-surface-soft text-seller-muted opacity-60"
      : "border-red-200 bg-red-50 text-red-600 hover:border-red-500 hover:bg-red-500 hover:text-white";
  }

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      title={title}
      aria-label={title}
      className={`inline-flex min-h-[42px] w-full min-w-0 items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-[11px] font-black transition-[transform,background-color,border-color,color] duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-1 disabled:cursor-not-allowed motion-reduce:transform-none motion-reduce:transition-none ${colorClass}`}
    >
      <i className={`bi ${icon} shrink-0 text-xs`} aria-hidden="true" />
      <span className="min-w-0 truncate">{label}</span>
    </button>
  );
});

ActionButton.displayName = "ActionButton";

/* =========================================================
   PARENT INFO CHIP
========================================================= */

const ParentInfo = memo(function ParentInfo({ icon, value }) {
  const displayValue = safeText(value, "No parent category");

  return (
    <div className="flex min-h-[36px] min-w-0 items-center gap-2 rounded-lg border border-seller-border-light bg-seller-surface-soft/60 px-3 py-2 text-[11px] font-semibold text-seller-text transition-[border-color,background-color] duration-150 group-hover:border-seller-gold/30 group-hover:bg-seller-surface-soft motion-reduce:transition-none">
      <i
        className={`bi ${icon} shrink-0 text-seller-gold-deep`}
        aria-hidden="true"
      />
      <span className="min-w-0 truncate" title={displayValue}>
        {displayValue}
      </span>
    </div>
  );
});

ParentInfo.displayName = "ParentInfo";

/* =========================================================
   PERMISSION NOTE
========================================================= */

const PermissionMessage = memo(function PermissionMessage({
  locked,
  message,
}) {
  return (
    <div
      role="note"
      className="ccg-fade-up flex min-w-0 items-start gap-2 rounded-xl border border-seller-border bg-seller-surface-soft/60 px-3 py-2.5 text-[11px] font-semibold leading-4 text-seller-muted"
    >
      <i
        className={`bi ${
          locked ? "bi-lock-fill" : "bi-person-lock"
        } mt-0.5 shrink-0 text-seller-gold-deep`}
        aria-hidden="true"
      />
      <span className="min-w-0 break-words">{message}</span>
    </div>
  );
});

PermissionMessage.displayName = "PermissionMessage";

/* =========================================================
   ADMIN NOTE
========================================================= */

const AdminMessage = memo(function AdminMessage() {
  return (
    <div
      role="note"
      className="ccg-fade-up flex min-w-0 items-start gap-2 rounded-xl border border-seller-gold/30 bg-seller-gold-50 px-3 py-2.5 text-[11px] font-semibold leading-4 text-seller-gold-deep"
    >
      <i
        className="bi bi-shield-check mt-0.5 shrink-0"
        aria-hidden="true"
      />
      <span className="min-w-0 break-words">
        Locked for sellers — Admin control.
      </span>
    </div>
  );
});

AdminMessage.displayName = "AdminMessage";

/* =========================================================
   EMPTY STATE
========================================================= */

const EmptyState = memo(function EmptyState({ plural = "categories" }) {
  return (
    <div className="ccg-fade-up flex min-h-[280px] w-full flex-col items-center justify-center rounded-2xl border border-dashed border-seller-border bg-seller-white px-5 py-12 text-center shadow-seller-xs sm:min-h-[340px] sm:rounded-3xl sm:px-8 sm:py-16">
      <div className="relative flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-seller-gold/30 bg-seller-gold-50 text-seller-navy sm:h-20 sm:w-20">
        <span
          aria-hidden="true"
          className="absolute inset-2 rounded-xl border border-seller-gold/20"
        />
        <i
          className="ccg-pulse bi bi-folder2-open relative z-10 text-xl sm:text-2xl"
          aria-hidden="true"
        />
      </div>

      <h3 className="mt-5 max-w-full break-words text-base font-black leading-6 text-seller-navy sm:mt-6 sm:text-xl">
        No {plural} found
      </h3>

      <p className="mt-2 max-w-md text-xs font-medium leading-5 text-seller-muted sm:text-sm sm:leading-6">
        Try changing your search or filter to find the category you are looking
        for.
      </p>
    </div>
  );
});

EmptyState.displayName = "EmptyState";

/* =========================================================
   CONFIRM MODAL
========================================================= */

const ConfirmModal = ({ open, type, itemName, onConfirm, onCancel }) => {
  useEffect(() => {
    if (!open) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCancel();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = originalOverflow;
    };
  }, [open, onCancel]);

  if (!open || typeof document === "undefined") return null;

  const isDelete = type === "delete";
  const title = isDelete ? "Delete this item?" : "Confirm action";
  const description = isDelete
    ? `This will permanently remove "${itemName}". This action cannot be undone.`
    : `Please confirm this action for "${itemName}".`;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      aria-describedby="confirm-modal-desc"
      className="ccg-fade-in fixed inset-0 z-[10000] flex items-center justify-center p-4"
    >
      <button
        type="button"
        aria-label="Close dialog"
        onClick={onCancel}
        className="absolute inset-0 cursor-default bg-seller-navy/60"
      />

      <div className="ccg-modal relative z-10 w-full max-w-md overflow-hidden rounded-2xl border border-seller-border bg-seller-white shadow-seller-lg sm:max-w-lg sm:rounded-3xl">
        <span
          aria-hidden="true"
          className={`block h-1 w-full bg-gradient-to-r from-transparent to-transparent ${
            isDelete ? "via-red-500" : "via-seller-gold"
          }`}
        />

        <div className="px-5 pb-5 pt-6 sm:px-8 sm:pb-6 sm:pt-8">
          <div className="flex justify-center">
            <div
              className={`flex h-16 w-16 items-center justify-center rounded-2xl sm:h-20 sm:w-20 sm:rounded-3xl ${
                isDelete
                  ? "border border-red-200 bg-red-50 text-red-600"
                  : "border border-seller-gold-200 bg-seller-gold-50 text-seller-gold-deep"
              }`}
            >
              <i
                className={`bi ${
                  isDelete ? "bi-trash3-fill" : "bi-shield-exclamation"
                } text-2xl sm:text-3xl`}
                aria-hidden="true"
              />
            </div>
          </div>

          <h2
            id="confirm-modal-title"
            className="mt-5 text-center text-lg font-black tracking-tight text-seller-navy sm:mt-6 sm:text-xl"
          >
            {title}
          </h2>

          <p
            id="confirm-modal-desc"
            className="mt-2 text-center text-xs font-medium leading-5 text-seller-muted sm:text-sm sm:leading-6"
          >
            {description}
          </p>

          <div className="mt-6 grid grid-cols-2 gap-3 sm:mt-7">
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-seller-border bg-seller-white px-4 py-2.5 text-xs font-black text-seller-navy transition-[transform,background-color,border-color] duration-150 hover:border-seller-navy hover:bg-seller-surface-soft active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2 motion-reduce:transform-none motion-reduce:transition-none sm:text-sm"
            >
              <i className="bi bi-x-lg text-xs" aria-hidden="true" />
              Cancel
            </button>

            <button
              type="button"
              onClick={onConfirm}
              className={`inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border px-4 py-2.5 text-xs font-black text-white transition-[transform,box-shadow] duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 motion-reduce:transform-none motion-reduce:transition-none sm:text-sm ${
                isDelete
                  ? "border-red-700 bg-gradient-to-br from-red-600 to-red-500 shadow-[0_6px_18px_rgba(220,38,38,0.22)] focus-visible:ring-red-500"
                  : "border-seller-gold-deep bg-gradient-to-br from-seller-gold-deep to-seller-gold shadow-[0_6px_18px_rgba(212,175,55,0.22)] focus-visible:ring-seller-gold"
              }`}
            >
              <i
                className={`bi ${isDelete ? "bi-trash3" : "bi-check2"}`}
                aria-hidden="true"
              />
              {isDelete ? "Delete" : "Confirm"}
            </button>
          </div>
        </div>

        <div className="border-t border-seller-border bg-seller-surface-soft/60 px-5 py-3 text-center text-[10px] font-semibold uppercase tracking-[0.12em] text-seller-gold-deep sm:px-8">
          <i className="bi bi-info-circle mr-1.5" aria-hidden="true" />
          {isDelete ? "This cannot be undone" : "Review before continuing"}
        </div>
      </div>
    </div>,
    document.body
  );
};

/* =========================================================
   EXPORT
========================================================= */

export default memo(CategoryCardGrid);