
import React from "react";

const TopSellerCard = ({ seller }) => {
  return (
    <div className="top-seller-card">

      {/* Seller Image */}
      <div className="seller-image-wrapper">

        <img
          src={seller.logo}
          alt={seller.name}
          className="seller-logo"
        />

      </div>

      {/* Seller Information */}
      <div className="seller-info">

        <div className="seller-name-row">

          <h3>
            {seller.name}
          </h3>

          {seller.verified && (
            <span className="verified-badge">
              ✓
            </span>
          )}

        </div>

        <p className="seller-category">
          {seller.category}
        </p>

        <div className="seller-rating">
          <span>★</span>

          <strong>
            {seller.rating}
          </strong>

          <small>
            ({seller.reviews} reviews)
          </small>
        </div>

        <p className="seller-products">
          {seller.productCount} Products
        </p>

        <button className="visit-store-button">
          Visit Store
        </button>

      </div>

    </div>
  );
};

export default TopSellerCard;

