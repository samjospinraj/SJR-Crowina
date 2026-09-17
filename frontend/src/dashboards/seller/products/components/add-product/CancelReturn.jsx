import React, { useEffect, useState } from "react";
import "../../../../../styles/seller/CancelReturn.css";

const LIMITS = {
  cancellationPolicy: 1000,
  cancellationWindow: 100,
  returnPolicy: 1500,
  returnConditions: 1000,
  restockingFee: 100000,
};

const CancelReturn = ({
  data = {},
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

  const cancellationAvailable =
    data.cancellationAvailable ?? true;

  const cancellationPolicy =
    data.cancellationPolicy ?? "";

  const cancellationWindow =
    data.cancellationWindow ?? "";

  const returnable =
    data.returnable ?? true;

  const returnUntil =
    data.returnUntil ?? "";

  const returnPolicy =
    data.returnPolicy ?? "";

  const returnConditions =
    data.returnConditions ?? "";

  const refundMethod =
    data.refundMethod ?? "Original Payment";

  const replacementAvailable =
    data.replacementAvailable ?? false;

  const exchangeAvailable =
    data.exchangeAvailable ?? false;

  const returnShippingPaidBy =
    data.returnShippingPaidBy ?? "Customer";

  const restockingFee =
    data.restockingFee ?? "";

  /* =========================================================
     FIELD CHANGE
  ========================================================= */

  const handleChange = (field, value) => {
    if (typeof onChange === "function") {
      onChange(
        "cancelReturn",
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
     ERROR HELPER
  ========================================================= */

  const getError = (field) => {
    return (
      localErrors[field] ||
      errors?.[`cancelReturn.${field}`] ||
      errors?.[field] ||
      ""
    );
  };

  /* =========================================================
     INPUT CLASS
  ========================================================= */

  const inputClass = (field) => {
    return `cancel-return-input ${
      getError(field)
        ? "cancel-return-input-error"
        : ""
    }`;
  };

  /* =========================================================
     TEXTAREA CLASS
  ========================================================= */

  const textareaClass = (field) => {
    return `cancel-return-textarea ${
      getError(field)
        ? "cancel-return-input-error"
        : ""
    }`;
  };

  /* =========================================================
     VALIDATION
  ========================================================= */

  const validateForm = () => {
    const validationErrors = {};

    /* -----------------------------------------
       CANCELLATION POLICY
    ----------------------------------------- */

    if (cancellationAvailable) {
      if (!cancellationPolicy.trim()) {
        validationErrors.cancellationPolicy =
          "Cancellation Policy is required.";
      } else if (
        cancellationPolicy.length >
        LIMITS.cancellationPolicy
      ) {
        validationErrors.cancellationPolicy =
          `Maximum ${LIMITS.cancellationPolicy} characters allowed.`;
      }

      if (!cancellationWindow.trim()) {
        validationErrors.cancellationWindow =
          "Cancellation Window is required.";
      } else if (
        cancellationWindow.length >
        LIMITS.cancellationWindow
      ) {
        validationErrors.cancellationWindow =
          `Maximum ${LIMITS.cancellationWindow} characters allowed.`;
      }
    }

    /* -----------------------------------------
       RETURN
    ----------------------------------------- */

    if (returnable) {
      if (!returnUntil) {
        validationErrors.returnUntil =
          "Return Until date is required.";
      } else {
        const selectedDate =
          new Date(returnUntil);

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        if (selectedDate < today) {
          validationErrors.returnUntil =
            "Return Until date cannot be in the past.";
        }
      }

      if (!refundMethod) {
        validationErrors.refundMethod =
          "Refund Method is required.";
      }

      if (!returnPolicy.trim()) {
        validationErrors.returnPolicy =
          "Return Policy is required.";
      } else if (
        returnPolicy.length >
        LIMITS.returnPolicy
      ) {
        validationErrors.returnPolicy =
          `Maximum ${LIMITS.returnPolicy} characters allowed.`;
      }

      if (!returnConditions.trim()) {
        validationErrors.returnConditions =
          "Return Conditions are required.";
      } else if (
        returnConditions.length >
        LIMITS.returnConditions
      ) {
        validationErrors.returnConditions =
          `Maximum ${LIMITS.returnConditions} characters allowed.`;
      }
    }

    /* -----------------------------------------
       RETURN SHIPPING
    ----------------------------------------- */

    if (returnable && !returnShippingPaidBy) {
      validationErrors.returnShippingPaidBy =
        "Return Shipping Paid By is required.";
    }

    /* -----------------------------------------
       RESTOCKING FEE
    ----------------------------------------- */

    if (restockingFee !== "") {
      const fee = Number(restockingFee);

      if (Number.isNaN(fee)) {
        validationErrors.restockingFee =
          "Please enter a valid amount.";
      } else if (fee < 0) {
        validationErrors.restockingFee =
          "Restocking Fee cannot be negative.";
      } else if (
        fee > LIMITS.restockingFee
      ) {
        validationErrors.restockingFee =
          `Maximum fee allowed is ₹${LIMITS.restockingFee.toLocaleString(
            "en-IN"
          )}.`;
      }
    }

    /* -----------------------------------------
       DATE COMPARISON
    ----------------------------------------- */

    if (
      returnUntil &&
      Number.isNaN(
        new Date(returnUntil).getTime()
      )
    ) {
      validationErrors.returnUntil =
        "Please enter a valid date.";
    }

    setLocalErrors(validationErrors);

    return (
      Object.keys(validationErrors).length === 0
    );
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
            ".cancel-return-input-error"
          );

        if (firstError) {
          firstError.scrollIntoView({
            behavior: "smooth",
            block: "center",
          });

          if (
            typeof firstError.focus ===
            "function"
          ) {
            firstError.focus();
          }
        }
      }, 100);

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
     CHARACTER LIMIT PROTECTION
  ========================================================= */

  const handleLimitedChange = (
    field,
    value,
    limit
  ) => {
    if (value.length > limit) {
      return;
    }

    handleChange(field, value);
  };

  /* =========================================================
     REQUIRED MARK
  ========================================================= */

  const Required = () => (
    <span className="cancel-return-required">
      *
    </span>
  );

  /* =========================================================
     ERROR COMPONENT
  ========================================================= */

  const FieldError = ({ field }) => {
    const error = getError(field);

    if (!error) return null;

    return (
      <div className="cancel-return-error">
        <i className="bi bi-exclamation-circle" />
        <span>{error}</span>
      </div>
    );
  };

  /* =========================================================
     TOGGLE
  ========================================================= */

  const Toggle = ({
    checked,
    onChange: toggleChange,
    label,
    description,
  }) => {
    return (
      <div className="cancel-return-toggle-wrapper">
        <div className="cancel-return-toggle-content">
          <div className="cancel-return-toggle-label">
            {label}
          </div>

          {description && (
            <div className="cancel-return-toggle-description">
              {description}
            </div>
          )}
        </div>

        <button
          type="button"
          disabled={!isEditing}
          className={`cancel-return-toggle ${
            checked
              ? "cancel-return-toggle-active"
              : ""
          } ${
            !isEditing
              ? "cancel-return-toggle-disabled"
              : ""
          }`}
          onClick={() =>
            toggleChange(!checked)
          }
          aria-pressed={checked}
        >
          <span className="cancel-return-toggle-track">
            <span className="cancel-return-toggle-thumb" />
          </span>

          <span className="cancel-return-toggle-state">
            {checked ? "ON" : "OFF"}
          </span>
        </button>
      </div>
    );
  };

  /* =========================================================
     DISABLED CLASS
  ========================================================= */

  const disabledClass = !isEditing
    ? "cancel-return-readonly"
    : "";

  /* =========================================================
     RENDER
  ========================================================= */

  return (
    <section
      className={`cancel-return-section ${disabledClass}`}
    >
      {/* =====================================================
          SECTION HEADER
      ===================================================== */}

      <div className="cancel-return-section-header">
        <div className="cancel-return-section-heading">
          <div className="cancel-return-section-icon">
            <i className="bi bi-arrow-counterclockwise" />
          </div>

          <div>
            <span className="cancel-return-section-number">
              ⑨
            </span>

            <div>
              <h2>Cancel & Return</h2>

              <p>
                Configure cancellation, returns,
                refunds and exchange policies.
              </p>
            </div>
          </div>
        </div>

        <div className="cancel-return-header-actions">
          <div className="cancel-return-section-badge">
            <i className="bi bi-shield-check" />
            Customer Protection
          </div>

          {isEditing ? (
            <button
              type="button"
              className="cancel-return-save-btn"
              onClick={handleSave}
            >
              <i className="bi bi-check2-circle" />
              Save
            </button>
          ) : (
            <button
              type="button"
              className="cancel-return-edit-btn"
              onClick={handleEdit}
            >
              <i className="bi bi-pencil-square" />
              Edit
            </button>
          )}
        </div>
      </div>

      {/* =====================================================
          SAVED MESSAGE
      ===================================================== */}

      {!isEditing && (
        <div className="cancel-return-saved-banner">
          <div className="cancel-return-saved-icon">
            <i className="bi bi-check-circle-fill" />
          </div>

          <div>
            <strong>
              Cancel & Return information saved
            </strong>

            <p>
              Your cancellation, return, refund and
              exchange settings are currently locked.
              Click <b>Edit</b> to modify them.
            </p>
          </div>
        </div>
      )}

      {/* =====================================================
          SECTION BODY
      ===================================================== */}

      <div className="cancel-return-section-body">
        {/* ===================================================
            CANCELLATION
        ==================================================== */}

        <div className="cancel-return-card">
          <div className="cancel-return-card-header">
            <div className="cancel-return-card-title">
              <span className="cancel-return-card-icon">
                <i className="bi bi-x-circle" />
              </span>

              <div>
                <h3>Cancellation</h3>

                <p>
                  Control whether customers can cancel
                  their orders.
                </p>
              </div>
            </div>
          </div>

          <div className="cancel-return-card-body">
            <Toggle
              checked={
                cancellationAvailable
              }
              onChange={(value) =>
                handleChange(
                  "cancellationAvailable",
                  value
                )
              }
              label="Cancellation Available"
              description="Allow customers to cancel orders before shipment."
            />

            {/* CANCELLATION POLICY */}

            <div className="cancel-return-field-full">
              <label htmlFor="cancellationPolicy">
                Cancellation Policy
                <Required />
              </label>

              <textarea
                id="cancellationPolicy"
                name="cancellationPolicy"
                rows="5"
                maxLength={
                  LIMITS.cancellationPolicy
                }
                disabled={!isEditing}
                className={textareaClass(
                  "cancellationPolicy"
                )}
                value={
                  cancellationPolicy
                }
                onChange={(event) =>
                  handleLimitedChange(
                    "cancellationPolicy",
                    event.target.value,
                    LIMITS.cancellationPolicy
                  )
                }
                placeholder="Example: Orders can be cancelled before the product is shipped."
                data-field="cancelReturn.cancellationPolicy"
              />

              <div className="cancel-return-field-footer">
                <span>
                  Clearly explain your cancellation
                  rules.
                </span>

                <span>
                  {cancellationPolicy.length}/
                  {LIMITS.cancellationPolicy}
                </span>
              </div>

              <FieldError field="cancellationPolicy" />
            </div>

            {/* CANCELLATION WINDOW */}

            <div className="cancel-return-field">
              <label htmlFor="cancellationWindow">
                Cancellation Window
                <Required />
              </label>

              <input
                id="cancellationWindow"
                type="text"
                maxLength={
                  LIMITS.cancellationWindow
                }
                disabled={!isEditing}
                className={inputClass(
                  "cancellationWindow"
                )}
                value={
                  cancellationWindow
                }
                onChange={(event) =>
                  handleLimitedChange(
                    "cancellationWindow",
                    event.target.value,
                    LIMITS.cancellationWindow
                  )
                }
                placeholder="Example: Within 24 hours"
                data-field="cancelReturn.cancellationWindow"
              />

              <div className="cancel-return-character-count">
                {cancellationWindow.length}/
                {LIMITS.cancellationWindow}
              </div>

              <FieldError field="cancellationWindow" />
            </div>
          </div>
        </div>

        {/* ===================================================
            RETURN
        ==================================================== */}

        <div className="cancel-return-card">
          <div className="cancel-return-card-header">
            <div className="cancel-return-card-title">
              <span className="cancel-return-card-icon">
                <i className="bi bi-arrow-return-left" />
              </span>

              <div>
                <h3>Return Policy</h3>

                <p>
                  Configure product return and refund
                  rules.
                </p>
              </div>
            </div>
          </div>

          <div className="cancel-return-card-body">
            <Toggle
              checked={returnable}
              onChange={(value) =>
                handleChange(
                  "returnable",
                  value
                )
              }
              label="Returnable"
              description="Allow customers to return this product."
            />

            <div className="cancel-return-grid">
              {/* RETURN UNTIL */}

              <div className="cancel-return-field">
                <label htmlFor="returnUntil">
                  Return Until
                  <Required />
                </label>

                <div className="cancel-return-date-wrapper">
                  <i className="bi bi-calendar3" />

                  <input
                    id="returnUntil"
                    type="date"
                    disabled={!isEditing}
                    min={
                      new Date()
                        .toISOString()
                        .split("T")[0]
                    }
                    className={inputClass(
                      "returnUntil"
                    )}
                    value={returnUntil}
                    onChange={(event) =>
                      handleChange(
                        "returnUntil",
                        event.target.value
                      )
                    }
                    data-field="cancelReturn.returnUntil"
                  />
                </div>

                <FieldError field="returnUntil" />
              </div>

              {/* REFUND METHOD */}

              <div className="cancel-return-field">
                <label htmlFor="refundMethod">
                  Refund Method
                  <Required />
                </label>

                <select
                  id="refundMethod"
                  disabled={!isEditing}
                  className={inputClass(
                    "refundMethod"
                  )}
                  value={refundMethod}
                  onChange={(event) =>
                    handleChange(
                      "refundMethod",
                      event.target.value
                    )
                  }
                  data-field="cancelReturn.refundMethod"
                >
                  <option value="Original Payment">
                    Original Payment
                  </option>

                  <option value="Wallet">
                    Wallet
                  </option>

                  <option value="Replacement">
                    Replacement
                  </option>

                  <option value="Bank Transfer">
                    Bank Transfer
                  </option>

                  <option value="Other">
                    Other
                  </option>
                </select>

                <FieldError field="refundMethod" />
              </div>
            </div>

            {/* RETURN POLICY */}

            <div className="cancel-return-field-full">
              <label htmlFor="returnPolicy">
                Return Policy
                <Required />
              </label>

              <textarea
                id="returnPolicy"
                name="returnPolicy"
                rows="5"
                maxLength={
                  LIMITS.returnPolicy
                }
                disabled={!isEditing}
                className={textareaClass(
                  "returnPolicy"
                )}
                value={returnPolicy}
                onChange={(event) =>
                  handleLimitedChange(
                    "returnPolicy",
                    event.target.value,
                    LIMITS.returnPolicy
                  )
                }
                placeholder="Example: Product can be returned within 7 days if unused and in original packaging."
                data-field="cancelReturn.returnPolicy"
              />

              <div className="cancel-return-field-footer">
                <span>
                  Explain your return policy clearly.
                </span>

                <span>
                  {returnPolicy.length}/
                  {LIMITS.returnPolicy}
                </span>
              </div>

              <FieldError field="returnPolicy" />
            </div>

            {/* RETURN CONDITIONS */}

            <div className="cancel-return-field-full">
              <label htmlFor="returnConditions">
                Return Conditions
                <Required />
              </label>

              <textarea
                id="returnConditions"
                name="returnConditions"
                rows="4"
                maxLength={
                  LIMITS.returnConditions
                }
                disabled={!isEditing}
                className={textareaClass(
                  "returnConditions"
                )}
                value={
                  returnConditions
                }
                onChange={(event) =>
                  handleLimitedChange(
                    "returnConditions",
                    event.target.value,
                    LIMITS.returnConditions
                  )
                }
                placeholder="Example: Product must be unused, undamaged and returned with original packaging."
                data-field="cancelReturn.returnConditions"
              />

              <div className="cancel-return-field-footer">
                <span>
                  Specify conditions that must be
                  satisfied.
                </span>

                <span>
                  {returnConditions.length}/
                  {LIMITS.returnConditions}
                </span>
              </div>

              <FieldError field="returnConditions" />
            </div>
          </div>
        </div>

        {/* ===================================================
            EXCHANGE & REPLACEMENT
        ==================================================== */}

        <div className="cancel-return-card">
          <div className="cancel-return-card-header">
            <div className="cancel-return-card-title">
              <span className="cancel-return-card-icon">
                <i className="bi bi-arrow-left-right" />
              </span>

              <div>
                <h3>
                  Exchange & Replacement
                </h3>

                <p>
                  Configure alternatives to refunds.
                </p>
              </div>
            </div>
          </div>

          <div className="cancel-return-card-body">
            <Toggle
              checked={
                replacementAvailable
              }
              onChange={(value) =>
                handleChange(
                  "replacementAvailable",
                  value
                )
              }
              label="Replacement Available"
              description="Allow customers to receive a replacement product."
            />

            <Toggle
              checked={
                exchangeAvailable
              }
              onChange={(value) =>
                handleChange(
                  "exchangeAvailable",
                  value
                )
              }
              label="Exchange Available"
              description="Allow customers to exchange the product."
            />

            {/* RETURN SHIPPING */}

            <div className="cancel-return-field">
              <label htmlFor="returnShippingPaidBy">
                Return Shipping Paid By
                <Required />
              </label>

              <select
                id="returnShippingPaidBy"
                disabled={!isEditing}
                className={inputClass(
                  "returnShippingPaidBy"
                )}
                value={
                  returnShippingPaidBy
                }
                onChange={(event) =>
                  handleChange(
                    "returnShippingPaidBy",
                    event.target.value
                  )
                }
                data-field="cancelReturn.returnShippingPaidBy"
              >
                <option value="Customer">
                  Customer
                </option>

                <option value="Seller">
                  Seller
                </option>

                <option value="Platform">
                  Platform
                </option>

                <option value="Free Return">
                  Free Return
                </option>
              </select>

              <FieldError field="returnShippingPaidBy" />
            </div>

            {/* RESTOCKING FEE */}

            <div className="cancel-return-field">
              <label htmlFor="restockingFee">
                Restocking Fee
              </label>

              <div className="cancel-return-input-with-symbol">
                <span>₹</span>

                <input
                  id="restockingFee"
                  type="number"
                  min="0"
                  max={
                    LIMITS.restockingFee
                  }
                  step="0.01"
                  disabled={!isEditing}
                  className={inputClass(
                    "restockingFee"
                  )}
                  value={
                    restockingFee
                  }
                  onChange={(event) =>
                    handleChange(
                      "restockingFee",
                      event.target.value
                    )
                  }
                  placeholder="0"
                  data-field="cancelReturn.restockingFee"
                />
              </div>

              <div className="cancel-return-character-count">
                Maximum ₹
                {LIMITS.restockingFee.toLocaleString(
                  "en-IN"
                )}
              </div>

              <FieldError field="restockingFee" />
            </div>
          </div>
        </div>

        {/* ===================================================
            INFORMATION NOTICE
        ==================================================== */}

        <div className="cancel-return-info">
          <div className="cancel-return-info-icon">
            <i className="bi bi-info-circle" />
          </div>

          <div>
            <strong>
              Return & cancellation best practice
            </strong>

            <p>
              Keep your policies clear and easy to
              understand. Make sure the selected return
              dates, refund methods and conditions match
              your actual store policy.
            </p>
          </div>
        </div>

        {/* ===================================================
            BOTTOM SAVE / EDIT
        ==================================================== */}

        <div className="cancel-return-bottom-actions">
          {isEditing ? (
            <button
              type="button"
              className="cancel-return-save-btn cancel-return-save-bottom"
              onClick={handleSave}
            >
              <i className="bi bi-check2-circle" />
              Save Cancel & Return
            </button>
          ) : (
            <button
              type="button"
              className="cancel-return-edit-btn cancel-return-edit-bottom"
              onClick={handleEdit}
            >
              <i className="bi bi-pencil-square" />
              Edit Cancel & Return
            </button>
          )}
        </div>
      </div>
    </section>
  );
};

export default CancelReturn;