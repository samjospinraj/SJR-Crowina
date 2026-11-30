"use strict";

/* =========================================================
   SJR CROWNIA — ADMIN CATEGORIES
   FILE: src/dashboards/admin/categories/AdminCategories.jsx

   FIXES IN THIS REVISION (round 6)
   ---------------------------------------------------------
   • 🔴 FIX (Redundant fetches): `loadItems()` no longer makes
     two useless `categoryApi.list({ page: 1, limit: 1 })` calls
     just to fetch the deleted count. It now calls
     `getDeletedCategories` directly.
   
   • ✅ PRESERVED:
       – all list modes (active vs deleted)
       – AbortController + request ID guards
       – real multipart uploads via FormData
       – Lock / Unlock / Activate / Deactivate / Hard delete
========================================================= */

import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import { createPortal } from "react-dom";
import { useSelector } from "react-redux";

import { useSocket } from "../../../contexts/socket/SocketProvider";
import { categoryApi } from "../../../api/admin/adminCategoryApi";

import {
    selectIsSuperAdmin,
    selectAccessToken,
} from "../../../redux/admin/slices/adminAuthSlice";

/* =========================================================
   SERVER ORIGIN — for image URLs only
========================================================= */

const SERVER_ORIGIN = (() => {
    try {
        const v = String(
            import.meta.env?.VITE_ADMIN_API_BASE_URL ||
            import.meta.env?.VITE_API_BASE_URL ||
            import.meta.env?.VITE_API_URL ||
            import.meta.env?.VITE_BACKEND_URL ||
            ""
        ).replace(/\/+$/, "");
        if (!v) return "";
        return v.replace(/\/api\/?$/i, "");
    } catch {
        return "";
    }
})();

function imageUrl(path) {
    if (!path) return null;
    if (/^(https?:|data:|blob:)/i.test(path)) return path;
    return `${SERVER_ORIGIN}${path.startsWith("/") ? "" : "/"}${path}`;
}

/* =========================================================
   CONSTANTS
========================================================= */

const LEVELS = [
    { key: "all", label: "All Levels",    short: "ALL",  num: null },
    { key: "0",   label: "Categories",    short: "CAT",  num: 0 },
    { key: "1",   label: "Subcategories", short: "SUB",  num: 1 },
    { key: "2",   label: "Sub-Sub",       short: "SUB²", num: 2 },
];

const LEVEL_LABEL = { 0: "Category", 1: "Subcategory", 2: "Sub-subcategory" };
const PAGE_SIZES = [10, 20, 50, 100];
const HARD_DELETE_PHRASE = "DELETE";
const SERVER_PAGE_SIZE = 200;
const MAX_LIST_PAGES = 10;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_IMAGE_MB = Math.round(MAX_IMAGE_BYTES / (1024 * 1024));

/* =========================================================
   UTILITIES
========================================================= */

const cx = (...parts) => parts.filter(Boolean).join(" ");

const dateFmt = new Intl.DateTimeFormat(undefined, {
    year: "numeric", month: "short", day: "numeric",
});

function pickDate(...candidates) {
    for (const v of candidates) {
        if (v) return v;
    }
    return null;
}

function formatDate(v) {
    if (!v) return "—";
    try { return dateFmt.format(new Date(v)); } catch { return "—"; }
}

function pageRange(current, total) {
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    if (current <= 4) return [1, 2, 3, 4, 5, "…", total];
    if (current >= total - 3)
        return [1, "…", total - 4, total - 3, total - 2, total - 1, total];
    return [1, "…", current - 1, current, current + 1, "…", total];
}

/* =========================================================
   TREE HELPERS
========================================================= */

function buildTree(flatItems) {
    const byId = new Map();
    const roots = [];

    for (const item of flatItems) {
        byId.set(item.id, { ...item, children: [] });
    }
    for (const item of flatItems) {
        const node = byId.get(item.id);
        if (item.parentId && byId.has(item.parentId)) {
            byId.get(item.parentId).children.push(node);
        } else {
            roots.push(node);
        }
    }

    const sort = (arr) => {
        arr.sort((a, b) => {
            if (a.level !== b.level) return a.level - b.level;
            const ao = a.order ?? 0;
            const bo = b.order ?? 0;
            if (ao !== bo) return ao - bo;
            return String(a.name || "").localeCompare(String(b.name || ""));
        });
        for (const n of arr) if (n.children.length) sort(n.children);
    };
    sort(roots);

    return roots;
}

function filterTreeByQuery(nodes, query) {
    if (!query) return nodes;
    const q = query.toLowerCase();

    const walk = (node) => {
        const selfMatch =
            (node.name || "").toLowerCase().includes(q) ||
            (node.description || "").toLowerCase().includes(q);

        const filteredChildren = (node.children || [])
            .map(walk)
            .filter(Boolean);

        if (selfMatch || filteredChildren.length > 0) {
            return { ...node, children: filteredChildren };
        }
        return null;
    };

    return nodes.map(walk).filter(Boolean);
}

function collectExpandableIds(nodes) {
    const ids = new Set();
    const walk = (arr) => {
        for (const n of arr) {
            if (n.children && n.children.length > 0) {
                ids.add(n.id);
                walk(n.children);
            }
        }
    };
    walk(nodes);
    return ids;
}

/* =========================================================
   ICONS
========================================================= */

function Icon({ name, className = "h-5 w-5" }) {
    const paths = {
        plus: "M12 5v14M5 12h14",
        search: "M11 4a7 7 0 100 14 7 7 0 000-14zM21 21l-4.35-4.35",
        grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
        list: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
        tree: "M12 3v6M12 9H6v6M12 9h6v6M6 15v6M18 15v6",
        edit: "M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z",
        trash: "M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6",
        restore: "M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8M3 3v5h5",
        lock: "M7 11V7a5 5 0 0 1 10 0v4M5 11h14v10H5z",
        unlock: "M7 11V7a5 5 0 0 1 9.9-1M5 11h14v10H5z",
        power: "M18.36 6.64a9 9 0 1 1-12.73 0M12 2v10",
        check: "M20 6L9 17l-5-5",
        x: "M6 6l12 12M18 6L6 18",
        chevronDown: "M6 9l6 6 6-6",
        chevronRight: "M9 18l6-6-6-6",
        chevronLeft: "M15 18l-6-6 6-6",
        alert: "M12 9v4M12 17h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z",
        layers: "M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5",
        folder: "M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V7z",
        upload: "M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12",
        image: "M3 3h18v18H3zM3 15l5-5 4 4 3-3 6 6",
    };
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
            <path d={paths[name] || ""} />
        </svg>
    );
}

/* =========================================================
   BADGES
========================================================= */

const TONES = {
    navy: "bg-seller-navy-soft text-seller-navy border-seller-navy/20",
    gold: "bg-seller-gold-100 text-seller-gold-800 border-seller-gold-300",
    sapphire: "bg-seller-sapphire-100 text-seller-sapphire-800 border-seller-sapphire-300",
    emerald: "bg-seller-emerald-100 text-seller-emerald-800 border-seller-emerald-300",
    neutral: "bg-seller-gray-100 text-seller-gray-700 border-seller-gray-200",
    danger: "bg-seller-danger-50 text-seller-danger-700 border-seller-danger-200",
    warning: "bg-seller-warning-50 text-seller-warning-800 border-seller-warning-200",
};

function Badge({ tone = "neutral", children, className = "" }) {
    return (
        <span className={cx("inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider", TONES[tone], className)}>
            {children}
        </span>
    );
}

function LevelBadge({ level }) {
    const tone = level === 0 ? "navy" : level === 1 ? "gold" : "sapphire";
    return <Badge tone={tone}>{LEVEL_LABEL[level] || `Level ${level}`}</Badge>;
}

function StatusBadge({ item }) {
    if (item.deletedAt || item.deleted_at)
        return <Badge tone="danger">Deleted</Badge>;
    if (item.isLocked)
        return <Badge tone="warning"><Icon name="lock" className="h-3 w-3" /> Locked</Badge>;
    if (!item.isActive)
        return <Badge tone="neutral">Inactive</Badge>;
    return <Badge tone="emerald">Active</Badge>;
}

/* =========================================================
   THUMBNAIL
========================================================= */

function Thumbnail({ item, size = "md" }) {
    const dim = size === "lg" ? "h-14 w-14" : size === "sm" ? "h-8 w-8" : "h-10 w-10";
    const url = imageUrl(item.image);
    const [broken, setBroken] = useState(false);
    useEffect(() => setBroken(false), [item.image]);

    return (
        <div className={cx("relative shrink-0 overflow-hidden rounded-lg border border-seller-border bg-seller-navy-soft", dim)}>
            {url && !broken ? (
                <img src={url} alt="" className="h-full w-full object-cover" onError={() => setBroken(true)} loading="lazy" />
            ) : (
                <div className="flex h-full w-full items-center justify-center text-seller-navy font-extrabold text-sm">
                    {item.name?.[0]?.toUpperCase() || "?"}
                </div>
            )}
        </div>
    );
}

/* =========================================================
   MODAL & DIALOGS
========================================================= */

function Modal({ open, onClose, title, description, children, footer, size = "md" }) {
    useEffect(() => {
        if (!open) return;
        const onKey = (e) => { if (e.key === "Escape") onClose?.(); };
        document.addEventListener("keydown", onKey);
        const prev = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => {
            document.removeEventListener("keydown", onKey);
            document.body.style.overflow = prev;
        };
    }, [open, onClose]);

    if (!open) return null;

    const sizes = { sm: "max-w-md", md: "max-w-lg", lg: "max-w-2xl", xl: "max-w-4xl" };

    return createPortal(
        <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div className="absolute inset-0 bg-seller-navy-deep/60 backdrop-blur-sm animate-seller-fade-in" onClick={onClose} aria-hidden="true" />
            <div role="dialog" aria-modal="true" className={cx("relative w-full sm:rounded-3xl rounded-t-3xl bg-white shadow-seller-modal border border-seller-border animate-seller-modal-in max-h-[95vh] sm:max-h-[90vh] flex flex-col", sizes[size])}>
                <div className="flex items-start gap-3 border-b border-seller-border-light px-4 sm:px-6 py-4 shrink-0">
                    <div className="flex-1 min-w-0">
                        <h2 className="text-base sm:text-lg font-bold text-seller-text truncate">{title}</h2>
                        {description && <p className="mt-1 text-xs sm:text-sm text-seller-muted">{description}</p>}
                    </div>
                    <button type="button" onClick={onClose} className="rounded-lg p-2 text-seller-muted hover:bg-seller-surface-hover hover:text-seller-text transition-colors">
                        <Icon name="x" className="h-5 w-5" />
                    </button>
                </div>
                <div className="px-4 sm:px-6 py-5 overflow-y-auto flex-1">{children}</div>
                {footer && <div className="border-t border-seller-border-light bg-seller-ivory px-4 sm:px-6 py-4 flex flex-col-reverse sm:flex-row sm:justify-end gap-2 sm:gap-3 shrink-0">{footer}</div>}
            </div>
        </div>,
        document.body
    );
}

function ConfirmDialog({ open, onClose, onConfirm, title, message, confirmLabel = "Confirm", tone = "danger", loading = false }) {
    const toneMap = {
        danger: "bg-seller-danger-600 hover:bg-seller-danger-700 text-white shadow-seller",
        emerald: "bg-seller-emerald-600 hover:bg-seller-emerald-700 text-white shadow-seller",
        navy: "bg-seller-navy hover:bg-seller-navy-light text-white shadow-seller",
    };
    return (
        <Modal open={open} onClose={onClose} title={title} size="sm" footer={
            <>
                <button type="button" onClick={onClose} disabled={loading} className="rounded-xl border border-seller-border bg-white px-4 py-2.5 text-sm font-semibold text-seller-text hover:bg-seller-surface-hover transition-colors disabled:opacity-50">Cancel</button>
                <button type="button" onClick={onConfirm} disabled={loading} className={cx("rounded-xl px-4 py-2.5 text-sm font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed", toneMap[tone])}>
                    {loading ? "Working…" : confirmLabel}
                </button>
            </>
        }>
            <p className="text-sm text-seller-text-secondary leading-relaxed">{message}</p>
        </Modal>
    );
}

function HardDeleteDialog({ open, item, onClose, onConfirm, loading }) {
    const [typed, setTyped] = useState("");
    const [reason, setReason] = useState("");
    const [error, setError] = useState("");

    useEffect(() => {
        if (open) { setTyped(""); setReason(""); setError(""); }
    }, [open]);

    if (!open || !item) return null;

    const submit = () => {
        if (typed.trim() !== HARD_DELETE_PHRASE) {
            setError(`Type ${HARD_DELETE_PHRASE} to confirm.`);
            return;
        }
        onConfirm({ reason: reason.trim() || null });
    };

    const canSubmit = typed.trim() === HARD_DELETE_PHRASE && !loading;

    return (
        <Modal open={open} onClose={onClose} title="Permanently delete?" size="sm" footer={
            <>
                <button type="button" onClick={onClose} disabled={loading} className="rounded-xl border border-seller-border bg-white px-4 py-2.5 text-sm font-semibold text-seller-text hover:bg-seller-surface-hover disabled:opacity-50">Cancel</button>
                <button type="button" onClick={submit} disabled={!canSubmit} className="rounded-xl bg-seller-danger-600 hover:bg-seller-danger-700 px-4 py-2.5 text-sm font-bold text-white shadow-seller disabled:opacity-40 disabled:cursor-not-allowed">
                    {loading ? "Deleting…" : "Delete forever"}
                </button>
            </>
        }>
            <div className="space-y-3">
                <div className="rounded-xl bg-seller-danger-50 border border-seller-danger-200 p-3 text-sm text-seller-danger-800 leading-relaxed">
                    <strong className="break-words">{item.name}</strong> will be permanently removed. This action cannot be undone.
                </div>
                <div>
                    <label className="block text-xs font-bold text-seller-text uppercase tracking-wider mb-1.5">Reason (optional)</label>
                    <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} placeholder="Why is this being hard-deleted? (audit trail)" className={cx(inputCls(false), "resize-none")} disabled={loading} />
                </div>
                <div>
                    <label className="block text-xs font-bold text-seller-text uppercase tracking-wider mb-1.5">
                        Type <code className="font-mono text-seller-danger-700">{HARD_DELETE_PHRASE}</code> to confirm
                    </label>
                    <input type="text" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={HARD_DELETE_PHRASE} autoFocus spellCheck={false} autoComplete="off" className={cx(inputCls(false), "font-mono")} disabled={loading} />
                </div>
                {error && <p className="text-xs text-seller-danger-600 font-medium">{error}</p>}
            </div>
        </Modal>
    );
}

function Toast({ toast, onClose }) {
    useEffect(() => {
        if (!toast) return;
        const t = setTimeout(onClose, toast.duration || 3500);
        return () => clearTimeout(t);
    }, [toast, onClose]);

    if (!toast) return null;
    const toneMap = { success: "bg-seller-emerald-600", error: "bg-seller-danger-600", info: "bg-seller-sapphire-600" };

    return createPortal(
        <div className="fixed top-4 right-4 left-4 sm:left-auto z-[110] flex justify-end pointer-events-none">
            <div className={cx("pointer-events-auto w-full sm:max-w-sm rounded-2xl px-4 py-3 text-white shadow-seller-lg animate-toast-in flex items-start gap-3", toneMap[toast.type] || toneMap.info)} role="status">
                <Icon name={toast.type === "error" ? "alert" : "check"} className="h-5 w-5 mt-0.5 shrink-0" />
                <div className="flex-1 text-sm font-medium">{toast.message}</div>
                <button onClick={onClose} className="opacity-80 hover:opacity-100 transition-opacity"><Icon name="x" className="h-4 w-4" /></button>
            </div>
        </div>, document.body
    );
}

/* =========================================================
   UI COMPONENTS
========================================================= */

function Pagination({ page, totalPages, onChange, totalItems, pageSize, onPageSizeChange }) {
    const from = totalItems === 0 ? 0 : (page - 1) * pageSize + 1;
    const to = Math.min(page * pageSize, totalItems);
    const pages = pageRange(page, totalPages);

    return (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-3 sm:px-4 py-3 border-t border-seller-border-light bg-seller-ivory rounded-b-2xl">
            <div className="text-xs sm:text-sm text-seller-muted text-center sm:text-left">
                Showing <span className="font-semibold text-seller-text">{from}</span>–<span className="font-semibold text-seller-text">{to}</span> of <span className="font-semibold text-seller-text">{totalItems}</span>
            </div>
            <div className="flex items-center justify-center gap-2 flex-wrap">
                <select value={pageSize} onChange={(e) => onPageSizeChange(Number(e.target.value))} className="rounded-lg border border-seller-border bg-white px-2.5 py-1.5 text-xs font-semibold text-seller-text focus:outline-none">
                    {PAGE_SIZES.map((n) => <option key={n} value={n}>{n} / page</option>)}
                </select>
                <button type="button" onClick={() => onChange(Math.max(1, page - 1))} disabled={page <= 1} className="rounded-lg border border-seller-border bg-white p-2 text-seller-text hover:bg-seller-surface-hover disabled:opacity-40"><Icon name="chevronLeft" className="h-4 w-4" /></button>
                <div className="hidden sm:flex items-center gap-1">
                    {pages.map((p, i) => p === "…" ? <span key={`e${i}`} className="px-2 text-xs text-seller-muted">…</span> : (
                        <button key={p} type="button" onClick={() => onChange(p)} className={cx("min-w-[34px] rounded-lg px-2 py-1.5 text-xs font-bold", p === page ? "bg-seller-navy text-white" : "bg-white border text-seller-text hover:bg-seller-surface-hover")}>{p}</button>
                    ))}
                </div>
                <button type="button" onClick={() => onChange(Math.min(totalPages, page + 1))} disabled={page >= totalPages} className="rounded-lg border border-seller-border bg-white p-2 text-seller-text hover:bg-seller-surface-hover disabled:opacity-40"><Icon name="chevronRight" className="h-4 w-4" /></button>
            </div>
        </div>
    );
}

function LevelTabs({ active, onChange, counts }) {
    return (
        <div className="flex gap-1 overflow-x-auto no-scrollbar rounded-xl border border-seller-border bg-seller-surface-soft p-1">
            {LEVELS.map((lvl) => {
                const isActive = active === lvl.num;
                const count = lvl.num === null ? counts.all : counts[lvl.num] ?? 0;
                return (
                    <button key={lvl.key} type="button" onClick={() => onChange(lvl.num)} className={cx("relative flex items-center gap-2 whitespace-nowrap rounded-lg px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold transition-all", isActive ? "bg-seller-navy text-white shadow-seller-sm" : "text-seller-text-secondary hover:bg-white")}>
                        <span>{lvl.label}</span>
                        <span className={cx("inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 text-[10px] font-bold", isActive ? "bg-seller-gold text-seller-navy-deep" : "bg-seller-gray-200 text-seller-gray-700")}>{count}</span>
                    </button>
                );
            })}
        </div>
    );
}

function ViewSwitcher({ view, onChange }) {
    const options = [{ key: "table", icon: "list" }, { key: "grid", icon: "grid" }, { key: "tree", icon: "tree" }];
    return (
        <div className="flex rounded-xl border border-seller-border bg-seller-surface-soft p-1">
            {options.map((o) => (
                <button key={o.key} type="button" onClick={() => onChange(o.key)} className={cx("rounded-lg p-2 transition-colors", view === o.key ? "bg-white text-seller-navy shadow-seller-xs" : "text-seller-muted hover:text-seller-text")} title={o.key + " view"}>
                    <Icon name={o.icon} className="h-4 w-4" />
                </button>
            ))}
        </div>
    );
}

function ListModeToggle({ mode, onChange, deletedCount, disabled }) {
    return (
        <div className="flex rounded-xl border border-seller-border bg-seller-surface-soft p-1">
            <button
                type="button"
                onClick={() => onChange("active")}
                disabled={disabled}
                className={cx(
                    "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                    mode === "active"
                        ? "bg-white text-seller-navy shadow-seller-xs"
                        : "text-seller-muted hover:text-seller-text",
                    disabled && "opacity-50"
                )}
            >
                Active
            </button>
            <button
                type="button"
                onClick={() => onChange("deleted")}
                disabled={disabled}
                className={cx(
                    "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                    mode === "deleted"
                        ? "bg-white text-seller-danger-700 shadow-seller-xs"
                        : "text-seller-muted hover:text-seller-text",
                    disabled && "opacity-50"
                )}
            >
                <Icon name="trash" className="h-3.5 w-3.5" />
                Deleted
                {deletedCount > 0 && (
                    <span className="inline-flex min-w-[18px] items-center justify-center rounded-full bg-seller-danger-100 px-1 text-[10px] font-bold text-seller-danger-700">
                        {deletedCount}
                    </span>
                )}
            </button>
        </div>
    );
}

function StatCard({ label, value, tone, icon, delay = 0 }) {
    const toneMap = {
        navy: "from-seller-navy to-seller-navy-light text-white",
        gold: "from-seller-gold to-seller-gold-light text-seller-navy-deep",
        sapphire: "from-seller-sapphire-500 to-seller-sapphire-600 text-white",
        emerald: "from-seller-emerald-500 to-seller-emerald-600 text-white",
    };
    return (
        <div className={cx("relative overflow-hidden rounded-2xl p-4 sm:p-5 shadow-seller-sm bg-gradient-to-br animate-seller-fade-up", toneMap[tone])} style={{ animationDelay: `${delay}ms` }}>
            <div className="flex items-center justify-between">
                <div><div className="text-[11px] font-bold uppercase tracking-wider opacity-80">{label}</div><div className="mt-1 text-2xl font-extrabold">{value}</div></div>
                <div className="rounded-xl bg-white/20 p-2.5"><Icon name={icon} className="h-5 w-5" /></div>
            </div>
        </div>
    );
}

/* =========================================================
   SKELETONS & STATES
========================================================= */

function SkeletonRow() {
    return (
        <tr className="animate-pulse">
            <td className="px-3 py-3"><div className="h-10 w-10 rounded-lg bg-seller-gray-200" /></td>
            <td className="px-3 py-3"><div className="h-4 w-40 rounded bg-seller-gray-200" /><div className="mt-2 h-3 w-64 rounded bg-seller-gray-200" /></td>
            <td className="px-3 py-3"><div className="h-5 w-24 rounded-full bg-seller-gray-200" /></td>
            <td className="px-3 py-3"><div className="h-5 w-20 rounded-full bg-seller-gray-200" /></td>
        </tr>
    );
}

function EmptyState({ onAdd, hasFilter, mode = "active" }) {
    const isDeleted = mode === "deleted";
    return (
        <div className="flex flex-col items-center justify-center py-16 px-6 text-center animate-seller-fade-in">
            <div className="rounded-3xl bg-gradient-to-br from-seller-navy-soft to-seller-gold-50 p-6 mb-5">
                <Icon name={isDeleted ? "trash" : "layers"} className="h-10 w-10 text-seller-navy" />
            </div>
            <h3 className="text-lg font-bold text-seller-text">
                {isDeleted
                    ? "Trash is empty"
                    : hasFilter
                    ? "No categories match your filters"
                    : "No categories yet"}
            </h3>
            <p className="mt-2 text-sm text-seller-muted max-w-md">
                {isDeleted
                    ? "Soft-deleted categories will appear here."
                    : hasFilter
                    ? "Try adjusting the tab or search."
                    : "Create your first category to get started."}
            </p>
            {!hasFilter && !isDeleted && (
                <button type="button" onClick={onAdd} disabled={!onAdd} className="mt-6 inline-flex items-center gap-2 rounded-xl bg-seller-navy px-5 py-2.5 text-sm font-bold text-white hover:bg-seller-navy-light disabled:opacity-50">
                    <Icon name="plus" className="h-4 w-4" /> Add Category
                </button>
            )}
        </div>
    );
}

function ErrorState({ error, onRetry }) {
    return (
        <div className="flex flex-col items-center justify-center py-16 text-center animate-seller-fade-in">
            <div className="rounded-3xl bg-seller-danger-50 p-6 mb-5"><Icon name="alert" className="h-10 w-10 text-seller-danger-600" /></div>
            <h3 className="text-lg font-bold text-seller-text">Couldn&apos;t load categories</h3>
            <p className="mt-2 text-sm text-seller-muted max-w-md">{error?.message || "Something went wrong."}</p>
            {error?.code && <p className="mt-1 text-[11px] text-seller-muted opacity-70">{error.code}</p>}
            <button type="button" onClick={onRetry} className="mt-6 inline-flex items-center gap-2 rounded-xl bg-seller-navy px-5 py-2.5 text-sm font-bold text-white"><Icon name="restore" className="h-4 w-4" /> Retry</button>
        </div>
    );
}

/* =========================================================
   ROW & CARD & TREE
========================================================= */

function ActionGroup({ item, canDelete, onEdit, onToggleLock, onToggleActive, onDelete, onRestore, onHardDelete, disabled, compact = false }) {
    const locked = !!item.isLocked;
    const deleted = !!(item.deletedAt || item.deleted_at);
    const p = compact ? "p-1.5" : "p-2";

    return (
        <div className="inline-flex items-center gap-0.5">
            {!deleted && (
                <>
                    <button type="button" onClick={() => !locked && onEdit(item)} disabled={locked || disabled} className={cx(p, "rounded-lg hover:bg-seller-navy-soft disabled:opacity-40")} title="Edit">
                        <Icon name="edit" className="h-4 w-4" />
                    </button>
                    <button type="button" onClick={() => onToggleLock(item)} disabled={disabled} className={cx(p, "rounded-lg hover:bg-seller-warning-100 text-seller-warning-700 disabled:opacity-40")} title={locked ? "Unlock" : "Lock"}>
                        <Icon name={locked ? "unlock" : "lock"} className="h-4 w-4" />
                    </button>
                    <button type="button" onClick={() => onToggleActive(item)} disabled={disabled} className={cx(p, "rounded-lg hover:bg-seller-sapphire-100 text-seller-sapphire-700 disabled:opacity-40")} title={item.isActive ? "Deactivate" : "Activate"}>
                        <Icon name="power" className="h-4 w-4" />
                    </button>
                </>
            )}
            {deleted ? (
                <>
                    <button type="button" onClick={() => onRestore(item)} disabled={disabled} className={cx(p, "rounded-lg text-seller-emerald-600 hover:bg-seller-emerald-100 disabled:opacity-40")} title="Restore">
                        <Icon name="restore" className="h-4 w-4" />
                    </button>
                    {canDelete && (
                        <button type="button" onClick={() => onHardDelete(item)} disabled={disabled} className={cx(p, "rounded-lg text-seller-danger-600 hover:bg-seller-danger-50 disabled:opacity-40")} title="Permanently delete">
                            <Icon name="alert" className="h-4 w-4" />
                        </button>
                    )}
                </>
            ) : canDelete ? (
                <button type="button" onClick={() => !locked && onDelete(item)} disabled={locked || disabled} className={cx(p, "rounded-lg text-seller-danger-600 hover:bg-seller-danger-50 disabled:opacity-40")} title="Soft delete">
                    <Icon name="trash" className="h-4 w-4" />
                </button>
            ) : null}
        </div>
    );
}

function CategoryRow({ item, parentName, index, canDelete, disabled, onEdit, onToggleLock, onToggleActive, onDelete, onRestore, onHardDelete }) {
    const deleted = !!(item.deletedAt || item.deleted_at);

    return (
        <tr className="group border-b border-seller-border-light last:border-0 hover:bg-seller-surface-hover/60 animate-seller-fade-in" style={{ animationDelay: `${index * 25}ms` }}>
            <td className="px-3 py-3"><Thumbnail item={item} /></td>
            <td className="px-3 py-3 min-w-[220px]">
                <div className={cx("font-bold text-sm truncate", deleted ? "text-seller-muted line-through" : "text-seller-text")}>{item.name}</div>
                {parentName && <div className="text-[11px] text-seller-muted mt-1 flex items-center gap-1"><Icon name="folder" className="h-3 w-3" /> in {parentName}</div>}
            </td>
            <td className="px-3 py-3 whitespace-nowrap"><LevelBadge level={item.level} /></td>
            <td className="px-3 py-3 whitespace-nowrap"><StatusBadge item={item} /></td>
            <td className="px-3 py-3 text-right">
                <ActionGroup
                    item={item}
                    canDelete={canDelete}
                    onEdit={onEdit}
                    onToggleLock={onToggleLock}
                    onToggleActive={onToggleActive}
                    onDelete={onDelete}
                    onRestore={onRestore}
                    onHardDelete={onHardDelete}
                    disabled={disabled}
                />
            </td>
        </tr>
    );
}

function CategoryCard({ item, parentName, index, canDelete, disabled, onEdit, onToggleLock, onToggleActive, onDelete, onRestore, onHardDelete }) {
    const deleted = !!(item.deletedAt || item.deleted_at);

    return (
        <article className="group relative rounded-2xl border border-seller-border bg-white p-4 shadow-seller-xs hover:shadow-seller-md hover:border-seller-gold-300 transition-all animate-seller-card-in" style={{ animationDelay: `${index * 30}ms` }}>
            <div className="flex gap-3">
                <Thumbnail item={item} size="lg" />
                <div className="min-w-0 flex-1">
                    <h3 className={cx("font-bold text-sm truncate", deleted ? "text-seller-muted line-through" : "text-seller-text")}>{item.name}</h3>
                    {parentName && <div className="text-[11px] text-seller-muted truncate">in {parentName}</div>}
                </div>
            </div>
            <div className="mt-3 flex gap-1.5"><LevelBadge level={item.level} /><StatusBadge item={item} /></div>
            <div className="mt-3 pt-3 border-t border-seller-border-light flex justify-between items-center gap-2">
                <span className="text-[11px] text-seller-muted">
                    {formatDate(pickDate(item.createdAt, item.created_at))}
                </span>
                <ActionGroup
                    item={item}
                    canDelete={canDelete}
                    onEdit={onEdit}
                    onToggleLock={onToggleLock}
                    onToggleActive={onToggleActive}
                    onDelete={onDelete}
                    onRestore={onRestore}
                    onHardDelete={onHardDelete}
                    disabled={disabled}
                    compact
                />
            </div>
        </article>
    );
}

function TreeNode({ node, depth, expanded, onToggle, highlight, canDelete, disabled, onEdit, onToggleLock, onToggleActive, onDelete, onRestore, onHardDelete }) {
    const hasChildren = node.children && node.children.length > 0;
    const isExpanded = expanded.has(node.id);
    const deleted = !!(node.deletedAt || node.deleted_at);

    return (
        <li className="relative">
            {depth > 0 && <span aria-hidden="true" className="absolute left-0 top-0 bottom-0 w-px bg-seller-border" style={{ left: `${depth * 22}px` }} />}
            <div className={cx("group flex items-center gap-2 rounded-xl border border-transparent px-2 py-2 transition-colors hover:bg-seller-surface-hover/60", highlight && "bg-seller-gold-50/60")} style={{ marginLeft: `${depth * 22}px` }}>
                <button type="button" onClick={() => hasChildren && onToggle(node.id)} disabled={!hasChildren} className={cx("flex h-6 w-6 items-center justify-center rounded-md", hasChildren ? "text-seller-navy hover:bg-seller-navy-soft" : "text-seller-text-faint")}>
                    {hasChildren ? <Icon name={isExpanded ? "chevronDown" : "chevronRight"} className="h-4 w-4" /> : <span className="inline-block h-1.5 w-1.5 rounded-full bg-seller-border-medium" />}
                </button>
                <Thumbnail item={node} size="sm" />
                <div className="min-w-0 flex-1">
                    <span className={cx("truncate font-semibold text-sm", deleted ? "text-seller-muted line-through" : "text-seller-text")}>{node.name}</span>
                </div>
                <div className="hidden sm:flex items-center gap-1.5"><LevelBadge level={node.level} /><StatusBadge item={node} /></div>
                <ActionGroup
                    item={node}
                    canDelete={canDelete}
                    onEdit={onEdit}
                    onToggleLock={onToggleLock}
                    onToggleActive={onToggleActive}
                    onDelete={onDelete}
                    onRestore={onRestore}
                    onHardDelete={onHardDelete}
                    disabled={disabled}
                    compact
                />
            </div>
            {hasChildren && isExpanded && (
                <ul className="mt-1 space-y-1">
                    {node.children.map((child) => (
                        <TreeNode
                            key={child.id}
                            node={child}
                            depth={depth + 1}
                            expanded={expanded}
                            onToggle={onToggle}
                            highlight={highlight}
                            canDelete={canDelete}
                            disabled={disabled}
                            onEdit={onEdit}
                            onToggleLock={onToggleLock}
                            onToggleActive={onToggleActive}
                            onDelete={onDelete}
                            onRestore={onRestore}
                            onHardDelete={onHardDelete}
                        />
                    ))}
                </ul>
            )}
        </li>
    );
}

/* =========================================================
   FORM PRIMITIVES
========================================================= */

function FormField({ label, hint, error, children }) {
    return (
        <div className="space-y-1.5">
            <label className="block text-xs font-bold text-seller-text uppercase tracking-wider">{label}</label>
            {children}
            {error ? <p className="text-xs text-seller-danger-600 font-medium">{error}</p> : hint ? <div className="text-xs text-seller-muted">{hint}</div> : null}
        </div>
    );
}

function inputCls(hasError) {
    return cx(
        "w-full rounded-xl border px-3 py-2.5 text-sm text-seller-text bg-white transition-colors focus:outline-none focus:ring-2 focus:ring-seller-gold-500/40 focus:border-seller-gold-500",
        hasError ? "border-seller-danger-400" : "border-seller-border hover:border-seller-border-medium"
    );
}

/* =========================================================
   IMAGE FIELD
========================================================= */

function ImageField({ file, url, onFileChange, onUrlChange, onRemove, error, disabled }) {
    const fileRef = useRef(null);
    const [dragging, setDragging] = useState(false);
    const [previewBroken, setPreviewBroken] = useState(false);
    const [blobUrl, setBlobUrl] = useState("");

    useEffect(() => {
        if (!file) { setBlobUrl(""); return; }
        const u = URL.createObjectURL(file);
        setBlobUrl(u);
        return () => URL.revokeObjectURL(u);
    }, [file]);

    useEffect(() => setPreviewBroken(false), [file, url]);

    const previewSrc = blobUrl || imageUrl(url) || "";
    const hasImage = !!previewSrc;

    const handleFile = (f) => {
        if (!f) return;
        if (f.type && !f.type.startsWith("image/")) return;
        if (f.size > MAX_IMAGE_BYTES) return;
        onFileChange(f);
    };

    const clearAll = () => {
        onFileChange(null);
        onUrlChange("");
        if (onRemove) onRemove();
    };

    return (
        <div className="space-y-2">
            {hasImage && (
                <div className="flex items-center gap-3 rounded-xl border border-seller-border bg-seller-surface-soft p-2.5">
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg border bg-seller-navy-soft">
                        {previewBroken ? <div className="flex h-full w-full items-center justify-center"><Icon name="image" className="h-5 w-5" /></div> : (
                            <img src={previewSrc} alt="" className="h-full w-full object-cover" onError={() => setPreviewBroken(true)} />
                        )}
                    </div>
                    <div className="min-w-0 flex-1 truncate text-xs font-semibold">
                        {file?.name || url || "Image"}
                    </div>
                    <button type="button" onClick={clearAll} disabled={disabled} className="p-1.5 text-seller-danger-600 hover:bg-seller-danger-50"><Icon name="x" className="h-4 w-4" /></button>
                </div>
            )}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[auto_1fr]">
                <div
                    onDrop={(e) => { e.preventDefault(); setDragging(false); if (!disabled) handleFile(e.dataTransfer?.files?.[0]); }}
                    onDragOver={(e) => { e.preventDefault(); if (!disabled) setDragging(true); }}
                    onDragLeave={() => setDragging(false)}
                    className={cx("flex items-center justify-center rounded-xl border-2 border-dashed px-4 py-3 transition-colors", dragging ? "border-seller-gold-500 bg-seller-gold-50" : "border-seller-border-medium bg-white")}
                >
                    <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" onChange={(e) => handleFile(e.target.files?.[0])} disabled={disabled} />
                    <button type="button" onClick={() => !disabled && fileRef.current?.click()} disabled={disabled} className="inline-flex items-center gap-2 text-sm font-semibold text-seller-navy">
                        <Icon name="upload" className="h-4 w-4" /> Choose file
                    </button>
                </div>
                <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold uppercase text-seller-muted">or</span>
                    <input type="text" value={url} onChange={(e) => !disabled && onUrlChange(e.target.value)} placeholder="Paste an image URL" className={inputCls(false)} disabled={disabled} />
                </div>
            </div>
            {error ? <p className="text-xs text-seller-danger-600">{error}</p> : <p className="text-[11px] text-seller-muted">Files are sent as real multipart uploads and optimized server-side.</p>}
        </div>
    );
}

/* =========================================================
   FORM MODAL
========================================================= */

const EMPTY_FORM = { name: "", description: "", parentId: "", imageUrl: "", imageFile: null, imageRemoved: false, isActive: true, isLocked: false };

function CategoryFormModal({ open, onClose, onSubmit, mode, editing, allItems, submitting }) {
    const [form, setForm] = useState(EMPTY_FORM);
    const [errors, setErrors] = useState({});
    const [imageError, setImageError] = useState(null);
    const [shake, setShake] = useState(false);

    const submittingRef = useRef(false);

    useEffect(() => {
        if (!open) return;
        if (mode === "edit" && editing) {
            setForm({
                name: editing.name || "",
                description: editing.description || "",
                parentId: editing.parentId || "",
                imageUrl: editing.image || "",
                imageFile: null,
                imageRemoved: false,
                isActive: editing.isActive !== false,
                isLocked: !!editing.isLocked,
            });
        } else {
            setForm({ ...EMPTY_FORM });
        }
        setErrors({}); setImageError(null); setShake(false); submittingRef.current = false;
    }, [open, mode, editing]);

    const handleClose = () => { if (!submitting) onClose(); };

    const sortedParents = useMemo(() => {
        const list = (allItems || []).filter((c) => c.level < 2 && c.id !== editing?.id);
        const tree = buildTree(list);
        const flat = [];
        const flatten = (nodes, depth) => {
            for (const n of nodes) {
                flat.push({ ...n, _depth: depth });
                if (n.children) flatten(n.children, depth + 1);
            }
        };
        flatten(tree, 0);
        return flat;
    }, [allItems, editing]);

    const selectedParent = useMemo(() => (allItems || []).find((c) => c.id === form.parentId) || null, [allItems, form.parentId]);
    const derivedLevel = form.parentId ? (selectedParent?.level ?? 0) + 1 : 0;

    const handleFileChange = (file) => {
        if (!file) { setForm((f) => ({ ...f, imageFile: null })); return; }
        if (file.type && !file.type.startsWith("image/")) { setImageError("Select an image file."); return; }
        if (file.size > MAX_IMAGE_BYTES) { setImageError(`Max ${MAX_IMAGE_MB} MB.`); return; }
        setImageError(null);
        setForm((f) => ({ ...f, imageFile: file, imageRemoved: false }));
    };

    const handleSubmit = async (e) => {
        e?.preventDefault();
        if (submittingRef.current || submitting) return;

        const nextErrors = {};
        if (!form.name.trim()) nextErrors.name = "Name is required.";
        if (derivedLevel > 2) nextErrors.parentId = "Max depth is level 2.";

        if (Object.keys(nextErrors).length > 0) {
            setErrors(nextErrors); setShake(true); setTimeout(() => setShake(false), 500);
            return;
        }

        submittingRef.current = true;
        try {
            await onSubmit({
                name: form.name.trim(),
                description: form.description.trim() || "",
                parentId: form.parentId || "",
                imageFile: form.imageFile,
                imageUrl: form.imageUrl.trim(),
                imageRemoved: form.imageRemoved,
                isActive: !!form.isActive,
                isLocked: !!form.isLocked,
                isEdit: mode === "edit",
            });
        } finally {
            submittingRef.current = false;
        }
    };

    return (
        <Modal
            open={open}
            onClose={handleClose}
            title={mode === "edit" ? "Edit Category" : "New Category"}
            description="Create a category, subcategory, or sub-subcategory by choosing its parent."
            size="lg"
            footer={
                <>
                    <button type="button" onClick={handleClose} disabled={submitting} className="rounded-xl border bg-white px-4 py-2.5 text-sm font-semibold hover:bg-seller-surface-hover">Cancel</button>
                    <button type="button" onClick={handleSubmit} disabled={submitting} className="rounded-xl bg-seller-navy px-5 py-2.5 text-sm font-bold text-white shadow-seller-button hover:bg-seller-navy-light disabled:opacity-50">
                        {submitting ? "Saving…" : mode === "edit" ? "Save Changes" : `Create ${LEVEL_LABEL[derivedLevel]}`}
                    </button>
                </>
            }
        >
            <form onSubmit={handleSubmit} className={cx("space-y-4", shake && "animate-seller-shake")}>
                <FormField label="Name" error={errors.name}>
                    <input type="text" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} className={inputCls(!!errors.name)} autoFocus disabled={submitting} />
                </FormField>

                <FormField label="Description" hint="Optional. Max 2000 characters.">
                    <textarea value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} rows={3} maxLength={2000} className={cx(inputCls(false), "resize-none")} disabled={submitting} />
                </FormField>

                <FormField
                    label="Parent"
                    hint={form.parentId ? `Will be created inside "${selectedParent?.name}".` : "Will be created at the root."}
                    error={errors.parentId}
                >
                    <select value={form.parentId} onChange={(e) => setForm((f) => ({ ...f, parentId: e.target.value }))} className={inputCls(!!errors.parentId)} disabled={submitting}>
                        <option value="">— None · Root category (Level 0) —</option>
                        {sortedParents.map((p) => (
                            <option key={p.id} value={p.id}>
                                {"\u00A0\u00A0\u00A0\u00A0".repeat(p._depth)}
                                {p._depth > 0 ? "└─ " : ""}
                                {p.name} ({LEVEL_LABEL[p.level]})
                            </option>
                        ))}
                    </select>
                </FormField>

                <FormField label="Image">
                    <ImageField
                        file={form.imageFile}
                        url={form.imageUrl}
                        onFileChange={handleFileChange}
                        onUrlChange={(u) => setForm((f) => ({ ...f, imageUrl: u, imageFile: null, imageRemoved: !u }))}
                        onRemove={() => setForm((f) => ({ ...f, imageRemoved: true }))}
                        error={imageError}
                        disabled={submitting}
                    />
                </FormField>

                <div className="grid grid-cols-2 gap-3">
                    <label className="flex items-center gap-3 rounded-xl border px-3 py-2.5 cursor-pointer hover:bg-seller-surface-hover">
                        <input type="checkbox" checked={form.isActive} onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))} className="h-4 w-4 accent-seller-navy" disabled={submitting} />
                        <div><div className="text-sm font-semibold">Active</div><div className="text-[11px] text-seller-muted">Visible in storefront</div></div>
                    </label>
                    {mode === "edit" && (
                        <label className="flex items-center gap-3 rounded-xl border px-3 py-2.5 cursor-pointer hover:bg-seller-surface-hover">
                            <input type="checkbox" checked={form.isLocked} onChange={(e) => setForm((f) => ({ ...f, isLocked: e.target.checked }))} className="h-4 w-4 accent-seller-navy" disabled={submitting} />
                            <div><div className="text-sm font-semibold">Lock</div><div className="text-[11px] text-seller-muted">Prevent edits & deletions</div></div>
                        </label>
                    )}
                </div>
            </form>
        </Modal>
    );
}

/* =========================================================
   MAIN PAGE
========================================================= */

export default function AdminCategories() {
    const isSuperAdmin = useSelector(selectIsSuperAdmin);
    const accessToken = useSelector(selectAccessToken);
    const { socket } = useSocket();

    const [listMode, setListMode] = useState("active"); // "active" | "deleted"

    const [items, setItems] = useState([]);
    const [listStatus, setListStatus] = useState("idle");
    const [listError, setListError] = useState(null);
    const [deletedCount, setDeletedCount] = useState(0);

    const abortRef = useRef(null);
    const requestIdRef = useRef(0);

    const [activeLevel, setActiveLevel] = useState(null);
    const [view, setView] = useState("table");
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(20);

    const [expanded, setExpanded] = useState(() => new Set());
    const [formState, setFormState] = useState(null);
    const [confirmState, setConfirmState] = useState(null);
    const [hardDeleteState, setHardDeleteState] = useState(null);
    const [toast, setToast] = useState(null);
    const [submittingForm, setSubmittingForm] = useState(false);
    const [pendingAction, setPendingAction] = useState(false);

    const showToast = useCallback((type, message, duration) => {
        setToast({ type, message, duration });
    }, []);

    /* ---------------- Data loading ---------------- */
    const loadItems = useCallback(async (mode = listMode) => {
        if (abortRef.current) {
            try { abortRef.current.abort(); } catch { /* ignore */ }
        }
        const controller =
            typeof AbortController !== "undefined"
                ? new AbortController()
                : null;
        abortRef.current = controller;
        const myRequestId = ++requestIdRef.current;

        setListStatus("loading");
        setListError(null);

        try {
            /* Both helpers return a flat array of items thanks to the fix. */
            const items = mode === "deleted"
                ? await categoryApi.listAllDeleted(
                      {},
                      {
                          pageSize: SERVER_PAGE_SIZE,
                          maxPages: MAX_LIST_PAGES,
                          signal: controller?.signal,
                      }
                  )
                : await categoryApi.listAll(
                      {},
                      {
                          pageSize: SERVER_PAGE_SIZE,
                          maxPages: MAX_LIST_PAGES,
                          signal: controller?.signal,
                      }
                  );

            if (myRequestId !== requestIdRef.current) return;
            if (controller?.signal.aborted) return;

            setItems(items);
            setListStatus("succeeded");

            /* Opportunistic: refresh deleted count */
            if (mode === "active") {
                try {
                    const deletedCountRes = await categoryApi.getDeletedCategories(
                        { page: 1, limit: 1 },
                        { signal: controller?.signal }
                    );
                    if (
                        myRequestId === requestIdRef.current &&
                        !controller?.signal.aborted
                    ) {
                        const total =
                            deletedCountRes?.meta?.total ??
                            deletedCountRes?.items?.length ??
                            0;
                        setDeletedCount(Number(total) || 0);
                    }
                } catch {
                    /* non-fatal */
                }
            }
        } catch (err) {
            if (err?.code === "REQUEST_CANCELLED") return;
            if (err?.name === "CanceledError") return;
            if (myRequestId !== requestIdRef.current) return;

            setListStatus("failed");
            setListError(err);

            if (items.length > 0) {
                showToast("error", "Failed to refresh list. Data may be stale.");
            }
        }
    }, [listMode, items.length, showToast]);

    useEffect(() => {
        loadItems(listMode);
        return () => {
            if (abortRef.current) {
                try { abortRef.current.abort(); } catch { /* ignore */ }
            }
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [listMode, accessToken]);

    useEffect(() => {
        if (!socket) return undefined;

        const categoryEvents = [
            "category:created",
            "category:updated",
            "category:deleted",
            "category:restored",
            "category:bulk_restored",
            "category:reordered",
            "category:hard_deleted",
            "category:locked",
            "category:unlocked",
            "category:activated",
            "category:deactivated",
        ];
        const refreshCategories = () => loadItems(listMode);

        categoryEvents.forEach((event) => socket.on(event, refreshCategories));
        return () => {
            categoryEvents.forEach((event) => socket.off(event, refreshCategories));
        };
    }, [socket, listMode, loadItems]);

    useEffect(() => {
        setActiveLevel(null);
        setSearch("");
        setPage(1);
        setExpanded(new Set());
    }, [listMode]);

    const filtered = useMemo(() => {
        let arr = items;
        if (activeLevel !== null) arr = arr.filter((c) => c.level === activeLevel);
        if (search.trim()) {
            const q = search.trim().toLowerCase();
            arr = arr.filter((c) => (c.name || "").toLowerCase().includes(q));
        }
        return arr;
    }, [items, activeLevel, search]);

    const tree = useMemo(() => {
        const full = buildTree(items);
        return search.trim() ? filterTreeByQuery(full, search.trim()) : full;
    }, [items, search]);

    useEffect(() => {
        if (view === "tree" && (search.trim() || expanded.size === 0)) {
            setExpanded(collectExpandableIds(tree));
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [view, search, tree.length]);

    const toggleNode = useCallback((id) => {
        setExpanded((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id); else next.add(id);
            return next;
        });
    }, []);

    const counts = useMemo(() => ({
        all: items.length,
        0: items.filter((c) => c.level === 0).length,
        1: items.filter((c) => c.level === 1).length,
        2: items.filter((c) => c.level === 2).length,
    }), [items]);

    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    const safePage = Math.min(page, totalPages);
    const pagedItems = useMemo(
        () => filtered.slice((safePage - 1) * pageSize, safePage * pageSize),
        [filtered, safePage, pageSize]
    );
    useEffect(() => { setPage(1); }, [activeLevel, search, pageSize]);

    const parentById = useMemo(() => {
        const map = new Map();
        for (const c of items) map.set(c.id, c);
        return map;
    }, [items]);

    const isInitialLoading = listStatus === "loading" && items.length === 0;
    const isRefreshing = listStatus === "loading" && items.length > 0;
    const isError = listStatus === "failed" && items.length === 0;
    const isMutating = submittingForm || pendingAction;

    const isEmpty = listStatus !== "loading" && filtered.length === 0;
    const hasFilter = activeLevel !== null || search.trim().length > 0;

    const openCreate = () => { if (!isMutating && listMode === "active") setFormState({ mode: "create" }); };
    const openEdit = (item) => { if (!isMutating) setFormState({ mode: "edit", editing: item }); };
    const closeForm = () => { if (!isMutating) setFormState(null); };

    const handleSubmit = useCallback(async (payload) => {
        const isEdit = !!payload.isEdit && formState?.editing;

        setSubmittingForm(true);
        try {
            const sendMultipart = Boolean(payload.imageFile);
            let body;

            if (sendMultipart) {
                body = new FormData();
                body.append("name", payload.name);
                body.append("description", payload.description || "");
                body.append("parentId", payload.parentId || "");
                body.append("isActive", payload.isActive ? "true" : "false");
                if (isEdit) {
                    body.append("isLocked", payload.isLocked ? "true" : "false");
                }
                body.append(
                    "image",
                    payload.imageFile,
                    payload.imageFile.name || "category.webp"
                );
            } else {
                body = {
                    name: payload.name,
                    description: payload.description || "",
                    parentId: payload.parentId || null,
                    isActive: payload.isActive,
                };
                if (isEdit) {
                    body.isLocked = payload.isLocked;
                    if (payload.imageRemoved) body.image = null;
                    else if (payload.imageUrl) body.image = payload.imageUrl;
                } else if (payload.imageUrl) {
                    body.image = payload.imageUrl;
                }
            }

            if (isEdit) {
                await categoryApi.update(formState.editing.id, body);
            } else {
                await categoryApi.create(body);
            }

            showToast("success", isEdit ? "Category updated." : "Category created.");
            setFormState(null);
            await loadItems(listMode);
        } catch (err) {
            const suffix = err?.code ? ` [${err.code}]` : "";
            showToast("error", (err?.message || "Could not save the category.") + suffix);
        } finally {
            setSubmittingForm(false);
        }
    }, [formState, listMode, loadItems, showToast]);

    const handleDelete = useCallback(async () => {
        if (!confirmState?.item) return;
        setPendingAction(true);
        try {
            await categoryApi.remove(confirmState.item.id);
            showToast("success", "Category moved to trash.");
            setConfirmState(null);
            await loadItems(listMode);
        } catch (err) {
            const suffix = err?.code ? ` [${err.code}]` : "";
            showToast("error", (err?.message || "Error deleting.") + suffix);
        } finally {
            setPendingAction(false);
        }
    }, [confirmState, listMode, loadItems, showToast]);

    const handleRestore = useCallback(async () => {
        if (!confirmState?.item) return;
        setPendingAction(true);
        try {
            await categoryApi.restore(confirmState.item.id);
            showToast("success", "Category restored.");
            setConfirmState(null);
            await loadItems(listMode);
        } catch (err) {
            const suffix = err?.code ? ` [${err.code}]` : "";
            showToast("error", (err?.message || "Error restoring.") + suffix);
        } finally {
            setPendingAction(false);
        }
    }, [confirmState, listMode, loadItems, showToast]);

    const performAction = useCallback(async (item, action) => {
        setPendingAction(true);
        try {
            switch (action) {
                case "lock":       await categoryApi.lock(item.id); break;
                case "unlock":     await categoryApi.unlock(item.id); break;
                case "activate":   await categoryApi.activate(item.id); break;
                case "deactivate": await categoryApi.deactivate(item.id); break;
                default: throw new Error(`Unknown action: ${action}`);
            }
            const labels = {
                lock: "Category locked.",
                unlock: "Category unlocked.",
                activate: "Category activated.",
                deactivate: "Category deactivated.",
            };
            showToast("success", labels[action] || "Done.");
            await loadItems(listMode);
        } catch (err) {
            const suffix = err?.code ? ` [${err.code}]` : "";
            showToast("error", (err?.message || `Could not ${action} category.`) + suffix);
        } finally {
            setPendingAction(false);
        }
    }, [listMode, loadItems, showToast]);

    const handleToggleLock = useCallback((item) => {
        performAction(item, item.isLocked ? "unlock" : "lock");
    }, [performAction]);

    const handleToggleActive = useCallback((item) => {
        performAction(item, item.isActive ? "deactivate" : "activate");
    }, [performAction]);

    const handleHardDelete = useCallback(async ({ reason }) => {
        if (!hardDeleteState?.item) return;
        setPendingAction(true);
        try {
            await categoryApi.hardDelete(hardDeleteState.item.id, { reason });
            showToast("success", "Category permanently deleted.");
            setHardDeleteState(null);
            await loadItems(listMode);
        } catch (err) {
            const suffix = err?.code ? ` [${err.code}]` : "";
            showToast("error", (err?.message || "Could not hard-delete category.") + suffix);
        } finally {
            setPendingAction(false);
        }
    }, [hardDeleteState, listMode, loadItems, showToast]);

    return (
        <div className="min-h-screen bg-seller-cream">
            <div className="mx-auto max-w-[1600px] px-3 sm:px-4 md:px-6 lg:px-8 py-4 sm:py-6 space-y-4 sm:space-y-6">
                <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 animate-seller-fade-up">
                    <div>
                        <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-seller-gold-deep">Admin · Catalog</div>
                        <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold text-seller-text">
                            Categories
                            {listMode === "deleted" && <span className="ml-2 text-sm font-semibold text-seller-danger-600">· Trash</span>}
                        </h1>
                        <p className="mt-1 text-sm text-seller-muted">
                            {listMode === "deleted"
                                ? "Soft-deleted categories. Restore them or remove them permanently."
                                : "Manage your product hierarchy."}
                        </p>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                        <ListModeToggle
                            mode={listMode}
                            onChange={setListMode}
                            deletedCount={deletedCount}
                            disabled={isMutating}
                        />
                        {listMode === "active" && (
                            <button
                                type="button"
                                onClick={openCreate}
                                disabled={isMutating}
                                className="inline-flex items-center gap-2 rounded-xl bg-seller-navy px-5 py-2.5 text-sm font-bold text-white shadow-seller-button hover:bg-seller-navy-light disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <Icon name="plus" className="h-4 w-4" /> Add Category
                            </button>
                        )}
                    </div>
                </header>

                {listMode === "active" && (
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                        <StatCard label="Total" value={counts.all} tone="navy" icon="layers" delay={0} />
                        <StatCard label="Categories" value={counts[0]} tone="gold" icon="folder" delay={40} />
                        <StatCard label="Subcategories" value={counts[1]} tone="sapphire" icon="layers" delay={80} />
                        <StatCard label="Sub-Sub" value={counts[2]} tone="emerald" icon="layers" delay={120} />
                    </div>
                )}

                {listMode === "deleted" && (
                    <div className="rounded-2xl border border-seller-danger-200 bg-seller-danger-50 px-4 py-3 text-sm text-seller-danger-800 flex items-start gap-2">
                        <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>
                            Showing <strong>soft-deleted</strong> categories. Restore an item to send it back to the active catalog,
                            or hard-delete it to remove it permanently.
                        </span>
                    </div>
                )}

                <div className="rounded-2xl border border-seller-border bg-white shadow-seller-xs">
                    <div className="p-3 sm:p-4 space-y-3">
                        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
                            <div className="flex-1 min-w-0">
                                {view !== "tree" ? (
                                    <LevelTabs active={activeLevel} onChange={setActiveLevel} counts={counts} />
                                ) : (
                                    <div className="flex items-center gap-2">
                                        <div className="inline-flex items-center gap-2 rounded-xl border bg-seller-surface-soft px-3 py-2">
                                            <Icon name="tree" className="h-4 w-4 text-seller-navy" /><span className="text-sm font-bold">Full hierarchy</span>
                                        </div>
                                        <button type="button" onClick={() => setExpanded(collectExpandableIds(tree))} className="ml-auto text-xs font-semibold hover:underline">Expand all</button>
                                        <button type="button" onClick={() => setExpanded(new Set())} className="text-xs font-semibold hover:underline">Collapse all</button>
                                    </div>
                                )}
                            </div>
                            <div className="flex items-center gap-2">
                                <div className="relative flex-1 sm:flex-initial">
                                    <Icon name="search" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-seller-muted" />
                                    <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search…" className="w-full sm:w-64 rounded-xl border bg-seller-surface-soft pl-9 pr-3 py-2.5 text-sm" />
                                </div>
                                <ViewSwitcher view={view} onChange={setView} />
                            </div>
                        </div>
                        {isRefreshing && <div className="h-0.5 w-full bg-seller-gray-100"><div className="h-full w-1/3 bg-seller-gold animate-loading-bar" /></div>}
                    </div>

                    {isInitialLoading ? (
                        <div className="p-4">
                            <table className="w-full"><tbody>{Array.from({ length: 5 }).map((_, i) => <SkeletonRow key={i} />)}</tbody></table>
                        </div>
                    ) : isError ? (
                        <ErrorState error={listError} onRetry={() => loadItems(listMode)} />
                    ) : isEmpty ? (
                        <EmptyState
                            onAdd={listMode === "active" ? openCreate : null}
                            hasFilter={hasFilter}
                            mode={listMode}
                        />
                    ) : view === "table" ? (
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[720px] text-left text-sm">
                                <thead className="bg-seller-surface-soft border-y">
                                    <tr>
                                        <th className="px-3 py-2.5 w-14" />
                                        <th className="px-3 py-2.5">Category</th>
                                        <th className="px-3 py-2.5">Level</th>
                                        <th className="px-3 py-2.5">Status</th>
                                        <th className="px-3 py-2.5 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {pagedItems.map((item, idx) => (
                                        <CategoryRow
                                            key={item.id}
                                            item={item}
                                            index={idx}
                                            canDelete={isSuperAdmin}
                                            disabled={isMutating}
                                            parentName={item.parentId ? parentById.get(item.parentId)?.name : null}
                                            onEdit={openEdit}
                                            onToggleLock={handleToggleLock}
                                            onToggleActive={handleToggleActive}
                                            onDelete={(it) => setConfirmState({ kind: "delete", item: it })}
                                            onRestore={(it) => setConfirmState({ kind: "restore", item: it })}
                                            onHardDelete={(it) => setHardDeleteState({ item: it })}
                                        />
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : view === "grid" ? (
                        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                            {pagedItems.map((item, idx) => (
                                <CategoryCard
                                    key={item.id}
                                    item={item}
                                    index={idx}
                                    canDelete={isSuperAdmin}
                                    disabled={isMutating}
                                    parentName={item.parentId ? parentById.get(item.parentId)?.name : null}
                                    onEdit={openEdit}
                                    onToggleLock={handleToggleLock}
                                    onToggleActive={handleToggleActive}
                                    onDelete={(it) => setConfirmState({ kind: "delete", item: it })}
                                    onRestore={(it) => setConfirmState({ kind: "restore", item: it })}
                                    onHardDelete={(it) => setHardDeleteState({ item: it })}
                                />
                            ))}
                        </div>
                    ) : (
                        <ul className="p-3 space-y-1">
                            {tree.map((root) => (
                                <TreeNode
                                    key={root.id}
                                    node={root}
                                    depth={0}
                                    expanded={expanded}
                                    onToggle={toggleNode}
                                    highlight={search.length > 0}
                                    canDelete={isSuperAdmin}
                                    disabled={isMutating}
                                    onEdit={openEdit}
                                    onToggleLock={handleToggleLock}
                                    onToggleActive={handleToggleActive}
                                    onDelete={(it) => setConfirmState({ kind: "delete", item: it })}
                                    onRestore={(it) => setConfirmState({ kind: "restore", item: it })}
                                    onHardDelete={(it) => setHardDeleteState({ item: it })}
                                />
                            ))}
                        </ul>
                    )}

                    {view !== "tree" && !isInitialLoading && !isError && filtered.length > 0 && (
                        <Pagination page={safePage} totalPages={totalPages} onChange={setPage} totalItems={filtered.length} pageSize={pageSize} onPageSizeChange={setPageSize} />
                    )}
                </div>
            </div>

            <CategoryFormModal
                open={!!formState}
                onClose={closeForm}
                onSubmit={handleSubmit}
                mode={formState?.mode || "create"}
                editing={formState?.editing}
                allItems={items}
                submitting={submittingForm}
            />

            <ConfirmDialog
                open={confirmState?.kind === "delete"}
                onClose={() => setConfirmState(null)}
                onConfirm={handleDelete}
                title="Delete category?"
                message={`"${confirmState?.item?.name}" will be moved to trash. You can restore it later.`}
                confirmLabel="Delete"
                tone="danger"
                loading={pendingAction}
            />
            <ConfirmDialog
                open={confirmState?.kind === "restore"}
                onClose={() => setConfirmState(null)}
                onConfirm={handleRestore}
                title="Restore category?"
                message={`"${confirmState?.item?.name}" will be restored to the active catalog.`}
                confirmLabel="Restore"
                tone="emerald"
                loading={pendingAction}
            />

            <HardDeleteDialog
                open={!!hardDeleteState}
                item={hardDeleteState?.item}
                onClose={() => setHardDeleteState(null)}
                onConfirm={handleHardDelete}
                loading={pendingAction}
            />

            <Toast toast={toast} onClose={() => setToast(null)} />
        </div>
    );
}