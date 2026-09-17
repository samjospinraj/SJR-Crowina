/* ============================================================
   SJR CROWNIA — CART UTILITIES
============================================================ */

const CART_KEY = "cart";

/* ============================================================
   GET CART
============================================================ */

export const getCartItems = () => {
    try {
        const cart = localStorage.getItem(CART_KEY);

        if (!cart) {
            return [];
        }

        const parsedCart = JSON.parse(cart);

        return Array.isArray(parsedCart)
            ? parsedCart
            : [];
    } catch (error) {
        console.error("getCartItems error:", error);
        return [];
    }
};

/* ============================================================
   SAVE CART
============================================================ */

export const saveCart = (cart) => {
    try {
        const safeCart = Array.isArray(cart)
            ? cart
            : [];

        localStorage.setItem(
            CART_KEY,
            JSON.stringify(safeCart)
        );

        return true;
    } catch (error) {
        console.error("saveCart error:", error);
        return false;
    }
};

/* ============================================================
   CART COUNT
============================================================ */

export const getCartCount = () => {
    const cart = getCartItems();

    return cart.reduce(
        (total, item) =>
            total + (Number(item.quantity) || 0),
        0
    );
};

/* ============================================================
   CART TOTAL
============================================================ */

export const getCartTotal = () => {
    const cart = getCartItems();

    return cart.reduce(
        (total, item) => {
            const price = Number(item.price) || 0;
            const quantity = Number(item.quantity) || 0;

            return total + price * quantity;
        },
        0
    );
};

/* ============================================================
   CHECK PRODUCT IN CART
============================================================ */

export const isProductInCart = (
    productId,
    variant = "Standard"
) => {
    const cart = getCartItems();

    return cart.some(
        (item) =>
            item.id === productId &&
            (item.variant || "Standard") === variant
    );
};

/* ============================================================
   CLEAR CART
============================================================ */

export const clearCart = () => {
    return saveCart([]);
};