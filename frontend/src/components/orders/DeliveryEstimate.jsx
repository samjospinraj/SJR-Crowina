import React, {
    useEffect,
    useMemo,
    useState,
} from "react";

import "bootstrap-icons/font/bootstrap-icons.css";

import "../../styles/orders/DeliveryEstimate.css";


/* =====================================================
   HELPERS
===================================================== */

const toNumber = (value) => {

    const number = Number(value);

    return Number.isFinite(number)
        ? number
        : 0;
};


/* =====================================================
   STATUS NORMALIZER
===================================================== */

const normalizeStatus = (status) => {

    const value =
        String(status || "placed")
            .trim()
            .toLowerCase()
            .replace(/-/g, "_")
            .replace(/\s+/g, "_");


    const aliases = {

        new: "placed",
        created: "placed",
        order_placed: "placed",
        orderplaced: "placed",

        confirm: "confirmed",
        order_confirmed: "confirmed",
        orderconfirmed: "confirmed",

        preparing: "processing",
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

        cancel: "cancelled",
        canceled: "cancelled",
        canceled_order: "cancelled",
        order_cancelled: "cancelled",

        partial_cancelled:
            "partially_cancelled",

        partially_cancelled:
            "partially_cancelled",

        partial_canceled:
            "partially_cancelled",

        partially_canceled:
            "partially_cancelled",

        delivery_failed: "failed",
        deliveryfailed: "failed",

        payment_failed: "failed",

        return: "returned",

    };


    return aliases[value] || value;
};


/* =====================================================
   DATE HELPERS
===================================================== */

const parseDate = (value) => {

    if (!value) {

        return null;
    }


    if (value instanceof Date) {

        return Number.isNaN(
            value.getTime()
        )
            ? null
            : value;
    }


    const date =
        new Date(value);


    if (
        Number.isNaN(
            date.getTime()
        )
    ) {

        return null;
    }


    return date;
};


/* =====================================================
   FORMAT DATE
===================================================== */

const formatExpectedDate = (
    value
) => {

    const date =
        parseDate(value);


    if (!date) {

        return "";
    }


    return date.toLocaleDateString(
        "en-IN",
        {
            day: "2-digit",
            month: "short",
            year: "numeric",
        }
    );
};


/* =====================================================
   FORMAT TIME
===================================================== */

const formatExpectedTime = (
    value
) => {

    const date =
        parseDate(value);


    if (!date) {

        return "";
    }


    return date.toLocaleTimeString(
        "en-IN",
        {
            hour: "2-digit",
            minute: "2-digit",
        }
    );
};


/* =====================================================
   DELIVERY METHOD
===================================================== */

const getDeliveryMethodInfo = (
    deliveryMethod
) => {

    if (
        typeof deliveryMethod ===
        "string"
    ) {

        return {

            title:
                deliveryMethod,

            description:
                "",

            estimatedTime:
                "",

            estimatedDays:
                null,

            maximumDelivery:
                null,

        };
    }


    if (
        !deliveryMethod ||
        typeof deliveryMethod !==
            "object"
    ) {

        return {

            title:
                "Standard Delivery",

            description:
                "",

            estimatedTime:
                "",

            estimatedDays:
                null,

            maximumDelivery:
                null,

        };
    }


    return {

        title:
            deliveryMethod.title ||
            deliveryMethod.name ||
            deliveryMethod.label ||
            "Standard Delivery",


        description:
            deliveryMethod.description ||
            "",


        estimatedTime:
            deliveryMethod.estimatedTime ||
            deliveryMethod.deliveryTime ||
            deliveryMethod.time ||
            "",


        estimatedDays:
            deliveryMethod.estimatedDays ||
            deliveryMethod.deliveryDays ||
            deliveryMethod.days ||
            null,


        maximumDelivery:
            deliveryMethod.maximumDelivery ||
            deliveryMethod.maxDeliveryDate ||
            deliveryMethod.maximumDeliveryDate ||
            null,

    };
};


/* =====================================================
   EXTRACT MAX DAYS
===================================================== */

/*
    Supports:

    2
    "2"
    "2 days"
    "2-3 days"
    "2 to 3 days"

    For a range, the MAXIMUM value is used
    for the countdown.
*/

const getMaximumDays = (
    value
) => {

    if (
        value ===
        null ||
        value ===
        undefined
    ) {

        return 0;
    }


    const text =
        String(value)
            .trim()
            .toLowerCase();


    const numbers =
        text.match(
            /\d+(?:\.\d+)?/g
        );


    if (
        !numbers ||
        numbers.length === 0
    ) {

        return 0;
    }


    const parsed =
        numbers
            .map(Number)
            .filter(
                number =>
                    Number.isFinite(
                        number
                    )
            );


    if (
        parsed.length === 0
    ) {

        return 0;
    }


    return Math.max(
        ...parsed
    );
};


/* =====================================================
   CALCULATE DELIVERY DATE
===================================================== */

const calculateDeliveryDate = ({
    estimatedDelivery,
    maximumDelivery,
    estimatedDays,
    createdAt,
}) => {

    /*
     * Priority 1:
     * Explicit estimated delivery date.
     */

    const explicitDate =
        parseDate(
            estimatedDelivery
        );


    if (explicitDate) {

        return explicitDate;
    }


    /*
     * Priority 2:
     * Maximum delivery date.
     */

    const maximumDate =
        parseDate(
            maximumDelivery
        );


    if (maximumDate) {

        return maximumDate;
    }


    /*
     * Priority 3:
     * Calculate from createdAt.
     *
     * Example:
     *
     * createdAt = today
     * estimatedDays = "2-3 days"
     *
     * countdown target =
     * today + 3 days
     */

    const days =
        getMaximumDays(
            estimatedDays
        );


    if (
        days <= 0
    ) {

        return null;
    }


    const baseDate =
        parseDate(
            createdAt
        ) ||
        new Date();


    const deliveryDate =
        new Date(
            baseDate.getTime()
        );


    deliveryDate.setDate(
        deliveryDate.getDate() +
        days
    );


    return deliveryDate;
};


/* =====================================================
   SELLER
===================================================== */

const getSeller = (
    items
) => {

    if (
        !Array.isArray(items)
    ) {

        return {

            name:
                "Seller",

            rating:
                0,

            location:
                "",

            verified:
                false,

        };
    }


    const itemWithSeller =
        items.find(
            item =>
                item?.sellerInfo ||
                item?.seller ||
                item?.sellerName
        );


    if (
        !itemWithSeller
    ) {

        return {

            name:
                "Seller",

            rating:
                0,

            location:
                "",

            verified:
                false,

        };
    }


    const sellerInfo =
        itemWithSeller?.sellerInfo;


    if (
        sellerInfo &&
        typeof sellerInfo ===
            "object"
    ) {

        return {

            name:
                sellerInfo.name ||
                itemWithSeller?.sellerName ||
                itemWithSeller?.seller?.name ||
                "Seller",

            rating:
                toNumber(
                    sellerInfo.rating
                ),

            location:
                sellerInfo.location ||
                "",

            verified:
                Boolean(
                    sellerInfo.verified
                ),

        };
    }


    if (
        itemWithSeller?.seller &&
        typeof itemWithSeller.seller ===
            "object"
    ) {

        return {

            name:
                itemWithSeller.seller.name ||
                "Seller",

            rating:
                toNumber(
                    itemWithSeller.seller.rating
                ),

            location:
                itemWithSeller.seller.location ||
                "",

            verified:
                Boolean(
                    itemWithSeller.seller.verified
                ),

        };
    }


    if (
        typeof itemWithSeller?.seller ===
        "string"
    ) {

        return {

            name:
                itemWithSeller.seller,

            rating:
                0,

            location:
                "",

            verified:
                false,

        };
    }


    if (
        itemWithSeller?.sellerName
    ) {

        return {

            name:
                itemWithSeller.sellerName,

            rating:
                0,

            location:
                "",

            verified:
                false,

        };
    }


    return {

        name:
            "Seller",

        rating:
            0,

        location:
            "",

        verified:
            false,

    };
};


/* =====================================================
   ITEM STATUS
===================================================== */

const getItemStatus = (
    item
) => {

    return normalizeStatus(
        item?.status ||
        item?.itemStatus ||
        "active"
    );
};


/* =====================================================
   ITEM CANCELLED
===================================================== */

const isItemCancelled = (
    item
) => {

    const status =
        getItemStatus(
            item
        );


    return (

        status ===
            "cancelled" ||

        status ===
            "canceled"

    );
};


/* =====================================================
   COMPONENT
===================================================== */

const DeliveryEstimate = ({

    status =
        "placed",

    createdAt,

    estimatedDelivery,

    customer =
        {},

    deliveryAddress =
        {},

    deliveryMethod =
        {},

    items =
        [],

    deliveryPartner =
        null,

}) => {


    /* =================================================
       STATUS
    ================================================= */

    const normalizedStatus =
        normalizeStatus(
            status
        );


    const isDelivered =
        normalizedStatus ===
        "delivered";


    const isCancelled =
        normalizedStatus ===
            "cancelled" ||
        normalizedStatus ===
            "canceled";


    const isPartiallyCancelled =
        normalizedStatus ===
        "partially_cancelled";


    const isFailed =
        normalizedStatus ===
            "failed" ||
        normalizedStatus ===
            "payment_failed";


    const isReturned =
        normalizedStatus ===
        "returned";


    const cannotDeliver =
        isCancelled ||
        isFailed ||
        isReturned;


    /* =================================================
       DELIVERY METHOD
    ================================================= */

    const deliveryInfo =
        useMemo(
            () =>
                getDeliveryMethodInfo(
                    deliveryMethod
                ),
            [
                deliveryMethod,
            ]
        );


    const deliveryTitle =
        deliveryInfo.title;


    const deliveryDescription =
        deliveryInfo.description;


    const estimatedTime =
        deliveryInfo.estimatedTime;


    /* =================================================
       CANCELLED COUNT
    ================================================= */

    const cancelledCount =
        useMemo(
            () => {

                if (
                    !Array.isArray(
                        items
                    )
                ) {

                    return 0;
                }


                return items.filter(
                    item =>
                        isItemCancelled(
                            item
                        )
                ).length;

            },
            [
                items,
            ]
        );


    /* =================================================
       ACTIVE COUNT
    ================================================= */

    const activeItemCount =
        useMemo(
            () => {

                if (
                    !Array.isArray(
                        items
                    )
                ) {

                    return 0;
                }


                return items.filter(
                    item =>
                        !isItemCancelled(
                            item
                        )
                ).length;

            },
            [
                items,
            ]
        );


    /* =================================================
       DELIVERY TARGET
    ================================================= */

    const deliveryTargetDate =
        useMemo(
            () => {

                return calculateDeliveryDate({

                    estimatedDelivery,

                    maximumDelivery:
                        deliveryInfo.maximumDelivery,

                    estimatedDays:
                        deliveryInfo.estimatedDays,

                    createdAt,

                });

            },
            [
                estimatedDelivery,

                deliveryInfo.maximumDelivery,

                deliveryInfo.estimatedDays,

                createdAt,
            ]
        );


    const targetTime =
        deliveryTargetDate
            ? deliveryTargetDate.getTime()
            : null;


    /* =================================================
       COUNTDOWN STATE
    ================================================= */

    const [
        timeLeft,
        setTimeLeft,
    ] = useState(
        () => {

            if (
                !targetTime
            ) {

                return 0;
            }


            return Math.max(
                0,
                targetTime -
                    Date.now()
            );

        }
    );


    /* =================================================
       COUNTDOWN EFFECT
    ================================================= */

    useEffect(
        () => {

            /*
             * No delivery date.
             */

            if (
                !targetTime
            ) {

                setTimeLeft(
                    0
                );

                return undefined;
            }


            /*
             * Delivered / cancelled /
             * failed / returned.
             */

            if (
                cannotDeliver ||
                isDelivered
            ) {

                setTimeLeft(
                    0
                );

                return undefined;
            }


            const updateTimer =
                () => {

                    const remaining =
                        Math.max(
                            0,
                            targetTime -
                                Date.now()
                        );


                    setTimeLeft(
                        remaining
                    );

                };


            /*
             * Update immediately.
             */

            updateTimer();


            /*
             * Update every second.
             */

            const interval =
                window.setInterval(
                    updateTimer,
                    1000
                );


            return () => {

                window.clearInterval(
                    interval
                );

            };

        },
        [
            targetTime,
            cannotDeliver,
            isDelivered,
        ]
    );


    /* =================================================
       TIMER VALUES
    ================================================= */

    const timer =
        useMemo(
            () => {

                const totalSeconds =
                    Math.floor(
                        timeLeft /
                        1000
                    );


                return {

                    days:
                        Math.floor(
                            totalSeconds /
                            86400
                        ),

                    hours:
                        Math.floor(
                            (
                                totalSeconds %
                                86400
                            ) /
                            3600
                        ),

                    minutes:
                        Math.floor(
                            (
                                totalSeconds %
                                3600
                            ) /
                            60
                        ),

                    seconds:
                        totalSeconds %
                        60,

                };

            },
            [
                timeLeft,
            ]
        );


    /* =================================================
       TIMER ACTIVE
    ================================================= */

    const countdownActive =
        Boolean(
            targetTime &&
            timeLeft > 0 &&
            !isDelivered &&
            !cannotDeliver
        );


    /* =================================================
       SELLER
    ================================================= */

    const seller =
        useMemo(
            () =>
                getSeller(
                    items
                ),
            [
                items,
            ]
        );


    /* =================================================
       CUSTOMER
    ================================================= */

    const customerName =
        customer?.name ||
        customer?.fullName ||
        customer?.displayName ||
        "Customer";


    const customerPhone =
        customer?.phone ||
        customer?.mobile ||
        customer?.phoneNumber ||
        "";


    /* =================================================
       ADDRESS
    ================================================= */

    const addressLine =
        deliveryAddress?.address ||
        deliveryAddress?.street ||
        deliveryAddress?.addressLine1 ||
        "";


    const apartmentLine =
        deliveryAddress?.apartment ||
        deliveryAddress?.flat ||
        deliveryAddress?.house ||
        deliveryAddress?.addressLine2 ||
        "";


    const landmarkLine =
        deliveryAddress?.landmark ||
        "";


    const cityStateLine = [

        deliveryAddress?.city,

        deliveryAddress?.state,

    ]
        .filter(Boolean)
        .join(", ");


    const pincode =
        deliveryAddress?.pincode ||
        deliveryAddress?.zip ||
        deliveryAddress?.postalCode ||
        deliveryAddress?.postcode ||
        "";


    const hasAddress =
        Boolean(

            addressLine ||

            apartmentLine ||

            landmarkLine ||

            cityStateLine ||

            pincode

        );


    /* =================================================
       DELIVERY PARTNER
    ================================================= */

    const partnerName =
        deliveryPartner?.name ||
        deliveryPartner?.fullName ||
        deliveryPartner?.displayName ||
        "";


    const partnerPhone =
        deliveryPartner?.phone ||
        deliveryPartner?.mobile ||
        deliveryPartner?.phoneNumber ||
        "";


    const partnerRating =
        toNumber(
            deliveryPartner?.rating
        );


    const hasPartner =
        Boolean(
            partnerName
        );


    const partnerInitials =
        partnerName

            ? partnerName
                  .trim()
                  .split(/\s+/)
                  .map(
                      name =>
                          name.charAt(
                              0
                          )
                  )
                  .join("")
                  .substring(
                      0,
                      2
                  )
                  .toUpperCase()

            : "DP";


    /* =================================================
       EXPECTED DATE
    ================================================= */

    const expectedDate =
        deliveryTargetDate
            ? formatExpectedDate(
                  deliveryTargetDate
              )
            : "";


    const expectedTime =
        deliveryTargetDate
            ? formatExpectedTime(
                  deliveryTargetDate
              )
            : "";


    /* =================================================
       DELIVERY STATE
    ================================================= */

    const deliveryState =
        useMemo(
            () => {

                if (
                    isDelivered
                ) {

                    return {

                        type:
                            "delivered",

                        icon:
                            "bi-house-check-fill",

                        title:
                            "Delivered",

                        description:
                            "Order completed successfully.",

                    };
                }


                if (
                    isPartiallyCancelled
                ) {

                    return {

                        type:
                            "partial",

                        icon:
                            "bi-exclamation-circle-fill",

                        title:
                            "Partially Cancelled",

                        description:
                            "Some products were cancelled. Remaining items will be delivered.",

                    };
                }


                if (
                    isCancelled
                ) {

                    return {

                        type:
                            "cancelled",

                        icon:
                            "bi-x-circle-fill",

                        title:
                            "Order Cancelled",

                        description:
                            "This order will not be delivered.",

                    };
                }


                if (
                    isFailed
                ) {

                    return {

                        type:
                            "failed",

                        icon:
                            "bi-exclamation-triangle-fill",

                        title:
                            "Delivery Failed",

                        description:
                            "We were unable to complete delivery.",

                    };
                }


                if (
                    isReturned
                ) {

                    return {

                        type:
                            "returned",

                        icon:
                            "bi-arrow-return-left",

                        title:
                            "Order Returned",

                        description:
                            "This order has been returned.",

                    };
                }


                return {

                    type:
                        "active",

                    icon:
                        "bi-truck",

                    title:
                        "On the way",

                    description:
                        deliveryDescription ||
                        "Your order is being prepared for delivery.",

                };

            },
            [
                isDelivered,
                isPartiallyCancelled,
                isCancelled,
                isFailed,
                isReturned,
                deliveryDescription,
            ]
        );


    /* =================================================
       RENDER
    ================================================= */

    return (

        <section
            className={[
                "delivery-estimate-card",
                `delivery-state-${deliveryState.type}`,
            ]
                .filter(Boolean)
                .join(" ")}
            aria-label="Delivery information"
        >

            {/* =================================================
               HEADER
            ================================================= */}

            <header className="delivery-estimate-header">

                <div className="delivery-icon">

                    <i
                        className={`bi ${deliveryState.icon}`}
                        aria-hidden="true"
                    />

                </div>


                <div className="delivery-header-content">

                    <span>
                        DELIVERY ESTIMATE
                    </span>


                    <h3>
                        {deliveryTitle}
                    </h3>

                </div>

            </header>


            {/* =================================================
               MAIN STATUS
            ================================================= */}

            <div className="delivery-main-status">

                <div className="delivery-status-icon">

                    <i
                        className={`bi ${deliveryState.icon}`}
                        aria-hidden="true"
                    />

                </div>


                <div className="delivery-status-content">

                    <strong>
                        {deliveryState.title}
                    </strong>


                    <p>
                        {deliveryState.description}
                    </p>

                </div>

            </div>


            {/* =================================================
               PARTIAL CANCELLATION
            ================================================= */}

            {isPartiallyCancelled && (

                <div className="partial-cancel-info">

                    <div className="partial-cancel-icon">

                        <i className="bi bi-info-circle-fill" />

                    </div>


                    <div className="partial-cancel-content">

                        <strong>
                            Some products were cancelled
                        </strong>


                        <span>

                            {cancelledCount}

                            {" "}

                            product
                            {cancelledCount !== 1
                                ? "s"
                                : ""}

                            {" "}cancelled

                            {activeItemCount > 0
                                ? ` • ${activeItemCount} remaining`
                                : ""}

                        </span>

                    </div>

                </div>

            )}


            {/* =================================================
               COUNTDOWN
            ================================================= */}

            {countdownActive && (

                <div className="delivery-timer-box">

                    <div className="timer-title">

                        <i
                            className="bi bi-stopwatch"
                            aria-hidden="true"
                        />

                        <span>
                            Estimated arrival
                        </span>

                    </div>


                    <div className="timer-grid">

                        <div className="timer-unit">

                            <strong>
                                {timer.days}
                            </strong>

                            <small>
                                Days
                            </small>

                        </div>


                        <div className="timer-unit">

                            <strong>
                                {String(
                                    timer.hours
                                ).padStart(
                                    2,
                                    "0"
                                )}
                            </strong>

                            <small>
                                Hrs
                            </small>

                        </div>


                        <div className="timer-unit">

                            <strong>
                                {String(
                                    timer.minutes
                                ).padStart(
                                    2,
                                    "0"
                                )}
                            </strong>

                            <small>
                                Min
                            </small>

                        </div>


                        <div className="timer-unit">

                            <strong>
                                {String(
                                    timer.seconds
                                ).padStart(
                                    2,
                                    "0"
                                )}
                            </strong>

                            <small>
                                Sec
                            </small>

                        </div>

                    </div>


                    {expectedDate && (

                        <p className="expected-date">

                            Expected by{" "}

                            <strong>
                                {expectedDate}
                            </strong>

                            {expectedTime && (
                                <>
                                    {" at "}
                                    <strong>
                                        {expectedTime}
                                    </strong>
                                </>
                            )}

                        </p>

                    )}

                </div>

            )}


            {/* =================================================
               DELIVERY TIME EXPIRED
            ================================================= */}

            {!isDelivered &&
                !cannotDeliver &&
                targetTime &&
                timeLeft === 0 && (

                    <div className="delivery-arrival-box">

                        <i
                            className="bi bi-calendar-check-fill"
                            aria-hidden="true"
                        />


                        <div>

                            <span>
                                Expected delivery
                            </span>


                            <strong>
                                {expectedDate ||
                                    "Expected soon"}
                            </strong>


                            {expectedTime && (

                                <small>
                                    Around {expectedTime}
                                </small>

                            )}

                        </div>

                    </div>

                )}


            {/* =================================================
               DELIVERY WINDOW
            ================================================= */}

            {!isDelivered &&
                !cannotDeliver &&
                !targetTime &&
                estimatedTime && (

                    <div className="delivery-window-box">

                        <div className="delivery-window-icon">

                            <i
                                className="bi bi-calendar-check"
                                aria-hidden="true"
                            />

                        </div>


                        <div>

                            <span>
                                Estimated delivery
                            </span>


                            <strong>
                                {estimatedTime}
                            </strong>

                        </div>

                    </div>

                )}


            {/* =================================================
               NO DELIVERY TIME
            ================================================= */}

            {!isDelivered &&
                !cannotDeliver &&
                !targetTime &&
                !estimatedTime && (

                    <div className="delivery-window-box">

                        <div className="delivery-window-icon">

                            <i
                                className="bi bi-clock"
                                aria-hidden="true"
                            />

                        </div>


                        <div>

                            <span>
                                Estimated delivery
                            </span>


                            <strong>
                                Delivery date will be updated soon
                            </strong>

                        </div>

                    </div>

                )}


            {/* =================================================
               ADDRESS
            ================================================= */}

            {hasAddress && (

                <div className="delivery-address-card">

                    <div className="address-header">

                        <div className="address-icon">

                            <i
                                className="bi bi-geo-alt-fill"
                                aria-hidden="true"
                            />

                        </div>


                        <div>

                            <span>
                                DELIVERING TO
                            </span>


                            <strong>
                                {customerName}
                            </strong>

                        </div>

                    </div>


                    <div className="address-details">

                        {addressLine && (

                            <p>
                                {addressLine}
                            </p>

                        )}


                        {apartmentLine && (

                            <p>
                                {apartmentLine}
                            </p>

                        )}


                        {landmarkLine && (

                            <p>
                                Near{" "}
                                {landmarkLine}
                            </p>

                        )}


                        {(cityStateLine ||
                            pincode) && (

                            <p>

                                {cityStateLine}

                                {cityStateLine &&
                                    pincode
                                    ? " - "
                                    : ""}

                                {pincode}

                            </p>

                        )}

                    </div>


                    {customerPhone && (

                        <a
                            href={`tel:${customerPhone}`}
                            className="phone-row"
                            aria-label={`Call ${customerName}`}
                        >

                            <i
                                className="bi bi-telephone-fill"
                                aria-hidden="true"
                            />

                            <span>
                                {customerPhone}
                            </span>

                        </a>

                    )}

                </div>

            )}


            {/* =================================================
               SELLER
            ================================================= */}

            <div className="seller-card">

                <div className="seller-avatar">

                    <i
                        className="bi bi-shop"
                        aria-hidden="true"
                    />

                </div>


                <div className="seller-content">

                    <div className="seller-name-row">

                        <strong>
                            {seller.name}
                        </strong>


                        {seller.verified && (

                            <span className="verified-badge">

                                <i
                                    className="bi bi-patch-check-fill"
                                    aria-hidden="true"
                                />

                                Verified

                            </span>

                        )}

                    </div>


                    <div className="seller-meta">

                        {seller.rating > 0 && (

                            <span>

                                <i
                                    className="bi bi-star-fill"
                                    aria-hidden="true"
                                />

                                {seller.rating.toFixed(
                                    1
                                )}

                            </span>

                        )}


                        {seller.location && (

                            <span>

                                <i
                                    className="bi bi-geo-alt"
                                    aria-hidden="true"
                                />

                                {seller.location}

                            </span>

                        )}

                    </div>

                </div>

            </div>


            {/* =================================================
               DELIVERY PARTNER
            ================================================= */}

            <div className="partner-card">

                <div className="partner-header">

                    <span>
                        DELIVERY PARTNER
                    </span>

                </div>


                {hasPartner ? (

                    <div className="partner-info">

                        <div className="partner-avatar">

                            {partnerInitials}

                        </div>


                        <div className="partner-content">

                            <strong>
                                {partnerName}
                            </strong>


                            <div className="partner-meta">

                                {partnerRating >
                                    0 && (

                                    <span>

                                        <i
                                            className="bi bi-star-fill"
                                            aria-hidden="true"
                                        />

                                        {partnerRating.toFixed(
                                            1
                                        )}

                                    </span>

                                )}


                                <span>
                                    Delivery Partner
                                </span>

                            </div>

                        </div>

                    </div>

                ) : (

                    <div className="partner-pending">

                        <div className="partner-pending-icon">

                            <i
                                className="bi bi-person-badge"
                                aria-hidden="true"
                            />

                        </div>


                        <div>

                            <strong>
                                Not assigned yet
                            </strong>


                            <p>
                                Delivery partner
                                details will
                                appear once
                                assigned.
                            </p>

                        </div>

                    </div>

                )}


                {hasPartner &&
                    partnerPhone && (

                        <a
                            href={`tel:${partnerPhone}`}
                            className="contact-btn"
                            aria-label={`Contact delivery partner ${partnerName}`}
                        >

                            <i
                                className="bi bi-telephone-fill"
                                aria-hidden="true"
                            />

                            Contact Delivery Partner

                        </a>

                    )}

            </div>


            {/* =================================================
               ORDER CREATED
            ================================================= */}

            {createdAt && (

                <div className="delivery-created-info">

                    <i className="bi bi-calendar3" />


                    <span>

                        Order created on{" "}

                        {formatExpectedDate(
                            createdAt
                        )}

                    </span>

                </div>

            )}

        </section>
    );
};


export default DeliveryEstimate;