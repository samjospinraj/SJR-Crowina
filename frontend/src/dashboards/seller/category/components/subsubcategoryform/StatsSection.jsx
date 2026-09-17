"use strict";

import React, { memo } from "react";

const StatCard = ({ 
  title, 
  count, 
  activeCount, 
  icon, 
  delay = "0s" 
}) => {
  // FIX: Default to 100% if count is 0 to match the "correct" design (Image 2)
  const percentage = count > 0 ? Math.round((activeCount / count) * 100) : 100;

  return (
    <div 
      className="
        group relative flex flex-col justify-between overflow-hidden rounded-3xl border border-seller-border bg-seller-white p-5 shadow-seller-sm transition-all duration-300
        hover:-translate-y-1 hover:border-seller-gold/40 hover:shadow-seller-lg animate-seller-card-in
      "
      style={{ animationDelay: delay }}
    >
      {/* Top Gold Accent on Hover */}
      <div className="absolute top-0 left-0 h-1 w-full bg-gradient-to-r from-seller-gold-deep via-seller-gold to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />

      {/* Icon Row */}
      <div className="mb-4 flex items-start justify-between">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-seller-navy text-seller-white shadow-md transition-transform duration-300 group-hover:scale-110">
          <i className={`bi ${icon} text-xl`} />
        </span>
        <span className="flex h-6 w-6 items-center justify-center rounded-full border border-seller-border bg-seller-surface text-[10px] font-bold text-seller-muted">
          <i className="bi bi-bookmark-fill" />
        </span>
      </div>

      {/* Content */}
      <div className="mb-4">
        <h3 className="text-3xl font-extrabold text-seller-navy tracking-tight">
          {count}
        </h3>
        <p className="mt-1 text-xs font-bold tracking-widest text-seller-muted uppercase">
          {title}
        </p>
        <p className="mt-1 text-xs text-seller-text-light font-medium">
          {activeCount} active
        </p>
      </div>

      {/* Progress Bar */}
      <div className="flex items-center gap-3">
        <div className="h-2 w-full overflow-hidden rounded-full bg-seller-surface-soft">
          <div 
            className="h-full rounded-full bg-gradient-to-r from-seller-navy to-seller-gold transition-all duration-1000 ease-out"
            style={{ width: `${percentage}%` }}
          />
        </div>
        <span className="text-xs font-bold text-seller-navy min-w-[35px] text-right">
          {percentage}%
        </span>
      </div>
    </div>
  );
};

const StatsSection = ({ 
  categoriesCount = 0, 
  categoriesActive = 0, 
  subCategoriesCount = 0, 
  subCategoriesActive = 0,
  subSubCategoriesCount = 0,
  subSubCategoriesActive = 0
}) => {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6 w-full mb-8">
      
      {/* Card 1: Categories */}
      <StatCard
        title="Categories"
        count={categoriesCount}
        activeCount={categoriesActive}
        icon="bi-grid-3x3-gap-fill"
        delay="0.1s"
      />

      {/* Card 2: Sub Categories */}
      <StatCard
        title="Sub Categories"
        count={subCategoriesCount}
        activeCount={subCategoriesActive}
        icon="bi-diagram-3-fill"
        delay="0.2s"
      />

      {/* Card 3: Sub Sub Categories */}
      <StatCard
        title="Sub Sub Categories"
        count={subSubCategoriesCount}
        activeCount={subSubCategoriesActive}
        icon="bi-diagram-2-fill"
        delay="0.3s"
      />
    </div>
  );
};

// Wrap in React.memo to prevent unnecessary re-renders in complex forms.
export default memo(StatsSection);