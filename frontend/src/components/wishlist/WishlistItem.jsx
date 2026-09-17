import React, {
  useEffect,
  useState,
} from "react";

import {
  Link,
  useNavigate,
} from "react-router-dom";

import WishlistButton from "./WishlistButton";

import "../../styles/wishlist/WishlistItem.css";


const CART_UPDATED_EVENT = "cartUpdated";


const WishlistItem = ({
  item,
  onRemove,
  onAddToCart,
}) => {

  /* =====================================================
     HOOKS
  ===================================================== */

  const navigate = useNavigate();


  /* =====================================================
     INVALID ITEM
  ===================================================== */

  const productId = item?.id;


  /* =====================================================
     PRODUCT DATA
  ===================================================== */

  const {
    name = "Product",
    image = "/images/product-placeholder.png",
    price = 0,
    oldPrice = 0,
    rating = 0,
    reviewCount = 0,
    category = "",
    seller = "",
    variant = "",
    stock,
    quantity,
  } = item || {};


  /* =====================================================
     STATE
  ===================================================== */

  const [
    isInCart,
    setIsInCart,
  ] = useState(false);


  /* =====================================================
     NORMALIZED VARIANT
  ===================================================== */

  const normalizedVariant =
    String(variant || "")
      .trim()
      .toLowerCase();


  /* =====================================================
     PRICE
  ===================================================== */

  const currentPrice =
    Number(price) || 0;

  const previousPrice =
    Number(oldPrice) || 0;


  /* =====================================================
     DISCOUNT
  ===================================================== */

  const discount =
    previousPrice > currentPrice
      ? Math.round(
          (
            (previousPrice - currentPrice) /
            previousPrice
          ) * 100
        )
      : 0;


  /* =====================================================
     RATING
  ===================================================== */

  const numericRating =
    Math.min(
      5,
      Math.max(
        0,
        Number(rating) || 0
      )
    );

  const roundedRating =
    Math.round(numericRating);


  /* =====================================================
     STOCK
  ===================================================== */

  const hasStock =
    stock !== undefined
      ? Number(stock) > 0
      : quantity !== undefined
      ? Number(quantity) > 0
      : true;


  /* =====================================================
     CHECK CART
  ===================================================== */

  useEffect(() => {

    if (!productId) {
      setIsInCart(false);
      return;
    }


    const checkCart = () => {

      try {

        const savedCart =
          localStorage.getItem("cart");


        if (!savedCart) {

          setIsInCart(false);

          return;

        }


        const cart =
          JSON.parse(savedCart);


        if (!Array.isArray(cart)) {

          setIsInCart(false);

          return;

        }


        const exists =
          cart.some((cartItem) => {

            if (!cartItem?.id) {
              return false;
            }


            const cartVariant =
              String(
                cartItem.variant || ""
              )
                .trim()
                .toLowerCase();


            return (
              String(cartItem.id) ===
                String(productId) &&
              cartVariant ===
                normalizedVariant
            );

          });


        setIsInCart(exists);

      } catch (error) {

        console.error(
          "Wishlist cart check error:",
          error
        );

        setIsInCart(false);

      }

    };


    checkCart();


    window.addEventListener(
      CART_UPDATED_EVENT,
      checkCart
    );


    return () => {

      window.removeEventListener(
        CART_UPDATED_EVENT,
        checkCart
      );

    };

  }, [
    productId,
    normalizedVariant,
  ]);


  /* =====================================================
     WISHLIST TOGGLE
  ===================================================== */

  const handleWishlistToggle = (
    added
  ) => {

    /*
      WishlistButton already performs
      toggleWishlist().

      Here we only notify the parent
      when the item has been removed.
    */

    if (
      !added &&
      typeof onRemove === "function"
    ) {

      onRemove(
        productId,
        variant
      );

    }

  };


  /* =====================================================
     CART ACTION
  ===================================================== */

  const handleCartAction = () => {

    /*
      Already in cart
    */

    if (isInCart) {

      navigate("/cart");

      return;

    }


    /*
      Cannot add
    */

    if (
      !hasStock ||
      typeof onAddToCart !== "function"
    ) {

      return;

    }


    /*
      Add product
    */

    onAddToCart(item);


    /*
      Update UI immediately
    */

    setIsInCart(true);


    /*
      Notify other cart components
    */

    window.dispatchEvent(
      new Event(
        CART_UPDATED_EVENT
      )
    );

  };


  /* =====================================================
     INVALID PRODUCT
  ===================================================== */

  if (!productId) {
    return null;
  }


  /* =====================================================
     RENDER
  ===================================================== */

  return (

    <article
      className="wishlist-card"
    >

      {/* =================================================
          IMAGE
      ================================================= */}

      <div
        className="wishlist-card__image-wrapper"
      >

        <Link
          to={`/product/${productId}`}
          className="wishlist-card__image-link"
        >

          <img
            src={image}
            alt={name}
            className="wishlist-card__image"
            onError={(event) => {

              event.currentTarget.src =
                "/images/product-placeholder.png";

            }}
          />

        </Link>


        {/* DISCOUNT */}

        {discount > 0 && (

          <span
            className="wishlist-card__discount"
          >
            {discount}% OFF
          </span>

        )}


        {/* WISHLIST BUTTON */}

        <div
          className="wishlist-card__heart"
        >

          <WishlistButton
            product={{
              ...item,
              variant,
            }}
            onToggle={
              handleWishlistToggle
            }
          />

        </div>

      </div>


      {/* =================================================
          CONTENT
      ================================================= */}

      <div
        className="wishlist-card__content"
      >

        {/* CATEGORY */}

        {category && (

          <span
            className="wishlist-card__category"
          >
            {category}
          </span>

        )}


        {/* PRODUCT NAME */}

        <h3
          className="wishlist-card__name"
        >

          <Link
            to={`/product/${productId}`}
          >
            {name}
          </Link>

        </h3>


        {/* SELLER */}

        {seller && (

          <p
            className="wishlist-card__seller"
          >
            Sold by {seller}
          </p>

        )}


        {/* VARIANT */}

        {variant && (

          <p
            className="wishlist-card__variant"
          >
            {variant}
          </p>

        )}


        {/* =================================================
            RATING
        ================================================= */}

        <div
          className="wishlist-card__rating"
        >

          <div
            className="wishlist-card__stars"
          >

            {[1, 2, 3, 4, 5].map(
              (star) => (

                <i
                  key={star}
                  className={
                    star <= roundedRating
                      ? "bi bi-star-fill"
                      : "bi bi-star"
                  }
                  aria-hidden="true"
                />

              )
            )}

          </div>


          <strong>
            {numericRating.toFixed(1)}
          </strong>


          <span>
            ({Number(reviewCount) || 0})
          </span>

        </div>


        {/* =================================================
            PRICE
        ================================================= */}

        <div
          className="wishlist-card__price"
        >

          <strong>
            ₹{currentPrice.toFixed(2)}
          </strong>


          {previousPrice > currentPrice && (

            <del>
              ₹{previousPrice.toFixed(2)}
            </del>

          )}

        </div>


        {/* =================================================
            STOCK
        ================================================= */}

        <div
          className={`wishlist-card__stock ${
            hasStock
              ? "available"
              : "out"
          }`}
        >

          <span
            className="wishlist-card__stock-dot"
          />

          {hasStock
            ? "In Stock"
            : "Out of Stock"}

        </div>


        {/* =================================================
            CART BUTTON
        ================================================= */}

        <button
          type="button"
          className={`wishlist-card__cart-button ${
            isInCart
              ? "go-to-cart"
              : ""
          }`}
          onClick={handleCartAction}
          disabled={
            !hasStock &&
            !isInCart
          }
        >

          <i
            className={
              isInCart
                ? "bi bi-cart-check"
                : "bi bi-cart-plus"
            }
            aria-hidden="true"
          />

          <span>
            {isInCart
              ? "Go to Cart"
              : "Add to Cart"}
          </span>

        </button>

      </div>

    </article>

  );
};


export default WishlistItem;