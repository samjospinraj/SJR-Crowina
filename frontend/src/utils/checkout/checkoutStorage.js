/* =====================================================
   CHECKOUT STORAGE
   SJR CROWNIA
===================================================== */

/* =====================================================
   STORAGE KEYS
===================================================== */

const CHECKOUT_KEY =
    "sjr_crownia_checkout_data";

const ORDER_KEY =
    "sjr_crownia_orders";

const GUEST_CHECKOUT_KEY =
    "sjr_crownia_guest_checkout";

const GUEST_CUSTOMER_KEY =
    "sjr_crownia_guest_customer";

const GUEST_CHECKOUT_COMPLETED_KEY =
    "sjr_crownia_guest_checkout_completed";

const ADDRESS_KEY =
    "sjr_crownia_checkout_addresses";

/* =====================================================
   SAFE STORAGE
===================================================== */

const setStorage = (key, value) => {
    try {
        localStorage.setItem(key, value);
        return true;
    } catch (error) {
        console.error(
            `Unable to save localStorage key: ${key}`,
            error
        );

        return false;
    }
};

const getStorage = (key) => {
    try {
        return localStorage.getItem(key);
    } catch (error) {
        console.error(
            `Unable to read localStorage key: ${key}`,
            error
        );

        return null;
    }
};

const removeStorage = (key) => {
    try {
        localStorage.removeItem(key);
        return true;
    } catch (error) {
        console.error(
            `Unable to remove localStorage key: ${key}`,
            error
        );

        return false;
    }
};

/* =====================================================
   SAFE JSON
===================================================== */

const parseStorage = (
    key,
    fallback = null
) => {
    try {
        const value =
            getStorage(key);

        if (
            value === null ||
            value === undefined ||
            value === "" ||
            value === "undefined" ||
            value === "null"
        ) {
            return fallback;
        }

        return JSON.parse(value);

    } catch (error) {

        console.error(
            `Failed to parse localStorage key: ${key}`,
            error
        );

        return fallback;
    }
};

/* =====================================================
   GENERATE GUEST PROFILE ID
===================================================== */

const generateGuestProfileId = () => {

    const timestamp =
        Date.now();

    const random =
        Math.random()
            .toString(36)
            .substring(2, 8)
            .toUpperCase();

    return `GUEST-${timestamp}-${random}`;
};

/* =====================================================
   CHECKOUT DATA
===================================================== */

export const saveCheckoutData = (
    data
) => {

    if (
        !data ||
        typeof data !== "object"
    ) {
        return null;
    }

    const checkoutData = {
        ...data,
        updatedAt:
            new Date().toISOString(),
    };

    const saved = setStorage(
        CHECKOUT_KEY,
        JSON.stringify(checkoutData)
    );

    return saved
        ? checkoutData
        : null;
};

export const updateCheckoutData = (
    updates = {}
) => {

    const existing =
        getCheckoutData() || {};

    return saveCheckoutData({
        ...existing,
        ...updates,
    });
};

export const getCheckoutData = () => {

    const data =
        parseStorage(
            CHECKOUT_KEY,
            null
        );

    return data &&
        typeof data === "object"
        ? data
        : null;
};

export const clearCheckoutData = () => {
    return removeStorage(
        CHECKOUT_KEY
    );
};

/* =====================================================
   GUEST PROFILE
===================================================== */

export const getGuestCheckoutData = () => {

    const guest =
        parseStorage(
            GUEST_CHECKOUT_KEY,
            null
        );

    if (
        !guest ||
        typeof guest !== "object"
    ) {
        return null;
    }

    if (
        guest.type !== "guest" ||
        guest.verified !== true ||
        !guest.guestProfileId
    ) {
        return null;
    }

    return guest;
};

export const getGuestProfile = () => {
    return getGuestCheckoutData();
};

export const hasGuestProfile = () => {
    return Boolean(
        getGuestCheckoutData()
    );
};

export const getGuestProfileId = () => {

    const profile =
        getGuestCheckoutData();

    return (
        profile?.guestProfileId ||
        null
    );
};

/* =====================================================
   SAVE GUEST PROFILE
===================================================== */

export const saveGuestCheckoutData = (
    guestData
) => {

    if (
        !guestData ||
        typeof guestData !== "object"
    ) {
        return null;
    }

    if (
        guestData.verified !== true
    ) {
        console.warn(
            "Guest profile must be OTP verified."
        );

        return null;
    }

    const existing =
        getGuestCheckoutData();

    const now =
        new Date().toISOString();

    const profile = {

        type: "guest",

        guestProfileId:
            existing?.guestProfileId ||
            guestData.guestProfileId ||
            generateGuestProfileId(),

        name: String(
            guestData.name ||
            existing?.name ||
            ""
        ).trim(),

        email: String(
            guestData.email ||
            existing?.email ||
            ""
        )
            .trim()
            .toLowerCase(),

        phone: String(
            guestData.phone ||
            existing?.phone ||
            ""
        ).trim(),

        whatsapp: String(
            guestData.whatsapp ||
            existing?.whatsapp ||
            ""
        ).trim(),

        telegramId: String(
            guestData.telegramId ||
            existing?.telegramId ||
            ""
        ).trim(),

        verified: true,

        verificationMethod:
            guestData.verificationMethod ||
            existing?.verificationMethod ||
            "",

        verifiedIdentifier:
            guestData.verifiedIdentifier ||
            existing?.verifiedIdentifier ||
            "",

        verifiedAt:
            guestData.verifiedAt ||
            existing?.verifiedAt ||
            now,

        createdAt:
            existing?.createdAt ||
            now,

        updatedAt: now,
    };

    const saved =
        setStorage(
            GUEST_CHECKOUT_KEY,
            JSON.stringify(profile)
        );

    if (!saved) {
        return null;
    }

    /* Legacy */

    setStorage(
        GUEST_CUSTOMER_KEY,
        JSON.stringify({
            name: profile.name,
            email: profile.email,
            phone: profile.phone,
            whatsapp: profile.whatsapp,
            telegramId:
                profile.telegramId,
        })
    );

    setStorage(
        GUEST_CHECKOUT_COMPLETED_KEY,
        "true"
    );

    return profile;
};

/* =====================================================
   GUEST CUSTOMER
===================================================== */

export const saveGuestCustomer = (
    customer
) => {

    if (!customer) {
        return null;
    }

    const data = {

        name:
            customer.name || "",

        email:
            String(
                customer.email || ""
            )
                .trim()
                .toLowerCase(),

        phone:
            customer.phone || "",

        whatsapp:
            customer.whatsapp || "",

        telegramId:
            customer.telegramId || "",
    };

    setStorage(
        GUEST_CUSTOMER_KEY,
        JSON.stringify(data)
    );

    return data;
};

export const getGuestCustomer = () => {

    const profile =
        getGuestCheckoutData();

    if (profile) {

        return {

            name:
                profile.name,

            email:
                profile.email,

            phone:
                profile.phone,

            whatsapp:
                profile.whatsapp,

            telegramId:
                profile.telegramId,

            verificationMethod:
                profile.verificationMethod,

            verifiedIdentifier:
                profile.verifiedIdentifier,

            verified: true,
        };
    }

    return parseStorage(
        GUEST_CUSTOMER_KEY,
        null
    );
};

export const hasGuestCustomer = () => {
    return Boolean(
        getGuestCustomer()
    );
};

export const hasGuestCheckoutCompleted = () => {

    if (hasGuestProfile()) {
        return true;
    }

    return (
        getStorage(
            GUEST_CHECKOUT_COMPLETED_KEY
        ) === "true"
    );
};

export const clearGuestCheckoutData = () => {

    removeStorage(
        GUEST_CHECKOUT_KEY
    );

    removeStorage(
        GUEST_CUSTOMER_KEY
    );

    removeStorage(
        GUEST_CHECKOUT_COMPLETED_KEY
    );
};

export const clearGuestCustomer = () => {
    clearGuestCheckoutData();
};

export const clearGuestProfile = () => {
    clearGuestCheckoutData();
};

/* =====================================================
   ADDRESS

   IMPORTANT - OWNERSHIP SCOPING

   Addresses are stored in a single localStorage key, but
   each address record carries an `ownerId` - either
   `user:<customerId>` for a logged-in customer, or
   `guest:<guestProfileId>` for a verified guest.

   getSavedAddresses() now REQUIRES an ownerId and only
   returns that owner's own addresses. Without this, every
   visitor to checkout on the same browser would see
   whatever addresses ANY previous user (or guest) had
   saved there - a privacy bug, and the reason a brand new
   guest could see someone else's saved addresses instead
   of their own (empty) list.
===================================================== */

const getAllSavedAddressesRaw = () => {

    const addresses =
        parseStorage(
            ADDRESS_KEY,
            []
        );

    return Array.isArray(addresses)
        ? addresses
        : [];
};

export const getSavedAddresses = (
    ownerId = null
) => {

    if (!ownerId) {
        return [];
    }

    return getAllSavedAddressesRaw()
        .filter(
            (item) =>
                String(
                    item?.ownerId || ""
                ) ===
                String(ownerId)
        );
};

export const saveAddress = (
    address,
    ownerId = null
) => {

    if (
        !address ||
        typeof address !== "object"
    ) {
        return [];
    }

    if (!ownerId) {
        console.warn(
            "saveAddress: ownerId is required " +
            "to save an address."
        );

        return [];
    }

    const addresses =
        getAllSavedAddressesRaw();

    const addressId =
        address.id ||
        `ADDR-${Date.now()}`;

    const newAddress = {

        ...address,

        id: addressId,

        ownerId: String(ownerId),

        updatedAt:
            new Date().toISOString(),
    };

    const index =
        addresses.findIndex(
            (item) =>
                String(item.id) ===
                String(addressId) &&
                String(
                    item.ownerId || ""
                ) ===
                String(ownerId)
        );

    if (index >= 0) {

        addresses[index] =
            newAddress;

    } else {

        addresses.push(
            newAddress
        );
    }

    setStorage(
        ADDRESS_KEY,
        JSON.stringify(addresses)
    );

    return getSavedAddresses(
        ownerId
    );
};

export const getAddressById = (
    addressId,
    ownerId = null
) => {

    if (!addressId) {
        return null;
    }

    return (
        getSavedAddresses(ownerId)
            .find(
                (item) =>
                    String(item.id) ===
                    String(addressId)
            ) || null
    );
};

export const updateAddress = (
    addressId,
    updates = {},
    ownerId = null
) => {

    if (
        !addressId ||
        !ownerId
    ) {
        return [];
    }

    const addresses =
        getAllSavedAddressesRaw();

    const updated =
        addresses.map(
            (item) => {

                if (
                    String(item.id) !==
                    String(addressId) ||
                    String(
                        item.ownerId || ""
                    ) !==
                    String(ownerId)
                ) {
                    return item;
                }

                return {

                    ...item,

                    ...updates,

                    id: addressId,

                    ownerId:
                        String(ownerId),

                    updatedAt:
                        new Date()
                            .toISOString(),
                };
            }
        );

    setStorage(
        ADDRESS_KEY,
        JSON.stringify(updated)
    );

    return getSavedAddresses(
        ownerId
    );
};

export const deleteAddress = (
    addressId,
    ownerId = null
) => {

    if (
        !addressId ||
        !ownerId
    ) {
        return [];
    }

    const updated =
        getAllSavedAddressesRaw()
            .filter(
                (item) =>
                    !(
                        String(item.id) ===
                        String(addressId) &&
                        String(
                            item.ownerId || ""
                        ) ===
                        String(ownerId)
                    )
            );

    setStorage(
        ADDRESS_KEY,
        JSON.stringify(updated)
    );

    return getSavedAddresses(
        ownerId
    );
};

export const clearSavedAddresses = () => {
    removeStorage(
        ADDRESS_KEY
    );
};

/* =====================================================
   ORDERS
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
   SAVE ORDER
===================================================== */

export const saveOrder = (
    order
) => {

    if (
        !order ||
        typeof order !== "object"
    ) {
        return null;
    }

    const orders =
        getOrders();

    const now =
        new Date().toISOString();

    const newOrder = {

        ...order,

        id:
            order.id ||
            order.orderId ||
            `ORD-${Date.now()}`,

        orderId:
            order.orderId ||
            order.id ||
            `ORD-${Date.now()}`,

        createdAt:
            order.createdAt ||
            now,

        updatedAt: now,
    };

    orders.unshift(
        newOrder
    );

    const saved =
        setStorage(
            ORDER_KEY,
            JSON.stringify(orders)
        );

    return saved
        ? newOrder
        : null;
};

/* =====================================================
   GET ORDER
===================================================== */

export const getOrderById = (
    orderId
) => {

    if (!orderId) {
        return null;
    }

    return (
        getOrders().find(
            (order) =>
                String(
                    order.id
                ) ===
                String(orderId) ||

                String(
                    order.orderId
                ) ===
                String(orderId)
        ) || null
    );
};

/* =====================================================
   ORDERS BY EMAIL
===================================================== */

export const getOrdersByEmail = (
    email
) => {

    if (!email) {
        return [];
    }

    const userEmail =
        String(email)
            .trim()
            .toLowerCase();

    return getOrders()
        .filter(
            (order) =>
                String(
                    order.customer
                        ?.email || ""
                )
                    .trim()
                    .toLowerCase() ===
                userEmail
        );
};

/* =====================================================
   UPDATE ORDER STATUS
===================================================== */

export const updateOrderStatus = (
    orderId,
    status
) => {

    const orders =
        getOrders();

    const updated =
        orders.map(
            (order) => {

                if (
                    String(order.id) !==
                        String(orderId) &&
                    String(order.orderId) !==
                        String(orderId)
                ) {
                    return order;
                }

                return {

                    ...order,

                    status,

                    updatedAt:
                        new Date()
                            .toISOString(),
                };
            }
        );

    setStorage(
        ORDER_KEY,
        JSON.stringify(updated)
    );

    return (
        updated.find(
            (item) =>
                String(item.id) ===
                    String(orderId) ||
                String(item.orderId) ===
                    String(orderId)
        ) || null
    );
};

/* =====================================================
   CLEAR ORDERS
===================================================== */

export const clearOrders = () => {
    removeStorage(
        ORDER_KEY
    );
};

/* =====================================================
   CLEAR EVERYTHING
===================================================== */

export const clearCheckoutStorage = () => {

    clearCheckoutData();

    clearGuestCheckoutData();

    clearSavedAddresses();

    clearOrders();
};

/* =====================================================
   DEBUG SUMMARY
===================================================== */

export const getCheckoutStorageSummary =
    (ownerId = null) => {

        return {

            checkout:
                getCheckoutData(),

            guestProfile:
                getGuestProfile(),

            guestCustomer:
                getGuestCustomer(),

            addresses: ownerId
                ? getSavedAddresses(
                    ownerId
                )
                : getAllSavedAddressesRaw(),

            orders:
                getOrders(),
        };
    };

/* =====================================================
   DEFAULT EXPORT
===================================================== */

export default {

    /* Checkout */

    saveCheckoutData,
    updateCheckoutData,
    getCheckoutData,
    clearCheckoutData,

    /* Guest */

    getGuestCheckoutData,
    getGuestProfile,
    hasGuestProfile,
    getGuestProfileId,
    saveGuestCheckoutData,
    saveGuestCustomer,
    getGuestCustomer,
    hasGuestCustomer,
    hasGuestCheckoutCompleted,
    clearGuestCheckoutData,
    clearGuestCustomer,
    clearGuestProfile,

    /* Address */

    saveAddress,
    getSavedAddresses,
    getAddressById,
    updateAddress,
    deleteAddress,
    clearSavedAddresses,

    /* Orders */

    saveOrder,
    getOrders,
    getOrderById,
    getOrdersByEmail,
    updateOrderStatus,
    clearOrders,

    /* Utilities */

    clearCheckoutStorage,
    getCheckoutStorageSummary,
};