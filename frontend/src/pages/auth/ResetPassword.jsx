import React, {
    useEffect,
    useState,
} from "react";

import {
    Link,
    useNavigate,
} from "react-router-dom";

import "../../styles/auth/Auth.css";
import "../../styles/auth/ResetPassword.css";


const ResetPassword = () => {

    const navigate =
        useNavigate();


    /* =====================================================
       STATE
    ===================================================== */

    const [email, setEmail] =
        useState("");

    const [password, setPassword] =
        useState("");

    const [confirmPassword, setConfirmPassword] =
        useState("");

    const [showPassword, setShowPassword] =
        useState(false);

    const [showConfirmPassword, setShowConfirmPassword] =
        useState(false);

    const [error, setError] =
        useState("");

    const [success, setSuccess] =
        useState("");

    const [loading, setLoading] =
        useState(false);

    const [passwordStrength, setPasswordStrength] =
        useState({
            score: 0,
            text: "Enter password",
        });


    /* =====================================================
       GET RESET SESSION
    ===================================================== */

    const getResetSession = () => {

        const verificationType =
            localStorage.getItem(
                "verificationType"
            );

        const otpVerified =
            sessionStorage.getItem(
                "otpVerified"
            );

        const verifiedResetEmail =
            sessionStorage.getItem(
                "verifiedResetEmail"
            );

        const resetEmail =
            sessionStorage.getItem(
                "resetEmail"
            );


        return {
            verificationType,
            otpVerified,
            verifiedResetEmail,
            resetEmail,
        };

    };


    /* =====================================================
       CLEAR RESET SESSION
    ===================================================== */

    const clearResetSession = () => {

        sessionStorage.removeItem(
            "resetEmail"
        );

        sessionStorage.removeItem(
            "otpVerified"
        );

        sessionStorage.removeItem(
            "verifiedResetEmail"
        );

        localStorage.removeItem(
            "verificationType"
        );

    };


    /* =====================================================
       CHECK OTP VERIFICATION
    ===================================================== */

    useEffect(() => {

        const {
            verificationType,
            otpVerified,
            verifiedResetEmail,
            resetEmail,
        } = getResetSession();


        /* -------------------------------------------------
           CHECK RESET FLOW
        ------------------------------------------------- */

        if (
            verificationType !== "reset" ||
            otpVerified !== "true" ||
            !verifiedResetEmail ||
            !resetEmail
        ) {

            navigate(
                "/forgot-password",
                {
                    replace: true,
                }
            );

            return;

        }


        /* -------------------------------------------------
           NORMALIZE EMAIL
        ------------------------------------------------- */

        const cleanVerifiedEmail =
            String(
                verifiedResetEmail
            )
                .trim()
                .toLowerCase();


        const cleanResetEmail =
            String(
                resetEmail
            )
                .trim()
                .toLowerCase();


        /* -------------------------------------------------
           EMAIL MUST MATCH
        ------------------------------------------------- */

        if (
            cleanVerifiedEmail !==
            cleanResetEmail
        ) {

            clearResetSession();

            navigate(
                "/forgot-password",
                {
                    replace: true,
                }
            );

            return;

        }


        setEmail(
            cleanVerifiedEmail
        );

    }, [navigate]);


    /* =====================================================
       PASSWORD STRENGTH
    ===================================================== */

    useEffect(() => {

        if (!password) {

            setPasswordStrength({
                score: 0,
                text: "Enter password",
            });

            return;

        }


        let score = 0;


        /* Minimum 8 characters */

        if (
            password.length >= 8
        ) {

            score++;

        }


        /* Lowercase */

        if (
            /[a-z]/.test(password)
        ) {

            score++;

        }


        /* Uppercase */

        if (
            /[A-Z]/.test(password)
        ) {

            score++;

        }


        /* Number */

        if (
            /[0-9]/.test(password)
        ) {

            score++;

        }


        /* Special character */

        if (
            /[^A-Za-z0-9]/.test(password)
        ) {

            score++;

        }


        let text =
            "Very Weak";


        if (score === 2) {

            text = "Weak";

        } else if (score === 3) {

            text = "Medium";

        } else if (score === 4) {

            text = "Strong";

        } else if (score === 5) {

            text = "Very Strong";

        }


        setPasswordStrength({
            score,
            text,
        });

    }, [password]);


    /* =====================================================
       PASSWORD CHANGE
    ===================================================== */

    const handlePasswordChange = (
        event
    ) => {

        setPassword(
            event.target.value
        );

        setError("");
        setSuccess("");

    };


    /* =====================================================
       CONFIRM PASSWORD CHANGE
    ===================================================== */

    const handleConfirmPasswordChange = (
        event
    ) => {

        setConfirmPassword(
            event.target.value
        );

        setError("");
        setSuccess("");

    };


    /* =====================================================
       VALIDATE PASSWORD
    ===================================================== */

    const validatePassword = () => {

        if (!password) {

            return (
                "Please enter a new password."
            );

        }


        if (
            password.length < 8
        ) {

            return (
                "Password must contain at least 8 characters."
            );

        }


        if (
            !/[A-Z]/.test(password)
        ) {

            return (
                "Password must contain at least one uppercase letter."
            );

        }


        if (
            !/[a-z]/.test(password)
        ) {

            return (
                "Password must contain at least one lowercase letter."
            );

        }


        if (
            !/[0-9]/.test(password)
        ) {

            return (
                "Password must contain at least one number."
            );

        }


        if (
            !/[^A-Za-z0-9]/.test(password)
        ) {

            return (
                "Password must contain at least one special character."
            );

        }


        if (!confirmPassword) {

            return (
                "Please confirm your new password."
            );

        }


        if (
            password !==
            confirmPassword
        ) {

            return (
                "Passwords do not match."
            );

        }


        return "";

    };


    /* =====================================================
       RESET PASSWORD
    ===================================================== */

    const handleSubmit = async (
        event
    ) => {

        event.preventDefault();


        if (loading) {

            return;

        }


        setError("");
        setSuccess("");


        /* -------------------------------------------------
           VALIDATE PASSWORD
        ------------------------------------------------- */

        const validationError =
            validatePassword();


        if (validationError) {

            setError(
                validationError
            );

            return;

        }


        /* -------------------------------------------------
           GET RESET SESSION
        ------------------------------------------------- */

        const {
            verificationType,
            otpVerified,
            verifiedResetEmail,
            resetEmail,
        } = getResetSession();


        /* -------------------------------------------------
           CHECK SESSION
        ------------------------------------------------- */

        if (
            verificationType !== "reset" ||
            otpVerified !== "true" ||
            !verifiedResetEmail ||
            !resetEmail
        ) {

            setError(
                "Your OTP verification session has expired. Please request a new OTP."
            );

            return;

        }


        /* -------------------------------------------------
           NORMALIZE EMAIL
        ------------------------------------------------- */

        const cleanVerifiedEmail =
            String(
                verifiedResetEmail
            )
                .trim()
                .toLowerCase();


        const cleanResetEmail =
            String(
                resetEmail
            )
                .trim()
                .toLowerCase();


        /* -------------------------------------------------
           CHECK EMAIL
        ------------------------------------------------- */

        if (
            cleanVerifiedEmail !==
            cleanResetEmail
        ) {

            clearResetSession();

            setError(
                "Your reset session is invalid. Please request a new OTP."
            );

            return;

        }


        try {

            setLoading(true);


            /* -------------------------------------------------
               DEMO DELAY
            ------------------------------------------------- */

            await new Promise(
                (resolve) => {

                    setTimeout(
                        resolve,
                        1000
                    );

                }
            );


            /* -------------------------------------------------
               GET REGISTERED USER
            ------------------------------------------------- */

            const storedUser =
                localStorage.getItem(
                    "registeredUser"
                );


            if (!storedUser) {

                throw new Error(
                    "Account not found. Please register again."
                );

            }


            /* -------------------------------------------------
               PARSE USER
            ------------------------------------------------- */

            let registeredUser;


            try {

                registeredUser =
                    JSON.parse(
                        storedUser
                    );

            } catch (parseError) {

                console.error(
                    "registeredUser parse error:",
                    parseError
                );

                throw new Error(
                    "Unable to read account information."
                );

            }


            /* -------------------------------------------------
               CHECK REGISTERED EMAIL
            ------------------------------------------------- */

            const registeredEmail =
                String(
                    registeredUser?.email ||
                    ""
                )
                    .trim()
                    .toLowerCase();


            if (!registeredEmail) {

                throw new Error(
                    "Account email information is missing."
                );

            }


            if (
                registeredEmail !==
                cleanVerifiedEmail
            ) {

                throw new Error(
                    "This email address is not associated with the account."
                );

            }


            /* -------------------------------------------------
               UPDATE PASSWORD
            ------------------------------------------------- */

            /*
             * FRONTEND DEMO ONLY.
             *
             * In production:
             *
             * React
             *   ↓
             * Node / Express
             *   ↓
             * bcrypt
             *   ↓
             * MongoDB / MySQL
             *
             * Never store plain passwords
             * in localStorage in production.
             */

            const updatedUser = {

                ...registeredUser,

                password:
                    password,

            };


            localStorage.setItem(
                "registeredUser",
                JSON.stringify(
                    updatedUser
                )
            );


            /* -------------------------------------------------
               SUCCESS
            ------------------------------------------------- */

            setSuccess(
                "Your password has been reset successfully."
            );


            /* -------------------------------------------------
               CLEAR RESET SESSION
            ------------------------------------------------- */

            clearResetSession();


            /* -------------------------------------------------
               GO LOGIN
            ------------------------------------------------- */

            setTimeout(() => {

                navigate(
                    "/login",
                    {
                        replace: true,

                        state: {

                            message:
                                "Password reset successfully. Please login with your new password.",

                        },

                    }
                );

            }, 1500);


        } catch (error) {

            console.error(
                "Reset password error:",
                error
            );


            setError(
                error?.message ||
                "Unable to reset password. Please try again."
            );

        } finally {

            setLoading(false);

        }

    };


    /* =====================================================
       PASSWORD REQUIREMENTS
    ===================================================== */

    const hasMinLength =
        password.length >= 8;


    const hasUppercase =
        /[A-Z]/.test(password);


    const hasLowercase =
        /[a-z]/.test(password);


    const hasNumber =
        /[0-9]/.test(password);


    const hasSpecial =
        /[^A-Za-z0-9]/.test(password);


    const passwordsMatch =
        password ===
        confirmPassword;


    /* =====================================================
       FORM VALID
    ===================================================== */

    const isFormValid =
        passwordStrength.score === 5 &&
        confirmPassword.length > 0 &&
        passwordsMatch;


    /* =====================================================
       STRENGTH WIDTH
    ===================================================== */

    const strengthWidth =
        `${passwordStrength.score * 20}%`;


    /* =====================================================
       RENDER
    ===================================================== */

    return (

        <main className="auth-page reset-password-page">

            <div className="container">

                <div className="row justify-content-center align-items-center min-vh-100">

                    <div className="col-12 col-sm-10 col-md-7 col-lg-5">

                        <div className="auth-card reset-password-card">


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
                                    Reset Password
                                </h1>


                                <p className="auth-subtitle">
                                    Create a new secure password
                                    for your account.
                                </p>

                            </div>


                            {/* =================================================
                                EMAIL
                            ================================================= */}

                            <div className="reset-email-box">

                                <i className="bi bi-envelope-check"></i>


                                <div>

                                    <small>
                                        Resetting password for
                                    </small>


                                    <strong>
                                        {email}
                                    </strong>

                                </div>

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


                                {/* =================================================
                                    NEW PASSWORD
                                ================================================= */}

                                <div className="mb-3">

                                    <label
                                        htmlFor="password"
                                        className="form-label"
                                    >
                                        New Password
                                    </label>


                                    <div className="input-group">

                                        <span className="input-group-text">

                                            <i className="bi bi-lock"></i>

                                        </span>


                                        <input
                                            id="password"
                                            name="password"
                                            type={
                                                showPassword
                                                    ? "text"
                                                    : "password"
                                            }
                                            className="form-control"
                                            placeholder="Enter new password"
                                            value={
                                                password
                                            }
                                            onChange={
                                                handlePasswordChange
                                            }
                                            disabled={
                                                loading
                                            }
                                            autoComplete="new-password"
                                        />


                                        <button
                                            type="button"
                                            className="btn btn-outline-secondary"
                                            onClick={() =>
                                                setShowPassword(
                                                    (previous) =>
                                                        !previous
                                                )
                                            }
                                            disabled={
                                                loading
                                            }
                                            aria-label={
                                                showPassword
                                                    ? "Hide password"
                                                    : "Show password"
                                            }
                                        >

                                            <i
                                                className={
                                                    showPassword
                                                        ? "bi bi-eye-slash"
                                                        : "bi bi-eye"
                                                }
                                            ></i>

                                        </button>

                                    </div>

                                </div>


                                {/* =================================================
                                    PASSWORD STRENGTH
                                ================================================= */}

                                {password && (

                                    <div className="password-strength">

                                        <div className="password-strength-header">

                                            <span>
                                                Password strength
                                            </span>


                                            <strong>
                                                {
                                                    passwordStrength.text
                                                }
                                            </strong>

                                        </div>


                                        <div className="progress">

                                            <div
                                                className="progress-bar"
                                                role="progressbar"
                                                style={{
                                                    width:
                                                        strengthWidth,
                                                }}
                                                aria-valuenow={
                                                    passwordStrength.score
                                                }
                                                aria-valuemin="0"
                                                aria-valuemax="5"
                                            />

                                        </div>

                                    </div>

                                )}


                                {/* =================================================
                                    PASSWORD REQUIREMENTS
                                ================================================= */}

                                <div className="password-requirements">

                                    <p>
                                        Password must contain:
                                    </p>


                                    <div
                                        className={
                                            hasMinLength
                                                ? "requirement valid"
                                                : "requirement"
                                        }
                                    >

                                        <i
                                            className={
                                                hasMinLength
                                                    ? "bi bi-check-circle-fill"
                                                    : "bi bi-circle"
                                            }
                                        />

                                        At least 8 characters

                                    </div>


                                    <div
                                        className={
                                            hasUppercase
                                                ? "requirement valid"
                                                : "requirement"
                                        }
                                    >

                                        <i
                                            className={
                                                hasUppercase
                                                    ? "bi bi-check-circle-fill"
                                                    : "bi bi-circle"
                                            }
                                        />

                                        One uppercase letter

                                    </div>


                                    <div
                                        className={
                                            hasLowercase
                                                ? "requirement valid"
                                                : "requirement"
                                        }
                                    >

                                        <i
                                            className={
                                                hasLowercase
                                                    ? "bi bi-check-circle-fill"
                                                    : "bi bi-circle"
                                            }
                                        />

                                        One lowercase letter

                                    </div>


                                    <div
                                        className={
                                            hasNumber
                                                ? "requirement valid"
                                                : "requirement"
                                        }
                                    >

                                        <i
                                            className={
                                                hasNumber
                                                    ? "bi bi-check-circle-fill"
                                                    : "bi bi-circle"
                                            }
                                        />

                                        One number

                                    </div>


                                    <div
                                        className={
                                            hasSpecial
                                                ? "requirement valid"
                                                : "requirement"
                                        }
                                    >

                                        <i
                                            className={
                                                hasSpecial
                                                    ? "bi bi-check-circle-fill"
                                                    : "bi bi-circle"
                                            }
                                        />

                                        One special character

                                    </div>

                                </div>


                                {/* =================================================
                                    CONFIRM PASSWORD
                                ================================================= */}

                                <div className="mb-4">

                                    <label
                                        htmlFor="confirmPassword"
                                        className="form-label"
                                    >
                                        Confirm Password
                                    </label>


                                    <div className="input-group">

                                        <span className="input-group-text">

                                            <i className="bi bi-shield-lock"></i>

                                        </span>


                                        <input
                                            id="confirmPassword"
                                            name="confirmPassword"
                                            type={
                                                showConfirmPassword
                                                    ? "text"
                                                    : "password"
                                            }
                                            className="form-control"
                                            placeholder="Confirm new password"
                                            value={
                                                confirmPassword
                                            }
                                            onChange={
                                                handleConfirmPasswordChange
                                            }
                                            disabled={
                                                loading
                                            }
                                            autoComplete="new-password"
                                        />


                                        <button
                                            type="button"
                                            className="btn btn-outline-secondary"
                                            onClick={() =>
                                                setShowConfirmPassword(
                                                    (previous) =>
                                                        !previous
                                                )
                                            }
                                            disabled={
                                                loading
                                            }
                                            aria-label={
                                                showConfirmPassword
                                                    ? "Hide password"
                                                    : "Show password"
                                            }
                                        >

                                            <i
                                                className={
                                                    showConfirmPassword
                                                        ? "bi bi-eye-slash"
                                                        : "bi bi-eye"
                                                }
                                            />

                                        </button>

                                    </div>


                                    {confirmPassword && (

                                        <div
                                            className={
                                                passwordsMatch
                                                    ? "password-match valid"
                                                    : "password-match invalid"
                                            }
                                        >

                                            <i
                                                className={
                                                    passwordsMatch
                                                        ? "bi bi-check-circle"
                                                        : "bi bi-x-circle"
                                                }
                                            />

                                            {passwordsMatch
                                                ? "Passwords match"
                                                : "Passwords do not match"}

                                        </div>

                                    )}

                                </div>


                                {/* =================================================
                                    RESET BUTTON
                                ================================================= */}

                                <button
                                    type="submit"
                                    className="btn btn-primary w-100 auth-submit-button"
                                    disabled={
                                        loading ||
                                        !isFormValid
                                    }
                                >

                                    {loading ? (

                                        <>

                                            <span
                                                className="spinner-border spinner-border-sm me-2"
                                                role="status"
                                                aria-hidden="true"
                                            />

                                            Resetting Password...

                                        </>

                                    ) : (

                                        <>

                                            <i className="bi bi-shield-check me-2"></i>

                                            Reset Password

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


                        </div>

                    </div>

                </div>

            </div>

        </main>

    );

};


export default ResetPassword;