// =========================================================
// SJR CROWNIA ADMIN
// SHARED THEME · ICONS · UTILITIES
// FILE: src/components/admin/product/AdminTheme.js
// =========================================================

import { memo, useEffect } from "react";

/* =========================================================
   ADMIN COLOR TOKENS
========================================================= */
export const ADMIN_COLORS = Object.freeze({
  navy: {
    DEFAULT: "#071d49",
    deep: "#07152f",
    light: "#0b2c68",
    hover: "#0d3477",
    soft: "#eef3fb",
    pale: "#f5f8fd",
  },
  gold: {
    DEFAULT: "#d4af37",
    light: "#e6c85c",
    soft: "#f5e8b3",
    deep: "#8c6818",
    dark: "#6f5112",
    50: "#fffdf3",
    100: "#fbf4d8",
    200: "#f5e8b3",
    300: "#ead37d",
    400: "#dfbf4f",
    500: "#d4af37",
    600: "#b99125",
    700: "#8c6818",
    800: "#765514",
    900: "#5c410f",
  },
  burgundy: {
    DEFAULT: "#8c2638",
    light: "#c74356",
    50: "#fff5f6",
    100: "#ffe3e7",
    200: "#ffcbd2",
    300: "#ff9daa",
    400: "#f56f80",
    500: "#c74356",
    600: "#a92f43",
    700: "#8c2638",
    800: "#762435",
    900: "#641f2d",
  },
  emerald: {
    DEFAULT: "#168c61",
    light: "#20ad79",
    50: "#effdf7",
    100: "#d8f9eb",
    200: "#b5f0d7",
    300: "#82e3bd",
    400: "#4bcf9b",
    500: "#20ad79",
    600: "#168c61",
    700: "#14704f",
    800: "#145940",
    900: "#114a38",
  },
  sapphire: {
    DEFAULT: "#285fb3",
    light: "#3478d4",
    50: "#f0f7ff",
    100: "#dcecff",
    200: "#b9d8ff",
    300: "#8abaff",
    400: "#5796f7",
    500: "#3478d4",
    600: "#285fb3",
    700: "#214d91",
    800: "#1f4277",
    900: "#1d385f",
  },
  cream: "#f8f6ef",
  ivory: "#fffdf7",
  pearl: "#faf9f4",
  porcelain: "#f6f5ef",
  white: "#ffffff",
  text: "#17233c",
  textSecondary: "#34415a",
  muted: "#666666",
  textLight: "#8a8f99",
  border: "#e6e2d6",
  borderLight: "#efede5",
  borderMedium: "#d8d2c1",
  borderGold: "#dfbf4f",
});

/* =========================================================
   ADMIN SHADOWS
========================================================= */
export const ADMIN_SHADOWS = Object.freeze({
  xs: "0 2px 8px rgba(7, 21, 47, 0.045)",
  sm: "0 4px 12px rgba(7, 21, 47, 0.06)",
  DEFAULT: "0 12px 30px rgba(7, 21, 47, 0.12)",
  md: "0 16px 36px rgba(7, 21, 47, 0.14)",
  lg: "0 22px 50px rgba(7, 21, 47, 0.16)",
  xl: "0 30px 70px rgba(7, 21, 47, 0.18)",
  button: "0 8px 20px rgba(7, 29, 73, 0.18)",
  buttonHover: "0 12px 28px rgba(7, 29, 73, 0.25)",
  gold: "0 8px 24px rgba(212, 175, 55, 0.20)",
  goldLg: "0 16px 40px rgba(212, 175, 55, 0.25)",
  modal: "0 30px 90px rgba(7, 21, 47, 0.28)",
  royal: "0 20px 60px rgba(7, 29, 73, 0.16)",
  luxury: "0 24px 80px rgba(7, 21, 47, 0.20)",
});

/* =========================================================
   ADMIN MOTION CSS
========================================================= */
export const ADMIN_MOTION_CSS = `
@keyframes admin-fade-in{from{opacity:0}to{opacity:1}}
@keyframes admin-fade-up{from{opacity:0;transform:translate3d(0,14px,0)}to{opacity:1;transform:none}}
@keyframes admin-fade-left{from{opacity:0;transform:translateX(14px)}to{opacity:1;transform:none}}
@keyframes admin-fade-right{from{opacity:0;transform:translateX(-14px)}to{opacity:1;transform:none}}
@keyframes admin-pop{0%{opacity:0;transform:scale(.85)}70%{transform:scale(1.05)}100%{opacity:1;transform:scale(1)}}
@keyframes admin-slide-in{from{opacity:0;transform:translate3d(0,-6px,0)}to{opacity:1;transform:none}}
@keyframes admin-spin{to{transform:rotate(360deg)}}
@keyframes admin-shake{0%,100%{transform:translateX(0)}20%,60%{transform:translateX(-4px)}40%,80%{transform:translateX(4px)}}
@keyframes admin-breathe{0%,100%{opacity:.55}50%{opacity:1}}
@keyframes admin-dock-in{from{opacity:0;transform:translateY(100%)}to{opacity:1;transform:translateY(0)}}
@keyframes admin-ribbon{0%,100%{background-position:0% 50%}50%{background-position:100% 50%}}
@keyframes admin-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}
@keyframes admin-shimmer{0%{transform:translateX(-130%)}100%{transform:translateX(230%)}}
@keyframes admin-pulse-ring{0%{box-shadow:0 0 0 0 rgba(212,175,55,.35)}70%{box-shadow:0 0 0 10px rgba(212,175,55,0)}100%{box-shadow:0 0 0 0 rgba(212,175,55,0)}}
@keyframes admin-gold-glow{0%,100%{box-shadow:0 0 0 rgba(212,175,55,0)}50%{box-shadow:0 0 28px rgba(212,175,55,.24)}}
@keyframes admin-check{0%{opacity:0;transform:scale(.5) rotate(-12deg)}70%{transform:scale(1.12) rotate(3deg)}100%{opacity:1;transform:scale(1) rotate(0)}}

.admin-fade-in{animation:admin-fade-in .3s ease-out both}
.admin-fade-up{animation:admin-fade-up .45s cubic-bezier(.16,1,.3,1) both}
.admin-fade-left{animation:admin-fade-left .45s cubic-bezier(.16,1,.3,1) both}
.admin-fade-right{animation:admin-fade-right .45s cubic-bezier(.16,1,.3,1) both}
.admin-pop{animation:admin-pop .25s cubic-bezier(.16,1,.3,1) both}
.admin-slide-in{animation:admin-slide-in .25s cubic-bezier(.16,1,.3,1) both}
.admin-spin{animation:admin-spin .9s linear infinite}
.admin-shake{animation:admin-shake .35s ease-in-out}
.admin-breathe{animation:admin-breathe 2.4s ease-in-out infinite}
.admin-dock-in{animation:admin-dock-in .4s cubic-bezier(.16,1,.3,1) both}
.admin-ribbon{background-size:200% 100%;animation:admin-ribbon 7s ease-in-out infinite}
.admin-float{animation:admin-float 4s ease-in-out infinite}
.admin-pulse-ring{animation:admin-pulse-ring 1.6s ease-out infinite}
.admin-gold-glow{animation:admin-gold-glow 3s ease-in-out infinite}
.admin-check{animation:admin-check .35s ease-out both}

.admin-busy::after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,transparent,rgba(255,255,255,.35),transparent);animation:admin-shimmer 1.1s linear infinite}

.admin-glass{
  background:linear-gradient(180deg,rgba(255,255,255,.94),rgba(255,255,255,.82));
  backdrop-filter:blur(18px) saturate(180%);
  -webkit-backdrop-filter:blur(18px) saturate(180%);
}

.admin-royal-glass{
  background:rgba(255,255,255,.78);
  border:1px solid rgba(212,175,55,.22);
  box-shadow:0 18px 50px rgba(7,21,47,.10);
  backdrop-filter:blur(18px);
  -webkit-backdrop-filter:blur(18px);
}

.admin-safe-top{padding-top:max(env(safe-area-inset-top),.5rem)}
.admin-safe-bottom{padding-bottom:max(env(safe-area-inset-bottom),.75rem)}
.admin-safe-x{
  padding-left:env(safe-area-inset-left,0);
  padding-right:env(safe-area-inset-right,0);
}

.admin-scroll{scrollbar-width:thin;scrollbar-color:#d4af37 #f8f6ef}
.admin-scroll::-webkit-scrollbar{width:8px;height:8px}
.admin-scroll::-webkit-scrollbar-track{background:#f8f6ef}
.admin-scroll::-webkit-scrollbar-thumb{
  background:linear-gradient(180deg,#e6c85c,#d4af37);
  border:2px solid #f8f6ef;
  border-radius:999px;
}
.admin-scroll::-webkit-scrollbar-thumb:hover{background:#8c6818}

.admin-noscroll{scrollbar-width:none}
.admin-noscroll::-webkit-scrollbar{display:none}

@media (max-width:639px){
  .admin-scope input:not([type=checkbox]):not([type=radio]),
  .admin-scope select,
  .admin-scope textarea,
  [role=dialog] input{font-size:16px!important}
}

@media (prefers-reduced-motion:reduce){
  .admin-fade-in,.admin-fade-up,.admin-fade-left,.admin-fade-right,
  .admin-pop,.admin-slide-in,.admin-spin,.admin-shake,.admin-breathe,
  .admin-dock-in,.admin-ribbon,.admin-float,.admin-pulse-ring,
  .admin-gold-glow,.admin-check,.admin-busy::after{animation:none!important}
  .admin-scope *{transition-duration:.01ms!important}
}
`;

const STYLE_ID = "sjr-admin-theme-v1";

export function useAdminStyles() {
  useEffect(() => {
    if (typeof document === "undefined" || document.getElementById(STYLE_ID)) return;
    const el = document.createElement("style");
    el.id = STYLE_ID;
    el.textContent = ADMIN_MOTION_CSS;
    document.head.appendChild(el);
  }, []);
}

/* =========================================================
   ADMIN ICONS
========================================================= */
const PATHS = {
  alert: "M12 3a9 9 0 100 18 9 9 0 000-18zM12 8v5M12 16.5v.01",
  chevron: "M6 9l6 6 6-6",
  chevronRight: "M9 6l6 6-6 6",
  close: "M6 6l12 12M18 6L6 18",
  check: "M5 12.5l4.5 4.5L19 7.5",
  search: "M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-4-4",
  spark: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z",
  tag: "M3 3h8l10 10-8 8L3 11V3zM7.5 7.5h.01",
  plus: "M12 5v14M5 12h14",
  ruler: "M3 17L17 3l4 4L7 21l-4-4zM8 12l2 2M11 9l2 2M14 6l2 2",
  loader: "M12 3a9 9 0 109 9",
  lock: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 017 0v3",
  inbox: "M3 13l3-8h12l3 8v6H3v-6zM3 13h5l1 2h6l1-2h5",
  calendar: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  rupee: "M7 5h10M7 9h10M7 5c5 0 7 2 7 4s-2 4-7 4l7 6",
  box: "M21 8l-9-4-9 4 9 4 9-4zM3 8v8l9 4 9-4V8M12 12v8",
  save: "M5 3h11l4 4v13a1 1 0 01-1 1H5a1 1 0 01-1-1V4a1 1 0 011-1zM8 3v5h7M8 21v-7h8v7",
  send: "M21 3L10 14M21 3l-7 18-4-8-8-4 19-6z",
  refresh: "M20 12a8 8 0 11-2.6-5.9L20 8M20 3v5h-5",
  text: "M4 6h16M4 12h16M4 18h10",
  factory: "M3 21V9l6 4V9l6 4V6h3v15H3z",
  globe: "M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18",
  award: "M12 3a5 5 0 100 10 5 5 0 000-10zM8.5 12.5L7 21l5-3 5 3-1.5-8.5",
  hash: "M5 9h14M5 15h14M10 4L8 20M16 4l-2 16",
  percent: "M19 5L5 19M7 5a2 2 0 100 4 2 2 0 000-4zM17 15a2 2 0 100 4 2 2 0 000-4z",
  shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3zM9 12l2 2 4-4",
  arrowUp: "M12 19V5M5 12l7-7 7 7",
  arrowDown: "M12 5v14M19 12l-7 7-7-7",
  arrowLeft: "M19 12H5M12 19l-7-7 7-7",
  arrowRight: "M5 12h14M12 5l7 7-7 7",
  user: "M12 2.5a5 5 0 100 10 5 5 0 000-10zM3.5 20.5a8.5 8.5 0 0117 0",
  mail: "M3 5h18v14H3zM3 7l9 6 9-6",
  phone: "M5 3h3l2 4-2.5 1.5a11 11 0 005 5L14 11l4 2v3a2 2 0 01-2.2 2A15 15 0 013 5.2 2 2 0 015 3z",
  store: "M3 8.5 4 4h16l1 4.5M4 8.5h16M5 8.5v10a1 1 0 001 1h12a1 1 0 001-1v-10M9 20v-5h6v5",
  pin: "M12 21s7-5.5 7-12a7 7 0 10-14 0c0 6.5 7 12 7 12zM12 12a3 3 0 100-6 3 3 0 000 6z",
  briefcase: "M3 7h18v13H3zM8 7V5a2 2 0 012-2h4a2 2 0 012 2v2",
  info: "M12 3a9 9 0 100 18 9 9 0 000-18zM12 8v4M12 16h.01",
  image: "M3 5h18v14H3zM8.5 10a1.5 1.5 0 100-3 1.5 1.5 0 000 3zM4 18l5-4 3 3 4-4 4 5",
  truck: "M3 6a2 2 0 012-2h9a2 2 0 012 2v3h2.3a2 2 0 011.66.9l2.7 4.06c.22.33.34.72.34 1.12V17a2 2 0 01-2 2h-1.17a3.5 3.5 0 11-6.66 0h-2.34a3.5 3.5 0 11-6.66 0H4a1 1 0 01-1-1V6z",
  layers: "M12 3l8.5 4.5L12 12 3.5 7.5 12 3zM3.5 12l8.5 4.5 8.5-4.5M3.5 16.5l8.5 4.5 8.5-4.5",
  grid: "M4 4h7v7H4V4zm9 0h7v7h-7V4zM4 13h7v7H4v-7zm9 0h7v7h-7v-7z",
  list: "M4 6h16M4 12h16M4 18h16",
  trash: "M3.5 5.5h13M8 3.5h4M6 5.5l.7 10a1.5 1.5 0 001.5 1.4h3.6a1.5 1.5 0 001.5-1.4l.7-10",
  edit: "M14.5 3.5l2 2-9 9H5.5v-2l9-9z",
  copy: "M8 8h11v11H8zM16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2",
  eye: "M2 10s3-6 8-6 8 6 8 6-3 6-8 6-8-6-8-6zM12 12a2.5 2.5 0 100-5 2.5 2.5 0 000 5z",
  eyeOff: "M3 3l14 14M8.7 8.7A2.5 2.5 0 0010 12.5a2.5 2.5 0 002.3-1.5M6.2 6.3C3.5 7.8 1.7 10 1.7 10s3 5 8.3 5c1.6 0 3-.4 4.2-1.1M12 5.2c-.7-.2-1.4-.2-2-.2",
  more: "M4 10a1.6 1.6 0 100 3.2 1.6 1.6 0 000-3.2zm6 0a1.6 1.6 0 100 3.2 1.6 1.6 0 000-3.2zm6 0a1.6 1.6 0 100 3.2 1.6 1.6 0 000-3.2z",
  share: "M15 5a2.5 2.5 0 100 5 2.5 2.5 0 000-5zM5 10a2.5 2.5 0 100 5 2.5 2.5 0 000-5zM15 15a2.5 2.5 0 100 5 2.5 2.5 0 000-5zM7.2 8.8l5.6-2.6M7.2 11.2l5.6 2.6",
  external: "M11 4h5v5M16 4l-7 7M13 11v4a1 1 0 01-1 1H5a1 1 0 01-1-1V8a1 1 0 011-1h4",
  cloud: "M7 18a5 5 0 01-.9-9.94A6 6 0 0117.7 8.2 4.5 4.5 0 0117.5 18H7z",
  rocket: "M14.5 2.5c3.3 0 6 2.7 6 6-.05 3.6-2.5 6.6-5.1 8.3l.4 2.7a1 1 0 01-1.6.9l-2.1-1.7-2.1 1.7a1 1 0 01-1.6-.9l.4-2.7C6 15.1 3.55 12.1 3.5 8.5c0-3.3 2.7-6 6-6h5zM12 6.75A1.75 1.75 0 1012 10.25 1.75 1.75 0 0012 6.75z",
  filter: "M3 5h18l-7 8v6l-4-2v-4L3 5z",
  download: "M12 3v12M7 10l5 5 5-5M5 21h14",
  upload: "M12 16V4m0 0L7 9m5-5l5 5M4 15v3a2 2 0 002 2h12a2 2 0 002-2v-3",
  link: "M10 14a4 4 0 005.66 0l3-3a4 4 0 00-5.66-5.66l-1 1M14 10a4 4 0 00-5.66 0l-3 3a4 4 0 005.66 5.66l1-1",
  gift: "M12 8v13m0-13V6a2 2 0 112 2h-2zm0 0V5.5A2.5 2.5 0 109.5 8H12zm-7 4h14M5 12a2 2 0 110-4h14a2 2 0 110 4M5 12v7a2 2 0 002 2h10a2 2 0 002-2v-7",
  rotate: "M3 12a9 9 0 103-6.7M3 3v5h5",
  swap: "M7 4v13l-3-3M17 20V7l3 3",
  cash: "M3 6h18v12H3zM12 12a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM6 10h.01M18 14h.01",
  clock: "M10 10a7.5 7.5 0 100 15 7.5 7.5 0 000-15zM10 5.5V10l3 2",
  ban: "M10 10a7.25 7.25 0 100 14.5 7.25 7.25 0 000-14.5zM4.75 4.75l10.5 10.5",
  building: "M3.5 17.5h13M5 17.5V6l5-3 5 3v11.5M8 10h.01M8 13.5h.01M12 10h.01M12 13.5h.01",
  chart: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  book: "M4.5 4.75A2.25 2.25 0 016.75 2.5h10.5A2.25 2.25 0 0119.5 4.75v14.5a.75.75 0 01-1.13.65L12 16.35l-6.37 3.55A.75.75 0 014.5 19.25V4.75zM7 5.5a.75.75 0 000 1.5h8a.75.75 0 000-1.5H7zm0 3.25a.75.75 0 000 1.5h5.5a.75.75 0 000-1.5H7z",
  flask: "M9 3h6M10 3v6.5L4.5 18a2 2 0 001.7 3h11.6a2 2 0 001.7-3L14 9.5V3M7.5 15h9",
  compass: "M12 12a9 9 0 100-18 9 9 0 000 18zm2.5-11.5l-1.6 4.4-4.4 1.6 1.6-4.4z",
  package: "M3 7l9-4 9 4-9 4-9-4zM3 7v10l9 4 9-4V7M12 11v10",
  ticket: "M3.5 7.5A2.5 2.5 0 016 5h12a2.5 2.5 0 012.5 2.5v1.25a1.75 1.75 0 000 3.5v1.25A2.5 2.5 0 0118 16H6a2.5 2.5 0 01-2.5-2.5v-1.25a1.75 1.75 0 000-3.5V7.5z",
  coin: "M12 2.5a9.5 9.5 0 100 19 9.5 9.5 0 000-19zM8.75 12h6.5a.75.75 0 010 1.5h-6.5a.75.75 0 010-1.5zm0-3.5h6.5a.75.75 0 010 1.5h-6.5a.75.75 0 010-1.5z",
  steps: "M4 6h6v6h6v6h4M4 6a1.5 1.5 0 100 3 1.5 1.5 0 000-3zM10 12a1.5 1.5 0 100 3 1.5 1.5 0 000-3zM16 18a1.5 1.5 0 100 3 1.5 1.5 0 000-3z",
  leaf: "M20.5 3.5a.75.75 0 00-.75-.75C11.5 2.75 5.5 6 5.5 12.5c0 1.5.4 2.9 1.1 4.1L4.3 18.9a.75.75 0 101.06 1.06l2.3-2.3a7.4 7.4 0 004.09 1.24c6.5 0 9.75-6 9.75-14.25 0-.08 0-.15-.01-.22l-1-.93z",
  draft: "M6 2a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8.5L14.5 2H6zm7.5 1.5L19 9h-5.5V3.5zM8 13h8a1 1 0 110 2H8a1 1 0 110-2zm0 3.5h5.5a1 1 0 110 2H8a1 1 0 110-2z",
};

export const AdminIcon = memo(function AdminIcon({ name, className = "h-4 w-4", fill = false }) {
  const d = PATHS[name] || PATHS.info;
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
      <path d={d} />
    </svg>
  );
});

export const AdminSpinner = ({ className = "h-4 w-4" }) => (
  <AdminIcon name="loader" className={`admin-spin ${className}`} />
);

/* =========================================================
   UTILITY FUNCTIONS
========================================================= */
export const cx = (...a) => a.filter(Boolean).join(" ");

export const hasValue = (x) => x !== undefined && x !== null && String(x).trim() !== "";

export const filled = (v) => (Array.isArray(v) ? v.length > 0 : hasValue(v));

export const formatCurrency = (value, symbol = "₹") => {
  const n = Number(value);
  if (!Number.isFinite(n)) return "";
  try {
    return `${symbol}${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  } catch {
    return `${symbol}${n.toFixed(2)}`;
  }
};

export const formatRelative = (ts) => {
  if (!ts) return "";
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 5) return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(ts).toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
};

export const clamp = (n, min = 0, max = 100) =>
  Math.min(max, Math.max(min, Number.isFinite(n) ? n : 0));

/* =========================================================
   ADMIN FIELD STYLES
========================================================= */
export const ADMIN_FIELD_BASE =
  "w-full rounded-xl border bg-white px-4 py-3 text-sm text-slate-900 shadow-sm outline-none transition-all duration-200 placeholder:text-slate-400 hover:border-slate-300 focus:ring-4 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400";

export const ADMIN_FIELD_OK =
  "border-slate-200 focus:border-amber-500 focus:ring-amber-500/10";

export const ADMIN_FIELD_BAD =
  "border-rose-300 bg-rose-50/40 focus:border-rose-500 focus:ring-rose-500/10";

/* =========================================================
   ADMIN PROGRESS RING
========================================================= */
export const AdminProgressRing = memo(function AdminProgressRing({
  value = 0,
  size = 44,
  stroke = 4,
  variant = "gold",
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.min(100, Math.max(0, value));
  const done = v === 100;

  const strokeColor = done
    ? "stroke-emerald-500"
    : variant === "gold"
    ? "stroke-amber-500"
    : variant === "navy"
    ? "stroke-slate-700"
    : "stroke-amber-500";

  return (
    <div
      className="relative shrink-0"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${v}% complete`}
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
          strokeWidth={stroke}
          className="fill-none stroke-slate-200"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (c * v) / 100}
          className={`fill-none transition-[stroke-dashoffset] duration-700 ease-out ${strokeColor}`}
        />
      </svg>
      <span
        className={`absolute inset-0 grid place-items-center text-[10px] font-bold tabular-nums ${
          done ? "text-emerald-600" : "text-slate-600"
        }`}
      >
        {v}%
      </span>
    </div>
  );
});

export default {
  ADMIN_COLORS,
  ADMIN_SHADOWS,
  ADMIN_MOTION_CSS,
  useAdminStyles,
  AdminIcon,
  AdminSpinner,
  AdminProgressRing,
  cx,
  hasValue,
  filled,
  formatCurrency,
  formatRelative,
  clamp,
  ADMIN_FIELD_BASE,
  ADMIN_FIELD_OK,
  ADMIN_FIELD_BAD,
};