"use strict";

import React, { memo } from "react";

const StatusField = ({ active, label }) => {
  const isActive = Boolean(active);
  
  const iconClasses = isActive ? "bg-seller-gold-100 text-seller-gold-deep" : "bg-seller-navy/10 text-seller-navy/60";
  const badgeClasses = isActive ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-slate-50 text-slate-600 border-slate-200";
  const dotClasses = isActive ? "bg-emerald-500 animate-pulse" : "bg-slate-400";

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-seller-border bg-seller-cream/60 p-5 transition-all duration-300 hover:shadow-seller-sm sm:flex-row sm:items-center sm:justify-between animate-seller-fade-up">
      <div className="flex items-start gap-4">
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors duration-300 animate-seller-float ${iconClasses}`}>
          <i className={`bi ${isActive ? "bi-check-circle-fill" : "bi-pause-circle-fill"} text-lg`} />
        </div>
        <div>
          <strong className="block text-sm font-bold text-seller-navy">{label}</strong>
          <p className="mt-1 text-sm leading-6 text-seller-muted">
            {isActive ? "This item is active and available for products." : "This item is currently hidden from product selection."}
          </p>
        </div>
      </div>
      <div className={`inline-flex shrink-0 items-center gap-2 self-start rounded-full border px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider transition-colors duration-300 sm:self-center ${badgeClasses}`}>
        <span className={`h-2 w-2 rounded-full ${dotClasses}`} />
        {isActive ? "Active" : "Inactive"}
      </div>
    </section>
  );
};

export default memo(StatusField);