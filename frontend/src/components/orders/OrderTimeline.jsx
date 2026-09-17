import React from "react";
import "bootstrap-icons/font/bootstrap-icons.css";
import "../../styles/orders/OrderTimeline.css";

/* =====================================================
   ORDER STEPS
===================================================== */

const ORDER_STEPS = [
    {
        id: "placed",
        label: "Order Placed",
        icon: "bi bi-bag-check",
    },
    {
        id: "confirmed",
        label: "Confirmed",
        icon: "bi bi-patch-check",
    },
    {
        id: "packed",
        label: "Packed",
        icon: "bi bi-box-seam",
    },
    {
        id: "shipped",
        label: "Shipped",
        icon: "bi bi-truck",
    },
    {
        id: "delivered",
        label: "Delivered",
        icon: "bi bi-house-check",
    },
];

/* =====================================================
   NORMALIZE STATUS
===================================================== */

const normalizeStatus = (status) => {
    const value = String(status || "placed")
        .trim()
        .toLowerCase()
        .replace(/[\s_]+/g, "-");

    switch (value) {
        case "created":
        case "new":
        case "order-placed":
        case "placed":
            return "placed";

        case "confirm":
        case "confirmed":
        case "order-confirmed":
            return "confirmed";

        case "processing":
        case "process":
        case "packing":
        case "packed":
        case "ready-to-ship":
            return "packed";

        case "shipping":
        case "shipped":
        case "in-transit":
            return "shipped";

        case "out-for-delivery":
            return "out-for-delivery";

        case "delivered":
        case "completed":
            return "delivered";

        case "partially-cancelled":
        case "partially-canceled":
        case "partial-cancelled":
        case "partial-canceled":
            return "partially-cancelled";

        case "cancelled":
        case "canceled":
            return "cancelled";

        case "returned":
        case "return":
            return "returned";

        default:
            return "placed";
    }
};

/* =====================================================
   TIMELINE INDEX
===================================================== */

const getTimelineIndex = (status) => {
    switch (status) {
        case "placed":
            return 0;

        case "confirmed":
            return 1;

        case "packed":
            return 2;

        case "shipped":
        case "out-for-delivery":
            return 3;

        case "delivered":
            return 4;

        default:
            return 0;
    }
};

/* =====================================================
   DATE
===================================================== */

const parseDate = (date) => {
    if (!date) return null;

    const parsed = new Date(date);

    if (Number.isNaN(parsed.getTime())) {
        return null;
    }

    return parsed;
};

const formatDate = (date) => {
    const parsed = parseDate(date);

    if (!parsed) {
        return "Date unavailable";
    }

    return parsed.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
};

const formatTime = (date) => {
    const parsed = parseDate(date);

    if (!parsed) {
        return "";
    }

    return parsed.toLocaleTimeString("en-IN", {
        hour: "numeric",
        minute: "2-digit",
    });
};

/* =====================================================
   STATUS LABEL
===================================================== */

const getStatusLabel = (status) => {
    switch (status) {
        case "placed":
            return "Order Placed";

        case "confirmed":
            return "Order Confirmed";

        case "packed":
            return "Order Packed";

        case "shipped":
            return "Order Shipped";

        case "out-for-delivery":
            return "Out for Delivery";

        case "delivered":
            return "Delivered";

        case "partially-cancelled":
            return "Partially Cancelled";

        case "cancelled":
            return "Order Cancelled";

        case "returned":
            return "Order Returned";

        default:
            return "Order Placed";
    }
};

/* =====================================================
   COMPONENT
===================================================== */

const OrderTimeline = ({
    status = "placed",
    createdAt,
    updatedAt,
}) => {
    const normalizedStatus =
        normalizeStatus(status);

    const isCancelled =
        normalizedStatus === "cancelled";

    const isReturned =
        normalizedStatus === "returned";

    const isPartiallyCancelled =
        normalizedStatus ===
        "partially-cancelled";

    /*
     * For partial cancellation:
     * keep the delivery timeline visible.
     *
     * We use the last known normal order state.
     * Since there may not be a separate progress
     * status in the order object, default to
     * "confirmed".
     */
    let timelineStatus =
        normalizedStatus;

    if (isPartiallyCancelled) {
        timelineStatus = "confirmed";
    }

    const currentIndex =
        getTimelineIndex(timelineStatus);

    const safeIndex = Math.max(
        0,
        Math.min(
            currentIndex,
            ORDER_STEPS.length - 1
        )
    );

    const orderDate =
        formatDate(createdAt);

    const lastUpdated =
        updatedAt || createdAt;

    const updateDate =
        formatDate(lastUpdated);

    const updateTime =
        formatTime(lastUpdated);

    const currentLabel =
        isCancelled
            ? "Order Cancelled"
            : isReturned
                ? "Order Returned"
                : isPartiallyCancelled
                    ? "Partially Cancelled"
                    : normalizedStatus ===
                      "out-for-delivery"
                        ? "Out for Delivery"
                        : getStatusLabel(
                              normalizedStatus
                          );

    /* =================================================
       FOOTER ICON
    ================================================= */

    const getFooterIcon = () => {
        if (isCancelled) {
            return "bi bi-x-circle";
        }

        if (isReturned) {
            return "bi bi-arrow-return-left";
        }

        if (isPartiallyCancelled) {
            return "bi bi-exclamation-circle";
        }

        if (
            normalizedStatus ===
            "delivered"
        ) {
            return "bi bi-house-check";
        }

        if (
            normalizedStatus ===
            "out-for-delivery"
        ) {
            return "bi bi-bicycle";
        }

        if (
            normalizedStatus ===
            "shipped"
        ) {
            return "bi bi-truck";
        }

        if (
            normalizedStatus ===
            "packed"
        ) {
            return "bi bi-box-seam";
        }

        if (
            normalizedStatus ===
            "confirmed"
        ) {
            return "bi bi-patch-check";
        }

        return "bi bi-bag-check";
    };

    /* =================================================
       RENDER
    ================================================= */

    return (
        <section
            className={[
                "order-timeline-card",

                isCancelled
                    ? "timeline-cancelled"
                    : "",

                isReturned
                    ? "timeline-returned"
                    : "",

                isPartiallyCancelled
                    ? "timeline-partial"
                    : "",
            ]
                .filter(Boolean)
                .join(" ")}
        >
            {/* =================================================
                HEADER
            ================================================= */}

            <header className="timeline-header">
                <div className="timeline-header-content">
                    <span className="timeline-label">
                        ORDER TRACKING
                    </span>

                    <h3>
                        Order Timeline
                    </h3>

                    <p>
                        Track the progress of
                        your order.
                    </p>
                </div>

                <div className="timeline-header-icon">
                    <i className="bi bi-clock-history" />
                </div>
            </header>

            {/* =================================================
                CANCELLED MESSAGE
            ================================================= */}

            {isCancelled && (
                <div className="timeline-special-message">
                    <div className="timeline-special-icon">
                        <i className="bi bi-x-circle-fill" />
                    </div>

                    <div className="timeline-special-content">
                        <strong>
                            Order Cancelled
                        </strong>

                        <span>
                            This order has been
                            cancelled and will
                            not be delivered.
                        </span>
                    </div>
                </div>
            )}

            {/* =================================================
                RETURNED MESSAGE
            ================================================= */}

            {isReturned && (
                <div className="timeline-special-message returned-message">
                    <div className="timeline-special-icon">
                        <i className="bi bi-arrow-return-left" />
                    </div>

                    <div className="timeline-special-content">
                        <strong>
                            Order Returned
                        </strong>

                        <span>
                            This order has been
                            returned.
                        </span>
                    </div>
                </div>
            )}

            {/* =================================================
                PARTIALLY CANCELLED MESSAGE
            ================================================= */}

            {isPartiallyCancelled && (
                <div className="timeline-special-message partial-message">
                    <div className="timeline-special-icon">
                        <i className="bi bi-exclamation-circle-fill" />
                    </div>

                    <div className="timeline-special-content">
                        <strong>
                            Partially Cancelled
                        </strong>

                        <span>
                            Some products in this
                            order were cancelled.
                            The remaining products
                            will continue through
                            delivery.
                        </span>
                    </div>
                </div>
            )}

            {/* =================================================
                TIMELINE
            ================================================= */}

            {!isCancelled &&
                !isReturned && (
                    <div className="timeline-list">
                        {ORDER_STEPS.map(
                            (
                                step,
                                index
                            ) => {
                                const completed =
                                    index <=
                                    safeIndex;

                                const active =
                                    index ===
                                    safeIndex;

                                const isLast =
                                    index ===
                                    ORDER_STEPS.length -
                                        1;

                                return (
                                    <div
                                        key={
                                            step.id
                                        }
                                        className={[
                                            "timeline-item",

                                            completed
                                                ? "completed"
                                                : "",

                                            active
                                                ? "active"
                                                : "",
                                        ]
                                            .filter(
                                                Boolean
                                            )
                                            .join(
                                                " "
                                            )}
                                    >
                                        {/* MARKER */}

                                        <div className="timeline-marker">
                                            <div className="timeline-icon">
                                                {completed &&
                                                !active ? (
                                                    <i className="bi bi-check-lg" />
                                                ) : (
                                                    <i
                                                        className={
                                                            step.icon
                                                        }
                                                    />
                                                )}
                                            </div>

                                            {!isLast && (
                                                <span
                                                    className={[
                                                        "timeline-line",

                                                        index <
                                                        safeIndex
                                                            ? "timeline-line-completed"
                                                            : "",
                                                    ]
                                                        .filter(
                                                            Boolean
                                                        )
                                                        .join(
                                                            " "
                                                        )}
                                                />
                                            )}
                                        </div>

                                        {/* CONTENT */}

                                        <div className="timeline-content">
                                            <div className="timeline-content-top">
                                                <h4>
                                                    {
                                                        step.label
                                                    }
                                                </h4>

                                                {active && (
                                                    <span className="timeline-current-badge">
                                                        Current
                                                    </span>
                                                )}
                                            </div>

                                            <p>
                                                {completed
                                                    ? active
                                                        ? `Updated • ${updateDate}${
                                                              updateTime
                                                                  ? ` • ${updateTime}`
                                                                  : ""
                                                          }`
                                                        : `Completed • ${orderDate}`
                                                    : "Pending"}
                                            </p>
                                        </div>
                                    </div>
                                );
                            }
                        )}
                    </div>
                )}

            {/* =================================================
                FOOTER STATUS
            ================================================= */}

            <footer
                className={[
                    "timeline-status-footer",

                    isCancelled
                        ? "cancelled"
                        : "",

                    isReturned
                        ? "returned"
                        : "",

                    isPartiallyCancelled
                        ? "partial"
                        : "",
                ]
                    .filter(Boolean)
                    .join(" ")}
            >
                <div className="timeline-status-icon">
                    <i
                        className={getFooterIcon()}
                    />
                </div>

                <div className="timeline-status-content">
                    <span>
                        CURRENT STATUS
                    </span>

                    <strong>
                        {currentLabel}
                    </strong>
                </div>

                {!isCancelled &&
                    !isReturned &&
                    !isPartiallyCancelled && (
                        <div className="timeline-status-date">
                            <span>
                                Last Updated
                            </span>

                            <strong>
                                {updateDate}
                            </strong>
                        </div>
                    )}
            </footer>
        </section>
    );
};

export default OrderTimeline;