import React, { useEffect, useMemo, useState } from "react";
import "../../../../../styles/seller/WarrantyCompliance.css";

const LIMITS = {
  warrantyDuration: 100,
  warrantyType: 60,
  warrantyProvider: 150,
  warrantyDescription: 1000,

  certifications: 1000,
  countryOfOrigin: 100,
  manufacturer: 200,
  manufacturerAddress: 500,
  importer: 200,
  importerAddress: 500,
};

const WarrantyCompliance = ({
  warranty = {},
  compliance = {},
  errors = {},
  onChange,
}) => {
  /* =========================================================
     EDIT / SAVE STATE
  ========================================================= */

  const [isEditing, setIsEditing] = useState(true);
  const [localErrors, setLocalErrors] = useState({});

  /* =========================================================
     SAFE DEFAULTS
  ========================================================= */

  const warrantyAvailable =
    warranty.warrantyAvailable ?? false;

  const warrantyDuration =
    warranty.warrantyDuration ?? "";

  const warrantyType =
    warranty.warrantyType ?? "";

  const warrantyProvider =
    warranty.warrantyProvider ?? "";

  const warrantyDescription =
    warranty.warrantyDescription ?? "";

  const certifications =
    compliance.certifications ?? "";

  const countryOfOrigin =
    compliance.countryOfOrigin ?? "";

  const manufacturer =
    compliance.manufacturer ?? "";

  const manufacturerAddress =
    compliance.manufacturerAddress ?? "";

  const importer =
    compliance.importer ?? "";

  const importerAddress =
    compliance.importerAddress ?? "";

  /* =========================================================
     FIELD CHANGE
  ========================================================= */

  const updateWarranty = (field, value) => {
    if (value && typeof value === "string") {
      value = value.slice(0, LIMITS[field] || 9999);
    }

    if (typeof onChange === "function") {
      onChange("warrantyDetails", field, value);
    }

    clearLocalError(`warrantyDetails.${field}`);
  };

  const updateCompliance = (field, value) => {
    if (value && typeof value === "string") {
      value = value.slice(0, LIMITS[field] || 9999);
    }

    if (typeof onChange === "function") {
      onChange("compliance", field, value);
    }

    clearLocalError(`compliance.${field}`);
  };

  /* =========================================================
     ERROR HELPERS
  ========================================================= */

  const getExternalError = (path) => {
    return (
      errors?.[path] ||
      errors?.[path.replace(".", "_")] ||
      ""
    );
  };

  const getError = (path) => {
    return (
      localErrors[path] ||
      getExternalError(path) ||
      ""
    );
  };

  const clearLocalError = (path) => {
    setLocalErrors((previous) => {
      if (!previous[path]) {
        return previous;
      }

      const next = { ...previous };
      delete next[path];

      return next;
    });
  };

  /* =========================================================
     VALIDATION
  ========================================================= */

  const validateForm = () => {
    const validationErrors = {};

    /* -----------------------------------------
       WARRANTY
    ----------------------------------------- */

    if (warrantyAvailable) {
      if (!warrantyDuration.trim()) {
        validationErrors[
          "warrantyDetails.warrantyDuration"
        ] = "Warranty duration is required.";
      }

      if (!warrantyType.trim()) {
        validationErrors[
          "warrantyDetails.warrantyType"
        ] = "Warranty type is required.";
      }

      if (!warrantyProvider.trim()) {
        validationErrors[
          "warrantyDetails.warrantyProvider"
        ] = "Warranty provider is required.";
      }

      if (!warrantyDescription.trim()) {
        validationErrors[
          "warrantyDetails.warrantyDescription"
        ] = "Warranty description is required.";
      }
    }

    /* -----------------------------------------
       COMPLIANCE
    ----------------------------------------- */

    if (!countryOfOrigin.trim()) {
      validationErrors[
        "compliance.countryOfOrigin"
      ] = "Country of origin is required.";
    }

    if (!manufacturer.trim()) {
      validationErrors[
        "compliance.manufacturer"
      ] = "Manufacturer is required.";
    }

    /* -----------------------------------------
       LENGTH VALIDATION
    ----------------------------------------- */

    const lengthChecks = [
      [
        "warrantyDetails.warrantyDuration",
        warrantyDuration,
        LIMITS.warrantyDuration,
        "Warranty duration",
      ],
      [
        "warrantyDetails.warrantyProvider",
        warrantyProvider,
        LIMITS.warrantyProvider,
        "Warranty provider",
      ],
      [
        "warrantyDetails.warrantyDescription",
        warrantyDescription,
        LIMITS.warrantyDescription,
        "Warranty description",
      ],
      [
        "compliance.certifications",
        certifications,
        LIMITS.certifications,
        "Certifications",
      ],
      [
        "compliance.countryOfOrigin",
        countryOfOrigin,
        LIMITS.countryOfOrigin,
        "Country of origin",
      ],
      [
        "compliance.manufacturer",
        manufacturer,
        LIMITS.manufacturer,
        "Manufacturer",
      ],
      [
        "compliance.manufacturerAddress",
        manufacturerAddress,
        LIMITS.manufacturerAddress,
        "Manufacturer address",
      ],
      [
        "compliance.importer",
        importer,
        LIMITS.importer,
        "Importer",
      ],
      [
        "compliance.importerAddress",
        importerAddress,
        LIMITS.importerAddress,
        "Importer address",
      ],
    ];

    lengthChecks.forEach(
      ([path, value, limit, label]) => {
        if (value && value.length > limit) {
          validationErrors[path] =
            `${label} must not exceed ${limit} characters.`;
        }
      }
    );

    /* -----------------------------------------
       NAME VALIDATION
    ----------------------------------------- */

    if (
      manufacturer.trim() &&
      manufacturer.trim().length < 2
    ) {
      validationErrors[
        "compliance.manufacturer"
      ] = "Manufacturer must contain at least 2 characters.";
    }

    if (
      countryOfOrigin.trim() &&
      countryOfOrigin.trim().length < 2
    ) {
      validationErrors[
        "compliance.countryOfOrigin"
      ] = "Country of origin must contain at least 2 characters.";
    }

    /* -----------------------------------------
       WARRANTY DESCRIPTION
    ----------------------------------------- */

    if (
      warrantyAvailable &&
      warrantyDescription.trim() &&
      warrantyDescription.trim().length < 10
    ) {
      validationErrors[
        "warrantyDetails.warrantyDescription"
      ] =
        "Warranty description must contain at least 10 characters.";
    }

    setLocalErrors(validationErrors);

    return Object.keys(validationErrors).length === 0;
  };

  /* =========================================================
     SAVE
  ========================================================= */

  const handleSave = () => {
    const isValid = validateForm();

    if (!isValid) {
      setIsEditing(true);

      setTimeout(() => {
        const firstError =
          document.querySelector(
            ".wc-input-error"
          );

        if (firstError) {
          firstError.scrollIntoView({
            behavior: "smooth",
            block: "center",
          });

          firstError.focus?.();
        }
      }, 50);

      return;
    }

    setIsEditing(false);
  };

  /* =========================================================
     EDIT
  ========================================================= */

  const handleEdit = () => {
    setIsEditing(true);
    setLocalErrors({});
  };

  /* =========================================================
     EXTERNAL ERRORS
  ========================================================= */

  const hasExternalErrors =
    errors &&
    Object.keys(errors).some((key) =>
      key.startsWith("warrantyDetails.") ||
      key.startsWith("compliance.")
    );

  useEffect(() => {
    if (hasExternalErrors) {
      setIsEditing(true);
    }
  }, [hasExternalErrors]);

  /* =========================================================
     FIELD CLASS
  ========================================================= */

  const fieldClass = (path) =>
    `wc-input ${
      getError(path)
        ? "wc-input-error"
        : ""
    }`;

  const textareaClass = (path) =>
    `wc-textarea ${
      getError(path)
        ? "wc-input-error"
        : ""
    }`;

  /* =========================================================
     REQUIRED MARK
  ========================================================= */

  const Required = () => (
    <span className="wc-required">*</span>
  );

  /* =========================================================
     ERROR MESSAGE
  ========================================================= */

  const ErrorMessage = ({ path }) => {
    const error = getError(path);

    if (!error) {
      return null;
    }

    return (
      <span className="wc-error">
        <i className="bi bi-exclamation-circle" />
        {error}
      </span>
    );
  };

  /* =========================================================
     CHARACTER COUNTER
  ========================================================= */

  const CharacterCounter = ({
    value,
    limit,
  }) => {
    const count = value?.length || 0;

    return (
      <div
        className={`wc-character-count ${
          count >= limit
            ? "wc-character-limit"
            : ""
        }`}
      >
        {count}/{limit}
      </div>
    );
  };

  /* =========================================================
     SAVED SUMMARY
  ========================================================= */

  const savedSummary = useMemo(() => {
    return {
      warranty: warrantyAvailable
        ? "Available"
        : "Not Available",

      warrantyType:
        warrantyAvailable && warrantyType
          ? warrantyType
          : "—",

      warrantyDuration:
        warrantyAvailable && warrantyDuration
          ? warrantyDuration
          : "—",

      provider:
        warrantyAvailable && warrantyProvider
          ? warrantyProvider
          : "—",

      origin:
        countryOfOrigin || "Not specified",

      manufacturer:
        manufacturer || "Not specified",

      importer:
        importer || "Not specified",

      certifications:
        certifications || "Not specified",
    };
  }, [
    warrantyAvailable,
    warrantyType,
    warrantyDuration,
    warrantyProvider,
    countryOfOrigin,
    manufacturer,
    importer,
    certifications,
  ]);

  /* =========================================================
     TOGGLE
  ========================================================= */

  const WarrantyToggle = () => {
    return (
      <div className="wc-toggle-row">
        <button
          type="button"
          className={`wc-toggle ${
            warrantyAvailable
              ? "active"
              : ""
          }`}
          onClick={() =>
            updateWarranty(
              "warrantyAvailable",
              !warrantyAvailable
            )
          }
          aria-pressed={warrantyAvailable}
        >
          <span className="wc-toggle-track">
            <span className="wc-toggle-thumb" />
          </span>

          <span className="wc-toggle-state">
            {warrantyAvailable
              ? "ON"
              : "OFF"}
          </span>
        </button>
      </div>
    );
  };

  /* =========================================================
     RENDER
  ========================================================= */

  return (
    <section className="warranty-compliance-section">

      {/* =====================================================
          SECTION HEADER
      ====================================================== */}

      <div className="warranty-compliance-header">

        <div className="warranty-compliance-title-wrap">

          <div className="warranty-compliance-icon">
            <i className="bi bi-shield-check" />
          </div>

          <div>
            <span className="warranty-compliance-number">
              11
            </span>

            <div>
              <h2>
                Product Warranty &amp; Compliance
              </h2>

              <p>
                Add warranty, certification,
                manufacturer, origin and regulatory
                information.
              </p>
            </div>
          </div>

        </div>

        <div className="warranty-compliance-actions">

          {!isEditing ? (
            <button
              type="button"
              className="wc-edit-button"
              onClick={handleEdit}
            >
              <i className="bi bi-pencil-square" />
              Edit
            </button>
          ) : (
            <button
              type="button"
              className="wc-save-button"
              onClick={handleSave}
            >
              <i className="bi bi-check2-circle" />
              Save
            </button>
          )}

        </div>

      </div>

      {/* =====================================================
          STATUS BAR
      ====================================================== */}

      <div
        className={`wc-status-bar ${
          isEditing
            ? "wc-status-editing"
            : "wc-status-saved"
        }`}
      >
        <div>
          <i
            className={
              isEditing
                ? "bi bi-pencil-square"
                : "bi bi-check-circle-fill"
            }
          />

          <span>
            {isEditing
              ? "Editing warranty & compliance information"
              : "Warranty & compliance information saved"}
          </span>
        </div>

        {!isEditing && (
          <span className="wc-status-label">
            SAVED
          </span>
        )}
      </div>

      {/* =====================================================
          EDIT MODE
      ====================================================== */}

      {isEditing ? (
        <>
          {/* =================================================
              WARRANTY
          ================================================== */}

          <div className="warranty-compliance-card">

            <div className="warranty-card-heading">

              <div className="warranty-card-heading-icon">
                <i className="bi bi-shield-check" />
              </div>

              <div>
                <h3>
                  Warranty Information
                </h3>

                <p>
                  Provide warranty details for products
                  that include manufacturer or seller
                  warranty.
                </p>
              </div>

            </div>

            <div className="warranty-form-grid">

              {/* WARRANTY AVAILABLE */}

              <div className="wc-field">

                <label>
                  Warranty Available
                </label>

                <WarrantyToggle />

              </div>

              {/* WARRANTY DURATION */}

              <div className="wc-field">

                <label htmlFor="warrantyDuration">
                  Warranty Duration{" "}
                  {warrantyAvailable && (
                    <Required />
                  )}
                </label>

                <input
                  id="warrantyDuration"
                  type="text"
                  maxLength={
                    LIMITS.warrantyDuration
                  }
                  className={fieldClass(
                    "warrantyDetails.warrantyDuration"
                  )}
                  value={
                    warrantyDuration
                  }
                  onChange={(e) =>
                    updateWarranty(
                      "warrantyDuration",
                      e.target.value
                    )
                  }
                  placeholder="Example: 1 Year / 6 Months"
                  disabled={!warrantyAvailable}
                />

                <CharacterCounter
                  value={
                    warrantyDuration
                  }
                  limit={
                    LIMITS.warrantyDuration
                  }
                />

                <ErrorMessage
                  path="warrantyDetails.warrantyDuration"
                />

              </div>

              {/* WARRANTY TYPE */}

              <div className="wc-field">

                <label htmlFor="warrantyType">
                  Warranty Type{" "}
                  {warrantyAvailable && (
                    <Required />
                  )}
                </label>

                <div className="wc-select-wrap">

                  <select
                    id="warrantyType"
                    className={fieldClass(
                      "warrantyDetails.warrantyType"
                    )}
                    value={
                      warrantyType
                    }
                    onChange={(e) =>
                      updateWarranty(
                        "warrantyType",
                        e.target.value
                      )
                    }
                    disabled={!warrantyAvailable}
                  >
                    <option value="">
                      Select warranty type
                    </option>

                    <option value="Manufacturer Warranty">
                      Manufacturer Warranty
                    </option>

                    <option value="Seller Warranty">
                      Seller Warranty
                    </option>

                    <option value="Brand Warranty">
                      Brand Warranty
                    </option>

                    <option value="Extended Warranty">
                      Extended Warranty
                    </option>

                    <option value="International Warranty">
                      International Warranty
                    </option>
                  </select>

                  <i className="bi bi-chevron-down" />

                </div>

                <ErrorMessage
                  path="warrantyDetails.warrantyType"
                />

              </div>

              {/* WARRANTY PROVIDER */}

              <div className="wc-field">

                <label htmlFor="warrantyProvider">
                  Warranty Provider{" "}
                  {warrantyAvailable && (
                    <Required />
                  )}
                </label>

                <input
                  id="warrantyProvider"
                  type="text"
                  maxLength={
                    LIMITS.warrantyProvider
                  }
                  className={fieldClass(
                    "warrantyDetails.warrantyProvider"
                  )}
                  value={
                    warrantyProvider
                  }
                  onChange={(e) =>
                    updateWarranty(
                      "warrantyProvider",
                      e.target.value
                    )
                  }
                  placeholder="Manufacturer / Brand / Seller"
                  disabled={!warrantyAvailable}
                />

                <CharacterCounter
                  value={
                    warrantyProvider
                  }
                  limit={
                    LIMITS.warrantyProvider
                  }
                />

                <ErrorMessage
                  path="warrantyDetails.warrantyProvider"
                />

              </div>

            </div>

            {/* WARRANTY DESCRIPTION */}

            <div className="wc-field wc-full-field">

              <label htmlFor="warrantyDescription">
                Warranty Description{" "}
                {warrantyAvailable && (
                  <Required />
                )}
              </label>

              <textarea
                id="warrantyDescription"
                rows="4"
                maxLength={
                  LIMITS.warrantyDescription
                }
                className={textareaClass(
                  "warrantyDetails.warrantyDescription"
                )}
                value={
                  warrantyDescription
                }
                onChange={(e) =>
                  updateWarranty(
                    "warrantyDescription",
                    e.target.value
                  )
                }
                placeholder="Describe what is covered, exclusions, service process, etc."
                disabled={!warrantyAvailable}
              />

              <CharacterCounter
                value={
                  warrantyDescription
                }
                limit={
                  LIMITS.warrantyDescription
                }
              />

              <ErrorMessage
                path="warrantyDetails.warrantyDescription"
              />

            </div>

          </div>

          {/* =================================================
              COMPLIANCE
          ================================================== */}

          <div className="warranty-compliance-card">

            <div className="warranty-card-heading">

              <div className="warranty-card-heading-icon">
                <i className="bi bi-file-earmark-check" />
              </div>

              <div>
                <h3>
                  Compliance &amp; Certification
                </h3>

                <p>
                  Add regulatory, certification and
                  manufacturer information where
                  applicable.
                </p>
              </div>

            </div>

            <div className="warranty-form-grid">

              {/* CERTIFICATIONS */}

              <div className="wc-field wc-full-field">

                <label htmlFor="certifications">
                  Certifications / Licenses
                </label>

                <textarea
                  id="certifications"
                  rows="3"
                  maxLength={
                    LIMITS.certifications
                  }
                  className={textareaClass(
                    "compliance.certifications"
                  )}
                  value={
                    certifications
                  }
                  onChange={(e) =>
                    updateCompliance(
                      "certifications",
                      e.target.value
                    )
                  }
                  placeholder="Example: BIS, FSSAI, ISO, CE, Hallmark, License Number..."
                />

                <CharacterCounter
                  value={
                    certifications
                  }
                  limit={
                    LIMITS.certifications
                  }
                />

                <small className="wc-help-text">
                  Add applicable certifications,
                  licenses or regulatory approval
                  numbers.
                </small>

                <ErrorMessage
                  path="compliance.certifications"
                />

              </div>

              {/* COUNTRY */}

              <div className="wc-field">

                <label htmlFor="countryOfOrigin">
                  Country of Origin{" "}
                  <Required />
                </label>

                <input
                  id="countryOfOrigin"
                  type="text"
                  maxLength={
                    LIMITS.countryOfOrigin
                  }
                  className={fieldClass(
                    "compliance.countryOfOrigin"
                  )}
                  value={
                    countryOfOrigin
                  }
                  onChange={(e) =>
                    updateCompliance(
                      "countryOfOrigin",
                      e.target.value
                    )
                  }
                  placeholder="Example: India"
                />

                <CharacterCounter
                  value={
                    countryOfOrigin
                  }
                  limit={
                    LIMITS.countryOfOrigin
                  }
                />

                <ErrorMessage
                  path="compliance.countryOfOrigin"
                />

              </div>

              {/* MANUFACTURER */}

              <div className="wc-field">

                <label htmlFor="manufacturer">
                  Manufacturer{" "}
                  <Required />
                </label>

                <input
                  id="manufacturer"
                  type="text"
                  maxLength={
                    LIMITS.manufacturer
                  }
                  className={fieldClass(
                    "compliance.manufacturer"
                  )}
                  value={
                    manufacturer
                  }
                  onChange={(e) =>
                    updateCompliance(
                      "manufacturer",
                      e.target.value
                    )
                  }
                  placeholder="Manufacturer / Company name"
                />

                <CharacterCounter
                  value={
                    manufacturer
                  }
                  limit={
                    LIMITS.manufacturer
                  }
                />

                <ErrorMessage
                  path="compliance.manufacturer"
                />

              </div>

              {/* MANUFACTURER ADDRESS */}

              <div className="wc-field wc-full-field">

                <label htmlFor="manufacturerAddress">
                  Manufacturer Address
                </label>

                <textarea
                  id="manufacturerAddress"
                  rows="3"
                  maxLength={
                    LIMITS.manufacturerAddress
                  }
                  className={textareaClass(
                    "compliance.manufacturerAddress"
                  )}
                  value={
                    manufacturerAddress
                  }
                  onChange={(e) =>
                    updateCompliance(
                      "manufacturerAddress",
                      e.target.value
                    )
                  }
                  placeholder="Full manufacturer address"
                />

                <CharacterCounter
                  value={
                    manufacturerAddress
                  }
                  limit={
                    LIMITS.manufacturerAddress
                  }
                />

                <ErrorMessage
                  path="compliance.manufacturerAddress"
                />

              </div>

              {/* IMPORTER */}

              <div className="wc-field">

                <label htmlFor="importer">
                  Importer
                </label>

                <input
                  id="importer"
                  type="text"
                  maxLength={
                    LIMITS.importer
                  }
                  className={fieldClass(
                    "compliance.importer"
                  )}
                  value={
                    importer
                  }
                  onChange={(e) =>
                    updateCompliance(
                      "importer",
                      e.target.value
                    )
                  }
                  placeholder="Importer name if applicable"
                />

                <CharacterCounter
                  value={
                    importer
                  }
                  limit={
                    LIMITS.importer
                  }
                />

                <ErrorMessage
                  path="compliance.importer"
                />

              </div>

              {/* IMPORTER ADDRESS */}

              <div className="wc-field">

                <label htmlFor="importerAddress">
                  Importer Address
                </label>

                <input
                  id="importerAddress"
                  type="text"
                  maxLength={
                    LIMITS.importerAddress
                  }
                  className={fieldClass(
                    "compliance.importerAddress"
                  )}
                  value={
                    importerAddress
                  }
                  onChange={(e) =>
                    updateCompliance(
                      "importerAddress",
                      e.target.value
                    )
                  }
                  placeholder="Importer address"
                />

                <CharacterCounter
                  value={
                    importerAddress
                  }
                  limit={
                    LIMITS.importerAddress
                  }
                />

                <ErrorMessage
                  path="compliance.importerAddress"
                />

              </div>

            </div>

            {/* INFORMATION */}

            <div className="wc-info-box">

              <div className="wc-info-icon">
                <i className="bi bi-info-circle" />
              </div>

              <div>
                <strong>
                  Product-specific compliance
                </strong>

                <p>
                  Depending on the product type,
                  additional regulatory information
                  may be required. For example, food
                  products may require FSSAI information,
                  jewellery may require hallmark details,
                  and electronics may require BIS/CE
                  certification.
                </p>
              </div>

            </div>

          </div>

          {/* =================================================
              BOTTOM SAVE
          ================================================== */}

          <div className="wc-bottom-actions">

            <button
              type="button"
              className="wc-save-button wc-save-bottom"
              onClick={handleSave}
            >
              <i className="bi bi-check2-circle" />
              Save Warranty &amp; Compliance
            </button>

          </div>
        </>
      ) : (
        /* =====================================================
           SAVED VIEW
        ====================================================== */

        <div className="wc-saved-container">

          {/* WARRANTY SUMMARY */}

          <div className="warranty-compliance-card wc-saved-card">

            <div className="warranty-card-heading">

              <div className="warranty-card-heading-icon">
                <i className="bi bi-shield-check" />
              </div>

              <div>
                <h3>
                  Warranty Information
                </h3>

                <p>
                  Saved warranty configuration.
                </p>
              </div>

            </div>

            <div className="wc-saved-grid">

              <div className="wc-saved-item">
                <span>Warranty Available</span>
                <strong>
                  {savedSummary.warranty}
                </strong>
              </div>

              <div className="wc-saved-item">
                <span>Warranty Duration</span>
                <strong>
                  {savedSummary.warrantyDuration}
                </strong>
              </div>

              <div className="wc-saved-item">
                <span>Warranty Type</span>
                <strong>
                  {savedSummary.warrantyType}
                </strong>
              </div>

              <div className="wc-saved-item">
                <span>Warranty Provider</span>
                <strong>
                  {savedSummary.provider}
                </strong>
              </div>

              <div className="wc-saved-item wc-saved-full">
                <span>Warranty Description</span>
                <strong>
                  {warrantyDescription ||
                    "Not specified"}
                </strong>
              </div>

            </div>

          </div>

          {/* COMPLIANCE SUMMARY */}

          <div className="warranty-compliance-card wc-saved-card">

            <div className="warranty-card-heading">

              <div className="warranty-card-heading-icon">
                <i className="bi bi-file-earmark-check" />
              </div>

              <div>
                <h3>
                  Compliance &amp; Certification
                </h3>

                <p>
                  Saved compliance information.
                </p>
              </div>

            </div>

            <div className="wc-saved-grid">

              <div className="wc-saved-item">
                <span>Country of Origin</span>
                <strong>
                  {savedSummary.origin}
                </strong>
              </div>

              <div className="wc-saved-item">
                <span>Manufacturer</span>
                <strong>
                  {savedSummary.manufacturer}
                </strong>
              </div>

              <div className="wc-saved-item">
                <span>Importer</span>
                <strong>
                  {savedSummary.importer}
                </strong>
              </div>

              <div className="wc-saved-item wc-saved-full">
                <span>
                  Certifications / Licenses
                </span>
                <strong>
                  {savedSummary.certifications}
                </strong>
              </div>

              <div className="wc-saved-item wc-saved-full">
                <span>
                  Manufacturer Address
                </span>
                <strong>
                  {manufacturerAddress ||
                    "Not specified"}
                </strong>
              </div>

              <div className="wc-saved-item wc-saved-full">
                <span>
                  Importer Address
                </span>
                <strong>
                  {importerAddress ||
                    "Not specified"}
                </strong>
              </div>

            </div>

          </div>

          {/* EDIT BUTTON */}

          <div className="wc-bottom-actions">

            <button
              type="button"
              className="wc-edit-button wc-edit-large"
              onClick={handleEdit}
            >
              <i className="bi bi-pencil-square" />
              Edit Warranty &amp; Compliance
            </button>

          </div>

        </div>
      )}

      {/* =====================================================
          FINAL SUMMARY
      ====================================================== */}

      <div className="wc-compliance-summary">

        <div className="wc-summary-item">

          <i
            className={
              warrantyAvailable
                ? "bi bi-check-circle-fill"
                : "bi bi-dash-circle"
            }
          />

          <div>
            <span>Warranty</span>

            <strong>
              {warrantyAvailable
                ? "Available"
                : "Not Available"}
            </strong>
          </div>

        </div>

        <div className="wc-summary-divider" />

        <div className="wc-summary-item">

          <i className="bi bi-globe2" />

          <div>
            <span>Origin</span>

            <strong>
              {countryOfOrigin ||
                "Not specified"}
            </strong>
          </div>

        </div>

        <div className="wc-summary-divider" />

        <div className="wc-summary-item">

          <i className="bi bi-building" />

          <div>
            <span>Manufacturer</span>

            <strong>
              {manufacturer ||
                "Not specified"}
            </strong>
          </div>

        </div>

      </div>

    </section>
  );
};

export default WarrantyCompliance;