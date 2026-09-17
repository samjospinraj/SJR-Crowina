import React from "react";
import ProductCard from "./ProductCard";
import "../../styles/product/ProductGrid.css";

const ProductGrid = ({ products = [] }) => {
    const productList = Array.isArray(products)
        ? products.filter(Boolean)
        : [];

    if (productList.length === 0) {
        return (
            <div className="product-grid-empty">
                <h3>No Products Found</h3>

                <p>
                    There are no products available at the moment.
                </p>
            </div>
        );
    }

    return (
        <div className="product-grid">
            {productList.map((product, index) => (
                <ProductCard
                    key={product.id || `product-${index}`}
                    product={product}
                />
            ))}
        </div>
    );
};

export default ProductGrid;