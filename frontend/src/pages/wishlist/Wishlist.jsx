import React, {
    useCallback,
    useEffect,
    useRef,
    useState,
} from "react";

import {
    Link,
    Navigate,
} from "react-router-dom";

import {
    useAuth,
} from "../../contexts/AuthContext";

import {
    useWishlist,
} from "../../contexts/WishlistContext";

import {
    useCart,
} from "../../contexts/CartContext";

import Header from "../../components/header/Header";

import WishlistGrid
    from "../../components/wishlist/WishlistGrid";

import EmptyWishlist
    from "../../components/wishlist/EmptyWishlist";

import CategoryMenu
    from "../../components/header/CategoryMenu";

import "../../styles/wishlist/Wishlist.css";


const Wishlist = () => {

    /* =====================================================
       AUTH
    ===================================================== */

    const {
        isLoggedIn,
    } = useAuth();


    /* =====================================================
       WISHLIST
    ===================================================== */

    const {
        wishlistItems,
        removeFromWishlist,
    } = useWishlist();


    /* =====================================================
       CART
    ===================================================== */

    const {
        addToCart,
    } = useCart();


    /* =====================================================
       STATE
    ===================================================== */

    const [
        message,
        setMessage,
    ] = useState("");


    const [
        error,
        setError,
    ] = useState("");


    const timerRef =
        useRef(null);


    /* =====================================================
       LOGIN
    ===================================================== */

    if (!isLoggedIn) {

        return (
            <Navigate
                to="/login"
                replace
            />
        );

    }


    /* =====================================================
       MESSAGE
    ===================================================== */

    const showMessage =
        useCallback(
            (text) => {

                setMessage(text);


                if (
                    timerRef.current
                ) {

                    clearTimeout(
                        timerRef.current
                    );

                }


                timerRef.current =
                    setTimeout(
                        () => {

                            setMessage("");

                        },
                        2500
                    );

            },
            []
        );


    /* =====================================================
       CLEANUP
    ===================================================== */

    useEffect(() => {

        return () => {

            if (
                timerRef.current
            ) {

                clearTimeout(
                    timerRef.current
                );

            }

        };

    }, []);


    /* =====================================================
       REMOVE
    ===================================================== */

    const handleRemove =
        useCallback(
            (
                productId,
                variant = ""
            ) => {

                try {

                    removeFromWishlist(
                        productId,
                        variant
                    );

                    showMessage(
                        "Removed from wishlist"
                    );

                } catch (err) {

                    console.error(
                        err
                    );

                    setError(
                        "Unable to remove product."
                    );

                }

            },
            [
                removeFromWishlist,
                showMessage,
            ]
        );


    /* =====================================================
       ADD TO CART
    ===================================================== */

    const handleAddToCart =
        useCallback(
            (product) => {

                try {

                    const selectedVariant = {

                        name:
                            product.variant ||
                            "Standard",

                        price:
                            Number(
                                product.price
                            ) || 0,

                        oldPrice:
                            Number(
                                product.oldPrice
                            ) || 0,

                        stack:
                            Number(
                                product.stock ??
                                product.stack ??
                                0
                            ) || 0,

                    };


                    const success =
                        addToCart(
                            product,
                            1,
                            selectedVariant
                        );


                    if (
                        success === false
                    ) {

                        setError(
                            "Unable to add product."
                        );

                        return;

                    }


                    showMessage(
                        `${product.name} added to cart`
                    );

                } catch (err) {

                    console.error(
                        err
                    );

                    setError(
                        "Unable to add product."
                    );

                }

            },
            [
                addToCart,
                showMessage,
            ]
        );


    /* =====================================================
       RENDER
    ===================================================== */

    return (

        <>

            <Header />

            <CategoryMenu />


            <main
                className="wishlist-page"
            >

                <div
                    className="wishlist-container"
                >

                    {/* SUCCESS */}

                    {message && (

                        <div
                            className="wishlist-alert wishlist-success"
                        >

                            <i className="bi bi-check-circle-fill"></i>

                            <span>
                                {message}
                            </span>

                            <button
                                type="button"
                                onClick={() =>
                                    setMessage("")
                                }
                            >

                                <i className="bi bi-x"></i>

                            </button>

                        </div>

                    )}


                    {/* ERROR */}

                    {error && (

                        <div
                            className="wishlist-alert wishlist-error"
                        >

                            <i className="bi bi-exclamation-circle-fill"></i>

                            <span>
                                {error}
                            </span>

                            <button
                                type="button"
                                onClick={() =>
                                    setError("")
                                }
                            >

                                <i className="bi bi-x"></i>

                            </button>

                        </div>

                    )}


                    {/* HEADER */}

                    <div
                        className="wishlist-banner"
                    >

                        <div>

                            <p
                                className="wishlist-subtitle"
                            >

                                Favorite Products

                            </p>


                            <h1>
                                My Wishlist
                            </h1>


                            <span>

                                {wishlistItems.length}{" "}

                                {wishlistItems.length === 1
                                    ? "item"
                                    : "items"}{" "}

                                saved

                            </span>

                        </div>


                        <Link
                            to="/"
                            className="wishlist-back-btn"
                        >

                            <i className="bi bi-arrow-left"></i>

                            Continue Shopping

                        </Link>

                    </div>


                    {/* CONTENT */}

                    {wishlistItems.length === 0 ? (

                        <EmptyWishlist />

                    ) : (

                        <>

                            <WishlistGrid
                                products={
                                    wishlistItems
                                }
                                onWishlistUpdate={
                                    handleRemove
                                }
                                onMoveToCart={
                                    handleAddToCart
                                }
                            />


                            <div
                                className="wishlist-footer"
                            >

                                <Link
                                    to="/"
                                    className="wishlist-shop-btn"
                                >

                                    <i className="bi bi-bag"></i>

                                    Shop More Products

                                </Link>

                            </div>

                        </>

                    )}

                </div>

            </main>

        </>

    );

};


export default Wishlist;