import React, {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useState,
} from "react";


/* ============================================================
   CONTEXT
============================================================ */

const OrderContext = createContext(null);


/* ============================================================
   STORAGE
============================================================ */

export const ORDERS_STORAGE_KEY =
    "sjr_crownia_orders";

export const GUEST_PROFILE_STORAGE_KEY =
    "sjr_crownia_guest_profile";


/* ============================================================
   ORDER STATUS
============================================================ */

export const ORDER_STATUS = {
    PLACED: "Placed",
    CONFIRMED: "Confirmed",
    PROCESSING: "Processing",
    PACKED: "Packed",
    SHIPPED: "Shipped",
    OUT_FOR_DELIVERY: "Out for Delivery",
    DELIVERED: "Delivered",
    CANCELLED: "Cancelled",
};


/* ============================================================
   PAYMENT STATUS
============================================================ */

export const PAYMENT_STATUS = {
    PENDING: "Pending",
    PAID: "Paid",
    FAILED: "Failed",
    REFUNDED: "Refunded",
};


/* ============================================================
   ID
============================================================ */

const createId = (prefix = "id") => {

    return (
        `${prefix}_${Date.now()}_` +
        Math.random()
            .toString(36)
            .slice(2, 10)
    );
};


/* ============================================================
   ORDER NUMBER
============================================================ */

const createOrderNumber = () => {

    const timestamp =
        Date.now()
            .toString()
            .slice(-8);

    const random =
        Math.random()
            .toString(36)
            .slice(2, 6)
            .toUpperCase();

    return `SJR-${timestamp}-${random}`;
};


/* ============================================================
   NUMBER
============================================================ */

const safeNumber = (
    value,
    fallback = 0
) => {

    const number = Number(value);

    return Number.isFinite(number)
        ? number
        : fallback;
};


/* ============================================================
   PERSIST ORDERS (SYNCHRONOUS)

   IMPORTANT

   Writing to localStorage only inside a useEffect means the
   write happens AFTER the render commits. If calling code
   creates/updates an order and then immediately navigates
   away (client-side navigate() or a hard redirect), the
   navigation can race ahead of that effect, so the new data
   never reaches localStorage before the page changes/unmounts.

   Any page that re-mounts OrderProvider afterwards (including
   a manual browser reload) would then read a stale snapshot
   from localStorage - which looks exactly like "data missing
   until you reload".

   To avoid that race, every mutation below persists to
   localStorage synchronously, in addition to updating React
   state. The useEffect is kept as a harmless safety net.
============================================================ */

const persistOrders = (nextOrders) => {

    try {

        localStorage.setItem(
            ORDERS_STORAGE_KEY,
            JSON.stringify(nextOrders)
        );

    } catch (error) {

        console.error(
            "OrderContext persistOrders error:",
            error
        );
    }
};


/* ============================================================
   LOAD ORDERS
============================================================ */

const loadOrders = () => {

    try {

        const saved =
            localStorage.getItem(
                ORDERS_STORAGE_KEY
            );

        if (
            !saved ||
            saved === "undefined" ||
            saved === "null"
        ) {
            return [];
        }

        const parsed =
            JSON.parse(saved);

        if (!Array.isArray(parsed)) {
            return [];
        }

        return parsed;

    } catch (error) {

        console.error(
            "OrderContext loadOrders error:",
            error
        );

        return [];
    }
};


/* ============================================================
   LOAD GUEST PROFILE
============================================================ */

const loadGuestProfile = () => {

    try {

        const saved =
            localStorage.getItem(
                GUEST_PROFILE_STORAGE_KEY
            );

        if (
            !saved ||
            saved === "undefined" ||
            saved === "null"
        ) {
            return null;
        }

        const parsed =
            JSON.parse(saved);

        if (
            !parsed ||
            typeof parsed !== "object" ||
            Array.isArray(parsed)
        ) {
            return null;
        }

        return parsed;

    } catch (error) {

        console.error(
            "OrderContext loadGuestProfile error:",
            error
        );

        return null;
    }
};


/* ============================================================
   PROVIDER
============================================================ */

export const OrderProvider = ({
    children,
}) => {

    /* ========================================================
       IMPORTANT

       loadOrders() is synchronous.

       Therefore orders are already loaded during
       initial state creation.

       No need to start isOrdersLoaded as false.
    ======================================================== */

    const [
        orders,
        setOrders,
    ] = useState(() => loadOrders());


    const [
        guestProfile,
        setGuestProfile,
    ] = useState(() => loadGuestProfile());


    const [
        isOrdersLoaded,
    ] = useState(true);


    const [
        isGuestProfileLoaded,
    ] = useState(true);


    /* ========================================================
       SAVE ORDERS
    ======================================================== */

    useEffect(() => {

        try {

            localStorage.setItem(
                ORDERS_STORAGE_KEY,
                JSON.stringify(orders)
            );

        } catch (error) {

            console.error(
                "OrderContext save orders error:",
                error
            );

        }

    }, [
        orders,
    ]);


    /* ========================================================
       SAVE GUEST PROFILE
    ======================================================== */

    useEffect(() => {

        try {

            if (guestProfile) {

                localStorage.setItem(
                    GUEST_PROFILE_STORAGE_KEY,
                    JSON.stringify(
                        guestProfile
                    )
                );

            } else {

                localStorage.removeItem(
                    GUEST_PROFILE_STORAGE_KEY
                );
            }

        } catch (error) {

            console.error(
                "OrderContext save guest profile error:",
                error
            );

        }

    }, [
        guestProfile,
    ]);


    /* ========================================================
       CREATE GUEST PROFILE
    ======================================================== */

    const createGuestProfile =
        useCallback(
            (profileData = {}) => {

                const now =
                    new Date().toISOString();

                const newProfile = {

                    id:
                        createId(
                            "guest_profile"
                        ),

                    name:
                        String(
                            profileData.name || ""
                        ).trim(),

                    email:
                        String(
                            profileData.email || ""
                        ).trim(),

                    phone:
                        String(
                            profileData.phone || ""
                        ).trim(),

                    whatsapp:
                        String(
                            profileData.whatsapp || ""
                        ).trim(),

                    telegramId:
                        String(
                            profileData.telegramId || ""
                        ).trim(),

                    verificationMethod:
                        String(
                            profileData.verificationMethod || ""
                        ).trim(),

                    verified:
                        Boolean(
                            profileData.verified
                        ),

                    createdAt:
                        now,

                    updatedAt:
                        now,
                };

                setGuestProfile(
                    newProfile
                );

                return newProfile;
            },
            []
        );


    /* ========================================================
       GET GUEST PROFILE
    ======================================================== */

    const getGuestProfile =
        useCallback(
            () => guestProfile,
            [guestProfile]
        );


    /* ========================================================
       HAS GUEST PROFILE
    ======================================================== */

    const hasGuestProfile =
        useCallback(
            () =>
                Boolean(
                    guestProfile?.id
                ),
            [guestProfile]
        );


    /* ========================================================
       UPDATE GUEST PROFILE
    ======================================================== */

    const updateGuestProfile =
        useCallback(
            (profileData = {}) => {

                if (!guestProfile) {
                    return null;
                }

                const updatedProfile = {

                    ...guestProfile,

                    ...profileData,

                    id:
                        guestProfile.id,

                    updatedAt:
                        new Date().toISOString(),
                };

                setGuestProfile(
                    updatedProfile
                );

                return updatedProfile;
            },
            [guestProfile]
        );


    /* ========================================================
       CLEAR GUEST PROFILE
    ======================================================== */

    const clearGuestProfile =
        useCallback(() => {

            setGuestProfile(null);

        }, []);


    /* ========================================================
       CREATE ORDER
    ======================================================== */

    const createOrder =
        useCallback(
            (orderData = {}) => {

                const userId =
                    orderData.userId || null;

                const isLoggedInUser =
                    Boolean(userId);

                const userType =
                    isLoggedInUser
                        ? "user"
                        : "guest";


                const guestProfileId =
                    !isLoggedInUser
                        ? (
                            orderData.guestProfileId ||
                            guestProfile?.id ||
                            null
                        )
                        : null;


                const customerData =
                    orderData.customer || {};


                const customer = {

                    name:
                        customerData.name ||
                        "",

                    email:
                        customerData.email ||
                        "",

                    phone:
                        customerData.phone ||
                        "",

                    whatsapp:
                        customerData.whatsapp ||
                        "",

                    telegramId:
                        customerData.telegramId ||
                        "",
                };


                const deliveryOption =
                    orderData.deliveryOption ||
                    orderData.deliveryMethod ||
                    null;


                const paymentMethod =
                    orderData.paymentMethod ||
                    null;


                const items =
                    Array.isArray(
                        orderData.items
                    )
                        ? orderData.items
                        : [];


                const subtotal =
                    safeNumber(
                        orderData.subtotal ??
                        orderData.pricing?.subtotal
                    );


                const deliveryFee =
                    safeNumber(
                        orderData.deliveryFee ??
                        orderData.deliveryCharge ??
                        orderData.pricing?.deliveryCharge
                    );


                const discount =
                    safeNumber(
                        orderData.discount ??
                        orderData.pricing?.discount
                    );


                const couponDiscount =
                    safeNumber(
                        orderData.couponDiscount ??
                        orderData.pricing?.couponDiscount
                    );


                const calculatedTotal =
                    Math.max(
                        0,
                        subtotal +
                        deliveryFee -
                        discount -
                        couponDiscount
                    );


                const total =
                    safeNumber(
                        orderData.total ??
                        orderData.pricing?.total,
                        calculatedTotal
                    );


                const now =
                    new Date().toISOString();


                const newOrder = {

                    id:
                        createId("order"),

                    orderNumber:
                        createOrderNumber(),

                    createdAt:
                        now,

                    updatedAt:
                        now,

                    status:
                        orderData.status ||
                        ORDER_STATUS.PLACED,

                    paymentStatus:
                        orderData.paymentStatus ||
                        PAYMENT_STATUS.PENDING,

                    userType,

                    userId:
                        isLoggedInUser
                            ? userId
                            : null,

                    guestProfileId,

                    customer,

                    deliveryAddress:
                        orderData.deliveryAddress ||
                        null,

                    deliveryOption,

                    deliveryMethod:
                        deliveryOption,

                    paymentMethod,

                    paymentId:
                        orderData.paymentId ||
                        null,

                    items,

                    subtotal,

                    deliveryFee,

                    deliveryCharge:
                        deliveryFee,

                    discount,

                    couponDiscount,

                    total,

                    pricing: {

                        subtotal,

                        deliveryCharge:
                            deliveryFee,

                        discount,

                        couponDiscount,

                        total,
                    },

                    checkoutType:
                        orderData.checkoutType ||
                        "cart",
                };


                setOrders(
                    previous => {

                        const next = [
                            newOrder,
                            ...previous,
                        ];

                        persistOrders(next);

                        return next;
                    }
                );


                return newOrder;
            },
            [guestProfile]
        );


    /* ========================================================
       GET ORDER BY ID
    ======================================================== */

    const getOrderById =
        useCallback(
            (orderId) => {

                if (!orderId) {
                    return null;
                }

                const target =
                    String(orderId);

                return (
                    orders.find(
                        order => {

                            if (!order) {
                                return false;
                            }

                            return [
                                order.id,
                                order.orderId,
                                order.orderNumber,
                                order._id,
                            ]
                                .filter(
                                    value =>
                                        value !==
                                        undefined &&
                                        value !== null
                                )
                                .some(
                                    value =>
                                        String(
                                            value
                                        ) === target
                                );
                        }
                    ) || null
                );
            },
            [orders]
        );


    /* ========================================================
       GET ORDER BY NUMBER
    ======================================================== */

    const getOrderByNumber =
        useCallback(
            (orderNumber) => {

                if (!orderNumber) {
                    return null;
                }

                const target =
                    String(
                        orderNumber
                    ).trim();

                return (
                    orders.find(
                        order =>
                            String(
                                order?.orderNumber
                            ) === target
                    ) || null
                );
            },
            [orders]
        );


    /* ========================================================
       USER ORDERS
    ======================================================== */

    const getUserOrders =
        useCallback(
            (userId) => {

                if (!userId) {
                    return [];
                }

                return orders.filter(
                    order =>
                        order?.userType ===
                            "user" &&
                        String(
                            order?.userId
                        ) ===
                        String(userId)
                );
            },
            [orders]
        );


    /* ========================================================
       GUEST ORDERS
    ======================================================== */

    const getGuestOrders =
        useCallback(
            (profileId) => {

                const currentProfileId =
                    profileId ||
                    guestProfile?.id;

                if (!currentProfileId) {
                    return [];
                }

                return orders.filter(
                    order =>
                        order?.userType ===
                            "guest" &&
                        String(
                            order?.guestProfileId
                        ) ===
                        String(
                            currentProfileId
                        )
                );
            },
            [
                orders,
                guestProfile,
            ]
        );


    /* ========================================================
       CURRENT ORDERS
    ======================================================== */

    const getCurrentOrders =
        useCallback(
            (user) => {

                if (user?.id) {

                    return getUserOrders(
                        user.id
                    );
                }

                return getGuestOrders();

            },
            [
                getUserOrders,
                getGuestOrders,
            ]
        );


    /* ========================================================
       ORDER COUNT
    ======================================================== */

    const getOrderCount =
        useCallback(
            user =>
                getCurrentOrders(
                    user
                ).length,
            [getCurrentOrders]
        );


    /* ========================================================
       LATEST ORDER
    ======================================================== */

    const getLatestOrder =
        useCallback(
            user => {

                const currentOrders =
                    getCurrentOrders(
                        user
                    );

                return (
                    currentOrders[0] ||
                    null
                );
            },
            [getCurrentOrders]
        );


    /* ========================================================
       ORDER OWNER
    ======================================================== */

    const isOrderOwner =
        useCallback(
            (order, user) => {

                if (!order) {
                    return false;
                }

                if (user?.id) {

                    return (
                        order.userType ===
                            "user" &&
                        String(
                            order.userId
                        ) ===
                        String(user.id)
                    );
                }

                if (guestProfile?.id) {

                    return (
                        order.userType ===
                            "guest" &&
                        String(
                            order.guestProfileId
                        ) ===
                        String(
                            guestProfile.id
                        )
                    );
                }

                return false;
            },
            [guestProfile]
        );


    /* ========================================================
       UPDATE ORDER STATUS
    ======================================================== */

    const updateOrderStatus =
        useCallback(
            (
                orderId,
                newStatus
            ) => {

                if (
                    !orderId ||
                    !newStatus
                ) {
                    return null;
                }

                let result = null;

                setOrders(
                    previous => {

                        const next = previous.map(
                            order => {

                                if (
                                    String(
                                        order.id
                                    ) !==
                                    String(
                                        orderId
                                    )
                                ) {
                                    return order;
                                }

                                result = {

                                    ...order,

                                    status:
                                        newStatus,

                                    updatedAt:
                                        new Date()
                                            .toISOString(),
                                };

                                return result;
                            }
                        );

                        persistOrders(next);

                        return next;
                    }
                );

                return result;
            },
            []
        );


    /* ========================================================
       UPDATE PAYMENT STATUS
    ======================================================== */

    const updatePaymentStatus =
        useCallback(
            (
                orderId,
                newPaymentStatus
            ) => {

                if (
                    !orderId ||
                    !newPaymentStatus
                ) {
                    return null;
                }

                let result = null;

                setOrders(
                    previous => {

                        const next = previous.map(
                            order => {

                                if (
                                    String(
                                        order.id
                                    ) !==
                                    String(
                                        orderId
                                    )
                                ) {
                                    return order;
                                }

                                result = {

                                    ...order,

                                    paymentStatus:
                                        newPaymentStatus,

                                    updatedAt:
                                        new Date()
                                            .toISOString(),
                                };

                                return result;
                            }
                        );

                        persistOrders(next);

                        return next;
                    }
                );

                return result;
            },
            []
        );


    /* ========================================================
       CANCEL ORDER
    ======================================================== */

    const cancelOrder =
        useCallback(
            orderId => {

                if (!orderId) {
                    return null;
                }

                const existing =
                    orders.find(
                        order =>
                            String(
                                order.id
                            ) ===
                            String(
                                orderId
                            )
                    );

                if (!existing) {
                    return null;
                }

                if (
                    existing.status ===
                    ORDER_STATUS.DELIVERED
                ) {
                    return null;
                }

                if (
                    existing.status ===
                    ORDER_STATUS.CANCELLED
                ) {
                    return existing;
                }

                const updated = {

                    ...existing,

                    status:
                        ORDER_STATUS.CANCELLED,

                    updatedAt:
                        new Date().toISOString(),
                };

                setOrders(
                    previous => {

                        const next = previous.map(
                            order =>
                                String(
                                    order.id
                                ) ===
                                String(
                                    orderId
                                )
                                    ? updated
                                    : order
                        );

                        persistOrders(next);

                        return next;
                    }
                );

                return updated;
            },
            [orders]
        );


    /* ========================================================
       DELETE ORDER
    ======================================================== */

    const deleteOrder =
        useCallback(
            orderId => {

                if (!orderId) {
                    return false;
                }

                const before =
                    orders.length;

                setOrders(
                    previous => {

                        const next = previous.filter(
                            order =>
                                String(
                                    order.id
                                ) !==
                                String(
                                    orderId
                                )
                        );

                        persistOrders(next);

                        return next;
                    }
                );

                return (
                    before !==
                    orders.length
                );
            },
            [orders]
        );


    /* ========================================================
       CLEAR ORDERS
    ======================================================== */

    const clearOrders =
        useCallback(() => {

            persistOrders([]);

            setOrders([]);

        }, []);


    /* ========================================================
       REFRESH ORDERS

       Re-reads localStorage directly and syncs it into React
       state. Used as a self-healing fallback by order-facing
       pages (Order Details / Order Success) so a page never
       gets stuck showing "not found" for data that actually
       exists in storage but hasn't reached this component's
       state yet.
    ======================================================== */

    const refreshOrders =
        useCallback(() => {

            const fresh = loadOrders();

            setOrders(fresh);

            return fresh;

        }, []);


    /* ========================================================
       CONTEXT VALUE
    ======================================================== */

    const value =
        useMemo(
            () => ({

                orders,

                isOrdersLoaded,

                guestProfile,

                isGuestProfileLoaded,

                createGuestProfile,
                getGuestProfile,
                hasGuestProfile,
                updateGuestProfile,
                clearGuestProfile,

                createOrder,

                getOrderById,
                getOrderByNumber,

                getUserOrders,
                getGuestOrders,

                getCurrentOrders,
                getOrderCount,

                getLatestOrder,

                isOrderOwner,

                updateOrderStatus,
                updatePaymentStatus,

                cancelOrder,
                deleteOrder,
                clearOrders,
                refreshOrders,

                ORDER_STATUS,
                PAYMENT_STATUS,

            }),
            [
                orders,
                isOrdersLoaded,

                guestProfile,
                isGuestProfileLoaded,

                createGuestProfile,
                getGuestProfile,
                hasGuestProfile,
                updateGuestProfile,
                clearGuestProfile,

                createOrder,

                getOrderById,
                getOrderByNumber,

                getUserOrders,
                getGuestOrders,

                getCurrentOrders,
                getOrderCount,

                getLatestOrder,

                isOrderOwner,

                updateOrderStatus,
                updatePaymentStatus,

                cancelOrder,
                deleteOrder,
                clearOrders,
                refreshOrders,
            ]
        );


    return (
        <OrderContext.Provider
            value={value}
        >
            {children}
        </OrderContext.Provider>
    );
};


/* ============================================================
   HOOK
============================================================ */

export const useOrder = () => {

    const context =
        useContext(
            OrderContext
        );

    if (!context) {

        throw new Error(
            "useOrder must be used inside OrderProvider."
        );
    }

    return context;
};


export const useOrders =
    useOrder;


export default OrderContext;