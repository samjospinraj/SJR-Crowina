import React, {
    useEffect,
    useState,
} from "react";

import {
    Link,
    useLocation,
    useNavigate,
} from "react-router-dom";

import { useAuth } from "../../contexts/AuthContext";

import "../../styles/auth/Login.css";


const Login = () => {

    const navigate =
        useNavigate();

    const location =
        useLocation();


    const {
        isLoggedIn,
    } = useAuth();


    // =====================================================
    // FORM STATE
    // =====================================================

    const [
        formData,
        setFormData,
    ] = useState({

        email: "",
        password: "",

    });


    // =====================================================
    // UI STATE
    // =====================================================

    const [
        error,
        setError,
    ] = useState("");


    const [
        showPassword,
        setShowPassword,
    ] = useState(false);


    const [
        isLoading,
        setIsLoading,
    ] = useState(false);


    // =====================================================
    // SUCCESS MESSAGE
    // =====================================================

    const successMessage =
        location.state?.message || "";


    // =====================================================
    // REDIRECT IF ALREADY LOGGED IN
    // =====================================================

    useEffect(() => {

        if (isLoggedIn) {

            /*
             * If the user was sent to login from checkout,
             * return to checkout.
             *
             * Otherwise go home.
             */

            const returnTo =
                location.state?.from ||
                "/";


            navigate(
                returnTo,
                {
                    replace: true,
                }
            );

        }

    }, [
        isLoggedIn,
        navigate,
        location.state,
    ]);


    // =====================================================
    // INPUT CHANGE
    // =====================================================

    const handleChange = (
        event
    ) => {

        const {
            name,
            value,
        } = event.target;


        setFormData(
            (previous) => ({

                ...previous,

                [name]:
                    value,

            })
        );


        setError("");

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


            const parsedUser =
                JSON.parse(
                    storedUser
                );


            if (
                !parsedUser ||
                typeof parsedUser !== "object"
            ) {

                return null;

            }


            return parsedUser;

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
    // FORGOT PASSWORD
    // =====================================================

    const handleForgotPassword = () => {

        if (isLoading) {

            return;

        }


        // -------------------------------------------------
        // CLEAR LOGIN / REGISTER OTP SESSION
        // -------------------------------------------------

        localStorage.removeItem(
            "pendingLogin"
        );

        localStorage.removeItem(
            "pendingRegistration"
        );


        // -------------------------------------------------
        // CLEAR VERIFICATION TYPE
        // -------------------------------------------------

        localStorage.removeItem(
            "verificationType"
        );


        // -------------------------------------------------
        // CLEAR RESET SESSION
        // -------------------------------------------------

        sessionStorage.removeItem(
            "resetEmail"
        );

        sessionStorage.removeItem(
            "otpVerified"
        );

        sessionStorage.removeItem(
            "verifiedResetEmail"
        );


        // -------------------------------------------------
        // GO TO FORGOT PASSWORD
        // -------------------------------------------------

        navigate(
            "/forgot-password"
        );

    };


    // =====================================================
    // LOGIN SUBMIT
    // =====================================================

    const handleSubmit = (
        event
    ) => {

        event.preventDefault();


        if (isLoading) {

            return;

        }


        setError("");


        // =================================================
        // GET VALUES
        // =================================================

        const email =
            String(
                formData.email || ""
            )
                .trim()
                .toLowerCase();


        const password =
            String(
                formData.password || ""
            ).trim();


        // =================================================
        // EMAIL REQUIRED
        // =================================================

        if (!email) {

            setError(
                "Please enter your email."
            );

            return;

        }


        // =================================================
        // PASSWORD REQUIRED
        // =================================================

        if (!password) {

            setError(
                "Please enter your password."
            );

            return;

        }


        // =================================================
        // EMAIL FORMAT
        // =================================================

        const emailRegex =
            /^[^\s@]+@[^\s@]+\.[^\s@]+$/;


        if (
            !emailRegex.test(email)
        ) {

            setError(
                "Please enter a valid email address."
            );

            return;

        }


        // =================================================
        // GET REGISTERED USER
        // =================================================

        const registeredUser =
            getRegisteredUser();


        if (!registeredUser) {

            setError(
                "No account found. Please create an account first."
            );

            return;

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
            registeredEmail !== email
        ) {

            setError(
                "Incorrect email or password."
            );

            return;

        }


        // =================================================
        // REGISTERED PASSWORD
        // =================================================

        const registeredPassword =
            String(
                registeredUser.password || ""
            );


        // =================================================
        // CHECK PASSWORD
        // =================================================

        if (
            registeredPassword !== password
        ) {

            setError(
                "Incorrect email or password."
            );

            return;

        }


        // =================================================
        // CREATE LOGIN USER
        // =================================================

        const loginUser = {

            id:
                registeredUser.id ||
                registeredUser._id ||
                `USER-${Date.now()}`,

            name:
                registeredUser.name ||
                email.split("@")[0],

            email:
                registeredUser.email ||
                email,

            phone:
                registeredUser.phone ||
                "",

            telegramId:
                registeredUser.telegramId ||
                "",

            whatsapp:
                registeredUser.whatsapp ||
                "",

        };


        // =================================================
        // IMPORTANT:
        //
        // DO NOT DELETE GUEST PROFILE
        //
        // The guest profile belongs to previous
        // guest orders.
        // =================================================

        /*
         * We intentionally DO NOT do:
         *
         * localStorage.removeItem(
         *     "sjr_crownia_guest_checkout"
         * );
         *
         * because guest orders still use:
         *
         * guestProfileId
         */


        // =================================================
        // CLEAR OLD AUTH OTP SESSIONS
        // =================================================

        localStorage.removeItem(
            "pendingRegistration"
        );

        localStorage.removeItem(
            "pendingLogin"
        );

        localStorage.removeItem(
            "verificationType"
        );


        // =================================================
        // CLEAR OLD RESET SESSION
        // =================================================

        sessionStorage.removeItem(
            "resetEmail"
        );

        sessionStorage.removeItem(
            "otpVerified"
        );

        sessionStorage.removeItem(
            "verifiedResetEmail"
        );


        // =================================================
        // SAVE PENDING LOGIN
        // =================================================

        localStorage.setItem(
            "pendingLogin",
            JSON.stringify(
                loginUser
            )
        );


        // =================================================
        // LOGIN VERIFICATION TYPE
        // =================================================

        localStorage.setItem(
            "verificationType",
            "login"
        );


        // =================================================
        // LOADING
        // =================================================

        setIsLoading(true);


        // =================================================
        // GO TO LOGIN OTP
        // =================================================

        setTimeout(() => {

            navigate(
                "/verify-otp",
                {
                    replace: true,

                    state: {

                        email:
                            loginUser.email,

                        verificationType:
                            "login",

                        from:
                            location.state?.from ||
                            "/",

                    },

                }
            );

        }, 500);

    };


    // =====================================================
    // RENDER
    // =====================================================

    return (

        <main className="login-page">

            <div className="login-container">


                {/* =================================================
                    LEFT BRAND
                ================================================= */}

                <section className="login-brand">


                    <div
                        className="login-background-icons"
                        aria-hidden="true"
                    >

                        <i className="bi bi-cart3 icon-cart"></i>

                        <i className="bi bi-bag-heart icon-bag"></i>

                        <i className="bi bi-phone icon-phone"></i>

                        <i className="bi bi-laptop icon-laptop"></i>

                        <i className="bi bi-heart icon-heart"></i>

                        <i className="bi bi-star icon-star"></i>

                        <i className="bi bi-box-seam icon-box"></i>

                        <i className="bi bi-gift icon-gift"></i>

                    </div>


                    {/* LOGO */}

                    <Link
                        to="/"
                        className="login-logo"
                    >

                        <img
                            src="/images/sjr-crownia.png"
                            alt="SJR CROWNIA"
                        />

                        <span>
                            SJR CROWNIA
                        </span>

                    </Link>


                    {/* TITLE */}

                    <h1>
                        Welcome Back
                    </h1>


                    {/* DESCRIPTION */}

                    <p>
                        Login to continue
                        shopping with
                        SJR CROWNIA.
                    </p>

                </section>


                {/* =================================================
                    LOGIN CARD
                ================================================= */}

                <section className="login-card">


                    {/* HEADER */}

                    <div className="login-header">

                        <h2>
                            Login
                        </h2>

                        <p>
                            Enter your account
                            details
                        </p>

                    </div>


                    {/* SUCCESS */}

                    {successMessage && (

                        <div
                            className="login-success"
                            role="status"
                        >

                            <i className="bi bi-check-circle"></i>

                            <span>
                                {successMessage}
                            </span>

                        </div>

                    )}


                    {/* ERROR */}

                    {error && (

                        <div
                            className="login-error"
                            role="alert"
                        >

                            <i className="bi bi-exclamation-circle"></i>

                            <span>
                                {error}
                            </span>

                        </div>

                    )}


                    {/* FORM */}

                    <form
                        onSubmit={
                            handleSubmit
                        }
                        noValidate
                    >


                        {/* EMAIL */}

                        <div className="form-group">

                            <label htmlFor="email">
                                Email
                            </label>


                            <div className="login-input-wrapper">

                                <i className="bi bi-envelope"></i>


                                <input
                                    id="email"
                                    type="email"
                                    name="email"
                                    placeholder="Enter your email"
                                    value={
                                        formData.email
                                    }
                                    onChange={
                                        handleChange
                                    }
                                    autoComplete="email"
                                    disabled={
                                        isLoading
                                    }
                                />

                            </div>

                        </div>


                        {/* PASSWORD */}

                        <div className="form-group">

                            <div className="password-label">

                                <label htmlFor="password">
                                    Password
                                </label>


                                <button
                                    type="button"
                                    className="forgot-password-link"
                                    onClick={
                                        handleForgotPassword
                                    }
                                    disabled={
                                        isLoading
                                    }
                                >

                                    <i className="bi bi-key"></i>

                                    <span>
                                        Forgot password?
                                    </span>

                                </button>

                            </div>


                            <div className="password-input">

                                <i className="bi bi-lock password-icon"></i>


                                <input
                                    id="password"
                                    type={
                                        showPassword
                                            ? "text"
                                            : "password"
                                    }
                                    name="password"
                                    placeholder="Enter your password"
                                    value={
                                        formData.password
                                    }
                                    onChange={
                                        handleChange
                                    }
                                    autoComplete="current-password"
                                    disabled={
                                        isLoading
                                    }
                                />


                                <button
                                    type="button"
                                    className="password-toggle"
                                    onClick={() =>
                                        setShowPassword(
                                            (previous) =>
                                                !previous
                                        )
                                    }
                                    disabled={
                                        isLoading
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


                        {/* LOGIN BUTTON */}

                        <button
                            type="submit"
                            className="login-submit"
                            disabled={
                                isLoading
                            }
                        >

                            {isLoading ? (

                                <>

                                    <span className="login-spinner"></span>

                                    Sending OTP...

                                </>

                            ) : (

                                <>

                                    <i className="bi bi-box-arrow-in-right"></i>

                                    <span>
                                        Login
                                    </span>

                                </>

                            )}

                        </button>

                    </form>


                    {/* REGISTER */}

                    <div className="register-link">

                        <span>
                            Don't have an account?
                        </span>


                        <Link
                            to="/register"
                            state={{
                                from:
                                    location.state?.from ||
                                    "/",
                            }}
                            tabIndex={
                                isLoading
                                    ? -1
                                    : 0
                            }
                        >

                            <span>
                                Create Account
                            </span>

                            <i className="bi bi-arrow-right"></i>

                        </Link>

                    </div>


                </section>

            </div>

        </main>

    );

};


export default Login;