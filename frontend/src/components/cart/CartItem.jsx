import React from "react";
import { Link } from "react-router-dom";

import CartQuantity from "../../components/cart/CartQuantity";

import { useCart } from "../../contexts/CartContext";

import "../../styles/cart/CartItem.css";

const CartItem = ({ item }) => {

    if (!item) {
        return null;
    }

    /*
    ============================================================
    CART CONTEXT
    ============================================================
    */

    const {
        updateQuantity,
        removeFromCart,
    } = useCart();


    /*
    ============================================================
    SAFE DATA
    ============================================================
    */

    const id = item.id ?? "";

    const name =
        item.name || "Unnamed Product";

    const image =
        item.image ||
        (Array.isArray(item.images)
            ? item.images[0]
            : "") ||
        "";

    const seller =
        item.seller ||
        "Unknown Seller";

    const variant =
        item.variant ||
        "Standard";

    const price =
        Math.max(
            0,
            Number(item.price) || 0
        );

    const oldPrice =
        Math.max(
            0,
            Number(item.oldPrice) || 0
        );

    const quantity =
        Math.max(
            1,
            Number(item.quantity) || 1
        );


    /*
    ============================================================
    STOCK
    ============================================================
    */

    const stock =
        item.stack !== undefined &&
        item.stack !== null
            ? Math.max(
                0,
                Number(item.stack) || 0
            )
            : 999;


    /*
    ============================================================
    MAXIMUM QUANTITY
    ============================================================

    Maximum allowed:

    1. Stock
    2. Product maxOrderQuantity
    3. Global maximum 10
    */

    const productMaxOrder =
        Math.max(
            1,
            Number(
                item.maxOrderQuantity ?? 10
            ) || 10
        );

    const maxQuantity =
        Math.max(
            1,
            Math.min(
                stock > 0 ? stock : 1,
                productMaxOrder,
                10
            )
        );


    /*
    ============================================================
    PRODUCT URL
    ============================================================
    */

    const productUrl =
        `/product/${encodeURIComponent(id)}`;


    /*
    ============================================================
    QUANTITY CHANGE
    ============================================================
    */

    const handleQuantityChange = (
        newQuantity
    ) => {

        const safeQuantity =
            Math.max(
                1,
                Math.min(
                    Number(newQuantity) || 1,
                    maxQuantity
                )
            );

        updateQuantity(
            id,
            variant,
            safeQuantity
        );
    };


    /*
    ============================================================
    DECREASE
    ============================================================
    */

    const handleDecrease = () => {

        if (quantity <= 1) {
            return;
        }

        handleQuantityChange(
            quantity - 1
        );
    };


    /*
    ============================================================
    INCREASE
    ============================================================
    */

    const handleIncrease = () => {

        if (quantity >= maxQuantity) {
            return;
        }

        handleQuantityChange(
            quantity + 1
        );
    };


    /*
    ============================================================
    REMOVE
    ============================================================
    */

    const handleRemove = () => {

        removeFromCart(
            id,
            variant
        );
    };


    /*
    ============================================================
    TOTAL
    ============================================================
    */

    const itemTotal =
        price * quantity;


    /*
    ============================================================
    DISCOUNT
    ============================================================
    */

    const discount =
        oldPrice > price && price > 0
            ? Math.round(
                (
                    (oldPrice - price) /
                    oldPrice
                ) * 100
            )
            : 0;


    /*
    ============================================================
    RENDER
    ============================================================
    */

    return (
        <article className="cart-item">

            {/* =================================================
                PRODUCT IMAGE
            ================================================= */}

            <div className="cart-item-image-wrapper">

                <Link
                    to={productUrl}
                    className="cart-item-image-link"
                    aria-label={`View ${name}`}
                >

                    {image ? (

                        <img
                            src={image}
                            alt={name}
                            className="cart-item-image"
                            loading="lazy"
                        />

                    ) : (

                        <div className="cart-item-image-placeholder">
                            No Image
                        </div>

                    )}

                </Link>

            </div>


            {/* =================================================
                PRODUCT DETAILS
            ================================================= */}

            <div className="cart-item-details">

                {/* CATEGORY */}

                <div className="cart-item-category">
                    {item.category || "Product"}
                </div>


                {/* NAME */}

                <Link
                    to={productUrl}
                    className="cart-item-name-link"
                >

                    <h3 className="cart-item-name">
                        {name}
                    </h3>

                </Link>


                {/* SELLER */}

                <div className="cart-item-seller">

                    <span>
                        Sold by
                    </span>

                    <strong>
                        {seller}
                    </strong>

                </div>


                {/* VARIANT */}

                <div className="cart-item-variant">

                    <span>
                        Variant:
                    </span>

                    <strong>
                        {variant}
                    </strong>

                </div>


                {/* PRICE */}

                <div className="cart-item-price">

                    <strong>
                        ₹{price.toFixed(2)}
                    </strong>

                    {oldPrice > price && (

                        <del>
                            ₹{oldPrice.toFixed(2)}
                        </del>

                    )}

                    {discount > 0 && (

                        <span>
                            {discount}% OFF
                        </span>

                    )}

                </div>


                {/* FREE SHIPPING */}

                {item.freeShipping === true && (

                    <div className="cart-item-delivery">
                        🚚 Free delivery
                    </div>

                )}

            </div>


            {/* =================================================
                ACTIONS
            ================================================= */}

            <div className="cart-item-actions">

                {/* QUANTITY */}

                <CartQuantity
                    quantity={quantity}
                    min={1}
                    max={maxQuantity}
                    onDecrease={handleDecrease}
                    onIncrease={handleIncrease}
                />


                {/* STOCK */}

                <small className="cart-item-stock">

                    {stock > 0
                        ? `${stock} available`
                        : "Out of stock"}

                </small>


                {/* MAXIMUM */}

                {maxQuantity < stock && stock > 0 && (

                    <small className="cart-item-max-info">
                        Maximum {maxQuantity} per order
                    </small>

                )}


                {/* TOTAL */}

                <strong className="cart-item-total">
                    ₹{itemTotal.toFixed(2)}
                </strong>


                {/* REMOVE */}

                <button
                    type="button"
                    className="cart-item-remove"
                    onClick={handleRemove}
                    aria-label={`Remove ${name} from cart`}
                    title="Remove from cart"
                >

                    <i className="bi bi-trash3"></i>

                    <span>
                        Remove
                    </span>

                </button>

            </div>

        </article>
    );
};

export default CartItem;