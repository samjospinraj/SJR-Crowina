import React from "react";
import { Link } from "react-router-dom";

import "../../styles/cart/EmptyCart.css";

const EmptyCart = () => {
    return (
        <section className="empty-cart">

            {/* ICON */}

            <div className="empty-cart-icon">
                🛒
            </div>

            {/* TITLE */}

            <h1>
                Your Cart is Empty
            </h1>

            {/* DESCRIPTION */}

            <p>
                Looks like you haven't added anything
                to your basket yet.
            </p>

            {/* BUTTON */}

            <Link
                to="/category"
                className="empty-cart-button"
            >
                Start Shopping
            </Link>

        </section>
    );
};

export default EmptyCart;