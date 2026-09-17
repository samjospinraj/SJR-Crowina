
import React, { useMemo } from "react";
import "../../../styles/product/ProductPrice.css";

const ProductPrice = ({
    product,
    selectedVariant,
    onVariantChange,
}) => {
    if (!product) {
        return null;
    }

    /* =========================================================
       SELECTED PRICE
    ========================================================= */

    const currentPrice = useMemo(() => {
        if (selectedVariant?.price) {
            return selectedVariant.price;
        }

        return product.price || 0;
    }, [product.price, selectedVariant]);

    /* =========================================================
       OLD PRICE
    ========================================================= */

    const oldPrice = useMemo(() => {
        if (selectedVariant?.price && product.oldPrice) {
            const variantDifference =
                selectedVariant.price - product.price;

            return Math.max(
                selectedVariant.price + variantDifference,
                product.oldPrice
            );
        }

        return product.oldPrice || 0;
    }, [
        product.oldPrice,
        product.price,
        selectedVariant,
    ]);

    /* =========================================================
       DISCOUNT
    ========================================================= */

    const discount = useMemo(() => {
        if (!oldPrice || oldPrice <= currentPrice) {
            return 0;
        }

        return Math.round(
            ((oldPrice - currentPrice) / oldPrice) * 100
        );
    }, [oldPrice, currentPrice]);

    /* =========================================================
       RATING
    ========================================================= */

    const rating = Number(product.rating || 0);
    const reviewCount = Number(product.reviewCount || 0);

    /* =========================================================
       STOCK
    ========================================================= */

    const stock = Number(product.stack || 0);

    const stockStatus =
        stock === 0
            ? "Out of Stock"
            : stock <= 5
            ? `Only ${stock} left`
            : "In Stock";

    return (
        <div className="product-price">

            {/* =================================================
                PRODUCT NAME
            ================================================= */}

            <div className="product-price-header">

                <h1 className="product-price-title">
                    {product.name}
                </h1>

                {product.badge && (
                    <span className="product-badge">
                        {product.badge}
                    </span>
                )}

            </div>

            {/* =================================================
                RATING
            ================================================= */}

            <div className="product-rating-row">

                <div className="product-rating">

                    <span className="rating-star">
                        ★
                    </span>

                    <span className="rating-value">
                        {rating.toFixed(1)}
                    </span>

                </div>

                <span className="rating-divider">
                    |
                </span>

                <span className="review-count">
                    {reviewCount} Reviews
                </span>

            </div>

            {/* =================================================
                PRICE
            ================================================= */}

            <div className="price-section">

                <span className="current-price">
                    ₹{currentPrice.toLocaleString("en-IN")}
                </span>

                {oldPrice > currentPrice && (
                    <span className="old-price">
                        ₹{oldPrice.toLocaleString("en-IN")}
                    </span>
                )}

                {discount > 0 && (
                    <span className="discount-badge">
                        {discount}% OFF
                    </span>
                )}

            </div>

            {/* =================================================
                TAX / PRICE NOTE
            ================================================= */}

            <p className="price-note">
                Inclusive of applicable taxes
            </p>

            {/* =================================================
                VARIANTS
            ================================================= */}

            {product.variants?.length > 0 && (
                <div className="product-variants">

                    <div className="variant-heading">
                        <span>
                            Select Option
                        </span>

                        {selectedVariant && (
                            <strong>
                                {selectedVariant.name}
                            </strong>
                        )}
                    </div>

                    <div className="variant-list">

                        {product.variants.map(
                            (variant, index) => {

                                const isSelected =
                                    selectedVariant?.name ===
                                    variant.name;

                                return (
                                    <button
                                        key={`${variant.name}-${index}`}
                                        type="button"
                                        className={`variant-button ${
                                            isSelected
                                                ? "active"
                                                : ""
                                        }`}
                                        onClick={() =>
                                            onVariantChange?.(
                                                variant
                                            )
                                        }
                                    >
                                        <span className="variant-name">
                                            {variant.name}
                                        </span>

                                        <span className="variant-price">
                                            ₹
                                            {Number(
                                                variant.price
                                            ).toLocaleString(
                                                "en-IN"
                                            )}
                                        </span>
                                    </button>
                                );
                            }
                        )}

                    </div>
                </div>
            )}

            {/* =================================================
                STOCK
            ================================================= */}

            <div
                className={`product-stock ${
                    stock === 0
                        ? "out-of-stock"
                        : stock <= 5
                        ? "low-stock"
                        : "available-stock"
                }`}
            >
                <span className="stock-dot" />

                <span>
                    {stockStatus}
                </span>
            </div>

            {/* =================================================
                SELLER
            ================================================= */}

            <div className="product-seller">

                <div className="seller-label">
                    Sold by
                </div>

                <div className="seller-details">

                    <strong>
                        {product.sellerInfo?.name ||
                            product.seller ||
                            "Trusted Seller"}
                    </strong>

                    {product.sellerInfo?.verified && (
                        <span className="seller-verified">
                            ✓ Verified
                        </span>
                    )}

                </div>

                {product.sellerInfo?.location && (
                    <div className="seller-location">
                        📍 {product.sellerInfo.location}
                    </div>
                )}

            </div>

            {/* =================================================
                DELIVERY
            ================================================= */}

            {product.shipping && (
                <div className="product-delivery">

                    <div className="delivery-title">
                        Delivery
                    </div>

                    <div className="delivery-info">

                        <span className="delivery-icon">
                            🚚
                        </span>

                        <div>

                            <strong>
                                {product.shipping.delivery ||
                                    "Standard delivery"}
                            </strong>

                            {product.shipping.freeShipping && (
                                <span className="free-shipping">
                                    Free Shipping
                                </span>
                            )}

                        </div>

                    </div>

                </div>
            )}

        </div>
    );
};

export default ProductPrice;
