"use strict";

/* =========================================================
   SJR CROWNIA ADMIN
   PRODUCT PROGRESS RAIL v1
   ---------------------------------------------------------
   Sticky top rail with segmented section progress.
========================================================= */

import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { AdminIcon, cx, clamp, useAdminStyles } from "./AdminTheme";

export const DEFAULT_SECTIONS = Object.freeze([
  { id: "basic", label: "Basic info", short: "Basic", icon: "📝", required: true },
  { id: "media", label: "Media", short: "Media", icon: "🖼️", required: false },
  { id: "pricing", label: "Pricing", short: "Pricing", icon: "₹", required: true },
  { id: "inventory", label: "Inventory", short: "Stock", icon: "▦", required: true },
  { id: "variants", label: "Variants", short: "Variants", icon: "🎨", required: false },
  { id: "specifications", label: "Specifications", short: "Specs", icon: "📋", required: false },
  { id: "details", label: "Details", short: "Details", icon: "📚", required: false },
  { id: "shipping", label: "Shipping", short: "Shipping", icon: "🚚", required: false },
  { id: "returns", label: "Returns", short: "Returns", icon: "↩️", required: false },
  { id: "warranty", label: "Warranty", short: "Warranty", icon: "🛡️", required: false },
  { id: "compliance", label: "Compliance", short: "Comply", icon: "✅", required: false },
  { id: "coupon", label: "Coupon", short: "Coupon", icon: "🎟️", required: false },
  { id: "offer", label: "Offer", short: "Offer", icon: "🏷️", required: false },
  { id: "reward", label: "Rewards", short: "Reward", icon: "🪙", required: false },
]);

const SEGMENT_THRESHOLD = 10;

const formatRelative = (ts) => {
  if (!ts) return "";
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 5) return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return `${d}d ago`;
};

const getStatus = (entry) => {
  if (!entry) return "empty";
  if (entry.state) return entry.state;
  const issues = entry.issues ?? 0;
  if (issues > 0) return "invalid";
  const filled = entry.filled ?? 0;
  const total = entry.total ?? 0;
  if (total > 0 && filled >= total) return "complete";
  if (filled > 0) return "partial";
  return "empty";
};

const TONES = {
  empty: { bar: "bg-slate-200 hover:bg-slate-300", dot: "bg-slate-300", text: "text-slate-400", chip: "border-slate-200 bg-slate-50 text-slate-500" },
  partial: { bar: "bg-amber-400 hover:bg-amber-500", dot: "bg-amber-500", text: "text-amber-700", chip: "border-amber-200 bg-amber-50 text-amber-700" },
  complete: { bar: "bg-emerald-500 hover:bg-emerald-600", dot: "bg-emerald-500", text: "text-emerald-700", chip: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  invalid: { bar: "bg-rose-500 hover:bg-rose-600", dot: "bg-rose-500", text: "text-rose-700", chip: "border-rose-200 bg-rose-50 text-rose-700" },
};

const SaveChip = memo(function SaveChip({ status, lastSavedAt }) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (status !== "saved") return undefined;
    const t = setInterval(() => tick((n) => n + 1), 30000);
    return () => clearInterval(t);
  }, [status]);

  const map = {
    idle: { label: "All changes saved", tone: "border-slate-200 bg-slate-50 text-slate-500", dot: "bg-slate-400" },
    saving: { label: "Saving…", tone: "border-indigo-200 bg-indigo-50 text-indigo-700", dot: "bg-indigo-500 animate-pulse" },
    saved: { label: lastSavedAt ? `Saved ${formatRelative(lastSavedAt)}` : "Saved", tone: "border-emerald-200 bg-emerald-50 text-emerald-700", dot: "bg-emerald-500" },
    unsaved: { label: "Unsaved", tone: "border-amber-200 bg-amber-50 text-amber-700", dot: "bg-amber-500 animate-pulse" },
    error: { label: "Save failed", tone: "border-rose-200 bg-rose-50 text-rose-700", dot: "bg-rose-500" },
  };

  const cfg = map[status] || map.idle;

  return (
    <span role="status" aria-live="polite" className={cx("admin-pop inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[0.62rem] font-black tracking-tight", cfg.tone)}>
      <span className={cx("h-1.5 w-1.5 rounded-full", cfg.dot)} />
      <span className="truncate">{cfg.label}</span>
    </span>
  );
});

const Segment = memo(function Segment({ section, entry, active, index, onJump, showLabel }) {
  const status = getStatus(entry);
  const tone = TONES[status];
  const issues = entry?.issues ?? 0;
  const filled = entry?.filled ?? 0;
  const total = entry?.total ?? 0;

  const counter =
    issues > 0 ? `${issues} issue${issues === 1 ? "" : "s"}` : total > 0 ? `${filled}/${total}` : tone.text;

  return (
    <button
      type="button"
      onClick={() => onJump?.(section.id)}
      aria-label={`${section.label}: ${counter}`}
      aria-current={active ? "step" : undefined}
      style={{ animationDelay: `${Math.min(index, 14) * 20}ms` }}
      className="admin-fade-up group/seg relative flex min-w-0 flex-1 flex-col items-stretch pt-3 outline-none focus-visible:ring-2 focus-visible:ring-amber-400/50"
    >
      <span
        aria-hidden="true"
        className={cx(
          "pointer-events-none absolute left-1/2 top-0 -translate-x-1/2 transition-all duration-300",
          active ? "opacity-100" : "opacity-0 group-hover/seg:opacity-60"
        )}
      >
        <span className={cx("block h-1.5 w-1.5 rounded-full", tone.dot, active && "motion-safe:animate-pulse")} />
      </span>

      <span
        className={cx(
          "relative block w-full overflow-hidden rounded-full transition-all duration-300 ease-out",
          tone.bar,
          active ? "h-2" : "h-1.5 group-hover/seg:h-2"
        )}
      />

      {showLabel && (
        <span
          className={cx(
            "mt-1.5 hidden truncate text-center text-[0.58rem] font-black uppercase tracking-wider transition-colors md:block",
            active ? tone.text : "text-slate-400 group-hover/seg:text-slate-600"
          )}
        >
          {section.short || section.label}
        </span>
      )}

      <span
        role="tooltip"
        className="pointer-events-none absolute left-1/2 top-full z-30 mt-2 hidden -translate-x-1/2 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-xl shadow-slate-900/10 md:group-hover/seg:block"
      >
        <span className="flex items-center gap-2">
          <span className={cx("grid h-6 w-6 place-items-center rounded-lg text-[0.65rem] font-black", tone.chip)}>
            {section.icon || "•"}
          </span>
          <span className="flex min-w-0 flex-col items-start">
            <span className="text-[0.7rem] font-black text-slate-900">
              {section.label}
              {section.required && <span className="ml-1 text-rose-500">*</span>}
            </span>
            <span className={cx("text-[0.6rem] font-bold", tone.text)}>{counter}</span>
          </span>
        </span>
        <span aria-hidden="true" className="absolute -top-1 left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 border-l border-t border-slate-200 bg-white" />
      </span>
    </button>
  );
});

const ContinuousBar = memo(function ContinuousBar({ percent, tone = "amber" }) {
  const strokeColor =
    {
      amber: "from-amber-400 via-amber-500 to-amber-600",
      emerald: "from-emerald-400 to-emerald-600",
      rose: "from-rose-400 to-rose-600",
      navy: "from-slate-600 via-slate-700 to-slate-800",
    }[tone] || "from-amber-400 via-amber-500 to-amber-600";

  return (
    <div className="relative h-2 w-full overflow-hidden rounded-full bg-slate-100">
      <div
        className={cx("h-full rounded-full bg-gradient-to-r transition-[width] duration-700 ease-out", strokeColor)}
        style={{ width: `${clamp(percent)}%` }}
      />
      <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-12 bg-gradient-to-l from-white/60 to-transparent" />
    </div>
  );
});

export default function AdminProductProgress({
  sections = DEFAULT_SECTIONS,
  state = {},
  activeSection,
  onJump,
  saveStatus = "idle",
  lastSavedAt,
  title = "Product setup",
  subtitle,
  sticky = true,
  showLabels = true,
  forceContinuous = false,
  className = "",
}) {
  useAdminStyles();

  const normalized = useMemo(() => {
    const out = {};
    for (const s of sections) {
      const raw = state?.[s.id];
      out[s.id] = {
        state: getStatus(raw),
        filled: raw?.filled ?? 0,
        total: raw?.total ?? 0,
        issues: raw?.issues ?? 0,
      };
    }
    return out;
  }, [sections, state]);

  const stats = useMemo(() => {
    let requiredTotal = 0, requiredDone = 0, optionalTotal = 0, optionalDone = 0, issues = 0, invalid = 0;
    for (const s of sections) {
      const entry = normalized[s.id];
      const done = entry.state === "complete";
      if (s.required) { requiredTotal += 1; if (done) requiredDone += 1; }
      else { optionalTotal += 1; if (done) optionalDone += 1; }
      if (entry.issues > 0) issues += entry.issues;
      if (entry.state === "invalid") invalid += 1;
    }
    const totalWeighted = requiredTotal * 2 + optionalTotal;
    const doneWeighted = requiredDone * 2 + optionalDone;
    const percent = totalWeighted === 0 ? 0 : clamp(Math.round((doneWeighted / totalWeighted) * 100));
    const totalSections = sections.length;
    const completeSections = sections.filter((s) => normalized[s.id]?.state === "complete").length;
    return { percent, requiredDone, requiredTotal, optionalDone, optionalTotal, issues, invalid, totalSections, completeSections, ready: requiredDone === requiredTotal && issues === 0 };
  }, [sections, normalized]);

  const useSegments = !forceContinuous && sections.length <= SEGMENT_THRESHOLD;

  const handleJump = useCallback(
    (id) => {
      onJump?.(id);
      const el = document.getElementById(id);
      if (el?.scrollIntoView) el.scrollIntoView({ behavior: "smooth", block: "start" });
    },
    [onJump]
  );

  return (
    <section
      aria-label="Product form progress"
      className={cx("admin-fade-up relative", sticky && "sticky top-0 z-40", className)}
    >
      <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white/90 shadow-[0_8px_30px_-24px_rgba(7,21,47,.5)] backdrop-blur-xl">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-amber-300 via-amber-500 to-amber-300 bg-[length:200%_100%] motion-safe:animate-[admin-ribbon_7s_ease-in-out_infinite]"
        />

        <div className="flex flex-wrap items-center gap-3 px-4 pt-4 sm:px-5 sm:pt-4">
          <span
            aria-hidden="true"
            className={cx(
              "grid h-9 w-9 shrink-0 place-items-center rounded-xl text-[0.8rem] ring-1 ring-inset transition",
              stats.ready
                ? "bg-emerald-100 text-emerald-700 ring-emerald-200"
                : "bg-amber-50 text-amber-600 ring-amber-200"
            )}
          >
            {stats.ready ? <AdminIcon name="rocket" className="h-4 w-4" /> : <AdminIcon name="spark" className="h-4 w-4" />}
          </span>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <p className="truncate text-[0.82rem] font-black tracking-tight text-slate-900">{title}</p>
              <span className="text-[0.6rem] font-black uppercase tracking-wide text-slate-400">
                Step {stats.completeSections}/{stats.totalSections}
              </span>
            </div>
            <p className="mt-0.5 truncate text-[0.68rem] font-medium text-slate-500">
              {subtitle ?? (stats.ready ? "All required fields are complete" : `${stats.requiredTotal - stats.requiredDone} required section${stats.requiredTotal - stats.requiredDone === 1 ? "" : "s"} left`)}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className={cx(
                "hidden items-baseline gap-1 rounded-full border px-2.5 py-1 sm:inline-flex",
                stats.ready ? "border-emerald-200 bg-emerald-50" : "border-amber-200 bg-amber-50"
              )}
            >
              <span className={cx("text-[0.85rem] font-black tabular-nums leading-none", stats.ready ? "text-emerald-700" : "text-amber-700")}>
                {stats.percent}
              </span>
              <span className={cx("text-[0.6rem] font-black", stats.ready ? "text-emerald-600" : "text-amber-600/70")}>%</span>
            </span>

            <SaveChip status={saveStatus} lastSavedAt={lastSavedAt} />
          </div>
        </div>

        <div className="px-4 pb-3 pt-3 sm:px-5 sm:pb-4 sm:pt-3">
          {useSegments ? (
            <div className="flex items-stretch gap-1 sm:gap-1.5">
              {sections.map((section, i) => (
                <Segment
                  key={section.id}
                  section={section}
                  entry={normalized[section.id]}
                  active={activeSection === section.id}
                  index={i}
                  onJump={handleJump}
                  showLabel={showLabels}
                />
              ))}
            </div>
          ) : (
            <ContinuousBar percent={stats.percent} tone={stats.ready ? "emerald" : stats.invalid > 0 ? "rose" : "amber"} />
          )}

          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 sm:mt-2.5">
            <span className="inline-flex items-center gap-1.5 text-[0.66rem] font-black tabular-nums text-slate-700">
              <span className="text-amber-600">{stats.percent}%</span>
              <span className="text-slate-400">complete</span>
            </span>

            <span aria-hidden="true" className="hidden h-3 w-px bg-slate-200 sm:block" />

            <span className="inline-flex items-center gap-1 text-[0.66rem] font-semibold text-slate-500">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              {stats.completeSections} done
            </span>

            {stats.issues > 0 && (
              <>
                <span aria-hidden="true" className="hidden h-3 w-px bg-slate-200 sm:block" />
                <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[0.62rem] font-black text-rose-700">
                  <AdminIcon name="alert" className="h-3 w-3" />
                  {stats.issues} issue{stats.issues === 1 ? "" : "s"}
                </span>
              </>
            )}

            {stats.ready && (
              <>
                <span aria-hidden="true" className="hidden h-3 w-px bg-slate-200 sm:block" />
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[0.62rem] font-black text-emerald-700">
                  <AdminIcon name="check" className="h-3 w-3" />
                  Ready to submit
                </span>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

export { DEFAULT_SECTIONS as SECTIONS };