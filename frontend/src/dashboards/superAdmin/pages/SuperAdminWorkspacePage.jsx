"use strict";

import { useEffect, useMemo, useRef, useState } from "react";

function Icon({ name, className = "" }) {
  return <i aria-hidden="true" className={`bi ${name} ${className}`.trim()} />;
}

export function PageHeader({ eyebrow, title, description, icon, action }) {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-seller-navy-soft px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-seller-navy">
          <Icon name={icon} />
          {eyebrow}
        </span>
        <h1 className="mt-3 text-2xl font-black tracking-tight text-seller-navy sm:text-3xl">
          {title}
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm leading-6 text-seller-muted">
          {description}
        </p>
      </div>
      {action}
    </header>
  );
}

export function PreviewNotice({ children }) {
  return (
    <aside
      role="note"
      className="flex items-start gap-3 rounded-2xl border border-amber-200/80 bg-gradient-to-r from-amber-50 to-white p-4 sm:p-5"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-amber-700 shadow-sm">
        <Icon name="bi-info-circle" />
      </span>
      <div className="min-w-0">
        <p className="text-sm font-bold text-seller-navy">Frontend preview</p>
        <p className="mt-1 text-sm leading-5 text-seller-muted">{children}</p>
      </div>
    </aside>
  );
}

export function MetricCard({ label, value, detail, icon, tone = "navy" }) {
  const tones = {
    navy: "bg-seller-navy-soft text-seller-navy",
    gold: "bg-seller-gold-100 text-seller-gold-700",
    green: "bg-emerald-50 text-emerald-700",
    blue: "bg-sky-50 text-sky-700",
  };
  return (
    <div className="rounded-2xl border border-seller-border bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-seller-text-faint">
            {label}
          </p>
          <p className="mt-2 text-2xl font-black text-seller-navy">{value}</p>
          {detail && (
            <p className="mt-1 text-xs leading-5 text-seller-muted">{detail}</p>
          )}
        </div>
        <span
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${tones[tone] || tones.navy}`}
        >
          <Icon name={icon} className="text-lg" />
        </span>
      </div>
    </div>
  );
}

function EntryDialog({ title, fields, onClose, onSave }) {
  const [values, setValues] = useState(() =>
    Object.fromEntries(fields.map((field) => [field.key, ""]))
  );
  const [error, setError] = useState("");
  const dialogRef = useRef(null);
  const firstFieldRef = useRef(null);

  useEffect(() => {
    const previouslyFocused = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    firstFieldRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus?.();
    };
  }, []);

  const handleKeyDown = (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key !== "Tab" || !dialogRef.current) return;
    const focusable = Array.from(
      dialogRef.current.querySelectorAll(
        'button:not([disabled]), input:not([disabled]), select:not([disabled])'
      )
    );
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const submit = (event) => {
    event.preventDefault();
    const missing = fields.find(
      (field) => field.required !== false && !values[field.key]?.trim()
    );
    if (missing) {
      setError(`${missing.label} is required.`);
      return;
    }
    onSave(values);
  };

  return (
    <div
      className="fixed inset-0 z-[300] flex items-end justify-center bg-seller-navy-deep/55 p-0 backdrop-blur-sm animate-seller-fade-in motion-reduce:animate-none sm:items-center sm:p-5"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="workspace-dialog-title"
        onKeyDown={handleKeyDown}
        className="w-full max-w-lg rounded-t-3xl border border-seller-border bg-white shadow-2xl animate-seller-modal-in motion-reduce:animate-none sm:rounded-3xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-seller-border-light px-5 py-5 sm:px-7">
          <div>
            <h2
              id="workspace-dialog-title"
              className="text-lg font-bold text-seller-navy"
            >
              {title}
            </h2>
            <p className="mt-1 text-sm text-seller-muted">
              This creates a temporary frontend preview entry only.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-seller-text-faint transition hover:bg-seller-surface-muted hover:text-seller-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-400"
          >
            <Icon name="bi-x-lg" />
          </button>
        </div>
        <form onSubmit={submit} className="space-y-4 px-5 py-6 sm:px-7">
          {error && (
            <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800">
              {error}
            </p>
          )}
          {fields.map((field, index) => (
            <label key={field.key} className="block">
              <span className="mb-1.5 block text-sm font-semibold text-seller-text">
                {field.label}
              </span>
              {field.options ? (
                <select
                  ref={index === 0 ? firstFieldRef : undefined}
                  value={values[field.key]}
                  required={field.required !== false}
                  onChange={(event) => {
                    setValues((current) => ({
                      ...current,
                      [field.key]: event.target.value,
                    }));
                    setError("");
                  }}
                  className="w-full rounded-xl border border-seller-border bg-white px-3.5 py-3 text-sm text-seller-text outline-none focus:border-seller-gold-500 focus:ring-4 focus:ring-seller-gold-100"
                >
                  <option value="">Choose {field.label.toLowerCase()}</option>
                  {field.options.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  ref={index === 0 ? firstFieldRef : undefined}
                  type={field.type || "text"}
                  value={values[field.key]}
                  required={field.required !== false}
                  maxLength={field.maxLength || 120}
                  autoComplete={field.type === "email" ? "email" : "off"}
                  placeholder={field.placeholder || ""}
                  onChange={(event) => {
                    setValues((current) => ({
                      ...current,
                      [field.key]: event.target.value,
                    }));
                    setError("");
                  }}
                  className="w-full rounded-xl border border-seller-border bg-white px-3.5 py-3 text-sm text-seller-text outline-none placeholder:text-seller-text-faint focus:border-seller-gold-500 focus:ring-4 focus:ring-seller-gold-100"
                />
              )}
            </label>
          ))}
          <div className="flex flex-col-reverse gap-2 border-t border-seller-border-light pt-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 rounded-xl border border-seller-border px-4 text-sm font-semibold text-seller-text-secondary transition hover:bg-seller-surface-muted"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-11 rounded-xl bg-seller-navy px-4 text-sm font-semibold text-white transition hover:bg-seller-navy-light"
            >
              Add preview entry
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

export default function SuperAdminWorkspacePage({
  eyebrow = "Workspace",
  title,
  description,
  icon = "bi-grid",
  notice,
  columns = [],
  fields = [],
  actionLabel,
  emptyTitle = "Nothing to show yet",
  emptyDescription = "This workspace is ready when a data source is connected.",
  searchPlaceholder = "Search this page",
  initialEntries = [],
}) {
  const [entries, setEntries] = useState(initialEntries);
  const [query, setQuery] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [toast, setToast] = useState("");
  const toastTimer = useRef(null);

  useEffect(
    () => () => {
      window.clearTimeout(toastTimer.current);
    },
    []
  );

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return entries;
    return entries.filter((entry) =>
      Object.values(entry).some((value) =>
        String(value).toLowerCase().includes(term)
      )
    );
  }, [entries, query]);

  const addEntry = (values) => {
    setEntries((current) => [
      { ...values, id: `${Date.now()}-${Math.random()}` },
      ...current,
    ]);
    setDialogOpen(false);
    window.clearTimeout(toastTimer.current);
    setToast("Preview entry added. It is not saved to the server.");
    toastTimer.current = window.setTimeout(() => setToast(""), 4000);
  };

  return (
    <div className="mx-auto w-full max-w-[1400px] space-y-6 pb-8 animate-seller-fade-up motion-reduce:animate-none">
      <PageHeader
        eyebrow={eyebrow}
        title={title}
        description={description}
        icon={icon}
        action={
          actionLabel ? (
            <button
              type="button"
              onClick={() => setDialogOpen(true)}
              className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-seller-navy px-4 text-sm font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-seller-navy-light sm:w-auto"
            >
              <Icon name="bi-plus-lg" />
              {actionLabel}
            </button>
          ) : null
        }
      />

      <PreviewNotice>
        {notice ||
          "This screen is frontend-only. It does not read or change live platform data. Entries you add are temporary and disappear when you leave or refresh."}
      </PreviewNotice>

      <section className="overflow-hidden rounded-2xl border border-seller-border bg-white shadow-sm">
        <div className="flex flex-col gap-4 border-b border-seller-border-light p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div>
            <h2 className="text-base font-bold text-seller-navy">{title}</h2>
            <p className="mt-1 text-sm text-seller-muted">
              {entries.length} {entries.length === 1 ? "entry" : "entries"}
              {initialEntries.length === 0 ? " in this session" : ""}
            </p>
          </div>
          {columns.length > 0 && (
            <label className="relative block w-full sm:max-w-xs">
              <span className="sr-only">{searchPlaceholder}</span>
              <Icon
                name="bi-search"
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-seller-text-faint"
              />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={searchPlaceholder}
                className="min-h-11 w-full rounded-xl border border-seller-border bg-seller-surface-soft py-2.5 pl-10 pr-3 text-sm outline-none transition placeholder:text-seller-text-faint focus:border-seller-gold-500 focus:bg-white focus:ring-4 focus:ring-seller-gold-100"
              />
            </label>
          )}
        </div>

        {filtered.length > 0 && columns.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="bg-seller-surface-soft text-xs uppercase tracking-wide text-seller-text-faint">
                <tr>
                  {columns.map((column) => (
                    <th key={column.key} scope="col" className="px-5 py-3 font-semibold">
                      {column.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-seller-border-light">
                {filtered.map((entry) => (
                  <tr key={entry.id} className="transition-colors hover:bg-seller-surface-soft/70">
                    {columns.map((column) => (
                      <td key={column.key} className="px-5 py-4 text-seller-text-secondary">
                        {entry[column.key] || "—"}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="flex flex-col items-center px-5 py-12 text-center sm:py-16">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-seller-navy-soft text-seller-navy">
              <Icon name={icon} className="text-xl" />
            </span>
            <h3 className="mt-4 text-base font-bold text-seller-navy">
              {query && entries.length ? "No matching entries" : emptyTitle}
            </h3>
            <p className="mt-1 max-w-md text-sm leading-6 text-seller-muted">
              {query && entries.length
                ? "Try a different search term."
                : emptyDescription}
            </p>
            {actionLabel && (
              <button
                type="button"
                onClick={() => setDialogOpen(true)}
                className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl border border-seller-border px-4 text-sm font-semibold text-seller-navy transition hover:border-seller-gold-400 hover:bg-seller-gold-50"
              >
                <Icon name="bi-plus-lg" />
                {actionLabel}
              </button>
            )}
          </div>
        )}
      </section>

      {dialogOpen && (
        <EntryDialog
          title={actionLabel}
          fields={fields}
          onClose={() => setDialogOpen(false)}
          onSave={addEntry}
        />
      )}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-x-4 bottom-4 z-[400] mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-emerald-200 bg-white p-4 text-sm font-semibold text-seller-navy shadow-xl animate-seller-slide-down motion-reduce:animate-none sm:inset-x-auto sm:right-6 sm:top-6 sm:bottom-auto"
        >
          <Icon name="bi-check-circle-fill" className="text-emerald-600" />
          {toast}
        </div>
      )}
    </div>
  );
}
