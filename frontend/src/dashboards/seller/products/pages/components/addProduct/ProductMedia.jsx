"use strict";

/* =========================================================
   SJR CROWNIA — PRODUCT MEDIA (2026 · v9 · images + videos)
   FILE: src/components/seller/product/ProductMedia.jsx

   BACKEND CONTRACT (matches ProductMedia model + controller)
   ---------------------------------------------------------
   Types   : MAIN_IMAGE (1) · GALLERY_IMAGE (5) · VIDEO (5)
   Uploads : images jpg / png / webp / gif (5 MB); videos
             mp4 / webm / mov (500 MB, up to 30 minutes)
   Rules   : title / altText 2–180 chars,
             unique url per product, no `contentHash`.

   SAVE MODEL
   ---------------------------------------------------------
   onSave(delta) → delta = {
     shape, added, updated, removed, fileUploads, fileGroups
   }
   Return the fresh server list (array) so the baseline resets.

   RESPONSIVE FIXES (v8)
   ---------------------------------------------------------
   • All breakpoints use standard Tailwind (no custom @-queries
     mixing with @container — that caused layout jumps).
   • Grid columns: 1 → 2 → 3 → 4 → 5 across xs/sm/md/lg/xl.
   • TopBar stacks cleanly at every width; ring stays aligned.
   • Save / Cancel / Undo are always reachable with one thumb.
========================================================= */

import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

/* =========================================================
   CONSTANTS
========================================================= */

const MEDIA_TYPES = Object.freeze([
  {
    value: "MAIN_IMAGE",
    label: "Main image",
    short: "Main",
    max: 1,
    bar: "bg-amber-500",
    chip: "bg-amber-50 text-amber-700 ring-amber-200",
  },
  {
    value: "GALLERY_IMAGE",
    label: "Gallery image",
    short: "Gallery",
    max: 5,
    bar: "bg-sky-500",
    chip: "bg-sky-50 text-sky-700 ring-sky-200",
  },
  {
    value: "VIDEO",
    label: "Video",
    short: "Video",
    max: 5,
    bar: "bg-violet-500",
    chip: "bg-violet-50 text-violet-700 ring-violet-200",
  },
]);

const TYPE_MAP = new Map(MEDIA_TYPES.map((t) => [t.value, t]));
const TYPE_ORDER = MEDIA_TYPES.map((t) => t.value);

const MAX_TOTAL = 11;
const IMAGE_MAX_MB = 5;
const VIDEO_MAX_MB = 500;
const TEXT_MIN = 2;
const TEXT_MAX = 180;
const URL_MAX = 1000;

const IMAGE_ACCEPT = ".jpg,.jpeg,.png,.webp,.gif";
const VIDEO_ACCEPT = ".mp4,.webm,.mov";
const IMAGE_MIME = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
]);
const VIDEO_MIME = new Set(["video/mp4", "video/webm", "video/quicktime"]);

const EMPTY = Object.freeze([]);

/* =========================================================
   UTILS
========================================================= */

const cx = (...v) => v.filter(Boolean).join(" ");
const isBlob = (v) => typeof v === "string" && v.startsWith("blob:");
const srcOf = (m) => m?.previewUrl || m?.url || "";
const FILE_COMPARE_CHUNK_SIZE = 1024 * 1024;

const filesHaveSameContent = async (left, right) => {
  if (left.size !== right.size) return false;

  for (let offset = 0; offset < left.size; offset += FILE_COMPARE_CHUNK_SIZE) {
    const end = Math.min(offset + FILE_COMPARE_CHUNK_SIZE, left.size);
    const [leftBuffer, rightBuffer] = await Promise.all([
      left.slice(offset, end).arrayBuffer(),
      right.slice(offset, end).arrayBuffer(),
    ]);
    const leftBytes = new Uint8Array(leftBuffer);
    const rightBytes = new Uint8Array(rightBuffer);
    if (leftBytes.length !== rightBytes.length) return false;
    for (let i = 0; i < leftBytes.length; i += 1) {
      if (leftBytes[i] !== rightBytes[i]) return false;
    }
  }

  return true;
};

let idCounter = 0;
const makeId = () =>
  `media_${Date.now().toString(36)}_${(++idCounter).toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 7)}`;

const revoke = (url) => {
  if (!isBlob(url)) return;
  try {
    URL.revokeObjectURL(url);
  } catch {
    /* noop */
  }
};

const HTTP_URL_REGEX = /^https?:\/\/[^\s]+$/i;
const RELATIVE_PATH_REGEX = /^\/(?!\/)[^\s\\]+$/;

const validUrl = (value) => {
  const s = String(value || "").trim();
  return !!s && (HTTP_URL_REGEX.test(s) || RELATIVE_PATH_REGEX.test(s));
};

const canonicalizeUrl = (value) => {
  if (typeof value !== "string") return value;
  const t = value.trim();
  if (!t) return t;
  if (t.startsWith("/") && !t.startsWith("//"))
    return t.length > 1 ? t.replace(/\/+$/, "") : t;
  try {
    const u = new URL(t);
    let p = u.pathname;
    if (p.length > 1) p = p.replace(/\/+$/, "");
    return `${u.protocol.toLowerCase()}//${u.host.toLowerCase()}${p}${
      u.search || ""
    }`;
  } catch {
    return t;
  }
};

const sigOf = (list) =>
  list
    .map((m) =>
      [
        m.id,
        m.type,
        m.url,
        m.previewUrl,
        m.title,
        m.altText,
        m.sortOrder,
      ].join("|")
    )
    .join("::");

const makeItem = (type, o = {}) => ({
  id: makeId(),
  type,
  url: "",
  previewUrl: "",
  file: null,
  isFile: false,
  title: "",
  altText: "",
  _serverId: null,
  sortOrder: 0,
  ...o,
});

/* =========================================================
   NORMALIZATION
========================================================= */

const normalizeItem = (raw, type, index = 0) => {
  if (!raw) return null;
  const file = raw.file || null;
  const isFile =
    raw.isFile === true ||
    (typeof File !== "undefined" && file instanceof File);
  const url = raw.url || (!isFile ? raw.src : "") || "";
  const previewUrl =
    raw.previewUrl || (isFile ? raw.src || raw.preview : "") || "";

  return {
    id: raw.id || makeId(),
    type,
    url,
    previewUrl,
    file,
    isFile,
    title: raw.title || raw.name || "",
    altText: raw.altText || "",
    _serverId: "_serverId" in raw ? raw._serverId : isFile ? null : raw.id || null,
    sortOrder: Number.isInteger(raw.sortOrder) ? raw.sortOrder : index,
  };
};

const orderItems = (items) =>
  items
    .slice()
    .sort(
      (a, b) =>
        TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type) ||
        a.sortOrder - b.sortOrder
    );

/* sortOrder = position inside its type */
const reindex = (items) => {
  const counters = {};
  return items.map((m) => {
    const n = counters[m.type] || 0;
    counters[m.type] = n + 1;
    return { ...m, sortOrder: n };
  });
};

const normalizeIncoming = (value) => {
  let shape = "flat";
  let items = [];

  if (Array.isArray(value)) {
    items = value
      .map((m, i) => normalizeItem(m, m?.type, i))
      .filter((m) => m && TYPE_MAP.has(m.type));
  } else if (value && typeof value === "object") {
    shape = "structured";
    if (value.mainImage) {
      const m = normalizeItem(value.mainImage, "MAIN_IMAGE", 0);
      if (m && (m.url || m.previewUrl || m.file)) items.push(m);
    }
    const push = (list, type) =>
      (Array.isArray(list) ? list : []).forEach((m, i) => {
        const x = normalizeItem(m, type, i);
        if (x) items.push(x);
      });
    push(value.gallery, "GALLERY_IMAGE");
    push(value.videos, "VIDEO");
  }

  return { shape, items: reindex(orderItems(items)) };
};

/* =========================================================
   DELTA
========================================================= */

const serializeAdd = (m) => ({
  type: m.type,
  url: m.url || "",
  ...(m.title ? { title: m.title } : {}),
  ...(m.altText ? { altText: m.altText } : {}),
  sortOrder: m.sortOrder,
});

const serializeUpdate = (m) => ({
  id: m._serverId,
  type: m.type,
  url: m.url,
  title: m.title || null,
  altText: m.altText || null,
  sortOrder: m.sortOrder,
});

const fileEntry = (m) => ({
  id: m.id,
  type: m.type,
  file: m.file,
  title: m.title,
  altText: m.altText,
  sortOrder: m.sortOrder,
});

const computeDelta = (baseline, current, shape = "flat") => {
  const baseById = new Map(baseline.map((m) => [m.id, m]));
  const currentIds = new Set(current.map((m) => m.id));

  const added = current.filter((m) => !baseById.has(m.id));
  const replacesMain = added.some((m) => m.type === "MAIN_IMAGE");

  const removed = baseline
    .filter((m) => !currentIds.has(m.id) && m._serverId)
    .filter((m) => !(replacesMain && m.type === "MAIN_IMAGE"))
    .map((m) => m._serverId);

  const changed = current
    .filter((m) => {
      const prev = baseById.get(m.id);
      return (
        prev &&
        prev._serverId &&
        !m.isFile &&
        (m.type !== prev.type ||
          m.url !== prev.url ||
          m.title !== prev.title ||
          m.altText !== prev.altText ||
          m.sortOrder !== prev.sortOrder)
      );
    })
    .map((m) => ({ m, prev: baseById.get(m.id) }));

  /* demote first, promote last — server allows only one MAIN_IMAGE */
  const rank = ({ m, prev }) =>
    prev.type === "MAIN_IMAGE" && m.type !== "MAIN_IMAGE"
      ? 0
      : m.type === "MAIN_IMAGE" && prev.type !== "MAIN_IMAGE"
      ? 2
      : 1;

  const updated = changed
    .sort((a, b) => rank(a) - rank(b))
    .map(({ m }) => serializeUpdate(m));

  const fileAdds = added.filter((m) => m.isFile && m.file);
  const fileGroups = { MAIN_IMAGE: [], GALLERY_IMAGE: [], VIDEO: [] };
  fileAdds.forEach((m) => fileGroups[m.type]?.push(fileEntry(m)));

  return {
    shape,
    added: added.filter((m) => !m.isFile && m.url).map(serializeAdd),
    updated,
    removed,
    fileUploads: fileAdds.map(fileEntry),
    fileGroups,
  };
};

/* Structured shape for parents that still use it */
const emitShape = (shape, items) => {
  if (shape === "flat") return items;

  const ser = (m) => ({
    id: m._serverId || m.id,
    _serverId: m._serverId,
    src: srcOf(m),
    url: m.isFile ? srcOf(m) : m.url || "",
    previewUrl: m.previewUrl || "",
    file: m.file || null,
    isFile: m.isFile === true,
    title: m.title || "",
    altText: m.altText || "",
    sortOrder: m.sortOrder,
  });

  const main = items.find((m) => m.type === "MAIN_IMAGE");

  return {
    mainImage: main
      ? ser(main)
      : {
          id: null,
          src: "",
          url: "",
          previewUrl: "",
          file: null,
          isFile: false,
        },
    gallery: items.filter((m) => m.type === "GALLERY_IMAGE").map(ser),
    videos: items.filter((m) => m.type === "VIDEO").map(ser),
  };
};

/* =========================================================
   VALIDATION
========================================================= */

const validateMedia = (items) => {
  const errors = {};
  if (!Array.isArray(items)) return { root: "Media must be an array." };

  const counts = { MAIN_IMAGE: 0, GALLERY_IMAGE: 0, VIDEO: 0 };
  const seenUrls = new Map();

  items.forEach((m, i) => {
    const k = String(i);
    if (!TYPE_MAP.has(m.type)) {
      errors[`${k}.type`] = "Invalid media type.";
      return;
    }
    counts[m.type] += 1;

    if (m.isFile) {
      if (!m.file && !m.previewUrl)
        errors[`${k}.file`] = "The uploaded file is missing.";
    } else if (!m.url) {
      errors[`${k}.url`] = "The media URL is missing.";
    } else if (!validUrl(m.url)) {
      errors[`${k}.url`] =
        "Use an http(s) URL or a path starting with a single “/”.";
    } else {
      const c = canonicalizeUrl(m.url);
      if (seenUrls.has(c))
        errors[`${k}.url`] = "This URL is already used on another item.";
      else seenUrls.set(c, i);
    }

    [["title", "Title"], ["altText", "Alt text"]].forEach(([f, label]) => {
      const s = String(m[f] || "").trim();
      if (s && s.length < TEXT_MIN)
        errors[`${k}.${f}`] = `${label} needs at least ${TEXT_MIN} characters.`;
      if (s.length > TEXT_MAX)
        errors[`${k}.${f}`] = `${label} can't exceed ${TEXT_MAX} characters.`;
    });
  });

  MEDIA_TYPES.forEach((t) => {
    if (counts[t.value] > t.max)
      errors[`count.${t.value}`] = `${t.label} can't exceed ${t.max}.`;
  });
  if (items.length > MAX_TOTAL)
    errors["count.total"] = `Total media can't exceed ${MAX_TOTAL}.`;

  return errors;
};

const errorsForIndex = (errors, index) => {
  const out = {};
  const prefix = `${index}.`;
  Object.entries(errors || {}).forEach(([k, v]) => {
    if (k.startsWith(prefix)) out[k.slice(prefix.length)] = v;
  });
  return out;
};

/* =========================================================
   ICONS
========================================================= */

const PATHS = {
  upload: "M12 16V4m0 0L7 9m5-5l5 5M4 15v3a2 2 0 002 2h12a2 2 0 002-2v-3",
  link: "M10 14a4 4 0 005.66 0l3-3a4 4 0 00-5.66-5.66l-1 1M14 10a4 4 0 00-5.66 0l-3 3a4 4 0 005.66 5.66l1-1",
  trash:
    "M4 7h16M10 3h4M6 7l1 13a2 2 0 002 2h6a2 2 0 002-2l1-13M10 11v6M14 11v6",
  star: "M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7L12 3z",
  image: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M9 9.5h.01",
  video: "M4 6h16v12H4zM10 9l5 3-5 3z",
  close: "M6 6l12 12M18 6L6 18",
  save: "M5 3h11l4 4v13a1 1 0 01-1 1H5a1 1 0 01-1-1V4a1 1 0 011-1zM8 3v5h7M8 21v-7h8v7",
  alert: "M12 3a9 9 0 100 18 9 9 0 000-18zM12 8v5M12 16.5v.01",
  left: "M15 6l-6 6 6 6",
  right: "M9 6l6 6-6 6",
  check: "M5 12.5l4.5 4.5L19 7.5",
  undo: "M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3",
  chevron: "M6 9l6 6 6-6",
  spark: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z",
};

const Ico = memo(function Ico({ n, className = "h-4 w-4", fill = false }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill={fill ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d={PATHS[n]} />
    </svg>
  );
});

const Spinner = ({ className = "h-4 w-4" }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    aria-hidden="true"
    className={cx("animate-spin", className)}
  >
    <path d="M12 3a9 9 0 109 9" />
  </svg>
);

/* =========================================================
   STYLES — 2026 refined motion
========================================================= */

const STYLE_ID = "sjr-product-media-v9";
const STYLE_TEXT = `
@keyframes pm-in{from{opacity:0;transform:translateY(10px) scale(.985)}to{opacity:1;transform:none}}
@keyframes pm-pop{from{opacity:0;transform:scale(.94)}to{opacity:1;transform:none}}
@keyframes pm-rise{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
@keyframes pm-fade{from{opacity:0}to{opacity:1}}
@keyframes pm-fade-out{from{opacity:1}to{opacity:0}}
@keyframes pm-sheet{from{transform:translateY(100%)}to{transform:none}}
@keyframes pm-sheet-out{from{transform:none}to{transform:translateY(100%)}}
@keyframes pm-dialog{from{opacity:0;transform:translateY(14px) scale(.97)}to{opacity:1;transform:none}}
@keyframes pm-dialog-out{from{opacity:1;transform:none}to{opacity:0;transform:translateY(8px) scale(.98)}}
@keyframes pm-ring{0%{box-shadow:0 0 0 0 rgba(99,102,241,.30)}70%{box-shadow:0 0 0 14px rgba(99,102,241,0)}100%{box-shadow:0 0 0 0 rgba(99,102,241,0)}}
@keyframes pm-slide{from{transform:translateX(-100%)}to{transform:translateX(100%)}}
.pm-in{animation:pm-in .34s cubic-bezier(.16,1,.3,1) both}
.pm-pop{animation:pm-pop .22s cubic-bezier(.16,1,.3,1) both}
.pm-rise{animation:pm-rise .28s cubic-bezier(.16,1,.3,1) both}
.pm-fade{animation:pm-fade .22s ease-out both}
.pm-fade-out{animation:pm-fade-out .18s ease-in both}
.pm-sheet{animation:pm-sheet .34s cubic-bezier(.22,1,.36,1) both}
.pm-sheet-out{animation:pm-sheet-out .2s ease-in both}
.pm-ring{animation:pm-ring 2s ease-out infinite}
.pm-busy{position:relative;overflow:hidden}
.pm-busy::after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,transparent,rgba(255,255,255,.35),transparent);animation:pm-slide 1.1s linear infinite}
.pm-safe-top{padding-top:max(env(safe-area-inset-top),.5rem)}
.pm-safe-bottom{padding-bottom:max(env(safe-area-inset-bottom),.875rem)}
.pm-scroll{scrollbar-width:thin;scrollbar-color:rgba(100,116,139,.35) transparent}
.pm-scroll::-webkit-scrollbar{width:6px;height:6px}
.pm-scroll::-webkit-scrollbar-thumb{background:rgba(100,116,139,.35);border-radius:999px}
.pm-glass{backdrop-filter:saturate(180%) blur(16px);-webkit-backdrop-filter:saturate(180%) blur(16px)}
@media (min-width:640px){.pm-sheet{animation-name:pm-dialog}.pm-sheet-out{animation-name:pm-dialog-out}}
@media (max-width:639px){
  .pm-scope input:not([type=checkbox]):not([type=radio]),
  .pm-scope select,
  .pm-scope textarea,
  [role=dialog] input { font-size:16px!important; }
}
@media (prefers-reduced-motion:reduce){
  .pm-in,.pm-pop,.pm-rise,.pm-fade,.pm-fade-out,.pm-sheet,.pm-sheet-out,.pm-ring,.pm-busy::after{animation:none!important}
}
`;

function useStyles() {
  useEffect(() => {
    if (typeof document === "undefined" || document.getElementById(STYLE_ID))
      return;
    const el = document.createElement("style");
    el.id = STYLE_ID;
    el.textContent = STYLE_TEXT;
    document.head.appendChild(el);
  }, []);
}

/* =========================================================
   TOASTS
========================================================= */

function useToasts() {
  const [toasts, setToasts] = useState([]);
  const idRef = useRef(0);
  const timers = useRef(new Map());

  const dismiss = useCallback((id) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setToasts((p) => p.filter((t) => t.id !== id));
  }, []);

  const push = useCallback(
    (message, tone = "info", ttl = 4200, action = null) => {
      const id = `t_${++idRef.current}`;
      setToasts((p) => [...p.slice(-2), { id, message, tone, action }]);
      if (ttl > 0) timers.current.set(id, setTimeout(() => dismiss(id), ttl));
    },
    [dismiss]
  );

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  return { toasts, push, dismiss };
}

const TONES = {
  error: {
    box: "border-rose-200 bg-rose-50 text-rose-900",
    dot: "bg-rose-500",
    icon: "alert",
  },
  success: {
    box: "border-emerald-200 bg-emerald-50 text-emerald-900",
    dot: "bg-emerald-500",
    icon: "check",
  },
  info: {
    box: "border-slate-200 bg-white text-slate-800",
    dot: "bg-slate-900",
    icon: "spark",
  },
};

const ToastStack = memo(function ToastStack({ toasts, onDismiss }) {
  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-3 bottom-[calc(7rem+env(safe-area-inset-bottom))] z-[120] flex flex-col items-center gap-2 sm:inset-x-auto sm:bottom-5 sm:right-5 sm:items-end"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      {toasts.map((t) => {
        const tone = TONES[t.tone] || TONES.info;
        return (
          <div
            key={t.id}
            role="status"
            className={cx(
              "pm-rise pm-glass pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-2xl border px-3.5 py-3 shadow-xl shadow-slate-900/5",
              tone.box
            )}
          >
            <span
              className={cx(
                "grid h-6 w-6 shrink-0 place-items-center rounded-full text-white",
                tone.dot
              )}
            >
              <Ico n={tone.icon} className="h-3.5 w-3.5" />
            </span>
            <p className="min-w-0 flex-1 text-[13px] font-medium leading-5">
              {t.message}
            </p>
            {t.action && (
              <button
                type="button"
                onClick={() => {
                  t.action.onClick();
                  onDismiss(t.id);
                }}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-slate-900 px-2.5 text-xs font-semibold text-white transition active:scale-95"
              >
                <Ico n="undo" className="h-3.5 w-3.5" />
                {t.action.label}
              </button>
            )}
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="Dismiss"
              className="grid h-8 w-8 shrink-0 place-items-center rounded-lg opacity-60 transition hover:bg-black/5 hover:opacity-100"
            >
              <Ico n="close" className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>,
    document.body
  );
});

/* =========================================================
   MODAL HOOK
========================================================= */

function useModal(open, onClose) {
  const [mounted, setMounted] = useState(open);
  const [closing, setClosing] = useState(false);
  const ref = useRef(null);

  // Keep the modal mounted briefly after closing so its exit animation can play.
  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMounted(true);
      setClosing(false);
      return undefined;
    }
    if (!mounted) return undefined;
    setClosing(true);
    const t = setTimeout(() => {
      setMounted(false);
      setClosing(false);
    }, 200);
    return () => clearTimeout(t);
  }, [open, mounted]);

  useEffect(() => {
    if (!open) return undefined;
    const returnTo = document.activeElement;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKey = (e) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (e.key !== "Tab" || !ref.current) return;
      const items = Array.from(
        ref.current.querySelectorAll(
          'button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'
        )
      );
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
      returnTo?.focus?.();
    };
  }, [open, onClose]);

  return { mounted, closing, ref };
}

const inputCls =
  "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-[15px] text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/15";

/* =========================================================
   URL MODAL
========================================================= */

const UrlModal = memo(function UrlModal({ open, target, onClose, onSubmit }) {
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [alt, setAlt] = useState("");
  const [error, setError] = useState("");
  const inputRef = useRef(null);
  const { mounted, closing, ref } = useModal(open, onClose);

  useEffect(() => {
    if (!open) return undefined;
    // Reset the draft whenever a new URL modal session opens.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUrl("");
    setTitle("");
    setAlt("");
    setError("");
    const t = setTimeout(() => inputRef.current?.focus(), 120);
    return () => clearTimeout(t);
  }, [open, target]);

  if (!mounted || typeof document === "undefined") return null;

  const type = target?.type || "GALLERY_IMAGE";
  const def = TYPE_MAP.get(type);
  const heading =
    type === "MAIN_IMAGE"
      ? "Set main image by URL"
      : `Add ${def.label.toLowerCase()} by URL`;

  const submit = (e) => {
    e?.preventDefault();
    const u = url.trim();
    if (!u) return setError("Paste a URL first.");
    if (u.length > URL_MAX || !validUrl(u))
      return setError("Use an http(s) URL or a path starting with a single “/”.");
    if (title.trim() && title.trim().length < TEXT_MIN)
      return setError(`Title needs at least ${TEXT_MIN} characters.`);
    if (alt.trim() && alt.trim().length < TEXT_MIN)
      return setError(`Alt text needs at least ${TEXT_MIN} characters.`);
    const problem = onSubmit({
      type,
      url: u,
      title: title.trim(),
      altText: alt.trim(),
    });
    if (problem) return setError(problem);
    onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[110] flex items-end justify-center sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={heading}
    >
      <div
        className={cx(
          "absolute inset-0 bg-slate-950/55 pm-glass",
          closing ? "pm-fade-out" : "pm-fade"
        )}
        onClick={onClose}
        aria-hidden="true"
      />
      <form
        ref={ref}
        onSubmit={submit}
        className={cx(
          "relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[28px] bg-white shadow-2xl ring-1 ring-black/5 sm:max-w-md sm:rounded-[28px]",
          closing ? "pm-sheet-out" : "pm-sheet"
        )}
      >
        <div className="flex justify-center pt-2.5 sm:hidden" aria-hidden="true">
          <span className="h-1.5 w-10 rounded-full bg-slate-200" />
        </div>
        <header className="flex items-center gap-3 border-b border-slate-100 px-5 py-4">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-slate-900 text-white">
            <Ico n="link" className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-[15px] font-bold text-slate-900">
              {heading}
            </h3>
            <p className="text-xs text-slate-500">
              Paste a public link to the file.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-10 w-10 place-items-center rounded-full bg-slate-100 text-slate-500 transition hover:bg-slate-200 active:scale-90"
          >
            <Ico n="close" />
          </button>
        </header>

        <div className="pm-scroll min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5">
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-semibold text-slate-700">
              Media URL <span className="text-rose-500">*</span>
            </span>
            <input
              ref={inputRef}
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                setError("");
              }}
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              placeholder="https://cdn.example.com/photo.jpg"
              className={cx(inputCls, "font-mono text-[13px]")}
            />
          </label>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-semibold text-slate-700">
                Title <span className="font-normal text-slate-400">optional</span>
              </span>
              <input
                value={title}
                maxLength={TEXT_MAX}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Front view"
                className={inputCls}
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-semibold text-slate-700">
                Alt text{" "}
                <span className="font-normal text-slate-400">optional</span>
              </span>
              <input
                value={alt}
                maxLength={TEXT_MAX}
                onChange={(e) => setAlt(e.target.value)}
                placeholder="Gold ring on parchment"
                className={inputCls}
              />
            </label>
          </div>
          {error && (
            <p
              role="alert"
              className="pm-pop flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-[13px] font-medium text-rose-700"
            >
              <Ico n="alert" className="mt-0.5 h-4 w-4 shrink-0" />
              {error}
            </p>
          )}
        </div>

        <footer className="pm-safe-bottom flex gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="h-12 flex-1 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 transition hover:bg-slate-50 active:scale-[.98]"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="h-12 flex-1 rounded-xl bg-indigo-600 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-700 active:scale-[.98]"
          >
            {type === "MAIN_IMAGE" ? "Use this URL" : "Add image"}
          </button>
        </footer>
      </form>
    </div>,
    document.body
  );
});

/* =========================================================
   DROP HOOK
========================================================= */

const hasFiles = (e) =>
  Array.from(e.dataTransfer?.types || []).includes("Files");

function useDrop(onFiles, disabled) {
  const [drag, setDrag] = useState(false);
  const depth = useRef(0);
  const props = {
    onDragEnter: (e) => {
      if (disabled || !hasFiles(e)) return;
      e.preventDefault();
      depth.current += 1;
      setDrag(true);
    },
    onDragOver: (e) => {
      if (disabled || !hasFiles(e)) return;
      e.preventDefault();
    },
    onDragLeave: () => {
      depth.current = Math.max(0, depth.current - 1);
      if (depth.current === 0) setDrag(false);
    },
    onDrop: (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth.current = 0;
      setDrag(false);
      if (disabled) return;
      const files = Array.from(e.dataTransfer?.files || []);
      if (files.length) onFiles(files);
    },
  };
  return { drag, props };
}

/* =========================================================
   SHARED PIECES
========================================================= */

const ErrorList = ({ errors }) => {
  const list = Object.values(errors || {});
  if (!list.length) return null;
  return (
    <ul className="pm-pop space-y-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2">
      {list.map((msg, i) => (
        <li
          key={i}
          className="flex items-start gap-1.5 text-xs font-medium text-rose-700"
        >
          <Ico n="alert" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{msg}</span>
        </li>
      ))}
    </ul>
  );
};

/* Title + alt text, committed on blur / Enter */
const DetailsFields = memo(function DetailsFields({
  item,
  disabled,
  errors,
  onField,
}) {
  const [title, setTitle] = useState(item.title || "");
  const [alt, setAlt] = useState(item.altText || "");
  // Preserve in-progress edits while synchronizing external undo/reset updates.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setTitle(item.title || ""), [item.title]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setAlt(item.altText || ""), [item.altText]);

  const commit = (field, value, current) => {
    const next = value.trim();
    if (next !== (current || "")) onField(item.id, field, next);
  };
  const enter = (fn) => (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      fn();
    }
  };

  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      <label className="block min-w-0">
        <span className="mb-1 block text-xs font-semibold text-slate-600">
          Title
        </span>
        <input
          value={title}
          maxLength={TEXT_MAX}
          disabled={disabled}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => commit("title", title, item.title)}
          onKeyDown={enter(() => commit("title", title, item.title))}
          placeholder="Optional"
          aria-invalid={errors?.title ? "true" : undefined}
          className={cx(
            inputCls,
            "py-2.5 text-sm",
            errors?.title && "border-rose-300"
          )}
        />
      </label>
      <label className="block min-w-0">
        <span className="mb-1 block text-xs font-semibold text-slate-600">
          Alt text
        </span>
        <input
          value={alt}
          maxLength={TEXT_MAX}
          disabled={disabled}
          onChange={(e) => setAlt(e.target.value)}
          onBlur={() => commit("altText", alt, item.altText)}
          onKeyDown={enter(() => commit("altText", alt, item.altText))}
          placeholder="Describe it for screen readers"
          aria-invalid={errors?.altText ? "true" : undefined}
          className={cx(
            inputCls,
            "py-2.5 text-sm",
            errors?.altText && "border-rose-300"
          )}
        />
      </label>
    </div>
  );
});

const AddButtons = memo(function AddButtons({
  type,
  count,
  disabled,
  onFiles,
  onUrl,
}) {
  const ref = useRef(null);
  const def = TYPE_MAP.get(type);
  const full = count >= def.max;
  const off = disabled || full;
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        disabled={off}
        onClick={() => ref.current?.click()}
        className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 text-[13px] font-semibold text-white transition hover:bg-slate-700 active:scale-95 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-500/30 disabled:bg-slate-200 disabled:text-slate-400 disabled:active:scale-100 sm:h-11"
      >
        <Ico n="upload" />
        <span>Upload</span>
      </button>
      {onUrl && (
        <button
          type="button"
          disabled={off}
          onClick={onUrl}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-[13px] font-semibold text-slate-700 transition hover:bg-slate-50 active:scale-95 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-500/30 disabled:text-slate-300 disabled:active:scale-100 sm:h-11"
        >
          <Ico n="link" />
          <span>URL</span>
        </button>
      )}
      <input
        ref={ref}
        hidden
        type="file"
        multiple
        accept={type === "VIDEO" ? VIDEO_ACCEPT : IMAGE_ACCEPT}
        onChange={(e) => {
          const f = Array.from(e.target.files || []);
          if (f.length) onFiles(f);
          e.target.value = "";
        }}
      />
    </div>
  );
});

const SectionHead = ({ title, hint, count, max, children }) => (
  <div className="mb-4 flex flex-col gap-3 min-[480px]:flex-row min-[480px]:items-center min-[480px]:justify-between">
    <div className="min-w-0">
      <h3 className="flex flex-wrap items-center gap-2 text-base font-bold tracking-tight text-slate-900 sm:text-lg">
        {title}
        <span
          className={cx(
            "rounded-full px-2.5 py-1 text-[11px] font-bold tabular-nums ring-1 ring-inset",
            count >= max
              ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
              : "bg-slate-100 text-slate-600 ring-slate-200"
          )}
        >
          {count}/{max}
        </span>
      </h3>
      <p className="mt-0.5 max-w-2xl text-xs leading-5 text-slate-500 sm:text-[13px]">{hint}</p>
    </div>
    {children && <div className="w-full shrink-0 min-[480px]:w-auto">{children}</div>}
  </div>
);

/* =========================================================
   PROGRESS RING
========================================================= */

const Ring = memo(function Ring({ value, size = 44 }) {
  const r = (size - 5) / 2;
  const c = 2 * Math.PI * r;
  const done = value === 100;
  return (
    <div
      className="relative shrink-0"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${value}% ready`}
    >
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        style={{ width: size, height: size }}
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          strokeWidth="5"
          className="fill-none stroke-slate-200"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (c * value) / 100}
          className={cx(
            "fill-none transition-[stroke-dashoffset] duration-700 ease-out",
            done ? "stroke-emerald-500" : "stroke-indigo-500"
          )}
        />
      </svg>
      <span
        className={cx(
          "absolute inset-0 grid place-items-center text-[10px] font-bold tabular-nums",
          done ? "text-emerald-600" : "text-slate-600"
        )}
      >
        {value}%
      </span>
    </div>
  );
});

/* =========================================================
   TOP BAR — Save / Cancel / Undo always at the top
========================================================= */

const TopBar = memo(function TopBar({
  total,
  completion,
  dirty,
  issues,
  showIssues,
  saving,
  disabled,
  top,
  showActions,
  onSave,
  onCancel,
  onReset,
}) {
  const status =
    showIssues && issues > 0
      ? {
          dot: "bg-rose-500",
          title: `${issues} thing${issues > 1 ? "s" : ""} to fix`,
          text: "Check the highlighted items.",
          tone: "text-rose-700",
        }
      : dirty
      ? {
          dot: "bg-amber-500 motion-safe:animate-pulse",
          title: "Unsaved changes",
          text: "Save to publish your media.",
          tone: "text-slate-800",
        }
      : {
          dot: "bg-emerald-500",
          title: "All changes saved",
          text: "You can leave this page safely.",
          tone: "text-emerald-700",
        };

  const ghost =
    "inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 text-[13px] font-semibold text-slate-700 transition active:scale-[.97] hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-500/25 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-50 disabled:text-slate-400 disabled:active:scale-100";

  return (
    <div
      className={cx(
        "pm-glass relative z-20 rounded-t-2xl border-b border-slate-200/80 bg-white/95 px-3 py-3 sm:flex sm:items-center sm:justify-between sm:gap-4 sm:rounded-t-3xl sm:px-5 sm:py-3.5",
        showActions && "pm-safe-top sticky"
      )}
      style={showActions ? { top } : undefined}
      role="region"
      aria-label={showActions ? "Save actions" : "Product media progress"}
    >
      {/* Row 1 — progress + status */}
      <div className="flex min-w-0 items-center gap-3 sm:flex-1">
        <Ring value={completion} />
        <div className="min-w-0 flex-1" aria-live="polite">
          <p className="flex items-center gap-2 text-sm font-bold tracking-tight text-slate-900 sm:text-[15px]">
            <span className="truncate">Product media</span>
            <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-slate-600">
              {total}/{MAX_TOTAL}
            </span>
          </p>
          <p
            className={cx(
              "flex items-center gap-1.5 text-xs font-medium",
              status.tone
            )}
          >
            <span
              className={cx(
                "inline-block h-1.5 w-1.5 shrink-0 rounded-full",
                status.dot
              )}
            />
            <span className="truncate">
              {status.title}
              <span className="hidden text-slate-400 lg:inline">
                {" · "}
                {status.text}
              </span>
            </span>
          </p>
        </div>
      </div>

      {/* Row 2 — actions (always at top, wraps cleanly) */}
      {showActions && (
        <div className="mt-3 flex min-w-0 items-center gap-2 border-t border-slate-100 pt-3 sm:mt-0 sm:flex-none sm:border-0 sm:pt-0">
          <button
            type="button"
            onClick={onReset}
            disabled={!dirty || saving || disabled}
            aria-label="Undo all changes"
            title="Undo all changes"
            className={cx(ghost, "w-11 shrink-0 px-0")}
          >
            <Ico n="undo" />
          </button>

          <button
            type="button"
            onClick={onCancel}
            disabled={saving || disabled}
            className={cx(
              ghost,
              "min-w-0 flex-1 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 sm:flex-none sm:px-4"
            )}
            aria-label="Cancel media changes"
          >
            <Ico n="close" />
            <span>Cancel</span>
          </button>

          <button
            type="button"
            onClick={onSave}
            disabled={saving || disabled || !onSave}
            aria-busy={saving || undefined}
            className={cx(
              "inline-flex h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-3 text-[13px] font-semibold text-white shadow-lg shadow-indigo-600/30 transition hover:bg-indigo-700 active:scale-[.97] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-500/30 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none disabled:active:scale-100 sm:flex-none sm:px-5",
              saving && "pm-busy"
            )}
          >
            {saving ? <Spinner /> : <Ico n="save" />}
            <span className="truncate">{saving ? "Saving…" : "Save media"}</span>
          </button>
        </div>
      )}
    </div>
  );
});

/* =========================================================
   MAIN IMAGE
========================================================= */

const MainImage = memo(function MainImage({
  main,
  errors,
  disabled,
  onFiles,
  onUrl,
  onRemove,
  onField,
}) {
  const inputRef = useRef(null);
  const { drag, props } = useDrop(onFiles, disabled);
  const err = errors || {};
  const hasErr = Object.keys(err).length > 0;

  return (
    <div className="space-y-3" data-invalid={hasErr ? "true" : undefined}>
      <div
        {...props}
        className={cx(
          "relative overflow-hidden rounded-2xl border-2 transition-all duration-300 sm:rounded-3xl",
          main
            ? "border-transparent bg-slate-950 shadow-lg shadow-slate-900/10"
            : drag
            ? "border-indigo-400 bg-indigo-50"
            : "border-dashed border-slate-300 bg-slate-50",
          hasErr && "ring-2 ring-rose-300"
        )}
      >
        {main ? (
          <div className="group relative aspect-[4/3] w-full sm:aspect-[16/10]">
            <img
              src={srcOf(main)}
              alt={main.altText || "Main product image"}
              className="h-full w-full object-cover transition-transform duration-700 motion-safe:group-hover:scale-[1.02]"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/25" />
            <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-xs font-semibold text-amber-700 shadow">
              <Ico n="star" fill className="h-3.5 w-3.5 text-amber-500" />
              Main image
            </span>
            {main.isFile && (
              <span className="pm-pop absolute right-3 top-3 rounded-full bg-emerald-500 px-2.5 py-1 text-xs font-semibold text-white shadow">
                New · saves with Save
              </span>
            )}
            {drag && (
              <div className="pm-fade absolute inset-0 grid place-items-center bg-indigo-600/70 text-sm font-semibold text-white">
                Drop to replace
              </div>
            )}
            <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 p-3">
              <p className="min-w-0 flex-1 truncate text-xs font-medium text-white/90">
                {main.title || main.file?.name || "Hero shot"}
              </p>
              <div className="flex shrink-0 gap-1.5">
                <button
                  id="pm-main-image-trigger"
                  type="button"
                  disabled={disabled}
                  onClick={() => inputRef.current?.click()}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-white px-3 text-[13px] font-semibold text-slate-800 shadow transition hover:bg-slate-100 active:scale-95 disabled:opacity-50"
                >
                  <Ico n="upload" />
                  <span className="hidden sm:inline">Replace</span>
                </button>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={onUrl}
                  aria-label="Set main image by URL"
                  className="grid h-10 w-10 place-items-center rounded-xl bg-white/95 text-slate-700 shadow transition hover:bg-white active:scale-95 disabled:opacity-50"
                >
                  <Ico n="link" />
                </button>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={onRemove}
                  aria-label="Remove main image"
                  className="grid h-10 w-10 place-items-center rounded-xl bg-rose-500 text-white shadow transition hover:bg-rose-600 active:scale-95 disabled:opacity-50"
                >
                  <Ico n="trash" />
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex min-h-[220px] flex-col items-center justify-center px-5 py-8 text-center sm:min-h-[280px]">
            <span
              className={cx(
                "pm-ring grid h-16 w-16 place-items-center rounded-3xl bg-white text-slate-500 shadow-md ring-1 ring-slate-200 transition-transform",
                drag && "scale-110"
              )}
            >
              <Ico n="image" className="h-8 w-8" />
            </span>
            <p className="mt-4 text-base font-bold text-slate-900">
              {drag ? "Drop the main image here" : "Add your main image"}
            </p>
            <p className="mt-1 max-w-xs text-[13px] leading-5 text-slate-500">
              The first thing buyers see. JPG, PNG, WebP or GIF, up to{" "}
              {IMAGE_MAX_MB} MB.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <button
                id="pm-main-image-trigger"
                type="button"
                disabled={disabled}
                onClick={() => inputRef.current?.click()}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white shadow-lg shadow-slate-900/10 transition hover:bg-slate-700 active:scale-[.98] disabled:opacity-50"
              >
                <Ico n="upload" />
                Choose file
              </button>
              <button
                type="button"
                disabled={disabled}
                onClick={onUrl}
                className="inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 active:scale-[.98] disabled:opacity-50"
              >
                <Ico n="link" />
                Use URL
              </button>
            </div>
          </div>
        )}
        <input
          ref={inputRef}
          hidden
          type="file"
          accept={IMAGE_ACCEPT}
          onChange={(e) => {
            const f = Array.from(e.target.files || []);
            if (f.length) onFiles(f);
            e.target.value = "";
          }}
        />
      </div>

      {main && (
        <DetailsFields
          item={main}
          disabled={disabled}
          errors={err}
          onField={onField}
        />
      )}
      <ErrorList errors={err} />
    </div>
  );
});

/* =========================================================
   GALLERY CARD
========================================================= */

const ImageCard = memo(function ImageCard({
  item,
  position,
  first,
  last,
  errors,
  disabled,
  onMove,
  onSetMain,
  onDelete,
  onField,
}) {
  const [open, setOpen] = useState(false);
  const hasErr = Object.keys(errors || {}).length > 0;

  return (
    <article
      data-invalid={hasErr ? "true" : undefined}
      className={cx(
        "pm-in group flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-white shadow-sm transition duration-300 hover:-translate-y-0.5 hover:shadow-lg motion-reduce:transform-none sm:rounded-3xl",
        hasErr ? "border-rose-300 ring-2 ring-rose-200" : "border-slate-200"
      )}
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100 sm:aspect-square">
        {srcOf(item) ? (
          <img
            src={srcOf(item)}
            alt={item.altText || item.title || "Gallery image"}
            loading="lazy"
            className="h-full w-full object-cover transition duration-700 [@media(hover:hover)]:group-hover:scale-105"
          />
        ) : (
          <div className="grid h-full place-items-center text-slate-400">
            <Ico n="image" className="h-10 w-10" />
          </div>
        )}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/35 to-transparent" />
        <span className="absolute left-2.5 top-2.5 grid h-7 min-w-7 place-items-center rounded-full bg-white/95 px-2 text-xs font-bold text-slate-700 shadow">
          {position}
        </span>
        {item.isFile && (
          <span className="pm-pop absolute right-2.5 top-2.5 rounded-full bg-emerald-500 px-2 py-1 text-[11px] font-semibold text-white shadow">
            New
          </span>
        )}

        {/* Always visible on touch; hover-revealed on desktop */}
        <div
          className={cx(
            "absolute inset-x-0 bottom-0 flex items-center justify-between gap-1.5 bg-gradient-to-t from-black/80 to-transparent p-2 pt-10 transition-opacity duration-200",
            "opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100"
          )}
        >
          <div className="grid min-w-0 flex-1 grid-cols-2 gap-1">
            <button
              type="button"
              disabled={disabled || first}
              onClick={() => onMove(item.id, -1)}
              aria-label="Move earlier"
              className="grid h-10 w-full place-items-center rounded-lg bg-white/95 text-slate-700 shadow transition hover:bg-white active:scale-90 disabled:opacity-40"
            >
              <Ico n="left" />
            </button>
            <button
              type="button"
              disabled={disabled || last}
              onClick={() => onMove(item.id, 1)}
              aria-label="Move later"
              className="grid h-10 w-full place-items-center rounded-lg bg-white/95 text-slate-700 shadow transition hover:bg-white active:scale-90 disabled:opacity-40"
            >
              <Ico n="right" />
            </button>
          </div>
          <div className="grid min-w-0 flex-1 grid-cols-2 gap-1">
            <button
              type="button"
              disabled={disabled}
              onClick={() => onSetMain(item.id)}
              aria-label="Set as main image"
              className="inline-flex h-10 min-w-0 items-center justify-center gap-1 rounded-lg bg-amber-50 px-1.5 text-xs font-semibold text-amber-800 shadow transition hover:bg-amber-100 active:scale-95"
            >
              <Ico n="star" fill className="h-3.5 w-3.5" />
              <span className="hidden min-[420px]:inline">Main</span>
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onDelete(item.id)}
              aria-label="Delete image"
              className="grid h-10 w-full place-items-center rounded-lg bg-rose-500 text-white shadow transition hover:bg-rose-600 active:scale-90"
            >
              <Ico n="trash" />
            </button>
          </div>
        </div>
      </div>

      <div className="space-y-2 p-3">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open || hasErr}
          className="flex w-full items-center justify-between gap-2 rounded-lg text-left text-[13px] font-semibold text-slate-600 transition hover:text-slate-900"
        >
          <span className="min-w-0 truncate">
            {item.title || item.file?.name || "Add title & alt text"}
          </span>
          <Ico
            n="chevron"
            className={cx(
              "h-4 w-4 shrink-0 transition-transform duration-300",
              (open || hasErr) && "rotate-180"
            )}
          />
        </button>
        <div
          className="grid transition-[grid-template-rows] duration-300"
          style={{ gridTemplateRows: open || hasErr ? "1fr" : "0fr" }}
        >
          <div className="min-h-0 overflow-hidden">
            <div className="space-y-2 pb-1 pt-1">
              <DetailsFields
                item={item}
                disabled={disabled}
                errors={errors}
                onField={onField}
              />
              <ErrorList errors={errors} />
            </div>
          </div>
        </div>
      </div>
    </article>
  );
});

const VideoCard = memo(function VideoCard({
  item,
  position,
  first,
  last,
  errors,
  disabled,
  onMove,
  onDelete,
  onField,
}) {
  const [open, setOpen] = useState(false);
  const hasErr = Object.keys(errors || {}).length > 0;

  return (
    <article
      data-invalid={hasErr ? "true" : undefined}
      className={cx(
        "pm-in flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-white shadow-sm transition duration-300 hover:-translate-y-0.5 hover:shadow-lg motion-reduce:transform-none sm:rounded-3xl",
        hasErr ? "border-rose-300 ring-2 ring-rose-200" : "border-slate-200"
      )}
    >
      <div className="relative aspect-video overflow-hidden bg-slate-950">
        {srcOf(item) ? (
          <video
            src={srcOf(item)}
            controls
            preload="metadata"
            aria-label={item.title || item.file?.name || `Product video ${position}`}
            className="h-full w-full object-contain"
          >
            Your browser does not support video playback.
          </video>
        ) : (
          <div className="grid h-full place-items-center text-white/60">
            <Ico n="video" className="h-10 w-10" />
          </div>
        )}
        {item.isFile && (
          <span className="absolute left-2.5 top-2.5 rounded-full bg-emerald-500 px-2 py-1 text-[11px] font-semibold text-white shadow">
            New video
          </span>
        )}
      </div>

      <div className="space-y-2 p-3">
        <div className="flex items-center justify-between gap-2">
          <p className="min-w-0 truncate text-xs font-semibold text-slate-600">
            {position}. {item.title || item.file?.name || "Product video"}
          </p>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              disabled={disabled || first}
              onClick={() => onMove(item.id, -1)}
              aria-label="Move video earlier"
              className="grid h-10 w-10 place-items-center rounded-lg border border-slate-200 text-slate-600 transition hover:border-indigo-300 hover:bg-indigo-50 active:scale-95 disabled:opacity-40"
            >
              <Ico n="left" className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={disabled || last}
              onClick={() => onMove(item.id, 1)}
              aria-label="Move video later"
              className="grid h-10 w-10 place-items-center rounded-lg border border-slate-200 text-slate-600 transition hover:border-indigo-300 hover:bg-indigo-50 active:scale-95 disabled:opacity-40"
            >
              <Ico n="right" className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onDelete(item.id)}
              aria-label="Delete video"
              className="grid h-10 w-10 place-items-center rounded-lg bg-rose-500 text-white transition hover:bg-rose-600 active:scale-95 disabled:opacity-50"
            >
              <Ico n="trash" className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open || hasErr}
          className="flex w-full items-center justify-between gap-2 rounded-lg text-left text-xs font-semibold text-slate-600 hover:text-slate-900"
        >
          <span>{open || hasErr ? "Hide details" : "Edit video details"}</span>
          <Ico
            n="chevron"
            className={cx("h-4 w-4 transition-transform", (open || hasErr) && "rotate-180")}
          />
        </button>
        {(open || hasErr) && (
          <div className="space-y-2">
            <DetailsFields
              item={item}
              disabled={disabled}
              errors={errors}
              onField={onField}
            />
            <ErrorList errors={errors} />
          </div>
        )}
      </div>
    </article>
  );
});

/* =========================================================
   EMPTY TILE
========================================================= */

const EmptyTile = ({ icon, title, hint, drag }) => (
  <div
    className={cx(
      "pm-in grid min-h-48 place-items-center rounded-2xl border-2 border-dashed px-5 py-8 text-center transition-all duration-300 sm:min-h-56 sm:rounded-3xl sm:px-8 sm:py-10",
      drag
      ? "scale-[1.01] border-indigo-400 bg-indigo-50 shadow-inner"
      : "border-slate-200 bg-gradient-to-b from-slate-50 to-white hover:border-indigo-300 hover:bg-indigo-50/30"
    )}
  >
    <span className="grid h-14 w-14 place-items-center rounded-2xl bg-white text-indigo-500 shadow-sm ring-1 ring-slate-200 transition-transform duration-300 sm:h-16 sm:w-16">
      <Ico n={icon} className="h-7 w-7" />
    </span>
    <p className="mt-3 text-sm font-bold text-slate-800">
      {drag ? "Drop to add" : title}
    </p>
    <p className="mt-1 max-w-xs text-[13px] leading-5 text-slate-500">{hint}</p>
  </div>
);

/* =========================================================
   MAIN COMPONENT
========================================================= */

export default function ProductMedia({
  value = EMPTY,
  onChange,
  onSave,
  onCancel,
  onReset,
  disabled = false,
  saving = false,
  dirty: dirtyProp,
  showAllErrors = false,
  showActions = true,
  stickyTop = 0,
  className = "",
}) {
  useStyles();
  const { toasts, push, dismiss } = useToasts();
  const rootRef = useRef(null);

  const incoming = useMemo(() => normalizeIncoming(value), [value]);
  const shape = incoming.shape;
  const incomingSig = useMemo(() => sigOf(incoming.items), [incoming]);

  const [items, setItems] = useState(incoming.items);
  const [baseline, setBaseline] = useState(incoming.items);
  const [touched, setTouched] = useState(false);
  const [modal, setModal] = useState({ open: false, target: null });

  const blobUrls = useRef(new Set());
  const ingestingFiles = useRef(false);
  const seenSig = useRef(incomingSig);
  const echoSig = useRef(null);

  /* Take outside changes, but ignore the echo of our own onChange */
  useEffect(() => {
    if (incomingSig === seenSig.current) return;
    seenSig.current = incomingSig;
    if (incomingSig === echoSig.current) return;
    setItems(incoming.items);
    setBaseline(incoming.items);
    setTouched(false);
  }, [incoming, incomingSig]);

  useEffect(
    () => () => {
      blobUrls.current.forEach(revoke);
      blobUrls.current.clear();
    },
    []
  );

  const counts = useMemo(() => {
    const c = { MAIN_IMAGE: 0, GALLERY_IMAGE: 0, VIDEO: 0 };
    items.forEach((m) => {
      c[m.type] += 1;
    });
    return c;
  }, [items]);

  const errors = useMemo(() => validateMedia(items), [items]);
  const issues = Object.keys(errors).length;
  const showErrors = touched || showAllErrors;

  const errorsById = useMemo(() => {
    const out = {};
    items.forEach((m, i) => {
      const e = errorsForIndex(errors, i);
      if (Object.keys(e).length) out[m.id] = e;
    });
    return out;
  }, [items, errors]);

  const dirty =
    typeof dirtyProp === "boolean" ? dirtyProp : sigOf(items) !== sigOf(baseline);

  const main = items.find((m) => m.type === "MAIN_IMAGE") || null;
  const gallery = items.filter((m) => m.type === "GALLERY_IMAGE");

  const checklist = [
    { label: "Main image added", done: !!main },
    { label: "At least 2 gallery images", done: counts.GALLERY_IMAGE >= 2 },
    { label: "Alt text on the main image", done: !!main?.altText },
    { label: "No issues to fix", done: issues === 0 && items.length > 0 },
  ];
  const completion = checklist.filter((c) => c.done).length * 25;

  const errFor = (id) => (showErrors ? errorsById[id] : undefined);
  const globalErrors = showErrors
    ? Object.entries(errors)
        .filter(([k]) => k.startsWith("count.") || k === "root")
        .map(([, v]) => v)
    : [];

  /* ---------- commit ---------- */
  const commit = useCallback(
    (next) => {
      const normalized = reindex(next);
      setItems(normalized);
      const out = emitShape(shape, normalized);
      echoSig.current = sigOf(normalizeIncoming(out).items);
      onChange?.(out);
    },
    [onChange, shape]
  );

  const track = (item) => {
    if (isBlob(item.previewUrl)) blobUrls.current.add(item.previewUrl);
    return item;
  };

  /* ---------- files ---------- */
  const checkFiles = useCallback((files) => {
    return files.reduce(
      (result, file) => {
        const mimeType = String(file.type || "").toLowerCase();
        const extension = String(file.name || "").split(".").pop().toLowerCase();
        const validByExtension = ["jpg", "jpeg", "png", "webp", "gif"].includes(extension);
        if (mimeType ? !IMAGE_MIME.has(mimeType) : !validByExtension) {
          result.rejected.push(`${file.name}: use JPG, PNG, WebP or GIF`);
        } else if (file.size > IMAGE_MAX_MB * 1024 * 1024) {
          result.rejected.push(`${file.name}: over ${IMAGE_MAX_MB} MB`);
        } else {
          result.accepted.push(file);
        }
        return result;
      },
      { accepted: [], rejected: [] }
    );
  }, []);

  const checkVideoFiles = useCallback((files) => {
    const accepted = [];
    const rejected = [];
    files.forEach((f) => {
      const mimeType = String(f.type || "").toLowerCase();
      const extension = `.${String(f.name || "").split(".").pop().toLowerCase()}`;
      const validByExtension = [".mp4", ".webm", ".mov"].includes(extension);
      if (mimeType ? !VIDEO_MIME.has(mimeType) : !validByExtension)
        rejected.push(`${f.name}: use MP4, WebM or MOV`);
      else if (f.size < 1024)
        rejected.push(`${f.name}: video must be at least 1 KB`);
      else if (f.size > VIDEO_MAX_MB * 1024 * 1024)
        rejected.push(`${f.name}: over ${VIDEO_MAX_MB} MB`);
      else accepted.push(f);
    });
    return { accepted, rejected };
  }, []);

  const fromFile = (type, file, o = {}) =>
    track(
      makeItem(type, {
        previewUrl: URL.createObjectURL(file),
        file,
        isFile: true,
        ...o,
      })
    );

  const ingest = useCallback(
    async (type, files) => {
      if (ingestingFiles.current) {
        push("Please wait until the current media check is complete.", "info");
        return;
      }
      ingestingFiles.current = true;
      try {
        const def = TYPE_MAP.get(type);
        const { accepted, rejected } =
          type === "VIDEO" ? checkVideoFiles(files) : checkFiles(files);
        const uniqueFiles = [];

        for (const file of accepted) {
          let duplicate = false;
          for (const item of items) {
            if (!(item.file instanceof File)) continue;
            if (await filesHaveSameContent(file, item.file)) {
              duplicate = true;
              break;
            }
          }
          if (!duplicate) {
            for (const previous of uniqueFiles) {
              if (await filesHaveSameContent(file, previous)) {
                duplicate = true;
                break;
              }
            }
          }
          if (duplicate) {
            rejected.push(`${file.name}: this file is already in the product media.`);
          } else {
            uniqueFiles.push(file);
          }
        }

        if (rejected.length) push(rejected.join(" · "), "error", 6500);
        if (!uniqueFiles.length) return;
        setTouched(true);

        if (type === "MAIN_IMAGE") {
          const rest = items.filter((m) => m.type !== "MAIN_IMAGE");
          commit([fromFile("MAIN_IMAGE", uniqueFiles[0]), ...rest]);
          if (uniqueFiles.length > 1) {
            push("Only one main image is allowed; extra files were skipped.", "info");
          }
          push("Main image ready. It saves when you press Save media.", "info");
          return;
        }

        const room = Math.min(def.max - counts[type], MAX_TOTAL - items.length);
        if (room <= 0) {
          push(`${def.label} is full (${def.max}/${def.max}).`, "error");
          return;
        }
        const chosen = uniqueFiles.slice(0, room);
        if (chosen.length < uniqueFiles.length)
          push(
            `Only ${room} more ${def.label.toLowerCase()}${
              room > 1 ? "s" : ""
            } fit — extra files were skipped.`,
            "info",
            5500
          );
        commit([...items, ...chosen.map((f) => fromFile(type, f))]);
        push(
          `${chosen.length} ${def.label.toLowerCase()}${
            chosen.length > 1 ? "s" : ""
          } added.`,
          "success"
        );
      } catch (error) {
        push(
          error?.message || "Unable to check this media file for duplicates.",
          "error",
          6500
        );
      } finally {
        ingestingFiles.current = false;
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, counts, checkFiles, checkVideoFiles, commit, push]
  );

  /* ---------- URL ---------- */
  const addUrl = useCallback(
    ({ type, url, title, altText }) => {
      const def = TYPE_MAP.get(type);
      setTouched(true);

      let base = items;
      if (type === "MAIN_IMAGE")
        base = base.filter((m) => m.type !== "MAIN_IMAGE");

      if (type !== "MAIN_IMAGE" && counts[type] >= def.max)
        return `${def.label} is full.`;
      if (base.length >= MAX_TOTAL)
        return `You've reached the ${MAX_TOTAL}-item limit.`;

      const c = canonicalizeUrl(url);
      if (
        base.some(
          (m) => !m.isFile && m.url && canonicalizeUrl(m.url) === c
        )
      )
        return "This URL is already used on this product.";

      commit([...base, makeItem(type, { url, title, altText })]);
      push(
        type === "MAIN_IMAGE" ? "Main image set." : `${def.label} added.`,
        "success"
      );
      return null;
    },
    [items, counts, commit, push]
  );

  /* ---------- edit ---------- */
  const deleteById = useCallback(
    (id) => {
      const target = items.find((m) => m.id === id);
      if (!target) return;
      setTouched(true);
      const snapshot = items;
      const next = items.filter((m) => m.id !== id);
      commit(next);
      push(
        `${TYPE_MAP.get(target.type).label} removed.`,
        "info",
        6500,
        { label: "Undo", onClick: () => commit(snapshot) }
      );
    },
    [items, commit, push]
  );

  const setMain = useCallback(
    (id) => {
      const picked = items.find((m) => m.id === id);
      if (!picked || picked.type !== "GALLERY_IMAGE") return;
      setTouched(true);
      commit(
        items.map((m) =>
          m.id === id
            ? { ...m, type: "MAIN_IMAGE" }
            : main && m.id === main.id
            ? { ...m, type: "GALLERY_IMAGE" }
            : m
        )
      );
      push("Main image changed.", "success");
    },
    [items, main, commit, push]
  );

  const move = useCallback(
    (id, dir) => {
      const idx = items.findIndex((m) => m.id === id);
      if (idx < 0) return;
      const same = items
        .map((m, i) => (m.type === items[idx].type ? i : -1))
        .filter((i) => i >= 0);
      const target = same[same.indexOf(idx) + dir];
      if (target === undefined) return;
      const next = items.slice();
      [next[idx], next[target]] = [next[target], next[idx]];
      commit(next);
    },
    [items, commit]
  );

  const setField = useCallback(
    (id, field, val) => {
      setTouched(true);
      commit(items.map((m) => (m.id === id ? { ...m, [field]: val } : m)));
    },
    [items, commit]
  );

  /* ---------- reset / cancel / save ---------- */
  const handleReset = useCallback(() => {
    blobUrls.current.forEach(revoke);
    blobUrls.current.clear();
    commit(baseline);
    setTouched(false);
    push("Back to the last saved version.", "info");
    onReset?.();
  }, [baseline, commit, push, onReset]);

  const scrollToError = useCallback(() => {
    window.setTimeout(() => {
      const el = rootRef.current?.querySelector('[data-invalid="true"]');
      try {
        el?.scrollIntoView({ behavior: "smooth", block: "center" });
      } catch {
        el?.scrollIntoView();
      }
    }, 80);
  }, []);

  const handleSave = useCallback(async () => {
    setTouched(true);
    if (issues > 0) {
      push("Fix the highlighted items, then save again.", "error");
      scrollToError();
      return;
    }
    if (typeof onSave !== "function") {
      push("Media saving is not available on this page.", "error", 7000);
      return;
    }
    const delta = computeDelta(baseline, items, shape);
    try {
      const result = await onSave?.(delta);
      let next;
      if (Array.isArray(result)) {
        next = normalizeIncoming(result).items;
        blobUrls.current.forEach(revoke);
        blobUrls.current.clear();
      } else {
        next = items.map((m) => ({ ...m, isFile: false, file: null }));
      }
      setItems(next);
      setBaseline(next);
      setTouched(false);
      push("Media saved.", "success");
    } catch (err) {
      push(
        err?.response?.data?.message ||
          err?.message ||
          "Couldn't save your media. Try again.",
        "error",
        7000
      );
    }
  }, [issues, baseline, items, shape, onSave, push, scrollToError]);

  const openUrl = (type) => setModal({ open: true, target: { type } });
  const closeModal = useCallback(
    () => setModal((m) => ({ ...m, open: false })),
    []
  );

  const galleryDrop = useDrop((f) => ingest("GALLERY_IMAGE", f), disabled);
  const videoDrop = useDrop((f) => ingest("VIDEO", f), disabled);

  return (
    <section
      ref={rootRef}
      className={cx(
        "pm-scope relative w-full rounded-2xl border border-slate-200 bg-white shadow-[0_18px_60px_-40px_rgba(15,23,42,.45)] sm:rounded-3xl",
        className
      )}
    >
      <ToastStack toasts={toasts} onDismiss={dismiss} />

      <TopBar
        total={items.length}
        completion={completion}
        dirty={dirty}
        issues={issues}
        showIssues={showErrors}
        saving={saving}
        disabled={disabled}
        top={stickyTop}
        showActions={showActions}
        onSave={handleSave}
        onCancel={() => onCancel?.()}
        onReset={handleReset}
      />

      <div className="grid grid-cols-1 gap-4 bg-gradient-to-b from-slate-50/70 via-white to-white p-3 sm:gap-6 sm:p-5 lg:grid-cols-5 lg:gap-7">
        {globalErrors.length > 0 && (
          <div className="lg:col-span-5">
            <ErrorList errors={globalErrors} />
          </div>
        )}

        {/* MAIN IMAGE */}
        <section className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm shadow-slate-900/[0.03] sm:rounded-3xl sm:p-5 lg:col-span-3" aria-label="Main image">
          <SectionHead
            title="Main image"
            hint="Shown first to every buyer."
            count={counts.MAIN_IMAGE}
            max={1}
          />
          <MainImage
            main={main}
            errors={main ? errFor(main.id) : undefined}
            disabled={disabled}
            onFiles={(f) => ingest("MAIN_IMAGE", f)}
            onUrl={() => openUrl("MAIN_IMAGE")}
            onRemove={() => main && deleteById(main.id)}
            onField={setField}
          />
        </section>

        {/* OVERVIEW */}
        <aside className="min-w-0 space-y-3 sm:space-y-4 lg:col-span-2" aria-label="Media overview">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm shadow-slate-900/[0.03] sm:rounded-3xl sm:p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Capacity</h3>
              <span className="text-xs font-semibold tabular-nums text-slate-500">
                {items.length} of {MAX_TOTAL}
              </span>
            </div>
            <div className="mt-3 space-y-2.5">
              {MEDIA_TYPES.map((t) => (
                <div key={t.value} className="flex items-center gap-3">
                  <span className="w-16 shrink-0 text-xs font-medium text-slate-600">
                    {t.short}
                  </span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200">
                    <div
                      className={cx(
                        "h-full rounded-full transition-[width] duration-500",
                        t.bar
                      )}
                      style={{ width: `${(counts[t.value] / t.max) * 100}%` }}
                    />
                  </div>
                  <span className="w-8 shrink-0 text-right text-xs font-semibold tabular-nums text-slate-600">
                    {counts[t.value]}/{t.max}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm shadow-slate-900/[0.03] sm:rounded-3xl sm:p-5">
            <h3 className="text-sm font-bold text-slate-900">
              Ready to publish?
            </h3>
            <ul className="mt-3 space-y-2">
              {checklist.map((c) => (
                <li
                  key={c.label}
                  className="flex items-center gap-2.5 text-[13px]"
                >
                  <span
                    className={cx(
                      "grid h-5 w-5 shrink-0 place-items-center rounded-full transition-colors duration-300",
                      c.done
                        ? "bg-emerald-500 text-white"
                        : "border border-slate-300 text-transparent"
                    )}
                  >
                    <Ico n="check" className="h-3 w-3" />
                  </span>
                  <span
                    className={
                      c.done
                        ? "text-slate-500 line-through decoration-slate-300"
                        : "font-medium text-slate-800"
                    }
                  >
                    {c.label}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-4 border-t border-slate-100 pt-3 text-xs leading-5 text-slate-500">
              Use a clear front shot on a plain background for the main image,
              then show angles and details in the gallery.
            </p>
          </div>
        </aside>

        {/* GALLERY */}
        <section className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm shadow-slate-900/[0.03] sm:rounded-3xl sm:p-5 lg:col-span-5" aria-label="Gallery">
          <SectionHead
            title="Gallery"
            hint="Angles, details and close-ups."
            count={counts.GALLERY_IMAGE}
            max={5}
          >
            <AddButtons
              type="GALLERY_IMAGE"
              count={counts.GALLERY_IMAGE}
              disabled={disabled}
              onFiles={(f) => ingest("GALLERY_IMAGE", f)}
              onUrl={() => openUrl("GALLERY_IMAGE")}
            />
          </SectionHead>
          <div {...galleryDrop.props} className="relative">
            {gallery.length === 0 ? (
              <EmptyTile
                icon="image"
                title="No gallery images yet"
                hint="Upload photos, or drag them here. Buyers swipe through these."
                drag={galleryDrop.drag}
              />
            ) : (
              <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
                {gallery.map((m, i) => (
                  <ImageCard
                    key={m.id}
                    item={m}
                    position={i + 1}
                    first={i === 0}
                    last={i === gallery.length - 1}
                    errors={errFor(m.id)}
                    disabled={disabled}
                    onMove={move}
                    onSetMain={setMain}
                    onDelete={deleteById}
                    onField={setField}
                  />
                ))}
              </div>
            )}
            {galleryDrop.drag && gallery.length > 0 && (
              <div className="pm-fade pointer-events-none absolute inset-0 grid place-items-center rounded-3xl bg-indigo-600/70 text-sm font-semibold text-white">
                Drop to add to gallery
              </div>
            )}
          </div>
        </section>

        {/* PRODUCT VIDEOS */}
        <section className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm shadow-slate-900/[0.03] sm:rounded-3xl sm:p-5 lg:col-span-5" aria-label="Product videos">
          <SectionHead
            title="Product videos"
            hint="Upload MP4, WebM or MOV videos. Maximum 500 MB and 30 minutes each."
            count={counts.VIDEO}
            max={5}
          >
            <AddButtons
              type="VIDEO"
              count={counts.VIDEO}
              disabled={disabled}
              onFiles={(f) => ingest("VIDEO", f)}
            />
          </SectionHead>
          <div {...videoDrop.props} className="relative">
            {counts.VIDEO === 0 ? (
              <EmptyTile
                icon="video"
                title="No product videos yet"
                hint="Upload a short product demonstration or walkthrough. You can add up to five videos."
                drag={videoDrop.drag}
              />
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {items
                  .filter((m) => m.type === "VIDEO")
                  .map((item, index, videos) => (
                    <VideoCard
                      key={item.id}
                      item={item}
                      position={index + 1}
                      first={index === 0}
                      last={index === videos.length - 1}
                      errors={errFor(item.id)}
                      disabled={disabled}
                      onMove={move}
                      onDelete={deleteById}
                      onField={setField}
                    />
                  ))}
              </div>
            )}
            {videoDrop.drag && counts.VIDEO > 0 && (
              <div className="pm-fade pointer-events-none absolute inset-0 grid place-items-center rounded-3xl bg-violet-700/75 text-sm font-semibold text-white">
                Drop to add product videos
              </div>
            )}
          </div>
        </section>
      </div>

      <UrlModal
        open={modal.open}
        target={modal.target}
        onClose={closeModal}
        onSubmit={addUrl}
      />
    </section>
  );
}