import React, {
    useEffect,
    useMemo,
    useState,
} from "react";

import "bootstrap-icons/font/bootstrap-icons.css";
import "../../styles/checkout/DeliveryOptions.css";


/* =====================================================
   DEFAULT DELIVERY OPTIONS
===================================================== */

const DEFAULT_DELIVERY_OPTIONS = [
    {
        id: "standard",
        title: "Standard Delivery",
        description: "Delivered within 2–4 business days.",
        estimatedTime: "2–4 business days",
        price: 0,
        icon: "bi bi-truck",
        badge: "Free",
    },
    {
        id: "express",
        title: "Express Delivery",
        description: "Get your order delivered faster.",
        estimatedTime: "1–2 business days",
        price: 80,
        icon: "bi bi-lightning-charge-fill",
        badge: "Fast",
    },
    {
        id: "same-day",
        title: "Same Day Delivery",
        description: "Order before the cutoff time.",
        estimatedTime: "Same day",
        price: 120,
        icon: "bi bi-bicycle",
        badge: "Today",
    },
];


/* =====================================================
   STORAGE
===================================================== */

const DELIVERY_STORAGE_KEY =
    "checkout_delivery_option";


/* =====================================================
   HELPERS
===================================================== */

const safeNumber = (value) => {
    const number = Number(value);

    return Number.isFinite(number)
        ? number
        : 0;
};


const formatPrice = (value) => {
    const price = Math.max(
        0,
        safeNumber(value)
    );

    if (price === 0) {
        return "FREE";
    }

    return `₹${price.toLocaleString(
        "en-IN",
        {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        }
    )}`;
};


const normalizeOption = (
    option,
    index
) => {
    if (!option) {
        return null;
    }

    return {
        id: String(
            option.id ??
            `delivery-${index}`
        ),

        title: String(
            option.title ||
            "Delivery"
        ),

        description: String(
            option.description ||
            ""
        ),

        estimatedTime: String(
            option.estimatedTime ||
            ""
        ),

        price: Math.max(
            0,
            safeNumber(option.price)
        ),

        icon:
            option.icon ||
            "bi bi-truck",

        badge:
            option.badge ||
            "",
    };
};


/* =====================================================
   COMPONENT
===================================================== */

const DeliveryOptions = ({
    address = null,
    customer = null,
    onContinue,
    onBack,
    deliveryOptions = [],
}) => {

    /* =================================================
       OPTIONS
    ================================================= */

    const options = useMemo(() => {
        const source =
            Array.isArray(deliveryOptions) &&
            deliveryOptions.length > 0
                ? deliveryOptions
                : DEFAULT_DELIVERY_OPTIONS;

        return source
            .map(normalizeOption)
            .filter(Boolean);
    }, [deliveryOptions]);


    /* =================================================
       STATE
    ================================================= */

    const [
        selectedDelivery,
        setSelectedDelivery,
    ] = useState("");

    const [
        error,
        setError,
    ] = useState("");

    const [
        loading,
        setLoading,
    ] = useState(false);


    /* =================================================
       LOAD SAVED OPTION
    ================================================= */

    useEffect(() => {
        if (!options.length) {
            setSelectedDelivery("");
            return;
        }

        let savedId = "";

        try {
            savedId =
                localStorage.getItem(
                    DELIVERY_STORAGE_KEY
                ) || "";
        } catch (storageError) {
            console.error(
                "Failed to load delivery option:",
                storageError
            );
        }

        const savedOption = options.find(
            (option) =>
                String(option.id) ===
                String(savedId)
        );

        setSelectedDelivery(
            savedOption
                ? String(savedOption.id)
                : String(options[0].id)
        );
    }, [options]);


    /* =================================================
       SELECTED OPTION
    ================================================= */

    const selectedOption = useMemo(() => {
        return (
            options.find(
                (option) =>
                    String(option.id) ===
                    String(selectedDelivery)
            ) || null
        );
    }, [
        options,
        selectedDelivery,
    ]);


    /* =================================================
       SELECT DELIVERY
    ================================================= */

    const handleDeliveryChange = (
        option
    ) => {
        if (
            loading ||
            !option?.id
        ) {
            return;
        }

        setSelectedDelivery(
            String(option.id)
        );

        setError("");
    };


    /* =================================================
       VALIDATE ADDRESS
    ================================================= */

    const validateAddress = () => {
        if (!address) {
            return {
                valid: false,
                message:
                    "Please complete the delivery address first.",
            };
        }

        const requiredFields = [
            "address",
            "city",
            "state",
            "pincode",
        ];

        for (
            const field of requiredFields
        ) {
            const value = String(
                address?.[field] || ""
            ).trim();

            if (!value) {
                return {
                    valid: false,
                    message:
                        "Please complete the delivery address.",
                };
            }
        }

        const pincode = String(
            address.pincode || ""
        ).trim();

        if (!/^\d{6}$/.test(pincode)) {
            return {
                valid: false,
                message:
                    "Pincode must contain exactly 6 digits.",
            };
        }

        return {
            valid: true,
            message: "",
        };
    };


    /* =================================================
       CONTINUE
    ================================================= */

    const handleContinue = () => {
        if (loading) {
            return;
        }

        setError("");

        if (
            typeof onContinue !==
            "function"
        ) {
            setError(
                "Unable to continue checkout."
            );
            return;
        }

        const addressValidation =
            validateAddress();

        if (!addressValidation.valid) {
            setError(
                addressValidation.message
            );
            return;
        }

        if (!selectedOption) {
            setError(
                "Please select a delivery option."
            );
            return;
        }

        try {
            setLoading(true);

            /* -----------------------------------------
               SAVE DELIVERY OPTION
            ----------------------------------------- */

            try {
                localStorage.setItem(
                    DELIVERY_STORAGE_KEY,
                    String(selectedOption.id)
                );
            } catch (storageError) {
                console.error(
                    "Failed to save delivery option:",
                    storageError
                );
            }

            /* -----------------------------------------
               CUSTOMER
            ----------------------------------------- */

            const customerType =
                customer?.type ||
                address?.customerType ||
                "guest";

            const customerId =
                customer?.userId ||
                customer?.id ||
                customer?._id ||
                address?.customerId ||
                null;

            /* -----------------------------------------
               DELIVERY DATA
            ----------------------------------------- */

            const deliveryData = {
                id: String(
                    selectedOption.id
                ),

                title:
                    selectedOption.title,

                description:
                    selectedOption.description,

                estimatedTime:
                    selectedOption.estimatedTime,

                price:
                    selectedOption.price,

                icon:
                    selectedOption.icon,

                badge:
                    selectedOption.badge,

                address: {
                    ...address,
                },

                customerType,

                customerId,

                selectedAt:
                    new Date().toISOString(),
            };

            onContinue(
                deliveryData
            );

        } catch (continueError) {
            console.error(
                "DeliveryOptions:",
                continueError
            );

            setError(
                "Unable to continue. Please try again."
            );
        } finally {
            setLoading(false);
        }
    };


    /* =================================================
       BACK
    ================================================= */

    const handleBack = () => {
        if (loading) {
            return;
        }

        setError("");

        if (
            typeof onBack ===
            "function"
        ) {
            onBack();
        }
    };


    /* =================================================
       RENDER
    ================================================= */

    return (
        <section
            className="delivery-options"
            aria-labelledby="delivery-options-title"
        >

            {/* =================================================
                HEADER
            ================================================= */}

            <header className="delivery-options-header">

                <div className="delivery-options-heading">

                    <span className="checkout-section-label">
                        STEP 3
                    </span>

                    <h2 id="delivery-options-title">
                        Delivery Options
                    </h2>

                    <p>
                        Choose how you want your
                        order delivered.
                    </p>

                </div>

                <div
                    className="delivery-options-header-icon"
                    aria-hidden="true"
                >
                    <i className="bi bi-truck" />
                </div>

            </header>


            {/* =================================================
                ADDRESS SUMMARY
            ================================================= */}

            {address && (
                <div className="delivery-address-summary">

                    <div className="delivery-summary-header">

                        <strong>
                            <i
                                className={
                                    address.addressType === "work"
                                        ? "bi bi-building"
                                        : "bi bi-house-fill"
                                }
                            />

                            {address.addressType === "work"
                                ? "Work"
                                : "Home"}
                        </strong>

                        <span className="delivery-summary-confirmed">
                            <i className="bi bi-check-circle-fill" />
                            Confirmed
                        </span>

                    </div>

                    <div className="delivery-summary-content">

                        {address.address && (
                            <p>
                                {address.address}
                            </p>
                        )}

                        {address.apartment && (
                            <p>
                                {address.apartment}
                            </p>
                        )}

                        <p>
                            {address.city}
                            {address.city &&
                                address.state &&
                                ", "}
                            {address.state}
                            {address.pincode &&
                                ` - ${address.pincode}`}
                        </p>

                        {address.landmark && (
                            <p className="delivery-summary-landmark">
                                <i className="bi bi-signpost-2" />
                                <span>
                                    Landmark:
                                </span>
                                {address.landmark}
                            </p>
                        )}

                    </div>
                </div>
            )}


            {/* =================================================
                DELIVERY OPTIONS
            ================================================= */}

            <div
                className="delivery-options-list"
                role="radiogroup"
                aria-label="Delivery options"
            >

                {options.length === 0 ? (
                    <div className="delivery-options-empty">

                        <i className="bi bi-truck" />

                        <strong>
                            No delivery options available
                        </strong>

                        <p>
                            Please try again later.
                        </p>

                    </div>
                ) : (
                    options.map((option) => {

                        const active =
                            String(option.id) ===
                            String(selectedDelivery);

                        return (
                            <button
                                key={option.id}
                                type="button"
                                role="radio"
                                aria-checked={active}
                                className={`delivery-option-card ${
                                    active
                                        ? "selected"
                                        : ""
                                }`}
                                onClick={() =>
                                    handleDeliveryChange(
                                        option
                                    )
                                }
                                disabled={loading}
                            >

                                <div className="delivery-option-left">

                                    <span className="delivery-option-icon">
                                        <i
                                            className={
                                                option.icon
                                            }
                                        />
                                    </span>

                                    <div className="delivery-option-information">

                                        <div className="delivery-option-title">

                                            <strong>
                                                {
                                                    option.title
                                                }
                                            </strong>

                                            {option.badge && (
                                                <span className="delivery-option-badge">
                                                    {
                                                        option.badge
                                                    }
                                                </span>
                                            )}

                                        </div>

                                        {option.description && (
                                            <p>
                                                {
                                                    option.description
                                                }
                                            </p>
                                        )}

                                        {option.estimatedTime && (
                                            <small>
                                                <i className="bi bi-clock" />
                                                {
                                                    option.estimatedTime
                                                }
                                            </small>
                                        )}

                                    </div>

                                </div>


                                <div className="delivery-option-right">

                                    <strong
                                        className={
                                            option.price === 0
                                                ? "free"
                                                : ""
                                        }
                                    >
                                        {
                                            formatPrice(
                                                option.price
                                            )
                                        }
                                    </strong>

                                    <span
                                        className={`delivery-radio ${
                                            active
                                                ? "checked"
                                                : ""
                                        }`}
                                        aria-hidden="true"
                                    >
                                        {active && (
                                            <i className="bi bi-check-lg" />
                                        )}
                                    </span>

                                </div>

                            </button>
                        );
                    })
                )}

            </div>


            {/* =================================================
                SELECTED SUMMARY
            ================================================= */}

            {selectedOption && (
                <div className="selected-delivery-summary">

                    <div className="selected-delivery-info">

                        <span>
                            Selected delivery
                        </span>

                        <strong>
                            {
                                selectedOption.title
                            }
                        </strong>

                    </div>

                    <strong className="selected-delivery-price">
                        {
                            formatPrice(
                                selectedOption.price
                            )
                        }
                    </strong>

                </div>
            )}


            {/* =================================================
                ERROR
            ================================================= */}

            {error && (
                <div
                    className="delivery-options-error"
                    role="alert"
                    aria-live="assertive"
                >
                    <i className="bi bi-exclamation-circle-fill" />

                    <span>
                        {error}
                    </span>
                </div>
            )}


            {/* =================================================
                ACTIONS
            ================================================= */}

            <div className="delivery-options-actions">

                <button
                    type="button"
                    className="delivery-options-back"
                    onClick={handleBack}
                    disabled={loading}
                >
                    <i className="bi bi-arrow-left" />
                    <span>Back</span>
                </button>

                <button
                    type="button"
                    className="delivery-options-continue"
                    onClick={handleContinue}
                    disabled={
                        loading ||
                        !selectedOption
                    }
                >

                    {loading ? (
                        <>
                            <span
                                className="delivery-spinner"
                                aria-hidden="true"
                            />

                            Processing...
                        </>
                    ) : (
                        <>
                            Continue to Payment

                            <i className="bi bi-arrow-right" />
                        </>
                    )}

                </button>

            </div>


            {/* =================================================
                SECURITY
            ================================================= */}

            <div className="delivery-security-note">

                <i className="bi bi-shield-check" />

                <span>
                    Delivery information is securely
                    saved for your order.
                </span>

            </div>

        </section>
    );
};


export default DeliveryOptions;