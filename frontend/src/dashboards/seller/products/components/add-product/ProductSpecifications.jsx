import React, { useMemo, useState } from "react";
import "../../../../../styles/seller/ProductSpecifications.css";

const ProductSpecifications = ({
  specifications = {},
  errors = {},
  onAdd,
  onRemove,
  onChange,
  onSave,
  onEdit,
}) => {
  /* =========================================================
     EDIT MODE
  ========================================================= */

  const [isEditing, setIsEditing] = useState(true);

  /* =========================================================
     LOCAL VALIDATION
  ========================================================= */

  const [validationErrors, setValidationErrors] =
    useState({});

  /* =========================================================
     SPECIFICATION SECTIONS
  ========================================================= */

  const sections = [
    {
      key: "technical",
      title: "Technical Specifications",
      icon: "bi-cpu",
      color: "technical",
      description:
        "Processor, RAM, Storage, Voltage, Capacity and other technical details.",
    },
    {
      key: "design",
      title: "Design Specifications",
      icon: "bi-palette",
      color: "design",
      description:
        "Color, Material, Finish, Style, Dimensions and appearance.",
    },
    {
      key: "performance",
      title: "Performance Specifications",
      icon: "bi-speedometer2",
      color: "performance",
      description:
        "Speed, Battery Life, Durability, Efficiency and performance metrics.",
    },
    {
      key: "additional",
      title: "Additional Specifications",
      icon: "bi-card-checklist",
      color: "additional",
      description:
        "Any extra information that doesn't belong in other sections.",
    },
  ];

  /* =========================================================
     SAFE CALLBACKS
  ========================================================= */

  const safeAdd = (sectionKey) => {
    if (typeof onAdd === "function") {
      onAdd(sectionKey);
    }
  };

  const safeRemove = (sectionKey, id) => {
    if (typeof onRemove === "function") {
      onRemove(sectionKey, id);
    }
  };

  const safeChange = (
    sectionKey,
    id,
    field,
    value
  ) => {
    if (typeof onChange === "function") {
      onChange(
        sectionKey,
        id,
        field,
        value
      );
    }

    /* Clear local validation for changed field */
    const errorKey = `specifications.${sectionKey}.${id}.${field}`;

    setValidationErrors((previous) => {
      if (!previous[errorKey]) {
        return previous;
      }

      const updated = {
        ...previous,
      };

      delete updated[errorKey];

      return updated;
    });
  };

  /* =========================================================
     TOTAL SPECIFICATIONS
  ========================================================= */

  const totalSpecifications = useMemo(() => {
    return Object.values(
      specifications || {}
    ).reduce(
      (total, list) =>
        total +
        (Array.isArray(list)
          ? list.length
          : 0),
      0
    );
  }, [specifications]);

  /* =========================================================
     ERROR HELPER
  ========================================================= */

  const getExternalError = (
    sectionKey,
    id,
    field
  ) => {
    return (
      errors?.[
        `specifications.${sectionKey}.${id}.${field}`
      ] || ""
    );
  };

  const getLocalError = (
    sectionKey,
    id,
    field
  ) => {
    return (
      validationErrors?.[
        `specifications.${sectionKey}.${id}.${field}`
      ] || ""
    );
  };

  const getFieldError = (
    sectionKey,
    id,
    field
  ) => {
    return (
      getLocalError(
        sectionKey,
        id,
        field
      ) ||
      getExternalError(
        sectionKey,
        id,
        field
      )
    );
  };

  /* =========================================================
     VALIDATE ALL SPECIFICATIONS
  ========================================================= */

  const validateSpecifications = () => {
    const newErrors = {};

    sections.forEach((section) => {
      const rows =
        Array.isArray(
          specifications?.[section.key]
        )
          ? specifications[section.key]
          : [];

      rows.forEach((item) => {
        const id = item?.id;

        if (!id) {
          return;
        }

        const keyValue =
          typeof item?.key === "string"
            ? item.key.trim()
            : "";

        const valueValue =
          typeof item?.value === "string"
            ? item.value.trim()
            : "";

        const keyError =
          `specifications.${section.key}.${id}.key`;

        const valueError =
          `specifications.${section.key}.${id}.value`;

        if (!keyValue) {
          newErrors[keyError] =
            "Specification Key is required.";
        }

        if (!valueValue) {
          newErrors[valueError] =
            "Specification Value is required.";
        }
      });
    });

    setValidationErrors(newErrors);

    return Object.keys(newErrors).length === 0;
  };

  /* =========================================================
     SAVE
  ========================================================= */

  const handleSave = () => {
    const isValid =
      validateSpecifications();

    if (!isValid) {
      return;
    }

    setIsEditing(false);

    if (typeof onSave === "function") {
      onSave(specifications);
    }
  };

  /* =========================================================
     EDIT
  ========================================================= */

  const handleEdit = () => {
    setIsEditing(true);

    if (typeof onEdit === "function") {
      onEdit();
    }
  };

  /* =========================================================
     ADD SPECIFICATION
  ========================================================= */

  const handleAdd = (sectionKey) => {
    if (!isEditing) {
      return;
    }

    safeAdd(sectionKey);
  };

  /* =========================================================
     REMOVE SPECIFICATION
  ========================================================= */

  const handleRemove = (
    sectionKey,
    id
  ) => {
    if (!isEditing) {
      return;
    }

    safeRemove(
      sectionKey,
      id
    );
  };

  /* =========================================================
     CHANGE SPECIFICATION
  ========================================================= */

  const handleChange = (
    sectionKey,
    id,
    field,
    value
  ) => {
    if (!isEditing) {
      return;
    }

    safeChange(
      sectionKey,
      id,
      field,
      value
    );
  };

  /* =========================================================
     RENDER SPECIFICATION ROWS
  ========================================================= */

  const renderRows = (sectionKey) => {
    const rows =
      Array.isArray(
        specifications?.[sectionKey]
      )
        ? specifications[sectionKey]
        : [];

    /* =======================================================
       EMPTY STATE
    ======================================================= */

    if (rows.length === 0) {
      return (
        <div className="spec-empty">

          <div className="spec-empty-icon">
            <i className="bi bi-folder2-open" />
          </div>

          <strong>
            No specifications added
          </strong>

          <p>
            Add specification key and value
            for this product.
          </p>

          {isEditing && (
            <button
              type="button"
              className="spec-add-inline"
              onClick={() =>
                handleAdd(sectionKey)
              }
            >
              <i className="bi bi-plus-lg" />
              Add First Specification
            </button>
          )}

        </div>
      );
    }

    /* =======================================================
       ROW LIST
    ======================================================= */

    return (
      <div className="spec-row-list">

        {rows.map(
          (item, index) => {
            const id =
              item?.id ||
              `spec-${sectionKey}-${index}`;

            const keyError =
              getFieldError(
                sectionKey,
                id,
                "key"
              );

            const valueError =
              getFieldError(
                sectionKey,
                id,
                "value"
              );

            return (
              <div
                className={`spec-row ${
                  keyError ||
                  valueError
                    ? "has-validation-error"
                    : ""
                }`}
                key={id}
              >

                {/* =========================================
                    INDEX
                ========================================== */}

                <div className="spec-index">
                  {index + 1}
                </div>

                {/* =========================================
                    KEY
                ========================================== */}

                <div className="spec-input">

                  <label
                    htmlFor={`spec-key-${id}`}
                  >
                    Key

                    <span className="spec-required">
                      *
                    </span>

                    <small>
                      Required
                    </small>
                  </label>

                  {isEditing ? (
                    <input
                      id={`spec-key-${id}`}
                      type="text"
                      value={
                        item?.key || ""
                      }
                      data-field={`specifications.${sectionKey}.${id}.key`}
                      placeholder="Example: Processor"
                      className={
                        keyError
                          ? "input-error"
                          : ""
                      }
                      onChange={(event) =>
                        handleChange(
                          sectionKey,
                          id,
                          "key",
                          event.target.value
                        )
                      }
                    />
                  ) : (
                    <div className="spec-readonly-value">
                      {item?.key ||
                        "Not specified"}
                    </div>
                  )}

                  {keyError && (
                    <span className="spec-error">
                      <i className="bi bi-exclamation-circle-fill" />
                      {keyError}
                    </span>
                  )}

                </div>

                {/* =========================================
                    VALUE
                ========================================== */}

                <div className="spec-input">

                  <label
                    htmlFor={`spec-value-${id}`}
                  >
                    Value

                    <span className="spec-required">
                      *
                    </span>

                    <small>
                      Required
                    </small>
                  </label>

                  {isEditing ? (
                    <input
                      id={`spec-value-${id}`}
                      type="text"
                      value={
                        item?.value || ""
                      }
                      data-field={`specifications.${sectionKey}.${id}.value`}
                      placeholder="Example: Snapdragon 8 Gen 3"
                      className={
                        valueError
                          ? "input-error"
                          : ""
                      }
                      onChange={(event) =>
                        handleChange(
                          sectionKey,
                          id,
                          "value",
                          event.target.value
                        )
                      }
                    />
                  ) : (
                    <div className="spec-readonly-value">
                      {item?.value ||
                        "Not specified"}
                    </div>
                  )}

                  {valueError && (
                    <span className="spec-error">
                      <i className="bi bi-exclamation-circle-fill" />
                      {valueError}
                    </span>
                  )}

                </div>

                {/* =========================================
                    REMOVE
                ========================================== */}

                {isEditing && (
                  <button
                    type="button"
                    className="spec-remove-btn"
                    onClick={() =>
                      handleRemove(
                        sectionKey,
                        id
                      )
                    }
                    aria-label={`Remove specification ${
                      index + 1
                    }`}
                  >
                    <i className="bi bi-trash3" />
                  </button>
                )}

              </div>
            );
          }
        )}

      </div>
    );
  };

  /* =========================================================
     RENDER
  ========================================================= */

  return (
    <section className="product-specifications-section">

      {/* =====================================================
          HEADER
      ====================================================== */}

      <div className="product-section-header">

        <div className="product-section-heading">

          <div className="product-section-number">
            05
          </div>

          <div>

            <span className="product-section-label">
              PRODUCT INFORMATION
            </span>

            <h2>
              Product Specifications
            </h2>

            <p>
              Add technical, design,
              performance and additional
              specifications for every
              product type.
            </p>

          </div>

        </div>

        <div className="spec-header-actions">

          <div className="spec-total-badge">

            <i className="bi bi-card-checklist" />

            <span>
              {totalSpecifications}
            </span>

            <small>
              Total Specs
            </small>

          </div>

          {/* ===============================================
              EDIT BUTTON
          ================================================ */}

          {!isEditing && (
            <button
              type="button"
              className="spec-edit-btn"
              onClick={handleEdit}
            >
              <i className="bi bi-pencil-square" />
              Edit
            </button>
          )}

          {/* ===============================================
              SAVE BUTTON
          ================================================ */}

          {isEditing && (
            <button
              type="button"
              className="spec-save-btn"
              onClick={handleSave}
            >
              <i className="bi bi-check2-circle" />
              Save
            </button>
          )}

        </div>

      </div>

      {/* =====================================================
          SAVED STATUS
      ====================================================== */}

      {!isEditing && (
        <div className="spec-saved-status">

          <div className="spec-saved-icon">
            <i className="bi bi-check-circle-fill" />
          </div>

          <div>
            <strong>
              Specifications Saved
            </strong>

            <p>
              Your product specifications are
              currently locked. Click{" "}
              <strong>Edit</strong> to make
              changes.
            </p>
          </div>

          <button
            type="button"
            onClick={handleEdit}
          >
            <i className="bi bi-pencil-square" />
            Edit Specifications
          </button>

        </div>
      )}

      {/* =====================================================
          AUTOMATIC VALIDATION
      ====================================================== */}

      {isEditing && (
        <div className="spec-validation-box">

          <div className="spec-validation-icon">
            <i className="bi bi-shield-check" />
          </div>

          <div className="spec-validation-content">

            <strong>
              Automatic Validation
            </strong>

            <p>
              Required specification fields are
              automatically checked before saving.
              Empty Key or Value fields cannot be
              saved.
            </p>

            <div className="spec-validation-rules">

              <span>
                <i className="bi bi-check-circle-fill" />
                Key is required
              </span>

              <span>
                <i className="bi bi-check-circle-fill" />
                Value is required
              </span>

              <span>
                <i className="bi bi-check-circle-fill" />
                Empty specifications are blocked
              </span>

            </div>

          </div>

        </div>
      )}

      {/* =====================================================
          INFO BOX
      ====================================================== */}

      <div className="spec-info-box">

        <div className="spec-info-icon">
          <i className="bi bi-lightbulb" />
        </div>

        <div>

          <strong>
            Universal Product Specifications
          </strong>

          <p>
            Works for Electronics, Fashion,
            Furniture, Food, Grocery, Beauty,
            Sports, Automotive, Jewellery,
            Books, Toys and all general
            products.
          </p>

        </div>

      </div>

      {/* =====================================================
          SPECIFICATION GROUPS
      ====================================================== */}

      <div className="spec-group-wrapper">

        {sections.map(
          (section) => {

            const sectionRows =
              Array.isArray(
                specifications?.[
                  section.key
                ]
              )
                ? specifications[
                    section.key
                  ]
                : [];

            return (
              <div
                className={`spec-group ${section.color}`}
                key={section.key}
              >

                {/* =========================================
                    GROUP HEADER
                ========================================== */}

                <div className="spec-group-header">

                  <div className="spec-group-title">

                    <div className="spec-group-icon">
                      <i
                        className={`bi ${section.icon}`}
                      />
                    </div>

                    <div>

                      <h3>
                        {section.title}
                      </h3>

                      <p>
                        {section.description}
                      </p>

                    </div>

                  </div>

                  {isEditing && (
                    <button
                      type="button"
                      className="spec-add-btn"
                      onClick={() =>
                        handleAdd(
                          section.key
                        )
                      }
                    >
                      <i className="bi bi-plus-lg" />
                      Add
                    </button>
                  )}

                </div>

                {/* =========================================
                    REQUIRED NOTE
                ========================================== */}

                {isEditing && (
                  <div className="spec-required-note">

                    <span>
                      <strong>*</strong>
                      Required fields
                    </span>

                    <span>
                      Key + Value
                    </span>

                  </div>
                )}

                {/* =========================================
                    ROWS
                ========================================== */}

                {renderRows(
                  section.key
                )}

                {/* =========================================
                    FOOTER
                ========================================== */}

                {sectionRows.length >
                  0 && (
                  <div className="spec-group-footer">

                    <span>
                      <i className="bi bi-check-circle" />

                      {
                        sectionRows.length
                      }{" "}
                      {sectionRows.length ===
                      1
                        ? "Specification"
                        : "Specifications"}
                    </span>

                    {isEditing && (
                      <button
                        type="button"
                        onClick={() =>
                          handleAdd(
                            section.key
                          )
                        }
                      >
                        <i className="bi bi-plus-lg" />
                        Add Another
                      </button>
                    )}

                  </div>
                )}

              </div>
            );
          }
        )}

      </div>

      {/* =====================================================
          BOTTOM NOTE
      ====================================================== */}

      <div className="spec-bottom-note">

        <div className="spec-bottom-icon">
          <i className="bi bi-infinity" />
        </div>

        <div>

          <strong>
            Unlimited Specifications
          </strong>

          <p>
            Add as many specification rows as
            required. Each product category can
            have completely different
            specifications.
          </p>

        </div>

      </div>

      {/* =====================================================
          BOTTOM SAVE / EDIT
      ====================================================== */}

      <div className="spec-bottom-actions">

        {!isEditing ? (
          <button
            type="button"
            className="spec-bottom-edit-btn"
            onClick={handleEdit}
          >
            <i className="bi bi-pencil-square" />
            Edit Specifications
          </button>
        ) : (
          <button
            type="button"
            className="spec-bottom-save-btn"
            onClick={handleSave}
          >
            <i className="bi bi-check2-circle" />
            Save Specifications
          </button>
        )}

      </div>

    </section>
  );
};

export default ProductSpecifications;