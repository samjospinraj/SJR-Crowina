import React from "react";

import "../../styles/cart/CartQuantity.css";

const CartQuantity = ({
    quantity = 1,
    min = 1,
    max = 10,
    onDecrease,
    onIncrease,
}) => {

    /*
    =====================================================
    SAFE VALUES
    =====================================================
    */

    const safeMin = Math.max(
        1,
        Number(min) || 1
    );

    const safeMax = Math.max(
        safeMin,
        Number(max) || 10
    );

    const numericQuantity =
        Number(quantity);

    const safeQuantity =
        Number.isFinite(
            numericQuantity
        )
            ? Math.min(
                Math.max(
                    Math.floor(
                        numericQuantity
                    ),
                    safeMin
                ),
                safeMax
            )
            : safeMin;

    /*
    =====================================================
    DECREASE
    =====================================================
    */

    const handleDecrease = () => {

        if (
            safeQuantity <= safeMin
        ) {
            return;
        }

        if (
            typeof onDecrease ===
            "function"
        ) {
            onDecrease();
        }
    };

    /*
    =====================================================
    INCREASE
    =====================================================
    */

    const handleIncrease = () => {

        if (
            safeQuantity >= safeMax
        ) {
            return;
        }

        if (
            typeof onIncrease ===
            "function"
        ) {
            onIncrease();
        }
    };

    /*
    =====================================================
    RENDER
    =====================================================
    */

    return (
        <div
            className="cart-quantity"
            aria-label="Cart quantity"
        >

            {/* =========================
                DECREASE
            ========================= */}

            <button
                type="button"
                className="cart-quantity-button cart-quantity-minus"
                onClick={
                    handleDecrease
                }
                disabled={
                    safeQuantity <=
                    safeMin
                }
                aria-label="Decrease quantity"
            >
                −
            </button>

            {/* =========================
                VALUE
            ========================= */}

            <span
                className="cart-quantity-value"
                aria-label={`Quantity ${safeQuantity}`}
            >
                {safeQuantity}
            </span>

            {/* =========================
                INCREASE
            ========================= */}

            <button
                type="button"
                className="cart-quantity-button cart-quantity-plus"
                onClick={
                    handleIncrease
                }
                disabled={
                    safeQuantity >=
                    safeMax
                }
                aria-label="Increase quantity"
            >
                +
            </button>

        </div>
    );
};

export default CartQuantity;