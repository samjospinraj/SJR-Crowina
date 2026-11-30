"use strict";

/* =========================================================
   SJR CROWNIA
   SELLER INFORMATION · v2 · 2026 redesign
   ---------------------------------------------------------
   Mirrors controllers/seller/profile/sellerProfileController.js

   IDENTITY (locked — comes from LOGIN/JWT)
     • email → emailSource = LOGIN
     • phone → phoneSource = LOGIN

   EDITABLE
     • avatarUrl / profileImage
     • fullName (sellerName)
     • storeName (businessName)
     • bio (businessDetails)
     • altPhone, whatsappNumber
     • address, landmark, area
     • city, state, pincode, country
     • businessType, gstNumber, panNumber

   FLOWS
     • First-time → POST  /seller/profile
     • Existing   → PATCH /seller/profile
     • Upsert     → PUT   /seller/profile

   LAYOUT
     • Sticky top action bar — Save / Cancel
     • Mobile floating bottom dock (auto-hides when top bar visible)
     • Jump chips (horizontal scroll)
     • Live seller card preview
     • Reduced-motion aware
========================================================= */

import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

/* =========================================================
   CONSTANTS
========================================================= */

const LIMITS = Object.freeze({
  fullName:     { min: 2,  max: 120 },
  storeName:    { min: 2,  max: 180 },
  bio:          { min: 0,  max: 5000 },
  altPhone:     { min: 6,  max: 20 },
  whatsapp:     { min: 6,  max: 20 },
  address:      { min: 5,  max: 500 },
  landmark:     { min: 0,  max: 180 },
  area:         { min: 0,  max: 180 },
  city:         { min: 2,  max: 100 },
  state:        { min: 2,  max: 100 },
  pincode:      { min: 4,  max: 10 },
  country:      { min: 2,  max: 100 },
  gstNumber:    { min: 15, max: 15 },
  panNumber:    { min: 10, max: 10 },
  avatarUrl:    { min: 1,  max: 1000 },
});

const BUSINESS_TYPES = Object.freeze([
  { value: "INDIVIDUAL",       label: "Individual",       icon: "👤" },
  { value: "SOLE_PROPRIETOR",  label: "Sole proprietor",  icon: "🧑‍💼" },
  { value: "PARTNERSHIP",      label: "Partnership",      icon: "🤝" },
  { value: "PRIVATE_LIMITED",  label: "Private limited",  icon: "🏢" },
  { value: "LLP",              label: "LLP",              icon: "🏛️" },
  { value: "OTHER",            label: "Other",            icon: "✦" },
]);

const CTRL_RE  = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
const GST_RE   = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const PAN_RE   = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
const PHONE_RE = /^[+]?[\d\s()-]{6,20}$/;

const SECTIONS = [
  { id: "si-display",  label: "Display" },
  { id: "si-contact",  label: "Contact" },
  { id: "si-location", label: "Location" },
  { id: "si-business", label: "Business" },
];

const SELLER_FORM_FIELDS = Object.freeze([
  "avatarUrl", "fullName", "storeName", "bio", "altPhone", "whatsappNumber",
  "address", "landmark", "area", "city", "state", "pincode", "country",
  "businessType", "gstNumber", "panNumber",
]);

const sellerFormKey = (value = {}) =>
  JSON.stringify(SELLER_FORM_FIELDS.map((field) => value[field] ?? ""));

/* =========================================================
   VALIDATOR — mirrors server-side SellerProfile model
========================================================= */

export function validateSellerProfile(v = {}) {
  const errors = {};

  const text = (field, label, limits, required = false) => {
    const s = String(v[field] ?? "").trim();
    if (!s) {
      if (required) errors[field] = `${label} is required.`;
      return;
    }
    if (CTRL_RE.test(s)) {
      errors[field] = `${label} contains invalid characters.`;
    } else if (limits.min !== undefined && s.length < limits.min) {
      errors[field] = `Must be at least ${limits.min} characters.`;
    } else if (limits.max !== undefined && s.length > limits.max) {
      errors[field] = `Must not exceed ${limits.max} characters.`;
    }
  };

  text("fullName",  "Full name",  LIMITS.fullName,  true);
  text("storeName", "Store name", LIMITS.storeName, true);
  text("bio",       "Bio",        LIMITS.bio);
  text("address",   "Address",    LIMITS.address,   true);
  text("landmark",  "Landmark",   LIMITS.landmark);
  text("area",      "Area",       LIMITS.area);
  text("city",      "City",       LIMITS.city,      true);
  text("state",     "State",      LIMITS.state,     true);
  text("pincode",   "Pincode",    LIMITS.pincode,   true);
  text("country",   "Country",    LIMITS.country,   true);

  const alt = String(v.altPhone ?? "").trim();
  if (alt && !PHONE_RE.test(alt)) errors.altPhone = "Enter a valid phone number.";

  const wa = String(v.whatsappNumber ?? "").trim();
  if (wa && !PHONE_RE.test(wa)) errors.whatsappNumber = "Enter a valid WhatsApp number.";

  const avatar = String(v.avatarUrl ?? "").trim();
  if (avatar) {
    if (CTRL_RE.test(avatar)) errors.avatarUrl = "Image URL contains invalid characters.";
    else if (avatar.length > LIMITS.avatarUrl.max) errors.avatarUrl = `Must not exceed ${LIMITS.avatarUrl.max} characters.`;
    else if (!/^(https?:\/\/[^\s]+|\/[^\s]+)$/i.test(avatar)) errors.avatarUrl = "Must be a valid HTTP/HTTPS URL or relative path.";
  }

  const gst = String(v.gstNumber ?? "").trim().toUpperCase();
  if (gst && !GST_RE.test(gst)) errors.gstNumber = "Enter a valid 15-character GSTIN.";

  const pan = String(v.panNumber ?? "").trim().toUpperCase();
  if (pan && !PAN_RE.test(pan)) errors.panNumber = "Enter a valid 10-character PAN.";

  return errors;
}

/* =========================================================
   STYLES
========================================================= */

const STYLES = `
@keyframes si-in{from{opacity:0}to{opacity:1}}
@keyframes si-pop{from{opacity:0;transform:scale(.92)}to{opacity:1;transform:none}}
@keyframes si-rise{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
@keyframes si-shake{0%,100%{transform:translateX(0)}25%{transform:translateX(-4px)}75%{transform:translateX(4px)}}
@keyframes si-breathe{0%,100%{opacity:.45}50%{opacity:1}}
@keyframes si-slide{from{transform:translateX(-100%)}to{transform:translateX(100%)}}
@keyframes si-dock-in{from{opacity:0;transform:translateY(20px)}to{opacity:1;transform:none}}
@keyframes si-spin{to{transform:rotate(360deg)}}

.si-in{animation:si-in .2s ease-out both}
.si-pop{animation:si-pop .2s cubic-bezier(.16,1,.3,1) both}
.si-rise{animation:si-rise .22s cubic-bezier(.16,1,.3,1) both}
.si-shake{animation:si-shake .35s cubic-bezier(.36,.07,.19,.97) both}
.si-breathe{animation:si-breathe 2.2s ease-in-out infinite}
.si-dock-in{animation:si-dock-in .3s cubic-bezier(.16,1,.3,1) both}
.si-spin{animation:si-spin .8s linear infinite}
.si-busy::after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,transparent,rgba(255,255,255,.35),transparent);animation:si-slide 1.1s linear infinite}

.si-collapse{display:grid;grid-template-rows:0fr;visibility:hidden;opacity:0;
  transition:grid-template-rows .32s cubic-bezier(.16,1,.3,1),opacity .24s ease-out,visibility 0s .32s}
.si-collapse[data-open="true"]{grid-template-rows:1fr;visibility:visible;opacity:1;transition-delay:0s}
.si-collapse>div{overflow:hidden;min-height:0}

.si-scroll{scrollbar-width:thin;scrollbar-color:rgb(203 213 225) transparent}
.si-scroll::-webkit-scrollbar{width:6px;height:6px}
.si-scroll::-webkit-scrollbar-thumb{background:rgb(203 213 225);border-radius:9999px}
.si-noscroll{scrollbar-width:none}
.si-noscroll::-webkit-scrollbar{display:none}

.si-glass{background:rgba(255,255,255,.92);backdrop-filter:blur(18px) saturate(170%);-webkit-backdrop-filter:blur(18px) saturate(170%)}
.si-safe-top{padding-top:max(env(safe-area-inset-top),.5rem)}
.si-safe-bottom{padding-bottom:max(env(safe-area-inset-bottom),.75rem)}
.si-dock{padding-bottom:max(env(safe-area-inset-bottom),.75rem)}

@media (max-width:639px){
  .si-scope input:not([type=checkbox]):not([type=radio]),.si-scope select,.si-scope textarea,
  [role=dialog] input{font-size:16px!important}
}
@media (prefers-reduced-motion:reduce){
  .si-in,.si-pop,.si-rise,.si-shake,.si-breathe,.si-dock-in,.si-spin,.si-busy::after{animation:none!important}
  .si-collapse{transition:none!important}
  .si-scope *{transition-duration:.01ms!important}
}
`;

const STYLE_ID = "sjr-seller-information-v2";

function useSellerStyles() {
  useEffect(() => {
    if (typeof document === "undefined" || document.getElementById(STYLE_ID)) return;
    const el = document.createElement("style");
    el.id = STYLE_ID;
    el.textContent = STYLES;
    document.head.appendChild(el);
  }, []);
}

/* =========================================================
   HELPERS
========================================================= */

const cx = (...a) => a.filter(Boolean).join(" ");
const hasValue = (x) => x !== undefined && x !== null && String(x).trim() !== "";
const filled = (v) => (Array.isArray(v) ? v.length > 0 : hasValue(v));

const initials = (s) => {
  const n = String(s ?? "").trim();
  if (!n) return "SR";
  const parts = n.split(/\s+/).slice(0, 2);
  return parts.map((p) => p[0]?.toUpperCase() || "").join("") || "SR";
};

/* =========================================================
   ICONS
========================================================= */

const PATHS = {
  alert:    "M12 3a9 9 0 100 18 9 9 0 000-18zM12 8v5M12 16.5v.01",
  chevron:  "M6 9l6 6 6-6",
  close:    "M6 6l12 12M18 6L6 18",
  check:    "M5 12.5l4.5 4.5L19 7.5",
  user:     "M12 2.5a5 5 0 100 10 5 5 0 000-10zM3.5 20.5a8.5 8.5 0 0117 0",
  lock:     "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 017 0v3",
  mail:     "M3 5h18v14H3zM3 7l9 6 9-6",
  phone:    "M5 3h3l2 4-2.5 1.5a11 11 0 005 5L14 11l4 2v3a2 2 0 01-2.2 2A15 15 0 013 5.2 2 2 0 015 3z",
  store:    "M3 8.5 4 4h16l1 4.5M4 8.5h16M5 8.5v10a1 1 0 001 1h12a1 1 0 001-1v-10M9 20v-5h6v5",
  pin:      "M12 21s7-5.5 7-12a7 7 0 10-14 0c0 6.5 7 12 7 12zM12 12a3 3 0 100-6 3 3 0 000 6z",
  briefcase:"M3 7h18v13H3zM8 7V5a2 2 0 012-2h4a2 2 0 012 2v2",
  shield:   "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3zM9 12l2 2 4-4",
  info:     "M12 3a9 9 0 100 18 9 9 0 000-18zM12 8v4M12 16h.01",
  image:    "M3 5h18v14H3zM8.5 10a1.5 1.5 0 100-3 1.5 1.5 0 000 3zM4 18l5-4 3 3 4-4 4 5",
  save:     "M5 3h11l4 4v13a1 1 0 01-1 1H5a1 1 0 01-1-1V4a1 1 0 011-1zM8 3v5h7M8 21v-7h8v7",
  refresh:  "M20 12a8 8 0 11-2.6-5.9L20 8M20 3v5h-5",
  loader:   "M12 3a9 9 0 109 9",
  arrowUp:  "M12 19V5M5 12l7-7 7 7",
};

const Ico = memo(function Ico({ n, className = "h-4 w-4" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d={PATHS[n]} />
    </svg>
  );
});

const Spinner = ({ className = "h-4 w-4" }) => <Ico n="loader" className={cx("si-spin", className)} />;

/* =========================================================
   PROGRESS RING
========================================================= */

const R = 21;
const C = 2 * Math.PI * R;

const ProgressRing = memo(function ProgressRing({ percent = 0, size = 52, dark = false }) {
  const p = Math.max(0, Math.min(100, percent));
  return (
    <div role="img" aria-label={`${p}% complete`} className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg viewBox="0 0 56 56" className="-rotate-90" style={{ width: size, height: size }} aria-hidden="true">
        <circle cx="28" cy="28" r={R} fill="none" strokeWidth="4" stroke="currentColor" className={dark ? "text-white/10" : "text-slate-200"} />
        <circle
          cx="28" cy="28" r={R} fill="none" strokeWidth="4" strokeLinecap="round" stroke="currentColor"
          strokeDasharray={`${(C * p) / 100} ${C}`}
          className={cx("transition-[stroke-dasharray] duration-700 ease-out", p === 100 ? "text-emerald-400" : "text-seller-gold-500")}
        />
      </svg>
      <span className={cx("absolute text-[11px] font-black tabular-nums", dark ? "text-white" : "text-slate-700")}>{p}%</span>
    </div>
  );
});

/* =========================================================
   FIELD SHELL
========================================================= */

const fieldCls = (err) =>
  cx(
    "w-full rounded-2xl border bg-white px-4 py-3.5 text-[15px] text-slate-900 outline-none transition-[border-color,box-shadow] duration-200 placeholder:text-slate-400 focus:ring-4 disabled:cursor-not-allowed disabled:bg-slate-50",
    err
      ? "border-rose-300 bg-rose-50/40 focus:border-rose-500 focus:ring-rose-500/10 si-shake"
      : "border-slate-200 hover:border-slate-300 focus:border-seller-gold-500 focus:ring-seller-gold-500/15"
  );

const Counter = ({ value, max, min }) => {
  const len = String(value ?? "").trim().length;
  return (
    <span className={cx("text-[11px] font-medium tabular-nums transition-colors", len > max ? "text-rose-500" : len > max * 0.85 ? "text-amber-500" : "text-slate-400")} aria-live="polite">
      {len}<span className="text-slate-300">/{max}</span>
      {min && len > 0 && len < min && <span className="ml-1 text-amber-500">min {min}</span>}
    </span>
  );
};

function Field({ id, label, required, optional, hint, error, show, valid, icon, counter, action, className, children }) {
  const showError = show && error;
  return (
    <div className={cx("group min-w-0", className)} data-invalid={showError ? "true" : undefined}>
      <div className="mb-1.5 flex items-center justify-between gap-3">
        <label id={`${id}-label`} htmlFor={id} className="flex min-w-0 items-center gap-1.5 text-[13px] font-semibold text-slate-700 transition-colors group-focus-within:text-seller-gold-700">
          {icon && <Ico n={icon} className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-colors group-focus-within:text-seller-gold-600" />}
          <span className="truncate">{label}</span>
          {required && <span className="text-rose-500" aria-hidden="true">*</span>}
          {optional && !required && <span className="text-[11px] font-medium text-slate-400">optional</span>}
          {valid && !showError && (
            <span className="si-pop grid h-4 w-4 shrink-0 place-items-center rounded-full bg-emerald-500 text-white"><Ico n="check" className="h-2.5 w-2.5" /></span>
          )}
        </label>
        <div className="flex shrink-0 items-center gap-2">{action}{counter}</div>
      </div>

      {children}

      <div className="mt-1.5 min-h-[18px]">
        {showError ? (
          <p id={`${id}-error`} role="alert" className="si-rise flex items-start gap-1.5 text-[12px] font-medium leading-snug text-rose-600">
            <Ico n="alert" className="mt-px h-3.5 w-3.5 shrink-0" /><span>{error}</span>
          </p>
        ) : hint ? (
          <p id={`${id}-hint`} className="text-[12px] leading-snug text-slate-400">{hint}</p>
        ) : null}
      </div>
    </div>
  );
}

/* =========================================================
   LOCKED IDENTITY
========================================================= */

const LockedIdentity = memo(function LockedIdentity({ email, phone, delay = 0 }) {
  return (
    <div className="si-rise relative overflow-hidden rounded-2xl border border-sky-200 bg-gradient-to-br from-sky-50 via-white to-white p-4" style={{ animationDelay: `${delay}ms` }}>
      <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-sky-400 to-sky-600" />

      <div className="mb-3 flex items-center gap-2">
        <span aria-hidden="true" className="grid h-7 w-7 place-items-center rounded-xl bg-sky-100 text-sky-700 ring-1 ring-inset ring-sky-200">
          <Ico n="lock" className="h-3.5 w-3.5" />
        </span>
        <p className="text-[10px] font-black uppercase tracking-[0.14em] text-sky-700">
          Login identity · locked
        </p>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2">
          <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-500">
            <Ico n="mail" className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Email</p>
            <p className="truncate text-[13px] font-semibold text-slate-800">{email || "—"}</p>
          </div>
          <Ico n="lock" className="h-3.5 w-3.5 shrink-0 text-slate-400" />
        </div>

        <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2">
          <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-500">
            <Ico n="phone" className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Phone</p>
            <p className="truncate text-[13px] font-semibold text-slate-800">{phone || "—"}</p>
          </div>
          <Ico n="lock" className="h-3.5 w-3.5 shrink-0 text-slate-400" />
        </div>
      </div>

      <p className="mt-3 text-[11px] font-medium leading-4 text-slate-500">
        These come from your login. To change them, update your account credentials from account settings.
      </p>
    </div>
  );
});

/* =========================================================
   SELLER PREVIEW
========================================================= */

const Chip = memo(function Chip({ icon, children }) {
  return (
    <span className="si-pop inline-flex items-center gap-1 rounded-full border border-seller-gold-200 bg-white px-2 py-0.5 text-[10px] font-bold text-seller-gold-deep">
      <span aria-hidden="true">{icon}</span>
      <span className="truncate">{children}</span>
    </span>
  );
});

const SellerPreview = memo(function SellerPreview({
  fullName, storeName, bio, avatarUrl, businessType, city, country,
}) {
  const bt = BUSINESS_TYPES.find((b) => b.value === businessType);
  const hasName = String(fullName ?? "").trim().length > 0;

  return (
    <div aria-hidden="true" className="relative overflow-hidden rounded-2xl border border-seller-gold-200 bg-gradient-to-br from-seller-gold-50 via-white to-white p-4 sm:p-5">
      <div className="flex items-start gap-4">
        <span className="relative grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-2xl bg-gradient-to-br from-seller-gold-100 to-seller-gold-200 ring-2 ring-white shadow-md">
          {avatarUrl ? (
            <img src={avatarUrl} alt="" className="h-full w-full object-cover" onError={(e) => (e.target.style.display = "none")} />
          ) : (
            <span className="text-[18px] font-black text-seller-gold-deep">{initials(fullName || storeName)}</span>
          )}

          {hasName && (
            <span className="si-pop absolute -bottom-1 -right-1 grid h-6 w-6 place-items-center rounded-full bg-emerald-500 text-white ring-2 ring-white">
              <Ico n="check" className="h-3 w-3" />
            </span>
          )}
        </span>

        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-black uppercase tracking-[0.14em] text-seller-gold-deep">Buyer sees</p>

          <p className="mt-0.5 truncate text-[15px] font-black tracking-tight text-slate-900 sm:text-base">
            {storeName?.trim() || fullName?.trim() || "Your store name"}
          </p>

          {fullName && fullName !== storeName && (
            <p className="mt-0.5 truncate text-[12px] font-semibold text-slate-500">by {fullName}</p>
          )}

          {(bt || city || country) && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {bt && <Chip icon={bt.icon}>{bt.label}</Chip>}
              {(city || country) && (
                <Chip icon="📍">{[city, country].filter(Boolean).join(", ")}</Chip>
              )}
            </div>
          )}
        </div>
      </div>

      {bio && bio.trim().length > 0 && (
        <p className="mt-3 line-clamp-3 text-[12px] font-medium leading-5 text-slate-600">{bio}</p>
      )}
    </div>
  );
});

/* =========================================================
   SECTION CARD
========================================================= */

const SectionCard = memo(function SectionCard({
  id, icon, title, subtitle, children, defaultOpen = true, errorCount = 0, forceOpen = 0,
}) {
  const [open, setOpen] = useState(defaultOpen);

  useEffect(() => { if (errorCount > 0) setOpen(true); }, [errorCount, forceOpen]);

  return (
    <section
      id={id}
      className={cx(
        "scroll-mt-32 overflow-hidden rounded-3xl border bg-white shadow-[0_1px_2px_rgba(15,23,42,.04),0_12px_32px_-24px_rgba(15,23,42,.25)] transition-colors duration-300",
        errorCount > 0 ? "border-rose-200" : "border-slate-200"
      )}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={`${id}-body`}
        className="flex w-full items-center gap-3.5 px-4 py-4 text-left transition-colors hover:bg-slate-50/70 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-seller-gold-500/20 sm:gap-4 sm:px-6 sm:py-5"
      >
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-seller-gold-600 text-white shadow-lg shadow-seller-gold-600/25" aria-hidden="true">
          <Ico n={icon} className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h3 className="text-[16px] font-bold tracking-tight text-slate-900">{title}</h3>
            {errorCount > 0 && (
              <span className="si-pop inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-600 ring-1 ring-inset ring-rose-200">
                <Ico n="alert" className="h-3 w-3" />{errorCount} to fix
              </span>
            )}
          </span>
          <span className="mt-0.5 block text-[13px] leading-snug text-slate-500">{subtitle}</span>
        </span>
        <span aria-hidden="true" className={cx("grid h-9 w-9 shrink-0 place-items-center rounded-full transition-all duration-300", open ? "rotate-180 bg-slate-900 text-white" : "bg-slate-100 text-slate-500")}>
          <Ico n="chevron" className="h-4 w-4" />
        </span>
      </button>

      <div className="si-collapse" data-open={open ? "true" : "false"}>
        <div>
          <div id={`${id}-body`} className="border-t border-slate-100 px-4 py-5 sm:px-6 sm:py-6">{children}</div>
        </div>
      </div>
    </section>
  );
});

/* =========================================================
   TOP ACTION BAR — Save + Cancel
========================================================= */

const TopBar = memo(function TopBar({
  onSave, onCancel, onReset,
  saving, dirty, errorCount, showErrors, disabled, cancelDisabled,
  completion, sections, onJump, top = 0,
}) {
  const busy = saving;
  const hasErrors = showErrors && errorCount > 0;

  const status = hasErrors
    ? { dot: "bg-rose-500", title: `${errorCount} thing${errorCount > 1 ? "s" : ""} to fix`, text: "Check the highlighted fields.", tone: "text-rose-700" }
    : dirty
      ? { dot: "bg-amber-500 si-breathe", title: "Unsaved changes", text: "Save your profile when ready.", tone: "text-slate-800" }
      : { dot: "bg-emerald-500", title: "All changes saved", text: "You can leave this page safely.", tone: "text-emerald-700" };

  const ghost = "inline-flex h-11 items-center justify-center gap-2 rounded-xl border px-3.5 text-[13px] font-semibold transition-all duration-150 active:scale-[.97] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-seller-gold-500/25 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-50 disabled:text-slate-400 disabled:active:scale-100";

  return (
    <div
      className="si-glass si-safe-top sticky z-40 -mx-3 mb-4 border-b border-slate-200/80 px-3 pb-2.5 sm:-mx-6 sm:px-6"
      style={{ top }}
      role="region"
      aria-label="Save actions"
    >
      <div className="mx-auto flex max-w-7xl items-center gap-3 2xl:max-w-[1600px]">
        <ProgressRing percent={completion} size={44} />

        <div className="min-w-0 flex-1 hidden min-[500px]:block" aria-live="polite">
          <p className={cx("flex items-center gap-2 truncate text-[14px] font-bold", status.tone)}>
            <span className={cx("inline-block h-2 w-2 shrink-0 rounded-full", status.dot)} />
            <span className="truncate">{status.title}</span>
          </p>
          <p className="hidden truncate text-[12px] text-slate-500 md:block">{status.text}</p>
        </div>
        <div className="flex-1 min-[500px]:hidden" aria-hidden="true" />

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onReset}
            disabled={!dirty || busy || disabled}
            aria-label="Undo all changes"
            title="Undo all changes"
            className={cx(ghost, "hidden w-11 border-slate-300 bg-white px-0 text-slate-600 hover:bg-slate-50 md:inline-flex")}
          >
            <Ico n="refresh" />
          </button>

          <button
            type="button"
            onClick={onCancel}
            disabled={busy || disabled || cancelDisabled}
            aria-label="Cancel"
            className={cx(ghost, "w-11 border-slate-300 bg-white px-0 text-slate-600 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 sm:w-auto sm:px-4")}
          >
            <Ico n="close" />
            <span className="hidden sm:inline">Cancel</span>
          </button>

          <button
            type="button"
            onClick={onSave}
            disabled={busy || disabled}
            aria-busy={busy || undefined}
            className="relative inline-flex h-11 items-center justify-center gap-2 overflow-hidden rounded-xl bg-seller-gold-600 px-4 text-[13px] font-semibold text-white shadow-lg shadow-seller-gold-600/30 transition-all duration-150 hover:bg-seller-gold-700 active:scale-[.97] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-seller-gold-500/30 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none disabled:active:scale-100"
          >
            {busy ? <Spinner className="border-white/40 border-t-white" /> : <Ico n="save" />}
            <span className="hidden sm:inline">{busy ? "Saving…" : "Save changes"}</span>
            <span className="sm:hidden">{busy ? "…" : "Save"}</span>
            {busy && <span className="si-busy absolute inset-0" aria-hidden="true" />}
          </button>
        </div>
      </div>

      <nav aria-label="Jump to section" className="si-noscroll mx-auto mt-2 flex max-w-7xl gap-1.5 overflow-x-auto px-0.5 pb-1 2xl:max-w-[1600px]">
        {sections.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => onJump(s.id)}
            className={cx(
              "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-seller-gold-500/25",
              s.errors ? "bg-rose-50 text-rose-700 hover:bg-rose-100"
                : s.complete ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            )}
          >
            {s.errors ? <Ico n="alert" className="h-3 w-3" /> : s.complete ? <Ico n="check" className="h-3 w-3" /> : null}
            {s.label}
          </button>
        ))}
      </nav>

      <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 bg-slate-200/70">
        <span className="block h-full bg-seller-gold-500 transition-[width] duration-700 ease-out" style={{ width: `${completion}%` }} />
      </span>
    </div>
  );
});

/* =========================================================
   MOBILE FLOATING DOCK
========================================================= */

const MobileDock = memo(function MobileDock({
  onSave, onCancel, dirty, saving, errorCount, showErrors, disabled, cancelDisabled, completion,
}) {
  const [visible, setVisible] = useState(false);
  const busy = saving;
  const hasErrors = showErrors && errorCount > 0;

  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setVisible(window.scrollY > 320));
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => { window.removeEventListener("scroll", onScroll); cancelAnimationFrame(raf); };
  }, []);

  if (!visible) return null;

  return (
    <div className="si-dock si-dock-in fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-md sm:hidden" role="region" aria-label="Quick actions">
      <div className="flex items-center gap-2.5 px-3 pt-2.5">
        <ProgressRing percent={completion} size={34} />
        <div className="min-w-0 flex-1">
          <p className={cx("truncate text-[11px] font-black", hasErrors ? "text-rose-600" : dirty ? "text-slate-800" : "text-emerald-600")}>
            {hasErrors ? `${errorCount} to fix` : dirty ? "Unsaved changes" : "All changes saved"}
          </p>
          <p className="text-[10px] font-semibold text-slate-400">{completion}% complete</p>
        </div>
      </div>

      <div className="grid grid-cols-[1fr_1.2fr] gap-2 px-3 pb-2.5 pt-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={busy || disabled || cancelDisabled}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white text-[13px] font-semibold text-slate-700 transition active:scale-[.97] hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"
        >
          <Ico n="close" />
          Cancel
        </button>

        <button
          type="button"
          onClick={onSave}
          disabled={busy || disabled}
          aria-busy={busy || undefined}
          className="relative inline-flex h-11 items-center justify-center gap-2 overflow-hidden rounded-xl bg-seller-gold-600 text-[13px] font-semibold text-white shadow-lg shadow-seller-gold-600/30 transition active:scale-[.97] disabled:bg-slate-300"
        >
          {busy ? <Spinner className="border-white/40 border-t-white" /> : <Ico n="save" />}
          {busy ? "Saving…" : "Save changes"}
          {busy && <span className="si-busy absolute inset-0" aria-hidden="true" />}
        </button>
      </div>
    </div>
  );
});

/* =========================================================
   AVATAR FIELD
========================================================= */

const AvatarField = memo(function AvatarField({
  value, fallbackText, onChange, disabled, hasError,
}) {
  const [draft, setDraft] = useState(value ?? "");

  useEffect(() => { setDraft(value ?? ""); }, [value]);

  const commit = () => onChange?.(draft.trim());
  const isUrl = typeof value === "string" && value.trim().length > 0;

  return (
    <div className="flex items-start gap-3.5">
      <span
        aria-hidden="true"
        className={cx(
          "relative grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-2xl ring-1 ring-inset transition",
          hasError ? "bg-rose-50 ring-rose-200" : "bg-gradient-to-br from-seller-gold-100 to-seller-gold-200 ring-seller-gold-300/70"
        )}
      >
        {isUrl ? (
          <img src={value} alt="" className="h-full w-full object-cover" onError={(e) => { e.target.style.display = "none"; }} />
        ) : (
          <span className="text-[18px] font-black text-seller-gold-deep">{initials(fallbackText)}</span>
        )}
      </span>

      <div className="min-w-0 flex-1">
        <label htmlFor="si-avatar" className="mb-1.5 block text-[13px] font-semibold tracking-tight text-slate-700">
          Profile image URL
        </label>
        <div className="relative">
          <span aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
            <Ico n="image" className="h-4 w-4" />
          </span>
          <input
            id="si-avatar"
            type="text"
            value={draft}
            disabled={disabled}
            maxLength={LIMITS.avatarUrl.max}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            placeholder="https://cdn.example.com/avatar.jpg"
            className={cx(fieldCls(hasError), "min-h-[38px] py-2 pl-10 font-mono text-[12px]")}
          />
        </div>
        <p className="mt-1 text-[11.5px] text-slate-400">Leave empty to use your initials.</p>
      </div>
    </div>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */

export default function SellerInformation({
  /* From JWT — locked */
  email = "",
  phone = "",

  /* Editable profile */
  value = {},
  onChange,

  /* Meta */
  exists = false,
  isProfileComplete = false,
  disabled = false,
  showAllErrors = false,

  /* Save */
  onSave,
  onCancel,
  onReset,
  saving = false,
  dirty: dirtyProp,
  cancelDisabled = false,
}) {
  useSellerStyles();

  const rootRef = useRef(null);
  const valueRef = useRef(value);
  useEffect(() => { valueRef.current = value; }, [value]);

  const [touched, setTouched] = useState({});
  const [attempted, setAttempted] = useState(false);
  const [forceOpen, setForceOpen] = useState(0);

  const showErrors = showAllErrors || attempted;

  const errors = useMemo(() => validateSellerProfile(value), [value]);
  const errorCount = Object.keys(errors).length;

  const visible = useCallback(
    (field) => (touched[field] || showErrors) && errors[field],
    [touched, showErrors, errors]
  );

  const markTouched = useCallback((field) => {
    setTouched((prev) => (prev[field] ? prev : { ...prev, [field]: true }));
  }, []);

  const set = useCallback(
    (patch) => onChange?.({ ...valueRef.current, ...patch }),
    [onChange]
  );

  /* ---------- COMPLETION ---------- */
  const completion = useMemo(() => {
    const required = ["fullName", "storeName", "address", "city", "state", "pincode", "country"];
    const optional = ["avatarUrl", "bio", "altPhone"];
    const total = required.length + optional.length;
    let filledCount = 0;
    for (const f of required) if (String(value[f] ?? "").trim()) filledCount += 1;
    for (const f of optional) if (String(value[f] ?? "").trim()) filledCount += 1;
    return Math.round((filledCount / total) * 100);
  }, [value]);

  /* ---------- SECTION INFO ---------- */
  const sectionInfo = useMemo(() => {
    const map = {
      "si-display":  ["avatarUrl", "fullName", "storeName", "bio"],
      "si-contact":  ["altPhone", "whatsappNumber"],
      "si-location": ["address", "landmark", "area", "city", "state", "pincode", "country"],
      "si-business": ["businessType", "gstNumber", "panNumber"],
    };
    const out = {};
    for (const s of SECTIONS) {
      const fields = map[s.id] || [];
      const done = fields.filter((f) => filled(value[f])).length;
      const errs = showErrors ? fields.filter((f) => errors[f]).length : 0;
      out[s.id] = {
        done,
        total: fields.length,
        errors: errs,
        complete: done === fields.length && errs === 0,
      };
    }
    return out;
  }, [value, errors, showErrors]);

  const navSections = useMemo(
    () => SECTIONS.map((s) => ({
      ...s,
      errors: sectionInfo[s.id]?.errors || 0,
      complete: sectionInfo[s.id]?.complete || false,
    })),
    [sectionInfo]
  );

  const jump = useCallback((id) => {
    const target = document.getElementById(id);
    if (!target) return;
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  }, []);

  /* ---------- DIRTY BASELINE ---------- */
  const baselineRef = useRef(value);
  const baselineKey = useRef(sellerFormKey(value));
  const [internalDirty, setInternalDirty] = useState(false);
  const profileHydratedRef = useRef(false);

  useEffect(() => {
    const key = sellerFormKey(value);
    if (dirtyProp === false) {
      baselineRef.current = value;
      baselineKey.current = key;
      setInternalDirty(false);
      return;
    }
    setInternalDirty(key !== baselineKey.current);
  }, [value, dirtyProp]);

  useEffect(() => {
    if (!exists || profileHydratedRef.current) return;
    baselineRef.current = value;
    baselineKey.current = sellerFormKey(value);
    profileHydratedRef.current = true;
    setInternalDirty(false);
  }, [exists, value]);

  const dirty = dirtyProp !== undefined ? Boolean(dirtyProp) : internalDirty;

  const revert = useCallback(() => {
    onChange?.({ ...baselineRef.current });
    setTouched({});
    setAttempted(false);
    setInternalDirty(false);
    baselineKey.current = sellerFormKey(baselineRef.current);
  }, [onChange]);

  const handleCancel = useCallback(() => {
    if (onCancel) onCancel();
    else revert();
  }, [onCancel, revert]);

  const handleReset = useCallback(() => {
    if (onReset) onReset();
    else revert();
  }, [onReset, revert]);

  /* ---------- SAVE ---------- */
  const scrollToFirstError = useCallback(() => {
    window.setTimeout(() => {
      const el = rootRef.current?.querySelector('[data-invalid="true"]');
      if (!el) return;
      try { el.scrollIntoView({ behavior: "smooth", block: "center" }); } catch { el.scrollIntoView(); }
      window.setTimeout(() => {
        try { el.querySelector("input, textarea, select, button")?.focus({ preventScroll: true }); } catch { /* noop */ }
      }, 260);
    }, 80);
  }, []);

  const handleSave = useCallback(async () => {
    const errs = validateSellerProfile(valueRef.current);
    if (Object.keys(errs).length > 0) {
      setAttempted(true);
      setForceOpen((n) => n + 1);
      scrollToFirstError();
      return;
    }
    if (onSave) {
      try {
        const saved = await onSave();
        if (saved === false) return;
        baselineRef.current = valueRef.current;
        baselineKey.current = sellerFormKey(valueRef.current);
        setInternalDirty(false);
      } catch { /* parent owns error state */ }
      return;
    }
    baselineRef.current = valueRef.current;
    baselineKey.current = sellerFormKey(valueRef.current);
    setInternalDirty(false);
  }, [onSave, scrollToFirstError]);

  /* ---------- HEADLINE ---------- */
  const headline = exists
    ? isProfileComplete
      ? "Everything looks good"
      : "Complete your seller profile"
    : "Welcome — let's set up your seller profile";

  const subline = exists
    ? isProfileComplete
      ? "You can update any detail at any time."
      : "Fill in the missing fields to unlock the full seller experience."
    : "Your email and phone came from login and are already verified.";

  const info = (key) => sectionInfo[key] || { done: 0, total: 0, errors: 0, complete: false };
  const grid = "grid grid-cols-1 gap-x-5 gap-y-2 sm:grid-cols-2";

  return (
    <div ref={rootRef} className="si-scope relative w-full">
      <TopBar
        onSave={handleSave}
        onCancel={handleCancel}
        onReset={handleReset}
        saving={saving}
        dirty={dirty}
        errorCount={errorCount}
        showErrors={showErrors}
        disabled={disabled}
        cancelDisabled={cancelDisabled}
        completion={completion}
        sections={navSections}
        onJump={jump}
      />

      <div className="mx-auto w-full max-w-7xl space-y-4 pb-24 sm:space-y-5 sm:pb-10 2xl:max-w-[1600px]">

        {/* Header hero */}
        <header className="relative overflow-hidden rounded-3xl border border-seller-gold-500/25 bg-gradient-to-br from-seller-navy-deep via-seller-navy to-seller-navy-light p-4 shadow-seller-royal sm:p-5">
          <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-28 h-64 w-64 rounded-full bg-seller-gold-400/15 blur-3xl" />
          <div className="relative flex items-center gap-3">
            <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-seller-gold-500/40 bg-white/10 text-seller-gold-light">
              <Ico n="user" className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-seller-gold-light">Seller profile</p>
              <h2 className="mt-0.5 text-[18px] font-black tracking-tight text-white sm:text-[22px]">{headline}</h2>
              <p className="mt-0.5 max-w-2xl text-[12px] leading-5 text-white/70 sm:text-[13px]">{subline}</p>
            </div>
            <div className="hidden sm:block">
              <ProgressRing percent={completion} size={52} dark />
            </div>
          </div>
        </header>

        {/* Live preview */}
        <SellerPreview
          fullName={value.fullName}
          storeName={value.storeName}
          bio={value.bio}
          avatarUrl={value.avatarUrl}
          businessType={value.businessType}
          city={value.city}
          country={value.country}
        />

        {/* Locked identity */}
        <LockedIdentity email={email} phone={phone} delay={60} />

        {/* ============ DISPLAY ============ */}
        <SectionCard
          id="si-display"
          icon="store"
          title="Display"
          subtitle="How your store appears to buyers."
          errorCount={info("si-display").errors}
          forceOpen={forceOpen}
        >
          <AvatarField
            value={value.avatarUrl}
            fallbackText={value.fullName || value.storeName}
            onChange={(v) => { set({ avatarUrl: v }); markTouched("avatarUrl"); }}
            disabled={disabled}
            hasError={!!visible("avatarUrl")}
          />

          <div className={grid}>
            <Field
              id="si-fullname"
              label="Full name"
              required
              icon="user"
              error={errors.fullName}
              show={!!visible("fullName")}
              valid={filled(value.fullName) && !errors.fullName}
              hint="Your name, as it appears on invoices."
              counter={<Counter value={value.fullName} max={LIMITS.fullName.max} min={LIMITS.fullName.min} />}
            >
              <input
                id="si-fullname"
                type="text"
                value={value.fullName ?? ""}
                disabled={disabled}
                maxLength={LIMITS.fullName.max}
                onChange={(e) => set({ fullName: e.target.value })}
                onBlur={() => markTouched("fullName")}
                placeholder="e.g. Priya Sharma"
                aria-invalid={visible("fullName") ? "true" : undefined}
                className={fieldCls(visible("fullName"))}
              />
            </Field>

            <Field
              id="si-store"
              label="Store name"
              required
              icon="store"
              error={errors.storeName}
              show={!!visible("storeName")}
              valid={filled(value.storeName) && !errors.storeName}
              hint="Displayed on every product page."
              counter={<Counter value={value.storeName} max={LIMITS.storeName.max} min={LIMITS.storeName.min} />}
            >
              <input
                id="si-store"
                type="text"
                value={value.storeName ?? ""}
                disabled={disabled}
                maxLength={LIMITS.storeName.max}
                onChange={(e) => set({ storeName: e.target.value })}
                onBlur={() => markTouched("storeName")}
                placeholder="e.g. Crownia Naturals"
                aria-invalid={visible("storeName") ? "true" : undefined}
                className={fieldCls(visible("storeName"))}
              />
            </Field>
          </div>

          <Field
            id="si-bio"
            label="Short bio"
            error={errors.bio}
            show={!!visible("bio")}
            hint="A sentence or two about your store."
            counter={<Counter value={value.bio} max={LIMITS.bio.max} />}
          >
            <textarea
              id="si-bio"
              rows={3}
              value={value.bio ?? ""}
              disabled={disabled}
              maxLength={LIMITS.bio.max}
              onChange={(e) => set({ bio: e.target.value })}
              onBlur={() => markTouched("bio")}
              placeholder="e.g. Curating honest, ethically sourced pantry staples from across India."
              aria-invalid={visible("bio") ? "true" : undefined}
              className={cx(fieldCls(visible("bio")), "resize-y leading-relaxed")}
            />
          </Field>
        </SectionCard>

        {/* ============ CONTACT ============ */}
        <SectionCard
          id="si-contact"
          icon="phone"
          title="Contact"
          subtitle="Optional alternate numbers buyers can reach you on."
          errorCount={info("si-contact").errors}
          forceOpen={forceOpen}
        >
          <div className={grid}>
            <Field
              id="si-altphone"
              label="Alternate phone"
              icon="phone"
              error={errors.altPhone}
              show={!!visible("altPhone")}
              hint="Optional — support / landline number."
            >
              <input
                id="si-altphone"
                type="tel"
                inputMode="tel"
                value={value.altPhone ?? ""}
                disabled={disabled}
                maxLength={LIMITS.altPhone.max}
                onChange={(e) => set({ altPhone: e.target.value })}
                onBlur={() => markTouched("altPhone")}
                placeholder="+91 98765 43210"
                aria-invalid={visible("altPhone") ? "true" : undefined}
                className={cx(fieldCls(visible("altPhone")), "font-mono tracking-wide")}
              />
            </Field>

            <Field
              id="si-whatsapp"
              label="WhatsApp number"
              icon="phone"
              error={errors.whatsappNumber}
              show={!!visible("whatsappNumber")}
              hint="Optional — customers can chat with you here."
            >
              <input
                id="si-whatsapp"
                type="tel"
                inputMode="tel"
                value={value.whatsappNumber ?? ""}
                disabled={disabled}
                maxLength={LIMITS.whatsapp.max}
                onChange={(e) => set({ whatsappNumber: e.target.value })}
                onBlur={() => markTouched("whatsappNumber")}
                placeholder="+91 98765 43210"
                aria-invalid={visible("whatsappNumber") ? "true" : undefined}
                className={cx(fieldCls(visible("whatsappNumber")), "font-mono tracking-wide")}
              />
            </Field>
          </div>
        </SectionCard>

        {/* ============ LOCATION ============ */}
        <SectionCard
          id="si-location"
          icon="pin"
          title="Location"
          subtitle="Where you ship from. Also shown on your public store page."
          errorCount={info("si-location").errors}
          forceOpen={forceOpen}
        >
          <div className={grid}>
            <Field
              id="si-address"
              label="Address"
              required
              icon="pin"
              error={errors.address}
              show={!!visible("address")}
              valid={filled(value.address) && !errors.address}
              className="sm:col-span-2"
              hint="Shop / building number and street."
              counter={<Counter value={value.address} max={LIMITS.address.max} min={LIMITS.address.min} />}
            >
              <input
                id="si-address"
                type="text"
                value={value.address ?? ""}
                disabled={disabled}
                maxLength={LIMITS.address.max}
                onChange={(e) => set({ address: e.target.value })}
                onBlur={() => markTouched("address")}
                placeholder="Shop / building number and street"
                aria-invalid={visible("address") ? "true" : undefined}
                className={fieldCls(visible("address"))}
              />
            </Field>

            <Field
              id="si-landmark"
              label="Landmark"
              optional
              icon="pin"
              error={errors.landmark}
              show={!!visible("landmark")}
              hint="Nearby reference point (optional)."
            >
              <input
                id="si-landmark"
                type="text"
                value={value.landmark ?? ""}
                disabled={disabled}
                maxLength={LIMITS.landmark.max}
                onChange={(e) => set({ landmark: e.target.value })}
                onBlur={() => markTouched("landmark")}
                placeholder="e.g. Near City Mall"
                className={fieldCls(visible("landmark"))}
              />
            </Field>

            <Field
              id="si-area"
              label="Area / locality"
              optional
              icon="pin"
              error={errors.area}
              show={!!visible("area")}
              hint="Area or locality name."
            >
              <input
                id="si-area"
                type="text"
                value={value.area ?? ""}
                disabled={disabled}
                maxLength={LIMITS.area.max}
                onChange={(e) => set({ area: e.target.value })}
                onBlur={() => markTouched("area")}
                placeholder="e.g. Andheri West"
                className={fieldCls(visible("area"))}
              />
            </Field>

            <Field
              id="si-city"
              label="City"
              required
              error={errors.city}
              show={!!visible("city")}
              valid={filled(value.city) && !errors.city}
            >
              <input
                id="si-city"
                type="text"
                value={value.city ?? ""}
                disabled={disabled}
                maxLength={LIMITS.city.max}
                onChange={(e) => set({ city: e.target.value })}
                onBlur={() => markTouched("city")}
                placeholder="Mumbai"
                aria-invalid={visible("city") ? "true" : undefined}
                className={fieldCls(visible("city"))}
              />
            </Field>

            <Field
              id="si-state"
              label="State"
              required
              error={errors.state}
              show={!!visible("state")}
              valid={filled(value.state) && !errors.state}
            >
              <input
                id="si-state"
                type="text"
                value={value.state ?? ""}
                disabled={disabled}
                maxLength={LIMITS.state.max}
                onChange={(e) => set({ state: e.target.value })}
                onBlur={() => markTouched("state")}
                placeholder="Maharashtra"
                aria-invalid={visible("state") ? "true" : undefined}
                className={fieldCls(visible("state"))}
              />
            </Field>

            <Field
              id="si-pincode"
              label="Pincode / ZIP"
              required
              error={errors.pincode}
              show={!!visible("pincode")}
              valid={filled(value.pincode) && !errors.pincode}
            >
              <input
                id="si-pincode"
                type="text"
                inputMode="numeric"
                value={value.pincode ?? ""}
                disabled={disabled}
                maxLength={LIMITS.pincode.max}
                onChange={(e) => set({ pincode: e.target.value })}
                onBlur={() => markTouched("pincode")}
                placeholder="400001"
                aria-invalid={visible("pincode") ? "true" : undefined}
                className={cx(fieldCls(visible("pincode")), "font-mono tracking-wide")}
              />
            </Field>

            <Field
              id="si-country"
              label="Country"
              required
              error={errors.country}
              show={!!visible("country")}
              valid={filled(value.country) && !errors.country}
            >
              <input
                id="si-country"
                type="text"
                value={value.country ?? ""}
                disabled={disabled}
                maxLength={LIMITS.country.max}
                onChange={(e) => set({ country: e.target.value })}
                onBlur={() => markTouched("country")}
                placeholder="India"
                aria-invalid={visible("country") ? "true" : undefined}
                className={fieldCls(visible("country"))}
              />
            </Field>
          </div>
        </SectionCard>

        {/* ============ BUSINESS ============ */}
        <SectionCard
          id="si-business"
          icon="briefcase"
          title="Business details"
          subtitle="Optional — helps unlock higher selling limits and payouts."
          errorCount={info("si-business").errors}
          forceOpen={forceOpen}
        >
          <div className={grid}>
            <Field
              id="si-btype"
              label="Business type"
              optional
              icon="briefcase"
              error={errors.businessType}
              show={!!visible("businessType")}
              hint="How your business is registered."
            >
              <div className="relative">
                <select
                  id="si-btype"
                  value={value.businessType ?? ""}
                  disabled={disabled}
                  onChange={(e) => set({ businessType: e.target.value })}
                  onBlur={() => markTouched("businessType")}
                  className={cx(fieldCls(visible("businessType")), "cursor-pointer appearance-none pr-10")}
                >
                  <option value="">Select business type…</option>
                  {BUSINESS_TYPES.map((b) => (
                    <option key={b.value} value={b.value}>{b.label}</option>
                  ))}
                </select>
                <Ico n="chevron" className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              </div>
            </Field>

            <div className="hidden sm:block" />

            <Field
              id="si-gst"
              label="GSTIN"
              optional
              icon="shield"
              error={errors.gstNumber}
              show={!!visible("gstNumber")}
              hint="15 characters — auto-uppercased."
            >
              <input
                id="si-gst"
                type="text"
                value={value.gstNumber ?? ""}
                disabled={disabled}
                maxLength={LIMITS.gstNumber.max}
                onChange={(e) => set({ gstNumber: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "") })}
                onBlur={() => markTouched("gstNumber")}
                placeholder="22AAAAA0000A1Z5"
                aria-invalid={visible("gstNumber") ? "true" : undefined}
                className={cx(fieldCls(visible("gstNumber")), "font-mono uppercase tracking-wider")}
              />
            </Field>

            <Field
              id="si-pan"
              label="PAN"
              optional
              icon="shield"
              error={errors.panNumber}
              show={!!visible("panNumber")}
              hint="10 characters — auto-uppercased."
            >
              <input
                id="si-pan"
                type="text"
                value={value.panNumber ?? ""}
                disabled={disabled}
                maxLength={LIMITS.panNumber.max}
                onChange={(e) => set({ panNumber: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "") })}
                onBlur={() => markTouched("panNumber")}
                placeholder="ABCDE1234F"
                aria-invalid={visible("panNumber") ? "true" : undefined}
                className={cx(fieldCls(visible("panNumber")), "font-mono uppercase tracking-wider")}
              />
            </Field>
          </div>
        </SectionCard>

        {/* Footer note */}
        <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4">
          <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-white text-sky-700 ring-1 ring-inset ring-slate-200">
            <Ico n="info" className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[12px] font-black text-slate-700">Your identity is protected</p>
            <p className="mt-0.5 text-[12px] font-medium leading-5 text-slate-500">
              Email and phone come from your login and stay locked here. Everything else on this page can be edited freely and will only be visible to buyers in the format shown above.
            </p>
          </div>
        </div>
      </div>

      {/* Mobile dock */}
      <MobileDock
        onSave={handleSave}
        onCancel={handleCancel}
        dirty={dirty}
        saving={saving}
        errorCount={errorCount}
        showErrors={showErrors}
        disabled={disabled}
        cancelDisabled={cancelDisabled}
        completion={completion}
      />
    </div>
  );
}