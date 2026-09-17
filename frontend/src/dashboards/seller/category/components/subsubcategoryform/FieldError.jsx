"use strict";

import React, { memo } from "react";

const FieldError = ({ message }) => {
  // Early return to avoid rendering empty DOM nodes
  if (!message) {
    return null;
  }

  return (
    <div
      role="alert"
      className="
        mt-2 flex w-full items-start gap-2.5 rounded-xl border border-red-200/60 bg-red-50/80 px-3 py-2.5 shadow-sm
        transition-all duration-300 ease-out
        animate-seller-fade-up
        sm:px-4 sm:py-3
      "
    >
      {/* Icon Container */}
      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-600 sm:mt-0">
        <i className="bi bi-exclamation-circle-fill text-[10px] animate-pulse sm:text-xs" />
      </span>

      {/* Error Message */}
      <span className="text-[11px] font-medium leading-snug text-red-700 sm:text-xs md:text-sm">
        {message}
      </span>
    </div>
  );
};

// Wrap in React.memo to prevent unnecessary re-renders if message hasn't changed.
export default memo(FieldError);