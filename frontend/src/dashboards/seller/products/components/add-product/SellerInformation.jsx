import React, { useMemo, useState } from "react";
import "../../../../../styles/seller/SellerInformation.css";

const SellerInformation = ({
  data = {},
  errors = {},
  onChange,
  onValidate,
}) => {
  const [isEditing, setIsEditing] = useState(true);
  const [localErrors, setLocalErrors] = useState({});

  /* =========================================================
     SAFE SELLER DATA
  ========================================================= */

  const sellerData = {
    verifiedSeller: Boolean(data?.verifiedSeller),
    rating: data?.rating ?? "",
    location: data?.location ?? "",
    responseRate: data?.responseRate ?? "",
    responseTime: data?.responseTime ?? "",
    experience: data?.experience ?? "",
    storeName: data?.storeName ?? "",
    contact: data?.contact ?? "",
  };

  /* =========================================================
     LIMITS
  ========================================================= */

  const LIMITS = {
    rating: {
      min: 0,
      max: 5,
      step: 0.1,
    },

    responseRate: {
      min: 0,
      max: 100,
      step: 1,
    },

    location: {
      minLength: 2,
      maxLength: 100,
    },

    responseTime: {
      minLength: 2,
      maxLength: 50,
    },

    experience: {
      minLength: 2,
      maxLength: 50,
    },

    storeName: {
      minLength: 2,
      maxLength: 100,
    },

    contact: {
      minLength: 3,
      maxLength: 150,
    },
  };

  /* =========================================================
     REQUIRED FIELDS
  ========================================================= */

  const requiredFields = useMemo(
    () => [
      "rating",
      "location",
      "responseRate",
      "responseTime",
      "experience",
      "storeName",
      "contact",
    ],
    []
  );

  /* =========================================================
     FIELD LABELS
  ========================================================= */

  const fieldLabels = {
    rating: "Seller Rating",
    location: "Seller Location",
    responseRate: "Response Rate",
    responseTime: "Response Time",
    experience: "Seller Experience",
    storeName: "Seller / Store Name",
    contact: "Contact / Support",
  };

  /* =========================================================
     CHANGE HANDLER
  ========================================================= */

  const handleChange = (field, value) => {
    if (typeof onChange === "function") {
      onChange(
        "sellerInformation",
        field,
        value
      );
    }

    setLocalErrors((previous) => {
      const next = { ...previous };

      delete next[field];

      return next;
    });
  };

  /* =========================================================
     EXTERNAL ERROR
  ========================================================= */

  const getExternalError = (field) => {
    return (
      errors?.[`sellerInformation.${field}`] ||
      errors?.[field] ||
      ""
    );
  };

  /* =========================================================
     FIELD ERROR
  ========================================================= */

  const getFieldError = (field) => {
    return (
      localErrors[field] ||
      getExternalError(field) ||
      ""
    );
  };

  /* =========================================================
     VALIDATION
  ========================================================= */

  const validateSellerInformation = () => {
    const validationErrors = {};

    /* -------------------------------------------------------
       REQUIRED
    ------------------------------------------------------- */

    requiredFields.forEach((field) => {
      const value = sellerData[field];

      if (
        value === undefined ||
        value === null ||
        String(value).trim() === ""
      ) {
        validationErrors[field] =
          `${fieldLabels[field]} is required.`;
      }
    });

    /* -------------------------------------------------------
       RATING
    ------------------------------------------------------- */

    if (
      sellerData.rating !== "" &&
      sellerData.rating !== null &&
      sellerData.rating !== undefined
    ) {
      const rating = Number(sellerData.rating);

      if (Number.isNaN(rating)) {
        validationErrors.rating =
          "Seller Rating must be a valid number.";
      } else if (
        rating < LIMITS.rating.min ||
        rating > LIMITS.rating.max
      ) {
        validationErrors.rating =
          "Seller Rating must be between 0 and 5.";
      }
    }

    /* -------------------------------------------------------
       RESPONSE RATE
    ------------------------------------------------------- */

    if (
      sellerData.responseRate !== "" &&
      sellerData.responseRate !== null &&
      sellerData.responseRate !== undefined
    ) {
      const responseRate = Number(
        sellerData.responseRate
      );

      if (Number.isNaN(responseRate)) {
        validationErrors.responseRate =
          "Response Rate must be a valid number.";
      } else if (
        responseRate < LIMITS.responseRate.min ||
        responseRate > LIMITS.responseRate.max
      ) {
        validationErrors.responseRate =
          "Response Rate must be between 0% and 100%.";
      }
    }

    /* -------------------------------------------------------
       TEXT FIELDS
    ------------------------------------------------------- */

    const textFields = [
      "location",
      "responseTime",
      "experience",
      "storeName",
      "contact",
    ];

    textFields.forEach((field) => {
      const value = String(
        sellerData[field] ?? ""
      ).trim();

      if (!value) {
        return;
      }

      const limit = LIMITS[field];

      if (
        limit?.minLength &&
        value.length < limit.minLength
      ) {
        validationErrors[field] =
          `${fieldLabels[field]} must contain at least ${limit.minLength} characters.`;
      }

      if (
        limit?.maxLength &&
        value.length > limit.maxLength
      ) {
        validationErrors[field] =
          `${fieldLabels[field]} cannot exceed ${limit.maxLength} characters.`;
      }
    });

    return validationErrors;
  };

  /* =========================================================
     SAVE
  ========================================================= */

  const handleSave = () => {
    const validationErrors =
      validateSellerInformation();

    setLocalErrors(validationErrors);

    if (typeof onValidate === "function") {
      onValidate(validationErrors);
    }

    /* Do not hide if validation fails */
    if (
      Object.keys(validationErrors).length > 0
    ) {
      return;
    }

    /* Successful save */
    setIsEditing(false);
  };

  /* =========================================================
     EDIT
  ========================================================= */

  const handleEdit = () => {
    setLocalErrors({});
    setIsEditing(true);
  };

  /* =========================================================
     INPUT CLASS
  ========================================================= */

  const inputClass = (field) =>
    `seller-information-input ${
      getFieldError(field)
        ? "seller-input-error"
        : ""
    }`;

  /* =========================================================
     REQUIRED MARK
  ========================================================= */

  const RequiredMark = () => (
    <span
      className="seller-required-mark"
      aria-label="Required"
      title="Required"
    >
      *
    </span>
  );

  /* =========================================================
     FIELD ERROR
  ========================================================= */

  const FieldError = ({ field }) => {
    const error = getFieldError(field);

    if (!error) {
      return null;
    }

    return (
      <small className="seller-field-error">
        <i className="bi bi-exclamation-circle-fill" />
        {error}
      </small>
    );
  };

  /* =========================================================
     CHARACTER COUNTER
  ========================================================= */

  const CharacterCounter = ({
    field,
    value,
  }) => {
    const limit = LIMITS[field];

    if (!limit?.maxLength) {
      return null;
    }

    const length = String(value ?? "").length;

    return (
      <span
        className={`seller-character-count ${
          length > limit.maxLength
            ? "seller-character-limit-error"
            : ""
        }`}
      >
        {length}/{limit.maxLength}
      </span>
    );
  };

  return (
    <section className="product-form-section seller-information-section">

      {/* =====================================================
          HEADER
      ====================================================== */}

      <div className="seller-information-header">

        <div className="product-section-heading">

          <div className="product-section-heading-icon">
            <i className="bi bi-shop" />
          </div>

          <div className="seller-heading-content">

            <div className="product-section-title-row">

              <h2>
                Seller Information
              </h2>

              <span className="seller-section-badge">
                <i className="bi bi-shop" />
                Seller
              </span>

            </div>

            <p>
              Add seller and store information
              displayed with the product.
            </p>

          </div>

        </div>

        {/* ===================================================
            TOP ACTION
        ==================================================== */}

        <div className="seller-information-actions">

          {isEditing ? (
            <button
              type="button"
              className="seller-save-btn"
              onClick={handleSave}
            >
              <i className="bi bi-check-lg" />
              Save
            </button>
          ) : (
            <button
              type="button"
              className="seller-edit-btn"
              onClick={handleEdit}
            >
              <i className="bi bi-pencil-square" />
              Edit
            </button>
          )}

        </div>

      </div>

      {/* =====================================================
          AUTOMATIC VALIDATION
      ====================================================== */}

      {isEditing && (
        <div className="seller-validation-box">

          <div className="seller-validation-icon">
            <i className="bi bi-shield-check" />
          </div>

          <div className="seller-validation-content">

            <strong>
              Automatic Validation
            </strong>

            <p>
              Required fields are checked
              automatically when you click Save.
              Invalid values remain visible until
              corrected.
            </p>

            <div className="seller-validation-rules">

              <span>
                <i className="bi bi-check-circle-fill" />
                Required fields
              </span>

              <span>
                <i className="bi bi-check-circle-fill" />
                Rating: 0–5
              </span>

              <span>
                <i className="bi bi-check-circle-fill" />
                Response Rate: 0–100%
              </span>

              <span>
                <i className="bi bi-check-circle-fill" />
                Character limits
              </span>

            </div>

          </div>

        </div>
      )}

      {/* =====================================================
          EDIT MODE
          ALL ORIGINAL FIELDS ARE SHOWN
      ====================================================== */}

      {isEditing && (
        <div className="seller-information-card">

          {/* =================================================
              VERIFIED SELLER
          ================================================= */}

          <div className="seller-information-field seller-toggle-field">

            <div className="seller-field-content">

              <label>
                <i className="bi bi-patch-check-fill" />
                Verified Seller
              </label>

              <span className="seller-field-help">
                Shows a verified seller badge to
                customers.
              </span>

            </div>

            <button
              type="button"
              className={`seller-toggle ${
                sellerData.verifiedSeller
                  ? "active"
                  : ""
              }`}
              onClick={() =>
                handleChange(
                  "verifiedSeller",
                  !sellerData.verifiedSeller
                )
              }
              aria-pressed={
                sellerData.verifiedSeller
              }
            >

              <span className="seller-toggle-track">
                <span className="seller-toggle-thumb" />
              </span>

              <span className="seller-toggle-label">
                {sellerData.verifiedSeller
                  ? "ON"
                  : "OFF"}
              </span>

            </button>

          </div>

          {/* =================================================
              FIELD GRID
          ================================================= */}

          <div className="seller-information-grid">

            {/* SELLER RATING */}

            <div className="seller-information-field">

              <label htmlFor="seller-rating">
                Seller Rating
                <RequiredMark />
              </label>

              <div className="seller-rating-input-wrapper">

                <i className="bi bi-star-fill" />

                <input
                  id="seller-rating"
                  data-field="sellerInformation.rating"
                  type="number"
                  min="0"
                  max="5"
                  step="0.1"
                  className={inputClass("rating")}
                  value={sellerData.rating}
                  onChange={(event) =>
                    handleChange(
                      "rating",
                      event.target.value
                    )
                  }
                  placeholder="4.8"
                  aria-invalid={
                    !!getFieldError("rating")
                  }
                />

                <span>/ 5</span>

              </div>

              <div className="seller-field-meta">
                <span>
                  Allowed: 0–5
                </span>
              </div>

              <FieldError field="rating" />

            </div>

            {/* SELLER LOCATION */}

            <div className="seller-information-field">

              <label htmlFor="seller-location">
                Seller Location
                <RequiredMark />
              </label>

              <div className="seller-input-icon-wrapper">

                <i className="bi bi-geo-alt" />

                <input
                  id="seller-location"
                  data-field="sellerInformation.location"
                  type="text"
                  minLength={2}
                  maxLength={100}
                  className={inputClass("location")}
                  value={sellerData.location}
                  onChange={(event) =>
                    handleChange(
                      "location",
                      event.target.value
                    )
                  }
                  placeholder="Chennai, Tamil Nadu"
                  aria-invalid={
                    !!getFieldError("location")
                  }
                />

                <CharacterCounter
                  field="location"
                  value={sellerData.location}
                />

              </div>

              <div className="seller-field-meta">
                <span>
                  2–100 characters
                </span>
              </div>

              <FieldError field="location" />

            </div>

            {/* RESPONSE RATE */}

            <div className="seller-information-field">

              <label htmlFor="seller-response-rate">
                Response Rate
                <RequiredMark />
              </label>

              <div className="seller-input-icon-wrapper">

                <i className="bi bi-reply" />

                <input
                  id="seller-response-rate"
                  data-field="sellerInformation.responseRate"
                  type="number"
                  min="0"
                  max="100"
                  step="1"
                  className={inputClass(
                    "responseRate"
                  )}
                  value={
                    sellerData.responseRate
                  }
                  onChange={(event) =>
                    handleChange(
                      "responseRate",
                      event.target.value
                    )
                  }
                  placeholder="98"
                  aria-invalid={
                    !!getFieldError(
                      "responseRate"
                    )
                  }
                />

                <span className="seller-input-suffix">
                  %
                </span>

              </div>

              <div className="seller-field-meta">
                <span>
                  Allowed: 0–100%
                </span>
              </div>

              <FieldError field="responseRate" />

            </div>

            {/* RESPONSE TIME */}

            <div className="seller-information-field">

              <label htmlFor="seller-response-time">
                Response Time
                <RequiredMark />
              </label>

              <div className="seller-input-icon-wrapper">

                <i className="bi bi-clock" />

                <input
                  id="seller-response-time"
                  data-field="sellerInformation.responseTime"
                  type="text"
                  minLength={2}
                  maxLength={50}
                  className={inputClass(
                    "responseTime"
                  )}
                  value={
                    sellerData.responseTime
                  }
                  onChange={(event) =>
                    handleChange(
                      "responseTime",
                      event.target.value
                    )
                  }
                  placeholder="Within 1 hour"
                  aria-invalid={
                    !!getFieldError(
                      "responseTime"
                    )
                  }
                />

                <CharacterCounter
                  field="responseTime"
                  value={
                    sellerData.responseTime
                  }
                />

              </div>

              <div className="seller-field-meta">
                <span>
                  2–50 characters
                </span>
              </div>

              <FieldError field="responseTime" />

            </div>

            {/* EXPERIENCE */}

            <div className="seller-information-field">

              <label htmlFor="seller-experience">
                Seller Experience
                <RequiredMark />
              </label>

              <div className="seller-input-icon-wrapper">

                <i className="bi bi-award" />

                <input
                  id="seller-experience"
                  data-field="sellerInformation.experience"
                  type="text"
                  minLength={2}
                  maxLength={50}
                  className={inputClass(
                    "experience"
                  )}
                  value={
                    sellerData.experience
                  }
                  onChange={(event) =>
                    handleChange(
                      "experience",
                      event.target.value
                    )
                  }
                  placeholder="5+ years"
                  aria-invalid={
                    !!getFieldError(
                      "experience"
                    )
                  }
                />

                <CharacterCounter
                  field="experience"
                  value={
                    sellerData.experience
                  }
                />

              </div>

              <div className="seller-field-meta">
                <span>
                  2–50 characters
                </span>
              </div>

              <FieldError field="experience" />

            </div>

            {/* STORE NAME */}

            <div className="seller-information-field">

              <label htmlFor="seller-store-name">
                Seller / Store Name
                <RequiredMark />
              </label>

              <div className="seller-input-icon-wrapper">

                <i className="bi bi-shop-window" />

                <input
                  id="seller-store-name"
                  data-field="sellerInformation.storeName"
                  type="text"
                  minLength={2}
                  maxLength={100}
                  className={inputClass(
                    "storeName"
                  )}
                  value={
                    sellerData.storeName
                  }
                  onChange={(event) =>
                    handleChange(
                      "storeName",
                      event.target.value
                    )
                  }
                  placeholder="Fresh Dairy Store"
                  aria-invalid={
                    !!getFieldError(
                      "storeName"
                    )
                  }
                />

                <CharacterCounter
                  field="storeName"
                  value={
                    sellerData.storeName
                  }
                />

              </div>

              <div className="seller-field-meta">
                <span>
                  2–100 characters
                </span>
              </div>

              <FieldError field="storeName" />

            </div>

            {/* CONTACT */}

            <div className="seller-information-field seller-full-width">

              <label htmlFor="seller-contact">
                Contact / Support
                <RequiredMark />
              </label>

              <div className="seller-input-icon-wrapper">

                <i className="bi bi-headset" />

                <input
                  id="seller-contact"
                  data-field="sellerInformation.contact"
                  type="text"
                  minLength={3}
                  maxLength={150}
                  className={inputClass(
                    "contact"
                  )}
                  value={
                    sellerData.contact
                  }
                  onChange={(event) =>
                    handleChange(
                      "contact",
                      event.target.value
                    )
                  }
                  placeholder="Customer support contact information"
                  aria-invalid={
                    !!getFieldError(
                      "contact"
                    )
                  }
                />

                <CharacterCounter
                  field="contact"
                  value={
                    sellerData.contact
                  }
                />

              </div>

              <div className="seller-field-meta">
                <span>
                  3–150 characters
                </span>
              </div>

              <FieldError field="contact" />

            </div>

          </div>

          {/* =================================================
              REQUIRED NOTE
          ================================================= */}

          <div className="seller-required-note">

            <i className="bi bi-info-circle-fill" />

            <div>

              <strong>
                Required Information
              </strong>

              <span>
                Fields marked with{" "}
                <b>*</b>{" "}
                must be completed before saving.
              </span>

            </div>

          </div>

          {/* =================================================
              FOOTER
          ================================================= */}

          <div className="seller-information-footer">

            <div className="seller-footer-validation">

              <span className="seller-validation-dot" />

              <span>
                Automatic validation enabled
              </span>

            </div>

            <button
              type="button"
              className="seller-save-btn seller-save-btn-bottom"
              onClick={handleSave}
            >
              <i className="bi bi-check-lg" />
              Save Seller Information
            </button>

          </div>

        </div>
      )}

      {/* =====================================================
          SAVED MODE

          ONLY:
          1. Seller Rating
          2. Response Rate

          All other fields are hidden.
      ====================================================== */}

      {!isEditing && (
        <div className="seller-information-saved">

          <div className="seller-saved-header">

            <div className="seller-saved-status">

              <div className="seller-saved-icon">
                <i className="bi bi-check-lg" />
              </div>

              <div>
                <strong>
                  Seller Information Saved
                </strong>

                <span>
                  Seller information is saved.
                  Click Edit to view or modify
                  the seller fields.
                </span>
              </div>

            </div>

            <div className="seller-saved-badge">
              <i className="bi bi-check-circle-fill" />
              Saved
            </div>

          </div>

          {/* ONLY THESE TWO FIELDS */}

          <div className="seller-saved-visible-fields">

            {/* SELLER RATING */}

            <div className="seller-saved-field">

              <div className="seller-saved-field-left">

                <div className="seller-saved-field-icon">
                  <i className="bi bi-star-fill" />
                </div>

                <div>
                  <span className="seller-saved-field-label">
                    Seller Rating
                  </span>

                  <small>
                    Customer rating
                  </small>
                </div>

              </div>

              <strong>
                {sellerData.rating !== ""
                  ? `${sellerData.rating} / 5`
                  : "—"}
              </strong>

            </div>

            {/* RESPONSE RATE */}

            <div className="seller-saved-field">

              <div className="seller-saved-field-left">

                <div className="seller-saved-field-icon">
                  <i className="bi bi-reply" />
                </div>

                <div>
                  <span className="seller-saved-field-label">
                    Response Rate
                  </span>

                  <small>
                    Seller response rate
                  </small>
                </div>

              </div>

              <strong>
                {sellerData.responseRate !== ""
                  ? `${sellerData.responseRate}%`
                  : "—"}
              </strong>

            </div>

          </div>

        </div>
      )}

      {/* =====================================================
          GENERAL SUMMARY

          This is NOT an editable field.
          It remains visible.
      ====================================================== */}

      <div className="seller-information-summary">

        <div className="seller-summary-icon">
          <i className="bi bi-info-circle" />
        </div>

        <div className="seller-summary-content">

          <strong>
            Seller information
          </strong>

          <p>
            This information can be displayed
            on the product page to help customers
            identify and evaluate the seller.
          </p>

        </div>

        {sellerData.verifiedSeller && (
          <div className="seller-summary-verified">

            <i className="bi bi-patch-check-fill" />

            Verified Seller

          </div>
        )}

      </div>

    </section>
  );
};

export default SellerInformation;