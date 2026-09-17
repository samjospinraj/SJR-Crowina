import React from "react";
import "../../../styles/product/ProductRating.css";

const ProductRating = ({
  rating = 0,
  reviewCount = 0,
  showCount = true,
  size = "medium",
}) => {
  const numericRating = Number(rating) || 0;

  // Keep rating between 0 and 5
  const safeRating = Math.min(Math.max(numericRating, 0), 5);

  const fullStars = Math.floor(safeRating);
  const hasHalfStar = safeRating % 1 >= 0.5;

  return (
    <div className={`product-rating product-rating-${size}`}>
      <div className="product-rating-stars" aria-label={`Rating ${safeRating} out of 5`}>
        {[1, 2, 3, 4, 5].map((star) => {
          let className = "rating-star";

          if (star <= fullStars) {
            className += " full";
          } else if (star === fullStars + 1 && hasHalfStar) {
            className += " half";
          } else {
            className += " empty";
          }

          return (
            <span key={star} className={className}>
              ★
            </span>
          );
        })}
      </div>

      <span className="product-rating-value">
        {safeRating.toFixed(1)}
      </span>

      {showCount && (
        <span className="product-review-count">
          ({reviewCount} {reviewCount === 1 ? "Review" : "Reviews"})
        </span>
      )}
    </div>
  );
};

export default ProductRating;