import React, { useEffect, useMemo, useState } from "react";
import "../../../../../styles/seller/ProductDetailsForm.css";

/* =========================================================
   CONSTANTS
========================================================= */

const DETAIL_FIELDS = [
  {
    key: "ingredients",
    label: "Ingredients",
    icon: "bi-list-check",
    placeholder:
      "Example: Milk, sugar, cocoa powder, natural flavouring...",
  },
  {
    key: "benefits",
    label: "Benefits",
    icon: "bi-stars",
    placeholder:
      "Example: Rich in calcium, supports healthy bones, convenient packaging...",
  },
  {
    key: "usage",
    label: "Usage",
    icon: "bi-hand-index-thumb",
    placeholder:
      "Explain how the customer should use or consume this product...",
  },
  {
    key: "careInstructions",
    label: "Care Instructions",
    icon: "bi-heart-pulse",
    placeholder:
      "Example: Keep refrigerated. Store away from direct sunlight. Wash according to care instructions...",
  },
  {
    key: "safetyWarning",
    label: "Safety / Warning Information",
    icon: "bi-exclamation-triangle",
    placeholder:
      "Example: Keep out of reach of children. Do not use if packaging is damaged...",
  },
];

/* =========================================================
   COMPONENT
========================================================= */

const ProductDetailsForm = ({
  data = {},
  errors = {},
  onChange,
  onAddUsageStep,
  onRemoveUsageStep,
  onUpdateUsageStep,
}) => {
  /* =======================================================
     SAFE DATA
  ======================================================= */

  const ingredients =
    typeof data.ingredients === "string"
      ? data.ingredients
      : "";

  const benefits =
    typeof data.benefits === "string"
      ? data.benefits
      : "";

  const usage =
    typeof data.usage === "string"
      ? data.usage
      : "";

  const careInstructions =
    typeof data.careInstructions === "string"
      ? data.careInstructions
      : "";

  const safetyWarning =
    typeof data.safetyWarning === "string"
      ? data.safetyWarning
      : "";

  const usageSteps = Array.isArray(data.usageSteps)
    ? data.usageSteps
    : [];

  /* =======================================================
     EDIT / SAVE STATE
  ======================================================= */

  const [isEditing, setIsEditing] = useState(true);

  const [saveError, setSaveError] = useState("");

  /* =======================================================
     CHECK WHETHER DETAILS CONTAIN DATA
  ======================================================= */

  const hasDetails = useMemo(() => {
    const hasTextFields = [
      ingredients,
      benefits,
      usage,
      careInstructions,
      safetyWarning,
    ].some((value) => value.trim().length > 0);

    const hasSteps = usageSteps.some(
      (step) =>
        typeof step?.value === "string" &&
        step.value.trim().length > 0
    );

    return hasTextFields || hasSteps;
  }, [
    ingredients,
    benefits,
    usage,
    careInstructions,
    safetyWarning,
    usageSteps,
  ]);

  /* =======================================================
     INITIAL EDIT STATE
  ======================================================= */

  useEffect(() => {
    /*
      If the parent already contains saved details,
      start in view mode.

      If no details exist, keep the form editable.
    */
    if (hasDetails) {
      setIsEditing(false);
    }
  }, []);

  /* =======================================================
     FIELD ERROR
  ======================================================= */

  const getError = (field) => {
    return errors?.[`details.${field}`] || "";
  };

  /* =======================================================
     CHANGE HANDLER
  ======================================================= */

  const handleChange = (field, value) => {
    setSaveError("");

    if (typeof onChange === "function") {
      onChange("details", field, value);
    }
  };

  /* =======================================================
     USAGE STEP ERROR
  ======================================================= */

  const getUsageStepError = (id) => {
    return (
      errors?.[`details.usageSteps.${id}`] ||
      errors?.[`usageSteps.${id}`] ||
      ""
    );
  };

  /* =======================================================
     VALIDATION
  ======================================================= */

  const validateBeforeSave = () => {
    const validationErrors = [];

    /*
      Product Details fields are optional.

      Therefore we do NOT block Save when they are empty.

      We only validate fields that have been entered.
    */

    const textFields = [
      {
        key: "ingredients",
        label: "Ingredients",
        value: ingredients,
      },
      {
        key: "benefits",
        label: "Benefits",
        value: benefits,
      },
      {
        key: "usage",
        label: "Usage",
        value: usage,
      },
      {
        key: "careInstructions",
        label: "Care Instructions",
        value: careInstructions,
      },
      {
        key: "safetyWarning",
        label: "Safety / Warning Information",
        value: safetyWarning,
      },
    ];

    textFields.forEach((field) => {
      if (
        typeof field.value === "string" &&
        field.value.trim().length > 0
      ) {
        if (field.value.trim().length < 2) {
          validationErrors.push(
            `${field.label} must contain at least 2 characters.`
          );
        }
      }
    });

    /* Usage step validation */

    usageSteps.forEach((step, index) => {
      const value =
        typeof step?.value === "string"
          ? step.value.trim()
          : "";

      if (!value) {
        validationErrors.push(
          `Usage Step ${index + 1} cannot be empty.`
        );
      } else if (value.length < 2) {
        validationErrors.push(
          `Usage Step ${index + 1} must contain at least 2 characters.`
        );
      }
    });

    if (validationErrors.length > 0) {
      setSaveError(validationErrors[0]);
      return false;
    }

    return true;
  };

  /* =======================================================
     SAVE
  ======================================================= */

  const handleSave = () => {
    setSaveError("");

    const isValid = validateBeforeSave();

    if (!isValid) {
      return;
    }

    /*
      Parent already receives every change immediately
      through onChange.

      Save only changes the UI state from EDIT mode
      to VIEW mode.
    */

    setIsEditing(false);
  };

  /* =======================================================
     EDIT
  ======================================================= */

  const handleEdit = () => {
    setSaveError("");
    setIsEditing(true);
  };

  /* =======================================================
     GET DISPLAY VALUE
  ======================================================= */

  const getDisplayValue = (value) => {
    if (
      typeof value !== "string" ||
      !value.trim()
    ) {
      return "Not provided";
    }

    return value.trim();
  };

  /* =======================================================
     SUMMARY FIELD
  ======================================================= */

  const renderSummaryField = ({
    label,
    icon,
    value,
  }) => {
    const hasValue =
      typeof value === "string" &&
      value.trim().length > 0;

    return (
      <div
        className={`details-summary-item ${
          hasValue
            ? "has-value"
            : "empty-value"
        }`}
        key={label}
      >
        <div className="details-summary-item-header">
          <div className="details-summary-item-title">
            <span className="details-summary-icon">
              <i className={`bi ${icon}`} />
            </span>

            <strong>{label}</strong>
          </div>

          <span className="details-summary-status">
            {hasValue ? (
              <>
                <i className="bi bi-check-circle-fill" />
                Added
              </>
            ) : (
              <>
                <i className="bi bi-dash-circle" />
                Not provided
              </>
            )}
          </span>
        </div>

        <div className="details-summary-value">
          {hasValue ? (
            <span>{value.trim()}</span>
          ) : (
            <span className="summary-empty-text">
              No information provided.
            </span>
          )}
        </div>
      </div>
    );
  };

  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <section
      className={`product-details-section ${
        isEditing
          ? "details-editing"
          : "details-saved"
      }`}
    >
      {/* =====================================================
          SECTION HEADER
      ===================================================== */}

      <div className="product-section-header">
        <div className="product-section-title-wrapper">
          <div className="product-section-icon">
            <i className="bi bi-file-earmark-text" />
          </div>

          <div>
            {/* <span className="product-section-number">
              SECTION 03
            </span> */}

            <h2>Product Details</h2>

            <p>
              Add detailed information that helps
              customers understand, use and care
              for the product.
            </p>
          </div>
        </div>

        {/* =================================================
            HEADER STATUS
        ================================================= */}

        <div className="product-details-header-actions">
          <div className="product-section-badge">
            <i className="bi bi-grid" />
            Universal
          </div>

          {!isEditing ? (
            <button
              type="button"
              className="details-edit-button"
              onClick={handleEdit}
            >
              <i className="bi bi-pencil-square" />
              Edit
            </button>
          ) : (
            <button
              type="button"
              className="details-save-button"
              onClick={handleSave}
            >
              <i className="bi bi-check2-circle" />
              Save
            </button>
          )}
        </div>
      </div>

      {/* =====================================================
          REQUIRED + AUTOMATIC VALIDATION INFO
      ===================================================== */}

      <div className="details-validation-bar">
        <div className="details-required-info">
          <span className="details-required-star">
            *
          </span>

          <span>
            Required fields
          </span>
        </div>

        <div className="details-validation-info">
          <i className="bi bi-shield-check" />

          <span>
            Automatic Validation
          </span>

          <small>
            Entered values are checked before saving.
          </small>
        </div>

        <div className="details-mode-info">
          {isEditing ? (
            <>
              <i className="bi bi-pencil" />
              Editing
            </>
          ) : (
            <>
              <i className="bi bi-lock-fill" />
              Saved
            </>
          )}
        </div>
      </div>

      {/* =====================================================
          SAVE ERROR
      ===================================================== */}

      {isEditing && saveError && (
        <div className="details-save-error">
          <div className="details-save-error-icon">
            <i className="bi bi-exclamation-triangle-fill" />
          </div>

          <div>
            <strong>
              Please correct the following
            </strong>

            <p>{saveError}</p>
          </div>

          <button
            type="button"
            onClick={() => setSaveError("")}
            aria-label="Close validation message"
          >
            <i className="bi bi-x-lg" />
          </button>
        </div>
      )}

      {/* =====================================================
          SAVED / VIEW MODE
      ===================================================== */}

      {!isEditing && (
        <div className="product-details-saved-view">
          {/* SAVED HEADER */}

          <div className="details-saved-header">
            <div className="details-saved-heading">
              <div className="details-saved-check">
                <i className="bi bi-check-lg" />
              </div>

              <div>
                <h3>
                  Product Details Saved
                </h3>

                <p>
                  Your product details are currently
                  hidden. Click <strong>Edit</strong>{" "}
                  to make changes.
                </p>
              </div>
            </div>

            <button
              type="button"
              className="details-edit-button saved-view-edit"
              onClick={handleEdit}
            >
              <i className="bi bi-pencil-square" />
              Edit Details
            </button>
          </div>

          {/* SUMMARY */}

          <div className="details-summary-grid">
            {renderSummaryField({
              label: "Ingredients",
              icon: "bi-list-check",
              value: ingredients,
            })}

            {renderSummaryField({
              label: "Benefits",
              icon: "bi-stars",
              value: benefits,
            })}

            {renderSummaryField({
              label: "Usage",
              icon: "bi-hand-index-thumb",
              value: usage,
            })}

            {renderSummaryField({
              label: "Care Instructions",
              icon: "bi-heart-pulse",
              value: careInstructions,
            })}

            {renderSummaryField({
              label: "Safety / Warning Information",
              icon: "bi-exclamation-triangle",
              value: safetyWarning,
            })}
          </div>

          {/* USAGE STEPS SUMMARY */}

          <div className="usage-steps-summary">
            <div className="usage-summary-header">
              <div>
                <span className="usage-summary-icon">
                  <i className="bi bi-list-ol" />
                </span>

                <div>
                  <strong>
                    Usage Steps
                  </strong>

                  <small>
                    {usageSteps.length}{" "}
                    {usageSteps.length === 1
                      ? "step"
                      : "steps"}{" "}
                    added
                  </small>
                </div>
              </div>

              <span className="usage-summary-status">
                {usageSteps.length > 0 ? (
                  <>
                    <i className="bi bi-check-circle-fill" />
                    Added
                  </>
                ) : (
                  <>
                    <i className="bi bi-dash-circle" />
                    Not provided
                  </>
                )}
              </span>
            </div>

            {usageSteps.length > 0 ? (
              <div className="usage-summary-list">
                {usageSteps.map(
                  (step, index) => (
                    <div
                      className="usage-summary-step"
                      key={
                        step?.id ||
                        `saved-usage-step-${index}`
                      }
                    >
                      <span className="usage-summary-number">
                        {index + 1}
                      </span>

                      <span>
                        {step?.value?.trim() ||
                          "No step description"}
                      </span>
                    </div>
                  )
                )}
              </div>
            ) : (
              <div className="usage-summary-empty">
                <i className="bi bi-list-ol" />

                <span>
                  No usage steps provided.
                </span>
              </div>
            )}
          </div>

          {/* SAVED FOOTER */}

          <div className="details-saved-footer">
            <div>
              <i className="bi bi-shield-check" />

              <span>
                Details saved successfully.
                Automatic validation is enabled.
              </span>
            </div>

            <button
              type="button"
              onClick={handleEdit}
            >
              <i className="bi bi-pencil" />
              Edit
            </button>
          </div>
        </div>
      )}

      {/* =====================================================
          EDIT MODE
      ===================================================== */}

      {isEditing && (
        <div className="product-details-content">
          {/* =================================================
              INGREDIENTS
          ================================================= */}

          <div className="details-field details-field-full">
            <label htmlFor="product-details-ingredients">
              <span>
                Ingredients
              </span>

              <small>
                Optional
              </small>
            </label>

            <div
              className={`details-input-wrapper ${
                getError("ingredients")
                  ? "has-error"
                  : ""
              }`}
            >
              <textarea
                id="product-details-ingredients"
                data-field="details.ingredients"
                className="details-textarea"
                rows="4"
                value={ingredients}
                onChange={(event) =>
                  handleChange(
                    "ingredients",
                    event.target.value
                  )
                }
                placeholder={
                  "Example: Milk, sugar, cocoa powder, natural flavouring..."
                }
              />

              <span className="details-input-icon">
                <i className="bi bi-list-check" />
              </span>
            </div>

            {getError("ingredients") && (
              <p className="details-error">
                <i className="bi bi-exclamation-circle" />
                {getError("ingredients")}
              </p>
            )}

            <div className="details-helper">
              <i className="bi bi-lightbulb" />

              <span>
                Useful for food, dairy, cosmetics
                and other products containing
                ingredients.
              </span>
            </div>
          </div>

          {/* =================================================
              BENEFITS
          ================================================= */}

          <div className="details-field details-field-full">
            <label htmlFor="product-details-benefits">
              <span>
                Benefits
              </span>

              <small>
                Optional
              </small>
            </label>

            <div
              className={`details-input-wrapper ${
                getError("benefits")
                  ? "has-error"
                  : ""
              }`}
            >
              <textarea
                id="product-details-benefits"
                data-field="details.benefits"
                className="details-textarea"
                rows="4"
                value={benefits}
                onChange={(event) =>
                  handleChange(
                    "benefits",
                    event.target.value
                  )
                }
                placeholder={
                  "Example: Rich in calcium, supports healthy bones, convenient packaging..."
                }
              />

              <span className="details-input-icon">
                <i className="bi bi-stars" />
              </span>
            </div>

            {getError("benefits") && (
              <p className="details-error">
                <i className="bi bi-exclamation-circle" />
                {getError("benefits")}
              </p>
            )}
          </div>

          {/* =================================================
              USAGE
          ================================================= */}

          <div className="details-field details-field-full">
            <label htmlFor="product-details-usage">
              <span>
                Usage
              </span>

              <small>
                Optional
              </small>
            </label>

            <div
              className={`details-input-wrapper ${
                getError("usage")
                  ? "has-error"
                  : ""
              }`}
            >
              <textarea
                id="product-details-usage"
                data-field="details.usage"
                className="details-textarea"
                rows="4"
                value={usage}
                onChange={(event) =>
                  handleChange(
                    "usage",
                    event.target.value
                  )
                }
                placeholder={
                  "Explain how the customer should use or consume this product..."
                }
              />

              <span className="details-input-icon">
                <i className="bi bi-hand-index-thumb" />
              </span>
            </div>

            {getError("usage") && (
              <p className="details-error">
                <i className="bi bi-exclamation-circle" />
                {getError("usage")}
              </p>
            )}
          </div>

          {/* =================================================
              USAGE STEPS
          ================================================= */}

          <div className="details-field details-field-full">
            <div className="usage-steps-header">
              <div>
                <label>
                  <span>
                    Usage Steps
                  </span>

                  <small>
                    Optional
                  </small>
                </label>

                <p className="usage-steps-description">
                  Add step-by-step instructions
                  when the product requires
                  multiple steps.
                </p>
              </div>

              <button
                type="button"
                className="add-usage-step-button"
                onClick={onAddUsageStep}
              >
                <i className="bi bi-plus-lg" />
                Add Usage Step
              </button>
            </div>

            <div className="usage-steps-container">
              {usageSteps.length === 0 ? (
                <div className="empty-usage-steps">
                  <div className="empty-usage-icon">
                    <i className="bi bi-list-ol" />
                  </div>

                  <strong>
                    No usage steps added
                  </strong>

                  <span>
                    Add step-by-step instructions
                    if customers need them.
                  </span>

                  <button
                    type="button"
                    onClick={onAddUsageStep}
                  >
                    <i className="bi bi-plus-lg" />
                    Add First Step
                  </button>
                </div>
              ) : (
                usageSteps.map(
                  (step, index) => {
                    const stepError =
                      getUsageStepError(
                        step?.id
                      );

                    return (
                      <div
                        className={`usage-step-row ${
                          stepError
                            ? "has-error"
                            : ""
                        }`}
                        key={
                          step?.id ||
                          `usage-step-${index}`
                        }
                      >
                        <div className="usage-step-number">
                          {index + 1}
                        </div>

                        <div className="usage-step-input-container">
                          <label
                            htmlFor={`usage-step-${step?.id}`}
                          >
                            Step {index + 1}
                          </label>

                          <input
                            id={`usage-step-${step?.id}`}
                            type="text"
                            data-field={`details.usageSteps.${step?.id}`}
                            value={
                              step?.value || ""
                            }
                            onChange={(event) =>
                              onUpdateUsageStep(
                                step?.id,
                                event.target.value
                              )
                            }
                            placeholder={`Enter usage step ${
                              index + 1
                            }...`}
                          />

                          {stepError && (
                            <p className="details-error">
                              <i className="bi bi-exclamation-circle" />
                              {stepError}
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          className="remove-usage-step-button"
                          onClick={() =>
                            onRemoveUsageStep(
                              step?.id
                            )
                          }
                          aria-label={`Remove usage step ${
                            index + 1
                          }`}
                        >
                          <i className="bi bi-trash3" />
                        </button>
                      </div>
                    );
                  }
                )
              )}
            </div>

            {usageSteps.length > 0 && (
              <div className="usage-step-footer">
                <span>
                  <i className="bi bi-list-ol" />

                  {usageSteps.length}{" "}
                  {usageSteps.length === 1
                    ? "step"
                    : "steps"}{" "}
                  added
                </span>

                <button
                  type="button"
                  onClick={onAddUsageStep}
                >
                  <i className="bi bi-plus-lg" />
                  Add Another Step
                </button>
              </div>
            )}
          </div>

          {/* =================================================
              CARE INSTRUCTIONS
          ================================================= */}

          <div className="details-field details-field-full">
            <label htmlFor="product-details-care">
              <span>
                Care Instructions
              </span>

              <small>
                Optional
              </small>
            </label>

            <div
              className={`details-input-wrapper ${
                getError("careInstructions")
                  ? "has-error"
                  : ""
              }`}
            >
              <textarea
                id="product-details-care"
                data-field="details.careInstructions"
                className="details-textarea"
                rows="4"
                value={careInstructions}
                onChange={(event) =>
                  handleChange(
                    "careInstructions",
                    event.target.value
                  )
                }
                placeholder={
                  "Example: Keep refrigerated. Store away from direct sunlight. Wash according to care instructions..."
                }
              />

              <span className="details-input-icon">
                <i className="bi bi-heart-pulse" />
              </span>
            </div>

            {getError("careInstructions") && (
              <p className="details-error">
                <i className="bi bi-exclamation-circle" />
                {getError("careInstructions")}
              </p>
            )}
          </div>

          {/* =================================================
              SAFETY / WARNING
          ================================================= */}

          <div className="details-field details-field-full">
            <label htmlFor="product-details-safety">
              <span>
                Safety / Warning Information
              </span>

              <small>
                Optional
              </small>
            </label>

            <div
              className={`details-input-wrapper safety-wrapper ${
                getError("safetyWarning")
                  ? "has-error"
                  : ""
              }`}
            >
              <textarea
                id="product-details-safety"
                data-field="details.safetyWarning"
                className="details-textarea"
                rows="4"
                value={safetyWarning}
                onChange={(event) =>
                  handleChange(
                    "safetyWarning",
                    event.target.value
                  )
                }
                placeholder={
                  "Example: Keep out of reach of children. Do not use if packaging is damaged..."
                }
              />

              <span className="details-input-icon warning-icon">
                <i className="bi bi-exclamation-triangle" />
              </span>
            </div>

            {getError("safetyWarning") && (
              <p className="details-error">
                <i className="bi bi-exclamation-circle" />
                {getError("safetyWarning")}
              </p>
            )}

            <div className="warning-helper">
              <i className="bi bi-shield-exclamation" />

              <span>
                Add important safety, handling,
                age or usage warnings where
                applicable.
              </span>
            </div>
          </div>

          {/* =================================================
              AUTOMATIC VALIDATION
          ================================================= */}

          <div className="details-automatic-validation">
            <div className="details-automatic-validation-icon">
              <i className="bi bi-shield-check" />
            </div>

            <div>
              <strong>
                Automatic Validation
              </strong>

              <p>
                Product details are checked
                automatically before saving.
                Empty optional fields are allowed,
                while entered values must contain
                valid information.
              </p>
            </div>
          </div>

          {/* =================================================
              REQUIRED LEGEND
          ================================================= */}

          <div className="details-required-legend">
            <span className="required-star">*</span>

            <span>
              Required field
            </span>

            <span className="details-optional-text">
              Optional fields can be left empty.
            </span>
          </div>

          {/* =================================================
              BOTTOM SAVE
          ================================================= */}

          <div className="details-bottom-actions">
            <div className="details-bottom-status">
              <i className="bi bi-pencil-square" />

              <span>
                You are editing Product Details.
              </span>
            </div>

            <button
              type="button"
              className="details-save-button details-bottom-save"
              onClick={handleSave}
            >
              <i className="bi bi-check2-circle" />
              Save Product Details
            </button>
          </div>
        </div>
      )}
    </section>
  );
};

export default ProductDetailsForm;