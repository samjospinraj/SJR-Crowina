import React, { useMemo, useState } from "react";
import "../../../../../styles/seller/ShippingDelivery.css";

const ShippingDelivery = ({
  data = {},
  errors = {},
  onChange,
  onValidate,
}) => {
  /* =========================================================
     EDIT MODE
  ========================================================= */

  const [isEditing, setIsEditing] = useState(true);
  const [localErrors, setLocalErrors] = useState({});

  /* =========================================================
     SAFE DATA
  ========================================================= */

  const shippingData = {
    freeShipping: Boolean(data?.freeShipping),

    shippingAvailable:
      data?.shippingAvailable !== false,

    codAvailable: Boolean(data?.codAvailable),

    deliveryInformation:
      data?.deliveryInformation ?? "",

    earliestDelivery:
      data?.earliestDelivery ?? "",

    maximumDelivery:
      data?.maximumDelivery ?? "",

    shippingFrom:
      data?.shippingFrom ?? "",

    shippingMethod:
      data?.shippingMethod ?? "Standard",

    shippingCharge:
      data?.shippingCharge ?? "",

    estimatedShippingTime:
      data?.estimatedShippingTime ?? "",
  };

  /* =========================================================
     LIMITS
  ========================================================= */

  const LIMITS = {
    deliveryInformation: {
      minLength: 10,
      maxLength: 500,
    },

    shippingFrom: {
      minLength: 2,
      maxLength: 100,
    },

    shippingCharge: {
      min: 0,
      max: 100000,
    },

    estimatedShippingTime: {
      minLength: 2,
      maxLength: 100,
    },
  };

  /* =========================================================
     REQUIRED FIELDS
  ========================================================= */

  const requiredFields = useMemo(
    () => [
      "deliveryInformation",
      "earliestDelivery",
      "maximumDelivery",
      "shippingFrom",
      "shippingMethod",
      "estimatedShippingTime",
    ],
    []
  );

  /* =========================================================
     FIELD LABELS
  ========================================================= */

  const fieldLabels = {
    deliveryInformation:
      "Delivery Information",

    earliestDelivery:
      "Earliest Delivery",

    maximumDelivery:
      "Maximum Delivery",

    shippingFrom:
      "Shipping From",

    shippingMethod:
      "Shipping Method",

    shippingCharge:
      "Shipping Charge",

    estimatedShippingTime:
      "Estimated Shipping Time",
  };

  /* =========================================================
     SHIPPING METHODS
  ========================================================= */

  const shippingMethods = [
    "Standard",
    "Express",
    "Same Day",
    "Next Day",
    "Scheduled",
    "Pickup",
    "Other",
  ];

  /* =========================================================
     UPDATE FIELD
  ========================================================= */

  const updateField = (field, value) => {
    if (typeof onChange === "function") {
      onChange("shipping", field, value);
    }

    setLocalErrors((previous) => {
      const next = {
        ...previous,
      };

      delete next[field];

      /* -----------------------------------------------------
         Clear date relationship errors
      ----------------------------------------------------- */

      if (
        field === "earliestDelivery" ||
        field === "maximumDelivery"
      ) {
        delete next.earliestDelivery;
        delete next.maximumDelivery;
      }

      return next;
    });
  };

  /* =========================================================
     EXTERNAL ERROR
  ========================================================= */

  const getExternalError = (field) => {
    return (
      errors?.[`shipping.${field}`] ||
      errors?.[field] ||
      ""
    );
  };

  /* =========================================================
     FIELD ERROR
  ========================================================= */

  const getError = (field) => {
    return (
      localErrors[field] ||
      getExternalError(field) ||
      ""
    );
  };

  /* =========================================================
     VALIDATION
  ========================================================= */

  const validateShipping = () => {
    const validationErrors = {};

    /* =======================================================
       REQUIRED FIELDS
    ======================================================= */

    requiredFields.forEach((field) => {
      const value = shippingData[field];

      if (
        value === undefined ||
        value === null ||
        String(value).trim() === ""
      ) {
        validationErrors[field] =
          `${fieldLabels[field]} is required.`;
      }
    });

    /* =======================================================
       DELIVERY INFORMATION
    ======================================================= */

    const deliveryInformation =
      String(
        shippingData.deliveryInformation ?? ""
      ).trim();

    if (deliveryInformation) {
      if (
        deliveryInformation.length <
        LIMITS.deliveryInformation.minLength
      ) {
        validationErrors.deliveryInformation =
          `Delivery Information must contain at least ${LIMITS.deliveryInformation.minLength} characters.`;
      }

      if (
        deliveryInformation.length >
        LIMITS.deliveryInformation.maxLength
      ) {
        validationErrors.deliveryInformation =
          `Delivery Information cannot exceed ${LIMITS.deliveryInformation.maxLength} characters.`;
      }
    }

    /* =======================================================
       SHIPPING FROM
    ======================================================= */

    const shippingFrom =
      String(
        shippingData.shippingFrom ?? ""
      ).trim();

    if (shippingFrom) {
      if (
        shippingFrom.length <
        LIMITS.shippingFrom.minLength
      ) {
        validationErrors.shippingFrom =
          `Shipping From must contain at least ${LIMITS.shippingFrom.minLength} characters.`;
      }

      if (
        shippingFrom.length >
        LIMITS.shippingFrom.maxLength
      ) {
        validationErrors.shippingFrom =
          `Shipping From cannot exceed ${LIMITS.shippingFrom.maxLength} characters.`;
      }
    }

    /* =======================================================
       SHIPPING METHOD
    ======================================================= */

    if (
      shippingData.shippingMethod &&
      !shippingMethods.includes(
        shippingData.shippingMethod
      )
    ) {
      validationErrors.shippingMethod =
        "Please select a valid Shipping Method.";
    }

    /* =======================================================
       SHIPPING CHARGE
    ======================================================= */

    if (!shippingData.freeShipping) {
      if (
        shippingData.shippingCharge === "" ||
        shippingData.shippingCharge === null ||
        shippingData.shippingCharge === undefined
      ) {
        validationErrors.shippingCharge =
          "Shipping Charge is required when Free Shipping is disabled.";
      } else {
        const charge = Number(
          shippingData.shippingCharge
        );

        if (Number.isNaN(charge)) {
          validationErrors.shippingCharge =
            "Shipping Charge must be a valid number.";
        } else if (charge < 0) {
          validationErrors.shippingCharge =
            "Shipping Charge cannot be negative.";
        } else if (
          charge > LIMITS.shippingCharge.max
        ) {
          validationErrors.shippingCharge =
            "Shipping Charge cannot exceed ₹100,000.";
        }
      }
    }

    /* =======================================================
       ESTIMATED SHIPPING TIME
    ======================================================= */

    const estimatedShippingTime =
      String(
        shippingData.estimatedShippingTime ?? ""
      ).trim();

    if (estimatedShippingTime) {
      if (
        estimatedShippingTime.length <
        LIMITS.estimatedShippingTime.minLength
      ) {
        validationErrors.estimatedShippingTime =
          `Estimated Shipping Time must contain at least ${LIMITS.estimatedShippingTime.minLength} characters.`;
      }

      if (
        estimatedShippingTime.length >
        LIMITS.estimatedShippingTime.maxLength
      ) {
        validationErrors.estimatedShippingTime =
          `Estimated Shipping Time cannot exceed ${LIMITS.estimatedShippingTime.maxLength} characters.`;
      }
    }

    /* =======================================================
       DATE VALIDATION
    ======================================================= */

    const earliest =
      shippingData.earliestDelivery;

    const maximum =
      shippingData.maximumDelivery;

    if (earliest && maximum) {
      const earliestDate = new Date(earliest);
      const maximumDate = new Date(maximum);

      if (
        !Number.isNaN(earliestDate.getTime()) &&
        !Number.isNaN(maximumDate.getTime())
      ) {
        if (earliestDate > maximumDate) {
          validationErrors.earliestDelivery =
            "Earliest Delivery cannot be later than Maximum Delivery.";

          validationErrors.maximumDelivery =
            "Maximum Delivery must be on or after Earliest Delivery.";
        }
      }
    }

    return validationErrors;
  };

  /* =========================================================
     SAVE
  ========================================================= */

  const handleSave = () => {
    const validationErrors =
      validateShipping();

    setLocalErrors(validationErrors);

    if (typeof onValidate === "function") {
      onValidate(validationErrors);
    }

    /* -------------------------------------------------------
       DO NOT HIDE IF INVALID
    ------------------------------------------------------- */

    if (
      Object.keys(validationErrors).length > 0
    ) {
      return;
    }

    /* -------------------------------------------------------
       SUCCESS
    ------------------------------------------------------- */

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
     REQUIRED MARK
  ========================================================= */

  const RequiredMark = () => (
    <span
      className="shipping-required-mark"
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
    const error = getError(field);

    if (!error) {
      return null;
    }

    return (
      <small className="shipping-field-error">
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

    const length = String(
      value ?? ""
    ).length;

    return (
      <span
        className={`shipping-character-count ${
          length > limit.maxLength
            ? "shipping-character-limit-error"
            : ""
        }`}
      >
        {length}/{limit.maxLength}
      </span>
    );
  };

  /* =========================================================
     INPUT CLASS
  ========================================================= */

  const inputClass = (field) =>
    `shipping-input ${
      getError(field)
        ? "shipping-input-error"
        : ""
    }`;

  /* =========================================================
     RENDER
  ========================================================= */

  return (
    <section className="product-form-section shipping-delivery-section">

      {/* =====================================================
          HEADER
      ====================================================== */}

      <div className="shipping-section-heading">

        <div className="shipping-heading-left">

          <div className="shipping-section-icon">
            <i className="bi bi-truck" />
          </div>

          <div className="shipping-heading-content">

            <div className="shipping-title-top">

              <span className="shipping-section-number">
                08
              </span>

              <span className="shipping-badge">
                <i className="bi bi-truck" />
                Delivery
              </span>

            </div>

            <h2>
              Shipping &amp; Delivery
            </h2>

            <p>
              Configure shipping availability,
              delivery information, charges and
              payment options.
            </p>

          </div>

        </div>

        {/* ===================================================
            TOP ACTION
        ==================================================== */}

        <div className="shipping-header-actions">

          {isEditing ? (
            <button
              type="button"
              className="shipping-save-btn"
              onClick={handleSave}
            >
              <i className="bi bi-check-lg" />
              Save
            </button>
          ) : (
            <button
              type="button"
              className="shipping-edit-btn"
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
        <div className="shipping-validation-box">

          <div className="shipping-validation-icon">
            <i className="bi bi-shield-check" />
          </div>

          <div className="shipping-validation-content">

            <strong>
              Automatic Validation
            </strong>

            <p>
              Required fields are checked
              automatically when you click Save.
              Invalid values remain visible until
              corrected.
            </p>

            <div className="shipping-validation-rules">

              <span>
                <i className="bi bi-check-circle-fill" />
                Required fields
              </span>

              <span>
                <i className="bi bi-check-circle-fill" />
                Character limits
              </span>

              <span>
                <i className="bi bi-check-circle-fill" />
                Delivery date validation
              </span>

              <span>
                <i className="bi bi-check-circle-fill" />
                Shipping charge validation
              </span>

            </div>

          </div>

        </div>
      )}

      {/* =====================================================
          EDIT MODE
      ====================================================== */}

      {isEditing && (
        <div className="shipping-delivery-card">

          {/* =================================================
              SHIPPING TOGGLES
          ================================================== */}

          <div className="shipping-toggle-grid">

            {/* FREE SHIPPING */}

            <div className="shipping-toggle-item">

              <div className="shipping-toggle-info">

                <div className="shipping-toggle-icon">
                  <i className="bi bi-gift" />
                </div>

                <div>
                  <strong>
                    Free Shipping
                  </strong>

                  <span>
                    Offer free delivery to
                    customers.
                  </span>
                </div>

              </div>

              <button
                type="button"
                className={`shipping-toggle ${
                  shippingData.freeShipping
                    ? "active"
                    : ""
                }`}
                onClick={() =>
                  updateField(
                    "freeShipping",
                    !shippingData.freeShipping
                  )
                }
                aria-pressed={
                  shippingData.freeShipping
                }
              >

                <span className="shipping-toggle-track">
                  <span className="shipping-toggle-thumb" />
                </span>

                <span className="shipping-toggle-label">
                  {shippingData.freeShipping
                    ? "ON"
                    : "OFF"}
                </span>

              </button>

            </div>

            {/* SHIPPING AVAILABLE */}

            <div className="shipping-toggle-item">

              <div className="shipping-toggle-info">

                <div className="shipping-toggle-icon">
                  <i className="bi bi-truck" />
                </div>

                <div>
                  <strong>
                    Shipping Available
                  </strong>

                  <span>
                    Allow this product to
                    be shipped.
                  </span>
                </div>

              </div>

              <button
                type="button"
                className={`shipping-toggle ${
                  shippingData.shippingAvailable
                    ? "active"
                    : ""
                }`}
                onClick={() =>
                  updateField(
                    "shippingAvailable",
                    !shippingData.shippingAvailable
                  )
                }
                aria-pressed={
                  shippingData.shippingAvailable
                }
              >

                <span className="shipping-toggle-track">
                  <span className="shipping-toggle-thumb" />
                </span>

                <span className="shipping-toggle-label">
                  {shippingData.shippingAvailable
                    ? "ON"
                    : "OFF"}
                </span>

              </button>

            </div>

            {/* COD */}

            <div className="shipping-toggle-item">

              <div className="shipping-toggle-info">

                <div className="shipping-toggle-icon">
                  <i className="bi bi-cash-coin" />
                </div>

                <div>
                  <strong>
                    Cash on Delivery
                  </strong>

                  <span>
                    Allow customers to
                    select COD.
                  </span>
                </div>

              </div>

              <button
                type="button"
                className={`shipping-toggle ${
                  shippingData.codAvailable
                    ? "active"
                    : ""
                }`}
                onClick={() =>
                  updateField(
                    "codAvailable",
                    !shippingData.codAvailable
                  )
                }
                aria-pressed={
                  shippingData.codAvailable
                }
              >

                <span className="shipping-toggle-track">
                  <span className="shipping-toggle-thumb" />
                </span>

                <span className="shipping-toggle-label">
                  {shippingData.codAvailable
                    ? "ON"
                    : "OFF"}
                </span>

              </button>

            </div>

          </div>

          {/* =================================================
              DELIVERY INFORMATION
          ================================================== */}

          <div className="shipping-field shipping-full-width">

            <label htmlFor="delivery-information">
              Delivery Information
              <RequiredMark />
            </label>

            <div className="shipping-textarea-wrapper">

              <textarea
                id="delivery-information"
                data-field="shipping.deliveryInformation"
                className={`shipping-textarea ${
                  getError(
                    "deliveryInformation"
                  )
                    ? "shipping-input-error"
                    : ""
                }`}
                value={
                  shippingData.deliveryInformation
                }
                onChange={(event) =>
                  updateField(
                    "deliveryInformation",
                    event.target.value
                  )
                }
                placeholder="Example: Delivered safely to your doorstep with tracking."
                rows={4}
                maxLength={500}
                aria-invalid={
                  !!getError(
                    "deliveryInformation"
                  )
                }
              />

              <CharacterCounter
                field="deliveryInformation"
                value={
                  shippingData.deliveryInformation
                }
              />

            </div>

            <div className="shipping-field-meta">
              10–500 characters
            </div>

            <FieldError
              field="deliveryInformation"
            />

          </div>

          {/* =================================================
              DELIVERY FIELDS
          ================================================== */}

          <div className="shipping-fields-grid">

            {/* EARLIEST DELIVERY */}

            <div className="shipping-field">

              <label htmlFor="earliest-delivery">
                Earliest Delivery
                <RequiredMark />
              </label>

              <div className="shipping-input-icon-wrapper">

                <i className="bi bi-calendar3" />

                <input
                  id="earliest-delivery"
                  data-field="shipping.earliestDelivery"
                  type="date"
                  className={inputClass(
                    "earliestDelivery"
                  )}
                  value={
                    shippingData.earliestDelivery
                  }
                  onChange={(event) =>
                    updateField(
                      "earliestDelivery",
                      event.target.value
                    )
                  }
                  aria-invalid={
                    !!getError(
                      "earliestDelivery"
                    )
                  }
                />

              </div>

              <div className="shipping-field-meta">
                Select the earliest delivery date.
              </div>

              <FieldError
                field="earliestDelivery"
              />

            </div>

            {/* MAXIMUM DELIVERY */}

            <div className="shipping-field">

              <label htmlFor="maximum-delivery">
                Maximum Delivery
                <RequiredMark />
              </label>

              <div className="shipping-input-icon-wrapper">

                <i className="bi bi-calendar-check" />

                <input
                  id="maximum-delivery"
                  data-field="shipping.maximumDelivery"
                  type="date"
                  className={inputClass(
                    "maximumDelivery"
                  )}
                  value={
                    shippingData.maximumDelivery
                  }
                  onChange={(event) =>
                    updateField(
                      "maximumDelivery",
                      event.target.value
                    )
                  }
                  aria-invalid={
                    !!getError(
                      "maximumDelivery"
                    )
                  }
                />

              </div>

              <div className="shipping-field-meta">
                Must be on or after earliest date.
              </div>

              <FieldError
                field="maximumDelivery"
              />

            </div>

            {/* SHIPPING FROM */}

            <div className="shipping-field">

              <label htmlFor="shipping-from">
                Shipping From
                <RequiredMark />
              </label>

              <div className="shipping-input-icon-wrapper">

                <i className="bi bi-geo-alt" />

                <input
                  id="shipping-from"
                  data-field="shipping.shippingFrom"
                  type="text"
                  maxLength={100}
                  className={inputClass(
                    "shippingFrom"
                  )}
                  value={
                    shippingData.shippingFrom
                  }
                  onChange={(event) =>
                    updateField(
                      "shippingFrom",
                      event.target.value
                    )
                  }
                  placeholder="Chennai, Tamil Nadu"
                  aria-invalid={
                    !!getError("shippingFrom")
                  }
                />

                <CharacterCounter
                  field="shippingFrom"
                  value={
                    shippingData.shippingFrom
                  }
                />

              </div>

              <div className="shipping-field-meta">
                2–100 characters
              </div>

              <FieldError
                field="shippingFrom"
              />

            </div>

            {/* SHIPPING METHOD */}

            <div className="shipping-field">

              <label htmlFor="shipping-method">
                Shipping Method
                <RequiredMark />
              </label>

              <div className="shipping-select-wrapper">

                <i className="bi bi-box-seam" />

                <select
                  id="shipping-method"
                  data-field="shipping.shippingMethod"
                  className={inputClass(
                    "shippingMethod"
                  )}
                  value={
                    shippingData.shippingMethod
                  }
                  onChange={(event) =>
                    updateField(
                      "shippingMethod",
                      event.target.value
                    )
                  }
                  aria-invalid={
                    !!getError(
                      "shippingMethod"
                    )
                  }
                >

                  <option value="">
                    Select Shipping Method
                  </option>

                  <option value="Standard">
                    Standard
                  </option>

                  <option value="Express">
                    Express
                  </option>

                  <option value="Same Day">
                    Same Day
                  </option>

                  <option value="Next Day">
                    Next Day
                  </option>

                  <option value="Scheduled">
                    Scheduled
                  </option>

                  <option value="Pickup">
                    Store Pickup
                  </option>

                  <option value="Other">
                    Other
                  </option>

                </select>

              </div>

              <FieldError
                field="shippingMethod"
              />

            </div>

            {/* SHIPPING CHARGE */}

            <div className="shipping-field">

              <label htmlFor="shipping-charge">
                Shipping Charge
                {!shippingData.freeShipping && (
                  <RequiredMark />
                )}
              </label>

              <div className="shipping-input-icon-wrapper">

                <span className="shipping-currency">
                  ₹
                </span>

                <input
                  id="shipping-charge"
                  data-field="shipping.shippingCharge"
                  type="number"
                  min="0"
                  max="100000"
                  step="0.01"
                  className={inputClass(
                    "shippingCharge"
                  )}
                  value={
                    shippingData.shippingCharge
                  }
                  onChange={(event) =>
                    updateField(
                      "shippingCharge",
                      event.target.value
                    )
                  }
                  placeholder="0.00"
                  disabled={
                    shippingData.freeShipping
                  }
                  aria-invalid={
                    !!getError(
                      "shippingCharge"
                    )
                  }
                />

              </div>

              <div className="shipping-field-meta">
                Maximum ₹100,000
              </div>

              {shippingData.freeShipping && (
                <small className="shipping-disabled-note">
                  <i className="bi bi-lock-fill" />
                  Shipping charge is disabled because
                  Free Shipping is enabled.
                </small>
              )}

              <FieldError
                field="shippingCharge"
              />

            </div>

            {/* ESTIMATED SHIPPING TIME */}

            <div className="shipping-field">

              <label htmlFor="estimated-shipping-time">
                Estimated Shipping Time
                <RequiredMark />
              </label>

              <div className="shipping-input-icon-wrapper">

                <i className="bi bi-stopwatch" />

                <input
                  id="estimated-shipping-time"
                  data-field="shipping.estimatedShippingTime"
                  type="text"
                  maxLength={100}
                  className={inputClass(
                    "estimatedShippingTime"
                  )}
                  value={
                    shippingData.estimatedShippingTime
                  }
                  onChange={(event) =>
                    updateField(
                      "estimatedShippingTime",
                      event.target.value
                    )
                  }
                  placeholder="2–5 business days"
                  aria-invalid={
                    !!getError(
                      "estimatedShippingTime"
                    )
                  }
                />

                <CharacterCounter
                  field="estimatedShippingTime"
                  value={
                    shippingData.estimatedShippingTime
                  }
                />

              </div>

              <div className="shipping-field-meta">
                2–100 characters
              </div>

              <FieldError
                field="estimatedShippingTime"
              />

            </div>

          </div>

          {/* =================================================
              REQUIRED NOTE
          ================================================== */}

          <div className="shipping-required-note">

            <div className="shipping-required-note-icon">
              <i className="bi bi-info-circle-fill" />
            </div>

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
              SHIPPING SUMMARY
          ================================================== */}

          <div className="shipping-summary">

            <div className="shipping-summary-icon">
              <i className="bi bi-info-circle" />
            </div>

            <div className="shipping-summary-content">

              <strong>
                Shipping configuration
              </strong>

              <p>
                Configure delivery options according
                to the product type. Perishable food
                and dairy products can use scheduled
                or same-day delivery, while general
                products can use standard or express
                delivery.
              </p>

            </div>

            <div className="shipping-summary-status">

              {shippingData.shippingAvailable ? (
                <>
                  <i className="bi bi-check-circle-fill" />
                  Shipping Enabled
                </>
              ) : (
                <>
                  <i className="bi bi-x-circle-fill" />
                  Shipping Disabled
                </>
              )}

            </div>

          </div>

          {/* =================================================
              BOTTOM SAVE
          ================================================== */}

          <div className="shipping-information-footer">

            <div className="shipping-footer-validation">

              <span className="shipping-validation-dot" />

              <span>
                Automatic validation enabled
              </span>

            </div>

            <button
              type="button"
              className="shipping-save-btn shipping-save-btn-bottom"
              onClick={handleSave}
            >
              <i className="bi bi-check-lg" />
              Save Shipping Information
            </button>

          </div>

        </div>
      )}

      {/* =====================================================
          SAVED VIEW
      ====================================================== */}

      {!isEditing && (
        <div className="shipping-saved-card">

          <div className="shipping-saved-header">

            <div className="shipping-saved-status">

              <div className="shipping-saved-icon">
                <i className="bi bi-check-lg" />
              </div>

              <div>

                <strong>
                  Shipping Information Saved
                </strong>

                <span>
                  Shipping and delivery details are
                  saved. Click Edit to view and modify
                  all fields.
                </span>

              </div>

            </div>

            <div className="shipping-saved-badge">
              <i className="bi bi-check-circle-fill" />
              Saved
            </div>

          </div>

          {/* =================================================
              SAVED SUMMARY
          ================================================== */}

          <div className="shipping-saved-grid">

            <div className="shipping-saved-field">

              <span>
                <i className="bi bi-truck" />
                Shipping
              </span>

              <strong>
                {shippingData.shippingAvailable
                  ? "Available"
                  : "Disabled"}
              </strong>

            </div>

            <div className="shipping-saved-field">

              <span>
                <i className="bi bi-gift" />
                Free Shipping
              </span>

              <strong>
                {shippingData.freeShipping
                  ? "Enabled"
                  : "Disabled"}
              </strong>

            </div>

            <div className="shipping-saved-field">

              <span>
                <i className="bi bi-cash-coin" />
                Cash on Delivery
              </span>

              <strong>
                {shippingData.codAvailable
                  ? "Available"
                  : "Disabled"}
              </strong>

            </div>

            <div className="shipping-saved-field">

              <span>
                <i className="bi bi-box-seam" />
                Shipping Method
              </span>

              <strong>
                {shippingData.shippingMethod ||
                  "—"}
              </strong>

            </div>

            <div className="shipping-saved-field">

              <span>
                <i className="bi bi-geo-alt" />
                Shipping From
              </span>

              <strong>
                {shippingData.shippingFrom ||
                  "—"}
              </strong>

            </div>

            <div className="shipping-saved-field">

              <span>
                <i className="bi bi-stopwatch" />
                Estimated Time
              </span>

              <strong>
                {shippingData.estimatedShippingTime ||
                  "—"}
              </strong>

            </div>

            <div className="shipping-saved-field">

              <span>
                <i className="bi bi-calendar3" />
                Earliest Delivery
              </span>

              <strong>
                {shippingData.earliestDelivery ||
                  "—"}
              </strong>

            </div>

            <div className="shipping-saved-field">

              <span>
                <i className="bi bi-calendar-check" />
                Maximum Delivery
              </span>

              <strong>
                {shippingData.maximumDelivery ||
                  "—"}
              </strong>

            </div>

            <div className="shipping-saved-field">

              <span>
                <i className="bi bi-currency-rupee" />
                Shipping Charge
              </span>

              <strong>
                {shippingData.freeShipping
                  ? "Free"
                  : shippingData.shippingCharge !==
                    ""
                  ? `₹${shippingData.shippingCharge}`
                  : "—"}
              </strong>

            </div>

          </div>

          {/* =================================================
              SAVED DELIVERY INFORMATION
          ================================================== */}

          <div className="shipping-saved-description">

            <div className="shipping-saved-description-icon">
              <i className="bi bi-info-circle" />
            </div>

            <div>

              <span>
                Delivery Information
              </span>

              <p>
                {shippingData.deliveryInformation ||
                  "—"}
              </p>

            </div>

          </div>

          {/* =================================================
              EDIT BUTTON
          ================================================== */}

          <div className="shipping-saved-footer">

            <div className="shipping-saved-footer-status">

              <i className="bi bi-shield-check" />

              <span>
                Validation completed successfully
              </span>

            </div>

            <button
              type="button"
              className="shipping-edit-btn"
              onClick={handleEdit}
            >
              <i className="bi bi-pencil-square" />
              Edit Shipping Information
            </button>

          </div>

        </div>
      )}

    </section>
  );
};

export default ShippingDelivery;