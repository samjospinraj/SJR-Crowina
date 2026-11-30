"use strict";

/* =========================================================
   SJR CROWNIA ADMIN
   PRODUCT SECTION SHELL v1
   ---------------------------------------------------------
   Collapsible card with state tinting, animated entrance,
   and mobile-first responsive layout.
========================================================= */

import { memo, useEffect } from "react";
import { AdminIcon, cx, useAdminStyles } from "./AdminTheme";

function safeErrorCount(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
}

const BASE =
  "group relative w-full min-w-0 overflow-hidden rounded-2xl border bg-white transition-[border-color,box-shadow,transform] duration-300 ease-out admin-fade-up";

const STATE_CARD = {
  error: "border-rose-200 shadow-[0_12px_32px_-24px_rgba(244,63,94,.55)]",
  open: "border-amber-300 shadow-[0_16px_38px_-26px_rgba(212,175,55,.75)] ring-1 ring-amber-100",
  done: "border-emerald-200 shadow-[0_10px_28px_-24px_rgba(16,185,129,.55)]",
  idle: "border-slate-200 shadow-[0_1px_2px_rgba(7,21,47,.03)] hover:-translate-y-0.5 hover:border-amber-200 hover:shadow-[0_16px_34px_-25px_rgba(7,21,47,.5)]",
};

const STATE_BADGE = {
  error: "bg-gradient-to-br from-rose-500 to-rose-700 text-white shadow-[0_8px_18px_-10px_rgba(244,63,94,.95)]",
  open: "bg-gradient-to-br from-amber-400 to-amber-600 text-white shadow-[0_8px_18px_-10px_rgba(212,175,55,.9)]",
  done: "bg-gradient-to-br from-emerald-500 to-emerald-700 text-white shadow-[0_8px_18px_-10px_rgba(16,185,129,.9)]",
  idle: "bg-gradient-to-br from-slate-700 to-slate-900 text-slate-200 shadow-[0_8px_18px_-12px_rgba(7,21,47,.75)]",
};

const STATE_ACCENT = {
  error: "from-transparent via-rose-400 to-transparent",
  open: "from-transparent via-amber-400 to-transparent",
  done: "from-transparent via-emerald-400 to-transparent",
  idle: "from-transparent via-slate-200 to-transparent",
};

function StatusDot({ status }) {
  const cls = {
    error: "bg-rose-500 shadow-[0_0_0_3px_rgba(244,63,94,.1)]",
    open: "bg-amber-500 shadow-[0_0_0_3px_rgba(212,175,55,.1)]",
    done: "bg-emerald-500 shadow-[0_0_0_3px_rgba(16,185,129,.1)]",
    idle: "bg-slate-300",
  }[status];

  return <span aria-hidden="true" className={`h-1.5 w-1.5 shrink-0 rounded-full ${cls}`} />;
}

function StatusPill({ status, errorCount, done }) {
  if (errorCount > 0) {
    return (
      <span className="inline-flex min-h-7 shrink-0 items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-[0.6rem] font-extrabold uppercase tracking-[0.08em] text-rose-700">
        <StatusDot status="error" />
        <span>{errorCount} {errorCount === 1 ? "Error" : "Errors"}</span>
      </span>
    );
  }
  if (done) {
    return (
      <span className="inline-flex min-h-7 shrink-0 items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[0.6rem] font-extrabold uppercase tracking-[0.08em] text-emerald-700">
        <StatusDot status="done" />
        <span>Ready</span>
      </span>
    );
  }
  if (status === "open") {
    return (
      <span className="inline-flex min-h-7 shrink-0 items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[0.6rem] font-extrabold uppercase tracking-[0.08em] text-amber-700">
        <StatusDot status="open" />
        <span>Editing</span>
      </span>
    );
  }
  return null;
}

function ChevronIcon({ open }) {
  return (
    <span
      aria-hidden="true"
      className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl border bg-white transition-[transform,border-color,background-color,color,box-shadow] duration-300 ease-[cubic-bezier(.2,.9,.2,1)] sm:h-10 sm:w-10 ${
        open
          ? "rotate-180 border-amber-300 bg-amber-50 text-amber-700 shadow-[0_5px_14px_-10px_rgba(212,175,55,.8)]"
          : "rotate-0 border-slate-200 text-slate-500 group-hover:border-amber-300 group-hover:text-amber-600"
      }`}
    >
      <AdminIcon name="chevron" className="h-4 w-4" />
    </span>
  );
}

function SectionBadge({ index, done, errorCount, status }) {
  const content =
    errorCount > 0 ? (
      <span className="admin-pop">!</span>
    ) : done ? (
      <span className="admin-check">
        <AdminIcon name="check" className="h-5 w-5" />
      </span>
    ) : (
      <span>{index}</span>
    );

  return (
    <span
      aria-hidden="true"
      className={`relative grid h-10 w-10 shrink-0 place-items-center rounded-[0.9rem] text-[0.78rem] font-black transition-transform duration-300 group-hover:scale-[1.03] sm:h-11 sm:w-11 sm:rounded-xl sm:text-sm lg:h-12 lg:w-12 ${STATE_BADGE[status]}`}
    >
      <span aria-hidden="true" className="pointer-events-none absolute inset-[1px] rounded-[0.82rem] border border-white/15 sm:rounded-[0.68rem]" />
      <span className="relative z-10">{content}</span>
    </span>
  );
}

function AdminProductSection({
  index,
  icon,
  title,
  subtitle,
  open,
  onToggle,
  errorCount = 0,
  done = false,
  children,
}) {
  useAdminStyles();

  const safeErrors = safeErrorCount(errorCount);
  const status = safeErrors > 0 ? "error" : open ? "open" : done ? "done" : "idle";

  const safeIndex = index !== undefined && index !== null ? String(index) : "section";
  const panelId = `admin-product-section-panel-${safeIndex}`;
  const buttonId = `admin-product-section-button-${safeIndex}`;

  const cardCls = `${BASE} ${STATE_CARD[status]}`;
  const accentCls = STATE_ACCENT[status];

  const label =
    status === "error"
      ? "Needs attention"
      : status === "open"
      ? "Currently editing"
      : status === "done"
      ? "Section complete"
      : "Product section";

  return (
    <section className={cardCls} aria-labelledby={buttonId}>
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r ${accentCls} opacity-90`}
      />

      {open && (
        <span aria-hidden="true" className="pointer-events-none absolute inset-x-8 top-0 h-px overflow-hidden bg-amber-200/70">
          <span className="block h-full w-1/3 bg-gradient-to-r from-transparent via-amber-500 to-transparent animate-[admin-shimmer_2.8s_ease-in-out_infinite]" />
        </span>
      )}

      <button
        id={buttonId}
        type="button"
        onClick={onToggle}
        aria-expanded={Boolean(open)}
        aria-controls={panelId}
        className="relative z-10 flex min-h-[68px] w-full min-w-0 items-center gap-3 px-3 py-3 text-left transition-[background-color] duration-200 hover:bg-amber-50/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-400 active:bg-amber-50/50 sm:min-h-[76px] sm:gap-3.5 sm:px-4 sm:py-3.5 lg:min-h-[82px] lg:gap-4 lg:px-5 lg:py-4"
      >
        <SectionBadge index={index} done={done} errorCount={safeErrors} status={status} />

        <span className="min-w-0 flex-1">
          <span className="mb-0.5 flex min-w-0 items-center gap-2">
            <span
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                status === "error"
                  ? "bg-rose-500"
                  : status === "open"
                  ? "bg-amber-500"
                  : status === "done"
                  ? "bg-emerald-500"
                  : "bg-slate-300"
              }`}
              aria-hidden="true"
            />
            <span
              className={`truncate text-[0.58rem] font-black uppercase tracking-[0.12em] ${
                status === "error"
                  ? "text-rose-600"
                  : status === "open"
                  ? "text-amber-600"
                  : status === "done"
                  ? "text-emerald-600"
                  : "text-slate-400"
              }`}
            >
              {label}
            </span>
          </span>

          <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5">
            <span className="flex min-w-0 max-w-full items-center gap-1.5 text-[0.9rem] font-extrabold tracking-tight text-slate-800 sm:text-[1rem] lg:text-[1.04rem]">
              {icon && (
                <span aria-hidden="true" className="shrink-0 text-slate-500 transition-colors duration-200 group-hover:text-amber-600">
                  {icon}
                </span>
              )}
              <span className="truncate">{title || `Section ${index ?? ""}`}</span>
            </span>

            <span className="hidden sm:inline-flex">
              <StatusPill status={status} errorCount={safeErrors} done={done} />
            </span>
          </span>

          {subtitle && (
            <span className="mt-1 block max-w-[68ch] truncate text-[0.68rem] font-medium leading-5 text-slate-500 sm:text-[0.73rem] lg:text-[0.75rem]">
              {subtitle}
            </span>
          )}
        </span>

        <span className="sm:hidden">
          <StatusPill status={status} errorCount={safeErrors} done={done} />
        </span>

        <ChevronIcon open={Boolean(open)} />
      </button>

      <div
        id={panelId}
        role="region"
        aria-labelledby={buttonId}
        className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(.2,.8,.2,1)] ${
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        }`}
      >
        <div className="min-h-0 overflow-hidden">
          <div
            className={`relative border-t px-3 pb-4 pt-4 sm:px-4 sm:pb-5 sm:pt-5 lg:px-5 lg:pb-6 lg:pt-5 ${
              status === "error"
                ? "border-rose-100"
                : status === "open"
                ? "border-amber-100"
                : "border-slate-100"
            }`}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-0 h-px w-16 bg-gradient-to-r from-amber-400 to-transparent sm:left-4 lg:left-5"
            />
            <div className={`min-w-0 ${open ? "admin-fade-up" : ""}`}>
              {children}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default memo(AdminProductSection);