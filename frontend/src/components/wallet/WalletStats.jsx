import React from "react";

import "bootstrap-icons/font/bootstrap-icons.css";

import "../../styles/wallet/WalletStats.css";

const WalletStats = ({
    totalCredit = 0,
    totalDebit = 0,
    transactionCount = 0,
}) => {

    const credit = Number(totalCredit || 0);
    const debit = Number(totalDebit || 0);
    const count = Number(transactionCount || 0);

    const stats = [
        {
            id: 1,
            title: "Total Credit",
            value: credit,
            icon: "bi-arrow-down-circle-fill",
            type: "credit",
        },
        {
            id: 2,
            title: "Total Debit",
            value: debit,
            icon: "bi-arrow-up-circle-fill",
            type: "debit",
        },
        {
            id: 3,
            title: "Transactions",
            value: count,
            icon: "bi-receipt",
            type: "transactions",
        },
    ];

    return (
        <div className="wallet-stats">

            {stats.map((stat) => (

                <div
                    className={`stat-box ${stat.type}`}
                    key={stat.id}
                >

                    <div className="stat-icon">

                        <i className={`bi ${stat.icon}`}></i>

                    </div>

                    <div className="stat-content">

                        <h3>
                            {stat.type === "transactions"
                                ? stat.value
                                : `₹${stat.value.toFixed(2)}`
                            }
                        </h3>

                        <p>
                            {stat.title}
                        </p>

                    </div>

                </div>

            ))}

        </div>
    );
};

export default WalletStats;