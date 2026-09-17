import React from "react";

import "bootstrap-icons/font/bootstrap-icons.css";
import "../../styles/giftcard/GiftCardBalance.css";


const GiftCardBalance = ({
    balance = 0,
    cardCount = 0,
}) => {

    const safeBalance = Number(balance) || 0;
    const safeCardCount = Number(cardCount) || 0;


    return (
        <section className="gift-card-balance">

            {/* =========================================
                CARD HEADER
            ========================================= */}

            <div className="gift-card-balance-header">

                <div className="gift-card-balance-icon">

                    <i className="bi bi-gift-fill"></i>

                </div>


                <div className="gift-card-balance-title">

                    <span>
                        Gift Card Balance
                    </span>

                    <small>
                        Available balance
                    </small>

                </div>

            </div>


            {/* =========================================
                BALANCE
            ========================================= */}

            <div className="gift-card-balance-amount">

                <span className="currency">
                    ₹
                </span>

                <strong>
                    {safeBalance.toLocaleString("en-IN", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                    })}
                </strong>

            </div>


            {/* =========================================
                FOOTER
            ========================================= */}

            <div className="gift-card-balance-footer">

                <div className="gift-card-count">

                    <i className="bi bi-credit-card"></i>

                    <span>
                        {safeCardCount}{" "}
                        {safeCardCount === 1
                            ? "Gift Card"
                            : "Gift Cards"}
                    </span>

                </div>


                <div className="gift-card-secure">

                    <i className="bi bi-shield-check"></i>

                    <span>
                        Secure Balance
                    </span>

                </div>

            </div>

        </section>
    );
};


export default GiftCardBalance;