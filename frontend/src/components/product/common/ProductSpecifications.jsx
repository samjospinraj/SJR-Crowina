import React from "react";
import "../../../styles/product/ProductSpecifications.css";

const ProductSpecifications = ({
    specifications = {},
}) => {
    if (
        !specifications ||
        typeof specifications !== "object" ||
        Object.keys(specifications).length === 0
    ) {
        return null;
    }

    const formatLabel = (key) => {
        return key
            .replace(/([A-Z])/g, " $1")
            .replace(/[-_]/g, " ")
            .replace(/^./, (char) =>
                char.toUpperCase()
            );
    };

    return (
        <div className="product-specifications">

            <div className="specifications-table">

                {Object.entries(specifications).map(
                    ([key, value]) => (
                        <div
                            className="specification-row"
                            key={key}
                        >
                            <span className="specification-label">
                                {formatLabel(key)}
                            </span>

                            <span className="specification-value">
                                {value !== null &&
                                value !== undefined &&
                                value !== ""
                                    ? String(value)
                                    : "—"}
                            </span>
                        </div>
                    )
                )}

            </div>

        </div>
    );
};

export default ProductSpecifications;