import React from "react";
import "bootstrap-icons/font/bootstrap-icons.css";
import "../../styles/orders/TrackingStatus.css";

/* =====================================================
   STATUS CONFIG
===================================================== */

const STATUS_CONFIG = {
    pending: {
        label: "Order Pending",
        title: "Order Pending",
        description:
            "Your order has been received and is waiting for confirmation.",
        icon: "bi-hourglass-split",
        step: 1,
    },

    placed: {
        label: "Order Placed",
        title: "Order Successfully Placed",
        description:
            "Your order has been placed successfully and is waiting for confirmation.",
        icon: "bi-bag-check-fill",
        step: 1,
    },

    created: {
        label: "Order Placed",
        title: "Order Successfully Placed",
        description:
            "Your order has been placed successfully and is waiting for confirmation.",
        icon: "bi-bag-check-fill",
        step: 1,
    },

    confirmed: {
        label: "Order Confirmed",
        title: "Order Confirmed",
        description:
            "Your order has been confirmed and is being prepared.",
        icon: "bi-patch-check-fill",
        step: 2,
    },

    processing: {
        label: "Processing",
        title: "Preparing Your Order",
        description:
            "The seller is currently preparing your items.",
        icon: "bi-box-seam-fill",
        step: 3,
    },

    packed: {
        label: "Packed",
        title: "Order Packed",
        description:
            "Your order has been packed and is ready for dispatch.",
        icon: "bi-box-fill",
        step: 4,
    },

    shipped: {
        label: "Shipped",
        title: "Order Shipped",
        description:
            "Your order has left the seller and is on its way.",
        icon: "bi-truck",
        step: 5,
    },

    out_for_delivery: {
        label: "Out for Delivery",
        title: "Out for Delivery",
        description:
            "Your order is with the delivery partner and will arrive soon.",
        icon: "bi-bicycle",
        step: 6,
    },

    delivered: {
        label: "Delivered",
        title: "Order Delivered",
        description:
            "Your order has been successfully delivered.",
        icon: "bi-house-check-fill",
        step: 7,
    },

    cancelled: {
        label: "Cancelled",
        title: "Order Cancelled",
        description:
            "This order has been cancelled and will not be delivered.",
        icon: "bi-x-circle-fill",
        step: 0,
    },

    canceled: {
        label: "Cancelled",
        title: "Order Cancelled",
        description:
            "This order has been cancelled and will not be delivered.",
        icon: "bi-x-circle-fill",
        step: 0,
    },

    partially_cancelled: {
        label: "Partially Cancelled",
        title: "Order Partially Cancelled",
        description:
            "Some products in this order were cancelled. The remaining products will continue through delivery.",
        icon: "bi-exclamation-circle-fill",
        step: 3,
    },

    failed: {
        label: "Delivery Failed",
        title: "Delivery Failed",
        description:
            "We were unable to complete delivery of this order.",
        icon: "bi-exclamation-triangle-fill",
        step: 0,
    },

    returned: {
        label: "Returned",
        title: "Order Returned",
        description:
            "This order has been returned.",
        icon: "bi-arrow-return-left",
        step: 0,
    },
};

/* =====================================================
   STATUS NORMALIZER
===================================================== */

const normalizeStatus = (status) => {
    const value = String(status || "pending")
        .trim()
        .toLowerCase()
        .replace(/[\s-]+/g, "_");

    if (STATUS_CONFIG[value]) {
        return value;
    }

    const aliases = {
        new: "placed",

        order_placed: "placed",
        orderplaced: "placed",

        confirm: "confirmed",
        order_confirmed: "confirmed",
        orderconfirmed: "confirmed",

        preparing: "processing",
        process: "processing",
        packing: "processing",
        processing_order: "processing",

        ready_to_ship: "packed",
        readytoship: "packed",

        shipping: "shipped",
        in_transit: "shipped",
        intransit: "shipped",

        outfordelivery: "out_for_delivery",

        complete: "delivered",
        completed: "delivered",

        canceled_order: "cancelled",
        cancel: "cancelled",

        partial_cancelled: "partially_cancelled",
        partial_canceled: "partially_cancelled",
        partially_canceled: "partially_cancelled",
        partial_cancel: "partially_cancelled",

        delivery_failed: "failed",
        deliveryfailed: "failed",

        return: "returned",
    };

    return aliases[value] || "pending";
};

/* =====================================================
   DATE FORMAT
===================================================== */

const formatDate = (date) => {
    if (!date) {
        return "Today";
    }

    const parsed = new Date(date);

    if (Number.isNaN(parsed.getTime())) {
        return "Date unavailable";
    }

    return parsed.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
    });
};

/* =====================================================
   TIME FORMAT
===================================================== */

const formatTime = (date) => {
    if (!date) {
        return "";
    }

    const parsed = new Date(date);

    if (Number.isNaN(parsed.getTime())) {
        return "";
    }

    return parsed.toLocaleTimeString("en-IN", {
        hour: "numeric",
        minute: "2-digit",
    });
};

/* =====================================================
   COMPONENT
===================================================== */

const TrackingStatus = ({
    status = "pending",
    title = "",
    description = "",
    createdAt,
    updatedAt,
    showProgress = true,
}) => {
    /* =================================================
       NORMALIZE
    ================================================= */

    const normalizedStatus = normalizeStatus(status);

    const currentStatus =
        STATUS_CONFIG[normalizedStatus] ||
        STATUS_CONFIG.pending;

    /* =================================================
       DISPLAY CONTENT
    ================================================= */

    const displayTitle =
        typeof title === "string" &&
        title.trim()
            ? title.trim()
            : currentStatus.title;

    const displayDescription =
        typeof description === "string" &&
        description.trim()
            ? description.trim()
            : currentStatus.description;

    /* =================================================
       SPECIAL STATES
    ================================================= */

    const isCancelled =
        normalizedStatus === "cancelled" ||
        normalizedStatus === "canceled";

    const isPartiallyCancelled =
        normalizedStatus === "partially_cancelled";

    const isFailed =
        normalizedStatus === "failed";

    const isReturned =
        normalizedStatus === "returned";

    const isDelivered =
        normalizedStatus === "delivered";

    const isSpecialState =
        isCancelled ||
        isPartiallyCancelled ||
        isFailed ||
        isReturned;

    /* =================================================
       PROGRESS
    ================================================= */

    const totalSteps = 7;

    let progressPercentage = 0;

    if (!isSpecialState) {
        if (isDelivered) {
            progressPercentage = 100;
        } else {
            progressPercentage =
                ((currentStatus.step - 1) /
                    (totalSteps - 1)) *
                100;
        }
    }

    const roundedProgress = Math.round(
        Math.min(
            100,
            Math.max(0, progressPercentage)
        )
    );

    /* =================================================
       DATES
    ================================================= */

    const orderDate = formatDate(createdAt);

    const lastUpdated =
        updatedAt || createdAt;

    const updateDate =
        formatDate(lastUpdated);

    const updateTime =
        formatTime(lastUpdated);

    /* =================================================
       CSS CLASS
    ================================================= */

    const statusClass =
        `tracking-status-${normalizedStatus}`;

    /* =================================================
       PROGRESS STEPS
    ================================================= */

    const progressSteps = [
        {
            label: "Placed",
            step: 1,
        },
        {
            label: "Confirmed",
            step: 2,
        },
        {
            label: "Preparing",
            step: 3,
        },
        {
            label: "Packed",
            step: 4,
        },
        {
            label: "Shipped",
            step: 5,
        },
        {
            label: "Out for Delivery",
            step: 6,
        },
        {
            label: "Delivered",
            step: 7,
        },
    ];

    /* =================================================
       RENDER
    ================================================= */

    return (
        <section
            className={[
                "tracking-status",
                statusClass,
                isSpecialState
                    ? "tracking-status-special"
                    : "",
            ]
                .filter(Boolean)
                .join(" ")}
            aria-label="Order tracking status"
        >
            {/* =================================================
               HEADER
            ================================================= */}

            <header className="tracking-status-header">
                <div
                    className="tracking-status-icon"
                    aria-hidden="true"
                >
                    <i
                        className={`bi ${currentStatus.icon}`}
                    />
                </div>

                <div className="tracking-status-content">
                    <span className="tracking-status-label">
                        {currentStatus.label}
                    </span>

                    <h2>{displayTitle}</h2>

                    <p>{displayDescription}</p>
                </div>
            </header>

            {/* =================================================
               PROGRESS
            ================================================= */}

            {showProgress &&
                !isSpecialState && (
                    <div className="tracking-progress-wrapper">
                        <div className="tracking-progress-info">
                            <div>
                                <span>
                                    Order Progress
                                </span>

                                <small>
                                    Step{" "}
                                    {currentStatus.step}{" "}
                                    of {totalSteps}
                                </small>
                            </div>

                            <strong>
                                {roundedProgress}%
                            </strong>
                        </div>

                        <div
                            className="tracking-progress-bar"
                            role="progressbar"
                            aria-valuemin="0"
                            aria-valuemax="100"
                            aria-valuenow={
                                roundedProgress
                            }
                            aria-label="Order progress"
                        >
                            <div
                                className="tracking-progress-fill"
                                style={{
                                    width: `${roundedProgress}%`,
                                }}
                            />
                        </div>

                        <div className="tracking-progress-steps">
                            {progressSteps.map(
                                (step) => {
                                    const active =
                                        currentStatus.step >=
                                        step.step;

                                    const current =
                                        currentStatus.step ===
                                        step.step;

                                    return (
                                        <div
                                            key={
                                                step.step
                                            }
                                            className={[
                                                "tracking-progress-step",
                                                active
                                                    ? "active"
                                                    : "",
                                                current
                                                    ? "current"
                                                    : "",
                                            ]
                                                .filter(
                                                    Boolean
                                                )
                                                .join(
                                                    " "
                                                )}
                                        >
                                            <span className="tracking-step-dot">
                                                {active ? (
                                                    <i className="bi bi-check-lg" />
                                                ) : (
                                                    step.step
                                                )}
                                            </span>

                                            <span className="tracking-step-label">
                                                {
                                                    step.label
                                                }
                                            </span>
                                        </div>
                                    );
                                }
                            )}
                        </div>
                    </div>
                )}

            {/* =================================================
               SPECIAL STATE
            ================================================= */}

            {isSpecialState && (
                <div className="tracking-special-message">
                    <div className="tracking-special-icon">
                        <i
                            className={
                                isCancelled
                                    ? "bi bi-x-circle-fill"
                                    : isPartiallyCancelled
                                        ? "bi bi-exclamation-circle-fill"
                                        : isFailed
                                            ? "bi bi-exclamation-triangle-fill"
                                            : "bi bi-arrow-return-left"
                            }
                        />
                    </div>

                    <div className="tracking-special-content">
                        <strong>
                            {isCancelled
                                ? "Order Cancelled"
                                : isPartiallyCancelled
                                    ? "Order Partially Cancelled"
                                    : isFailed
                                        ? "Delivery Unsuccessful"
                                        : "Order Returned"}
                        </strong>

                        <span>
                            {isCancelled
                                ? "This order will not be delivered."
                                : isPartiallyCancelled
                                    ? "Some products were cancelled. The remaining products will continue through delivery."
                                    : isFailed
                                        ? "We were unable to complete delivery."
                                        : "This order has been returned."}
                        </span>
                    </div>
                </div>
            )}

            {/* =================================================
               UPDATE INFO
            ================================================= */}

            {!isSpecialState && (
                <div className="tracking-update-info">
                    <div className="tracking-update-icon">
                        <i className="bi bi-clock-history" />
                    </div>

                    <div className="tracking-update-content">
                        <span>
                            Last Updated
                        </span>

                        <strong>
                            {updateDate}
                            {updateTime
                                ? ` • ${updateTime}`
                                : ""}
                        </strong>
                    </div>

                    <div className="tracking-order-date">
                        <span>
                            Order Date
                        </span>

                        <strong>
                            {orderDate}
                        </strong>
                    </div>
                </div>
            )}

            {/* =================================================
               FOOTER
            ================================================= */}

            <footer
                className={[
                    "tracking-status-footer",
                    isCancelled
                        ? "cancelled"
                        : "",
                    isPartiallyCancelled
                        ? "partial"
                        : "",
                    isFailed
                        ? "failed"
                        : "",
                    isReturned
                        ? "returned"
                        : "",
                    isDelivered
                        ? "delivered"
                        : "",
                ]
                    .filter(Boolean)
                    .join(" ")}
            >
                <span
                    className={[
                        "tracking-status-badge",
                        `tracking-badge-${normalizedStatus}`,
                    ].join(" ")}
                >
                    <i
                        className={`bi ${currentStatus.icon}`}
                        aria-hidden="true"
                    />

                    <span>
                        {currentStatus.label}
                    </span>
                </span>

                {isDelivered && (
                    <span className="tracking-complete-text">
                        <i className="bi bi-check-circle-fill" />
                        Order completed
                    </span>
                )}

                {isCancelled && (
                    <span className="tracking-complete-text">
                        <i className="bi bi-x-circle-fill" />
                        Order cancelled
                    </span>
                )}

                {isPartiallyCancelled && (
                    <span className="tracking-complete-text">
                        <i className="bi bi-exclamation-circle-fill" />
                        Some items cancelled
                    </span>
                )}

                {isFailed && (
                    <span className="tracking-complete-text">
                        <i className="bi bi-exclamation-circle-fill" />
                        Delivery unsuccessful
                    </span>
                )}

                {isReturned && (
                    <span className="tracking-complete-text">
                        <i className="bi bi-arrow-return-left" />
                        Order returned
                    </span>
                )}

                {!isSpecialState &&
                    !isDelivered && (
                        <span className="tracking-complete-text">
                            <i className="bi bi-truck" />
                            Order is in progress
                        </span>
                    )}
            </footer>
        </section>
    );
};

export default TrackingStatus;