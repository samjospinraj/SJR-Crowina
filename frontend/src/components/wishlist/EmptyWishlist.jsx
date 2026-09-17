import React from "react";
import { Link } from "react-router-dom";

import "../../styles/wishlist/EmptyWishlist.css";

const EmptyWishlist = () => {
    return (
        <section className="empty-wishlist">
            {/* ICON */}

            <div className="empty-wishlist__icon">
                <i className="bi bi-heart" />
            </div>

            {/* TITLE */}

            <h1 className="empty-wishlist__title">
                Your Wishlist is Empty
            </h1>

            {/* DESCRIPTION */}

            <p className="empty-wishlist__text">
                Save your favorite products to your wishlist and shop them anytime.
            </p>

            {/* BUTTON */}

            <Link
                to="/"
                className="empty-wishlist__button"
            >
                <i className="bi bi-bag" />
                <span>Start Shopping</span>
            </Link>
        </section>
    );
};

export default EmptyWishlist;