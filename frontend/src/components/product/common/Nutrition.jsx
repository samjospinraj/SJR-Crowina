import React from "react";
import "../../../styles/product/Nutrition.css";

const Nutrition = ({ nutrition = {} }) => {
    if (
        !nutrition ||
        typeof nutrition !== "object" ||
        Object.keys(nutrition).length === 0
    ) {
        return null;
    }

    const formatLabel = (key) => {
        return key
            .replace(/([A-Z])/g, " $1")
            .replace(/^./, (char) => char.toUpperCase());
    };

    return (
        <div className="nutrition-section">

            <div className="nutrition-header">
                <h3>Nutritional Information</h3>

                {nutrition.servingSize && (
                    <span>
                        Serving Size: {nutrition.servingSize}
                    </span>
                )}
            </div>

            <div className="nutrition-table">

                {Object.entries(nutrition)
                    .filter(([key]) => key !== "servingSize")
                    .map(([key, value]) => (
                        <div
                            className="nutrition-row"
                            key={key}
                        >
                            <span className="nutrition-label">
                                {formatLabel(key)}
                            </span>

                            <strong className="nutrition-value">
                                {value || "—"}
                            </strong>
                        </div>
                    ))}

            </div>

            <p className="nutrition-note">
                Nutritional values are approximate and may
                vary depending on the product and serving.
            </p>

        </div>
    );
};

export default Nutrition;