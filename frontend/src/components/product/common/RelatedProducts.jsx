import React from "react";
import { Link } from "react-router-dom";
import ProductCard from "../../../components/product/ProductCard";

import "../../../styles/product/RelatedProducts.css";

const RelatedProducts = ({
    products = [],
    currentProductId = "",
    limit = 4,
}) => {
    const relatedProducts = Array.isArray(products)
        ? products
              .filter(Boolean)
              .filter(
                  (product) =>
                      product.id !== currentProductId
              )
              .slice(0, limit)
        : [];

    if (relatedProducts.length === 0) {
        return null;
    }

    return (
        <section className="related-products">

            {/* ====================================================
               HEADER
            ==================================================== */}

            <div className="related-products-header">

                <div>
                    <span className="related-products-label">
                        You May Also Like
                    </span>

                    <h2>
                        Related Products
                    </h2>
                </div>

                <Link
                    to="/category/all"
                    className="related-products-view-all"
                >
                    View All
                </Link>

            </div>

            {/* ====================================================
               PRODUCTS
            ==================================================== */}

            <div className="related-products-grid">

                {relatedProducts.map(
                    (product, index) => (
                        <ProductCard
                            key={
                                product.id ||
                                `related-${index}`
                            }
                            product={product}
                        />
                    )
                )}

            </div>

        </section>
    );
};

export default RelatedProducts;