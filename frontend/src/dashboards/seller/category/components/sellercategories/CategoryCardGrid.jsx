"use strict";

import React, {
  memo,
  useCallback,
  useEffect,
  useState,
} from "react";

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
   SJR CROWNIA
   SELLER CATEGORY CARD GRID — PERFORMANCE MODEL

   PERFORMANCE
   ---------------------------------------------------------
   • Maximum 10 cards rendered at once
   • No unnecessary useMemo
   • No backdrop blur on cards
   • No expensive image shine animation
   • Transform / opacity based animation only
   • React.memo child components
   • Minimal DOM layers
   • No smooth scroll on pagination
   • Stable callbacks
   • Reduced motion support

   RESPONSIVE
   ---------------------------------------------------------
   320px  → 1 column
   375px  → comfortable mobile
   480px  → larger mobile
   640px  → 2 columns
   1024px → 3 columns
   1536px → 4 columns
   1920px → 4 spacious columns
   2560px → 4K-ready
   3840px → large-screen spacing

   PAGINATION
   ---------------------------------------------------------
   • 10 items/page
   • First / Previous / Next / Last
   • Smart page numbers
   • Mobile compact counter
   • Page progress
========================================================= */

const PAGE_SIZE = 10;

/* =========================================================
   SAFE STRING
========================================================= */

const safeText = (value, fallback = "") => {
  if (value === null || value === undefined) {
    return fallback;
  }

  const text = String(value).trim();

  return text || fallback;
};

/* =========================================================
   LEVEL LABEL
========================================================= */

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

/* =========================================================
   PAGE LIST
========================================================= */

const buildPageList = (currentPage, totalPages) => {
  if (totalPages <= 7) {
    const pages = [];

    for (let page = 1; page <= totalPages; page += 1) {
      pages.push(page);
    }

    return pages;
  }

  const pages = [1];

  const left = Math.max(2, currentPage - 1);
  const right = Math.min(
    totalPages - 1,
    currentPage + 1
  );

  if (left > 2) {
    pages.push("left-ellipsis");
  }

  for (let page = left; page <= right; page += 1) {
    pages.push(page);
  }

  if (right < totalPages - 1) {
    pages.push("right-ellipsis");
  }

  pages.push(totalPages);

  return pages;
};

/* =========================================================
   CATEGORY CARD GRID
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
  /* =======================================================
     SAFE DATA
  ======================================================= */

  const data = Array.isArray(filteredData)
    ? filteredData
    : [];

  const singularLabel = safeText(
    levelConfig?.singular,
    "Category"
  );

  const pluralLabel = safeText(
    levelConfig?.plural,
    "Categories"
  );

  const levelLabel = getLevelLabel(activeLevel);

  /* =======================================================
     PAGINATION
  ======================================================= */

  const [currentPage, setCurrentPage] = useState(1);

  const totalItems = data.length;

  const totalPages = Math.max(
    1,
    Math.ceil(totalItems / PAGE_SIZE)
  );

  /*
   * Reset only when the data collection identity/size or
   * active level changes.
   *
   * We intentionally do not animate/reset for every render.
   */
  useEffect(() => {
    setCurrentPage(1);
  }, [totalItems, activeLevel]);

  /* =======================================================
     PAGE CLAMP
  ======================================================= */

  useEffect(() => {
    setCurrentPage((page) =>
      page > totalPages ? totalPages : page
    );
  }, [totalPages]);

  /* =======================================================
     PAGED DATA

     Only 10 cards maximum are rendered.
     slice() is extremely cheap for 10 items.
  ======================================================= */

  const startIndex =
    (currentPage - 1) * PAGE_SIZE;

  const pagedData = data.slice(
    startIndex,
    startIndex + PAGE_SIZE
  );

  const rangeStart =
    totalItems === 0
      ? 0
      : startIndex + 1;

  const rangeEnd = Math.min(
    startIndex + PAGE_SIZE,
    totalItems
  );

  /* =======================================================
     PAGE CHANGE
  ======================================================= */

  const goToPage = useCallback(
    (page) => {
      const nextPage = Math.min(
        Math.max(1, page),
        totalPages
      );

      if (nextPage === currentPage) {
        return;
      }

      setCurrentPage(nextPage);

      /*
       * Instant scroll is intentionally used.
       * Smooth scrolling can feel slow when the grid
       * is long, especially on lower-powered devices.
       */
      if (typeof window !== "undefined") {
        window.requestAnimationFrame(() => {
          const element =
            document.getElementById(
              "category-grid-top"
            );

          if (element) {
            const top =
              element.getBoundingClientRect().top +
              window.scrollY -
              12;

            window.scrollTo({
              top,
              behavior: "auto",
            });
          }
        });
      }
    },
    [currentPage, totalPages]
  );

  /* =======================================================
     MODAL
  ======================================================= */

  const [confirmState, setConfirmState] =
    useState({
      open: false,
      type: null,
      item: null,
      name: "",
    });

  const openConfirm = useCallback(
    (type, item, name) => {
      setConfirmState({
        open: true,
        type,
        item,
        name,
      });
    },
    []
  );

  const closeConfirm = useCallback(() => {
    setConfirmState({
      open: false,
      type: null,
      item: null,
      name: "",
    });
  }, []);

  const handleConfirm = useCallback(() => {
    const {
      type,
      item,
    } = confirmState;

    if (type === "delete" && item) {
      onDelete?.(item);
    }

    closeConfirm();
  }, [
    confirmState,
    onDelete,
    closeConfirm,
  ]);

  /* =======================================================
     NAVIGATION
  ======================================================= */

  const handleNavigate = useCallback(
    (item) => {
      if (!item) {
        return;
      }

      if (typeof onNavigate === "function") {
        onNavigate(item);
        return;
      }

      if (typeof onItemClick === "function") {
        onItemClick(item);
      }
    },
    [onNavigate, onItemClick]
  );

  const handleItemKeyDown = useCallback(
    (event, item) => {
      if (!item) {
        return;
      }

      if (
        event.key === "Enter" ||
        event.key === " "
      ) {
        event.preventDefault();
        handleNavigate(item);
      }
    },
    [handleNavigate]
  );

  /* =======================================================
     EMPTY STATE
  ======================================================= */

  if (data.length === 0) {
    return (
      <div
        className="
          w-full
          px-3
          py-4

          min-[375px]:px-4
          min-[375px]:py-5

          sm:px-5
          sm:py-6

          lg:px-7
          lg:py-8

          2xl:px-10
          2xl:py-10
        "
      >
        <EmptyState
          plural={pluralLabel}
        />
      </div>
    );
  }

  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <>
      <div
        id="category-grid-top"
        className="
          mx-auto
          flex
          w-full
          max-w-[2560px]
          min-w-0
          flex-col

          gap-4

          px-3
          py-4

          min-[375px]:px-4

          min-[480px]:px-5

          sm:gap-5
          sm:px-6

          lg:gap-6
          lg:px-7

          xl:px-8

          2xl:px-10

          min-[1920px]:px-12

          min-[2560px]:px-16

          min-[3840px]:px-20
        "
      >
        {/* =================================================
            TOP META
        ================================================== */}

        <div
          className="
            flex
            min-w-0
            flex-wrap
            items-center
            justify-between
            gap-2

            rounded-xl

            border
            border-[#e6e2d6]

            bg-white

            px-3
            py-2

            sm:px-4
            sm:py-2.5
          "
        >
          {/* RANGE */}
          <div
            className="
              flex
              min-w-0
              items-center
              gap-1.5
            "
          >
            <span
              aria-hidden="true"
              className="
                flex
                h-5
                w-5
                shrink-0
                items-center
                justify-center

                rounded-md

                bg-[#d4af37]/15

                text-[#8c6818]
              "
            >
              <i className="bi bi-collection text-[9px]" />
            </span>

            <span
              className="
                min-w-0
                truncate

                text-[10px]
                font-bold

                text-[#666666]

                sm:text-[11px]
              "
            >
              Showing{" "}
              <strong className="text-[#071d49] tabular-nums">
                {rangeStart}–{rangeEnd}
              </strong>{" "}
              of{" "}
              <strong className="text-[#071d49] tabular-nums">
                {totalItems}
              </strong>{" "}
              {pluralLabel.toLowerCase()}
            </span>
          </div>

          {/* PAGE */}
          <span
            className="
              inline-flex
              shrink-0
              items-center
              gap-1

              rounded-full

              border
              border-[#d4af37]/30

              bg-[#f8f6ef]

              px-2
              py-0.5

              text-[9px]
              font-black
              uppercase
              tracking-[0.12em]

              text-[#8c6818]

              sm:px-2.5
              sm:py-1
              sm:text-[10px]
            "
          >
            <i
              className="bi bi-stack text-[9px]"
              aria-hidden="true"
            />

            Page {currentPage} / {totalPages}
          </span>
        </div>

        {/* =================================================
            CARD GRID
        ================================================== */}

        <div
          className="
            grid
            w-full
            min-w-0

            grid-cols-1
            gap-4

            min-[480px]:gap-5

            sm:grid-cols-2
            sm:gap-5

            lg:grid-cols-3
            lg:gap-6

            xl:gap-7

            min-[1536px]:gap-8

            min-[1920px]:grid-cols-4

            min-[2560px]:gap-9

            min-[3840px]:gap-10
          "
        >
          {pagedData.map((item, index) => (
            <CategoryCard
              key={
                getId(item) ??
                `${getName(item) || "item"}-${index}`
              }
              item={item}
              index={index}
              globalIndex={startIndex + index}
              activeLevel={activeLevel}
              levelLabel={levelLabel}
              singularLabel={singularLabel}
              childrenMap={childrenMap}
              isItemLocked={isItemLocked}
              hasAdministrativeAccess={
                hasAdministrativeAccess
              }
              getPermission={getPermission}
              deleteLoading={deleteLoading}
              levelConfig={levelConfig}
              onNavigate={handleNavigate}
              onItemKeyDown={handleItemKeyDown}
              onDetails={onDetails}
              onEdit={onEdit}
              onDelete={onDelete}
              openConfirm={openConfirm}
            />
          ))}
        </div>

        {/* =================================================
            PAGINATION
        ================================================== */}

        {totalPages > 1 && (
          <RoyalPagination
            currentPage={currentPage}
            totalPages={totalPages}
            onGoTo={goToPage}
          />
        )}
      </div>

      {/* ====================================================
          CONFIRM MODAL
      ==================================================== */}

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

const CategoryCard = memo(
  ({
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
    onDelete,
    openConfirm,
  }) => {
    /* =====================================================
       BASIC DATA
    ===================================================== */

    const itemId = getId(item);

    const itemName =
      safeText(
        getName(item),
        `Unnamed ${singularLabel}`
      );

    const status = getStatus(item);

    const description = safeText(
      getDescription(item)
    );

    /* =====================================================
       LOCK
    ===================================================== */

    const locked =
      typeof isItemLocked === "function"
        ? Boolean(isItemLocked(item))
        : Boolean(
            item?.isLocked === true ||
              item?.isLocked === "true"
          );

    /* =====================================================
       PERMISSION
    ===================================================== */

    const permission =
      typeof getPermission === "function"
        ? getPermission(item) || {}
        : {};

    const canEdit =
      permission?.canEdit === true;

    const canDelete =
      permission?.canDelete === true;

    /* =====================================================
       CHILDREN
    ===================================================== */

    const children = getMappedChildren(
      childrenMap,
      itemId
    );

    const childCount = Array.isArray(children)
      ? children.length
      : 0;

    /* =====================================================
       PRODUCT COUNT
    ===================================================== */

    const productCount =
      getProductCount(item);

    /* =====================================================
       DELETE STATE
    ===================================================== */

    const isDeleting =
      deleteLoading === itemId ||
      deleteLoading === true;

    /* =====================================================
       DATE
    ===================================================== */

    const safeDate = item?.createdAt
      ? formatDate(item.createdAt)
      : "Date unavailable";

    /* =====================================================
       COUNT
    ===================================================== */

    let countLabel = `${productCount} Products`;
    let countIcon = "bi-box-seam";

    if (activeLevel === "categories") {
      countLabel = `${childCount} Sub Categories`;
      countIcon = "bi-diagram-2";
    } else if (
      activeLevel === "subcategories"
    ) {
      countLabel = `${childCount} Sub Sub Categories`;
      countIcon = "bi-diagram-3";
    }

    /* =====================================================
       PARENT
    ===================================================== */

    const parentName =
      activeLevel === "subcategories"
        ? item?.parentCategoryName
        : item?.parentSubcategoryName;

    /* =====================================================
       MESSAGES
    ===================================================== */

    const showPermissionMsg =
      !permission?.canEdit &&
      !hasAdministrativeAccess;

    const showAdminMsg =
      hasAdministrativeAccess &&
      locked;

    /* =====================================================
       ACTIONS
    ===================================================== */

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

        if (canEdit) {
          onEdit?.(item);
        }
      },
      [item, onEdit, canEdit]
    );

    const handleDelete = useCallback(
      (event) => {
        event.stopPropagation();

        if (canDelete && !isDeleting) {
          openConfirm(
            "delete",
            item,
            itemName
          );
        }
      },
      [
        canDelete,
        isDeleting,
        item,
        itemName,
        openConfirm,
      ]
    );

    return (
      <article
        aria-label={`${itemName} ${levelLabel}`}
        className="
          group
          relative
          flex
          min-w-0
          flex-col
          overflow-hidden

          rounded-2xl

          border
          border-[#e6e2d6]

          bg-white

          shadow-[0_4px_16px_rgba(7,21,47,0.045)]

          transition-[transform,box-shadow,border-color]
          duration-200
          ease-out

          hover:-translate-y-0.5
          hover:border-[#d4af37]/45
          hover:shadow-[0_12px_28px_rgba(7,21,47,0.09)]

          focus-within:border-[#d4af37]/45
          focus-within:shadow-[0_12px_28px_rgba(7,21,47,0.09)]

          motion-reduce:transform-none
          motion-reduce:transition-none

          sm:rounded-3xl

          animate-seller-card-in
          motion-reduce:animate-none
        "
        style={{
          animationDelay: `${Math.min(
            index * 45,
            360
          )}ms`,
        }}
      >
        {/* =================================================
            TOP ACCENT
        ================================================== */}

        <span
          aria-hidden="true"
          className="
            pointer-events-none
            absolute
            inset-x-0
            top-0
            z-40

            h-[2px]

            origin-left
            scale-x-0

            bg-gradient-to-r
            from-transparent
            via-[#d4af37]
            to-transparent

            transition-transform
            duration-300

            group-hover:scale-x-100

            motion-reduce:transition-none
          "
        />

        {/* =================================================
            IMAGE
        ================================================== */}

        <div
          role="button"
          tabIndex={0}
          aria-label={`Open ${itemName}`}
          onClick={() => onNavigate(item)}
          onKeyDown={(event) =>
            onItemKeyDown(event, item)
          }
          className="
            group/image
            relative

            aspect-[16/10]

            w-full
            shrink-0
            overflow-hidden

            cursor-pointer

            bg-[#f8f6ef]

            focus-visible:outline-none
            focus-visible:ring-2
            focus-visible:ring-inset
            focus-visible:ring-[#d4af37]

            sm:aspect-[16/9]
          "
        >
          <CategoryImage
            item={item}
            icon={
              levelConfig?.icon ||
              "bi-folder"
            }
            className="
              h-full
              w-full
              object-cover

              transition-transform
              duration-500
              ease-out

              group-hover/image:scale-[1.035]

              motion-reduce:transform-none
              motion-reduce:transition-none
            "
          />

          {/* IMAGE GRADIENT */}

          <div
            aria-hidden="true"
            className="
              pointer-events-none
              absolute
              inset-0
              z-[5]

              bg-gradient-to-t
              from-[#071d49]/90
              via-[#071d49]/25
              to-transparent
            "
          />

          {/* BADGES */}

          <div
            className="
              absolute
              inset-x-0
              top-0
              z-20

              flex
              items-start
              justify-between
              gap-2

              p-3

              min-[375px]:p-3.5

              sm:p-4
            "
          >
            <StatusBadge status={status} />

            <LockBadge locked={locked} />
          </div>

          {/* IMAGE META */}

          <div
            className="
              absolute
              inset-x-0
              bottom-0
              z-10

              flex
              items-end
              justify-between
              gap-2

              p-3.5

              min-[375px]:p-4

              sm:p-5
            "
          >
            <div className="min-w-0">
              <span
                className="
                  block
                  truncate

                  text-[9px]
                  font-black
                  uppercase
                  tracking-[0.14em]

                  text-white/90

                  sm:text-[10px]
                "
              >
                {levelLabel}
              </span>

              {parentName && (
                <span
                  className="
                    mt-0.5
                    block

                    max-w-[180px]

                    truncate

                    text-[8px]
                    font-semibold

                    text-white/65

                    sm:max-w-[260px]
                    sm:text-[9px]
                  "
                >
                  Under {parentName}
                </span>
              )}
            </div>

            <span
              className="
                shrink-0

                rounded-full

                border
                border-white/20

                bg-[#07152f]/45

                px-2
                py-1

                text-[8px]
                font-bold
                tabular-nums

                text-white/85

                sm:px-2.5
                sm:text-[9px]
              "
            >
              #{globalIndex + 1}
            </span>
          </div>

          {/* =================================================
              DESKTOP TOOLBAR

              No backdrop blur.
              No large animation.
          ================================================== */}

          <div
            className="
              pointer-events-none

              absolute
              inset-x-0
              bottom-3
              z-30

              hidden

              justify-center

              opacity-0
              translate-y-2

              transition-[opacity,transform]
              duration-200
              ease-out

              sm:flex

              sm:group-hover/image:pointer-events-auto
              sm:group-hover/image:translate-y-0
              sm:group-hover/image:opacity-100

              motion-reduce:transform-none
              motion-reduce:transition-none
            "
          >
            <div
              className="
                flex
                items-center
                gap-1

                rounded-full

                border
                border-white/20

                bg-[#07152f]/80

                p-1

                shadow-[0_8px_24px_rgba(0,0,0,0.28)]
              "
            >
              <ToolbarButton
                icon="bi-eye"
                label={`View ${itemName}`}
                variant="view"
                onClick={handleView}
              />

              <ToolbarButton
                icon={
                  locked
                    ? "bi-lock-fill"
                    : "bi-pencil"
                }
                label={
                  canEdit
                    ? `Edit ${itemName}`
                    : permission?.reason ||
                      "You cannot edit this category."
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
                    : permission?.reason ||
                      "You cannot delete this category."
                }
                variant="delete"
                disabled={
                  !canDelete ||
                  isDeleting
                }
                spinning={isDeleting}
                onClick={handleDelete}
              />
            </div>
          </div>
        </div>

        {/* =================================================
            BODY
        ================================================== */}

        <div
          className="
            flex
            min-w-0
            flex-1
            flex-col

            p-3.5

            min-[375px]:p-4

            sm:p-5

            lg:p-6
          "
        >
          {/* TITLE */}

          <div className="min-w-0">
            <span
              className="
                block
                truncate

                text-[9px]
                font-black
                uppercase
                tracking-[0.15em]

                text-[#8c6818]

                sm:text-[10px]
              "
            >
              {levelLabel}
            </span>

            <button
              type="button"
              onClick={() =>
                onNavigate(item)
              }
              className="
                mt-1.5
                block
                max-w-full
                rounded

                text-left

                focus-visible:outline-none
                focus-visible:ring-2
                focus-visible:ring-[#d4af37]
                focus-visible:ring-offset-2
              "
            >
              <h3
                title={itemName}
                className="
                  line-clamp-2
                  break-words

                  text-[15px]
                  font-black
                  leading-5

                  text-[#071d49]

                  transition-colors
                  duration-150

                  group-hover:text-[#8c6818]

                  min-[375px]:text-base

                  sm:text-lg
                  sm:leading-6

                  motion-reduce:transition-none
                "
              >
                {itemName}
              </h3>
            </button>
          </div>

          {/* PARENT */}

          {activeLevel !== "categories" && (
            <div className="mt-3 sm:mt-4">
              <ParentInfo
                icon={
                  activeLevel ===
                  "subsubcategories"
                    ? "bi-diagram-2-fill"
                    : "bi-grid-3x3-gap-fill"
                }
                value={parentName}
              />
            </div>
          )}

          {/* DESCRIPTION */}

          <div
            className="
              mt-3
              min-w-0
              flex-1

              sm:mt-4
            "
          >
            {description ? (
              <p
                title={description}
                className="
                  line-clamp-3

                  text-[11px]
                  font-medium
                  leading-[1.3rem]

                  text-[#4a5568]

                  sm:text-sm
                  sm:leading-6
                "
              >
                {description}
              </p>
            ) : (
              <div
                className="
                  flex
                  min-h-[54px]
                  items-center

                  rounded-xl

                  border
                  border-dashed
                  border-[#e6e2d6]

                  bg-[#f8f6ef]/70

                  px-3
                  py-2.5

                  text-[10px]
                  font-medium
                  leading-4

                  text-[#666666]

                  sm:text-[11px]
                "
              >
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

          {/* META */}

          <div
            className="
              mt-4

              flex
              flex-wrap
              items-center
              justify-between
              gap-2

              border-t
              border-[#e6e2d6]

              pt-3

              sm:mt-5
            "
          >
            <span
              title={countLabel}
              className="
                inline-flex
                min-w-0
                max-w-[68%]

                items-center
                gap-1.5

                truncate

                text-[9px]
                font-bold

                text-[#666666]

                sm:text-[10px]
              "
            >
              <i
                className={`bi ${countIcon} shrink-0 text-[#8c6818]`}
                aria-hidden="true"
              />

              <span className="truncate">
                {countLabel}
              </span>
            </span>

            <span
              title={safeDate}
              className="
                inline-flex
                shrink-0
                items-center
                gap-1

                text-[9px]
                font-semibold

                text-[#666666]

                sm:text-[10px]
              "
            >
              <i
                className="bi bi-calendar3"
                aria-hidden="true"
              />

              <span>{safeDate}</span>
            </span>
          </div>

          {/* PERMISSION */}

          {(showPermissionMsg ||
            showAdminMsg) && (
            <div className="mt-3 sm:mt-4">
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

              {showAdminMsg && (
                <AdminMessage />
              )}
            </div>
          )}

          {/* MOBILE ACTIONS */}

          <div
            className="
              mt-4

              border-t
              border-[#e6e2d6]

              pt-3

              sm:hidden
            "
          >
            <div className="grid grid-cols-3 gap-2">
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
                icon={
                  locked
                    ? "bi-lock-fill"
                    : "bi-pencil"
                }
                disabled={!canEdit}
                title={
                  canEdit
                    ? `Edit ${itemName}`
                    : permission?.reason ||
                      "You cannot edit this category."
                }
                onClick={handleEdit}
              />

              <ActionButton
                type="delete"
                label={
                  isDeleting
                    ? "..."
                    : "Delete"
                }
                icon={
                  locked
                    ? "bi-lock-fill"
                    : isDeleting
                    ? "bi-arrow-repeat"
                    : "bi-trash3"
                }
                disabled={
                  !canDelete ||
                  isDeleting
                }
                title={
                  canDelete
                    ? `Delete ${itemName}`
                    : permission?.reason ||
                      "You cannot delete this category."
                }
                onClick={handleDelete}
              />
            </div>
          </div>
        </div>

        {/* BOTTOM GOLD */}

        <span
          aria-hidden="true"
          className="
            pointer-events-none
            absolute
            inset-x-0
            bottom-0

            h-[2px]

            origin-left
            scale-x-0

            bg-[#d4af37]

            transition-transform
            duration-200

            group-hover:scale-x-100

            motion-reduce:transition-none
          "
        />
      </article>
    );
  }
);

CategoryCard.displayName =
  "CategoryCard";

/* =========================================================
   ROYAL PAGINATION
========================================================= */

const RoyalPagination = memo(
  ({
    currentPage,
    totalPages,
    onGoTo,
  }) => {
    const pages = buildPageList(
      currentPage,
      totalPages
    );

    const isFirst = currentPage === 1;
    const isLast =
      currentPage === totalPages;

    return (
      <nav
        aria-label="Category pagination"
        className="
          relative
          mt-1
          w-full
          overflow-hidden

          rounded-2xl

          border
          border-[#e6e2d6]

          bg-white

          shadow-[0_6px_18px_rgba(7,21,47,0.045)]

          sm:rounded-3xl
        "
      >
        {/* GOLD TOP */}

        <span
          aria-hidden="true"
          className="
            pointer-events-none
            absolute
            inset-x-0
            top-0

            h-px

            bg-gradient-to-r
            from-transparent
            via-[#d4af37]
            to-transparent
          "
        />

        <div
          className="
            flex
            min-w-0
            flex-col
            items-center
            justify-between
            gap-3

            px-3
            py-3

            sm:flex-row
            sm:px-5
            sm:py-3.5

            lg:px-6
          "
        >
          {/* INFO */}

          <span
            className="
              inline-flex
              items-center
              gap-1.5

              text-[10px]
              font-bold

              text-[#666666]

              sm:text-[11px]
            "
          >
            <span
              aria-hidden="true"
              className="
                flex
                h-5
                w-5
                shrink-0

                items-center
                justify-center

                rounded-md

                bg-[#d4af37]/15

                text-[#8c6818]
              "
            >
              <i className="bi bi-signpost-2 text-[9px]" />
            </span>

            Page{" "}
            <strong className="text-[#071d49] tabular-nums">
              {currentPage}
            </strong>{" "}
            of{" "}
            <strong className="text-[#071d49] tabular-nums">
              {totalPages}
            </strong>
          </span>

          {/* CONTROLS */}

          <div
            className="
              flex
              items-center
              gap-1

              sm:gap-1.5
            "
          >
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
              onClick={() =>
                onGoTo(currentPage - 1)
              }
            />

            {/* PAGE NUMBERS */}

            <div
              className="
                hidden
                items-center
                gap-1

                min-[420px]:flex

                sm:gap-1.5
              "
            >
              {pages.map((page, index) => {
                if (
                  typeof page === "string"
                ) {
                  return (
                    <span
                      key={`${page}-${index}`}
                      aria-hidden="true"
                      className="
                        inline-flex
                        h-8
                        w-5
                        items-center
                        justify-center

                        text-[11px]
                        font-black

                        text-[#8c6818]/70
                      "
                    >
                      …
                    </span>
                  );
                }

                const active =
                  page === currentPage;

                return (
                  <button
                    key={page}
                    type="button"
                    onClick={() =>
                      onGoTo(page)
                    }
                    aria-label={`Go to page ${page}`}
                    aria-current={
                      active
                        ? "page"
                        : undefined
                    }
                    className={`
                      relative

                      inline-flex
                      h-8
                      min-w-8

                      items-center
                      justify-center

                      rounded-lg

                      px-2

                      text-[11px]
                      font-black
                      tabular-nums

                      transition-[transform,background-color,border-color,color,box-shadow]
                      duration-150

                      focus-visible:outline-none
                      focus-visible:ring-2
                      focus-visible:ring-[#d4af37]
                      focus-visible:ring-offset-2

                      active:scale-95

                      motion-reduce:transform-none
                      motion-reduce:transition-none

                      sm:h-9
                      sm:min-w-9
                      sm:text-xs

                      ${
                        active
                          ? `
                            border
                            border-[#071d49]

                            bg-[#071d49]

                            text-white

                            shadow-[0_4px_12px_rgba(7,29,73,0.20)]
                          `
                          : `
                            border
                            border-[#e6e2d6]

                            bg-white

                            text-[#071d49]

                            hover:-translate-y-0.5
                            hover:border-[#d4af37]
                            hover:bg-[#f8f6ef]
                          `
                      }
                    `}
                  >
                    {active && (
                      <span
                        aria-hidden="true"
                        className="
                          absolute
                          inset-x-2
                          bottom-0.5

                          h-[2px]

                          rounded-full

                          bg-[#d4af37]
                        "
                      />
                    )}

                    {page}
                  </button>
                );
              })}
            </div>

            {/* MOBILE COUNTER */}

            <span
              className="
                inline-flex
                h-8
                min-w-[58px]

                items-center
                justify-center

                rounded-lg

                border
                border-[#e6e2d6]

                bg-[#f8f6ef]

                px-2

                text-[10px]
                font-black
                tabular-nums

                text-[#8c6818]

                min-[420px]:hidden
              "
            >
              {currentPage} / {totalPages}
            </span>

            <PaginationIconButton
              icon="bi-chevron-right"
              label="Next page"
              disabled={isLast}
              onClick={() =>
                onGoTo(currentPage + 1)
              }
            />

            <PaginationIconButton
              icon="bi-chevron-double-right"
              label="Last page"
              disabled={isLast}
              onClick={() =>
                onGoTo(totalPages)
              }
            />
          </div>
        </div>

        {/* PAGE PROGRESS */}

        <span
          aria-hidden="true"
          className="
            pointer-events-none
            absolute
            inset-x-0
            bottom-0

            h-[2px]

            bg-[#e6e2d6]/70
          "
        >
          <span
            className="
              absolute
              inset-y-0
              left-0

              rounded-r-full

              bg-gradient-to-r
              from-[#8c6818]
              via-[#d4af37]
              to-[#e6c85c]

              transition-[width]
              duration-400
              ease-out

              motion-reduce:transition-none
            "
            style={{
              width: `${
                (currentPage /
                  totalPages) *
                100
              }%`,
            }}
          />
        </span>
      </nav>
    );
  }
);

RoyalPagination.displayName =
  "RoyalPagination";

/* =========================================================
   PAGINATION BUTTON
========================================================= */

const PaginationIconButton = memo(
  ({
    icon,
    label,
    disabled,
    onClick,
  }) => {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        title={label}
        aria-label={label}
        className={`
          inline-flex
          h-8
          w-8
          shrink-0

          items-center
          justify-center

          rounded-lg

          border

          transition-[transform,background-color,border-color,color,box-shadow]
          duration-150

          active:scale-95

          focus-visible:outline-none
          focus-visible:ring-2
          focus-visible:ring-[#d4af37]
          focus-visible:ring-offset-2

          motion-reduce:transform-none
          motion-reduce:transition-none

          sm:h-9
          sm:w-9

          ${
            disabled
              ? `
                cursor-not-allowed

                border-[#e6e2d6]

                bg-[#f8f6ef]

                text-[#999999]

                opacity-50
              `
              : `
                border-[#e6e2d6]

                bg-white

                text-[#071d49]

                hover:-translate-y-0.5
                hover:border-[#071d49]
                hover:bg-[#071d49]
                hover:text-[#d4af37]
                hover:shadow-[0_5px_12px_rgba(7,21,47,0.10)]
              `
          }
        `}
      >
        <i
          className={`bi ${icon} text-[11px] sm:text-xs`}
          aria-hidden="true"
        />
      </button>
    );
  }
);

PaginationIconButton.displayName =
  "PaginationIconButton";

/* =========================================================
   TOOLBAR BUTTON
========================================================= */

const ToolbarButton = memo(
  ({
    icon,
    label,
    variant = "view",
    disabled = false,
    spinning = false,
    onClick,
  }) => {
    let variantClass = "";

    if (variant === "edit") {
      variantClass = `
        text-[#f5e8b3]

        hover:bg-[#d4af37]
        hover:text-[#071d49]

        focus-visible:ring-[#d4af37]
      `;
    } else if (variant === "delete") {
      variantClass = `
        text-[#ffd6d6]

        hover:bg-red-500
        hover:text-white

        focus-visible:ring-red-400
      `;
    } else {
      variantClass = `
        text-white

        hover:bg-white
        hover:text-[#071d49]

        focus-visible:ring-white
      `;
    }

    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        title={label}
        aria-label={label}
        className={`
          inline-flex
          h-9
          w-9

          items-center
          justify-center

          rounded-full

          border
          border-white/10

          bg-white/5

          transition-[transform,background-color,color]
          duration-150

          hover:scale-105
          active:scale-95

          focus-visible:outline-none
          focus-visible:ring-2
          focus-visible:ring-offset-2

          disabled:cursor-not-allowed
          disabled:opacity-40

          motion-reduce:transform-none
          motion-reduce:transition-none

          ${variantClass}
        `}
      >
        <i
          className={`
            bi
            ${icon}

            text-[14px]

            ${
              spinning
                ? "animate-spin"
                : ""
            }
          `}
          aria-hidden="true"
        />
      </button>
    );
  }
);

ToolbarButton.displayName =
  "ToolbarButton";

/* =========================================================
   MOBILE ACTION BUTTON
========================================================= */

const ActionButton = memo(
  ({
    type,
    onClick,
    disabled = false,
    label,
    icon,
    title,
  }) => {
    let colorClass = "";

    if (type === "view") {
      colorClass = `
        border-[#e6e2d6]
        bg-white
        text-[#071d49]

        hover:border-[#071d49]
        hover:bg-[#071d49]
        hover:text-white
      `;
    } else if (type === "edit") {
      colorClass = disabled
        ? `
          border-[#e6e2d6]
          bg-[#f8f6ef]
          text-[#999999]
          opacity-60
        `
        : `
          border-[#d4af37]/50
          bg-[#d4af37]/10
          text-[#8c6818]

          hover:border-[#d4af37]
          hover:bg-[#d4af37]
          hover:text-[#071d49]
        `;
    } else {
      colorClass = disabled
        ? `
          border-[#e6e2d6]
          bg-[#f8f6ef]
          text-[#999999]
          opacity-60
        `
        : `
          border-red-200
          bg-red-50
          text-red-600

          hover:border-red-600
          hover:bg-red-600
          hover:text-white
        `;
    }

    return (
      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        title={title}
        aria-label={title}
        className={`
          inline-flex

          min-h-[42px]
          w-full
          min-w-0

          items-center
          justify-center

          gap-1.5

          rounded-xl

          border

          px-2
          py-2

          text-[10px]
          font-black

          transition-[transform,background-color,border-color,color]
          duration-150

          active:scale-95

          focus-visible:outline-none
          focus-visible:ring-2
          focus-visible:ring-[#d4af37]
          focus-visible:ring-offset-1

          disabled:cursor-not-allowed

          motion-reduce:transform-none
          motion-reduce:transition-none

          ${colorClass}
        `}
      >
        <i
          className={`bi ${icon} shrink-0 text-xs`}
          aria-hidden="true"
        />

        <span
          className="
            hidden
            min-w-0
            truncate

            min-[380px]:inline
          "
        >
          {label}
        </span>
      </button>
    );
  }
);

ActionButton.displayName =
  "ActionButton";

/* =========================================================
   PARENT INFO
========================================================= */

const ParentInfo = memo(
  ({ icon, value }) => {
    const displayValue =
      safeText(
        value,
        "No parent category"
      );

    return (
      <div
        className="
          flex
          min-h-[36px]
          min-w-0
          items-center

          gap-2

          rounded-lg

          border
          border-[#e6e2d6]/70

          bg-[#f8f6ef]/70

          px-3
          py-2

          text-[10px]
          font-semibold

          text-[#4a5568]

          transition-[border-color,background-color]
          duration-150

          group-hover:border-[#d4af37]/30
          group-hover:bg-[#f8f6ef]

          motion-reduce:transition-none
        "
      >
        <i
          className={`bi ${icon} shrink-0 text-[#8c6818]`}
          aria-hidden="true"
        />

        <span
          className="min-w-0 truncate"
          title={displayValue}
        >
          {displayValue}
        </span>
      </div>
    );
  }
);

ParentInfo.displayName =
  "ParentInfo";

/* =========================================================
   PERMISSION MESSAGE
========================================================= */

const PermissionMessage = memo(
  ({ locked, message }) => {
    return (
      <div
        role="note"
        className="
          flex
          min-w-0
          items-start

          gap-2

          rounded-xl

          border
          border-[#e6e2d6]

          bg-[#f8f6ef]/70

          px-3
          py-2.5

          text-[10px]
          font-semibold
          leading-4

          text-[#666666]

          animate-seller-fade-up
          motion-reduce:animate-none
        "
      >
        <i
          className={`
            bi
            ${
              locked
                ? "bi-lock-fill"
                : "bi-person-lock"
            }

            mt-0.5
            shrink-0

            text-[#8c6818]
          `}
          aria-hidden="true"
        />

        <span className="min-w-0 break-words">
          {message}
        </span>
      </div>
    );
  }
);

PermissionMessage.displayName =
  "PermissionMessage";

/* =========================================================
   ADMIN MESSAGE
========================================================= */

const AdminMessage = memo(() => {
  return (
    <div
      role="note"
      className="
        flex
        min-w-0
        items-start

        gap-2

        rounded-xl

        border
        border-[#d4af37]/30

        bg-[#d4af37]/5

        px-3
        py-2.5

        text-[10px]
        font-semibold
        leading-4

        text-[#8c6818]

        animate-seller-fade-up
        motion-reduce:animate-none
      "
    >
      <i
        className="
          bi
          bi-shield-check

          mt-0.5
          shrink-0
        "
        aria-hidden="true"
      />

      <span className="min-w-0 break-words">
        Locked for sellers — Admin control.
      </span>
    </div>
  );
});

AdminMessage.displayName =
  "AdminMessage";

/* =========================================================
   EMPTY STATE
========================================================= */

const EmptyState = memo(
  ({ plural = "categories" }) => {
    return (
      <div
        className="
          flex
          min-h-[280px]
          w-full

          flex-col
          items-center
          justify-center

          rounded-2xl

          border
          border-dashed
          border-[#e6e2d6]

          bg-white

          px-5
          py-12

          text-center

          shadow-[0_6px_18px_rgba(7,21,47,0.04)]

          animate-seller-fade-up

          motion-reduce:animate-none

          sm:min-h-[340px]
          sm:rounded-3xl
          sm:px-8
          sm:py-16
        "
      >
        <div
          className="
            relative

            flex
            h-16
            w-16
            shrink-0

            items-center
            justify-center

            rounded-2xl

            border
            border-[#d4af37]/30

            bg-[#f8f6ef]

            text-xl
            text-[#071d49]

            sm:h-20
            sm:w-20
            sm:text-2xl
          "
        >
          <span
            aria-hidden="true"
            className="
              absolute
              inset-2

              rounded-xl

              border
              border-[#d4af37]/15
            "
          />

          <i
            className="
              bi
              bi-folder2-open

              relative
              z-10

              animate-seller-pulse-soft

              motion-reduce:animate-none
            "
            aria-hidden="true"
          />
        </div>

        <h3
          className="
            mt-5

            max-w-full
            break-words

            text-base
            font-black
            leading-6

            text-[#071d49]

            sm:mt-6
            sm:text-xl
          "
        >
          No {plural} found
        </h3>

        <p
          className="
            mt-2

            max-w-md

            text-xs
            font-medium
            leading-5

            text-[#666666]

            sm:text-sm
            sm:leading-6
          "
        >
          Try changing your search or
          filter to find the category you
          are looking for.
        </p>
      </div>
    );
  }
);

EmptyState.displayName =
  "EmptyState";

/* =========================================================
   CONFIRM MODAL
========================================================= */

const ConfirmModal = ({
  open,
  type,
  itemName,
  onConfirm,
  onCancel,
}) => {
  /* =======================================================
     ESC + BODY LOCK
  ======================================================= */

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCancel();
      }
    };

    document.addEventListener(
      "keydown",
      handleKeyDown
    );

    const originalOverflow =
      document.body.style.overflow;

    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener(
        "keydown",
        handleKeyDown
      );

      document.body.style.overflow =
        originalOverflow;
    };
  }, [open, onCancel]);

  if (
    !open ||
    typeof document === "undefined"
  ) {
    return null;
  }

  const isDelete =
    type === "delete";

  const title = isDelete
    ? "Delete this item?"
    : "Confirm action";

  const description = isDelete
    ? `This will permanently remove "${itemName}". This action cannot be undone.`
    : `Please confirm this action for "${itemName}".`;

  const accent = isDelete
    ? "#ef4444"
    : "#d4af37";

  const accentSoft = isDelete
    ? "#fee2e2"
    : "#f5e8b3";

  const accentDeep = isDelete
    ? "#b91c1c"
    : "#8c6818";

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      aria-describedby="confirm-modal-desc"
      className="
        fixed
        inset-0
        z-[10000]

        flex
        items-center
        justify-center

        p-4

        animate-seller-fade-in

        motion-reduce:animate-none
      "
    >
      {/* BACKDROP */}

      <button
        type="button"
        aria-label="Close dialog"
        onClick={onCancel}
        className="
          absolute
          inset-0

          cursor-default

          bg-[#07152f]/60

          motion-reduce:transition-none
        "
      />

      {/* MODAL */}

      <div
        className="
          relative
          z-10

          w-full
          max-w-md

          overflow-hidden

          rounded-2xl

          border
          border-[#e6e2d6]

          bg-white

          shadow-[0_24px_70px_rgba(7,21,47,0.28)]

          animate-[seller-modal-in_0.24s_cubic-bezier(.22,1,.36,1)_both]

          sm:max-w-lg
          sm:rounded-3xl
        "
      >
        {/* ACCENT */}

        <span
          aria-hidden="true"
          className="
            block
            h-1
            w-full
          "
          style={{
            background:
              `linear-gradient(90deg, transparent, ${accent}, transparent)`,
          }}
        />

        <div
          className="
            px-5
            pb-5
            pt-6

            sm:px-8
            sm:pb-6
            sm:pt-8
          "
        >
          {/* ICON */}

          <div className="flex justify-center">
            <div
              className="
                relative

                flex
                h-16
                w-16

                items-center
                justify-center

                rounded-2xl

                sm:h-20
                sm:w-20
                sm:rounded-3xl
              "
              style={{
                background: accentSoft,
                color: accentDeep,
                border: `1px solid ${accent}33`,
              }}
            >
              <i
                className={`
                  bi
                  ${
                    isDelete
                      ? "bi-trash3-fill"
                      : "bi-shield-exclamation"
                  }

                  text-2xl
                  sm:text-3xl
                `}
                aria-hidden="true"
              />
            </div>
          </div>

          {/* TITLE */}

          <h2
            id="confirm-modal-title"
            className="
              mt-5

              text-center

              text-lg
              font-black

              tracking-tight

              text-[#071d49]

              sm:mt-6
              sm:text-xl
            "
          >
            {title}
          </h2>

          {/* DESCRIPTION */}

          <p
            id="confirm-modal-desc"
            className="
              mt-2

              text-center

              text-xs
              font-medium
              leading-5

              text-[#666666]

              sm:text-sm
              sm:leading-6
            "
          >
            {description}
          </p>

          {/* ACTIONS */}

          <div
            className="
              mt-6

              grid
              grid-cols-2
              gap-3

              sm:mt-7
            "
          >
            <button
              type="button"
              onClick={onCancel}
              className="
                inline-flex
                min-h-[44px]
                w-full

                items-center
                justify-center

                gap-1.5

                rounded-xl

                border
                border-[#e6e2d6]

                bg-white

                px-4
                py-2.5

                text-xs
                font-black

                text-[#071d49]

                transition-[transform,background-color,border-color]
                duration-150

                hover:border-[#071d49]
                hover:bg-[#f8f6ef]

                active:scale-[0.97]

                focus-visible:outline-none
                focus-visible:ring-2
                focus-visible:ring-[#d4af37]
                focus-visible:ring-offset-2

                motion-reduce:transform-none
                motion-reduce:transition-none

                sm:text-sm
              "
            >
              <i
                className="bi bi-x-lg text-xs"
                aria-hidden="true"
              />

              Cancel
            </button>

            <button
              type="button"
              onClick={onConfirm}
              className="
                inline-flex
                min-h-[44px]
                w-full

                items-center
                justify-center

                gap-1.5

                rounded-xl

                border

                px-4
                py-2.5

                text-xs
                font-black

                text-white

                transition-[transform,box-shadow]
                duration-150

                active:scale-[0.97]

                focus-visible:outline-none
                focus-visible:ring-2
                focus-visible:ring-offset-2

                motion-reduce:transform-none
                motion-reduce:transition-none

                sm:text-sm
              "
              style={{
                background: isDelete
                  ? "linear-gradient(135deg,#dc2626,#ef4444)"
                  : "linear-gradient(135deg,#8c6818,#d4af37)",

                borderColor: isDelete
                  ? "#b91c1c"
                  : "#8c6818",

                boxShadow: isDelete
                  ? "0 6px 18px rgba(220,38,38,0.22)"
                  : "0 6px 18px rgba(212,175,55,0.22)",
              }}
            >
              <i
                className={`
                  bi
                  ${
                    isDelete
                      ? "bi-trash3"
                      : "bi-check2"
                  }
                `}
                aria-hidden="true"
              />

              {isDelete
                ? "Delete"
                : "Confirm"}
            </button>
          </div>
        </div>

        {/* FOOTER */}

        <div
          className="
            border-t
            border-[#e6e2d6]

            bg-[#f8f6ef]/70

            px-5
            py-3

            text-center

            text-[10px]
            font-semibold
            uppercase
            tracking-[0.12em]

            text-[#8c6818]

            sm:px-8
          "
        >
          <i
            className="bi bi-info-circle mr-1.5"
            aria-hidden="true"
          />

          {isDelete
            ? "This cannot be undone"
            : "Review before continuing"}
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