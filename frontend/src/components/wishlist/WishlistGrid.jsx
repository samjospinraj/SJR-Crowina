import React from "react";

import WishlistItem from "./WishlistItem";

import "../../styles/wishlist/WishlistGrid.css";

const WishlistGrid = ({
    products = [],
    onMoveToCart,
}) => {
    /* =====================================================
       SAFE PRODUCTS
    ===================================================== */

    const safeProducts = Array.isArray(products)
        ? products.filter(
              (product) => product?.id
          )
        : [];

    /* =====================================================
       EMPTY CHECK
    ===================================================== */

    if (safeProducts.length === 0) {
        return null;
    }

    /* =====================================================
       ADD TO CART
    ===================================================== */

    const handleAddToCart = (product) => {
        if (
            typeof onMoveToCart ===
            "function"
        ) {
            onMoveToCart(product);
        }
    };

    /* =====================================================
       RENDER
    ===================================================== */

    return (
        <section
            className="wishlist-grid"
            aria-label="Wishlist products"
        >
            {safeProducts.map(
                (product, index) => {
                    const variant = String(
                        product.variant || ""
                    ).trim();

                    return (
                        <div
                            key={`${product.id}-${variant}-${index}`}
                            className="wishlist-grid-item"
                            style={{
                                animationDelay: `${index * 0.08}s`,
                            }}
                        >
                            <WishlistItem
                                item={product}
                                onAddToCart={handleAddToCart}
                            />
                        </div>
                    );
                }
            )}
        </section>
    );
};

export default WishlistGrid;