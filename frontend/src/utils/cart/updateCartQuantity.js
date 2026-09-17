import {
    getCartItems,
    saveCart,
} from "./cartUtils";

/* ============================================================
   UPDATE CART QUANTITY
============================================================ */

export const updateCartQuantity = (
    productId,
    variant = "Standard",
    quantity
) => {
    const cart = getCartItems();

    const itemIndex = cart.findIndex(
        (item) =>
            item.id === productId &&
            (item.variant || "Standard") === variant
    );

    if (itemIndex === -1) {
        return false;
    }

    const stock =
        Number(cart[itemIndex].stack) || 999;

    let newQuantity =
        Number(quantity) || 1;

    newQuantity = Math.max(
        1,
        Math.min(
            newQuantity,
            stock
        )
    );

    cart[itemIndex].quantity =
        newQuantity;

    return saveCart(cart);
};