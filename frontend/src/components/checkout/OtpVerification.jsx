import React, {
    useCallback,
    useEffect,
    useRef,
    useState,
} from "react";

import VerificationInput from "./VerificationInput";

import "bootstrap-icons/font/bootstrap-icons.css";
import "../../styles/checkout/OtpVerification.css";


/* =====================================================
   CONSTANTS
===================================================== */

const OTP_LENGTH = 6;
const RESEND_SECONDS = 60;


/* =====================================================
   COMPONENT
===================================================== */

const OtpVerification = ({
    method = "",
    identifier = "",
    onVerify,
    onResend,
    loading = false,
}) => {

    /* =================================================
       STATE
    ================================================= */

    const [otp, setOtp] = useState(
        () => Array(OTP_LENGTH).fill("")
    );

    const [seconds, setSeconds] =
        useState(RESEND_SECONDS);

    const [error, setError] =
        useState("");

    const [resending, setResending] =
        useState(false);


    /* =================================================
       REFS
    ================================================= */

    const inputRefs = useRef([]);

    const mountedRef = useRef(true);


    /* =================================================
       MOUNT / UNMOUNT
    ================================================= */

    useEffect(() => {

        return () => {
            mountedRef.current = false;
        };

    }, []);


    /* =================================================
       FOCUS INPUT
    ================================================= */

    const focusInput = useCallback(
        (index = 0) => {

            const safeIndex = Math.max(
                0,
                Math.min(
                    index,
                    OTP_LENGTH - 1
                )
            );

            window.setTimeout(() => {

                inputRefs.current[
                    safeIndex
                ]?.focus();

            }, 50);

        },
        []
    );


    /* =================================================
       RESET OTP
    ================================================= */

    const resetOtp = useCallback(
        (shouldFocus = true) => {

            setOtp(
                Array(OTP_LENGTH).fill("")
            );

            setError("");

            if (shouldFocus) {
                focusInput(0);
            }

        },
        [focusInput]
    );


    /* =================================================
       RESET WHEN CONTACT CHANGES
    ================================================= */

    useEffect(() => {

        setOtp(
            Array(OTP_LENGTH).fill("")
        );

        setSeconds(
            RESEND_SECONDS
        );

        setError("");

        focusInput(0);

    }, [
        method,
        identifier,
        focusInput,
    ]);


    /* =================================================
       INITIAL FOCUS
    ================================================= */

    useEffect(() => {

        focusInput(0);

    }, [focusInput]);


    /* =================================================
       RESEND TIMER
    ================================================= */

    useEffect(() => {

        if (seconds <= 0) {
            return undefined;
        }

        const timer =
            window.setInterval(() => {

                setSeconds(
                    previous =>
                        previous > 0
                            ? previous - 1
                            : 0
                );

            }, 1000);

        return () => {
            window.clearInterval(timer);
        };

    }, [seconds]);


    /* =================================================
       HANDLE CHANGE
    ================================================= */

    const handleChange = (
        index,
        value
    ) => {

        if (
            loading ||
            resending
        ) {
            return;
        }

        if (!/^\d?$/.test(value)) {
            return;
        }

        const nextOtp = [...otp];

        nextOtp[index] = value;

        setOtp(nextOtp);

        setError("");

        if (
            value &&
            index < OTP_LENGTH - 1
        ) {

            focusInput(index + 1);

        }

    };


    /* =================================================
       HANDLE KEY DOWN
    ================================================= */

    const handleKeyDown = (
        index,
        event
    ) => {

        if (
            loading ||
            resending
        ) {
            return;
        }


        /* BACKSPACE */

        if (
            event.key ===
            "Backspace"
        ) {

            event.preventDefault();

            const nextOtp = [...otp];

            if (nextOtp[index]) {

                nextOtp[index] = "";

                setOtp(nextOtp);

                return;
            }

            if (index > 0) {

                nextOtp[index - 1] = "";

                setOtp(nextOtp);

                focusInput(index - 1);

            }

            return;
        }


        /* LEFT */

        if (
            event.key === "ArrowLeft" &&
            index > 0
        ) {

            event.preventDefault();

            focusInput(index - 1);

            return;
        }


        /* RIGHT */

        if (
            event.key === "ArrowRight" &&
            index < OTP_LENGTH - 1
        ) {

            event.preventDefault();

            focusInput(index + 1);

            return;
        }


        /* HOME */

        if (
            event.key === "Home"
        ) {

            event.preventDefault();

            focusInput(0);

            return;
        }


        /* END */

        if (
            event.key === "End"
        ) {

            event.preventDefault();

            focusInput(
                OTP_LENGTH - 1
            );

        }

    };


    /* =================================================
       HANDLE PASTE
    ================================================= */

    const handlePaste = (
        event
    ) => {

        if (
            loading ||
            resending
        ) {
            return;
        }

        event.preventDefault();

        const pastedValue =
            event.clipboardData
                ?.getData("text")
                ?.replace(/\D/g, "")
                .slice(
                    0,
                    OTP_LENGTH
                );

        if (!pastedValue) {
            return;
        }

        const nextOtp =
            Array(OTP_LENGTH).fill("");

        pastedValue
            .split("")
            .forEach(
                (digit, index) => {

                    nextOtp[index] =
                        digit;

                }
            );

        setOtp(nextOtp);

        setError("");

        const focusIndex =
            Math.min(
                pastedValue.length,
                OTP_LENGTH - 1
            );

        focusInput(focusIndex);

    };


    /* =================================================
       VERIFY OTP
    ================================================= */

    const handleVerify = async () => {

        if (
            loading ||
            resending
        ) {
            return;
        }

        const otpValue =
            otp.join("");


        /* VALIDATION */

        if (
            !/^\d{6}$/.test(
                otpValue
            )
        ) {

            setError(
                "Please enter the complete 6-digit OTP."
            );

            const firstEmptyIndex =
                otp.findIndex(
                    digit => !digit
                );

            focusInput(
                firstEmptyIndex >= 0
                    ? firstEmptyIndex
                    : 0
            );

            return;
        }


        if (
            typeof onVerify !==
            "function"
        ) {

            setError(
                "OTP verification is unavailable."
            );

            return;
        }


        try {

            setError("");

            const result =
                await onVerify(
                    otpValue
                );


            if (
                result &&
                result.success === false
            ) {

                setError(
                    result.message ||
                    "Invalid OTP. Please try again."
                );

            }

        } catch (verifyError) {

            console.error(
                "OTP verification error:",
                verifyError
            );

            setError(
                verifyError?.message ||
                "Unable to verify OTP. Please try again."
            );

        }

    };


    /* =================================================
       RESEND OTP
    ================================================= */

    const handleResend = async () => {

        if (
            loading ||
            resending ||
            seconds > 0
        ) {
            return;
        }

        if (
            typeof onResend !==
            "function"
        ) {

            setError(
                "OTP resend is unavailable."
            );

            return;
        }


        try {

            setResending(true);

            setError("");


            const result =
                await onResend();


            if (
                result &&
                result.success === false
            ) {

                setError(
                    result.message ||
                    "Unable to resend OTP."
                );

                return;
            }


            resetOtp(false);

            setSeconds(
                RESEND_SECONDS
            );

            focusInput(0);

        } catch (resendError) {

            console.error(
                "OTP resend error:",
                resendError
            );

            setError(
                resendError?.message ||
                "Unable to resend OTP. Please try again."
            );

        } finally {

            if (mountedRef.current) {
                setResending(false);
            }

        }

    };


    /* =================================================
       MASK IDENTIFIER
    ================================================= */

    const getMaskedIdentifier = () => {

        const value =
            String(
                identifier || ""
            ).trim();


        if (!value) {
            return "your selected contact";
        }


        /* EMAIL */

        if (
            method === "email"
        ) {

            const parts =
                value.split("@");

            if (
                parts.length === 2 &&
                parts[0] &&
                parts[1]
            ) {

                const username =
                    parts[0];

                if (
                    username.length <= 2
                ) {

                    return `${username}***@${parts[1]}`;

                }

                return `${username.slice(
                    0,
                    2
                )}***@${parts[1]}`;

            }

        }


        /* PHONE */

        if (
            method === "sms" ||
            method === "whatsapp"
        ) {

            const digits =
                value.replace(
                    /\D/g,
                    ""
                );

            if (
                digits.length >= 4
            ) {

                return `******${digits.slice(
                    -4
                )}`;

            }

        }


        /* TELEGRAM */

        if (
            method === "telegram"
        ) {

            const username =
                value.replace(
                    /^@/,
                    ""
                );

            if (
                username.length > 4
            ) {

                return `@${username.slice(
                    0,
                    2
                )}***${username.slice(
                    -2
                )}`;

            }

            return `@${username}`;

        }


        return value;

    };


    /* =================================================
       METHOD LABEL
    ================================================= */

    const getMethodLabel = () => {

        const labels = {
            email: "email",
            sms: "SMS",
            whatsapp: "WhatsApp",
            telegram: "Telegram",
        };

        return (
            labels[method] ||
            "your selected method"
        );

    };


    /* =================================================
       VALUES
    ================================================= */

    const otpValue =
        otp.join("");

    const isOtpComplete =
        /^\d{6}$/.test(
            otpValue
        );

    const maskedIdentifier =
        getMaskedIdentifier();

    const methodLabel =
        getMethodLabel();


    /* =================================================
       RENDER
    ================================================= */

    return (

        <section
            className="otp-verification"
            aria-labelledby="otp-verification-title"
        >

            {/* HEADER */}

            <header className="otp-header">

                <div
                    className="otp-icon"
                    aria-hidden="true"
                >
                    <i className="bi bi-shield-lock-fill" />
                </div>

                <span className="otp-step-label">
                    VERIFICATION
                </span>

                <h2
                    id="otp-verification-title"
                >
                    Verify OTP
                </h2>

                <p>
                    Enter the 6-digit
                    verification code sent
                    through{" "}
                    <strong>
                        {methodLabel}
                    </strong>
                </p>

                <div
                    className="otp-identifier"
                    aria-label={`Verification code sent to ${maskedIdentifier}`}
                >

                    <i
                        className="bi bi-send"
                        aria-hidden="true"
                    />

                    <span>
                        {maskedIdentifier}
                    </span>

                </div>

            </header>


            {/* OTP INPUT */}

            <div className="otp-input-section">

                <label
                    className="otp-input-label"
                    htmlFor="otp-digit-1"
                >
                    Verification Code
                </label>

                <div
                    className="otp-input-list"
                    role="group"
                    aria-label="Enter 6 digit OTP"
                    onPaste={handlePaste}
                >

                    {otp.map(
                        (
                            digit,
                            index
                        ) => (

                            <VerificationInput
                                key={index}
                                inputRef={(element) => {
                                    inputRefs.current[
                                        index
                                    ] = element;
                                }}
                                value={digit}
                                onChange={(event) =>
                                    handleChange(
                                        index,
                                        event.target.value
                                    )
                                }
                                onKeyDown={(event) =>
                                    handleKeyDown(
                                        index,
                                        event
                                    )
                                }
                                ariaLabel={`OTP digit ${index + 1}`}
                                disabled={
                                    loading ||
                                    resending
                                }
                            />

                        )
                    )}

                </div>

                <span className="otp-input-hint">
                    Enter the 6-digit code
                    received on your selected
                    contact.
                </span>

            </div>


            {/* ERROR */}

            {error && (

                <div
                    className="otp-error"
                    role="alert"
                    aria-live="assertive"
                >

                    <i className="bi bi-exclamation-circle-fill" />

                    <span>
                        {error}
                    </span>

                </div>

            )}


            {/* VERIFY BUTTON */}

            <button
                type="button"
                className="otp-verify-btn"
                disabled={
                    !isOtpComplete ||
                    loading ||
                    resending
                }
                onClick={handleVerify}
            >

                {loading ? (

                    <>
                        <span className="otp-spinner" />

                        <span>
                            Verifying...
                        </span>
                    </>

                ) : (

                    <>
                        <span>
                            Verify OTP
                        </span>

                        <i className="bi bi-arrow-right" />
                    </>

                )}

            </button>


            {/* RESEND */}

            <div
                className="otp-resend"
                aria-live="polite"
            >

                <span>
                    Didn't receive the code?
                </span>

                {seconds > 0 ? (

                    <strong>
                        Resend in {seconds}s
                    </strong>

                ) : (

                    <button
                        type="button"
                        onClick={handleResend}
                        disabled={
                            loading ||
                            resending
                        }
                    >

                        {resending ? (

                            <>
                                <span className="otp-small-spinner" />
                                Sending...
                            </>

                        ) : (

                            <>
                                <i className="bi bi-arrow-clockwise" />
                                Resend Code
                            </>

                        )}

                    </button>

                )}

            </div>


            {/* SECURITY */}

            <div
                className="otp-security"
                role="note"
            >

                <span
                    className="otp-security-icon"
                    aria-hidden="true"
                >
                    <i className="bi bi-shield-check" />
                </span>

                <div>

                    <strong>
                        Secure Verification
                    </strong>

                    <p>
                        Never share your OTP
                        with anyone.
                    </p>

                </div>

            </div>

        </section>

    );
};


export default OtpVerification;