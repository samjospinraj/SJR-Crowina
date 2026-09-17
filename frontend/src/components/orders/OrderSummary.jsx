import React from "react";
import "bootstrap-icons/font/bootstrap-icons.css";
import "../../styles/orders/OrderSummary.css";

/* =====================================================
   HELPERS
===================================================== */

const toNumber = (value) => {
    const number = Number(value);

    return Number.isFinite(number)
        ? number
        : 0;
};

const formatPrice = (value) => {
    return `₹${toNumber(value).toLocaleString(
        "en-IN",
        {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        }
    )}`;
};

/* =====================================================
   COMPONENT
===================================================== */

const OrderSummary = ({
    subtotal = 0,

    deliveryFee,
    deliveryCharge,

    discount = 0,
    couponDiscount = 0,

    tax = 0,

    total,
}) => {
    const safeSubtotal =
        Math.max(
            0,
            toNumber(subtotal)
        );

    const safeDelivery =
        Math.max(
            0,
            toNumber(
                deliveryFee ??
                    deliveryCharge ??
                    0
            )
        );

    const safeDiscount =
        Math.max(
            0,
            toNumber(discount)
        );

    const safeCoupon =
        Math.max(
            0,
            toNumber(
                couponDiscount
            )
        );

    const safeTax =
        Math.max(
            0,
            toNumber(tax)
        );

    const calculatedTotal =
        safeSubtotal +
        safeDelivery +
        safeTax -
        safeDiscount -
        safeCoupon;

    const finalTotal =
        total !== undefined &&
        total !== null
            ? Math.max(
                  0,
                  toNumber(total)
              )
            : Math.max(
                  0,
                  calculatedTotal
              );

    const totalSavings =
        safeDiscount +
        safeCoupon;

    return (
        <section
            className="order-summary-card"
            aria-label="Order summary"
        >
            {/* HEADER */}

            <header className="order-summary-header">

                <div className="order-summary-title">

                    <span className="order-summary-label">
                        PAYMENT
                    </span>

                    <h3>
                        Order Summary
                    </h3>

                </div>

                <div className="order-summary-icon">
                    <i className="bi bi-receipt-cutoff" />
                </div>

            </header>

            {/* LIST */}

            <div className="summary-list">

                {/* SUBTOTAL */}

                <div className="summary-row">
                    <span>
                        Subtotal
                    </span>

                    <strong>
                        {formatPrice(
                            safeSubtotal
                        )}
                    </strong>
                </div>

                {/* DELIVERY */}

                <div className="summary-row">

                    <span>
                        Delivery Fee
                    </span>

                    <strong
                        className={
                            safeDelivery === 0
                                ? "free"
                                : ""
                        }
                    >
                        {safeDelivery ===
                        0
                            ? "FREE"
                            : formatPrice(
                                  safeDelivery
                              )}
                    </strong>

                </div>

                {/* TAX */}

                {safeTax > 0 && (
                    <div className="summary-row">

                        <span>
                            Tax
                        </span>

                        <strong>
                            {formatPrice(
                                safeTax
                            )}
                        </strong>

                    </div>
                )}

                {/* DISCOUNT */}

                {safeDiscount > 0 && (
                    <div className="summary-row discount">

                        <span>
                            <i className="bi bi-tag-fill" />
                            Discount
                        </span>

                        <strong>
                            -
                            {formatPrice(
                                safeDiscount
                            )}
                        </strong>

                    </div>
                )}

                {/* COUPON */}

                {safeCoupon > 0 && (
                    <div className="summary-row discount">

                        <span>
                            <i className="bi bi-ticket-perforated-fill" />
                            Coupon
                        </span>

                        <strong>
                            -
                            {formatPrice(
                                safeCoupon
                            )}
                        </strong>

                    </div>
                )}

                {/* SAVINGS */}

                {totalSavings > 0 && (
                    <div className="discount-message">

                        <i className="bi bi-check-circle-fill" />

                        <span>
                            You saved{" "}
                            <strong>
                                {formatPrice(
                                    totalSavings
                                )}
                            </strong>
                        </span>

                    </div>
                )}

                <div className="summary-divider" />

                {/* TOTAL */}

                <div className="summary-row total">

                    <div className="summary-total-label">

                        <span>
                            Total
                        </span>

                        <small>
                            Inclusive of all charges
                        </small>

                    </div>

                    <strong className="summary-final-total">
                        {formatPrice(
                            finalTotal
                        )}
                    </strong>

                </div>

            </div>

            {/* SECURE */}

            <div className="summary-secure">

                <div className="summary-secure-icon">
                    <i className="bi bi-shield-check" />
                </div>

                <div className="summary-secure-content">

                    <strong>
                        Secure Payment
                    </strong>

                    <span>
                        Your payment information
                        is encrypted and protected.
                    </span>

                </div>

            </div>

        </section>
    );
};

export default OrderSummary;