"use strict";

/* =========================================================================
   SubcategoryForm — "Royal Binder" (final)
   -------------------------------------------------------------------------
   FIXES
   • Removed non-standard breakpoints (3xl:, 4xl:, 5xl:)
   • Removed arbitrary max-width values (max-w-[1600px] etc.) → max-w-7xl
   • Replaced every inline animate-[…] custom keyframe with self-contained
     sf* animations injected once per page
   • Removed inline style={{ animationDelay }} → CSS nth-child stagger
   • Fixed props passed to child components:
       - SubcategoryImageField no longer accepts `fileInputRef`
       - SubcategoryStatusField no longer accepts active/disabled/onChange
         (it's read-only in the new design)
       - SubcategoryFormActions accepts formId for proper association
       - SubcategoryLockInfo expects only isEditMode + locked
   • Added stable `formId` so the sticky-footer submit button can attach
   • Only standard breakpoints (sm / md / lg / xl / 2xl)
   ========================================================================= */

import { memo, useCallback, useId } from "react";

import "bootstrap-icons/font/bootstrap-icons.css";

import { useSubcategoryForm } from "../../../../hooks/seller/category/useSubcategoryForm";

import SubcategoryFormHeader from "../components/subcategoryform/SubcategoryFormHeader";
import SubcategoryLockInfo from "../components/subcategoryform/SubcategoryLockInfo";
import ParentCategoryField from "../components/subcategoryform/ParentCategoryField";
import SubcategoryTextField from "../components/subcategoryform/SubcategoryTextField";
import SubcategoryImageField from "../components/subcategoryform/SubcategoryImageField";
import SubcategoryStatusField from "../components/subcategoryform/SubcategoryStatusField";
import SubcategoryFormActions from "../components/subcategoryform/SubcategoryFormActions";
import SubcategorySubmitError from "../components/subcategoryform/SubcategorySubmitError";

import SubcategoryLoading from "../components/subcategoryform/states/SubcategoryLoading";
import SubcategoryNotFound from "../components/subcategoryform/states/SubcategoryNotFound";
import SubcategoryPermissionDenied from "../components/subcategoryform/states/SubcategoryPermissionDenied";

import {
  MAX_NAME,
  MAX_DESCRIPTION,
} from "../../../../utils/seller/category/subcategoryValidation";

/* =========================================================
   STYLE INJECTION — one <style> per page
========================================================= */

const STYLE_ID = "seller-subcategory-form-styles";

const ensureStyles = () => {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes sfEnter {
      from { opacity: 0; transform: translateY(4px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes sfRise {
      from { opacity: 0; transform: translateY(3px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes sfAlert {
      from { opacity: 0; transform: translateY(-3px); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes sfOrb {
      0%,100% { transform: scale(1);    opacity: .5; }
      50%     { transform: scale(1.08); opacity: .7; }
    }

    .sf-enter { animation: sfEnter .16s cubic-bezier(.22,1,.36,1) both; }
    .sf-rise  { animation: sfRise .14s cubic-bezier(.22,1,.36,1) both; }
    .sf-alert { animation: sfAlert .14s ease-out both; }
    .sf-orb   { animation: sfOrb 6s ease-in-out infinite; }

    /* CSS nth-child stagger — no JS, no inline styles */
    .sf-form .sf-field:nth-child(1) { animation-delay: 0s; }
    .sf-form .sf-field:nth-child(2) { animation-delay: .02s; }
    .sf-form .sf-field:nth-child(3) { animation-delay: .04s; }
    .sf-form .sf-field:nth-child(4) { animation-delay: .06s; }
    .sf-form .sf-field:nth-child(5) { animation-delay: .08s; }
    .sf-form .sf-field:nth-child(6) { animation-delay: .10s; }

    @media (prefers-reduced-motion: reduce) {
      .sf-enter, .sf-rise, .sf-alert, .sf-orb {
        animation: none !important;
      }
    }
  `;
  document.head.appendChild(style);
};

/* =========================================================
   AMBIENT BACKGROUND — memoized
========================================================= */

const AmbientBackground = memo(function AmbientBackground() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
    >
      {/* Static top-left gold glow */}
      <span className="absolute -left-24 -top-24 h-56 w-56 rounded-full bg-seller-gold-200/15 blur-3xl sm:h-72 sm:w-72 lg:-left-32 lg:-top-32 lg:h-96 lg:w-96" />

      {/* Static bottom-right navy glow */}
      <span className="absolute -bottom-28 -right-24 h-64 w-64 rounded-full bg-seller-navy-soft/50 blur-3xl sm:h-80 sm:w-80 lg:h-[28rem] lg:w-[28rem]" />

      {/* Slow ambient pulse — desktop only, cheap */}
      <span className="sf-orb absolute left-1/2 top-1/3 hidden h-72 w-72 -translate-x-1/2 rounded-full bg-seller-gold-100/20 blur-3xl lg:block xl:h-96 xl:w-96" />

      {/* Very subtle static grid */}
      <span className="absolute inset-0 opacity-[0.025] [background-image:linear-gradient(to_right,#071d49_1px,transparent_1px),linear-gradient(to_bottom,#071d49_1px,transparent_1px)] [background-size:44px_44px] sm:[background-size:56px_56px]" />
    </div>
  );
});

/* =========================================================
   FORM CARD DECORATION — memoized
========================================================= */

const FormCardDecor = memo(function FormCardDecor() {
  return (
    <>
      {/* Top gold line */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-30 h-[2px] bg-gradient-to-r from-transparent via-seller-gold to-transparent"
      />

      {/* Corner ticks */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-3 top-3 z-30 h-3 w-3 rounded-tl-md border-l-2 border-t-2 border-seller-gold/60"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-3 right-3 z-30 h-3 w-3 rounded-br-md border-b-2 border-r-2 border-seller-gold/60"
      />

      {/* Bottom gold line */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-30 h-px bg-gradient-to-r from-transparent via-seller-gold-300 to-transparent"
      />
    </>
  );
});

/* =========================================================
   SECURITY FOOTER — memoized
========================================================= */

const SecurityFooter = memo(function SecurityFooter() {
  return (
    <div className="sf-rise mx-auto mt-4 flex w-full max-w-3xl items-start justify-center gap-2 px-2 text-center text-[10px] font-medium leading-4 text-seller-muted sm:mt-5 sm:items-center sm:text-xs lg:mt-6 lg:text-sm">
      <i
        aria-hidden="true"
        className="bi bi-shield-check mt-0.5 shrink-0 text-seller-gold-deep sm:mt-0"
      />
      <span className="min-w-0 break-words">
        Your category information is securely managed within SJR CROWNIA.
      </span>
    </div>
  );
});

/* =========================================================
   MAIN COMPONENT
========================================================= */

const SubcategoryForm = memo(function SubcategoryForm() {
  ensureStyles();

  const reactId = useId();
  const formId = `subcategory-form-${reactId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

  /* ---------------- Hook ---------------- */
  const {
    navigate,
    categories = [],
    categoryLoading,
    isEditMode,
    editDataLoading,
    categoryId,
    selectedCategory,
    formData,
    imageFile,
    errors = {},
    isSubmitting,
    currentSubcategory,
    permission = { canEdit: true, reason: "" },
    locked,
    handleChange,
    handleCategoryChange,
    handleImageChange,
    removeImage,
    handleSubmit,
  } = useSubcategoryForm();

  /* ---------------- Safe values ---------------- */
  const safeCategories = Array.isArray(categories) ? categories : [];
  const safeFormData =
    formData && typeof formData === "object" ? formData : {};
  const safeErrors = errors && typeof errors === "object" ? errors : {};
  const safePermission =
    permission && typeof permission === "object"
      ? permission
      : { canEdit: true, reason: "" };

  const safeIsEditMode = Boolean(isEditMode);
  const safeIsSubmitting = Boolean(isSubmitting);
  const safeEditDataLoading = Boolean(editDataLoading);
  const safeCategoryLoading = Boolean(categoryLoading);
  const safeCanEdit = safePermission.canEdit !== false;

  /* ---------------- Disabled ---------------- */
  const formDisabled = safeIsSubmitting || safeEditDataLoading;

  /* ---------------- Back ---------------- */
  const handleBack = useCallback(() => {
    if (safeIsSubmitting) return;
    navigate("/seller/categories");
  }, [navigate, safeIsSubmitting]);

  /* =======================================================
     EARLY RETURNS
  ======================================================= */

  if (safeIsEditMode && (safeCategoryLoading || safeEditDataLoading)) {
    return <SubcategoryLoading />;
  }

  if (
    safeIsEditMode &&
    !safeCategoryLoading &&
    !safeEditDataLoading &&
    !currentSubcategory
  ) {
    return <SubcategoryNotFound />;
  }

  if (safeIsEditMode && currentSubcategory && !safeCanEdit) {
    return (
      <SubcategoryPermissionDenied
        locked={Boolean(locked)}
        reason={safePermission.reason}
      />
    );
  }

  /* =======================================================
     RENDER
  ======================================================= */
  return (
    <section className="relative isolate min-h-screen min-h-dvh w-full overflow-x-hidden bg-seller-cream pb-16 sm:pb-20 lg:pb-24">
      <AmbientBackground />

      {/* Header */}
      <SubcategoryFormHeader
        isEditMode={safeIsEditMode}
        onBack={handleBack}
      />

      {/* Main */}
      <main className="relative z-10 mx-auto w-full max-w-7xl min-w-0 px-3 py-4 sm:px-5 sm:py-5 md:px-6 md:py-6 lg:px-8 lg:py-7 xl:px-10 2xl:px-12 2xl:py-8">
        {/* Lock info */}
        <div className="sf-enter">
          <SubcategoryLockInfo
            isEditMode={safeIsEditMode}
            locked={Boolean(locked)}
          />
        </div>

        {/* Form card */}
        <div className="mt-4 min-w-0 sm:mt-5 lg:mt-6">
          <form
            id={formId}
            onSubmit={handleSubmit}
            noValidate
            aria-busy={formDisabled || undefined}
            className="sf-enter group/form relative isolate w-full min-w-0 overflow-hidden rounded-2xl border border-seller-border bg-seller-white shadow-seller-lg transition-shadow duration-150 ease-out sm:rounded-3xl lg:hover:shadow-seller-xl"
          >
            <FormCardDecor />

            {/* Submit error */}
            {safeErrors.submit ? (
              <div className="sf-alert relative z-20">
                <SubcategorySubmitError message={safeErrors.submit} />
              </div>
            ) : null}

            {/* Field stack — CSS nth-child stagger */}
            <div className="sf-form relative z-10 min-w-0">
              <div className="sf-field sf-rise">
                <ParentCategoryField
                  categories={safeCategories}
                  categoryId={categoryId}
                  selectedCategory={selectedCategory}
                  error={safeErrors.category}
                  disabled={formDisabled}
                  rootOnly
                  onChange={handleCategoryChange}
                />
              </div>

              <div className="sf-field sf-rise">
                <SubcategoryTextField
                  field="name"
                  name="name"
                  label="Subcategory Name"
                  value={safeFormData.name ?? ""}
                  maxLength={MAX_NAME}
                  error={safeErrors.name}
                  placeholder="Example: Mobiles"
                  disabled={formDisabled}
                  required
                  autoComplete="off"
                  onChange={handleChange}
                />
              </div>

              <div className="sf-field sf-rise">
                <SubcategoryTextField
                  field="description"
                  name="description"
                  label="Description"
                  value={safeFormData.description ?? ""}
                  maxLength={MAX_DESCRIPTION}
                  error={safeErrors.description}
                  rows={7}
                  placeholder="Describe the products that belong to this subcategory…"
                  disabled={formDisabled}
                  required
                  autoComplete="off"
                  onChange={handleChange}
                />
              </div>

              <div className="sf-field sf-rise">
                <SubcategoryImageField
                  imageFile={imageFile}
                  imagePreview={safeFormData.image ?? ""}
                  error={safeErrors.image}
                  disabled={formDisabled}
                  onChange={handleImageChange}
                  onRemove={removeImage}
                />
              </div>

              <div className="sf-field sf-rise">
                <SubcategoryStatusField />
              </div>

              <div className="sf-field sf-rise">
                <SubcategoryFormActions
                  isSubmitting={formDisabled}
                  isEditMode={safeIsEditMode}
                  formId={formId}
                  onCancel={handleBack}
                />
              </div>
            </div>
          </form>
        </div>

        <SecurityFooter />
      </main>
    </section>
  );
});

export default SubcategoryForm;