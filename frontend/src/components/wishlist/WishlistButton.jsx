import React, {
    useEffect,
    useRef,
    useState,
} from "react";

import {
    useWishlist,
} from "../../contexts/WishlistContext";

import "../../styles/wishlist/WishlistButton.css";

const WishlistButton = ({
    product,
    className = "",
    onToggle,
}) => {

    /* =====================================================
       WISHLIST CONTEXT
    ===================================================== */

    const {
        toggleWishlist,
        isWishlisted,
    } = useWishlist();


    /* =====================================================
       STATE
    ===================================================== */

    const [
        isAnimating,
        setIsAnimating,
    ] = useState(false);


    const animationTimer =
        useRef(null);


    /* =====================================================
       PRODUCT
    ===================================================== */

    const productId =
        product?.id;

    const variant =
        product?.variant ||
        "Standard";


    /* =====================================================
       WISHLIST STATUS
    ===================================================== */

    const wishlisted =
        productId
            ? isWishlisted(
                productId,
                variant
            )
            : false;


    /* =====================================================
       CLEANUP
    ===================================================== */

    useEffect(() => {

        return () => {

            if (
                animationTimer.current
            ) {

                clearTimeout(
                    animationTimer.current
                );

            }

        };

    }, []);


    /* =====================================================
       CLICK
    ===================================================== */

    const handleClick = (
        event
    ) => {

        event.preventDefault();
        event.stopPropagation();


        if (!productId) {
            return;
        }


        try {

            /*
            =================================================
            TOGGLE WISHLIST
            =================================================
            */

            const added =
                toggleWishlist({
                    ...product,
                    variant,
                });


            /*
            =================================================
            ANIMATION
            =================================================
            */

            setIsAnimating(false);

            requestAnimationFrame(() => {
                setIsAnimating(true);
            });


            if (
                animationTimer.current
            ) {

                clearTimeout(
                    animationTimer.current
                );

            }


            animationTimer.current =
                setTimeout(() => {

                    setIsAnimating(false);

                }, 450);


            /*
            =================================================
            PARENT CALLBACK
            =================================================
            */

            if (
                typeof onToggle ===
                "function"
            ) {

                onToggle(added);

            }

        } catch (error) {

            console.error(
                "Wishlist button error:",
                error
            );

        }

    };


    /* =====================================================
       INVALID PRODUCT
    ===================================================== */

    if (!productId) {
        return null;
    }


    /* =====================================================
       CLASS
    ===================================================== */

    const buttonClassName = [
        "wishlist-button",
        "product-card-wishlist",
        wishlisted ? "active" : "",
        isAnimating ? "wishlist-bounce" : "",
        className,
    ]
        .filter(Boolean)
        .join(" ");


    /* =====================================================
       RENDER
    ===================================================== */

    return (

        <button
            type="button"
            className={buttonClassName}
            onClick={handleClick}
            aria-label={
                wishlisted
                    ? "Remove from wishlist"
                    : "Add to wishlist"
            }
            aria-pressed={wishlisted}
            title={
                wishlisted
                    ? "Remove from wishlist"
                    : "Add to wishlist"
            }
        >

            <i
                className={
                    wishlisted
                        ? "bi bi-suit-heart-fill"
                        : "bi bi-suit-heart"
                }
                aria-hidden="true"
            />

        </button>

    );
};

export default WishlistButton;