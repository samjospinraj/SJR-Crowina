
import React from "react";
import { Link } from "react-router-dom";

const CartIcon = () => {
  return (
    <Link
      to="/cart"
      className="header-action"
      aria-label="Cart"
    >
      <span className="header-action-icon">🛒</span>

      <span className="header-action-label">
        Cart
      </span>

      <span className="header-action-count">
        0
      </span>
    </Link>
  );
};

export default CartIcon;

