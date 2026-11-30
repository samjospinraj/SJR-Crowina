"use strict";

/* =========================================================
   SJR CROWNIA ADMIN
   PRODUCT ACTIONS v1
   ---------------------------------------------------------
   Admin action bar for product form.
========================================================= */

import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { AdminIcon, AdminSpinner, cx, clamp, formatRelative, useAdminStyles } from "./AdminTheme";

const ProgressPill = memo(function ProgressPill({
  percent = 0,
  issues = 0,
  requiredLeft = 0,
  onClick,
}) {
  const complete = percent === 100 && issues === 0 && requiredLeft === 0;
  const hasIssues = issues > 0;
  const hasMissing = requiredLeft > 0;

  const tone = complete
    ? { stroke: "stroke-emerald-500", ring: "border-emerald-200 bg-emerald-50", text: "text-emerald-800", sub: "text-emerald-600" }
    : hasIssues
    ? { stroke: "stroke-rose-500", ring: "border-rose-200 bg-rose-50", text: "text-rose-800", sub: "text-rose-600" }
    : hasMissing
    ? { stroke: "stroke-amber-500", ring: "border-amber-200 bg-amber-50", text: "text-amber-800", sub: "text-amber-600" }
    : { stroke: "stroke-slate-500", ring: "border-slate-200 bg-white", text: "text-slate-800", sub: "text-slate-500" };

  const r = 11;
  const c = 2 * Math.PI * r;

  const label = complete    ? "Ready to submit"
    : hasIssues
    ? `${issues} issue${issues === 1 ? "" : "s"}`
    : hasMissing
    ? `${requiredLeft} required left`
    : "In progress";

  const sublabel = complete
    ? "All checks passed"
    : hasIssues
    ? "Review highlighted fields"
    : hasMissing
    ? "Fill required fields"
    : `${percent}% complete`;

  const Wrapper = onClick ? "button" : "div";

  return (
    <Wrapper
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={cx(
        "flex items-center gap-2.5 rounded-full border px-3 py-1.5 transition-all duration-200",
        tone.ring,
        onClick && "hover:-translate-y-0.5 hover:shadow-[0_10px_22px_-18px_rgba(7,21,47,.6)] active:scale-[0.98]"
      )}
      aria-label={`${label}. ${sublabel}`}
    >
      <div className="relative h-7 w-7 shrink-0">
        <svg viewBox="0 0 28 28" className="-rotate-90">
          <circle cx="14" cy="14" r={r} strokeWidth="3" className="fill-none stroke-slate-100" />
          <circle
            cx="14" cy="14" r={r} strokeWidth="3" strokeLinecap="round"
            strokeDasharray={c} strokeDashoffset={c - (c * percent) / 100}
            className={cx("fill-none transition-[stroke-dashoffset] duration-500 ease-out", tone.stroke)}
          />
        </svg>
        <span className="absolute inset-0 grid place-items-center text-[0.6rem] font-black tabular-nums text-slate-700">
          {percent}
        </span>
      </div>

      <div className="min-w-0">
        <p className={cx("truncate text-[0.72rem] font-black tracking-tight leading-tight", tone.text)}>
          {label}
        </p>
        <p className={cx("mt-0.5 truncate text-[0.65rem] font-medium leading-tight", tone.sub)}>
          {sublabel}
        </p>
      </div>
    </Wrapper>
  );
});

const SaveChip = memo(function SaveChip({ status = "idle", lastSavedAt }) {
  const [, tick] = useState(0);

  useEffect(() => {
    if (status !== "saved") return undefined;
    const t = setInterval(() => tick((n) => n + 1), 30000);
    return () => clearInterval(t);
  }, [status]);

  const config = {
    idle: { label: "All changes saved", tone: "border-slate-200 bg-slate-50 text-slate-600", dot: "bg-slate-400" },
    saving: { label: "Saving…", tone: "border-amber-200 bg-amber-50 text-amber-700", dot: "bg-amber-500 animate-pulse" },
    saved: { label: lastSavedAt ? `Saved ${formatRelative(lastSavedAt)}` : "Saved", tone: "border-emerald-200 bg-emerald-50 text-emerald-700", dot: "bg-emerald-500" },
    unsaved: { label: "Unsaved changes", tone: "border-amber-200 bg-amber-50 text-amber-700", dot: "bg-amber-500 animate-pulse" },
    error: { label: "Save failed", tone: "border-rose-200 bg-rose-50 text-rose-700", dot: "bg-rose-500" },
  };

  const cfg = config[status] || config.idle;

  return (
    <span
      role="status"
      aria-live="polite"
      className={cx("admin-pop inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[0.66rem] font-bold tracking-tight", cfg.tone)}
    >
      <span aria-hidden="true" className={cx("h-1.5 w-1.5 rounded-full", cfg.dot)} />
      <span className="truncate">{cfg.label}</span>
    </span>
  );
});

const ActionButton = memo(function ActionButton({
  variant = "secondary",
  size = "md",
  icon,
  children,
  className = "",
  loading = false,
  disabled = false,
  fullWidth = false,
  ...rest
}) {
  const sizes = {
    sm: "min-h-[36px] px-3 text-[0.72rem] gap-1.5",
    md: "min-h-[44px] px-4 text-[0.78rem] gap-2",
    lg: "min-h-[48px] px-5 text-sm gap-2",
    icon: "min-h-[44px] w-11 p-0",
  };

  const variants = {
    primary: "bg-gradient-to-r from-amber-400 to-amber-600 text-white shadow-[0_10px_24px_-14px_rgba(212,175,55,.95)] hover:-translate-y-0.5",
    secondary: "border border-slate-200 bg-white text-slate-700 hover:-translate-y-0.5 hover:border-amber-300 hover:text-amber-700",
    ghost: "bg-transparent text-slate-600 hover:bg-slate-100",
    danger: "border border-rose-200 bg-white text-rose-600 hover:-translate-y-0.5 hover:border-rose-300 hover:bg-rose-50",
    dangerSolid: "bg-gradient-to-r from-rose-500 to-rose-600 text-white shadow-[0_10px_24px_-14px_rgba(225,29,72,.9)] hover:-translate-y-0.5",
    emerald: "bg-gradient-to-r from-emerald-500 to-emerald-600 text-white shadow-[0_10px_24px_-14px_rgba(16,185,129,.9)] hover:-translate-y-0.5",
  };

  return (
    <button
      type="button"
      disabled={disabled || loading}
      className={cx(
        "group inline-flex items-center justify-center rounded-xl font-bold tracking-tight transition-all duration-200 focus:outline-none focus-visible:ring-4 focus-visible:ring-amber-400/30 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0",
        sizes[size],
        variants[variant],
        fullWidth && "w-full",
        className
      )}
      {...rest}
    >
      {loading ? (
        <>
          <AdminSpinner className="h-4 w-4" />
          <span>Working…</span>
        </>
      ) : (
        <>
          {icon && (
            <span aria-hidden="true" className="shrink-0 transition-transform duration-200 group-hover:scale-110">
              {icon}
            </span>
          )}
          {children && <span className="truncate">{children}</span>}
        </>
      )}
    </button>
  );
});

const MobileSheet = memo(function MobileSheet({ open, onClose, children }) {
  const panelRef = useRef(null);

  useEffect(() => {
    if (!open || typeof document === "undefined") return undefined;

    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };

    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-end justify-center sm:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="All actions"
    >
      <div
        className="admin-fade-in absolute inset-0 bg-slate-950/50 backdrop-blur-sm"
        onClick={onClose}
      />
      <div
        ref={panelRef}
        className="admin-dock-in relative flex w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl"
      >
        <div className="flex justify-center pt-3 pb-2">
          <span className="h-1 w-10 rounded-full bg-slate-300" />
        </div>

        <div className="flex items-center justify-between border-b border-slate-100 px-5 pb-3">
          <div>
            <p className="text-sm font-black tracking-tight text-slate-900">All actions</p>
            <p className="mt-0.5 text-[0.68rem] font-medium text-slate-500">Choose what to do next</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-8 w-8 place-items-center rounded-full bg-slate-100 text-slate-500 transition hover:bg-slate-200 active:scale-90"
          >
            <AdminIcon name="close" className="h-4 w-4" />
          </button>
        </div>

        <div className="admin-scroll max-h-[75vh] space-y-2 overflow-y-auto px-5 py-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {children}
        </div>
      </div>
    </div>
  );
});

const SheetRow = memo(function SheetRow({
  icon,
  tone = "slate",
  title,
  subtitle,
  onClick,
  disabled = false,
  loading = false,
  danger = false,
}) {
  const tones = {
    amber: "bg-amber-50 text-amber-700 ring-amber-200",
    sky: "bg-sky-50 text-sky-700 ring-sky-200",
    emerald: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    rose: "bg-rose-50 text-rose-700 ring-rose-200",
    slate: "bg-slate-50 text-slate-600 ring-slate-200",
  };
  const t = tones[tone] || tones.slate;

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || loading}
      className={cx(
        "flex w-full items-center gap-3 rounded-2xl border px-3 py-3 text-left transition-all duration-200 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60",
        danger
          ? "border-rose-200 bg-rose-50/60 hover:border-rose-300 hover:bg-rose-50"
          : "border-slate-200 bg-white hover:-translate-y-0.5 hover:border-amber-300 hover:shadow-[0_10px_22px_-18px_rgba(7,21,47,.5)]"
      )}
    >
      <span
        aria-hidden="true"
        className={cx("grid h-10 w-10 shrink-0 place-items-center rounded-xl ring-1 ring-inset", t)}
      >
        {loading ? <AdminSpinner className="h-4 w-4" /> : icon}
      </span>

      <span className="min-w-0 flex-1">
        <span className={cx("block truncate text-[0.82rem] font-bold leading-tight", danger ? "text-rose-800" : "text-slate-900")}>
          {title}
        </span>
        {subtitle && (
          <span className={cx("mt-0.5 block truncate text-[0.7rem] font-medium leading-tight", danger ? "text-rose-600/80" : "text-slate-500")}>
            {subtitle}
          </span>
        )}
      </span>

      <AdminIcon name="chevronRight" className={cx("h-4 w-4 shrink-0", danger ? "text-rose-300" : "text-slate-300")} />
    </button>
  );
});

export default function AdminProductActions({
  progress = 0,
  issues = 0,
  requiredLeft = 0,
  saveStatus = "idle",
  lastSavedAt,
  mode = "create",
  isDraft = true,
  submitting = false,
  savingDraft = false,
  deleting = false,
  onSaveDraft,
  onPreview,
  onSubmit,
  onDelete,
  onReset,
  onReviewIssues,
  disabled = false,
  previewDisabled = false,
  deleteDisabled = false,
  submitLabel,
  helpText,
  sticky = true,
  className = "",
}) {
  useAdminStyles();

  const [sheetOpen, setSheetOpen] = useState(false);

  const pct = clamp(progress);
  const ready = issues === 0 && requiredLeft === 0;
  const isEdit = mode === "edit";

  const submitText = useMemo(
    () => submitLabel || (isEdit ? "Save changes" : isDraft ? "Submit for review" : "Publish"),
    [submitLabel, isEdit, isDraft]
  );

  const handleSave = useCallback(async () => {
    if (disabled || !onSaveDraft) return;
    setSheetOpen(false);
    await onSaveDraft();
  }, [onSaveDraft, disabled]);

  const handlePreview = useCallback(async () => {
    if (disabled || previewDisabled || !onPreview) return;
    setSheetOpen(false);
    await onPreview();
  }, [onPreview, disabled, previewDisabled]);

  const handleSubmit = useCallback(async () => {
    if (disabled || submitting || !onSubmit) return;
    setSheetOpen(false);
    await onSubmit();
  }, [onSubmit, disabled, submitting]);

  const handleDelete = useCallback(async () => {
    if (disabled || deleteDisabled || !onDelete) return;
    setSheetOpen(false);
    await onDelete();
  }, [onDelete, disabled, deleteDisabled]);

  const handleReset = useCallback(async () => {
    if (disabled || !onReset) return;
    setSheetOpen(false);
    await onReset();
  }, [onReset, disabled]);

  const handleReviewIssues = useCallback(() => {
    if (!onReviewIssues) return;
    setSheetOpen(false);
    onReviewIssues();
  }, [onReviewIssues]);

  const desktopActions = (
    <div className="hidden shrink-0 items-center gap-2 lg:flex">
      {onDelete && (
        <ActionButton
          variant="danger"
          icon={<AdminIcon name="trash" className="h-4 w-4" />}
          onClick={handleDelete}
          disabled={disabled || deleteDisabled}
          loading={deleting}
        >
          Delete
        </ActionButton>
      )}

      {onPreview && (
        <ActionButton
          variant="secondary"
          icon={<AdminIcon name="eye" className="h-4 w-4" />}
          onClick={handlePreview}
          disabled={disabled || previewDisabled}
        >
          Preview
        </ActionButton>
      )}

      {onSaveDraft && (
        <ActionButton
          variant="secondary"
          icon={<AdminIcon name="save" className="h-4 w-4" />}
          onClick={handleSave}
          disabled={disabled}
          loading={savingDraft}
        >
          Save draft
        </ActionButton>
      )}

      {onSubmit && (
        <ActionButton
          variant={ready ? "primary" : "secondary"}
          icon={ready ? <AdminIcon name="send" className="h-4 w-4" /> : <AdminIcon name="alert" className="h-4 w-4" />}
          onClick={handleSubmit}
          loading={submitting}
          disabled={disabled}
        >
          {submitText}
        </ActionButton>
      )}
    </div>
  );

  const mobileFooter = sticky ? (
    <div className="sticky bottom-0 z-30 -mt-px border-t border-slate-100 bg-white/95 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur-xl lg:hidden">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <ProgressPill
            percent={pct}
            issues={issues}
            requiredLeft={requiredLeft}
            onClick={onReviewIssues || (issues > 0 ? handleReviewIssues : undefined)}
          />
        </div>

        {onSubmit && (
          <ActionButton
            variant={ready ? "primary" : "secondary"}
            onClick={handleSubmit}
            loading={submitting}
            disabled={disabled}
            className="min-w-0 flex-1"
            icon={ready ? <AdminIcon name="send" className="h-4 w-4" /> : <AdminIcon name="alert" className="h-4 w-4" />}
          >
            {isEdit ? "Save" : isDraft ? "Submit" : "Publish"}
          </ActionButton>
        )}

        <ActionButton
          variant="secondary"
          size="icon"
          onClick={() => setSheetOpen(true)}
          aria-label="Show all actions"
          aria-haspopup="dialog"
          icon={<AdminIcon name="more" className="h-5 w-5" />}
        />
      </div>
    </div>
  ) : null;

  return (
    <>
      <section
        aria-label="Product actions"
        className={cx(
          "admin-fade-up relative overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_8px_30px_-24px_rgba(7,21,47,.5)]",
          className
        )}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-amber-300 via-amber-500 to-amber-300 bg-[length:200%_100%] motion-safe:animate-[admin-ribbon_7s_ease-in-out_infinite]"
        />

        <div className="flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <ProgressPill
                percent={pct}
                issues={issues}
                requiredLeft={requiredLeft}
                onClick={onReviewIssues || (issues > 0 ? handleReviewIssues : undefined)}
              />
              <SaveChip status={saveStatus} lastSavedAt={lastSavedAt} />
            </div>

            {helpText && (
              <p className="mt-2.5 text-[0.72rem] font-medium leading-5 text-slate-500">
                {helpText}
              </p>
            )}
          </div>

          {desktopActions}
        </div>

        {mobileFooter}
      </section>

      <MobileSheet open={sheetOpen} onClose={() => setSheetOpen(false)}>
        {onSaveDraft && (
          <SheetRow
            icon={<AdminIcon name="save" className="h-4 w-4" />}
            tone="amber"
            title="Save draft"
            subtitle="Save progress without submitting"
            onClick={handleSave}
            disabled={disabled}
            loading={savingDraft}
          />
        )}

        {onPreview && (
          <SheetRow
            icon={<AdminIcon name="eye" className="h-4 w-4" />}
            tone="sky"
            title="Preview"
            subtitle="See how buyers will view this product"
            onClick={handlePreview}
            disabled={disabled || previewDisabled}
          />
        )}

        {onReviewIssues && issues > 0 && (
          <SheetRow
            icon={<AdminIcon name="alert" className="h-4 w-4" />}
            tone="amber"
            title={`Review ${issues} issue${issues === 1 ? "" : "s"}`}
            subtitle="Jump to fields that need attention"
            onClick={handleReviewIssues}
            disabled={disabled}
          />
        )}

        {onSubmit && (
          <SheetRow
            icon={ready ? <AdminIcon name="send" className="h-4 w-4" /> : <AdminIcon name="alert" className="h-4 w-4" />}
            tone={ready ? "emerald" : "amber"}
            title={submitText}
            subtitle={
              ready
                ? "Ready to be submitted for review"
                : issues > 0
                ? `${issues} issue${issues === 1 ? "" : "s"} remain`
                : `${requiredLeft} required field${requiredLeft === 1 ? "" : "s"} missing`
            }
            onClick={handleSubmit}
            disabled={disabled}
            loading={submitting}
          />
        )}

        {mode === "create" && onReset && (
          <div className="!mt-4 border-t border-slate-100 pt-3">
            <SheetRow
              icon={<AdminIcon name="refresh" className="h-4 w-4" />}
              tone="slate"
              title="Reset form"
              subtitle="Clear every field on this form"
              onClick={handleReset}
              disabled={disabled}
            />
          </div>
        )}

        {onDelete && (
          <div className="!mt-4 border-t border-slate-100 pt-3">
            <SheetRow
              icon={<AdminIcon name="trash" className="h-4 w-4" />}
              tone="rose"
              title={isDraft ? "Delete draft" : "Delete product"}
              subtitle={isDraft ? "Remove this draft permanently" : "Permanently remove this product"}
              onClick={handleDelete}
              disabled={disabled || deleteDisabled}
              loading={deleting}
              danger
            />
          </div>
        )}
      </MobileSheet>
    </>
  );
}

export { ProgressPill, SaveChip, ActionButton, SheetRow };