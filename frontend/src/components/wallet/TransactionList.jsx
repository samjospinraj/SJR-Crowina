import React from "react";

import "bootstrap-icons/font/bootstrap-icons.css";
import "../../styles/wallet/TransactionList.css";

const TransactionList = ({ transactions = [] }) => {

    if (transactions.length === 0) {

        return (
            <div className="transaction-list">

                <div className="transaction-empty">

                    <div className="transaction-empty-icon">
                        <i className="bi bi-receipt"></i>
                    </div>

                    <h3>
                        No Transactions Yet
                    </h3>

                    <p>
                        Your wallet transactions will
                        appear here when you add money,
                        make purchases, receive refunds,
                        or transfer money.
                    </p>

                </div>

            </div>
        );
    }

    return (
        <div className="transaction-list">

            <div className="transaction-list-header">

                <h2>
                    Transaction History
                </h2>

                <span>
                    {transactions.length} transaction
                    {transactions.length !== 1 ? "s" : ""}
                </span>

            </div>


            <div className="transaction-items">

                {transactions.map((item) => {

                    const isCredit =
                        item.type === "credit";

                    const amount =
                        Number(item.amount || 0);

                    return (
                        <div
                            className="transaction-item"
                            key={item.id}
                        >

                            <div className="transaction-left">

                                <div
                                    className={`transaction-type-icon ${
                                        isCredit
                                            ? "credit-icon"
                                            : "debit-icon"
                                    }`}
                                >

                                    <i
                                        className={
                                            isCredit
                                                ? "bi bi-arrow-down-left"
                                                : "bi bi-arrow-up-right"
                                        }
                                    ></i>

                                </div>


                                <div className="transaction-details">

                                    <h3>
                                        {item.title ||
                                            "Wallet Transaction"}
                                    </h3>

                                    <p>
                                        {item.date ||
                                            "Date not available"}
                                    </p>

                                    {item.description && (
                                        <span>
                                            {item.description}
                                        </span>
                                    )}

                                </div>

                            </div>


                            <div className="transaction-right">

                                <strong
                                    className={
                                        isCredit
                                            ? "credit"
                                            : "debit"
                                    }
                                >
                                    {isCredit ? "+" : "-"}₹
                                    {amount.toFixed(2)}
                                </strong>

                                <span
                                    className={`transaction-status ${
                                        isCredit
                                            ? "credit-status"
                                            : "debit-status"
                                    }`}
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

        </div>
    );
};

export default TransactionList;