import React from "react";

import "bootstrap-icons/font/bootstrap-icons.css";

import "../../styles/notifications/NotificationSummary.css";

const NotificationSummary = ({
    total = 0,
    unread = 0,
    read = 0,
    filter = "all",
    setFilter,
}) => {
    return (
        <section className="notification-summary">

            <button
                type="button"
                className={
                    filter === "all"
                        ? "notification-summary-card active"
                        : "notification-summary-card"
                }
                onClick={() => setFilter("all")}
            >
                <div className="notification-summary-icon">
                    <i className="bi bi-bell-fill"></i>
                </div>

                <div>
                    <span>Total</span>
                    <strong>{total}</strong>
                </div>
            </button>


            <button
                type="button"
                className={
                    filter === "unread"
                        ? "notification-summary-card active"
                        : "notification-summary-card"
                }
                onClick={() => setFilter("unread")}
            >
                <div className="notification-summary-icon">
                    <i className="bi bi-envelope-fill"></i>
                </div>

                <div>
                    <span>Unread</span>
                    <strong>{unread}</strong>
                </div>
            </button>


            <button
                type="button"
                className={
                    filter === "read"
                        ? "notification-summary-card active"
                        : "notification-summary-card"
                }
                onClick={() => setFilter("read")}
            >
                <div className="notification-summary-icon">
                    <i className="bi bi-check2-all"></i>
                </div>

                <div>
                    <span>Read</span>
                    <strong>{read}</strong>
                </div>
            </button>

        </section>
    );
};

export default NotificationSummary;