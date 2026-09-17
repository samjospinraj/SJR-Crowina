"use strict";

import React, { memo } from "react";

const NotFound = ({ onBack }) => {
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
      <div className="w-full max-w-lg rounded-3xl border border-seller-border bg-seller-white p-8 text-center shadow-seller-xl animate-seller-fade-up sm:p-10">
        
        {/* Animated Icon */}
        <div className="relative mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-2xl bg-seller-gold-50 text-seller-gold-deep shadow-sm animate-seller-float sm:h-24 sm:w-24">
          {/* Subtle Pulse Ring */}
          <div className="absolute inset-0 rounded-2xl border-2 border-seller-gold-200 opacity-60 animate-ping" />
          
          <i className="bi bi-folder-x text-3xl sm:text-4xl" aria-hidden="true" />
        </div>

        {/* Text Content */}
        <h2 className="text-xl font-extrabold tracking-tight text-seller-navy sm:text-2xl">
          Sub-Subcategory Not Found
        </h2>
        
        <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-seller-muted sm:text-base">
          The requested sub-subcategory does not exist in the current hierarchy. 
          It may have been moved, deleted, or you might not have permission to view it.
        </p>

        {/* Action Button */}
        <button
          type="button"
          onClick={onBack}
          className="group mt-8 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-seller-navy px-6 py-3.5 text-sm font-bold text-seller-white shadow-seller-button transition-all duration-300 hover:-translate-y-0.5 hover:bg-seller-navy-hover hover:shadow-seller-button-hover active:translate-y-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold focus-visible:ring-offset-2 sm:w-auto sm:px-8 sm:text-base"
        >
          <i className="bi bi-arrow-left text-lg transition-transform duration-300 group-hover:-translate-x-1" aria-hidden="true" />
          Back to Categories
        </button>

      </div>
    </section>
  );
};

// Wrap in React.memo to prevent unnecessary re-renders.
export default memo(NotFound);