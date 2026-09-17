
import React from "react";
import { Link } from "react-router-dom";

const WishlistIcon = () => {
  return (
    <Link
      to="/wishlist"
      className="header-action"
      aria-label="Wishlist"
    >
      <span className="header-action-icon">♡</span>

      <span className="header-action-label">
        Wishlist
      </span>

      <span className="header-action-count">
        0
      </span>
    </Link>
  );
};

export default WishlistIcon;

