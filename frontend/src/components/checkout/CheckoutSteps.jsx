import React from "react";

import "bootstrap-icons/font/bootstrap-icons.css";
import "../../styles/checkout/CheckoutSteps.css";


const STEPS = [
    {
        id: "customer",
        number: 1,
        title: "Customer",
        icon: "bi-person-check",
    },
    {
        id: "delivery-address",
        number: 2,
        title: "Address",
        icon: "bi-geo-alt",
    },
    {
        id: "delivery-options",
        number: 3,
        title: "Delivery",
        icon: "bi-truck",
    },
    {
        id: "payment",
        number: 4,
        title: "Payment",
        icon: "bi-credit-card",
    },
    {
        id: "review",
        number: 5,
        title: "Review",
        icon: "bi-check2-circle",
    },
];


const CheckoutSteps = ({
    currentStep = "customer",
}) => {

    const currentIndex = Math.max(
        0,
        STEPS.findIndex(
            (step) =>
                step.id === currentStep
        )
    );


    return (
        <nav
            className="checkout-steps-wrapper"
            aria-label="Checkout progress"
        >

            <ol className="checkout-steps">

                {STEPS.map(
                    (step, index) => {

                        const isActive =
                            index === currentIndex;

                        const isCompleted =
                            index < currentIndex;

                        const isUpcoming =
                            index > currentIndex;


                        return (
                            <React.Fragment
                                key={step.id}
                            >

                                <li
                                    className={[
                                        "checkout-step",
                                        isActive
                                            ? "active"
                                            : "",
                                        isCompleted
                                            ? "completed"
                                            : "",
                                        isUpcoming
                                            ? "upcoming"
                                            : "",
                                    ]
                                        .filter(Boolean)
                                        .join(" ")}
                                    aria-current={
                                        isActive
                                            ? "step"
                                            : undefined
                                    }
                                >

                                    <div
                                        className="checkout-step-number"
                                        aria-hidden="true"
                                    >
                                        {isCompleted ? (
                                            <i className="bi bi-check-lg" />
                                        ) : (
                                            <i
                                                className={
                                                    `bi ${step.icon}`
                                                }
                                            />
                                        )}
                                    </div>


                                    <div className="checkout-step-content">

                                        <span className="checkout-step-number-label">
                                            Step {step.number}
                                        </span>

                                        <span className="checkout-step-title">
                                            {step.title}
                                        </span>

                                    </div>

                                </li>


                                {index <
                                    STEPS.length - 1 && (
                                    <div
                                        className={[
                                            "checkout-step-line",
                                            index < currentIndex
                                                ? "completed"
                                                : "",
                                        ]
                                            .filter(Boolean)
                                            .join(" ")}
                                        aria-hidden="true"
                                    >
                                        <span />
                                    </div>
                                )}

                            </React.Fragment>
                        );

                    }
                )}

            </ol>

        </nav>
    );
};


export default CheckoutSteps;