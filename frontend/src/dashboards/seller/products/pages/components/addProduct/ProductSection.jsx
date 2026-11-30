/* =========================================================
   SJR CROWNIA · PRODUCT SECTION SHELL v4
   ---------------------------------------------------------
   Collapsible card with state tinting, animated entrance,
   progress strip, and mobile-first responsive layout.
========================================================= */

import { memo, useCallback, useEffect } from "react";

const MOTION_CSS = `
@keyframes ps-in{from{opacity:0;transform:translate3d(0,12px,0)}to{opacity:1;transform:translate3d(0,0,0)}}
@keyframes ps-pop{0%{opacity:0;transform:scale(.6) rotate(-8deg)}70%{transform:scale(1.12)}100%{opacity:1;transform:scale(1)}}
@keyframes ps-check{0%{opacity:0;transform:scale(.4) rotate(-14deg)}70%{transform:scale(1.18) rotate(4deg)}100%{opacity:1;transform:scale(1) rotate(0)}}
@keyframes ps-error{0%,100%{box-shadow:0 0 0 0 rgba(244,63,94,0)}50%{box-shadow:0 0 0 5px rgba(244,63,94,.1)}}
@keyframes ps-sheen{0%{transform:translateX(-130%)}100%{transform:translateX(220%)}}
@keyframes ps-open{from{opacity:.55;transform:scale(.985)}to{opacity:1;transform:scale(1)}}
@keyframes ps-line{0%{transform:translateX(-100%)}100%{transform:translateX(100%)}}
@media (prefers-reduced-motion:reduce){
  *,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}
}
`;

const STYLE_ID = "sjr-product-section-v4";
let injected = false;

function useMotionStyles() {
  useEffect(() => {
    if (injected || typeof document === "undefined") return;
    if (document.getElementById(STYLE_ID)) { injected = true; return; }
    const s = document.createElement("style");
    s.id = STYLE_ID;
    s.textContent = MOTION_CSS;
    document.head.appendChild(s);
    injected = true;
  }, []);
}

function safeErrorCount(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
}

const BASE =
  "group relative w-full min-w-0 overflow-hidden rounded-2xl border bg-white transition-[border-color,box-shadow,transform] duration-300 ease-out ps-in motion-reduce:animate-none";

const STATE_CARD = {
  error: "border-rose-200 shadow-[0_12px_32px_-24px_rgba(244,63,94,.55)]",
  open: "border-indigo-300 shadow-[0_16px_38px_-26px_rgba(79,70,229,.75)] ring-1 ring-indigo-100",
  done: "border-emerald-200 shadow-[0_10px_28px_-24px_rgba(16,185,129,.55)]",
  idle: "border-slate-200 shadow-[0_1px_2px_rgba(15,23,42,.03)] hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-[0_16px_34px_-25px_rgba(15,23,42,.5)]",
};

const STATE_BADGE = {
  error: "bg-gradient-to-br from-rose-500 to-rose-700 text-white shadow-[0_8px_18px_-10px_rgba(244,63,94,.95)]",
  open: "bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-[0_8px_18px_-10px_rgba(79,70,229,.9)]",
  done: "bg-gradient-to-br from-emerald-500 to-emerald-700 text-white shadow-[0_8px_18px_-10px_rgba(16,185,129,.9)]",
  idle: "bg-gradient-to-br from-slate-700 to-slate-900 text-slate-200 shadow-[0_8px_18px_-12px_rgba(15,23,42,.75)]",
};

const STATE_ACCENT = {
  error: "from-transparent via-rose-400 to-transparent",
  open: "from-transparent via-indigo-400 to-transparent",
  done: "from-transparent via-emerald-400 to-transparent",
  idle: "from-transparent via-slate-200 to-transparent",
};

function StatusDot({ status }) {
  const cls = {
    error: "bg-rose-500 shadow-[0_0_0_3px_rgba(244,63,94,.1)]",
    open: "bg-indigo-500 shadow-[0_0_0_3px_rgba(79,70,229,.1)]",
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
      <span className="inline-flex min-h-7 shrink-0 items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[0.6rem] font-extrabold uppercase tracking-[0.08em] text-indigo-700">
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
          ? "rotate-180 border-indigo-300 bg-indigo-50 text-indigo-700 shadow-[0_5px_14px_-10px_rgba(79,70,229,.8)]"
          : "rotate-0 border-slate-200 text-slate-500 group-hover:border-indigo-300 group-hover:text-indigo-600"
      }`}
    >
      <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 7.5 10 12.5 15 7.5" />
      </svg>
    </span>
  );
}

function SectionBadge({ index, done, errorCount, status }) {
  const content =
    errorCount > 0 ? (
      <span className="ps-pop">!</span>
    ) : done ? (
      <span className="ps-check">
        <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m5 10.5 3.1 3.1L15.5 6.8" />
        </svg>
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

function ProductSection({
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
  useMotionStyles();

  const safeErrors = safeErrorCount(errorCount);
  const status = safeErrors > 0 ? "error" : open ? "open" : done ? "done" : "idle";

  const safeIndex = index !== undefined && index !== null ? String(index) : "section";
  const panelId = `product-section-panel-${safeIndex}`;
  const buttonId = `product-section-button-${safeIndex}`;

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
        <span aria-hidden="true" className="pointer-events-none absolute inset-x-8 top-0 h-px overflow-hidden bg-indigo-200/70">
          <span className="block h-full w-1/3 bg-gradient-to-r from-transparent via-indigo-500 to-transparent animate-[ps-line_2.8s_ease-in-out_infinite] motion-reduce:animate-none" />
        </span>
      )}

      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/45 to-transparent opacity-0 transition-opacity duration-300 group-hover:animate-[ps-sheen_1.05s_ease-out] group-hover:opacity-100 motion-reduce:animate-none"
      />

      <button
        id={buttonId}
        type="button"
        onClick={onToggle}
        aria-expanded={Boolean(open)}
        aria-controls={panelId}
        className="relative z-10 flex min-h-[68px] w-full min-w-0 items-center gap-3 px-3 py-3 text-left transition-[background-color] duration-200 hover:bg-indigo-50/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-400 active:bg-indigo-50/50 sm:min-h-[76px] sm:gap-3.5 sm:px-4 sm:py-3.5 lg:min-h-[82px] lg:gap-4 lg:px-5 lg:py-4"
      >
        <SectionBadge index={index} done={done} errorCount={safeErrors} status={status} />

        <span className="min-w-0 flex-1">
          <span className="mb-0.5 flex min-w-0 items-center gap-2">
            <span
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                status === "error"
                  ? "bg-rose-500"
                  : status === "open"
                  ? "bg-indigo-500"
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
                  ? "text-indigo-600"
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
                <span aria-hidden="true" className="shrink-0 text-slate-500 transition-colors duration-200 group-hover:text-indigo-600">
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
                ? "border-indigo-100"
                : "border-slate-100"
            }`}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-0 h-px w-16 bg-gradient-to-r from-indigo-400 to-transparent sm:left-4 lg:left-5"
            />
            <div className={`min-w-0 ${open ? "animate-[ps-open_.28s_ease-out_both] motion-reduce:animate-none" : ""}`}>
              {children}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default memo(ProductSection);