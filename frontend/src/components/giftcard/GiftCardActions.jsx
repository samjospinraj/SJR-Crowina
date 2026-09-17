import React, { useState } from "react";

import "bootstrap-icons/font/bootstrap-icons.css";
import "../../styles/giftcard/GiftCardActions.css";

const GiftCardActions = ({ addGiftCard }) => {
    const [code, setCode] = useState("");
    const [message, setMessage] = useState("");
    const [messageType, setMessageType] = useState("");
    const [loading, setLoading] = useState(false);

    const handleChange = (e) => {
        setCode(
            e.target.value
                .toUpperCase()
                .replace(/\s/g, "")
        );

        setMessage("");
        setMessageType("");
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        const giftCardCode = code.trim();

        if (!giftCardCode) {
            setMessage("Please enter a gift card code.");
            setMessageType("error");
            return;
        }

        if (typeof addGiftCard !== "function") {
            setMessage("Gift card service is unavailable.");
            setMessageType("error");
            return;
        }

        try {
            setLoading(true);

            const result = await addGiftCard(
                giftCardCode
            );

            if (result === true || result?.success) {
                setMessage(
                    result?.message ||
                    "Gift card applied successfully."
                );

                setMessageType("success");
                setCode("");
            } else {
                setMessage(
                    result?.message ||
                    "Invalid or expired gift card."
                );

                setMessageType("error");
            }
        } catch (error) {
            console.error(
                "Gift card error:",
                error
            );

            setMessage(
                "Unable to apply gift card. Please try again."
            );

            setMessageType("error");
        } finally {
            setLoading(false);
        }
    };

    const clearCode = () => {
        setCode("");
        setMessage("");
        setMessageType("");
    };

    return (
        <section className="gift-card-actions">

            {/* HEADER */}

            <div className="gift-card-actions-header">

                <div className="gift-card-actions-icon">
                    <i className="bi bi-gift-fill"></i>
                </div>

                <div>
                    <span className="gift-card-actions-label">
                        GIFT CARD
                    </span>

                    <h2>
                        Apply Gift Card
                    </h2>

                    <p>
                        Enter your gift card code to
                        add the balance to your account.
                    </p>
                </div>

            </div>


            {/* FORM */}

            <form
                className="gift-card-form"
                onSubmit={handleSubmit}
            >

                <div className="gift-card-input-wrapper">

                    <i className="bi bi-ticket-perforated-fill"></i>

                    <input
                        type="text"
                        value={code}
                        onChange={handleChange}
                        placeholder="Enter gift card code"
                        maxLength={30}
                        autoComplete="off"
                        disabled={loading}
                    />

                    {code && (
                        <button
                            type="button"
                            className="gift-card-clear"
                            onClick={clearCode}
                            disabled={loading}
                            aria-label="Clear code"
                        >
                            <i className="bi bi-x-circle-fill"></i>
                        </button>
                    )}

                </div>


                <button
                    type="submit"
                    className="apply-gift-card-button"
                    disabled={loading || !code.trim()}
                >

                    {loading ? (
                        <>
                            <span className="gift-card-spinner"></span>
                            Applying...
                        </>
                    ) : (
                        <>
                            <i className="bi bi-check-circle-fill"></i>
                            Apply Gift Card
                        </>
                    )}

                </button>

            </form>


            {/* MESSAGE */}

            {message && (
                <div
                    className={`gift-card-message ${messageType}`}
                    role="alert"
                >

                    <i
                        className={
                            messageType === "success"
                                ? "bi bi-check-circle-fill"
                                : "bi bi-exclamation-circle-fill"
                        }
                    ></i>

                    <span>
                        {message}
                    </span>

                </div>
            )}


            {/* SECURITY */}

            <div className="gift-card-help">

                <i className="bi bi-shield-check"></i>

                <span>
                    Your gift card is securely applied
                    to your SJR CROWNIA account.
                </span>

            </div>

        </section>
    );
};

export default GiftCardActions;