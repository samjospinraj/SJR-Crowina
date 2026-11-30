"use strict";

/* =========================================================
   SJR CROWNIA
   SUPER ADMIN — NEW SELLER PAGE
   FILE: src/dashboards/superAdmin/pages/SuperAdminSellerNewPage.jsx
========================================================= */

import React, {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import "bootstrap-icons/font/bootstrap-icons.css";

/* ---- Auth slice ---- */
import {
  selectCanManageSuperAdmins,
  selectIsSuperAdminReady,
} from "../../../redux/super_admin/slices/superAdminAuthSlice";

/* ---- Seller slice ---- */
import {
  seedSeller,
  fetchSellers,
  selectSellerSeedLoading,
  selectSellerError,
  selectSellerLastErrorStatus,
  selectSellerLastErrorCode,
  selectSellerLastErrorField,
  clearMessage,
  clearError,
  clearLastSeededSeller,
} from "../../../redux/super_admin/slices/superAdminSellerSlice";

/* =========================================================
   CONSTANTS
========================================================= */

const FIRST_NAME_MIN = 1;
const FIRST_NAME_MAX = 40;
const LAST_NAME_MIN = 1;
const LAST_NAME_MAX = 40;
const COMBINED_NAME_MIN = 2;
const COMBINED_NAME_MAX = 80;
const EMAIL_MAX = 254;
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const IN_PHONE_NATIONAL = /^[6-9]\d{9}$/;
const IN_PHONE_DIGITS = 10;
const PASSWORD_MIN = 8;
const PASSWORD_MAX = 72;

const EMPTY_FORM = Object.freeze({
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  password: "",
  confirmPassword: "",
});

/* =========================================================
   HELPERS
========================================================= */

const safeString = (v) => (typeof v === "string" ? v : "");

const prefersReducedMotion = () => {
  try {
    if (typeof window === "undefined") return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch { return false; }
};

const deriveInitials = (firstName, lastName, email) => {
  const first = safeString(firstName).trim();
  const last = safeString(lastName).trim();
  if (first && last) return `${first[0]}${last[0]}`.toUpperCase();
  if (first) return first.slice(0, 2).toUpperCase();
  if (last) return last.slice(0, 2).toUpperCase();
  const fallback = safeString(email).trim();
  if (fallback) return fallback.slice(0, 2).toUpperCase();
  return "SA";
};

const normalizePhoneDigits = (raw) => {
  const digits = String(raw ?? "").replace(/\D/g, "");
  const withoutCc = digits.startsWith("91") && digits.length > IN_PHONE_DIGITS ? digits.slice(2) : digits;
  return withoutCc.slice(0, IN_PHONE_DIGITS);
};

const formatPhoneDisplay = (digits) => {
  if (!digits) return "";
  if (digits.length <= 5) return digits;
  return `${digits.slice(0, 5)} ${digits.slice(5)}`;
};

const toApiPhone = (digits) => (digits ? String(digits) : "");

const combineName = (firstName, lastName) => {
  const f = safeString(firstName).trim();
  const l = safeString(lastName).trim();
  if (f && l) return `${f} ${l}`;
  return f || l;
};

const extractCreatedSeller = (thunkResult, fallback) => {
  if (!thunkResult || typeof thunkResult !== "object") return fallback;
  const payload = thunkResult.payload;
  if (!payload) return fallback;
  if (payload.response) {
    const r = payload.response;
    if (r.data && typeof r.data === "object") {
      if (r.data.data && typeof r.data.data === "object" && r.data.data.id) return r.data.data;
      if (r.data.id) return r.data;
    }
    if (r.id) return r;
  }
  if (payload.data && typeof payload.data === "object") {
    if (payload.data.data && payload.data.data.id) return payload.data.data;
    if (payload.data.id) return payload.data;
  }
  if (payload.id) return payload;
  return fallback;
};

const validateForm = (form) => {
  const errors = {};
  const first = safeString(form.firstName).trim();
  if (first.length === 0) errors.firstName = "First name is required.";
  else if (first.length < FIRST_NAME_MIN) errors.firstName = `First name must be at least ${FIRST_NAME_MIN} characters.`;
  else if (first.length > FIRST_NAME_MAX) errors.firstName = `First name must be at most ${FIRST_NAME_MAX} characters.`;

  const last = safeString(form.lastName).trim();
  if (last.length === 0) errors.lastName = "Last name is required.";
  else if (last.length < LAST_NAME_MIN) errors.lastName = `Last name must be at least ${LAST_NAME_MIN} characters.`;
  else if (last.length > LAST_NAME_MAX) errors.lastName = `Last name must be at most ${LAST_NAME_MAX} characters.`;

  if (!errors.firstName && !errors.lastName) {
    const combined = combineName(form.firstName, form.lastName);
    if (combined.length < COMBINED_NAME_MIN) errors.firstName = `Full name must be at least ${COMBINED_NAME_MIN} characters.`;
    else if (combined.length > COMBINED_NAME_MAX) errors.firstName = `Full name must be at most ${COMBINED_NAME_MAX} characters.`;
  }

  const email = safeString(form.email).trim();
  if (email.length === 0) errors.email = "Email is required.";
  else if (email.length > EMAIL_MAX) errors.email = `Email must be at most ${EMAIL_MAX} characters.`;
  else if (!EMAIL_SHAPE.test(email)) errors.email = "Enter a valid email address.";

  const phoneDigits = normalizePhoneDigits(form.phone);
  if (phoneDigits.length === 0) errors.phone = "Phone number is required.";
  else if (phoneDigits.length !== IN_PHONE_DIGITS) errors.phone = "Enter a 10-digit Indian mobile number.";
  else if (!IN_PHONE_NATIONAL.test(phoneDigits)) errors.phone = "Indian mobile numbers start with 6, 7, 8, or 9.";

  const pwd = safeString(form.password);
  if (pwd.length === 0) errors.password = "Password is required.";
  else if (pwd.length < PASSWORD_MIN) errors.password = `Password must be at least ${PASSWORD_MIN} characters.`;
  else if (pwd.length > PASSWORD_MAX) errors.password = `Password must be at most ${PASSWORD_MAX} characters.`;

  if (pwd !== safeString(form.confirmPassword)) errors.confirmPassword = "Passwords do not match.";

  return errors;
};

/* =========================================================
   PRIMITIVES
========================================================= */

const Icon = ({ name, className = "" }) => <i aria-hidden="true" className={`bi ${name} ${className}`.trim()} />;

const FieldError = ({ id, message }) => {
  if (!message) return null;
  return (
    <p id={id} role="alert" aria-live="assertive" className="mt-1.5 flex items-start gap-1 text-[11px] font-semibold text-seller-danger-700 animate-seller-alert">
      <Icon name="bi-exclamation-circle" className="mt-0.5 text-[10px]" />
      {message}
    </p>
  );
};

/* =========================================================
   SUCCESS MODAL
========================================================= */

const SuccessModal = ({ isOpen, success, onClose, onViewSeller, reduceMotion }) => {
  if (!isOpen || !success) return null;

  const successFirst = safeString(success.firstName);
  const successLast = safeString(success.lastName);
  const fallbackName = safeString(success.name);
  
  const displayName = [successFirst, successLast].filter(Boolean).join(" ").trim() || fallbackName.trim() || safeString(success.storeName) || safeString(success.email) || "New seller";
  const initials = deriveInitials(successFirst || fallbackName.split(/\s+/)[0], successLast || fallbackName.split(/\s+/).slice(1).join(" "), success.email);

  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center bg-seller-navy-deep/50 p-0 backdrop-blur-sm 2xs:items-center 2xs:p-4" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" className={`w-full max-w-sm overflow-hidden rounded-t-2xl border border-seller-border bg-white shadow-[0_20px_60px_rgba(7,29,73,0.28)] 2xs:rounded-2xl ${reduceMotion ? "" : "animate-seller-sheet-up 2xs:animate-seller-modal-in"}`}>
        <div className="relative overflow-hidden px-6 pb-6 pt-8 text-center">
          <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 h-40 w-40 rounded-full bg-seller-emerald-200/40 blur-3xl" />
          <div className="relative">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-seller-emerald-300 bg-seller-emerald-50 text-seller-emerald-700 animate-seller-pop-in">
              <Icon name="bi-check2-circle" className="text-3xl" />
            </div>
            <h2 className="mt-4 text-lg font-black text-seller-navy">Seller created</h2>
            <p className="mt-1 text-[13px] text-seller-text-faint">The seller has been added to the directory and is ready for review.</p>
            <div className="mt-5 flex items-center gap-3 rounded-2xl border border-seller-border bg-seller-surface-soft px-4 py-3 text-left">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-seller-gold-400/40 bg-gradient-to-br from-seller-gold-500/25 to-seller-navy text-sm font-bold text-seller-gold-100">
                {initials}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-bold text-seller-navy">{displayName}</div>
                <div className="truncate text-[11px] text-seller-text-faint">{safeString(success.email) || "—"}</div>
                {safeString(success.phone) && <div className="truncate text-[11px] text-seller-text-faint">{safeString(success.phone)}</div>}
                <div className="mt-1 text-[10px] font-bold uppercase tracking-wide text-seller-emerald-700">Status: {safeString(success.status) || "active"}</div>
              </div>
            </div>
          </div>
        </div>
        <div className="border-t border-seller-border bg-seller-surface-soft p-4 sm:p-5">
          <div className="flex flex-col gap-2">
            <button type="button" onClick={onViewSeller} className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-seller-navy px-4 py-2.5 text-sm font-semibold text-white shadow-seller-button transition-all hover:bg-seller-navy-hover active:scale-[0.98]">
              <Icon name="bi-person-badge" /> View seller profile
            </button>
            <button type="button" onClick={onClose} className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-seller-border bg-white px-4 py-2.5 text-sm font-semibold text-seller-navy shadow-sm transition-all hover:border-seller-gold-400/60 hover:bg-seller-surface-soft">
              Create another
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/* =========================================================
   MAIN COMPONENT
========================================================= */

const SuperAdminSellerNewPage = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const isReady = useSelector(selectIsSuperAdminReady);
  const canManage = useSelector(selectCanManageSuperAdmins);

  const seedLoading = useSelector(selectSellerSeedLoading);
  const lastError = useSelector(selectSellerError);
  const lastErrorStatus = useSelector(selectSellerLastErrorStatus);
  const lastErrorCode = useSelector(selectSellerLastErrorCode);
  const lastErrorField = useSelector(selectSellerLastErrorField);

  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [touched, setTouched] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [success, setSuccess] = useState(null);
  const [showPassword, setShowPassword] = useState(false);

  const firstNameId = useId();
  const lastNameId = useId();
  const emailId = useId();
  const phoneId = useId();
  const passwordId = useId();
  const confirmPasswordId = useId();
  const firstNameErrId = useId();
  const lastNameErrId = useId();
  const emailErrId = useId();
  const phoneErrId = useId();
  const passwordErrId = useId();
  const confirmPasswordErrId = useId();
  const phoneHintId = useId();
  const formTitleId = useId();

  const firstNameRef = useRef(null);
  const emailRef = useRef(null);
  const phoneRef = useRef(null);
  const successFetchedRef = useRef(false);

  const reduceMotion = useMemo(() => prefersReducedMotion(), []);

  useEffect(() => {
    dispatch(clearError());
    dispatch(clearMessage());
    dispatch(clearLastSeededSeller());
  }, [dispatch]);

  useEffect(() => {
    const t = window.setTimeout(() => firstNameRef.current?.focus?.(), 40);
    return () => window.clearTimeout(t);
  }, []);

  const isDirty = useMemo(() => {
    if (success) return false;
    return (
      form.firstName.trim() !== "" ||
      form.lastName.trim() !== "" ||
      form.email.trim() !== "" ||
      form.phone.trim() !== "" ||
      form.password !== "" ||
      form.confirmPassword !== ""
    );
  }, [form, success]);

  useEffect(() => {
    if (!isDirty) return undefined;
    const onBeforeUnload = (e) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isDirty]);

  const errors = useMemo(() => validateForm(form), [form]);
  const hasErrors = Object.keys(errors).length > 0;

  const showError = useCallback((field) => {
    if (touched[field]) return errors[field] || "";
    if (submitted) return errors[field] || "";
    return "";
  }, [errors, touched, submitted]);

  const handleChange = useCallback((field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  }, []);

  const handlePhoneChange = useCallback((e) => {
    const digits = normalizePhoneDigits(e.target.value);
    const display = formatPhoneDisplay(digits);
    setForm((prev) => ({ ...prev, phone: display }));
  }, []);

  const handleBlur = useCallback((field) => () => {
    setTouched((prev) => ({ ...prev, [field]: true }));
  }, []);

  const handleReset = useCallback(() => {
    setForm({ ...EMPTY_FORM });
    setTouched({});
    setSubmitted(false);
    dispatch(clearError());
    dispatch(clearMessage());
    firstNameRef.current?.focus?.();
  }, [dispatch]);

  const handleSubmit = useCallback(async (e) => {
    e.preventDefault();
    setSubmitted(true);

    if (hasErrors) {
      if (errors.firstName) firstNameRef.current?.focus?.();
      else if (errors.lastName) document.getElementById(lastNameId)?.focus?.();
      else if (errors.email) emailRef.current?.focus?.();
      else if (errors.phone) phoneRef.current?.focus?.();
      else if (errors.password) document.getElementById(passwordId)?.focus?.();
      else if (errors.confirmPassword) document.getElementById(confirmPasswordId)?.focus?.();
      return;
    }

    const phoneDigits = normalizePhoneDigits(form.phone);
    const payload = {
      name: combineName(form.firstName, form.lastName),
      email: safeString(form.email).trim().toLowerCase(),
      phone: toApiPhone(phoneDigits),
      password: form.password,
    };

    try {
      const result = await dispatch(seedSeller(payload)).unwrap();
      const created = extractCreatedSeller(result, null);
      if (created) {
        setSuccess(created);
        if (!successFetchedRef.current) {
          successFetchedRef.current = true;
          dispatch(fetchSellers({ page: 1, limit: 20, sort: "newest" }));
        }
      }
    } catch {}
  }, [dispatch, errors, form, hasErrors, lastNameId, passwordId, confirmPasswordId]);

  const handleGoToSeller = useCallback(() => {
    if (success?.id) navigate(`/super-admin/sellers/${success.id}`);
    else navigate("/super-admin/sellers");
  }, [navigate, success]);

  const handleCloseModal = useCallback(() => {
    setSuccess(null);
    setForm({ ...EMPTY_FORM });
    setTouched({});
    setSubmitted(false);
    successFetchedRef.current = false;
    dispatch(clearError());
    dispatch(clearMessage());
    dispatch(clearLastSeededSeller());
    window.setTimeout(() => firstNameRef.current?.focus?.(), 40);
  }, [dispatch]);

  const serverFieldError = useMemo(() => {
    if (!lastErrorField) return null;
    if (lastErrorField !== "name" && lastErrorField !== "email" && lastErrorField !== "phone" && lastErrorField !== "password") return null;
    return { field: lastErrorField, message: lastError || "Invalid value." };
  }, [lastErrorField, lastError]);

  const serverErrorFor = useCallback((field) => {
    if (!serverFieldError) return "";
    const { field: serverField, message } = serverFieldError;
    if (serverField === "name") {
      if (field === "firstName" || field === "lastName") return message;
      return "";
    }
    return serverField === field ? message : "";
  }, [serverFieldError]);

  const phoneDigits = useMemo(() => normalizePhoneDigits(form.phone), [form.phone]);

  if (!isReady) {
    return (
      <div role="status" aria-live="polite" aria-label="Loading session" className="flex min-h-[40vh] items-center justify-center">
        <span aria-hidden="true" className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-seller-navy/20 border-t-seller-navy" />
      </div>
    );
  }

  if (!canManage) {
    return (
      <div className="seller-royal-card mx-auto max-w-lg p-6 text-center animate-seller-fade-in">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-seller-surface-muted text-seller-text-faint">
          <Icon name="bi-lock" className="text-2xl" />
        </div>
        <h1 className="mt-3 text-base font-black text-seller-navy">Not authorised</h1>
        <p className="mt-1 text-xs text-seller-text-faint">You don't have permission to create sellers. Ask a super admin with elevated access.</p>
        <Link to="/super-admin/sellers" className="mt-4 inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-seller-border bg-white px-3 py-1.5 text-[11px] font-semibold text-seller-navy shadow-sm transition-all hover:bg-seller-surface-soft">
          <Icon name="bi-arrow-left" /> Back to sellers
        </Link>
      </div>
    );
  }

  const serverErrorBanner = lastError && lastErrorStatus && lastErrorStatus !== 401 ? {
    title: lastErrorStatus === 404 ? "Creation endpoint unavailable" : lastErrorStatus === 409 ? "Seller already exists" : lastErrorStatus === 400 ? "Invalid input" : lastErrorStatus === 429 ? "Too many requests" : "Couldn't create seller",
    description: lastErrorStatus === 404 ? "The server doesn't expose a create-seller endpoint in this environment." : lastErrorStatus === 409 ? "A seller with that email, phone, or store name already exists." : lastErrorStatus === 400 ? "Some values are invalid. Fix the highlighted fields and try again." : lastErrorStatus === 429 ? "You've hit the rate limit. Wait a moment and try again." : typeof lastError === "string" && lastError ? lastError : "Something went wrong while creating the seller. Try again.",
    code: lastErrorCode,
  } : null;

  return (
    <div className="mx-auto max-w-3xl w-full max-w-none flex flex-col gap-4 animate-seller-fade-in pb-4">
      
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[12px] font-medium text-seller-text-faint">
        <Link to="/super-admin/sellers" className="rounded px-1 py-0.5 hover:text-seller-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seller-gold-300/60">Sellers</Link>
        <Icon name="bi-chevron-right" className="text-[10px]" />
        <span aria-current="page" className="px-1 py-0.5 text-seller-navy">New seller</span>
      </nav>

      <div className="mb-2 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 id={formTitleId} className="text-xl font-black tracking-tight text-seller-navy sm:text-2xl">Create a new seller</h1>
          <p className="mt-1 text-[13px] text-seller-text-faint">The seller will be created in <span className="font-semibold text-seller-navy">active</span> status and can sign in once they verify their email.</p>
        </div>
        <Link to="/super-admin/sellers" className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-seller-border bg-white px-4 py-2 text-[12px] font-semibold text-seller-navy shadow-sm transition-all hover:border-seller-gold-400/60 hover:bg-seller-surface-soft active:scale-[0.98]">
          <Icon name="bi-arrow-left" /> All sellers
        </Link>
      </div>

      {serverErrorBanner && !serverFieldError && (
        <div role="alert" aria-live="assertive" className="rounded-2xl border border-seller-danger-200 bg-seller-danger-50 p-4 animate-seller-alert">
          <div className="flex items-start gap-3">
            <Icon name="bi-exclamation-triangle" className="mt-0.5 text-lg text-seller-danger-700" />
            <div className="min-w-0">
              <p className="text-sm font-bold text-seller-danger-800">{serverErrorBanner.title}</p>
              <p className="mt-1 text-xs text-seller-danger-700 leading-relaxed">{serverErrorBanner.description}</p>
              {serverErrorBanner.code && <p className="mt-1.5 font-mono text-[10px] text-seller-danger-600 bg-seller-danger-100 p-1 rounded inline-block">{serverErrorBanner.code}</p>}
            </div>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} aria-labelledby={formTitleId} noValidate className={`seller-royal-card overflow-hidden p-0 ${reduceMotion ? "" : "animate-seller-card-in"}`}>
        <fieldset className="min-w-0 border-0 p-0">
          <legend className="sr-only">Seller basics</legend>

          <div className="p-6 sm:p-8 space-y-8">
            
            {/* Identity Section */}
            <section>
              <div className="mb-4 flex items-center gap-2 border-b border-seller-border/60 pb-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-seller-gold-100 text-seller-gold-700">
                  <Icon name="bi-person-badge" className="text-sm" />
                </div>
                <h2 className="text-sm font-black tracking-wide text-seller-navy uppercase">Identity</h2>
              </div>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor={firstNameId} className="block text-[11px] font-bold uppercase tracking-[0.14em] text-seller-text-faint">First name <span className="text-seller-danger-600">*</span></label>
                  <input
                    ref={firstNameRef} id={firstNameId} type="text" name="firstName" autoComplete="given-name"
                    value={form.firstName} onChange={handleChange("firstName")} onBlur={handleBlur("firstName")}
                    placeholder="Amina" maxLength={FIRST_NAME_MAX}
                    aria-invalid={showError("firstName") || serverErrorFor("firstName") ? "true" : "false"}
                    aria-describedby={showError("firstName") || serverErrorFor("firstName") ? firstNameErrId : undefined}
                    aria-required="true"
                    className={`mt-1.5 w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-seller-navy outline-none transition-all placeholder:text-seller-text-faint/70 focus:ring-2 focus:ring-offset-1 ${
                      showError("firstName") || serverErrorFor("firstName") ? "border-seller-danger-300 focus:border-seller-danger-500 focus:ring-seller-danger-300/40" : "border-seller-border focus:border-seller-navy focus:ring-seller-navy/20"
                    }`}
                  />
                  <div className="mt-1 flex items-start justify-between gap-2">
                    <FieldError id={firstNameErrId} message={showError("firstName") || serverErrorFor("firstName")} />
                    <span className="shrink-0 text-[10px] font-medium text-seller-text-faint mt-1.5">{form.firstName.length}/{FIRST_NAME_MAX}</span>
                  </div>
                </div>

                <div>
                  <label htmlFor={lastNameId} className="block text-[11px] font-bold uppercase tracking-[0.14em] text-seller-text-faint">Last name <span className="text-seller-danger-600">*</span></label>
                  <input
                    id={lastNameId} type="text" name="lastName" autoComplete="family-name"
                    value={form.lastName} onChange={handleChange("lastName")} onBlur={handleBlur("lastName")}
                    placeholder="Diallo" maxLength={LAST_NAME_MAX}
                    aria-invalid={showError("lastName") || serverErrorFor("lastName") ? "true" : "false"}
                    aria-describedby={showError("lastName") || serverErrorFor("lastName") ? lastNameErrId : undefined}
                    aria-required="true"
                    className={`mt-1.5 w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-seller-navy outline-none transition-all placeholder:text-seller-text-faint/70 focus:ring-2 focus:ring-offset-1 ${
                      showError("lastName") || serverErrorFor("lastName") ? "border-seller-danger-300 focus:border-seller-danger-500 focus:ring-seller-danger-300/40" : "border-seller-border focus:border-seller-navy focus:ring-seller-navy/20"
                    }`}
                  />
                  <div className="mt-1 flex items-start justify-between gap-2">
                    <FieldError id={lastNameErrId} message={showError("lastName") || serverErrorFor("lastName")} />
                    <span className="shrink-0 text-[10px] font-medium text-seller-text-faint mt-1.5">{form.lastName.length}/{LAST_NAME_MAX}</span>
                  </div>
                </div>
              </div>
            </section>

            {/* Contact Section */}
            <section>
              <div className="mb-4 flex items-center gap-2 border-b border-seller-border/60 pb-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-seller-gold-100 text-seller-gold-700">
                  <Icon name="bi-envelope" className="text-sm" />
                </div>
                <h2 className="text-sm font-black tracking-wide text-seller-navy uppercase">Contact</h2>
              </div>
              <div className="grid grid-cols-1 gap-5">
                <div>
                  <label htmlFor={emailId} className="block text-[11px] font-bold uppercase tracking-[0.14em] text-seller-text-faint">Email address <span className="text-seller-danger-600">*</span></label>
                  <input
                    ref={emailRef} id={emailId} type="email" name="email" autoComplete="email" inputMode="email"
                    value={form.email} onChange={handleChange("email")} onBlur={handleBlur("email")}
                    placeholder="name@example.com" maxLength={EMAIL_MAX}
                    aria-invalid={showError("email") || serverErrorFor("email") ? "true" : "false"}
                    aria-describedby={showError("email") || serverErrorFor("email") ? emailErrId : undefined}
                    aria-required="true"
                    className={`mt-1.5 w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-seller-navy outline-none transition-all placeholder:text-seller-text-faint/70 focus:ring-2 focus:ring-offset-1 ${
                      showError("email") || serverErrorFor("email") ? "border-seller-danger-300 focus:border-seller-danger-500 focus:ring-seller-danger-300/40" : "border-seller-border focus:border-seller-navy focus:ring-seller-navy/20"
                    }`}
                  />
                  <FieldError id={emailErrId} message={showError("email") || serverErrorFor("email")} />
                </div>

                <div>
                  <label htmlFor={phoneId} className="block text-[11px] font-bold uppercase tracking-[0.14em] text-seller-text-faint">Phone number <span className="text-seller-danger-600">*</span></label>
                  <div className={`mt-1.5 flex items-stretch overflow-hidden rounded-xl border bg-white transition-all focus-within:ring-2 focus-within:ring-offset-1 ${
                    showError("phone") || serverErrorFor("phone") ? "border-seller-danger-300 focus-within:border-seller-danger-500 focus-within:ring-seller-danger-300/40" : "border-seller-border focus-within:border-seller-navy focus-within:ring-seller-navy/20"
                  }`}>
                    <span aria-hidden="true" className="flex select-none items-center gap-1.5 border-r border-seller-border bg-seller-surface-soft px-3.5 text-sm font-bold text-seller-text-secondary">
                      <Icon name="bi-telephone" className="text-seller-text-faint" /> +91
                    </span>
                    <input
                      ref={phoneRef} id={phoneId} type="tel" name="phone" autoComplete="tel-national" inputMode="numeric" pattern="[0-9 ]*"
                      value={form.phone} onChange={handlePhoneChange} onBlur={handleBlur("phone")}
                      placeholder="98765 43210" maxLength={11}
                      aria-invalid={showError("phone") || serverErrorFor("phone") ? "true" : "false"}
                      aria-describedby={showError("phone") || serverErrorFor("phone") ? `${phoneHintId} ${phoneErrId}` : phoneHintId}
                      aria-required="true"
                      className="w-full bg-transparent px-3.5 py-2.5 text-sm text-seller-navy outline-none placeholder:text-seller-text-faint/70"
                    />
                    {phoneDigits.length === IN_PHONE_DIGITS && IN_PHONE_NATIONAL.test(phoneDigits) && !showError("phone") && !serverErrorFor("phone") && (
                      <span aria-hidden="true" className="flex items-center pr-3 text-seller-emerald-600 animate-seller-pop-in"><Icon name="bi-check-circle-fill" /></span>
                    )}
                  </div>
                  <p id={phoneHintId} className="mt-1.5 flex items-center gap-1 text-[10px] text-seller-text-faint">
                    <Icon name="bi-info-circle" className="text-[10px]" /> 10 digits, starting with 6, 7, 8, or 9. Formatted as 98765 43210.
                  </p>
                  <FieldError id={phoneErrId} message={showError("phone") || serverErrorFor("phone")} />
                </div>
              </div>
            </section>

            {/* Security Section */}
            <section>
              <div className="mb-4 flex items-center gap-2 border-b border-seller-border/60 pb-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-seller-gold-100 text-seller-gold-700">
                  <Icon name="bi-shield-lock" className="text-sm" />
                </div>
                <h2 className="text-sm font-black tracking-wide text-seller-navy uppercase">Security</h2>
              </div>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor={passwordId} className="block text-[11px] font-bold uppercase tracking-[0.14em] text-seller-text-faint">Password <span className="text-seller-danger-600">*</span></label>
                  <div className="relative mt-1.5">
                    <input
                      id={passwordId} type={showPassword ? "text" : "password"} name="password" autoComplete="new-password"
                      value={form.password} onChange={handleChange("password")} onBlur={handleBlur("password")}
                      placeholder="Min 8 characters" maxLength={PASSWORD_MAX}
                      aria-invalid={showError("password") || serverErrorFor("password") ? "true" : "false"}
                      aria-describedby={showError("password") || serverErrorFor("password") ? passwordErrId : undefined}
                      aria-required="true"
                      className={`w-full rounded-xl border bg-white px-3.5 py-2.5 pr-10 text-sm text-seller-navy outline-none transition-all placeholder:text-seller-text-faint/70 focus:ring-2 focus:ring-offset-1 ${
                        showError("password") || serverErrorFor("password") ? "border-seller-danger-300 focus:border-seller-danger-500 focus:ring-seller-danger-300/40" : "border-seller-border focus:border-seller-navy focus:ring-seller-navy/20"
                      }`}
                    />
                    <button type="button" onClick={() => setShowPassword((s) => !s)} aria-label={showPassword ? "Hide password" : "Show password"} className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-seller-text-faint transition-colors hover:bg-seller-surface-muted hover:text-seller-navy">
                      <Icon name={showPassword ? "bi-eye-slash" : "bi-eye"} />
                    </button>
                  </div>
                  <FieldError id={passwordErrId} message={showError("password") || serverErrorFor("password")} />
                </div>

                <div>
                  <label htmlFor={confirmPasswordId} className="block text-[11px] font-bold uppercase tracking-[0.14em] text-seller-text-faint">Confirm Password <span className="text-seller-danger-600">*</span></label>
                  <input
                    id={confirmPasswordId} type={showPassword ? "text" : "password"} name="confirmPassword" autoComplete="new-password"
                    value={form.confirmPassword} onChange={handleChange("confirmPassword")} onBlur={handleBlur("confirmPassword")}
                    placeholder="Repeat password" maxLength={PASSWORD_MAX}
                    aria-invalid={showError("confirmPassword") ? "true" : "false"}
                    aria-describedby={showError("confirmPassword") ? confirmPasswordErrId : undefined}
                    aria-required="true"
                    className={`mt-1.5 w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-seller-navy outline-none transition-all placeholder:text-seller-text-faint/70 focus:ring-2 focus:ring-offset-1 ${
                      showError("confirmPassword") ? "border-seller-danger-300 focus:border-seller-danger-500 focus:ring-seller-danger-300/40" : "border-seller-border focus:border-seller-navy focus:ring-seller-navy/20"
                    }`}
                  />
                  <FieldError id={confirmPasswordErrId} message={showError("confirmPassword")} />
                </div>
              </div>
            </section>

          </div>

          {/* Form Actions (Footer) */}
          <div className="border-t border-seller-border bg-seller-surface-soft px-6 py-5 sm:px-8 flex flex-col-reverse items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
            <button type="button" onClick={handleReset} disabled={seedLoading} className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-seller-border bg-white px-5 py-2.5 text-[13px] font-bold text-seller-navy shadow-sm transition-all hover:bg-seller-surface-soft hover:text-seller-danger-600 active:scale-[0.98] disabled:opacity-60">
              <Icon name="bi-arrow-counterclockwise" /> Reset Form
            </button>

            <button type="submit" disabled={seedLoading} aria-busy={seedLoading ? "true" : "false"} className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-seller-navy px-8 py-2.5 text-[13px] font-bold text-white shadow-seller-button transition-all hover:bg-seller-navy-hover active:scale-[0.98] disabled:opacity-60">
              {seedLoading ? (
                <span role="status" aria-live="polite" className="inline-flex items-center gap-2">
                  <span aria-hidden="true" className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> Creating…
                </span>
              ) : (
                <><Icon name="bi-plus-lg" /> Create seller</>
              )}
            </button>
          </div>
        </fieldset>
      </form>

      <p className="mt-2 text-center text-[11px] text-seller-text-faint">
        Fields marked <span className="text-seller-danger-600 font-bold">*</span> are required. The seller is created with the password you set here and will receive an onboarding email.
      </p>

      <SuccessModal isOpen={Boolean(success)} success={success} onClose={handleCloseModal} onViewSeller={handleGoToSeller} reduceMotion={reduceMotion} />
    </div>
  );
};

export default SuperAdminSellerNewPage;