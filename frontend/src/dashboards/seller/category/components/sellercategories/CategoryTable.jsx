"use strict";

import React, {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import CategoryImage from "./CategoryImage";
import StatusBadge from "./StatusBadge";
import LockBadge from "./LockBadge";

import {
  getId,
  getName,
  getDescription,
  getStatus,
  getMappedChildren,
  formatDate,
} from "../categoryHelpers";

/* =========================================================
   SJR CROWNIA — CATEGORY TABLE
   ---------------------------------------------------------
   SPEED-FIRST / RESPONSIVE VERSION
   ---------------------------------------------------------
   • Page size: 10
   • No forced table remount
   • No backdrop blur
   • No shine animation
   • No row entrance animation
   • No transition-all
   • Memoized child components
   • Only current page rows are prepared
   • Responsive: 320px → 4K+
========================================================= */

const PAGE_SIZE = 10;

/* =========================================================
   SMALL HELPERS
========================================================= */

const safeString = (value, fallback = "") => {
  if (
    value === null ||
    value === undefined
  ) {
    return fallback;
  }

  const text = String(value).trim();

  return text || fallback;
};

const isLockedValue = (item) => {
  return (
    item?.isLocked === true ||
    item?.isLocked === "true" ||
    item?.isLocked === 1 ||
    item?.isLocked === "1"
  );
};

const hasOwn = (object, key) => {
  return Object.prototype.hasOwnProperty.call(
    object || {},
    key
  );
};

/* =========================================================
   CATEGORY TABLE
========================================================= */

const CategoryTable = ({
  filteredData = [],
  activeLevel = "categories",
  childrenMap = {},
  isItemLocked,
  getPermission,
  deleteLoading = false,
  onItemClick,
  onDetails,
  onEdit,
  onDelete,
  levelConfig = {},
}) => {
  /* =======================================================
     SAFE DATA
  ======================================================= */

  const safeData = useMemo(
    () =>
      Array.isArray(filteredData)
        ? filteredData
        : [],
    [filteredData]
  );

  const safeChildrenMap =
    childrenMap &&
    typeof childrenMap === "object"
      ? childrenMap
      : {};

  /* =======================================================
     PAGINATION
  ======================================================= */

  const [currentPage, setCurrentPage] = useState(1);

  const totalItems = safeData.length;

  const totalPages = Math.max(
    1,
    Math.ceil(totalItems / PAGE_SIZE)
  );

  /* =======================================================
     RESET PAGE WHEN LEVEL CHANGES
  ======================================================= */

  useEffect(() => {
    setCurrentPage(1);
  }, [activeLevel]);

  /* =======================================================
     KEEP PAGE VALID WHEN FILTER RESULT CHANGES
  ======================================================= */

  useEffect(() => {
    setCurrentPage((previousPage) => {
      if (previousPage > totalPages) {
        return totalPages;
      }

      return previousPage;
    });
  }, [totalPages]);

  /* =======================================================
     PAGE CHANGE
  ======================================================= */

  const goToPage = useCallback(
    (nextPage) => {
      const numericPage = Number(nextPage);

      if (!Number.isFinite(numericPage)) {
        return;
      }

      const next = Math.min(
        Math.max(1, Math.floor(numericPage)),
        totalPages
      );

      setCurrentPage((previous) =>
        previous === next
          ? previous
          : next
      );

      if (
        typeof window !== "undefined" &&
        typeof window.requestAnimationFrame ===
          "function"
      ) {
        window.requestAnimationFrame(() => {
          const element =
            document.getElementById(
              "category-table-top"
            );

          if (element) {
            element.scrollIntoView({
              behavior: "auto",
              block: "start",
            });
          }
        });
      }
    },
    [totalPages]
  );

  /* =======================================================
     CURRENT PAGE DATA
  ======================================================= */

  const pagedData = useMemo(() => {
    const start =
      (currentPage - 1) * PAGE_SIZE;

    return safeData.slice(
      start,
      start + PAGE_SIZE
    );
  }, [safeData, currentPage]);

  /* =======================================================
     RANGE
  ======================================================= */

  const rangeStart =
    totalItems === 0
      ? 0
      : (currentPage - 1) * PAGE_SIZE + 1;

  const rangeEnd = Math.min(
    currentPage * PAGE_SIZE,
    totalItems
  );

  /* =======================================================
     LABEL
  ======================================================= */

  const singularLabel =
    typeof levelConfig?.singular === "string" &&
    levelConfig.singular.trim()
      ? levelConfig.singular.trim()
      : "Category";

  const tableAriaLabel =
    `${singularLabel} list`;

  /* =======================================================
     ROW DATA
  ======================================================= */

  const rows = useMemo(() => {
    return pagedData.map((item, index) => {
      const itemId = getId(item);

      const normalizedItemId =
        itemId === null ||
        itemId === undefined ||
        String(itemId).trim() === ""
          ? null
          : String(itemId);

      const status = getStatus(item);

      const locked =
        typeof isItemLocked === "function"
          ? Boolean(isItemLocked(item))
          : isLockedValue(item);

      let permission = {
        canEdit: true,
        canDelete: true,
        reason: "",
      };

      if (
        typeof getPermission === "function"
      ) {
        const result =
          getPermission(item) || {};

        permission = {
          canEdit:
            result?.canEdit === true,
          canDelete:
            result?.canDelete === true,
          reason:
            typeof result?.reason === "string" &&
            result.reason.trim()
              ? result.reason.trim()
              : "Action unavailable",
        };
      }

      const children =
        normalizedItemId !== null
          ? getMappedChildren(
              safeChildrenMap,
              normalizedItemId
            )
          : [];

      const safeChildren =
        Array.isArray(children)
          ? children
          : [];

      const childrenLoaded =
        normalizedItemId !== null &&
        hasOwn(
          safeChildrenMap,
          normalizedItemId
        );

      const childCount =
        safeChildren.length;

      let subSubCount = 0;

      if (
        activeLevel === "categories" &&
        safeChildren.length > 0
      ) {
        for (
          let childIndex = 0;
          childIndex < safeChildren.length;
          childIndex += 1
        ) {
          const childId = getId(
            safeChildren[childIndex]
          );

          if (
            childId === null ||
            childId === undefined
          ) {
            continue;
          }

          const nestedChildren =
            getMappedChildren(
              safeChildrenMap,
              String(childId)
            );

          if (
            Array.isArray(nestedChildren)
          ) {
            subSubCount +=
              nestedChildren.length;
          }
        }
      }

      return {
        item,
        index,
        globalIndex:
          (currentPage - 1) *
            PAGE_SIZE +
          index,
        itemId: normalizedItemId,
        status,
        locked,
        permission,
        childrenLoaded,
        childCount,
        subSubCount,
      };
    });
  }, [
    pagedData,
    currentPage,
    activeLevel,
    safeChildrenMap,
    isItemLocked,
    getPermission,
  ]);

  /* =======================================================
     EMPTY STATE
  ======================================================= */

  if (safeData.length === 0) {
    return (
      <EmptyTableState
        singularLabel={singularLabel}
      />
    );
  }

  return (
    <section
      id="category-table-top"
      aria-label={tableAriaLabel}
      className="
        relative
        w-full
        min-w-0
        overflow-hidden

        border-y
        border-[#e6e2d6]

        bg-white

        shadow-[0_4px_16px_rgba(7,21,47,0.03)]

        motion-reduce:shadow-none
      "
    >
      {/* ===================================================
          MOBILE INFORMATION BAR
      =================================================== */}

      <div
        className="
          flex
          min-h-10
          items-center
          justify-between
          gap-3

          border-b
          border-[#e6e2d6]

          bg-[#f8f6ef]

          px-3
          py-2

          sm:px-4

          lg:hidden
        "
      >
        <div
          className="
            flex
            min-w-0
            items-center
            gap-2
          "
        >
          <span
            aria-hidden="true"
            className="
              flex
              h-6
              w-6
              shrink-0
              items-center
              justify-center

              rounded-lg

              bg-[#d4af37]/10
              text-[#8c6818]
            "
          >
            <i
              className="
                bi
                bi-arrows-horizontal
                text-[10px]
              "
            />
          </span>

          <span
            className="
              min-w-0
              truncate

              text-[9px]
              font-bold
              leading-4

              text-[#666666]

              sm:text-[10px]
            "
          >
            Swipe horizontally to view all columns
          </span>
        </div>

        <span
          className="
            shrink-0
            rounded-full

            bg-[#071d49]

            px-2.5
            py-1

            text-[8px]
            font-black
            uppercase
            tracking-[0.12em]

            text-white

            sm:text-[9px]
          "
        >
          Table
        </span>
      </div>

      {/* ===================================================
          META STRIP
      =================================================== */}

      <div
        className="
          flex
          min-w-0
          flex-wrap
          items-center
          justify-between
          gap-2

          border-b
          border-[#e6e2d6]

          bg-[#f8f6ef]

          px-3
          py-2

          sm:px-4
          sm:py-2.5

          lg:px-6
        "
      >
        <span
          className="
            inline-flex
            min-w-0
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
            <i
              className="
                bi
                bi-list-ol
                text-[9px]
              "
            />
          </span>

          <span className="truncate">
            Showing{" "}
            <strong
              className="
                text-[#071d49]
                tabular-nums
              "
            >
              {rangeStart}–{rangeEnd}
            </strong>{" "}
            of{" "}
            <strong
              className="
                text-[#071d49]
                tabular-nums
              "
            >
              {totalItems}
            </strong>{" "}
            {singularLabel.toLowerCase()}
            {totalItems === 1
              ? ""
              : "s"}
          </span>
        </span>

        {totalPages > 1 && (
          <span
            className="
              inline-flex
              shrink-0
              items-center
              gap-1.5

              rounded-full

              border
              border-[#d4af37]/30

              bg-white

              px-2.5
              py-1

              text-[9px]
              font-black
              uppercase
              tracking-[0.14em]

              text-[#8c6818]

              sm:text-[10px]
            "
          >
            <i
              className="
                bi
                bi-stack
                text-[9px]
              "
              aria-hidden="true"
            />

            Page {currentPage} /{" "}
            {totalPages}
          </span>
        )}
      </div>

      {/* ===================================================
          TABLE SCROLL AREA
      =================================================== */}

      <div
        className="
          relative
          w-full
          min-w-0
        "
      >
        <div
          role="region"
          aria-label={`${tableAriaLabel} scroll area`}
          tabIndex={0}
          className="
            relative
            w-full
            min-w-0

            overflow-x-auto
            overflow-y-visible

            overscroll-x-contain

            focus-visible:outline-none
            focus-visible:ring-2
            focus-visible:ring-inset
            focus-visible:ring-[#d4af37]

            motion-reduce:scroll-auto
          "
          style={{
            scrollbarWidth: "thin",
            scrollbarColor:
              "rgba(212,175,55,0.35 transparent",
          }}
        >
          <table
            aria-label={tableAriaLabel}
            className="
              w-full
              min-w-[1080px]

              border-collapse

              text-left
              text-[#17233c]

              xl:min-w-[1180px]
              2xl:min-w-[1280px]

              min-[1920px]:min-w-[1380px]
              min-[2560px]:min-w-[1500px]
            "
          >
            {/* =================================================
                HEADER
            ================================================= */}

            <thead className="sticky top-0 z-20">
              <tr
                className="
                  border-b
                  border-[#e6e2d6]

                  bg-[#f8f6ef]

                  shadow-[0_2px_6px_rgba(7,21,47,0.03)]
                "
              >
                <TableHeading>
                  {singularLabel}
                </TableHeading>

                {activeLevel !==
                  "categories" && (
                  <TableHeading>
                    Parent Category
                  </TableHeading>
                )}

                {activeLevel ===
                  "subsubcategories" && (
                  <TableHeading>
                    Parent Sub Category
                  </TableHeading>
                )}

                <TableHeading>
                  Description
                </TableHeading>

                {activeLevel ===
                  "categories" && (
                  <>
                    <TableHeading>
                      Sub Categories
                    </TableHeading>

                    <TableHeading>
                      Sub Sub Categories
                    </TableHeading>
                  </>
                )}

                {activeLevel ===
                  "subcategories" && (
                  <TableHeading>
                    Sub Sub Categories
                  </TableHeading>
                )}

                <TableHeading>
                  Status
                </TableHeading>

                <TableHeading>
                  Lock
                </TableHeading>

                <TableHeading>
                  Created
                </TableHeading>

                <th
                  scope="col"
                  className="
                    whitespace-nowrap

                    px-4
                    py-3.5

                    text-right

                    text-[9px]
                    font-black
                    uppercase
                    tracking-[0.12em]

                    text-[#666666]

                    sm:px-5
                    sm:text-[10px]

                    lg:px-6
                    2xl:px-7
                  "
                >
                  Actions
                </th>
              </tr>
            </thead>

            {/* =================================================
                BODY
            ================================================= */}

            <tbody>
              {rows.map((row) => {
                const rowKey =
                  row.itemId ??
                  `category-row-${row.globalIndex}`;

                return (
                  <CategoryTableRow
                    key={rowKey}
                    {...row}
                    activeLevel={
                      activeLevel
                    }
                    levelConfig={
                      levelConfig
                    }
                    deleteLoading={
                      deleteLoading
                    }
                    onItemClick={
                      onItemClick
                    }
                    onDetails={
                      onDetails
                    }
                    onEdit={onEdit}
                    onDelete={
                      onDelete
                    }
                  />
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* ===================================================
          PAGINATION
      =================================================== */}

      {totalPages > 1 && (
        <RoyalPagination
          currentPage={currentPage}
          totalPages={totalPages}
          onGoTo={goToPage}
        />
      )}

      {/* ===================================================
          BOTTOM GOLD ACCENT
      =================================================== */}

      <span
        aria-hidden="true"
        className="
          pointer-events-none

          absolute
          bottom-0
          left-1/2

          h-px
          w-20

          -translate-x-1/2

          bg-gradient-to-r
          from-transparent
          via-[#d4af37]/50
          to-transparent

          sm:w-28
          lg:w-36
          2xl:w-44
        "
      />
    </section>
  );
};

/* =========================================================
   TABLE ROW
========================================================= */

const CategoryTableRow = memo(
  ({
    item,
    index,
    itemId,
    status,
    locked,
    permission,
    childrenLoaded,
    childCount,
    subSubCount,
    activeLevel,
    levelConfig,
    deleteLoading,
    onItemClick,
    onDetails,
    onEdit,
    onDelete,
  }) => {
    const name =
      getName(item) ||
      "Unnamed category";

    const description =
      getDescription(item);

    /* =====================================================
       OPEN ITEM
    ===================================================== */

    const handleOpen = useCallback(() => {
      if (
        typeof onItemClick ===
        "function"
      ) {
        onItemClick(item);
      }
    }, [onItemClick, item]);

    return (
      <tr
        className="
          group/row

          border-b
          border-[#e6e2d6]

          bg-white

          transition-[background-color]
          duration-150

          hover:bg-[#f8f6ef]/70

          motion-reduce:transition-none
        "
      >
        {/* =================================================
            CATEGORY
        ================================================= */}

        <td
          className="
            w-[250px]

            px-3
            py-3.5

            sm:px-5
            sm:py-4

            lg:w-[280px]
            lg:px-6

            2xl:w-[300px]
            2xl:px-7
          "
        >
          <div
            className="
              flex
              min-w-0
              items-center
              gap-2.5

              sm:gap-3

              lg:gap-3.5
            "
          >
            {/* IMAGE */}

            <button
              type="button"
              onClick={
                handleOpen
              }
              aria-label={`Open ${name}`}
              className="
                group/image

                relative

                h-10
                w-10
                shrink-0

                overflow-hidden
                rounded-xl

                border
                border-[#e6e2d6]

                bg-[#f8f6ef]

                transition-[transform,border-color]
                duration-150

                hover:-translate-y-0.5
                hover:scale-[1.02]
                hover:border-[#d4af37]/60

                active:scale-95

                focus-visible:outline-none
                focus-visible:ring-2
                focus-visible:ring-[#d4af37]
                focus-visible:ring-offset-2

                motion-reduce:transform-none
                motion-reduce:transition-none

                sm:h-12
                sm:w-12

                lg:h-[52px]
                lg:w-[52px]
              "
            >
              <CategoryImage
                item={item}
                icon={
                  levelConfig?.icon ||
                  "bi-grid-3x3-gap"
                }
              />

              <span
                aria-hidden="true"
                className="
                  pointer-events-none
                  absolute
                  inset-0
                  rounded-xl
                  ring-1
                  ring-inset
                  ring-black/5
                "
              />
            </button>

            {/* NAME */}

            <div
              className="
                min-w-0
                max-w-[205px]

                lg:max-w-[230px]

                2xl:max-w-[250px]
              "
            >
              <button
                type="button"
                onClick={
                  handleOpen
                }
                title={name}
                aria-label={`Open ${name}`}
                className="
                  group/name

                  block
                  min-h-8
                  max-w-full

                  text-left

                  focus-visible:outline-none
                  focus-visible:ring-2
                  focus-visible:ring-[#d4af37]
                  focus-visible:ring-offset-2
                "
              >
                <span
                  className="
                    block
                    truncate

                    text-xs
                    font-black
                    leading-5

                    text-[#071d49]

                    transition-colors
                    duration-150

                    group-hover/name:text-[#8c6818]

                    sm:text-sm
                    lg:text-[15px]
                    2xl:text-base
                  "
                >
                  {name}
                </span>

                <span
                  aria-hidden="true"
                  className="
                    mt-0.5
                    block
                    h-px
                    w-0

                    rounded-full

                    bg-[#d4af37]

                    transition-[width]
                    duration-150

                    group-hover/name:w-7

                    motion-reduce:transition-none
                  "
                />
              </button>

              <span
                className="
                  mt-0.5
                  block
                  truncate

                  text-[8px]
                  font-medium
                  leading-4

                  text-[#666666]

                  sm:text-[9px]
                  lg:text-[10px]
                "
              >
                {itemId
                  ? `ID: ${itemId}`
                  : "Category record"}
              </span>
            </div>
          </div>
        </td>

        {/* =================================================
            PARENT CATEGORY
        ================================================= */}

        {activeLevel !==
          "categories" && (
          <td
            className="
              px-3
              py-3.5

              sm:px-4
              sm:py-4

              lg:px-5
            "
          >
            <ParentCell
              icon="bi-grid-3x3-gap-fill"
              value={
                item?.parentCategoryName
              }
            />
          </td>
        )}

        {/* =================================================
            PARENT SUB CATEGORY
        ================================================= */}

        {activeLevel ===
          "subsubcategories" && (
          <td
            className="
              px-3
              py-3.5

              sm:px-4
              sm:py-4

              lg:px-5
            "
          >
            <ParentCell
              icon="bi-diagram-2-fill"
              value={
                item?.parentSubcategoryName
              }
            />
          </td>
        )}

        {/* =================================================
            DESCRIPTION
        ================================================= */}

        <td
          className="
            w-[260px]
            max-w-[280px]

            px-3
            py-3.5

            sm:px-4
            sm:py-4

            lg:w-[300px]
            lg:max-w-[320px]
            lg:px-5

            2xl:w-[340px]
            2xl:max-w-[360px]
          "
        >
          <p
            title={
              description ||
              "No description available."
            }
            className="
              line-clamp-2

              max-w-[280px]

              break-words

              text-[10px]
              font-medium
              leading-5

              text-[#666666]

              sm:text-xs
              lg:max-w-[320px]
              2xl:text-[13px]
            "
          >
            {description ||
              "No description available."}
          </p>
        </td>

        {/* =================================================
            ROOT COUNTS
        ================================================= */}

        {activeLevel ===
          "categories" && (
          <>
            <td
              className="
                px-3
                py-3.5

                sm:px-4
                sm:py-4

                lg:px-5
              "
            >
              <CountBadge
                icon="bi-diagram-2"
                value={childCount}
                loaded={
                  childrenLoaded
                }
                emptyLabel="Open"
              />
            </td>

            <td
              className="
                px-3
                py-3.5

                sm:px-4
                sm:py-4

                lg:px-5
              "
            >
              <CountBadge
                icon="bi-diagram-3"
                value={
                  subSubCount
                }
                loaded={
                  childrenLoaded
                }
                emptyLabel="Open"
              />
            </td>
          </>
        )}

        {/* =================================================
            SUB CATEGORY COUNT
        ================================================= */}

        {activeLevel ===
          "subcategories" && (
          <td
            className="
              px-3
              py-3.5

              sm:px-4
              sm:py-4

              lg:px-5
            "
          >
            <CountBadge
              icon="bi-diagram-3"
              value={childCount}
              loaded={
                childrenLoaded
              }
              emptyLabel="Open"
            />
          </td>
        )}

        {/* =================================================
            STATUS
        ================================================= */}

        <td
          className="
            px-3
            py-3.5

            sm:px-4
            sm:py-4

            lg:px-5
          "
        >
          <StatusBadge
            status={status}
          />
        </td>

        {/* =================================================
            LOCK
        ================================================= */}

        <td
          className="
            px-3
            py-3.5

            sm:px-4
            sm:py-4

            lg:px-5
          "
        >
          <LockBadge
            locked={locked}
          />
        </td>

        {/* =================================================
            CREATED
        ================================================= */}

        <td
          className="
            px-3
            py-3.5

            sm:px-4
            sm:py-4

            lg:px-5
          "
        >
          <span
            className="
              inline-flex
              max-w-[120px]

              overflow-hidden
              text-ellipsis
              whitespace-nowrap

              rounded-lg

              bg-[#f8f6ef]

              px-2
              py-1.5

              text-[9px]
              font-bold

              text-[#666666]

              sm:text-[10px]

              lg:max-w-[140px]
              lg:px-2.5
            "
          >
            {formatDate(
              item?.createdAt
            )}
          </span>
        </td>

        {/* =================================================
            ACTIONS
        ================================================= */}

        <td
          className="
            min-w-[150px]

            px-3
            py-3.5

            sm:px-5
            sm:py-4

            lg:px-6

            2xl:px-7
          "
        >
          <ActionButtons
            item={item}
            locked={locked}
            permission={permission}
            deleteLoading={
              deleteLoading
            }
            onDetails={onDetails}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        </td>
      </tr>
    );
  }
);

CategoryTableRow.displayName =
  "CategoryTableRow";

/* =========================================================
   ROYAL PAGINATION
========================================================= */

const RoyalPagination = memo(
  ({
    currentPage,
    totalPages,
    onGoTo,
  }) => {
    const pages = useMemo(() => {
      if (totalPages <= 7) {
        const list = [];

        for (
          let page = 1;
          page <= totalPages;
          page += 1
        ) {
          list.push(page);
        }

        return list;
      }

      const list = [1];

      const left = Math.max(
        2,
        currentPage - 1
      );

      const right = Math.min(
        totalPages - 1,
        currentPage + 1
      );

      if (left > 2) {
        list.push("left-ellipsis");
      }

      for (
        let page = left;
        page <= right;
        page += 1
      ) {
        list.push(page);
      }

      if (
        right <
        totalPages - 1
      ) {
        list.push(
          "right-ellipsis"
        );
      }

      list.push(totalPages);

      return list;
    }, [currentPage, totalPages]);

    const isFirst =
      currentPage === 1;

    const isLast =
      currentPage === totalPages;

    return (
      <nav
        aria-label="Category pagination"
        className="
          relative

          border-t
          border-[#e6e2d6]

          bg-[#fdfbf6]
        "
      >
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
            sm:gap-4
            sm:px-5
            sm:py-3.5

            lg:px-6
            lg:py-4
          "
        >
          {/* RANGE */}

          <span
            className="
              inline-flex
              min-w-0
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
              <i
                className="
                  bi
                  bi-signpost-2
                  text-[9px]
                "
              />
            </span>

            <span className="truncate">
              Page{" "}
              <strong
                className="
                  text-[#071d49]
                  tabular-nums
                "
              >
                {currentPage}
              </strong>{" "}
              of{" "}
              <strong
                className="
                  text-[#071d49]
                  tabular-nums
                "
              >
                {totalPages}
              </strong>
            </span>
          </span>

          {/* CONTROLS */}

          <div
            className="
              flex
              items-center
              gap-1.5

              sm:gap-2
            "
          >
            <PaginationIconButton
              icon="bi-chevron-double-left"
              label="First page"
              disabled={isFirst}
              onClick={() =>
                onGoTo(1)
              }
            />

            <PaginationIconButton
              icon="bi-chevron-left"
              label="Previous page"
              disabled={isFirst}
              onClick={() =>
                onGoTo(
                  currentPage - 1
                )
              }
            />

            {/* DESKTOP PAGE NUMBERS */}

            <div
              className="
                hidden
                items-center
                gap-1

                min-[420px]:flex

                sm:gap-1.5
              "
            >
              {pages.map(
                (page, index) => {
                  if (
                    typeof page ===
                    "string"
                  ) {
                    return (
                      <span
                        key={`${page}-${index}`}
                        aria-hidden="true"
                        className="
                          inline-flex
                          h-8
                          w-6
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
                    page ===
                    currentPage;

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
                        inline-flex
                        h-8
                        min-w-8
                        items-center
                        justify-center

                        rounded-lg

                        border

                        px-2

                        text-[11px]
                        font-black
                        tabular-nums

                        transition-[transform,background-color,border-color,color]
                        duration-150

                        focus-visible:outline-none
                        focus-visible:ring-2
                        focus-visible:ring-[#d4af37]
                        focus-visible:ring-offset-2

                        active:scale-95

                        motion-reduce:transition-none

                        sm:h-9
                        sm:min-w-9
                        sm:text-xs

                        ${
                          active
                            ? `
                              border-[#071d49]

                              bg-[#071d49]

                              text-white
                            `
                            : `
                              border-[#e6e2d6]

                              bg-white

                              text-[#071d49]

                              hover:-translate-y-0.5
                              hover:border-[#d4af37]
                              hover:bg-[#f8f6ef]
                              hover:text-[#8c6818]
                            `
                        }
                      `}
                    >
                      {page}
                    </button>
                  );
                }
              )}
            </div>

            {/* MOBILE COUNTER */}

            <span
              className="
                inline-flex
                h-8
                min-w-[60px]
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
              {currentPage} /{" "}
              {totalPages}
            </span>

            <PaginationIconButton
              icon="bi-chevron-right"
              label="Next page"
              disabled={isLast}
              onClick={() =>
                onGoTo(
                  currentPage + 1
                )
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

        {/* PROGRESS */}

        <span
          aria-hidden="true"
          className="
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
              duration-300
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
    disabled = false,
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

          transition-[transform,background-color,border-color,color]
          duration-150

          active:scale-95

          focus-visible:outline-none
          focus-visible:ring-2
          focus-visible:ring-[#d4af37]
          focus-visible:ring-offset-2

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

                opacity-55
              `
              : `
                border-[#e6e2d6]

                bg-white

                text-[#071d49]

                hover:-translate-y-0.5
                hover:border-[#071d49]
                hover:bg-[#071d49]
                hover:text-[#d4af37]
              `
          }
        `}
      >
        <i
          className={`
            bi
            ${icon}

            text-[11px]

            sm:text-xs
          `}
          aria-hidden="true"
        />
      </button>
    );
  }
);

PaginationIconButton.displayName =
  "PaginationIconButton";

/* =========================================================
   EMPTY TABLE
========================================================= */

const EmptyTableState = memo(
  ({ singularLabel }) => {
    const safeLabel =
      typeof singularLabel ===
      "string"
        ? singularLabel.toLowerCase()
        : "category";

    return (
      <div
        className="
          flex
          min-h-[220px]
          w-full

          items-center
          justify-center

          border-y
          border-[#e6e2d6]

          bg-white

          px-4
          py-10

          sm:min-h-[260px]
          sm:px-6

          lg:min-h-[300px]
          lg:px-8

          2xl:min-h-[340px]
        "
      >
        <div
          className="
            w-full
            max-w-sm
            text-center
          "
        >
          <span
            className="
              mx-auto

              flex
              h-12
              w-12

              items-center
              justify-center

              rounded-2xl

              border
              border-[#e6e2d6]

              bg-[#f8f6ef]

              text-[#071d49]

              sm:h-14
              sm:w-14

              lg:h-16
              lg:w-16
            "
          >
            <i
              className="
                bi
                bi-inbox

                text-xl

                sm:text-2xl
                lg:text-[26px]
              "
              aria-hidden="true"
            />
          </span>

          <p
            className="
              mt-4

              text-sm
              font-black

              text-[#071d49]

              sm:text-base
            "
          >
            No {safeLabel} found
          </p>

          <p
            className="
              mx-auto
              mt-1

              max-w-xs

              text-[11px]
              leading-5

              text-[#666666]

              sm:text-xs
            "
          >
            There are no records to
            display here.
          </p>
        </div>
      </div>
    );
  }
);

EmptyTableState.displayName =
  "EmptyTableState";

/* =========================================================
   TABLE HEADING
========================================================= */

const TableHeading = memo(
  ({ children }) => {
    return (
      <th
        scope="col"
        className="
          whitespace-nowrap

          px-3
          py-3

          text-[8px]
          font-black
          uppercase
          tracking-[0.12em]

          text-[#666666]

          sm:px-5
          sm:py-3.5
          sm:text-[10px]

          lg:px-6

          2xl:px-7
        "
      >
        {children}
      </th>
    );
  }
);

TableHeading.displayName =
  "TableHeading";

/* =========================================================
   PARENT CELL
========================================================= */

const ParentCell = memo(
  ({ icon, value }) => {
    const safeValue = safeString(
      value,
      "—"
    );

    return (
      <div
        className="
          flex
          min-w-0
          max-w-[180px]

          items-center
          gap-2

          rounded-lg

          px-2
          py-1.5

          group-hover/row:bg-[#f8f6ef]

          lg:max-w-[220px]
        "
      >
        <span
          aria-hidden="true"
          className="
            flex
            h-6
            w-6
            shrink-0

            items-center
            justify-center

            rounded-md

            bg-[#d4af37]/10

            text-[#8c6818]

            sm:h-7
            sm:w-7
          "
        >
          <i
            className={`bi ${icon} text-[10px]`}
            aria-hidden="true"
          />
        </span>

        <span
          title={safeValue}
          className="
            min-w-0

            truncate

            text-[10px]
            font-bold

            text-[#17233c]

            sm:text-xs

            lg:text-[13px]
          "
        >
          {safeValue}
        </span>
      </div>
    );
  }
);

ParentCell.displayName =
  "ParentCell";

/* =========================================================
   COUNT BADGE
========================================================= */

const CountBadge = memo(
  ({
    icon,
    value,
    loaded = true,
    emptyLabel = "Open",
  }) => {
    const numericValue =
      Number(value);

    const count =
      Number.isFinite(
        numericValue
      ) && numericValue >= 0
        ? numericValue
        : 0;

    if (!loaded) {
      return (
        <span
          className="
            inline-flex
            min-h-8

            items-center
            gap-1.5

            rounded-lg

            border
            border-[#d4af37]/20

            bg-[#d4af37]/5

            px-2.5
            py-1.5

            text-[9px]
            font-black
            uppercase
            tracking-wide

            text-[#8c6818]

            group-hover/row:border-[#d4af37]/40
            group-hover/row:bg-[#d4af37]/10
          "
        >
          <i
            className={`bi ${icon} text-[10px]`}
            aria-hidden="true"
          />

          <span>
            {emptyLabel}
          </span>
        </span>
      );
    }

    return (
      <span
        className="
          inline-flex
          min-h-8

          items-center
          gap-1.5

          rounded-lg

          border
          border-transparent

          bg-[#f8f6ef]

          px-2.5
          py-1.5

          text-xs
          font-black

          text-[#071d49]

          group-hover/row:border-[#d4af37]/25
          group-hover/row:bg-[#d4af37]/10
        "
      >
        <i
          className={`
            bi
            ${icon}

            text-[11px]

            text-[#8c6818]
          `}
          aria-hidden="true"
        />

        <span>
          {count.toLocaleString()}
        </span>
      </span>
    );
  }
);

CountBadge.displayName =
  "CountBadge";

/* =========================================================
   ACTION BUTTONS
========================================================= */

const ActionButtons = memo(
  ({
    item,
    locked,
    permission = {},
    deleteLoading = false,
    onDetails,
    onEdit,
    onDelete,
  }) => {
    const name =
      getName(item) ||
      "category";

    const canEdit =
      permission?.canEdit === true;

    const canDelete =
      permission?.canDelete === true;

    const reason =
      typeof permission?.reason ===
        "string" &&
      permission.reason.trim()
        ? permission.reason.trim()
        : "Action unavailable";

    /* =====================================================
       DETAILS
    ===================================================== */

    const handleDetails =
      useCallback(
        (event) => {
          event.stopPropagation();

          if (
            typeof onDetails ===
            "function"
          ) {
            onDetails(item);
          }
        },
        [onDetails, item]
      );

    /* =====================================================
       EDIT
    ===================================================== */

    const handleEdit =
      useCallback(
        (event) => {
          event.stopPropagation();

          if (
            canEdit &&
            typeof onEdit ===
              "function"
          ) {
            onEdit(item);
          }
        },
        [
          canEdit,
          onEdit,
          item,
        ]
      );

    /* =====================================================
       DELETE
    ===================================================== */

    const handleDelete =
      useCallback(
        (event) => {
          event.stopPropagation();

          if (
            canDelete &&
            !deleteLoading &&
            typeof onDelete ===
              "function"
          ) {
            onDelete(item);
          }
        },
        [
          canDelete,
          deleteLoading,
          onDelete,
          item,
        ]
      );

    return (
      <div
        className="
          flex
          items-center
          justify-end

          gap-1

          sm:gap-1.5

          lg:gap-2
        "
      >
        {/* VIEW */}

        <ActionButton
          label={`View ${name}`}
          title="View details"
          icon="bi-eye"
          variant="view"
          onClick={
            handleDetails
          }
        />

        {/* EDIT */}

        <ActionButton
          label={
            canEdit
              ? `Edit ${name}`
              : reason
          }
          title={
            canEdit
              ? "Edit"
              : reason
          }
          icon={
            locked
              ? "bi-lock-fill"
              : "bi-pencil"
          }
          disabled={!canEdit}
          variant="edit"
          onClick={
            handleEdit
          }
        />

        {/* DELETE */}

        <ActionButton
          label={
            canDelete
              ? `Delete ${name}`
              : reason
          }
          title={
            canDelete
              ? "Delete"
              : reason
          }
          icon={
            locked
              ? "bi-lock-fill"
              : deleteLoading
              ? "bi-arrow-repeat"
              : "bi-trash3"
          }
          disabled={
            !canDelete ||
            deleteLoading
          }
          loading={
            canDelete &&
            deleteLoading
          }
          variant="delete"
          onClick={
            handleDelete
          }
        />
      </div>
    );
  }
);

ActionButtons.displayName =
  "ActionButtons";

/* =========================================================
   ACTION BUTTON
========================================================= */

const ActionButton = memo(
  ({
    label,
    title,
    icon,
    onClick,
    disabled = false,
    loading = false,
    variant = "view",
  }) => {
    const variantClasses = {
      view: `
        border-[#e6e2d6]
        bg-white
        text-[#071d49]

        hover:border-[#071d49]
        hover:bg-[#071d49]
        hover:text-white
      `,

      edit: `
        border-[#d4af37]/30
        bg-[#d4af37]/10
        text-[#8c6818]

        hover:border-[#d4af37]
        hover:bg-[#d4af37]
        hover:text-[#071d49]
      `,

      delete: `
        border-red-200
        bg-red-50
        text-red-600

        hover:border-red-600
        hover:bg-red-600
        hover:text-white
      `,
    };

    const safeVariant =
      variantClasses[variant] ||
      variantClasses.view;

    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        title={title}
        aria-label={label}
        aria-busy={
          loading
            ? "true"
            : undefined
        }
        className={`
          flex

          h-9
          w-9
          shrink-0

          items-center
          justify-center

          rounded-lg

          border

          transition-[transform,background-color,border-color,color]
          duration-150

          active:scale-95

          focus-visible:outline-none
          focus-visible:ring-2
          focus-visible:ring-[#d4af37]
          focus-visible:ring-offset-2

          motion-reduce:transition-none

          sm:h-10
          sm:w-10

          lg:h-9
          lg:w-9

          2xl:h-10
          2xl:w-10

          ${
            disabled
              ? `
                cursor-not-allowed

                border-[#e6e2d6]
                bg-[#f8f6ef]

                text-[#666666]

                opacity-55
              `
              : `
                ${safeVariant}

                hover:-translate-y-0.5
              `
          }
        `}
      >
        <i
          className={`
            bi
            ${icon}

            text-[11px]

            sm:text-sm

            ${
              loading
                ? "animate-spin"
                : ""
            }

            motion-reduce:animate-none
          `}
          aria-hidden="true"
        />
      </button>
    );
  }
);

ActionButton.displayName =
  "ActionButton";

/* =========================================================
   EXPORT
========================================================= */

export default memo(CategoryTable);