import React, {
    useMemo,
    useState,
} from "react";

import {
    useNavigate,
} from "react-router-dom";

import Header from "../../components/header/Header";
import Footer from "../../components/footer/Footer";

import NotificationSummary from "../../components/notifications/NotificationSummary";
import NotificationFilters from "../../components/notifications/NotificationFilters";
import NotificationList from "../../components/notifications/NotificationList";

import {
    useNotifications,
} from "../../contexts/NotificationContext";

import "bootstrap-icons/font/bootstrap-icons.css";

import "../../styles/notifications/Notifications.css";

const Notifications = () => {

    const navigate = useNavigate();

    const {
        notifications,
        unreadCount,
        markAllAsRead,
        toggleRead,
        deleteNotification,
        clearAllNotifications,
    } = useNotifications();


    const [search, setSearch] =
        useState("");

    const [filter, setFilter] =
        useState("all");

    const [type, setType] =
        useState("all");


    const total =
        notifications.length;

    const read =
        total - unreadCount;


    const filteredNotifications =
        useMemo(() => {

            const searchValue =
                search
                    .trim()
                    .toLowerCase();

            return notifications.filter(
                (notification) => {

                    if (
                        filter === "unread" &&
                        notification.read
                    ) {
                        return false;
                    }

                    if (
                        filter === "read" &&
                        !notification.read
                    ) {
                        return false;
                    }

                    if (
                        type !== "all" &&
                        notification.type !== type
                    ) {
                        return false;
                    }

                    if (!searchValue) {
                        return true;
                    }

                    return (
                        String(
                            notification.title || ""
                        )
                            .toLowerCase()
                            .includes(searchValue) ||

                        String(
                            notification.message || ""
                        )
                            .toLowerCase()
                            .includes(searchValue) ||

                        String(
                            notification.type || ""
                        )
                            .toLowerCase()
                            .includes(searchValue)
                    );
                }
            );

        }, [
            notifications,
            search,
            filter,
            type,
        ]);


    const clearFilters = () => {
        setSearch("");
        setFilter("all");
        setType("all");
    };


    return (
        <>
            <Header />

            <main className="notifications-page">

                <div className="notifications-container">

                    {/* HEADER */}

                    <section className="notifications-header">

                        <div className="notifications-heading">

                            <div className="notifications-heading-icon">
                                <i className="bi bi-bell-fill"></i>
                            </div>

                            <div>

                                <span>
                                    SJR CROWNIA
                                </span>

                                <h1>
                                    Notifications
                                </h1>

                                <p>
                                    Stay updated with
                                    your latest activity.
                                </p>

                            </div>

                        </div>


                        <div className="notifications-header-actions">

                            {unreadCount > 0 && (
                                <button
                                    type="button"
                                    className="notifications-mark-all"
                                    onClick={
                                        markAllAsRead
                                    }
                                >
                                    <i className="bi bi-check2-all"></i>

                                    Mark All Read
                                </button>
                            )}


                            <button
                                type="button"
                                className="notifications-home"
                                onClick={() =>
                                    navigate("/")
                                }
                            >
                                <i className="bi bi-house-door"></i>

                                Home
                            </button>

                        </div>

                    </section>


                    {/* SUMMARY */}

                    <NotificationSummary
                        total={total}
                        unread={unreadCount}
                        read={read}
                        filter={filter}
                        setFilter={setFilter}
                    />


                    {/* FILTER */}

                    <NotificationFilters
                        search={search}
                        setSearch={setSearch}
                        type={type}
                        setType={setType}
                    />


                    {/* RESULT BAR */}

                    <section className="notifications-result-bar">

                        <span>
                            Showing{" "}
                            <strong>
                                {
                                    filteredNotifications.length
                                }
                            </strong>{" "}
                            of{" "}
                            <strong>
                                {total}
                            </strong>{" "}
                            notifications
                        </span>


                        {(search ||
                            filter !== "all" ||
                            type !== "all") && (

                            <button
                                type="button"
                                onClick={
                                    clearFilters
                                }
                            >
                                <i className="bi bi-arrow-counterclockwise"></i>

                                Clear Filters
                            </button>
                        )}


                        {total > 0 && (
                            <button
                                type="button"
                                className="notifications-clear-all"
                                onClick={
                                    clearAllNotifications
                                }
                            >
                                <i className="bi bi-trash3"></i>

                                Clear All
                            </button>
                        )}

                    </section>


                    {/* LIST */}

                    <NotificationList
                        notifications={
                            filteredNotifications
                        }
                        toggleRead={
                            toggleRead
                        }
                        deleteNotification={
                            deleteNotification
                        }
                    />

                </div>

            </main>

            <Footer />
        </>
    );
};

export default Notifications;