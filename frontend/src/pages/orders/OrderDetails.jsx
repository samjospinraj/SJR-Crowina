import React, {
    useCallback,
    useEffect,
    useMemo,
    useState,
} from "react";

import {
    Link,
    useParams,
} from "react-router-dom";

import "bootstrap-icons/font/bootstrap-icons.css";

/* =====================================================
   LAYOUT
===================================================== */

import Header from "../../components/header/Header";
import Footer from "../../components/footer/Footer";

/* =====================================================
   ORDER COMPONENTS
===================================================== */

import OrderItem from "../../components/orders/OrderItem";
import OrderSummary from "../../components/orders/OrderSummary";
import OrderTimeline from "../../components/orders/OrderTimeline";
import TrackingStatus from "../../components/orders/TrackingStatus";
import DeliveryEstimate from "../../components/orders/DeliveryEstimate";
import OrderActions from "../../components/orders/OrderActions";
import CancelOrderModal from "../../components/orders/CancelOrderModal";

/* =====================================================
   CONTEXT
===================================================== */

import { useAuth } from "../../contexts/AuthContext";
import { useOrders } from "../../contexts/OrderContext";

/* =====================================================
   CSS
===================================================== */

import "../../styles/orders/OrderDetails.css";


/* =====================================================
   HELPERS
===================================================== */

const toNumber = (value) => {

    const number = Number(value);

    return Number.isFinite(number)
        ? number
        : 0;
};


const normalizeText = (value) => {

    return String(value ?? "")
        .trim()
        .toLowerCase();
};


/* =====================================================
   ORDER STATUS
===================================================== */

const normalizeStatus = (value) => {

    const status = normalizeText(
        value || "pending"
    )
        .replace(/-/g, "_")
        .replace(/\s+/g, "_");

    const aliases = {

        created: "placed",

        order_placed: "placed",

        orderplaced: "placed",

        confirm: "confirmed",

        order_confirmed: "confirmed",

        orderconfirmed: "confirmed",

        packing: "processing",

        preparing: "processing",

        processing_order: "processing",

        ready_to_ship: "packed",

        readytoship: "packed",

        shipping: "shipped",

        in_transit: "shipped",

        intransit: "shipped",

        outfordelivery: "out_for_delivery",

        complete: "delivered",

        completed: "delivered",

        canceled: "cancelled",

        cancel: "cancelled",

        canceled_order: "cancelled",

        delivery_failed: "failed",

        deliveryfailed: "failed",

        return: "returned",

        partial_cancelled: "partially_cancelled",

        partially_cancel: "partially_cancelled",

        partially_canceled: "partially_cancelled",

        partiallycancelled: "partially_cancelled",

    };

    return aliases[status] || status;
};


const formatStatus = (status) => {

    const normalized =
        normalizeStatus(status);

    if (
        normalized ===
        "out_for_delivery"
    ) {
        return "Out for Delivery";
    }

    if (
        normalized ===
        "partially_cancelled"
    ) {
        return "Partially Cancelled";
    }

    return normalized
        .replace(/[_-]/g, " ")
        .replace(/\b\w/g, (char) =>
            char.toUpperCase()
        );
};


/* =====================================================
   DATE
===================================================== */

const formatDate = (value) => {

    if (!value) {
        return "Date unavailable";
    }

    const date =
        new Date(value);

    if (
        Number.isNaN(
            date.getTime()
        )
    ) {
        return "Date unavailable";
    }

    return date.toLocaleDateString(
        "en-IN",
        {
            day: "2-digit",
            month: "long",
            year: "numeric",
        }
    );
};


const formatDateTime = (value) => {

    if (!value) {
        return "Date unavailable";
    }

    const date =
        new Date(value);

    if (
        Number.isNaN(
            date.getTime()
        )
    ) {
        return "Date unavailable";
    }

    return date.toLocaleString(
        "en-IN",
        {
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
        }
    );
};


/* =====================================================
   PAYMENT
===================================================== */

const getPaymentName = (payment) => {

    if (!payment) {
        return "Cash on Delivery";
    }

    if (
        typeof payment ===
        "string"
    ) {
        return payment;
    }

    return (
        payment.title ||
        payment.name ||
        payment.label ||
        payment.method ||
        payment.type ||
        payment.id ||
        "Cash on Delivery"
    );
};


const getPaymentId = (payment) => {

    if (!payment) {
        return "cod";
    }

    if (
        typeof payment ===
        "string"
    ) {
        return normalizeText(
            payment
        )
            .replace(/-/g, "_")
            .replace(/\s+/g, "_");
    }

    return normalizeText(
        payment.id ||
        payment.method ||
        payment.type ||
        "cod"
    )
        .replace(/-/g, "_")
        .replace(/\s+/g, "_");
};


const getPaymentIcon = (paymentId) => {

    switch (
        normalizeText(paymentId)
    ) {

        case "upi":
            return "bi bi-phone";

        case "card":
        case "credit_card":
        case "debit_card":
            return "bi bi-credit-card-2-front";

        case "netbanking":
        case "net_banking":
            return "bi bi-bank";

        case "wallet":
            return "bi bi-wallet2";

        case "cod":
        case "cash_on_delivery":
            return "bi bi-cash-stack";

        default:
            return "bi bi-credit-card";
    }
};


/* =====================================================
   PAYMENT STATUS
===================================================== */

const normalizePaymentStatus = (
    status,
    paymentId
) => {

    if (!status) {

        if (
            paymentId === "cod" ||
            paymentId ===
            "cash_on_delivery"
        ) {
            return "pending";
        }

        return "paid";
    }

    const normalized =
        normalizeText(status)
            .replace(/-/g, "_")
            .replace(/\s+/g, "_");

    switch (normalized) {

        case "success":
        case "successful":
        case "completed":
        case "complete":
        case "paid":
            return "paid";

        case "cancelled":
        case "canceled":
            return "cancelled";

        case "refund":
        case "refunded":
            return "refunded";

        case "failed":
        case "failure":
            return "failed";

        case "pending":
        case "processing":
            return "pending";

        default:
            return normalized;
    }
};


const getPaymentStatusLabel = (
    status
) => {

    switch (
        normalizePaymentStatus(status)
    ) {

        case "paid":
            return "Paid";

        case "pending":
            return "Pending";

        case "failed":
            return "Failed";

        case "refunded":
            return "Refunded";

        case "cancelled":
            return "Cancelled";

        default:
            return formatStatus(status);
    }
};


const getPaymentStatusIcon = (
    status
) => {

    switch (
        normalizePaymentStatus(status)
    ) {

        case "paid":
            return "bi bi-check-circle-fill";

        case "failed":
            return "bi bi-x-circle-fill";

        case "refunded":
            return "bi bi-arrow-counterclockwise";

        case "cancelled":
            return "bi bi-x-circle";

        default:
            return "bi bi-clock";
    }
};


/* =====================================================
   ITEM ID
===================================================== */

const getItemId = (
    item,
    index = 0
) => {

    if (
        item?.itemId !==
        undefined &&
        item?.itemId !== null
    ) {
        return String(
            item.itemId
        );
    }

    if (
        item?.orderItemId !==
        undefined &&
        item?.orderItemId !== null
    ) {
        return String(
            item.orderItemId
        );
    }

    if (
        item?.lineItemId !==
        undefined &&
        item?.lineItemId !== null
    ) {
        return String(
            item.lineItemId
        );
    }

    if (
        item?.id !==
        undefined &&
        item?.id !== null
    ) {
        return `${item.id}-${index}`;
    }

    if (
        item?.productId !==
        undefined &&
        item?.productId !== null
    ) {
        return `${item.productId}-${index}`;
    }

    if (
        item?._id !==
        undefined &&
        item?._id !== null
    ) {
        return `${item._id}-${index}`;
    }

    return `order-item-${index}`;
};


const getItemKey = (
    item,
    index
) => {

    return getItemId(
        item,
        index
    );
};


/* =====================================================
   ITEM STATUS
===================================================== */

const getItemStatus = (
    item
) => {

    return normalizeStatus(
        item?.status ||
        "pending"
    );
};


const isItemDelivered = (
    item
) => {

    return (
        getItemStatus(item) ===
        "delivered"
    );
};


const isItemCancelled = (
    item
) => {

    const status =
        getItemStatus(item);

    return (
        status === "cancelled" ||
        status === "canceled"
    );
};


const isItemCancelable = (
    item
) => {

    return (
        !isItemDelivered(item) &&
        !isItemCancelled(item)
    );
};


/* =====================================================
   ORDER CANCELLATION
===================================================== */

const CANCELABLE_STATUSES = [

    "pending",

    "placed",

    "confirmed",

    "processing",

    "packed",

];


const isOrderCancelable = (
    status
) => {

    return CANCELABLE_STATUSES.includes(
        normalizeStatus(status)
    );
};


/* =====================================================
   ORDER IDENTIFIERS
===================================================== */

const getOrderIdentifiers = (
    order
) => {

    if (!order) {
        return [];
    }

    return [

        order.id,

        order.orderId,

        order.orderNumber,

        order._id,

    ]
        .filter(
            (value) =>
                value !== undefined &&
                value !== null &&
                String(value).trim() !== ""
        )
        .map(
            (value) =>
                String(value)
        );
};


/* =====================================================
   COMPONENT
===================================================== */

const OrderDetails = () => {

    const {
        orderId: routeOrderId,
    } = useParams();


    /* =================================================
       AUTH
    ================================================= */

    const {
        user,
    } = useAuth();


    /* =================================================
       ORDER CONTEXT
    ================================================= */

    const {
        orders = [],

        isOrdersLoaded = false,

        refreshOrders,

        updateOrderStatus,

    } = useOrders();


    /* =================================================
       MODAL
    ================================================= */

    const [
        showCancelModal,
        setShowCancelModal,
    ] = useState(false);


    const [
        selectedCancelOrder,
        setSelectedCancelOrder,
    ] = useState(null);


    const [
        cancelLoading,
        setCancelLoading,
    ] = useState(false);


    /* =================================================
       REFRESH
    ================================================= */

    const [
        hasAttemptedRefresh,
        setHasAttemptedRefresh,
    ] = useState(false);


    /* =================================================
       ROUTE ORDER ID
    ================================================= */

    const orderId = useMemo(() => {

        if (!routeOrderId) {
            return "";
        }

        try {

            return decodeURIComponent(
                routeOrderId
            );

        } catch {

            return routeOrderId;

        }

    }, [
        routeOrderId,
    ]);


    /* =================================================
       FIND ORDER
    ================================================= */

    const order = useMemo(() => {

        if (
            !Array.isArray(orders) ||
            !orderId
        ) {
            return null;
        }

        const requestedId =
            String(orderId);

        return (
            orders.find(
                (item) => {

                    return getOrderIdentifiers(
                        item
                    ).some(
                        (id) =>
                            String(id) ===
                            requestedId
                    );

                }
            ) || null
        );

    }, [
        orders,
        orderId,
    ]);


    /* =================================================
       SELF REFRESH
    ================================================= */

    useEffect(() => {

        if (
            !isOrdersLoaded ||
            order ||
            hasAttemptedRefresh ||
            typeof refreshOrders !==
            "function"
        ) {
            return;
        }

        setHasAttemptedRefresh(
            true
        );

        Promise.resolve(
            refreshOrders()
        ).catch(
            (error) => {

                console.error(
                    "Order refresh failed:",
                    error
                );

            }
        );

    }, [
        isOrdersLoaded,
        order,
        hasAttemptedRefresh,
        refreshOrders,
    ]);


    /* =================================================
       BASIC ORDER DATA
    ================================================= */

    const items = useMemo(
        () => {

            return Array.isArray(
                order?.items
            )
                ? order.items
                : [];

        },
        [
            order,
        ]
    );


    const orderNumber =
        order?.orderNumber ||
        order?.orderId ||
        order?.id ||
        order?._id ||
        orderId ||
        "N/A";


    const status =
        normalizeStatus(
            order?.status
        );


    const createdAt =
        order?.createdAt ||
        order?.orderDate ||
        order?.createdDate ||
        order?.placedAt ||
        null;


    const updatedAt =
        order?.updatedAt ||
        order?.lastUpdatedAt ||
        createdAt;


    /* =================================================
       CUSTOMER
    ================================================= */

    const customer =
        order?.customer ||
        order?.customerInfo ||
        {};


    const customerType =
        customer.type ||
        customer.customerType ||
        order?.customerType ||
        (
            order?.userId
                ? "user"
                : "guest"
        );


    const isGuestOrder =
        normalizeText(
            customerType
        ) === "guest";


    const customerName =
        customer.name ||
        customer.fullName ||
        customer.customerName ||
        order?.customerName ||
        user?.name ||
        "Guest Customer";


    const customerEmail =
        customer.email ||
        customer.emailAddress ||
        order?.customerEmail ||
        user?.email ||
        "";


    const customerPhone =
        customer.phone ||
        customer.mobile ||
        customer.phoneNumber ||
        order?.customerPhone ||
        user?.phone ||
        "";


    /* =================================================
       ADDRESS
    ================================================= */

    const address =
        order?.deliveryAddress ||
        order?.shippingAddress ||
        order?.address ||
        {};


    const fullAddress = [

        address.address,

        address.addressLine1,

        address.addressLine2,

        address.apartment,

        address.landmark,

        address.area,

        address.city,

        address.district,

        address.state,

        address.pincode ||
        address.postalCode,

    ]
        .filter(Boolean)
        .join(", ");


    const addressType =
        address.addressType ||
        address.type ||
        "Home";


    /* =================================================
       DELIVERY
    ================================================= */

    const rawDeliveryMethod =
        order?.deliveryMethod;


    const deliveryMethod =
        rawDeliveryMethod &&
        typeof rawDeliveryMethod ===
        "object"
            ? rawDeliveryMethod
            : {};


    const deliveryName =
        deliveryMethod.title ||
        deliveryMethod.name ||
        deliveryMethod.label ||
        (
            typeof rawDeliveryMethod ===
            "string"
                ? rawDeliveryMethod
                : "Standard Delivery"
        );


    const estimatedDelivery =
        order?.estimatedDelivery ||
        order?.estimatedDeliveryDate ||
        order?.expectedDelivery ||
        order?.expectedDeliveryDate ||
        deliveryMethod.estimatedDelivery ||
        deliveryMethod.estimatedDate ||
        deliveryMethod.expectedDate ||
        deliveryMethod.maximumDelivery ||
        null;


    const deliveryPartner =
        order?.deliveryPartner ||
        order?.deliveryAgent ||
        order?.shippingPartner ||
        null;


    /* =================================================
       SELLER
    ================================================= */

    const seller =
        order?.seller ||
        order?.sellerInfo ||
        (
            items.length > 0
                ? items[0]?.sellerInfo ||
                items[0]?.seller ||
                null
                : null
        );


    /* =================================================
       PAYMENT
    ================================================= */

    const paymentMethod =
        order?.paymentMethod ||
        order?.payment ||
        null;


    const paymentId =
        getPaymentId(
            paymentMethod
        );


    const paymentName =
        getPaymentName(
            paymentMethod
        );


    const paymentIcon =
        getPaymentIcon(
            paymentId
        );


    const paymentStatus =
        normalizePaymentStatus(
            order?.paymentStatus,
            paymentId
        );


    const paymentStatusLabel =
        getPaymentStatusLabel(
            paymentStatus
        );


    const paymentStatusIcon =
        getPaymentStatusIcon(
            paymentStatus
        );


    /* =================================================
       PRICING
    ================================================= */

    const pricing =
        order?.pricing ||
        order?.priceSummary ||
        {};


    const subtotal =
        Math.max(
            0,
            toNumber(
                pricing.subtotal ??
                pricing.subTotal ??
                order?.subtotal ??
                0
            )
        );


    const deliveryFee =
        Math.max(
            0,
            toNumber(
                pricing.deliveryCharge ??
                pricing.deliveryFee ??
                pricing.shipping ??
                order?.deliveryFee ??
                0
            )
        );


    const discount =
        Math.max(
            0,
            toNumber(
                pricing.discount ??
                order?.discount ??
                0
            )
        );


    const couponDiscount =
        Math.max(
            0,
            toNumber(
                pricing.couponDiscount ??
                order?.couponDiscount ??
                0
            )
        );


    const calculatedTotal =
        Math.max(
            0,
            subtotal +
            deliveryFee -
            discount -
            couponDiscount
        );


    const storedTotal =
        pricing.total ??
        pricing.grandTotal ??
        order?.total ??
        order?.grandTotal;


    const total =
        storedTotal !==
            undefined &&
        storedTotal !==
            null &&
        Number.isFinite(
            Number(storedTotal)
        )
            ? Math.max(
                0,
                Number(storedTotal)
            )
            : calculatedTotal;


    /* =================================================
       ITEM COUNTS
    ================================================= */

    const totalItems =
        items.reduce(
            (
                sum,
                item
            ) => {

                return (
                    sum +
                    Math.max(
                        0,
                        toNumber(
                            item?.quantity ??
                            item?.qty ??
                            item?.count ??
                            0
                        )
                    )
                );

            },
            0
        );


    const activeItems =
        useMemo(
            () => {

                return items.filter(
                    isItemCancelable
                );

            },
            [
                items,
            ]
        );


    const activeItemQuantity =
        activeItems.reduce(
            (
                sum,
                item
            ) => {

                return (
                    sum +
                    Math.max(
                        0,
                        toNumber(
                            item?.quantity ??
                            item?.qty ??
                            item?.count ??
                            0
                        )
                    )
                );

            },
            0
        );


    const cancelledItems =
        items.filter(
            isItemCancelled
        );


    const deliveredItems =
        items.filter(
            isItemDelivered
        );


    /* =================================================
       TIMELINE
    ================================================= */

    const timelineStatus =
        status === "pending"
            ? "placed"
            : status;


    /* =================================================
       CANCEL ORDER
    ================================================= */

    const handleCancel =
        useCallback(
            (
                selectedOrder,
                selectedItemId = null
            ) => {

                const targetOrder =
                    selectedOrder ||
                    order;

                if (!targetOrder) {
                    return;
                }

                if (
                    !isOrderCancelable(
                        targetOrder.status
                    )
                ) {
                    return;
                }

                const modalOrder = {

                    ...targetOrder,

                    selectedItemId:
                        selectedItemId
                            ? String(
                                selectedItemId
                            )
                            : null,

                };

                setSelectedCancelOrder(
                    modalOrder
                );

                setShowCancelModal(
                    true
                );

            },
            [
                order,
            ]
        );


    /* =================================================
       CLOSE MODAL
    ================================================= */

    const handleCloseCancelModal =
        useCallback(
            () => {

                if (
                    cancelLoading
                ) {
                    return;
                }

                setShowCancelModal(
                    false
                );

                setSelectedCancelOrder(
                    null
                );

            },
            [
                cancelLoading,
            ]
        );


    /* =================================================
       CONFIRM CANCEL
    ================================================= */

    const handleConfirmCancel =
        useCallback(
            async (
                cancelData
            ) => {

                const targetOrder =
                    selectedCancelOrder ||
                    order;

                if (!targetOrder) {
                    return;
                }


                const targetOrderId =
                    targetOrder.orderId ||
                    targetOrder.orderNumber ||
                    targetOrder.id ||
                    targetOrder._id;


                if (!targetOrderId) {
                    return;
                }


                const currentItems =
                    Array.isArray(
                        targetOrder.items
                    )
                        ? targetOrder.items
                        : [];


                const selectedItemIds =
                    Array.isArray(
                        cancelData?.selectedItemIds
                    )
                        ? cancelData.selectedItemIds
                            .map(
                                (id) =>
                                    String(id)
                            )
                            .filter(Boolean)
                        : [];


                /*
                 * If modal passes one selected item
                 * separately, include it.
                 */

                const preselectedItemId =
                    targetOrder.selectedItemId;


                if (
                    preselectedItemId &&
                    !selectedItemIds.includes(
                        String(
                            preselectedItemId
                        )
                    )
                ) {

                    selectedItemIds.push(
                        String(
                            preselectedItemId
                        )
                    );

                }


                const reason =
                    String(
                        cancelData?.reason ||
                        ""
                    ).trim();


                if (!reason) {

                    return;

                }


                const activeOrderItems =
                    currentItems.filter(
                        isItemCancelable
                    );


                /*
                 * Whole order cancellation.
                 */

                const cancellingWholeOrder =
                    selectedItemIds.length === 0;


                /*
                 * Verify selected IDs actually
                 * belong to active order items.
                 */

                const validSelectedItemIds =
                    selectedItemIds.filter(
                        (selectedId) => {

                            return activeOrderItems.some(
                                (
                                    item,
                                    index
                                ) =>
                                    String(
                                        getItemId(
                                            item,
                                            index
                                        )
                                    ) ===
                                    String(
                                        selectedId
                                    )
                            );

                        }
                    );


                const isCancellingSpecificItems =
                    validSelectedItemIds.length >
                    0;


                let newOrderStatus;


                if (
                    cancellingWholeOrder
                ) {

                    newOrderStatus =
                        "cancelled";

                } else {

                    const remainingActiveItems =
                        activeOrderItems.filter(
                            (
                                item,
                                index
                            ) => {

                                const itemId =
                                    getItemId(
                                        item,
                                        index
                                    );

                                return !validSelectedItemIds.includes(
                                    String(
                                        itemId
                                    )
                                );

                            }
                        );


                    newOrderStatus =
                        remainingActiveItems.length ===
                        0
                            ? "cancelled"
                            : "partially_cancelled";

                }


                try {

                    setCancelLoading(
                        true
                    );


                    if (
                        typeof updateOrderStatus !==
                        "function"
                    ) {

                        throw new Error(
                            "updateOrderStatus is not available."
                        );

                    }


                    await updateOrderStatus(
                        targetOrderId,
                        newOrderStatus,
                        {

                            reason,

                            cancelReason:
                                reason,

                            selectedItemIds:
                                isCancellingSpecificItems
                                    ? validSelectedItemIds
                                    : [],

                            cancelledItemIds:
                                isCancellingSpecificItems
                                    ? validSelectedItemIds
                                    : [],

                            cancelEntireOrder:
                                cancellingWholeOrder,

                            cancelledAt:
                                new Date()
                                    .toISOString(),

                            cancelledBy:
                                isGuestOrder
                                    ? "guest"
                                    : "customer",

                        }
                    );


                    if (
                        typeof refreshOrders ===
                        "function"
                    ) {

                        await refreshOrders();

                    }


                    setShowCancelModal(
                        false
                    );

                    setSelectedCancelOrder(
                        null
                    );


                } catch (error) {

                    console.error(
                        "Cancellation failed:",
                        error
                    );

                    window.alert(
                        "Unable to cancel the order. Please try again."
                    );

                } finally {

                    setCancelLoading(
                        false
                    );

                }

            },
            [
                selectedCancelOrder,
                order,
                updateOrderStatus,
                refreshOrders,
                isGuestOrder,
            ]
        );


    /* =================================================
       CANCEL ITEM
    ================================================= */

    const handleCancelItem =
        useCallback(
            (item) => {

                if (!item) {
                    return;
                }

                if (
                    !isItemCancelable(
                        item
                    )
                ) {
                    return;
                }

                if (
                    !isOrderCancelable(
                        status
                    )
                ) {
                    return;
                }

                const itemId =
                    getItemId(
                        item
                    );

                handleCancel(
                    order,
                    itemId
                );

            },
            [
                order,
                status,
                handleCancel,
            ]
        );


    /* =================================================
       REORDER
    ================================================= */

    const handleReorder =
        useCallback(
            (
                selectedOrder
            ) => {

                if (!selectedOrder) {
                    return;
                }

                /*
                 * Connect your CartContext here.
                 */

                console.log(
                    "Reorder:",
                    selectedOrder
                );

            },
            []
        );


    /* =================================================
       LOADING
    ================================================= */

    if (!isOrdersLoaded) {

        return (
            <>
                <Header />

                <main className="order-details-page">

                    <div className="order-details-container">

                        <section className="order-details-loading">

                            <div className="order-details-spinner" />

                            <span>
                                ORDER DETAILS
                            </span>

                            <h2>
                                Loading Order Details
                            </h2>

                            <p>
                                Please wait while we retrieve your order.
                            </p>

                        </section>

                    </div>

                </main>

                <Footer />
            </>
        );
    }


    /* =================================================
       WAITING
    ================================================= */

    if (
        !order &&
        !hasAttemptedRefresh
    ) {

        return (
            <>
                <Header />

                <main className="order-details-page">

                    <div className="order-details-container">

                        <section className="order-details-loading">

                            <div className="order-details-spinner" />

                            <span>
                                ORDER DETAILS
                            </span>

                            <h2>
                                Loading Order Details
                            </h2>

                            <p>
                                Synchronizing your order information.
                            </p>

                        </section>

                    </div>

                </main>

                <Footer />
            </>
        );
    }


    /* =================================================
       NOT FOUND
    ================================================= */

    if (!order) {

        return (
            <>
                <Header />

                <main className="order-details-page">

                    <div className="order-details-container">

                        <section className="order-not-found">

                            <div className="order-not-found-icon">

                                <i className="bi bi-box-seam" />

                            </div>

                            <span>
                                ORDER DETAILS
                            </span>

                            <h1>
                                Order Not Found
                            </h1>

                            <p>
                                We couldn't find the order you're looking for.
                            </p>

                            <div className="order-not-found-actions">

                                <Link
                                    to="/orders"
                                    className="back-orders-button"
                                >
                                    <i className="bi bi-arrow-left" />

                                    Back to Orders
                                </Link>

                                <Link
                                    to="/"
                                    className="back-home-button"
                                >
                                    <i className="bi bi-house" />

                                    Go Home
                                </Link>

                            </div>

                        </section>

                    </div>

                </main>

                <Footer />
            </>
        );
    }


    /* =================================================
       RENDER
    ================================================= */

    return (

        <>
            <Header />

            <main className="order-details-page">

                <div className="order-details-container">


                    {/* =================================================
                        NAVIGATION
                    ================================================= */}

                    <div className="order-details-navigation">

                        <Link
                            to="/orders"
                            className="order-details-back"
                        >

                            <i className="bi bi-arrow-left" />

                            Back to Orders

                        </Link>


                        <Link
                            to="/"
                            className="order-details-home"
                        >

                            <i className="bi bi-house" />

                            Go Home

                        </Link>

                    </div>


                    {/* =================================================
                        HEADER
                    ================================================= */}

                    <header className="order-details-header">

                        <div className="order-details-header-main">

                            <span className="order-details-label">

                                <i className="bi bi-receipt" />

                                ORDER DETAILS

                            </span>


                            <h1>
                                Order #{orderNumber}
                            </h1>


                            <p>

                                <i className="bi bi-calendar3" />

                                Placed on{" "}

                                {formatDate(
                                    createdAt
                                )}

                            </p>

                        </div>


                        <span
                            className={[
                                "order-details-status",
                                `status-${status}`,
                            ].join(" ")}
                        >

                            <i className="bi bi-circle-fill" />

                            {formatStatus(
                                status
                            )}

                        </span>

                    </header>


                    {/* =================================================
                        CUSTOMER TYPE
                    ================================================= */}

                    <section
                        className={[
                            "order-details-customer-type",

                            isGuestOrder
                                ? "guest-order"
                                : "registered-order",

                        ].join(" ")}
                    >

                        <div className="customer-type-icon">

                            <i
                                className={
                                    isGuestOrder
                                        ? "bi bi-person"
                                        : "bi bi-person-check"
                                }
                            />

                        </div>


                        <div className="customer-type-content">

                            <strong>

                                {isGuestOrder
                                    ? "Guest Order"
                                    : "Account Order"}

                            </strong>


                            <span>

                                {isGuestOrder
                                    ? "This order was placed without signing in."
                                    : "This order is linked to your account."}

                            </span>

                        </div>


                        <span className="customer-type-badge">

                            {isGuestOrder
                                ? "GUEST"
                                : "ACCOUNT"}

                        </span>

                    </section>


                    {/* =================================================
                        TRACKING
                    ================================================= */}

                    <TrackingStatus
                        status={
                            status
                        }
                        showProgress={
                            true
                        }
                    />


                    {/* =================================================
                        MAIN GRID
                    ================================================= */}

                    <div className="order-details-grid">


                        {/* =================================================
                            LEFT
                        ================================================= */}

                        <div className="order-details-main">


                            {/* TIMELINE */}

                            <OrderTimeline
                                status={
                                    timelineStatus
                                }
                                createdAt={
                                    createdAt
                                }
                            />


                            {/* =================================================
                                PRODUCTS
                            ================================================= */}

                            <section className="order-details-card">

                                <div className="order-card-title">

                                    <div className="order-card-title-main">

                                        <div className="order-card-title-icon">

                                            <i className="bi bi-bag-check" />

                                        </div>


                                        <div>

                                            <span>
                                                ORDER ITEMS
                                            </span>

                                            <h2>
                                                Ordered Products
                                            </h2>

                                        </div>

                                    </div>


                                    <span className="order-card-count">

                                        <i className="bi bi-box-seam" />

                                        {totalItems}

                                        {" "}

                                        {totalItems === 1
                                            ? "item"
                                            : "items"}

                                    </span>

                                </div>


                                <div className="order-details-products">

                                    {items.length === 0 ? (

                                        <div className="no-order-items">

                                            <i className="bi bi-bag-x" />

                                            <strong>
                                                No products available
                                            </strong>

                                            <span>
                                                Product information is unavailable.
                                            </span>

                                        </div>

                                    ) : (

                                        items.map(
                                            (
                                                item,
                                                index
                                            ) => {

                                                const exactItemId =
                                                    getItemId(
                                                        item,
                                                        index
                                                    );

                                                const itemStatus =
                                                    getItemStatus(
                                                        item
                                                    );

                                                return (

                                                    <OrderItem
                                                        key={
                                                            getItemKey(
                                                                item,
                                                                index
                                                            )
                                                        }

                                                        item={{
                                                            ...item,

                                                            itemId:
                                                                exactItemId,

                                                            status:
                                                                itemStatus,

                                                        }}

                                                        showQuantity={
                                                            true
                                                        }

                                                        showTotal={
                                                            true
                                                        }

                                                        showCategory={
                                                            true
                                                        }

                                                        showVariant={
                                                            true
                                                        }

                                                        showCancel={
                                                            isItemCancelable(
                                                                item
                                                            ) &&
                                                            isOrderCancelable(
                                                                status
                                                            )
                                                        }

                                                        onCancel={
                                                            handleCancelItem
                                                        }

                                                    />

                                                );

                                            }
                                        )

                                    )}

                                </div>

                            </section>


                            {/* =================================================
                                ITEM SUMMARY
                            ================================================= */}

                            {(cancelledItems.length > 0 ||
                                deliveredItems.length > 0) && (

                                <section className="order-details-card order-item-status-card">

                                    <div className="order-card-title">

                                        <div className="order-card-title-main">

                                            <div className="order-card-title-icon">

                                                <i className="bi bi-info-circle" />

                                            </div>

                                            <div>

                                                <span>
                                                    ITEM STATUS
                                                </span>

                                                <h2>
                                                    Product Status Summary
                                                </h2>

                                            </div>

                                        </div>

                                    </div>


                                    <div className="item-status-summary">

                                        <div className="item-status-summary-box active">

                                            <strong>
                                                {activeItems.length}
                                            </strong>

                                            <span>
                                                Active
                                            </span>

                                        </div>


                                        <div className="item-status-summary-box cancelled">

                                            <strong>
                                                {cancelledItems.length}
                                            </strong>

                                            <span>
                                                Cancelled
                                            </span>

                                        </div>


                                        <div className="item-status-summary-box delivered">

                                            <strong>
                                                {deliveredItems.length}
                                            </strong>

                                            <span>
                                                Delivered
                                            </span>

                                        </div>

                                    </div>

                                </section>

                            )}


                            {/* =================================================
                                ADDRESS
                            ================================================= */}

                            <section className="order-details-card">

                                <div className="order-card-title">

                                    <div className="order-card-title-main">

                                        <div className="order-card-title-icon">

                                            <i className="bi bi-geo-alt" />

                                        </div>


                                        <div>

                                            <span>
                                                DELIVERY
                                            </span>

                                            <h2>
                                                Delivery Address
                                            </h2>

                                        </div>

                                    </div>

                                </div>


                                <div className="delivery-address">

                                    <div className="address-icon">

                                        <i className="bi bi-house-door-fill" />

                                    </div>


                                    <div className="address-content">

                                        <div className="address-name-row">

                                            <strong>
                                                {customerName}
                                            </strong>

                                            <span className="address-type">
                                                {addressType}
                                            </span>

                                        </div>


                                        <span className="address-main">

                                            {fullAddress ||
                                                "Address unavailable"}

                                        </span>


                                        {customerPhone && (

                                            <span>

                                                <i className="bi bi-telephone" />

                                                {customerPhone}

                                            </span>

                                        )}


                                        {customerEmail && (

                                            <span>

                                                <i className="bi bi-envelope" />

                                                {customerEmail}

                                            </span>

                                        )}

                                    </div>

                                </div>

                            </section>


                            {/* =================================================
                                DELIVERY ESTIMATE
                            ================================================= */}

                            <DeliveryEstimate
                                status={
                                    status
                                }

                                createdAt={
                                    createdAt
                                }

                                estimatedDelivery={
                                    estimatedDelivery
                                }

                                customer={{
                                    ...customer,

                                    name:
                                        customerName,

                                    phone:
                                        customerPhone,

                                    email:
                                        customerEmail,

                                }}

                                deliveryAddress={
                                    address
                                }

                                deliveryMethod={
                                    deliveryMethod
                                }

                                items={
                                    items
                                }

                                seller={
                                    seller
                                }

                                deliveryPartner={
                                    deliveryPartner
                                }

                            />


                            {/* =================================================
                                PAYMENT
                            ================================================= */}

                            <section className="order-details-card">

                                <div className="order-card-title">

                                    <div className="order-card-title-main">

                                        <div className="order-card-title-icon">

                                            <i className="bi bi-credit-card" />

                                        </div>


                                        <div>

                                            <span>
                                                PAYMENT
                                            </span>

                                            <h2>
                                                Payment Details
                                            </h2>

                                        </div>

                                    </div>

                                </div>


                                <div className="payment-info">

                                    <div className="payment-icon">

                                        <i
                                            className={
                                                paymentIcon
                                            }
                                        />

                                    </div>


                                    <div className="payment-method-content">

                                        <strong>
                                            {paymentName}
                                        </strong>


                                        <span>

                                            {paymentStatus ===
                                                "paid"
                                                ? "Payment completed successfully."
                                                : paymentStatus ===
                                                    "failed"
                                                    ? "Payment could not be completed."
                                                    : paymentStatus ===
                                                        "refunded"
                                                        ? "This payment has been refunded."
                                                        : "Payment will be processed according to your payment method."}

                                        </span>

                                    </div>


                                    <span
                                        className={[
                                            "payment-status",
                                            paymentStatus,
                                        ].join(" ")}
                                    >

                                        <i
                                            className={
                                                paymentStatusIcon
                                            }
                                        />

                                        {paymentStatusLabel}

                                    </span>

                                </div>

                            </section>


                            {/* =================================================
                                ACTIVITY
                            ================================================= */}

                            <section className="order-details-card">

                                <div className="order-card-title">

                                    <div className="order-card-title-main">

                                        <div className="order-card-title-icon">

                                            <i className="bi bi-clock-history" />

                                        </div>


                                        <div>

                                            <span>
                                                HISTORY
                                            </span>

                                            <h2>
                                                Order Activity
                                            </h2>

                                        </div>

                                    </div>

                                </div>


                                <div className="order-activity">

                                    <div className="activity-row">

                                        <div className="activity-icon success">

                                            <i className="bi bi-check-circle-fill" />

                                        </div>


                                        <div className="activity-content">

                                            <strong>
                                                Order Created
                                            </strong>

                                            <span>
                                                {formatDateTime(
                                                    createdAt
                                                )}
                                            </span>

                                        </div>

                                    </div>


                                    {updatedAt &&
                                        String(
                                            updatedAt
                                        ) !==
                                        String(
                                            createdAt
                                        ) && (

                                            <div className="activity-row">

                                                <div className="activity-icon">

                                                    <i className="bi bi-arrow-repeat" />

                                                </div>


                                                <div className="activity-content">

                                                    <strong>
                                                        Last Updated
                                                    </strong>

                                                    <span>
                                                        {formatDateTime(
                                                            updatedAt
                                                        )}
                                                    </span>

                                                </div>

                                            </div>

                                        )}


                                    {status ===
                                        "cancelled" && (

                                        <div className="activity-row">

                                            <div className="activity-icon cancelled">

                                                <i className="bi bi-x-circle-fill" />

                                            </div>


                                            <div className="activity-content">

                                                <strong>
                                                    Order Cancelled
                                                </strong>

                                                <span>
                                                    {formatDateTime(
                                                        updatedAt
                                                    )}
                                                </span>

                                            </div>

                                        </div>

                                    )}


                                    {status ===
                                        "partially_cancelled" && (

                                        <div className="activity-row">

                                            <div className="activity-icon cancelled">

                                                <i className="bi bi-dash-circle-fill" />

                                            </div>


                                            <div className="activity-content">

                                                <strong>
                                                    Partially Cancelled
                                                </strong>

                                                <span>
                                                    Some products from this order were cancelled.
                                                </span>

                                            </div>

                                        </div>

                                    )}

                                </div>

                            </section>

                        </div>


                        {/* =================================================
                            SIDEBAR
                        ================================================= */}

                        <aside className="order-details-sidebar">


                            <OrderSummary

                                subtotal={
                                    subtotal
                                }

                                deliveryFee={
                                    deliveryFee
                                }

                                discount={
                                    discount
                                }

                                couponDiscount={
                                    couponDiscount
                                }

                                total={
                                    total
                                }

                            />


                            {/* =================================================
                                ORDER INFORMATION
                            ================================================= */}

                            <section className="order-info-card">

                                <div className="order-info-header">

                                    <div className="order-info-header-icon">

                                        <i className="bi bi-receipt-cutoff" />

                                    </div>


                                    <div>

                                        <span>
                                            DETAILS
                                        </span>

                                        <h2>
                                            Order Information
                                        </h2>

                                    </div>

                                </div>


                                <div className="order-info-list">

                                    <div className="order-info-row">

                                        <span>
                                            Order ID
                                        </span>

                                        <strong>
                                            #{orderNumber}
                                        </strong>

                                    </div>


                                    <div className="order-info-row">

                                        <span>
                                            Order Date
                                        </span>

                                        <strong>
                                            {formatDate(
                                                createdAt
                                            )}
                                        </strong>

                                    </div>


                                    <div className="order-info-row">

                                        <span>
                                            Customer
                                        </span>

                                        <strong>
                                            {isGuestOrder
                                                ? "Guest"
                                                : "Registered"}
                                        </strong>

                                    </div>


                                    <div className="order-info-row">

                                        <span>
                                            Total Items
                                        </span>

                                        <strong>
                                            {totalItems}
                                        </strong>

                                    </div>


                                    <div className="order-info-row">

                                        <span>
                                            Active Items
                                        </span>

                                        <strong>
                                            {activeItemQuantity}
                                        </strong>

                                    </div>


                                    <div className="order-info-row">

                                        <span>
                                            Delivery
                                        </span>

                                        <strong>
                                            {deliveryName}
                                        </strong>

                                    </div>


                                    <div className="order-info-row">

                                        <span>
                                            Payment
                                        </span>

                                        <strong>
                                            {paymentName}
                                        </strong>

                                    </div>


                                    {order.paymentId && (

                                        <div className="order-info-row">

                                            <span>
                                                Payment ID
                                            </span>

                                            <strong>
                                                {order.paymentId}
                                            </strong>

                                        </div>

                                    )}

                                </div>

                            </section>


                            {/* =================================================
                                ACTIONS
                            ================================================= */}

                            <OrderActions

                                order={{
                                    ...order,

                                    orderNumber,

                                }}

                                onCancel={
                                    handleCancel
                                }

                                onReorder={
                                    handleReorder
                                }

                            />


                            {/* =================================================
                                SUPPORT
                            ================================================= */}

                            <section className="order-help-card">

                                <div className="order-help-icon">

                                    <i className="bi bi-headset" />

                                </div>


                                <div className="order-help-content">

                                    <span>
                                        SUPPORT
                                    </span>

                                    <strong>
                                        Need Help?
                                    </strong>

                                    <p>
                                        Contact our support team for delivery,
                                        payment, or refund related questions.
                                    </p>

                                </div>


                                <Link
                                    to="/support"
                                    className="order-help-button"
                                >

                                    Contact Support

                                    <i className="bi bi-arrow-right" />

                                </Link>

                            </section>

                        </aside>

                    </div>

                </div>

            </main>


            {/* =====================================================
                CANCEL MODAL
            ===================================================== */}

            <CancelOrderModal

                isOpen={
                    showCancelModal
                }

                order={
                    selectedCancelOrder ||
                    order
                }

                loading={
                    cancelLoading
                }

                onClose={
                    handleCloseCancelModal
                }

                onConfirm={
                    handleConfirmCancel
                }

            />


            <Footer />

        </>

    );
};


export default OrderDetails;