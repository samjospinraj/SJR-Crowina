import React, {
    useEffect,
    useState,
} from "react";

import {
    isValidEmail,
    isValidPhone,
    normalizeUserCustomer,
} from "../../utils/checkout/checkoutValidation";

import "bootstrap-icons/font/bootstrap-icons.css";
import "../../styles/checkout/CheckoutUserModal.css";


const EMPTY_USER = {
    id: "",
    name: "",
    email: "",
    phone: "",
    whatsapp: "",
    telegramId: "",
};


const CheckoutUserModal = ({
    user,
    onVerified,
    onClose,
}) => {

    const [
        userData,
        setUserData,
    ] = useState(EMPTY_USER);


    const [
        error,
        setError,
    ] = useState("");


    const [
        loading,
        setLoading,
    ] = useState(false);


    /* =================================================
       LOAD USER
    ================================================= */

    useEffect(() => {

        if (!user) {

            setUserData(EMPTY_USER);
            setError("");

            return;

        }


        setUserData({

            id:
                user.id ||
                user._id ||
                "",

            name:
                user.name ||
                user.fullName ||
                "",

            email:
                user.email ||
                "",

            phone:
                user.phone ||
                user.mobile ||
                user.phoneNumber ||
                "",

            whatsapp:
                user.whatsapp ||
                user.whatsappNumber ||
                "",

            telegramId:
                user.telegramId ||
                user.telegramUsername ||
                "",

        });


        setError("");

    }, [user]);


    /* =================================================
       CLEAN VALUES
    ================================================= */

    const userId =
        String(
            userData.id || ""
        ).trim();


    const name =
        String(
            userData.name || ""
        ).trim();


    const email =
        String(
            userData.email || ""
        )
            .trim()
            .toLowerCase();


    const phone =
        String(
            userData.phone || ""
        ).trim();


    /* =================================================
       CLOSE
    ================================================= */

    const handleClose = () => {

        if (loading) {
            return;
        }


        onClose?.();

    };


    /* =================================================
       ESCAPE
    ================================================= */

    useEffect(() => {

        if (!user) {
            return;
        }


        const handleKeyDown =
            (event) => {

                if (
                    event.key ===
                    "Escape"
                ) {

                    handleClose();

                }

            };


        document.addEventListener(
            "keydown",
            handleKeyDown
        );


        return () => {

            document.removeEventListener(
                "keydown",
                handleKeyDown
            );

        };

    }, [
        loading,
        user,
    ]);


    /* =================================================
       VALIDATE
    ================================================= */

    const validateUser = () => {

        if (!user || !userId) {

            return {
                valid: false,
                message:
                    "Unable to load your account information.",
            };

        }


        if (!name) {

            return {
                valid: false,
                message:
                    "Your account name is missing.",
            };

        }


        if (!email) {

            return {
                valid: false,
                message:
                    "Your account email is missing.",
            };

        }


        if (!isValidEmail(email)) {

            return {
                valid: false,
                message:
                    "Your account email address is invalid.",
            };

        }


        if (!phone) {

            return {
                valid: false,
                message:
                    "Your account phone number is missing.",
            };

        }


        if (!isValidPhone(phone)) {

            return {
                valid: false,
                message:
                    "Your account phone number is invalid.",
            };

        }


        return {
            valid: true,
            message: "",
        };

    };


    /* =================================================
       VERIFY
    ================================================= */

    const handleVerify =
        async () => {

            if (loading) {
                return;
            }


            setError("");


            const validation =
                validateUser();


            if (!validation.valid) {

                setError(
                    validation.message
                );

                return;

            }


            if (
                typeof onVerified !==
                "function"
            ) {

                setError(
                    "Unable to continue checkout."
                );

                return;

            }


            try {

                setLoading(true);


                const customerData =
                    normalizeUserCustomer({

                        ...user,

                        id:
                            userData.id,

                        name:
                            userData.name,

                        email:
                            userData.email,

                        phone:
                            userData.phone,

                        whatsapp:
                            userData.whatsapp,

                        telegramId:
                            userData.telegramId,

                    });


                const verifiedCustomer = {

                    ...customerData,

                    verified: true,

                    verificationMethod:
                        "account",

                    verifiedIdentifier:
                        customerData.email,

                    verifiedAt:
                        new Date().toISOString(),

                };


                await onVerified(
                    verifiedCustomer
                );


            } catch (verificationError) {

                console.error(
                    "CheckoutUserModal:",
                    verificationError
                );


                setError(
                    "Unable to continue checkout. Please try again."
                );

                setLoading(false);

            }

        };


    /* =================================================
       OVERLAY
    ================================================= */

    const handleOverlayClick =
        (event) => {

            if (
                event.target ===
                event.currentTarget
            ) {

                handleClose();

            }

        };


    /* =================================================
       NO USER
    ================================================= */

    if (!user) {

        return (
            <div
                className="checkout-modal-overlay"
                onMouseDown={
                    handleOverlayClick
                }
            >

                <div
                    className="checkout-user-modal"
                    role="dialog"
                    aria-modal="true"
                >

                    <button
                        type="button"
                        className="checkout-modal-close"
                        onClick={handleClose}
                    >
                        <i className="bi bi-x-lg" />
                    </button>


                    <div className="user-modal-header">

                        <div className="user-modal-icon error">
                            <i className="bi bi-person-x-fill" />
                        </div>

                        <h2>
                            Account Information
                        </h2>

                        <p>
                            We could not load your
                            account information.
                        </p>

                    </div>


                    <div
                        className="checkout-user-error"
                        role="alert"
                    >
                        <i className="bi bi-exclamation-circle-fill" />

                        <span>
                            Please close this window
                            and try again.
                        </span>

                    </div>


                    <button
                        type="button"
                        className="checkout-verify-btn"
                        onClick={handleClose}
                    >
                        Close
                    </button>

                </div>

            </div>
        );

    }


    /* =================================================
       MAIN
    ================================================= */

    return (
        <div
            className="checkout-modal-overlay"
            onMouseDown={
                handleOverlayClick
            }
        >

            <div
                className="checkout-user-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="checkout-user-title"
                onMouseDown={(event) =>
                    event.stopPropagation()
                }
            >

                {/* CLOSE */}

                <button
                    type="button"
                    className="checkout-modal-close"
                    onClick={handleClose}
                    disabled={loading}
                    aria-label="Close"
                >
                    <i className="bi bi-x-lg" />
                </button>


                {/* HEADER */}

                <div className="user-modal-header">

                    <div className="user-modal-icon">

                        <i className="bi bi-person-check-fill" />

                    </div>


                    <h2 id="checkout-user-title">
                        Welcome Back
                    </h2>


                    <p>
                        Confirm your account information
                        to continue checkout.
                    </p>

                </div>


                {/* VERIFIED */}

                <div className="user-verified-badge">

                    <i className="bi bi-shield-check" />

                    <span>
                        Account Verified
                    </span>

                </div>


                {/* USER INFORMATION */}

                <div className="user-information-box">

                    <UserInfo
                        icon="bi-person-fill"
                        label="Name"
                        value={name}
                    />


                    <UserInfo
                        icon="bi-envelope-fill"
                        label="Email"
                        value={email}
                        breakValue
                    />


                    <UserInfo
                        icon="bi-telephone-fill"
                        label="Phone"
                        value={phone}
                    />


                    {userData.whatsapp && (
                        <UserInfo
                            icon="bi-whatsapp"
                            label="WhatsApp"
                            value={
                                userData.whatsapp
                            }
                        />
                    )}


                    {userData.telegramId && (
                        <UserInfo
                            icon="bi-telegram"
                            label="Telegram"
                            value={
                                userData.telegramId
                            }
                        />
                    )}

                </div>


                {/* READONLY */}

                <div className="readonly-message">

                    <div className="readonly-icon">

                        <i className="bi bi-lock-fill" />

                    </div>


                    <div>

                        <strong>
                            Account information
                        </strong>

                        <p>
                            These details come directly
                            from your verified account
                            and are used for this order.
                        </p>

                    </div>

                </div>


                {/* ERROR */}

                {error && (
                    <div
                        className="checkout-user-error"
                        role="alert"
                    >

                        <i className="bi bi-exclamation-circle-fill" />

                        <span>
                            {error}
                        </span>

                    </div>
                )}


                {/* CONTINUE */}

                <button
                    type="button"
                    className="checkout-verify-btn"
                    onClick={handleVerify}
                    disabled={loading}
                >

                    {loading ? (
                        <>
                            <span className="checkout-button-spinner" />
                            Continuing...
                        </>
                    ) : (
                        <>
                            <i className="bi bi-arrow-right-circle-fill" />
                            Continue to Checkout
                        </>
                    )}

                </button>


                {/* FOOTER */}

                <p className="user-modal-footer">

                    <i className="bi bi-shield-lock-fill" />

                    Your account information is securely
                    used for this order.

                </p>

            </div>

        </div>
    );
};


/* =====================================================
   USER INFO
===================================================== */

const UserInfo = ({
    icon,
    label,
    value,
    breakValue = false,
}) => (

    <div className="user-info-row">

        <div className="user-info-label">

            <span className="user-info-icon">

                <i
                    className={`bi ${icon}`}
                    aria-hidden="true"
                />

            </span>

            <span>
                {label}
            </span>

        </div>


        <strong
            className={
                breakValue
                    ? "user-info-value-break"
                    : ""
            }
        >
            {value || "Not available"}
        </strong>

    </div>
);


export default CheckoutUserModal;