
import React, { useEffect, useState } from "react";
import "../../../styles/product/ProductTabs.css";

import Nutrition from "./Nutrition";
import ProductSpecifications from "./ProductSpecifications";

const ProductTabs = ({ product = {} }) => {
    const [activeTab, setActiveTab] =
        useState("description");

    /* =====================================================
       SAFE DATA
    ===================================================== */

    const ingredients =
        Array.isArray(product.ingredients)
            ? product.ingredients
            : [];

    const benefits =
        Array.isArray(product.benefits)
            ? product.benefits
            : [];

    const usage =
        Array.isArray(product.usage)
            ? product.usage
            : [];

    const reviews =
        Array.isArray(product.reviews)
            ? product.reviews
            : [];

    const specifications =
        product.specifications &&
        typeof product.specifications === "object"
            ? product.specifications
            : null;

    const nutrition =
        product.nutrition &&
        typeof product.nutrition === "object"
            ? product.nutrition
            : null;

    const shipping =
        product.shipping &&
        typeof product.shipping === "object"
            ? product.shipping
            : {};

    /* =====================================================
       TABS
    ===================================================== */

    const tabs = [
        {
            id: "description",
            label: "Description",
        },

        {
            id: "ingredients",
            label: "Ingredients",
        },

        {
            id: "benefits",
            label: "Benefits",
        },

        {
            id: "usage",
            label: "How to Use",
        },

        /* SHOW ONLY IF SPECIFICATIONS EXISTS */

        ...(specifications
            ? [
                  {
                      id: "specifications",
                      label: "Specifications",
                  },
              ]
            : []),

        /* SHOW ONLY IF NUTRITION EXISTS */

        ...(nutrition
            ? [
                  {
                      id: "nutrition",
                      label: "Nutrition",
                  },
              ]
            : []),

        {
            id: "reviews",
            label: `Reviews (${
                product.reviewCount ||
                reviews.length
            })`,
        },

        {
            id: "shipping",
            label: "Shipping",
        },
    ];

    /* =====================================================
       IF PRODUCT DATA CHANGES
       RESET INVALID ACTIVE TAB
    ===================================================== */

    useEffect(() => {
        const activeTabExists = tabs.some(
            (tab) => tab.id === activeTab
        );

        if (!activeTabExists) {
            setActiveTab("description");
        }
    }, [
        product.id,
        specifications,
        nutrition,
        activeTab,
    ]);

    /* =====================================================
       RENDER TAB CONTENT
    ===================================================== */

    const renderContent = () => {
        switch (activeTab) {

            /* =================================================
               DESCRIPTION
            ================================================= */

            case "description":
                return (
                    <div className="product-tab-content">

                        <h3>
                            Product Description
                        </h3>

                        <p>
                            {product.description ||
                                "Quality product from a trusted seller."}
                        </p>

                    </div>
                );

            /* =================================================
               INGREDIENTS
            ================================================= */

            case "ingredients":
                return (
                    <div className="product-tab-content">

                        <h3>
                            Ingredients
                        </h3>

                        {ingredients.length > 0 ? (
                            <ul>
                                {ingredients.map(
                                    (
                                        ingredient,
                                        index
                                    ) => (
                                        <li
                                            key={index}
                                        >
                                            {ingredient}
                                        </li>
                                    )
                                )}
                            </ul>
                        ) : (
                            <p>
                                Ingredient information
                                is not available.
                            </p>
                        )}

                    </div>
                );

            /* =================================================
               BENEFITS
            ================================================= */

            case "benefits":
                return (
                    <div className="product-tab-content">

                        <h3>
                            Benefits
                        </h3>

                        {benefits.length > 0 ? (
                            <ul>
                                {benefits.map(
                                    (
                                        benefit,
                                        index
                                    ) => (
                                        <li
                                            key={index}
                                        >
                                            {benefit}
                                        </li>
                                    )
                                )}
                            </ul>
                        ) : (
                            <p>
                                Benefits information
                                is not available.
                            </p>
                        )}

                    </div>
                );

            /* =================================================
               USAGE
            ================================================= */

            case "usage":
                return (
                    <div className="product-tab-content">

                        <h3>
                            How to Use
                        </h3>

                        {usage.length > 0 ? (
                            <ol>
                                {usage.map(
                                    (
                                        step,
                                        index
                                    ) => (
                                        <li
                                            key={index}
                                        >
                                            {step}
                                        </li>
                                    )
                                )}
                            </ol>
                        ) : (
                            <p>
                                Usage instructions
                                are not available.
                            </p>
                        )}

                    </div>
                );

            /* =================================================
               SPECIFICATIONS
            ================================================= */

            case "specifications":
                return specifications ? (
                    <div className="product-tab-content">

                        <h3>
                            Product Specifications
                        </h3>

                        <ProductSpecifications
                            specifications={
                                specifications
                            }
                        />

                    </div>
                ) : null;

            /* =================================================
               NUTRITION
            ================================================= */

            case "nutrition":
                return nutrition ? (
                    <div className="product-tab-content">

                        <h3>
                            Nutritional Information
                        </h3>

                        <Nutrition
                            nutrition={nutrition}
                        />

                    </div>
                ) : null;

            /* =================================================
               REVIEWS
            ================================================= */

            case "reviews":
                return (
                    <div className="product-tab-content">

                        <h3>
                            Customer Reviews
                        </h3>

                        {reviews.length > 0 ? (
                            <div className="tab-reviews">

                                {reviews.map(
                                    (review) => {

                                        const rating = Math.min(
                                            5,
                                            Math.max(
                                                0,
                                                Number(
                                                    review.rating
                                                ) || 0
                                            )
                                        );

                                        return (
                                            <div
                                                className="tab-review-card"
                                                key={
                                                    review.id
                                                }
                                            >

                                                <div className="review-header">

                                                    <strong>
                                                        {
                                                            review.userName ||
                                                            "Customer"
                                                        }
                                                    </strong>

                                                    {review.verified && (
                                                        <span className="verified-review">
                                                            ✓ Verified
                                                        </span>
                                                    )}

                                                </div>

                                                <div className="review-stars">

                                                    {"★".repeat(
                                                        rating
                                                    )}

                                                    {"☆".repeat(
                                                        5 - rating
                                                    )}

                                                </div>

                                                {review.title && (
                                                    <h4>
                                                        {
                                                            review.title
                                                        }
                                                    </h4>
                                                )}

                                                <p>
                                                    {
                                                        review.comment ||
                                                        "No comment provided."
                                                    }
                                                </p>

                                                {review.date && (
                                                    <small>
                                                        {
                                                            review.date
                                                        }
                                                    </small>
                                                )}

                                            </div>
                                        );
                                    }
                                )}

                            </div>
                        ) : (
                            <p>
                                No reviews available.
                            </p>
                        )}

                    </div>
                );

            /* =================================================
               SHIPPING
            ================================================= */

            case "shipping":
                return (
                    <div className="product-tab-content">

                        <h3>
                            Shipping Information
                        </h3>

                        <ul>

                            <li>
                                <strong>
                                    Delivery:
                                </strong>{" "}
                                {shipping.delivery ||
                                    "Standard delivery"}
                            </li>

                            <li>
                                <strong>
                                    Free Shipping:
                                </strong>{" "}
                                {shipping.freeShipping
                                    ? "Yes"
                                    : "No"}
                            </li>

                            <li>
                                <strong>
                                    Return Policy:
                                </strong>{" "}
                                {shipping.returnPolicy ||
                                    "Standard return policy"}
                            </li>

                        </ul>

                    </div>
                );

            default:
                return null;
        }
    };

    /* =====================================================
       RENDER
    ===================================================== */

    return (
        <section className="product-tabs-section">

            {/* =================================================
               TAB HEADER
            ================================================= */}

            <div className="product-tabs">

                {tabs.map((tab) => (
                    <button
                        key={tab.id}
                        type="button"
                        className={`product-tab ${
                            activeTab === tab.id
                                ? "active"
                                : ""
                        }`}
                        onClick={() =>
                            setActiveTab(tab.id)
                        }
                    >
                        {tab.label}
                    </button>
                ))}

            </div>

            {/* =================================================
               TAB CONTENT
            ================================================= */}

            <div className="product-tab-panel">

                {renderContent()}

            </div>

        </section>
    );
};

export default ProductTabs;

