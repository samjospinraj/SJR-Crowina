import React, {
    useCallback,
    useEffect,
    useMemo,
    useState,
} from "react";

import {
    useNavigate,
} from "react-router-dom";

import "bootstrap-icons/font/bootstrap-icons.css";

import Header from "../../components/header/Header";
import Footer from "../../components/footer/Footer";
import OrderCard from "../../components/orders/OrderCard";

import {
    useAuth,
} from "../../contexts/AuthContext";

import {
    getOrdersByEmail,
    getGuestProfile,
} from "../../utils/checkout/checkoutStorage";

import "../../styles/orders/Orders.css";


/* =====================================================
   HELPERS
===================================================== */

/*
 * Convert any value into normalized lowercase text.
 */
const normalizeText = (value) => {
    return String(value ?? "")
        .trim()
        .toLowerCase();
};


/*
 * Normalize order status.

 * Examples:
 * "Out for Delivery"
 * "out-for-delivery"
 * "OUT_FOR_DELIVERY"
 *
 * all become:
 * "out_for_delivery"
 */
const normalizeStatus = (status) => {

    const value = normalizeText(status)
        .replace(/[-\s]+/g, "_");

    const aliases = {

        new: "pending",

        order_created: "placed",
        order_placed: "placed",
        orderplaced: "placed",
        created: "placed",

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

        canceled: "cancelled",
        cancel: "cancelled",
        canceled_order: "cancelled",

        partially_canceled: "partially_cancelled",
        partial_cancelled: "partially_cancelled",
        partial_canceled: "partially_cancelled",
        partially_cancelled_order:
            "partially_cancelled",

        return: "returned",

        delivery_failed: "failed",
        deliveryfailed: "failed",
    };

    return aliases[value] || value || "pending";
};


/*
 * Get a stable order ID.
 */
const getOrderId = (
    order,
    index = 0
) => {

    return (
        order?.orderNumber ||
        order?.orderId ||
        order?.id ||
        order?._id ||
        `order-${index}`
    );
};


/*
 * Get order total safely.
 */
const getOrderTotal = (order) => {

    const total =
        order?.pricing?.total ??
        order?.summary?.total ??
        order?.pricing?.grandTotal ??
        order?.summary?.grandTotal ??
        order?.grandTotal ??
        order?.total ??
        0;

    const number = Number(total);

    return Number.isFinite(number)
        ? number
        : 0;
};


/*
 * Get order date.
 */
const getOrderDate = (order) => {

    const date =
        order?.createdAt ||
        order?.orderDate ||
        order?.date ||
        order?.updatedAt;

    if (!date) {
        return 0;
    }

    const timestamp =
        new Date(date).getTime();

    return Number.isFinite(timestamp)
        ? timestamp
        : 0;
};


/*
 * Get customer information.
 */
const getCustomerSearchText = (order) => {

    const customer =
        order?.customer ||
        order?.user ||
        order?.customerInfo ||
        {};

    return [

        customer?.name,
        customer?.fullName,
        customer?.displayName,

        customer?.email,

        customer?.phone,
        customer?.mobile,
        customer?.phoneNumber,

    ]
        .filter(Boolean)
        .join(" ");
};


/*
 * Get product search text.
 */
const getProductSearchText = (order) => {

    const items =
        Array.isArray(order?.items)
            ? order.items
            : [];

    return items
        .map((item) => {

            const seller =
                typeof item?.seller === "string"
                    ? item.seller
                    : (
                        item?.seller?.name ||
                        item?.sellerInfo?.name ||
                        ""
                    );

            const category =
                typeof item?.category === "string"
                    ? item.category
                    : (
                        item?.category?.name ||
                        item?.categoryName ||
                        ""
                    );

            return [

                item?.name,
                item?.productName,
                item?.title,

                category,

                item?.subcategory,
                item?.subcategoryName,

                item?.variant,
                item?.variantName,

                item?.size,
                item?.selectedSize,

                item?.sku,
                item?.productId,
                item?.itemId,

                seller,

            ]
                .filter(Boolean)
                .join(" ");

        })
        .join(" ");
};


/*
 * Build complete searchable text.
 */
const getOrderSearchText = (
    order,
    index = 0
) => {

    const orderId =
        getOrderId(
            order,
            index
        );

    const status =
        order?.status || "";

    const paymentStatus =
        order?.paymentStatus ||
        order?.payment?.status ||
        "";

    const deliveryStatus =
        order?.deliveryStatus ||
        order?.shippingStatus ||
        "";

    const customerText =
        getCustomerSearchText(
            order
        );

    const productText =
        getProductSearchText(
            order
        );

    return [

        orderId,

        status,

        paymentStatus,

        deliveryStatus,

        customerText,

        productText,

    ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
};


/*
 * Normalize email.
 */
const normalizeEmail = (email) => {

    return String(email || "")
        .trim()
        .toLowerCase();
};


/* =====================================================
   STATUS MATCHING
===================================================== */

const matchesStatusFilter = (
    order,
    selectedStatus
) => {

    if (
        selectedStatus === "all"
    ) {
        return true;
    }

    const orderStatus =
        normalizeStatus(
            order?.status
        );

    return (
        orderStatus ===
        selectedStatus
    );
};


/* =====================================================
   COMPONENT
===================================================== */

const Orders = () => {

    const navigate =
        useNavigate();


    /* =================================================
       AUTH
    ================================================= */

    const {
        user,
        isLoggedIn,
    } = useAuth();


    /* =================================================
       STATE
    ================================================= */

    const [
        orders,
        setOrders,
    ] = useState([]);

    const [
        loading,
        setLoading,
    ] = useState(true);

    const [
        searchTerm,
        setSearchTerm,
    ] = useState("");

    const [
        statusFilter,
        setStatusFilter,
    ] = useState("all");

    const [
        sortBy,
        setSortBy,
    ] = useState("newest");


    /* =================================================
       LOAD ORDERS
    ================================================= */

    const loadOrders = useCallback(() => {

        setLoading(true);

        try {

            let email = "";


            /* =========================================
               LOGGED-IN USER
            ========================================= */

            if (
                isLoggedIn &&
                user?.email
            ) {

                email =
                    normalizeEmail(
                        user.email
                    );
            }


            /* =========================================
               GUEST USER
            ========================================= */

            if (!email) {

                const guest =
                    getGuestProfile();

                if (guest?.email) {

                    email =
                        normalizeEmail(
                            guest.email
                        );
                }
            }


            /* =========================================
               NO USER
            ========================================= */

            if (!email) {

                setOrders([]);

                return;
            }


            /* =========================================
               GET ORDERS
            ========================================= */

            const customerOrders =
                getOrdersByEmail(
                    email
                );


            const safeOrders =
                Array.isArray(
                    customerOrders
                )
                    ? customerOrders
                    : [];


            setOrders(
                safeOrders
            );

        } catch (error) {

            console.error(
                "Orders: Failed to load orders",
                error
            );

            setOrders([]);

        } finally {

            setLoading(false);
        }

    }, [
        isLoggedIn,
        user?.email,
    ]);


    /* =================================================
       INITIAL LOAD
    ================================================= */

    useEffect(() => {

        loadOrders();

    }, [
        loadOrders,
    ]);


    /* =================================================
       REFRESH WHEN PAGE BECOMES ACTIVE
    ================================================= */

    useEffect(() => {

        const handleFocus = () => {
            loadOrders();
        };

        const handleVisibility = () => {

            if (
                document.visibilityState ===
                "visible"
            ) {
                loadOrders();
            }
        };

        window.addEventListener(
            "focus",
            handleFocus
        );

        document.addEventListener(
            "visibilitychange",
            handleVisibility
        );

        return () => {

            window.removeEventListener(
                "focus",
                handleFocus
            );

            document.removeEventListener(
                "visibilitychange",
                handleVisibility
            );
        };

    }, [
        loadOrders,
    ]);


    /* =================================================
       STORAGE + CUSTOM EVENT
    ================================================= */

    useEffect(() => {

        const handleStorageChange = (
            event
        ) => {

            if (
                event.key === "orders"
            ) {
                loadOrders();
            }
        };


        const handleOrdersUpdated = () => {
            loadOrders();
        };


        window.addEventListener(
            "storage",
            handleStorageChange
        );

        window.addEventListener(
            "ordersUpdated",
            handleOrdersUpdated
        );


        return () => {

            window.removeEventListener(
                "storage",
                handleStorageChange
            );

            window.removeEventListener(
                "ordersUpdated",
                handleOrdersUpdated
            );
        };

    }, [
        loadOrders,
    ]);


    /* =================================================
       FILTER + SEARCH + SORT
    ================================================= */

    const filteredOrders = useMemo(() => {

        let result = [
            ...orders,
        ];


        /* =============================================
           SEARCH
        ============================================= */

        const search =
            normalizeText(
                searchTerm
            );


        if (search) {

            result =
                result.filter(
                    (
                        order,
                        index
                    ) => {

                        const searchableText =
                            getOrderSearchText(
                                order,
                                index
                            );

                        return searchableText.includes(
                            search
                        );
                    }
                );
        }


        /* =============================================
           STATUS
        ============================================= */

        if (
            statusFilter !== "all"
        ) {

            result =
                result.filter(
                    (order) =>
                        matchesStatusFilter(
                            order,
                            statusFilter
                        )
                );
        }


        /* =============================================
           SORT
        ============================================= */

        result.sort(
            (
                first,
                second
            ) => {

                switch (sortBy) {

                    case "oldest":

                        return (
                            getOrderDate(first) -
                            getOrderDate(second)
                        );


                    case "highest":

                        return (
                            getOrderTotal(second) -
                            getOrderTotal(first)
                        );


                    case "lowest":

                        return (
                            getOrderTotal(first) -
                            getOrderTotal(second)
                        );


                    case "newest":

                    default:

                        return (
                            getOrderDate(second) -
                            getOrderDate(first)
                        );
                }
            }
        );


        return result;

    }, [
        orders,
        searchTerm,
        statusFilter,
        sortBy,
    ]);


    /* =================================================
       CLEAR FILTERS
    ================================================= */

    const handleClearFilters =
        useCallback(() => {

            setSearchTerm("");

            setStatusFilter(
                "all"
            );

            setSortBy(
                "newest"
            );

        }, []);


    /* =================================================
       FILTER STATE
    ================================================= */

    const hasFilters =
        Boolean(
            searchTerm.trim()
        ) ||
        statusFilter !== "all" ||
        sortBy !== "newest";


    /* =================================================
       VIEW ORDER
    ================================================= */

    const handleViewOrder =
        useCallback(
            (orderId) => {

                if (!orderId) {
                    return;
                }

                navigate(
                    `/orders/${encodeURIComponent(
                        orderId
                    )}`
                );

            },
            [
                navigate,
            ]
        );


    /* =================================================
       TRACK ORDER
    ================================================= */

    const handleTrackOrder =
        useCallback(
            (orderId) => {

                if (!orderId) {
                    return;
                }

                navigate(
                    `/orders/${encodeURIComponent(
                        orderId
                    )}/tracking`
                );

            },
            [
                navigate,
            ]
        );


    /* =================================================
       SHOPPING
    ================================================= */

    const handleContinueShopping =
        useCallback(() => {

            navigate("/");

        }, [
            navigate,
        ]);


    /* =================================================
       RENDER
    ================================================= */

    return (
        <>
            <Header />

            <main className="orders-page">

                <div className="orders-container">


                    {/* =================================================
                       PAGE HEADER
                    ================================================= */}

                    <header className="orders-header">

                        <div className="orders-header-content">

                            <span className="orders-header-label">
                                <i className="bi bi-box-seam" />
                                ORDER HISTORY
                            </span>

                            <h1>
                                My Orders
                            </h1>

                            <p>
                                View, track and manage
                                all your previous orders.
                            </p>

                        </div>

                        <div
                            className="orders-header-icon"
                            aria-hidden="true"
                        >
                            <i className="bi bi-bag-check-fill" />
                        </div>

                    </header>


                    {/* =================================================
                       LOADING
                    ================================================= */}

                    {loading && (

                        <section
                            className="orders-loading"
                            aria-live="polite"
                        >

                            <div className="orders-loading-spinner" />

                            <span>
                                ORDER HISTORY
                            </span>

                            <h2>
                                Loading Your Orders
                            </h2>

                            <p>
                                Please wait while we
                                retrieve your order history.
                            </p>

                        </section>

                    )}


                    {/* =================================================
                       NO ORDERS
                    ================================================= */}

                    {!loading &&
                        orders.length === 0 && (

                            <section className="orders-empty">

                                <div className="orders-empty-icon">
                                    <i className="bi bi-bag-x" />
                                </div>

                                <span className="orders-empty-label">
                                    ORDER HISTORY
                                </span>

                                <h2>
                                    No Orders Found
                                </h2>

                                <p>
                                    You haven't placed any
                                    orders yet.
                                </p>

                                <button
                                    type="button"
                                    className="orders-shopping-button"
                                    onClick={
                                        handleContinueShopping
                                    }
                                >

                                    <i className="bi bi-cart3" />

                                    <span>
                                        Continue Shopping
                                    </span>

                                    <i className="bi bi-arrow-right" />

                                </button>

                            </section>

                        )}


                    {/* =================================================
                       ORDERS
                    ================================================= */}

                    {!loading &&
                        orders.length > 0 && (

                            <section className="orders-content">


                                {/* =================================================
                                   LIST HEADER
                                ================================================= */}

                                <div className="orders-list-header">

                                    <div>

                                        <span>
                                            YOUR ORDERS
                                        </span>

                                        <h2>
                                            Recent Purchases
                                        </h2>

                                    </div>

                                    <div className="orders-count">

                                        <i className="bi bi-box-seam" />

                                        <strong>
                                            {
                                                filteredOrders.length
                                            }
                                        </strong>

                                        <span>
                                            {
                                                filteredOrders.length === 1
                                                    ? "Order"
                                                    : "Orders"
                                            }
                                        </span>

                                    </div>

                                </div>


                                {/* =================================================
                                   TOOLBAR
                                ================================================= */}

                                <div className="orders-toolbar">


                                    {/* SEARCH */}

                                    <div className="orders-search">

                                        <i className="bi bi-search" />

                                        <input
                                            type="search"
                                            value={searchTerm}
                                            onChange={(event) =>
                                                setSearchTerm(
                                                    event.target.value
                                                )
                                            }
                                            placeholder="Search order ID, product, seller..."
                                            aria-label="Search orders"
                                        />

                                        {searchTerm && (

                                            <button
                                                type="button"
                                                className="orders-search-clear"
                                                onClick={() =>
                                                    setSearchTerm("")
                                                }
                                                aria-label="Clear search"
                                            >
                                                <i className="bi bi-x-circle-fill" />
                                            </button>

                                        )}

                                    </div>


                                    {/* STATUS */}

                                    <label className="orders-select-wrapper">

                                        <i className="bi bi-funnel-fill" />

                                        <select
                                            value={statusFilter}
                                            onChange={(event) =>
                                                setStatusFilter(
                                                    event.target.value
                                                )
                                            }
                                            aria-label="Filter orders by status"
                                        >

                                            <option value="all">
                                                All Status
                                            </option>

                                            <option value="pending">
                                                Pending
                                            </option>

                                            <option value="placed">
                                                Placed
                                            </option>

                                            <option value="confirmed">
                                                Confirmed
                                            </option>

                                            <option value="processing">
                                                Processing
                                            </option>

                                            <option value="packed">
                                                Packed
                                            </option>

                                            <option value="shipped">
                                                Shipped
                                            </option>

                                            <option value="out_for_delivery">
                                                Out for Delivery
                                            </option>

                                            <option value="delivered">
                                                Delivered
                                            </option>

                                            <option value="partially_cancelled">
                                                Partially Cancelled
                                            </option>

                                            <option value="cancelled">
                                                Cancelled
                                            </option>

                                            <option value="returned">
                                                Returned
                                            </option>

                                            <option value="failed">
                                                Failed
                                            </option>

                                        </select>

                                    </label>


                                    {/* SORT */}

                                    <label className="orders-select-wrapper">

                                        <i className="bi bi-sort-down" />

                                        <select
                                            value={sortBy}
                                            onChange={(event) =>
                                                setSortBy(
                                                    event.target.value
                                                )
                                            }
                                            aria-label="Sort orders"
                                        >

                                            <option value="newest">
                                                Newest First
                                            </option>

                                            <option value="oldest">
                                                Oldest First
                                            </option>

                                            <option value="highest">
                                                Highest Amount
                                            </option>

                                            <option value="lowest">
                                                Lowest Amount
                                            </option>

                                        </select>

                                    </label>


                                    {/* CLEAR */}

                                    {hasFilters && (

                                        <button
                                            type="button"
                                            className="orders-clear-button"
                                            onClick={
                                                handleClearFilters
                                            }
                                        >

                                            <i className="bi bi-arrow-counterclockwise" />

                                            <span>
                                                Clear
                                            </span>

                                        </button>

                                    )}

                                </div>


                                {/* =================================================
                                   RESULT INFO
                                ================================================= */}

                                <div className="orders-result-info">

                                    <span>

                                        Showing{" "}

                                        <strong>
                                            {
                                                filteredOrders.length
                                            }
                                        </strong>

                                        {" "}of{" "}

                                        <strong>
                                            {
                                                orders.length
                                            }
                                        </strong>

                                        {" "}
                                        {
                                            orders.length === 1
                                                ? "order"
                                                : "orders"
                                        }

                                    </span>

                                    {searchTerm && (

                                        <span className="orders-search-result">

                                            <i className="bi bi-search" />

                                            Searching for:

                                            <strong>
                                                {" "}
                                                "{searchTerm}"
                                            </strong>

                                        </span>

                                    )}

                                </div>


                                {/* =================================================
                                   FILTER EMPTY
                                ================================================= */}

                                {filteredOrders.length === 0 && (

                                    <section className="orders-filter-empty">

                                        <div className="orders-filter-empty-icon">

                                            <i className="bi bi-search" />

                                        </div>

                                        <span>
                                            NO RESULTS
                                        </span>

                                        <h3>
                                            No Matching Orders
                                        </h3>

                                        <p>
                                            We couldn't find any
                                            orders matching your
                                            search or selected filter.
                                        </p>

                                        <button
                                            type="button"
                                            onClick={
                                                handleClearFilters
                                            }
                                        >

                                            <i className="bi bi-arrow-counterclockwise" />

                                            Clear Filters

                                        </button>

                                    </section>

                                )}


                                {/* =================================================
                                   ORDER LIST
                                ================================================= */}

                                {filteredOrders.length > 0 && (

                                    <div className="orders-list">

                                        {filteredOrders.map(
                                            (
                                                order,
                                                index
                                            ) => {

                                                const orderId =
                                                    getOrderId(
                                                        order,
                                                        index
                                                    );

                                                return (
                                                    <OrderCard
                                                        key={`${orderId}-${index}`}
                                                        order={order}
                                                        onView={
                                                            handleViewOrder
                                                        }
                                                        onTrack={
                                                            handleTrackOrder
                                                        }
                                                    />
                                                );

                                            }
                                        )}

                                    </div>

                                )}

                            </section>

                        )}

                </div>

            </main>

            <Footer />
        </>
    );
};


export default Orders;