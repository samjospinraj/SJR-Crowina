import React from "react";

import {
    Link,
    useNavigate,
} from "react-router-dom";

import ProductRating from "./common/ProductRating";

import {
    useCart,
} from "../../contexts/CartContext";

import {
    useWishlist,
} from "../../contexts/WishlistContext";

import "../../styles/product/ProductCard.css";


const ProductCard = ({
    product = {},
}) => {

    const navigate =
        useNavigate();


    /* ============================================================
       CART
    ============================================================ */

    const {
        addToCart,
        cartItems,
    } = useCart();


    /* ============================================================
       WISHLIST
    ============================================================ */

    const {
        toggleWishlist,
        isWishlisted,
    } = useWishlist();


    /* ============================================================
       PRODUCT DATA
    ============================================================ */

    const id =
        product.id || "";


    const name =
        product.name ||
        "Unnamed Product";


    const image =
        product.image || "";


    const category =
        product.category ||
        "Other";


    const subcategory =
        product.subcategory ||
        "";


    const seller =
        product.seller ||
        "Unknown Seller";


    /* ============================================================
       VARIANT
    ============================================================ */

    const productVariant =
        Array.isArray(
            product.variants
        ) &&
        product.variants.length > 0
            ? product.variants[0]
            : null;


    const variantName =
        productVariant?.name ||
        product.variant ||
        "Standard";


    /* ============================================================
       PRICE
    ============================================================ */

    const price =
        Number(
            productVariant?.price ??
            product.price ??
            0
        ) || 0;


    const oldPrice =
        Number(
            productVariant?.oldPrice ??
            product.oldPrice ??
            0
        ) || 0;


    /* ============================================================
       STOCK
    ============================================================ */

    const stock =
        Number(
            productVariant?.stack ??
            product.stack ??
            0
        ) || 0;


    /* ============================================================
       RATING
    ============================================================ */

    const rating =
        Number(
            product.rating
        ) || 0;


    const reviewCount =
        Number(
            product.reviewCount
        ) ||
        (
            Array.isArray(
                product.reviews
            )
                ? product.reviews.length
                : 0
        );


    /* ============================================================
       DELIVERY
    ============================================================ */

    const delivery =
        product.shipping?.delivery ||
        product.delivery ||
        "Standard delivery";


    /* ============================================================
       FREE SHIPPING
    ============================================================ */

    const freeShipping =
        product.shipping?.freeShipping === true ||
        product.freeShipping === true;


    /* ============================================================
       WISHLIST STATE
    ============================================================ */

    const productIsWishlisted =
        isWishlisted(id);


    /* ============================================================
       CART STATE
    ============================================================ */

    const isInCart =
        Array.isArray(cartItems) &&
        cartItems.some(
            (item) => {

                const sameProduct =
                    String(
                        item.id
                    ) ===
                    String(id);


                const sameVariant =
                    String(
                        item.variant ||
                        "Standard"
                    )
                        .trim()
                        .toLowerCase() ===
                    String(
                        variantName
                    )
                        .trim()
                        .toLowerCase();


                return (
                    sameProduct &&
                    sameVariant
                );

            }
        );


    /* ============================================================
       DISCOUNT
    ============================================================ */

    const discount =
        oldPrice > price &&
        price > 0
            ? Math.round(
                (
                    (
                        oldPrice -
                        price
                    ) /
                    oldPrice
                ) * 100
            )
            : 0;


    /* ============================================================
       STOCK TEXT
    ============================================================ */

    const stockText =
        stock <= 0
            ? "Out of Stock"
            : stock > 10
                ? "In Stock"
                : `Only ${stock} left`;


    const stockClass =
        stock <= 0
            ? "out-of-stock"
            : stock > 10
                ? "in-stock"
                : "low-stock";


    /* ============================================================
       WISHLIST
    ============================================================ */

    const handleWishlist = (
        event
    ) => {

        event.preventDefault();
        event.stopPropagation();


        toggleWishlist({

            ...product,

            id,

            name,

            image,

            price,

            oldPrice,

            category,

            subcategory,

            seller,

            rating,

            reviewCount,

            variant:
                variantName,

            stock,

        });

    };


    /* ============================================================
       ADD TO CART
    ============================================================ */

    const handleAddToCart = (
        event
    ) => {

        event.preventDefault();
        event.stopPropagation();


        /* OUT OF STOCK */

        if (stock <= 0) {

            alert(
                "This product is currently out of stock."
            );

            return;

        }


        /* ALREADY IN CART */

        if (isInCart) {

            navigate(
                "/cart"
            );

            return;

        }


        /* SELECTED VARIANT */

        const selectedVariant = {

            name:
                variantName,

            price,

            oldPrice,

            stack:
                stock,

        };


        /* ADD */

        try {

            const success =
                addToCart(
                    product,
                    1,
                    selectedVariant
                );


            if (
                success === false
            ) {

                alert(
                    "Unable to add product to basket."
                );

                return;

            }


            alert(
                `${name} added to basket!`
            );

        } catch (error) {

            console.error(
                "Add to cart error:",
                error
            );

            alert(
                "Unable to add product to basket."
            );

        }

    };


    /* ============================================================
       RENDER
    ============================================================ */

    return (

        <article
            className="product-card"
        >

            {/* IMAGE */}

            <div
                className="product-card-image-wrapper"
            >

                <Link
                    to={`/product/${encodeURIComponent(id)}`}
                    className="product-card-image-link"
                >

                    {image ? (

                        <img
                            src={image}
                            alt={name}
                            className="product-card-image"
                            loading="lazy"
                            onError={(event) => {

                                event.currentTarget.onerror =
                                    null;

                                event.currentTarget.src =
                                    "/images/product-placeholder.png";

                            }}
                        />

                    ) : (

                        <div
                            className="product-card-image-placeholder"
                        >
                            No Image
                        </div>

                    )}

                </Link>


                {/* BADGE */}

                {product.badge && (

                    <span
                        className="product-card-badge"
                    >

                        {product.badge}

                    </span>

                )}


                {/* DISCOUNT */}

                {discount > 0 && (

                    <span
                        className="product-card-discount"
                    >

                        {discount}% OFF

                    </span>

                )}


                {/* WISHLIST */}

                <button
                    type="button"
                    className={`product-card-wishlist ${
                        productIsWishlisted
                            ? "active"
                            : ""
                    }`}
                    onClick={
                        handleWishlist
                    }
                    aria-label={
                        productIsWishlisted
                            ? "Remove from wishlist"
                            : "Add to wishlist"
                    }
                >

                    {productIsWishlisted
                        ? "♥"
                        : "♡"}

                </button>

            </div>


            {/* CONTENT */}

            <div
                className="product-card-content"
            >

                {/* CATEGORY */}

                <div
                    className="product-card-category"
                >

                    {category}

                </div>


                {/* NAME */}

                <Link
                    to={`/product/${encodeURIComponent(id)}`}
                    className="product-card-title"
                >

                    {name}

                </Link>


                {/* SELLER */}

                <div
                    className="product-card-seller"
                >

                    <span>
                        Sold by
                    </span>

                    <strong>
                        {seller}
                    </strong>

                </div>


                {/* RATING */}

                <div
                    className="product-card-rating"
                >

                    <ProductRating
                        rating={rating}
                        reviewCount={
                            reviewCount
                        }
                    />

                </div>


                {/* PRICE */}

                <div
                    className="product-card-price-area"
                >

                    <strong
                        className="product-card-price"
                    >

                        ₹
                        {price.toFixed(2)}

                    </strong>


                    {oldPrice > price && (

                        <del
                            className="product-card-old-price"
                        >

                            ₹
                            {oldPrice.toFixed(2)}

                        </del>

                    )}


                    {discount > 0 && (

                        <span
                            className="product-card-price-discount"
                        >

                            {discount}% OFF

                        </span>

                    )}

                </div>


                {/* STOCK */}

                <div
                    className="product-card-stock"
                >

                    <span
                        className={
                            stockClass
                        }
                    >

                        {stockText}

                    </span>

                </div>


                {/* DELIVERY */}

                <div
                    className="product-card-delivery"
                >

                    <span>
                        🚚
                    </span>

                    <span>

                        {freeShipping
                            ? "Free delivery"
                            : delivery}

                    </span>

                </div>


                {/* CART */}

                <div
                    className="product-card-actions"
                >

                    <button
                        type="button"
                        className={`product-card-add-button ${
                            isInCart
                                ? "in-cart"
                                : ""
                        }`}
                        onClick={
                            handleAddToCart
                        }
                        disabled={
                            stock <= 0
                        }
                    >

                        {stock <= 0

                            ? "OUT OF STOCK"

                            : isInCart

                            ? "GO TO CART"

                            : "ADD TO BASKET"}

                    </button>

                </div>

            </div>

        </article>

    );

};


export default ProductCard;