
import React from "react";
import { useNavigate } from "react-router-dom";

const ProductCard = ({
  product = {},
  onAddToCart,
  onWishlist,
  isWishlisted = false,
}) => {
  const navigate = useNavigate();

  const {
    id,
    name = "Product Name",
    image = "/images/products/default-product.png",
    price = 0,
    originalPrice,
    discount,
    rating = 0,
    reviewCount = 0,
    seller,
    badge,
    stock = 0,
  } = product;

  // ==========================================================
  // PRODUCT DETAILS
  // ==========================================================

  const handleProductClick = () => {
    if (!id) return;

    navigate(`/product/${id}`);
  };

  // ==========================================================
  // ADD TO CART
  // ==========================================================

  const handleAddToCart = (event) => {
    event.stopPropagation();

    if (stock === 0) return;

    if (onAddToCart) {
      onAddToCart(product);
    }
  };

  // ==========================================================
  // WISHLIST
  // ==========================================================

  const handleWishlist = (event) => {
    event.stopPropagation();

    if (onWishlist) {
      onWishlist(product);
    }
  };

  // ==========================================================
  // CARD
  // ==========================================================

  return (
    <article
      className="product-card"
      onClick={handleProductClick}
    >
      {/* ======================================================
          IMAGE SECTION
      ======================================================= */}

      <div className="product-card-image-wrapper">

        {badge && (
          <span className="product-card-badge">
            {badge}
          </span>
        )}

        {discount && (
          <span className="product-card-discount">
            {discount}% OFF
          </span>
        )}

        {/* Wishlist */}

        <button
          type="button"
          className={`product-card-wishlist ${
            isWishlisted ? "active" : ""
          }`}
          onClick={handleWishlist}
          aria-label={
            isWishlisted
              ? "Remove from wishlist"
              : "Add to wishlist"
          }
        >
          {isWishlisted ? "♥" : "♡"}
        </button>

        {/* Product Image */}

        <img
          src={image}
          alt={name}
          className="product-card-image"
          loading="lazy"
          onError={(event) => {
            event.currentTarget.src =
              "/images/products/default-product.png";
          }}
        />

      </div>

      {/* ======================================================
          PRODUCT INFORMATION
      ======================================================= */}

      <div className="product-card-content">

        {/* Product Name */}

        <h3 className="product-card-name">
          {name}
        </h3>

        {/* Seller */}

        {seller && (
          <p className="product-card-seller">
            Sold by {seller.name || seller}
          </p>
        )}

        {/* Rating */}

        <div className="product-card-rating">

          <span className="rating-star">
            ★
          </span>

          <span className="rating-value">
            {Number(rating).toFixed(1)}
          </span>

          <span className="review-count">
            ({reviewCount})
          </span>

        </div>

        {/* Price */}

        <div className="product-card-price">

          <span className="current-price">
            ₹{Number(price).toLocaleString("en-IN")}
          </span>

          {originalPrice &&
            Number(originalPrice) > Number(price) && (
              <span className="original-price">
                ₹
                {Number(originalPrice).toLocaleString(
                  "en-IN"
                )}
              </span>
            )}

        </div>

        {/* Stock */}

        <div className="product-card-stock">

          {stock > 0 ? (
            <span className="in-stock">
              In Stock
            </span>
          ) : (
            <span className="out-of-stock">
              Out of Stock
            </span>
          )}

        </div>

        {/* Add To Cart */}

        <button
          type="button"
          className="product-card-cart-button"
          disabled={stock === 0}
          onClick={handleAddToCart}
        >
          {stock === 0
            ? "Out of Stock"
            : "Add to Cart"}
        </button>

      </div>
    </article>
  );
};

export default ProductCard;

