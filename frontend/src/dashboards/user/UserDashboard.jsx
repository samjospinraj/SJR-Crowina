import React, { useMemo } from "react";
import { Link } from "react-router-dom";

import Header from "../../components/header/Header";
import Footer from "../../components/footer/Footer";

import { useAuth } from "../../contexts/AuthContext";
import { useOrder } from "../../contexts/OrderContext";
import { useCoins } from "../../contexts/CoinContext";
import { useWallet } from "../../contexts/WalletContext";
import { useGiftCards } from "../../contexts/GiftCardContext";
import { useNotifications } from "../../contexts/NotificationContext";

import "bootstrap-icons/font/bootstrap-icons.css";
import "../../styles/user/UserDashboard.css";


const UserDashboard = () => {

    const { user } = useAuth();

    const orderContext = useOrder();
    const coinContext = useCoins();
    const walletContext = useWallet();
    const giftCardContext = useGiftCards();
    const notificationContext = useNotifications();


    /* =====================================================
       SAFE DATA
    ===================================================== */

    const orders = Array.isArray(orderContext?.orders)
        ? orderContext.orders
        : [];

    const coins = Number(
        coinContext?.balance || 0
    );

    const walletBalance = Number(
        walletContext?.balance || 0
    );

    const giftCardBalance = Number(
        giftCardContext?.totalBalance || 0
    );

    const notifications = Array.isArray(
        notificationContext?.notifications
    )
        ? notificationContext.notifications
        : [];


    /* =====================================================
       USER NAME
    ===================================================== */

    const userName =
        user?.name ||
        user?.fullName ||
        user?.firstName ||
        "User";


    /* =====================================================
       ORDER STATISTICS
    ===================================================== */

    const orderStats = useMemo(() => {

        let completed = 0;
        let pending = 0;
        let cancelled = 0;

        orders.forEach((order) => {

            const status = String(
                order?.status || ""
            ).toLowerCase();

            if (
                status === "delivered" ||
                status === "completed"
            ) {
                completed++;
            }

            else if (
                status === "cancelled" ||
                status === "canceled"
            ) {
                cancelled++;
            }

            else {
                pending++;
            }

        });

        return {
            total: orders.length,
            completed,
            pending,
            cancelled,
        };

    }, [orders]);


    /* =====================================================
       RECENT ORDERS
    ===================================================== */

    const recentOrders = useMemo(() => {

        return [...orders]
            .sort((a, b) => {

                const dateA =
                    new Date(
                        a?.createdAt ||
                        a?.date ||
                        0
                    ).getTime();

                const dateB =
                    new Date(
                        b?.createdAt ||
                        b?.date ||
                        0
                    ).getTime();

                return dateB - dateA;

            })
            .slice(0, 5);

    }, [orders]);


    /* =====================================================
       UNREAD NOTIFICATIONS
    ===================================================== */

    const unreadNotifications =
        notifications.filter(
            (item) =>
                item?.read === false ||
                item?.isRead === false
        ).length;


    /* =====================================================
       FORMAT CURRENCY
    ===================================================== */

    const formatCurrency = (value) => {

        return Number(value || 0).toLocaleString(
            "en-IN",
            {
                style: "currency",
                currency: "INR",
                maximumFractionDigits: 0,
            }
        );

    };


    /* =====================================================
       ORDER STATUS
    ===================================================== */

    const getOrderStatus = (order) => {

        const status = String(
            order?.status || "Pending"
        ).toLowerCase();

        if (
            status === "delivered" ||
            status === "completed"
        ) {
            return "Delivered";
        }

        if (
            status === "cancelled" ||
            status === "canceled"
        ) {
            return "Cancelled";
        }

        if (
            status === "shipped"
        ) {
            return "Shipped";
        }

        if (
            status === "processing"
        ) {
            return "Processing";
        }

        return "Pending";
    };


    /* =====================================================
       ORDER NUMBER
    ===================================================== */

    const getOrderNumber = (order) => {

        return (
            order?.orderNumber ||
            order?.orderId ||
            order?.id ||
            "N/A"
        );

    };


    /* =====================================================
       ORDER TOTAL
    ===================================================== */

    const getOrderTotal = (order) => {

        return (
            order?.total ||
            order?.grandTotal ||
            order?.amount ||
            0
        );

    };


    return (
        <>
            <Header />

            <main className="user-dashboard">

                <div className="user-dashboard-container">


                    {/* =================================================
                       WELCOME HEADER
                    ================================================= */}

                    <section className="user-dashboard-welcome">

                        <div className="user-welcome-content">

                            <span className="user-welcome-label">
                                USER DASHBOARD
                            </span>

                            <h1>
                                Welcome back, {userName}!
                            </h1>

                            <p>
                                Manage your account, orders,
                                wallet and rewards from one place.
                            </p>

                        </div>


                        <Link
                            to="/profile"
                            className="user-profile-button"
                        >

                            <i className="bi bi-person-circle"></i>

                            <span>
                                My Profile
                            </span>

                        </Link>

                    </section>


                    {/* =================================================
                       QUICK STATISTICS
                    ================================================= */}

                    <section className="user-dashboard-stats">


                        {/* TOTAL ORDERS */}

                        <Link
                            to="/orders"
                            className="user-stat-card"
                        >

                            <div className="user-stat-icon orders">
                                <i className="bi bi-bag-check-fill"></i>
                            </div>

                            <div className="user-stat-content">

                                <span>
                                    Total Orders
                                </span>

                                <strong>
                                    {orderStats.total}
                                </strong>

                            </div>

                            <i className="bi bi-chevron-right user-stat-arrow"></i>

                        </Link>


                        {/* PENDING */}

                        <Link
                            to="/orders"
                            className="user-stat-card"
                        >

                            <div className="user-stat-icon pending">
                                <i className="bi bi-clock-history"></i>
                            </div>

                            <div className="user-stat-content">

                                <span>
                                    Pending Orders
                                </span>

                                <strong>
                                    {orderStats.pending}
                                </strong>

                            </div>

                            <i className="bi bi-chevron-right user-stat-arrow"></i>

                        </Link>


                        {/* WALLET */}

                        <Link
                            to="/wallet"
                            className="user-stat-card"
                        >

                            <div className="user-stat-icon wallet">
                                <i className="bi bi-wallet2"></i>
                            </div>

                            <div className="user-stat-content">

                                <span>
                                    Wallet Balance
                                </span>

                                <strong>
                                    {formatCurrency(
                                        walletBalance
                                    )}
                                </strong>

                            </div>

                            <i className="bi bi-chevron-right user-stat-arrow"></i>

                        </Link>


                        {/* COINS */}

                        <Link
                            to="/coins"
                            className="user-stat-card"
                        >

                            <div className="user-stat-icon coins">
                                <i className="bi bi-coin"></i>
                            </div>

                            <div className="user-stat-content">

                                <span>
                                    Reward Coins
                                </span>

                                <strong>
                                    {coins.toLocaleString("en-IN")}
                                </strong>

                            </div>

                            <i className="bi bi-chevron-right user-stat-arrow"></i>

                        </Link>

                    </section>


                    {/* =================================================
                       MAIN DASHBOARD GRID
                    ================================================= */}

                    <section className="user-dashboard-grid">


                        {/* =================================================
                           RECENT ORDERS
                        ================================================= */}

                        <div className="user-dashboard-card user-orders-card">

                            <div className="user-card-header">

                                <div>

                                    <span className="user-card-label">
                                        ACTIVITY
                                    </span>

                                    <h2>
                                        Recent Orders
                                    </h2>

                                </div>

                                <Link
                                    to="/orders"
                                    className="user-view-all"
                                >
                                    View All
                                    <i className="bi bi-arrow-right"></i>
                                </Link>

                            </div>


                            {recentOrders.length === 0 ? (

                                <div className="user-dashboard-empty">

                                    <div className="user-empty-icon">
                                        <i className="bi bi-bag"></i>
                                    </div>

                                    <h3>
                                        No Orders Yet
                                    </h3>

                                    <p>
                                        Your recent orders will
                                        appear here.
                                    </p>

                                    <Link
                                        to="/"
                                        className="user-empty-button"
                                    >
                                        Start Shopping
                                    </Link>

                                </div>

                            ) : (

                                <div className="user-order-list">

                                    {recentOrders.map(
                                        (order, index) => {

                                            const status =
                                                getOrderStatus(
                                                    order
                                                );

                                            const orderNumber =
                                                getOrderNumber(
                                                    order
                                                );

                                            return (

                                                <Link
                                                    key={
                                                        order?.id ||
                                                        order?.orderId ||
                                                        index
                                                    }
                                                    to={`/orders/${order?.id || order?.orderId || orderNumber}`}
                                                    className="user-order-row"
                                                >

                                                    <div className="user-order-icon">

                                                        <i className="bi bi-box-seam"></i>

                                                    </div>


                                                    <div className="user-order-info">

                                                        <strong>
                                                            #{orderNumber}
                                                        </strong>

                                                        <span>
                                                            {order?.items?.length ||
                                                                order?.products?.length ||
                                                                1}{" "}
                                                            item(s)
                                                        </span>

                                                    </div>


                                                    <div className="user-order-price">

                                                        <strong>
                                                            {formatCurrency(
                                                                getOrderTotal(
                                                                    order
                                                                )
                                                            )}
                                                        </strong>

                                                    </div>


                                                    <span
                                                        className={
                                                            `user-order-status ${status
                                                                .toLowerCase()
                                                                .replace(
                                                                    /\s+/g,
                                                                    "-"
                                                                )}`
                                                        }
                                                    >
                                                        {status}
                                                    </span>


                                                    <i className="bi bi-chevron-right"></i>

                                                </Link>

                                            );

                                        }
                                    )}

                                </div>

                            )}

                        </div>


                        {/* =================================================
                           QUICK ACTIONS
                        ================================================= */}

                        <div className="user-dashboard-card user-quick-card">

                            <div className="user-card-header">

                                <div>

                                    <span className="user-card-label">
                                        QUICK ACCESS
                                    </span>

                                    <h2>
                                        Quick Actions
                                    </h2>

                                </div>

                            </div>


                            <div className="user-quick-actions">


                                <Link
                                    to="/profile"
                                    className="user-quick-action"
                                >

                                    <div>
                                        <i className="bi bi-person"></i>
                                    </div>

                                    <span>
                                        Profile
                                    </span>

                                </Link>


                                <Link
                                    to="/orders"
                                    className="user-quick-action"
                                >

                                    <div>
                                        <i className="bi bi-box-seam"></i>
                                    </div>

                                    <span>
                                        Orders
                                    </span>

                                </Link>


                                <Link
                                    to="/wishlist"
                                    className="user-quick-action"
                                >

                                    <div>
                                        <i className="bi bi-heart"></i>
                                    </div>

                                    <span>
                                        Wishlist
                                    </span>

                                </Link>


                                <Link
                                    to="/wallet"
                                    className="user-quick-action"
                                >

                                    <div>
                                        <i className="bi bi-wallet2"></i>
                                    </div>

                                    <span>
                                        Wallet
                                    </span>

                                </Link>


                                <Link
                                    to="/coins"
                                    className="user-quick-action"
                                >

                                    <div>
                                        <i className="bi bi-coin"></i>
                                    </div>

                                    <span>
                                        Coins
                                    </span>

                                </Link>


                                <Link
                                    to="/gift-cards"
                                    className="user-quick-action"
                                >

                                    <div>
                                        <i className="bi bi-gift"></i>
                                    </div>

                                    <span>
                                        Gift Cards
                                    </span>

                                </Link>


                                <Link
                                    to="/notifications"
                                    className="user-quick-action"
                                >

                                    <div className="notification-action-icon">

                                        <i className="bi bi-bell"></i>

                                        {unreadNotifications > 0 && (

                                            <span>
                                                {unreadNotifications}
                                            </span>

                                        )}

                                    </div>

                                    <span>
                                        Notifications
                                    </span>

                                </Link>


                                <Link
                                    to="/transactions"
                                    className="user-quick-action"
                                >

                                    <div>
                                        <i className="bi bi-receipt"></i>
                                    </div>

                                    <span>
                                        Transactions
                                    </span>

                                </Link>

                            </div>

                        </div>

                    </section>


                    {/* =================================================
                       REWARDS SECTION
                    ================================================= */}

                    <section className="user-rewards-grid">


                        {/* COINS */}

                        <Link
                            to="/coins"
                            className="user-reward-card"
                        >

                            <div className="user-reward-icon">
                                <i className="bi bi-coin"></i>
                            </div>

                            <div>

                                <span>
                                    SJR Reward Coins
                                </span>

                                <strong>
                                    {coins.toLocaleString("en-IN")}
                                </strong>

                                <small>
                                    Use your coins for rewards
                                </small>

                            </div>

                            <i className="bi bi-arrow-up-right"></i>

                        </Link>


                        {/* GIFT CARD */}

                        <Link
                            to="/gift-cards"
                            className="user-reward-card"
                        >

                            <div className="user-reward-icon">
                                <i className="bi bi-gift"></i>
                            </div>

                            <div>

                                <span>
                                    Gift Card Balance
                                </span>

                                <strong>
                                    {formatCurrency(
                                        giftCardBalance
                                    )}
                                </strong>

                                <small>
                                    Manage your gift cards
                                </small>

                            </div>

                            <i className="bi bi-arrow-up-right"></i>

                        </Link>


                        {/* NOTIFICATION */}

                        <Link
                            to="/notifications"
                            className="user-reward-card"
                        >

                            <div className="user-reward-icon">
                                <i className="bi bi-bell"></i>
                            </div>

                            <div>

                                <span>
                                    Notifications
                                </span>

                                <strong>
                                    {unreadNotifications}
                                </strong>

                                <small>
                                    Unread notifications
                                </small>

                            </div>

                            <i className="bi bi-arrow-up-right"></i>

                        </Link>

                    </section>

                </div>

            </main>

            <Footer />
        </>
    );
};


export default UserDashboard;