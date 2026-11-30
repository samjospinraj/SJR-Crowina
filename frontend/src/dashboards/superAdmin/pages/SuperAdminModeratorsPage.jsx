"use strict";

import { useEffect, useMemo, useRef, useState } from "react";

const RESPONSIBILITIES = [
  "Content review",
  "Seller support",
  "Catalog quality",
  "Trust & safety",
];

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FOCUSABLE_SELECTOR =
  'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

function Icon({ name, className = "" }) {
  return (
    <i aria-hidden="true" className={`bi ${name} ${className}`.trim()} />
  );
}

function ModeratorDialog({ draft, onClose, onSave }) {
  const [name, setName] = useState(draft?.name || "");
  const [email, setEmail] = useState(draft?.email || "");
  const [responsibility, setResponsibility] = useState(
    draft?.responsibility || RESPONSIBILITIES[0]
  );
  const [error, setError] = useState("");
  const dialogRef = useRef(null);
  const nameRef = useRef(null);

  useEffect(() => {
    const previouslyFocused = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    nameRef.current?.focus();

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
      dialogRef.current.querySelectorAll(FOCUSABLE_SELECTOR)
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

  const handleSubmit = (event) => {
    event.preventDefault();
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (cleanName.length < 2) {
      setError("Enter a name with at least 2 characters.");
      nameRef.current?.focus();
      return;
    }
    if (!EMAIL_PATTERN.test(cleanEmail)) {
      setError("Enter a valid email address.");
      return;
    }

    onSave({
      id: draft?.id,
      name: cleanName,
      email: cleanEmail,
      responsibility,
    });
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
        aria-labelledby="moderator-dialog-title"
        onKeyDown={handleKeyDown}
        className="w-full max-w-lg overflow-hidden rounded-t-3xl border border-seller-border bg-white shadow-2xl animate-seller-modal-in motion-reduce:animate-none sm:rounded-3xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-seller-border-light px-5 py-5 sm:px-7">
          <div className="flex gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-seller-navy-soft text-seller-navy">
              <Icon name="bi-person-plus" className="text-lg" />
            </span>
            <div>
              <h2
                id="moderator-dialog-title"
                className="text-lg font-bold text-seller-navy"
              >
                {draft ? "Edit moderator draft" : "Add a moderator draft"}
              </h2>
              <p className="mt-1 text-sm leading-5 text-seller-muted">
                Create a local preview entry. It will not be sent to the server.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-seller-text-faint transition hover:bg-seller-surface-muted hover:text-seller-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-400"
          >
            <Icon name="bi-x-lg" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 px-5 py-6 sm:px-7">
          {error && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-800"
            >
              <Icon name="bi-exclamation-circle" className="mt-0.5" />
              {error}
            </p>
          )}

          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-seller-text">
              Full name
            </span>
            <input
              ref={nameRef}
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setError("");
              }}
              maxLength={80}
              autoComplete="name"
              placeholder="e.g. Alex Morgan"
              className="w-full rounded-xl border border-seller-border bg-white px-3.5 py-3 text-sm text-seller-text outline-none transition placeholder:text-seller-text-faint focus:border-seller-gold-500 focus:ring-4 focus:ring-seller-gold-100"
              required
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-seller-text">
              Work email
            </span>
            <input
              type="email"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                setError("");
              }}
              maxLength={254}
              autoComplete="email"
              placeholder="name@company.com"
              className="w-full rounded-xl border border-seller-border bg-white px-3.5 py-3 text-sm text-seller-text outline-none transition placeholder:text-seller-text-faint focus:border-seller-gold-500 focus:ring-4 focus:ring-seller-gold-100"
              required
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-seller-text">
              Primary responsibility
            </span>
            <select
              value={responsibility}
              onChange={(event) => setResponsibility(event.target.value)}
              className="w-full rounded-xl border border-seller-border bg-white px-3.5 py-3 text-sm text-seller-text outline-none transition focus:border-seller-gold-500 focus:ring-4 focus:ring-seller-gold-100"
            >
              {RESPONSIBILITIES.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>

          <div className="flex flex-col-reverse gap-2 border-t border-seller-border-light pt-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-seller-border px-4 text-sm font-semibold text-seller-text-secondary transition hover:bg-seller-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-400"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-seller-navy px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-seller-navy-light focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-400 focus-visible:ring-offset-2"
            >
              <Icon name={draft ? "bi-check2" : "bi-plus-lg"} />
              {draft ? "Save draft" : "Add draft"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function ConfirmDialog({ moderator, onClose, onConfirm }) {
  const cancelRef = useRef(null);
  const dialogRef = useRef(null);

  useEffect(() => {
    const previouslyFocused = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    cancelRef.current?.focus();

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
      dialogRef.current.querySelectorAll(FOCUSABLE_SELECTOR)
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

  return (
    <div
      className="fixed inset-0 z-[300] flex items-end justify-center bg-seller-navy-deep/55 p-0 backdrop-blur-sm animate-seller-fade-in motion-reduce:animate-none sm:items-center sm:p-5"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="remove-moderator-title"
        aria-describedby="remove-moderator-description"
        onKeyDown={handleKeyDown}
        className="w-full max-w-md rounded-t-3xl border border-seller-border bg-white p-6 shadow-2xl animate-seller-modal-in motion-reduce:animate-none sm:rounded-3xl sm:p-7"
      >
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-700">
          <Icon name="bi-trash3" className="text-lg" />
        </div>
        <h2
          id="remove-moderator-title"
          className="mt-4 text-lg font-bold text-seller-navy"
        >
          Remove this draft?
        </h2>
        <p
          id="remove-moderator-description"
          className="mt-2 text-sm leading-6 text-seller-muted"
        >
          The local draft for{" "}
          <span className="font-semibold text-seller-text">
            {moderator.name}
          </span>{" "}
          will be removed from this screen.
        </p>
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            ref={cancelRef}
            type="button"
            onClick={onClose}
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-seller-border px-4 text-sm font-semibold text-seller-text-secondary transition hover:bg-seller-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-400"
          >
            Keep draft
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-rose-700 px-4 text-sm font-semibold text-white transition hover:bg-rose-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:ring-offset-2"
          >
            <Icon name="bi-trash3" />
            Remove draft
          </button>
        </div>
      </section>
    </div>
  );
}

function Toast({ toast, onDismiss }) {
  if (!toast) return null;

  return (
    <div
      className="fixed inset-x-4 bottom-4 z-[400] mx-auto flex max-w-md items-start gap-3 rounded-2xl border border-emerald-200 bg-white p-4 shadow-xl animate-seller-slide-down motion-reduce:animate-none sm:inset-x-auto sm:right-6 sm:top-6 sm:bottom-auto"
      role="status"
      aria-live="polite"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
        <Icon name="bi-check-lg" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-seller-navy">{toast.title}</p>
        <p className="mt-0.5 text-sm leading-5 text-seller-muted">
          {toast.message}
        </p>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss message"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-seller-text-faint transition hover:bg-seller-surface-muted hover:text-seller-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-400"
      >
        <Icon name="bi-x-lg" />
      </button>
    </div>
  );
}

function EmptyState({ onAdd }) {
  return (
    <div className="flex flex-col items-center px-5 py-12 text-center sm:px-8 sm:py-16">
      <div className="relative flex h-20 w-20 items-center justify-center rounded-[1.75rem] bg-seller-navy-soft text-seller-navy">
        <span className="absolute inset-0 rounded-[1.75rem] bg-seller-gold-200/30 animate-seller-pulse-soft motion-reduce:animate-none" />
        <Icon name="bi-people" className="relative text-3xl" />
      </div>
      <p className="mt-6 text-xs font-bold uppercase tracking-[0.16em] text-seller-gold-700">
        Your moderator workspace
      </p>
      <h2 className="mt-2 text-xl font-bold text-seller-navy sm:text-2xl">
        Start with your first draft
      </h2>
      <p className="mt-2 max-w-md text-sm leading-6 text-seller-muted">
        Create a local preview of a moderator entry to review the layout and
        workflow. No account or invitation is created from this frontend-only
        page.
      </p>
      <button
        type="button"
        onClick={onAdd}
        className="mt-6 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-seller-navy px-5 text-sm font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-seller-navy-light hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-400 focus-visible:ring-offset-2"
      >
        <Icon name="bi-plus-lg" />
        Add moderator draft
      </button>
    </div>
  );
}

export default function SuperAdminModeratorsPage() {
  const [drafts, setDrafts] = useState([]);
  const [search, setSearch] = useState("");
  const [responsibilityFilter, setResponsibilityFilter] = useState("all");
  const [dialogDraft, setDialogDraft] = useState(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [removeTarget, setRemoveTarget] = useState(null);
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);

  useEffect(
    () => () => {
      window.clearTimeout(toastTimer.current);
    },
    []
  );

  const filteredDrafts = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    return drafts.filter((draft) => {
      const matchesSearch =
        !normalizedSearch ||
        draft.name.toLowerCase().includes(normalizedSearch) ||
        draft.email.toLowerCase().includes(normalizedSearch);
      const matchesResponsibility =
        responsibilityFilter === "all" ||
        draft.responsibility === responsibilityFilter;
      return matchesSearch && matchesResponsibility;
    });
  }, [drafts, search, responsibilityFilter]);

  const showToast = (title, message) => {
    window.clearTimeout(toastTimer.current);
    setToast({ title, message });
    toastTimer.current = window.setTimeout(() => setToast(null), 4200);
  };

  const saveDraft = (value) => {
    if (value.id) {
      setDrafts((current) =>
        current.map((draft) =>
          draft.id === value.id ? { ...draft, ...value } : draft
        )
      );
      showToast("Draft updated", "Your changes are saved for this session.");
    } else {
      setDrafts((current) => [
        {
          ...value,
          id:
            typeof crypto !== "undefined" && crypto.randomUUID
              ? crypto.randomUUID()
              : `${Date.now()}-${Math.random().toString(36).slice(2)}`,
          createdAt: new Date().toISOString(),
        },
        ...current,
      ]);
      showToast("Draft added", "The moderator preview is ready to review.");
    }
    setIsCreateOpen(false);
    setDialogDraft(null);
  };

  const confirmRemove = () => {
    if (!removeTarget) return;
    setDrafts((current) =>
      current.filter((draft) => draft.id !== removeTarget.id)
    );
    setRemoveTarget(null);
    showToast("Draft removed", "The local preview entry has been removed.");
  };

  const openCreateDialog = () => {
    setDialogDraft(null);
    setIsCreateOpen(true);
  };

  const openEditDialog = (draft) => {
    setIsCreateOpen(false);
    setDialogDraft(draft);
  };

  const closeFormDialog = () => {
    setIsCreateOpen(false);
    setDialogDraft(null);
  };

  return (
    <div className="mx-auto w-full max-w-[1400px] space-y-6 pb-8 animate-seller-fade-up motion-reduce:animate-none">
      <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-seller-navy-soft px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-seller-navy">
              <Icon name="bi-shield-check" />
              Governance
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
              Frontend preview
            </span>
          </div>
          <h1 className="mt-3 text-2xl font-black tracking-tight text-seller-navy sm:text-3xl">
            Moderator workspace
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-seller-muted">
            Prepare and review moderator profiles in a clear, people-first
            workspace.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateDialog}
          className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-seller-navy px-4 text-sm font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-seller-navy-light hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-400 focus-visible:ring-offset-2 sm:w-auto"
        >
          <Icon name="bi-plus-lg" />
          Add moderator
        </button>
      </header>

      <aside
        role="note"
        className="flex items-start gap-3 rounded-2xl border border-amber-200/80 bg-gradient-to-r from-amber-50 to-white p-4 sm:p-5"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-amber-700 shadow-sm">
          <Icon name="bi-info-circle" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-bold text-seller-navy">
            Preview only — no server changes
          </p>
          <p className="mt-1 text-sm leading-5 text-seller-muted">
            Moderator management endpoints are not connected here. Entries
            added on this page stay in memory and disappear when you leave or
            refresh.
          </p>
        </div>
      </aside>

      <section
        aria-label="Moderator draft summary"
        className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4"
      >
        <div className="rounded-2xl border border-seller-border bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-seller-text-faint">
                Draft profiles
              </p>
              <p className="mt-2 text-2xl font-black text-seller-navy">
                {drafts.length}
              </p>
            </div>
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-seller-navy-soft text-seller-navy">
              <Icon name="bi-people" className="text-lg" />
            </span>
          </div>
        </div>
        <div className="rounded-2xl border border-seller-border bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-seller-text-faint">
                Responsibilities
              </p>
              <p className="mt-2 text-2xl font-black text-seller-navy">
                {new Set(drafts.map((draft) => draft.responsibility)).size}
              </p>
            </div>
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-seller-gold-100 text-seller-gold-700">
              <Icon name="bi-diagram-3" className="text-lg" />
            </span>
          </div>
        </div>
        <div className="rounded-2xl border border-seller-border bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-seller-text-faint">
                Account changes
              </p>
              <p className="mt-2 text-2xl font-black text-seller-navy">0</p>
              <p className="mt-1 text-xs text-seller-text-faint">
                This page is preview-only
              </p>
            </div>
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <Icon name="bi-lock" className="text-lg" />
            </span>
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-seller-border bg-white shadow-sm">
        <div className="flex flex-col gap-4 border-b border-seller-border-light p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-base font-bold text-seller-navy">
              Moderator drafts
            </h2>
            <p className="mt-1 text-sm text-seller-muted">
              {drafts.length === 1
                ? "1 local preview profile"
                : `${drafts.length} local preview profiles`}
            </p>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(220px,1fr)_200px] lg:w-auto lg:min-w-[460px]">
            <label className="relative block">
              <span className="sr-only">Search moderator drafts</span>
              <Icon
                name="bi-search"
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-seller-text-faint"
              />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search name or email"
                className="min-h-11 w-full rounded-xl border border-seller-border bg-seller-surface-soft py-2.5 pl-10 pr-3 text-sm text-seller-text outline-none transition placeholder:text-seller-text-faint focus:border-seller-gold-500 focus:bg-white focus:ring-4 focus:ring-seller-gold-100"
              />
            </label>
            <label>
              <span className="sr-only">Filter by responsibility</span>
              <select
                value={responsibilityFilter}
                onChange={(event) =>
                  setResponsibilityFilter(event.target.value)
                }
                className="min-h-11 w-full rounded-xl border border-seller-border bg-white px-3 text-sm text-seller-text outline-none transition focus:border-seller-gold-500 focus:ring-4 focus:ring-seller-gold-100"
              >
                <option value="all">All responsibilities</option>
                {RESPONSIBILITIES.map((responsibility) => (
                  <option key={responsibility} value={responsibility}>
                    {responsibility}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {filteredDrafts.length === 0 ? (
          drafts.length === 0 ? (
            <EmptyState onAdd={openCreateDialog} />
          ) : (
            <div className="flex flex-col items-center px-5 py-12 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-seller-surface-muted text-seller-text-faint">
                <Icon name="bi-search" className="text-xl" />
              </span>
              <h3 className="mt-4 text-base font-bold text-seller-navy">
                No matching drafts
              </h3>
              <p className="mt-1 max-w-sm text-sm leading-6 text-seller-muted">
                Try another name, email, or responsibility filter.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setResponsibilityFilter("all");
                }}
                className="mt-4 rounded-lg px-3 py-2 text-sm font-semibold text-seller-navy transition hover:bg-seller-navy-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-400"
              >
                Clear filters
              </button>
            </div>
          )
        ) : (
          <ul className="divide-y divide-seller-border-light">
            {filteredDrafts.map((draft, index) => (
              <li
                key={draft.id}
                className="flex flex-col gap-4 px-4 py-4 transition-colors hover:bg-seller-surface-soft/70 sm:px-5 lg:flex-row lg:items-center lg:justify-between"
                style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-seller-navy-soft text-sm font-bold text-seller-navy">
                    {draft.name
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((part) => part[0])
                      .join("")
                      .toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-seller-navy">
                      {draft.name}
                    </p>
                    <p className="mt-0.5 truncate text-sm text-seller-muted">
                      {draft.email}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pl-14 lg:pl-0">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                    Local draft
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-seller-surface-muted px-2.5 py-1 text-xs font-medium text-seller-text-secondary">
                    <Icon name="bi-briefcase" />
                    {draft.responsibility}
                  </span>
                </div>

                <div className="flex items-center gap-2 pl-14 lg:pl-0">
                  <button
                    type="button"
                    onClick={() => openEditDialog(draft)}
                    className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-seller-border px-3 text-sm font-semibold text-seller-text-secondary transition hover:border-seller-gold-400 hover:bg-seller-gold-50 hover:text-seller-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-400"
                  >
                    <Icon name="bi-pencil" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setRemoveTarget(draft)}
                    aria-label={`Remove ${draft.name} draft`}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-seller-border text-seller-text-faint transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                  >
                    <Icon name="bi-trash3" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <footer className="flex items-start gap-2 px-1 text-xs leading-5 text-seller-text-faint">
        <Icon name="bi-shield-lock" className="mt-0.5 shrink-0" />
        <p>
          No role changes, account creation, or invitations are performed by
          this preview.
        </p>
      </footer>

      {(isCreateOpen || dialogDraft) && (
        <ModeratorDialog
          key={dialogDraft?.id || "create-moderator-draft"}
          draft={dialogDraft}
          onClose={closeFormDialog}
          onSave={saveDraft}
        />
      )}
      {removeTarget && (
        <ConfirmDialog
          moderator={removeTarget}
          onClose={() => setRemoveTarget(null)}
          onConfirm={confirmRemove}
        />
      )}
      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}