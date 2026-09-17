import React from "react";

import "bootstrap-icons/font/bootstrap-icons.css";
import "../../styles/coins/CoinHistory.css";

const CoinHistory = ({ history = [] }) => {
    const transactions = Array.isArray(history)
        ? history
        : [];

    return (
        <section className="coin-history">

            {/* Header */}
            <div className="coin-history-header">

                <div>
                    <span className="coin-history-label">
                        ACTIVITY
                    </span>

                    <h2>
                        Coin History
                    </h2>

                    <p>
                        Your recent SJR Coin activity
                    </p>
                </div>

                <span className="coin-history-count">
                    {transactions.length}{" "}
                    {transactions.length === 1
                        ? "Transaction"
                        : "Transactions"}
                </span>

            </div>


            {/* Empty State */}
            {transactions.length === 0 ? (

                <div className="coin-empty">

                    <div className="coin-empty-icon">
                        <i className="bi bi-coin"></i>
                    </div>

                    <h3>
                        No Coin History
                    </h3>

                    <p>
                        Your earned and redeemed coins
                        will appear here.
                    </p>

                </div>

            ) : (

                <div className="coin-history-list">

                    {transactions.map((item, index) => {

                        const type =
                            String(item?.type || "credit")
                                .toLowerCase();

                        const isCredit =
                            type === "credit";

                        const amount =
                            Number(item?.amount) || 0;

                        return (
                            <div
                                className="coin-history-row"
                                key={
                                    item?.id ||
                                    `${item?.title}-${index}`
                                }
                            >

                                {/* Left */}
                                <div className="coin-history-info">

                                    <div
                                        className={
                                            `coin-icon ${
                                                isCredit
                                                    ? "credit"
                                                    : "debit"
                                            }`
                                        }
                                    >

                                        <i
                                            className={
                                                isCredit
                                                    ? "bi bi-arrow-down-circle-fill"
                                                    : "bi bi-arrow-up-circle-fill"
                                            }
                                        ></i>

                                    </div>


                                    <div className="coin-history-details">

                                        <h4>
                                            {item?.title ||
                                                (isCredit
                                                    ? "Coins Earned"
                                                    : "Coins Redeemed")}
                                        </h4>

                                        <p>
                                            {item?.date ||
                                                "Date unavailable"}
                                        </p>

                                    </div>

                                </div>


                                {/* Right */}
                                <div
                                    className={
                                        `coin-history-amount ${
                                            isCredit
                                                ? "credit"
                                                : "debit"
                                        }`
                                    }
                                >

                                    <strong>
                                        {isCredit
                                            ? "+"
                                            : "-"}

                                        {amount.toLocaleString(
                                            "en-IN"
                                        )}
                                    </strong>

                                    <i className="bi bi-coin"></i>

                                </div>

                            </div>
                        );
                    })}

                </div>
            )}

        </section>
    );
};

export default CoinHistory;