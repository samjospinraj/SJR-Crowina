/* =====================================================
   ORDER UTILS
   SJR CROWNIA
===================================================== */


/* =====================================================
   STORAGE KEY
===================================================== */

const ORDER_KEY =
    "sjr_crownia_orders";


/* =====================================================
   ORDER STATUS
===================================================== */

export const ORDER_STATUS = {

    PENDING:
        "pending",

    CONFIRMED:
        "confirmed",

    PROCESSING:
        "processing",

    SHIPPED:
        "shipped",

    OUT_FOR_DELIVERY:
        "out_for_delivery",

    DELIVERED:
        "delivered",

    CANCELLED:
        "cancelled",

    FAILED:
        "failed",

};


/* =====================================================
   PAYMENT STATUS
===================================================== */

export const PAYMENT_STATUS = {

    PENDING:
        "pending",

    PAID:
        "paid",

    FAILED:
        "failed",

    REFUNDED:
        "refunded",

    COD:
        "cod",

};


/* =====================================================
   CUSTOMER TYPE
===================================================== */

export const CUSTOMER_TYPE = {

    USER:
        "user",

    GUEST:
        "guest",

};


/* =====================================================
   SAFE JSON PARSE
===================================================== */

const parseStorage = (
    key,
    fallback = []
) => {

    try {

        const saved =
            localStorage.getItem(key);


        if (
            !saved ||
            saved === "undefined" ||
            saved === "null"
        ) {

            return fallback;

        }


        const parsed =
            JSON.parse(saved);


        return parsed;

    } catch (error) {

        console.error(
            `Unable to read storage key: ${key}`,
            error
        );

        return fallback;

    }

};


/* =====================================================
   SAVE ALL ORDERS
===================================================== */

const saveOrders = (
    orders
) => {

    try {

        localStorage.setItem(
            ORDER_KEY,
            JSON.stringify(orders)
        );


        return true;

    } catch (error) {

        console.error(
            "Unable to save orders:",
            error
        );

        return false;

    }

};


/* =====================================================
   GENERATE ORDER NUMBER
===================================================== */

export const generateOrderNumber = () => {

    const timestamp =
        Date.now();


    const random =
        Math.floor(
            1000 +
            Math.random() * 9000
        );


    return (
        `SJR-${timestamp}-${random}`
    );

};


/* =====================================================
   GENERATE ORDER ID
===================================================== */

export const generateOrderId = () => {

    return (
        `ORDER-${Date.now()}-${Math.floor(
            1000 +
            Math.random() * 9000
        )}`
    );

};


/* =====================================================
   GET ALL ORDERS
===================================================== */

export const getOrders = () => {

    const orders =
        parseStorage(
            ORDER_KEY,
            []
        );


    return Array.isArray(orders)
        ? orders
        : [];

};


/* =====================================================
   GET ORDER BY ID
===================================================== */

export const getOrderById = (
    orderId
) => {

    if (!orderId) {

        return null;

    }


    const orders =
        getOrders();


    return (

        orders.find(
            (order) =>
                String(
                    order?.orderId
                ) ===
                String(orderId)
        ) || null

    );

};


/* =====================================================
   GET ORDER BY ORDER NUMBER
===================================================== */

export const getOrderByNumber = (
    orderNumber
) => {

    if (!orderNumber) {

        return null;

    }


    const orders =
        getOrders();


    return (

        orders.find(
            (order) =>
                String(
                    order?.orderNumber
                ) ===
                String(orderNumber)
        ) || null

    );

};


/* =====================================================
   CREATE ORDER
===================================================== */

/*
 * IMPORTANT CUSTOMER RULE
 *
 * Logged-in:
 *
 * {
 *    customerType: "user",
 *    userId: "USER-123",
 *    guestProfileId: null
 * }
 *
 *
 * Guest:
 *
 * {
 *    customerType: "guest",
 *    userId: null,
 *    guestProfileId: "GUEST-123"
 * }
 *
 *
 * NEVER put guestProfileId into userId.
 *
 * NEVER overwrite a logged-in user's information
 * with guest information.
 */

export const createOrder = (
    orderData
) => {

    if (
        !orderData ||
        typeof orderData !== "object"
    ) {

        return null;

    }


    /*
     * Determine customer type.
     */

    const customerType =
        orderData?.customerType ||
        (
            orderData?.userId
                ? CUSTOMER_TYPE.USER
                : CUSTOMER_TYPE.GUEST
        );


    /*
     * Validate logged-in order.
     */

    if (
        customerType ===
        CUSTOMER_TYPE.USER
    ) {

        if (!orderData?.userId) {

            console.error(
                "User order requires userId."
            );

            return null;

        }

    }


    /*
     * Validate guest order.
     */

    if (
        customerType ===
        CUSTOMER_TYPE.GUEST
    ) {

        if (
            !orderData?.guestProfileId
        ) {

            console.error(
                "Guest order requires guestProfileId."
            );

            return null;

        }

    }


    /*
     * Create IDs.
     */

    const orderId =
        orderData?.orderId ||
        generateOrderId();


    const orderNumber =
        orderData?.orderNumber ||
        generateOrderNumber();


    const now =
        new Date().toISOString();


    /* =================================================
       CUSTOMER OWNERSHIP
    ================================================= */

    let customer;


    if (
        customerType ===
        CUSTOMER_TYPE.USER
    ) {

        customer = {

            customerType:
                CUSTOMER_TYPE.USER,

            userId:
                orderData.userId,

            guestProfileId:
                null,

        };

    } else {

        customer = {

            customerType:
                CUSTOMER_TYPE.GUEST,

            userId:
                null,

            guestProfileId:
                orderData.guestProfileId,

        };

    }


    /* =================================================
       CREATE ORDER
    ================================================= */

    const order = {

        /*
         * IDs
         */

        orderId,

        orderNumber,


        /*
         * Customer ownership
         */

        customerType:
            customer.customerType,

        userId:
            customer.userId,

        guestProfileId:
            customer.guestProfileId,


        /*
         * Customer information
         *
         * Snapshot only.
         *
         * This allows an old order to retain
         * the information used at checkout.
         */

        customerInfo:
            orderData?.customerInfo ||
            null,


        /*
         * Products
         */

        items:
            Array.isArray(
                orderData?.items
            )
                ? orderData.items
                : [],


        /*
         * Amounts
         */

        subtotal:
            Number(
                orderData?.subtotal || 0
            ),

        discount:
            Number(
                orderData?.discount || 0
            ),

        shipping:
            Number(
                orderData?.shipping || 0
            ),

        tax:
            Number(
                orderData?.tax || 0
            ),

        total:
            Number(
                orderData?.total || 0
            ),


        /*
         * Delivery
         */

        deliveryAddress:
            orderData?.deliveryAddress ||
            null,

        deliveryMethod:
            orderData?.deliveryMethod ||
            null,


        /*
         * Payment
         */

        paymentMethod:
            orderData?.paymentMethod ||
            null,

        paymentStatus:
            orderData?.paymentStatus ||
            PAYMENT_STATUS.PENDING,


        /*
         * Order status
         */

        status:
            orderData?.status ||
            ORDER_STATUS.PENDING,


        /*
         * Notes
         */

        notes:
            orderData?.notes ||
            "",


        /*
         * Dates
         */

        createdAt:
            now,

        updatedAt:
            now,

    };


    /*
     * Save newest order first.
     */

    const orders =
        getOrders();


    orders.unshift(
        order
    );


    const saved =
        saveOrders(
            orders
        );


    if (!saved) {

        return null;

    }


    return order;

};


/* =====================================================
   UPDATE ORDER
===================================================== */

export const updateOrder = (
    orderId,
    updates
) => {

    if (
        !orderId ||
        !updates
    ) {

        return null;

    }


    const orders =
        getOrders();


    let updatedOrder =
        null;


    const updatedOrders =
        orders.map(
            (order) => {

                if (
                    String(
                        order?.orderId
                    ) !==
                    String(orderId)
                ) {

                    return order;

                }


                updatedOrder = {

                    ...order,

                    ...updates,

                    /*
                     * Never allow ownership
                     * to accidentally change.
                     */

                    orderId:
                        order.orderId,

                    orderNumber:
                        order.orderNumber,

                    customerType:
                        order.customerType,

                    userId:
                        order.userId,

                    guestProfileId:
                        order.guestProfileId,


                    updatedAt:
                        new Date().toISOString(),

                };


                return updatedOrder;

            }
        );


    saveOrders(
        updatedOrders
    );


    return updatedOrder;

};


/* =====================================================
   UPDATE ORDER STATUS
===================================================== */

export const updateOrderStatus = (
    orderNumber,
    status
) => {

    if (
        !orderNumber ||
        !status
    ) {

        return null;

    }


    const orders =
        getOrders();


    let updatedOrder =
        null;


    const updatedOrders =
        orders.map(
            (order) => {

                if (
                    String(
                        order?.orderNumber
                    ) !==
                    String(orderNumber)
                ) {

                    return order;

                }


                updatedOrder = {

                    ...order,

                    status,

                    updatedAt:
                        new Date().toISOString(),

                };


                return updatedOrder;

            }
        );


    saveOrders(
        updatedOrders
    );


    return updatedOrder;

};


/* =====================================================
   GET USER ORDERS
===================================================== */

export const getUserOrders = (
    userId
) => {

    if (!userId) {

        return [];

    }


    return getOrders().filter(
        (order) => (

            order?.customerType ===
            CUSTOMER_TYPE.USER

            &&

            String(
                order?.userId
            ) ===
            String(userId)

        )
    );

};


/* =====================================================
   GET GUEST ORDERS
===================================================== */

export const getGuestOrders = (
    guestProfileId
) => {

    if (!guestProfileId) {

        return [];

    }


    return getOrders().filter(
        (order) => (

            order?.customerType ===
            CUSTOMER_TYPE.GUEST

            &&

            String(
                order?.guestProfileId
            ) ===
            String(guestProfileId)

        )
    );

};


/* =====================================================
   GET CUSTOMER ORDERS
===================================================== */

/*
 * Automatically decides:
 *
 *      userId
 *          OR
 *      guestProfileId
 */

export const getCustomerOrders = ({
    userId = null,
    guestProfileId = null,
} = {}) => {

    if (userId) {

        return getUserOrders(
            userId
        );

    }


    if (guestProfileId) {

        return getGuestOrders(
            guestProfileId
        );

    }


    return [];

};


/* =====================================================
   CANCEL ORDER
===================================================== */

export const cancelOrder = (
    orderNumber
) => {

    if (!orderNumber) {

        return null;

    }


    const order =
        getOrderByNumber(
            orderNumber
        );


    if (!order) {

        return null;

    }


    /*
     * Don't cancel already delivered
     * or cancelled orders.
     */

    if (
        order.status ===
        ORDER_STATUS.DELIVERED
    ) {

        return null;

    }


    if (
        order.status ===
        ORDER_STATUS.CANCELLED
    ) {

        return order;

    }


    return updateOrderStatus(
        orderNumber,
        ORDER_STATUS.CANCELLED
    );

};


/* =====================================================
   DELETE ORDER
===================================================== */

export const deleteOrder = (
    orderId
) => {

    if (!orderId) {

        return false;

    }


    const orders =
        getOrders();


    const updatedOrders =
        orders.filter(
            (order) =>
                String(
                    order?.orderId
                ) !==
                String(orderId)
        );


    return saveOrders(
        updatedOrders
    );

};


/* =====================================================
   GET ORDERS BY STATUS
===================================================== */

export const getOrdersByStatus = (
    status
) => {

    if (!status) {

        return [];

    }


    return getOrders().filter(
        (order) =>
            order?.status === status
    );

};


/* =====================================================
   GET USER ORDER COUNT
===================================================== */

export const getUserOrderCount = (
    userId
) => {

    return getUserOrders(
        userId
    ).length;

};


/* =====================================================
   GET GUEST ORDER COUNT
===================================================== */

export const getGuestOrderCount = (
    guestProfileId
) => {

    return getGuestOrders(
        guestProfileId
    ).length;

};


/* =====================================================
   CLEAR ALL ORDERS
   DEVELOPMENT / TESTING ONLY
===================================================== */

export const clearOrders = () => {

    try {

        localStorage.removeItem(
            ORDER_KEY
        );


        return true;

    } catch (error) {

        console.error(
            "Unable to clear orders:",
            error
        );


        return false;

    }

};