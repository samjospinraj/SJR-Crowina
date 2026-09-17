"use strict";

import React from "react";

const CategoryFormHeader = ({ isEditMode, onBack }) => {
  // Determine mode styles based on isEditMode
  const modeBadge = isEditMode
    ? { text: "EDIT MODE", dot: "bg-blue-500", text_color: "text-blue-700" }
    : { text: "CREATE MODE", dot: "bg-emerald-500", text_color: "text-emerald-700" };

  return (
    <header className="relative overflow-hidden bg-seller-navy-deep pb-10 pt-8 sm:pb-14 sm:pt-10 animate-seller-fade-in">
      
      {/* Decorative Background Elements (Fast, CSS-only) */}
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        {/* Soft Gold Glow Top Right */}
        <div className="absolute -right-20 -top-20 h-64 w-64 rounded-full bg-seller-gold-500/10 blur-3xl sm:h-80 sm:w-80" />
        
        {/* Soft Navy Glow Bottom Left */}
        <div className="absolute -bottom-20 -left-20 h-64 w-64 rounded-full bg-seller-sapphire-500/10 blur-3xl sm:h-80 sm:w-80" />
        
        {/* Subtle Grid Pattern */}
        <div className="absolute inset-0 opacity-[0.04] [background-image:linear-gradient(to_right,#ffffff_1px,transparent_1px),linear-gradient(to_bottom,#ffffff_1px,transparent_1px)] [background-size:32px_32px]" />
      </div>

      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 relative z-10">
        
        {/* TOP ROW: Back Button & Mode Badge */}
        <div className="flex items-center justify-between gap-4 mb-8 sm:mb-10 animate-seller-fade-up">
          
          {/* Back Button */}
          <button
            type="button"
            onClick={onBack}
            aria-label="Go back"
            className="group flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-full border border-white/20 bg-white/5 text-white transition-all duration-300 hover:bg-white/10 hover:border-seller-gold active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2 focus-visible:ring-offset-seller-navy-deep"
          >
            <i className="bi bi-arrow-left text-lg sm:text-xl transition-transform duration-300 group-hover:-translate-x-0.5" />
          </button>

          {/* Mode Badge */}
          <div className="flex items-center gap-2 rounded-full bg-white px-4 py-1.5 shadow-lg shadow-black/20 animate-seller-pop-in">
            <span className={`h-2 w-2 rounded-full ${modeBadge.dot} animate-seller-status-pulse`} />
            <span className={`text-[11px] sm:text-xs font-bold tracking-wider ${modeBadge.text_color}`}>
              {modeBadge.text}
            </span>
          </div>
        </div>

        {/* TEXT CONTENT */}
        <div className="max-w-3xl animate-seller-fade-up" style={{ animationDelay: "0.1s" }}>
          
          {/* Eyebrow */}
          <div className="flex items-center gap-2 mb-3">
            <span className="h-1.5 w-1.5 rounded-full bg-seller-gold" />
            <span className="text-[11px] sm:text-xs font-bold tracking-[0.2em] text-seller-gold uppercase">
              Category Management
            </span>
          </div>

          {/* Title (Fixed for Sub-Subcategory) */}
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-white leading-tight">
            {isEditMode ? "Edit Sub-Subcategory" : "Add New Sub-Subcategory"}
          </h1>

          {/* Subtitle */}
          <p className="mt-3 max-w-2xl text-sm sm:text-base leading-relaxed text-slate-300">
            {isEditMode
              ? "Update the selected sub-subcategory details to keep your catalog accurate."
              : "Create the final level of your product category hierarchy and keep your store catalog organized."}
          </p>

          {/* BREADCRUMB PILLS */}
          <div className="mt-6 sm:mt-8 flex flex-wrap items-center gap-2 sm:gap-3 animate-seller-fade-up" style={{ animationDelay: "0.2s" }}>
            
            {/* Pill 1: Hierarchy Path */}
            <div className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 backdrop-blur-sm transition-colors hover:bg-white/10">
              <i className="bi bi-diagram-3-fill text-seller-gold text-xs" />
              <span className="text-[11px] sm:text-xs font-medium text-white/90">Category</span>
              <i className="bi bi-chevron-right text-[10px] text-white/40" />
              <span className="text-[11px] sm:text-xs font-medium text-white/90">Subcategory</span>
            </div>

            {/* Pill 2: Depth Structure */}
            <div className="flex items-center gap-1.5 rounded-xl border border-seller-gold/30 bg-seller-gold/10 px-3 py-2 backdrop-blur-sm transition-colors hover:bg-seller-gold/20">
              <i className="bi bi-layers-fill text-seller-gold text-xs" />
              <span className="text-[11px] sm:text-xs font-bold text-seller-gold">3-Level Structure</span>
            </div>

          </div>
        </div>

      </div>
    </header>
  );
};

export default CategoryFormHeader;