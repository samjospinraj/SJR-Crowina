import { useState, useEffect } from "react";
import { useCart } from "../contexts/CartContext";

export const useProductQuantity = (product, variantName, maxQuantity) => {
    const { getCartItem } = useCart();
    const [quantity, setQuantity] = useState(1);

    // Effect to sync quantity from cart when variant changes
    useEffect(() => {
        try {
            const cartItem = getCartItem(product?.id, variantName);

            if (!cartItem) {
                setQuantity(maxQuantity > 0 ? 1 : 0);
                return;
            }

            const savedQuantity = Number(cartItem.quantity) || 1;

            const restoredQuantity =
                maxQuantity > 0
                    ? Math.min(Math.max(Math.floor(savedQuantity), 1), maxQuantity)
                    : 0;

            setQuantity(restoredQuantity);
        } catch (error) {
            console.error("Cart quantity loading error:", error);
            setQuantity(maxQuantity > 0 ? 1 : 0);
        }
    }, [product?.id, variantName, maxQuantity, getCartItem]);

    const handleQuantityChange = (value) => {
        if (value === "") {
            setQuantity("");
            return;
        }

        const numericValue = Number(value);

        if (!Number.isFinite(numericValue)) {
            return;
        }

        if (maxQuantity <= 0) {
            setQuantity(0);
            return;
        }

        const safeQuantity = Math.min(
            Math.max(Math.floor(numericValue), 1),
            maxQuantity
        );

        setQuantity(safeQuantity);
    };

    return {
        quantity,
        handleQuantityChange,
    };
};
