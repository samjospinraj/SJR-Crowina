
import React from "react";

import "../../../styles/product/ProductVariants.css";

const ProductVariants = ({
    variants = [],
    selectedVariant = 0,
    onVariantChange,
}) => {
    /* =====================================================
       NO VARIANTS
    ===================================================== */

    if (!Array.isArray(variants) || variants.length === 0) {
        return null;
    }

    /* =====================================================
       RENDER
    ===================================================== */

    return (
        <div className="product-variants-section">

            {/* TITLE */}

            <div className="product-variants-header">
                <h4>SELECT OPTION</h4>
            </div>

            {/* VARIANT LIST */}

            <div className="product-variants-list">

                {variants.map((variant, index) => {

                    const variantName =
                        variant?.name || `Option ${index + 1}`;

                    const variantPrice =
                        Number(variant?.price) || 0;

                    const isSelected =
                        selectedVariant === index;

                    return (
                        <button
                            key={`${variantName}-${index}`}
                            type="button"
                            className={`product-variant-card ${
                                isSelected
                                    ? "selected"
                                    : ""
                            }`}
                            onClick={() => {
                                if (
                                    typeof onVariantChange ===
                                    "function"
                                ) {
                                    onVariantChange(index);
                                }
                            }}
                            aria-pressed={isSelected}
                        >

                            {/* VARIANT NAME */}

                            <span className="product-variant-name">
                                {variantName}
                            </span>

                            {/* VARIANT PRICE */}

                            <span className="product-variant-price">
                                ₹{variantPrice.toFixed(2)}
                            </span>

                            {/* SELECTED ICON */}

                            {isSelected && (
                                <span
                                    className="product-variant-check"
                                    aria-hidden="true"
                                >
                                    ✓
                                </span>
                            )}

                        </button>
                    );
                })}

            </div>
        </div>
    );
};

export default ProductVariants;

