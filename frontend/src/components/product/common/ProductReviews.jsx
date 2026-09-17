import React from "react";
import "../../../styles/product/ProductReviews.css";

const ProductReviews = ({
  reviews = [],
  reviewCount = 0,
}) => {
  if (!reviews || reviews.length === 0) {
    return (
      <div className="product-reviews">
        <div className="reviews-header">
          <h3>Customer Reviews</h3>
          <span>{reviewCount} Reviews</span>
        </div>

        <div className="reviews-empty">
          <div className="reviews-empty-icon">★</div>

          <h4>No reviews yet</h4>

          <p>
            Be the first customer to review this product.
          </p>
        </div>
      </div>
    );
  }

  return (
    <section className="product-reviews">

      {/* Header */}
      <div className="reviews-header">
        <div>
          <h3>Customer Reviews</h3>

          <span>
            {reviewCount || reviews.length}{" "}
            {reviewCount === 1 ? "Review" : "Reviews"}
          </span>
        </div>
      </div>

      {/* Review List */}
      <div className="review-list">

        {reviews.map((review) => (
          <article
            className="review-item"
            key={review.id}
          >

            {/* User */}
            <div className="review-user">

              <div className="review-avatar">
                {review.userImage ? (
                  <img
                    src={review.userImage}
                    alt={review.userName}
                  />
                ) : (
                  review.userName?.charAt(0).toUpperCase()
                )}
              </div>

              <div className="review-user-info">

                <h4>
                  {review.userName}
                </h4>

                {review.verified && (
                  <span className="verified-review">
                    ✓ Verified Purchase
                  </span>
                )}

              </div>

            </div>

            {/* Rating */}
            <div className="review-rating">

              {"★".repeat(
                Math.min(Math.max(Math.round(review.rating || 0), 0), 5)
              )}

              <span>
                {Number(review.rating || 0).toFixed(1)}
              </span>

            </div>

            {/* Review Title */}
            {review.title && (
              <h4 className="review-title">
                {review.title}
              </h4>
            )}

            {/* Review Text */}
            <p className="review-comment">
              {review.comment}
            </p>

            {/* Review Date */}
            {review.date && (
              <span className="review-date">
                {review.date}
              </span>
            )}

          </article>
        ))}

      </div>
    </section>
  );
};

export default ProductReviews;