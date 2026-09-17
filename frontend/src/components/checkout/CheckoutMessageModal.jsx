import React, {
    useEffect,
    useRef,
} from "react";

import "bootstrap-icons/font/bootstrap-icons.css";
import "../../styles/checkout/CheckoutMessageModal.css";


/* =====================================================
   MESSAGE TYPES
===================================================== */

const MESSAGE_TYPES = [
    "success",
    "error",
    "warning",
    "info",
];


/* =====================================================
   MESSAGE ICONS
===================================================== */

const MESSAGE_ICONS = {
    success: "bi bi-check-circle-fill",
    error: "bi bi-x-circle-fill",
    warning: "bi bi-exclamation-triangle-fill",
    info: "bi bi-info-circle-fill",
};


/* =====================================================
   COMPONENT
===================================================== */

const CheckoutMessageModal = ({
    isOpen = false,
    type = "info",
    title = "Checkout",
    message = "",
    primaryText = "OK",
    secondaryText = "",
    showHomeButton = false,
    onPrimary,
    onClose,
    onHome,
}) => {

    const primaryButtonRef =
        useRef(null);


    /* =================================================
       NORMALIZE TYPE
    ================================================= */

    const messageType =
        MESSAGE_TYPES.includes(type)
            ? type
            : "info";


    /* =================================================
       ESCAPE + AUTO FOCUS
    ================================================= */

    useEffect(() => {

        if (!isOpen) {
            return;
        }


        const handleKeyDown = (event) => {

            if (
                event.key === "Escape" &&
                typeof onClose === "function"
            ) {

                onClose();

            }

        };


        document.addEventListener(
            "keydown",
            handleKeyDown
        );


        const timer =
            window.setTimeout(() => {

                primaryButtonRef.current?.focus();

            }, 0);


        return () => {

            document.removeEventListener(
                "keydown",
                handleKeyDown
            );

            window.clearTimeout(timer);

        };

    }, [
        isOpen,
        onClose,
    ]);


    /* =================================================
       BODY SCROLL LOCK
    ================================================= */

    useEffect(() => {

        if (!isOpen) {
            return;
        }


        const previousOverflow =
            document.body.style.overflow;


        document.body.style.overflow =
            "hidden";


        return () => {

            document.body.style.overflow =
                previousOverflow;

        };

    }, [isOpen]);


    /* =================================================
       CLOSE
    ================================================= */

    const handleClose = () => {

        if (
            typeof onClose ===
            "function"
        ) {

            onClose();

        }

    };


    /* =================================================
       PRIMARY
    ================================================= */

    const handlePrimary = () => {

        if (
            typeof onPrimary ===
            "function"
        ) {

            onPrimary();

            return;

        }


        handleClose();

    };


    /* =================================================
       HOME
    ================================================= */

    const handleHome = () => {

        if (
            typeof onHome ===
            "function"
        ) {

            onHome();

            return;

        }


        handleClose();

    };


    /* =================================================
       OVERLAY
    ================================================= */

    const handleOverlayMouseDown = (
        event
    ) => {

        if (
            event.target !==
            event.currentTarget
        ) {

            return;

        }


        handleClose();

    };


    /* =================================================
       NOT OPEN
    ================================================= */

    if (!isOpen) {
        return null;
    }


    const iconClass =
        MESSAGE_ICONS[messageType];


    /* =================================================
       RENDER
    ================================================= */

    return (
        <div
            className="checkout-message-overlay"
            role="presentation"
            onMouseDown={
                handleOverlayMouseDown
            }
        >

            <div
                className={
                    `checkout-message-modal ` +
                    `checkout-message-${messageType}`
                }
                role="dialog"
                aria-modal="true"
                aria-labelledby="checkout-message-title"
                aria-describedby={
                    message
                        ? "checkout-message-description"
                        : undefined
                }
                onMouseDown={(event) =>
                    event.stopPropagation()
                }
            >

                {/* CLOSE */}

                <button
                    type="button"
                    className="checkout-message-close"
                    onClick={handleClose}
                    aria-label="Close message"
                >
                    <i
                        className="bi bi-x-lg"
                        aria-hidden="true"
                    />
                </button>


                {/* ICON */}

                <div
                    className="checkout-message-icon"
                    aria-hidden="true"
                >
                    <i className={iconClass} />
                </div>


                {/* CONTENT */}

                <div className="checkout-message-content">

                    <h2 id="checkout-message-title">
                        {title}
                    </h2>


                    {message && (
                        <p
                            id="checkout-message-description"
                        >
                            {message}
                        </p>
                    )}

                </div>


                {/* ACTIONS */}

                <div className="checkout-message-actions">

                    {showHomeButton && (
                        <button
                            type="button"
                            className="checkout-message-home"
                            onClick={handleHome}
                        >
                            <i
                                className="bi bi-house"
                                aria-hidden="true"
                            />

                            <span>
                                Back to Home
                            </span>
                        </button>
                    )}


                    {secondaryText && (
                        <button
                            type="button"
                            className="checkout-message-secondary"
                            onClick={handleClose}
                        >
                            {secondaryText}
                        </button>
                    )}


                    <button
                        ref={primaryButtonRef}
                        type="button"
                        className={
                            `checkout-message-primary ` +
                            `checkout-message-primary-${messageType}`
                        }
                        onClick={handlePrimary}
                    >
                        {primaryText}
                    </button>

                </div>

            </div>

        </div>
    );
};


export default CheckoutMessageModal;