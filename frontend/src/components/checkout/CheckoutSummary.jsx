import React, {
    useMemo,
} from "react";

import "bootstrap-icons/font/bootstrap-icons.css";
import "../../styles/checkout/CheckoutSummary.css";


const PLACEHOLDER_IMAGE =
    "/images/product-placeholder.png";


/* =====================================================
   HELPERS
===================================================== */

const safeNumber = (value) => {

    const number =
        Number(value);

    return Number.isFinite(number)
        ? number
        : 0;
};


const formatPrice = (value) =>
    safeNumber(value).toLocaleString(
        "en-IN",
        {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        }
    );


const getProductId = (
    product,
    index
) =>
    String(
        product?.id ||
        product?._id ||
        product?.productId ||
        `product-${index}`
    );


const getImage = (product) =>
    product?.image ||
    product?.mainImage ||
    product?.productImage ||
    product?.thumbnail ||
    product?.images?.[0] ||
    PLACEHOLDER_IMAGE;


const getName = (product) =>
    product?.name ||
    product?.title ||
    product?.productName ||
    "Product";


const getPrice = (product) =>
    Math.max(
        0,
        safeNumber(
            product?.finalPrice ??
            product?.salePrice ??
            product?.sellingPrice ??
            product?.price ??
            0
        )
    );


const getQuantity = (product) => {

    const quantity =
        Math.floor(
            safeNumber(
                product?.quantity
            )
        );

    return quantity > 0
        ? quantity
        : 1;
};


const getVariant = (product) =>
    String(
        product?.variant ??
        product?.selectedVariant ??
        product?.size ??
        product?.selectedSize ??
        ""
    ).trim();


/* =====================================================
   COMPONENT
===================================================== */

const CheckoutSummary = ({
    products = [],
    deliveryCharge = 0,
    discount = 0,
    couponCode = "",
    couponDiscount = 0,
    onRemoveItem,
    onCouponChange,
    onApplyCoupon,
}) => {

    const safeProducts =
        useMemo(
            () =>
                Array.isArray(products)
                    ? products
                    : [],
            [products]
        );


    const itemCount =
        useMemo(
            () =>
                safeProducts.reduce(
                    (
                        total,
                        product
                    ) =>
                        total +
                        getQuantity(
                            product
                        ),
                    0
                ),
            [safeProducts]
        );


    const subtotal =
        useMemo(
            () =>
                safeProducts.reduce(
                    (
                        total,
                        product
                    ) =>
                        total +
                        getPrice(product) *
                        getQuantity(product),
                    0
                ),
            [safeProducts]
        );


    const safeDelivery =
        Math.max(
            0,
            safeNumber(
                deliveryCharge
            )
        );


    const safeDiscount =
        Math.min(
            subtotal,
            Math.max(
                0,
                safeNumber(discount)
            )
        );


    const safeCoupon =
        Math.min(
            Math.max(
                0,
                subtotal - safeDiscount
            ),
            Math.max(
                0,
                safeNumber(
                    couponDiscount
                )
            )
        );


    const total =
        Math.max(
            0,
            subtotal +
            safeDelivery -
            safeDiscount -
            safeCoupon
        );


    const hasCoupon =
        couponCode.trim().length > 0;


    const handleCoupon =
        () => {

            if (
                !hasCoupon ||
                typeof onApplyCoupon !==
                "function"
            ) {
                return;
            }


            onApplyCoupon(
                couponCode
                    .trim()
                    .toUpperCase()
            );

        };


    return (
        <aside
            className="checkout-summary"
            aria-labelledby="checkout-summary-title"
        >

            {/* HEADER */}

            <header className="checkout-summary-header">

                <div className="checkout-summary-heading">

                    <div
                        className="checkout-summary-icon"
                        aria-hidden="true"
                    >
                        <i className="bi bi-bag-check-fill" />
                    </div>

                    <div>

                        <h2 id="checkout-summary-title">
                            Order Summary
                        </h2>

                        <span>
                            {itemCount}{" "}
                            {itemCount === 1
                                ? "item"
                                : "items"}
                        </span>

                    </div>

                </div>

            </header>


            {/* PRODUCTS */}

            <div className="checkout-summary-products">

                {safeProducts.length === 0 ? (

                    <div className="summary-empty">

                        <i className="bi bi-cart-x" />

                        <strong>
                            Your cart is empty
                        </strong>

                        <p>
                            Add products to continue.
                        </p>

                    </div>

                ) : (

                    safeProducts.map(
                        (
                            product,
                            index
                        ) => {

                            const id =
                                getProductId(
                                    product,
                                    index
                                );

                            const price =
                                getPrice(
                                    product
                                );

                            const quantity =
                                getQuantity(
                                    product
                                );

                            const variant =
                                getVariant(
                                    product
                                );

                            return (
                                <article
                                    className="summary-product"
                                    key={
                                        `${id}-${variant}-${index}`
                                    }
                                >

                                    <div className="summary-product-image">

                                        <img
                                            src={getImage(
                                                product
                                            )}
                                            alt={getName(
                                                product
                                            )}
                                            loading="lazy"
                                            onError={(
                                                event
                                            ) => {

                                                event.currentTarget.src =
                                                    PLACEHOLDER_IMAGE;

                                            }}
                                        />

                                        <span className="summary-product-qty">
                                            {quantity}
                                        </span>

                                    </div>


                                    <div className="summary-product-info">

                                        <h3>
                                            {getName(
                                                product
                                            )}
                                        </h3>


                                        {variant && (
                                            <span className="summary-product-variant">
                                                {variant}
                                            </span>
                                        )}


                                        <span className="summary-product-unit-price">
                                            ₹
                                            {formatPrice(
                                                price
                                            )}{" "}
                                            × {quantity}
                                        </span>

                                    </div>


                                    <div className="summary-product-right">

                                        <strong>
                                            ₹
                                            {formatPrice(
                                                price *
                                                quantity
                                            )}
                                        </strong>


                                        {typeof onRemoveItem ===
                                            "function" && (
                                            <button
                                                type="button"
                                                className="summary-product-remove"
                                                onClick={() =>
                                                    onRemoveItem(
                                                        id,
                                                        variant
                                                    )
                                                }
                                                aria-label={`Remove ${getName(product)}`}
                                            >
                                                <i className="bi bi-trash3" />
                                            </button>
                                        )}

                                    </div>

                                </article>
                            );

                        }
                    )

                )}

            </div>


            {/* COUPON */}

            <section className="summary-coupon-section">

                <div className="summary-coupon-title">

                    <i className="bi bi-ticket-perforated-fill" />

                    <div>

                        <strong>
                            Have a coupon?
                        </strong>

                        <span>
                            Enter your promo code
                        </span>

                    </div>

                </div>


                <div className="summary-coupon-area">

                    <input
                        type="text"
                        value={couponCode}
                        placeholder="Coupon Code"
                        maxLength={30}
                        onChange={(event) =>
                            onCouponChange?.(
                                event.target.value
                            )
                        }
                        onKeyDown={(event) => {

                            if (
                                event.key ===
                                "Enter"
                            ) {

                                handleCoupon();

                            }

                        }}
                    />


                    <button
                        type="button"
                        onClick={handleCoupon}
                        disabled={!hasCoupon}
                    >
                        Apply
                    </button>

                </div>

            </section>


            {/* PRICE DETAILS */}

            <div className="checkout-summary-prices">

                <div className="summary-price-row">

                    <span>
                        Subtotal
                    </span>

                    <strong>
                        ₹{formatPrice(subtotal)}
                    </strong>

                </div>


                {safeDiscount > 0 && (
                    <div className="summary-price-row summary-discount">

                        <span>
                            Discount
                        </span>

                        <strong>
                            -₹
                            {formatPrice(
                                safeDiscount
                            )}
                        </strong>

                    </div>
                )}


                {safeCoupon > 0 && (
                    <div className="summary-price-row summary-discount">

                        <span>
                            Coupon
                        </span>

                        <strong>
                            -₹
                            {formatPrice(
                                safeCoupon
                            )}
                        </strong>

                    </div>
                )}


                <div className="summary-price-row">

                    <span>
                        Delivery
                    </span>

                    <strong
                        className={
                            safeDelivery === 0
                                ? "free-delivery"
                                : ""
                        }
                    >
                        {safeDelivery === 0
                            ? "FREE"
                            : `₹${formatPrice(
                                safeDelivery
                            )}`}
                    </strong>

                </div>


                <div className="summary-divider" />


                <div className="summary-total-row">

                    <div>

                        <span>
                            Total
                        </span>

                        <small>
                            Inclusive of all charges
                        </small>

                    </div>


                    <strong>
                        ₹{formatPrice(total)}
                    </strong>

                </div>

            </div>


            {/* SECURITY */}

            <div className="checkout-summary-security">

                <div className="security-icon">
                    <i className="bi bi-shield-lock-fill" />
                </div>

                <div>

                    <strong>
                        Secure Checkout
                    </strong>

                    <p>
                        Your payment and personal
                        information are protected.
                    </p>

                </div>

            </div>

        </aside>
    );
};


export default CheckoutSummary;