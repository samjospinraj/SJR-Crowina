import {
    getCartItems,
    saveCart,
} from "./cartUtils";

/* ============================================================
   ADD PRODUCT TO CART
============================================================ */

export const addToCart = (product) => {
    try {
        if (!product || !product.id) {
            return {
                success: false,
                message: "Invalid product.",
            };
        }

        const cart = getCartItems();

        /* ====================================================
           VARIANT
        ==================================================== */

        const variant =
            product.variant ||
            product.variants?.[0]?.name ||
            "Standard";

        /* ====================================================
           STOCK
        ==================================================== */

        const stock =
            product.stack !== undefined &&
            product.stack !== null
                ? Math.max(
                    Number(product.stack) || 0,
                    0
                )
                : 999;

        if (stock <= 0) {
            return {
                success: false,
                message: "Product is out of stock.",
            };
        }

        /* ====================================================
           CHECK EXISTING
        ==================================================== */

        const existingIndex = cart.findIndex(
            (item) =>
                item.id === product.id &&
                (item.variant || "Standard") === variant
        );

        /* ====================================================
           EXISTING PRODUCT
        ==================================================== */

        if (existingIndex !== -1) {
            const currentQuantity =
                Number(
                    cart[existingIndex].quantity
                ) || 0;

            if (currentQuantity >= stock) {
                return {
                    success: false,
                    message:
                        "Maximum available quantity already added.",
                };
            }

            cart[existingIndex].quantity =
                Math.min(
                    currentQuantity + 1,
                    stock
                );

            saveCart(cart);

            return {
                success: true,
                message: "Cart quantity updated.",
            };
        }

        /* ====================================================
           PRODUCT IMAGE
        ==================================================== */

        const image =
            product.image ||
            product.images?.[0] ||
            "";

        const images =
            Array.isArray(product.images)
                ? product.images.filter(Boolean)
                : image
                    ? [image]
                    : [];

        /* ====================================================
           CREATE CART ITEM
        ==================================================== */

        const cartItem = {
            id: product.id,

            name:
                product.name ||
                "Unnamed Product",

            image,

            images,

            category:
                product.category ||
                "Other",

            subcategory:
                product.subcategory ||
                "",

            seller:
                product.seller ||
                "Unknown Seller",

            price:
                Number(product.price) || 0,

            oldPrice:
                Number(product.oldPrice) || 0,

            variant,

            quantity: 1,

            stack: stock,

            badge:
                product.badge ||
                "",

            rating:
                Number(product.rating) || 0,

            reviewCount:
                Number(product.reviewCount) || 0,

            delivery:
                product.delivery ||
                product.shipping?.delivery ||
                "Standard delivery",

            freeShipping:
                product.freeShipping === true ||
                product.shipping?.freeShipping === true,
        };

        /* ====================================================
           SAVE
        ==================================================== */

        cart.push(cartItem);

        const saved = saveCart(cart);

        if (!saved) {
            return {
                success: false,
                message: "Unable to save product to cart.",
            };
        }

        return {
            success: true,
            message: "Product added to cart.",
            item: cartItem,
        };

    } catch (error) {
        console.error("addToCart error:", error);

        return {
            success: false,
            message:
                "Unable to add product to cart.",
        };
    }
};