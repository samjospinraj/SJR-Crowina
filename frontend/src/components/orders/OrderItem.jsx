import React from "react";
import "bootstrap-icons/font/bootstrap-icons.css";
import "../../styles/orders/OrderItem.css";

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

const formatPrice = (value) =>
    toNumber(value).toLocaleString(
        "en-IN",
        {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        }
    );

const normalizeStatus = (status) =>
    String(status || "active")
        .trim()
        .toLowerCase()
        .replace(/[\s_-]+/g, "-");

/* =====================================================
   PRODUCT
===================================================== */

const getProductName = (item) =>
    item?.name ||
    item?.productName ||
    item?.title ||
    "Product";

const getProductImage = (item) =>
    item?.image ||
    item?.imageUrl ||
    item?.mainImage ||
    item?.productImage ||
    item?.thumbnail ||
    item?.images?.[0] ||
    PLACEHOLDER_IMAGE;

const getProductCategory = (item) => {
    if (
        typeof item?.category ===
        "object"
    ) {
        return (
            item?.category?.name || ""
        );
    }

    return (
        item?.category ||
        item?.categoryName ||
        ""
    );
};

const getProductVariant = (item) =>
    item?.variant ||
    item?.selectedVariant ||
    item?.variantName ||
    item?.size ||
    item?.selectedSize ||
    "";

const getProductPrice = (item) =>
    toNumber(
        item?.price ??
            item?.sellingPrice ??
            item?.salePrice ??
            item?.unitPrice ??
            item?.finalPrice ??
            0
    );

const getProductQuantity = (item) => {
    const qty = toNumber(
        item?.quantity ??
            item?.qty ??
            item?.count ??
            1
    );

    return qty > 0 ? qty : 1;
};

const getProductId = (item) =>
    item?.productId ||
    item?.product_id ||
    item?.product?.id ||
    item?.id ||
    item?._id ||
    item?.sku ||
    "";

const getSellerName = (item) =>
    item?.sellerInfo?.name ||
    item?.sellerName ||
    item?.seller ||
    "";

/* =====================================================
   UNIQUE ITEM ID
===================================================== */

const createItemId = (item) => {
    if (
        item?.itemId ||
        item?.orderItemId ||
        item?.lineItemId
    ) {
        return String(
            item.itemId ||
                item.orderItemId ||
                item.lineItemId
        );
    }

    const productId =
        String(
            getProductId(item)
        )
            .trim()
            .replace(/\s+/g, "-");

    const variant =
        String(
            getProductVariant(item) ||
                "default"
        )
            .trim()
            .replace(/\s+/g, "-");

    return [
        productId || "product",
        variant || "default",
    ]
        .join("__")
        .toLowerCase();
};

/* =====================================================
   STATUS
===================================================== */

const getItemStatus = (item) =>
    normalizeStatus(
        item?.status ||
            item?.itemStatus
    );

const isItemCancelled = (item) =>
    [
        "cancelled",
        "canceled",
    ].includes(
        getItemStatus(item)
    );

const isItemReturned = (item) =>
    [
        "returned",
        "return-requested",
        "return-request",
    ].includes(
        getItemStatus(item)
    );

const isItemDelivered = (item) =>
    getItemStatus(item) ===
    "delivered";

/* =====================================================
   COMPONENT
===================================================== */

const OrderItem = ({
    item = {},

    showQuantity = true,
    showTotal = true,
    showCategory = true,
    showVariant = true,
    showSeller = false,

    compact = false,

    showCancelButton = false,
    onCancelItem,

    className = "",
}) => {
    const productName =
        getProductName(item);

    const productImage =
        getProductImage(item);

    const category =
        getProductCategory(item);

    const variant =
        getProductVariant(item);

    const productId =
        getProductId(item);

    const itemId =
        createItemId(item);

    const sellerName =
        getSellerName(item);

    const price =
        getProductPrice(item);

    const quantity =
        getProductQuantity(item);

    const itemTotal =
        price * quantity;

    const status =
        getItemStatus(item);

    const cancelled =
        isItemCancelled(item);

    const returned =
        isItemReturned(item);

    const delivered =
        isItemDelivered(item);

    const canCancel =
        showCancelButton &&
        !cancelled &&
        !returned &&
        !delivered;

    /* =================================================
       IMAGE
    ================================================= */

    const handleImageError = (e) => {
        if (
            e.currentTarget.dataset
                .fallback === "true"
        ) {
            return;
        }

        e.currentTarget.dataset.fallback =
            "true";

        e.currentTarget.src =
            PLACEHOLDER_IMAGE;
    };

    /* =================================================
       CANCEL
    ================================================= */

    const handleCancel = () => {
        if (
            !canCancel ||
            typeof onCancelItem !==
                "function"
        ) {
            return;
        }

        onCancelItem({
            ...item,

            /*
               CRITICAL:
               send unique order item ID
            */
            itemId,

            productId,
        });
    };

    const classes = [
        "order-item",

        compact
            ? "order-item-compact"
            : "",

        cancelled
            ? "order-item-cancelled"
            : "",

        returned
            ? "order-item-returned"
            : "",

        delivered
            ? "order-item-delivered"
            : "",

        className,
    ]
        .filter(Boolean)
        .join(" ");

    return (
        <article
            className={classes}
            data-product-id={productId}
            data-item-id={itemId}
            data-status={status}
        >
            {/* IMAGE */}

            <div className="order-item-image-wrapper">
                <div className="order-item-image">

                    <img
                        src={productImage}
                        alt={productName}
                        loading="lazy"
                        onError={
                            handleImageError
                        }
                    />

                    {showQuantity && (
                        <span className="order-item-quantity">
                            {quantity}
                        </span>
                    )}

                </div>
            </div>

            {/* CONTENT */}

            <div className="order-item-content">

                <h3 className="order-item-name">
                    {productName}
                </h3>

                {showCategory &&
                    category && (
                        <span className="order-item-category">
                            {category}
                        </span>
                    )}

                {showVariant &&
                    variant && (
                        <div className="order-item-variant">
                            <span>
                                Variant
                            </span>

                            <strong>
                                {variant}
                            </strong>
                        </div>
                    )}

                {showSeller &&
                    sellerName && (
                        <div className="order-item-seller">
                            <i className="bi bi-shop" />

                            <span>
                                {sellerName}
                            </span>
                        </div>
                    )}

                {/* ITEM ID */}

                <div className="order-item-id">
                    <span>
                        Item ID
                    </span>

                    <strong>
                        {itemId}
                    </strong>
                </div>

                {/* PRICE */}

                <div className="order-item-price-row">

                    <span className="order-item-unit-price">
                        ₹
                        {formatPrice(
                            price
                        )}

                        {quantity >
                            1 && (
                            <small>
                                {" "}
                                ×{" "}
                                {
                                    quantity
                                }
                            </small>
                        )}
                    </span>

                </div>

                {/* STATUS */}

                {cancelled && (
                    <div className="order-item-status cancelled">
                        <i className="bi bi-x-circle-fill" />
                        <span>
                            Cancelled
                        </span>
                    </div>
                )}

                {returned && (
                    <div className="order-item-status returned">
                        <i className="bi bi-arrow-return-left" />
                        <span>
                            Returned
                        </span>
                    </div>
                )}

                {delivered && (
                    <div className="order-item-status delivered">
                        <i className="bi bi-check-circle-fill" />
                        <span>
                            Delivered
                        </span>
                    </div>
                )}

            </div>

            {/* TOTAL */}

            {showTotal && (
                <div className="order-item-total">

                    <span>
                        Item Total
                    </span>

                    <strong>
                        ₹
                        {formatPrice(
                            itemTotal
                        )}
                    </strong>

                </div>
            )}

            {/* CANCEL */}

            {canCancel && (
                <button
                    type="button"
                    className="order-item-cancel-button"
                    onClick={
                        handleCancel
                    }
                >
                    <i className="bi bi-x-circle" />

                    <span>
                        Cancel
                    </span>
                </button>
            )}

        </article>
    );
};

export default OrderItem;