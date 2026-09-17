import React, { useMemo } from "react";
import { Link } from "react-router-dom";

import Header from "../../components/header/Header";
import CategoryMenu from "../../components/header/CategoryMenu";
import Footer from "../../components/footer/Footer";

import CartItem from "../../components/cart/CartItem";
import CartSummary from "../../components/cart/CartSummary";

import { useCart } from "../../contexts/CartContext";

import "../../styles/cart/Cart.css";


const Cart = () => {

    /*
    ============================================================
    CART CONTEXT
    ============================================================
    */

    const {
        cartItems,
    } = useCart();


    /*
    ============================================================
    ITEM COUNT
    ============================================================
    
    Example:

    Milk × 3
    Cream × 2

    Result = 5 items
    ============================================================
    */

    const itemCount = useMemo(() => {

        return cartItems.reduce(
            (total, item) => {

                return (
                    total +
                    Math.max(
                        0,
                        Number(item.quantity) || 0
                    )
                );

            },
            0
        );

    }, [cartItems]);


    /*
    ============================================================
    UNIQUE PRODUCT COUNT
    ============================================================
    */

    const productCount =
        cartItems.length;


    /*
    ============================================================
    SUBTOTAL
    ============================================================
    */

    const subtotal = useMemo(() => {

        return cartItems.reduce(
            (total, item) => {

                const price =
                    Math.max(
                        0,
                        Number(item.price) || 0
                    );

                const quantity =
                    Math.max(
                        0,
                        Number(item.quantity) || 0
                    );

                return (
                    total +
                    price * quantity
                );

            },
            0
        );

    }, [cartItems]);


    /*
    ============================================================
    PRODUCT DISCOUNT
    ============================================================
    */

    const productDiscount = useMemo(() => {

        return cartItems.reduce(
            (total, item) => {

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
                        0,
                        Number(item.quantity) || 0
                    );

                if (
                    oldPrice > price &&
                    price > 0 &&
                    quantity > 0
                ) {

                    return (
                        total +
                        (
                            oldPrice -
                            price
                        ) *
                        quantity
                    );

                }

                return total;

            },
            0
        );

    }, [cartItems]);


    /*
    ============================================================
    FREE SHIPPING
    ============================================================
    */

    const allItemsFreeShipping =
        cartItems.length > 0 &&
        cartItems.every(
            (item) =>
                item.freeShipping === true
        );


    /*
    ============================================================
    DELIVERY CHARGE
    ============================================================
    */

    const deliveryCharge = useMemo(() => {

        if (cartItems.length === 0) {
            return 0;
        }

        if (allItemsFreeShipping) {
            return 0;
        }

        if (subtotal >= 500) {
            return 0;
        }

        return 40;

    }, [
        cartItems.length,
        allItemsFreeShipping,
        subtotal,
    ]);


    /*
    ============================================================
    EMPTY CART
    ============================================================
    */

    if (cartItems.length === 0) {

        return (

            <div className="cart-page">

                <Header />

                <CategoryMenu />

                <main className="cart-empty">

                    <div className="cart-empty-icon">
                        <i className="bi bi-cart3"></i>
                    </div>

                    <span className="cart-empty-label">
                        Your basket is waiting
                    </span>

                    <h1>
                        Your Cart Is Empty
                    </h1>

                    <p>
                        Looks like you haven't
                        added anything to your
                        basket yet.
                    </p>

                    <Link
                        to="/category"
                        className="cart-empty-button"
                    >
                        START SHOPPING
                    </Link>

                </main>

                <Footer />

            </div>

        );
    }


    /*
    ============================================================
    CART PAGE
    ============================================================
    */

    return (

        <div className="cart-page">

            {/* HEADER */}

            <Header />

            {/* CATEGORY */}

            <CategoryMenu />


            {/* MAIN */}

            <main className="cart-main">

                {/* ==================================================
                    PAGE HEADER
                ================================================== */}

                <div className="cart-page-header">

                    <div>

                        <span className="cart-page-label">
                            Your Basket
                        </span>

                        <h1>
                            Shopping Cart
                        </h1>

                        <p>

                            {itemCount}{" "}

                            {itemCount === 1
                                ? "item"
                                : "items"
                            }{" "}

                            in your basket

                        </p>

                    </div>


                    <Link
                        to="/"
                        className="cart-continue-top"
                    >

                        <i className="bi bi-arrow-left"></i>

                        {" "}

                        Continue Shopping

                    </Link>

                </div>


                {/* ==================================================
                    CART LAYOUT
                ================================================== */}

                <div className="cart-layout">

                    {/* ==================================================
                        CART ITEMS
                    ================================================== */}

                    <section className="cart-items-section">

                        <div className="cart-items-header">

                            <div>

                                <h2>
                                    Cart Items
                                </h2>

                                <p>

                                    {productCount}{" "}

                                    {productCount === 1
                                        ? "product"
                                        : "products"
                                    }

                                </p>

                            </div>


                            <span>

                                {itemCount}{" "}

                                {itemCount === 1
                                    ? "item"
                                    : "items"
                                }

                            </span>

                        </div>


                        {/* CART ITEMS */}

                        <div className="cart-items-list">

                            {cartItems.map(
                                (item) => (

                                    <CartItem
                                        key={`${item.id}-${item.variant || "Standard"}`}
                                        item={item}
                                    />

                                )
                            )}

                        </div>

                    </section>


                    {/* ==================================================
                        CART SUMMARY
                    ================================================== */}

                    <section className="cart-summary-section">

                        <CartSummary
                            cartItems={cartItems}
                            subtotal={subtotal}
                            deliveryCharge={deliveryCharge}
                            discount={productDiscount}
                        />

                    </section>

                </div>


                {/* ==================================================
                    BENEFITS
                ================================================== */}

                <div className="cart-benefits">

                    {/* FAST DELIVERY */}

                    <div className="cart-benefit">

                        <span>
                            <i className="bi bi-truck"></i>
                        </span>

                        <div>

                            <strong>
                                Fast Delivery
                            </strong>

                            <small>
                                Reliable delivery
                                to your door
                            </small>

                        </div>

                    </div>


                    {/* SECURE PAYMENT */}

                    <div className="cart-benefit">

                        <span>
                            <i className="bi bi-shield-lock"></i>
                        </span>

                        <div>

                            <strong>
                                Secure Payment
                            </strong>

                            <small>
                                Your payment
                                is protected
                            </small>

                        </div>

                    </div>


                    {/* QUALITY PRODUCTS */}

                    <div className="cart-benefit">

                        <span>
                            <i className="bi bi-patch-check"></i>
                        </span>

                        <div>

                            <strong>
                                Quality Products
                            </strong>

                            <small>
                                Trusted sellers
                                and products
                            </small>

                        </div>

                    </div>

                </div>

            </main>


            {/* FOOTER */}

            <Footer />

        </div>

    );
};


export default Cart;