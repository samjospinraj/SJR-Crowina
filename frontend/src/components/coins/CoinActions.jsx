import React from "react";

import "bootstrap-icons/font/bootstrap-icons.css";
import "../../styles/coins/CoinActions.css";

const CoinActions = ({
    addCoins,
    redeemCoins,
    coinBalance = 0,
}) => {
    const balance = Number(coinBalance) || 0;

    const canEarn = typeof addCoins === "function";
    const canRedeem =
        typeof redeemCoins === "function" &&
        balance >= 50;

    const handleEarn = () => {
        if (!canEarn) return;

        addCoins(50, "Daily Reward");
    };

    const handleRedeem = () => {
        if (!canRedeem) return;

        redeemCoins(50, "Coins Redeemed");
    };

    return (
        <section className="coin-actions">

            {/* Earn Coins */}
            <button
                type="button"
                className="coin-action-button earn"
                onClick={handleEarn}
                disabled={!canEarn}
            >
                <span className="coin-action-icon">
                    <i className="bi bi-plus-circle-fill"></i>
                </span>

                <span className="coin-action-content">
                    <strong>Earn 50 Coins</strong>
                    <small>Get your daily reward</small>
                </span>

                <i className="bi bi-chevron-right coin-action-arrow"></i>
            </button>


            {/* Redeem Coins */}
            <button
                type="button"
                className="coin-action-button redeem"
                onClick={handleRedeem}
                disabled={!canRedeem}
                title={
                    balance < 50
                        ? "You need at least 50 coins"
                        : "Redeem 50 coins"
                }
            >
                <span className="coin-action-icon">
                    <i className="bi bi-gift-fill"></i>
                </span>

                <span className="coin-action-content">
                    <strong>Redeem 50 Coins</strong>

                    <small>
                        {balance >= 50
                            ? "Use your SJR Coins"
                            : "Need 50 coins"}
                    </small>
                </span>

                <i className="bi bi-chevron-right coin-action-arrow"></i>
            </button>

        </section>
    );
};

export default CoinActions;