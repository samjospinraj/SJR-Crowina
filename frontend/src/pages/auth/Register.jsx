import React, {
    useEffect,
    useState,
} from "react";

import {
    Link,
    useNavigate,
} from "react-router-dom";

import {
    useAuth,
} from "../../contexts/AuthContext";

import "../../styles/auth/Register.css";


const Register = () => {

    const navigate =
        useNavigate();

    const {
        isLoggedIn,
    } = useAuth();


    /* =====================================================
       FORM DATA
    ===================================================== */

    const [
        formData,
        setFormData,
    ] = useState({

        name: "",
        email: "",
        phone: "",
        password: "",
        confirmPassword: "",

    });


    /* =====================================================
       UI STATE
    ===================================================== */

    const [
        error,
        setError,
    ] = useState("");


    const [
        isLoading,
        setIsLoading,
    ] = useState(false);


    const [
        showPassword,
        setShowPassword,
    ] = useState(false);


    const [
        showConfirmPassword,
        setShowConfirmPassword,
    ] = useState(false);


    /* =====================================================
       IF ALREADY LOGGED IN
    ===================================================== */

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


    /* =====================================================
       HANDLE INPUT
    ===================================================== */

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

                [name]: value,

            })
        );


        setError("");

    };


    /* =====================================================
       GET REGISTERED USERS
       
       Current project uses localStorage.
       
       Supports:
       
       registeredUser
       registeredUsers
       
       This keeps the code flexible.
    ===================================================== */

    const getRegisteredUsers = () => {

        try {

            const users =
                localStorage.getItem(
                    "registeredUsers"
                );


            if (users) {

                const parsed =
                    JSON.parse(users);


                if (
                    Array.isArray(parsed)
                ) {

                    return parsed;

                }

            }


            /*
             * Backward compatibility
             * with your existing project.
             */

            const singleUser =
                localStorage.getItem(
                    "registeredUser"
                );


            if (!singleUser) {

                return [];

            }


            const parsedUser =
                JSON.parse(
                    singleUser
                );


            if (
                parsedUser &&
                typeof parsedUser === "object"
            ) {

                return [
                    parsedUser,
                ];

            }


            return [];

        } catch (error) {

            console.error(
                "Unable to read registered users:",
                error
            );

            return [];

        }

    };


    /* =====================================================
       SAVE REGISTERED USERS
    ===================================================== */

    const saveRegisteredUsers = (
        users
    ) => {

        try {

            localStorage.setItem(
                "registeredUsers",
                JSON.stringify(users)
            );


            /*
             * Keep your existing
             * registeredUser key working.
             *
             * This contains the latest
             * registered account.
             */

            const latestUser =
                users[users.length - 1];


            if (latestUser) {

                localStorage.setItem(
                    "registeredUser",
                    JSON.stringify(
                        latestUser
                    )
                );

            }

        } catch (error) {

            console.error(
                "Unable to save registered users:",
                error
            );

        }

    };


    /* =====================================================
       GENERATE USER ID
    ===================================================== */

    const generateUserId = () => {

        return (
            `USER-${Date.now()}-${Math.floor(
                1000 +
                Math.random() * 9000
            )}`
        );

    };


    /* =====================================================
       REGISTER SUBMIT
    ===================================================== */

    const handleSubmit = (
        event
    ) => {

        event.preventDefault();


        if (isLoading) {

            return;

        }


        setError("");


        /* =================================================
           CLEAN DATA
        ================================================= */

        const name =
            formData.name
                .trim();


        const email =
            formData.email
                .trim()
                .toLowerCase();


        const phone =
            formData.phone
                .trim();


        const password =
            formData.password;


        const confirmPassword =
            formData.confirmPassword;


        /* =================================================
           VALIDATION
        ================================================= */

        if (!name) {

            setError(
                "Please enter your full name."
            );

            return;

        }


        if (
            name.length < 2
        ) {

            setError(
                "Name must contain at least 2 characters."
            );

            return;

        }


        if (!email) {

            setError(
                "Please enter your email."
            );

            return;

        }


        const emailRegex =
            /^[^\s@]+@[^\s@]+\.[^\s@]+$/;


        if (
            !emailRegex.test(email)
        ) {

            setError(
                "Please enter a valid email."
            );

            return;

        }


        if (!phone) {

            setError(
                "Please enter your phone number."
            );

            return;

        }


        if (
            !/^[0-9]{10}$/.test(
                phone
            )
        ) {

            setError(
                "Phone number must contain exactly 10 digits."
            );

            return;

        }


        if (!password) {

            setError(
                "Please enter a password."
            );

            return;

        }


        if (
            password.length < 6
        ) {

            setError(
                "Password must contain at least 6 characters."
            );

            return;

        }


        if (!confirmPassword) {

            setError(
                "Please confirm your password."
            );

            return;

        }


        if (
            password !==
            confirmPassword
        ) {

            setError(
                "Password and confirm password do not match."
            );

            return;

        }


        /* =================================================
           GET REGISTERED USERS
        ================================================= */

        const registeredUsers =
            getRegisteredUsers();


        /* =================================================
           CHECK EXISTING EMAIL
        ================================================= */

        const emailExists =
            registeredUsers.some(
                (user) =>
                    String(
                        user?.email || ""
                    )
                        .trim()
                        .toLowerCase() ===
                    email
            );


        if (emailExists) {

            setError(
                "An account with this email already exists. Please login."
            );

            return;

        }


        /* =================================================
           CHECK EXISTING PHONE
        ================================================= */

        const phoneExists =
            registeredUsers.some(
                (user) =>
                    String(
                        user?.phone || ""
                    )
                        .trim() ===
                    phone
            );


        if (phoneExists) {

            setError(
                "An account with this phone number already exists. Please login."
            );

            return;

        }


        /* =================================================
           CLEAR OLD LOGIN SESSION
           
           IMPORTANT:
           
           DO NOT clear:
           
           sjr_crownia_guest_profile
           
           because guest profile belongs to
           the guest checkout system.
        ================================================= */

        localStorage.removeItem(
            "pendingLogin"
        );


        localStorage.removeItem(
            "verificationType"
        );


        /* =================================================
           CREATE TEMPORARY REGISTRATION USER
           
           This is NOT the final logged-in user.
           
           It becomes registeredUser only
           after OTP verification.
        ================================================= */

        const pendingRegistration = {

            userId:
                generateUserId(),

            id:
                Date.now(),

            name,

            email,

            phone,

            password,

            createdAt:
                new Date().toISOString(),

            updatedAt:
                new Date().toISOString(),

        };


        /* =================================================
           SAVE PENDING REGISTRATION
        ================================================= */

        try {

            localStorage.setItem(
                "pendingRegistration",
                JSON.stringify(
                    pendingRegistration
                )
            );


            localStorage.setItem(
                "verificationType",
                "register"
            );

        } catch (error) {

            console.error(
                "Unable to save pending registration:",
                error
            );

            setError(
                "Unable to start registration. Please try again."
            );

            return;

        }


        /* =================================================
           LOADING
        ================================================= */

        setIsLoading(true);


        /* =================================================
           GO TO OTP
        ================================================= */

        setTimeout(() => {

            navigate(
                "/verify-otp",
                {
                    replace: true,

                    state: {

                        email,

                        verificationType:
                            "register",

                    },

                }
            );

        }, 400);

    };


    /* =====================================================
       RENDER
    ===================================================== */

    return (

        <div className="register-page">

            <div className="register-container">


                {/* =================================================
                    BRAND
                ================================================= */}

                <div className="register-brand">

                    <div
                        className="register-background-icons"
                        aria-hidden="true"
                    >

                        <i className="bi bi-cart3"></i>

                        <i className="bi bi-bag-heart"></i>

                        <i className="bi bi-phone"></i>

                        <i className="bi bi-laptop"></i>

                        <i className="bi bi-heart"></i>

                        <i className="bi bi-star"></i>

                        <i className="bi bi-box-seam"></i>

                        <i className="bi bi-gift"></i>

                    </div>


                    {/* LOGO */}

                    <Link
                        to="/"
                        className="register-logo"
                    >

                        <img
                            src="/images/sjr-crownia.png"
                            alt="SJR CROWNIA"
                        />

                        <span>
                            SJR CROWNIA
                        </span>

                    </Link>


                    <h1>
                        Create Your Account
                    </h1>


                    <p>
                        Join SJR CROWNIA and enjoy a
                        better shopping experience.
                    </p>

                </div>


                {/* =================================================
                    REGISTER CARD
                ================================================= */}

                <div className="register-card">


                    {/* HEADER */}

                    <div className="register-header">

                        <h2>
                            Create Account
                        </h2>

                        <p>
                            Enter your details to get started
                        </p>

                    </div>


                    {/* =================================================
                        ERROR
                    ================================================= */}

                    {error && (

                        <div
                            className="register-error"
                            role="alert"
                        >

                            <i className="bi bi-exclamation-circle"></i>

                            <span>
                                {error}
                            </span>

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
                            NAME
                        ================================================= */}

                        <div className="register-form-group">

                            <label htmlFor="name">
                                Full Name
                            </label>

                            <div className="register-input-wrapper">

                                <i className="bi bi-person"></i>

                                <input
                                    id="name"
                                    type="text"
                                    name="name"
                                    placeholder="Enter your name"
                                    value={
                                        formData.name
                                    }
                                    onChange={
                                        handleChange
                                    }
                                    autoComplete="name"
                                    disabled={
                                        isLoading
                                    }
                                />

                            </div>

                        </div>


                        {/* =================================================
                            EMAIL
                        ================================================= */}

                        <div className="register-form-group">

                            <label htmlFor="email">
                                Email
                            </label>

                            <div className="register-input-wrapper">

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


                        {/* =================================================
                            PHONE
                        ================================================= */}

                        <div className="register-form-group">

                            <label htmlFor="phone">
                                Phone Number
                            </label>

                            <div className="register-input-wrapper">

                                <i className="bi bi-phone"></i>

                                <input
                                    id="phone"
                                    type="tel"
                                    name="phone"
                                    placeholder="Enter 10-digit phone number"
                                    value={
                                        formData.phone
                                    }
                                    onChange={(
                                        event
                                    ) => {

                                        const value =
                                            event.target.value
                                                .replace(
                                                    /\D/g,
                                                    ""
                                                )
                                                .slice(
                                                    0,
                                                    10
                                                );


                                        setFormData(
                                            (previous) => ({

                                                ...previous,

                                                phone:
                                                    value,

                                            })
                                        );


                                        setError("");

                                    }}
                                    maxLength={10}
                                    inputMode="numeric"
                                    autoComplete="tel"
                                    disabled={
                                        isLoading
                                    }
                                />

                            </div>

                        </div>


                        {/* =================================================
                            PASSWORD
                        ================================================= */}

                        <div className="register-form-group">

                            <label htmlFor="password">
                                Password
                            </label>

                            <div className="register-password-wrapper">

                                <i className="bi bi-lock"></i>

                                <input
                                    id="password"
                                    type={
                                        showPassword
                                            ? "text"
                                            : "password"
                                    }
                                    name="password"
                                    placeholder="Create a password"
                                    value={
                                        formData.password
                                    }
                                    onChange={
                                        handleChange
                                    }
                                    autoComplete="new-password"
                                    disabled={
                                        isLoading
                                    }
                                />

                                <button
                                    type="button"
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


                        {/* =================================================
                            CONFIRM PASSWORD
                        ================================================= */}

                        <div className="register-form-group">

                            <label htmlFor="confirmPassword">
                                Confirm Password
                            </label>

                            <div className="register-password-wrapper">

                                <i className="bi bi-shield-lock"></i>

                                <input
                                    id="confirmPassword"
                                    type={
                                        showConfirmPassword
                                            ? "text"
                                            : "password"
                                    }
                                    name="confirmPassword"
                                    placeholder="Confirm your password"
                                    value={
                                        formData.confirmPassword
                                    }
                                    onChange={
                                        handleChange
                                    }
                                    autoComplete="new-password"
                                    disabled={
                                        isLoading
                                    }
                                />

                                <button
                                    type="button"
                                    onClick={() =>
                                        setShowConfirmPassword(
                                            (previous) =>
                                                !previous
                                        )
                                    }
                                    disabled={
                                        isLoading
                                    }
                                    aria-label={
                                        showConfirmPassword
                                            ? "Hide confirm password"
                                            : "Show confirm password"
                                    }
                                >

                                    <i
                                        className={
                                            showConfirmPassword
                                                ? "bi bi-eye-slash"
                                                : "bi bi-eye"
                                        }
                                    ></i>

                                </button>

                            </div>

                        </div>


                        {/* =================================================
                            REGISTER BUTTON
                        ================================================= */}

                        <button
                            type="submit"
                            className="register-submit"
                            disabled={
                                isLoading
                            }
                        >

                            {isLoading ? (

                                <>

                                    <span className="register-spinner"></span>

                                    Sending OTP...

                                </>

                            ) : (

                                <>

                                    <i className="bi bi-person-plus"></i>

                                    Create Account

                                </>

                            )}

                        </button>

                    </form>


                    {/* =================================================
                        LOGIN LINK
                    ================================================= */}

                    <div className="login-link">

                        <span>
                            Already have an account?
                        </span>

                        <Link to="/login">

                            Login

                            <i className="bi bi-arrow-right"></i>

                        </Link>

                    </div>

                </div>

            </div>

        </div>

    );

};


export default Register;