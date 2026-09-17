import React from "react";
import { useNavigate } from "react-router-dom";

import "bootstrap-icons/font/bootstrap-icons.css";
import "../../styles/wallet/RecentTransactions.css";

const RecentTransactions = ({
    transactions = [],
}) => {

    const navigate = useNavigate();

    /*
    =====================================================
    SHOW ONLY 5 RECENT TRANSACTIONS
    =====================================================
    */

    const recentTransactions =
        Array.isArray(transactions)
            ? transactions.slice(0, 5)
            : [];


    /*
    =====================================================
    VIEW ALL TRANSACTIONS
    =====================================================
    */

    const handleViewAll = () => {

        navigate("/transactions");

    };


    return (

        <div className="recent-transactions">


            {/* =================================================
               HEADER
            ================================================= */}

            <div className="section-title">

                <div>

                    <h3>
                        Recent Transactions
                    </h3>

                    <p>
                        Your latest wallet activity
                    </p>

                </div>


                {/* VIEW ALL */}
                {transactions.length > 5 && (

                    <button
                        type="button"
                        className="view-transactions-button"
                        onClick={handleViewAll}
                    >

                        <span>
                            View All
                        </span>

                        <i className="bi bi-arrow-right"></i>

                    </button>

                )}

            </div>


            {/* =================================================
               NO TRANSACTIONS
            ================================================= */}

            {recentTransactions.length === 0 ? (

                <div className="empty-transactions">

                    <div className="empty-icon">

                        <i className="bi bi-wallet2"></i>

                    </div>

                    <h4>
                        No Transactions Yet
                    </h4>

                    <p>
                        Your wallet transactions will
                        appear here after adding money,
                        refunds, or purchases.
                    </p>

                </div>

            ) : (


                /* =================================================
                   TRANSACTION LIST
                ================================================= */

                <div className="transaction-list">

                    {recentTransactions.map((item, index) => {

                        const isCredit =
                            item.type === "credit";

                        const amount =
                            Number(item.amount || 0);


                        return (

                            <div
                                className="transaction-row"
                                key={
                                    item.id ||
                                    `transaction-${index}`
                                }
                            >


                                {/* LEFT */}
                                <div className="transaction-info">


                                    {/* ICON */}

                                    <div
                                        className={`transaction-icon ${
                                            isCredit
                                                ? "credit-icon"
                                                : "debit-icon"
                                        }`}
                                    >

                                        <i
                                            className={
                                                isCredit
                                                    ? "bi bi-arrow-down-circle-fill"
                                                    : "bi bi-arrow-up-circle-fill"
                                            }
                                        ></i>

                                    </div>


                                    {/* DETAILS */}

                                    <div className="transaction-details">

                                        <h4>
                                            {item.title ||
                                                "Wallet Transaction"}
                                        </h4>

                                        <p>
                                            {item.date ||
                                                "Date not available"}
                                        </p>

                                    </div>

                                </div>


                                {/* AMOUNT */}

                                <div className="transaction-amount">

                                    <strong
                                        className={
                                            isCredit
                                                ? "credit"
                                                : "debit"
                                        }
                                    >

                                        {isCredit
                                            ? "+"
                                            : "-"}
                                        ₹
                                        {amount.toFixed(2)}

                                    </strong>


                                    <span
                                        className={
                                            isCredit
                                                ? "transaction-type credit-type"
                                                : "transaction-type debit-type"
                                        }
                                    >

                                        {isCredit
                                            ? "Credit"
                                            : "Debit"}

                                    </span>

                                </div>

                            </div>

                        );

                    })}

                </div>

            )}


            {/* =================================================
               VIEW ALL BOTTOM BUTTON
               ONLY WHEN MORE THAN 5
            ================================================= */}

            {transactions.length > 5 && (

                <div className="view-all-container">

                    <button
                        type="button"
                        className="view-all-transactions"
                        onClick={handleViewAll}
                    >

                        <span>
                            View All Transactions
                        </span>

                        <i className="bi bi-arrow-right"></i>

                    </button>

                </div>

            )}

        </div>

    );
};


export default RecentTransactions;