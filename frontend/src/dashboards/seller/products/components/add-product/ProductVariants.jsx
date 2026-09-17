import React from "react";
import "../../../../../styles/seller/ProductVariants.css";

const MAX_VARIANTS = 20;
const MAX_ATTRIBUTES_PER_VARIANT = 10;

const MAX_NAME_LENGTH = 100;
const MAX_SKU_LENGTH = 50;
const MAX_PRICE = 10000000;
const MAX_STOCK = 1000000;

const MAX_ATTRIBUTE_NAME_LENGTH = 50;
const MAX_ATTRIBUTE_VALUE_LENGTH = 100;

const ProductVariants = ({
  variants = [],
  errors = {},
  onAdd,
  onRemove,
  onChange,
  onAttributeChange,
}) => {
  const safeVariants = Array.isArray(variants)
    ? variants
    : [];

  const handleAddVariant = () => {
    if (safeVariants.length >= MAX_VARIANTS) {
      return;
    }

    if (typeof onAdd === "function") {
      onAdd();
    }
  };

  const handleAddAttribute = (variantId) => {
    const variant = safeVariants.find(
      (item) => item.id === variantId
    );

    if (!variant) return;

    const currentAttributes = Array.isArray(
      variant.attributes
    )
      ? variant.attributes
      : [];

    if (
      currentAttributes.length >=
      MAX_ATTRIBUTES_PER_VARIANT
    ) {
      return;
    }

    const nextAttributes = [
      ...currentAttributes,
      {
        id: `attribute-${Date.now()}-${Math.random()
          .toString(36)
          .slice(2, 8)}`,
        name: "",
        value: "",
      },
    ];

    onChange(
      variantId,
      "attributes",
      nextAttributes
    );
  };

  const handleRemoveAttribute = (
    variantId,
    attributeId
  ) => {
    const variant = safeVariants.find(
      (item) => item.id === variantId
    );

    if (!variant) return;

    const nextAttributes = (
      variant.attributes || []
    ).filter(
      (attribute) =>
        attribute.id !== attributeId
    );

    onChange(
      variantId,
      "attributes",
      nextAttributes
    );
  };

  const handleAttributeChange = (
    variantId,
    attributeId,
    field,
    value
  ) => {
    const variant = safeVariants.find(
      (item) => item.id === variantId
    );

    if (!variant) return;

    let nextValue = value;

    if (
      field === "name" &&
      nextValue.length >
        MAX_ATTRIBUTE_NAME_LENGTH
    ) {
      nextValue = nextValue.slice(
        0,
        MAX_ATTRIBUTE_NAME_LENGTH
      );
    }

    if (
      field === "value" &&
      nextValue.length >
        MAX_ATTRIBUTE_VALUE_LENGTH
    ) {
      nextValue = nextValue.slice(
        0,
        MAX_ATTRIBUTE_VALUE_LENGTH
      );
    }

    const nextAttributes = (
      variant.attributes || []
    ).map((attribute) =>
      attribute.id === attributeId
        ? {
            ...attribute,
            [field]: nextValue,
          }
        : attribute
    );

    onChange(
      variantId,
      "attributes",
      nextAttributes
    );

    if (
      typeof onAttributeChange === "function"
    ) {
      onAttributeChange(
        variantId,
        attributeId,
        field,
        nextValue
      );
    }
  };

  const getError = (path) => {
    return errors?.[path];
  };

  const getVariantAttributes = (variant) => {
    return Array.isArray(variant?.attributes)
      ? variant.attributes
      : [];
  };

  return (
    <section className="product-form-section product-variants-section">

      {/* =====================================================
          SECTION HEADER
      ====================================================== */}

      <div className="product-section-header">

        <div className="product-section-heading">

          <div className="product-section-number">
            4
          </div>

          <div className="product-section-heading-content">

            <h2>
              Variants
            </h2>

            <p>
              Create different versions of the
              same product such as size, color,
              storage, weight, pack size and more.
            </p>

          </div>

        </div>

        <div className="product-section-count">

          <div className="product-count-top">

            <i className="bi bi-layers" />

            <span>
              {safeVariants.length}
            </span>

            <small>
              / {MAX_VARIANTS}
            </small>

          </div>

          <small className="product-count-label" >
            Variants
          </small>

        </div>

      </div>

      {/* =====================================================
          INFO BANNER
      ====================================================== */}

      <div className="variants-info-box">

        <div className="variants-info-icon">
          <i className="bi bi-info-circle" />
        </div>

        <div className="variants-info-content">

          <strong>
            Universal Variant Support
          </strong>

          <p>
            Add variants for size, color, weight,
            storage, material, capacity, pack size
            or any custom product attribute.
          </p>

          <div className="variants-limit-info">

            <span>
              <i className="bi bi-layers" />
              Maximum {MAX_VARIANTS} variants
            </span>

            <span>
              <i className="bi bi-sliders" />
              Maximum{" "}
              {MAX_ATTRIBUTES_PER_VARIANT} attributes
              per variant
            </span>

          </div>

        </div>

      </div>

      {/* =====================================================
          LIMIT WARNING
      ====================================================== */}

      {safeVariants.length >= MAX_VARIANTS && (
        <div className="variants-limit-warning">

          <i className="bi bi-exclamation-triangle-fill" />

          <div>
            <strong>
              Variant limit reached
            </strong>

            <span>
              You can add up to {MAX_VARIANTS} variants
              for one product.
            </span>
          </div>

        </div>
      )}

      {/* =====================================================
          EMPTY STATE
      ====================================================== */}

      {safeVariants.length === 0 && (
        <div className="variants-empty-state">

          <div className="variants-empty-icon">
            <i className="bi bi-layers" />
          </div>

          <h3>
            No variants added
          </h3>

          <p>
            Add variants when your product has
            different sizes, colors, weights,
            capacities or other options.
          </p>

          <button
            type="button"
            className="add-variant-btn"
            onClick={handleAddVariant}
            disabled={
              safeVariants.length >=
              MAX_VARIANTS
            }
          >
            <i className="bi bi-plus-lg" />
            Add First Variant
          </button>

        </div>
      )}

      {/* =====================================================
          VARIANTS
      ====================================================== */}

      {safeVariants.map(
        (variant, variantIndex) => {

          const attributes =
            getVariantAttributes(variant);

          const nameError =
            getError(
              `variants.${variant.id}.name`
            );

          const priceError =
            getError(
              `variants.${variant.id}.price`
            );

          const stockError =
            getError(
              `variants.${variant.id}.stock`
            );

          return (
            <div
              className="variant-card"
              key={variant.id}
            >

              {/* =============================================
                  VARIANT HEADER
              ============================================== */}

              <div className="variant-card-header">

                <div className="variant-card-title">

                  <span className="variant-number">
                    {variantIndex + 1}
                  </span>

                  <div>

                    <h3>
                      Variant {variantIndex + 1}
                    </h3>

                    <span>
                      Product variation
                    </span>

                  </div>

                </div>

                <div className="variant-header-actions">

                  <span
                    className={`variant-active-badge ${
                      variant.active !== false
                        ? "active"
                        : "inactive"
                    }`}
                  >
                    <i
                      className={
                        variant.active !== false
                          ? "bi bi-check-circle-fill"
                          : "bi bi-pause-circle-fill"
                      }
                    />

                    {variant.active !== false
                      ? "Active"
                      : "Inactive"}
                  </span>

                  {safeVariants.length > 1 && (
                    <button
                      type="button"
                      className="remove-variant-btn"
                      onClick={() =>
                        onRemove(variant.id)
                      }
                    >
                      <i className="bi bi-trash3" />
                      Remove Variant
                    </button>
                  )}

                </div>

              </div>

              {/* =============================================
                  BASIC VARIANT INFORMATION
              ============================================== */}

              <div className="variant-grid">

                {/* Variant Name */}

                <div
                  className={`form-field ${
                    nameError
                      ? "has-error"
                      : ""
                  }`}
                >

                  <label htmlFor={`variant-name-${variant.id}`}>

                    Variant Name

                    <span className="required">
                      *
                    </span>

                  </label>

                  <div className="input-icon-wrapper">

                    <i className="bi bi-tag" />

                    <input
                      id={`variant-name-${variant.id}`}
                      type="text"
                      value={
                        variant.name || ""
                      }
                      placeholder="Example: Large / Black / 1L"
                      maxLength={
                        MAX_NAME_LENGTH
                      }
                      data-field={`variants.${variant.id}.name`}
                      onChange={(event) =>
                        onChange(
                          variant.id,
                          "name",
                          event.target.value
                        )
                      }
                    />

                  </div>

                  <div className="field-meta">

                    <small>
                      Required
                    </small>

                    <small>
                      {(variant.name || "")
                        .length}
                      /{MAX_NAME_LENGTH}
                    </small>

                  </div>

                  {nameError && (
                    <span className="field-error">
                      <i className="bi bi-exclamation-circle" />
                      {nameError}
                    </span>
                  )}

                </div>

                {/* SKU */}

                <div className="form-field">

                  <label htmlFor={`variant-sku-${variant.id}`}>
                    SKU / Variant Code
                  </label>

                  <div className="input-icon-wrapper">

                    <i className="bi bi-upc-scan" />

                    <input
                      id={`variant-sku-${variant.id}`}
                      type="text"
                      value={
                        variant.sku || ""
                      }
                      maxLength={
                        MAX_SKU_LENGTH
                      }
                      placeholder="Example: PROD-BLK-L"
                      onChange={(event) =>
                        onChange(
                          variant.id,
                          "sku",
                          event.target.value
                        )
                      }
                    />

                  </div>

                  <div className="field-meta">

                    <small>
                      Optional
                    </small>

                    <small>
                      {(variant.sku || "")
                        .length}
                      /{MAX_SKU_LENGTH}
                    </small>

                  </div>

                </div>

                {/* Price */}

                <div
                  className={`form-field ${
                    priceError
                      ? "has-error"
                      : ""
                  }`}
                >

                  <label htmlFor={`variant-price-${variant.id}`}>

                    Price

                    <span className="required">
                      *
                    </span>

                  </label>

                  <div className="input-icon-wrapper">

                    <span className="currency-symbol">
                      ₹
                    </span>

                    <input
                      id={`variant-price-${variant.id}`}
                      type="number"
                      min="0"
                      max={MAX_PRICE}
                      step="0.01"
                      value={
                        variant.price ?? ""
                      }
                      placeholder="0.00"
                      data-field={`variants.${variant.id}.price`}
                      onChange={(event) =>
                        onChange(
                          variant.id,
                          "price",
                          event.target.value
                        )
                      }
                    />

                  </div>

                  <div className="field-meta">

                    <small>
                      ₹0 – ₹
                      {MAX_PRICE.toLocaleString(
                        "en-IN"
                      )}
                    </small>

                  </div>

                  {priceError && (
                    <span className="field-error">
                      <i className="bi bi-exclamation-circle" />
                      {priceError}
                    </span>
                  )}

                </div>

                {/* Stock */}

                <div
                  className={`form-field ${
                    stockError
                      ? "has-error"
                      : ""
                  }`}
                >

                  <label htmlFor={`variant-stock-${variant.id}`}>

                    Stock Quantity

                    <span className="required">
                      *
                    </span>

                  </label>

                  <div className="input-icon-wrapper">

                    <i className="bi bi-box-seam" />

                    <input
                      id={`variant-stock-${variant.id}`}
                      type="number"
                      min="0"
                      max={MAX_STOCK}
                      step="1"
                      value={
                        variant.stock ?? ""
                      }
                      placeholder="0"
                      data-field={`variants.${variant.id}.stock`}
                      onChange={(event) =>
                        onChange(
                          variant.id,
                          "stock",
                          event.target.value
                        )
                      }
                    />

                  </div>

                  <div className="field-meta">

                    <small>
                      0 –{" "}
                      {MAX_STOCK.toLocaleString(
                        "en-IN"
                      )}
                    </small>

                  </div>

                  {stockError && (
                    <span className="field-error">
                      <i className="bi bi-exclamation-circle" />
                      {stockError}
                    </span>
                  )}

                </div>

              </div>

              {/* =================================================
                  VARIANT ATTRIBUTES
              ================================================== */}

              <div className="variant-attributes">

                <div className="variant-subsection-header">

                  <div>

                    <h4>
                      <i className="bi bi-sliders" />
                      Variant Attributes
                    </h4>

                    <p>
                      Define properties such as
                      Color, Size, Weight, Storage,
                      Material or any custom attribute.
                    </p>

                  </div>

                  <div className="attribute-header-actions">

                    <span className="attribute-count">
                      {attributes.length}/
                      {MAX_ATTRIBUTES_PER_VARIANT}
                    </span>

                    <button
                      type="button"
                      className="add-attribute-btn"
                      onClick={() =>
                        handleAddAttribute(
                          variant.id
                        )
                      }
                      disabled={
                        attributes.length >=
                        MAX_ATTRIBUTES_PER_VARIANT
                      }
                    >
                      <i className="bi bi-plus-lg" />
                      Add Attribute
                    </button>

                  </div>

                </div>

                {attributes.length >=
                  MAX_ATTRIBUTES_PER_VARIANT && (
                  <div className="attribute-limit-warning">

                    <i className="bi bi-info-circle-fill" />

                    Maximum{" "}
                    {MAX_ATTRIBUTES_PER_VARIANT}{" "}
                    attributes are allowed for
                    this variant.

                  </div>
                )}

                {/* Attribute Rows */}

                {attributes.length === 0 ? (
                  <div className="attribute-empty">

                    <i className="bi bi-sliders" />

                    <span>
                      No attributes added.
                      Add one if this variant
                      needs additional properties.
                    </span>

                  </div>
                ) : (
                  <div className="attribute-list">

                    {attributes.map(
                      (
                        attribute,
                        attributeIndex
                      ) => {

                        const attributeNameError =
                          getError(
                            `variants.${variant.id}.attributes.${attribute.id}.name`
                          );

                        const attributeValueError =
                          getError(
                            `variants.${variant.id}.attributes.${attribute.id}.value`
                          );

                        return (
                          <div
                            className="attribute-row"
                            key={
                              attribute.id ||
                              attributeIndex
                            }
                          >

                            <div className="attribute-index">
                              {attributeIndex + 1}
                            </div>

                            <div
                              className={`attribute-field ${
                                attributeNameError
                                  ? "has-error"
                                  : ""
                              }`}
                            >

                              <label>

                                Attribute Name

                                <span className="required">
                                  *
                                </span>

                              </label>

                              <input
                                type="text"
                                value={
                                  attribute.name ||
                                  ""
                                }
                                maxLength={
                                  MAX_ATTRIBUTE_NAME_LENGTH
                                }
                                placeholder="Color, Size, Weight..."
                                onChange={(event) =>
                                  handleAttributeChange(
                                    variant.id,
                                    attribute.id,
                                    "name",
                                    event.target
                                      .value
                                  )
                                }
                              />

                              <div className="attribute-meta">
                                {
                                  (
                                    attribute.name ||
                                    ""
                                  ).length
                                }
                                /
                                {
                                  MAX_ATTRIBUTE_NAME_LENGTH
                                }
                              </div>

                              {attributeNameError && (
                                <span className="field-error">
                                  <i className="bi bi-exclamation-circle" />
                                  {
                                    attributeNameError
                                  }
                                </span>
                              )}

                            </div>

                            <div
                              className={`attribute-field ${
                                attributeValueError
                                  ? "has-error"
                                  : ""
                              }`}
                            >

                              <label>

                                Attribute Value

                                <span className="required">
                                  *
                                </span>

                              </label>

                              <input
                                type="text"
                                value={
                                  attribute.value ||
                                  ""
                                }
                                maxLength={
                                  MAX_ATTRIBUTE_VALUE_LENGTH
                                }
                                placeholder="Black, Large, 1kg..."
                                onChange={(event) =>
                                  handleAttributeChange(
                                    variant.id,
                                    attribute.id,
                                    "value",
                                    event.target
                                      .value
                                  )
                                }
                              />

                              <div className="attribute-meta">
                                {
                                  (
                                    attribute.value ||
                                    ""
                                  ).length
                                }
                                /
                                {
                                  MAX_ATTRIBUTE_VALUE_LENGTH
                                }
                              </div>

                              {attributeValueError && (
                                <span className="field-error">
                                  <i className="bi bi-exclamation-circle" />
                                  {
                                    attributeValueError
                                  }
                                </span>
                              )}

                            </div>

                            <button
                              type="button"
                              className="remove-attribute-btn"
                              onClick={() =>
                                handleRemoveAttribute(
                                  variant.id,
                                  attribute.id
                                )
                              }
                              title="Remove attribute"
                              aria-label="Remove attribute"
                            >
                              <i className="bi bi-trash3" />
                            </button>

                          </div>
                        );
                      }
                    )}

                  </div>
                )}

              </div>

              {/* =================================================
                  VARIANT FOOTER
              ================================================== */}

              <div className="variant-footer">

                <label className="variant-status-control">

                  <input
                    type="checkbox"
                    checked={
                      variant.active !== false
                    }
                    onChange={(event) =>
                      onChange(
                        variant.id,
                        "active",
                        event.target.checked
                      )
                    }
                  />

                  <span className="custom-checkbox">
                    <i className="bi bi-check" />
                  </span>

                  <span>
                    Variant Available
                  </span>

                </label>

                <span className="variant-footer-note">

                  <i className="bi bi-check-circle" />

                  This variant can be purchased

                </span>

              </div>

            </div>
          );
        }
      )}

      {/* =====================================================
          ADD VARIANT
      ====================================================== */}

      {safeVariants.length > 0 && (
        <div className="add-variant-wrapper">

          <button
            type="button"
            className="add-variant-main-btn"
            onClick={handleAddVariant}
            disabled={
              safeVariants.length >=
              MAX_VARIANTS
            }
          >

            <span className="add-variant-icon">
              <i className="bi bi-plus-lg" />
            </span>

            <span>

              <strong>
                Add Variant
              </strong>

              <small>
                {safeVariants.length >=
                MAX_VARIANTS
                  ? "Maximum limit reached"
                  : "Add another product variation"}
              </small>

            </span>

          </button>

          <div className="unlimited-variants-note">

            <i
              className={
                safeVariants.length >=
                MAX_VARIANTS
                  ? "bi bi-exclamation-circle"
                  : "bi bi-shield-check"
              }
            />

            {safeVariants.length >=
            MAX_VARIANTS
              ? `Limit: ${MAX_VARIANTS} variants`
              : `${MAX_VARIANTS - safeVariants.length} variant slots remaining`}

          </div>

        </div>
      )}

    </section>
  );
};

export default ProductVariants;