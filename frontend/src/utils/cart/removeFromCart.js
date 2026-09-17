import {
    getCartItems,
    saveCart,
} from "./cartUtils";

/* ============================================================
   REMOVE FROM CART
============================================================ */

export const removeFromCart = (
    productId,
    variant = "Standard"
) => {
    const cart = getCartItems();

    const updatedCart = cart.filter(
        (item) =>
            !(
                item.id === productId &&
                (item.variant || "Standard") === variant
            )
    );

    return saveCart(updatedCart);
};