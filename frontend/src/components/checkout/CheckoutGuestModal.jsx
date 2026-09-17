import React, {
    useCallback,
    useEffect,
    useState,
} from "react";

import VerificationMethod from "./VerificationMethod";
import OtpVerification from "./OtpVerification";

import {
    validateGuestCustomer,
} from "../../utils/checkout/checkoutValidation";

import {
    sendVerificationCode,
    verifyVerificationCode,
} from "../../utils/checkout/otpService";

import {
    getGuestCheckoutData,
    saveGuestCheckoutData,
    clearGuestCheckoutData,
} from "../../utils/checkout/checkoutStorage";

import "bootstrap-icons/font/bootstrap-icons.css";
import "../../styles/checkout/CheckoutGuestModal.css";


/* =====================================================
   INITIAL FORM DATA
===================================================== */

const INITIAL_FORM_DATA = {
    name: "",
    email: "",
    phone: "",
    whatsapp: "",
    telegramId: "",
};


/* =====================================================
   DEFAULT VERIFICATION METHOD
===================================================== */

const DEFAULT_METHOD = "sms";


/* =====================================================
   CHECKOUT GUEST MODAL
===================================================== */

const CheckoutGuestModal = ({
    onVerified,
    onClose,
    onLogin,
    onRegister,
}) => {

    /* =================================================
       FORM
    ================================================= */

    const [
        formData,
        setFormData,
    ] = useState({
        ...INITIAL_FORM_DATA,
    });


    /* =================================================
       EXISTING GUEST
    ================================================= */

    const [
        existingGuest,
        setExistingGuest,
    ] = useState(null);

    const [
        checkingGuest,
        setCheckingGuest,
    ] = useState(true);


    /* =================================================
       VERIFICATION METHOD
    ================================================= */

    const [
        verificationMethod,
        setVerificationMethod,
    ] = useState(DEFAULT_METHOD);


    /* =================================================
       OTP
    ================================================= */

    const [
        otpSent,
        setOtpSent,
    ] = useState(false);

    const [
        otpIdentifier,
        setOtpIdentifier,
    ] = useState("");


    /* =================================================
       LOADING
    ================================================= */

    const [
        loading,
        setLoading,
    ] = useState(false);


    /* =================================================
       ERROR
    ================================================= */

    const [
        error,
        setError,
    ] = useState("");


    /* =================================================
       SUCCESS MESSAGE
    ================================================= */

    const [
        message,
        setMessage,
    ] = useState("");


    /* =================================================
       METHOD LABEL
    ================================================= */

    const getMethodLabel = useCallback(() => {

        const labels = {
            email: "Email",
            sms: "SMS",
            whatsapp: "WhatsApp",
            telegram: "Telegram",
        };

        return (
            labels[verificationMethod] ||
            "Verification"
        );

    }, [
        verificationMethod,
    ]);


    /* =================================================
       LOAD EXISTING VERIFIED GUEST
    ================================================= */

    useEffect(() => {

        let mounted = true;

        const loadGuest = () => {

            try {

                const guest =
                    getGuestCheckoutData();


                if (
                    guest &&
                    guest.type === "guest" &&
                    guest.guestProfileId &&
                    guest.verified === true
                ) {

                    if (!mounted) {
                        return;
                    }


                    setExistingGuest(
                        guest
                    );


                    setFormData({
                        name:
                            guest.name || "",

                        email:
                            guest.email || "",

                        phone:
                            guest.phone || "",

                        whatsapp:
                            guest.whatsapp || "",

                        telegramId:
                            guest.telegramId || "",
                    });


                    setVerificationMethod(
                        guest.verificationMethod ||
                        DEFAULT_METHOD
                    );

                }

            } catch (loadError) {

                console.error(
                    "CheckoutGuestModal: Failed to load guest",
                    loadError
                );

            } finally {

                if (mounted) {

                    setCheckingGuest(
                        false
                    );

                }

            }

        };


        loadGuest();


        return () => {

            mounted = false;

        };

    }, []);


    /* =================================================
       ESCAPE KEY
    ================================================= */

    useEffect(() => {

        const handleKeyDown = (
            event
        ) => {

            if (
                event.key === "Escape" &&
                !loading
            ) {

                onClose?.();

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
        onClose,
    ]);


    /* =================================================
       INPUT CHANGE
    ================================================= */

    const handleChange = useCallback(
        (event) => {

            const {
                name,
                value,
            } = event.target;


            let updatedValue = value;


            /* NAME */

            if (name === "name") {

                updatedValue =
                    value
                        .replace(
                            /\s+/g,
                            " "
                        )
                        .slice(
                            0,
                            80
                        );

            }


            /* EMAIL */

            if (name === "email") {

                updatedValue =
                    value
                        .trim()
                        .toLowerCase()
                        .slice(
                            0,
                            100
                        );

            }


            /* PHONE */

            if (
                name === "phone" ||
                name === "whatsapp"
            ) {

                updatedValue =
                    value
                        .replace(
                            /\D/g,
                            ""
                        )
                        .slice(
                            0,
                            10
                        );

            }


            /* TELEGRAM */

            if (
                name === "telegramId"
            ) {

                updatedValue =
                    value
                        .replace(
                            /\s/g,
                            ""
                        )
                        .slice(
                            0,
                            32
                        );

            }


            setFormData(
                (previous) => ({
                    ...previous,
                    [name]: updatedValue,
                })
            );


            setError("");
            setMessage("");

        },
        []
    );


    /* =================================================
       GET OTP IDENTIFIER
    ================================================= */

    const getIdentifier = useCallback(() => {

        switch (
            verificationMethod
        ) {

            case "email":

                return (
                    formData.email
                        .trim()
                        .toLowerCase()
                );


            case "sms":

                return (
                    formData.phone
                        .trim()
                );


            case "whatsapp":

                return (
                    formData.whatsapp
                        .trim() ||
                    formData.phone
                        .trim()
                );


            case "telegram":

                return (
                    formData.telegramId
                        .trim()
                );


            default:

                return "";

        }

    }, [
        verificationMethod,
        formData,
    ]);


    /* =================================================
       VALIDATE CUSTOMER
    ================================================= */

    const validateCustomer = useCallback(() => {

        const validation =
            validateGuestCustomer({

                ...formData,

                requireVerification:
                    false,

            });


        if (
            !validation ||
            validation.valid !== true
        ) {

            setError(
                validation?.message ||
                "Please enter valid customer information."
            );

            return false;

        }


        const identifier =
            getIdentifier();


        if (!identifier) {

            setError(
                `Please enter your ${getMethodLabel()} details.`
            );

            return false;

        }


        return true;

    }, [
        formData,
        getIdentifier,
        getMethodLabel,
    ]);


    /* =================================================
       CHANGE VERIFICATION METHOD
    ================================================= */

    const handleMethodChange = useCallback(
        (method) => {

            if (loading) {
                return;
            }


            const normalizedMethod =
                String(
                    method || DEFAULT_METHOD
                )
                    .trim()
                    .toLowerCase();


            setVerificationMethod(
                normalizedMethod
            );


            setOtpSent(false);

            setOtpIdentifier("");

            setError("");

            setMessage("");

        },
        [
            loading,
        ]
    );


    /* =================================================
       SEND OTP
    ================================================= */

    const handleSendOtp = useCallback(
        async () => {

            if (loading) {
                return;
            }


            setError("");
            setMessage("");


            /* VALIDATE */

            if (!validateCustomer()) {
                return;
            }


            const identifier =
                getIdentifier();


            if (!identifier) {

                setError(
                    "Verification contact information is missing."
                );

                return;

            }


            try {

                setLoading(true);


                const result =
                    await sendVerificationCode({

                        method:
                            verificationMethod,

                        identifier,

                        email:
                            formData.email
                                .trim()
                                .toLowerCase(),

                        phone:
                            formData.phone
                                .trim(),

                        whatsapp:
                            formData.whatsapp
                                .trim() ||
                            formData.phone
                                .trim(),

                        telegramId:
                            formData.telegramId
                                .trim(),

                    });


                if (
                    !result ||
                    result.success !== true
                ) {

                    setError(
                        result?.message ||
                        "Unable to send verification code."
                    );

                    return;

                }


                /*
                 * Store the exact identifier
                 * that received the OTP.
                 */

                setOtpIdentifier(
                    identifier
                );


                setOtpSent(
                    true
                );


                setMessage(
                    result.message ||
                    `Verification code sent via ${getMethodLabel()}.`
                );

            } catch (sendError) {

                console.error(
                    "CheckoutGuestModal: Send OTP error",
                    sendError
                );


                setError(
                    "Failed to send verification code. Please try again."
                );

            } finally {

                setLoading(false);

            }

        },
        [
            loading,
            validateCustomer,
            getIdentifier,
            verificationMethod,
            formData,
            getMethodLabel,
        ]
    );


    /* =================================================
       VERIFY OTP
    ================================================= */

    const handleVerifyOtp = useCallback(
        async (otp) => {

            if (loading) {
                return;
            }


            const cleanOtp =
                String(
                    otp || ""
                ).replace(
                    /\D/g,
                    ""
                );


            if (
                !/^\d{6}$/.test(
                    cleanOtp
                )
            ) {

                setError(
                    "Please enter a valid 6-digit OTP."
                );

                return;

            }


            /*
             * IMPORTANT:
             * Use the original OTP identifier.
             */

            const identifier =
                otpIdentifier;


            if (!identifier) {

                setError(
                    "Verification contact information is missing."
                );

                return;

            }


            setError("");
            setMessage("");


            try {

                setLoading(true);


                const result =
                    await verifyVerificationCode({

                        method:
                            verificationMethod,

                        identifier,

                        otp:
                            cleanOtp,

                    });


                if (
                    !result ||
                    result.success !== true
                ) {

                    setError(
                        result?.message ||
                        "Invalid verification code."
                    );

                    return;

                }


                /* =====================================
                   CREATE VERIFIED GUEST
                ===================================== */

                const guestCustomer = {

                    type:
                        "guest",

                    name:
                        formData.name
                            .trim(),

                    email:
                        formData.email
                            .trim()
                            .toLowerCase(),

                    phone:
                        formData.phone
                            .trim(),

                    whatsapp:
                        formData.whatsapp
                            .trim(),

                    telegramId:
                        formData.telegramId
                            .trim(),

                    verificationMethod:
                        verificationMethod,

                    verifiedIdentifier:
                        identifier,

                    verified:
                        true,

                    verifiedAt:
                        new Date()
                            .toISOString(),

                };


                /* =====================================
                   SAVE
                ===================================== */

                const saved =
                    saveGuestCheckoutData(
                        guestCustomer
                    );


                if (!saved) {

                    setError(
                        "Unable to save guest information."
                    );

                    return;

                }


                /* =====================================
                   UPDATE STATE
                ===================================== */

                setExistingGuest(
                    saved
                );

                setOtpSent(
                    false
                );

                setOtpIdentifier(
                    ""
                );

                setMessage(
                    "Verification successful."
                );


                /* =====================================
                   CONTINUE CHECKOUT
                ===================================== */

                window.setTimeout(
                    () => {

                        onVerified?.(
                            saved
                        );

                    },
                    250
                );

            } catch (verifyError) {

                console.error(
                    "CheckoutGuestModal: Verify OTP error",
                    verifyError
                );


                setError(
                    "OTP verification failed. Please try again."
                );

            } finally {

                setLoading(false);

            }

        },
        [
            loading,
            otpIdentifier,
            verificationMethod,
            formData,
            onVerified,
        ]
    );


    /* =================================================
       CONTINUE EXISTING GUEST
    ================================================= */

    const handleContinueExistingGuest =
        useCallback(() => {

            if (
                !existingGuest ||
                loading
            ) {
                return;
            }


            onVerified?.(
                existingGuest
            );

        }, [
            existingGuest,
            loading,
            onVerified,
        ]);


    /* =================================================
       USE DIFFERENT DETAILS
    ================================================= */

    const handleUseDifferent =
        useCallback(() => {

            if (loading) {
                return;
            }


            clearGuestCheckoutData();


            setExistingGuest(
                null
            );


            setFormData({
                ...INITIAL_FORM_DATA,
            });


            setVerificationMethod(
                DEFAULT_METHOD
            );


            setOtpSent(false);

            setOtpIdentifier("");

            setError("");

            setMessage("");

        }, [
            loading,
        ]);


    /* =================================================
       CHANGE INFORMATION DURING OTP
    ================================================= */

    const handleChangeInformation =
        useCallback(() => {

            if (loading) {
                return;
            }


            setOtpSent(false);

            setOtpIdentifier("");

            setError("");

            setMessage("");

        }, [
            loading,
        ]);


    /* =================================================
       LOGIN
    ================================================= */

    const handleLogin = useCallback(() => {

        if (loading) {
            return;
        }


        if (
            typeof onLogin ===
            "function"
        ) {

            onLogin();

            return;

        }


        onClose?.();

    }, [
        loading,
        onLogin,
        onClose,
    ]);


    /* =================================================
       REGISTER
    ================================================= */

    const handleRegister = useCallback(() => {

        if (loading) {
            return;
        }


        if (
            typeof onRegister ===
            "function"
        ) {

            onRegister();

            return;

        }


        onClose?.();

    }, [
        loading,
        onRegister,
        onClose,
    ]);


    /* =================================================
       CLOSE
    ================================================= */

    const handleClose = useCallback(() => {

        if (loading) {
            return;
        }


        onClose?.();

    }, [
        loading,
        onClose,
    ]);


    /* =================================================
       OVERLAY CLICK
    ================================================= */

    const handleOverlayClick = (
        event
    ) => {

        if (
            event.target ===
            event.currentTarget
        ) {

            handleClose();

        }

    };


    /* =================================================
       LOADING SCREEN
    ================================================= */

    if (checkingGuest) {

        return (

            <div
                className="checkout-modal-overlay"
            >

                <div
                    className="checkout-guest-modal checkout-loading-modal"
                    role="dialog"
                    aria-modal="true"
                    aria-label="Loading guest information"
                >

                    <span
                        className="checkout-spinner"
                        aria-hidden="true"
                    />

                    <p>
                        Checking guest information...
                    </p>

                </div>

            </div>

        );

    }


    /* =================================================
       EXISTING VERIFIED GUEST
    ================================================= */

    if (existingGuest) {

        return (

            <div
                className="checkout-modal-overlay"
                onMouseDown={
                    handleOverlayClick
                }
            >

                <div
                    className="checkout-guest-modal existing-guest-modal"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="existing-guest-title"
                    onMouseDown={(event) =>
                        event.stopPropagation()
                    }
                >

                    {/* CLOSE */}

                    <button
                        type="button"
                        className="checkout-modal-close"
                        onClick={
                            handleClose
                        }
                        disabled={
                            loading
                        }
                        aria-label="Close guest checkout"
                    >

                        <i className="bi bi-x-lg" />

                    </button>


                    {/* HEADER */}

                    <div className="guest-header">

                        <div className="guest-icon guest-icon-success">

                            <i className="bi bi-person-check-fill" />

                        </div>


                        <h2 id="existing-guest-title">
                            Welcome Back
                        </h2>


                        <p>
                            Your guest information
                            has already been verified.
                        </p>

                    </div>


                    {/* CUSTOMER */}

                    <div className="saved-guest-card">

                        <div className="saved-guest-row">

                            <span>
                                <i className="bi bi-person" />
                                Name
                            </span>

                            <strong>
                                {existingGuest.name ||
                                    "Not provided"}
                            </strong>

                        </div>


                        <div className="saved-guest-row">

                            <span>
                                <i className="bi bi-envelope" />
                                Email
                            </span>

                            <strong>
                                {existingGuest.email ||
                                    "Not provided"}
                            </strong>

                        </div>


                        <div className="saved-guest-row">

                            <span>
                                <i className="bi bi-telephone" />
                                Phone
                            </span>

                            <strong>
                                {existingGuest.phone ||
                                    "Not provided"}
                            </strong>

                        </div>


                        {existingGuest.whatsapp && (

                            <div className="saved-guest-row">

                                <span>
                                    <i className="bi bi-whatsapp" />
                                    WhatsApp
                                </span>

                                <strong>
                                    {
                                        existingGuest.whatsapp
                                    }
                                </strong>

                            </div>

                        )}


                        {existingGuest.telegramId && (

                            <div className="saved-guest-row">

                                <span>
                                    <i className="bi bi-telegram" />
                                    Telegram
                                </span>

                                <strong>
                                    {
                                        existingGuest.telegramId
                                    }
                                </strong>

                            </div>

                        )}

                    </div>


                    {/* VERIFIED INFO */}

                    <div className="guest-info-message">

                        <i className="bi bi-shield-check" />

                        <div>

                            <strong>
                                Verified Guest
                            </strong>

                            <p>
                                Continue with your
                                saved information or
                                enter different details.
                            </p>

                        </div>

                    </div>


                    {/* CONTINUE */}

                    <button
                        type="button"
                        className="checkout-send-otp-btn"
                        onClick={
                            handleContinueExistingGuest
                        }
                        disabled={
                            loading
                        }
                    >

                        <i className="bi bi-arrow-right-circle" />

                        Continue as{" "}
                        {
                            existingGuest.name ||
                            "Guest"
                        }

                    </button>


                    {/* DIFFERENT */}

                    <button
                        type="button"
                        className="checkout-change-btn"
                        onClick={
                            handleUseDifferent
                        }
                        disabled={
                            loading
                        }
                    >

                        <i className="bi bi-arrow-repeat" />

                        Use Different Details

                    </button>


                    {/* ACCOUNT ACTIONS */}

                    <div className="guest-account-actions">

                        <button
                            type="button"
                            className="guest-login-btn"
                            onClick={
                                handleLogin
                            }
                            disabled={
                                loading
                            }
                        >

                            <i className="bi bi-box-arrow-in-right" />

                            Login

                        </button>


                        <button
                            type="button"
                            className="guest-register-btn"
                            onClick={
                                handleRegister
                            }
                            disabled={
                                loading
                            }
                        >

                            <i className="bi bi-person-plus" />

                            Register

                        </button>

                    </div>

                </div>

            </div>

        );

    }


    /* =================================================
       NEW GUEST CHECKOUT
    ================================================= */

    return (

        <div
            className="checkout-modal-overlay"
            onMouseDown={
                handleOverlayClick
            }
        >

            <div
                className="checkout-guest-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="guest-checkout-title"
                onMouseDown={(event) =>
                    event.stopPropagation()
                }
            >

                {/* CLOSE */}

                <button
                    type="button"
                    className="checkout-modal-close"
                    onClick={
                        handleClose
                    }
                    disabled={
                        loading
                    }
                    aria-label="Close guest checkout"
                >

                    <i className="bi bi-x-lg" />

                </button>


                {/* =================================================
                    CUSTOMER FORM
                ================================================= */}

                {!otpSent && (

                    <>

                        <div className="guest-header">

                            <div className="guest-icon">

                                <i className="bi bi-person-plus-fill" />

                            </div>


                            <h2 id="guest-checkout-title">
                                Guest Checkout
                            </h2>


                            <p>
                                Enter your details and
                                verify your contact
                                information.
                            </p>

                        </div>


                        {/* NAME */}

                        <div className="checkout-form-group">

                            <label htmlFor="guest-name">
                                Full Name
                            </label>

                            <input
                                id="guest-name"
                                type="text"
                                name="name"
                                value={
                                    formData.name
                                }
                                onChange={
                                    handleChange
                                }
                                placeholder="Enter your full name"
                                autoComplete="name"
                                disabled={
                                    loading
                                }
                            />

                        </div>


                        {/* EMAIL */}

                        <div className="checkout-form-group">

                            <label htmlFor="guest-email">
                                Email
                            </label>

                            <input
                                id="guest-email"
                                type="email"
                                name="email"
                                value={
                                    formData.email
                                }
                                onChange={
                                    handleChange
                                }
                                placeholder="example@gmail.com"
                                autoComplete="email"
                                disabled={
                                    loading
                                }
                            />

                        </div>


                        {/* PHONE */}

                        <div className="checkout-form-group">

                            <label htmlFor="guest-phone">
                                Phone
                            </label>

                            <input
                                id="guest-phone"
                                type="tel"
                                name="phone"
                                value={
                                    formData.phone
                                }
                                onChange={
                                    handleChange
                                }
                                placeholder="9876543210"
                                maxLength={10}
                                autoComplete="tel"
                                inputMode="numeric"
                                disabled={
                                    loading
                                }
                            />

                        </div>


                        {/* WHATSAPP */}

                        <div className="checkout-form-group">

                            <label htmlFor="guest-whatsapp">

                                WhatsApp

                                <span>
                                    {" "}(
                                    Optional
                                    )
                                </span>

                            </label>

                            <input
                                id="guest-whatsapp"
                                type="tel"
                                name="whatsapp"
                                value={
                                    formData.whatsapp
                                }
                                onChange={
                                    handleChange
                                }
                                placeholder="9876543210"
                                maxLength={10}
                                inputMode="numeric"
                                disabled={
                                    loading
                                }
                            />

                        </div>


                        {/* TELEGRAM */}

                        <div className="checkout-form-group">

                            <label htmlFor="guest-telegram">

                                Telegram

                                <span>
                                    {" "}(
                                    Optional
                                    )
                                </span>

                            </label>

                            <input
                                id="guest-telegram"
                                type="text"
                                name="telegramId"
                                value={
                                    formData.telegramId
                                }
                                onChange={
                                    handleChange
                                }
                                placeholder="@username"
                                autoComplete="off"
                                disabled={
                                    loading
                                }
                            />

                        </div>


                        {/* VERIFICATION */}

                        <VerificationMethod
                            value={
                                verificationMethod
                            }
                            onChange={
                                handleMethodChange
                            }
                            disabled={
                                loading
                            }
                        />


                        {/* ERROR */}

                        {error && (

                            <div
                                className="checkout-error"
                                role="alert"
                            >

                                <i className="bi bi-exclamation-circle-fill" />

                                <span>
                                    {error}
                                </span>

                            </div>

                        )}


                        {/* MESSAGE */}

                        {message && (

                            <div
                                className="checkout-success"
                                role="status"
                            >

                                <i className="bi bi-check-circle-fill" />

                                <span>
                                    {message}
                                </span>

                            </div>

                        )}


                        {/* SEND OTP */}

                        <button
                            type="button"
                            className="checkout-send-otp-btn"
                            onClick={
                                handleSendOtp
                            }
                            disabled={
                                loading
                            }
                        >

                            {loading ? (

                                <>

                                    <span
                                        className="checkout-spinner"
                                        aria-hidden="true"
                                    />

                                    Sending...

                                </>

                            ) : (

                                <>

                                    <i className="bi bi-shield-lock" />

                                    Send Verification Code

                                </>

                            )}

                        </button>

                    </>

                )}


                {/* =================================================
                    OTP
                ================================================= */}

                {otpSent && (

                    <>

                        <div className="otp-screen-header">

                            <div className="otp-screen-icon">

                                <i className="bi bi-shield-check" />

                            </div>


                            <h2>
                                Verify Your Contact
                            </h2>


                            <p>

                                Enter the 6-digit
                                verification code sent
                                via{" "}

                                <strong>
                                    {getMethodLabel()}
                                </strong>

                            </p>


                            <span className="otp-identifier">

                                {otpIdentifier}

                            </span>

                        </div>


                        <OtpVerification
                            method={
                                verificationMethod
                            }
                            identifier={
                                otpIdentifier
                            }
                            loading={
                                loading
                            }
                            onVerify={
                                handleVerifyOtp
                            }
                            onResend={
                                handleSendOtp
                            }
                        />


                        {/* ERROR */}

                        {error && (

                            <div
                                className="checkout-error"
                                role="alert"
                            >

                                <i className="bi bi-exclamation-circle-fill" />

                                <span>
                                    {error}
                                </span>

                            </div>

                        )}


                        {/* SUCCESS */}

                        {message && (

                            <div
                                className="checkout-success"
                                role="status"
                            >

                                <i className="bi bi-check-circle-fill" />

                                <span>
                                    {message}
                                </span>

                            </div>

                        )}


                        {/* CHANGE */}

                        <button
                            type="button"
                            className="checkout-change-btn"
                            onClick={
                                handleChangeInformation
                            }
                            disabled={
                                loading
                            }
                        >

                            <i className="bi bi-arrow-left" />

                            Change Information

                        </button>

                    </>

                )}

            </div>

        </div>

    );

};


export default CheckoutGuestModal;