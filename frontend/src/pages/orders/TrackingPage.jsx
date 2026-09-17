
import React, { useMemo } from "react";
import {
    Link,
    useParams,
} from "react-router-dom";

import OrderTimeline from "../../components/orders/OrderTimeline";
import TrackingStatus from "../../components/orders/TrackingStatus";

import { useOrders } from "../../contexts/OrderContext";

import "../../styles/orders/Tracking.css";


/* =====================================================
   CONSTANTS
===================================================== */

const PLACEHOLDER_IMAGE =
    "/images/product-placeholder.png";


/* =====================================================
   HELPERS
===================================================== */

const normalizeStatus = (status) => {

    const value =
        String(status || "pending")
            .trim()
            .toLowerCase()
            .replace(/-/g, "_")
            .replace(/\s+/g, "_");

    switch (value) {

        case "created":
        case "placed":
            return "placed";

        case "confirmed":
            return "confirmed";

        case "processing":
            return "processing";

        case "packed":
            return "packed";

        case "shipped":
            return "shipped";

        case "out_for_delivery":
            return "out_for_delivery";

        case "delivered":
            return "delivered";

        case "cancelled":
        case "canceled":
            return "cancelled";

        case "failed":
            return "failed";

        default:
            return "placed";
    }
};


const formatPrice = (value) => {

    const number =
        Number(value);

    return `₹${(
        Number.isFinite(number)
            ? number
            : 0
    ).toFixed(2)}`;
};


const formatDate = (date) => {

    if (!date) {
        return "Date unavailable";
    }

    const parsed =
        new Date(date);

    if (
        Number.isNaN(
            parsed.getTime()
        )
    ) {
        return "Date unavailable";
    }

    return parsed.toLocaleDateString(
        "en-IN",
        {
            day: "2-digit",
            month: "short",
            year: "numeric",
        }
    );
};


const getProductName = (item) =>
    item?.name ||
    item?.productName ||
    item?.title ||
    "Product";


const getProductImage = (item) =>
    item?.image ||
    item?.mainImage ||
    item?.productImage ||
    item?.thumbnail ||
    PLACEHOLDER_IMAGE;


const getQuantity = (item) => {

    const quantity =
        Number(item?.quantity);

    return quantity > 0
        ? quantity
        : 1;
};


/* =====================================================
   COMPONENT
===================================================== */

const TrackingPage = () => {

    const {
        orderId: routeOrderId,
        orderNumber: routeOrderNumber,
    } = useParams();


    /* =================================================
       ORDERS
    ================================================= */

    const {
        orders = [],
        isOrdersLoaded,
    } = useOrders();


    /* =================================================
       FIND ORDER
    ================================================= */

    const order = useMemo(() => {

        if (!isOrdersLoaded) {
            return null;
        }

        const requestedId =
            routeOrderNumber ||
            routeOrderId;

        if (!requestedId) {
            return null;
        }

        return orders.find(
            (item) => {

                const values = [
                    item?.id,
                    item?._id,
                    item?.orderId,
                    item?.orderNumber,
                ];

                return values.some(
                    (value) =>
                        String(value) ===
                        String(requestedId)
                );
            }
        ) || null;

    }, [
        orders,
        isOrdersLoaded,
        routeOrderNumber,
        routeOrderId,
    ]);


    /* =================================================
       LOADING
    ================================================= */

    if (!isOrdersLoaded) {

        return (
            <main className="tracking-page">

                <div className="tracking-container">

                    <section className="tracking-state-card">

                        <div className="tracking-loader">
                            <span></span>
                        </div>

                        <span className="tracking-state-label">
                            ORDER TRACKING
                        </span>

                        <h1>
                            Loading Tracking Information
                        </h1>

                        <p>
                            Please wait while we retrieve
                            your order details.
                        </p>

                    </section>

                </div>

            </main>
        );
    }


    /* =================================================
       ORDER NOT FOUND
    ================================================= */

    if (!order) {

        return (
            <main className="tracking-page">

                <div className="tracking-container">

                    <section className="tracking-state-card">

                        <div className="tracking-state-icon">
                            <i className="bi bi-search" />
                        </div>

                        <span className="tracking-state-label">
                            ORDER TRACKING
                        </span>

                        <h1>
                            Tracking Not Available
                        </h1>

                        <p>
                            We couldn't find the order
                            you're looking for. Please
                            check the order ID and try again.
                        </p>

                        <div className="tracking-state-actions">

                            <Link
                                to="/orders"
                                className="tracking-primary-button"
                            >
                                <i className="bi bi-box-seam" />
                                My Orders
                            </Link>

                            <Link
                                to="/"
                                className="tracking-secondary-button"
                            >
                                <i className="bi bi-house" />
                                Home
                            </Link>

                        </div>

                    </section>

                </div>

            </main>
        );
    }


    /* =================================================
       ORDER VALUES
    ================================================= */

    const orderNumber =
        order?.orderNumber ||
        order?.orderId ||
        order?.id ||
        routeOrderNumber ||
        routeOrderId ||
        "N/A";


    const status =
        normalizeStatus(
            order?.status
        );


    const createdAt =
        order?.createdAt ||
        order?.date ||
        order?.orderDate;


    const estimatedDelivery =
        order?.estimatedDelivery ||
        order?.deliveryMethod?.estimatedTime ||
        order?.deliveryMethod?.deliveryTime ||
        "2–4 business days";


    const items =
        Array.isArray(order?.items)
            ? order.items
            : [];


    /* =================================================
       CUSTOMER
    ================================================= */

    const customer =
        order?.customer ||
        order?.customerInfo ||
        {};


    const customerName =
        customer?.name ||
        order?.customerName ||
        order?.name ||
        "Guest Customer";


    const customerPhone =
        customer?.phone ||
        customer?.mobile ||
        order?.customerPhone ||
        order?.phone ||
        "";


    /* =================================================
       ADDRESS
    ================================================= */

    const address =
        order?.deliveryAddress ||
        order?.address ||
        customer?.address ||
        {};


    const addressLine =
        address?.address ||
        address?.addressLine ||
        address?.street ||
        "";


    const apartment =
        address?.apartment ||
        address?.flat ||
        address?.unit ||
        "";


    const city =
        address?.city ||
        "";


    const state =
        address?.state ||
        address?.stateName ||
        "";


    const pincode =
        address?.pincode ||
        address?.postalCode ||
        address?.zipCode ||
        "";


    /* =================================================
       PAYMENT
    ================================================= */

    const paymentMethod =
        order?.paymentMethod?.title ||
        order?.paymentMethod?.name ||
        order?.paymentMethod?.label ||
        order?.paymentMethod?.method ||
        "Cash on Delivery";


    const paymentStatus =
        order?.paymentStatus ||
        (
            String(
                order?.paymentMethod?.id ||
                order?.paymentMethod?.method ||
                ""
            ).toLowerCase() === "cod"
                ? "Pending"
                : "Paid"
        );


    /* =================================================
       PRICE
    ================================================= */

    const calculatedSubtotal =
        items.reduce(
            (
                total,
                item
            ) => {

                const price =
                    Number(
                        item?.price ??
                        item?.sellingPrice ??
                        item?.salePrice ??
                        0
                    ) || 0;

                const quantity =
                    getQuantity(item);

                return (
                    total +
                    price * quantity
                );
            },
            0
        );


    const subtotal =
        Number(
            order?.pricing?.subtotal ??
            order?.subtotal ??
            calculatedSubtotal
        ) || 0;


    const deliveryCharge =
        Number(
            order?.pricing?.deliveryCharge ??
            order?.deliveryCharge ??
            order?.shipping ??
            order?.shippingFee ??
            0
        ) || 0;


    const discount =
        Number(
            order?.pricing?.discount ??
            order?.discount ??
            order?.discountAmount ??
            0
        ) || 0;


    const couponDiscount =
        Number(
            order?.pricing?.couponDiscount ??
            order?.couponDiscount ??
            0
        ) || 0;


    const savedTotal =
        Number(
            order?.pricing?.total ??
            order?.total ??
            order?.grandTotal ??
            0
        ) || 0;


    const calculatedTotal =
        Math.max(
            0,
            subtotal +
            deliveryCharge -
            discount -
            couponDiscount
        );


    const total =
        savedTotal > 0
            ? savedTotal
            : calculatedTotal;


    /* =================================================
       TOTAL ITEMS
    ================================================= */

    const totalItems =
        items.reduce(
            (
                sum,
                item
            ) =>
                sum +
                getQuantity(item),
            0
        );


    /* =================================================
       RENDER
    ================================================= */

    return (

        <main className="tracking-page">

            <div className="tracking-container">


                {/* =================================================
                   BACK
                ================================================= */}

                <Link
                    to="/orders"
                    className="tracking-back"
                >
                    <i className="bi bi-arrow-left" />
                    Back to Orders
                </Link>


                {/* =================================================
                   HEADER
                ================================================= */}

                <header className="tracking-header">

                    <div className="tracking-header-content">

                        <span className="tracking-label">
                            ORDER TRACKING
                        </span>

                        <h1>
                            Track Your Order
                        </h1>

                        <p>
                            Follow the progress of your
                            order from placement to delivery.
                        </p>

                    </div>

                    <div className="tracking-order-number">

                        <span>
                            ORDER ID
                        </span>

                        <strong>
                            #{orderNumber}
                        </strong>

                        <small>
                            Placed on{" "}
                            {formatDate(createdAt)}
                        </small>

                    </div>

                </header>


                {/* =================================================
                   STATUS
                ================================================= */}

                <TrackingStatus
                    status={status}
                    showProgress={true}
                />


                {/* =================================================
                   MAIN GRID
                ================================================= */}

                <div className="tracking-grid">


                    {/* =================================================
                       LEFT
                    ================================================= */}

                    <div className="tracking-main">


                        {/* =============================================
                           TIMELINE
                        ============================================= */}

                        <OrderTimeline
                            status={status}
                            createdAt={createdAt}
                        />


                        {/* =============================================
                           ORDER ITEMS
                        ============================================= */}

                        <section className="tracking-card">

                            <div className="tracking-card-header">

                                <div>

                                    <span>
                                        YOUR PURCHASE
                                    </span>

                                    <h2>
                                        Order Items
                                    </h2>

                                </div>

                                <strong>
                                    {totalItems}{" "}
                                    {totalItems === 1
                                        ? "Item"
                                        : "Items"}
                                </strong>

                            </div>


                            <div className="tracking-items">

                                {items.length === 0 ? (

                                    <div className="tracking-empty-items">

                                        <i className="bi bi-bag-x" />

                                        <p>
                                            Product information
                                            is unavailable.
                                        </p>

                                    </div>

                                ) : (

                                    items.map(
                                        (
                                            item,
                                            index
                                        ) => {

                                            const quantity =
                                                getQuantity(
                                                    item
                                                );

                                            const price =
                                                Number(
                                                    item?.price ??
                                                    item?.sellingPrice ??
                                                    item?.salePrice ??
                                                    0
                                                ) || 0;

                                            const variant =
                                                item?.variant ||
                                                item?.size ||
                                                item?.selectedSize ||
                                                "";

                                            return (

                                                <article
                                                    className="tracking-item"
                                                    key={
                                                        item?.id ||
                                                        item?._id ||
                                                        item?.productId ||
                                                        index
                                                    }
                                                >

                                                    <div className="tracking-item-image">

                                                        <img
                                                            src={getProductImage(
                                                                item
                                                            )}
                                                            alt={getProductName(
                                                                item
                                                            )}
                                                            onError={(
                                                                event
                                                            ) => {

                                                                if (
                                                                    event
                                                                        .currentTarget
                                                                        .dataset
                                                                        .fallback
                                                                ) {
                                                                    return;
                                                                }

                                                                event
                                                                    .currentTarget
                                                                    .dataset
                                                                    .fallback =
                                                                    "true";

                                                                event
                                                                    .currentTarget
                                                                    .src =
                                                                    PLACEHOLDER_IMAGE;

                                                            }}
                                                        />

                                                        <span>
                                                            {quantity}
                                                        </span>

                                                    </div>


                                                    <div className="tracking-item-info">

                                                        <h3>
                                                            {getProductName(
                                                                item
                                                            )}
                                                        </h3>

                                                        {item?.category && (
                                                            <span>
                                                                {item.category}
                                                            </span>
                                                        )}

                                                        {variant && (
                                                            <small>
                                                                Variant:{" "}
                                                                <strong>
                                                                    {variant}
                                                                </strong>
                                                            </small>
                                                        )}

                                                        <p>
                                                            {formatPrice(
                                                                price
                                                            )}
                                                            {" × "}
                                                            {quantity}
                                                        </p>

                                                    </div>


                                                    <strong className="tracking-item-total">
                                                        {formatPrice(
                                                            price *
                                                            quantity
                                                        )}
                                                    </strong>

                                                </article>

                                            );
                                        }
                                    )

                                )}

                            </div>

                        </section>


                        {/* =============================================
                           DELIVERY ADDRESS
                        ============================================= */}

                        <section className="tracking-card">

                            <div className="tracking-card-header">

                                <div>

                                    <span>
                                        DELIVERY
                                    </span>

                                    <h2>
                                        Delivery Address
                                    </h2>

                                </div>

                                <i className="bi bi-geo-alt" />

                            </div>


                            <div className="tracking-address-box">

                                <div className="tracking-address-icon">
                                    <i className="bi bi-house-check" />
                                </div>

                                <div>

                                    <strong>
                                        {customerName}
                                    </strong>

                                    {addressLine && (
                                        <p>
                                            {addressLine}
                                        </p>
                                    )}

                                    {apartment && (
                                        <p>
                                            {apartment}
                                        </p>
                                    )}

                                    {(city ||
                                        state ||
                                        pincode) && (

                                        <p>

                                            {city}

                                            {city && state
                                                ? ", "
                                                : ""}

                                            {state}

                                            {(city ||
                                                state) &&
                                                pincode
                                                ? " - "
                                                : ""}

                                            {pincode}

                                        </p>

                                    )}

                                    {customerPhone && (
                                        <p>
                                            <i className="bi bi-telephone" />
                                            {" "}
                                            {customerPhone}
                                        </p>
                                    )}

                                </div>

                            </div>

                        </section>

                    </div>


                    {/* =================================================
                       RIGHT SIDEBAR
                    ================================================= */}

                    <aside className="tracking-sidebar">


                        {/* =============================================
                           ORDER SUMMARY
                        ============================================= */}

                        <section className="tracking-card tracking-summary-card">

                            <div className="tracking-card-header">

                                <div>

                                    <span>
                                        PAYMENT
                                    </span>

                                    <h2>
                                        Order Summary
                                    </h2>

                                </div>

                                <i className="bi bi-receipt" />

                            </div>


                            <div className="tracking-summary-list">

                                <div>
                                    <span>
                                        Subtotal
                                    </span>

                                    <strong>
                                        {formatPrice(
                                            subtotal
                                        )}
                                    </strong>
                                </div>


                                <div>
                                    <span>
                                        Delivery
                                    </span>

                                    <strong>
                                        {deliveryCharge === 0
                                            ? "FREE"
                                            : formatPrice(
                                                deliveryCharge
                                            )}
                                    </strong>
                                </div>


                                {discount > 0 && (
                                    <div className="tracking-discount">
                                        <span>
                                            Discount
                                        </span>

                                        <strong>
                                            -{" "}
                                            {formatPrice(
                                                discount
                                            )}
                                        </strong>
                                    </div>
                                )}


                                {couponDiscount > 0 && (
                                    <div className="tracking-discount">
                                        <span>
                                            Coupon
                                        </span>

                                        <strong>
                                            -{" "}
                                            {formatPrice(
                                                couponDiscount
                                            )}
                                        </strong>
                                    </div>
                                )}

                            </div>


                            <div className="tracking-summary-divider" />


                            <div className="tracking-summary-total">

                                <span>
                                    Total
                                </span>

                                <strong>
                                    {formatPrice(
                                        total
                                    )}
                                </strong>

                            </div>

                        </section>


                        {/* =============================================
                           PAYMENT
                        ============================================= */}

                        <section className="tracking-card">

                            <div className="tracking-card-header">

                                <div>

                                    <span>
                                        PAYMENT
                                    </span>

                                    <h2>
                                        Payment Details
                                    </h2>

                                </div>

                                <i className="bi bi-credit-card" />

                            </div>


                            <div className="tracking-payment">

                                <div className="tracking-payment-icon">
                                    <i className="bi bi-wallet2" />
                                </div>

                                <div>

                                    <strong>
                                        {paymentMethod}
                                    </strong>

                                    <span>
                                        Payment Method
                                    </span>

                                </div>

                            </div>


                            <div
                                className={`tracking-payment-status ${
                                    String(
                                        paymentStatus
                                    )
                                        .toLowerCase()
                                        .replace(
                                            /\s+/g,
                                            "-"
                                        )
                                }`}
                            >

                                <i className="bi bi-check-circle" />

                                {paymentStatus}

                            </div>

                        </section>


                        {/* =============================================
                           DELIVERY INFO
                        ============================================= */}

                        <section className="tracking-card">

                            <div className="tracking-delivery-info">

                                <div className="tracking-delivery-icon">
                                    <i className="bi bi-truck" />
                                </div>

                                <div>

                                    <span>
                                        ESTIMATED DELIVERY
                                    </span>

                                    <strong>
                                        {estimatedDelivery}
                                    </strong>

                                </div>

                            </div>

                        </section>


                        {/* =============================================
                           ACTIONS
                        ============================================= */}

                        <div className="tracking-actions">

                            <Link
                                to={`/orders/${
                                    order?.id ||
                                    order?.orderId ||
                                    order?.orderNumber
                                }`}
                                className="tracking-primary-button"
                            >
                                <i className="bi bi-receipt" />
                                View Order Details
                            </Link>

                            <Link
                                to="/orders"
                                className="tracking-secondary-button"
                            >
                                <i className="bi bi-box-seam" />
                                My Orders
                            </Link>

                        </div>

                    </aside>

                </div>

            </div>

        </main>
    );
};


export default TrackingPage;