import React from "react";

import "bootstrap-icons/font/bootstrap-icons.css";

import "../../styles/notifications/NotificationFilters.css";

const NotificationFilters = ({
    search,
    setSearch,
    type,
    setType,
}) => {
    const clearSearch = () => {
        setSearch("");
    };

    return (
        <section className="notification-filters">

            <div className="notification-search">

                <i className="bi bi-search"></i>

                <input
                    type="search"
                    value={search}
                    onChange={(event) =>
                        setSearch(
                            event.target.value
                        )
                    }
                    placeholder="Search notifications..."
                    aria-label="Search notifications"
                />

                {search && (
                    <button
                        type="button"
                        onClick={clearSearch}
                        aria-label="Clear search"
                    >
                        <i className="bi bi-x-circle-fill"></i>
                    </button>
                )}

            </div>


            <div className="notification-type-filter">

                <i className="bi bi-funnel-fill"></i>

                <select
                    value={type}
                    onChange={(event) =>
                        setType(
                            event.target.value
                        )
                    }
                    aria-label="Filter notifications"
                >
                    <option value="all">
                        All Types
                    </option>

                    <option value="order">
                        Orders
                    </option>

                    <option value="payment">
                        Payments
                    </option>

                    <option value="wallet">
                        Wallet
                    </option>

                    <option value="coins">
                        SJR Coins
                    </option>

                    <option value="gift-card">
                        Gift Cards
                    </option>

                    <option value="offer">
                        Offers
                    </option>

                    <option value="security">
                        Security
                    </option>
                </select>

            </div>

        </section>
    );
};

export default NotificationFilters;