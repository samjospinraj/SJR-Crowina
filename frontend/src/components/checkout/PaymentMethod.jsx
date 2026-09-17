import React, {
    useEffect,
    useMemo,
    useState,
} from "react";

import "bootstrap-icons/font/bootstrap-icons.css";
import "../../styles/checkout/PaymentMethod.css";


/* =====================================================
   PAYMENT METHODS
===================================================== */

const PAYMENT_METHODS = [

    {
        id: "cod",
        icon: "bi bi-cash-stack",
        title: "Cash on Delivery",
        description:
            "Pay when your order arrives.",
        badge: "Popular",
    },

    {
        id: "upi",
        icon: "bi bi-phone",
        title: "UPI",
        description:
            "Pay securely using your UPI app.",
        badge: "Fast",
    },

    {
        id: "card",
        icon: "bi bi-credit-card-2-front",
        title: "Credit / Debit Card",
        description:
            "Pay using your credit or debit card.",
        badge: "",
    },

    {
        id: "netbanking",
        icon: "bi bi-bank",
        title: "Net Banking",
        description:
            "Pay securely through your bank.",
        badge: "",
    },

];


/* =====================================================
   STORAGE
===================================================== */

const PAYMENT_STORAGE_KEY =
    "sjr_crownia_payment_method";


/* =====================================================
   HELPERS
===================================================== */

const isValidPaymentMethod = (
    value
) => {

    return PAYMENT_METHODS.some(
        (item) =>
            item.id === value
    );

};


const getSavedPaymentMethod = () => {

    try {

        const saved =
            localStorage.getItem(
                PAYMENT_STORAGE_KEY
            );

        if (
            saved &&
            isValidPaymentMethod(saved)
        ) {

            return saved;

        }

    } catch (error) {

        console.error(
            "PaymentMethod: Unable to read saved payment:",
            error
        );

    }

    return "cod";

};


/* =====================================================
   COMPONENT
===================================================== */

const PaymentMethod = ({
    onContinue,
    onBack,
    selectedPayment = "",
    loading = false,
}) => {


    /* =================================================
       STATE
    ================================================= */

    const [
        method,
        setMethod,
    ] = useState(() => {

        if (
            selectedPayment &&
            isValidPaymentMethod(
                selectedPayment
            )
        ) {

            return selectedPayment;

        }

        return getSavedPaymentMethod();

    });


    const [
        error,
        setError,
    ] = useState("");


    /* =================================================
       SYNC PARENT PAYMENT
    ================================================= */

    useEffect(() => {

        if (
            selectedPayment &&
            isValidPaymentMethod(
                selectedPayment
            )
        ) {

            setMethod(
                selectedPayment
            );

        }

    }, [
        selectedPayment,
    ]);


    /* =================================================
       SELECTED METHOD
    ================================================= */

    const selectedMethod =
        useMemo(() => {

            return PAYMENT_METHODS.find(
                (item) =>
                    item.id === method
            ) || null;

        }, [
            method,
        ]);


    /* =================================================
       SELECT PAYMENT
    ================================================= */

    const handleSelect = (
        methodId
    ) => {

        if (loading) {
            return;
        }


        if (
            !isValidPaymentMethod(
                methodId
            )
        ) {

            return;

        }


        setMethod(
            methodId
        );

        setError("");

    };


    /* =================================================
       CONTINUE
    ================================================= */

    const handleContinue = () => {

        if (loading) {
            return;
        }


        setError("");


        /* ---------------------------------------------
           VALIDATE CALLBACK
        --------------------------------------------- */

        if (
            typeof onContinue !==
            "function"
        ) {

            setError(
                "Unable to continue checkout."
            );

            return;

        }


        /* ---------------------------------------------
           FIND PAYMENT
        --------------------------------------------- */

        const selected =
            PAYMENT_METHODS.find(
                (item) =>
                    item.id === method
            );


        if (!selected) {

            setError(
                "Please select a payment method."
            );

            return;

        }


        /* ---------------------------------------------
           SAVE PAYMENT
        --------------------------------------------- */

        try {

            localStorage.setItem(

                PAYMENT_STORAGE_KEY,

                selected.id

            );

        } catch (storageError) {

            console.error(
                "PaymentMethod: Unable to save payment method:",
                storageError
            );

        }


        /* ---------------------------------------------
           PAYMENT DATA
        --------------------------------------------- */

        const paymentData = {

            id:
                selected.id,

            method:
                selected.id,

            title:
                selected.title,

            description:
                selected.description,

            icon:
                selected.icon,

        };


        /* ---------------------------------------------
           CONTINUE
        --------------------------------------------- */

        onContinue(
            paymentData
        );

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
            className="payment-method"
            aria-labelledby="payment-method-title"
        >

            {/* =================================================
                HEADER
            ================================================= */}

            <header className="payment-header">

                <div className="payment-header-content">

                    <span className="checkout-section-label">
                        STEP 4
                    </span>


                    <h2
                        id="payment-method-title"
                    >
                        Payment Method
                    </h2>


                    <p>
                        Select how you want to
                        pay for your order.
                    </p>

                </div>


                <div
                    className="payment-header-icon"
                    aria-hidden="true"
                >

                    <i className="bi bi-wallet2" />

                </div>

            </header>


            {/* =================================================
                PAYMENT SECTION
            ================================================= */}

            <div className="payment-section">

                <div className="payment-section-heading">

                    <div>

                        <h3>
                            Choose Payment Method
                        </h3>

                        <p>
                            Select your preferred
                            payment option.
                        </p>

                    </div>


                    <span className="payment-count">

                        {PAYMENT_METHODS.length}

                        {" "}

                        Options

                    </span>

                </div>


                {/* =================================================
                    PAYMENT LIST
                ================================================= */}

                <div
                    className="payment-list"
                    role="radiogroup"
                    aria-label="Payment methods"
                >

                    {PAYMENT_METHODS.map(
                        (item) => {

                            const selected =
                                method ===
                                item.id;


                            return (

                                <button
                                    key={
                                        item.id
                                    }
                                    type="button"
                                    className={[
                                        "payment-card",
                                        selected
                                            ? "selected"
                                            : "",
                                    ]
                                        .filter(Boolean)
                                        .join(" ")}
                                    onClick={() =>
                                        handleSelect(
                                            item.id
                                        )
                                    }
                                    disabled={
                                        loading
                                    }
                                    role="radio"
                                    aria-checked={
                                        selected
                                    }
                                >

                                    {/* ICON */}

                                    <span
                                        className={[
                                            "payment-method-icon",
                                            selected
                                                ? "selected"
                                                : "",
                                        ]
                                            .filter(Boolean)
                                            .join(" ")}
                                    >

                                        <i
                                            className={
                                                item.icon
                                            }
                                            aria-hidden="true"
                                        />

                                    </span>


                                    {/* CONTENT */}

                                    <span className="payment-content">

                                        <span className="payment-title-row">

                                            <strong>
                                                {
                                                    item.title
                                                }
                                            </strong>


                                            {item.badge && (

                                                <span className="payment-badge">

                                                    {
                                                        item.badge
                                                    }

                                                </span>

                                            )}

                                        </span>


                                        <small>
                                            {
                                                item.description
                                            }
                                        </small>

                                    </span>


                                    {/* RADIO */}

                                    <span
                                        className={[
                                            "payment-radio",
                                            selected
                                                ? "selected"
                                                : "",
                                        ]
                                            .filter(Boolean)
                                            .join(" ")}
                                        aria-hidden="true"
                                    >

                                        {selected && (

                                            <i className="bi bi-check-lg" />

                                        )}

                                    </span>

                                </button>

                            );

                        }
                    )}

                </div>

            </div>


            {/* =================================================
                SELECTED PAYMENT
            ================================================= */}

            {selectedMethod && (

                <div className="selected-payment">

                    <div className="selected-payment-icon">

                        <i
                            className={
                                selectedMethod.icon
                            }
                        />

                    </div>


                    <div className="selected-payment-content">

                        <span>
                            Selected payment method
                        </span>

                        <strong>
                            {
                                selectedMethod.title
                            }
                        </strong>

                    </div>


                    <i
                        className="bi bi-check-circle-fill selected-payment-check"
                        aria-hidden="true"
                    />

                </div>

            )}


            {/* =================================================
                ERROR
            ================================================= */}

            {error && (

                <div
                    className="payment-error"
                    role="alert"
                    aria-live="assertive"
                >

                    <i
                        className="bi bi-exclamation-circle-fill"
                        aria-hidden="true"
                    />

                    <span>
                        {error}
                    </span>

                </div>

            )}


            {/* =================================================
                SECURITY
            ================================================= */}

            <div className="payment-security">

                <div
                    className="payment-security-icon"
                    aria-hidden="true"
                >

                    <i className="bi bi-shield-check" />

                </div>


                <div>

                    <strong>
                        Secure Payment
                    </strong>

                    <p>
                        Your payment information
                        is protected during checkout.
                    </p>

                </div>

            </div>


            {/* =================================================
                ACTIONS
            ================================================= */}

            <div className="payment-actions">

                <button
                    type="button"
                    className="payment-back"
                    onClick={
                        handleBack
                    }
                    disabled={
                        loading
                    }
                >

                    <i
                        className="bi bi-arrow-left"
                        aria-hidden="true"
                    />

                    <span>
                        Back
                    </span>

                </button>


                <button
                    type="button"
                    className="payment-continue"
                    onClick={
                        handleContinue
                    }
                    disabled={
                        loading ||
                        !selectedMethod
                    }
                >

                    {loading ? (

                        <>

                            <span
                                className="payment-spinner"
                                aria-hidden="true"
                            />

                            <span>
                                Processing...
                            </span>

                        </>

                    ) : (

                        <>

                            <span>
                                Continue to Review
                            </span>

                            <i
                                className="bi bi-arrow-right"
                                aria-hidden="true"
                            />

                        </>

                    )}

                </button>

            </div>


        </section>

    );

};


export default PaymentMethod;