import React from "react";

import "bootstrap-icons/font/bootstrap-icons.css";

import "../../styles/notifications/NotificationList.css";

const notificationIcons = {
    order: "bi-bag-check-fill",
    payment: "bi-credit-card-fill",
    wallet: "bi-wallet2",
    coins: "bi-coin",
    "gift-card": "bi-gift-fill",
    offer: "bi-tag-fill",
    security: "bi-shield-lock-fill",
    general: "bi-bell-fill",
};

const notificationLabels = {
    order: "Order",
    payment: "Payment",
    wallet: "Wallet",
    coins: "SJR Coins",
    "gift-card": "Gift Card",
    offer: "Offer",
    security: "Security",
    general: "Notification",
};

const NotificationList = ({
    notifications = [],
    toggleRead,
    deleteNotification,
}) => {
    const items = Array.isArray(
        notifications
    )
        ? notifications
        : [];

    if (items.length === 0) {
        return (
            <section className="notification-list">

                <div className="notification-empty">

                    <div className="notification-empty-icon">
                        <i className="bi bi-bell-slash"></i>
                    </div>

                    <h3>
                        No Notifications
                    </h3>

                    <p>
                        You don't have any
                        notifications here.
                    </p>

                </div>

            </section>
        );
    }

    return (
        <section className="notification-list">

            <div className="notification-list-header">

                <div>
                    <span>
                        ACTIVITY
                    </span>

                    <h2>
                        Notifications
                    </h2>

                    <p>
                        Stay updated with your
                        SJR CROWNIA activity.
                    </p>
                </div>

                <strong>
                    {items.length}{" "}
                    {items.length === 1
                        ? "Notification"
                        : "Notifications"}
                </strong>

            </div>


            <div className="notification-items">

                {items.map((notification) => {

                    const type =
                        notification?.type ||
                        "general";

                    const icon =
                        notificationIcons[type] ||
                        notificationIcons.general;

                    const label =
                        notificationLabels[type] ||
                        notificationLabels.general;

                    return (
                        <article
                            key={
                                notification.id
                            }
                            className={
                                notification.read
                                    ? "notification-item"
                                    : "notification-item unread"
                            }
                        >

                            <div
                                className={`notification-item-icon ${type}`}
                            >
                                <i
                                    className={`bi ${icon}`}
                                ></i>
                            </div>


                            <div className="notification-item-content">

                                <div className="notification-item-top">

                                    <div>

                                        <span className="notification-type">
                                            {label}
                                        </span>

                                        {!notification.read && (
                                            <span className="notification-unread-dot"></span>
                                        )}

                                    </div>

                                    <time>
                                        {notification.date}
                                        {" · "}
                                        {notification.time}
                                    </time>

                                </div>


                                <h3>
                                    {notification.title}
                                </h3>

                                <p>
                                    {notification.message}
                                </p>


                                <div className="notification-item-actions">

                                    <button
                                        type="button"
                                        onClick={() =>
                                            toggleRead(
                                                notification.id
                                            )
                                        }
                                    >
                                        <i
                                            className={
                                                notification.read
                                                    ? "bi bi-envelope"
                                                    : "bi bi-envelope-open"
                                            }
                                        ></i>

                                        {notification.read
                                            ? "Mark Unread"
                                            : "Mark Read"}
                                    </button>


                                    <button
                                        type="button"
                                        className="notification-delete"
                                        onClick={() =>
                                            deleteNotification(
                                                notification.id
                                            )
                                        }
                                    >
                                        <i className="bi bi-trash3"></i>

                                        Delete
                                    </button>

                                </div>

                            </div>

                        </article>
                    );
                })}

            </div>

        </section>
    );
};

export default NotificationList;