import React, {
    useEffect,
    useState,
} from "react";

import {
    Link,
    useNavigate,
} from "react-router-dom";

import { useAuth } from "../../contexts/AuthContext";

import "../../styles/auth/Auth.css";
import "../../styles/auth/ForgotPassword.css";


const ForgotPassword = () => {

    const navigate = useNavigate();

    const {
        isLoggedIn,
    } = useAuth();


    // =====================================================
    // STATE
    // =====================================================

    const [email, setEmail] =
        useState("");

    const [error, setError] =
        useState("");

    const [success, setSuccess] =
        useState("");

    const [loading, setLoading] =
        useState(false);


    // =====================================================
    // BLOCK LOGGED-IN USER
    // =====================================================

    useEffect(() => {

        if (isLoggedIn) {

            navigate(
                "/",
                {
                    replace: true,
                }
            );

        }

    }, [
        isLoggedIn,
        navigate,
    ]);


    // =====================================================
    // EMAIL VALIDATION
    // =====================================================

    const validateEmail = (
        value
    ) => {

        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/
            .test(value);

    };


    // =====================================================
    // EMAIL CHANGE
    // =====================================================

    const handleEmailChange = (
        event
    ) => {

        setEmail(
            event.target.value
        );

        setError("");
        setSuccess("");

    };


    // =====================================================
    // CLEAR OLD RESET SESSION
    // =====================================================

    const clearOldResetSession = () => {

        sessionStorage.removeItem(
            "resetEmail"
        );

        sessionStorage.removeItem(
            "otpVerified"
        );

        sessionStorage.removeItem(
            "verifiedResetEmail"
        );

    };


    // =====================================================
    // CLEAR OLD AUTH OTP SESSIONS
    // =====================================================

    const clearOldOtpSessions = () => {

        localStorage.removeItem(
            "pendingLogin"
        );

        localStorage.removeItem(
            "pendingRegistration"
        );

        localStorage.removeItem(
            "verificationType"
        );

    };


    // =====================================================
    // GET REGISTERED USER
    // =====================================================

    const getRegisteredUser = () => {

        try {

            const storedUser =
                localStorage.getItem(
                    "registeredUser"
                );


            if (!storedUser) {

                return null;

            }


            return JSON.parse(
                storedUser
            );

        } catch (error) {

            console.error(
                "registeredUser parse error:",
                error
            );


            localStorage.removeItem(
                "registeredUser"
            );


            return null;

        }

    };


    // =====================================================
    // SUBMIT
    // =====================================================

    const handleSubmit = async (
        event
    ) => {

        event.preventDefault();


        if (loading) {

            return;

        }


        // =================================================
        // BLOCK LOGGED-IN USER
        // =================================================

        if (isLoggedIn) {

            navigate(
                "/",
                {
                    replace: true,
                }
            );

            return;

        }


        setError("");
        setSuccess("");


        // =================================================
        // CLEAN EMAIL
        // =================================================

        const cleanEmail =
            email
                .trim()
                .toLowerCase();


        // =================================================
        // EMAIL REQUIRED
        // =================================================

        if (!cleanEmail) {

            setError(
                "Please enter your email address."
            );

            return;

        }


        // =================================================
        // EMAIL FORMAT
        // =================================================

        if (
            !validateEmail(
                cleanEmail
            )
        ) {

            setError(
                "Please enter a valid email address."
            );

            return;

        }


        setLoading(true);


        try {

            // =================================================
            // GET REGISTERED USER
            // =================================================

            const registeredUser =
                getRegisteredUser();


            // =================================================
            // ACCOUNT NOT FOUND
            // =================================================

            if (!registeredUser) {

                throw new Error(
                    "No account found. Please create an account first."
                );

            }


            // =================================================
            // REGISTERED EMAIL
            // =================================================

            const registeredEmail =
                String(
                    registeredUser.email || ""
                )
                    .trim()
                    .toLowerCase();


            // =================================================
            // CHECK EMAIL
            // =================================================

            if (
                !registeredEmail ||
                registeredEmail !==
                    cleanEmail
            ) {

                throw new Error(
                    "No account found with this email address."
                );

            }


            // =================================================
            // CLEAR OLD OTP SESSIONS
            // =================================================

            clearOldOtpSessions();


            // =================================================
            // CLEAR OLD RESET SESSION
            // =================================================

            clearOldResetSession();


            // =================================================
            // SAVE RESET EMAIL
            // =================================================

            sessionStorage.setItem(
                "resetEmail",
                cleanEmail
            );


            // =================================================
            // SET RESET VERIFICATION TYPE
            // =================================================

            localStorage.setItem(
                "verificationType",
                "reset"
            );


            // =================================================
            // DEMO OTP DELAY
            // =================================================

            await new Promise(
                (resolve) =>
                    setTimeout(
                        resolve,
                        800
                    )
            );


            // =================================================
            // SUCCESS
            // =================================================

            setSuccess(
                "OTP has been sent to your email address."
            );


            // =================================================
            // GO TO OTP
            // =================================================

            setTimeout(() => {

                navigate(
                    "/verify-otp",
                    {
                        replace: true,

                        state: {
                            email:
                                cleanEmail,

                            verificationType:
                                "reset",
                        },
                    }
                );

            }, 500);


        } catch (error) {

            console.error(
                "Forgot password error:",
                error
            );


            setError(
                error.message ||
                "Something went wrong. Please try again."
            );


        } finally {

            setLoading(false);

        }

    };


    // =====================================================
    // DO NOT RENDER FOR LOGGED-IN USER
    // =====================================================

    if (isLoggedIn) {

        return null;

    }


    // =====================================================
    // RENDER
    // =====================================================

    return (

        <main className="auth-page forgot-password-page">

            <div className="container">

                <div className="row justify-content-center align-items-center min-vh-100">

                    <div className="col-12 col-sm-10 col-md-7 col-lg-5">

                        <div className="auth-card">


                            {/* =================================================
                                LOGO
                            ================================================= */}

                            <div className="auth-logo text-center mb-4">

                                <Link
                                    to="/"
                                    className="text-decoration-none"
                                >

                                    <img
                                        src="/images/sjr-crownia.png"
                                        alt="SJR CROWNIA"
                                        className="auth-logo-image"
                                    />

                                </Link>


                                <h1 className="auth-title mt-3">

                                    Forgot Password?

                                </h1>


                                <p className="auth-subtitle">

                                    Enter your registered
                                    email address and we'll
                                    send you an OTP to reset
                                    your password.

                                </p>

                            </div>


                            {/* =================================================
                                ERROR
                            ================================================= */}

                            {error && (

                                <div
                                    className="alert alert-danger"
                                    role="alert"
                                >

                                    <i className="bi bi-exclamation-circle me-2"></i>

                                    {error}

                                </div>

                            )}


                            {/* =================================================
                                SUCCESS
                            ================================================= */}

                            {success && (

                                <div
                                    className="alert alert-success"
                                    role="alert"
                                >

                                    <i className="bi bi-check-circle me-2"></i>

                                    {success}

                                </div>

                            )}


                            {/* =================================================
                                FORM
                            ================================================= */}

                            <form
                                onSubmit={
                                    handleSubmit
                                }
                                noValidate
                            >

                                <div className="mb-3">

                                    <label
                                        htmlFor="forgot-email"
                                        className="form-label"
                                    >

                                        Email Address

                                    </label>


                                    <div className="input-group">

                                        <span className="input-group-text">

                                            <i className="bi bi-envelope"></i>

                                        </span>


                                        <input
                                            id="forgot-email"
                                            type="email"
                                            name="email"
                                            className="form-control"
                                            placeholder="Enter your registered email"
                                            value={email}
                                            onChange={
                                                handleEmailChange
                                            }
                                            autoComplete="email"
                                            disabled={
                                                loading
                                            }
                                            required
                                        />

                                    </div>

                                </div>


                                {/* =================================================
                                    SEND OTP
                                ================================================= */}

                                <button
                                    type="submit"
                                    className="btn btn-primary w-100 auth-submit-button"
                                    disabled={
                                        loading
                                    }
                                >

                                    {loading ? (

                                        <>

                                            <span
                                                className="spinner-border spinner-border-sm me-2"
                                                role="status"
                                                aria-hidden="true"
                                            ></span>

                                            Sending OTP...

                                        </>

                                    ) : (

                                        <>

                                            <i className="bi bi-send me-2"></i>

                                            Send OTP

                                        </>

                                    )}

                                </button>

                            </form>


                            {/* =================================================
                                BACK TO LOGIN
                            ================================================= */}

                            <div className="text-center mt-4">

                                <Link
                                    to="/login"
                                    className="auth-back-link"
                                >

                                    <i className="bi bi-arrow-left me-2"></i>

                                    Back to Login

                                </Link>

                            </div>


                            {/* =================================================
                                REGISTER
                            ================================================= */}

                            <div className="text-center mt-3">

                                <span className="text-muted">

                                    Don't have an account?

                                </span>{" "}


                                <Link
                                    to="/register"
                                    className="auth-register-link"
                                >

                                    Create Account

                                </Link>

                            </div>


                            {/* =================================================
                                DEVELOPMENT OTP
                            ================================================= */}

                            <div className="alert alert-info mt-4 mb-0">

                                <div className="d-flex align-items-start">

                                    <i className="bi bi-info-circle me-2 mt-1"></i>


                                    <div>

                                        <strong>
                                            Development Mode
                                        </strong>

                                        <br />


                                        <span>

                                            Use OTP{" "}

                                            <strong>
                                                123456
                                            </strong>{" "}

                                            on the verification
                                            page.

                                        </span>

                                    </div>

                                </div>

                            </div>


                        </div>

                    </div>

                </div>

            </div>

        </main>

    );

};


export default ForgotPassword;