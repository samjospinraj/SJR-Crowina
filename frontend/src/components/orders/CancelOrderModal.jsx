import React, {
    useEffect,
    useMemo,
    useState,
} from "react";

import "bootstrap-icons/font/bootstrap-icons.css";

import "../../styles/orders/CancelOrderModal.css";


/* =====================================================
   HELPERS
===================================================== */

const normalizeText = (value) => {

    return String(value || "")
        .trim()
        .toLowerCase()
        .replace(/[-\s]+/g, "_");
};


const toNumber = (value) => {

    const number = Number(value);

    return Number.isFinite(number)
        ? number
        : 0;
};


const formatPrice = (value) => {

    const number = toNumber(value);

    return `₹${number.toLocaleString("en-IN", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    })}`;
};


/* =====================================================
   PRODUCT ID
===================================================== */

const getProductId = (item) => {

    return String(
        item?.productId ||
        item?.id ||
        item?._id ||
        item?.sku ||
        ""
    );
};


/* =====================================================
   ORDER ITEM ID
===================================================== */

/*
    Your current order data looks like:

    {
        id: "full-cream-milk",
        name: "Full Cream Milk",
        variant: "500ml",
        quantity: 1
    }

    There is NO itemId.

    Therefore:

    1. Use real itemId if backend provides it.
    2. Otherwise use item.id.
    3. Otherwise use productId.
    4. Finally generate a local fallback.

    IMPORTANT:

    _cancelItemId
    is the identifier sent to the parent callback.

    _cancelSelectionId
    is ONLY used by the checkbox UI.
*/

const getCancelItemId = (item, index) => {

    const realItemId =
        item?.itemId ||
        item?.orderItemId ||
        item?.order_item_id;

    if (realItemId) {

        return String(realItemId);
    }


    const productId =
        item?.productId ||
        item?.id ||
        item?._id ||
        item?.sku;


    if (productId) {

        return String(productId);
    }


    return `order-item-${index}`;
};


/* =====================================================
   UNIQUE UI SELECTION ID
===================================================== */

const getSelectionId = (item, index) => {

    const productId =
        item?.productId ||
        item?.id ||
        item?._id ||
        item?.sku ||
        "product";


    const variant =
        item?.variant?.name ||
        item?.variant?.title ||
        item?.variant ||
        item?.size ||
        item?.selectedSize ||
        item?.weight ||
        "";


    return [
        String(productId),
        String(variant),
        index,
    ]
        .join("-")
        .replace(/\s+/g, "-")
        .toLowerCase();
};


/* =====================================================
   ITEM STATUS
===================================================== */

const getItemStatus = (item) => {

    return normalizeText(
        item?.status ||
        item?.itemStatus ||
        "placed"
    );
};


const isDelivered = (item) => {

    return getItemStatus(item) === "delivered";
};


const isCancelled = (item) => {

    const status = getItemStatus(item);

    return (
        status === "cancelled" ||
        status === "canceled"
    );
};


const isActiveItem = (item) => {

    return (
        !isDelivered(item) &&
        !isCancelled(item)
    );
};


/* =====================================================
   PRODUCT DATA HELPERS
===================================================== */

const getItemQuantity = (item) => {

    const quantity = toNumber(
        item?.quantity ??
        item?.qty ??
        item?.count ??
        1
    );

    return Math.max(
        1,
        quantity
    );
};


const getItemPrice = (item) => {

    return toNumber(
        item?.price ??
        item?.salePrice ??
        item?.unitPrice ??
        item?.sellingPrice ??
        0
    );
};


const getItemImage = (item) => {

    return (
        item?.image ||
        item?.imageUrl ||
        item?.productImage ||
        item?.thumbnail ||
        item?.images?.[0] ||
        "/images/product-placeholder.png"
    );
};


const getItemName = (item) => {

    return (
        item?.name ||
        item?.productName ||
        item?.title ||
        "Product"
    );
};


const getItemSize = (item) => {

    return (
        item?.size ||
        item?.selectedSize ||
        item?.weight ||
        item?.variant?.size ||
        ""
    );
};


const getItemVariant = (item) => {

    if (
        typeof item?.variant === "string"
    ) {

        return item.variant;
    }


    return (
        item?.variant?.name ||
        item?.variant?.title ||
        item?.flavour ||
        item?.color ||
        ""
    );
};


/* =====================================================
   COMPONENT
===================================================== */

const CancelOrderModal = ({
    isOpen,
    onClose,
    order,
    onCancelItems,
    onCancelOrder,
}) => {


    /* =================================================
       STATE
    ================================================= */

    const [
        selectedItems,
        setSelectedItems,
    ] = useState([]);


    const [
        cancelReason,
        setCancelReason,
    ] = useState("");


    const [
        customReason,
        setCustomReason,
    ] = useState("");


    const [
        submitting,
        setSubmitting,
    ] = useState(false);


    /* =================================================
       NORMALIZED ORDER ITEMS
    ================================================= */

    const normalizedItems = useMemo(() => {

        const source =
            Array.isArray(order?.items)
                ? order.items
                : [];


        return source.map(
            (item, index) => {

                const productId =
                    getProductId(
                        item
                    );


                const cancelItemId =
                    getCancelItemId(
                        item,
                        index
                    );


                const selectionId =
                    getSelectionId(
                        item,
                        index
                    );


                return {

                    ...item,

                    /*
                        Product ID

                        Example:
                        full-cream-milk
                    */
                    _cancelProductId:
                        productId,

                    /*
                        ID used by cancellation
                    */
                    _cancelItemId:
                        cancelItemId,

                    /*
                        Unique UI ID
                    */
                    _cancelSelectionId:
                        selectionId,

                    _cancelIndex:
                        index,
                };
            }
        );

    }, [
        order,
    ]);


    /* =================================================
       ACTIVE ITEMS
    ================================================= */

    const activeItems = useMemo(() => {

        return normalizedItems.filter(
            isActiveItem
        );

    }, [
        normalizedItems,
    ]);


    /* =================================================
       SINGLE PRODUCT
    ================================================= */

    const isSingleProduct =
        normalizedItems.length === 1;


    /* =================================================
       SINGLE ACTIVE PRODUCT
    ================================================= */

    const singleActiveItem =
        isSingleProduct &&
        activeItems.length === 1
            ? activeItems[0]
            : null;


    /* =================================================
       RESET
    ================================================= */

    useEffect(() => {

        if (!isOpen) {
            return;
        }

        setSelectedItems([]);

        setCancelReason("");

        setCustomReason("");

        setSubmitting(false);

    }, [
        isOpen,
        order,
    ]);


    /* =================================================
       ESC KEY
    ================================================= */

    useEffect(() => {

        if (!isOpen) {
            return undefined;
        }


        const handleKeyDown = (event) => {

            if (
                event.key === "Escape" &&
                !submitting
            ) {

                onClose();
            }
        };


        document.addEventListener(
            "keydown",
            handleKeyDown
        );


        return () => {

            document.removeEventListener(
                "keydown",
                handleKeyDown
            );

        };

    }, [
        isOpen,
        submitting,
        onClose,
    ]);


    /* =================================================
       OVERLAY
    ================================================= */

    const handleOverlayClick = (event) => {

        if (
            event.target ===
            event.currentTarget
        ) {

            if (!submitting) {

                onClose();
            }
        }
    };


    /* =================================================
       CLOSE
    ================================================= */

    const handleClose = () => {

        if (submitting) {
            return;
        }


        setSelectedItems([]);

        setCancelReason("");

        setCustomReason("");

        onClose();
    };


    /* =================================================
       TOGGLE ITEM
    ================================================= */

    const toggleItem = (selectionId) => {

        setSelectedItems((previous) => {

            if (
                previous.includes(
                    selectionId
                )
            ) {

                return previous.filter(
                    (id) =>
                        id !== selectionId
                );
            }


            return [
                ...previous,
                selectionId,
            ];
        });
    };


    /* =================================================
       SELECT ALL
    ================================================= */

    const allActiveSelected =
        activeItems.length > 0 &&
        activeItems.every(
            (item) =>
                selectedItems.includes(
                    item._cancelSelectionId
                )
        );


    const handleSelectAll = () => {

        if (allActiveSelected) {

            setSelectedItems([]);

            return;
        }


        setSelectedItems(
            activeItems.map(
                (item) =>
                    item._cancelSelectionId
            )
        );
    };


    /* =================================================
       SELECTED ITEMS
    ================================================= */

    const selectedProductItems =
        normalizedItems.filter(
            (item) =>
                selectedItems.includes(
                    item._cancelSelectionId
                )
        );


    const selectedQuantity =
        selectedProductItems.reduce(
            (
                total,
                item
            ) =>
                total +
                getItemQuantity(item),
            0
        );


    /* =================================================
       REASON
    ================================================= */

    const finalReason =
        cancelReason === "other"
            ? customReason.trim()
            : cancelReason;


    /* =================================================
       SUBMIT VALIDATION
    ================================================= */

    const canSubmit =
        selectedItems.length > 0 &&
        Boolean(finalReason) &&
        !submitting;


    /* =================================================
       CANCEL SINGLE PRODUCT
    ================================================= */

    const handleCancelSingle = async () => {

        if (!singleActiveItem) {

            alert(
                "This product cannot be cancelled."
            );

            return;
        }


        if (!finalReason) {

            alert(
                "Please select a cancellation reason."
            );

            return;
        }


        /*
            IMPORTANT

            Your current item is:

            {
                id: "full-cream-milk",
                name: "Full Cream Milk",
                variant: "500ml"
            }

            Therefore:

            itemId = full-cream-milk

            productId = full-cream-milk

            This is what your current data supports.
        */

        const cancellationItem = {

            itemId:
                singleActiveItem._cancelItemId,

            productId:
                singleActiveItem._cancelProductId,

            reason:
                finalReason,

            selectionId:
                singleActiveItem._cancelSelectionId,

            index:
                singleActiveItem._cancelIndex,

        };


        console.log(
            "SINGLE PRODUCT CANCELLATION:",
            cancellationItem
        );


        /*
            Prefer onCancelItems.

            This keeps single-product
            cancellation consistent with
            multi-product cancellation.
        */

        if (
            typeof onCancelItems !==
            "function"
        ) {

            /*
                Fallback to entire-order
                cancellation only if the
                item callback does not exist.
            */

            if (
                typeof onCancelOrder !==
                "function"
            ) {

                alert(
                    "Cancellation function is not connected."
                );

                return;
            }


            const orderIdentifier =
                order?.orderNumber ||
                order?.orderId ||
                order?.id ||
                order?._id;


            if (!orderIdentifier) {

                alert(
                    "Order identifier is missing."
                );

                return;
            }


            try {

                setSubmitting(true);


                await onCancelOrder(
                    orderIdentifier,
                    finalReason
                );


                setSelectedItems([]);

                setCancelReason("");

                setCustomReason("");

                onClose();

            } catch (error) {

                console.error(
                    "Single Product Cancel Error:",
                    error
                );

                alert(
                    "Unable to cancel the order. Please try again."
                );

            } finally {

                setSubmitting(false);
            }


            return;
        }


        try {

            setSubmitting(true);


            /*
                ALWAYS send an ARRAY.

                Parent receives:

                [
                    {
                        itemId: "full-cream-milk",
                        productId: "full-cream-milk",
                        reason: "changed_mind"
                    }
                ]
            */

            await onCancelItems([
                cancellationItem
            ]);


            setSelectedItems([]);

            setCancelReason("");

            setCustomReason("");

            onClose();

        } catch (error) {

            console.error(
                "Cancel Single Product Error:",
                error
            );

            alert(
                "Unable to cancel the product. Please try again."
            );

        } finally {

            setSubmitting(false);
        }
    };


    /* =================================================
       CANCEL SELECTED PRODUCTS
    ================================================= */

    const handleCancelSelected = async () => {

        if (
            selectedProductItems.length === 0
        ) {

            alert(
                "Please select at least one product."
            );

            return;
        }


        if (!finalReason) {

            alert(
                "Please select a cancellation reason."
            );

            return;
        }


        if (
            typeof onCancelItems !==
            "function"
        ) {

            alert(
                "Cancellation function is not connected."
            );

            return;
        }


        try {

            setSubmitting(true);


            const cancellationItems =
                selectedProductItems.map(
                    (item) => ({

                        itemId:
                            item._cancelItemId,

                        productId:
                            item._cancelProductId,

                        reason:
                            finalReason,

                        selectionId:
                            item._cancelSelectionId,

                        index:
                            item._cancelIndex,

                    })
                );


            console.log(
                "MULTIPLE PRODUCT CANCELLATION:",
                cancellationItems
            );


            await onCancelItems(
                cancellationItems
            );


            setSelectedItems([]);

            setCancelReason("");

            setCustomReason("");

            onClose();

        } catch (error) {

            console.error(
                "Cancel Selected Products Error:",
                error
            );

            alert(
                "Unable to cancel the selected product(s). Please try again."
            );

        } finally {

            setSubmitting(false);
        }
    };


    /* =================================================
       CANCEL ENTIRE ORDER
    ================================================= */

    const handleCancelEntire = async () => {

        if (
            activeItems.length === 0
        ) {

            alert(
                "There are no products available to cancel."
            );

            return;
        }


        if (!finalReason) {

            alert(
                "Please select a cancellation reason."
            );

            return;
        }


        const confirmed =
            window.confirm(
                "Are you sure you want to cancel all eligible products in this order?"
            );


        if (!confirmed) {
            return;
        }


        /*
            BEST METHOD:

            If onCancelItems exists,
            cancel ALL active items
            using their product/item IDs.

            This is safer for partial orders.
        */

        if (
            typeof onCancelItems ===
            "function"
        ) {

            try {

                setSubmitting(true);


                const cancellationItems =
                    activeItems.map(
                        (item) => ({

                            itemId:
                                item._cancelItemId,

                            productId:
                                item._cancelProductId,

                            reason:
                                finalReason,

                            selectionId:
                                item._cancelSelectionId,

                            index:
                                item._cancelIndex,

                        })
                    );


                console.log(
                    "CANCEL ENTIRE ORDER ITEMS:",
                    cancellationItems
                );


                await onCancelItems(
                    cancellationItems
                );


                setSelectedItems([]);

                setCancelReason("");

                setCustomReason("");

                onClose();

            } catch (error) {

                console.error(
                    "Cancel Entire Order Error:",
                    error
                );

                alert(
                    "Unable to cancel the order. Please try again."
                );

            } finally {

                setSubmitting(false);
            }


            return;
        }


        /*
            FALLBACK:

            If parent only provides
            onCancelOrder.
        */

        if (
            typeof onCancelOrder !==
            "function"
        ) {

            alert(
                "Cancellation function is not connected."
            );

            return;
        }


        const orderIdentifier =
            order?.orderNumber ||
            order?.orderId ||
            order?.id ||
            order?._id;


        if (!orderIdentifier) {

            alert(
                "Order identifier is missing."
            );

            return;
        }


        try {

            setSubmitting(true);


            await onCancelOrder(
                orderIdentifier,
                finalReason
            );


            setSelectedItems([]);

            setCancelReason("");

            setCustomReason("");

            onClose();

        } catch (error) {

            console.error(
                "Cancel Order Error:",
                error
            );

            alert(
                "Unable to cancel the order. Please try again."
            );

        } finally {

            setSubmitting(false);
        }
    };


    /* =================================================
       DON'T RENDER
    ================================================= */

    if (
        !isOpen ||
        !order
    ) {

        return null;
    }


    /* =================================================
       ORDER NUMBER
    ================================================= */

    const orderNumber =
        order?.orderNumber ||
        order?.orderId ||
        order?.id ||
        "N/A";


    /* =================================================
       RENDER
    ================================================= */

    return (

        <div
            className="cancel-modal-overlay"
            onMouseDown={
                handleOverlayClick
            }
            role="presentation"
        >

            <div
                className="cancel-modal"
                onMouseDown={(event) =>
                    event.stopPropagation()
                }
                role="dialog"
                aria-modal="true"
                aria-labelledby="cancel-order-title"
            >

                {/* =================================================
                   HEADER
                ================================================= */}

                <div className="cancel-header">

                    <div className="cancel-header-left">

                        <div className="cancel-header-icon">

                            <i className="bi bi-x-circle-fill" />

                        </div>


                        <div>

                            <span>
                                ORDER CANCELLATION
                            </span>

                            <h3 id="cancel-order-title">
                                Cancel Order
                            </h3>

                            <p>
                                #{orderNumber}
                            </p>

                        </div>

                    </div>


                    <button
                        type="button"
                        className="close-btn"
                        onClick={
                            handleClose
                        }
                        disabled={
                            submitting
                        }
                        aria-label="Close"
                    >

                        <i className="bi bi-x-lg" />

                    </button>

                </div>


                {/* =================================================
                   BODY
                ================================================= */}

                <div className="cancel-body">

                    {/* INFO */}

                    <div className="cancel-info-box">

                        <i className="bi bi-info-circle-fill" />

                        <div>

                            <strong>
                                Choose the product you want to cancel
                            </strong>

                            <span>
                                Each size or variant is treated as a separate order item.
                            </span>

                        </div>

                    </div>


                    {/* =================================================
                       SINGLE PRODUCT
                    ================================================= */}

                    {isSingleProduct ? (

                        <div className="cancel-single-section">

                            <div className="cancel-section-title">

                                <div>

                                    <span>
                                        PRODUCT
                                    </span>

                                    <strong>
                                        1 Item
                                    </strong>

                                </div>

                                {singleActiveItem && (

                                    <span className="single-cancel-badge">
                                        <i className="bi bi-check-circle" />
                                        Available for cancellation
                                    </span>

                                )}

                            </div>


                            {normalizedItems.map(
                                (item) => {

                                    const delivered =
                                        isDelivered(item);

                                    const cancelled =
                                        isCancelled(item);


                                    return (

                                        <div
                                            key={
                                                item._cancelSelectionId
                                            }
                                            className={[
                                                "cancel-product-card",
                                                delivered
                                                    ? "is-delivered"
                                                    : "",
                                                cancelled
                                                    ? "is-cancelled"
                                                    : "",
                                            ]
                                                .filter(Boolean)
                                                .join(" ")}
                                        >

                                            {/* IMAGE */}

                                            <div className="cancel-product-image">

                                                <img
                                                    src={
                                                        getItemImage(
                                                            item
                                                        )
                                                    }
                                                    alt={
                                                        getItemName(
                                                            item
                                                        )
                                                    }
                                                    onError={(
                                                        event
                                                    ) => {

                                                        event.currentTarget.src =
                                                            "/images/product-placeholder.png";

                                                    }}
                                                />

                                            </div>


                                            {/* DETAILS */}

                                            <div className="cancel-product-details">

                                                <strong className="cancel-product-name">

                                                    {
                                                        getItemName(
                                                            item
                                                        )
                                                    }

                                                </strong>


                                                {/* PRODUCT ID */}

                                                <div className="cancel-product-id">

                                                    <span>
                                                        Product ID
                                                    </span>

                                                    <strong>
                                                        {
                                                            item._cancelProductId ||
                                                            "N/A"
                                                        }
                                                    </strong>

                                                </div>


                                                <div className="cancel-product-meta">

                                                    {getItemSize(
                                                        item
                                                    ) && (

                                                        <span>

                                                            Size:

                                                            <strong>
                                                                {" "}
                                                                {
                                                                    getItemSize(
                                                                        item
                                                                    )
                                                                }
                                                            </strong>

                                                        </span>

                                                    )}


                                                    {getItemVariant(
                                                        item
                                                    ) && (

                                                        <span>

                                                            Variant:

                                                            <strong>
                                                                {" "}
                                                                {
                                                                    getItemVariant(
                                                                        item
                                                                    )
                                                                }
                                                            </strong>

                                                        </span>

                                                    )}

                                                </div>


                                                <div className="cancel-product-bottom">

                                                    <span>
                                                        Qty{" "}
                                                        {
                                                            getItemQuantity(
                                                                item
                                                            )
                                                        }
                                                    </span>


                                                    <strong>
                                                        {
                                                            formatPrice(
                                                                getItemPrice(
                                                                    item
                                                                )
                                                            )
                                                        }
                                                    </strong>

                                                </div>

                                            </div>


                                            {/* STATUS */}

                                            <div className="cancel-product-status">

                                                {delivered ? (

                                                    <span className="status delivered">

                                                        <i className="bi bi-check-circle-fill" />

                                                        Delivered

                                                    </span>

                                                ) : cancelled ? (

                                                    <span className="status cancelled">

                                                        <i className="bi bi-x-circle-fill" />

                                                        Cancelled

                                                    </span>

                                                ) : (

                                                    <span className="status cancellable">

                                                        <i className="bi bi-check-circle" />

                                                        Can Cancel

                                                    </span>

                                                )}

                                            </div>

                                        </div>

                                    );

                                }
                            )}

                        </div>

                    ) : (

                        /* =================================================
                           MULTIPLE PRODUCTS
                        ================================================= */

                        <div className="cancel-multiple-section">

                            <div className="cancel-list-header">

                                <div>

                                    <span>
                                        ORDER ITEMS
                                    </span>

                                    <h4>
                                        Which product do you want to cancel?
                                    </h4>

                                </div>


                                {activeItems.length > 0 && (

                                    <button
                                        type="button"
                                        className="select-all-btn"
                                        onClick={
                                            handleSelectAll
                                        }
                                        disabled={
                                            submitting
                                        }
                                    >

                                        <i
                                            className={
                                                allActiveSelected
                                                    ? "bi bi-check-square-fill"
                                                    : "bi bi-square"
                                            }
                                        />

                                        {allActiveSelected
                                            ? "Deselect All"
                                            : "Select All"}

                                    </button>

                                )}

                            </div>


                            <div className="cancel-product-list">

                                {normalizedItems.map(
                                    (item) => {

                                        const selectionId =
                                            item._cancelSelectionId;

                                        const delivered =
                                            isDelivered(item);

                                        const cancelled =
                                            isCancelled(item);

                                        const selected =
                                            selectedItems.includes(
                                                selectionId
                                            );


                                        return (

                                            <div
                                                key={
                                                    selectionId
                                                }
                                                className={[
                                                    "cancel-product-card",
                                                    selected
                                                        ? "is-selected"
                                                        : "",
                                                    delivered
                                                        ? "is-delivered"
                                                        : "",
                                                    cancelled
                                                        ? "is-cancelled"
                                                        : "",
                                                ]
                                                    .filter(Boolean)
                                                    .join(" ")}
                                            >

                                                {/* CHECKBOX */}

                                                <div className="cancel-checkbox-wrap">

                                                    {!delivered &&
                                                        !cancelled ? (

                                                        <input
                                                            type="checkbox"
                                                            id={
                                                                `cancel-${selectionId}`
                                                            }
                                                            checked={
                                                                selected
                                                            }
                                                            onChange={() =>
                                                                toggleItem(
                                                                    selectionId
                                                                )
                                                            }
                                                            disabled={
                                                                submitting
                                                            }
                                                        />

                                                    ) : (

                                                        <span className="disabled-check">

                                                            <i
                                                                className={
                                                                    delivered
                                                                        ? "bi bi-check-circle-fill"
                                                                        : "bi bi-x-circle-fill"
                                                                }
                                                            />

                                                        </span>

                                                    )}

                                                </div>


                                                {/* IMAGE */}

                                                <div className="cancel-product-image">

                                                    <img
                                                        src={
                                                            getItemImage(
                                                                item
                                                            )
                                                        }
                                                        alt={
                                                            getItemName(
                                                                item
                                                            )
                                                        }
                                                        onError={(
                                                            event
                                                        ) => {

                                                            event.currentTarget.src =
                                                                "/images/product-placeholder.png";

                                                        }}
                                                    />

                                                </div>


                                                {/* DETAILS */}

                                                <div className="cancel-product-details">

                                                    <strong className="cancel-product-name">

                                                        {
                                                            getItemName(
                                                                item
                                                            )
                                                        }

                                                    </strong>


                                                    {/* PRODUCT ID */}

                                                    <div className="cancel-product-id">

                                                        <span>
                                                            Product ID
                                                        </span>

                                                        <strong>
                                                            {
                                                                item._cancelProductId ||
                                                                "N/A"
                                                            }
                                                        </strong>

                                                    </div>


                                                    <div className="cancel-product-meta">

                                                        {getItemSize(
                                                            item
                                                        ) && (

                                                            <span>

                                                                Size:

                                                                <strong>
                                                                    {" "}
                                                                    {
                                                                        getItemSize(
                                                                            item
                                                                        )
                                                                    }
                                                                </strong>

                                                            </span>

                                                        )}


                                                        {getItemVariant(
                                                            item
                                                        ) && (

                                                            <span>

                                                                Variant:

                                                                <strong>
                                                                    {" "}
                                                                    {
                                                                        getItemVariant(
                                                                            item
                                                                        )
                                                                    }
                                                                </strong>

                                                            </span>

                                                        )}

                                                    </div>


                                                    <div className="cancel-product-bottom">

                                                        <span>
                                                            Qty{" "}
                                                            {
                                                                getItemQuantity(
                                                                    item
                                                                )
                                                            }
                                                        </span>


                                                        <strong>
                                                            {
                                                                formatPrice(
                                                                    getItemPrice(
                                                                        item
                                                                    )
                                                                )
                                                            }
                                                        </strong>

                                                    </div>

                                                </div>


                                                {/* STATUS */}

                                                <div className="cancel-product-status">

                                                    {delivered ? (

                                                        <span className="status delivered">

                                                            <i className="bi bi-check-circle-fill" />

                                                            Delivered

                                                        </span>

                                                    ) : cancelled ? (

                                                        <span className="status cancelled">

                                                            <i className="bi bi-x-circle-fill" />

                                                            Cancelled

                                                        </span>

                                                    ) : selected ? (

                                                        <span className="status selected">

                                                            <i className="bi bi-check-circle-fill" />

                                                            Selected

                                                        </span>

                                                    ) : (

                                                        <span className="status cancellable">

                                                            <i className="bi bi-check-circle" />

                                                            Select

                                                        </span>

                                                    )}

                                                </div>

                                            </div>

                                        );

                                    }
                                )}

                            </div>


                            {/* SELECTED SUMMARY */}

                            {selectedItems.length > 0 && (

                                <div className="selected-summary">

                                    <div>

                                        <i className="bi bi-check2-circle" />

                                        <span>
                                            Selected Products
                                        </span>

                                    </div>


                                    <strong>
                                        {
                                            selectedItems.length
                                        }
                                    </strong>


                                    <span>

                                        product
                                        {
                                            selectedItems.length === 1
                                                ? ""
                                                : "s"
                                        }

                                    </span>


                                    <span className="selected-qty">

                                        • Qty{" "}

                                        {
                                            selectedQuantity
                                        }

                                    </span>

                                </div>

                            )}

                        </div>
                    )}


                    {/* =================================================
                       REASON
                    ================================================= */}

                    <div className="cancel-reason-section">

                        <div className="cancel-reason-header">

                            <div>

                                <span>
                                    REQUIRED
                                </span>

                                <h4>
                                    Why are you cancelling?
                                </h4>

                            </div>


                            <i className="bi bi-chat-left-text" />

                        </div>


                        <div className="reason-grid">

                            {[
                                [
                                    "changed_mind",
                                    "bi-arrow-left-right",
                                    "Changed my mind",
                                ],
                                [
                                    "ordered_by_mistake",
                                    "bi-cart-x",
                                    "Ordered by mistake",
                                ],
                                [
                                    "found_better_price",
                                    "bi-tag",
                                    "Better price elsewhere",
                                ],
                                [
                                    "delivery_too_long",
                                    "bi-clock",
                                    "Delivery taking too long",
                                ],
                                [
                                    "wrong_product",
                                    "bi-box-seam",
                                    "Wrong product ordered",
                                ],
                                [
                                    "other",
                                    "bi-three-dots",
                                    "Other reason",
                                ],
                            ].map(
                                ([
                                    value,
                                    icon,
                                    label,
                                ]) => (

                                    <label
                                        key={
                                            value
                                        }
                                        className={
                                            cancelReason ===
                                            value
                                                ? "reason-option active"
                                                : "reason-option"
                                        }
                                    >

                                        <input
                                            type="radio"
                                            name="cancelReason"
                                            value={
                                                value
                                            }
                                            checked={
                                                cancelReason ===
                                                value
                                            }
                                            onChange={(
                                                event
                                            ) =>
                                                setCancelReason(
                                                    event.target.value
                                                )
                                            }
                                            disabled={
                                                submitting
                                            }
                                        />


                                        <span>

                                            <i
                                                className={`bi ${icon}`}
                                            />

                                        </span>


                                        <strong>
                                            {
                                                label
                                            }
                                        </strong>

                                    </label>

                                )
                            )}

                        </div>


                        {cancelReason ===
                            "other" && (

                            <textarea
                                className="custom-reason"
                                value={
                                    customReason
                                }
                                onChange={(
                                    event
                                ) =>
                                    setCustomReason(
                                        event.target.value
                                    )
                                }
                                placeholder="Please tell us why you want to cancel..."
                                rows={3}
                                maxLength={250}
                                disabled={
                                    submitting
                                }
                            />

                        )}

                    </div>

                </div>


                {/* =================================================
                   FOOTER
                ================================================= */}

                <div className="cancel-footer">

                    <div className="cancel-footer-info">

                        <i className="bi bi-shield-check" />

                        <span>
                            Cancellation may not be possible once an item is delivered.
                        </span>

                    </div>


                    <div className="cancel-footer-actions">

                        <button
                            type="button"
                            className="btn-outline"
                            onClick={
                                handleClose
                            }
                            disabled={
                                submitting
                            }
                        >

                            <i className="bi bi-arrow-left" />

                            Keep Order

                        </button>


                        {/* =================================================
                           SINGLE PRODUCT
                        ================================================= */}

                        {isSingleProduct ? (

                            <button
                                type="button"
                                className="btn-danger"
                                onClick={
                                    handleCancelSingle
                                }
                                disabled={
                                    !finalReason ||
                                    !singleActiveItem ||
                                    submitting
                                }
                            >

                                {submitting ? (

                                    <>

                                        <span className="button-spinner" />

                                        Cancelling...

                                    </>

                                ) : (

                                    <>

                                        <i className="bi bi-x-circle" />

                                        Cancel Order

                                    </>

                                )}

                            </button>

                        ) : (

                            /* =================================================
                               MULTIPLE PRODUCTS
                            ================================================= */

                            <>

                                <button
                                    type="button"
                                    className="btn-danger"
                                    onClick={
                                        handleCancelSelected
                                    }
                                    disabled={
                                        !canSubmit
                                    }
                                >

                                    {submitting ? (

                                        <>

                                            <span className="button-spinner" />

                                            Cancelling...

                                        </>

                                    ) : (

                                        <>

                                            <i className="bi bi-x-circle" />

                                            Cancel Selected

                                            {selectedItems.length >
                                                0 && (

                                                <>
                                                    {" "}
                                                    (
                                                    {
                                                        selectedItems.length
                                                    }
                                                    )
                                                </>

                                            )}

                                        </>

                                    )}

                                </button>


                                <button
                                    type="button"
                                    className="btn-danger btn-cancel-all"
                                    onClick={
                                        handleCancelEntire
                                    }
                                    disabled={
                                        activeItems.length === 0 ||
                                        !finalReason ||
                                        submitting
                                    }
                                >

                                    <i className="bi bi-x-octagon" />

                                    Cancel Entire Order

                                </button>

                            </>

                        )}

                    </div>

                </div>

            </div>

        </div>
    );
};


export default CancelOrderModal;