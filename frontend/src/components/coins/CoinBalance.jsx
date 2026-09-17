import React from "react";

import "bootstrap-icons/font/bootstrap-icons.css";
import "../../styles/coins/CoinBalance.css";

const CoinBalance = ({ balance = 0 }) => {
    const safeBalance = Number(balance);

    const displayBalance =
        Number.isFinite(safeBalance) && safeBalance >= 0
            ? safeBalance
            : 0;

    return (
        <section className="coin-balance-card">

            <div className="coin-balance-left">

                <div className="coin-balance-icon">
                    <i className="bi bi-coin"></i>
                </div>

                <div className="coin-balance-content">

                    <span className="coin-balance-label">
                        AVAILABLE COINS
                    </span>

                    <h2>
                        {displayBalance.toLocaleString("en-IN")}
                    </h2>

                    <p>
                        SJR Reward Coins
                    </p>

                </div>

            </div>


            <div className="coin-balance-badge">

                <i className="bi bi-stars"></i>

                <span>
                    Rewards
                </span>

            </div>

        </section>
    );
};

export default CoinBalance;