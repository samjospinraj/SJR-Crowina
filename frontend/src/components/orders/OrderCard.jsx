import React from "react";
import { Link, useNavigate } from "react-router-dom";
import "bootstrap-icons/font/bootstrap-icons.css";
import "../../styles/orders/OrderCard.css";

/* =========================================================
   CONSTANTS
========================================================= */

const PLACEHOLDER_IMAGE =
    "/images/product-placeholder.png";

/* =========================================================
   BASIC HELPERS
========================================================= */

const toNumber = (value) => {
    const number = Number(value);
    return Number.isFinite(number) ? number : 0;
};

const formatPrice = (value) => {
    return `₹${toNumber(value).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
};

const firstValue = (...values) => {
    for (const value of values) {
        if (
            value !== undefined &&
            value !== null &&
            value !== ""
        ) {
            return value;
        }
    }

    return null;
};

/* =========================================================
   DATE
========================================================= */

const formatDate = (date) => {
    if (!date) return "Date unavailable";

    const parsed = new Date(date);

    if (Number.isNaN(parsed.getTime())) {
        return String(date);
    }

    return parsed.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
};

/* =========================================================
   ORDER HELPERS
========================================================= */

const getOrderId = (order) =>
    firstValue(
        order?.orderNumber,
        order?.orderId,
        order?.id,
        order?._id
    ) || "N/A";

const getOrderDate = (order) =>
    firstValue(
        order?.createdAt,
        order?.orderDate,
        order?.date
    );

const getOrderItems = (order) =>
    Array.isArray(order?.items)
        ? order.items
        : [];

/* =========================================================
   UNIQUE ORDER ITEM ID
========================================================= */

/*
   IMPORTANT

   Product ID:
       full-cream-milk

   Order Item ID:
       ORD-xxxx__full-cream-milk__500ml__0

   Every variant/size gets a different order item ID.
*/

const cleanIdPart = (value) => {
    return String(value ?? "")
        .trim()
        .replace(/\s+/g, "-")
        .replace(/[^a-zA-Z0-9_-]/g, "")
        .toLowerCase();
};

const getProductId = (item) =>
    firstValue(
        item?.productId,
        item?.product_id,
        item?.product?.id,
        item?.id,
        item?._id,
        item?.sku
    );

const getProductVariant = (item) =>
    firstValue(
        item?.variant,
        item?.selectedVariant,
        item?.variantName,
        item?.size,
        item?.selectedSize,
        item?.option
    );

const getStableItemId = (
    order,
    item,
    index
) => {
    /*
       If backend/storage already has itemId,
       always use it.
    */
    const existingItemId = firstValue(
        item?.itemId,
        item?.orderItemId,
        item?.lineItemId
    );

    if (existingItemId) {
        return String(existingItemId);
    }

    const orderId = cleanIdPart(
        getOrderId(order)
    );

    const productId = cleanIdPart(
        getProductId(item)
    );

    const variant = cleanIdPart(
        getProductVariant(item) || "default"
    );

    /*
       Index is included so even duplicate
       product + variant lines remain unique.
    */

    return [
        orderId || "order",
        productId || "product",
        variant || "default",
        index,
    ].join("__");
};

/* =========================================================
   STATUS
========================================================= */

const normalizeStatus = (status) => {
    if (!status) return "placed";

    return String(status)
        .trim()
        .toLowerCase()
        .replace(/[\s_-]+/g, "-");
};

const getStatusLabel = (status) => {
    const normalized = normalizeStatus(status);

    const labels = {
        pending: "Order Pending",
        placed: "Order Placed",
        created: "Order Placed",
        confirmed: "Order Confirmed",
        processing: "Processing",
        packed: "Packed",
        shipped: "Shipped",
        "out-for-delivery": "Out for Delivery",
        delivered: "Delivered",
        cancelled: "Cancelled",
        canceled: "Cancelled",
        "partially-cancelled": "Partially Cancelled",
        returned: "Returned",
        refund: "Refund Processing",
        refunded: "Refunded",
        failed: "Payment Failed",
        "payment-failed": "Payment Failed",
    };

    return (
        labels[normalized] ||
        String(status)
            .replace(/[_-]+/g, " ")
            .replace(/\b\w/g, (c) => c.toUpperCase())
    );
};

const getStatusIcon = (status) => {
    const normalized = normalizeStatus(status);

    const icons = {
        pending: "bi-hourglass-split",
        placed: "bi-bag-check",
        created: "bi-bag-check",
        confirmed: "bi-check-circle",
        processing: "bi-gear",
        packed: "bi-box-seam",
        shipped: "bi-truck",
        "out-for-delivery": "bi-bicycle",
        delivered: "bi-check-circle-fill",
        cancelled: "bi-x-circle-fill",
        canceled: "bi-x-circle-fill",
        "partially-cancelled": "bi-exclamation-circle-fill",
        returned: "bi-arrow-return-left",
        refunded: "bi-wallet2",
        failed: "bi-exclamation-circle-fill",
        "payment-failed": "bi-exclamation-circle-fill",
    };

    return icons[normalized] || "bi-info-circle";
};

const getStatusClass = (status) => {
    const normalized = normalizeStatus(status);

    switch (normalized) {
        case "pending":
            return "status-pending";

        case "placed":
        case "created":
            return "status-placed";

        case "confirmed":
            return "status-confirmed";

        case "processing":
            return "status-processing";

        case "packed":
            return "status-packed";

        case "shipped":
        case "out-for-delivery":
            return "status-shipped";

        case "delivered":
            return "status-delivered";

        case "cancelled":
        case "canceled":
            return "status-cancelled";

        case "partially-cancelled":
            return "status-partially-cancelled";

        case "returned":
            return "status-returned";

        case "failed":
        case "payment-failed":
            return "status-failed";

        default:
            return "status-placed";
    }
};

/* =========================================================
   PRODUCT HELPERS
========================================================= */

const getProductName = (item) =>
    firstValue(
        item?.name,
        item?.productName,
        item?.title
    ) || "Product";

const getProductImage = (item) => {
    const image = firstValue(
        item?.image,
        item?.mainImage,
        item?.productImage,
        item?.imageUrl,
        item?.thumbnail,
        item?.images?.[0]
    );

    return image || PLACEHOLDER_IMAGE;
};

const getProductPrice = (item) =>
    toNumber(
        firstValue(
            item?.price,
            item?.sellingPrice,
            item?.salePrice,
            item?.unitPrice,
            item?.finalPrice
        )
    );

const getProductQuantity = (item) => {
    const qty = toNumber(
        firstValue(
            item?.quantity,
            item?.qty,
            item?.count
        )
    );

    return qty > 0 ? qty : 1;
};

/* =========================================================
   PRODUCT STATUS
========================================================= */

const getProductStatus = (item) =>
    normalizeStatus(
        item?.status ||
        item?.itemStatus ||
        "active"
    );

const isProductCancelled = (item) =>
    ["cancelled", "canceled"].includes(
        getProductStatus(item)
    );

const isProductReturned = (item) =>
    [
        "returned",
        "return-requested",
        "return-request",
    ].includes(getProductStatus(item));

const canCancelProduct = (
    item,
    orderStatus
) => {
    if (
        isProductCancelled(item) ||
        isProductReturned(item)
    ) {
        return false;
    }

    const itemStatus = getProductStatus(item);

    const blocked = [
        "shipped",
        "out-for-delivery",
        "delivered",
        "returned",
    ];

    if (blocked.includes(itemStatus)) {
        return false;
    }

    const allowedOrders = [
        "pending",
        "placed",
        "created",
        "confirmed",
        "processing",
        "packed",
        "partially-cancelled",
    ];

    return allowedOrders.includes(orderStatus);
};

/* =========================================================
   SELLER
========================================================= */

const getSellerInfo = (item) => {
    const sellerInfo = item?.sellerInfo || {};

    return {
        name:
            firstValue(
                sellerInfo?.name,
                item?.sellerName,
                item?.seller
            ) || "Seller",

        rating: firstValue(
            sellerInfo?.rating
        ),

        location: firstValue(
            sellerInfo?.location
        ),

        verified: Boolean(
            sellerInfo?.verified
        ),
    };
};

/* =========================================================
   CUSTOMER
========================================================= */

const getCustomerType = (order) =>
    order?.customer?.type ||
    order?.customerType ||
    "guest";

const getCustomerName = (order) =>
    order?.customer?.name ||
    order?.customer?.fullName ||
    "Customer";

/* =========================================================
   PRICING
========================================================= */

const getPricing = (order) => {
    const pricing = order?.pricing || {};

    return {
        subtotal: toNumber(
            pricing?.subtotal
        ),

        deliveryCharge: toNumber(
            pricing?.deliveryCharge
        ),

        discount: toNumber(
            pricing?.discount
        ),

        couponDiscount: toNumber(
            pricing?.couponDiscount
        ),

        total: toNumber(
            pricing?.total
        ),
    };
};

/* =========================================================
   PAYMENT
========================================================= */

const getPaymentInfo = (order) => {
    const payment =
        order?.paymentMethod || {};

    return {
        title:
            payment?.title ||
            payment?.name ||
            payment?.method ||
            "Payment",

        icon:
            payment?.icon ||
            "bi bi-credit-card",

        status:
            order?.paymentStatus ||
            "Pending",
    };
};

/* =========================================================
   DELIVERY
========================================================= */

const getDeliveryInfo = (order) => {
    const delivery =
        order?.deliveryMethod || {};

    return {
        title:
            delivery?.title ||
            delivery?.name ||
            "Standard Delivery",

        description:
            delivery?.description || "",

        estimatedTime:
            delivery?.estimatedTime || "",

        badge:
            delivery?.badge || "",

        icon:
            delivery?.icon ||
            "bi bi-truck",
    };
};

/* =========================================================
   ADDRESS
========================================================= */

const getAddressInfo = (order) =>
    order?.deliveryAddress || {};

/* =========================================================
   COMPONENT
========================================================= */

const OrderCard = ({
    order,

    onTrack,
    onCancel,
    onCancelItem,
    onReturn,
    onBuyAgain,
    onReview,
    onViewDetails,
}) => {
    const navigate = useNavigate();

    if (!order) return null;

    /* =====================================================
       ORDER DATA
    ===================================================== */

    const orderId = getOrderId(order);
    const orderDate = getOrderDate(order);

    const rawStatus =
        order?.status || "placed";

    const normalizedStatus =
        normalizeStatus(rawStatus);

    const statusLabel =
        getStatusLabel(rawStatus);

    const statusIcon =
        getStatusIcon(rawStatus);

    const statusClass =
        getStatusClass(rawStatus);

    /* =====================================================
       CUSTOMER
    ===================================================== */

    const customerType =
        getCustomerType(order);

    const customerName =
        getCustomerName(order);

    /* =====================================================
       ITEMS
    ===================================================== */

    const items = getOrderItems(order);

    /*
       IMPORTANT:
       Attach stable itemId to every item.
    */

    const normalizedItems = items.map(
        (item, index) => ({
            ...item,
            itemId: getStableItemId(
                order,
                item,
                index
            ),
        })
    );

    const visibleItems =
        normalizedItems.slice(0, 3);

    const remainingItems = Math.max(
        0,
        normalizedItems.length - 3
    );

    const totalQuantity =
        normalizedItems.reduce(
            (total, item) =>
                total +
                getProductQuantity(item),
            0
        );

    /* =====================================================
       CANCEL LOGIC
    ===================================================== */

    const cancellableItems =
        normalizedItems.filter((item) =>
            canCancelProduct(
                item,
                normalizedStatus
            )
        );

    const hasActiveItems =
        normalizedItems.some(
            (item) =>
                !isProductCancelled(item)
        );

    const canCancelEntireOrder =
        [
            "pending",
            "placed",
            "created",
            "confirmed",
            "processing",
            "packed",
            "partially-cancelled",
        ].includes(normalizedStatus) &&
        hasActiveItems &&
        cancellableItems.length > 0;

    /* =====================================================
       OTHER DATA
    ===================================================== */

    const pricing = getPricing(order);
    const payment = getPaymentInfo(order);
    const delivery = getDeliveryInfo(order);
    const address = getAddressInfo(order);

    const primaryItem =
        normalizedItems[0] || {};

    const seller =
        getSellerInfo(primaryItem);

    /* =====================================================
       PERMISSIONS
    ===================================================== */

    const canTrack = ![
        "cancelled",
        "canceled",
        "returned",
        "failed",
        "payment-failed",
    ].includes(normalizedStatus);

    const canReview =
        normalizedStatus === "delivered";

    const canBuyAgain = [
        "delivered",
        "cancelled",
        "canceled",
        "returned",
    ].includes(normalizedStatus);

    /* =====================================================
       NAVIGATION
    ===================================================== */

    const handleViewDetails = () => {
        if (
            typeof onViewDetails ===
            "function"
        ) {
            onViewDetails(order);
            return;
        }

        if (!orderId || orderId === "N/A") {
            return;
        }

        navigate(
            `/orders/${encodeURIComponent(
                orderId
            )}`
        );
    };

    const handleTrack = () => {
        if (!canTrack) return;

        if (
            typeof onTrack ===
            "function"
        ) {
            onTrack(order);
            return;
        }

        navigate(
            `/orders/${encodeURIComponent(
                orderId
            )}/tracking`
        );
    };

    /* =====================================================
       CANCEL ORDER

       SINGLE PRODUCT:
       Pass the exact item to the parent.

       MULTI PRODUCT:
       Parent can show product-selection modal.
    ===================================================== */

    const handleCancelOrder = () => {
        if (!canCancelEntireOrder) {
            return;
        }

        if (
            typeof onCancel !==
            "function"
        ) {
            return;
        }

        /*
           SINGLE PRODUCT ORDER

           The important fix is here.

           Previously:
               onCancel(order)

           Now:
               onCancel(order, {
                   mode: "single",
                   item: exact item
               })
        */

        if (normalizedItems.length === 1) {
            const item =
                normalizedItems[0];

            onCancel(order, {
                mode: "single",
                item: {
                    ...item,
                    itemId:
                        item.itemId,
                },
                itemId: item.itemId,
                productId:
                    getProductId(item),
            });

            return;
        }

        /*
           MULTI PRODUCT ORDER
        */

        onCancel(order, {
            mode: "multiple",
            items: normalizedItems,
        });
    };

    /* =====================================================
       CANCEL SINGLE PRODUCT
    ===================================================== */

    const handleCancelItem = (
        item
    ) => {
        if (
            !canCancelProduct(
                item,
                normalizedStatus
            )
        ) {
            return;
        }

        if (
            typeof onCancelItem !==
            "function"
        ) {
            return;
        }

        const exactItem = {
            ...item,
            itemId:
                item.itemId ||
                getStableItemId(
                    order,
                    item,
                    normalizedItems.indexOf(
                        item
                    )
                ),
        };

        onCancelItem(
            order,
            exactItem
        );
    };

    /* =====================================================
       HOME
    ===================================================== */

    const handleHome = () => {
        navigate("/");
    };

    /* =====================================================
       JSX
    ===================================================== */

    return (
        <article
            className={`order-card ${statusClass}`}
            data-order-id={orderId}
        >
            {/* =================================================
                HEADER
            ================================================= */}

            <div className="order-card__header">
                <div className="order-card__header-left">

                    <div className="order-card__order-info">
                        <span className="order-card__label">
                            Order ID
                        </span>

                        <strong className="order-card__order-id">
                            #{orderId}
                        </strong>
                    </div>

                    <div className="order-card__date">
                        <i className="bi bi-calendar3" />
                        <span>
                            {formatDate(orderDate)}
                        </span>
                    </div>

                </div>

                <div
                    className={`order-status-badge ${statusClass}`}
                >
                    <i
                        className={`bi ${statusIcon}`}
                    />
                    <span>
                        {statusLabel}
                    </span>
                </div>
            </div>

            {/* =================================================
                CUSTOMER
            ================================================= */}

            <div className="order-card__customer">
                <div className="customer-icon">
                    <i
                        className={
                            customerType ===
                                "user" ||
                            customerType ===
                                "registered"
                                ? "bi bi-person-check"
                                : "bi bi-person"
                        }
                    />
                </div>

                <div className="customer-details">
                    <span className="customer-label">
                        {customerType ===
                            "user" ||
                        customerType ===
                            "registered"
                            ? "Account Order"
                            : "Guest Order"}
                    </span>

                    <strong className="customer-name">
                        {customerName}
                    </strong>
                </div>
            </div>

            {/* =================================================
                SELLER
            ================================================= */}

            <div className="order-card__seller">
                <div className="seller-info">

                    <div className="seller-avatar">
                        <i className="bi bi-shop" />
                    </div>

                    <div className="seller-details">
                        <span className="seller-label">
                            Sold by
                        </span>

                        <strong className="seller-name">
                            {seller.name}

                            {seller.verified && (
                                <i
                                    className="bi bi-patch-check-fill seller-verified"
                                    title="Verified Seller"
                                />
                            )}
                        </strong>

                        {seller.location && (
                            <span className="seller-location">
                                <i className="bi bi-geo-alt" />
                                {seller.location}
                            </span>
                        )}
                    </div>

                </div>

                {seller.rating && (
                    <div className="seller-rating">
                        <i className="bi bi-star-fill" />
                        <span>
                            {seller.rating}
                        </span>
                    </div>
                )}
            </div>

            {/* =================================================
                PRODUCTS
            ================================================= */}

            <div className="order-card__products">

                {visibleItems.length === 0 ? (
                    <div className="order-card__empty-products">
                        <i className="bi bi-bag-x" />
                        <span>
                            No products available
                        </span>
                    </div>
                ) : (
                    visibleItems.map(
                        (item, index) => {

                            const productId =
                                getProductId(
                                    item
                                );

                            const productName =
                                getProductName(
                                    item
                                );

                            const productImage =
                                getProductImage(
                                    item
                                );

                            const productPrice =
                                getProductPrice(
                                    item
                                );

                            const quantity =
                                getProductQuantity(
                                    item
                                );

                            const variant =
                                getProductVariant(
                                    item
                                );

                            const itemTotal =
                                productPrice *
                                quantity;

                            const itemCancelled =
                                isProductCancelled(
                                    item
                                );

                            const itemReturned =
                                isProductReturned(
                                    item
                                );

                            const itemCanCancel =
                                canCancelProduct(
                                    item,
                                    normalizedStatus
                                );

                            const itemStatus =
                                getProductStatus(
                                    item
                                );

                            return (
                                <div
                                    key={
                                        item.itemId ||
                                        `${productId}-${index}`
                                    }
                                    className={[
                                        "order-product",

                                        itemCancelled
                                            ? "order-product--cancelled"
                                            : "",

                                        itemReturned
                                            ? "order-product--returned"
                                            : "",
                                    ]
                                        .filter(Boolean)
                                        .join(" ")}
                                    data-item-id={
                                        item.itemId
                                    }
                                    data-product-id={
                                        productId
                                    }
                                >

                                    {/* IMAGE */}

                                    <div className="order-product__image">
                                        <img
                                            src={
                                                productImage
                                            }
                                            alt={
                                                productName
                                            }
                                            loading="lazy"
                                            onError={(
                                                e
                                            ) => {
                                                if (
                                                    e
                                                        .currentTarget
                                                        .dataset
                                                        .fallback ===
                                                    "true"
                                                ) {
                                                    return;
                                                }

                                                e.currentTarget.dataset.fallback =
                                                    "true";

                                                e.currentTarget.src =
                                                    PLACEHOLDER_IMAGE;
                                            }}
                                        />

                                        {quantity >
                                            1 && (
                                            <span className="order-product__quantity-badge">
                                                ×
                                                {quantity}
                                            </span>
                                        )}
                                    </div>

                                    {/* DETAILS */}

                                    <div className="order-product__details">

                                        {productId ? (
                                            <Link
                                                to={`/product/${productId}`}
                                                className="order-product__name"
                                            >
                                                {
                                                    productName
                                                }
                                            </Link>
                                        ) : (
                                            <span className="order-product__name">
                                                {
                                                    productName
                                                }
                                            </span>
                                        )}

                                        {variant && (
                                            <span className="order-product__variant">
                                                Variant:{" "}
                                                <strong>
                                                    {
                                                        variant
                                                    }
                                                </strong>
                                            </span>
                                        )}

                                        {/* IMPORTANT ITEM ID DISPLAY */}

                                        <span className="order-product__item-id">
                                            Item ID:{" "}
                                            <strong>
                                                {
                                                    item.itemId
                                                }
                                            </strong>
                                        </span>

                                        <div className="order-product__meta">

                                            <span>
                                                Qty:{" "}
                                                <strong>
                                                    {
                                                        quantity
                                                    }
                                                </strong>
                                            </span>

                                            <span>
                                                Unit:{" "}
                                                <strong>
                                                    {formatPrice(
                                                        productPrice
                                                    )}
                                                </strong>
                                            </span>

                                        </div>

                                        {/* STATUS */}

                                        {itemCancelled && (
                                            <span className="order-product__status order-product__status--cancelled">
                                                <i className="bi bi-x-circle-fill" />
                                                Cancelled
                                            </span>
                                        )}

                                        {itemReturned && (
                                            <span className="order-product__status order-product__status--returned">
                                                <i className="bi bi-arrow-return-left" />
                                                Returned
                                            </span>
                                        )}

                                        {!itemCancelled &&
                                            !itemReturned &&
                                            itemStatus !==
                                                "active" &&
                                            itemStatus !==
                                                "pending" && (
                                                <span className="order-product__status">
                                                    {getStatusLabel(
                                                        itemStatus
                                                    )}
                                                </span>
                                            )}

                                    </div>

                                    {/* PRICE */}

                                    <div className="order-product__right">

                                        <div className="order-product__price">

                                            <span className="order-product__unit-price">
                                                {formatPrice(
                                                    productPrice
                                                )}
                                            </span>

                                            {quantity >
                                                1 && (
                                                <span className="order-product__item-total">
                                                    {formatPrice(
                                                        itemTotal
                                                    )}
                                                </span>
                                            )}

                                        </div>

                                        {/* MULTI PRODUCT:
                                            individual cancel */}

                                        {itemCanCancel &&
                                            typeof onCancelItem ===
                                                "function" &&
                                            normalizedItems.length >
                                                1 && (
                                                <button
                                                    type="button"
                                                    className="order-product__cancel"
                                                    onClick={() =>
                                                        handleCancelItem(
                                                            item
                                                        )
                                                    }
                                                >
                                                    <i className="bi bi-x-circle" />
                                                    <span>
                                                        Cancel Product
                                                    </span>
                                                </button>
                                            )}

                                    </div>
                                </div>
                            );
                        }
                    )
                )}

                {/* MORE ITEMS */}

                {remainingItems > 0 && (
                    <button
                        type="button"
                        className="order-card__more-products"
                        onClick={
                            handleViewDetails
                        }
                    >
                        <i className="bi bi-plus-circle" />

                        <span>
                            {remainingItems} more{" "}
                            {remainingItems === 1
                                ? "item"
                                : "items"}
                        </span>
                    </button>
                )}
            </div>

            {/* =================================================
                ITEM SUMMARY
            ================================================= */}

            {totalQuantity > 0 && (
                <div className="order-card__item-summary">
                    <i className="bi bi-box-seam" />

                    <span>
                        {totalQuantity}{" "}
                        {totalQuantity === 1
                            ? "item"
                            : "items"}{" "}
                        in this order
                    </span>
                </div>
            )}

            {/* =================================================
                DELIVERY
            ================================================= */}

            <div className="order-card__delivery">

                <div className="delivery-info">

                    <div className="delivery-icon">
                        <i
                            className={
                                delivery.icon
                            }
                        />
                    </div>

                    <div className="delivery-content">
                        <span className="delivery-label">
                            Delivery
                        </span>

                        <strong className="delivery-title">
                            {delivery.title}
                        </strong>

                        {delivery.estimatedTime && (
                            <span className="delivery-time">
                                {
                                    delivery.estimatedTime
                                }
                            </span>
                        )}
                    </div>

                </div>

                {delivery.badge && (
                    <span className="delivery-badge">
                        {delivery.badge}
                    </span>
                )}

            </div>

            {/* =================================================
                ADDRESS
            ================================================= */}

            {address?.address && (
                <div className="order-card__address">

                    <div className="address-icon">
                        <i className="bi bi-geo-alt-fill" />
                    </div>

                    <div className="address-content">

                        <span className="address-label">
                            Delivery Address
                        </span>

                        <span className="address-text">
                            {address.address}

                            {address.apartment &&
                                `, ${address.apartment}`}

                            {address.city &&
                                `, ${address.city}`}

                            {address.state &&
                                `, ${address.state}`}

                            {address.pincode &&
                                ` - ${address.pincode}`}
                        </span>

                    </div>
                </div>
            )}

            {/* =================================================
                FOOTER
            ================================================= */}

            <div className="order-card__footer">

                <div className="order-card__payment">

                    <span className="payment-label">
                        Payment
                    </span>

                    <span className="payment-method">
                        <i
                            className={
                                payment.icon
                            }
                        />
                        {payment.title}
                    </span>

                    <span
                        className={`payment-status payment-status--${String(
                            payment.status
                        )
                            .toLowerCase()
                            .replace(
                                /\s+/g,
                                "-"
                            )}`}
                    >
                        {payment.status}
                    </span>

                </div>

                <div className="order-card__total">

                    <span className="total-label">
                        Total
                    </span>

                    <strong className="total-value">
                        {formatPrice(
                            pricing.total
                        )}
                    </strong>

                </div>
            </div>

            {/* =================================================
                ACTIONS
            ================================================= */}

            <div className="order-card__actions">

                <div className="order-card__primary-actions">

                    <button
                        type="button"
                        className="order-action order-action--details"
                        onClick={
                            handleViewDetails
                        }
                    >
                        <i className="bi bi-eye-fill" />
                        <span>
                            Order Details
                        </span>
                        <i className="bi bi-arrow-right" />
                    </button>

                    {canTrack && (
                        <button
                            type="button"
                            className="order-action order-action--primary"
                            onClick={
                                handleTrack
                            }
                        >
                            <i className="bi bi-geo-alt-fill" />
                            <span>
                                Track Order
                            </span>
                            <i className="bi bi-arrow-right" />
                        </button>
                    )}

                    {/* SINGLE PRODUCT */}

                    {canCancelEntireOrder &&
                        typeof onCancel ===
                            "function" &&
                        normalizedItems.length ===
                            1 && (
                            <button
                                type="button"
                                className="order-action order-action--danger"
                                onClick={
                                    handleCancelOrder
                                }
                            >
                                <i className="bi bi-x-circle-fill" />
                                <span>
                                    Cancel Order
                                </span>
                            </button>
                        )}

                    {/* MULTI PRODUCT */}

                    {canCancelEntireOrder &&
                        typeof onCancel ===
                            "function" &&
                        normalizedItems.length >
                            1 && (
                            <button
                                type="button"
                                className="order-action order-action--danger"
                                onClick={
                                    handleCancelOrder
                                }
                            >
                                <i className="bi bi-x-circle-fill" />
                                <span>
                                    Cancel Entire Order
                                </span>
                            </button>
                        )}

                    {canBuyAgain &&
                        typeof onBuyAgain ===
                            "function" && (
                            <button
                                type="button"
                                className="order-action order-action--secondary"
                                onClick={() =>
                                    onBuyAgain(
                                        order
                                    )
                                }
                            >
                                <i className="bi bi-arrow-repeat" />
                                <span>
                                    Buy Again
                                </span>
                            </button>
                        )}

                    {canReview &&
                        typeof onReview ===
                            "function" && (
                            <button
                                type="button"
                                className="order-action order-action--review"
                                onClick={() =>
                                    onReview(
                                        order
                                    )
                                }
                            >
                                <i className="bi bi-star-fill" />
                                <span>
                                    Review
                                </span>
                            </button>
                        )}

                    {normalizedStatus ===
                        "delivered" &&
                        typeof onReturn ===
                            "function" && (
                            <button
                                type="button"
                                className="order-action order-action--secondary"
                                onClick={() =>
                                    onReturn(
                                        order
                                    )
                                }
                            >
                                <i className="bi bi-arrow-return-left" />
                                <span>
                                    Return
                                </span>
                            </button>
                        )}

                </div>

                <button
                    type="button"
                    className="order-home-button"
                    onClick={
                        handleHome
                    }
                >
                    <i className="bi bi-house-fill" />
                    <span>
                        Back to Home
                    </span>
                </button>

            </div>
        </article>
    );
};

export default OrderCard;