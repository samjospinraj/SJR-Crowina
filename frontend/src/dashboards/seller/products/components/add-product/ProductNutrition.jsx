import React, { useMemo, useState } from "react";
import "../../../../../styles/seller/ProductNutrition.css";

const FOOD_TYPES = [
  "Food",
  "Dairy",
  "Grocery",
  "Beverage",
  "Bakery",
  "Snacks",
  "Food & Beverage",
];

const ProductNutrition = ({
  data = {},
  productType = "",
  errors = {},
  onChange,
  onAddNutrition,
  onRemoveNutrition,
  onUpdateNutrition,
  onValidate,
}) => {
  /* =========================================================
     FOOD PRODUCT DETECTION
  ========================================================= */

  const isFoodProduct = FOOD_TYPES.includes(productType);

  /* =========================================================
     EDIT MODE
  ========================================================= */

  const [isEditing, setIsEditing] = useState(true);
  const [localErrors, setLocalErrors] = useState({});

  /* =========================================================
     SAFE DATA
  ========================================================= */

  const nutrition = {
    foodCategory: "",
    dietaryType: "",
    ingredients: "",
    allergens: "",
    nutritionValues: [],
    servingSize: "",
    netQuantity: "",
    batchNumber: "",
    fssaiNumber: "",
    storageInstructions: "",
    ...data,
  };

  const nutritionValues = Array.isArray(
    nutrition.nutritionValues
  )
    ? nutrition.nutritionValues
    : [];

  /* =========================================================
     LIMITS
  ========================================================= */

  const LIMITS = {
    foodCategory: {
      minLength: 2,
      maxLength: 100,
    },

    dietaryType: {
      minLength: 2,
      maxLength: 50,
    },

    ingredients: {
      minLength: 3,
      maxLength: 1000,
    },

    allergens: {
      minLength: 2,
      maxLength: 500,
    },

    servingSize: {
      minLength: 2,
      maxLength: 50,
    },

    netQuantity: {
      minLength: 1,
      maxLength: 50,
    },

    batchNumber: {
      minLength: 2,
      maxLength: 100,
    },

    fssaiNumber: {
      minLength: 5,
      maxLength: 100,
    },

    storageInstructions: {
      minLength: 5,
      maxLength: 1000,
    },

    nutritionKey: {
      minLength: 2,
      maxLength: 100,
    },

    nutritionValue: {
      min: 0,
      max: 999999,
    },
  };

  /* =========================================================
     REQUIRED FIELDS
  ========================================================= */

  const requiredFields = useMemo(
    () => [
      "foodCategory",
      "dietaryType",
      "ingredients",
      "allergens",
      "servingSize",
      "netQuantity",
      "batchNumber",
      "fssaiNumber",
      "storageInstructions",
    ],
    []
  );

  /* =========================================================
     FIELD LABELS
  ========================================================= */

  const fieldLabels = {
    foodCategory: "Food Category",
    dietaryType: "Dietary Type",
    ingredients: "Ingredients",
    allergens: "Allergens",
    servingSize: "Serving Size",
    netQuantity: "Net Quantity",
    batchNumber: "Batch Number",
    fssaiNumber: "FSSAI / Food License Number",
    storageInstructions: "Storage Instructions",
  };

  /* =========================================================
     SECTION DESCRIPTION
  ========================================================= */

  const sectionDescription = isFoodProduct
    ? "Add food, dairy, grocery and beverage nutrition information."
    : "Optional food and nutrition information for this product.";

  /* =========================================================
     CHANGE HANDLER
  ========================================================= */

  const handleChange = (field, value) => {
    if (typeof onChange === "function") {
      onChange("nutrition", field, value);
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
      errors?.[`nutrition.${field}`] ||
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
     NUTRITION ERROR
  ========================================================= */

  const getNutritionError = (id, field) => {
    return (
      localErrors?.[`nutritionValues.${id}.${field}`] ||
      errors?.[
        `nutrition.nutritionValues.${id}.${field}`
      ] ||
      errors?.[
        `nutritionValues.${id}.${field}`
      ] ||
      ""
    );
  };

  /* =========================================================
     VALIDATE NUTRITION ROW
  ========================================================= */

  const validateNutritionRows = () => {
    const rowErrors = {};

    nutritionValues.forEach((item, index) => {
      const id = item.id || index;

      const key = String(item.key ?? "").trim();
      const value = String(item.value ?? "").trim();
      const unit = String(item.unit ?? "").trim();

      if (!key) {
        rowErrors[`nutritionValues.${id}.key`] =
          "Nutrition Name is required.";
      } else if (
        key.length < LIMITS.nutritionKey.minLength
      ) {
        rowErrors[`nutritionValues.${id}.key`] =
          `Nutrition Name must contain at least ${LIMITS.nutritionKey.minLength} characters.`;
      } else if (
        key.length > LIMITS.nutritionKey.maxLength
      ) {
        rowErrors[`nutritionValues.${id}.key`] =
          `Nutrition Name cannot exceed ${LIMITS.nutritionKey.maxLength} characters.`;
      }

      if (!value) {
        rowErrors[`nutritionValues.${id}.value`] =
          "Nutrition Value is required.";
      } else {
        const numericValue = Number(value);

        if (Number.isNaN(numericValue)) {
          rowErrors[`nutritionValues.${id}.value`] =
            "Nutrition Value must be a valid number.";
        } else if (
          numericValue < LIMITS.nutritionValue.min
        ) {
          rowErrors[`nutritionValues.${id}.value`] =
            "Nutrition Value cannot be negative.";
        } else if (
          numericValue > LIMITS.nutritionValue.max
        ) {
          rowErrors[`nutritionValues.${id}.value`] =
            "Nutrition Value is too large.";
        }
      }

      if (!unit) {
        rowErrors[`nutritionValues.${id}.unit`] =
          "Unit is required.";
      }
    });

    return rowErrors;
  };

  /* =========================================================
     VALIDATE
  ========================================================= */

  const validateNutrition = () => {
    const validationErrors = {};

    /* =======================================================
       REQUIRED FIELDS
    ======================================================= */

    requiredFields.forEach((field) => {
      const value = String(
        nutrition[field] ?? ""
      ).trim();

      if (!value) {
        validationErrors[field] =
          `${fieldLabels[field]} is required.`;
      }
    });

    /* =======================================================
       TEXT FIELD LIMITS
    ======================================================= */

    requiredFields.forEach((field) => {
      const value = String(
        nutrition[field] ?? ""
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

    /* =======================================================
       NUTRITION ROWS
    ======================================================= */

    const rowErrors = validateNutritionRows();

    Object.assign(
      validationErrors,
      rowErrors
    );

    return validationErrors;
  };

  /* =========================================================
     SAVE
  ========================================================= */

  const handleSave = () => {
    const validationErrors =
      validateNutrition();

    setLocalErrors(validationErrors);

    if (typeof onValidate === "function") {
      onValidate(validationErrors);
    }

    if (
      Object.keys(validationErrors).length > 0
    ) {
      return;
    }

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
    `nutrition-input ${
      getError(field)
        ? "nutrition-input-error"
        : ""
    }`;

  /* =========================================================
     REQUIRED MARK
  ========================================================= */

  const RequiredMark = () => (
    <span
      className="nutrition-required-mark"
      title="Required"
      aria-label="Required"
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
      <span className="nutrition-error">
        <i className="bi bi-exclamation-circle-fill" />
        {error}
      </span>
    );
  };

  /* =========================================================
     NUTRITION FIELD ERROR
  ========================================================= */

  const NutritionFieldError = ({
    id,
    field,
  }) => {
    const error = getNutritionError(
      id,
      field
    );

    if (!error) {
      return null;
    }

    return (
      <span className="nutrition-error">
        <i className="bi bi-exclamation-circle-fill" />
        {error}
      </span>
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
        className={`nutrition-character-count ${
          length > limit.maxLength
            ? "nutrition-character-limit-error"
            : ""
        }`}
      >
        {length}/{limit.maxLength}
      </span>
    );
  };

  /* =========================================================
     RENDER
  ========================================================= */

  return (
    <section
      className={`product-nutrition-section ${
        isFoodProduct
          ? "food-product-active"
          : ""
      }`}
    >

      {/* =====================================================
          HEADER
      ====================================================== */}

      <div className="nutrition-section-header">

        <div className="nutrition-heading-wrapper">

          <div className="nutrition-section-number">
            6
          </div>

          <div className="nutrition-section-icon">
            <i className="bi bi-egg-fried" />
          </div>

          <div>
            <div className="nutrition-title-row">

              <h2>
                Food / Dairy / Nutrition Information
              </h2>

              <span className="nutrition-section-badge">
                <i className="bi bi-egg-fried" />
                Nutrition
              </span>

            </div>

            <p>
              {sectionDescription}
            </p>
          </div>

        </div>

        {/* SAVE / EDIT */}

        <div className="nutrition-header-actions">

          {isEditing ? (
            <button
              type="button"
              className="nutrition-save-btn"
              onClick={handleSave}
            >
              <i className="bi bi-check-lg" />
              Save
            </button>
          ) : (
            <button
              type="button"
              className="nutrition-edit-btn"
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
        <div className="nutrition-validation-box">

          <div className="nutrition-validation-icon">
            <i className="bi bi-shield-check" />
          </div>

          <div className="nutrition-validation-content">

            <strong>
              Automatic Validation
            </strong>

            <p>
              Required fields are checked
              automatically when you click Save.
              Invalid values will remain visible
              until corrected.
            </p>

            <div className="nutrition-validation-rules">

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
                Nutrition values
              </span>

              <span>
                <i className="bi bi-check-circle-fill" />
                Numeric validation
              </span>

            </div>

          </div>

        </div>
      )}

      {/* =====================================================
          SAVED VIEW
      ====================================================== */}

      {!isEditing && (
        <div className="nutrition-saved-card">

          <div className="nutrition-saved-header">

            <div className="nutrition-saved-status">

              <div className="nutrition-saved-icon">
                <i className="bi bi-check-lg" />
              </div>

              <div>
                <strong>
                  Nutrition Information Saved
                </strong>

                <span>
                  Nutrition fields are currently
                  hidden. Click Edit to modify them.
                </span>
              </div>

            </div>

            <span className="nutrition-saved-badge">
              <i className="bi bi-check-circle-fill" />
              Saved
            </span>

          </div>

          <div className="nutrition-saved-summary">

            <div>
              <span>Food Category</span>
              <strong>
                {nutrition.foodCategory || "—"}
              </strong>
            </div>

            <div>
              <span>Dietary Type</span>
              <strong>
                {nutrition.dietaryType || "—"}
              </strong>
            </div>

            <div>
              <span>Nutrition Values</span>
              <strong>
                {nutritionValues.length}
              </strong>
            </div>

            <div>
              <span>Net Quantity</span>
              <strong>
                {nutrition.netQuantity || "—"}
              </strong>
            </div>

          </div>

        </div>
      )}

      {/* =====================================================
          EDITABLE FIELDS
      ====================================================== */}

      {isEditing && (
        <>

          {/* =================================================
              FOOD CLASSIFICATION
          ================================================== */}

          <div className="nutrition-card">

            <div className="nutrition-card-header">

              <div>
                <h3>
                  <i className="bi bi-basket2" />
                  Food Classification
                </h3>

                <p>
                  Enter the food category and dietary
                  type manually.
                </p>
              </div>

            </div>

            <div className="nutrition-form-grid">

              {/* FOOD CATEGORY */}

              <div className="nutrition-field">

                <label htmlFor="nutrition-food-category">
                  Food Category
                  <RequiredMark />
                </label>

                <div className="nutrition-input-wrapper">

                  <i className="bi bi-grid" />

                  <input
                    id="nutrition-food-category"
                    type="text"
                    className={inputClass(
                      "foodCategory"
                    )}
                    value={
                      nutrition.foodCategory
                    }
                    onChange={(e) =>
                      handleChange(
                        "foodCategory",
                        e.target.value
                      )
                    }
                    placeholder="Example: Dairy, Milk, Bakery"
                    maxLength={100}
                    data-field="nutrition.foodCategory"
                    aria-invalid={
                      !!getError(
                        "foodCategory"
                      )
                    }
                  />

                  <CharacterCounter
                    field="foodCategory"
                    value={
                      nutrition.foodCategory
                    }
                  />

                </div>

                <div className="nutrition-field-meta">
                  <span>
                    2–100 characters
                  </span>
                </div>

                <FieldError field="foodCategory" />

              </div>

              {/* DIETARY TYPE */}

              <div className="nutrition-field">

                <label htmlFor="nutrition-dietary-type">
                  Dietary Type
                  <RequiredMark />
                </label>

                <div className="nutrition-input-wrapper">

                  <i className="bi bi-heart" />

                  <input
                    id="nutrition-dietary-type"
                    type="text"
                    className={inputClass(
                      "dietaryType"
                    )}
                    value={
                      nutrition.dietaryType
                    }
                    onChange={(e) =>
                      handleChange(
                        "dietaryType",
                        e.target.value
                      )
                    }
                    placeholder="Example: Vegetarian, Vegan"
                    maxLength={50}
                    data-field="nutrition.dietaryType"
                    aria-invalid={
                      !!getError(
                        "dietaryType"
                      )
                    }
                  />

                  <CharacterCounter
                    field="dietaryType"
                    value={
                      nutrition.dietaryType
                    }
                  />

                </div>

                <div className="nutrition-field-meta">
                  <span>
                    2–50 characters
                  </span>
                </div>

                <FieldError field="dietaryType" />

              </div>

            </div>

          </div>

          {/* =================================================
              INGREDIENTS / ALLERGENS
          ================================================== */}

          <div className="nutrition-card">

            <div className="nutrition-card-header">

              <div>
                <h3>
                  <i className="bi bi-list-check" />
                  Ingredients & Allergens
                </h3>

                <p>
                  Provide ingredient and allergen
                  information.
                </p>
              </div>

            </div>

            <div className="nutrition-textarea-grid">

              {/* INGREDIENTS */}

              <div className="nutrition-field">

                <label htmlFor="nutrition-ingredients">
                  Ingredients
                  <RequiredMark />
                </label>

                <div className="nutrition-textarea-wrapper">

                  <textarea
                    id="nutrition-ingredients"
                    className={
                      getError("ingredients")
                        ? "nutrition-textarea nutrition-input-error"
                        : "nutrition-textarea"
                    }
                    value={
                      nutrition.ingredients
                    }
                    onChange={(e) =>
                      handleChange(
                        "ingredients",
                        e.target.value
                      )
                    }
                    placeholder="Example: Milk, sugar, cocoa powder..."
                    rows={5}
                    maxLength={1000}
                    data-field="nutrition.ingredients"
                    aria-invalid={
                      !!getError(
                        "ingredients"
                      )
                    }
                  />

                  <CharacterCounter
                    field="ingredients"
                    value={
                      nutrition.ingredients
                    }
                  />

                </div>

                <div className="nutrition-field-meta">
                  <span>
                    3–1000 characters
                  </span>
                </div>

                <FieldError field="ingredients" />

              </div>

              {/* ALLERGENS */}

              <div className="nutrition-field">

                <label htmlFor="nutrition-allergens">
                  Allergens
                  <RequiredMark />
                </label>

                <div className="nutrition-textarea-wrapper">

                  <textarea
                    id="nutrition-allergens"
                    className={
                      getError("allergens")
                        ? "nutrition-textarea nutrition-input-error"
                        : "nutrition-textarea"
                    }
                    value={
                      nutrition.allergens
                    }
                    onChange={(e) =>
                      handleChange(
                        "allergens",
                        e.target.value
                      )
                    }
                    placeholder="Example: Contains milk, nuts, soy..."
                    rows={5}
                    maxLength={500}
                    data-field="nutrition.allergens"
                    aria-invalid={
                      !!getError(
                        "allergens"
                      )
                    }
                  />

                  <CharacterCounter
                    field="allergens"
                    value={
                      nutrition.allergens
                    }
                  />

                </div>

                <div className="nutrition-field-meta">
                  <span>
                    2–500 characters
                  </span>
                </div>

                <FieldError field="allergens" />

              </div>

            </div>

          </div>

          {/* =================================================
              NUTRITION VALUES
          ================================================== */}

          <div className="nutrition-card">

            <div className="nutrition-card-header">

              <div>
                <h3>
                  <i className="bi bi-bar-chart" />
                  Nutrition Values
                </h3>

                <p>
                  Add calories, protein, fat,
                  carbohydrates, calcium, sodium,
                  vitamins and other nutrition values.
                </p>
              </div>

              <button
                type="button"
                className="nutrition-add-btn"
                onClick={onAddNutrition}
              >
                <i className="bi bi-plus-lg" />
                Add Nutrition
              </button>

            </div>

            {nutritionValues.length === 0 ? (

              <div className="nutrition-empty">

                <div className="nutrition-empty-icon">
                  <i className="bi bi-bar-chart-line" />
                </div>

                <h4>
                  No Nutrition Values Added
                </h4>

                <p>
                  Add calories, protein,
                  carbohydrates, fat, vitamins
                  or other nutrition values.
                </p>

                <button
                  type="button"
                  onClick={onAddNutrition}
                  className="nutrition-empty-btn"
                >
                  <i className="bi bi-plus-lg" />
                  Add First Nutrition
                </button>

              </div>

            ) : (

              <div className="nutrition-values-list">

                <div className="nutrition-values-header">

                  <span>
                    Nutrition Name
                  </span>

                  <span>
                    Value
                  </span>

                  <span>
                    Unit
                  </span>

                  <span>
                    Action
                  </span>

                </div>

                {nutritionValues.map(
                  (item, index) => {

                    const id =
                      item.id || index;

                    return (
                      <div
                        className="nutrition-value-row"
                        key={id}
                      >

                        {/* NAME */}

                        <div className="nutrition-field">

                          <label className="mobile-only-label">
                            Nutrition Name
                            <RequiredMark />
                          </label>

                          <input
                            type="text"
                            className={
                              getNutritionError(
                                id,
                                "key"
                              )
                                ? "nutrition-plain-input nutrition-input-error"
                                : "nutrition-plain-input"
                            }
                            value={
                              item.key || ""
                            }
                            onChange={(e) =>
                              onUpdateNutrition(
                                item.id,
                                "key",
                                e.target.value
                              )
                            }
                            placeholder="Example: Protein"
                            maxLength={100}
                            data-field={`nutrition.nutritionValues.${id}.key`}
                          />

                          <NutritionFieldError
                            id={id}
                            field="key"
                          />

                        </div>

                        {/* VALUE */}

                        <div className="nutrition-field">

                          <label className="mobile-only-label">
                            Value
                            <RequiredMark />
                          </label>

                          <input
                            type="number"
                            min="0"
                            max="999999"
                            step="any"
                            className={
                              getNutritionError(
                                id,
                                "value"
                              )
                                ? "nutrition-plain-input nutrition-input-error"
                                : "nutrition-plain-input"
                            }
                            value={
                              item.value ?? ""
                            }
                            onChange={(e) =>
                              onUpdateNutrition(
                                item.id,
                                "value",
                                e.target.value
                              )
                            }
                            placeholder="Example: 3.2"
                            data-field={`nutrition.nutritionValues.${id}.value`}
                          />

                          <NutritionFieldError
                            id={id}
                            field="value"
                          />

                        </div>

                        {/* UNIT */}

                        <div className="nutrition-field">

                          <label className="mobile-only-label">
                            Unit
                            <RequiredMark />
                          </label>

                          <select
                            className={
                              getNutritionError(
                                id,
                                "unit"
                              )
                                ? "nutrition-plain-input nutrition-input-error"
                                : "nutrition-plain-input"
                            }
                            value={
                              item.unit || ""
                            }
                            onChange={(e) =>
                              onUpdateNutrition(
                                item.id,
                                "unit",
                                e.target.value
                              )
                            }
                            data-field={`nutrition.nutritionValues.${id}.unit`}
                          >

                            <option value="">
                              Select Unit
                            </option>

                            <option value="g">
                              g
                            </option>

                            <option value="mg">
                              mg
                            </option>

                            <option value="mcg">
                              mcg
                            </option>

                            <option value="kg">
                              kg
                            </option>

                            <option value="kcal">
                              kcal
                            </option>

                            <option value="kJ">
                              kJ
                            </option>

                            <option value="ml">
                              ml
                            </option>

                            <option value="%">
                              %
                            </option>

                            <option value="IU">
                              IU
                            </option>

                          </select>

                          <NutritionFieldError
                            id={id}
                            field="unit"
                          />

                        </div>

                        {/* REMOVE */}

                        <button
                          type="button"
                          className="nutrition-remove-btn"
                          onClick={() =>
                            onRemoveNutrition(
                              item.id
                            )
                          }
                          title="Remove nutrition"
                          aria-label="Remove nutrition"
                        >
                          <i className="bi bi-trash3" />
                        </button>

                      </div>
                    );
                  }
                )}

              </div>

            )}

            {nutritionValues.length > 0 && (

              <div className="nutrition-list-footer">

                <span>
                  <i className="bi bi-check-circle" />

                  {nutritionValues.length} nutrition
                  value
                  {nutritionValues.length !== 1
                    ? "s"
                    : ""}{" "}
                  added
                </span>

                <button
                  type="button"
                  onClick={onAddNutrition}
                >
                  <i className="bi bi-plus-lg" />
                  Add Another
                </button>

              </div>

            )}

          </div>

          {/* =================================================
              QUANTITY / BATCH
          ================================================== */}

          <div className="nutrition-card">

            <div className="nutrition-card-header">

              <div>
                <h3>
                  <i className="bi bi-box-seam" />
                  Product Quantity & Batch
                </h3>

                <p>
                  Useful for food, dairy,
                  grocery and packaged products.
                </p>
              </div>

            </div>

            <div className="nutrition-form-grid">

              {/* SERVING SIZE */}

              <div className="nutrition-field">

                <label htmlFor="nutrition-serving-size">
                  Serving Size
                  <RequiredMark />
                </label>

                <div className="nutrition-input-wrapper">

                  <i className="bi bi-cup-straw" />

                  <input
                    id="nutrition-serving-size"
                    type="text"
                    className={inputClass(
                      "servingSize"
                    )}
                    value={
                      nutrition.servingSize
                    }
                    onChange={(e) =>
                      handleChange(
                        "servingSize",
                        e.target.value
                      )
                    }
                    placeholder="Example: 100 g"
                    maxLength={50}
                    data-field="nutrition.servingSize"
                  />

                  <CharacterCounter
                    field="servingSize"
                    value={
                      nutrition.servingSize
                    }
                  />

                </div>

                <div className="nutrition-field-meta">
                  <span>
                    2–50 characters
                  </span>
                </div>

                <FieldError field="servingSize" />

              </div>

              {/* NET QUANTITY */}

              <div className="nutrition-field">

                <label htmlFor="nutrition-net-quantity">
                  Net Quantity
                  <RequiredMark />
                </label>

                <div className="nutrition-input-wrapper">

                  <i className="bi bi-box" />

                  <input
                    id="nutrition-net-quantity"
                    type="text"
                    className={inputClass(
                      "netQuantity"
                    )}
                    value={
                      nutrition.netQuantity
                    }
                    onChange={(e) =>
                      handleChange(
                        "netQuantity",
                        e.target.value
                      )
                    }
                    placeholder="Example: 1 L / 500 g"
                    maxLength={50}
                    data-field="nutrition.netQuantity"
                  />

                  <CharacterCounter
                    field="netQuantity"
                    value={
                      nutrition.netQuantity
                    }
                  />

                </div>

                <div className="nutrition-field-meta">
                  <span>
                    1–50 characters
                  </span>
                </div>

                <FieldError field="netQuantity" />

              </div>

              {/* BATCH NUMBER */}

              <div className="nutrition-field">

                <label htmlFor="nutrition-batch-number">
                  Batch Number
                  <RequiredMark />
                </label>

                <div className="nutrition-input-wrapper">

                  <i className="bi bi-upc-scan" />

                  <input
                    id="nutrition-batch-number"
                    type="text"
                    className={inputClass(
                      "batchNumber"
                    )}
                    value={
                      nutrition.batchNumber
                    }
                    onChange={(e) =>
                      handleChange(
                        "batchNumber",
                        e.target.value
                      )
                    }
                    placeholder="Enter batch number"
                    maxLength={100}
                    data-field="nutrition.batchNumber"
                  />

                  <CharacterCounter
                    field="batchNumber"
                    value={
                      nutrition.batchNumber
                    }
                  />

                </div>

                <div className="nutrition-field-meta">
                  <span>
                    2–100 characters
                  </span>
                </div>

                <FieldError field="batchNumber" />

              </div>

              {/* FSSAI */}

              <div className="nutrition-field">

                <label htmlFor="nutrition-fssai">
                  FSSAI / Food License Number
                  <RequiredMark />
                </label>

                <div className="nutrition-input-wrapper">

                  <i className="bi bi-patch-check" />

                  <input
                    id="nutrition-fssai"
                    type="text"
                    className={inputClass(
                      "fssaiNumber"
                    )}
                    value={
                      nutrition.fssaiNumber
                    }
                    onChange={(e) =>
                      handleChange(
                        "fssaiNumber",
                        e.target.value
                      )
                    }
                    placeholder="Enter FSSAI license number"
                    maxLength={100}
                    data-field="nutrition.fssaiNumber"
                  />

                  <CharacterCounter
                    field="fssaiNumber"
                    value={
                      nutrition.fssaiNumber
                    }
                  />

                </div>

                <div className="nutrition-field-meta">
                  <span>
                    5–100 characters
                  </span>
                </div>

                <FieldError field="fssaiNumber" />

              </div>

            </div>

          </div>

          {/* =================================================
              STORAGE
          ================================================== */}

          <div className="nutrition-card">

            <div className="nutrition-card-header">

              <div>
                <h3>
                  <i className="bi bi-thermometer-snow" />
                  Storage Instructions
                </h3>

                <p>
                  Add storage requirements for
                  this product.
                </p>
              </div>

            </div>

            <div className="nutrition-field">

              <label htmlFor="nutrition-storage">
                Storage Instructions
                <RequiredMark />
              </label>

              <div className="nutrition-textarea-wrapper">

                <textarea
                  id="nutrition-storage"
                  className={
                    getError(
                      "storageInstructions"
                    )
                      ? "nutrition-textarea nutrition-input-error"
                      : "nutrition-textarea"
                  }
                  value={
                    nutrition.storageInstructions
                  }
                  onChange={(e) =>
                    handleChange(
                      "storageInstructions",
                      e.target.value
                    )
                  }
                  placeholder="Example: Keep refrigerated below 4°C. Store in a cool and dry place."
                  rows={5}
                  maxLength={1000}
                  data-field="nutrition.storageInstructions"
                />

                <CharacterCounter
                  field="storageInstructions"
                  value={
                    nutrition.storageInstructions
                  }
                />

              </div>

              <div className="nutrition-field-meta">
                <span>
                  5–1000 characters
                </span>
              </div>

              <FieldError field="storageInstructions" />

            </div>

          </div>

          {/* =================================================
              REQUIRED NOTE
          ================================================== */}

          <div className="nutrition-required-note">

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
              BOTTOM SAVE
          ================================================== */}

          <div className="nutrition-footer">

            <div className="nutrition-footer-status">

              <span className="nutrition-validation-dot" />

              <span>
                Automatic validation enabled
              </span>

            </div>

            <button
              type="button"
              className="nutrition-save-btn nutrition-save-bottom"
              onClick={handleSave}
            >
              <i className="bi bi-check-lg" />
              Save Nutrition Information
            </button>

          </div>

        </>
      )}

      {/* =====================================================
          BOTTOM INFORMATION
      ====================================================== */}

      <div className="nutrition-bottom-note">

        <div className="nutrition-bottom-icon">
          <i className="bi bi-shield-check" />
        </div>

        <div>
          <strong>
            Product Information Accuracy
          </strong>

          <p>
            For food and dairy products, make sure
            ingredients, allergens, nutrition values,
            batch information and license details are
            accurate and compliant with applicable
            regulations.
          </p>
        </div>

      </div>

    </section>
  );
};

export default ProductNutrition;