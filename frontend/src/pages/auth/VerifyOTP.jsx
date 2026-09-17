import React, {
    useEffect,
    useRef,
    useState,
} from "react";

import {
    Link,
    useLocation,
    useNavigate,
} from "react-router-dom";

import { useAuth } from "../../contexts/AuthContext";

import {
    getGuestProfile,
    getGuestProfileId,
} from "../../utils/checkout/checkoutStorage";

import "../../styles/auth/Auth.css";
import "../../styles/auth/VerifyOTP.css";


const VerifyOTP = () => {

    const navigate =
        useNavigate();

    const location =
        useLocation();


    const {
        login,
    } = useAuth();


    /* =====================================================
       STATE
    ===================================================== */

    const [
        email,
        setEmail,
    ] = useState("");


    const [
        verificationType,
        setVerificationType,
    ] = useState("");


    const [
        otp,
        setOtp,
    ] = useState([
        "",
        "",
        "",
        "",
        "",
        "",
    ]);


    const [
        error,
        setError,
    ] = useState("");


    const [
        success,
        setSuccess,
    ] = useState("");


    const [
        loading,
        setLoading,
    ] = useState(false);


    const [
        resendLoading,
        setResendLoading,
    ] = useState(false);


    const [
        timer,
        setTimer,
    ] = useState(60);


    const inputRefs =
        useRef([]);


    /* =====================================================
       LOAD VERIFICATION SESSION
    ===================================================== */

    useEffect(() => {

        const type =
            location.state?.verificationType ||
            localStorage.getItem(
                "verificationType"
            ) ||
            "reset";


        setVerificationType(type);


        /* =================================================
           REGISTER
        ================================================= */

        if (type === "register") {

            try {

                const saved =
                    localStorage.getItem(
                        "pendingRegistration"
                    );


                if (!saved) {

                    navigate(
                        "/register",
                        {
                            replace: true,
                        }
                    );

                    return;

                }


                const data =
                    JSON.parse(saved);


                if (!data) {

                    navigate(
                        "/register",
                        {
                            replace: true,
                        }
                    );

                    return;

                }


                setEmail(
                    data.email || ""
                );

            } catch (error) {

                console.error(
                    "Pending registration error:",
                    error
                );


                localStorage.removeItem(
                    "pendingRegistration"
                );


                navigate(
                    "/register",
                    {
                        replace: true,
                    }
                );

                return;

            }

        }


        /* =================================================
           LOGIN
        ================================================= */

        else if (type === "login") {

            try {

                const saved =
                    localStorage.getItem(
                        "pendingLogin"
                    );


                if (!saved) {

                    navigate(
                        "/login",
                        {
                            replace: true,
                        }
                    );

                    return;

                }


                const data =
                    JSON.parse(saved);


                if (!data) {

                    navigate(
                        "/login",
                        {
                            replace: true,
                        }
                    );

                    return;

                }


                setEmail(
                    data.email || ""
                );

            } catch (error) {

                console.error(
                    "Pending login error:",
                    error
                );


                localStorage.removeItem(
                    "pendingLogin"
                );


                navigate(
                    "/login",
                    {
                        replace: true,
                    }
                );

                return;

            }

        }


        /* =================================================
           RESET PASSWORD
        ================================================= */

        else {

            const savedEmail =
                sessionStorage.getItem(
                    "resetEmail"
                );


            if (!savedEmail) {

                navigate(
                    "/forgot-password",
                    {
                        replace: true,
                    }
                );

                return;

            }


            setEmail(
                savedEmail
            );

        }


        /* =================================================
           FOCUS FIRST OTP INPUT
        ================================================= */

        const timerId =
            setTimeout(() => {

                inputRefs.current[0]?.focus();

            }, 100);


        return () =>
            clearTimeout(timerId);

    }, [
        location.state,
        navigate,
    ]);


    /* =====================================================
       TIMER
    ===================================================== */

    useEffect(() => {

        if (timer <= 0) {

            return;

        }


        const interval =
            setInterval(() => {

                setTimer(
                    (previous) =>
                        previous - 1
                );

            }, 1000);


        return () =>
            clearInterval(interval);

    }, [
        timer,
    ]);


    /* =====================================================
       OTP INPUT
    ===================================================== */

    const handleOtpChange = (
        index,
        value
    ) => {

        if (
            !/^\d*$/.test(value)
        ) {

            return;

        }


        const updated =
            [...otp];


        updated[index] =
            value.slice(-1);


        setOtp(
            updated
        );


        setError("");
        setSuccess("");


        if (
            value &&
            index < 5
        ) {

            inputRefs.current[
                index + 1
            ]?.focus();

        }

    };


    /* =====================================================
       OTP KEYBOARD
    ===================================================== */

    const handleKeyDown = (
        index,
        event
    ) => {

        if (
            event.key ===
            "Backspace" &&
            !otp[index] &&
            index > 0
        ) {

            inputRefs.current[
                index - 1
            ]?.focus();

        }


        if (
            event.key ===
            "ArrowLeft" &&
            index > 0
        ) {

            inputRefs.current[
                index - 1
            ]?.focus();

        }


        if (
            event.key ===
            "ArrowRight" &&
            index < 5
        ) {

            inputRefs.current[
                index + 1
            ]?.focus();

        }

    };


    /* =====================================================
       OTP PASTE
    ===================================================== */

    const handlePaste = (
        event
    ) => {

        event.preventDefault();


        const pasted =
            event.clipboardData
                .getData("text")
                .replace(/\D/g, "")
                .slice(0, 6);


        const updated = [
            "",
            "",
            "",
            "",
            "",
            "",
        ];


        pasted
            .split("")
            .forEach(
                (
                    digit,
                    index
                ) => {

                    updated[index] =
                        digit;

                }
            );


        setOtp(
            updated
        );


        if (
            pasted.length > 0
        ) {

            inputRefs.current[
                Math.min(
                    pasted.length,
                    5
                )
            ]?.focus();

        }

    };


    /* =====================================================
       GET PENDING REGISTRATION
    ===================================================== */

    const getPendingRegistration =
        () => {

            try {

                const saved =
                    localStorage.getItem(
                        "pendingRegistration"
                    );


                if (!saved) {

                    return null;

                }


                return JSON.parse(
                    saved
                );

            } catch (error) {

                console.error(
                    "Pending registration parse error:",
                    error
                );


                return null;

            }

        };


    /* =====================================================
       GET PENDING LOGIN
    ===================================================== */

    const getPendingLogin =
        () => {

            try {

                const saved =
                    localStorage.getItem(
                        "pendingLogin"
                    );


                if (!saved) {

                    return null;

                }


                return JSON.parse(
                    saved
                );

            } catch (error) {

                console.error(
                    "Pending login parse error:",
                    error
                );


                return null;

            }

        };


    /* =====================================================
       REGISTER USER
    ===================================================== */

    const completeRegistration =
        () => {

            const pendingRegistration =
                getPendingRegistration();


            if (
                !pendingRegistration
            ) {

                setError(
                    "Registration session expired. Please register again."
                );

                return false;

            }


            /*
             * Existing verified guest profile.
             *
             * IMPORTANT:
             *
             * Guest information can help create
             * the registered account.
             *
             * guestProfileId remains separate.
             */

            const guestProfile =
                getGuestProfile();


            const guestProfileId =
                getGuestProfileId();


            const registeredUser = {

                /*
                 * Registered USER ID.
                 *
                 * This is NOT guestProfileId.
                 */

                id:
                    pendingRegistration.id ||
                    `USER-${Date.now()}`,


                name:
                    pendingRegistration.name ||
                    guestProfile?.name ||
                    "",


                email:
                    pendingRegistration.email ||
                    guestProfile?.email ||
                    "",


                phone:
                    pendingRegistration.phone ||
                    guestProfile?.phone ||
                    "",


                whatsapp:
                    pendingRegistration.whatsapp ||
                    guestProfile?.whatsapp ||
                    "",


                telegramId:
                    pendingRegistration.telegramId ||
                    guestProfile?.telegramId ||
                    "",


                password:
                    pendingRegistration.password ||
                    "",


                /*
                 * Keep account information separate
                 * from guest information.
                 */

                guestProfileId:
                    guestProfileId ||
                    null,


                createdAt:
                    pendingRegistration.createdAt ||
                    new Date().toISOString(),

            };


            /* =================================================
               SAVE REGISTERED USER
            ================================================= */

            localStorage.setItem(
                "registeredUser",
                JSON.stringify(
                    registeredUser
                )
            );


            /*
             * Remove temporary registration session.
             */

            localStorage.removeItem(
                "pendingRegistration"
            );


            localStorage.removeItem(
                "verificationType"
            );


            return true;

        };


    /* =====================================================
       LOGIN USER
    ===================================================== */

    const completeLogin =
        () => {

            const pendingLogin =
                getPendingLogin();


            if (!pendingLogin) {

                setError(
                    "Login session expired. Please login again."
                );

                return false;

            }


            /*
             * ALWAYS load registeredUser.
             *
             * This is important.
             *
             * Guest data must NOT overwrite
             * registered user information.
             */

            let registeredUser = null;


            try {

                const saved =
                    localStorage.getItem(
                        "registeredUser"
                    );


                if (saved) {

                    registeredUser =
                        JSON.parse(saved);

                }

            } catch (error) {

                console.error(
                    "Registered user parse error:",
                    error
                );

            }


            if (!registeredUser) {

                setError(
                    "Registered account not found. Please register again."
                );

                return false;

            }


            /*
             * Create the authenticated user
             * from the REGISTERED ACCOUNT.
             */

            const user = {

                ...registeredUser,


                id:
                    registeredUser.id ||
                    pendingLogin.id ||
                    `USER-${Date.now()}`,


                name:
                    registeredUser.name ||
                    pendingLogin.name ||
                    "",


                email:
                    registeredUser.email ||
                    pendingLogin.email ||
                    "",


                phone:
                    registeredUser.phone ||
                    pendingLogin.phone ||
                    "",

            };


            /*
             * IMPORTANT:
             *
             * Do NOT copy guestProfile fields
             * over the registered account here.
             *
             * Guest:
             *     guestProfileId
             *
             * User:
             *     id
             *
             * They remain separate.
             */

            localStorage.setItem(
                "currentUser",
                JSON.stringify(user)
            );


            localStorage.setItem(
                "isLoggedIn",
                "true"
            );


            /*
             * Update AuthContext.
             */

            if (login) {

                login(user);

            }


            /*
             * Clear temporary login session.
             */

            localStorage.removeItem(
                "pendingLogin"
            );


            localStorage.removeItem(
                "verificationType"
            );


            return true;

        };


    /* =====================================================
       VERIFY OTP
    ===================================================== */

    const handleSubmit =
        async (event) => {

            event.preventDefault();


            if (loading) {

                return;

            }


            setError("");
            setSuccess("");


            const enteredOtp =
                otp.join("");


            /* =================================================
               OTP VALIDATION
            ================================================= */

            if (
                enteredOtp.length !== 6
            ) {

                setError(
                    "Enter all 6 digits."
                );

                return;

            }


            setLoading(true);


            try {

                /*
                 * DEVELOPMENT OTP
                 *
                 * Replace this with your
                 * real OTP service later.
                 */

                await new Promise(
                    (resolve) =>
                        setTimeout(
                            resolve,
                            1000
                        )
                );


                if (
                    enteredOtp !==
                    "123456"
                ) {

                    setError(
                        "Invalid OTP. Use 123456"
                    );

                    setLoading(false);

                    return;

                }


                /* =================================================
                   REGISTER
                ================================================= */

                if (
                    verificationType ===
                    "register"
                ) {

                    const success =
                        completeRegistration();


                    if (!success) {

                        setLoading(false);

                        return;

                    }


                    setSuccess(
                        "Account created successfully!"
                    );


                    setTimeout(() => {

                        navigate(
                            "/login",
                            {
                                replace: true,

                                state: {

                                    message:
                                        "Account created successfully. Please login.",

                                },

                            }
                        );

                    }, 800);


                    return;

                }


                /* =================================================
                   LOGIN
                ================================================= */

                if (
                    verificationType ===
                    "login"
                ) {

                    const success =
                        completeLogin();


                    if (!success) {

                        setLoading(false);

                        return;

                    }


                    setSuccess(
                        "Login successful!"
                    );


                    /*
                     * Checkout flow can now detect:
                     *
                     * isLoggedIn === true
                     *
                     * and use CheckoutUserModal.
                     */

                    setTimeout(() => {

                        /*
                         * If login came from checkout,
                         * return to checkout.
                         *
                         * Otherwise go home.
                         */

                        const returnTo =
                            location.state?.from ||
                            sessionStorage.getItem(
                                "checkoutReturnPath"
                            );


                        if (returnTo) {

                            sessionStorage.removeItem(
                                "checkoutReturnPath"
                            );


                            navigate(
                                returnTo,
                                {
                                    replace: true,
                                }
                            );

                            return;

                        }


                        navigate(
                            "/",
                            {
                                replace: true,
                            }
                        );

                    }, 800);


                    return;

                }


                /* =================================================
                   RESET PASSWORD
                ================================================= */

                sessionStorage.setItem(
                    "otpVerified",
                    "true"
                );


                sessionStorage.setItem(
                    "verifiedResetEmail",
                    email
                );


                setSuccess(
                    "OTP Verified!"
                );


                setTimeout(() => {

                    navigate(
                        "/reset-password",
                        {
                            replace: true,
                        }
                    );

                }, 800);

            } catch (error) {

                console.error(
                    "OTP verification error:",
                    error
                );


                setError(
                    "Something went wrong. Please try again."
                );


                setLoading(false);

            }

        };


    /* =====================================================
       RESEND OTP
    ===================================================== */

    const handleResendOtp =
        async () => {

            if (
                timer > 0 ||
                resendLoading
            ) {

                return;

            }


            setResendLoading(true);

            setError("");
            setSuccess("");


            try {

                await new Promise(
                    (resolve) =>
                        setTimeout(
                            resolve,
                            1000
                        )
                );


                setOtp([
                    "",
                    "",
                    "",
                    "",
                    "",
                    "",
                ]);


                setTimer(60);


                setSuccess(
                    "OTP resent successfully."
                );


                inputRefs.current[
                    0
                ]?.focus();

            } catch (error) {

                setError(
                    "Unable to resend OTP."
                );

            } finally {

                setResendLoading(
                    false
                );

            }

        };


    /* =====================================================
       MASK EMAIL
    ===================================================== */

    const maskedEmail =
        email
            ? email.replace(
                /^(.{2})(.*)(@.*)$/,
                (
                    _,
                    first,
                    middle,
                    domain
                ) =>
                    `${first}${"*".repeat(
                        Math.min(
                            middle.length,
                            5
                        )
                    )}${domain}`
            )
            : "";


    /* =====================================================
       BACK PATH
    ===================================================== */

    const backPath =
        verificationType === "login"
            ? "/login"
            : verificationType === "register"
                ? "/register"
                : "/forgot-password";


    /* =====================================================
       RENDER
    ===================================================== */

    return (

        <main
            className="
                auth-page
                verify-otp-page
            "
        >

            <div className="container">

                <div
                    className="
                        row
                        justify-content-center
                        align-items-center
                        min-vh-100
                    "
                >

                    <div
                        className="
                            col-lg-5
                            col-md-7
                        "
                    >

                        <div
                            className="
                                auth-card
                            "
                        >


                            {/* =====================================
                                LOGO
                            ===================================== */}

                            <div
                                className="
                                    auth-logo
                                    text-center
                                    mb-4
                                "
                            >

                                <Link to="/">

                                    <img
                                        src="/images/sjr-crownia.png"
                                        alt="SJR CROWNIA"
                                        className="
                                            auth-logo-image
                                        "
                                    />

                                </Link>


                                <h1
                                    className="
                                        auth-title
                                        mt-3
                                    "
                                >
                                    Verify OTP
                                </h1>


                                <p
                                    className="
                                        auth-subtitle
                                    "
                                >
                                    Enter the 6-digit OTP
                                    sent to
                                </p>


                                <strong
                                    className="
                                        verify-email
                                    "
                                >
                                    {maskedEmail}
                                </strong>

                            </div>


                            {/* =====================================
                                ERROR
                            ===================================== */}

                            {error && (

                                <div
                                    className="
                                        alert
                                        alert-danger
                                    "
                                >

                                    {error}

                                </div>

                            )}


                            {/* =====================================
                                SUCCESS
                            ===================================== */}

                            {success && (

                                <div
                                    className="
                                        alert
                                        alert-success
                                    "
                                >

                                    {success}

                                </div>

                            )}


                            {/* =====================================
                                OTP FORM
                            ===================================== */}

                            <form
                                onSubmit={
                                    handleSubmit
                                }
                            >

                                <div
                                    className="
                                        otp-input-container
                                    "
                                    onPaste={
                                        handlePaste
                                    }
                                >

                                    {otp.map(
                                        (
                                            digit,
                                            index
                                        ) => (

                                            <input
                                                key={
                                                    index
                                                }

                                                ref={
                                                    (
                                                        element
                                                    ) =>
                                                        (
                                                            inputRefs.current[
                                                                index
                                                            ] =
                                                            element
                                                        )
                                                }

                                                className="
                                                    otp-input
                                                "

                                                type="text"

                                                inputMode="numeric"

                                                autoComplete={
                                                    index === 0
                                                        ? "one-time-code"
                                                        : "off"
                                                }

                                                maxLength={1}

                                                value={
                                                    digit
                                                }

                                                disabled={
                                                    loading
                                                }

                                                onChange={
                                                    (
                                                        event
                                                    ) =>
                                                        handleOtpChange(
                                                            index,
                                                            event.target.value
                                                        )
                                                }

                                                onKeyDown={
                                                    (
                                                        event
                                                    ) =>
                                                        handleKeyDown(
                                                            index,
                                                            event
                                                        )
                                                }

                                            />

                                        )
                                    )}

                                </div>


                                {/* =================================
                                    VERIFY BUTTON
                                ================================= */}

                                <button
                                    type="submit"

                                    className="
                                        btn
                                        btn-primary
                                        w-100
                                        auth-submit-button
                                        mt-4
                                    "

                                    disabled={
                                        loading
                                    }
                                >

                                    {loading
                                        ? "Verifying..."
                                        : "Verify OTP"}

                                </button>

                            </form>


                            {/* =====================================
                                RESEND
                            ===================================== */}

                            <div
                                className="
                                    text-center
                                    mt-4
                                "
                            >

                                {timer > 0 ? (

                                    <p
                                        className="
                                            otp-timer
                                        "
                                    >

                                        Resend OTP in{" "}

                                        <strong>
                                            {timer}s
                                        </strong>

                                    </p>

                                ) : (

                                    <button
                                        type="button"

                                        className="
                                            resend-otp-button
                                        "

                                        onClick={
                                            handleResendOtp
                                        }

                                        disabled={
                                            resendLoading
                                        }
                                    >

                                        {resendLoading
                                            ? "Sending..."
                                            : "Resend OTP"}

                                    </button>

                                )}

                            </div>


                            {/* =====================================
                                BACK
                            ===================================== */}

                            <div
                                className="
                                    text-center
                                    mt-3
                                "
                            >

                                <Link
                                    to={backPath}
                                    className="
                                        auth-back-link
                                    "
                                >

                                    <i
                                        className="
                                            bi
                                            bi-arrow-left
                                            me-2
                                        "
                                    ></i>

                                    Go Back

                                </Link>

                            </div>


                            {/* =====================================
                                DEVELOPMENT OTP
                            ===================================== */}

                            <div
                                className="
                                    alert
                                    alert-info
                                    mt-4
                                    mb-0
                                "
                            >

                                <strong>
                                    Development OTP:
                                </strong>{" "}

                                123456

                            </div>

                        </div>

                    </div>

                </div>

            </div>

        </main>

    );

};


export default VerifyOTP;