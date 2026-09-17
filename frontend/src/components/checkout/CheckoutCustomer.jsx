import React from "react";

import "../../styles/checkout/CheckoutCustomer.css";


const CheckoutCustomer = ({
    customer,
}) => {

    /* =====================================================
       NO CUSTOMER
    ===================================================== */

    if (
        !customer ||
        typeof customer !== "object"
    ) {
        return null;
    }


    /* =====================================================
       CUSTOMER TYPE
    ===================================================== */

    const customerType =
        String(
            customer?.type || ""
        )
            .trim()
            .toLowerCase();


    /*
        USER
        ----
        Logged-in account user

        GUEST
        -----
        OTP verified guest
    */

    const isAccountUser =
        customerType === "user" ||
        customer?.isLoggedIn === true ||
        customer?.verificationMethod === "auth";


    const isGuest =
        !isAccountUser;


    /* =====================================================
       CUSTOMER INFORMATION
    ===================================================== */

    const name =
        String(
            customer?.name ||
            customer?.fullName ||
            ""
        ).trim();


    const email =
        String(
            customer?.email ||
            ""
        ).trim();


    const phone =
        String(
            customer?.phone ||
            customer?.mobile ||
            customer?.phoneNumber ||
            ""
        ).trim();


    /* =====================================================
       DISPLAY VALUES
    ===================================================== */

    const displayName =
        name || "Not provided";


    const displayEmail =
        email || "Not provided";


    const displayPhone =
        phone || "Not provided";


    /* =====================================================
       VERIFICATION METHOD
    ===================================================== */

    const getVerificationMethod = () => {

        /*
            Logged-in user
        */

        if (isAccountUser) {
            return "auth";
        }


        const method =
            customer?.verificationMethod;


        /*
            String
        */

        if (
            typeof method === "string"
        ) {

            return method
                .trim()
                .toLowerCase();

        }


        /*
            Object
        */

        if (
            method &&
            typeof method === "object"
        ) {

            return String(
                method?.type ||
                method?.method ||
                method?.channel ||
                ""
            )
                .trim()
                .toLowerCase();

        }


        return "";

    };


    const verificationMethod =
        getVerificationMethod();


    /* =====================================================
       VERIFICATION LABEL
    ===================================================== */

    const getVerificationLabel = (
        method
    ) => {

        switch (
            String(method || "")
                .trim()
                .toLowerCase()
        ) {

            case "auth":
                return "Account Verified";

            case "email":
                return "Email OTP";

            case "sms":
                return "SMS OTP";

            case "phone":
                return "SMS OTP";

            case "whatsapp":
                return "WhatsApp OTP";

            case "telegram":
                return "Telegram OTP";

            default:
                return "Verified";

        }

    };


    const verificationLabel =
        getVerificationLabel(
            verificationMethod
        );


    /* =====================================================
       VERIFICATION ICON
    ===================================================== */

    const getVerificationIcon = (
        method
    ) => {

        switch (
            String(method || "")
                .trim()
                .toLowerCase()
        ) {

            case "auth":
                return "bi bi-person-check-fill";

            case "email":
                return "bi bi-envelope-check-fill";

            case "sms":
            case "phone":
                return "bi bi-phone-check-fill";

            case "whatsapp":
                return "bi bi-whatsapp";

            case "telegram":
                return "bi bi-telegram";

            default:
                return "bi bi-shield-check-fill";

        }

    };


    const verificationIcon =
        getVerificationIcon(
            verificationMethod
        );


    /* =====================================================
       VERIFIED STATUS
    ===================================================== */

    const isVerified =
        isAccountUser ||
        customer?.verified === true;


    /* =====================================================
       RENDER
    ===================================================== */

    return (

        <section
            className="checkout-customer"
            aria-labelledby="checkout-customer-title"
        >

            {/* =================================================
                HEADER
            ================================================= */}

            <div className="checkout-customer-header">

                <div className="checkout-customer-heading">

                    <div className="checkout-customer-title-icon">

                        <i
                            className="bi bi-person-vcard-fill"
                            aria-hidden="true"
                        />

                    </div>


                    <div>

                        <span className="checkout-customer-label">
                            CUSTOMER
                        </span>

                        <h2
                            id="checkout-customer-title"
                        >
                            Customer Information
                        </h2>

                        <p>
                            {isAccountUser
                                ? "Your account information"
                                : "Your verified contact information"}
                        </p>

                    </div>

                </div>


                {/* VERIFIED BADGE */}

                {isVerified && (

                    <span className="customer-verified">

                        <i
                            className="bi bi-check-circle-fill"
                            aria-hidden="true"
                        />

                        Verified

                    </span>

                )}

            </div>


            {/* =================================================
                CUSTOMER DETAILS
            ================================================= */}

            <div className="customer-grid">


                {/* NAME */}

                <div className="customer-field">

                    <span className="customer-field-label">

                        <i
                            className="bi bi-person-fill"
                            aria-hidden="true"
                        />

                        Name

                    </span>


                    <strong>
                        {displayName}
                    </strong>

                </div>


                {/* EMAIL */}

                <div className="customer-field">

                    <span className="customer-field-label">

                        <i
                            className="bi bi-envelope-fill"
                            aria-hidden="true"
                        />

                        Email

                    </span>


                    <strong className="customer-value-break">
                        {displayEmail}
                    </strong>

                </div>


                {/* PHONE */}

                <div className="customer-field">

                    <span className="customer-field-label">

                        <i
                            className="bi bi-telephone-fill"
                            aria-hidden="true"
                        />

                        Phone

                    </span>


                    <strong>
                        {displayPhone}
                    </strong>

                </div>


                {/* VERIFICATION */}

                <div className="customer-field">

                    <span className="customer-field-label">

                        <i
                            className={verificationIcon}
                            aria-hidden="true"
                        />

                        Verification

                    </span>


                    <strong>
                        {verificationLabel}
                    </strong>

                </div>

            </div>


            {/* =================================================
                ACCOUNT USER MESSAGE
            ================================================= */}

            {isAccountUser && (

                <div className="customer-account-info">

                    <div className="account-icon">

                        <i
                            className="bi bi-person-check-fill"
                            aria-hidden="true"
                        />

                    </div>


                    <div className="account-content">

                        <strong>
                            Account information verified
                        </strong>

                        <p>
                            Your customer information
                            was loaded from your account.
                        </p>

                    </div>

                </div>

            )}


            {/* =================================================
                GUEST USER MESSAGE
            ================================================= */}

            {isGuest && (

                <div className="customer-verification-info">

                    <div className="verification-icon">

                        <i
                            className={verificationIcon}
                            aria-hidden="true"
                        />

                    </div>


                    <div className="verification-content">

                        <strong>
                            Contact information verified
                        </strong>

                        <p>
                            Your contact information
                            was verified using{" "}

                            <b>
                                {verificationLabel}
                            </b>.
                        </p>

                    </div>

                </div>

            )}

        </section>

    );

};


export default CheckoutCustomer;