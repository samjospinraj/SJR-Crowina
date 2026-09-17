"use strict";

import React, { memo } from "react";
import { getName } from "../../../../../utils/seller/category/subsubcategoryHelpers";

const PermissionDenied = ({
  onBack,
  item,
  locked,
  reason,
}) => {
  // Determine icon and colors based on lock state
  const isLocked = Boolean(locked);
  
  return (
    <section className="relative flex min-h-screen items-center justify-center overflow-hidden bg-seller-cream px-4 py-12 sm:px-6 lg:px-8">
      
      {/* =======================================================
          AMBIENT BACKGROUND (Fast, GPU-accelerated CSS)
      ======================================================= */}
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute -left-20 top-1/4 h-64 w-64 rounded-full bg-seller-gold-200/20 blur-3xl animate-seller-bg-one sm:h-80 sm:w-80" />
        <div className="absolute -right-20 bottom-1/4 h-64 w-64 rounded-full bg-seller-navy-soft/40 blur-3xl animate-seller-bg-two sm:h-80 sm:w-80" />
      </div>

      {/* =======================================================
          CARD
      ======================================================= */}
      <div className="relative w-full max-w-2xl overflow-hidden rounded-3xl border border-seller-border bg-seller-white shadow-seller-xl animate-seller-fade-up">
        
        {/* Top Accent Line */}
        <div className="absolute top-0 left-0 h-1.5 w-full bg-gradient-to-r from-seller-gold-deep via-seller-gold to-transparent" />

        <div className="p-8 text-center sm:p-10">
          
          {/* Animated Icon */}
          <div className={`relative mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-2xl shadow-sm animate-seller-float sm:h-24 sm:w-24 ${isLocked ? "bg-red-50 text-red-500" : "bg-amber-50 text-amber-500"}`}>
            {/* Subtle Pulse Ring */}
            <div className={`absolute inset-0 rounded-2xl border-2 opacity-60 animate-ping ${isLocked ? "border-red-200" : "border-amber-200"}`} />
            
            <i className={`bi ${isLocked ? "bi-shield-lock-fill" : "bi-person-x-fill"} text-3xl sm:text-4xl`} aria-hidden="true" />
          </div>

          {/* Title & Reason */}
          <h2 className="text-xl font-extrabold tracking-tight text-seller-navy sm:text-2xl">
            {isLocked ? "Sub-Subcategory Locked" : "Permission Denied"}
          </h2>
          
          <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-seller-muted sm:text-base">
            {reason || (isLocked
              ? "This sub-subcategory is currently used by one or more products. To protect product data and keep the hierarchy consistent, only an administrator can modify it."
              : "Only the seller who originally created this sub-subcategory can modify it while it remains unused.")}
          </p>

          {/* =======================================================
              ITEM DETAILS PANEL
          ======================================================= */}
          {item && (
            <div className="mx-auto mt-8 max-w-md rounded-2xl border border-seller-border bg-seller-surface-soft p-5 text-left shadow-sm animate-seller-fade-up" style={{ animationDelay: "0.1s" }}>
              
              <div className="mb-4 flex items-center gap-2 border-b border-seller-border-light pb-3">
                <i className="bi bi-info-circle-fill text-seller-gold-deep" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-seller-navy">
                  Sub-Subcategory Details
                </h3>
              </div>

              <div className="grid gap-3 text-sm">
                
                {/* Name */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between">
                  <span className="text-xs font-semibold text-seller-muted uppercase">Name</span>
                  <span className="font-bold text-seller-navy truncate max-w-[200px] sm:max-w-none">{getName(item)}</span>
                </div>

                {/* Category */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between">
                  <span className="text-xs font-semibold text-seller-muted uppercase">Parent Category</span>
                  <span className="font-medium text-seller-text">
                    {item.category?.name || item.category?.categoryName || "—"}
                  </span>
                </div>

                {/* Subcategory */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between">
                  <span className="text-xs font-semibold text-seller-muted uppercase">Parent Subcategory</span>
                  <span className="font-medium text-seller-text">
                    {item.subcategory?.name || item.subcategory?.subcategoryName || "—"}
                  </span>
                </div>

                {/* Status */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between pt-1 border-t border-seller-border-light mt-1">
                  <span className="text-xs font-semibold text-seller-muted uppercase">Status</span>
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider ${isLocked ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"}`}>
                    <span className={`h-1.5 w-1.5 rounded-full ${isLocked ? "bg-red-500 animate-pulse" : "bg-amber-500"}`} />
                    {isLocked ? "Locked" : "Creator Only"}
                  </span>
                </div>

              </div>
            </div>
          )}

          {/* =======================================================
              ACTION BUTTON
          ======================================================= */}
          <button
            type="button"
            onClick={onBack}
            className="group mt-8 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-seller-navy px-6 py-3.5 text-sm font-bold text-seller-white shadow-seller-button transition-all duration-300 hover:-translate-y-0.5 hover:bg-seller-navy-hover hover:shadow-seller-button-hover active:translate-y-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2 sm:w-auto sm:px-8 sm:text-base"
          >
            <i className="bi bi-arrow-left text-lg transition-transform duration-300 group-hover:-translate-x-1" aria-hidden="true" />
            Back to Categories
          </button>

        </div>
      </div>
    </section>
  );
};

// Wrap in React.memo to prevent unnecessary re-renders.
export default memo(PermissionDenied);