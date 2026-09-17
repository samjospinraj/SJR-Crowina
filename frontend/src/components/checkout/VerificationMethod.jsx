import React, { useEffect, useId, useMemo, useState } from "react";

import "bootstrap-icons/font/bootstrap-icons.css";
import "../../styles/checkout/VerificationMethod.css";


/* =====================================================
   VERIFICATION METHODS
===================================================== */

const METHODS = [
    {
        id: "email",
        icon: "bi bi-envelope-fill",
        title: "Email",
        description:
            "Receive verification code by email",
    },

    {
        id: "sms",
        icon: "bi bi-chat-text-fill",
        title: "SMS",
        description:
            "Receive verification code by SMS",
    },

    {
        id: "whatsapp",
        icon: "bi bi-whatsapp",
        title: "WhatsApp",
        description:
            "Receive verification code on WhatsApp",
    },

    {
        id: "telegram",
        icon: "bi bi-telegram",
        title: "Telegram",
        description:
            "Receive verification code on Telegram",
    },
];


/* =====================================================
   DEFAULT METHOD
===================================================== */

const DEFAULT_METHOD = "sms";


/* =====================================================
   COMPONENT
===================================================== */

const VerificationMethod = ({
    value = DEFAULT_METHOD,
    onChange,
    disabled = false,
}) => {

    const titleId = useId();


    /* =================================================
       SAFE SELECTED METHOD
    ================================================= */

    const selectedMethod = useMemo(() => {

        return (
            METHODS.find(
                (method) =>
                    method.id === value
            ) ||
            METHODS.find(
                (method) =>
                    method.id === DEFAULT_METHOD
            )
        );

    }, [value]);


    /* =================================================
       INTERNAL FOCUS
    ================================================= */

    const [
        focusedIndex,
        setFocusedIndex,
    ] = useState(
        Math.max(
            0,
            METHODS.findIndex(
                (method) =>
                    method.id ===
                    (selectedMethod?.id ||
                        DEFAULT_METHOD)
            )
        )
    );


    /* =================================================
       SYNC FOCUS WITH VALUE
    ================================================= */

    useEffect(() => {

        const index =
            METHODS.findIndex(
                (method) =>
                    method.id ===
                    selectedMethod?.id
            );

        if (index >= 0) {
            setFocusedIndex(index);
        }

    }, [selectedMethod]);


    /* =================================================
       SELECT METHOD
    ================================================= */

    const selectMethod = (methodId) => {

        if (disabled) {
            return;
        }


        const exists =
            METHODS.some(
                (method) =>
                    method.id === methodId
            );


        if (!exists) {
            return;
        }


        if (methodId !== value) {

            if (
                typeof onChange ===
                "function"
            ) {

                onChange(methodId);

            }

        }

    };


    /* =================================================
       KEYBOARD NAVIGATION
    ================================================= */

    const handleKeyDown = (
        event,
        index
    ) => {

        if (disabled) {
            return;
        }


        let nextIndex = index;


        switch (event.key) {

            case "ArrowRight":
            case "ArrowDown":

                event.preventDefault();

                nextIndex =
                    (index + 1) %
                    METHODS.length;

                break;


            case "ArrowLeft":
            case "ArrowUp":

                event.preventDefault();

                nextIndex =
                    (
                        index -
                        1 +
                        METHODS.length
                    ) %
                    METHODS.length;

                break;


            case "Home":

                event.preventDefault();

                nextIndex = 0;

                break;


            case "End":

                event.preventDefault();

                nextIndex =
                    METHODS.length - 1;

                break;


            case "Enter":
            case " ":

                event.preventDefault();

                selectMethod(
                    METHODS[index].id
                );

                return;


            default:
                return;

        }


        setFocusedIndex(
            nextIndex
        );

        selectMethod(
            METHODS[nextIndex].id
        );

    };


    /* =================================================
       FOCUS METHOD
    ================================================= */

    const handleFocus = (index) => {

        setFocusedIndex(index);

    };


    /* =================================================
       RENDER
    ================================================= */

    return (

        <section
            className={[
                "verification-method",
                disabled
                    ? "disabled"
                    : "",
            ]
                .filter(Boolean)
                .join(" ")}

            aria-labelledby={titleId}
        >

            {/* =================================================
                HEADER
            ================================================= */}

            <header className="verification-method-header">

                <span className="verification-step-label">
                    VERIFICATION
                </span>


                <div className="verification-title-row">

                    <div
                        className="verification-title-icon"
                        aria-hidden="true"
                    >

                        <i className="bi bi-shield-check" />

                    </div>


                    <div className="verification-title-content">

                        <h3 id={titleId}>
                            Select Verification Method
                        </h3>

                        <p>
                            Choose how you want to
                            receive your verification
                            code.
                        </p>

                    </div>

                </div>

            </header>


            {/* =================================================
                METHODS
            ================================================= */}

            <div
                className="verification-method-list"

                role="radiogroup"

                aria-labelledby={titleId}
            >

                {METHODS.map(
                    (method, index) => {

                        const active =
                            selectedMethod?.id ===
                            method.id;


                        const focused =
                            focusedIndex ===
                            index;


                        return (

                            <button
                                key={method.id}

                                type="button"

                                role="radio"

                                aria-checked={
                                    active
                                }

                                aria-label={
                                    `${method.title}: ${method.description}`
                                }

                                tabIndex={
                                    active ||
                                    (
                                        !value &&
                                        index === 0
                                    )
                                        ? 0
                                        : -1
                                }

                                disabled={disabled}

                                className={[
                                    "verification-method-item",

                                    active
                                        ? "selected"
                                        : "",

                                    focused
                                        ? "focused"
                                        : "",
                                ]
                                    .filter(Boolean)
                                    .join(" ")}

                                onClick={() =>
                                    selectMethod(
                                        method.id
                                    )
                                }

                                onKeyDown={(event) =>
                                    handleKeyDown(
                                        event,
                                        index
                                    )
                                }

                                onFocus={() =>
                                    handleFocus(
                                        index
                                    )
                                }
                            >

                                {/* ICON */}

                                <span
                                    className={[
                                        "verification-icon",
                                        method.id,
                                    ]
                                        .filter(Boolean)
                                        .join(" ")}

                                    aria-hidden="true"
                                >

                                    <i
                                        className={
                                            method.icon
                                        }
                                    />

                                </span>


                                {/* CONTENT */}

                                <span className="verification-content">

                                    <span className="verification-method-title-row">

                                        <strong>
                                            {
                                                method.title
                                            }
                                        </strong>

                                        {active && (
                                            <span className="verification-selected-label">
                                                Selected
                                            </span>
                                        )}

                                    </span>


                                    <small>
                                        {
                                            method.description
                                        }
                                    </small>

                                </span>


                                {/* RADIO */}

                                <span
                                    className={[
                                        "verification-radio",
                                        active
                                            ? "selected"
                                            : "",
                                    ]
                                        .filter(Boolean)
                                        .join(" ")}

                                    aria-hidden="true"
                                >

                                    {active && (
                                        <i className="bi bi-check-lg" />
                                    )}

                                </span>

                            </button>

                        );

                    }
                )}

            </div>


            {/* =================================================
                SELECTED MESSAGE
            ================================================= */}

            {selectedMethod && (

                <div
                    className="verification-selected-message"
                    role="status"
                    aria-live="polite"
                >

                    <span
                        className="verification-success-icon"
                        aria-hidden="true"
                    >

                        <i className="bi bi-check-circle-fill" />

                    </span>


                    <span>

                        Verification code will be
                        sent through{" "}

                        <strong>
                            {
                                selectedMethod.title
                            }
                        </strong>

                    </span>

                </div>

            )}

        </section>

    );

};


export default VerificationMethod;