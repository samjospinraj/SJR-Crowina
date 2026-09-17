
import React, { useEffect } from "react";
import "../../../../../styles/seller/ValidationModal.css";

const ValidationModal = ({
  open = false,
  title = "Product Validation Error",
  messages = [],
  requiredFields = [],
  onClose,
  onEdit,
}) => {
  /* =========================================================
     NORMALIZE MESSAGES
  ========================================================= */

  const normalizedMessages = React.useMemo(() => {
    if (Array.isArray(messages)) {
      return messages
        .filter(
          (message) =>
            message !== null &&
            message !== undefined &&
            String(message).trim() !== ""
        )
        .map((message) => String(message));
    }

    if (
      messages !== null &&
      messages !== undefined &&
      String(messages).trim() !== ""
    ) {
      return [String(messages)];
    }

    return [];
  }, [messages]);

  /* =========================================================
     NORMALIZE REQUIRED FIELDS
  ========================================================= */

  const normalizedRequiredFields = React.useMemo(() => {
    if (!Array.isArray(requiredFields)) {
      return [];
    }

    return requiredFields
      .filter(
        (field) =>
          field !== null &&
          field !== undefined &&
          String(field).trim() !== ""
      )
      .map((field) => String(field));
  }, [requiredFields]);

  /* =========================================================
     ISSUE COUNT
  ========================================================= */

  const issueCount = normalizedMessages.length;

  /* =========================================================
     ESC KEY
  ========================================================= */

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose?.();
      }
    };

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener(
        "keydown",
        handleKeyDown
      );
    };
  }, [open, onClose]);

  /* =========================================================
     BODY SCROLL LOCK
  ========================================================= */

  useEffect(() => {
    if (!open) return;

    const previousOverflow =
      document.body.style.overflow;

    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow =
        previousOverflow;
    };
  }, [open]);

  /* =========================================================
     DO NOT RENDER
  ========================================================= */

  if (!open) {
    return null;
  }

  /* =========================================================
     CLOSE BACKDROP
  ========================================================= */

  const handleBackdropMouseDown = (event) => {
    if (event.target === event.currentTarget) {
      onClose?.();
    }
  };

  /* =========================================================
     EDIT FIELDS
  ========================================================= */

  const handleEdit = () => {
    onClose?.();

    if (typeof onEdit === "function") {
      /*
       * Parent should change:
       *
       * isSectionSaved = false
       *
       * or
       *
       * isEditing = true
       *
       * so the fields become visible again.
       */
      onEdit();
    }
  };

  /* =========================================================
     RENDER
  ========================================================= */

  return (
    <div
      className="validation-modal-overlay"
      onMouseDown={handleBackdropMouseDown}
      role="presentation"
    >
      <div
        className="validation-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="validation-modal-title"
        aria-describedby="validation-modal-description"
      >
        {/* =================================================
            HEADER
        ================================================= */}

        <div className="validation-modal-header">
          <div className="validation-modal-warning-icon">
            <i className="bi bi-exclamation-triangle-fill" />
          </div>

          <div className="validation-modal-heading">
            <span className="validation-modal-label">
              PRODUCT VALIDATION
            </span>

            <h2 id="validation-modal-title">
              {title}
            </h2>
          </div>

          <button
            type="button"
            className="validation-modal-close"
            onClick={() => onClose?.()}
            aria-label="Close validation modal"
          >
            <i className="bi bi-x-lg" />
          </button>
        </div>

        {/* =================================================
            BODY
        ================================================= */}

        <div className="validation-modal-body">
          {/* INTRO */}

          <div className="validation-modal-intro">
            <div className="validation-modal-intro-icon">
              <i className="bi bi-info-circle-fill" />
            </div>

            <div>
              <strong>
                Please fix the following issues
              </strong>

              <p id="validation-modal-description">
                Some product information needs
                attention before this section can
                be saved.
              </p>
            </div>
          </div>

          {/* ERROR LIST */}

          {normalizedMessages.length > 0 ? (
            <div className="validation-error-section">
              <div className="validation-section-title">
                <span>
                  <i className="bi bi-exclamation-circle-fill" />
                  Validation Errors
                </span>

                <strong>
                  {issueCount}
                </strong>
              </div>

              <div className="validation-error-list">
                {normalizedMessages.map(
                  (message, index) => (
                    <div
                      className="validation-error-item"
                      key={`${message}-${index}`}
                    >
                      <span className="validation-error-number">
                        {index + 1}
                      </span>

                      <span className="validation-error-icon">
                        <i className="bi bi-x-circle-fill" />
                      </span>

                      <span className="validation-error-text">
                        {message}
                      </span>
                    </div>
                  )
                )}
              </div>
            </div>
          ) : (
            <div className="validation-empty-message">
              <i className="bi bi-check-circle-fill" />

              <span>
                No validation messages were
                provided. Please review the
                product information.
              </span>
            </div>
          )}

          {/* REQUIRED FIELDS */}

          <div className="validation-required-box">
            <div className="validation-required-icon">
              <i className="bi bi-asterisk" />
            </div>

            <div className="validation-required-content">
              <div className="validation-box-title">
                <strong>
                  Required Fields
                </strong>

                <span className="required-badge">
                  Required
                </span>
              </div>

              <p>
                Fields marked with{" "}
                <span className="required-star">
                  *
                </span>{" "}
                must be completed before
                saving.
              </p>

              {normalizedRequiredFields.length >
                0 && (
                <div className="required-fields-list">
                  {normalizedRequiredFields.map(
                    (field, index) => (
                      <span
                        className="required-field-tag"
                        key={`${field}-${index}`}
                      >
                        <i className="bi bi-asterisk" />
                        {field}
                      </span>
                    )
                  )}
                </div>
              )}
            </div>
          </div>

          {/* AUTOMATIC VALIDATION */}

          <div className="validation-automatic-box">
            <div className="validation-automatic-icon">
              <i className="bi bi-shield-check" />
            </div>

            <div className="validation-automatic-content">
              <strong>
                Automatic Validation
              </strong>

              <p>
                Required fields, invalid values,
                limits and other validation rules
                are checked automatically when you
                click <strong>Save</strong>.
              </p>
            </div>

            <span className="validation-active-badge">
              <i className="bi bi-check-circle-fill" />
              Active
            </span>
          </div>

          {/* =================================================
              WORKFLOW
          ================================================= */}

          <div className="validation-workflow-box">
            <div className="validation-workflow-title">
              <div className="validation-workflow-title-icon">
                <i className="bi bi-arrow-repeat" />
              </div>

              <div>
                <strong>
                  Product Details Workflow
                </strong>

                <span>
                  Save → Hide → Edit → Save
                </span>
              </div>
            </div>

            <div className="validation-workflow">
              {/* STEP 1 */}

              <div className="workflow-step">
                <div className="workflow-step-icon">
                  <i className="bi bi-pencil-square" />
                </div>

                <div className="workflow-step-content">
                  <strong>
                    Edit
                  </strong>

                  <span>
                    Fields visible
                  </span>
                </div>
              </div>

              <div className="workflow-arrow">
                <i className="bi bi-arrow-right" />
              </div>

              {/* STEP 2 */}

              <div className="workflow-step workflow-active">
                <div className="workflow-step-icon">
                  <i className="bi bi-check2-circle" />
                </div>

                <div className="workflow-step-content">
                  <strong>
                    Save
                  </strong>

                  <span>
                    Validate
                  </span>
                </div>
              </div>

              <div className="workflow-arrow">
                <i className="bi bi-arrow-right" />
              </div>

              {/* STEP 3 */}

              <div className="workflow-step">
                <div className="workflow-step-icon">
                  <i className="bi bi-eye-slash" />
                </div>

                <div className="workflow-step-content">
                  <strong>
                    Saved
                  </strong>

                  <span>
                    Fields hidden
                  </span>
                </div>
              </div>

              <div className="workflow-arrow">
                <i className="bi bi-arrow-right" />
              </div>

              {/* STEP 4 */}

              <div className="workflow-step">
                <div className="workflow-step-icon">
                  <i className="bi bi-pencil" />
                </div>

                <div className="workflow-step-content">
                  <strong>
                    Edit Again
                  </strong>

                  <span>
                    Fields visible
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* TIP */}

          <div className="validation-modal-tip">
            <div className="validation-tip-icon">
              <i className="bi bi-lightbulb-fill" />
            </div>

            <span>
              Fix the highlighted fields and click{" "}
              <strong>Save</strong>. After a
              successful save, the fields will be
              hidden. Click <strong>Edit</strong>{" "}
              whenever you need to change them.
            </span>
          </div>
        </div>

        {/* =================================================
            FOOTER
        ================================================= */}

        <div className="validation-modal-footer">
          <div className="validation-footer-status">
            <span className="validation-status-dot" />

            <span>
              {issueCount}{" "}
              {issueCount === 1
                ? "issue"
                : "issues"}{" "}
              found
            </span>
          </div>

          <div className="validation-footer-actions">
            {/* EDIT */}

            {typeof onEdit === "function" && (
              <button
                type="button"
                className="validation-modal-edit-btn"
                onClick={handleEdit}
              >
                <i className="bi bi-pencil-square" />
                Edit Fields
              </button>
            )}

            {/* CLOSE */}

            <button
              type="button"
              className="validation-modal-ok-btn"
              onClick={() => onClose?.()}
              autoFocus={
                typeof onEdit !== "function"
              }
            >
              <i className="bi bi-check-lg" />
              OK
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ValidationModal;
