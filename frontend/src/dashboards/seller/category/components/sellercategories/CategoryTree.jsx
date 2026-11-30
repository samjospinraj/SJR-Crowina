"use strict";

import { memo, useCallback, useMemo, useState } from "react";
import {
  getId,
  getMappedChildren,
  getName,
  getStatus,
} from "../categoryHelpers";

const LEVEL_LABELS = {
  1: "Category",
  2: "Subcategory",
  3: "Sub-subcategory",
};
const LEVEL_KEYS = {
  1: "categories",
  2: "subcategories",
  3: "subsubcategories",
};

const CategoryTree = memo(function CategoryTree({
  categories = [],
  childrenMap = {},
  childrenLoading = {},
  search = "",
  statusFilter = "all",
  getPermission,
  onLoadChildren,
  onDetails,
  onEdit,
  onDelete,
  onAddChild,
}) {
  const query = String(search).trim().toLowerCase();
  const [expandedIds, setExpandedIds] = useState(() => new Set());

  const matchesTree = useCallback(
    (item, level) => {
      const matchesOwnFields =
        (!query || getName(item).toLowerCase().includes(query)) &&
        (statusFilter === "all" || getStatus(item) === statusFilter);
      if (matchesOwnFields) return true;
      if (level >= 3) return false;

      return getMappedChildren(childrenMap, getId(item)).some((child) =>
        matchesTree(child, level + 1)
      );
    },
    [childrenMap, query, statusFilter]
  );

  const visibleCategories = useMemo(
    () => categories.filter((category) => matchesTree(category, 1)),
    [categories, matchesTree]
  );

  const renderNode = (item, level) => {
    const id = getId(item);
    const children = getMappedChildren(childrenMap, id);
    const canHaveChildren = level < 3;
    const permission =
      typeof getPermission === "function"
        ? getPermission(item)
        : { canEdit: false, canDelete: false };
    const loading = Boolean(childrenLoading[id]);
    const expanded = expandedIds.has(String(id));

    const toggleExpanded = () => {
      setExpandedIds((current) => {
        const next = new Set(current);
        if (next.has(String(id))) next.delete(String(id));
        else next.add(String(id));
        return next;
      });
      if (!expanded) onLoadChildren?.(id);
    };

    return (
      <li key={id} className="min-w-0">
        <div className="flex min-w-0 flex-wrap items-center gap-2 rounded-xl border border-[#e6e2d6] bg-white px-3 py-2.5 shadow-sm">
          {canHaveChildren ? (
            <button
              type="button"
              onClick={toggleExpanded}
              aria-expanded={expanded}
              aria-label={`${expanded ? "Collapse" : "Expand"} ${getName(item)}`}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#071d49] hover:bg-[#f8f6ef] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37]"
            >
              <i
                className={`bi ${loading ? "bi-arrow-repeat animate-spin" : expanded ? "bi-chevron-down" : "bi-chevron-right"}`}
                aria-hidden="true"
              />
            </button>
          ) : (
            <span className="h-8 w-8 shrink-0" aria-hidden="true" />
          )}

          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-bold text-[#071d49]">
              {getName(item)}
            </span>
            <span className="text-xs text-[#666666]">
              {LEVEL_LABELS[level]} · {getStatus(item)}
            </span>
          </span>

          <div className="flex flex-wrap items-center gap-1">
            {level < 3 && (
              <ActionButton
                icon="bi-plus-circle"
                label={`Add ${LEVEL_LABELS[level + 1].toLowerCase()}`}
                onClick={() => onAddChild?.(item, level)}
              />
            )}
            <ActionButton
              icon="bi-eye"
              label={`View ${getName(item)}`}
              onClick={() => onDetails?.(item, LEVEL_KEYS[level])}
            />
            {permission.canEdit && (
              <ActionButton
                icon="bi-pencil"
                label={`Edit ${getName(item)}`}
                onClick={() => onEdit?.(item, LEVEL_KEYS[level])}
              />
            )}
            {permission.canDelete && (
              <ActionButton
                icon="bi-trash"
                label={`Delete ${getName(item)}`}
                onClick={() => onDelete?.(item, LEVEL_KEYS[level])}
              />
            )}
          </div>
        </div>

        {canHaveChildren && expanded && (
          loading ? (
            <p className="ml-12 mt-2 text-xs text-[#666666]" role="status">
              Loading children...
            </p>
          ) : children.length === 0 ? (
            <p className="ml-12 mt-2 text-xs text-[#666666]">
              No child categories.
            </p>
          ) : (
          <ul className="ml-4 mt-2 space-y-2 border-l border-[#d4af37]/50 pl-3 sm:ml-6 sm:pl-4">
            {children
              .filter((child) => matchesTree(child, level + 1))
              .map((child) => renderNode(child, level + 1))}
          </ul>
          )
        )}
      </li>
    );
  };

  if (visibleCategories.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-[#e6e2d6] p-6 text-center text-sm text-[#666666]">
        No matching categories in the tree.
      </p>
    );
  }

  return (
    <ul className="space-y-3 p-3 sm:p-5" aria-label="Category tree">
      {visibleCategories.map((category) => renderNode(category, 1))}
    </ul>
  );
});

const ActionButton = memo(function ActionButton({ icon, label, onClick }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      className="flex h-8 w-8 items-center justify-center rounded-lg text-[#071d49] hover:bg-[#f8f6ef] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37]"
    >
      <i className={`bi ${icon}`} aria-hidden="true" />
    </button>
  );
});

export default CategoryTree;
