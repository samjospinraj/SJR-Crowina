import React, {
    useCallback,
    useEffect,
    useMemo,
    useState,
} from "react";

import {
    Link,
    useNavigate,
    useParams,
} from "react-router-dom";

import "bootstrap-icons/font/bootstrap-icons.css";

import Header from "../../components/header/Header";
import Footer from "../../components/footer/Footer";

import {
    useOrders,
} from "../../contexts/OrderContext";

import "../../styles/checkout/OrderSuccess.css";


/* =====================================================
   CONSTANTS
===================================================== */

const PLACEHOLDER_IMAGE =
    "/images/product-placeholder.png";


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

    return toNumber(value)
        .toFixed(2);
};


const getProductId = (
    product,
    index
) => {

    return (
        product?.id ||
        product?._id ||
        product?.productId ||
        product?.sku ||
        `product-${index}`
    );

};


const getProductName = (
    product
) => {

    return (
        product?.name ||
        product?.productName ||
        product?.title ||
        "Product"
    );

};


const getProductImage = (
    product
) => {

    return (
        product?.image ||
        product?.imageUrl ||
        product?.mainImage ||
        product?.productImage ||
        product?.thumbnail ||
        product?.images?.[0] ||
        PLACEHOLDER_IMAGE
    );

};


const getProductPrice = (
    product
) => {

    return toNumber(

        product?.price ??
        product?.sellingPrice ??
        product?.salePrice ??
        product?.finalPrice ??
        0

    );

};


const getProductQuantity = (
    product
) => {

    const quantity = toNumber(
        product?.quantity ??
        product?.qty ??
        product?.count
    );

    return quantity > 0
        ? quantity
        : 1;

};


const getProductVariant = (
    product
) => {

    return String(

        product?.variant ||
        product?.size ||
        product?.selectedSize ||
        ""

    ).trim();

};


/* =====================================================
   PAYMENT ICON
===================================================== */

const getPaymentIcon = (
    payment
) => {

    const paymentId =
        typeof payment === "string"
            ? payment
            : (
                payment?.id ||
                payment?.method ||
                payment?.type ||
                "cod"
            );

    switch (
        String(paymentId)
            .toLowerCase()
            .trim()
    ) {

        case "upi":
            return "bi bi-phone";

        case "card":
            return "bi bi-credit-card-2-front";

        case "netbanking":
        case "net-banking":
            return "bi bi-bank";

        case "wallet":
            return "bi bi-wallet2";

        case "cod":
        default:
            return "bi bi-cash-stack";
    }

};


/* =====================================================
   PAYMENT NAME
===================================================== */

const getPaymentName = (
    payment
) => {

    if (!payment) {
        return "Cash on Delivery";
    }

    if (typeof payment === "string") {
        return payment;
    }

    return (
        payment.title ||
        payment.name ||
        payment.label ||
        payment.method ||
        payment.type ||
        "Cash on Delivery"
    );

};


/* =====================================================
   COMPONENT
===================================================== */

const OrderSuccess = () => {

    const {
        orderId: routeOrderId,
    } = useParams();


    const navigate =
        useNavigate();


    /* =================================================
       ORDER CONTEXT
    ================================================= */

    const {
        orders = [],
        isOrdersLoaded = false,
        getOrderById,
        getOrderByNumber,
        refreshOrders,
    } = useOrders();


    /* =================================================
       STATE
    ================================================= */

    const [
        order,
        setOrder,
    ] = useState(null);


    const [
        loading,
        setLoading,
    ] = useState(true);


    const [
        showGift,
        setShowGift,
    ] = useState(false);


    const [
        copied,
        setCopied,
    ] = useState(false);


    const [
        hasAttemptedRefresh,
        setHasAttemptedRefresh,
    ] = useState(false);


    /* =================================================
       NORMALIZE ROUTE ID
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

    useEffect(() => {

        if (!isOrdersLoaded) {
            setLoading(true);
            return;
        }


        if (!orderId) {

            setOrder(null);
            setLoading(false);

            return;
        }


        let foundOrder = null;


        /* -------------------------------------------------
           FIRST: SEARCH BY INTERNAL ORDER ID
        ------------------------------------------------- */

        if (typeof getOrderById === "function") {

            foundOrder =
                getOrderById(
                    orderId
                );

        }


        /* -------------------------------------------------
           SECOND: SEARCH BY ORDER NUMBER
        ------------------------------------------------- */

        if (
            !foundOrder &&
            typeof getOrderByNumber === "function"
        ) {

            foundOrder =
                getOrderByNumber(
                    orderId
                );

        }


        /* -------------------------------------------------
           THIRD: DIRECT ARRAY SEARCH
           
           This makes the component extra safe if the
           route contains orderId/orderNumber/_id.
        ------------------------------------------------- */

        if (
            !foundOrder &&
            Array.isArray(orders)
        ) {

            foundOrder =
                orders.find(
                    (item) => {

                        if (!item) {
                            return false;
                        }


                        const possibleIds = [

                            item.id,

                            item.orderId,

                            item.orderNumber,

                            item._id,

                        ];


                        return possibleIds.some(
                            (id) => {

                                if (
                                    id === undefined ||
                                    id === null
                                ) {
                                    return false;
                                }


                                return (
                                    String(id) ===
                                    String(orderId)
                                );

                            }
                        );

                    }
                ) || null;

        }


        /* -------------------------------------------------
           SELF-HEALING RESYNC

           A freshly created order can briefly be missing
           from in-memory state if this page was reached
           right after createOrder() (before the storage
           write flushed). Re-pull from localStorage once
           via refreshOrders() before declaring the order
           missing, instead of forcing a manual reload.
        ------------------------------------------------- */

        if (
            !foundOrder &&
            !hasAttemptedRefresh &&
            typeof refreshOrders === "function"
        ) {

            setHasAttemptedRefresh(true);

            refreshOrders();

            return;
        }


        setOrder(
            foundOrder || null
        );


        setLoading(false);


    }, [
        orderId,
        orders,
        isOrdersLoaded,
        getOrderById,
        getOrderByNumber,
        hasAttemptedRefresh,
        refreshOrders,
    ]);


    /* =================================================
       DISPLAY ORDER ID
    ================================================= */

    const displayOrderId =
        order?.orderNumber ||
        order?.orderId ||
        order?.id ||
        orderId ||
        "N/A";


    /* =================================================
       PRODUCTS
    ================================================= */

    const products = useMemo(() => {

        if (
            !Array.isArray(
                order?.items
            )
        ) {

            return [];

        }


        return order.items;

    }, [
        order,
    ]);


    /* =================================================
       TOTAL ITEMS
    ================================================= */

    const totalItems = useMemo(() => {

        return products.reduce(
            (
                total,
                product
            ) => {

                return (
                    total +
                    getProductQuantity(
                        product
                    )
                );

            },
            0
        );

    }, [
        products,
    ]);


    /* =================================================
       PRICING
       
       IMPORTANT:
       OrderContext stores BOTH:
       
       order.subtotal
       order.deliveryFee
       order.discount
       order.couponDiscount
       order.total
       
       AND:
       
       order.pricing
       
       So we support both.
    ================================================= */

    const pricing =
        order?.pricing || {};


    const subtotal =
        toNumber(
            pricing.subtotal ??
            order?.subtotal
        );


    const deliveryCharge =
        toNumber(
            pricing.deliveryCharge ??
            order?.deliveryFee ??
            order?.deliveryCharge
        );


    const discount =
        toNumber(
            pricing.discount ??
            order?.discount
        );


    const couponDiscount =
        toNumber(
            pricing.couponDiscount ??
            order?.couponDiscount
        );


    const calculatedTotal =
        Math.max(
            0,
            subtotal +
            deliveryCharge -
            discount -
            couponDiscount
        );


    const savedTotal =
        pricing.total ??
        order?.total;


    const total =
        savedTotal !== undefined &&
        savedTotal !== null
            ? Math.max(
                0,
                toNumber(
                    savedTotal
                )
            )
            : calculatedTotal;


    /* =================================================
       DELIVERY
    ================================================= */

    const deliveryMethod =
        order?.deliveryOption ||
        order?.deliveryMethod ||
        null;


    const deliveryName = useMemo(() => {

        if (!deliveryMethod) {
            return "Standard Delivery";
        }


        if (
            typeof deliveryMethod ===
            "string"
        ) {

            return deliveryMethod;

        }


        return (
            deliveryMethod.title ||
            deliveryMethod.name ||
            deliveryMethod.label ||
            deliveryMethod.method ||
            "Standard Delivery"
        );

    }, [
        deliveryMethod,
    ]);


    const deliveryTime = useMemo(() => {

        if (
            !deliveryMethod ||
            typeof deliveryMethod ===
            "string"
        ) {

            return "2–4 business days";

        }


        return (
            deliveryMethod.estimatedTime ||
            deliveryMethod.deliveryTime ||
            deliveryMethod.time ||
            deliveryMethod.estimatedDelivery ||
            "2–4 business days"
        );

    }, [
        deliveryMethod,
    ]);


    /* =================================================
       PAYMENT
    ================================================= */

    const paymentMethod =
        order?.paymentMethod ||
        null;


    const paymentName =
        getPaymentName(
            paymentMethod
        );


    const paymentIcon =
        getPaymentIcon(
            paymentMethod
        );


    const paymentId = useMemo(() => {

        if (!paymentMethod) {
            return "cod";
        }


        if (
            typeof paymentMethod ===
            "string"
        ) {

            return paymentMethod
                .toLowerCase()
                .trim();

        }


        return String(

            paymentMethod.id ||
            paymentMethod.method ||
            paymentMethod.type ||
            "cod"

        )
            .toLowerCase()
            .trim();

    }, [
        paymentMethod,
    ]);


    const paymentStatus =
        order?.paymentStatus ||
        (
            paymentId === "cod"
                ? "Pending"
                : "Paid"
        );


    /* =================================================
       ADDRESS
    ================================================= */

    const deliveryAddress =
        order?.deliveryAddress ||
        null;


    const formattedAddress =
        useMemo(() => {

            if (!deliveryAddress) {
                return "";
            }


            if (
                typeof deliveryAddress ===
                "string"
            ) {

                return deliveryAddress;

            }


            const parts = [

                deliveryAddress.name,

                deliveryAddress.address,

                deliveryAddress.apartment,

                deliveryAddress.area,

                deliveryAddress.landmark,

                deliveryAddress.city,

                deliveryAddress.state,

                deliveryAddress.pincode,

                deliveryAddress.zipCode,

                deliveryAddress.postalCode,

            ];


            return parts
                .filter(Boolean)
                .join(", ");

        }, [
            deliveryAddress,
        ]);


    /* =================================================
       COPY ORDER ID
    ================================================= */

    const handleCopyOrderId =
        useCallback(
            async () => {

                try {

                    const text =
                        String(
                            displayOrderId
                        );


                    if (
                        navigator.clipboard &&
                        window.isSecureContext
                    ) {

                        await navigator.clipboard
                            .writeText(text);

                    } else {

                        const textarea =
                            document.createElement(
                                "textarea"
                            );


                        textarea.value =
                            text;


                        textarea.style.position =
                            "fixed";


                        textarea.style.left =
                            "-9999px";


                        textarea.style.opacity =
                            "0";


                        document.body.appendChild(
                            textarea
                        );


                        textarea.focus();

                        textarea.select();


                        document.execCommand(
                            "copy"
                        );


                        document.body.removeChild(
                            textarea
                        );

                    }


                    setCopied(true);


                    window.setTimeout(
                        () => {
                            setCopied(false);
                        },
                        2000
                    );

                } catch (error) {

                    console.error(
                        "Copy order ID failed:",
                        error
                    );

                }

            },
            [
                displayOrderId,
            ]
        );


    /* =================================================
       GIFT
    ================================================= */

    const handleOpenGift = () => {

        setShowGift(true);

    };


    const handleCloseGift = () => {

        setShowGift(false);

    };


    /* =================================================
       ESCAPE KEY
    ================================================= */

    useEffect(() => {

        if (!showGift) {
            return;
        }


        const handleEscape = (
            event
        ) => {

            if (
                event.key ===
                "Escape"
            ) {

                setShowGift(false);

            }

        };


        window.addEventListener(
            "keydown",
            handleEscape
        );


        return () => {

            window.removeEventListener(
                "keydown",
                handleEscape
            );

        };

    }, [
        showGift,
    ]);


    /* =================================================
       LOADING
    ================================================= */

    if (loading) {

        return (
            <>
                <Header />

                <div className="order-success-page">

                    <div className="order-success-loading">

                        <div className="success-loading-spinner" />

                        <span className="success-loading-label">
                            ORDER
                        </span>

                        <h2>
                            Loading Your Order
                        </h2>

                        <p>
                            Please wait while we retrieve
                            your order details.
                        </p>

                    </div>

                </div>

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

                <div className="order-success-page">

                    <section className="order-not-found">

                        <div className="order-not-found-icon">

                            <i className="bi bi-receipt" />

                        </div>


                        <span className="success-label">
                            ORDER
                        </span>


                        <h1>
                            Order Information Not Found
                        </h1>


                        <p>
                            We couldn't find the order
                            you're looking for.
                        </p>


                        <div className="order-not-found-actions">

                            <button
                                type="button"
                                className="success-primary-button"
                                onClick={() =>
                                    navigate("/orders")
                                }
                            >

                                <i className="bi bi-box-seam" />

                                View Orders

                            </button>


                            <button
                                type="button"
                                className="success-secondary-button"
                                onClick={() =>
                                    navigate("/")
                                }
                            >

                                <i className="bi bi-house" />

                                Back Home

                            </button>

                        </div>

                    </section>

                </div>

                <Footer />
            </>
        );

    }


    /* =================================================
       MAIN
    ================================================= */

    return (

        <>
            <Header />


            <div className="order-success-page">


                {/* =================================================
                   SUCCESS HERO
                ================================================= */}

                <section className="order-success-card">

                    <div
                        className="success-confetti"
                        aria-hidden="true"
                    >

                        <span>✦</span>
                        <span>✧</span>
                        <span>✦</span>
                        <span>•</span>
                        <span>✧</span>
                        <span>✦</span>
                        <span>•</span>
                        <span>✧</span>

                    </div>


                    <div
                        className="order-success-icon"
                        aria-hidden="true"
                    >

                        <i className="bi bi-check-lg" />

                    </div>


                    <span className="success-label">
                        ORDER CONFIRMED
                    </span>


                    <h1>
                        Order Successfully Placed!
                    </h1>


                    <p className="success-message">
                        Thank you for your purchase.
                        Your order has been received
                        successfully.
                    </p>


                    {/* ORDER ID */}

                    <div className="order-id-box">

                        <div className="order-id-content">

                            <span>
                                ORDER ID
                            </span>

                            <strong>
                                {displayOrderId}
                            </strong>

                        </div>


                        <button
                            type="button"
                            className="copy-order-button"
                            onClick={
                                handleCopyOrderId
                            }
                        >

                            <i
                                className={
                                    copied
                                        ? "bi bi-check-lg"
                                        : "bi bi-copy"
                                }
                            />

                            {copied
                                ? "Copied"
                                : "Copy"}

                        </button>

                    </div>


                    {/* GIFT */}

                    <button
                        type="button"
                        className="open-gift-button"
                        onClick={
                            handleOpenGift
                        }
                    >

                        <span className="gift-icon">
                            🎁
                        </span>

                        <span>
                            Open Your Gift
                        </span>

                        <i className="bi bi-arrow-right" />

                    </button>

                </section>


                {/* =================================================
                   DETAILS
                ================================================= */}

                <main className="order-details-section">


                    {/* =================================================
                       ORDER ITEMS
                    ================================================= */}

                    <section className="success-details-card">

                        <div className="details-card-header">

                            <div>

                                <span className="details-label">
                                    YOUR PURCHASE
                                </span>

                                <h2>
                                    Order Items
                                </h2>

                            </div>


                            <span className="item-count-badge">

                                <i className="bi bi-box-seam" />

                                {totalItems}

                                {" "}

                                {totalItems === 1
                                    ? "Item"
                                    : "Items"}

                            </span>

                        </div>


                        <div className="success-products">

                            {products.length > 0 ? (

                                products.map(
                                    (
                                        product,
                                        index
                                    ) => {

                                        const quantity =
                                            getProductQuantity(
                                                product
                                            );


                                        const price =
                                            getProductPrice(
                                                product
                                            );


                                        const itemTotal =
                                            price *
                                            quantity;


                                        const variant =
                                            getProductVariant(
                                                product
                                            );


                                        const productId =
                                            getProductId(
                                                product,
                                                index
                                            );


                                        const productName =
                                            getProductName(
                                                product
                                            );


                                        return (

                                            <article
                                                className="success-product"
                                                key={`${productId}-${index}`}
                                            >


                                                {/* IMAGE */}

                                                <div className="success-product-image">

                                                    <img
                                                        src={getProductImage(
                                                            product
                                                        )}
                                                        alt={
                                                            productName
                                                        }
                                                        loading="lazy"
                                                        onError={(
                                                            event
                                                        ) => {

                                                            if (
                                                                event
                                                                    .currentTarget
                                                                    .dataset
                                                                    .fallback ===
                                                                "true"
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


                                                    <span className="success-product-quantity">
                                                        {quantity}
                                                    </span>

                                                </div>


                                                {/* PRODUCT INFO */}

                                                <div className="success-product-info">

                                                    <h3>
                                                        {productName}
                                                    </h3>


                                                    {product?.category && (

                                                        <span className="success-product-category">
                                                            {product.category}
                                                        </span>

                                                    )}


                                                    {variant && (

                                                        <span className="success-product-variant">

                                                            Variant:{" "}

                                                            <strong>
                                                                {variant}
                                                            </strong>

                                                        </span>

                                                    )}


                                                    <span className="success-product-price">

                                                        ₹
                                                        {formatPrice(
                                                            price
                                                        )}

                                                        {" × "}

                                                        {quantity}

                                                    </span>

                                                </div>


                                                {/* TOTAL */}

                                                <strong className="success-product-total">

                                                    ₹
                                                    {formatPrice(
                                                        itemTotal
                                                    )}

                                                </strong>

                                            </article>

                                        );

                                    }
                                )

                            ) : (

                                <div className="success-empty-products">

                                    <i className="bi bi-bag-x" />

                                    <p>
                                        Product information
                                        is unavailable.
                                    </p>

                                </div>

                            )}

                        </div>

                    </section>


                    {/* =================================================
                       DELIVERY + PAYMENT
                    ================================================= */}

                    <div className="success-info-grid">


                        {/* DELIVERY */}

                        <section className="success-details-card">

                            <div className="details-card-small-header">

                                <div className="details-icon">

                                    <i className="bi bi-truck" />

                                </div>


                                <div>

                                    <span>
                                        DELIVERY
                                    </span>

                                    <strong>
                                        {deliveryName}
                                    </strong>

                                </div>

                            </div>


                            <div className="success-info-content">

                                <p>

                                    <i className="bi bi-clock" />

                                    <span>
                                        {deliveryTime}
                                    </span>

                                </p>


                                {formattedAddress && (

                                    <p>

                                        <i className="bi bi-geo-alt" />

                                        <span>
                                            {formattedAddress}
                                        </span>

                                    </p>

                                )}

                            </div>

                        </section>


                        {/* PAYMENT */}

                        <section className="success-details-card">

                            <div className="details-card-small-header">

                                <div className="details-icon">

                                    <i
                                        className={
                                            paymentIcon
                                        }
                                    />

                                </div>


                                <div>

                                    <span>
                                        PAYMENT
                                    </span>

                                    <strong>
                                        {paymentName}
                                    </strong>

                                </div>

                            </div>


                            <div className="success-info-content">

                                <p>

                                    <i className="bi bi-shield-check" />

                                    <span>
                                        Secure payment
                                    </span>

                                </p>


                                <p>

                                    <i className="bi bi-check-circle" />

                                    <span>
                                        {String(
                                            paymentStatus
                                        )}
                                    </span>

                                </p>

                            </div>

                        </section>

                    </div>


                    {/* =================================================
                       PRICE DETAILS
                    ================================================= */}

                    <section className="success-details-card">

                        <div className="details-card-header">

                            <div>

                                <span className="details-label">
                                    PAYMENT SUMMARY
                                </span>

                                <h2>
                                    Price Details
                                </h2>

                            </div>

                        </div>


                        <div className="success-price-details">


                            {/* SUBTOTAL */}

                            <div className="success-price-row">

                                <span>
                                    Subtotal
                                </span>

                                <strong>
                                    ₹
                                    {formatPrice(
                                        subtotal
                                    )}
                                </strong>

                            </div>


                            {/* DISCOUNT */}

                            {discount > 0 && (

                                <div className="success-price-row discount">

                                    <span>
                                        Discount
                                    </span>

                                    <strong>
                                        -₹
                                        {formatPrice(
                                            discount
                                        )}
                                    </strong>

                                </div>

                            )}


                            {/* COUPON */}

                            {couponDiscount > 0 && (

                                <div className="success-price-row discount">

                                    <span>
                                        Coupon Discount
                                    </span>

                                    <strong>
                                        -₹
                                        {formatPrice(
                                            couponDiscount
                                        )}
                                    </strong>

                                </div>

                            )}


                            {/* DELIVERY */}

                            <div className="success-price-row">

                                <span>
                                    Delivery
                                </span>

                                <strong>

                                    {deliveryCharge === 0

                                        ? "FREE"

                                        : `₹${formatPrice(
                                            deliveryCharge
                                        )}`

                                    }

                                </strong>

                            </div>


                            <div className="success-price-divider" />


                            {/* TOTAL */}

                            <div className="success-price-total">

                                <span>
                                    Total
                                </span>

                                <strong>
                                    ₹
                                    {formatPrice(
                                        total
                                    )}
                                </strong>

                            </div>

                        </div>

                    </section>

                </main>


                {/* =================================================
                   ACTIONS
                ================================================= */}

                <section className="order-success-actions">

                    <Link
                        to={`/orders/${order.id}`}
                        className="track-order-button"
                    >

                        <i className="bi bi-box-seam" />

                        <span>
                            View / Track Order
                        </span>

                    </Link>


                    <Link
                        to="/"
                        className="continue-shopping-button"
                    >

                        <i className="bi bi-cart3" />

                        <span>
                            Continue Shopping
                        </span>

                    </Link>

                </section>


                {/* =================================================
                   GIFT MODAL
                ================================================= */}

                {showGift && (

                    <div
                        className="gift-overlay"
                        onClick={
                            handleCloseGift
                        }
                    >

                        <div
                            className="gift-modal"
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby="gift-title"
                            onClick={(
                                event
                            ) =>
                                event.stopPropagation()
                            }
                        >

                            <button
                                type="button"
                                className="gift-close"
                                onClick={
                                    handleCloseGift
                                }
                            >

                                <i className="bi bi-x-lg" />

                            </button>


                            <div className="gift-animation">

                                <div className="gift-glow" />


                                <div className="gift-box">

                                    <div className="gift-lid" />

                                    <div className="gift-body" />

                                    <div className="gift-ribbon-vertical" />

                                    <div className="gift-ribbon-horizontal" />

                                </div>

                            </div>


                            <span className="gift-label">
                                A SPECIAL SURPRISE
                            </span>


                            <h2 id="gift-title">
                                Thank You! 🎉
                            </h2>


                            <p>
                                We appreciate your order.
                                Enjoy your purchase and
                                come back soon for more!
                            </p>


                            <button
                                type="button"
                                className="gift-continue-button"
                                onClick={
                                    handleCloseGift
                                }
                            >

                                <span>
                                    Continue
                                </span>

                                <i className="bi bi-arrow-right" />

                            </button>

                        </div>

                    </div>

                )}

            </div>


            <Footer />

        </>

    );

};


export default OrderSuccess;